# Build Spec for Partner
- database schema: `.\database\course.sql` (an identical copy of the table also appears in `promotion.sql`)

---

## Summary

`Partner` is the training-partner / vendor entity (e.g. the brand whose courses and certifications
are sold). It is a small, flat table with no foreign keys of its own, but it sits upstream of much of
the schema: `Course`, `Certification`, `PartnerCourseGroup`, `Promotion2` and `Seminar` all point at
it. It carries three separate display names — one internal, one for the partner menu, one for the
course detail page — plus a display order and a logo filename.

| Item | Detail |
|------|--------|
| Primary Key | `pkid` **smallint** IDENTITY(1,1) |
| Foreign Keys | N/A — Partner has no outbound FKs |
| Required Fields | `Name`, `AppKey`, `NameOnPartnerMenu`, `NameOnCourseDetailPage`, `DisplayOrder` |
| Optional Fields | `ImageFilename` |
| N-N Relationships | N/A — `PartnerCourseGroup` is a first-class entity, not a junction (see below) |
| Primary-Foreign Links | `Course`, `Certification`, `PartnerCourseGroup`, `Promotion2`, `Seminar` |
| Query Filters | keyword (`Name`, `AppKey`, `NameOnPartnerMenu`, `NameOnCourseDetailPage`) |
| Default Sort | `DisplayOrder ASC, Name ASC` |

### Two things worth knowing before building

**1. `Seminar.Partner_pkid` has no FK constraint.** Four of the five referencing columns are
enforced foreign keys (`FK_Course_Partner`, `FK_Certification_Partner`,
`FK_PartnerCourseGroup_Partner`, `FK_Promotion2_Partner`). `Seminar.Partner_pkid smallint NULL` is
**not** — there is no `FK_Seminar_Partner` anywhere in `promotion.sql`. So SQL Server will happily
let you delete a Partner that Seminars still reference, silently orphaning them. The delete guard
below therefore checks `Seminar` **in application code**, because the database will not.

**2. `PartnerCourseGroup` is not an n-n junction.** It looks like one (two FK columns,
`Partner_pkid` + `CourseGroup_pkid`), but it also has its own `pkid` IDENTITY, a `DisplayOrder` and
a `Description`, and `Promotion2.RelatedPartnerCourseGroup_pkid` FKs *to* it. It is a first-class
entity that happens to link two others, so it gets a **Primary-Foreign link**, not a multi-select on
the Partner form. Do not model it as `List<int> CourseGroupPkids`.

---

## Localization

### Chinese Table Name

- Partner: 合作廠商
- Description: 課程與認證的品牌／供應商主資料

### Chinese Column Names

- pkid: 主代碼
- Name: 廠商名稱
- AppKey: 應用代碼
- NameOnPartnerMenu: 選單顯示名稱
- NameOnCourseDetailPage: 課程頁顯示名稱
- DisplayOrder: 顯示順序
- ImageFilename: 圖檔名稱
- CourseCount (computed): 課程數
- CertificationCount (computed): 認證數
- CourseGroupCount (computed): 課程群組數
- PromotionCount (computed): 活動數
- SeminarCount (computed): 說明會數

---

## Required Fields

Required (NOT NULL):
- `Name` — nvarchar(50)
- `AppKey` — varchar(10)
- `NameOnPartnerMenu` — nvarchar(200)
- `NameOnCourseDetailPage` — nvarchar(50)
- `DisplayOrder` — int

Optional (nullable):
- `ImageFilename` — varchar(50)

**No UNIQUE constraint exists on `AppKey`** (or on anything else besides the PK). Despite the name,
the schema does not enforce uniqueness, so **create does not return 409**. Inventing that rule here
would be guessing at business logic the database does not state. Flagged for the user — if AppKey is
meant to be unique, say so and I will add the check (and it should probably become a DB constraint).

---

## Foreign Keys

**N/A** — Partner has no outbound foreign keys.

---

## Foreign-Primary Links

**N/A** — no outbound foreign keys, so nothing to link out to.

---

## Primary-Foreign Links

Five tables reference `Partner.pkid`:

