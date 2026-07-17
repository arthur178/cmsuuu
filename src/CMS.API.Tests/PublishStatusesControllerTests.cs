using CMS.API.Controllers;
using CMS.API.Models;
using CMS.API.Repositories;
using Microsoft.AspNetCore.Mvc;
using Moq;

namespace CMS.API.Tests;

public class PublishStatusesControllerTests
{
    private readonly Mock<IPublishStatusRepository> _repo = new(MockBehavior.Strict);

    private PublishStatusesController CreateController() => new(_repo.Object);

    private static PublishStatus Status(
        byte pkid,
        string description,
        bool isDraft = false,
        bool isPublished = false,
        bool isDiscontinued = false,
        int courseCount = 0,
        int promotionCount = 0) => new()
        {
            Pkid = pkid,
            Description = description,
            IsDraft = isDraft,
            IsPublished = isPublished,
            IsDiscontinued = isDiscontinued,
            CourseCount = courseCount,
            PromotionCount = promotionCount
        };

    // ---------- List ----------

    [Fact]
    public async Task GetAll_ReturnsAllStatuses()
    {
        var statuses = new[]
        {
            Status(1, "草稿", isDraft: true),
            Status(2, "已發布", isPublished: true, courseCount: 12)
        };
        _repo.Setup(r => r.GetAllAsync()).ReturnsAsync(statuses);

        var result = await CreateController().GetAll();

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        var payload = Assert.IsAssignableFrom<IEnumerable<PublishStatus>>(ok.Value);
        Assert.Equal(2, payload.Count());
        Assert.Equal(12, payload.Last().CourseCount);
    }

    // ---------- List (query filter) ----------

    [Fact]
    public async Task Query_PassesFilterToRepository_AndReturnsMatches()
    {
        var query = new PublishStatusQuery { Keyword = "發布", IsPublished = true };
        _repo.Setup(r => r.QueryAsync(query)).ReturnsAsync([Status(2, "已發布", isPublished: true)]);

        var result = await CreateController().Query(query);

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        var payload = Assert.IsAssignableFrom<IEnumerable<PublishStatus>>(ok.Value);
        Assert.Equal("已發布", Assert.Single(payload).Description);
        _repo.Verify(r => r.QueryAsync(query), Times.Once);
    }

    [Fact]
    public async Task Query_WithNullBody_FallsBackToEmptyQuery()
    {
        _repo.Setup(r => r.QueryAsync(It.IsAny<PublishStatusQuery>())).ReturnsAsync([]);

        var result = await CreateController().Query(null!);

        Assert.IsType<OkObjectResult>(result.Result);
        _repo.Verify(r => r.QueryAsync(It.Is<PublishStatusQuery>(q => q.Keyword == null && q.IsDraft == null)), Times.Once);
    }

    // ---------- View ----------

    [Fact]
    public async Task GetByPkid_WhenFound_ReturnsStatusWithUsageCounts()
    {
        _repo.Setup(r => r.GetByPkidAsync((byte)2))
             .ReturnsAsync(Status(2, "已發布", isPublished: true, courseCount: 12, promotionCount: 3));

        var result = await CreateController().GetByPkid(2);

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        var payload = Assert.IsType<PublishStatus>(ok.Value);
        Assert.Equal("已發布", payload.Description);
        Assert.True(payload.IsPublished);
        Assert.Equal(12, payload.CourseCount);
        Assert.Equal(3, payload.PromotionCount);
    }

    [Fact]
    public async Task GetByPkid_WhenMissing_Returns404()
    {
        _repo.Setup(r => r.GetByPkidAsync((byte)99)).ReturnsAsync((PublishStatus?)null);

        var result = await CreateController().GetByPkid(99);

        Assert.IsType<NotFoundResult>(result.Result);
    }

    // ---------- Add ----------

    [Fact]
    public async Task Create_WithUnusedPkid_Returns201WithCreatedStatus()
    {
        var request = new PublishStatusRequest
        {
            Pkid = 9,
            Description = "已下架",
            IsDiscontinued = true
        };
        _repo.Setup(r => r.PkidExistsAsync((byte)9)).ReturnsAsync(false);
        _repo.Setup(r => r.CreateAsync(request)).ReturnsAsync((byte)9);
        _repo.Setup(r => r.GetByPkidAsync((byte)9)).ReturnsAsync(Status(9, "已下架", isDiscontinued: true));

        var result = await CreateController().Create(request);

        var created = Assert.IsType<CreatedAtActionResult>(result.Result);
        var payload = Assert.IsType<PublishStatus>(created.Value);
        Assert.Equal((byte)9, payload.Pkid);
        Assert.Equal((byte)9, created.RouteValues!["pkid"]);
        _repo.Verify(r => r.CreateAsync(request), Times.Once);
    }

