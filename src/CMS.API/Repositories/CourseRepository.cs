using System.Data;
using CMS.API.Infrastructure;
using CMS.API.Models;
using Dapper;

namespace CMS.API.Repositories;

public class CourseRepository(IDbConnectionFactory connectionFactory, IRowAuditWriter audit) : ICourseRepository
{
    /// <summary>Scalar snapshot of a Course row for auditing (first string column = Title).</summary>
    private sealed class CourseAudit
    {
        public int Pkid { get; set; }
        public string Title { get; set; } = string.Empty;
        public string? OfficialTitle { get; set; }
        public string CourseId { get; set; } = string.Empty;
        public string ProdCourseId { get; set; } = string.Empty;
        public string FriendlyUrl { get; set; } = string.Empty;
        public int DisplayOrder { get; set; }
        public short PartnerPkid { get; set; }
        public short? CourseGroupPkid { get; set; }
        public byte PublishStatusPkid { get; set; }
        public DateOnly ScheduleOn { get; set; }
        public DateOnly ScheduleOff { get; set; }
        public short Hour { get; set; }
        public decimal ListPrice { get; set; }
        public decimal LearningCredit { get; set; }
        public string? Material { get; set; }
        public string? Objective { get; set; }
        public string? Target { get; set; }
        public string? Prerequisites { get; set; }
        public string? Outline { get; set; }
        public string? TowardCertOrExam { get; set; }
        public string? Note { get; set; }
        public string? OtherInfo { get; set; }
        public bool CanRepeat { get; set; }
    }

    private const string AuditSelect = """
        SELECT  c.pkid               AS Pkid,
                c.Title              AS Title,
                c.OfficialTitle      AS OfficialTitle,
                c.CourseId           AS CourseId,
                c.ProdCourseId       AS ProdCourseId,
                c.FriendlyUrl        AS FriendlyUrl,
                c.DisplayOrder       AS DisplayOrder,
                c.Partner_pkid       AS PartnerPkid,
                c.CourseGroup_pkid   AS CourseGroupPkid,
                c.PublishStatus_pkid AS PublishStatusPkid,
                c.ScheduleOn         AS ScheduleOn,
                c.ScheduleOff        AS ScheduleOff,
                c.Hour               AS Hour,
                c.ListPrice          AS ListPrice,
                c.LearningCredit     AS LearningCredit,
                c.Material           AS Material,
                c.Objective          AS Objective,
                c.Target             AS Target,
                c.Prerequisites      AS Prerequisites,
                c.Outline            AS Outline,
                c.TowardCertOrExam   AS TowardCertOrExam,
                c.Note               AS Note,
                c.OtherInfo          AS OtherInfo,
                c.CanRepeat          AS CanRepeat
        FROM    Course c WHERE c.pkid = @Pkid
        """;

    private static Task<CourseAudit?> LoadAuditAsync(IDbConnection db, IDbTransaction tx, int pkid) =>
        db.QuerySingleOrDefaultAsync<CourseAudit>(AuditSelect, new { Pkid = pkid }, tx);

    private const string SelectList = """
        SELECT  c.pkid, c.Title, c.OfficialTitle, c.CourseId, c.ProdCourseId, c.FriendlyUrl,
                c.DisplayOrder,
                c.Partner_pkid       AS PartnerPkid,
                c.CourseGroup_pkid   AS CourseGroupPkid,
                c.PublishStatus_pkid AS PublishStatusPkid,
                c.ScheduleOn, c.ScheduleOff, c.Hour, c.ListPrice, c.LearningCredit,
                c.Material, c.Objective, c.Target, c.Prerequisites, c.Outline,
                c.TowardCertOrExam, c.Note, c.OtherInfo, c.CanRepeat,
                (SELECT COUNT(1) FROM CourseFAQ            f  WHERE f.Course_pkid  = c.pkid) AS FaqCount,
                (SELECT COUNT(1) FROM CourseRelatedLink    rl WHERE rl.Course_pkid = c.pkid) AS RelatedLinkCount,
                (SELECT COUNT(1) FROM HotCourse            hc WHERE hc.Course_pkid = c.pkid) AS HotCourseCount,
                (SELECT COUNT(1) FROM CourseRecomm         cr WHERE cr.CourseId = c.CourseId
                                                                 OR cr.RecommCourseId = c.CourseId) AS RecommCount,
                (SELECT COUNT(1) FROM CourseInCertification ic WHERE ic.Course_pkid = c.pkid) AS CertificationCount,
                (SELECT COUNT(1) FROM CourseJobCategories   jc WHERE jc.Course_pkid = c.pkid) AS JobCategoryCount,
                p.pkid AS Pkid, p.Name, p.NameOnCourseDetailPage,
                g.pkid AS Pkid, g.Description,
                s.pkid AS Pkid, s.Description
        FROM        Course        c
        JOIN        Partner       p ON p.pkid = c.Partner_pkid
        LEFT JOIN   CourseGroup   g ON g.pkid = c.CourseGroup_pkid
        JOIN        PublishStatus s ON s.pkid = c.PublishStatus_pkid
        """;

