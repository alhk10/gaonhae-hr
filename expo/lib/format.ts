// Display helpers shared by every screen. Dates follow the house format DD/MM/YYYY.

const SYMBOL: Record<string, string> = { SGD: "S$", AUD: "A$" };

export function money(amount: number, currency = "SGD"): string {
  const cents = Math.round(Math.abs(amount) * 100);
  const whole = Math.floor(cents / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const text = `${SYMBOL[currency] ?? `${currency} `}${whole}.${String(cents % 100).padStart(2, "0")}`;
  return amount < 0 && cents > 0 ? `-${text}` : text;
}

const two = (n: number) => String(n).padStart(2, "0");

export function date(value: string | null | undefined): string {
  if (!value) return "";
  // A plain calendar date carries no time zone, so it is shown as written.
  const plain = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (plain) return `${plain[3]}/${plain[2]}/${plain[1]}`;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export function dateTime(value: string | null | undefined): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return `${date(value)} ${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** The website's approval groups, in its order, each with one belt colour at the same strength. */
export const GROUPS: { key: string; label: string; color: string }[] = [
  { key: "students", label: "Students", color: "#2f8f57" },
  { key: "staff", label: "Staff", color: "#2f7fc0" },
  { key: "invoices", label: "Invoices", color: "#c2453f" },
  { key: "payments", label: "Payments", color: "#b0702a" },
  { key: "submissions", label: "Submissions", color: "#7f63bd" },
  { key: "messages", label: "Messages", color: "#268f8b" },
  { key: "notifications", label: "Notifications", color: "#5f7389" },
  { key: "inventory", label: "Inventory", color: "#7d8230" },
];
export const groupOf = (key: string) => GROUPS.find((g) => g.key === key) ?? { key, label: "Other", color: "#5f7389" };

/** Where the deck lands after the card at `index` is decided: the same place, or the new last card. */
export function indexAfterRemoval(index: number, remaining: number): number {
  return Math.max(0, Math.min(index, remaining - 1));
}

/** A plain sentence for a failed sign-in; never the raw error. */
export function signInProblem(error: unknown): string {
  const e = (error ?? {}) as { status?: number; code?: string; message?: string };
  const text = `${e.code ?? ""} ${e.message ?? ""}`.toLowerCase();
  if (text.includes("invalid") && (text.includes("credential") || text.includes("login"))) return "That email or password is not right.";
  if (e.status === 429 || text.includes("rate limit")) return "Too many attempts. Wait a minute and try again.";
  if (text.includes("not confirmed")) return "This email has not been confirmed yet.";
  return "Sign-in did not go through. Check the connection and try again.";
}
