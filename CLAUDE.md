# CMS

Full-stack CMS generated from an existing SQL Server schema. The database is the **source of truth** —
not generated from code, and there are no migrations. Stack: **.NET 9** Web API (Dapper, no EF) +
**Angular 20** standalone + **PrimeNG v20**.

## Layout

| Path | What |
|------|------|
| `database/*.sql` | Schema (source of truth): `auth.sql`, `admin.sql`, `course.sql`, `promotion.sql` |
| `src/CMS.API` | Web API — port 5000, Swagger at `/swagger` |
| `src/CMS.API.Tests` | xUnit + Moq |
| `src/CMS.NG` | Angular + PrimeNG — port 4200 |
| `spec/` | `code-gen.convention.md`, per-table `*.spec.md` (`sample1`/`sample2` are worked examples), `custom/`, `ui-sample-*.png` |
| `docs/` | Reference docs (below) |

## Commands

```bash
cd src/CMS.API && dotnet run   # API      → http://localhost:5000/swagger
cd src/CMS.NG  && npm start    # Frontend → http://localhost:4200
cd src         && dotnet test  # xUnit
cd src/CMS.NG  && npm test     # Karma + Jasmine
```

## Non-negotiables

- **DB is source of truth** — never generate schema from code; no EF, no migrations.
- **Don't bump version pins** — .NET 9 and PrimeNG v20 are pinned. See `docs/environment.md`.
- **Not a git repo yet** — `git init` before any first commit or `gh` flow (`.gitignore` already exists).
- **Real DB data** — local SQL Express holds working data; clean up any test rows you create.
- **Web browsing** — use the `/browse` skill; never the `mcp__claude-in-chrome__*` tools.

## Reference docs — read when relevant (not auto-loaded)

| File | Read before… |
|------|--------------|
| `docs/conventions.md` | adding or editing any feature — backend + frontend file/route/UI/test patterns |
| `docs/implemented-features.md` | touching an existing feature — routes, per-feature gotchas, what's built vs. not |
| `docs/schema-notes.md` | working with `auth.sql`, or assuming any table's PK shape |
| `docs/auth.md` | touching login / JWT / password hashing |
| `docs/environment.md` | version pins, git setup, DB connection string, gstack skills |
| `spec/code-gen.convention.md` | the source spec the conventions derive from |
