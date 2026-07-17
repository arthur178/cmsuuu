# Build Spec for PublishStatus
- database schema: `.\database\admin.sql` (identical copies also appear in `course.sql` and `promotion.sql`)

---

## Summary

`PublishStatus` is a small reference/lookup table describing the publication lifecycle state of
content (draft → published → discontinued). It has no foreign keys of its own; it is referenced
as an FK target by `Course` and `Promotion2`. Its three `bit` flags classify each status so that
consuming queries can ask "is this row visible to the public?" without hard-coding pkids.

| Item | Detail |
|------|--------|
| Primary Key | `pkid` **tinyint NOT NULL — NOT an IDENTITY column.** The caller supplies it on create. |
| Foreign Keys | N/A |
| Required Fields | `pkid`, `Description`, `IsDraft`, `IsPublished`, `IsDiscontinued` |
| N-N Relationships | N/A |
| Primary-Foreign Links | `Course.PublishStatus_pkid`, `Promotion2.PublishStatus_pkid` |
| Query Filters | keyword (`Description`), `IsDraft`, `IsPublished`, `IsDiscontinued` (all tri-state bool) |
| Default Sort | `pkid ASC` |

### The one non-obvious thing

**`pkid` is not an identity column.** Every other business table in this schema auto-generates its
pkid; `PublishStatus` does not (`[pkid] [tinyint] NOT NULL` with no `IDENTITY(1,1)`). Consequences:

- `PublishStatusRequest.Pkid` is a **required input on create**, not just on update.
- INSERT lists `pkid` as a writable column and there is **no `SCOPE_IDENTITY()`** — `CreateAsync`
  returns `request.Pkid`.
- Create must check for a duplicate pkid first and return **409** (same shape as `AppRole`'s
  duplicate-RoleId check, but on the PK itself).
- The add form shows an editable 主代碼 field (1–255); the edit form disables it.

---

## Localization

### Chinese Table Name

- PublishStatus: 發布狀態
- Description: 內容發布狀態代碼表（草稿／已發布／已下架）

### Chinese Column Names

- pkid: 主代碼
- Description: 狀態說明
- IsDraft: 草稿
- IsPublished: 已發布
- IsDiscontinued: 已下架
- CourseCount (computed): 課程數
- PromotionCount (computed): 活動數

---

## Required Fields

Required (NOT NULL):
- `pkid` — tinyint, caller-supplied (see above), range 1–255
- `Description` — nvarchar(50)
- `IsDraft` — bit
- `IsPublished` — bit
- `IsDiscontinued` — bit

Optional (nullable): none. Every column is NOT NULL.

The three bit flags have no CHECK constraint in the DB, so any combination is legal at the storage
layer. No cross-field validation is added — the DB is the source of truth and must not be
second-guessed.

---

## Foreign Keys

**N/A** — PublishStatus has no outbound foreign keys.

---

## Foreign-Primary Links

**N/A** — no outbound foreign keys, so nothing to link out to.

---

## Primary-Foreign Links

Two tables reference `PublishStatus.pkid`:

- **Course** (`Course.PublishStatus_pkid` → `FK_Course_PublishStatus`)
  - Column header: 對應課程
  - Button label: 查看課程 (icon: `pi pi-book`)
  - Link target: `/courses?publishStatusPkid={pkid}`
- **Promotion2** (`Promotion2.PublishStatus_pkid` → `FK_Promotion2_PublishStatus`)
  - Column header: 對應活動
  - Button label: 查看活動 (icon: `pi pi-megaphone`)
  - Link target: `/promotions?publishStatusPkid={pkid}`

**Neither `Course` nor `Promotion2` is built yet**, so those routes do not exist. Per CLAUDE.md
("only the Admin group is wired up today, so that no dead links ship") the navigation **buttons are
deferred** — they get added when Course / Promotion2 ship.

What *is* built now: the response model carries `CourseCount` and `PromotionCount` subquery counts,
shown as read-only columns in the list and detail pages. They serve a real purpose beyond display —
delete uses them (below).

### Delete protection

`Course` and `Promotion2` both hold enforced FKs to `PublishStatus.pkid`, so deleting an in-use
status raises a SQL constraint violation. The repository checks usage first and the controller
returns **409 Conflict** with a message naming the counts, rather than letting a 500 escape.

---

## N-N Relationships

**N/A** — no junction table references PublishStatus.

---

## Query Filters

