using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.IdentityModel.Tokens;

namespace CMS.API.Infrastructure;

public interface ITokenService
{
    /// <summary>
    /// Builds a signed JWT access token for the user. It carries UserId and UserName claims plus one
    /// role claim per role id, and expires <see cref="JwtTokenService.TokenLifetime"/> after issue.
    /// The <paramref name="signingKey"/> is the HMAC-SHA256 secret (UTF-8, ≥ 32 bytes / 256 bits).
    /// </summary>
    string CreateToken(string userId, string userName, IEnumerable<string> roleIds, string signingKey);
}

/// <summary>Issues HS256-signed JWTs. Stateless — safe to register as a singleton.</summary>
public class JwtTokenService : ITokenService
{
    /// <summary>Access-token lifetime: the token expires 24 hours after it is issued.</summary>
    public static readonly TimeSpan TokenLifetime = TimeSpan.FromHours(24);

    public string CreateToken(string userId, string userName, IEnumerable<string> roleIds, string signingKey)
    {
        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, userId),
            new("UserId", userId),
            new("UserName", userName),
        };
        claims.AddRange(roleIds.Select(roleId => new Claim(ClaimTypes.Role, roleId)));

        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(signingKey));
        var credentials = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

        var issuedAt = DateTime.UtcNow;
        var token = new JwtSecurityToken(
            claims: claims,
            notBefore: issuedAt,
            expires: issuedAt.Add(TokenLifetime),
            signingCredentials: credentials);

        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}
