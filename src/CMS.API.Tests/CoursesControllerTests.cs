using CMS.API.Controllers;
using CMS.API.Models;
using CMS.API.Repositories;
using Microsoft.AspNetCore.Mvc;
using Moq;

namespace CMS.API.Tests;

public class CoursesControllerTests
{
    private readonly Mock<ICourseRepository> _repo = new(MockBehavior.Strict);

    private CoursesController CreateController() => new(_repo.Object);

    private static Course Course(
        int pkid,
        string courseId,
        string title,
        short partnerPkid = 1,
        short? courseGroupPkid = 3,
        byte publishStatusPkid = 2,
        int faqCount = 0,
        int relatedLinkCount = 0,
        int hotCourseCount = 0,
        int recommCount = 0) => new()
        {
            Pkid = pkid,
            Title = title,
            CourseId = courseId,
            ProdCourseId = $"P-{courseId}",
            FriendlyUrl = courseId.ToLowerInvariant(),
            DisplayOrder = 1,
            PartnerPkid = partnerPkid,
            CourseGroupPkid = courseGroupPkid,
            PublishStatusPkid = publishStatusPkid,
            ScheduleOn = new DateOnly(2026, 7, 14),
            ScheduleOff = new DateOnly(2036, 7, 14),
            Hour = 21,
            ListPrice = 18000m,
            LearningCredit = 3.5m,
            CanRepeat = true,
            Partner = new Partner { Pkid = partnerPkid, Name = "Microsoft微軟" },
            CourseGroup = courseGroupPkid is null
                ? null
                : new CourseGroup { Pkid = courseGroupPkid.Value, Description = "雲端運算" },
            PublishStatus = new PublishStatus { Pkid = publishStatusPkid, Description = "上架中" },
            FaqCount = faqCount,
            RelatedLinkCount = relatedLinkCount,
            HotCourseCount = hotCourseCount,
            RecommCount = recommCount
        };

    // ---------- List ----------

    [Fact]
    public async Task GetAll_ReturnsCoursesWithNavObjects()
    {
        var courses = new[] { Course(1, "AZ-104", "Azure 系統管理"), Course(2, "AZ-204", "Azure 開發") };
        _repo.Setup(r => r.GetAllAsync()).ReturnsAsync(courses);

        var result = await CreateController().GetAll();

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        var payload = Assert.IsAssignableFrom<IEnumerable<Course>>(ok.Value);
        Assert.Equal(2, payload.Count());
        Assert.Equal("Microsoft微軟", payload.First().Partner!.Name);
        Assert.Equal("上架中", payload.First().PublishStatus!.Description);
    }

    [Fact]
    public async Task GetAll_WhenCourseHasNoGroup_NavObjectIsNull()
    {
        _repo.Setup(r => r.GetAllAsync()).ReturnsAsync([Course(1, "AZ-104", "Azure", courseGroupPkid: null)]);

        var result = await CreateController().GetAll();

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        var course = Assert.Single(Assert.IsAssignableFrom<IEnumerable<Course>>(ok.Value));
        Assert.Null(course.CourseGroupPkid);
        Assert.Null(course.CourseGroup);
    }

    // ---------- List (query filter) ----------

    [Fact]
    public async Task Query_PassesFilterToRepository_AndReturnsMatches()
    {
        var query = new CourseQuery
        {
            Keyword = "azure",
            PartnerPkid = 1,
            PublishStatusPkid = 2,
            ScheduleOnFrom = new DateOnly(2026, 1, 1),
            CanRepeat = true
        };
        _repo.Setup(r => r.QueryAsync(query)).ReturnsAsync([Course(1, "AZ-104", "Azure 系統管理")]);

        var result = await CreateController().Query(query);

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        var payload = Assert.IsAssignableFrom<IEnumerable<Course>>(ok.Value);
        Assert.Equal("AZ-104", Assert.Single(payload).CourseId);
        _repo.Verify(r => r.QueryAsync(query), Times.Once);
    }

