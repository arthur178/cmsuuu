using CMS.API.Infrastructure;
using CMS.API.Models;
using Dapper;

namespace CMS.API.Repositories;

public class LookupRepository(IDbConnectionFactory connectionFactory) : ILookupRepository
{
    public async Task<IEnumerable<LookupItem>> GetAppUsersAsync()
    {
        using var db = connectionFactory.Create();
        return await db.QueryAsync<LookupItem>("""
            SELECT  pkid AS Pkid,
                    UserName + ' (' + UserId + ')' AS Label
            FROM    AppUser
            ORDER BY UserName
            """);
    }

    public async Task<IEnumerable<LookupItem>> GetAppRolesAsync()
    {
        using var db = connectionFactory.Create();
        return await db.QueryAsync<LookupItem>("""
            SELECT  pkid AS Pkid,
                    RoleName + ' (' + RoleId + ')' AS Label
            FROM    AppRole
            ORDER BY PermissionLevel, RoleId
            """);
    }

    public async Task<IEnumerable<LookupItem>> GetPublishStatusesAsync()
    {
        using var db = connectionFactory.Create();

        // pkid is tinyint here; LookupItem.Pkid is int.
        return await db.QueryAsync<LookupItem>("""
            SELECT  CAST(pkid AS int) AS Pkid,
                    Description       AS Label
            FROM    PublishStatus
            ORDER BY pkid
            """);
    }

    public async Task<IEnumerable<LookupItem>> GetPartnersAsync()
    {
        using var db = connectionFactory.Create();

        // pkid is smallint here; LookupItem.Pkid is int.
        return await db.QueryAsync<LookupItem>("""
            SELECT  CAST(pkid AS int) AS Pkid,
                    Name              AS Label
            FROM    Partner
            ORDER BY DisplayOrder, Name
            """);
    }

    public async Task<IEnumerable<LookupItem>> GetCourseGroupsAsync()
    {
        using var db = connectionFactory.Create();

        // Ordered by name: CourseGroup has no DisplayOrder, and its pkid order means nothing to users.
        return await db.QueryAsync<LookupItem>("""
            SELECT  CAST(pkid AS int) AS Pkid,
                    Description       AS Label
            FROM    CourseGroup
            ORDER BY Description
            """);
    }

    public async Task<IEnumerable<LookupItem>> GetCertificationsAsync()
    {
        using var db = connectionFactory.Create();

        // Certification.Title is nchar(100) — without RTRIM every label arrives padded to 100 chars.
        // It is also nullable, hence the fallback. Prefixed with the partner: titles alone collide.
        return await db.QueryAsync<LookupItem>("""
            SELECT  ct.pkid                                              AS Pkid,
                    p.Name + ' — ' + ISNULL(RTRIM(ct.Title), '(未命名)')  AS Label
            FROM    Certification ct
            JOIN    Partner p ON p.pkid = ct.Partner_pkid
            ORDER BY p.Name, ct.Title
            """);
    }

    public async Task<IEnumerable<LookupItem>> GetJobCategoriesAsync()
    {
        using var db = connectionFactory.Create();

        // pkid is smallint here; LookupItem.Pkid is int.
        return await db.QueryAsync<LookupItem>("""
            SELECT  CAST(pkid AS int) AS Pkid,
                    Description       AS Label
            FROM    JobCategory
            ORDER BY Description
            """);
    }

    public async Task<IEnumerable<LookupItem>> GetTrainingCentersAsync()
    {
        using var db = connectionFactory.Create();

        // pkid is smallint here; LookupItem.Pkid is int. These populate the grid's centre tabs.
        return await db.QueryAsync<LookupItem>("""
            SELECT  CAST(pkid AS int) AS Pkid,
                    Name              AS Label
            FROM    TrainingCenter
            ORDER BY DisplayOrder, Name
            """);
    }

    public async Task<IEnumerable<PromotionLookup>> GetPromotionsAsync()
    {
        using var db = connectionFactory.Create();
        return await db.QueryAsync<PromotionLookup>("""
            SELECT  pkid        AS Pkid,
                    PromoCode   AS PromoCode,
                    Topic       AS Topic,
                    Description AS Description
            FROM    Promotion2
            ORDER BY PromoCode
            """);
    }
}
