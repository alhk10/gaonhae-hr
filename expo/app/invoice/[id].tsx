import { Link, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";

import { LoadFailed, Row, SectionTitle, Skeleton } from "@/components/SummaryParts";
import { Text } from "@/components/ui/Text";
import { getInvoiceSummary, type GetInvoiceSummaryOutput } from "@/lib/api.gen";
import { date, money } from "@/lib/format";

export default function InvoiceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [data, setData] = useState<GetInvoiceSummaryOutput | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    setFailed(false);
    getInvoiceSummary({ id }).then(setData).catch(() => setFailed(true));
  }, [id]);
  useEffect(load, [load]);

  return (
    <ScrollView className="flex-1 bg-background" contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ paddingBottom: 48 }}>
      {failed ? <LoadFailed what="This invoice" onRetry={load} /> : !data ? <Skeleton /> : (
        <View className="px-margin pt-inset">
          <Text className="text-[28px] font-bold leading-[34px] text-foreground" style={{ fontVariant: ["tabular-nums"] }}>{data.number}</Text>
          <Text className="mt-inline text-[15px] text-muted-foreground">{[data.branch, data.status?.replace(/_/g, " ")].filter(Boolean).join(" · ")}</Text>

          {data.studentName ? (
            data.studentId ? (
              <Link href={{ pathname: "/student/[id]", params: { id: data.studentId } }} asChild>
                <Pressable accessibilityRole="link" accessibilityLabel={`Open student ${data.studentName}`} className="mt-inset min-h-[44px] flex-row items-center justify-between rounded-control bg-secondary px-item active:opacity-70">
                  <Text className="flex-1 text-[17px] font-bold text-foreground">{data.studentName}</Text>
                  <Text className="text-[15px] font-semibold text-foreground">Student ›</Text>
                </Pressable>
              </Link>
            ) : <Text className="mt-inset text-[17px] font-bold text-foreground">{data.studentName}</Text>
          ) : null}

          <View className="mt-inset">
            <Text className="text-[13px] font-semibold uppercase tracking-wide text-muted-foreground">Balance due</Text>
            <Text className="text-[34px] font-bold leading-[41px] text-foreground" style={{ fontVariant: ["tabular-nums"] }}>{money(data.balance, data.currency)}</Text>
          </View>

          <SectionTitle>Items</SectionTitle>
          <View className="rounded-card bg-card px-inset">
            {data.items.length === 0 ? <Text className="py-item text-[15px] text-muted-foreground">No items.</Text> : data.items.map((it, i) => (
              <View key={i} className={`flex-row justify-between gap-item py-item ${i > 0 ? "border-t-hairline border-border" : ""}`}>
                <Text className="flex-1 text-[15px] text-foreground">{it.description}{it.quantity !== 1 ? ` × ${it.quantity}` : ""}</Text>
                <Text className="text-[17px] text-foreground" style={{ fontVariant: ["tabular-nums"] }}>{money(it.total, data.currency)}</Text>
              </View>
            ))}
          </View>

          <SectionTitle>Totals</SectionTitle>
          <View className="rounded-card bg-card px-inset">
            <Row first label="Subtotal" value={money(data.subtotal, data.currency)} />
            {data.discount > 0.009 ? <Row label="Discount" value={money(-data.discount, data.currency)} /> : null}
            <Row label="GST" value={money(data.tax, data.currency)} />
            <Row label="Total" value={money(data.total, data.currency)} />
            <Row label="Paid" value={money(data.paid, data.currency)} />
            <Row label="Issued" value={date(data.issueDate)} />
            {data.dueDate ? <Row label="Due" value={date(data.dueDate)} /> : null}
          </View>

          <SectionTitle>Payments</SectionTitle>
          {data.payments.length === 0 ? <Text className="text-[15px] text-muted-foreground">No payments recorded.</Text> : (
            <View className="rounded-card bg-card px-inset">
              {data.payments.map((p, i) => (
                <View key={i} className={`flex-row items-center justify-between gap-item py-item ${i > 0 ? "border-t-hairline border-border" : ""}`}>
                  <View className="flex-1">
                    <Text className="text-[15px] font-semibold text-foreground">{[p.method, p.number].filter(Boolean).join(" · ") || "Payment"}</Text>
                    <Text className="text-[13px] text-muted-foreground">{[date(p.date), p.status || "pending"].filter(Boolean).join(" · ")}</Text>
                  </View>
                  <Text className="text-[17px] text-foreground" style={{ fontVariant: ["tabular-nums"] }}>{money(p.amount, data.currency)}</Text>
                </View>
              ))}
            </View>
          )}
        </View>
      )}
    </ScrollView>
  );
}
