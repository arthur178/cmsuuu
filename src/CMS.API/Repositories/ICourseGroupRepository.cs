using CMS.API.Models;

namespace CMS.API.Repositories;

public interface ICourseGroupRepository
{
    Task<IEnumerable<CourseGroup>> GetAllAsync();
    Task<IEnumerable<CourseGroup>> QueryAsync(CourseGroupQuery query);
    Task<CourseGroup?> GetByPkidAsync(short pkid);
    Task<short> CreateAsync(CourseGroupRequest request);
    Task<bool> UpdateAsync(CourseGroupRequest request);
    Task<bool> DeleteAsync(short pkid);

    /// <summary>
    /// True when any Course or PartnerCourseGroup references this group.
    ///
    /// MUST be checked before <see cref="DeleteAsync"/>. FK_Course_CourseGroup is declared
    /// ON DELETE CASCADE (course.sql:343), so deleting an in-use group does not fail — it deletes
    /// every Course in the group, cascading on into CourseInCertification and CourseJobCategories.
    /// Refusing here is what keeps that cascade unreachable.
    /// </summary>
    Task<bool> IsInUseAsync(short pkid);
}
