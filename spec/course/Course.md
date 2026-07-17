# Build Spec for Course
- database schema: `.\database\course.sql`

---

## Summary

`Course` is the central entity of the system: a training course sold by a `Partner`, optionally
filed under a `CourseGroup`, with a `PublishStatus` lifecycle, scheduling dates, pricing, and long
descriptive content. It has n-n relationships with `Certification` and `JobCategory`, and five tables
reference it as a parent.

| Item | Detail |
|------|--------|
| Primary Key | `pkid` int IDENTITY(1,1) |
| Foreign Keys | `Partner_pkid` → Partner (NOT NULL), `CourseGroup_pkid` → CourseGroup (**nullable**), `PublishStatus_pkid` → PublishStatus (NOT NULL) |
| Required Fields | Title, CourseId, ProdCourseId, FriendlyUrl, DisplayOrder, Partner_pkid, PublishStatus_pkid, ScheduleOn, ScheduleOff, Hour, ListPrice, LearningCredit, CanRepeat |
| N-N Relationships | `CourseInCertification` (↔ Certification), `CourseJobCategories` (↔ JobCategory) |
| Primary-Foreign Links | CourseFAQ, CourseRelatedLink, HotCourse (FK-enforced) · CourseRecomm (**no FK**) |
| Query Filters | keyword, Partner, CourseGroup, PublishStatus, ScheduleOn range, ScheduleOff range, CanRepeat |
| Default Sort | `DisplayOrder ASC, CourseId ASC` |

### Two things to get right

**1. Deleting a Course is partly cascading, partly blocking, and partly silent.** Three different
behaviours in one statement:

| Child | FK | On delete |
|-------|----|-----------|
| `CourseInCertification` | `FK_CourseInCertification_Course` | **CASCADE** — junction rows go automatically (correct; they are assignments) |
| `CourseJobCategories` | `FK_CourseJobCategories_Course` | **CASCADE** — same |
| `CourseFAQ` | `FK_CourseFAQ_Course` | no action → **blocks** with a SQL error |
| `CourseRelatedLink` | `FK_CourseRelatedLink_Course` | no action → **blocks** |
| `HotCourse` | `FK_HotCourse_Course` | no action → **blocks** |
| `CourseRecomm` | **none** | **silently orphans** — see below |

`CourseRecomm(CourseId, RecommCourseId)` references courses **by the `CourseId` varchar, not by
pkid, and carries no FK constraint at all** (`course.sql:126-135` — no `ALTER TABLE … ADD CONSTRAINT
FK_CourseRecomm_*` exists anywhere). Deleting a course leaves its recommendation rows behind, in
*both* directions: rows where the deleted course is the subject (`CourseId`) and rows where it is the
recommendation (`RecommCourseId`). Same class of bug as `Seminar.Partner_pkid` in
`spec/course/Partner.md`.

So `DeleteAsync` is guarded by `IsInUseAsync`, which checks **CourseFAQ, CourseRelatedLink,
HotCourse and CourseRecomm** (both `CourseId` and `RecommCourseId`) and returns **409**. It does
*not* check the two junctions — those are supposed to cascade. The blocking FKs would otherwise
surface as a 500, and CourseRecomm would corrupt quietly.

**2. `CourseGroup_pkid` is nullable — and the FK on it cascades the other way.**
`FK_Course_CourseGroup` is `ON DELETE CASCADE`, which means deleting a *CourseGroup* deletes its
*Courses*. That is a hazard of the CourseGroup feature, already guarded there
(`spec/course/CourseGroup.md`); it has no effect on this feature. What matters here is only that the
FK is **nullable**: the form needs a 無 (none) option, the SELECT needs a `LEFT JOIN`, and the nav
object must come back as `null` rather than an empty object.

---

## Localization

### Chinese Table Name

- Course: 課程
- Description: 訓練課程主資料

### Chinese Column Names

Display names for the list page are as supplied:

- pkid: 主代碼
- DisplayOrder: 顯示順序
- CourseId: 簡介代碼
- ProdCourseId: 科目代碼
- Title: 課程名稱
- Partner_pkid → `partner.name`: 原廠
- CourseGroup_pkid → `courseGroup.description`: 課程群組
- PublishStatus_pkid → `publishStatus.description`: 上架狀態
- ScheduleOn: 上架日期
- ScheduleOff: 下架日期
- Hour: 時數
- ListPrice: 定價
- LearningCredit: 點數
- CanRepeat: 允許重聽