    private const string OrderBy = " ORDER BY c.DisplayOrder, c.CourseId";

    /// <summary>
    /// Multi-map the three FK nav objects. On a LEFT JOIN miss Dapper still constructs a
    /// CourseGroup instance rather than handing back null, so the optional group is nulled out
    /// explicitly when its pkid did not come through.
    /// </summary>
    private static Course Map(Course course, Partner partner, CourseGroup? group, PublishStatus status)
    {
        course.Partner = partner;
        course.CourseGroup = group is { Pkid: > 0 } ? group : null;
        course.PublishStatus = status;
        return course;
    }

    private async Task<IEnumerable<Course>> QueryCoursesAsync(string sql, object? param = null)
    {
        using var db = connectionFactory.Create();
        return await db.QueryAsync<Course, Partner, CourseGroup, PublishStatus, Course>(
            sql, Map, param, splitOn: "Pkid,Pkid,Pkid");
    }

    public Task<IEnumerable<Course>> GetAllAsync()
        => QueryCoursesAsync(SelectList + OrderBy);

    public async Task<IEnumerable<Course>> QueryAsync(CourseQuery query)
    {
        var where = new List<string>();
        var p = new DynamicParameters();

        if (!string.IsNullOrWhiteSpace(query.Keyword))
        {
            where.Add("""
                (c.Title LIKE @Keyword
                 OR c.OfficialTitle LIKE @Keyword
                 OR c.CourseId LIKE @Keyword
                 OR c.ProdCourseId LIKE @Keyword
                 OR c.FriendlyUrl LIKE @Keyword)
                """);
            p.Add("Keyword", $"%{query.Keyword.Trim()}%");
        }

        if (query.PartnerPkid.HasValue)
        {
            where.Add("c.Partner_pkid = @PartnerPkid");
            p.Add("PartnerPkid", query.PartnerPkid.Value);
        }

        if (query.CourseGroupPkid.HasValue)
        {
            where.Add("c.CourseGroup_pkid = @CourseGroupPkid");
            p.Add("CourseGroupPkid", query.CourseGroupPkid.Value);
        }

        if (query.PublishStatusPkid.HasValue)
        {
            where.Add("c.PublishStatus_pkid = @PublishStatusPkid");
            p.Add("PublishStatusPkid", query.PublishStatusPkid.Value);
        }

        if (query.ScheduleOnFrom.HasValue)
        {
            where.Add("c.ScheduleOn >= @ScheduleOnFrom");
            p.Add("ScheduleOnFrom", query.ScheduleOnFrom.Value);
        }

        if (query.ScheduleOnTo.HasValue)
        {
            where.Add("c.ScheduleOn <= @ScheduleOnTo");
            p.Add("ScheduleOnTo", query.ScheduleOnTo.Value);
        }

        if (query.ScheduleOffFrom.HasValue)
        {
            where.Add("c.ScheduleOff >= @ScheduleOffFrom");
            p.Add("ScheduleOffFrom", query.ScheduleOffFrom.Value);
        }

        if (query.ScheduleOffTo.HasValue)
        {
            where.Add("c.ScheduleOff <= @ScheduleOffTo");
            p.Add("ScheduleOffTo", query.ScheduleOffTo.Value);
        }

        if (query.CanRepeat.HasValue)
        {
            where.Add("c.CanRepeat = @CanRepeat");
            p.Add("CanRepeat", query.CanRepeat.Value);
        }

        var sql = SelectList
            + (where.Count > 0 ? $" WHERE {string.Join(" AND ", where)}" : string.Empty)
            + OrderBy;

        return await QueryCoursesAsync(sql, p);
    }

