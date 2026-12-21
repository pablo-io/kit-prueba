# Review instructions

Failure in this repo means someone sees another user's session, or gets logged out
in the middle of their work. That's always Important.

- A claim about behavior needs a file and a line as evidence.
- If a bug is part of a pattern, say so, so every case gets fixed.
- When `src/session.ts` changes, check that `refresh` keeps `userId`, issues new tokens and fails once the refresh token has expired.
- When a route is added to `src/api.ts`, check that it goes through `authenticate` and returns 401 with a missing, unknown or expired token.
- An expired access token must never be accepted or renewed. A used refresh token must stop working.
- Skip lockfiles, generated code, and anything CI already checks.
- Style and naming are a Nit. Report five of those at most.