Remaining columns (form and detail pages only):

- OfficialTitle: 官方課程名稱
- FriendlyUrl: 友善網址
- Material: 教材
- Objective: 課程目標
- Target: 適合對象
- Prerequisites: 先備知識
- Outline: 課程大綱
- TowardCertOrExam: 考試／認證說明
- Note: 備註
- OtherInfo: 其他資訊
- Certifications (n-n): 認證
- JobCategories (n-n): 職務類別

Note `CourseId` is 簡介代碼 and `ProdCourseId` is 科目代碼, per the supplied hints — **not** the
"course code / product code" reading used in `spec/sample1.spec.md`. The hints win.

---

## Required Fields

Required (NOT NULL):
`Title`, `CourseId`, `ProdCourseId`, `FriendlyUrl`, `DisplayOrder`, `Partner_pkid`,
`PublishStatus_pkid`, `ScheduleOn`, `ScheduleOff`, `Hour`, `ListPrice`, `LearningCredit`, `CanRepeat`

Optional (nullable):
`OfficialTitle`, `CourseGroup_pkid`, `Material`, `Objective`, `Target`, `Prerequisites`, `Outline`,
`TowardCertOrExam`, `Note`, `OtherInfo`

DB defaults: `Hour`, `ListPrice`, `LearningCredit`, `CanRepeat` all default to 0. The form mirrors
those defaults on add.

**No UNIQUE constraint exists on `CourseId`** despite it being the natural key that `CourseRecomm`
joins on. Create therefore does **not** return 409 — consistent with the calls already made for
`Partner.AppKey` and `CourseGroup.Description`. Flagged: if CourseId is meant to be unique, it needs
a DB constraint, and `CourseRecomm`'s unenforced join makes that more urgent, not less.

---

## Foreign Keys

- **Partner_pkid** → `Partner.pkid` (NOT NULL, `smallint`)
  - Alias as `PartnerPkid` in SELECT.
  - Option label = `Name`; order by `DisplayOrder ASC, Name ASC`.
  - Lookup: `GET /api/lookups/partners` (**exists**)
- **CourseGroup_pkid** → `CourseGroup.pkid` (**nullable**, `smallint`)
  - Alias as `CourseGroupPkid`. Allow null — 無 option in the dropdown.
  - Option label = `Description`; order by `Description ASC`.
  - Lookup: `GET /api/lookups/course-groups` (**exists**) — ~215 options, needs `[virtualScroll]`.
- **PublishStatus_pkid** → `PublishStatus.pkid` (NOT NULL, `tinyint`)
  - Alias as `PublishStatusPkid`.
  - Option label = `Description`; order by `pkid ASC` (草稿 → 上架中 → 已下架 is a meaningful order).
  - Lookup: `GET /api/lookups/publish-statuses` (**exists**)

---

## Foreign-Primary Links

Navigation from Course out to its parents. All three targets are **built**, so these links are live
(unlike every previous feature, where they had to be deferred):

- **Partner_pkid** → `/partners/{partnerPkid}`
- **CourseGroup_pkid** → `/course-groups/{courseGroupPkid}` — only when not null
- **PublishStatus_pkid** → `/publish-statuses/{publishStatusPkid}`

Shown on the detail page as clickable values.

---

## Primary-Foreign Links

Five tables reference Course. **None of them is built**, so navigation buttons are **deferred**
(CLAUDE.md: no dead links ship). The response model instead carries subquery counts, shown read-only
on the list/detail pages and used by the delete guard:

| Child | Reference | Count field |
|-------|-----------|-------------|
| `CourseFAQ` | `Course_pkid` | `FaqCount` |
| `CourseRelatedLink` | `Course_pkid` | `RelatedLinkCount` |
| `HotCourse` | `Course_pkid` | `HotCourseCount` |
| `CourseRecomm` | `CourseId` / `RecommCourseId` (**no FK**) | `RecommCount` |

---

## N-N Relationships

### CourseInCertification — Course ↔ Certification

- Junction: `CourseInCertification (Course_pkid, Certification_pkid)`, composite PK, no identity.
- Request field: `CertificationPkids: List<int>`
- Lookup: `GET /api/lookups/certifications` (**new**)
  - `Certification.Title` is **`nchar(100)`** → **`RTRIM()` is mandatory** in the SELECT, or every
    label arrives padded to 100 characters. This is the only `nchar` column in play so far.
  - `Certification.Title` is also **nullable**, so the label falls back to the partner name:
    `ISNULL(RTRIM(c.Title), '(未命名)')`, prefixed with the partner: `Partner.Name + ' — ' + Title`.
  - Order by `Partner.Name, Title`.
