# Conventions

Derived from `spec/code-gen.convention.md`. Reference implementations to copy when adding a table:
**backend** → `AppRole`; **frontend** → the `courses` / `app-roles` features.

## Backend (`src/CMS.API`)

Per table: `{Table}.cs` (response model — nav objects for FKs, subquery counts for n-n),
`{Table}Request.cs` (write DTO — FK pkids only, n-n as `List<int>`), `{Table}Query.cs` (search DTO).
Plus a repository interface + Dapper impl (no EF; multi-map for nav objects), a controller, and DI
registration in `Program.cs`.

- Routes: `/api/{tablePlural}` — `GET /` (all), `POST /query` (filtered search), `GET /{id}`,
  `POST /` (create), `PUT /` (update — pkid comes **from the body, not a route param**),
  `DELETE /{id}`.
- Duplicate natural keys return **409** (e.g. AppRole `RoleId`, FeaturedPromoItem `(ScheduleOn,
  TrainingCenter, Slot)` unique trio).
- n-n writes: **delete-then-reinsert**.
- `nchar` columns: always `RTRIM()` in SQL.
- `DateOnly`/`TimeOnly`: Dapper type handlers already registered in `Program.cs`.
- String PKs: route `{id}` (no `:int`); service uses `encodeURIComponent`.
- Lookups: `GET /api/lookups/{plural}` returns slim `{ pkid, label }` (or a richer DTO) for FK
  pickers.

## Frontend (`src/CMS.NG`)

Standalone components + signals. Per feature: `features/{table-plural}/{table}-list|-detail|-form/`.

- **List**: sortable/paginated `p-table` + `p-drawer` filter panel. Persist state in session storage
  under `{table}-list-filters|-sort|-page`.
- **Forms**: Reactive Forms; `forkJoin` for parallel lookup calls on init. Pin the action toolbar
  (the `.page-header` holding Save/Cancel) with `position: sticky; top: 0` and a z-index above the
  fields, so it stays reachable as the body scrolls — the window is the scroll container and the bar
  sits inside the content column, so it never covers the sidebar. `CourseForm` is the reference.
- `p-select` / `p-multiselect`: always `appendTo="body"`; add `[virtualScroll]` once options exceed
  ~100.
- **Dates** cross the wire as bare `yyyy-MM-dd` (a SQL `date`, no timezone). Convert with
  `@core/utils/date.util` (`toIso` / `parseIso` / `mondayOf`) using LOCAL components — never
  `toISOString()` (it shifts the day back for a UTC+8 user).
- The app calls the API **directly — no dev-server proxy**; the base URL lives in
  `src/CMS.NG/src/environments/environment*.ts`.
- Path aliases (`tsconfig.json`): `@env`, `@core/*`, `@features/*`, `@shared/*`.

## Tests

Both sides ship tests. Backend: xUnit + Moq controller tests (mock the repo; assert status codes /
payloads). Frontend: Karma + Jasmine — service specs (`HttpTestingController` for URL/verb), plus
list / detail / form component specs with a mocked service.
