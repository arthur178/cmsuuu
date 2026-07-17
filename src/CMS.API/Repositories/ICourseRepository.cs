using CMS.API.Models;

namespace CMS.API.Repositories;

public interface ICourseRepository
{
    Task<IEnumerable<Course>> GetAllAsync();
    Task<IEnumerable<Course>> QueryAsync(CourseQuery query);

    /// <summary>Single course, including both n-n lists.</summary>
    Task<Course?> GetByPkidAsync(int pkid);

    Task<int> CreateAsync(CourseRequest request);
    Task<bool> UpdateAsync(CourseRequest request);
    Task<bool> DeleteAsync(int pkid);

    /// <summary>
    /// True when a CourseFAQ, CourseRelatedLink, HotCourse or CourseRecomm row references this
    /// course. The first three carry non-cascading FKs and would abort the DELETE with a SQL error;
    /// CourseRecomm references courses by the CourseId varchar with no FK at all and would be
    /// silently orphaned.
    ///
    /// CourseInCertification and CourseJobCategories are deliberately NOT checked — both are
    /// ON DELETE CASCADE off Course, and clearing those assignments on delete is the intent.
    /// </summary>
    Task<bool> IsInUseAsync(int pkid);
}