- Write: delete-then-reinsert (`DELETE FROM CourseInCertification WHERE Course_pkid = @Pkid`, then
  bulk INSERT).

### CourseJobCategories — Course ↔ JobCategory

- Junction: `CourseJobCategories (Course_pkid, JobCategory_pkid)`, composite PK, no identity.
- Request field: `JobCategoryPkids: List<short>` — note **`smallint`**, not int.
- Lookup: `GET /api/lookups/job-categories` (**new**) — label `Description`, order by `Description`.
- Write: delete-then-reinsert.

Both junctions are `ON DELETE CASCADE` off Course, so a course delete cleans them up automatically —
but the repository still deletes-then-reinserts explicitly on **update**, which is where it matters.

---

## Query Filters

- **keyword**: `string?` — LIKE on `Title`, `OfficialTitle`, `CourseId`, `ProdCourseId`, `FriendlyUrl`.
  Deliberately excludes `Objective`, `Prerequisites`, `Outline`, `TowardCertOrExam`, `Note`,
  `OtherInfo` — those are `nvarchar(4000)`/`nvarchar(max)` bodies of text; LIKE-scanning them is slow
  and returns noise.
- **partnerPkid**: `short?` — exact match. Lookup `/api/lookups/partners`.
- **courseGroupPkid**: `short?` — exact match. Lookup `/api/lookups/course-groups`.
- **publishStatusPkid**: `byte?` — exact match. Lookup `/api/lookups/publish-statuses`.
- **scheduleOnFrom / scheduleOnTo**: `DateOnly?` — inclusive range on `ScheduleOn`.
- **scheduleOffFrom / scheduleOffTo**: `DateOnly?` — inclusive range on `ScheduleOff`.
- **canRepeat**: `bool?` — tri-state (null = no filter).

---

## Lookup Endpoints Required

| Route | Status | Returns |
|-------|--------|---------|
| `GET /api/lookups/partners` | Exists | Partner list |
| `GET /api/lookups/course-groups` | Exists | CourseGroup list |
| `GET /api/lookups/publish-statuses` | Exists | PublishStatus list |
| `GET /api/lookups/certifications` | **New** | Certification list — `RTRIM(Title)`, partner-prefixed |
| `GET /api/lookups/job-categories` | **New** | JobCategory list |

---

## API Endpoints

| Method | Route | Notes |
|--------|-------|-------|
| `GET` | `/api/courses` | List all (with nav objects) |
| `POST` | `/api/courses/query` | Filtered query (body: `CourseQuery`) |
| `GET` | `/api/courses/{pkid:int}` | Get by pkid — includes the two n-n pkid lists |
| `POST` | `/api/courses` | Create — 201. No 409 (no UNIQUE on CourseId). |
| `PUT` | `/api/courses` | Update (pkid from body) — 404 if missing |
| `DELETE` | `/api/courses/{pkid:int}` | Delete — 404 if missing, **409 if referenced** by FAQ / RelatedLink / HotCourse / CourseRecomm |

`spec/sample1.spec.md` also describes a `POST /api/courses/{id}/copy` action. **Not built here** —
it is a distinct feature (new-CourseId dialog, 409 handling, deep-copy of both junctions) and the
`/crud` skill generates the standard six. Say the word and it's a small follow-up.

No auth attributes — the API has no authentication wired up yet.

---

## Backend Notes

### Models

