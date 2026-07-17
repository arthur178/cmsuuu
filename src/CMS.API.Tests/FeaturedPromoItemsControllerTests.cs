using CMS.API.Controllers;
using CMS.API.Models;
using CMS.API.Repositories;
using Microsoft.AspNetCore.Mvc;
using Moq;

namespace CMS.API.Tests;

public class FeaturedPromoItemsControllerTests
{
    private readonly Mock<IFeaturedPromoItemRepository> _repo = new(MockBehavior.Strict);

    private FeaturedPromoItemsController CreateController() => new(_repo.Object);

    private static FeaturedPromoItem Item(
        int pkid,
        string promoCode,
        short trainingCenterPkid = 1,
        byte slot = 1,
        int promotionPkid = 10) => new()
        {
            Pkid = pkid,
            ScheduleOn = new DateOnly(2026, 3, 16),
            TrainingCenterPkid = trainingCenterPkid,
            Slot = slot,
            PromotionPkid = promotionPkid,
            Topic = "n8n自動化三部曲",
            Description = "從自動化新手到企業級AI架構師學習路徑",
            Promotion = new PromotionRef { Pkid = promotionPkid, PromoCode = promoCode },
            TrainingCenter = new TrainingCenterRef { Pkid = trainingCenterPkid, Name = "台北" }
        };

    private static FeaturedPromoItemRequest Request(
        int pkid = 0,
        short trainingCenterPkid = 1,
        byte slot = 1,
        int promotionPkid = 10) => new()
        {
            Pkid = pkid,
            ScheduleOn = new DateOnly(2026, 3, 16),
            TrainingCenterPkid = trainingCenterPkid,
            Slot = slot,
            PromotionPkid = promotionPkid,
            Topic = "n8n自動化三部曲",
            Description = "從自動化新手到企業級AI架構師學習路徑"
        };

    // ---------- List ----------

    [Fact]
    public async Task GetAll_ReturnsItemsWithNavObjects()
    {
        var items = new[] { Item(1, "20251215_n8n"), Item(2, "251211_GoogleAI", slot: 2) };
        _repo.Setup(r => r.GetAllAsync()).ReturnsAsync(items);

        var result = await CreateController().GetAll();

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        var payload = Assert.IsAssignableFrom<IEnumerable<FeaturedPromoItem>>(ok.Value);
        Assert.Equal(2, payload.Count());
        Assert.Equal("20251215_n8n", payload.First().Promotion!.PromoCode);
        Assert.Equal("台北", payload.First().TrainingCenter!.Name);
    }

    // ---------- List: one-week ScheduleOn filter + TrainingCenter filter ----------

    [Fact]
    public async Task Query_ForwardsTrainingCenterAndWeekToRepository()
    {
        var query = new FeaturedPromoItemQuery
        {
            TrainingCenterPkid = 1,
            WeekStart = new DateOnly(2026, 3, 16), // Monday
        };
        _repo.Setup(r => r.QueryAsync(query)).ReturnsAsync([Item(1, "20251215_n8n")]);

        var result = await CreateController().Query(query);

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        Assert.Single(Assert.IsAssignableFrom<IEnumerable<FeaturedPromoItem>>(ok.Value));
        _repo.Verify(
            r => r.QueryAsync(It.Is<FeaturedPromoItemQuery>(q =>
                q.TrainingCenterPkid == 1 && q.WeekStart == new DateOnly(2026, 3, 16))),
            Times.Once);
    }

    [Fact]
    public async Task Query_WithNullBody_FallsBackToEmptyQuery()
    {
        _repo.Setup(r => r.QueryAsync(It.IsAny<FeaturedPromoItemQuery>())).ReturnsAsync([]);

        var result = await CreateController().Query(null!);

        Assert.IsType<OkObjectResult>(result.Result);
        _repo.Verify(
            r => r.QueryAsync(It.Is<FeaturedPromoItemQuery>(q =>
                q.TrainingCenterPkid == null && q.WeekStart == null)),
            Times.Once);
    }

    // ---------- View ----------

    [Fact]
    public async Task GetByPkid_WhenFound_ReturnsItem()
    {
        _repo.Setup(r => r.GetByPkidAsync(1)).ReturnsAsync(Item(1, "20251215_n8n"));

        var result = await CreateController().GetByPkid(1);

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        Assert.Equal("20251215_n8n", Assert.IsType<FeaturedPromoItem>(ok.Value).Promotion!.PromoCode);
    }

    [Fact]
    public async Task GetByPkid_WhenMissing_Returns404()
    {
        _repo.Setup(r => r.GetByPkidAsync(999)).ReturnsAsync((FeaturedPromoItem?)null);

        var result = await CreateController().GetByPkid(999);

        Assert.IsType<NotFoundResult>(result.Result);
    }

    // ---------- Add ----------

    [Fact]
    public async Task Create_WhenSlotFree_Returns201()
    {
        var request = Request();
        _repo.Setup(r => r.SlotTakenAsync(request.ScheduleOn, request.TrainingCenterPkid, request.Slot, 0))
            .ReturnsAsync(false);
        _repo.Setup(r => r.CreateAsync(request)).ReturnsAsync(5);
        _repo.Setup(r => r.GetByPkidAsync(5)).ReturnsAsync(Item(5, "20251215_n8n"));

        var result = await CreateController().Create(request);

        var created = Assert.IsType<CreatedAtActionResult>(result.Result);
        Assert.Equal(5, created.RouteValues!["pkid"]);
        _repo.Verify(r => r.CreateAsync(request), Times.Once);
    }