- **keyword**: `string?`
  - LIKE on `Description` (the only string column).
- **isDraft**: `bool?` — exact match on `IsDraft`. Tri-state: null = no filter.
- **isPublished**: `bool?` — exact match on `IsPublished`. Tri-state: null = no filter.
- **isDiscontinued**: `bool?` — exact match on `IsDiscontinued`. Tri-state: null = no filter.

No FK filters (no FKs) and no date-range filters (no date columns).

---

## Lookup Endpoints Required

| Route | Status | Returns |
|-------|--------|---------|
| `GET /api/lookups/publish-statuses` | **New** | `LookupItem[]` — `pkid`, `Description` as `Label`, ordered by `pkid ASC` |

This endpoint is not consumed by the PublishStatus feature itself. It is added now because
PublishStatus is an FK target for `Course` and `Promotion2`, whose forms will need it (and
`spec/sample1.spec.md` already assumes it exists).

---

## API Endpoints

| Method | Route | Notes |
|--------|-------|-------|
| `GET` | `/api/publishstatuses` | List all, ordered by pkid |
| `POST` | `/api/publishstatuses/query` | Filtered query (body: `PublishStatusQuery`) |
| `GET` | `/api/publishstatuses/{pkid:int}` | Get by pkid |
| `POST` | `/api/publishstatuses` | Create — **409** if pkid already exists, **400** if pkid outside 1–255 |
| `PUT` | `/api/publishstatuses` | Update (pkid from body, not a route param) — **404** if missing |
| `DELETE` | `/api/publishstatuses/{pkid:int}` | Delete — **404** if missing, **409** if referenced by Course/Promotion2 |
| `GET` | `/api/lookups/publish-statuses` | Slim lookup list |

Route name follows the existing `/api/approles` precedent: lowercase, no hyphen, pluralized
(`publishstatuses`). No auth attributes — the API has no authentication wired up yet.

---

## Backend Notes

### Models

```csharp
// Models/PublishStatus.cs — response
public class PublishStatus
{
    public byte Pkid { get; set; }
    public string Description { get; set; } = string.Empty;
    public bool IsDraft { get; set; }
    public bool IsPublished { get; set; }
    public bool IsDiscontinued { get; set; }

    /// <summary>Courses using this status (subquery count).</summary>
    public int CourseCount { get; set; }

    /// <summary>Promotions using this status (subquery count).</summary>
    public int PromotionCount { get; set; }
}

// Models/PublishStatusRequest.cs — write DTO
public class PublishStatusRequest
{
    /// <summary>Caller-supplied — PublishStatus.pkid is NOT an identity column.</summary>
    [Range(1, 255)]
    public byte Pkid { get; set; }

    [Required, StringLength(50)]
    public string Description { get; set; } = string.Empty;

    public bool IsDraft { get; set; }
    public bool IsPublished { get; set; }
    public bool IsDiscontinued { get; set; }
}

// Models/PublishStatusQuery.cs — search DTO
public class PublishStatusQuery
{
    /// <summary>LIKE match against Description.</summary>
    public string? Keyword { get; set; }
    public bool? IsDraft { get; set; }
    public bool? IsPublished { get; set; }
    public bool? IsDiscontinued { get; set; }
}
```

### SQL — SELECT

One shared `SelectList` constant, as in `AppRoleRepository`:

```sql
SELECT  s.pkid            AS Pkid,
        s.Description     AS Description,
        s.IsDraft         AS IsDraft,
        s.IsPublished     AS IsPublished,
        s.IsDiscontinued  AS IsDiscontinued,
        (SELECT COUNT(1) FROM Course     c  WHERE c.PublishStatus_pkid  = s.pkid) AS CourseCount,
        (SELECT COUNT(1) FROM Promotion2 p2 WHERE p2.PublishStatus_pkid = s.pkid) AS PromotionCount
FROM    PublishStatus s
```

- `GetAllAsync` / `QueryAsync`: append `ORDER BY s.pkid`.
- `GetByPkidAsync`: append `WHERE s.pkid = @Pkid`.
- No JOINs, no multi-map, no n-n follow-up query.
- No `nchar` columns → no `RTRIM()` needed. No date/time columns → no type handlers needed.

### SQL — INSERT

`pkid` **is** a writable column here and there is no `SCOPE_IDENTITY()`:

