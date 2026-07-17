using CMS.API.Controllers;
using CMS.API.Models;
using CMS.API.Repositories;
using Microsoft.AspNetCore.Mvc;
using Moq;

namespace CMS.API.Tests;

public class LookupsControllerTests
{
    private readonly Mock<ILookupRepository> _repo = new(MockBehavior.Strict);

    private LookupsController CreateController() => new(_repo.Object);

    // ---------- PromoCode lookup (FeaturedPromoItem form) ----------

    [Fact]
    public async Task GetPromotions_ReturnsRichLookupWithCodeTopicDescription()
    {
        var promotions = new[]
        {
            new PromotionLookup
            {
                Pkid = 10,
                PromoCode = "20251215_n8n",
                Topic = "n8n自動化三部曲",
                Description = "從自動化新手到企業級AI架構師學習路徑",
            },
            new PromotionLookup { Pkid = 11, PromoCode = "251211_GoogleAI", Topic = "Google AI工具一次掌握", Description = "不需技術基礎！" },
        };
        _repo.Setup(r => r.GetPromotionsAsync()).ReturnsAsync(promotions);

        var result = await CreateController().GetPromotions();

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        var payload = Assert.IsAssignableFrom<IEnumerable<PromotionLookup>>(ok.Value).ToList();
        Assert.Equal(2, payload.Count);
        Assert.Equal("20251215_n8n", payload[0].PromoCode);
        Assert.Equal("n8n自動化三部曲", payload[0].Topic);
        _repo.Verify(r => r.GetPromotionsAsync(), Times.Once);
    }

    // ---------- TrainingCenter tabs ----------

    [Fact]
    public async Task GetTrainingCenters_ReturnsSlimOptions()
    {
        var centers = new[]
        {
            new LookupItem { Pkid = 1, Label = "台北" },
            new LookupItem { Pkid = 2, Label = "新竹" },
        };
        _repo.Setup(r => r.GetTrainingCentersAsync()).ReturnsAsync(centers);

        var result = await CreateController().GetTrainingCenters();

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        var payload = Assert.IsAssignableFrom<IEnumerable<LookupItem>>(ok.Value).ToList();
        Assert.Equal("台北", payload[0].Label);
        Assert.Equal(2, payload.Count);
    }
}
