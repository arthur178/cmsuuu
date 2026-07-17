# Implemented features

## Authorization (JWT, end-to-end)

Every API controller requires an authenticated user by default — a global `AuthorizeFilter`
(`RequireAuthenticatedUser`) added in `Program.cs`. `AuthController` is the lone exception
(`[AllowAnonymous]`), so login stays public; any other endpoint without a valid `Bearer` token
returns **401**. Tokens are validated against the same `SysConfig.appConfig` → `symmetricSecurityKey`
they are issued with, resolved lazily and cached by `IJwtSigningKeyProvider` (no issuer/audience —
signature + lifetime only). Verified end-to-end: unsigned/garbage token → 401, key-signed token → 200.

Frontend (`CMS.NG`): a public **Login** page (`features/auth/login`) posts to `/api/Auth/login` and
stores `{ userId, userName, accessToken }` in **session** storage (`AuthService`, key `cms.auth`).
`authTokenInterceptor` attaches the `Bearer` header; `authErrorInterceptor` clears the session and
routes to `/login` on a 401 from an authenticated session. `authGuard` (`canActivateChild` over all
app routes) redirects to `/login` without a token. The app shell shows the signed-in UserName in a
top-bar **user menu** (`p-menu`) offering **My Profile** + **Logout**, and the **系統管理 Admin** nav
group renders only when the token's role claims include `Admin` (roles are decoded client-side from
the JWT — no extra API call).

**My Profile** (`features/profile`, route `/profile`): the signed-in user edits **only** their own
UserName. `PUT /api/auth/profile` (`AuthController.UpdateProfile`, authenticated — the one non-login
Auth action) takes the UserId **from the JWT**, never the body — `UpdateProfileRequest` carries only
`UserName`, so UserId/roles can't be changed here. UserName is trimmed + required (empty → 400),
persisted via `AuthRepository.UpdateUserNameAsync` (PasswordHash/roles untouched). The page shows
UserId + roles read-only (both from the session, no API call); on success `AuthService.updateUserName`
refreshes the stored profile's UserName in session storage and its signal, so the shell updates live.
NB: `[AllowAnonymous]` sits on the `Login` action, not the controller — a class-level attribute would
have exempted this endpoint from auth too.

The same page has a **Change Password** card. `POST /api/auth/change-password`
(`AuthController.ChangePassword`, authenticated) takes the UserId **from the JWT** and, in order:
verifies `SHA256(currentPassword)` equals the stored `PasswordHash`; enforces the complexity policy
(`Infrastructure/PasswordPolicy` — length ≥ 8 **and** ≥ 3 of the 4 classes upper/lower/digit/symbol);
requires new == confirm. Only then does `AuthRepository.UpdatePasswordAsync` set
`PasswordHash = SHA256(new)` and stamp `PasswordUpdatedTime = SYSUTCDATETIME()` (success is a bodiless
**204**). Each failed check returns a **400** with a bilingual message the UI surfaces; the complexity
rule is mirrored client-side in `@core/utils/password.util` (`meetsPasswordComplexity`, same message
constant) for inline validation, but the backend re-checks everything. **No password or hash ever
crosses the wire** — the request carries only the three plaintext fields, the response carries none.
`ChangePasswordRequest` has no UserId, so a caller cannot target another account.

## Sidebar nav

Groups per `spec/ui-sample-list.png`: 首頁 Home, 課程 Course, 說明會 Seminar, 活動 Promotion,
線上報名 Forms, 網站資訊 WebInfo, 考試中心 TestingCenter, 系統管理 Admin. Wired up today:
**Home** (上稿作業 only), **Course** (課程 / 合作廠商 / 課程群組), **Admin**
(使用者 / 角色 / 發布狀態). The rest stay out of the nav so no dead links ship. Nav entries live in
`src/CMS.NG/src/app/app.ts` / `app.html`.

`AppRole`, `AppUser`, `FeaturedPromoItem` are fully tested on both sides and verified end-to-end
against the live DB.

---

## AppRole — 系統管理 Admin ▸ 角色 AppRole

Schema `auth.sql`. List (query filter), view, add, edit, delete. Dual-key shape — see
`docs/schema-notes.md`. `RoleId` is the immutable natural key `AppUserRole` references (edit form
disables it). Users attach via the `AppUserRole` n-n (delete-then-reinsert).

| Method | Route |
|--------|-------|
| GET | `/api/approles` |
| POST | `/api/approles/query` |
| GET | `/api/approles/{pkid}` |
| POST | `/api/approles` (409 on duplicate RoleId) |
| PUT | `/api/approles` (pkid in body) |
| DELETE | `/api/approles/{pkid}` |
| GET | `/api/lookups/appusers` |

## AppUser — 系統管理 Admin ▸ 使用者 AppUser

Schema `auth.sql`. List (keyword, IsActive tri-state, assigned-role dropdown), view, add, edit,
delete. Same dual-key shape (`UserId` immutable, disabled in edit). Roles via `AppUserRole` n-n.