    public async Task<Course?> GetByPkidAsync(int pkid)
    {
        using var db = connectionFactory.Create();

        var courses = await db.QueryAsync<Course, Partner, CourseGroup, PublishStatus, Course>(
            $"{SelectList} WHERE c.pkid = @Pkid", Map, new { Pkid = pkid }, splitOn: "Pkid,Pkid,Pkid");

        var course = courses.SingleOrDefault();
        if (course is null) return null;

        // n-n: separate queries on the same connection. Joining these into the list query would
        // fan the course rows out once per certification / job category.
        // Certification.Title is nchar(100) — RTRIM or every label arrives padded to 100 chars.
        var certifications = await db.QueryAsync<LookupItem>("""
            SELECT  ct.pkid                                              AS Pkid,
                    p.Name + ' — ' + ISNULL(RTRIM(ct.Title), '(未命名)')  AS Label
            FROM    CourseInCertification ic
            JOIN    Certification ct ON ct.pkid = ic.Certification_pkid
            JOIN    Partner       p  ON p.pkid  = ct.Partner_pkid
            WHERE   ic.Course_pkid = @Pkid
            ORDER BY p.Name, ct.Title
            """, new { Pkid = pkid });

        var jobCategories = await db.QueryAsync<LookupItem>("""
            SELECT  CAST(j.pkid AS int) AS Pkid,
                    j.Description       AS Label
            FROM    CourseJobCategories jc
            JOIN    JobCategory j ON j.pkid = jc.JobCategory_pkid
            WHERE   jc.Course_pkid = @Pkid
            ORDER BY j.Description
            """, new { Pkid = pkid });

        course.CertificationPkids = certifications.Select(c => c.Pkid).ToList();
        course.CertificationNames = certifications.Select(c => c.Label).ToList();
        course.JobCategoryPkids = jobCategories.Select(j => (short)j.Pkid).ToList();
        course.JobCategoryNames = jobCategories.Select(j => j.Label).ToList();

        return course;
    }

    public async Task<int> CreateAsync(CourseRequest request)
    {
        using var db = connectionFactory.Create();
        db.Open();
        using var tx = db.BeginTransaction();

        var pkid = await db.ExecuteScalarAsync<int>("""
            INSERT INTO Course (Title, OfficialTitle, CourseId, ProdCourseId, FriendlyUrl, DisplayOrder,
                Partner_pkid, CourseGroup_pkid, PublishStatus_pkid, ScheduleOn, ScheduleOff, Hour,
                ListPrice, LearningCredit, Material, Objective, Target, Prerequisites, Outline,
                TowardCertOrExam, Note, OtherInfo, CanRepeat)
            VALUES (@Title, @OfficialTitle, @CourseId, @ProdCourseId, @FriendlyUrl, @DisplayOrder,
                @PartnerPkid, @CourseGroupPkid, @PublishStatusPkid, @ScheduleOn, @ScheduleOff, @Hour,
                @ListPrice, @LearningCredit, @Material, @Objective, @Target, @Prerequisites, @Outline,
                @TowardCertOrExam, @Note, @OtherInfo, @CanRepeat);
            SELECT CAST(SCOPE_IDENTITY() AS int);
            """, request, tx);

        await ReplaceCertificationsAsync(db, tx, pkid, request.CertificationPkids);
        await ReplaceJobCategoriesAsync(db, tx, pkid, request.JobCategoryPkids);

        var created = await LoadAuditAsync(db, tx, pkid);
        await audit.LogInsertAsync("Course", created!, db, tx);

        tx.Commit();
        return pkid;
    }

