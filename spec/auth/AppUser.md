# Build Spec for AppUser
- database schema: `.\database\auth.sql`

## Summary

`AppUser` is a system login account. Like `AppRole`, it carries **both** an `int IDENTITY pkid`
and a clustered primary key on the natural key `UserId nvarchar(200)`. Records are addressed by
`pkid`; **`UserId` is immutable after creation** — it is the natural key that `AppUserRole`
references, so renaming it would orphan role assignments (identical constraint to `AppRole.RoleId`).
Users attach to roles through the `AppUserRole` n-n junction (delete-then-reinsert on write).

`PasswordHash` is **backend-only** — never sent to or received from the frontend, and never present
in `AppUserRequest` or any Angular model. It is populated from the `SysConfig` default on create and
only changed by the dedicated reset-password endpoint.

| Item | Detail |
|------|--------|
| Primary Key | `pkid` int IDENTITY; clustered PK is on `UserId` (natural key, immutable) |
| Foreign Keys | None |
| Required Fields | `UserId`, `UserName`, `IsActive`, `PasswordHash` (backend-only) |
| N-N Relationships | `AppUserRole` — AppUser ↔ AppRole (junction PK `UserId,RoleId`) |
| Primary-Foreign Links | N/A — role assignments managed inline via the N-N relationship |
| Query Filters | keyword (UserId, UserName), IsActive (tri-state), RolePkid (assigned-role dropdown) |
| Default Sort | `UserId ASC` |

---

## Localization

### Chinese Table Name

- AppUser: 使用者
- Description: 系統登入帳號

### Chinese Column Names

- pkid: 主代碼
- UserId: 帳號
- UserName: 使用者名稱
- IsActive: 啟用狀態
- PasswordHash: 密碼雜湊（後端專用，不外露）
- PasswordUpdatedTime: 密碼更新時間

---

## Required Fields

Required (NOT NULL):
- `UserId` — string, immutable after create
- `UserName` — string
- `IsActive` — bool (DB default `1`)
- `PasswordHash` — string, **set by backend only** (never in the write DTO)

Optional (nullable):
- `PasswordUpdatedTime` — datetime, set by backend when the password is (re)set

---

## Foreign Keys

`AppUser` has no foreign key columns.

**N/A**

---

## Foreign-Primary Links

`AppUser` has no foreign key columns.

**N/A**

---

## Primary-Foreign Links

`AppUserRole` references `AppUser.UserId`, but it is the n-n junction to `AppRole` and is managed
inline via the N-N Relationships section (a roles multi-select on the form, a roles list on detail).
No separate child-list navigation button is needed.

**N/A**

---

## N-N Relationships

### AppUserRole — AppUser ↔ AppRole

Junction table: `AppUserRole` (`UserId`, `RoleId`) — composite PK, plus an unused identity `pkid`.

- The junction keys on the two **natural** keys (`UserId`, `RoleId`), not the identity pkids.
- **List view**: show a role count (`RoleCount` subquery).
- **Detail view**: show the assigned roles (`RoleName (RoleId)`, with permission level), ordered by
  `PermissionLevel, RoleId`.
- **Form (edit + new)**: `p-multiselect` of roles. Options from `GET /api/lookups/approles`
  (label `RoleName (RoleId)`).
- Request field: `RolePkids: List<int>` (carries `AppRole.pkid` values).
- Sync pattern on save (create & update):
  1. `DELETE FROM AppUserRole WHERE UserId = @UserId`
  2. Re-INSERT: `SELECT r.RoleId, @UserId FROM AppRole r WHERE r.pkid IN @RolePkids`

---

## Query Filters

