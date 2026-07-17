# Build Spec for CourseGroup
- database schema: `.\database\course.sql`

---

## Summary

`CourseGroup` is a two-column reference table naming a grouping of courses (e.g. a product family).
`Course` optionally belongs to one; `PartnerCourseGroup` pairs it with a `Partner` to build the
per-partner course menu. It is the smallest table in the schema — and it carries the single most
dangerous foreign key in it.

| Item | Detail |
|------|--------|
| Primary Key | `pkid` **smallint** IDENTITY(1,1) |
| Foreign Keys | N/A |
| Required Fields | `Description` — that is the entire table |
| Optional Fields | none |
| N-N Relationships | N/A |
| Primary-Foreign Links | `Course` (nullable FK, **ON DELETE CASCADE**), `PartnerCourseGroup` (NOT NULL FK) |
| Query Filters | keyword (`Description`) |
| Default Sort | `pkid ASC` (no DisplayOrder column exists) |

### ⚠ The one thing that matters here: DELETE CASCADES INTO Course

```sql
ALTER TABLE [dbo].[Course] WITH CHECK ADD CONSTRAINT [FK_Course_CourseGroup]
  FOREIGN KEY([CourseGroup_pkid]) REFERENCES [dbo].[CourseGroup] ([pkid])
  ON DELETE CASCADE          -- ← course.sql:343
```

`DELETE FROM CourseGroup WHERE pkid = @Pkid` does **not** merely fail, and does **not** null out
`Course.CourseGroup_pkid`. It **deletes every Course row in that group** — and the cascade continues
from there into `CourseInCertification` and `CourseJobCategories`, which are themselves
`ON DELETE CASCADE` off `Course`. One click on a delete button in a group-admin screen could destroy
dozens of courses and their certification/job-category assignments.

This is almost certainly a schema mistake: `Course.CourseGroup_pkid` is **nullable**, so the intent
was plainly `ON DELETE SET NULL` (ungroup the courses), not `CASCADE` (delete the courses). But the
database is the source of truth and is not ours to migrate, so:

**The delete endpoint refuses outright whenever the group is in use.** It never issues the `DELETE`
that would trigger the cascade. `IsInUseAsync` checks `Course` **and** `PartnerCourseGroup`, and the
controller returns 409 before touching the table. Only a group with zero courses and zero
partner-course-group rows can be deleted, which makes the cascade unreachable by design.

(For the record, the cascade would sometimes be stopped by accident rather than by design: `CourseFAQ`,
`CourseRelatedLink` and `HotCourse` FK to `Course` *without* cascade, so a course carrying an FAQ
would abort the whole statement. That is luck, not safety — a course with no FAQ would simply vanish.)

Worth raising with the schema owner. The API is papering over it.

---

## Localization

### Chinese Table Name

- CourseGroup: 課程群組
- Description: 課程分類群組（例如產品家族）

### Chinese Column Names

- pkid: 主代碼
- Description: 群組名稱
- CourseCount (computed): 課程數
- PartnerCourseGroupCount (computed): 廠商課程群組數

---

## Required Fields

Required (NOT NULL):
- `Description` — nvarchar(100)

Optional (nullable): none.

`Description` is the only writable column in the table. There is no UNIQUE constraint on it, so
duplicate group names are legal and **create does not return 409** — same reasoning as `Partner.AppKey`.

---

## Foreign Keys

**N/A** — CourseGroup has no outbound foreign keys.

---

## Foreign-Primary Links

**N/A** — no outbound foreign keys.

---

## Primary-Foreign Links

Two tables reference `CourseGroup.pkid`:

| Child table | Column | Nullable | On delete | Column header | Route |
|-------------|--------|----------|-----------|---------------|-------|
| `Course` | `CourseGroup_pkid` | Yes | **CASCADE** ⚠ | 對應課程 | `/courses?courseGroupPkid={pkid}` |
| `PartnerCourseGroup` | `CourseGroup_pkid` | No | (no action) | 對應廠商課程群組 | `/partner-course-groups?courseGroupPkid={pkid}` |