| Method | Route |
|--------|-------|
| GET | `/api/appusers` |
| POST | `/api/appusers/query` |
| GET | `/api/appusers/{pkid}` |
| POST | `/api/appusers` (409 on duplicate UserId) |
| PUT | `/api/appusers` (pkid in body) |
| DELETE | `/api/appusers/{pkid}` |
| POST | `/api/appusers/{pkid}/reset-password` |

**PasswordHash is backend-only** — never in `AppUserRequest` or any Angular model. On create it's
seeded from `SysConfig` (`configKey='appConfig'` → JSON `defaultPassword`), SHA-256 hashed +
Base64-encoded (`Infrastructure/PasswordHasher`); `PasswordUpdatedTime` uses `SYSUTCDATETIME()`.
`PUT` never touches the hash — the dedicated reset-password endpoint is its only other mutator.

## Course — 課程 Course ▸ 課程 Course

Schema `course.sql`. The frontend **reference feature**. List (query filter + inline cell editing),
view (with QR code), add, edit, delete. FK nav: Partner / CourseGroup (nullable) / PublishStatus.
n-n: Certification, JobCategory (delete-then-reinsert). Standard routes under `/api/courses`;
FK pickers via `GET /api/lookups/{partners|course-groups|publish-statuses|certifications|job-categories}`.

- **Inline cell editing** (list page): double-click a cell to edit, blur persists via `PUT`. The
  three FK/PK columns (主代碼 / 原廠 / 課程群組) stay read-only. Each save **re-reads the full record
  first** (`getByPkid`) then overlays the edited field — the list query omits the n-n pkid lists and
  `PUT` replaces them delete-then-reinsert, so saving a bare list row would wipe assignments.
  Validation blocks empty required text, negative numbers, invalid dates, and 上架日期 > 下架日期;
  a failed save reverts the cell.
- **Detail QR code** (`@shared/qr-code`, backed by `QrCodeService` + the `qrcode` npm dep): encodes
  `https://www.uuu.com.tw/Course/Show/{pkid}/{CourseId}`, titled by CourseId, with a PNG download.
- `qrcode` is allow-listed in `angular.json` `allowedCommonJsDependencies`.

## FeaturedPromoItem — 首頁 Home ▸ 上稿作業 FeaturedPromoItem

Schema `promotion.sql`. A **custom** calendar-grid CRUD (not the list/detail/form shape):
training-centre tabs × a Monday–Sunday week navigator × three slots per day. Spec lives in
`spec/custom/FeaturedPromoItem/`.

| Method | Route |
|--------|-------|
| GET | `/api/featuredpromoitems` |
| POST | `/api/featuredpromoitems/query` (filter: `TrainingCenterPkid`, `WeekStart`) |
| GET | `/api/featuredpromoitems/{pkid}` |
| POST | `/api/featuredpromoitems` (409 on the `(ScheduleOn, TrainingCenter, Slot)` UNIQUE trio) |
| PUT | `/api/featuredpromoitems` (pkid in body; same 409 guard) |
| DELETE | `/api/featuredpromoitems/{pkid}` |
| POST | `/api/featuredpromoitems/{pkid}/move?direction=up\|down` (slot ±1) |
| GET | `/api/lookups/training-centers` (grid tabs) |
| GET | `/api/lookups/promotions` (`PromotionLookup`: pkid + PromoCode + Topic + Description) |

- `WeekStart` = the **Monday**; the repo filters `ScheduleOn` over Monday→Sunday. The frontend snaps
  any date to its Monday via `mondayOf` (`date.util`).
- **Slot move** swaps atomically through staging slot `0` (the UNIQUE index rejects the moment two
  rows both claim the target slot). Business slots are `1..3`.
- **PromoCode picker** resolves `Promotion_pkid` and pre-fills Topic/Description — only on a *user*
  change, so existing Edit values survive.
- **Copy/Paste** is frontend-only in-memory state; empty slots show a `Paste` link that seeds a New
  form.
- The reusable inline `featured-promo-item-form` backs Edit / New / Paste; the list owns the
  non-editable ScheduleOn / TrainingCenter / Slot and passes them via `seed`.

## Supporting CRUD

`Partner`, `CourseGroup`, `PublishStatus` — standard CRUD (list/detail/form + `/api/{plural}`),
mainly feeding the Course form's lookups.

## Row audit trail

