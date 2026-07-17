using CMS.API.Controllers;
using CMS.API.Models;
using CMS.API.Repositories;
using Microsoft.AspNetCore.Mvc;
using Moq;

namespace CMS.API.Tests;

public class AppRolesControllerTests
{
    private readonly Mock<IAppRoleRepository> _repo = new(MockBehavior.Strict);

    private AppRolesController CreateController() => new(_repo.Object);

    private static AppRole Role(int pkid, string roleId, string roleName, int level, int userCount = 0) => new()
    {
        Pkid = pkid,
        RoleId = roleId,
        RoleName = roleName,
        PermissionLevel = level,
        Description = $"{roleName} 描述",
        UserCount = userCount
    };

    // ---------- List ----------

    [Fact]
    public async Task GetAll_ReturnsAllRoles()
    {
        var roles = new[] { Role(1, "Admin", "Administrator", 1, 3), Role(2, "User", "User", 100, 9) };
        _repo.Setup(r => r.GetAllAsync()).ReturnsAsync(roles);

        var result = await CreateController().GetAll();

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        var payload = Assert.IsAssignableFrom<IEnumerable<AppRole>>(ok.Value);
        Assert.Equal(2, payload.Count());
        Assert.Equal(3, payload.First().UserCount);
    }

    // ---------- List (query filter) ----------

    [Fact]
    public async Task Query_PassesFilterToRepository_AndReturnsMatches()
    {
        var query = new AppRoleQuery { Keyword = "admin", PermissionLevelFrom = 1, PermissionLevelTo = 50 };
        _repo.Setup(r => r.QueryAsync(query)).ReturnsAsync([Role(1, "Admin", "Administrator", 1, 3)]);

        var result = await CreateController().Query(query);

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        var payload = Assert.IsAssignableFrom<IEnumerable<AppRole>>(ok.Value);
        Assert.Equal("Admin", Assert.Single(payload).RoleId);
        _repo.Verify(r => r.QueryAsync(query), Times.Once);
    }

    [Fact]
    public async Task Query_WithNullBody_FallsBackToEmptyQuery()
    {
        _repo.Setup(r => r.QueryAsync(It.IsAny<AppRoleQuery>())).ReturnsAsync([]);

        var result = await CreateController().Query(null!);

        Assert.IsType<OkObjectResult>(result.Result);
        _repo.Verify(r => r.QueryAsync(It.Is<AppRoleQuery>(q => q.Keyword == null)), Times.Once);
    }

    // ---------- View ----------

    [Fact]
    public async Task GetByPkid_WhenFound_ReturnsRoleWithUsers()
    {
        var role = Role(1, "Admin", "Administrator", 1, 1);
        role.Users = [new AppUser { Pkid = 7, UserId = "helen", UserName = "helen", IsActive = true }];
        _repo.Setup(r => r.GetByPkidAsync(1)).ReturnsAsync(role);

        var result = await CreateController().GetByPkid(1);

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        var payload = Assert.IsType<AppRole>(ok.Value);
        Assert.Equal("Admin", payload.RoleId);
        Assert.Equal("helen", Assert.Single(payload.Users).UserId);
    }

    [Fact]
    public async Task GetByPkid_WhenMissing_Returns404()
    {
        _repo.Setup(r => r.GetByPkidAsync(999)).ReturnsAsync((AppRole?)null);

        var result = await CreateController().GetByPkid(999);

        Assert.IsType<NotFoundResult>(result.Result);
    }

    // ---------- Add ----------

    [Fact]
    public async Task Create_WithNewRoleId_Returns201WithCreatedRole()
    {
        var request = new AppRoleRequest
        {
            RoleId = "Editor",
            RoleName = "Editor",
            PermissionLevel = 50,
            Description = "編輯者",
            UserPkids = [7, 8]
        };
        _repo.Setup(r => r.RoleIdExistsAsync("Editor", null)).ReturnsAsync(false);
        _repo.Setup(r => r.CreateAsync(request)).ReturnsAsync(3);
        _repo.Setup(r => r.GetByPkidAsync(3)).ReturnsAsync(Role(3, "Editor", "Editor", 50, 2));

        var result = await CreateController().Create(request);

        var created = Assert.IsType<CreatedAtActionResult>(result.Result);
        var payload = Assert.IsType<AppRole>(created.Value);
        Assert.Equal(3, payload.Pkid);
        Assert.Equal(3, created.RouteValues!["pkid"]);
        _repo.Verify(r => r.CreateAsync(request), Times.Once);
    }

    [Fact]
    public async Task Create_WithDuplicateRoleId_Returns409AndDoesNotWrite()
    {
        var request = new AppRoleRequest { RoleId = "Admin", RoleName = "Administrator", PermissionLevel = 1 };
        _repo.Setup(r => r.RoleIdExistsAsync("Admin", null)).ReturnsAsync(true);

        var result = await CreateController().Create(request);

        Assert.IsType<ConflictObjectResult>(result.Result);
        _repo.Verify(r => r.CreateAsync(It.IsAny<AppRoleRequest>()), Times.Never);
    }

    // ---------- Edit ----------

    [Fact]
    public async Task Update_WhenFound_Returns200WithUpdatedRole()
    {
        var request = new AppRoleRequest
        {
            Pkid = 1,
            RoleId = "Admin",
            RoleName = "Administrator (updated)",
            PermissionLevel = 2,
            Description = "系統管理員",
            UserPkids = [7]
        };
        _repo.Setup(r => r.UpdateAsync(request)).ReturnsAsync(true);
        _repo.Setup(r => r.GetByPkidAsync(1)).ReturnsAsync(Role(1, "Admin", "Administrator (updated)", 2, 1));

        var result = await CreateController().Update(request);

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        var payload = Assert.IsType<AppRole>(ok.Value);
        Assert.Equal("Administrator (updated)", payload.RoleName);
        Assert.Equal(2, payload.PermissionLevel);
        _repo.Verify(r => r.UpdateAsync(request), Times.Once);
    }

    [Fact]
    public async Task Update_WhenMissing_Returns404()
    {
        var request = new AppRoleRequest { Pkid = 999, RoleId = "Ghost", RoleName = "Ghost", PermissionLevel = 100 };
        _repo.Setup(r => r.UpdateAsync(request)).ReturnsAsync(false);

        var result = await CreateController().Update(request);

        Assert.IsType<NotFoundResult>(result.Result);
    }

    [Fact]
    public async Task Update_WithoutPkid_Returns400()
    {
        var request = new AppRoleRequest { Pkid = 0, RoleId = "Admin", RoleName = "Administrator", PermissionLevel = 1 };

        var result = await CreateController().Update(request);

        Assert.IsType<BadRequestObjectResult>(result.Result);
        _repo.Verify(r => r.UpdateAsync(It.IsAny<AppRoleRequest>()), Times.Never);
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
}
