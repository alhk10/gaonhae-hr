import { Link } from "expo-router";
import { Pressable, View } from "react-native";

import { Text } from "@/components/ui/Text";
import type { ListApprovalsOutput } from "@/lib/api.gen";
import { dateTime, groupOf, money } from "@/lib/format";
import { useAppColorScheme, useThemeColors } from "@/lib/theme";

export type Approval = ListApprovalsOutput["cards"][number];

/** One request as a paper chit: a belt-coloured band naming its pile, then everything needed to decide. */
export function ApprovalCardView({ card, position, total }: { card: Approval; position: number; total: number }) {
  const group = groupOf(card.group);
  const colors = useThemeColors();
  const dark = useAppColorScheme() === "dark";
  const strong = card.money.find((m) => m.strong);
  const rest = card.money.filter((m) => !m.strong);
  const meta = [card.branch, card.requestedBy, dateTime(card.requestedAt)].filter(Boolean).join(" · ");

  return (
    <View className="overflow-hidden rounded-card bg-card" style={dark ? { borderWidth: 1, borderColor: colors.border } : { boxShadow: `0 1px 2px ${colors.foreground}10, 0 8px 24px ${colors.foreground}14` }}>
      <View className="flex-row items-center justify-between px-inset py-item" style={{ backgroundColor: group.color }}>
        <Text className="text-[13px] font-bold uppercase tracking-widest text-white">{group.label}</Text>
        <Text className="text-[13px] font-semibold text-white" style={{ fontVariant: ["tabular-nums"] }}>
          {position} of {total}
        </Text>
      </View>

      <View className="gap-inset p-inset">
        <View className="gap-inline">
          <Text className="text-[28px] font-bold leading-[34px] text-foreground">{card.title}</Text>
          {card.summary ? <Text className="text-[15px] leading-[21px] text-muted-foreground">{card.summary}</Text> : null}
        </View>

        {card.studentName || card.invoiceNumber ? (
          <View className="gap-stack">
            {card.studentName ? (
              card.studentId ? (
                <Link href={{ pathname: "/student/[id]", params: { id: card.studentId } }} asChild>
                  <Pressable accessibilityRole="link" accessibilityLabel={`Open student ${card.studentName}`} className="min-h-[44px] flex-row items-center justify-between rounded-control bg-secondary px-item active:opacity-70">
                    <Text className="flex-1 text-[17px] font-bold text-foreground">{card.studentName}</Text>
                    <Text className="text-[15px] font-semibold text-foreground">Student ›</Text>
                  </Pressable>
                </Link>
              ) : (
                <Text className="text-[17px] font-bold text-foreground">{card.studentName}</Text>
              )
            ) : null}
            {card.invoiceNumber ? (
              card.invoiceId ? (
                <Link href={{ pathname: "/invoice/[id]", params: { id: card.invoiceId } }} asChild>
                  <Pressable accessibilityRole="link" accessibilityLabel={`Open invoice ${card.invoiceNumber}`} className="min-h-[44px] flex-row items-center justify-between rounded-control bg-secondary px-item active:opacity-70">
                    <Text className="flex-1 text-[17px] font-semibold text-foreground" style={{ fontVariant: ["tabular-nums"] }}>{card.invoiceNumber}</Text>
                    <Text className="text-[15px] font-semibold text-foreground">Invoice ›</Text>
                  </Pressable>
                </Link>
              ) : (
                <Text className="text-[17px] font-semibold text-foreground">{card.invoiceNumber}</Text>
              )
            ) : null}
          </View>
        ) : null}

        {card.money.length > 0 ? (
          <View className="gap-stack">
            {strong ? (
              <View>
                <Text className="text-[13px] font-semibold uppercase tracking-wide text-muted-foreground">{strong.label}</Text>
                <Text className="text-[34px] font-bold leading-[41px] text-foreground" style={{ fontVariant: ["tabular-nums"] }}>
                  {money(strong.amount, card.currency)}
                </Text>
              </View>
            ) : null}
            {rest.map((m, i) => (
              <View key={m.label} className={`flex-row items-baseline justify-between py-stack ${i > 0 || strong ? "border-t-hairline border-border" : ""}`}>
                <Text className="flex-1 text-[15px] text-muted-foreground">{m.label}</Text>
                <Text className="text-[17px] font-semibold text-foreground" style={{ fontVariant: ["tabular-nums"] }}>{money(m.amount, card.currency)}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {card.details.length > 0 ? (
          <View>
            {card.details.map((d, i) => (
              <View key={d.label} className={`flex-row justify-between gap-item py-stack ${i > 0 ? "border-t-hairline border-border" : ""}`}>
                <Text className="text-[15px] text-muted-foreground">{d.label}</Text>
                <Text className="flex-1 text-right text-[15px] text-foreground">{d.value}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {card.note ? (
          <View className="gap-inline">
            <Text className="text-[13px] font-semibold uppercase tracking-wide text-muted-foreground">Note</Text>
            <Text className="text-[17px] leading-[22px] text-foreground">{card.note}</Text>
          </View>
        ) : null}

        {meta ? <Text className="text-[13px] text-muted-foreground">{meta}</Text> : null}

        {card.websiteOnly ? (
          <View className="rounded-control bg-secondary p-item">
            <Text className="text-[15px] leading-[21px] text-foreground">{card.websiteOnly}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}