| Child table | Column | FK enforced? | Column header | Route |
|-------------|--------|--------------|---------------|-------|
| `Course` | `Partner_pkid` NOT NULL | Yes (`FK_Course_Partner`) | 對應課程 | `/courses?partnerPkid={pkid}` |
| `Certification` | `Partner_pkid` NOT NULL | Yes (`FK_Certification_Partner`) | 對應認證 | `/certifications?partnerPkid={pkid}` |
| `PartnerCourseGroup` | `Partner_pkid` NOT NULL | Yes (`FK_PartnerCourseGroup_Partner`) | 對應課程群組 | `/partner-course-groups?partnerPkid={pkid}` |
| `Promotion2` | `RelatedPartner_pkid` NULL | Yes (`FK_Promotion2_Partner`) | 對應活動 | `/promotions?partnerPkid={pkid}` |
| `Seminar` | `Partner_pkid` NULL | **No** | 對應說明會 | `/seminars?partnerPkid={pkid}` |

**None of these five features is built yet**, so all five routes would be dead links. Per CLAUDE.md
("only the Admin group is wired up today, so that no dead links ship") the navigation **buttons are
deferred** until those features land.

What ships now instead: the response model carries five subquery counts — `CourseCount`,
`CertificationCount`, `CourseGroupCount`, `PromotionCount`, `SeminarCount` — displayed read-only in
the list and detail pages, and used by the delete guard.

### Delete protection

Deleting a Partner that is still referenced must be blocked. `IsInUseAsync` checks **all five**
tables, including `Seminar` — which the database itself will not protect (no FK constraint). The
controller returns **409 Conflict**; the four constrained tables would otherwise surface a raw SQL
violation as a 500, and `Seminar` would silently corrupt.

---

## N-N Relationships

**N/A.** See the note above on `PartnerCourseGroup` — it is a first-class entity with its own
identity PK and payload columns, and is treated as a Primary-Foreign link.

---

## Query Filters

- **keyword**: `string?`
  - LIKE on `Name`, `AppKey`, `NameOnPartnerMenu`, `NameOnCourseDetailPage`.
  - `ImageFilename` is excluded — it is a storage detail, not an identifying name.

No FK filters (no outbound FKs), no bool filters (no bit columns), no date-range filters (no date
columns). Partner is a short table in practice, so the keyword filter carries the whole search.

---

## Lookup Endpoints Required

| Route | Status | Returns |
|-------|--------|---------|
| `GET /api/lookups/partners` | **New** | `LookupItem[]` — `pkid`, `Name` as `Label`, ordered by `DisplayOrder ASC, Name ASC` |

Not consumed by the Partner feature itself. Added now because Partner is an FK target for `Course`,
`Certification`, `PartnerCourseGroup`, `Promotion2` and `Seminar`, whose forms will all need it —
and `spec/sample1.spec.md` already assumes `GET /api/lookups/partners` exists.

---

## API Endpoints

| Method | Route | Notes |
|--------|-------|-------|
| `GET` | `/api/partners` | List all, ordered by DisplayOrder |
| `POST` | `/api/partners/query` | Filtered query (body: `PartnerQuery`) |
| `GET` | `/api/partners/{pkid:int}` | Get by pkid |
| `POST` | `/api/partners` | Create — 201. No 409: no UNIQUE constraint exists to violate. |
| `PUT` | `/api/partners` | Update (pkid from body, not a route param) — 404 if missing |
| `DELETE` | `/api/partners/{pkid:int}` | Delete — 404 if missing, **409 if referenced** by any of the five child tables |
| `GET` | `/api/lookups/partners` | Slim lookup list |

Route constraint is `{pkid:int}` even though the column is `smallint` — the route constraint only
validates that the segment parses as an integer; model binding narrows it to `short`, and an
out-of-range value yields a 400. Same shape as `PublishStatus` with its `byte` pkid.

No auth attributes — the API has no authentication wired up yet.

---

## Backend Notes

### Models

