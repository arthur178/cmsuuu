using System.Text.Json;

namespace CMS.API.Infrastructure;

/// <summary>
/// Global catch-all for unhandled exceptions thrown anywhere downstream (controllers, repositories,
/// Dapper/SQL). Logs the full exception server-side and returns ONE consistent JSON error response
/// with status 500 carrying only a generic, safe message — never the stack trace, SQL text, or
/// connection details.
///
/// It sits first in the pipeline so it wraps everything, but it only reacts to *thrown* exceptions.
/// Meaningful HTTP responses produced without throwing — 401 (unauthenticated), 403 (forbidden),
/// 400/validation, 404, 409 — flow straight through untouched.
/// </summary>
public sealed class ExceptionHandlingMiddleware(RequestDelegate next, ILogger<ExceptionHandlingMiddleware> logger)
{
    /// <summary>The single, safe body returned for any unexpected error.</summary>
    public const string GenericMessage = "An unexpected error occurred.";

    public async Task InvokeAsync(HttpContext context)
    {
        try
        {
            await next(context);
        }
        catch (Exception ex)
        {
            // Full detail (message + stack trace) stays server-side only.
            logger.LogError(ex, "Unhandled exception processing {Method} {Path}",
                context.Request.Method, context.Request.Path);

            // If the response has already begun streaming we can't safely rewrite it.
            if (context.Response.HasStarted)
                throw;

            context.Response.Clear();
            context.Response.StatusCode = StatusCodes.Status500InternalServerError;
            context.Response.ContentType = "application/json";

            var payload = JsonSerializer.Serialize(new { message = GenericMessage });
            await context.Response.WriteAsync(payload);
        }
    }
}
