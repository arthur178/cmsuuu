using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using CMS.API.Infrastructure;
using CMS.API.Models;
using CMS.API.Repositories;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging;
using Moq;

namespace CMS.API.Tests;

/// <summary>
/// End-to-end coverage of the global <see cref="ExceptionHandlingMiddleware"/> through the real HTTP
/// pipeline: an endpoint whose repository throws returns a generic 500 that leaks nothing, while the
/// meaningful responses (401 unauthenticated, 400/validation) keep behaving exactly as before.
/// </summary>
public class ExceptionHandlingTests : IClassFixture<WebApplicationFactory<Program>>
{
    // ≥ 32 bytes so HMAC-SHA256 accepts it. Issue and validation share this exact key.
    private const string SigningKey = "test-signing-key-0123456789-abcdef";

    // A message that mimics what a real SQL/connection failure would surface — it must NOT leak.
    private const string LeakySqlMessage =
        "A network-related error occurred while establishing a connection to SQL Server "
        + "(Server=.\\SQLEXPRESS;Database=CMS): SELECT * FROM auth.AppUserRole failed.";

    private readonly WebApplicationFactory<Program> _factory;
    private readonly Mock<IAppRoleRepository> _appRoles = new();
    private readonly Mock<IAuthRepository> _auth = new();

    public ExceptionHandlingTests(WebApplicationFactory<Program> factory)
    {
        // The signing key JWT validation resolves through IJwtSigningKeyProvider → IAuthRepository.
        _auth.Setup(r => r.GetSigningKeyAsync()).ReturnsAsync(SigningKey);

        _factory = factory.WithWebHostBuilder(builder =>
            builder.ConfigureTestServices(services =>
            {
                services.RemoveAll<IAppRoleRepository>();
                services.AddScoped(_ => _appRoles.Object);
                services.RemoveAll<IAuthRepository>();
                services.AddScoped(_ => _auth.Object);
            }));
    }

    private static string ValidToken() =>
        new JwtTokenService().CreateToken("helen", "Helen", ["Admin"], SigningKey);

    private HttpClient AuthenticatedClient()
    {
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", ValidToken());
        return client;
    }

    [Fact]
    public async Task ThrowingEndpoint_Returns500WithGenericMessage_AndNoStackTraceOrSql()
    {
        // The repository blows up the way a real DB failure would, exposing SQL + connection detail.
        _appRoles.Setup(r => r.GetAllAsync()).ThrowsAsync(new InvalidOperationException(LeakySqlMessage));

        var response = await AuthenticatedClient().GetAsync("/api/approles");
        var body = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        Assert.Equal("application/json", response.Content.Headers.ContentType?.MediaType);

        // The one safe, generic message is returned...
        Assert.Contains(ExceptionHandlingMiddleware.GenericMessage, body);
        // ...and nothing sensitive leaks: no exception message, SQL text, connection string, or stack trace.
        Assert.DoesNotContain(LeakySqlMessage, body);
        Assert.DoesNotContain("SELECT", body, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("SQLEXPRESS", body, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("InvalidOperationException", body);
        Assert.DoesNotContain("   at ", body); // stack-trace frame marker
    }

    [Fact]
    public async Task Unauthenticated_StillReturns401_NotConvertedTo500()
    {
        // No token: the auth middleware short-circuits with 401 before any controller runs. The
        // exception middleware only reacts to thrown exceptions, so this passes straight through.
        var response = await _factory.CreateClient().GetAsync("/api/approles");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task ValidationError_StillReturns400_NotConvertedTo500()
    {
        // PUT with pkid = 0 is the controller's own BadRequest — a meaningful, non-thrown response.
        var response = await AuthenticatedClient().PutAsJsonAsync("/api/approles", new AppRoleRequest
        {
            Pkid = 0,
            RoleId = "X",
            RoleName = "X",
            PermissionLevel = 1,
        });
        var body = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains("pkid is required", body, StringComparison.OrdinalIgnoreCase);
    }
}

/// <summary>
/// Unit tests for <see cref="ExceptionHandlingMiddleware"/> in isolation. Proves a downstream 403
/// (and any other deliberately-set status) is left untouched, and that a thrown exception is logged
/// in full while the client only ever sees the generic 500 body.
/// </summary>
public class ExceptionHandlingMiddlewareUnitTests
{
    /// <summary>Captures log entries so we can assert the exception detail is logged server-side.</summary>
    private sealed class CapturingLogger : ILogger<ExceptionHandlingMiddleware>
    {
        public readonly List<(LogLevel Level, Exception? Exception, string Message)> Entries = [];

        public IDisposable BeginScope<TState>(TState state) where TState : notnull => NullScope.Instance;
        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception,
            Func<TState, Exception?, string> formatter)
            => Entries.Add((logLevel, exception, formatter(state, exception)));

        private sealed class NullScope : IDisposable
        {
            public static readonly NullScope Instance = new();
            public void Dispose() { }
        }
    }

    private static DefaultHttpContext ContextWithBodyStream()
    {
        var context = new DefaultHttpContext();
        context.Response.Body = new MemoryStream();
        return context;
    }

    private static string ReadBody(HttpContext context)
    {
        context.Response.Body.Position = 0;
        return new StreamReader(context.Response.Body, Encoding.UTF8).ReadToEnd();
    }

    [Theory]
    [InlineData(StatusCodes.Status403Forbidden)]
    [InlineData(StatusCodes.Status401Unauthorized)]
    [InlineData(StatusCodes.Status400BadRequest)]
    [InlineData(StatusCodes.Status200OK)]
    public async Task DeliberateStatus_WithoutThrowing_IsLeftUntouched(int status)
    {
        var logger = new CapturingLogger();
        var context = ContextWithBodyStream();

        // The downstream sets a status WITHOUT throwing (e.g. an authorization ForbidResult → 403).
        var middleware = new ExceptionHandlingMiddleware(ctx =>
        {
            ctx.Response.StatusCode = status;
            return Task.CompletedTask;
        }, logger);

        await middleware.InvokeAsync(context);

        Assert.Equal(status, context.Response.StatusCode);
        Assert.DoesNotContain(ExceptionHandlingMiddleware.GenericMessage, ReadBody(context));
        Assert.Empty(logger.Entries); // nothing was thrown, so nothing is logged
    }

    [Fact]
    public async Task ThrownException_IsLoggedInFull_ButClientGetsOnlyGeneric500()
    {
        var logger = new CapturingLogger();
        var context = ContextWithBodyStream();
        var thrown = new InvalidOperationException("secret SQL: SELECT * FROM auth.AppUser");

        var middleware = new ExceptionHandlingMiddleware(_ => throw thrown, logger);

        await middleware.InvokeAsync(context);

        // Client sees only the generic 500.
        Assert.Equal(StatusCodes.Status500InternalServerError, context.Response.StatusCode);
        Assert.Equal("application/json", context.Response.ContentType);
        var body = ReadBody(context);
        Assert.Contains(ExceptionHandlingMiddleware.GenericMessage, body);
        Assert.DoesNotContain("secret SQL", body);
        Assert.DoesNotContain("SELECT", body, StringComparison.OrdinalIgnoreCase);

        // The full exception is logged server-side at Error level.
        var entry = Assert.Single(logger.Entries);
        Assert.Equal(LogLevel.Error, entry.Level);
        Assert.Same(thrown, entry.Exception);
    }
}
