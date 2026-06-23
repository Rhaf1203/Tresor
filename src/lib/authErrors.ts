// Supabase auth errors are mostly readable but sometimes technical
// ("AuthRetryableFetchError: fetch failed"). Map the common ones to
// plain language that also says what to do next.

const FRIENDLY: [RegExp, string][] = [
  [/invalid login credentials/i,            "Email or password is incorrect."],
  [/email not confirmed/i,                  "Confirm your email first — check your inbox for the confirmation link."],
  [/already registered|already exists/i,    "An account with this email already exists. Try logging in instead."],
  [/password should be at least/i,          "Password is too short — use at least 8 characters."],
  [/should be different|same.*password/i,   "The new password must be different from your current one."],
  [/rate limit|too many requests/i,         "Too many attempts. Wait a minute, then try again."],
  [/fetch|network|connect|timeout/i,        "Could not connect. Check your internet connection and try again."],
];

export function friendlyAuthError(
  raw: string | null | undefined,
  fallback = "Something went wrong. Try again.",
): string {
  if (!raw) return fallback;
  for (const [pattern, message] of FRIENDLY) {
    if (pattern.test(raw)) return message;
  }
  // Short, human-looking messages pass through; anything technical falls back
  return raw.length <= 90 && !/[{}<>_\\]/.test(raw) ? raw : fallback;
}