    [Fact]
    public async Task Create_WithDuplicatePkid_Returns409AndDoesNotWrite()
    {
        // pkid is caller-supplied (no IDENTITY), so a collision is a client error, not a DB surprise.
        var request = new PublishStatusRequest { Pkid = 1, Description = "草稿", IsDraft = true };
        _repo.Setup(r => r.PkidExistsAsync((byte)1)).ReturnsAsync(true);

        var result = await CreateController().Create(request);

        Assert.IsType<ConflictObjectResult>(result.Result);
        _repo.Verify(r => r.CreateAsync(It.IsAny<PublishStatusRequest>()), Times.Never);
    }

    [Fact]
    public async Task Create_WithoutPkid_Returns400()
    {
        var request = new PublishStatusRequest { Pkid = 0, Description = "草稿" };

        var result = await CreateController().Create(request);

        Assert.IsType<BadRequestObjectResult>(result.Result);
        _repo.Verify(r => r.PkidExistsAsync(It.IsAny<byte>()), Times.Never);
        _repo.Verify(r => r.CreateAsync(It.IsAny<PublishStatusRequest>()), Times.Never);
    }

    // ---------- Edit ----------

    [Fact]
    public async Task Update_WhenFound_Returns200WithUpdatedStatus()
    {
        var request = new PublishStatusRequest
        {
            Pkid = 2,
            Description = "已發布（更新）",
            IsPublished = true
        };
        _repo.Setup(r => r.UpdateAsync(request)).ReturnsAsync(true);
        _repo.Setup(r => r.GetByPkidAsync((byte)2)).ReturnsAsync(Status(2, "已發布（更新）", isPublished: true));

        var result = await CreateController().Update(request);

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        var payload = Assert.IsType<PublishStatus>(ok.Value);
        Assert.Equal("已發布（更新）", payload.Description);
        _repo.Verify(r => r.UpdateAsync(request), Times.Once);
    }

    [Fact]
    public async Task Update_WhenMissing_Returns404()
    {
        var request = new PublishStatusRequest { Pkid = 99, Description = "幽靈" };
        _repo.Setup(r => r.UpdateAsync(request)).ReturnsAsync(false);

        var result = await CreateController().Update(request);

        Assert.IsType<NotFoundResult>(result.Result);
    }

    [Fact]
    public async Task Update_WithoutPkid_Returns400()
    {
        var request = new PublishStatusRequest { Pkid = 0, Description = "草稿" };

        var result = await CreateController().Update(request);

        Assert.IsType<BadRequestObjectResult>(result.Result);
        _repo.Verify(r => r.UpdateAsync(It.IsAny<PublishStatusRequest>()), Times.Never);
    }

    // ---------- Delete ----------

    [Fact]
    public async Task Delete_WhenFoundAndUnused_Returns204()
    {
        _repo.Setup(r => r.IsInUseAsync((byte)9)).ReturnsAsync(false);
        _repo.Setup(r => r.DeleteAsync((byte)9)).ReturnsAsync(true);

        var result = await CreateController().Delete(9);

        Assert.IsType<NoContentResult>(result);
    }

    [Fact]
    public async Task Delete_WhenReferencedByCourseOrPromotion_Returns409AndDoesNotDelete()
    {
        _repo.Setup(r => r.IsInUseAsync((byte)2)).ReturnsAsync(true);

        var result = await CreateController().Delete(2);

        Assert.IsType<ConflictObjectResult>(result);
        _repo.Verify(r => r.DeleteAsync(It.IsAny<byte>()), Times.Never);
    }

    [Fact]
    public async Task Delete_WhenMissing_Returns404()
    {
        _repo.Setup(r => r.IsInUseAsync((byte)99)).ReturnsAsync(false);
        _repo.Setup(r => r.DeleteAsync((byte)99)).ReturnsAsync(false);

        var result = await CreateController().Delete(99);

        Assert.IsType<NotFoundResult>(result);
    }
}
