# Schema notes

The database (`database/*.sql`) is the source of truth. A few PK shapes are non-obvious.

## Dual-key auth tables (`auth.sql`)

The three `auth.sql` tables carry **both** an unused `int IDENTITY pkid` **and** a clustered primary
key on their natural key:

| Table | Natural PK |
|-------|-----------|
| `AppRole` | `RoleId nvarchar(200)` |
| `AppUser` | `UserId` |
| `AppUserRole` | `UserId, RoleId` |

Records are addressed by `pkid`. The natural key is **immutable after creation** — it's what other
tables reference, so renaming it orphans those rows; the edit forms disable that field.

## Do not generalise the dual key

Every business table (`Course`, `Promotion`, `Seminar`, `Certification`, …) has its primary key on
`pkid`, as you'd expect. The other odd ones out:

- **n-n junctions** — composite PK of the two FK pkids, no identity column.
- `SysConfig` — PK `configKey`.
- `CourseRecomm` — PK `CourseId, RecommCourseId` (references courses by the `CourseId` varchar, with
  no FK — deleting a course can orphan its rows).
