using CMS.API.Controllers;
using CMS.API.Models;
using CMS.API.Repositories;
using Microsoft.AspNetCore.Mvc;
using Moq;

namespace CMS.API.Tests;

public class CourseGroupsControllerTests
{
    private readonly Mock<ICourseGroupRepository> _repo = new(MockBehavior.Strict);

    private CourseGroupsController CreateController() => new(_repo.Object);

    private static CourseGroup Group(
        short pkid,
        string description,
        int courseCount = 0,
        int partnerCourseGroupCount = 0) => new()
        {
            Pkid = pkid,
            Description = description,
            CourseCount = courseCount,
            PartnerCourseGroupCount = partnerCourseGroupCount
        };

    // ---------- List ----------

    [Fact]
    public async Task GetAll_ReturnsAllGroups()
    {
        var groups = new[]
        {
            Group(1, "雲端運算", courseCount: 12, partnerCourseGroupCount: 2),
            Group(2, "資訊安全", courseCount: 8)
        };
        _repo.Setup(r => r.GetAllAsync()).ReturnsAsync(groups);

        var result = await CreateController().GetAll();

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        var payload = Assert.IsAssignableFrom<IEnumerable<CourseGroup>>(ok.Value);
        Assert.Equal(2, payload.Count());
        Assert.Equal(12, payload.First().CourseCount);
    }

    // ---------- List (query filter) ----------

    [Fact]
    public async Task Query_PassesFilterToRepository_AndReturnsMatches()
    {
        var query = new CourseGroupQuery { Keyword = "雲端" };
        _repo.Setup(r => r.QueryAsync(query)).ReturnsAsync([Group(1, "雲端運算", courseCount: 12)]);

        var result = await CreateController().Query(query);

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        var payload = Assert.IsAssignableFrom<IEnumerable<CourseGroup>>(ok.Value);
        Assert.Equal("雲端運算", Assert.Single(payload).Description);
        _repo.Verify(r => r.QueryAsync(query), Times.Once);
    }

    [Fact]
    public async Task Query_WithNullBody_FallsBackToEmptyQuery()
    {
        _repo.Setup(r => r.QueryAsync(It.IsAny<CourseGroupQuery>())).ReturnsAsync([]);

        var result = await CreateController().Query(null!);

        Assert.IsType<OkObjectResult>(result.Result);
        _repo.Verify(r => r.QueryAsync(It.Is<CourseGroupQuery>(q => q.Keyword == null)), Times.Once);
    }

    // ---------- View ----------

    [Fact]
    public async Task GetByPkid_WhenFound_ReturnsGroupWithUsageCounts()
    {
        _repo.Setup(r => r.GetByPkidAsync((short)1))
             .ReturnsAsync(Group(1, "雲端運算", courseCount: 12, partnerCourseGroupCount: 2));

        var result = await CreateController().GetByPkid(1);

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        var payload = Assert.IsType<CourseGroup>(ok.Value);
        Assert.Equal("雲端運算", payload.Description);
        Assert.Equal(12, payload.CourseCount);
        Assert.Equal(2, payload.PartnerCourseGroupCount);
    }

    [Fact]
    public async Task GetByPkid_WhenMissing_Returns404()
    {
        _repo.Setup(r => r.GetByPkidAsync((short)999)).ReturnsAsync((CourseGroup?)null);

        var result = await CreateController().GetByPkid(999);

        Assert.IsType<NotFoundResult>(result.Result);
    }

    // ---------- Add ----------

    [Fact]
    public async Task Create_Returns201WithCreatedGroup()
    {
        var request = new CourseGroupRequest { Description = "人工智慧" };
        _repo.Setup(r => r.CreateAsync(request)).ReturnsAsync((short)9);
        _repo.Setup(r => r.GetByPkidAsync((short)9)).ReturnsAsync(Group(9, "人工智慧"));

        var result = await CreateController().Create(request);

        var created = Assert.IsType<CreatedAtActionResult>(result.Result);
        var payload = Assert.IsType<CourseGroup>(created.Value);
        Assert.Equal((short)9, payload.Pkid);
        Assert.Equal((short)9, created.RouteValues!["pkid"]);
        _repo.Verify(r => r.CreateAsync(request), Times.Once);
    }

