using CMS.API.Controllers;
using CMS.API.Models;
using CMS.API.Repositories;
using Microsoft.AspNetCore.Mvc;
using Moq;

namespace CMS.API.Tests;

public class AppUsersControllerTests
{
    private readonly Mock<IAppUserRepository> _repo = new(MockBehavior.Strict);

    private AppUsersController CreateController() => new(_repo.Object);

    private static AppUser User(int pkid, string userId, string userName, bool active = true, int roleCount = 0) => new()
    {
        Pkid = pkid,
        UserId = userId,
        UserName = userName,
        IsActive = active,
        PasswordUpdatedTime = null,
        RoleCount = roleCount
    };

    // ---------- List ----------

    [Fact]
    public async Task GetAll_ReturnsAllUsers()
    {
        var users = new[] { User(1, "helen", "Helen", true, 2), User(2, "miles", "Miles Sun", false, 1) };
        _repo.Setup(r => r.GetAllAsync()).ReturnsAsync(users);

        var result = await CreateController().GetAll();

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        var payload = Assert.IsAssignableFrom<IEnumerable<AppUser>>(ok.Value);
        Assert.Equal(2, payload.Count());
        Assert.Equal(2, payload.First().RoleCount);
    }

    // ---------- List (query filter) ----------

    [Fact]
    public async Task Query_PassesFilterToRepository_AndReturnsMatches()
    {
        var query = new AppUserQuery { Keyword = "helen", IsActive = true, RolePkid = 1 };
        _repo.Setup(r => r.QueryAsync(query)).ReturnsAsync([User(1, "helen", "Helen", true, 2)]);

        var result = await CreateController().Query(query);

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        var payload = Assert.IsAssignableFrom<IEnumerable<AppUser>>(ok.Value);
        Assert.Equal("helen", Assert.Single(payload).UserId);
        _repo.Verify(r => r.QueryAsync(query), Times.Once);
    }

    [Fact]
    public async Task Query_WithNullBody_FallsBackToEmptyQuery()
    {
        _repo.Setup(r => r.QueryAsync(It.IsAny<AppUserQuery>())).ReturnsAsync([]);

        var result = await CreateController().Query(null!);

        Assert.IsType<OkObjectResult>(result.Result);
        _repo.Verify(r => r.QueryAsync(It.Is<AppUserQuery>(q => q.Keyword == null)), Times.Once);
    }

    // ---------- View ----------

    [Fact]
    public async Task GetByPkid_WhenFound_ReturnsUserWithRoles()
    {
        var user = User(1, "helen", "Helen", true, 1);
        user.Roles = [new AppRole { Pkid = 5, RoleId = "Admin", RoleName = "Administrator", PermissionLevel = 1 }];
        _repo.Setup(r => r.GetByPkidAsync(1)).ReturnsAsync(user);

        var result = await CreateController().GetByPkid(1);

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        var payload = Assert.IsType<AppUser>(ok.Value);
        Assert.Equal("helen", payload.UserId);
        Assert.Equal("Admin", Assert.Single(payload.Roles).RoleId);
    }

    [Fact]
    public async Task GetByPkid_WhenMissing_Returns404()
    {
        _repo.Setup(r => r.GetByPkidAsync(999)).ReturnsAsync((AppUser?)null);

        var result = await CreateController().GetByPkid(999);

        Assert.IsType<NotFoundResult>(result.Result);
    }

    // ---------- Add ----------

    [Fact]
    public async Task Create_WithNewUserId_Returns201WithCreatedUser()
    {
        var request = new AppUserRequest
        {
            UserId = "newbie",
            UserName = "New Bie",
            IsActive = true,
            RolePkids = [5, 6]
        };
        _repo.Setup(r => r.UserIdExistsAsync("newbie", null)).ReturnsAsync(false);
        _repo.Setup(r => r.CreateAsync(request)).ReturnsAsync(3);
        _repo.Setup(r => r.GetByPkidAsync(3)).ReturnsAsync(User(3, "newbie", "New Bie", true, 2));

        var result = await CreateController().Create(request);

        var created = Assert.IsType<CreatedAtActionResult>(result.Result);
        var payload = Assert.IsType<AppUser>(created.Value);
        Assert.Equal(3, payload.Pkid);
        Assert.Equal(3, created.RouteValues!["pkid"]);
        _repo.Verify(r => r.CreateAsync(request), Times.Once);
    }

