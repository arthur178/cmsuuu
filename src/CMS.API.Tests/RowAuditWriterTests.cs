using System.Security.Claims;
using CMS.API.Infrastructure;
using Microsoft.AspNetCore.Http;
using Moq;

namespace CMS.API.Tests;

public class RowAuditWriterTests
{
    /// <summary>
    /// Mirrors a real entity's shape: an int pkid, then string and non-string columns in declaration
    /// order. Title is the first string property, so it drives Insert/Delete ActionDesc.
    /// </summary>
    private class Sample
    {
        public int Pkid { get; set; }
        public string Title { get; set; } = string.Empty;
        public string Code { get; set; } = string.Empty;
        public int DisplayOrder { get; set; }
        public bool IsActive { get; set; }
    }

    // The connection factory is never touched by the Build* methods under test — a loose mock is enough.
    private readonly Mock<IDbConnectionFactory> _connectionFactory = new();

    /// <summary>A writer whose current request carries the given UserName claim (null → no user).</summary>
    private RowAuditWriter CreateWriter(string? userName = "Alice 愛麗絲")
    {
        var accessor = new Mock<IHttpContextAccessor>();
        if (userName is null)
        {
            accessor.Setup(a => a.HttpContext).Returns((HttpContext?)null);
        }
        else
        {
            var principal = new ClaimsPrincipal(
                new ClaimsIdentity(new[] { new Claim("UserName", userName) }, "TestAuth"));
            accessor.Setup(a => a.HttpContext).Returns(new DefaultHttpContext { User = principal });
        }

        return new RowAuditWriter(_connectionFactory.Object, accessor.Object);
    }

    [Fact]
    public void BuildInsert_UsesFirstStringPropertyAsActionDesc()
    {
        var writer = CreateWriter();
        var entity = new Sample { Pkid = 7, Title = "Azure 系統管理", Code = "AZ-104" };

        var audit = writer.BuildInsert("Course", entity);

        Assert.Equal("Course", audit.TableName);
        Assert.Equal("Insert", audit.ActionType);
        Assert.Equal("Azure 系統管理", audit.ActionDesc);
    }

    [Fact]
    public void BuildDelete_UsesFirstStringPropertyAsActionDesc()
    {
        var writer = CreateWriter();
        var entity = new Sample { Pkid = 9, Title = "Azure 開發", Code = "AZ-204" };

        var audit = writer.BuildDelete("Course", entity);

        Assert.Equal("Delete", audit.ActionType);
        Assert.Equal("Azure 開發", audit.ActionDesc);
    }

    [Fact]
    public void BuildUpdate_ListsExactlyTheChangedPropertyNames()
    {
        var writer = CreateWriter();
        var before = new Sample { Pkid = 1, Title = "Old", Code = "C-1", DisplayOrder = 1, IsActive = false };
        var after = new Sample { Pkid = 1, Title = "New", Code = "C-1", DisplayOrder = 2, IsActive = false };

        var audit = writer.BuildUpdate("Course", before, after);

        Assert.NotNull(audit);
        Assert.Equal("Update", audit!.ActionType);
        // Only Title and DisplayOrder differ; Pkid / Code / IsActive are unchanged and excluded.
        Assert.Equal("Title, DisplayOrder", audit.ActionDesc);
    }

    [Fact]
    public void BuildUpdate_ReturnsNullWhenNothingChanged()
    {
        var writer = CreateWriter();
        var before = new Sample { Pkid = 1, Title = "Same", Code = "C-1", DisplayOrder = 3, IsActive = true };
        var after = new Sample { Pkid = 1, Title = "Same", Code = "C-1", DisplayOrder = 3, IsActive = true };

        Assert.Null(writer.BuildUpdate("Course", before, after));
    }

    [Fact]
    public void PrimaryKeyValues_ReadsThePkidByReflection()
    {
        var writer = CreateWriter();

        var audit = writer.BuildInsert("Course", new Sample { Pkid = 42, Title = "X" });

        Assert.Equal("42", audit.PrimaryKeyValues);
    }

    [Fact]
    public void UserName_ComesFromTheUserNameClaim()
    {
        var writer = CreateWriter("Bob 鮑伯");

        var audit = writer.BuildInsert("Course", new Sample { Pkid = 1, Title = "X" });

        Assert.Equal("Bob 鮑伯", audit.UserName);
    }

    [Fact]
    public void UserName_FallsBackToSystemWithNoAuthenticatedUser()
    {
        var writer = CreateWriter(userName: null);

        var audit = writer.BuildInsert("Course", new Sample { Pkid = 1, Title = "X" });

        Assert.Equal("system", audit.UserName);
    }

    [Fact]
    public void ActionDesc_IsTruncatedTo1000Characters()
    {
        var writer = CreateWriter();
        var entity = new Sample { Pkid = 1, Title = new string('x', 1500) };

        var audit = writer.BuildInsert("Course", entity);

        Assert.Equal(RowAuditWriter.MaxActionDescLength, audit.ActionDesc!.Length);
        Assert.Equal(1000, audit.ActionDesc.Length);
    }
}
