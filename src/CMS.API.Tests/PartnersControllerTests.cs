using CMS.API.Controllers;
using CMS.API.Models;
using CMS.API.Repositories;
using Microsoft.AspNetCore.Mvc;
using Moq;

namespace CMS.API.Tests;

public class PartnersControllerTests
{
    private readonly Mock<IPartnerRepository> _repo = new(MockBehavior.Strict);

    private PartnersController CreateController() => new(_repo.Object);

    private static Partner Partner(
        short pkid,
        string name,
        string appKey,
        int displayOrder = 0,
        int courseCount = 0,
        int certificationCount = 0,
        int courseGroupCount = 0,
        int promotionCount = 0,
        int seminarCount = 0) => new()
        {
            Pkid = pkid,
            Name = name,
            AppKey = appKey,
            NameOnPartnerMenu = $"{name} 課程",
            NameOnCourseDetailPage = name,
            DisplayOrder = displayOrder,
            ImageFilename = null,
            CourseCount = courseCount,
            CertificationCount = certificationCount,
            CourseGroupCount = courseGroupCount,
            PromotionCount = promotionCount,
            SeminarCount = seminarCount
        };

    // ---------- List ----------

    [Fact]
    public async Task GetAll_ReturnsAllPartners()
    {
        var partners = new[]
        {
            Partner(1, "Microsoft", "MS", 1, courseCount: 40),
            Partner(2, "Cisco", "CSCO", 2, courseCount: 15)
        };
        _repo.Setup(r => r.GetAllAsync()).ReturnsAsync(partners);

        var result = await CreateController().GetAll();

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        var payload = Assert.IsAssignableFrom<IEnumerable<Partner>>(ok.Value);
        Assert.Equal(2, payload.Count());
        Assert.Equal(40, payload.First().CourseCount);
    }

    // ---------- List (query filter) ----------

    [Fact]
    public async Task Query_PassesFilterToRepository_AndReturnsMatches()
    {
        var query = new PartnerQuery { Keyword = "micro" };
        _repo.Setup(r => r.QueryAsync(query)).ReturnsAsync([Partner(1, "Microsoft", "MS")]);

        var result = await CreateController().Query(query);

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        var payload = Assert.IsAssignableFrom<IEnumerable<Partner>>(ok.Value);
        Assert.Equal("Microsoft", Assert.Single(payload).Name);
        _repo.Verify(r => r.QueryAsync(query), Times.Once);
    }

    [Fact]
    public async Task Query_WithNullBody_FallsBackToEmptyQuery()
    {
        _repo.Setup(r => r.QueryAsync(It.IsAny<PartnerQuery>())).ReturnsAsync([]);

        var result = await CreateController().Query(null!);

        Assert.IsType<OkObjectResult>(result.Result);
        _repo.Verify(r => r.QueryAsync(It.Is<PartnerQuery>(q => q.Keyword == null)), Times.Once);
    }

    // ---------- View ----------

    [Fact]
    public async Task GetByPkid_WhenFound_ReturnsPartnerWithUsageCounts()
    {
        _repo.Setup(r => r.GetByPkidAsync((short)1))
             .ReturnsAsync(Partner(1, "Microsoft", "MS", 1,
                 courseCount: 40, certificationCount: 6, courseGroupCount: 3,
                 promotionCount: 2, seminarCount: 1));

        var result = await CreateController().GetByPkid(1);

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        var payload = Assert.IsType<Partner>(ok.Value);
        Assert.Equal("Microsoft", payload.Name);
        Assert.Equal(40, payload.CourseCount);
        Assert.Equal(6, payload.CertificationCount);
        Assert.Equal(1, payload.SeminarCount);
    }

    [Fact]
    public async Task GetByPkid_WhenMissing_Returns404()
    {
        _repo.Setup(r => r.GetByPkidAsync((short)999)).ReturnsAsync((Partner?)null);

        var result = await CreateController().GetByPkid(999);

        Assert.IsType<NotFoundResult>(result.Result);
    }

    // ---------- Add ----------

