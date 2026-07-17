# Environment & constraints

## Version pins

- `src/global.json` pins the **.NET 9 SDK** (SDK 10 is also installed on this machine — the pin keeps
  builds on 9).
- **PrimeNG** is pinned to the **v20** line. v21+ needs Angular 21 and won't resolve against Angular 20.

Do not bump either without an explicit upgrade task.

## Git

Not a git repository yet — no `.git` or remote. A root `.gitignore` **does** exist (covers
`[Bb]in/`/`[Oo]bj/`, `node_modules/`, `dist/`, `.gstack/`, `.claude/worktrees/`, etc.); `CMS.NG` also
has its own Angular `.gitignore` for that subtree only.

Never commit build output: `src/CMS.API/bin`, `src/CMS.API/obj`, `src/CMS.NG/dist`,
`src/CMS.NG/node_modules`. Before any first commit or `gh` flow, run `git init` at the repo root (the
`.gitignore` is already in place).

## Database

Local SQL Express, already populated with **real working data** (e.g. the `Admin` / `User` roles).
Clean up any rows you create while testing.

```
Server=.\SQLEXPRESS;Database=CMS;Trusted_Connection=True;TrustServerCertificate=True;Encrypt=False
```

## gstack

[gstack](https://github.com/garrytan/gstack) is installed at `~/.claude/skills/gstack`; its skills are
listed in the session's skill reminders (`/office-hours`, `/plan-*-review`, `/autoplan`, `/review`,
`/ship`, `/qa`, `/investigate`, `/design-*`, etc. — invoke by name).

- **Web browsing:** use the `/browse` skill for **all** web browsing. **Never** use the
  `mcp__claude-in-chrome__*` tools.
