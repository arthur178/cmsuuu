using CMS.API.Models;
using CMS.API.Repositories;
using Microsoft.AspNetCore.Mvc;

namespace CMS.API.Controllers;

[ApiController]
[Route("api/publishstatuses")]
[Produces("application/json")]
public class PublishStatusesController(IPublishStatusRepository repository) : ControllerBase
{
    /// <summary>All publish statuses.</summary>
    [HttpGet]
    [ProducesResponseType(typeof(IEnumerable<PublishStatus>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IEnumerable<PublishStatus>>> GetAll()
        => Ok(await repository.GetAllAsync());

    /// <summary>Filtered search.</summary>
    [HttpPost("query")]
    [ProducesResponseType(typeof(IEnumerable<PublishStatus>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IEnumerable<PublishStatus>>> Query([FromBody] PublishStatusQuery query)
        => Ok(await repository.QueryAsync(query ?? new PublishStatusQuery()));

    /// <summary>Single publish status.</summary>
    [HttpGet("{pkid:int}")]
    [ProducesResponseType(typeof(PublishStatus), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<PublishStatus>> GetByPkid(byte pkid)
    {
        var status = await repository.GetByPkidAsync(pkid);
        return status is null ? NotFound() : Ok(status);
    }

    /// <summary>Create a publish status. The pkid is caller-supplied — this table has no IDENTITY column.</summary>
    [HttpPost]
    [ProducesResponseType(typeof(PublishStatus), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<PublishStatus>> Create([FromBody] PublishStatusRequest request)
    {
        if (request.Pkid == 0)
            return BadRequest("主代碼為必填，且需介於 1 到 255。");

        if (await repository.PkidExistsAsync(request.Pkid))
            return Conflict($"主代碼 '{request.Pkid}' 已存在。");

        var pkid = await repository.CreateAsync(request);
        var created = await repository.GetByPkidAsync(pkid);

        return CreatedAtAction(nameof(GetByPkid), new { pkid }, created);
    }

    /// <summary>Update a publish status. The pkid comes from the body and is itself immutable.</summary>
    [HttpPut]
    [ProducesResponseType(typeof(PublishStatus), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<PublishStatus>> Update([FromBody] PublishStatusRequest request)
    {
        if (request.Pkid == 0)
            return BadRequest("pkid is required.");

        if (!await repository.UpdateAsync(request))
            return NotFound();

        return Ok(await repository.GetByPkidAsync(request.Pkid));
    }

    /// <summary>Delete a publish status. Blocked while any Course or Promotion2 still references it.</summary>
    [HttpDelete("{pkid:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Delete(byte pkid)
    {
        if (await repository.IsInUseAsync(pkid))
            return Conflict($"主代碼 '{pkid}' 已被課程或活動使用，無法刪除。");

        return await repository.DeleteAsync(pkid) ? NoContent() : NotFound();
    }
}