```sql
INSERT INTO PublishStatus (pkid, Description, IsDraft, IsPublished, IsDiscontinued)
VALUES (@Pkid, @Description, @IsDraft, @IsPublished, @IsDiscontinued);
```

`CreateAsync` returns `request.Pkid`.

### SQL — UPDATE

```sql
UPDATE PublishStatus
SET    Description    = @Description,
       IsDraft        = @IsDraft,
       IsPublished    = @IsPublished,
       IsDiscontinued = @IsDiscontinued
WHERE  pkid = @Pkid
```

Returns `rowsAffected > 0` so the controller can distinguish 200 from 404.

### SQL — DELETE

```sql
DELETE FROM PublishStatus WHERE pkid = @Pkid
```

Guarded by `IsInUseAsync`:

```sql
SELECT CASE WHEN EXISTS (SELECT 1 FROM Course     WHERE PublishStatus_pkid = @Pkid)
              OR EXISTS (SELECT 1 FROM Promotion2 WHERE PublishStatus_pkid = @Pkid)
            THEN 1 ELSE 0 END
```

### Repository interface

```csharp
public interface IPublishStatusRepository
{
    Task<IEnumerable<PublishStatus>> GetAllAsync();
    Task<IEnumerable<PublishStatus>> QueryAsync(PublishStatusQuery query);
    Task<PublishStatus?> GetByPkidAsync(byte pkid);
    Task<byte> CreateAsync(PublishStatusRequest request);
    Task<bool> UpdateAsync(PublishStatusRequest request);
    Task<bool> DeleteAsync(byte pkid);
    Task<bool> PkidExistsAsync(byte pkid);
    Task<bool> IsInUseAsync(byte pkid);
}
```

No transactions needed (single-statement writes, no n-n junction to sync).

### RowAudit

The `RowAudit` table exists in `admin.sql`, but **no `RowAuditWriter` exists in the codebase** and
`AppRole` — the reference implementation — does not write audit rows. This feature does **not**
introduce audit logging; doing so would mean building shared infrastructure (writer, current-user
resolution, `AuditHelper.ChangedColumns`, a badge component) that belongs in its own change and
should then be retrofitted to `AppRole` too. Called out here so the omission is a decision, not an
oversight.

### DI registration

`Program.cs`: `builder.Services.AddScoped<IPublishStatusRepository, PublishStatusRepository>();`

---

## Frontend Notes

### Routes

| Path | Component |
|------|-----------|
| `/publish-statuses` | `PublishStatusList` |
| `/publish-statuses/new` | `PublishStatusForm` (add) |
| `/publish-statuses/:pkid/edit` | `PublishStatusForm` (edit) |
| `/publish-statuses/:pkid` | `PublishStatusDetail` |

`/new` must be registered **before** `/:pkid` or the detail route swallows it.

### Model (`core/models/publish-status.model.ts`)

```ts
export interface PublishStatus {
  pkid: number;
  description: string;
  isDraft: boolean;
  isPublished: boolean;
  isDiscontinued: boolean;
  courseCount: number;
  promotionCount: number;
}

export interface PublishStatusRequest {
  pkid: number;
  description: string;
  isDraft: boolean;
  isPublished: boolean;
  isDiscontinued: boolean;
}

export interface PublishStatusQuery {
  keyword?: string | null;
  isDraft?: boolean | null;
  isPublished?: boolean | null;
  isDiscontinued?: boolean | null;
}
```

`pkid` is a plain int in the URL → **no `encodeURIComponent`** needed in the service (that rule is
for the string-PK `auth.sql` tables).

### List component

Columns: 主代碼, 狀態說明, 草稿, 已發布, 已下架, 課程數, 活動數, 操作.
The three bit columns render as `p-tag` (是 / 否), matching the detail page.
Sortable on every column. Paginated, `p-datatable-sm p-datatable-gridlines`, paginator on top.

Filter drawer:
- 關鍵字 — `input pInputText`, placeholder 狀態說明
- 草稿 / 已發布 / 已下架 — one `p-select` each, options `全部 (null) / 是 (true) / 否 (false)`,
  `appendTo="body"` (3 options, so no `[filter]`, no `[virtualScroll]`)
- 清除 / 搜尋 buttons

Session storage keys: `publish-status-list-filters`, `publish-status-list-sort`,
`publish-status-list-page`. Default sort `{ field: 'pkid', order: 1 }`.
No incoming cross-entity query params (nothing navigates *into* this list yet).