```csharp
// Models/Course.cs — response
public class Course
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

    // Nav objects (multi-map). Only the identifying columns are selected — the count
    // properties on these types are NOT populated here and stay 0.
    public Partner? Partner { get; set; }
    public CourseGroup? CourseGroup { get; set; }   // null when CourseGroup_pkid is null
    public PublishStatus? PublishStatus { get; set; }

    // n-n. Populated on GET-by-pkid only.
    public List<int> CertificationPkids { get; set; } = [];
    public List<short> JobCategoryPkids { get; set; } = [];
    public List<string> CertificationNames { get; set; } = [];
    public List<string> JobCategoryNames { get; set; } = [];

    // Child-row counts — drive the delete guard.
    public int FaqCount { get; set; }
    public int RelatedLinkCount { get; set; }
    public int HotCourseCount { get; set; }
    public int RecommCount { get; set; }
    public int CertificationCount { get; set; }
    public int JobCategoryCount { get; set; }
}

// Models/CourseRequest.cs — write DTO
public class CourseRequest
{
    public int Pkid { get; set; }

    [Required, StringLength(200)] public string Title { get; set; } = string.Empty;
    [StringLength(300)]           public string? OfficialTitle { get; set; }
    [Required, StringLength(50)]  public string CourseId { get; set; } = string.Empty;
    [Required, StringLength(50)]  public string ProdCourseId { get; set; } = string.Empty;
    [Required, StringLength(100)] public string FriendlyUrl { get; set; } = string.Empty;
    [Range(0, int.MaxValue)]      public int DisplayOrder { get; set; }

    [Range(1, short.MaxValue)]    public short PartnerPkid { get; set; }
                                  public short? CourseGroupPkid { get; set; }
    [Range(1, 255)]               public byte PublishStatusPkid { get; set; }

    public DateOnly ScheduleOn { get; set; }
    public DateOnly ScheduleOff { get; set; }
    [Range(0, short.MaxValue)]    public short Hour { get; set; }
    [Range(0, 999999999)]         public decimal ListPrice { get; set; }
    [Range(0, 99999999.9)]        public decimal LearningCredit { get; set; }

    [StringLength(500)]  public string? Material { get; set; }
    [StringLength(4000)] public string? Objective { get; set; }
    [StringLength(500)]  public string? Target { get; set; }
    [StringLength(4000)] public string? Prerequisites { get; set; }
                         public string? Outline { get; set; }            // nvarchar(max) — no length cap
                         public string? TowardCertOrExam { get; set; }   // nvarchar(max)
    [StringLength(4000)] public string? Note { get; set; }
    [StringLength(4000)] public string? OtherInfo { get; set; }

    public bool CanRepeat { get; set; }

    public List<int> CertificationPkids { get; set; } = [];
    public List<short> JobCategoryPkids { get; set; } = [];
}

// Models/CourseQuery.cs — search DTO
public class CourseQuery
{
    public string? Keyword { get; set; }
    public short? PartnerPkid { get; set; }
    public short? CourseGroupPkid { get; set; }
    public byte? PublishStatusPkid { get; set; }
    public DateOnly? ScheduleOnFrom { get; set; }
    public DateOnly? ScheduleOnTo { get; set; }
    public DateOnly? ScheduleOffFrom { get; set; }
    public DateOnly? ScheduleOffTo { get; set; }
    public bool? CanRepeat { get; set; }
}
```

`decimal(9,0)` → `decimal` (ListPrice, whole NT$). `decimal(9,1)` → `decimal` (LearningCredit, one
decimal place). `smallint` → `short`. `tinyint` → `byte`. `date` → `DateOnly` (handlers already
registered in `Program.cs`).

### SQL — SELECT (multi-map)

```sql
SELECT  c.pkid, c.Title, c.OfficialTitle, c.CourseId, c.ProdCourseId, c.FriendlyUrl, c.DisplayOrder,
        c.Partner_pkid       AS PartnerPkid,
        c.CourseGroup_pkid   AS CourseGroupPkid,
        c.PublishStatus_pkid AS PublishStatusPkid,
        c.ScheduleOn, c.ScheduleOff, c.Hour, c.ListPrice, c.LearningCredit,
        c.Material, c.Objective, c.Target, c.Prerequisites, c.Outline,
        c.TowardCertOrExam, c.Note, c.OtherInfo, c.CanRepeat,
        (SELECT COUNT(1) FROM CourseFAQ         f  WHERE f.Course_pkid  = c.pkid) AS FaqCount,
        (SELECT COUNT(1) FROM CourseRelatedLink rl WHERE rl.Course_pkid = c.pkid) AS RelatedLinkCount,
        (SELECT COUNT(1) FROM HotCourse         hc WHERE hc.Course_pkid = c.pkid) AS HotCourseCount,
        (SELECT COUNT(1) FROM CourseRecomm      cr WHERE cr.CourseId = c.CourseId
                                                      OR cr.RecommCourseId = c.CourseId) AS RecommCount,
        (SELECT COUNT(1) FROM CourseInCertification ic WHERE ic.Course_pkid = c.pkid) AS CertificationCount,
        (SELECT COUNT(1) FROM CourseJobCategories  jc WHERE jc.Course_pkid = c.pkid) AS JobCategoryCount,
        -- nav: Partner
        p.pkid AS Pkid, p.Name,
        -- nav: CourseGroup (LEFT JOIN — may be null)
        g.pkid AS Pkid, g.Description,
        -- nav: PublishStatus
        s.pkid AS Pkid, s.Description
FROM        Course c
JOIN        Partner       p ON p.pkid = c.Partner_pkid
LEFT JOIN   CourseGroup   g ON g.pkid = c.CourseGroup_pkid
JOIN        PublishStatus s ON s.pkid = c.PublishStatus_pkid
```