```csharp
// Models/Partner.cs — response
public class Partner
{
    public short Pkid { get; set; }
    public string Name { get; set; } = string.Empty;
    public string AppKey { get; set; } = string.Empty;
    public string NameOnPartnerMenu { get; set; } = string.Empty;
    public string NameOnCourseDetailPage { get; set; } = string.Empty;
    public int DisplayOrder { get; set; }
    public string? ImageFilename { get; set; }

    /// <summary>Subquery counts — usage across the five referencing tables.</summary>
    public int CourseCount { get; set; }
    public int CertificationCount { get; set; }
    public int CourseGroupCount { get; set; }
    public int PromotionCount { get; set; }
    public int SeminarCount { get; set; }
}

// Models/PartnerRequest.cs — write DTO
public class PartnerRequest
{
    public short Pkid { get; set; }

    [Required, StringLength(50)]
    public string Name { get; set; } = string.Empty;

    [Required, StringLength(10)]
    public string AppKey { get; set; } = string.Empty;

    [Required, StringLength(200)]
    public string NameOnPartnerMenu { get; set; } = string.Empty;

    [Required, StringLength(50)]
    public string NameOnCourseDetailPage { get; set; } = string.Empty;

    [Range(0, int.MaxValue)]
    public int DisplayOrder { get; set; }

    [StringLength(50)]
    public string? ImageFilename { get; set; }
}

// Models/PartnerQuery.cs — search DTO
public class PartnerQuery
{
    /// <summary>LIKE match against Name, AppKey, NameOnPartnerMenu, NameOnCourseDetailPage.</summary>
    public string? Keyword { get; set; }
}
```

### SQL — SELECT

One shared `SelectList` constant, as in `AppRoleRepository` / `PublishStatusRepository`:

```sql
SELECT  p.pkid                    AS Pkid,
        p.Name                    AS Name,
        p.AppKey                  AS AppKey,
        p.NameOnPartnerMenu       AS NameOnPartnerMenu,
        p.NameOnCourseDetailPage  AS NameOnCourseDetailPage,
        p.DisplayOrder            AS DisplayOrder,
        p.ImageFilename           AS ImageFilename,
        (SELECT COUNT(1) FROM Course             c   WHERE c.Partner_pkid        = p.pkid) AS CourseCount,
        (SELECT COUNT(1) FROM Certification      ct  WHERE ct.Partner_pkid       = p.pkid) AS CertificationCount,
        (SELECT COUNT(1) FROM PartnerCourseGroup pcg WHERE pcg.Partner_pkid      = p.pkid) AS CourseGroupCount,
        (SELECT COUNT(1) FROM Promotion2         p2  WHERE p2.RelatedPartner_pkid = p.pkid) AS PromotionCount,
        (SELECT COUNT(1) FROM Seminar            s   WHERE s.Partner_pkid        = p.pkid) AS SeminarCount
FROM    Partner p
```

- `GetAllAsync` / `QueryAsync`: append `ORDER BY p.DisplayOrder, p.Name`.
- `GetByPkidAsync`: append `WHERE p.pkid = @Pkid`.
- No JOINs, no multi-map, no n-n follow-up query.
- No `nchar` columns on Partner → no `RTRIM()` here. (Note: `Certification.Title` **is** `nchar(100)`
  and will need `RTRIM()` when that feature is built — not this one.)
- No date/time columns → no Dapper type handlers needed.

### SQL — INSERT

```sql
INSERT INTO Partner (Name, AppKey, NameOnPartnerMenu, NameOnCourseDetailPage, DisplayOrder, ImageFilename)
VALUES (@Name, @AppKey, @NameOnPartnerMenu, @NameOnCourseDetailPage, @DisplayOrder, @ImageFilename);
SELECT CAST(SCOPE_IDENTITY() AS smallint);
```

`pkid` is IDENTITY here (unlike `PublishStatus`), so it is excluded from the column list and read
back via `SCOPE_IDENTITY()`, cast to `smallint` to match the C# `short`.

### SQL — UPDATE

```sql
UPDATE Partner
SET    Name                   = @Name,
       AppKey                 = @AppKey,
       NameOnPartnerMenu      = @NameOnPartnerMenu,
       NameOnCourseDetailPage = @NameOnCourseDetailPage,
       DisplayOrder           = @DisplayOrder,
       ImageFilename          = @ImageFilename
WHERE  pkid = @Pkid
```

Every non-PK column is updatable — including `AppKey`, since nothing references it (the child tables
FK to `pkid`, not to `AppKey`). Returns `rowsAffected > 0` so the controller can tell 200 from 404.

