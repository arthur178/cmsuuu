namespace CMS.API.Models;

/// <summary>
/// Returned by PUT /api/auth/profile after a successful update. Echoes the identity the change was
/// applied to (UserId taken from the token) plus the saved UserName, so the client can refresh its
/// stored session without re-issuing the token.
/// </summary>
public class ProfileResponse
{
    public string UserId { get; set; } = string.Empty;
    public string UserName { get; set; } = string.Empty;
}
