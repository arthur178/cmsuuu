namespace CMS.API.Infrastructure;

/// <summary>
/// Complexity policy for a user-chosen password: length ≥ 8 and at least three of the four character
/// classes (uppercase / lowercase / digit / symbol). Kept alongside <see cref="PasswordHasher"/> so
/// the rule and the message live in one place; the frontend mirrors it for inline validation but the
/// backend is the authority.
/// </summary>
public static class PasswordPolicy
{
    public const int MinLength = 8;

    /// <summary>
    /// Bilingual rejection message shown verbatim in the UI when <see cref="IsValid"/> fails.
    /// </summary>
    public const string ComplexityMessage =
        "密碼長度至少需 8 碼，且內容須至少包含四種字元的其中三種：大寫英文／小寫英文／數字／符號 " +
        "(Password must be at least 8 characters and contain at least 3 of the 4 classes: " +
        "uppercase / lowercase / digit / symbol.)";

    /// <summary>
    /// True when <paramref name="password"/> is at least <see cref="MinLength"/> characters long and
    /// covers at least three of the four classes: uppercase, lowercase, digit, and symbol (any
    /// character that is neither a letter nor a digit).
    /// </summary>
    public static bool IsValid(string? password)
    {
        if (password is null || password.Length < MinLength) return false;

        bool hasUpper = false, hasLower = false, hasDigit = false, hasSymbol = false;
        foreach (var c in password)
        {
            if (char.IsUpper(c)) hasUpper = true;
            else if (char.IsLower(c)) hasLower = true;
            else if (char.IsDigit(c)) hasDigit = true;
            else hasSymbol = true;
        }

        var classes = (hasUpper ? 1 : 0) + (hasLower ? 1 : 0) + (hasDigit ? 1 : 0) + (hasSymbol ? 1 : 0);
        return classes >= 3;
    }
}