Every CRUD repository writes a `RowAudit` row (schema `admin.sql`) on each successful Create / Update /
Delete via `Infrastructure/RowAuditWriter` (`IRowAuditWriter`, injected into each repo). One row per
change: `TableName` (the real table, e.g. `Course`), `UserName` (from the JWT `UserName` claim, else
`system`), `PrimaryKeyValues` (the row's pkid), `ActionType`, and `ActionDesc` — the row's **first
string column** for Insert/Delete, or the **comma-separated changed-column list** for Update (no row
when nothing changed).

- Each repo loads a scalar **snapshot** of the row (a nested `{Entity}Audit` type, table columns only —
  no nav objects, counts, or n-n lists) so the changed-column list is exact. Update loads the *before*
  snapshot first (it doubles as the existence check), Delete loads it before deleting.
- The audit insert runs on the **same connection + transaction** as the change (the `Log*Async` overloads
  take `IDbConnection`/`IDbTransaction`), so a rolled-back or not-found change leaves **no** audit row.
  Repos that were single-statement (`Partner`, `CourseGroup`, `PublishStatus`, `FeaturedPromoItem`) now
  wrap their writes in a transaction for this.
- Wired into all seven CRUD repos: `AppRole`, `AppUser`, `Partner`, `CourseGroup`, `PublishStatus`,
  `Course`, `FeaturedPromoItem`. The specialized mutators `AppUser.ResetPasswordAsync` and
  `FeaturedPromoItem.MoveSlotAsync` are **not** audited (they are outside the Create/Update/Delete triad).
- Tested end-to-end in `CourseGroupRepositoryAuditTests` (live DB, self-cleaning): Insert/Update/Delete
  each write the right row, and a failed change writes none.

### Viewing a record's history

`GET /api/rowaudit?tableName={Table}&pkid={pkid}` (`RowAuditController` / `RowAuditRepository`) returns
that one record's audit rows — `DateTime`, `UserName`, `ActionType`, `ActionDesc` — newest change first
(`ORDER BY [DateTime] DESC, pkid DESC`). It matches on `PrimaryKeyValues`, which stores the pkid as a
string, so the repo passes `pkid.ToString()`. Missing `tableName` → **400**. `RowAuditEntry` is the slim
read projection (no TableName/PrimaryKeyValues — the caller already knows them). Covered by
`RowAuditControllerTests` (pass-through + newest-first order + validation) and `RowAuditRepositoryTests`
(live DB, self-cleaning: filters by table + pkid, proves the SQL ordering).

Frontend: a reusable standalone **`RowAuditBadge`** (`@shared/row-audit-badge`, `RowAuditService`) with
`tableName` + `pkid` inputs. It renders a bilingual **異動紀錄 History** badge in the page toolbar showing
the latest change inline (`{ActionType} by {UserName} · {date}`), or a neutral "no history" state; the
badge fires no fetch until it has a pkid (so Add forms and unsaved records stay quiet). Clicking opens a
`p-dialog` listing the full trail. It sits at the start of the `.page-header__actions` toolbar on every
detail and form page (AppRole, PublishStatus, Partner, CourseGroup, AppUser, Course — both detail and
form) and on the FeaturedPromoItem inline form (edit only, guarded by `@if (seed.pkid)`). Embedding an
HTTP-using child means those pages' component specs now provide `provideHttpClient()` +
`provideHttpClientTesting()`.

## Centralized exception handling (end-to-end)

**Backend** — `Infrastructure/ExceptionHandlingMiddleware` is registered **first** in the pipeline
(`app.UseMiddleware<>` before Swagger/CORS/auth in `Program.cs`), so it wraps every controller and
repository. Any *unhandled* exception is logged in full server-side (`ILogger.LogError` with the
exception + method/path) and returned to the client as ONE consistent `500` JSON body
`{ "message": "An unexpected error occurred." }` (`ExceptionHandlingMiddleware.GenericMessage`) —
never the stack trace, SQL text, or connection string. It only reacts to *thrown* exceptions:
meaningful non-thrown responses (**401** unauthenticated, **403** forbidden, **400**/validation,
404, 409) flow straight through unchanged. If the response has already started it re-throws rather
than corrupt a partial body. Covered by `ExceptionHandlingTests` (real HTTP pipeline: a throwing repo
→ generic 500 with no leak; 401/400 unchanged) and `ExceptionHandlingMiddlewareUnitTests` (403 and
other deliberate statuses pass through untouched; a thrown exception is logged at Error level while
the client sees only the generic 500).

**Frontend** — `core/interceptors/error.interceptor.ts` (`serverErrorInterceptor`, registered after
the auth interceptors in `app.config.ts`) shows a friendly PrimeNG toast for any **5xx**, using the
safe `message` from the response body (fallback `"An unexpected error occurred."`), then re-throws so
components still run their own cleanup. Non-5xx errors pass through untouched — `authErrorInterceptor`
still clears the session and redirects to `/login` on 401, and forms still surface their own
validation messages. Covered by `error.interceptor.spec.ts` (500 → toast + still errors + session
survives; 5xx with no body → fallback; 401 → redirect, no toast; 400 → passes through, no toast).

## Not yet built

The rest of `admin.sql`, `course.sql`, and `promotion.sql` — Seminar, Certification, Promotion, and
the Forms / WebInfo / TestingCenter nav groups.