    [Fact]
    public async Task Query_WithNullBody_FallsBackToEmptyQuery()
    {
        _repo.Setup(r => r.QueryAsync(It.IsAny<CourseQuery>())).ReturnsAsync([]);

        var result = await CreateController().Query(null!);

        Assert.IsType<OkObjectResult>(result.Result);
        _repo.Verify(r => r.QueryAsync(It.Is<CourseQuery>(q => q.Keyword == null && q.PartnerPkid == null)), Times.Once);
    }

    // ---------- View ----------

    [Fact]
    public async Task GetByPkid_WhenFound_ReturnsCourseWithBothNnLists()
    {
        var course = Course(1, "AZ-104", "Azure 系統管理");
        course.CertificationPkids = [11, 12];
        course.CertificationNames = ["Microsoft微軟 — Azure Administrator", "Microsoft微軟 — Azure Architect"];
        course.JobCategoryPkids = [3];
        course.JobCategoryNames = ["系統管理"];
        _repo.Setup(r => r.GetByPkidAsync(1)).ReturnsAsync(course);

        var result = await CreateController().GetByPkid(1);

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        var payload = Assert.IsType<Course>(ok.Value);
        Assert.Equal([11, 12], payload.CertificationPkids);
        Assert.Equal<short[]>([3], [.. payload.JobCategoryPkids]);
        Assert.Equal("系統管理", Assert.Single(payload.JobCategoryNames));
    }

    [Fact]
    public async Task GetByPkid_WhenMissing_Returns404()
    {
        _repo.Setup(r => r.GetByPkidAsync(999)).ReturnsAsync((Course?)null);

        var result = await CreateController().GetByPkid(999);

        Assert.IsType<NotFoundResult>(result.Result);
    }

    // ---------- Add ----------

    [Fact]
    public async Task Create_Returns201WithCreatedCourse()
    {
        var request = new CourseRequest
        {
            Title = "Azure 系統管理",
            CourseId = "AZ-104",
            ProdCourseId = "P-AZ-104",
            FriendlyUrl = "az-104",
            DisplayOrder = 1,
            PartnerPkid = 1,
            CourseGroupPkid = 3,
            PublishStatusPkid = 2,
            ScheduleOn = new DateOnly(2026, 7, 14),
            ScheduleOff = new DateOnly(2036, 7, 14),
            Hour = 21,
            ListPrice = 18000m,
            LearningCredit = 3.5m,
            CanRepeat = true,
            CertificationPkids = [11],
            JobCategoryPkids = [3]
        };
        _repo.Setup(r => r.CreateAsync(request)).ReturnsAsync(5);
        _repo.Setup(r => r.GetByPkidAsync(5)).ReturnsAsync(Course(5, "AZ-104", "Azure 系統管理"));

        var result = await CreateController().Create(request);

        var created = Assert.IsType<CreatedAtActionResult>(result.Result);
        var payload = Assert.IsType<Course>(created.Value);
        Assert.Equal(5, payload.Pkid);
        Assert.Equal(5, created.RouteValues!["pkid"]);
        _repo.Verify(r => r.CreateAsync(request), Times.Once);
    }

    [Fact]
    public async Task Create_WithNullCourseGroup_IsAccepted()
    {
        // CourseGroup_pkid is nullable — a course need not belong to a group.
        var request = new CourseRequest
        {
            Title = "無群組課程",
            CourseId = "NG-001",
            ProdCourseId = "P-NG-001",
            FriendlyUrl = "ng-001",
            PartnerPkid = 1,
            CourseGroupPkid = null,
            PublishStatusPkid = 1,
            ScheduleOn = new DateOnly(2026, 7, 14),
            ScheduleOff = new DateOnly(2036, 7, 14)
        };
        _repo.Setup(r => r.CreateAsync(request)).ReturnsAsync(6);
        _repo.Setup(r => r.GetByPkidAsync(6)).ReturnsAsync(Course(6, "NG-001", "無群組課程", courseGroupPkid: null));

        var result = await CreateController().Create(request);

        var created = Assert.IsType<CreatedAtActionResult>(result.Result);
        Assert.Null(Assert.IsType<Course>(created.Value).CourseGroup);
    }

