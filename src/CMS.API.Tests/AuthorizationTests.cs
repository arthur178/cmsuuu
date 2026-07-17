using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using CMS.API.Infrastructure;
using CMS.API.Models;
using CMS.API.Repositories;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Moq;

namespace CMS.API.Tests;

/// <summary>
/// End-to-end authorization tests through the real HTTP pipeline (<see cref="WebApplicationFactory{TEntryPoint}"/>):
/// the global "authenticated user required" policy protects every controller, while AuthController
/// stays anonymous. The DB-backed repositories are swapped for mocks so no database is needed — the
/// mocked <see cref="IAuthRepository"/> also supplies the signing key JWT validation runs against.
/// </summary>
public class AuthorizationTests : IClassFixture<WebApplicationFactory<Program>>
{
    // ≥ 32 bytes so HMAC-SHA256 accepts it. Issue and validation share this exact key.
    private const string SigningKey = "test-signing-key-0123456789-abcdef";

    private readonly WebApplicationFactory<Program> _factory;
    private readonly Mock<IAppRoleRepository> _appRoles = new();
    private readonly Mock<IAuthRepository> _auth = new();

    public AuthorizationTests(WebApplicationFactory<Program> factory)
    {
        // /api/approles returns a payload once the request is authorized.
        _appRoles.Setup(r => r.GetAllAsync()).ReturnsAsync(
        [
            new AppRole { Pkid = 1, RoleId = "Admin", RoleName = "Administrator", PermissionLevel = 1 }
        ]);

        // The signing key JWT validation resolves through IJwtSigningKeyProvider → IAuthRepository.
        _auth.Setup(r => r.GetSigningKeyAsync()).ReturnsAsync(SigningKey);

        _factory = factory.WithWebHostBuilder(builder =>
            builder.ConfigureTestServices(services =>
            {
                services.RemoveAll<IAppRoleRepository>();
                services.AddScoped(_ => _appRoles.Object);
                services.RemoveAll<IAuthRepository>();
                services.AddScoped(_ => _auth.Object);
            }));
    }

    private static string TokenSignedWith(string key) =>
        new JwtTokenService().CreateToken("helen", "Helen", ["Admin"], key);

    // ---------- Protected endpoints require a valid bearer token ----------

    [Fact]
    public async Task ProtectedEndpoint_WithoutToken_Returns401()
    {
        var client = _factory.CreateClient();

        var response = await client.GetAsync("/api/approles");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task ProtectedEndpoint_WithMalformedToken_Returns401()
    {
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", "not-a-real-token");

        var response = await client.GetAsync("/api/approles");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task ProtectedEndpoint_WithTokenSignedByWrongKey_Returns401()
    {
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue(
            "Bearer", TokenSignedWith("a-different-key-that-is-at-least-32-bytes"));

        var response = await client.GetAsync("/api/approles");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task ProtectedEndpoint_WithValidToken_Returns200()
    {
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue(
            "Bearer", TokenSignedWith(SigningKey));

        var response = await client.GetAsync("/api/approles");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    // ---------- The profile endpoint is NOT anonymous (only Login is) ----------

    [Fact]
    public async Task UpdateProfile_WithoutToken_Returns401()
    {
        // [AllowAnonymous] sits on the Login action, not the controller, so this endpoint is still
        // protected by the global policy.
        var client = _factory.CreateClient();

        var response = await client.PutAsJsonAsync("/api/auth/profile", new { userName = "Whoever" });

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task UpdateProfile_WithValidToken_ReachesControllerAndUpdatesTheTokenUser()
    {
        // The token is issued for "helen"; the update must be keyed by that, not by any body value.
        _auth.Setup(r => r.UpdateUserNameAsync("helen", "Helen Chen")).ReturnsAsync(true);

        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue(
            "Bearer", TokenSignedWith(SigningKey));

        var response = await client.PutAsJsonAsync("/api/auth/profile",
            new { userId = "someone-else", userName = "Helen Chen" });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        _auth.Verify(r => r.UpdateUserNameAsync("helen", "Helen Chen"), Times.Once);
        _auth.Verify(r => r.UpdateUserNameAsync("someone-else", It.IsAny<string>()), Times.Never);
    }

    // ---------- AuthController login stays anonymous ----------

    [Fact]
    public async Task AuthLogin_WithoutToken_IsNot401_BecauseControllerIsAnonymous()
    {
        _auth.Setup(r => r.GetCredentialAsync("helen")).ReturnsAsync(new AuthUser
        {
            UserId = "helen",
            UserName = "Helen",
            IsActive = true,
            PasswordHash = PasswordHasher.HashSha256("secret"),
            RoleIds = ["Admin"]
        });

        var client = _factory.CreateClient();
        var response = await client.PostAsJsonAsync("/api/auth/login", new { userId = "helen", password = "secret" });

        // The request reaches the controller (no auth challenge) and succeeds with valid credentials.
        Assert.NotEqual(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task AuthLogin_WithBadCredentials_Returns401FromController_NotTheAuthMiddleware()
    {
        // No credential match → the controller's own generic 401, proving the endpoint was reachable
        // (the auth middleware would have rejected it before the controller ran).
        _auth.Setup(r => r.GetCredentialAsync("ghost")).ReturnsAsync((AuthUser?)null);

        var client = _factory.CreateClient();
        var response = await client.PostAsJsonAsync("/api/auth/login", new { userId = "ghost", password = "whatever" });

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        var body = await response.Content.ReadAsStringAsync();
        Assert.Contains("invalid credentials", body, StringComparison.OrdinalIgnoreCase);
    }
}
