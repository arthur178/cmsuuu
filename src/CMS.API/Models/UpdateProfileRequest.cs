namespace CMS.API.Models;

/// <summary>
/// Body of PUT /api/auth/profile. Deliberately carries only UserName — the UserId is taken from the
/// authenticated token, never the request, so a caller cannot rename another account. Roles are not
/// settable here either.
/// </summary>
public class UpdateProfileRequest
{
    public string UserName { get; set; } = string.Empty;
}