    // ---------- Edit ----------

    [Fact]
    public async Task Update_WhenFound_Returns200WithUpdatedCourse()
    {
        var request = new CourseRequest
        {
            Pkid = 1,
            Title = "Azure 系統管理（更新）",
            CourseId = "AZ-104",
            ProdCourseId = "P-AZ-104",
            FriendlyUrl = "az-104",
            PartnerPkid = 1,
            PublishStatusPkid = 2,
            ScheduleOn = new DateOnly(2026, 7, 14),
            ScheduleOff = new DateOnly(2036, 7, 14),
            CertificationPkids = [11, 12]
        };
        _repo.Setup(r => r.UpdateAsync(request)).ReturnsAsync(true);
        _repo.Setup(r => r.GetByPkidAsync(1)).ReturnsAsync(Course(1, "AZ-104", "Azure 系統管理（更新）"));

        var result = await CreateController().Update(request);

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        Assert.Equal("Azure 系統管理（更新）", Assert.IsType<Course>(ok.Value).Title);
        _repo.Verify(r => r.UpdateAsync(request), Times.Once);
    }

    [Fact]
    public async Task Update_WhenMissing_Returns404()
    {
        var request = new CourseRequest { Pkid = 999, Title = "幽靈", CourseId = "GH", ProdCourseId = "GH", FriendlyUrl = "gh" };
        _repo.Setup(r => r.UpdateAsync(request)).ReturnsAsync(false);

        var result = await CreateController().Update(request);

        Assert.IsType<NotFoundResult>(result.Result);
    }

    [Fact]
    public async Task Update_WithoutPkid_Returns400()
    {
        var request = new CourseRequest { Pkid = 0, Title = "Azure", CourseId = "AZ", ProdCourseId = "AZ", FriendlyUrl = "az" };

        var result = await CreateController().Update(request);

        Assert.IsType<BadRequestObjectResult>(result.Result);
        _repo.Verify(r => r.UpdateAsync(It.IsAny<CourseRequest>()), Times.Never);
    }

    // ---------- Delete ----------

    [Fact]
    public async Task Delete_WhenNoChildRows_Returns204()
    {
        _repo.Setup(r => r.IsInUseAsync(5)).ReturnsAsync(false);
        _repo.Setup(r => r.DeleteAsync(5)).ReturnsAsync(true);

        var result = await CreateController().Delete(5);

        Assert.IsType<NoContentResult>(result);
    }

    /// <summary>
    /// CourseFAQ / CourseRelatedLink / HotCourse would abort the DELETE with a SQL error, and
    /// CourseRecomm (which has no FK) would be silently orphaned. The controller must refuse
    /// before DeleteAsync is ever reached.
    /// </summary>
    [Fact]
    public async Task Delete_WhenReferencedByAChildRow_Returns409AndNeverDeletes()
    {
        _repo.Setup(r => r.IsInUseAsync(1)).ReturnsAsync(true);

        var result = await CreateController().Delete(1);

        Assert.IsType<ConflictObjectResult>(result);
        _repo.Verify(r => r.DeleteAsync(It.IsAny<int>()), Times.Never);
    }

    [Fact]
    public async Task Delete_WhenMissing_Returns404()
    {
        _repo.Setup(r => r.IsInUseAsync(999)).ReturnsAsync(false);
        _repo.Setup(r => r.DeleteAsync(999)).ReturnsAsync(false);

        var result = await CreateController().Delete(999);

        Assert.IsType<NotFoundResult>(result);
    }
}