Dapper multi-map, `splitOn: "Pkid,Pkid,Pkid"`. **`CourseGroup` needs a null guard**: on a LEFT JOIN
miss Dapper still constructs a `CourseGroup` instance with default values rather than returning null,
so the map lambda does `g is { Pkid: > 0 } ? g : null`.

Order: `ORDER BY c.DisplayOrder, c.CourseId`.

The n-n pkid/name lists are **not** joined here — they are two separate queries on the same
connection in `GetByPkidAsync` only (the same pattern `AppRoleRepository` uses for its users).
Joining them into the list query would fan out rows.

### SQL — INSERT

```sql
INSERT INTO Course (Title, OfficialTitle, CourseId, ProdCourseId, FriendlyUrl, DisplayOrder,
    Partner_pkid, CourseGroup_pkid, PublishStatus_pkid, ScheduleOn, ScheduleOff, Hour,
    ListPrice, LearningCredit, Material, Objective, Target, Prerequisites, Outline,
    TowardCertOrExam, Note, OtherInfo, CanRepeat)
VALUES (@Title, @OfficialTitle, @CourseId, @ProdCourseId, @FriendlyUrl, @DisplayOrder,
    @PartnerPkid, @CourseGroupPkid, @PublishStatusPkid, @ScheduleOn, @ScheduleOff, @Hour,
    @ListPrice, @LearningCredit, @Material, @Objective, @Target, @Prerequisites, @Outline,
    @TowardCertOrExam, @Note, @OtherInfo, @CanRepeat);
SELECT CAST(SCOPE_IDENTITY() AS int);
```

Then both junction inserts, all inside one transaction.

### SQL — UPDATE

Same column list, `WHERE pkid = @Pkid`, followed by delete-then-reinsert of both junctions — one
transaction. Returns `rowsAffected > 0` so the controller can tell 200 from 404.

### SQL — DELETE

```sql
DELETE FROM Course WHERE pkid = @Pkid   -- junctions cascade; only reached when IsInUseAsync is false
```

```sql
-- IsInUseAsync
SELECT CASE WHEN EXISTS (SELECT 1 FROM CourseFAQ         WHERE Course_pkid = @Pkid)
              OR EXISTS (SELECT 1 FROM CourseRelatedLink WHERE Course_pkid = @Pkid)
              OR EXISTS (SELECT 1 FROM HotCourse         WHERE Course_pkid = @Pkid)
              OR EXISTS (SELECT 1 FROM CourseRecomm cr
                         JOIN Course c ON c.pkid = @Pkid
                         WHERE cr.CourseId = c.CourseId OR cr.RecommCourseId = c.CourseId)
            THEN 1 ELSE 0 END
```

### Repository interface

```csharp
public interface ICourseRepository
{
    Task<IEnumerable<Course>> GetAllAsync();
    Task<IEnumerable<Course>> QueryAsync(CourseQuery query);
    Task<Course?> GetByPkidAsync(int pkid);
    Task<int> CreateAsync(CourseRequest request);
    Task<bool> UpdateAsync(CourseRequest request);
    Task<bool> DeleteAsync(int pkid);

    /// <summary>CourseFAQ / CourseRelatedLink / HotCourse block the delete; CourseRecomm has no FK
    /// and would be orphaned. The two junctions are excluded — they cascade by design.</summary>
    Task<bool> IsInUseAsync(int pkid);
}
```

### RowAudit

Not implemented — consistent with AppRole, PublishStatus, Partner, CourseGroup. See
`spec/admin/PublishStatus.md`.

### DI registration

`Program.cs`: `builder.Services.AddScoped<ICourseRepository, CourseRepository>();`

---

## Frontend Notes

### Routes