    [Fact]
    public async Task Create_WithDuplicateUserId_Returns409AndDoesNotWrite()
    {
        var request = new AppUserRequest { UserId = "helen", UserName = "Helen" };
        _repo.Setup(r => r.UserIdExistsAsync("helen", null)).ReturnsAsync(true);

        var result = await CreateController().Create(request);

        Assert.IsType<ConflictObjectResult>(result.Result);
        _repo.Verify(r => r.CreateAsync(It.IsAny<AppUserRequest>()), Times.Never);
    }

    // ---------- Edit ----------

    [Fact]
    public async Task Update_WhenFound_Returns200WithUpdatedUser()
    {
        var request = new AppUserRequest
        {
            Pkid = 1,
            UserId = "helen",
            UserName = "Helen (updated)",
            IsActive = false,
            RolePkids = [5]
        };
        _repo.Setup(r => r.UpdateAsync(request)).ReturnsAsync(true);
        _repo.Setup(r => r.GetByPkidAsync(1)).ReturnsAsync(User(1, "helen", "Helen (updated)", false, 1));

        var result = await CreateController().Update(request);

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        var payload = Assert.IsType<AppUser>(ok.Value);
        Assert.Equal("Helen (updated)", payload.UserName);
        Assert.False(payload.IsActive);
        _repo.Verify(r => r.UpdateAsync(request), Times.Once);
    }

    [Fact]
    public async Task Update_WhenMissing_Returns404()
    {
        var request = new AppUserRequest { Pkid = 999, UserId = "ghost", UserName = "Ghost" };
        _repo.Setup(r => r.UpdateAsync(request)).ReturnsAsync(false);

        var result = await CreateController().Update(request);

        Assert.IsType<NotFoundResult>(result.Result);
    }

    [Fact]
    public async Task Update_WithoutPkid_Returns400()
    {
        var request = new AppUserRequest { Pkid = 0, UserId = "helen", UserName = "Helen" };

        var result = await CreateController().Update(request);

        Assert.IsType<BadRequestObjectResult>(result.Result);
        _repo.Verify(r => r.UpdateAsync(It.IsAny<AppUserRequest>()), Times.Never);
    }

    // ---------- Delete ----------

    [Fact]
    public async Task Delete_WhenFound_Returns204()
    {
        _repo.Setup(r => r.DeleteAsync(1)).ReturnsAsync(true);

        var result = await CreateController().Delete(1);

        Assert.IsType<NoContentResult>(result);
    }

    [Fact]
    public async Task Delete_WhenMissing_Returns404()
    {
        _repo.Setup(r => r.DeleteAsync(999)).ReturnsAsync(false);

        var result = await CreateController().Delete(999);

        Assert.IsType<NotFoundResult>(result);
    }

    // ---------- Reset password ----------

    [Fact]
    public async Task ResetPassword_WhenFound_Returns204()
    {
        _repo.Setup(r => r.ResetPasswordAsync(1)).ReturnsAsync(true);

        var result = await CreateController().ResetPassword(1);

        Assert.IsType<NoContentResult>(result);
        _repo.Verify(r => r.ResetPasswordAsync(1), Times.Once);
    }

    [Fact]
    public async Task ResetPassword_WhenMissing_Returns404()
    {
        _repo.Setup(r => r.ResetPasswordAsync(999)).ReturnsAsync(false);

        var result = await CreateController().ResetPassword(999);

        Assert.IsType<NotFoundResult>(result);
    }
}
