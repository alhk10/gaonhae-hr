import { Pressable, View } from "react-native";

import { Text } from "@/components/ui/Text";

export function Row({ label, value, first }: { label: string; value: string; first?: boolean }) {
  return (
    <View className={`flex-row justify-between gap-item py-item ${first ? "" : "border-t-hairline border-border"}`}>
      <Text className="text-[15px] text-muted-foreground">{label}</Text>
      <Text className="flex-1 text-right text-[17px] text-foreground" style={{ fontVariant: ["tabular-nums"] }}>{value}</Text>
    </View>
  );
}

export function SectionTitle({ children }: { children: string }) {
  return <Text className="mb-item mt-group text-[13px] font-semibold uppercase tracking-wide text-muted-foreground">{children}</Text>;
}

export function Skeleton() {
  return (
    <View className="gap-item p-margin">
      <View className="h-[34px] w-2/3 rounded-control bg-muted" />
      <View className="h-[22px] w-1/3 rounded-control bg-muted" />
      <View className="mt-inset h-[160px] rounded-card bg-muted" />
    </View>
  );
}

export function LoadFailed({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <View className="items-center gap-item p-group">
      <Text className="text-center text-[17px] text-foreground">{what} could not be loaded.</Text>
      <Pressable accessibilityRole="button" className="min-h-[52px] items-center justify-center rounded-control bg-primary px-group active:opacity-80" onPress={onRetry}>
        <Text className="text-[17px] font-semibold text-primary-foreground">Try again</Text>
      </Pressable>
    </View>
  );
}
