import { Link, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";

import { LoadFailed, Row, SectionTitle, Skeleton } from "@/components/SummaryParts";
import { Text } from "@/components/ui/Text";
import { getStudentSummary, type GetStudentSummaryOutput } from "@/lib/api.gen";
import { date, money } from "@/lib/format";

export default function StudentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [data, setData] = useState<GetStudentSummaryOutput | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    setFailed(false);
    getStudentSummary({ id }).then(setData).catch(() => setFailed(true));
  }, [id]);
  useEffect(load, [load]);

  return (
    <ScrollView className="flex-1 bg-background" contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ paddingBottom: 48 }}>
      {failed ? <LoadFailed what="This student" onRetry={load} /> : !data ? <Skeleton /> : (
        <View className="px-margin pt-inset">
          <Text className="text-[28px] font-bold leading-[34px] text-foreground">{data.name}</Text>
          <Text className="mt-inline text-[15px] text-muted-foreground">{[data.branch, data.status].filter(Boolean).join(" · ")}</Text>

          <View className="mt-inset rounded-card bg-card px-inset">
            <Row first label="Belt" value={data.belt || "No belt"} />
            {data.dateOfBirth ? <Row label="Date of birth" value={date(data.dateOfBirth)} /> : null}
            {data.phone ? <Row label="Phone" value={data.phone} /> : null}
            {data.email ? <Row label="Email" value={data.email} /> : null}
            <Row label="Credit" value={money(data.credit, data.currency)} />
          </View>

          <SectionTitle>Recent invoices</SectionTitle>
          {data.invoices.length === 0 ? <Text className="text-[15px] text-muted-foreground">No invoices yet.</Text> : (
            <View className="rounded-card bg-card px-inset">
              {data.invoices.map((inv, i) => (
                <Link key={inv.id} href={{ pathname: "/invoice/[id]", params: { id: inv.id } }} asChild>
                  <Pressable accessibilityRole="link" accessibilityLabel={`Open invoice ${inv.number}`} className={`min-h-[56px] flex-row items-center justify-between gap-item py-stack active:opacity-60 ${i > 0 ? "border-t-hairline border-border" : ""}`}>
                    <View className="flex-1">
                      <Text className="text-[17px] font-semibold text-foreground" style={{ fontVariant: ["tabular-nums"] }}>{inv.number}</Text>
                      <Text className="text-[13px] text-muted-foreground">{[date(inv.issueDate), inv.status].filter(Boolean).join(" · ")}</Text>
                    </View>
                    <View className="items-end">
                      <Text className="text-[17px] text-foreground" style={{ fontVariant: ["tabular-nums"] }}>{money(inv.total, data.currency)}</Text>
                      {inv.balance > 0.009 ? <Text className="text-[13px] text-destructive">Due {money(inv.balance, data.currency)}</Text> : null}
                    </View>
                  </Pressable>
                </Link>
              ))}
            </View>
          )}
        </View>
      )}
    </ScrollView>
  );
}
