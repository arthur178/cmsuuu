using CMS.API.Models;
using CMS.API.Repositories;
using Microsoft.AspNetCore.Mvc;

namespace CMS.API.Controllers;

[ApiController]
[Route("api/rowaudit")]
[Produces("application/json")]
public class RowAuditController(IRowAuditRepository repository) : ControllerBase
{
    /// <summary>
    /// The audit history for a single record, newest change first — e.g.
    /// <c>GET /api/rowaudit?tableName=Course&amp;pkid=123</c>.
    /// </summary>
    [HttpGet]
    [ProducesResponseType(typeof(IEnumerable<RowAuditEntry>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<IEnumerable<RowAuditEntry>>> Get(
        [FromQuery] string? tableName, [FromQuery] int pkid)
    {
        if (string.IsNullOrWhiteSpace(tableName))
            return BadRequest("tableName is required.");

        return Ok(await repository.GetForRecordAsync(tableName.Trim(), pkid));
    }
}
