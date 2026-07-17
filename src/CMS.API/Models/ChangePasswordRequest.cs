namespace CMS.API.Models;

/// <summary>
/// Body of POST /api/auth/change-password. Carries only the plaintext passwords the user typed — no
/// UserId (that comes from the token) and no hash (hashing happens server-side). None of these values
/// are ever echoed back.
/// </summary>
public class ChangePasswordRequest
{
    public string CurrentPassword { get; set; } = string.Empty;
    public string NewPassword { get; set; } = string.Empty;
    public string ConfirmNewPassword { get; set; } = string.Empty;
}
