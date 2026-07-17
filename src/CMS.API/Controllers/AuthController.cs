using System.Security.Claims;
using CMS.API.Infrastructure;
using CMS.API.Models;
using CMS.API.Repositories;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CMS.API.Controllers;

[ApiController]
[Route("api/auth")]
[Produces("application/json")]
public class AuthController(IAuthRepository repository, ITokenService tokenService) : ControllerBase
{
    // Generic message for every failure mode — it must not reveal which check failed.
    private const string InvalidCredentials = "invalid credentials";

    // Bilingual messages surfaced in the Change Password UI.
    private const string CurrentPasswordIncorrect = "目前密碼不正確 (Current password is incorrect.)";
    private const string PasswordMismatch = "新密碼與確認新密碼不一致 (New password and confirmation do not match.)";

    /// <summary>Authenticate a user and issue a 24-hour JWT access token.</summary>
    // Login must be reachable without a token — the one action exempt from the global
    // "authenticated user required" policy applied in Program.cs.
    [AllowAnonymous]
    [HttpPost("login")]
    [ProducesResponseType(typeof(LoginResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<LoginResponse>> Login([FromBody] LoginRequest request)
    {
        var user = await repository.GetCredentialAsync(request.UserId);

        if (user is null
            || !user.IsActive
            || user.PasswordHash != PasswordHasher.HashSha256(request.Password))
        {
            return Unauthorized(InvalidCredentials);
        }

        var signingKey = await repository.GetSigningKeyAsync();
        var accessToken = tokenService.CreateToken(user.UserId, user.UserName, user.RoleIds, signingKey);

        return Ok(new LoginResponse
        {
            UserId = user.UserId,
            UserName = user.UserName,
            AccessToken = accessToken
        });
    }

    /// <summary>
    /// Update the signed-in user's own UserName. The UserId is taken from the authenticated token —
    /// never the request body — so a caller can only rename their own account, and roles are not
    /// touched. UserName is required (trimmed, non-empty). Requires a valid bearer token.
    /// </summary>
    [HttpPut("profile")]
    [ProducesResponseType(typeof(ProfileResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<ProfileResponse>> UpdateProfile([FromBody] UpdateProfileRequest request)
    {
        // Identity comes from the token, not the payload — UpdateProfileRequest has no UserId field.
        var userId = User.FindFirstValue("UserId");
        if (string.IsNullOrEmpty(userId)) return Unauthorized();

        var userName = request.UserName?.Trim() ?? string.Empty;
        if (userName.Length == 0) return BadRequest("UserName is required.");

        var updated = await repository.UpdateUserNameAsync(userId, userName);
        if (!updated) return NotFound();

        return Ok(new ProfileResponse { UserId = userId, UserName = userName });
    }

    /// <summary>
    /// Change the signed-in user's own password. The UserId is taken from the authenticated token,
    /// never the body, so a caller can only change their own password. In order: the current password
    /// must match the stored hash; the new password must satisfy the complexity policy; the new
    /// password and its confirmation must match. Only then is the hash rewritten and
    /// PasswordUpdatedTime stamped. No password or hash is ever returned. Requires a valid bearer token.
    /// </summary>
    [HttpPost("change-password")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> ChangePassword([FromBody] ChangePasswordRequest request)
    {
        var userId = User.FindFirstValue("UserId");
        if (string.IsNullOrEmpty(userId)) return Unauthorized();

        var user = await repository.GetCredentialAsync(userId);
        if (user is null) return NotFound();

        // 1. Current password must match the stored hash — otherwise nothing changes.
        if (user.PasswordHash != PasswordHasher.HashSha256(request.CurrentPassword ?? string.Empty))
        {
            return BadRequest(CurrentPasswordIncorrect);
        }

        // 2. New password must satisfy the complexity policy.
        if (!PasswordPolicy.IsValid(request.NewPassword))
        {
            return BadRequest(PasswordPolicy.ComplexityMessage);
        }

        // 3. New password and its confirmation must match.
        if (!string.Equals(request.NewPassword, request.ConfirmNewPassword, StringComparison.Ordinal))
        {
            return BadRequest(PasswordMismatch);
        }

        // 4. Persist: new hash + PasswordUpdatedTime = now.
        var updated = await repository.UpdatePasswordAsync(userId, PasswordHasher.HashSha256(request.NewPassword));
        if (!updated) return NotFound();

        return NoContent();
    }
}
