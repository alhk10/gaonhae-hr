import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AppState, FlatList, Linking, type NativeScrollEvent, type NativeSyntheticEvent, Pressable, RefreshControl, ScrollView, useWindowDimensions, View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SymbolView } from "expo-symbols";

import { type Approval, ApprovalCardView } from "@/components/ApprovalCardView";
import { DecisionSheet } from "@/components/DecisionSheet";
import { SignInForm } from "@/components/SignInForm";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { ApiError, decideApproval, listApprovals } from "@/lib/api.gen";
import { GROUPS, indexAfterRemoval } from "@/lib/format";
import { success, tick } from "@/lib/haptics";
import { signOut, useSession } from "@/lib/supabase-auth";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

type Action = Approval["actions"][number];
type Problem = "forbidden" | "failed";

export default function ApprovalsScreen() {
  const { session, loading } = useSession();
  // Keyed by account, so one superadmin's cards never show under another sign-in.
  if (!loading && !session) return <SignInForm />;
  return <ApprovalsDeck key={session?.user.id ?? "restoring"} ready={!loading} />;
}

function ApprovalsDeck({ ready }: { ready: boolean }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const { width } = useWindowDimensions();
  const toast = useToast();
  const list = useRef<FlatList<Approval>>(null);

  const [cards, setCards] = useState<Approval[] | null>(null);
  const [failed, setFailed] = useState<string[]>([]);
  const [siteUrl, setSiteUrl] = useState<string | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState("all");
  const [index, setIndex] = useState(0);
  const [decided, setDecided] = useState(0);
  const [pending, setPending] = useState<{ card: Approval; action: Action } | null>(null);
  const [busy, setBusy] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!ready) return;
    try {
      const result = await listApprovals();
      setCards(result.cards);
      setFailed(result.failed);
      setSiteUrl(result.siteUrl);
      setProblem(null);
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      // An expired or revoked session goes back to the sign-in screen.
      if (status === 401) { await signOut(); return; }
      setProblem(status === 403 ? "forbidden" : "failed");
    }
  }, [ready]);

  useEffect(() => {
    load();
    const sub = AppState.addEventListener("change", (state) => { if (state === "active") load(); });
    return () => sub.remove();
  }, [load]);

  const present = useMemo(() => GROUPS.filter((g) => cards?.some((c) => c.group === g.key)), [cards]);
  const shown = useMemo(() => (cards ?? []).filter((c) => filter === "all" || c.group === filter), [cards, filter]);
  const current = shown[Math.min(index, shown.length - 1)];

  useEffect(() => { if (filter !== "all" && !present.some((g) => g.key === filter)) setFilter("all"); }, [present, filter]);

  const go = (to: number) => {
    const next = Math.max(0, Math.min(to, shown.length - 1));
    setIndex(next);
    list.current?.scrollToOffset({ offset: next * width, animated: true });
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(e.nativeEvent.contentOffset.x / width);
    if (next !== index && next >= 0 && next < shown.length) { setIndex(next); tick(); }
  };
  const pick = (key: string) => { tick(); setFilter(key); setIndex(0); list.current?.scrollToOffset({ offset: 0, animated: false }); };
  const refresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };

  const confirm = async (input: { reason?: string; choice?: string }) => {
    if (!pending) return;
    setBusy(true);
    setSheetError(null);
    try {
      const result = await decideApproval({ kind: pending.card.kind, id: pending.card.id, action: pending.action.id, ...input });
      const key = pending.card.key;
      const remaining = shown.length - 1;
      setCards((old) => (old ?? []).filter((c) => c.key !== key));
      const next = indexAfterRemoval(index, remaining);
      setIndex(next);
      requestAnimationFrame(() => list.current?.scrollToOffset({ offset: next * width, animated: false }));
      setDecided((n) => n + 1);
      setPending(null);
      success();
      toast.show({ message: result.message, symbol: "checkmark" });
    } catch (e) {
      setSheetError(e instanceof ApiError && e.status === 400 ? e.message : "That did not go through. Nothing was changed. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const header = (
    <View style={{ paddingTop: insets.top + 12 }} className="gap-item pb-item">
      <View className="flex-row items-end justify-between px-margin">
        <View>
          <Text className="text-[13px] font-semibold uppercase tracking-widest text-muted-foreground">Gaonhae</Text>
          <Text className="text-[34px] font-bold leading-[41px] text-foreground">Approvals</Text>
        </View>
        <View className="flex-row">
          <Pressable accessibilityRole="button" accessibilityLabel="Refresh" className="min-h-[44px] min-w-[44px] items-center justify-center rounded-control active:bg-secondary" onPress={refresh}>
            <SymbolView {...symbolProps("arrow.clockwise")} size={24} tintColor={colors.foreground} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Sign out" className="min-h-[44px] min-w-[44px] items-center justify-center rounded-control active:bg-secondary" onPress={() => { signOut(); }}>
            <SymbolView {...symbolProps("rectangle.portrait.and.arrow.right")} size={24} tintColor={colors.foreground} />
          </Pressable>
        </View>
      </View>
      {present.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
          {[{ key: "all", label: "All" }, ...present].map((g) => {
            const on = filter === g.key;
            const count = g.key === "all" ? cards?.length ?? 0 : cards?.filter((c) => c.group === g.key).length ?? 0;
            return (
              <Pressable key={g.key} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${g.label}, ${count}`}
                className={`min-h-[44px] flex-row items-center gap-stack rounded-control px-4 active:opacity-70 ${on ? "bg-primary" : "bg-secondary"}`} onPress={() => pick(g.key)}>
                <Text className={`text-[15px] font-semibold ${on ? "text-primary-foreground" : "text-foreground"}`}>{g.label}</Text>
                <Text className={`text-[13px] ${on ? "text-primary-foreground" : "text-muted-foreground"}`} style={{ fontVariant: ["tabular-nums"] }}>{count}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
    </View>
  );

  if (problem && !cards) {
    const copy = problem === "forbidden"
      ? { title: "Superadmin only", body: "This account cannot see approval requests. Sign out and use a superadmin account." }
      : { title: "Approvals could not be loaded", body: "Check the connection and try again." };
    return (
      <View className="flex-1 bg-background">
        {header}
        <View className="flex-1 items-center justify-center gap-item px-group">
          <Text className="text-center text-[22px] font-bold text-foreground">{copy.title}</Text>
          <Text className="text-center text-[17px] text-muted-foreground">{copy.body}</Text>
          <Pressable accessibilityRole="button" className="mt-stack min-h-[52px] items-center justify-center rounded-control bg-primary px-group active:opacity-80" onPress={refresh}>
            <Text className="text-[17px] font-semibold text-primary-foreground">Try again</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (!cards) {
    return (
      <View className="flex-1 bg-background">
        {header}
        <View className="mx-margin flex-1 gap-inset rounded-card bg-card p-inset" style={{ marginBottom: insets.bottom + 96 }}>
          <View className="h-[28px] w-2/3 rounded-control bg-muted" />
          <View className="h-[44px] rounded-control bg-muted" />
          <View className="h-[44px] rounded-control bg-muted" />
          <View className="h-[64px] w-1/2 rounded-control bg-muted" />
        </View>
      </View>
    );
  }

  if (shown.length === 0) {
    return (
      <View className="flex-1 bg-background">
        {header}
        <View className="flex-1 items-center justify-center gap-item px-group">
          <SymbolView {...symbolProps("checkmark.circle")} size={64} tintColor={colors.foreground} />
          <Text className="text-center text-[28px] font-bold text-foreground">All clear</Text>
          <Text className="text-center text-[17px] text-muted-foreground">
            {decided > 0 ? `${decided} decided just now. Nothing else is waiting.` : "Nothing is waiting for approval."}
          </Text>
          {failed.length > 0 ? <Text className="text-center text-[15px] text-destructive">Could not check: {failed.join(", ")}.</Text> : null}
          <Pressable accessibilityRole="button" className="mt-stack min-h-[52px] items-center justify-center rounded-control bg-secondary px-group active:opacity-70" onPress={refresh}>
            <Text className="text-[17px] font-semibold text-foreground">Check again</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const actions = current?.actions ?? [];
  const barHeight = 52 + 12 + 44 + 12;

  return (
    <View className="flex-1 bg-background">
      {header}
      {failed.length > 0 ? <Text className="px-margin pb-stack text-[13px] text-destructive">Could not check: {failed.join(", ")}.</Text> : null}
      <FlatList
        ref={list}
        data={shown}
        keyExtractor={(c) => c.key}
        horizontal
        pagingEnabled
        inverted
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        accessibilityLabel="Approval cards. Swipe right for the next card, left for the previous one."
        renderItem={({ item, index: i }) => (
          <ScrollView
            style={{ width }}
            contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: insets.bottom + barHeight + 24 }}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
          >
            <ApprovalCardView card={item} position={i + 1} total={shown.length} />
          </ScrollView>
        )}
      />

      <View className="absolute bottom-0 left-0 right-0 gap-item border-t-hairline border-border bg-background px-margin pt-item" style={{ paddingBottom: insets.bottom + 12 }}>
        <View className="flex-row gap-stack">
          {actions.map((a) => (
            <Pressable key={a.id} accessibilityRole="button"
              className={`min-h-[52px] flex-1 items-center justify-center rounded-control px-stack active:opacity-80 ${a.style === "primary" ? "bg-primary" : a.style === "destructive" ? "bg-destructive" : "bg-secondary"}`}
              onPress={() => { tick(); setSheetError(null); if (current) setPending({ card: current, action: a }); }}>
              <Text className={`text-center text-[15px] font-semibold ${a.style === "primary" ? "text-primary-foreground" : a.style === "destructive" ? "text-destructive-foreground" : "text-foreground"}`}>{a.label}</Text>
            </Pressable>
          ))}
          {current?.websiteOnly && siteUrl ? (
            <Pressable accessibilityRole="link" className="min-h-[52px] flex-1 items-center justify-center rounded-control bg-primary px-stack active:opacity-80" onPress={() => Linking.openURL(siteUrl)}>
              <Text className="text-center text-[15px] font-semibold text-primary-foreground">Open website</Text>
            </Pressable>
          ) : null}
        </View>
        <View className="flex-row items-center justify-between">
          <Pressable accessibilityRole="button" accessibilityLabel="Previous card" disabled={index === 0}
            className={`min-h-[44px] flex-row items-center gap-inline pr-item active:opacity-60 ${index === 0 ? "opacity-30" : ""}`} onPress={() => go(index - 1)}>
            <SymbolView {...symbolProps("chevron.left")} size={20} tintColor={colors.foreground} />
            <Text className="text-[15px] font-semibold text-foreground">Previous</Text>
          </Pressable>
          <Text className="text-[13px] text-muted-foreground">Swipe right for next</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Next card" disabled={index >= shown.length - 1}
            className={`min-h-[44px] flex-row items-center gap-inline pl-item active:opacity-60 ${index >= shown.length - 1 ? "opacity-30" : ""}`} onPress={() => go(index + 1)}>
            <Text className="text-[15px] font-semibold text-foreground">Next</Text>
            <SymbolView {...symbolProps("chevron.right")} size={20} tintColor={colors.foreground} />
          </Pressable>
        </View>
      </View>

      {pending ? (
        <DecisionSheet key={`${pending.card.key}:${pending.action.id}`} card={pending.card} action={pending.action} busy={busy} error={sheetError}
          onCancel={() => setPending(null)} onConfirm={confirm} />
      ) : null}
    </View>
  );
}
