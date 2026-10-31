# FAIP — Build Roadmap

Prototype scope per the project brief (frontend-first, mock services, no real auth/billing/inference).

## Phase 1 — Design system + public landing page

- [x] Design tokens in src/styles.css (navy #071827, slate #142B3D, teal #00A6A6, IBM Plex Sans)
- [ ] Cinematic landing page at / with hero video, all 8 sections, footer
- [ ] Hero video asset (underwater pipeline) + reduced-motion poster fallback
- [ ] Landing navigation (Platform, Capabilities, How It Works, Solutions, Pricing, Sign In, Get Started)

## Phase 2 — Auth, onboarding, subscription selection

- [ ] /login, /signup (role choice: Individual Engineer, Researcher, Organisation)
- [ ] /onboarding (6 steps: personal info, role, usage, workspace, plan, welcome)
- [ ] /register-company (company + admin + team size + plan)
- [ ] Mock auth state (localStorage, clearly non-production)
- [ ] Plans: Free / Professional Team / Enterprise with illustrative pricing, monthly/annual toggle, seat selector (min 2)

## Phase 3 — Engineering dashboard + pipeline assets

- [ ] /app shell with sidebar (Overview, Assets, New Assessment, History, Comparison, Analytics, Reports, Team, Subscription, Settings)
- [ ] Overview: KPIs, recent assessments, risk summary, activity, quick assessment
- [ ] Pipeline asset list / detail / create screens (fictional demo data)

## Phase 4 — Assessment workflow, results, charts, reports

- [ ] New assessment form: grouped inputs (operating conditions, pipeline, fluids, environment, scenario), validation, tooltips
- [ ] Assessment results: risk classification, model score (labelled demonstration), charts, report generation, save
- [ ] Scenario comparison (A/B/C shutdown scenarios, comparative charts)
- [ ] Assessment history with filters

## Phase 5 — Company workspace + refinement

- [ ] /app/team: members, invitations, roles (Admin, Engineer, Viewer), seats
- [ ] /app/subscription: plan, seats, billing overview (illustrative)
- [ ] /app/settings, company profile
- [ ] Responsive checks, loading/empty states, final polish