Neither feature is built yet, so both navigation buttons are **deferred** (CLAUDE.md: no dead links
ship). The response model carries `CourseCount` and `PartnerCourseGroupCount` subquery counts, shown
read-only in the list and detail pages and used by the delete guard.

`Promotion2.RelatedPartnerCourseGroup_pkid` points at **`PartnerCourseGroup`**, not at `CourseGroup`
— it is not a reference to this table and is not counted here.

---

## N-N Relationships

**N/A.** `PartnerCourseGroup` has two FK columns but also its own `pkid` IDENTITY, a `DisplayOrder`
and a `Description`, and `Promotion2` FKs to it. It is a first-class entity, not a junction — the
same call already made in `spec/course/Partner.md`. Do not model it as `List<int> PartnerPkids`.

---

## Query Filters

- **keyword**: `string?` — LIKE on `Description`, the only string column.

No FK filters, no bool filters, no date-range filters. The table has two columns.

---

## Lookup Endpoints Required

| Route | Status | Returns |
|-------|--------|---------|
| `GET /api/lookups/course-groups` | **New** | `LookupItem[]` — `pkid`, `Description` as `Label`, ordered by `Description ASC` |

Not consumed by the CourseGroup feature itself. Added because CourseGroup is an FK target for
`Course` and `PartnerCourseGroup`, whose forms will need it — and `spec/sample1.spec.md` already
assumes this endpoint exists.

Ordered by `Description` rather than `pkid`: this dropdown is picked from by name, and unlike
`PublishStatus` (whose 3 rows have a meaningful lifecycle order) the pkid order here carries no
meaning to the user.

---

## API Endpoints

| Method | Route | Notes |
|--------|-------|-------|
| `GET` | `/api/coursegroups` | List all, ordered by pkid |
| `POST` | `/api/coursegroups/query` | Filtered query (body: `CourseGroupQuery`) |
| `GET` | `/api/coursegroups/{pkid:int}` | Get by pkid |
| `POST` | `/api/coursegroups` | Create — 201. No 409: no UNIQUE constraint on Description. |
| `PUT` | `/api/coursegroups` | Update (pkid from body) — 404 if missing |
| `DELETE` | `/api/coursegroups/{pkid:int}` | Delete — 404 if missing, **409 if in use** (see the cascade warning) |
| `GET` | `/api/lookups/course-groups` | Slim lookup list |

Route name follows the existing lowercase/no-hyphen convention (`/api/approles`,
`/api/publishstatuses`): **`/api/coursegroups`**. Note the *lookup* route keeps its hyphen
(`/api/lookups/course-groups`) because `sample1.spec.md` specifies that spelling.

No auth attributes — the API has no authentication wired up yet.

---

## Backend Notes

### Models

```csharp
// Models/CourseGroup.cs — response
public class CourseGroup
{
    public short Pkid { get; set; }
    public string Description { get; set; } = string.Empty;

    /// <summary>Courses in this group (subquery count).</summary>
    public int CourseCount { get; set; }

    /// <summary>PartnerCourseGroup rows using this group (subquery count).</summary>
    public int PartnerCourseGroupCount { get; set; }
}

// Models/CourseGroupRequest.cs — write DTO
public class CourseGroupRequest
{
    public short Pkid { get; set; }

    [Required, StringLength(100)]
    public string Description { get; set; } = string.Empty;
}

// Models/CourseGroupQuery.cs — search DTO
public class CourseGroupQuery
{
    /// <summary>LIKE match against Description.</summary>
    public string? Keyword { get; set; }
}
```

### SQL — SELECT

```sql
SELECT  g.pkid          AS Pkid,
        g.Description   AS Description,
        (SELECT COUNT(1) FROM Course             c   WHERE c.CourseGroup_pkid   = g.pkid) AS CourseCount,
        (SELECT COUNT(1) FROM PartnerCourseGroup pcg WHERE pcg.CourseGroup_pkid = g.pkid) AS PartnerCourseGroupCount
FROM    CourseGroup g
```

