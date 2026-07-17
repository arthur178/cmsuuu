# CMS

Full-stack CMS scaffolded from the SQL Server schema in `../database/`, following
`../spec/code-gen.convention.md`.

| Project | Stack | Port |
|---------|-------|------|
| `CMS.API` | .NET 9 Web API, Dapper (no EF), Swagger | 5000 |
| `CMS.API.Tests` | xUnit + Moq | — |
| `CMS.NG` | Angular 20 standalone, PrimeNG | 4200 |

## Run

```bash
# API — Swagger UI at http://localhost:5000/swagger
cd CMS.API && dotnet run

# Frontend — http://localhost:4200
cd CMS.NG && npm start
```

The frontend calls the API directly (no dev-server proxy); the base URL lives in
`CMS.NG/src/environments/environment*.ts` and is imported via the `@env` path alias.

## Test

```bash
dotnet test                 # xUnit — AppRole endpoints
cd CMS.NG && npm test       # Karma + Jasmine — AppRole components + services
```

## Feature: AppRole (系統管理 Admin ▸ 角色 AppRole)

| Method | Route | Description |
|--------|-------|-------------|
| GET | `/api/approles` | All roles |
| POST | `/api/approles/query` | Filtered search (keyword, permission-level range) |
| GET | `/api/approles/{pkid}` | Single role + assigned users |
| POST | `/api/approles` | Create (409 on duplicate RoleId) |
| PUT | `/api/approles` | Update — pkid in body, no route param |
| DELETE | `/api/approles/{pkid}` | Delete role + its AppUserRole rows |
| GET | `/api/lookups/appusers` | Slim AppUser options |

Pages: list (`/app-roles`), view (`/app-roles/:pkid`), add (`/app-roles/new`),
edit (`/app-roles/:pkid/edit`).

### Schema notes

`AppRole` carries both an `int IDENTITY pkid` and a clustered primary key on
`RoleId nvarchar(200)`. Records are addressed by `pkid` (int routes, pkid in the PUT
body) because `RoleId` is the natural key that `AppUserRole` references — so it is
**immutable after creation** and the edit form disables that field.

Users are attached through the `AppUserRole` n-n junction using the convention's
delete-then-reinsert write pattern.