    [Fact]
    public async Task Create_WhenSlotTaken_Returns409AndNeverInserts()
    {
        var request = Request();
        _repo.Setup(r => r.SlotTakenAsync(request.ScheduleOn, request.TrainingCenterPkid, request.Slot, 0))
            .ReturnsAsync(true);

        var result = await CreateController().Create(request);

        Assert.IsType<ConflictObjectResult>(result.Result);
        _repo.Verify(r => r.CreateAsync(It.IsAny<FeaturedPromoItemRequest>()), Times.Never);
    }

    // ---------- Edit ----------

    [Fact]
    public async Task Update_WhenFound_Returns200()
    {
        var request = Request(pkid: 1);
        _repo.Setup(r => r.SlotTakenAsync(request.ScheduleOn, request.TrainingCenterPkid, request.Slot, 1))
            .ReturnsAsync(false);
        _repo.Setup(r => r.UpdateAsync(request)).ReturnsAsync(true);
        _repo.Setup(r => r.GetByPkidAsync(1)).ReturnsAsync(Item(1, "20251215_n8n"));

        var result = await CreateController().Update(request);

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        Assert.Equal(1, Assert.IsType<FeaturedPromoItem>(ok.Value).Pkid);
        _repo.Verify(r => r.UpdateAsync(request), Times.Once);
    }

    [Fact]
    public async Task Update_WithoutPkid_Returns400()
    {
        var result = await CreateController().Update(Request(pkid: 0));

        Assert.IsType<BadRequestObjectResult>(result.Result);
        _repo.Verify(r => r.UpdateAsync(It.IsAny<FeaturedPromoItemRequest>()), Times.Never);
    }

    [Fact]
    public async Task Update_WhenSlotTakenByAnotherRow_Returns409()
    {
        var request = Request(pkid: 1);
        _repo.Setup(r => r.SlotTakenAsync(request.ScheduleOn, request.TrainingCenterPkid, request.Slot, 1))
            .ReturnsAsync(true);

        var result = await CreateController().Update(request);

        Assert.IsType<ConflictObjectResult>(result.Result);
        _repo.Verify(r => r.UpdateAsync(It.IsAny<FeaturedPromoItemRequest>()), Times.Never);
    }

    [Fact]
    public async Task Update_WhenMissing_Returns404()
    {
        var request = Request(pkid: 999);
        _repo.Setup(r => r.SlotTakenAsync(request.ScheduleOn, request.TrainingCenterPkid, request.Slot, 999))
            .ReturnsAsync(false);
        _repo.Setup(r => r.UpdateAsync(request)).ReturnsAsync(false);

        var result = await CreateController().Update(request);

        Assert.IsType<NotFoundResult>(result.Result);
    }

    // ---------- Delete ----------

    [Fact]
    public async Task Delete_WhenFound_Returns204()
    {
        _repo.Setup(r => r.DeleteAsync(5)).ReturnsAsync(true);

        Assert.IsType<NoContentResult>(await CreateController().Delete(5));
    }

    [Fact]
    public async Task Delete_WhenMissing_Returns404()
    {
        _repo.Setup(r => r.DeleteAsync(999)).ReturnsAsync(false);

        Assert.IsType<NotFoundResult>(await CreateController().Delete(999));
    }

    // ---------- Move (slot +/-) ----------

    [Theory]
    [InlineData("down")]
    [InlineData("up")]
    public async Task Move_WhenMoved_Returns204(string direction)
    {
        var expectedDelta = direction == "down" ? 1 : -1;
        _repo.Setup(r => r.MoveSlotAsync(1, expectedDelta)).ReturnsAsync(MoveSlotResult.Moved);

        Assert.IsType<NoContentResult>(await CreateController().Move(1, direction));
        _repo.Verify(r => r.MoveSlotAsync(1, expectedDelta), Times.Once);
    }

    [Fact]
    public async Task Move_WithBadDirection_Returns400AndNeverMoves()
    {
        var result = await CreateController().Move(1, "sideways");

        Assert.IsType<BadRequestObjectResult>(result);
        _repo.Verify(r => r.MoveSlotAsync(It.IsAny<int>(), It.IsAny<int>()), Times.Never);
    }

    [Fact]
    public async Task Move_WhenAtEdge_Returns400()
    {
        _repo.Setup(r => r.MoveSlotAsync(1, -1)).ReturnsAsync(MoveSlotResult.OutOfRange);

        Assert.IsType<BadRequestObjectResult>(await CreateController().Move(1, "up"));
    }

    [Fact]
    public async Task Move_WhenMissing_Returns404()
    {
        _repo.Setup(r => r.MoveSlotAsync(999, 1)).ReturnsAsync(MoveSlotResult.NotFound);

        Assert.IsType<NotFoundResult>(await CreateController().Move(999, "down"));
    }
}