- `GetAllAsync` / `QueryAsync`: append `ORDER BY g.pkid`.
- `GetByPkidAsync`: append `WHERE g.pkid = @Pkid`.
- No JOINs, no multi-map, no n-n follow-up query, no `nchar`, no dates.

### SQL — INSERT

```sql
INSERT INTO CourseGroup (Description) VALUES (@Description);
SELECT CAST(SCOPE_IDENTITY() AS smallint);
```

Cast to `smallint` to match the C# `short` (same as `Partner`).

### SQL — UPDATE

```sql
UPDATE CourseGroup SET Description = @Description WHERE pkid = @Pkid
```

Returns `rowsAffected > 0` so the controller can tell 200 from 404.

### SQL — DELETE

```sql
DELETE FROM CourseGroup WHERE pkid = @Pkid
```

**Only ever reached when `IsInUseAsync` returned false.** The cascade makes an unguarded delete
destructive; the guard is not a nicety here, it is the whole safety mechanism.

```sql
SELECT CASE WHEN EXISTS (SELECT 1 FROM Course             WHERE CourseGroup_pkid = @Pkid)
              OR EXISTS (SELECT 1 FROM PartnerCourseGroup WHERE CourseGroup_pkid = @Pkid)
            THEN 1 ELSE 0 END
```

### Repository interface

```csharp
public interface ICourseGroupRepository
{
    Task<IEnumerable<CourseGroup>> GetAllAsync();
    Task<IEnumerable<CourseGroup>> QueryAsync(CourseGroupQuery query);
    Task<CourseGroup?> GetByPkidAsync(short pkid);
    Task<short> CreateAsync(CourseGroupRequest request);
    Task<bool> UpdateAsync(CourseGroupRequest request);
    Task<bool> DeleteAsync(short pkid);

    /// <summary>
    /// True when any Course or PartnerCourseGroup references this group. MUST be checked before
    /// DeleteAsync: FK_Course_CourseGroup is ON DELETE CASCADE, so deleting an in-use group would
    /// delete its courses rather than fail.
    /// </summary>
    Task<bool> IsInUseAsync(short pkid);
}
```

### RowAudit

Not implemented, consistent with `AppRole`, `PublishStatus` and `Partner`. See
`spec/admin/PublishStatus.md` for the rationale.

### DI registration

`Program.cs`: `builder.Services.AddScoped<ICourseGroupRepository, CourseGroupRepository>();`

---

## Frontend Notes

### Routes

| Path | Component |
|------|-----------|
| `/course-groups` | `CourseGroupList` |
| `/course-groups/new` | `CourseGroupForm` (add) |
| `/course-groups/:pkid/edit` | `CourseGroupForm` (edit) |
| `/course-groups/:pkid` | `CourseGroupDetail` |

`/new` before `/:pkid`.

### Model (`core/models/course-group.model.ts`)

```ts
export interface CourseGroup {
  pkid: number;
  description: string;
  courseCount: number;
  partnerCourseGroupCount: number;
}

export interface CourseGroupRequest {
  pkid: number;
  description: string;
}

export interface CourseGroupQuery {
  keyword?: string | null;
}
```

Numeric pkid → no `encodeURIComponent`.

### List component

Columns: 主代碼, 群組名稱, 課程數, 廠商課程群組數, 操作. Sortable on all; paginated;
`p-datatable-sm p-datatable-gridlines`; paginator on top. Default sort `{ field: 'pkid', order: 1 }`.

Filter drawer: a single 關鍵字 `input pInputText` (placeholder 群組名稱) plus 清除 / 搜尋.
No `p-select` — there are no FK or bool filters.

Session storage keys: `course-group-list-filters`, `course-group-list-sort`, `course-group-list-page`.
No lookup `forkJoin` on init — no FK columns to resolve.