### SQL — DELETE

```sql
DELETE FROM Partner WHERE pkid = @Pkid
```

Guarded by `IsInUseAsync` — note `Seminar` is included even though its FK is unenforced:

```sql
SELECT CASE WHEN EXISTS (SELECT 1 FROM Course             WHERE Partner_pkid         = @Pkid)
              OR EXISTS (SELECT 1 FROM Certification      WHERE Partner_pkid         = @Pkid)
              OR EXISTS (SELECT 1 FROM PartnerCourseGroup WHERE Partner_pkid         = @Pkid)
              OR EXISTS (SELECT 1 FROM Promotion2         WHERE RelatedPartner_pkid  = @Pkid)
              OR EXISTS (SELECT 1 FROM Seminar            WHERE Partner_pkid         = @Pkid)
            THEN 1 ELSE 0 END
```

### Repository interface

```csharp
public interface IPartnerRepository
{
    Task<IEnumerable<Partner>> GetAllAsync();
    Task<IEnumerable<Partner>> QueryAsync(PartnerQuery query);
    Task<Partner?> GetByPkidAsync(short pkid);
    Task<short> CreateAsync(PartnerRequest request);
    Task<bool> UpdateAsync(PartnerRequest request);
    Task<bool> DeleteAsync(short pkid);

    /// <summary>True when any Course, Certification, PartnerCourseGroup, Promotion2 or Seminar references this partner.</summary>
    Task<bool> IsInUseAsync(short pkid);
}
```

No transactions needed — single-statement writes, no junction to sync.

### RowAudit

Not implemented, consistent with `AppRole` and `PublishStatus`. See `spec/admin/PublishStatus.md`
for the rationale (no `RowAuditWriter` exists; building it is its own change).

### DI registration

`Program.cs`: `builder.Services.AddScoped<IPartnerRepository, PartnerRepository>();`

---

## Frontend Notes

### Routes

| Path | Component |
|------|-----------|
| `/partners` | `PartnerList` |
| `/partners/new` | `PartnerForm` (add) |
| `/partners/:pkid/edit` | `PartnerForm` (edit) |
| `/partners/:pkid` | `PartnerDetail` |

`/new` must be registered **before** `/:pkid` or the detail route swallows it.

### Model (`core/models/partner.model.ts`)

```ts
export interface Partner {
  pkid: number;
  name: string;
  appKey: string;
  nameOnPartnerMenu: string;
  nameOnCourseDetailPage: string;
  displayOrder: number;
  imageFilename: string | null;
  courseCount: number;
  certificationCount: number;
  courseGroupCount: number;
  promotionCount: number;
  seminarCount: number;
}

export interface PartnerRequest {
  pkid: number;
  name: string;
  appKey: string;
  nameOnPartnerMenu: string;
  nameOnCourseDetailPage: string;
  displayOrder: number;
  imageFilename: string | null;
}

export interface PartnerQuery {
  keyword?: string | null;
}
```

`pkid` is numeric in the URL → no `encodeURIComponent` (that rule is for the string-PK `auth.sql`
tables).

### List component

Columns: 主代碼, 廠商名稱, 應用代碼, 選單顯示名稱, 顯示順序, 課程數, 認證數, 活動數, 操作.
`NameOnCourseDetailPage`, `ImageFilename`, 課程群組數 and 說明會數 are shown on the detail page only —
putting all twelve fields in the grid makes it unreadable.
Sortable on every displayed column. Paginated, `p-datatable-sm p-datatable-gridlines`, paginator on
top. Default sort `{ field: 'displayOrder', order: 1 }`.

Filter drawer: a single 關鍵字 `input pInputText` (placeholder 廠商名稱 / 應用代碼 / 顯示名稱), plus
清除 / 搜尋 buttons. No `p-select` needed — there are no FK or bool filters.

Session storage keys: `partner-list-filters`, `partner-list-sort`, `partner-list-page`.
No incoming cross-entity query params (nothing navigates *into* this list yet).

No lookup `forkJoin` on init — no FK columns to resolve.

### Delete confirmation

```
確定要刪除主代碼 <b>${item.pkid}</b>「${item.name}」？
```