No lookup `forkJoin` on init — there are no FK columns to resolve, so the list just calls `query()`.

### Delete confirmation

```
確定要刪除主代碼 <b>${item.pkid}</b>「${item.description}」？
```

A 409 response (status in use) surfaces as a toast: 此發布狀態已被課程或活動使用，無法刪除。

### Form component

Reactive Forms. `forkJoin` is **not** used — there are no lookups to load; edit mode simply calls
`getByPkid`. Fields:

| Field | Widget | Notes |
|-------|--------|-------|
| 主代碼 | `p-inputnumber` `[min]="1" [max]="255" [useGrouping]="false"` | **Editable on add, disabled on edit.** Read back with `getRawValue()`. |
| 狀態說明 | `input pInputText` `maxlength="50"` | required |
| 草稿 | `p-checkbox [binary]="true"` | |
| 已發布 | `p-checkbox [binary]="true"` | |
| 已下架 | `p-checkbox [binary]="true"` | |

409 on create surfaces as: 主代碼已存在。

The pkid-editable-on-add behavior is the mirror image of `AppRole`'s immutable `RoleId`: the natural
key is chosen by the user at creation and frozen afterwards, because `Course` and `Promotion2` rows
point at it.

### Detail component

Read-only card: 主代碼, 狀態說明, 草稿/已發布/已下架 as `p-tag`, plus 課程數 and 活動數.
Toolbar: 返回 / 編輯. Primary-Foreign navigation buttons deferred (see above).

### Sub-panels

**N/A**

---

## Sidebar Placement

Existing group **系統管理 Admin** (`app.ts` → `navGroups`), appended after 角色 AppRole:

```ts
{ label: '發布狀態 PublishStatus', icon: 'pi pi-flag', route: '/publish-statuses' }
```

---

## Files to Create / Modify

### Backend

| File | Action |
|------|--------|
| `src/CMS.API/Models/PublishStatus.cs` | create |
| `src/CMS.API/Models/PublishStatusRequest.cs` | create |
| `src/CMS.API/Models/PublishStatusQuery.cs` | create |
| `src/CMS.API/Repositories/IPublishStatusRepository.cs` | create |
| `src/CMS.API/Repositories/PublishStatusRepository.cs` | create |
| `src/CMS.API/Controllers/PublishStatusesController.cs` | create |
| `src/CMS.API/Repositories/ILookupRepository.cs` | modify — add `GetPublishStatusesAsync` |
| `src/CMS.API/Repositories/LookupRepository.cs` | modify — add `GetPublishStatusesAsync` |
| `src/CMS.API/Controllers/LookupsController.cs` | modify — add `GET /api/lookups/publish-statuses` |
| `src/CMS.API/Program.cs` | modify — register `IPublishStatusRepository` |

### Frontend

| File | Action |
|------|--------|
| `core/models/publish-status.model.ts` | create |
| `core/services/publish-status.service.ts` | create |
| `features/publish-statuses/publish-status-list/` (`.ts` / `.html` / `.scss`) | create |
| `features/publish-statuses/publish-status-detail/` (`.ts` / `.html` / `.scss`) | create |
| `features/publish-statuses/publish-status-form/` (`.ts` / `.html` / `.scss`) | create |
| `core/services/lookup.service.ts` | modify — add `getPublishStatuses()` |
| `app.routes.ts` | modify — 4 lazy routes |
| `app.ts` | modify — sidebar entry under 系統管理 Admin |

### Tests

| File | Action |
|------|--------|
| `src/CMS.API.Tests/PublishStatusesControllerTests.cs` | create — GetAll, Query (+ null body), GetByPkid found/404, Create 201, Create duplicate-pkid 409, Update 200/404/400, Delete 204/404, Delete-in-use 409 |
| `core/services/publish-status.service.spec.ts` | create — URL + verb per method |
| `features/publish-statuses/publish-status-list/publish-status-list.spec.ts` | create |
| `features/publish-statuses/publish-status-detail/publish-status-detail.spec.ts` | create |
| `features/publish-statuses/publish-status-form/publish-status-form.spec.ts` | create — required-field enforcement, pkid disabled in edit mode |

### Test data cleanup

`PublishStatus` holds **real working data** referenced by live `Course` / `Promotion2` rows. Any row
created during end-to-end verification must use a fresh unused pkid (e.g. 99) and be deleted
afterwards. Never edit or delete a pre-existing status.
