import { useEffect, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { getApprovalOptions, type GetApprovalOptionsOutput } from "@/lib/api.gen";
import { tick } from "@/lib/haptics";
import { useThemeColors } from "@/lib/theme";

import type { Approval } from "./ApprovalCardView";

type Action = Approval["actions"][number];
type Option = GetApprovalOptionsOutput["options"][number];

/** Confirms one decision: what will happen, to whom, and the choice or reason it needs. */
export function DecisionSheet({
  card, action, busy, error, onCancel, onConfirm,
}: {
  card: Approval; action: Action; busy: boolean; error: string | null;
  onCancel: () => void; onConfirm: (input: { reason?: string; choice?: string }) => void;
}) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [reason, setReason] = useState("");
  const [choice, setChoice] = useState<string | null>(null);
  const [options, setOptions] = useState<Option[] | null>(action.needsChoice ? null : []);
  const [optionsFailed, setOptionsFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!action.needsChoice) return;
    let live = true;
    setOptionsFailed(false);
    getApprovalOptions({ kind: card.kind, id: card.id })
      .then((r) => { if (live) setOptions(r.options); })
      .catch(() => { if (live) setOptionsFailed(true); });
    return () => { live = false; };
  }, [action.needsChoice, card.kind, card.id, attempt]);

  const destructive = action.style === "destructive";
  const ready = (!action.needsReason || reason.trim().length > 0) && (!action.needsChoice || !!choice);
  const who = [card.studentName, card.invoiceNumber].filter(Boolean).join(" · ");
  let lastGroup = "";

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onCancel}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <Pressable accessibilityLabel="Cancel" className="flex-1 bg-black/40" onPress={busy ? undefined : onCancel} />
        <View className="rounded-t-hero bg-card px-margin pt-margin" style={{ paddingBottom: insets.bottom + 20 }}>
          <Text className="text-[22px] font-bold text-foreground">{action.label}?</Text>
          <Text className="mt-inline text-[15px] text-muted-foreground">{card.title}{who ? ` · ${who}` : ""}</Text>

          {action.needsChoice ? (
            <ScrollView style={{ maxHeight: 280 }} className="mt-inset" keyboardShouldPersistTaps="handled">
              {optionsFailed ? (
                <View className="gap-stack">
                  <Text className="text-[15px] text-foreground">The choices could not be loaded.</Text>
                  <Pressable accessibilityRole="button" className="min-h-[44px] items-center justify-center rounded-control bg-secondary active:opacity-70" onPress={() => setAttempt((n) => n + 1)}>
                    <Text className="font-semibold text-foreground">Try again</Text>
                  </Pressable>
                </View>
              ) : options === null ? (
                <View className="gap-stack">
                  <View className="h-[44px] rounded-control bg-muted" />
                  <View className="h-[44px] rounded-control bg-muted" />
                </View>
              ) : options.length === 0 ? (
                <Text className="text-[15px] text-muted-foreground">There is nowhere to send this money yet.</Text>
              ) : (
                options.map((o) => {
                  const heading = o.group !== lastGroup ? o.group : null;
                  lastGroup = o.group;
                  const selected = choice === o.id;
                  return (
                    <View key={o.id}>
                      {heading ? <Text className="mb-inline mt-stack text-[13px] font-semibold uppercase tracking-wide text-muted-foreground">{heading}</Text> : null}
                      <Pressable
                        accessibilityRole="radio" accessibilityState={{ selected }}
                        className={`mb-stack min-h-[52px] justify-center rounded-control px-item py-stack active:opacity-70 ${selected ? "bg-primary" : "bg-secondary"}`}
                        onPress={() => { tick(); setChoice(o.id); }}
                      >
                        <Text className={`text-[17px] font-semibold ${selected ? "text-primary-foreground" : "text-foreground"}`}>{o.label}</Text>
                        {o.detail ? <Text className={`text-[13px] ${selected ? "text-primary-foreground" : "text-muted-foreground"}`}>{o.detail}</Text> : null}
                      </Pressable>
                    </View>
                  );
                })
              )}
            </ScrollView>
          ) : null}

          {action.needsReason || action.needsChoice ? (
            <Input
              className="mt-inset" value={reason} onChangeText={setReason} editable={!busy}
              placeholder={action.needsReason ? "Reason (needed)" : "Note (optional)"} accessibilityLabel={action.needsReason ? "Reason" : "Note"}
              multiline
            />
          ) : null}

          {error ? <Text className="mt-item text-[15px] text-destructive">{error}</Text> : null}

          <View className="mt-margin flex-row gap-item">
            <Pressable accessibilityRole="button" disabled={busy} className="min-h-[52px] flex-1 items-center justify-center rounded-control bg-secondary active:opacity-70" onPress={onCancel}>
              <Text className="text-[17px] font-semibold text-foreground">Cancel</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button" accessibilityLabel={`Confirm ${action.label}`} disabled={!ready || busy}
              className={`min-h-[52px] flex-1 items-center justify-center rounded-control active:opacity-80 ${destructive ? "bg-destructive" : "bg-primary"} ${!ready || busy ? "opacity-40" : ""}`}
              onPress={() => onConfirm({ ...(reason.trim() ? { reason: reason.trim() } : {}), ...(choice ? { choice } : {}) })}
            >
              {busy ? <ActivityIndicator color={destructive ? colors.destructiveForeground : colors.primaryForeground} /> : (
                <Text className={`text-[17px] font-semibold ${destructive ? "text-destructive-foreground" : "text-primary-foreground"}`}>Confirm</Text>
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
