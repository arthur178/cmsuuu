namespace CMS.API.Models;

/// <summary>
/// Server-side credential record read from AppUser for the login check. Includes PasswordHash and
/// IsActive so the caller can verify the login; it never leaves the backend — the client only ever
/// sees <see cref="LoginResponse"/>.
/// </summary>
public class AuthUser
{
    public string UserId { get; set; } = string.Empty;
    public string UserName { get; set; } = string.Empty;
    public bool IsActive { get; set; }
    public string PasswordHash { get; set; } = string.Empty;

    /// <summary>RoleId of every AppUserRole row for this user; each becomes a role claim in the JWT.</summary>
    public List<string> RoleIds { get; set; } = [];
}
