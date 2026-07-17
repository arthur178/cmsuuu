using CMS.API.Controllers;
using CMS.API.Models;
using CMS.API.Repositories;
using Microsoft.AspNetCore.Mvc;
using Moq;

namespace CMS.API.Tests;

public class RowAuditControllerTests
{
    private readonly Mock<IRowAuditRepository> _repo = new(MockBehavior.Strict);

    private RowAuditController CreateController() => new(_repo.Object);

    private static RowAuditEntry Entry(DateTime when, string action, string user = "alice", string? desc = null)
        => new() { DateTime = when, ActionType = action, UserName = user, ActionDesc = desc };

    [Fact]
    public async Task Get_FiltersByTableNameAndPkid_AndReturnsRowsNewestFirst()
    {
        // The repository returns newest first; the controller must pass the row order through untouched.
        var rows = new[]
        {
            Entry(new DateTime(2026, 6, 4, 14, 30, 0), "Update", desc: "Description"),
            Entry(new DateTime(2026, 6, 1, 9, 0, 0), "Insert", desc: "課程群組 A"),
        };
        _repo.Setup(r => r.GetForRecordAsync("Course", 123)).ReturnsAsync(rows);

        var result = await CreateController().Get("Course", 123);

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        var payload = Assert.IsAssignableFrom<IEnumerable<RowAuditEntry>>(ok.Value).ToList();
        Assert.Equal(2, payload.Count);
        // Newest (the Update on 6/4) comes first, oldest (the Insert on 6/1) last.
        Assert.Equal("Update", payload[0].ActionType);
        Assert.Equal(new DateTime(2026, 6, 4, 14, 30, 0), payload[0].DateTime);
        Assert.Equal("Insert", payload[1].ActionType);
        _repo.Verify(r => r.GetForRecordAsync("Course", 123), Times.Once);
    }

    [Fact]
    public async Task Get_TrimsTableName_BeforeQuerying()
    {
        _repo.Setup(r => r.GetForRecordAsync("AppUser", 7)).ReturnsAsync([]);

        var result = await CreateController().Get("  AppUser  ", 7);

        Assert.IsType<OkObjectResult>(result.Result);
        _repo.Verify(r => r.GetForRecordAsync("AppUser", 7), Times.Once);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public async Task Get_WithoutTableName_Returns400AndDoesNotQuery(string? tableName)
    {
        var result = await CreateController().Get(tableName, 123);

        Assert.IsType<BadRequestObjectResult>(result.Result);
        _repo.Verify(r => r.GetForRecordAsync(It.IsAny<string>(), It.IsAny<int>()), Times.Never);
    }

    [Fact]
    public async Task Get_WhenNoHistory_ReturnsEmptyList()
    {
        _repo.Setup(r => r.GetForRecordAsync("Partner", 42)).ReturnsAsync([]);

        var result = await CreateController().Get("Partner", 42);

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        Assert.Empty(Assert.IsAssignableFrom<IEnumerable<RowAuditEntry>>(ok.Value));
    }
}
