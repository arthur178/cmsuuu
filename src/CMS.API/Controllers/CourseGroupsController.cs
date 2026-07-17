using CMS.API.Models;
using CMS.API.Repositories;
using Microsoft.AspNetCore.Mvc;

namespace CMS.API.Controllers;

[ApiController]
[Route("api/coursegroups")]
[Produces("application/json")]
public class CourseGroupsController(ICourseGroupRepository repository) : ControllerBase
{
    /// <summary>All course groups.</summary>
    [HttpGet]
    [ProducesResponseType(typeof(IEnumerable<CourseGroup>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IEnumerable<CourseGroup>>> GetAll()
        => Ok(await repository.GetAllAsync());

    /// <summary>Filtered search.</summary>
    [HttpPost("query")]
    [ProducesResponseType(typeof(IEnumerable<CourseGroup>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IEnumerable<CourseGroup>>> Query([FromBody] CourseGroupQuery query)
        => Ok(await repository.QueryAsync(query ?? new CourseGroupQuery()));

    /// <summary>Single course group.</summary>
    [HttpGet("{pkid:int}")]
    [ProducesResponseType(typeof(CourseGroup), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<CourseGroup>> GetByPkid(short pkid)
    {
        var group = await repository.GetByPkidAsync(pkid);
        return group is null ? NotFound() : Ok(group);
    }

    /// <summary>Create a course group. Description is not checked for uniqueness — the schema declares no such constraint.</summary>
    [HttpPost]
    [ProducesResponseType(typeof(CourseGroup), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<CourseGroup>> Create([FromBody] CourseGroupRequest request)
    {
        var pkid = await repository.CreateAsync(request);
        var created = await repository.GetByPkidAsync(pkid);

        return CreatedAtAction(nameof(GetByPkid), new { pkid }, created);
    }

    /// <summary>Update a course group. The pkid comes from the body.</summary>
    [HttpPut]
    [ProducesResponseType(typeof(CourseGroup), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<CourseGroup>> Update([FromBody] CourseGroupRequest request)
    {
        if (request.Pkid <= 0)
            return BadRequest("pkid is required.");

        if (!await repository.UpdateAsync(request))
            return NotFound();

        return Ok(await repository.GetByPkidAsync(request.Pkid));
    }

    /// <summary>
    /// Delete a course group — only when nothing references it.
    ///
    /// The in-use check is a safety mechanism, not a courtesy. FK_Course_CourseGroup is
    /// ON DELETE CASCADE, so deleting a group that still has courses would silently delete those
    /// courses (and their certification / job-category rows) instead of failing. Refusing with 409
    /// means the DELETE below is only ever issued for an empty group, and the cascade never fires.
    /// </summary>
    [HttpDelete("{pkid:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Delete(short pkid)
    {
        if (await repository.IsInUseAsync(pkid))
            return Conflict($"主代碼 '{pkid}' 已被課程或廠商課程群組使用，無法刪除。");

        return await repository.DeleteAsync(pkid) ? NoContent() : NotFound();
    }
}