    [Fact]
    public async Task Create_WithDuplicateDescription_StillSucceeds()
    {
        // The schema declares no UNIQUE constraint on Description, so the API does not invent one.
        var request = new CourseGroupRequest { Description = "雲端運算" };
        _repo.Setup(r => r.CreateAsync(request)).ReturnsAsync((short)10);
        _repo.Setup(r => r.GetByPkidAsync((short)10)).ReturnsAsync(Group(10, "雲端運算"));

        var result = await CreateController().Create(request);

        Assert.IsType<CreatedAtActionResult>(result.Result);
    }

    // ---------- Edit ----------

    [Fact]
    public async Task Update_WhenFound_Returns200WithUpdatedGroup()
    {
        var request = new CourseGroupRequest { Pkid = 1, Description = "雲端運算（更新）" };
        _repo.Setup(r => r.UpdateAsync(request)).ReturnsAsync(true);
        _repo.Setup(r => r.GetByPkidAsync((short)1)).ReturnsAsync(Group(1, "雲端運算（更新）", courseCount: 12));

        var result = await CreateController().Update(request);

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        var payload = Assert.IsType<CourseGroup>(ok.Value);
        Assert.Equal("雲端運算（更新）", payload.Description);
        _repo.Verify(r => r.UpdateAsync(request), Times.Once);
    }

    [Fact]
    public async Task Update_WhenMissing_Returns404()
    {
        var request = new CourseGroupRequest { Pkid = 999, Description = "幽靈群組" };
        _repo.Setup(r => r.UpdateAsync(request)).ReturnsAsync(false);

        var result = await CreateController().Update(request);

        Assert.IsType<NotFoundResult>(result.Result);
    }

    [Fact]
    public async Task Update_WithoutPkid_Returns400()
    {
        var request = new CourseGroupRequest { Pkid = 0, Description = "雲端運算" };

        var result = await CreateController().Update(request);

        Assert.IsType<BadRequestObjectResult>(result.Result);
        _repo.Verify(r => r.UpdateAsync(It.IsAny<CourseGroupRequest>()), Times.Never);
    }

    // ---------- Delete ----------

    [Fact]
    public async Task Delete_WhenEmpty_Returns204()
    {
        _repo.Setup(r => r.IsInUseAsync((short)9)).ReturnsAsync(false);
        _repo.Setup(r => r.DeleteAsync((short)9)).ReturnsAsync(true);

        var result = await CreateController().Delete(9);

        Assert.IsType<NoContentResult>(result);
    }

    /// <summary>
    /// The load-bearing test. FK_Course_CourseGroup is ON DELETE CASCADE, so calling DeleteAsync on
    /// an in-use group would delete its courses instead of failing. The controller must return 409
    /// WITHOUT ever reaching DeleteAsync — the Times.Never assertion is the point of this test.
    /// </summary>
    [Fact]
    public async Task Delete_WhenInUse_Returns409AndNeverIssuesTheCascadingDelete()
    {
        _repo.Setup(r => r.IsInUseAsync((short)1)).ReturnsAsync(true);

        var result = await CreateController().Delete(1);

        Assert.IsType<ConflictObjectResult>(result);
        _repo.Verify(r => r.DeleteAsync(It.IsAny<short>()), Times.Never);
    }

    [Fact]
    public async Task Delete_WhenMissing_Returns404()
    {
        _repo.Setup(r => r.IsInUseAsync((short)999)).ReturnsAsync(false);
        _repo.Setup(r => r.DeleteAsync((short)999)).ReturnsAsync(false);

        var result = await CreateController().Delete(999);

        Assert.IsType<NotFoundResult>(result);
    }
}
