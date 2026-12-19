import { useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, type TextInputInstance, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { readable } from "@/lib/layout";
import { signIn } from "@/lib/supabase-auth";
import { signInProblem } from "@/lib/format";
import { useThemeColors } from "@/lib/theme";

/** The app's only way in: the superadmin's existing website email and password. */
export function SignInForm() {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const passwordField = useRef<TextInputInstance>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (busy) return;
    const address = email.trim().toLowerCase();
    if (!address || !password) { setError("Enter your email and password."); return; }
    setBusy(true);
    setError(null);
    try {
      await signIn(address, password);
    } catch (e) {
      setError(signInProblem(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ ...readable, flexGrow: 1, justifyContent: "center", paddingHorizontal: 20, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }}
      >
        <View className="gap-inset">
          <View>
            <Text className="text-[13px] font-semibold uppercase tracking-widest text-muted-foreground">Gaonhae</Text>
            <Text className="text-[34px] font-bold leading-[41px] text-foreground">Approvals</Text>
            <Text className="mt-stack text-[17px] text-muted-foreground">Sign in with your superadmin account.</Text>
          </View>
          <View className="gap-item">
            <Input
              accessibilityLabel="Email"
              placeholder="Email"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              textContentType="username"
              autoComplete="email"
              returnKeyType="next"
              onSubmitEditing={() => passwordField.current?.focus()}
              className="min-h-[52px] text-[17px]"
            />
            <Input
              ref={passwordField}
              accessibilityLabel="Password"
              placeholder="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
              textContentType="password"
              autoComplete="current-password"
              returnKeyType="go"
              onSubmitEditing={submit}
              className="min-h-[52px] text-[17px]"
            />
          </View>
          {error ? <Text accessibilityRole="alert" className="text-[15px] text-destructive">{error}</Text> : null}
          <Pressable accessibilityRole="button" accessibilityState={{ busy }} disabled={busy}
            className="min-h-[52px] items-center justify-center rounded-control bg-primary px-group active:opacity-80" onPress={submit}>
            {busy ? <ActivityIndicator color={colors.primaryForeground} /> : <Text className="text-[17px] font-semibold text-primary-foreground">Sign in</Text>}
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
