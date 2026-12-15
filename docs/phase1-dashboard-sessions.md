# Phase 1 session policy and engineering dashboard

## Session policy

Better Auth remains the identity/session authority. New sessions expire after twelve hours, replacing the previous twenty-four-hour setting. Existing cookies remain readable, while the server enforces the twelve-hour cap from each session's original created_at timestamp.

The existing auth_sessions.updated_at column records accepted user activity. No new tables or migration are required. Reads never touch this column. The authenticated, origin-protected POST /api/v1/me/session/activity uses server time and updates at most once per thirty seconds. SQL predicates prevent expired sessions from being revived by concurrent requests. GET /api/v1/me/session returns server time and the effective minimum of idle, absolute and provider expiry without extending access.

The browser sends activity after trusted keyboard, pointer, touch or wheel interactions on visible protected pages. Background status requests and visibility checks do not renew the session. An explicit Stay signed in action renews the idle deadline within the absolute cap. An authenticated client can intentionally send activity requests, so the server also enforces the twelve-hour bound independently.

The monitor warns two minutes before effective expiry. BroadcastChannel shares activity/logout notifications, with a token-free storage event as the logout fallback. Each tab independently validates its session when it becomes visible and during background checks. Logout revokes the current Better Auth session and redirects other tabs using that session. MFA endpoints also check the same policy.

Engineering project/asset form drafts use an allowlist of engineering fields in tab-scoped sessionStorage, keyed by account and route, with a thirty-minute TTL. Passwords and session tokens are excluded. Restoration is explicit and never overwrites server records automatically. Successful form submission and explicit logout remove the draft. Existing onboarding drafts continue using PostgreSQL.

## Dashboard

The authenticated shell supplies a collapsible sidebar, keyboard-accessible mobile drawer, user menu and authorised workspace switcher. Personal workspaces omit company administration. Company actions follow server-provided permissions. Future engineering destinations are visibly disabled.

Overview counts and recent records come from paginating the existing workspace-scoped Projects and Assets APIs. Every API page passes authentication, membership, RBAC and PostgreSQL RLS checks. Dashboard reads create no records. Counts include all pages, while the recent lists display the four most recently updated records. The hydrate inference engine and billing behaviour are unchanged.

## Verification

Automated integration tests exercise idle and absolute expiry, warning deadlines, non-renewing reads, write throttling and concurrent touches. Browser QA uses disposable PostgreSQL and synthetic records. Deadline manipulation is performed only by the disposable fixture's stdin commands; normal runtime configuration always uses thirty minutes idle and twelve hours absolute.
