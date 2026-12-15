# FAIP Frontend Routes & Navigation Specification

## Public Landing & Marketing

- `/`: Cinematic landing page (Hero, Challenge, Overview, Capabilities, Workflow, Target Audiences, Preview, Plans, CTA).
- `/platform`: Detailed platform architecture and engineering capabilities.
- `/solutions`: Industry-specific flow assurance workflows (Deepwater, Gas Gathering, Operators, Consultancies).
- `/pricing`: Commercial tiers, seat calculator, feature comparison table.

## Authentication & Onboarding

- `/login`: Technical sign-in with email/password and demonstration account access.
- `/signup`: Role selection (`individual-engineer`, `researcher`, `organisation`) and initial credential setup.
- `/onboarding`: 6-step wizard: Personal Info, Role Confirmation, Usage Focus, Workspace Setup, Plan Selection, Welcome.
- `/register-company`: Multi-step organization onboarding with seat allocation and corporate administrator provisioning.

## Engineering Workspace (`/app/*`)

- `/app`: Executive overview, KPI indicators, risk distributions, recent activity, and quick assessment launcher.
- `/app/assets`: Pipeline asset catalog, technical specifications (geometry, insulation, seabed conditions, hydrate margins).
- `/app/assessments/new`: Structured assessment input wizard (operating conditions, fluid properties, shut-in scenarios, inhibitor dosage).
- `/app/assessments`: Assessment log, risk classifications, audit history, and detail views.
- `/app/scenarios`: Side-by-side comparative analysis of shutdown cool-down profiles and restart envelopes.
- `/app/reports`: Engineering summary generation, exportable technical reports, compliance notes.
- `/app/subscription`: Workspace subscription management, plan details, seat adjustments, billing history.
- `/app/settings`: User profile, engineering unit preferences (metric/oilfield), notifications.

## Organisation Administration (`/app/organisation/*`)

- `/app/organisation`: Company profile, team overview, license allocations.
- `/app/organisation/members`: Team roster, member invitation modal, seat assignments, role permissions.

## Platform Administration (`/admin/*`)

- `/admin`: Platform telemetry, global tenant health, inference service status.
- `/admin/users`: Global user directory and status management.
- `/admin/organisations`: Enterprise tenant management and license provisioning.
- `/admin/subscriptions`: Global billing oversight and plan tiers.
- `/admin/usage`: System-wide compute metrics and prediction telemetry.

## Implemented Phase 5 routes

`/app` lists workspaces; `/app/organisations/new` creates one. `/app/workspaces/$organisationId` displays the server-validated selected workspace, with `/settings` and `/team` children. `/accept-invitation?organisationId=<uuid>#token=<secret>` requires the intended verified identity. Switching clears private query state. Planned engineering/dashboard routes elsewhere in this document remain outside Phase 5 persistence. See [onboarding](organisations.md).

## Implemented Phase 6 control room

`/admin` is separately protected for explicit platform operators. Child paths: users, organisations, audit, health, subscriptions, usage, model-operations, settings. Reporting uses the current session and fixed internal API; unavailable commercial/prediction data stays unavailable. No ordinary workspace admin link or privileged mutation is added. See [security and definitions](phase6-completion.md).