| Path | Component |
|------|-----------|
| `/courses` | `CourseList` |
| `/courses/new` | `CourseForm` (add) |
| `/courses/:pkid/edit` | `CourseForm` (edit) |
| `/courses/:pkid` | `CourseDetail` |

`/new` before `/:pkid`.

### Model (`core/models/course.model.ts`)

Mirrors the C# model. Nav objects are nested and optional:

```ts
export interface Course {
  pkid: number;
  title: string;
  officialTitle: string | null;
  courseId: string;
  prodCourseId: string;
  friendlyUrl: string;
  displayOrder: number;
  partnerPkid: number;
  courseGroupPkid: number | null;
  publishStatusPkid: number;
  scheduleOn: string;      // ISO date
  scheduleOff: string;     // ISO date
  hour: number;
  listPrice: number;
  learningCredit: number;
  material: string | null;
  objective: string | null;
  target: string | null;
  prerequisites: string | null;
  outline: string | null;
  towardCertOrExam: string | null;
  note: string | null;
  otherInfo: string | null;
  canRepeat: boolean;
  partner: { pkid: number; name: string } | null;
  courseGroup: { pkid: number; description: string } | null;
  publishStatus: { pkid: number; description: string } | null;
  certificationPkids: number[];
  jobCategoryPkids: number[];
  certificationNames: string[];
  jobCategoryNames: string[];
  faqCount: number;
  relatedLinkCount: number;
  hotCourseCount: number;
  recommCount: number;
  certificationCount: number;
  jobCategoryCount: number;
}
```

### List component

Columns exactly as supplied, in order — 14 data columns plus 操作:

主代碼, 顯示順序, 簡介代碼, 科目代碼, 課程名稱, 原廠 (`partner.name`), 課程群組
(`courseGroup.description`), 上架狀態 (`publishStatus.description`), 上架日期, 下架日期, 時數,
定價, 點數, 允許重聽, 操作.

- The three FK columns render the **nav object's label**, never the raw pkid. They sort on the nav
  path (`partner.name`) — PrimeNG's `p-table` sorts nested fields natively.
- 允許重聽 renders as a `p-tag` (是 / 否), matching the PublishStatus flags.
- 定價 uses `| number:'1.0-0'`; 點數 uses `| number:'1.1-1'` (the DB is `decimal(9,1)`).
- Dates render `| date:'yyyy/MM/dd'`. These are `date` columns (not `datetime`), so the
  `+ 'Z'` UTC workaround from the conventions does **not** apply.
- 15 columns is wide: the table gets `[scrollable]="true"` with horizontal overflow rather than
  squeezing every column.

Default sort `{ field: 'displayOrder', order: 1 }`. Session keys: `course-list-filters`,
`course-list-sort`, `course-list-page`.

**Incoming query params** (from the already-built parent lists): `partnerPkid`, `courseGroupPkid`,
`publishStatusPkid` override saved filter state when present. This is what makes the deferred
"查看課程" buttons on Partner / CourseGroup / PublishStatus straightforward to add later.

Lookups (`partners`, `course-groups`, `publish-statuses`) load via `forkJoin` on init; saved filters
are restored **after** they resolve.

### Delete confirmation

```
確定要刪除主代碼 <b>${item.pkid}</b>「${item.title}」？
```

The row's delete button is **disabled** when any child count is non-zero (the API would 409 anyway),
tooltip 使用中，無法刪除 — same treatment as CourseGroup.
A 409 surfaces as: 此課程已被課程問答、相關連結、熱門課程或推薦課程使用，無法刪除。

### Form component

Reactive Forms, `forkJoin` over five lookups (partners, course-groups, publish-statuses,
certifications, job-categories) plus the record itself in edit mode.