- **keyword**: string — LIKE on `UserId`, `UserName`.
- **IsActive**: bool? — tri-state (null = 全部, true = 啟用, false = 停用); exact match on `IsActive`.
- **RolePkid**: int? — users assigned the given role. Matched via
  `EXISTS (SELECT 1 FROM AppUserRole ur JOIN AppRole r ON r.RoleId = ur.RoleId
   WHERE ur.UserId = u.UserId AND r.pkid = @RolePkid)`.
  Dropdown from `GET /api/lookups/approles`.

---

## Lookup Endpoints Required

| Route | Status | Returns |
|-------|--------|---------|
| `GET /api/lookups/approles` | Exists | AppRole options — `RoleName (RoleId)`, ordered by PermissionLevel, RoleId |
| `GET /api/lookups/appusers` | Exists | AppUser options (already used by the AppRole form) — no change needed |

No new lookup endpoints. `AppUser` itself is already exposed via `GET /api/lookups/appusers`.

---

## API Endpoints

| Method | Route | Notes |
|--------|-------|-------|
| `GET` | `/api/appusers` | List all |
| `POST` | `/api/appusers/query` | Filtered query (body: `AppUserQuery`) |
| `GET` | `/api/appusers/{pkid}` | Get by pkid (includes assigned roles) |
| `POST` | `/api/appusers` | Create — 409 on duplicate UserId; password seeded from SysConfig |
| `PUT` | `/api/appusers` | Update (pkid from body); UserId immutable; PasswordHash untouched |
| `DELETE` | `/api/appusers/{pkid}` | Delete user + its AppUserRole rows |
| `POST` | `/api/appusers/{pkid}/reset-password` | Reset PasswordHash to the SysConfig default; 404 if missing |

### Reset-Password Action

`POST /api/appusers/{pkid}/reset-password` — no body.

- Re-reads the default password from `SysConfig` (`configKey='appConfig'` → JSON `defaultPassword`),
  SHA-256 hashes it, and writes `PasswordHash` + `PasswordUpdatedTime = SYSUTCDATETIME()`.
- Returns `204 No Content` on success, `404 Not Found` if the pkid does not exist.
- This is the **only** path that mutates `PasswordHash` after creation.

---

## Backend Notes

### PasswordHash Rules (from the /crud invocation)

- **Excluded** from `AppUserRequest` and every Angular model. Never sent to or received from the client.
- **On CREATE**: read `SysConfig.configValue` where `configKey='appConfig'`, parse the JSON, take the
  `defaultPassword` property (currently `"CMS4fun#"`), SHA-256 hash it, store as `PasswordHash`, and set
  `PasswordUpdatedTime = SYSUTCDATETIME()`.
- **On UPDATE**: `PasswordHash` / `PasswordUpdatedTime` are **not** touched.
- **On reset-password**: recompute from the SysConfig default (same as create).
- Hash format: SHA-256 over UTF-8 bytes, **Base64**-encoded (via `PasswordHasher.HashSha256`).
- `SYSUTCDATETIME()` (UTC) is used so the frontend `+ 'Z'` display convention is correct.

### Models

```csharp
// AppUser.cs — response (extends the existing lean model used by AppRole).
// PasswordHash is intentionally absent — it is never serialised to the client.
public class AppUser
{
    public int Pkid { get; set; }
    public string UserId { get; set; } = string.Empty;
    public string UserName { get; set; } = string.Empty;
    public bool IsActive { get; set; }
    public DateTime? PasswordUpdatedTime { get; set; }

    /// <summary>Number of roles assigned (AppUserRole n-n count).</summary>
    public int RoleCount { get; set; }

    /// <summary>Assigned roles. Populated on single-record reads only.</summary>
    public List<AppRole> Roles { get; set; } = [];
}

// AppUserRequest.cs — write DTO. No PasswordHash.
public class AppUserRequest
{
    public int Pkid { get; set; }

    [Required, StringLength(200)]
    public string UserId { get; set; } = string.Empty;   // immutable on update

    [Required, StringLength(200)]
    public string UserName { get; set; } = string.Empty;

    public bool IsActive { get; set; } = true;

    /// <summary>AppRole.pkid list for the AppUserRole n-n relationship.</summary>
    public List<int> RolePkids { get; set; } = [];
}

// AppUserQuery.cs — search DTO.
public class AppUserQuery
{
    public string? Keyword { get; set; }   // LIKE UserId, UserName
    public bool? IsActive { get; set; }     // tri-state
    public int? RolePkid { get; set; }      // assigned-role filter
}
```