    [Fact]
    public async Task Create_Returns201WithCreatedPartner()
    {
        var request = new PartnerRequest
        {
            Name = "Red Hat",
            AppKey = "RH",
            NameOnPartnerMenu = "Red Hat 課程",
            NameOnCourseDetailPage = "Red Hat",
            DisplayOrder = 5,
            ImageFilename = "redhat.png"
        };
        _repo.Setup(r => r.CreateAsync(request)).ReturnsAsync((short)7);
        _repo.Setup(r => r.GetByPkidAsync((short)7)).ReturnsAsync(Partner(7, "Red Hat", "RH", 5));

        var result = await CreateController().Create(request);

        var created = Assert.IsType<CreatedAtActionResult>(result.Result);
        var payload = Assert.IsType<Partner>(created.Value);
        Assert.Equal((short)7, payload.Pkid);
        Assert.Equal((short)7, created.RouteValues!["pkid"]);
        _repo.Verify(r => r.CreateAsync(request), Times.Once);
    }

    [Fact]
    public async Task Create_WithDuplicateAppKey_StillSucceeds()
    {
        // The schema declares no UNIQUE constraint on AppKey, so the API does not invent one.
        var request = new PartnerRequest
        {
            Name = "Microsoft Taiwan",
            AppKey = "MS",
            NameOnPartnerMenu = "Microsoft 課程",
            NameOnCourseDetailPage = "Microsoft",
            DisplayOrder = 9
        };
        _repo.Setup(r => r.CreateAsync(request)).ReturnsAsync((short)8);
        _repo.Setup(r => r.GetByPkidAsync((short)8)).ReturnsAsync(Partner(8, "Microsoft Taiwan", "MS", 9));

        var result = await CreateController().Create(request);

        Assert.IsType<CreatedAtActionResult>(result.Result);
    }

    // ---------- Edit ----------

    [Fact]
    public async Task Update_WhenFound_Returns200WithUpdatedPartner()
    {
        var request = new PartnerRequest
        {
            Pkid = 1,
            Name = "Microsoft (updated)",
            AppKey = "MS",
            NameOnPartnerMenu = "Microsoft 課程",
            NameOnCourseDetailPage = "Microsoft",
            DisplayOrder = 3
        };
        _repo.Setup(r => r.UpdateAsync(request)).ReturnsAsync(true);
        _repo.Setup(r => r.GetByPkidAsync((short)1)).ReturnsAsync(Partner(1, "Microsoft (updated)", "MS", 3));

        var result = await CreateController().Update(request);

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        var payload = Assert.IsType<Partner>(ok.Value);
        Assert.Equal("Microsoft (updated)", payload.Name);
        _repo.Verify(r => r.UpdateAsync(request), Times.Once);
    }

    [Fact]
    public async Task Update_WhenMissing_Returns404()
    {
        var request = new PartnerRequest
        {
            Pkid = 999,
            Name = "Ghost",
            AppKey = "GH",
            NameOnPartnerMenu = "Ghost",
            NameOnCourseDetailPage = "Ghost"
        };
        _repo.Setup(r => r.UpdateAsync(request)).ReturnsAsync(false);

        var result = await CreateController().Update(request);

        Assert.IsType<NotFoundResult>(result.Result);
    }

    [Fact]
    public async Task Update_WithoutPkid_Returns400()
    {
        var request = new PartnerRequest
        {
            Pkid = 0,
            Name = "Microsoft",
            AppKey = "MS",
            NameOnPartnerMenu = "Microsoft",
            NameOnCourseDetailPage = "Microsoft"
        };

        var result = await CreateController().Update(request);

        Assert.IsType<BadRequestObjectResult>(result.Result);
        _repo.Verify(r => r.UpdateAsync(It.IsAny<PartnerRequest>()), Times.Never);
    }

    // ---------- Delete ----------

    [Fact]
    public async Task Delete_WhenFoundAndUnused_Returns204()
    {
        _repo.Setup(r => r.IsInUseAsync((short)7)).ReturnsAsync(false);
        _repo.Setup(r => r.DeleteAsync((short)7)).ReturnsAsync(true);

        var result = await CreateController().Delete(7);

        Assert.IsType<NoContentResult>(result);
    }

    [Fact]
    public async Task Delete_WhenReferencedByAChildTable_Returns409AndDoesNotDelete()
    {
        // Covers Seminar too, whose Partner_pkid has no FK constraint — the DB would not stop this.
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