| Field | Widget |
|-------|--------|
| 課程名稱 / 官方課程名稱 / 簡介代碼 / 科目代碼 / 友善網址 | `input pInputText` |
| 顯示順序 / 時數 | `p-inputnumber` `[useGrouping]="false"` |
| 定價 | `p-inputnumber` `[maxFractionDigits]="0"` |
| 點數 | `p-inputnumber` `[minFractionDigits]="1" [maxFractionDigits]="1"` |
| 原廠 | `p-select` — required, `appendTo="body"`, `[filter]="true"` (66 options) |
| 課程群組 | `p-select` — **`[showClear]="true"`** (nullable), `[filter]="true"`, `[virtualScroll]="true" [virtualScrollItemSize]="43"` (~215 options) |
| 上架狀態 | `p-select` — required, 3 options |
| 上架日期 / 下架日期 | `p-datepicker` — ISO ↔ `Date` on load/save via `core/utils/date.util.ts` |
| 允許重聽 | `p-checkbox [binary]="true"` |
| 認證 (n-n) | `p-multiselect` `[maxSelectedLabels]="9999"`, `[filter]="true"`, `[virtualScroll]="true"` |
| 職務類別 (n-n) | `p-multiselect` `[maxSelectedLabels]="9999"` |
| 教材 / 適合對象 | `textarea pTextarea` (500) |
| 課程目標 / 先備知識 / 備註 / 其他資訊 | `textarea pTextarea` (4000) |
| 課程大綱 / 考試／認證說明 | `textarea pTextarea` — `nvarchar(max)`, no maxlength |

**Date serialization**: use `toIso()` built from local components (`getFullYear/getMonth/getDate`),
never `toISOString().split('T')[0]` — the latter shifts UTC+8 dates back a day. This is the one
place in the whole feature where that bug can bite, since ScheduleOn/ScheduleOff are the first real
`date` columns to be written.

`ScheduleOff` auto-default (from `sample1.spec.md`): when `ScheduleOn` changes, set `ScheduleOff` to
`ScheduleOn + 10 years` with `{ emitEvent: false }`. In edit mode, patch `ScheduleOn` **before**
`ScheduleOff` so the stored value wins. **Included** — it is a genuine convenience and the spec
documents it.

### Detail component

Cards: 基本資料 (all scalar fields), 分類 (the three FK values as **links** to the built parent detail
pages), 認證 / 職務類別 (n-n names as chips), 使用情形 (the four child counts + the in-use hint).

### Sub-panels

**N/A** for this pass — `sample1.spec.md` describes inline `CourseRelatedLink` and `CourseRecomm`
sub-panels, but neither entity is built. They belong with those features.

---

## Sidebar Placement

Existing group **課程管理 Course**, inserted **first** (a course list is the point of the group):

```ts
items: [
  { label: '課程 Course', icon: 'pi pi-book', route: '/courses' },
  { label: '合作廠商 Partner', icon: 'pi pi-briefcase', route: '/partners' },
  { label: '課程群組 CourseGroup', icon: 'pi pi-sitemap', route: '/course-groups' },
]
```

---

## Files to Create / Modify

### Backend

| File | Action |
|------|--------|
| `src/CMS.API/Models/Course.cs` · `CourseRequest.cs` · `CourseQuery.cs` | create |
| `src/CMS.API/Repositories/ICourseRepository.cs` · `CourseRepository.cs` | create |
| `src/CMS.API/Controllers/CoursesController.cs` | create |
| `src/CMS.API/Repositories/ILookupRepository.cs` · `LookupRepository.cs` | modify — add `GetCertificationsAsync`, `GetJobCategoriesAsync` |
| `src/CMS.API/Controllers/LookupsController.cs` | modify — add `certifications`, `job-categories` |
| `src/CMS.API/Program.cs` | modify — register `ICourseRepository` |

### Frontend

| File | Action |
|------|--------|
| `core/models/course.model.ts` · `core/services/course.service.ts` | create |
| `features/courses/course-list/` · `course-detail/` · `course-form/` | create |
| `core/utils/date.util.ts` | **create** — `toIso()`, `parseIso()`, `addYears()`; does not exist yet |
| `core/services/lookup.service.ts` | modify — `getCertifications()`, `getJobCategories()` |
| `app.routes.ts` · `app.ts` · `app.spec.ts` | modify |

### Tests

| File | Action |
|------|--------|
| `src/CMS.API.Tests/CoursesControllerTests.cs` | create — the six endpoints + delete-in-use 409 (asserting `DeleteAsync` is never reached) |
| `core/utils/date.util.spec.ts` | create — **the UTC+8 off-by-one guard** |
| `core/services/course.service.spec.ts` | create |
| `features/courses/*/(list\|detail\|form).spec.ts` | create — incl. nullable CourseGroup, n-n round-trip, required fields |

### Test data cleanup

`Course` holds **real working data** (~1,100 rows). End-to-end verification creates one throwaway
course, exercises it, and deletes it. No pre-existing course may be edited or deleted — and a
delete attempt on a real course must return 409, never succeed.