### SQL — SELECT (list / query)

```sql
SELECT  u.pkid                AS Pkid,
        u.UserId              AS UserId,
        u.UserName            AS UserName,
        u.IsActive            AS IsActive,
        u.PasswordUpdatedTime AS PasswordUpdatedTime,
        (SELECT COUNT(1) FROM AppUserRole ur WHERE ur.UserId = u.UserId) AS RoleCount
FROM    AppUser u
-- ORDER BY u.UserId
```
`PasswordHash` is deliberately never selected.

### SQL — GetByPkid roles sub-select (n-n read)

```sql
SELECT  r.pkid AS Pkid, r.RoleId AS RoleId, r.RoleName AS RoleName,
        r.PermissionLevel AS PermissionLevel, r.Description AS Description
FROM    AppUserRole ur
JOIN    AppRole r ON r.RoleId = ur.RoleId
WHERE   ur.UserId = @UserId
ORDER BY r.PermissionLevel, r.RoleId
```

### SQL — INSERT

```sql
INSERT INTO AppUser (UserId, UserName, IsActive, PasswordHash, PasswordUpdatedTime)
VALUES (@UserId, @UserName, @IsActive, @PasswordHash, SYSUTCDATETIME());
SELECT CAST(SCOPE_IDENTITY() AS int);
```
`@PasswordHash` = `PasswordHasher.HashSha256(defaultPassword)` read from SysConfig on the same connection.

### SQL — UPDATE (PasswordHash / PasswordUpdatedTime excluded)

```sql
UPDATE AppUser
SET    UserName = @UserName,
       IsActive = @IsActive
WHERE  pkid = @Pkid
```
`UserId` is resolved from the existing row (immutable) and used to drive the n-n resync.

### SQL — reset-password

```sql
UPDATE AppUser
SET    PasswordHash = @PasswordHash,
       PasswordUpdatedTime = SYSUTCDATETIME()
WHERE  pkid = @Pkid
```

### N-N Sync Pattern

After INSERT / UPDATE, resync `AppUserRole` keyed on `UserId`:
```sql
DELETE FROM AppUserRole WHERE UserId = @UserId;
INSERT INTO AppUserRole (UserId, RoleId)
SELECT @UserId, r.RoleId FROM AppRole r WHERE r.pkid IN @RolePkids;
```

### Default-password read (SysConfig)

```sql
SELECT configValue FROM SysConfig WHERE configKey = 'appConfig'
```
Parse the JSON with `System.Text.Json`, take `defaultPassword`. If the row/property is missing,
throw `InvalidOperationException` (mis-configuration — should never happen against real data).

### Special Column Notes

- No `nchar` columns → no `RTRIM()`.
- No `date`/`time` columns → no extra Dapper handlers (`datetime` maps natively).
- `PasswordHash` never appears in any SELECT returned to the API surface.

---

## Frontend Notes

### Angular models (`app-user.model.ts`)

Extend the existing lean `AppUser` interface (currently `{ pkid, userId, userName, isActive,
passwordUpdatedTime }`, imported by `app-role.model.ts`) with `roleCount` and `roles: AppRole[]`,
and add `AppUserRequest` (no password) + `AppUserQuery`.