A 409 surfaces as a toast: 此合作廠商已被課程、認證、課程群組、活動或說明會使用，無法刪除。

### Form component

Reactive Forms. No `forkJoin` — there are no lookups to load; edit mode just calls `getByPkid`.

| Field | Widget | Notes |
|-------|--------|-------|
| 廠商名稱 | `input pInputText` `maxlength="50"` | required |
| 應用代碼 | `input pInputText` `maxlength="10"` | required. Editable on edit too — no child table references it. |
| 選單顯示名稱 | `input pInputText` `maxlength="200"` | required |
| 課程頁顯示名稱 | `input pInputText` `maxlength="50"` | required |
| 顯示順序 | `p-inputnumber` `[min]="0" [useGrouping]="false"` | required, defaults to 0 |
| 圖檔名稱 | `input pInputText` `maxlength="50"` | optional — empty string is normalized to `null` on save |

409 is not expected on create (no unique constraint), so the form's error toast is the generic
儲存合作廠商失敗。

### Detail component

Read-only card with all seven columns, plus a 使用情形 card showing the five usage counts. When any
count is non-zero, a hint reads 此合作廠商已被使用，無法刪除。
Toolbar: 返回 / 編輯. Primary-Foreign navigation buttons deferred (see above).

### Sub-panels

**N/A**

---

## Sidebar Placement

**New group** 課程管理 Course — this is the first feature in it. Insert *above* the existing
系統管理 Admin group, matching the running order in `spec/ui-sample-list.png`
(首頁 Home ▸ 課程管理 Course ▸ … ▸ 系統管理 Admin).

```ts
{
  label: '課程管理 Course',
  icon: 'pi pi-book',
  expanded: true,
  items: [{ label: '合作廠商 Partner', icon: 'pi pi-briefcase', route: '/partners' }],
}
```

---

## Files to Create / Modify

### Backend

| File | Action |
|------|--------|
| `src/CMS.API/Models/Partner.cs` | create |
| `src/CMS.API/Models/PartnerRequest.cs` | create |
| `src/CMS.API/Models/PartnerQuery.cs` | create |
| `src/CMS.API/Repositories/IPartnerRepository.cs` | create |
| `src/CMS.API/Repositories/PartnerRepository.cs` | create |
| `src/CMS.API/Controllers/PartnersController.cs` | create |
| `src/CMS.API/Repositories/ILookupRepository.cs` | modify — add `GetPartnersAsync` |
| `src/CMS.API/Repositories/LookupRepository.cs` | modify — add `GetPartnersAsync` |
| `src/CMS.API/Controllers/LookupsController.cs` | modify — add `GET /api/lookups/partners` |
| `src/CMS.API/Program.cs` | modify — register `IPartnerRepository` |

### Frontend

| File | Action |
|------|--------|
| `core/models/partner.model.ts` | create |
| `core/services/partner.service.ts` | create |
| `features/partners/partner-list/` (`.ts` / `.html` / `.scss`) | create |
| `features/partners/partner-detail/` (`.ts` / `.html` / `.scss`) | create |
| `features/partners/partner-form/` (`.ts` / `.html` / `.scss`) | create |
| `core/services/lookup.service.ts` | modify — add `getPartners()` |
| `app.routes.ts` | modify — 4 lazy routes |
| `app.ts` | modify — new 課程管理 Course nav group |

### Tests

| File | Action |
|------|--------|
| `src/CMS.API.Tests/PartnersControllerTests.cs` | create — GetAll, Query (+ null body), GetByPkid found/404, Create 201, Update 200/404/400, Delete 204/404, Delete-in-use 409 |
| `core/services/partner.service.spec.ts` | create — URL + verb per method |
| `features/partners/partner-list/partner-list.spec.ts` | create |
| `features/partners/partner-detail/partner-detail.spec.ts` | create |
| `features/partners/partner-form/partner-form.spec.ts` | create — required-field enforcement, empty ImageFilename → null |

### Test data cleanup

`Partner` holds **real working data** referenced by live `Course` / `Certification` / `Promotion2`
rows. Any partner created during end-to-end verification must be deleted afterwards, and no
pre-existing partner may be edited or deleted.