### Delete confirmation

Because of the cascade, the confirm dialog is **not** the generic one. The delete button is only
ever armed for groups the API will actually accept, but the copy still spells out the consequence:

```
確定要刪除主代碼 <b>${item.pkid}</b>「${item.description}」？
```

A 409 surfaces as a toast: 此課程群組已被課程或廠商課程群組使用，無法刪除。

### Form component

Reactive Forms. No `forkJoin` — no lookups; edit mode just calls `getByPkid`.

| Field | Widget | Notes |
|-------|--------|-------|
| 群組名稱 | `input pInputText` `maxlength="100"` | required — the only field on the form |

No 409 expected on create.

### Detail component

Read-only card: 主代碼, 群組名稱. Plus a 使用情形 card with 課程數 / 廠商課程群組數 and, when either is
non-zero, the hint 此課程群組已被使用，無法刪除。 Toolbar: 返回 / 編輯. Primary-Foreign buttons deferred.

### Sub-panels

**N/A**

---

## Sidebar Placement

Existing group **課程管理 Course** (created by the Partner feature), appended after 合作廠商 Partner:

```ts
{ label: '課程群組 CourseGroup', icon: 'pi pi-sitemap', route: '/course-groups' }
```

---

## Files to Create / Modify

### Backend

| File | Action |
|------|--------|
| `src/CMS.API/Models/CourseGroup.cs` | create |
| `src/CMS.API/Models/CourseGroupRequest.cs` | create |
| `src/CMS.API/Models/CourseGroupQuery.cs` | create |
| `src/CMS.API/Repositories/ICourseGroupRepository.cs` | create |
| `src/CMS.API/Repositories/CourseGroupRepository.cs` | create |
| `src/CMS.API/Controllers/CourseGroupsController.cs` | create |
| `src/CMS.API/Repositories/ILookupRepository.cs` | modify — add `GetCourseGroupsAsync` |
| `src/CMS.API/Repositories/LookupRepository.cs` | modify — add `GetCourseGroupsAsync` |
| `src/CMS.API/Controllers/LookupsController.cs` | modify — add `GET /api/lookups/course-groups` |
| `src/CMS.API/Program.cs` | modify — register `ICourseGroupRepository` |

### Frontend

| File | Action |
|------|--------|
| `core/models/course-group.model.ts` | create |
| `core/services/course-group.service.ts` | create |
| `features/course-groups/course-group-list/` (`.ts` / `.html` / `.scss`) | create |
| `features/course-groups/course-group-detail/` (`.ts` / `.html` / `.scss`) | create |
| `features/course-groups/course-group-form/` (`.ts` / `.html` / `.scss`) | create |
| `core/services/lookup.service.ts` | modify — add `getCourseGroups()` |
| `app.routes.ts` | modify — 4 lazy routes |
| `app.ts` | modify — add to the existing 課程管理 Course group |
| `app.spec.ts` | modify — the nav-link assertion enumerates every implemented feature |

### Tests

| File | Action |
|------|--------|
| `src/CMS.API.Tests/CourseGroupsControllerTests.cs` | create — GetAll, Query (+ null body), GetByPkid found/404, Create 201, Update 200/404/400, Delete 204/404, **Delete-in-use 409 (the cascade guard)** |
| `core/services/course-group.service.spec.ts` | create |
| `features/course-groups/course-group-list/course-group-list.spec.ts` | create |
| `features/course-groups/course-group-detail/course-group-detail.spec.ts` | create |
| `features/course-groups/course-group-form/course-group-form.spec.ts` | create |

### Test data cleanup — read this one

`CourseGroup` holds **real working data**, and `Course` rows depend on it via a cascading FK.
End-to-end verification must:
- create a throwaway group, update it, delete it (it has no courses, so the delete is safe);
- assert 409 on an **in-use** group — **without** ever letting a real delete through;
- never delete a pre-existing group. A mistake here silently destroys production course rows.
