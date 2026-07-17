using CMS.API.Models;
using CMS.API.Repositories;
using Microsoft.AspNetCore.Mvc;

namespace CMS.API.Controllers;

[ApiController]
[Route("api/courses")]
[Produces("application/json")]
public class CoursesController(ICourseRepository repository) : ControllerBase
{
    /// <summary>All courses, with their Partner / CourseGroup / PublishStatus nav objects.</summary>
    [HttpGet]
    [ProducesResponseType(typeof(IEnumerable<Course>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IEnumerable<Course>>> GetAll()
        => Ok(await repository.GetAllAsync());

    /// <summary>Filtered search.</summary>
    [HttpPost("query")]
    [ProducesResponseType(typeof(IEnumerable<Course>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IEnumerable<Course>>> Query([FromBody] CourseQuery query)
        => Ok(await repository.QueryAsync(query ?? new CourseQuery()));

    /// <summary>Single course, including its certification and job-category assignments.</summary>
    [HttpGet("{pkid:int}")]
    [ProducesResponseType(typeof(Course), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<Course>> GetByPkid(int pkid)
    {
        var course = await repository.GetByPkidAsync(pkid);
        return course is null ? NotFound() : Ok(course);
    }

    /// <summary>Create a course. CourseId is not checked for uniqueness — the schema declares no such constraint.</summary>
    [HttpPost]
    [ProducesResponseType(typeof(Course), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<Course>> Create([FromBody] CourseRequest request)
    {
        var pkid = await repository.CreateAsync(request);
        var created = await repository.GetByPkidAsync(pkid);

        return CreatedAtAction(nameof(GetByPkid), new { pkid }, created);
    }

    /// <summary>Update a course. The pkid comes from the body.</summary>
    [HttpPut]
    [ProducesResponseType(typeof(Course), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<Course>> Update([FromBody] CourseRequest request)
    {
        if (request.Pkid <= 0)
            return BadRequest("pkid is required.");

        if (!await repository.UpdateAsync(request))
            return NotFound();

        return Ok(await repository.GetByPkidAsync(request.Pkid));
    }

    /// <summary>
    /// Delete a course, along with its certification / job-category assignments (those cascade).
    ///
    /// Refused with 409 while a CourseFAQ, CourseRelatedLink, HotCourse or CourseRecomm row still
    /// references it: the first three would abort the DELETE with a SQL error, and CourseRecomm —
    /// which has no FK — would be silently orphaned.
    /// </summary>
    [HttpDelete("{pkid:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Delete(int pkid)
    {
        if (await repository.IsInUseAsync(pkid))
            return Conflict($"主代碼 '{pkid}' 已被課程問答、相關連結、熱門課程或推薦課程使用，無法刪除。");

        return await repository.DeleteAsync(pkid) ? NoContent() : NotFound();
    }
}
