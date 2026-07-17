using System.Text;
using CMS.API.Repositories;
using Microsoft.IdentityModel.Tokens;

namespace CMS.API.Infrastructure;

/// <summary>
/// Supplies the HMAC-SHA256 key JWT bearer validation checks tokens against. It is the same
/// <c>symmetricSecurityKey</c> the <see cref="Controllers.AuthController"/> signs tokens with —
/// read from SysConfig via <see cref="IAuthRepository.GetSigningKeyAsync"/> — so issue and
/// validation can never drift apart.
/// </summary>
public interface IJwtSigningKeyProvider
{
    /// <summary>The signing key, loaded once from SysConfig and cached for the process lifetime.</summary>
    SecurityKey GetSigningKey();
}

/// <summary>
/// Loads the signing key lazily on first token validation and caches it. Registered as a singleton;
/// it opens a short-lived scope to reach the scoped <see cref="IAuthRepository"/> because the key
/// lives in the database, not in configuration.
/// </summary>
public class JwtSigningKeyProvider(IServiceScopeFactory scopeFactory) : IJwtSigningKeyProvider
{
    private readonly Lock _gate = new();
    private SecurityKey? _cached;

    public SecurityKey GetSigningKey()
    {
        if (_cached is not null) return _cached;

        lock (_gate)
        {
            if (_cached is not null) return _cached;

            using var scope = scopeFactory.CreateScope();
            var repository = scope.ServiceProvider.GetRequiredService<IAuthRepository>();
            var key = repository.GetSigningKeyAsync().GetAwaiter().GetResult();

            _cached = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(key));
            return _cached;
        }
    }
}
