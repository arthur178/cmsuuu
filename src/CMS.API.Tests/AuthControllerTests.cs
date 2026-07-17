using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text.Json;
using CMS.API.Controllers;
using CMS.API.Infrastructure;
using CMS.API.Models;
using CMS.API.Repositories;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Moq;

namespace CMS.API.Tests;

public class AuthControllerTests
{
    // ≥ 32 bytes so HMAC-SHA256 accepts it, same shape as the real symmetricSecurityKey.
    private const string SigningKey = "test-signing-key-0123456789-abcdef";

    // The stored PasswordHash is produced by the same hasher the backend uses on write.
    private static readonly string SecretHash = PasswordHasher.HashSha256("secret");

    private readonly Mock<IAuthRepository> _repo = new(MockBehavior.Strict);
    private readonly JwtTokenService _tokens = new();

    private AuthController CreateController() => new(_repo.Object, _tokens);

    /// <summary>
    /// A controller whose User is authenticated as <paramref name="userId"/> (via the same "UserId"
    /// claim the JWT carries). Pass null to model a request with no UserId claim.
    /// </summary>
    private AuthController CreateController(string? userId)
    {
        var claims = userId is null ? [] : new[] { new Claim("UserId", userId) };
        var principal = new ClaimsPrincipal(new ClaimsIdentity(claims, "TestAuth"));
        return new(_repo.Object, _tokens)
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext { User = principal }
            }
        };
    }

    private static AuthUser Credential(bool active = true, List<string>? roleIds = null) => new()
    {
        UserId = "helen",
        UserName = "Helen",
        IsActive = active,
        PasswordHash = SecretHash,
        RoleIds = roleIds ?? []
    };

    private static LoginRequest Login(string userId = "helen", string password = "secret")
        => new() { UserId = userId, Password = password };

    private static void AssertUnauthorizedGeneric(ActionResult<LoginResponse> result)
    {
        var unauthorized = Assert.IsType<UnauthorizedObjectResult>(result.Result);
        Assert.Equal(401, unauthorized.StatusCode);

        // The message must not reveal which check failed.
        var message = unauthorized.Value?.ToString() ?? string.Empty;
        Assert.DoesNotContain("password", message, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("active", message, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("exist", message, StringComparison.OrdinalIgnoreCase);
    }

    // ---------- Success ----------

    [Fact]
    public async Task Login_ValidActiveUser_ReturnsProfileWithAccessToken()
    {
        _repo.Setup(r => r.GetCredentialAsync("helen")).ReturnsAsync(Credential(roleIds: ["Admin", "User"]));
        _repo.Setup(r => r.GetSigningKeyAsync()).ReturnsAsync(SigningKey);

        var result = await CreateController().Login(Login());

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        var payload = Assert.IsType<LoginResponse>(ok.Value);
        Assert.Equal("helen", payload.UserId);
        Assert.Equal("Helen", payload.UserName);
        Assert.False(string.IsNullOrWhiteSpace(payload.AccessToken));
    }

    // ---------- Failures (all 401, all generic) ----------

    [Fact]
    public async Task Login_WrongPassword_Returns401AndDoesNotIssueToken()
    {
        _repo.Setup(r => r.GetCredentialAsync("helen")).ReturnsAsync(Credential());

        var result = await CreateController().Login(Login(password: "wrong"));

        AssertUnauthorizedGeneric(result);
        // Strict mock: never touches the signing key when auth fails.
        _repo.Verify(r => r.GetSigningKeyAsync(), Times.Never);
    }

    [Fact]
    public async Task Login_UnknownUserId_Returns401()
    {
        _repo.Setup(r => r.GetCredentialAsync("ghost")).ReturnsAsync((AuthUser?)null);

        var result = await CreateController().Login(Login(userId: "ghost"));

        AssertUnauthorizedGeneric(result);
        _repo.Verify(r => r.GetSigningKeyAsync(), Times.Never);
    }

    [Fact]
    public async Task Login_InactiveUser_Returns401()
    {
        _repo.Setup(r => r.GetCredentialAsync("helen")).ReturnsAsync(Credential(active: false));

        var result = await CreateController().Login(Login());

        AssertUnauthorizedGeneric(result);
        _repo.Verify(r => r.GetSigningKeyAsync(), Times.Never);
    }

    // ---------- Token contents ----------

    [Fact]
    public async Task Login_IssuedToken_CarriesRoleAndIdentityClaims()
    {
        _repo.Setup(r => r.GetCredentialAsync("helen")).ReturnsAsync(Credential(roleIds: ["Admin", "User"]));
        _repo.Setup(r => r.GetSigningKeyAsync()).ReturnsAsync(SigningKey);

        var result = await CreateController().Login(Login());

        var payload = Assert.IsType<LoginResponse>(Assert.IsType<OkObjectResult>(result.Result).Value);
        var jwt = new JwtSecurityTokenHandler().ReadJwtToken(payload.AccessToken);

        var roles = jwt.Claims.Where(c => c.Type == ClaimTypes.Role).Select(c => c.Value).ToList();
        Assert.Equal(new[] { "Admin", "User" }, roles);

        Assert.Equal("helen", jwt.Claims.Single(c => c.Type == "UserId").Value);
        Assert.Equal("Helen", jwt.Claims.Single(c => c.Type == "UserName").Value);
    }

    [Fact]
    public async Task Login_IssuedToken_ExpiresAbout24HoursAfterIssue()
    {
        _repo.Setup(r => r.GetCredentialAsync("helen")).ReturnsAsync(Credential());
        _repo.Setup(r => r.GetSigningKeyAsync()).ReturnsAsync(SigningKey);

        var before = DateTime.UtcNow;
        var result = await CreateController().Login(Login());
        var after = DateTime.UtcNow;

        var payload = Assert.IsType<LoginResponse>(Assert.IsType<OkObjectResult>(result.Result).Value);
        var jwt = new JwtSecurityTokenHandler().ReadJwtToken(payload.AccessToken);

        // Lifetime is exactly 24h (nbf/exp are whole unix seconds derived from the same instant).
        Assert.Equal(TimeSpan.FromHours(24), jwt.ValidTo - jwt.ValidFrom);

        // And expiry sits ~24h from "now", within the call window (allow 1s of clock truncation).
        Assert.InRange(jwt.ValidTo,
            before.AddHours(24).AddSeconds(-1),
            after.AddHours(24).AddSeconds(1));
    }

    // ---------- PasswordHash must never leak ----------

    [Fact]
    public async Task Login_Response_NeverContainsPasswordHash()
    {
        _repo.Setup(r => r.GetCredentialAsync("helen")).ReturnsAsync(Credential(roleIds: ["Admin"]));
        _repo.Setup(r => r.GetSigningKeyAsync()).ReturnsAsync(SigningKey);

        var result = await CreateController().Login(Login());

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        Assert.IsType<LoginResponse>(ok.Value);

        var json = JsonSerializer.Serialize(ok.Value);
        Assert.DoesNotContain("PasswordHash", json, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain(SecretHash, json, StringComparison.Ordinal);
    }

    // ---------- UpdateProfile (PUT /api/auth/profile) ----------

    [Fact]
    public async Task UpdateProfile_UpdatesUserNameForTheJwtUser()
    {
        _repo.Setup(r => r.UpdateUserNameAsync("helen", "Helen Chen")).ReturnsAsync(true);

        var result = await CreateController("helen").UpdateProfile(new UpdateProfileRequest { UserName = "Helen Chen" });

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        var payload = Assert.IsType<ProfileResponse>(ok.Value);
        Assert.Equal("helen", payload.UserId);
        Assert.Equal("Helen Chen", payload.UserName);
        _repo.Verify(r => r.UpdateUserNameAsync("helen", "Helen Chen"), Times.Once);
    }

    [Fact]
    public async Task UpdateProfile_TakesUserIdFromTheToken_NotAnythingInTheBody()
    {
        // UpdateProfileRequest has no UserId field, so a body cannot carry one. Even so, prove the
        // update is keyed by the token's user ("helen") — never a value a caller could supply.
        _repo.Setup(r => r.UpdateUserNameAsync("helen", "Renamed")).ReturnsAsync(true);

        // The extra "userId" property here is deliberately non-binding; only UserName is bound.
        // Case-insensitive to mirror ASP.NET's JSON model binding.
        var request = JsonSerializer.Deserialize<UpdateProfileRequest>(
            """{ "userId": "someone-else", "userName": "Renamed" }""",
            new JsonSerializerOptions { PropertyNameCaseInsensitive = true })!;

        var result = await CreateController("helen").UpdateProfile(request);

        var payload = Assert.IsType<ProfileResponse>(Assert.IsType<OkObjectResult>(result.Result).Value);
        Assert.Equal("helen", payload.UserId);
        // Never keyed by the "someone-else" id from the payload.
        _repo.Verify(r => r.UpdateUserNameAsync("helen", "Renamed"), Times.Once);
        _repo.Verify(r => r.UpdateUserNameAsync("someone-else", It.IsAny<string>()), Times.Never);
    }

    [Fact]
    public async Task UpdateProfile_TrimsUserNameBeforeSaving()
    {
        _repo.Setup(r => r.UpdateUserNameAsync("helen", "Helen Chen")).ReturnsAsync(true);

        var result = await CreateController("helen").UpdateProfile(new UpdateProfileRequest { UserName = "  Helen Chen  " });

        var payload = Assert.IsType<ProfileResponse>(Assert.IsType<OkObjectResult>(result.Result).Value);
        Assert.Equal("Helen Chen", payload.UserName);
        _repo.Verify(r => r.UpdateUserNameAsync("helen", "Helen Chen"), Times.Once);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("\t")]
    public async Task UpdateProfile_EmptyOrWhitespaceUserName_Returns400AndDoesNotUpdate(string userName)
    {
        var result = await CreateController("helen").UpdateProfile(new UpdateProfileRequest { UserName = userName });

        Assert.IsType<BadRequestObjectResult>(result.Result);
        // Strict mock: an invalid name never reaches the repository.
        _repo.Verify(r => r.UpdateUserNameAsync(It.IsAny<string>(), It.IsAny<string>()), Times.Never);
    }

    [Fact]
    public async Task UpdateProfile_NoUserIdClaim_Returns401AndDoesNotUpdate()
    {
        var result = await CreateController(userId: null).UpdateProfile(new UpdateProfileRequest { UserName = "Helen" });

        Assert.IsType<UnauthorizedResult>(result.Result);
        _repo.Verify(r => r.UpdateUserNameAsync(It.IsAny<string>(), It.IsAny<string>()), Times.Never);
    }

    [Fact]
    public async Task UpdateProfile_UnknownUser_Returns404()
    {
        _repo.Setup(r => r.UpdateUserNameAsync("ghost", "Ghost")).ReturnsAsync(false);

        var result = await CreateController("ghost").UpdateProfile(new UpdateProfileRequest { UserName = "Ghost" });

        Assert.IsType<NotFoundResult>(result.Result);
    }

    // ---------- ChangePassword (POST /api/auth/change-password) ----------

    private static ChangePasswordRequest ChangePw(
        string current = "secret", string next = "NewPass1!", string? confirm = null)
        => new() { CurrentPassword = current, NewPassword = next, ConfirmNewPassword = confirm ?? next };

    private static string BadRequestMessage(IActionResult result)
        => Assert.IsType<BadRequestObjectResult>(result).Value?.ToString() ?? string.Empty;

    [Fact]
    public async Task ChangePassword_ValidChange_SetsHashToSha256OfNew_AndStampsUpdatedTime()
    {
        _repo.Setup(r => r.GetCredentialAsync("helen")).ReturnsAsync(Credential());
        // UpdatePasswordAsync stamps PasswordUpdatedTime = SYSUTCDATETIME() in SQL; here we assert the
        // controller delegates to it with exactly SHA256(new password).
        _repo.Setup(r => r.UpdatePasswordAsync("helen", PasswordHasher.HashSha256("NewPass1!")))
             .ReturnsAsync(true);

        var result = await CreateController("helen").ChangePassword(ChangePw(next: "NewPass1!"));

        Assert.IsType<NoContentResult>(result);
        _repo.Verify(r => r.UpdatePasswordAsync("helen", PasswordHasher.HashSha256("NewPass1!")), Times.Once);
    }

    [Fact]
    public async Task ChangePassword_WrongCurrentPassword_Returns400AndChangesNothing()
    {
        _repo.Setup(r => r.GetCredentialAsync("helen")).ReturnsAsync(Credential());

        var result = await CreateController("helen").ChangePassword(ChangePw(current: "wrong"));

        Assert.IsType<BadRequestObjectResult>(result);
        // Strict mock: a failed current-password check never reaches the password write.
        _repo.Verify(r => r.UpdatePasswordAsync(It.IsAny<string>(), It.IsAny<string>()), Times.Never);
    }

    [Theory]
    [InlineData("Aa1!")]        // all four classes but only 4 chars — too short
    [InlineData("Aa1!Aa")]      // still under 8
    public async Task ChangePassword_NewPasswordTooShort_Returns400WithComplexityMessage(string weak)
    {
        _repo.Setup(r => r.GetCredentialAsync("helen")).ReturnsAsync(Credential());

        var result = await CreateController("helen").ChangePassword(ChangePw(next: weak));

        Assert.Equal(PasswordPolicy.ComplexityMessage, BadRequestMessage(result));
        _repo.Verify(r => r.UpdatePasswordAsync(It.IsAny<string>(), It.IsAny<string>()), Times.Never);
    }

    [Theory]
    [InlineData("alllowercase")]     // 1 class (lower)
    [InlineData("ALLUPPERCASE")]     // 1 class (upper)
    [InlineData("lowerUPPER")]       // 2 classes (lower + upper)
    [InlineData("password123")]      // 2 classes (lower + digit)
    public async Task ChangePassword_NewPasswordTooFewClasses_Returns400WithComplexityMessage(string weak)
    {
        _repo.Setup(r => r.GetCredentialAsync("helen")).ReturnsAsync(Credential());

        var result = await CreateController("helen").ChangePassword(ChangePw(next: weak));

        Assert.Equal(PasswordPolicy.ComplexityMessage, BadRequestMessage(result));
        _repo.Verify(r => r.UpdatePasswordAsync(It.IsAny<string>(), It.IsAny<string>()), Times.Never);
    }

    [Theory]
    [InlineData("Password1")]        // upper + lower + digit
    [InlineData("password1!")]       // lower + digit + symbol
    [InlineData("PASSWORD1!")]       // upper + digit + symbol
    [InlineData("Password!!")]       // upper + lower + symbol
    public async Task ChangePassword_NewPasswordMeetsThreeOfFour_Succeeds(string strong)
    {
        _repo.Setup(r => r.GetCredentialAsync("helen")).ReturnsAsync(Credential());
        _repo.Setup(r => r.UpdatePasswordAsync("helen", PasswordHasher.HashSha256(strong))).ReturnsAsync(true);

        var result = await CreateController("helen").ChangePassword(ChangePw(next: strong));

        Assert.IsType<NoContentResult>(result);
        _repo.Verify(r => r.UpdatePasswordAsync("helen", PasswordHasher.HashSha256(strong)), Times.Once);
    }

    [Fact]
    public async Task ChangePassword_NewAndConfirmMismatch_Returns400AndChangesNothing()
    {
        _repo.Setup(r => r.GetCredentialAsync("helen")).ReturnsAsync(Credential());

        var result = await CreateController("helen")
            .ChangePassword(ChangePw(next: "NewPass1!", confirm: "NewPass2!"));

        Assert.IsType<BadRequestObjectResult>(result);
        _repo.Verify(r => r.UpdatePasswordAsync(It.IsAny<string>(), It.IsAny<string>()), Times.Never);
    }

    [Fact]
    public async Task ChangePassword_NoUserIdClaim_Returns401AndChangesNothing()
    {
        var result = await CreateController(userId: null).ChangePassword(ChangePw());

        Assert.IsType<UnauthorizedResult>(result);
        _repo.Verify(r => r.GetCredentialAsync(It.IsAny<string>()), Times.Never);
        _repo.Verify(r => r.UpdatePasswordAsync(It.IsAny<string>(), It.IsAny<string>()), Times.Never);
    }

    [Fact]
    public async Task ChangePassword_NeverEchoesAnyPasswordOrHash()
    {
        _repo.Setup(r => r.GetCredentialAsync("helen")).ReturnsAsync(Credential());
        _repo.Setup(r => r.UpdatePasswordAsync("helen", It.IsAny<string>())).ReturnsAsync(true);

        var result = await CreateController("helen").ChangePassword(ChangePw(next: "NewPass1!"));

        // Success is a bodiless 204 — no hash, no plaintext can leak through it.
        Assert.IsType<NoContentResult>(result);
    }
}
