/** Refreshes /access data (react-query) automatically after any successful Supabase write. */
import type { QueryClient } from '@tanstack/react-query';

const WRITE_RPC = /(^|_)(set|save|upsert|update|delete|add|remove|mark|create|insert|verify|approve|reject|refund|match|unmatch|convert|move|toggle|resolve|submit|edit|record|apply|cancel|assign|issue|link|unlink|log|copy)(_|$)/;
const READ_RPC = /^(get|list|search|check|_)|(_|^)(status|statuses|list|search|lookup|week|students|settings|dues)$/;

const WRITE_FUNCTIONS = ['scan-payment-proof', 'student-certificate', 'anext-email-sync', 'hello-student-photo', 'documents-ai-match', 'auth-admin'];

/** True when a request to Supabase changes data. */
export function isSupabaseWrite(url: string, method: string): boolean {
  const m = (method || 'GET').toUpperCase();
  const rpc = url.match(/\/rest\/v1\/rpc\/([a-z0-9_]+)/i);
  if (rpc) {
    const name = rpc[1]!.toLowerCase();
    if (/^get_|^list_|^search_|_context$|(^|_)get(_|$)|^match_student_by_identity$/.test(name)) return false;
    return WRITE_RPC.test(name) && !(READ_RPC.test(name) && !/(^|_)(set|save|upsert|delete|mark|add|remove|update|copy)(_|$)/.test(name));
  }
  if (/\/rest\/v1\//.test(url)) return m === 'POST' || m === 'PATCH' || m === 'DELETE' || m === 'PUT';
  // Background services: only those that change what the lists show. Signing proof links, emails and
  // tokens are not saves; treating them as saves made the page reload itself in a loop.
  const fn = url.match(/\/functions\/v1\/([a-z0-9-]+)/i);
  if (fn) return m === 'POST' && WRITE_FUNCTIONS.includes(fn[1]!.toLowerCase());
  return false;
}

/** Figures that are slow to rebuild; they reload only after saves that can change fees. */
export const SLOW_FIGURE_KEYS = ['access-student-payment-summary', 'public-student-counts-by-month'];
const UNRELATED_TO_FEES = /seen|notice|note|attendance|lesson|score|certificate|password|collect|timetable|sms/;

/**
 * What a request should refresh on /access: nothing (reads, and "mark as seen" which updates its own list),
 * the lists only, or everything including the slow fee figures.
 */
export function refreshScope(url: string, method: string): 'none' | 'lists' | 'all' {
  if (!isSupabaseWrite(url, method)) return 'none';
  const target = (url.match(/\/(?:rest|functions)\/v1\/(?:rpc\/)?([a-z0-9_-]+)/i)?.[1] || '').toLowerCase();
  if (/mark_seen|seen_many|^public_collect_guards_items$|guards_product_branch_setting|^log_(booking|security)|password_to_history|email_sent|email_portal/.test(target)) return 'none';
  return UNRELATED_TO_FEES.test(target) ? 'lists' : 'all';
}

const SUPABASE_URL = 'https://qwdcbfnuywgubumlgscy.supabase.co';
let client: QueryClient | null = null;
/** Called from App once the QueryClient exists. */
export function setAccessAutoRefreshClient(qc: QueryClient) { client = qc; }

// Patch fetch at import time (main.tsx imports this first) so the Supabase client picks it up.
if (typeof window !== 'undefined' && !(window as any).__accessAutoRefresh) {
  (window as any).__accessAutoRefresh = true;
  const orig = window.fetch.bind(window);
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pendingAll = false;
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const res = await orig(input, init);
    try {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      const method = init?.method || (input instanceof Request ? input.method : 'GET');
      if (res.ok && client && url.startsWith(SUPABASE_URL) && window.location.pathname.startsWith('/access')) {
        const scope = refreshScope(url, method);
        if (scope !== 'none') {
          if (scope === 'all') pendingAll = true;
          if (timer) clearTimeout(timer);
          timer = setTimeout(() => {
            timer = null;
            const all = pendingAll; pendingAll = false;
            client?.invalidateQueries(all ? undefined : { predicate: (q) => !SLOW_FIGURE_KEYS.includes(String(q.queryKey[0])) });
          }, 400);
        }
      }
    } catch { /* never break requests */ }
    return res;
  };
}