    public async Task<bool> UpdateAsync(CourseRequest request)
    {
        using var db = connectionFactory.Create();
        db.Open();
        using var tx = db.BeginTransaction();

        // Load the "before" first: it is the existence check and feeds the audit's changed columns.
        var before = await LoadAuditAsync(db, tx, request.Pkid);
        if (before is null)
        {
            tx.Rollback();
            return false;
        }

        await db.ExecuteAsync("""
            UPDATE Course
            SET    Title              = @Title,
                   OfficialTitle      = @OfficialTitle,
                   CourseId           = @CourseId,
                   ProdCourseId       = @ProdCourseId,
                   FriendlyUrl        = @FriendlyUrl,
                   DisplayOrder       = @DisplayOrder,
                   Partner_pkid       = @PartnerPkid,
                   CourseGroup_pkid   = @CourseGroupPkid,
                   PublishStatus_pkid = @PublishStatusPkid,
                   ScheduleOn         = @ScheduleOn,
                   ScheduleOff        = @ScheduleOff,
                   Hour               = @Hour,
                   ListPrice          = @ListPrice,
                   LearningCredit     = @LearningCredit,
                   Material           = @Material,
                   Objective          = @Objective,
                   Target             = @Target,
                   Prerequisites      = @Prerequisites,
                   Outline            = @Outline,
                   TowardCertOrExam   = @TowardCertOrExam,
                   Note               = @Note,
                   OtherInfo          = @OtherInfo,
                   CanRepeat          = @CanRepeat
            WHERE  pkid = @Pkid
            """, request, tx);

        await ReplaceCertificationsAsync(db, tx, request.Pkid, request.CertificationPkids);
        await ReplaceJobCategoriesAsync(db, tx, request.Pkid, request.JobCategoryPkids);

        var after = await LoadAuditAsync(db, tx, request.Pkid);
        await audit.LogUpdateAsync("Course", before, after!, db, tx);

        tx.Commit();
        return true;
    }

    /// <summary>
    /// Only ever reached when <see cref="IsInUseAsync"/> returned false. The two junction tables
    /// cascade away with the course; the guarded children do not.
    /// </summary>
    public async Task<bool> DeleteAsync(int pkid)
    {
        using var db = connectionFactory.Create();
        db.Open();
        using var tx = db.BeginTransaction();

        var before = await LoadAuditAsync(db, tx, pkid);
        if (before is null)
        {
            tx.Rollback();
            return false;
        }

        await db.ExecuteAsync("DELETE FROM Course WHERE pkid = @Pkid", new { Pkid = pkid }, tx);
        await audit.LogDeleteAsync("Course", before, db, tx);

        tx.Commit();
        return true;
    }

    public async Task<bool> IsInUseAsync(int pkid)
    {
        using var db = connectionFactory.Create();

        // CourseRecomm names courses by the CourseId varchar and carries no FK — deleting the course
        // would leave its rows behind in both directions rather than failing.
        return await db.ExecuteScalarAsync<int>("""
            SELECT CASE WHEN EXISTS (SELECT 1 FROM CourseFAQ         WHERE Course_pkid = @Pkid)
                          OR EXISTS (SELECT 1 FROM CourseRelatedLink WHERE Course_pkid = @Pkid)
                          OR EXISTS (SELECT 1 FROM HotCourse         WHERE Course_pkid = @Pkid)
                          OR EXISTS (SELECT 1 FROM CourseRecomm cr
                                     JOIN Course c ON c.pkid = @Pkid
                                     WHERE cr.CourseId = c.CourseId
                                        OR cr.RecommCourseId = c.CourseId)
                        THEN 1 ELSE 0 END
            """, new { Pkid = pkid }) == 1;
    }

    /// <summary>n-n write pattern: delete-then-reinsert the CourseInCertification rows.</summary>
    private static async Task ReplaceCertificationsAsync(
        IDbConnection db, IDbTransaction tx, int pkid, List<int> certificationPkids)
    {
        await db.ExecuteAsync(
            "DELETE FROM CourseInCertification WHERE Course_pkid = @Pkid", new { Pkid = pkid }, tx);

        if (certificationPkids.Count == 0) return;

        await db.ExecuteAsync("""
            INSERT INTO CourseInCertification (Course_pkid, Certification_pkid)
            SELECT @Pkid, ct.pkid FROM Certification ct WHERE ct.pkid IN @CertificationPkids
            """, new { Pkid = pkid, CertificationPkids = certificationPkids }, tx);
    }

    /// <summary>n-n write pattern: delete-then-reinsert the CourseJobCategories rows.</summary>
    private static async Task ReplaceJobCategoriesAsync(
        IDbConnection db, IDbTransaction tx, int pkid, List<short> jobCategoryPkids)
    {
        await db.ExecuteAsync(
            "DELETE FROM CourseJobCategories WHERE Course_pkid = @Pkid", new { Pkid = pkid }, tx);

        if (jobCategoryPkids.Count == 0) return;

        await db.ExecuteAsync("""
            INSERT INTO CourseJobCategories (Course_pkid, JobCategory_pkid)
            SELECT @Pkid, j.pkid FROM JobCategory j WHERE j.pkid IN @JobCategoryPkids
            """, new { Pkid = pkid, JobCategoryPkids = jobCategoryPkids }, tx);
    }
}
