namespace CMS.API.Models;

/// <summary>
/// User profile returned on a successful login. Deliberately carries no PasswordHash —
/// only the identity fields plus the signed access token.
/// </summary>
public class LoginResponse
{
    public string UserId { get; set; } = string.Empty;
    public string UserName { get; set; } = string.Empty;
    public string AccessToken { get; set; } = string.Empty;
}
