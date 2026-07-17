/**
 * Password complexity policy, mirroring the backend `PasswordPolicy` so the Change Password form can
 * validate inline before it posts. The backend remains the authority — this is only a UX nicety.
 *
 * Rule: length ≥ 8 AND at least three of the four character classes — uppercase, lowercase, digit,
 * and symbol (any character that is neither a letter nor a digit).
 */

export const PASSWORD_MIN_LENGTH = 8;

/** Bilingual message shown when {@link meetsPasswordComplexity} fails — matches the backend text. */
export const PASSWORD_COMPLEXITY_MESSAGE =
  '密碼長度至少需 8 碼，且內容須至少包含四種字元的其中三種：大寫英文／小寫英文／數字／符號 ' +
  '(Password must be at least 8 characters and contain at least 3 of the 4 classes: ' +
  'uppercase / lowercase / digit / symbol.)';

/** True when `password` is ≥ 8 chars and covers at least three of the four character classes. */
export function meetsPasswordComplexity(password: string | null | undefined): boolean {
  if (!password || password.length < PASSWORD_MIN_LENGTH) return false;

  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasDigit = /[0-9]/.test(password);
  // Symbol = anything that is not a letter or a digit (mirrors the backend's !IsLetterOrDigit).
  const hasSymbol = /[^A-Za-z0-9]/.test(password);

  const classes = [hasUpper, hasLower, hasDigit, hasSymbol].filter(Boolean).length;
  return classes >= 3;
}
