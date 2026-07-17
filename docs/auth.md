# Auth

`POST /api/auth/login` accepts `{ userId, password }`. For an active `AppUser` whose
`SHA256(password)` (Base64, via `PasswordHasher`) matches its `PasswordHash`, it returns
`{ userId, userName, accessToken }`. Any failed check → a generic `401 "invalid credentials"` (never
reveals which check failed).

The JWT is HS256-signed with the `symmetricSecurityKey` read at runtime from `SysConfig.appConfig`,
carries `UserId` + `UserName` + one role claim per `AppUserRole`, and expires 24h after issue.

See `AuthController` / `AuthRepository` / `JwtTokenService`. `PasswordHash` never leaves the backend.

For the `auth.sql` table PK shapes, see [`schema-notes.md`](schema-notes.md).