```ts
export interface AppUser {
  pkid: number;
  userId: string;
  userName: string;
  isActive: boolean;
  passwordUpdatedTime: string | null;
  roleCount: number;      // NEW
  roles: AppRole[];       // NEW — populated on single-record reads
}
export interface AppUserRequest {
  pkid: number;
  userId: string;
  userName: string;
  isActive: boolean;
  rolePkids: number[];    // no password field
}
export interface AppUserQuery {
  keyword?: string | null;
  isActive?: boolean | null;
  rolePkid?: number | null;
}
```

### Service (`app-user.service.ts`)

Standard six methods against `/api/appusers` (pkid is numeric in the route — no `encodeURIComponent`,
matching AppRole) plus `resetPassword(pkid): Observable<void>` → `POST /appusers/{pkid}/reset-password`.

### Routes (`app.routes.ts`)

`app-users`, `app-users/new`, `app-users/:pkid/edit`, `app-users/:pkid` (new before :pkid).

### List component

- Columns: 主代碼, 帳號, 使用者名稱, 啟用狀態 (p-tag), 角色數, 密碼更新時間 (`+ 'Z'` date), 操作.
- Filter drawer: keyword input; IsActive `p-select` (全部/啟用/停用); role `p-select`
  (`appendTo="body"`, `[filter]="true"`) from `lookupService.getAppRoles()`.
- Session keys: `app-user-list-filters`, `app-user-list-sort`, `app-user-list-page`.
- Default sort `userId ASC`.
- Delete confirm: `確定要刪除使用者「${user.userName}」（${user.userId}）嗎？`.

### Detail component

- Shows scalar fields + 密碼更新時間 and an assigned-roles list (`RoleName (RoleId)` + level tag).
- `重設密碼` button → confirm → `resetPassword(pkid)` → success toast + reload.

### Form component

- Reactive form, `forkJoin({ roles: getAppRoles(), user: isEdit ? getByPkid : of(null) })`.
- Fields: `userId` (immutable — `.disable()` on edit, like RoleId), `userName`, `isActive`
  (`p-checkbox [binary]`), `rolePkids` (`p-multiselect`, `appendTo="body"`, chips wrap).
- **No password field.** Info note on new: 「建立後將以系統預設密碼初始化，使用者首次登入後請自行變更。」
- Save maps to `AppUserRequest` (no password).

### Sidebar

Add `{ label: '使用者 AppUser', icon: 'pi pi-user', route: '/app-users' }` to the existing
`系統管理 Admin` group in `app.ts` (place it above 角色 AppRole).

---

## Files to Create / Modify

### Backend (CMS.API)
| File | Action |
|------|--------|
| `Models/AppUser.cs` | Modify — add `RoleCount`, `Roles` |
| `Models/AppUserRequest.cs` | Create |
| `Models/AppUserQuery.cs` | Create |
| `Infrastructure/PasswordHasher.cs` | Create — `HashSha256(string) : string` (Base64) |
| `Repositories/IAppUserRepository.cs` | Create |
| `Repositories/AppUserRepository.cs` | Create |
| `Controllers/AppUsersController.cs` | Create |
| `Program.cs` | Modify — register `IAppUserRepository` |

### Frontend (CMS.NG)
| File | Action |
|------|--------|
| `core/models/app-user.model.ts` | Modify — add fields + Request/Query |
| `core/services/app-user.service.ts` | Create |
| `features/app-users/app-user-list/*` | Create |
| `features/app-users/app-user-detail/*` | Create |
| `features/app-users/app-user-form/*` | Create |
| `app.routes.ts` | Modify — 4 routes |
| `app.ts` | Modify — sidebar entry |

### Tests
| File | Action |
|------|--------|
| `CMS.API.Tests/AppUsersControllerTests.cs` | Create — list/query/get/create(409)/update(400/404)/delete/reset |
| `core/services/app-user.service.spec.ts` | Create |
| `features/app-users/app-user-list/app-user-list.spec.ts` | Create |
| `features/app-users/app-user-detail/app-user-detail.spec.ts` | Create |
| `features/app-users/app-user-form/app-user-form.spec.ts` | Create |
</content>
