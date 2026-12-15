# FAIP product experience inspection

## Scope and evidence

Existing application inspected through agent-browser at 1440 x 1000. Real registration, local email-code verification and normal login were used. The existing npm run dev:demo fixture creates an isolated temporary PostgreSQL cluster and mail catcher; no persistent database was used. Internal model-demo mode was not enabled. All records created during inspection are synthetic. Source code was not intentionally edited; no fixes, commits, pushes or deployments were performed.

## Journey outcome

Registration > email code > login > professional profile > workspace choice > workspace creation > overview error > Projects > create project > Add asset > create asset > Operating scenarios > draft inputs > save > Assessments > reselect project/asset/scenario > complete all 18 values and provenance > prepare snapshot > history > Reports. The journey reaches a review-only snapshot awaiting scientific authorization. It does not reach a prediction.

## Primary blockers

Both fresh and returning personal/company overviews fail. All 18 model input units/definitions and scientific ranges are unresolved. Complete numeric input does not unlock model execution. A review snapshot can be prepared after every value and provenance note is supplied. Prediction results and prediction reports are unavailable. Internal model demonstration is not exposed in the inspected UI/configuration; no successful demo or results screen was fabricated.

## Product friction

Returning users must choose a workspace even when only one exists. Scenario workflow is nested inside an asset, followed by a separate Assessments page requiring the same records to be selected again. Source notes are marked optional in entry but mandatory for snapshot preparation. Create from this scenario means duplicate draft. My profile and account security use standalone screens; profile has no visible workspace return link in the captured action tree. Plan & Usage leads to Plan & seats and test billing. Personal workspace screens use organisation/team terminology and expose seat controls.

## Onboarding and empty states

No duplicate person-account selection was observed: /register-company redirects to common signup and the personal/company choice appears at workspace setup. Professional profile precedes this choice. Company setup adds country/industry/size. The company asset empty state usefully links to Projects. Reports empty states describe the prerequisite but show only Refresh rather than a direct preparation action. Both overview error screens prevent useful first-time dashboard guidance.

## Commercial, trust and access

Public /plans redirects to login; signed-in comparison has no configured paid prices, while billing shows unapproved sandbox fixtures. Live checkout is disabled and sandbox configuration/MFA is unavailable. Privacy Policy is pending approval despite required signup consent. Admin is inaccessible without an explicit operator grant and recent MFA; this denial was retained. Team invitation form was inspected without sending messages. MFA setup, destructive membership actions and payment mutation were not exercised.

## Recording and limitations

journey.webm is a continuous browser recording of the actual inspection: VP8, 1440 x 1000, 5 fps, 455.4 seconds. It includes navigation, input and pauses, not a narrated polished demo. Cookie clearing between normal sign-ins simulates returning sessions. Screenshots are full-page PNGs; long images are split across PDF pages without omitting pixels. Some newly opened pages were captured while client reads were still settling; these are evidence of the captured state, not proof of a permanent loading failure. Links/forms not explicitly tested are marked offered or unverified.

## How to read the inventory

Each screen section contains its actual resulting URL, role, purpose/outcome, and available action inventory from its accessibility snapshot. Buttons without an explicit tested outcome in the description were only observed, not certified working. Shared sidebar links navigate to the named workspace route; field edits remain on the current screen until submitted. Raw snapshots preserve exact link destinations and disabled states. Protected/unavailable screens are included as blockers rather than substituted with mock success screens.

## Shared navigation

Shared navigation: Overview -> /app/workspaces/{id}; Projects -> /projects; Pipeline assets -> /assets; Assessments -> /assessments; 3D Asset Explorer -> /explorer; Reports & Exports -> /reports; Team -> /team (company); Organisation settings -> /settings (company). Suffix routes are relative to the current workspace. My profile -> /app/profile; Plan & Usage -> workspace /billing; Settings -> /security; Workspaces -> /app; FAIP home -> /. Collapse sidebar changes the shell in place. Active workspace selector switches workspace. Raw per-screen snapshots include the actual absolute hrefs.

## 01 - Public landing

Role: Anonymous

URL: http://127.0.0.1:49572/

Marketing and entry to registration/login. Create account opens /signup; sign in opens /login. Section links navigate within the landing page. Entry CTA tested successfully; gallery controls not exhaustively tested.

Actions: link: Skip to content; link: The systems; link: The workflow; link: The workspace; link: Sign in; link: Create account; link: Create your account; link: Sign in; link: Explore the systems; button: Play background video; button: Open Subsea inspection; button: Open Offshore infrastructure; button: Open Subsea equipment; button: Open Pipeline construction; button: Open Remote operations; button: Open Hydrate context; link: Create your own workspace; link: Start your workspace; link: Already have an account? Sign in; link: The systems; link: The workflow; link: Workspace; link: Sign in; link: Create account; link: Back to surface ↑

## 53 - Public pricing access blocker

Role: Anonymous

URL: http://127.0.0.1:49572/login

Opening /plans while signed out redirected to /login. No public pricing comparison is accessible through this route. Authenticated plan comparison is captured separately.

Actions: textbox: Email address; link: Forgot password?; textbox: Password; button: Show password; button: Sign In; link: Need a verification code?; link: Create an account; button: Pause background video

## 26 - Plan comparison

Role: Signed-in individual

URL: http://127.0.0.1:49572/plans

Free, Professional Team and Enterprise comparison loads. No purchase actions; Your workspaces returns to /app. Paid prices are not configured here; plan selection cannot unlock predictions.

Actions: link: Your workspaces

## 02 - Registration

Role: Anonymous

URL: http://127.0.0.1:49572/signup

Name, email, password, confirmation and privacy consent. Register created the disposable account and opened email verification. Privacy consent is required although the linked policy is pending approval.

Actions: textbox: Full name; textbox: Email address; textbox: Password; button: Show password; textbox: Confirm password; button: Show confirm password; checkbox: I agree to the Privacy Policy.; link: Privacy Policy; button: Register; link: Sign in; button: Play background video

## 03 - Email verification

Role: Unverified account

URL: http://127.0.0.1:49572/verify-email

Enter code, verify, resend after cooldown, return to registration or sign in. Correct code from the fixture email catcher verified the account and returned to /login. Resend was not tested.

Actions: textbox: Six-digit code; button: Verify email [disabled]; button: Resend code in 53s [disabled]; link: Return to registration; link: Sign in; button: Play background video

## 04 - Login

Role: Verified individual

URL: http://127.0.0.1:49572/login

Email/password sign-in succeeded and led to /onboarding for the fresh account. Recovery opens /forgot-password; verification and signup links provide alternate entry points.

Actions: textbox: Email address; link: Forgot password?; textbox: Password; button: Show password; button: Sign In; link: Need a verification code?; link: Create an account; button: Play background video

## 05 - Professional onboarding

Role: New individual

URL: http://127.0.0.1:49572/onboarding

Step 1 of 2 collects title, discipline, country and intended use. Continue saved the profile and displayed workspace choice at the same onboarding route. Save draft/sign out were not tested.

Actions: textbox: Full name; textbox: Professional title; combobox: Engineering discipline; textbox: Country; combobox: Intended use; button: Save draft; button: Continue to workspace; button: Sign out; button: Play background video

## 06 - Workspace selection

Role: New individual

URL: http://127.0.0.1:49572/onboarding

Step 2 offers personal, company or invitation-based joining. Personal choice opened a workspace-name form. Company choice tested separately. Join choice not exercised with a valid invitation.

Actions: button: Work independently Create an isolated workspace for your own projects.; button: Create a company workspace Set up your organisation and invite engineers later.; button: Join an existing company Use a private invitation sent to your verified email.; button: Sign out; button: Play background video

## 07 - Personal workspace creation

Role: New individual

URL: http://127.0.0.1:49572/onboarding

Workspace name is prefilled. Create workspace succeeded and opened the personal workspace overview. Workspace choices returns to the preceding choice.

Actions: button: Workspace choices; textbox: Workspace name; button: Create workspace; button: Sign out; button: Play background video

## 08 - First individual dashboard

Role: Personal owner

URL: http://127.0.0.1:49572/app/workspaces/286bf95f-3d7f-4fe8-904c-b6e4f1b0de4e

Workspace creation succeeded, but overview displays Engineering overview unavailable. Try again was exercised; overview remained unavailable. Sidebar destinations remained usable.

Actions: button: Try again

## 45 - Returning individual entry

Role: Returning individual owner

URL: http://127.0.0.1:49572/app

Normal login after clearing cookies lands on /app and lists the existing personal workspace. Professional onboarding does not repeat. Existing engineering records remain available.

Actions: link: Create organisation; link: Review Individual's workspace Owner Personal workspace Workspace

## 46 - Returning individual dashboard

Role: Returning individual owner

URL: http://127.0.0.1:49572/app/workspaces/286bf95f-3d7f-4fe8-904c-b6e4f1b0de4e

Personal overview still unavailable on returning visit, despite saved project, asset and scenario. Sidebar routes continue to load.

Actions: button: Try again

## 09 - Projects empty state

Role: Personal owner

URL: http://127.0.0.1:49572/app/workspaces/286bf95f-3d7f-4fe8-904c-b6e4f1b0de4e/projects

No projects yet. New project opens the project form. Empty state is factual for this newly created workspace.

Actions: button: New project

## 10 - Project creation

Role: Personal owner

URL: http://127.0.0.1:49572/app/workspaces/286bf95f-3d7f-4fe8-904c-b6e4f1b0de4e/projects

Enter name, status and description. Create project succeeded and opened the saved project editor with revision 1. Back to list returns to Projects.

Actions: button: Back to list; textbox: Project name; combobox: Status; textbox: Description; button: Create project

## 11 - Saved project

Role: Personal owner

URL: http://127.0.0.1:49572/app/workspaces/286bf95f-3d7f-4fe8-904c-b6e4f1b0de4e/projects?id=bdb84e5b-42f2-4aa3-8b88-2901f867ffc4

Save project edits the record; Add asset opens asset creation with this project selected (tested). Copy ID and revision history are offered. Delete was not exercised. Project copy refers to organisation/team even in a personal workspace.

Actions: button: New project; button: Back to list; textbox: Project name; combobox: Status; textbox: Description; button: Save project; button: Copy full project ID; link: Add asset; button: Delete project

## 12 - Pipeline asset creation

Role: Personal owner

URL: http://127.0.0.1:49572/app/workspaces/286bf95f-3d7f-4fe8-904c-b6e4f1b0de4e/assets?create=true&projectId=bdb84e5b-42f2-4aa3-8b88-2901f867ffc4

Identification, material, geometry and design fields have explicit units. Create asset saved the synthetic review flowline successfully. Project is fixed when arriving through Add asset.

Actions: button: Back to list; link: Product Review Pipeline; combobox: Project [disabled]; textbox: Asset identifier; textbox: Asset name; combobox: Asset type; combobox: Status; textbox: Material specification; textbox: Insulation specification; textbox: Description; spinbutton: Length (m); spinbutton: Outer diameter (mm); spinbutton: Wall thickness (mm); spinbutton: Design pressure (bar gauge); spinbutton: Design temperature (°C); spinbutton: Water depth (m); button: Create asset

## 13 - Saved asset configuration

Role: Personal owner

URL: http://127.0.0.1:49572/app/workspaces/286bf95f-3d7f-4fe8-904c-b6e4f1b0de4e/assets?id=d237e90a-7e41-4e1c-bdc8-851cbdb58231&projectId=bdb84e5b-42f2-4aa3-8b88-2901f867ffc4

Saved revision 1 with supplied dimensions. Save asset, project reassignment, revision history and delete are offered. Operating scenarios opens this asset's draft workflow (tested). Creator/updater display raw user UUIDs here.

Actions: button: New asset; button: Back to list; link: Product Review Pipeline; link: Configuration; link: Operating scenarios; combobox: Project; textbox: Asset identifier; textbox: Asset name; combobox: Asset type; combobox: Status; textbox: Material specification; textbox: Insulation specification; textbox: Description; spinbutton: Length (m); spinbutton: Outer diameter (mm); spinbutton: Wall thickness (mm); spinbutton: Design pressure (bar gauge); spinbutton: Design temperature (°C); spinbutton: Water depth (m); button: Save asset; button: Delete asset

## 14 - Operating scenarios empty

Role: Personal owner

URL: http://127.0.0.1:49572/app/workspaces/286bf95f-3d7f-4fe8-904c-b6e4f1b0de4e/assets?id=d237e90a-7e41-4e1c-bdc8-851cbdb58231&projectId=bdb84e5b-42f2-4aa3-8b88-2901f867ffc4&section=scenarios

New scenario draft / Start a draft open engineering entry. This workflow is nested beneath Pipeline assets rather than exposed as its own sidebar destination.

Actions: button: New asset; button: Back to list; link: Product Review Pipeline; link: Configuration; link: Operating scenarios; button: New scenario draft; button: Start a draft; button: Delete asset

## 15 - Guided engineering entry

Role: Personal owner

URL: http://127.0.0.1:49572/app/workspaces/286bf95f-3d7f-4fe8-904c-b6e4f1b0de4e/assets?id=d237e90a-7e41-4e1c-bdc8-851cbdb58231&projectId=bdb84e5b-42f2-4aa3-8b88-2901f867ffc4&section=scenarios

Guided groups expose raw model inputs and optional source notes. View all inputs opens the full table (tested). Save draft permits incomplete input; readiness is a separate tab. No model execution occurs.

Actions: button: New asset; button: Back to list; link: Product Review Pipeline; link: Configuration; link: Operating scenarios; button: Draft inputs; button: Assessment readiness; textbox: Scenario name; textbox: Description; button: Guided entry; button: View all inputs; textbox: Inlet temperature; textbox: Source / provenance note for T_inlet (optional); textbox: Inlet pressure; textbox: Source / provenance note for P_inlet (optional); textbox: Gas flow input; textbox: Source / provenance note for Q_gas (optional); textbox: Oil flow input; textbox: Source / provenance note for Q_oil (optional); textbox: Water flow input; textbox: Source / provenance note for Q_water (optional); button: Save draft; button: Cancel; button: Delete asset

## 16 - All engineering inputs

Role: Personal owner

URL: http://127.0.0.1:49572/app/workspaces/286bf95f-3d7f-4fe8-904c-b6e4f1b0de4e/assets?id=d237e90a-7e41-4e1c-bdc8-851cbdb58231&projectId=bdb84e5b-42f2-4aa3-8b88-2901f867ffc4&section=scenarios

18 fields are shown with raw identifiers, type checks and unresolved units. A two-value draft was saved successfully. Long table requires substantial scrolling; scientific ranges and conversions are unavailable.

Actions: button: New asset; button: Back to list; link: Product Review Pipeline; link: Configuration; link: Operating scenarios; button: Draft inputs; button: Assessment readiness; textbox: Scenario name; textbox: Description; button: Guided entry; button: View all inputs; textbox: Value for T_inlet (finite number); textbox: Source / provenance note for T_inlet (optional); textbox: Value for P_inlet (finite number); textbox: Source / provenance note for P_inlet (optional); textbox: Value for Q_gas (finite number); textbox: Source / provenance note for Q_gas (optional); textbox: Value for Q_oil (finite number); textbox: Source / provenance note for Q_oil (optional); textbox: Value for Q_water (finite number); textbox: Source / provenance note for Q_water (optional); textbox: Value for D_pipe (finite number); textbox: Source / provenance note for D_pipe (optional); textbox: Value for T_seawater (finite number); textbox: Source / provenance note for T_seawater (optional); textbox: Value for gas_gravity (finite number); textbox: Source / provenance note for gas_gravity (optional); textbox: Value for oil_API (finite number); textbox: Source / provenance note for oil_API (optional); textbox: Value for salinity (finite number); textbox: Source / provenance note for salinity (optional); textbox: Value for H2S (finite number); textbox: Source / provenance note for H2S (optional); textbox: Value for CO2 (finite number); textbox: Source / provenance note for CO2 (optional); textbox: Value for wax_content (finite number); textbox: Source / provenance note for wax_content (optional); textbox: Value for asphaltene_index (finite number); textbox: Source / provenance note for asphaltene_index (optional); textbox: Value for insulation (integer); textbox: Source / provenance note for insulation (optional); textbox: Value for chemical_injection (finite number); textbox: Source / provenance note for chemical_injection (optional); textbox: Value for age_days (finite number); textbox: Source / provenance note for age_days (optional); textbox: Value for shutdown_time (finite number); textbox: Source / provenance note for shutdown_time (optional); button: Save draft; button: Cancel; button: Delete asset

## 17 - Saved scenario readiness

Role: Personal owner

URL: http://127.0.0.1:49572/app/workspaces/286bf95f-3d7f-4fe8-904c-b6e4f1b0de4e/assets?id=d237e90a-7e41-4e1c-bdc8-851cbdb58231&projectId=bdb84e5b-42f2-4aa3-8b88-2901f867ffc4&section=scenarios

Saved draft shows blocked readiness, missing values, 18 unresolved definitions and 18 unapproved ranges. Edit draft resumes inputs; Draft list returns to scenarios. Create from this scenario opens a copy form, not an assessment (tested).

Actions: button: New asset; button: Back to list; link: Product Review Pipeline; link: Configuration; link: Operating scenarios; button: Create from this scenario; button: Edit draft; button: Draft list; button: Draft inputs; button: Assessment readiness; button: Delete asset

## 18 - Scenario duplication

Role: Personal owner

URL: http://127.0.0.1:49572/app/workspaces/286bf95f-3d7f-4fe8-904c-b6e4f1b0de4e/assets?id=d237e90a-7e41-4e1c-bdc8-851cbdb58231&projectId=bdb84e5b-42f2-4aa3-8b88-2901f867ffc4&section=scenarios

Create from this scenario copied name, values and lineage text into a new draft form. Cancel tested; this copy was not saved. Label can be confused with starting an assessment.

Actions: button: New asset; button: Back to list; link: Product Review Pipeline; link: Configuration; link: Operating scenarios; button: Draft inputs; button: Assessment readiness; textbox: Scenario name; textbox: Description; button: Guided entry; button: View all inputs; textbox: Inlet temperature; textbox: Source / provenance note for T_inlet (optional); textbox: Inlet pressure; textbox: Source / provenance note for P_inlet (optional); textbox: Gas flow input; textbox: Source / provenance note for Q_gas (optional); textbox: Oil flow input; textbox: Source / provenance note for Q_oil (optional); textbox: Water flow input; textbox: Source / provenance note for Q_water (optional); button: Save draft; button: Cancel; button: Delete asset

## 47 - Complete inputs, prediction blocked

Role: Personal owner

URL: http://127.0.0.1:49572/app/workspaces/286bf95f-3d7f-4fe8-904c-b6e4f1b0de4e/assets?id=d237e90a-7e41-4e1c-bdc8-851cbdb58231&projectId=bdb84e5b-42f2-4aa3-8b88-2901f867ffc4&section=scenarios

All 18 synthetic values saved as scenario revision 2. Readiness reports no missing fields or invalid types, yet all 18 units/definitions and scientific ranges remain unresolved. No prediction execution is offered.

Actions: button: New asset; button: Back to list; link: Product Review Pipeline; link: Configuration; link: Operating scenarios; button: Create from this scenario; button: Edit draft; button: Draft list; button: Draft inputs; button: Assessment readiness; button: Delete asset

## 19 - Assessment preparation empty

Role: Personal owner

URL: http://127.0.0.1:49572/app/workspaces/286bf95f-3d7f-4fe8-904c-b6e4f1b0de4e/assessments

Project, asset and scenario must be reselected using dependent selectors. History is empty and Prepare is disabled until required input/provenance is supplied. No prediction results are shown.

Actions: combobox: Workspace; combobox: Project; combobox: Pipeline asset [disabled]; combobox: Operating scenario [disabled]; button: Refresh; button: Prepare assessment snapshot [disabled]

## 20 - Assessment of partial draft

Role: Personal owner

URL: http://127.0.0.1:49572/app/workspaces/286bf95f-3d7f-4fe8-904c-b6e4f1b0de4e/assessments

Selected project, asset and revision 1 scenario. Record links return to source editors. Review PDF action offered; snapshot preparation disabled. Comparison asks for a second scenario. Prediction execution explicitly unavailable.

Actions: combobox: Workspace; combobox: Project; combobox: Pipeline asset; combobox: Operating scenario; button: Download engineering review PDF; link: Open project; link: Asset configuration; link: Scenario draft; button: Refresh; button: Prepare assessment snapshot [disabled]

## 48 - Preparation provenance blocker

Role: Personal owner

URL: http://127.0.0.1:49572/app/workspaces/286bf95f-3d7f-4fe8-904c-b6e4f1b0de4e/assessments

Revision 2 selected in Assessments. Prepare remains disabled because every field requires a source note. Input editor had called notes optional. This is a concrete handoff inconsistency between drafting and assessment preparation.

Actions: combobox: Workspace; combobox: Project; combobox: Pipeline asset; combobox: Operating scenario; button: Download engineering review PDF; link: Open project; link: Asset configuration; link: Scenario draft; button: Refresh; button: Prepare assessment snapshot [disabled]

## 49 - Preparation with provenance

Role: Personal owner

URL: http://127.0.0.1:49572/app/workspaces/286bf95f-3d7f-4fe8-904c-b6e4f1b0de4e/assessments

Added explicitly synthetic, non-measured source notes to all 18 fields; saved revision 3 and reselected it. Prepare assessment snapshot became enabled. Scientific execution remained blocked.

Actions: combobox: Workspace; combobox: Project; combobox: Pipeline asset; combobox: Operating scenario; button: Download engineering review PDF; link: Open project; link: Asset configuration; link: Scenario draft; button: Refresh; button: Prepare assessment snapshot

## 50 - Assessment history populated

Role: Personal owner

URL: http://127.0.0.1:49572/app/workspaces/286bf95f-3d7f-4fe8-904c-b6e4f1b0de4e/assessments

Prepare snapshot succeeded. History now lists revision 3 as Awaiting Scientific Authorization with immutable inputs/provenance. Record can be selected and source scenario reopened. It is not a prediction result.

Actions: combobox: Workspace; combobox: Project; combobox: Pipeline asset; combobox: Operating scenario; button: Download engineering review PDF; link: Open project; link: Asset configuration; link: Scenario draft; button: Refresh; button: Revision 3 Awaiting Scientific Authorization 24 Nov 2026, 22:54 UTC · Model legacy-v2.1-6dd24a11d145 55bbd0a6-c854-424c-b42c-cab2f089ecf1; button: Prepare assessment snapshot; link: Return to source scenario

## 24 - Reports empty

Role: Personal owner

URL: http://127.0.0.1:49572/app/workspaces/286bf95f-3d7f-4fe8-904c-b6e4f1b0de4e/reports

No assessment reports yet. Refresh offered. Copy instructs user to prepare a scenario snapshot; prediction reports are unavailable. No direct create-assessment CTA is shown in this empty state.

Actions: button: Refresh

## 51 - Report generation offered

Role: Personal owner

URL: http://127.0.0.1:49572/app/workspaces/286bf95f-3d7f-4fe8-904c-b6e4f1b0de4e/reports

Reports lists the saved snapshot and Download review PDF. Two automated download attempts were canceled; no file was verified. Report export success is unverified, with a browser-capture limitation recorded. No prediction report exists.

Actions: button: Refresh; link: Open source scenario; button: Download review PDF

## 21 - Pipeline explorer

Role: Personal owner

URL: http://127.0.0.1:49572/app/workspaces/286bf95f-3d7f-4fe8-904c-b6e4f1b0de4e/explorer

Saved dimensions and a rendered interactive schematic are visible. Asset selector and Open asset record connect to stored assets. Cross-section and hydrate illustration mode switches were tested. Camera/section controls offered, not fully exercised.

Actions: combobox: Workspace pipeline asset; link: Open asset record; button: External view; button: Cross-section; button: Hydrate illustration; button: Reset camera; button: Section 1; button: Section 2; button: Section 3; button: Section 4; button: Section 5; button: Section 6

## 22 - Explorer cross-section

Role: Personal owner

URL: http://127.0.0.1:49572/app/workspaces/286bf95f-3d7f-4fe8-904c-b6e4f1b0de4e/explorer

Cross-section mode selected successfully. The view is a display schematic, not surveyed geometry or saved segment topology. Reset camera and section controls remain available.

Actions: combobox: Workspace pipeline asset; link: Open asset record; button: External view; button: Cross-section; button: Hydrate illustration; button: Reset camera; button: Section 1; button: Section 2; button: Section 3; button: Section 4; button: Section 5; button: Section 6

## 23 - Explorer hydrate illustration

Role: Personal owner

URL: http://127.0.0.1:49572/app/workspaces/286bf95f-3d7f-4fe8-904c-b6e4f1b0de4e/explorer

Hydrate illustration mode selected successfully. It is illustrative and does not constitute a prediction result. External view / Cross-section return to other visualization modes.

Actions: combobox: Workspace pipeline asset; link: Open asset record; button: External view; button: Cross-section; button: Hydrate illustration; button: No deposit; button: Early deposition; button: Progressive buildup; button: Severe restriction; button: Reset camera; button: Section 1; button: Section 2; button: Section 3; button: Section 4; button: Section 5; button: Section 6

## 25 - Personal subscription and billing

Role: Personal owner

URL: http://127.0.0.1:49572/app/workspaces/286bf95f-3d7f-4fe8-904c-b6e4f1b0de4e/billing

No plan configured. Plan and seat configuration can be saved, but this was not changed. Compare plans opens /plans (tested). Checkout disabled; sandbox checkout unavailable due to missing configuration and MFA. No live payments tested.

Actions: link: Compare plans; combobox: Plan; spinbutton: Seat quantity; button: Save configuration; button: Checkout unavailable [disabled]; button: Refresh status; link: Verify MFA; link: set up an authenticator; combobox: Sandbox billing frequency [disabled]; spinbutton: Sandbox seat quantity [disabled]; button: Open sandbox checkout [disabled]

## 27 - Professional profile

Role: Individual

URL: http://127.0.0.1:49572/app/profile

Previously saved professional values reload. Save profile offered; optional experience/employer/membership fields are present. This standalone screen has no visible workspace return link in the captured action tree.

Actions: textbox: Full name; textbox: Professional title; combobox: Engineering discipline; textbox: Country; combobox: Intended use; combobox: Experience range Optional; textbox: Organisation or employer Optional; textbox: Professional membership or certification Optional; button: Save profile

## 28 - Account security

Role: Individual

URL: http://127.0.0.1:49572/security

Settings leads to /security. Current password and Set up authenticator are offered; reauthentication and workspace return links present. MFA enrollment was not performed. No fabricated MFA success state.

Actions: link: Sign in again; textbox: Current password; button: Set up authenticator; link: Return to workspaces

## 30 - Workspace chooser

Role: Individual

URL: http://127.0.0.1:49572/app

Existing personal workspace listed. Selecting it opens its overview; Create organisation opens an additional company workspace form. No sign-out action appeared in the captured accessibility tree; a header chevron is visually present.

Actions: link: Create organisation; link: Review Individual's workspace Owner Personal workspace Workspace

## 31 - Company registration alias

Role: Anonymous

URL: http://127.0.0.1:49572/signup

Opening /register-company redirected to /signup. The same person-account form was used to register a second test user; verification and professional profile followed the same flow as individual registration.

Actions: textbox: Full name; textbox: Email address; textbox: Password; button: Show password; textbox: Confirm password; button: Show confirm password; checkbox: I agree to thePrivacy Policy.; link: Privacy Policy; button: Register; link: Sign in; button: Play background video

## 32 - Company workspace creation

Role: New company owner

URL: http://127.0.0.1:49572/onboarding

Company name, country, industry and size required. Create workspace succeeded and opened company overview. This is workspace setup after personal professional onboarding, not a second user registration.

Actions: button: Workspace choices; textbox: Registered or trading company name; textbox: Country; textbox: Industry or business category; combobox: Organisation size; button: Create workspace; button: Sign out; button: Play background video

## 33 - First company dashboard

Role: Company owner

URL: http://127.0.0.1:49572/app/workspaces/b6cdcaa6-a7f9-4bfd-9cc5-261e5565d9e7

Company workspace created, with Team and Organisation settings added to sidebar. Overview displays the same Engineering overview unavailable blocker as personal workspace.

Actions: button: Try again

## 37 - Returning company entry

Role: Returning company owner

URL: http://127.0.0.1:49572/app

After clearing browser cookies and signing in normally, /app lists existing company workspace. No repeated professional onboarding. Selecting workspace opens its overview.

Actions: link: Create organisation; link: Review Engineering Ltd Owner Company workspace Company verification not completed Energy engineering · Nigeria

## 38 - Returning company dashboard

Role: Returning company owner

URL: http://127.0.0.1:49572/app/workspaces/b6cdcaa6-a7f9-4bfd-9cc5-261e5565d9e7

Returning to the same company still displays Engineering overview unavailable. Sidebar remains accessible. This is an actual failed overview, not an invented populated dashboard.

Actions: button: Try again

## 39 - Company projects

Role: Company owner

URL: http://127.0.0.1:49572/app/workspaces/b6cdcaa6-a7f9-4bfd-9cc5-261e5565d9e7/projects

New company has no projects. New project offered. Creation already tested in personal owner journey; company-specific creation was not repeated.

Actions: button: New project

## 40 - Company assets empty

Role: Company owner

URL: http://127.0.0.1:49572/app/workspaces/b6cdcaa6-a7f9-4bfd-9cc5-261e5565d9e7/assets

Create a project first explains prerequisite; New asset disabled; Open Projects link provides next step. This is a connected empty state rather than a broken asset form.

Actions: button: New asset [disabled]; link: Open Projects to create one.

## 41 - Company assessments empty

Role: Company owner

URL: http://127.0.0.1:49572/app/workspaces/b6cdcaa6-a7f9-4bfd-9cc5-261e5565d9e7/assessments

Dependent selectors cannot progress without project/asset/scenario records. Preparation and history area present; execution remains disabled. No company prediction exists.

Actions: combobox: Workspace; combobox: Project; combobox: Pipeline asset [disabled]; combobox: Operating scenario [disabled]; button: Refresh; button: Prepare assessment snapshot [disabled]

## 42 - Company explorer empty

Role: Company owner

URL: http://127.0.0.1:49572/app/workspaces/b6cdcaa6-a7f9-4bfd-9cc5-261e5565d9e7/explorer

No pipeline assets in this workspace. Explorer cannot show a company asset until one is created. Personal asset schematic was exercised separately.

Actions: 

## 43 - Company reports empty

Role: Company owner

URL: http://127.0.0.1:49572/app/workspaces/b6cdcaa6-a7f9-4bfd-9cc5-261e5565d9e7/reports

No assessment reports yet. Refresh offered; explanation directs user to prepare a saved scenario snapshot. Prediction reports unavailable.

Actions: button: Refresh

## 34 - Team management

Role: Company owner

URL: http://127.0.0.1:49572/app/workspaces/b6cdcaa6-a7f9-4bfd-9cc5-261e5565d9e7/team

Member table, invite, leave, role changes, removal and transfer ownership offered. Invite member opens a dialog (tested). Role mutation/removal/transfer and message sending were not exercised. Only current owner exists.

Actions: button: Invite member; button: Leave workspace; combobox: Role for Review Company Owner; button: Save role [disabled]; button: Remove; combobox: New owner; button: Transfer ownership [disabled]

## 35 - Team invitation dialog

Role: Company owner

URL: http://127.0.0.1:49572/app/workspaces/b6cdcaa6-a7f9-4bfd-9cc5-261e5565d9e7/team

Email, organisation role and Send invitation offered. Close returns to Team (tested). Invitation was not sent; acceptance and actual delivery remain unverified.

Actions: textbox: Email address; combobox: Organisation role; button: Send invitation; button: Close

## 36 - Organisation settings

Role: Company owner

URL: http://127.0.0.1:49572/app/workspaces/b6cdcaa6-a7f9-4bfd-9cc5-261e5565d9e7/settings

Editable company identity, country, industry, size, website and business/domain details. Save changes was clicked with a disposable description; persistence was not rechecked, so save outcome is unverified. Self-declared/unverified company status is explicit.

Actions: textbox: Organisation name; textbox: Industry; textbox: Country; textbox: Description; combobox: Organisation size; textbox: Official website; textbox: Business registration number; textbox: Company email domain; button: Save changes

## 44 - Company billing

Role: Company owner

URL: http://127.0.0.1:49572/app/workspaces/b6cdcaa6-a7f9-4bfd-9cc5-261e5565d9e7/billing

No plan configured; same plan/seat and unavailable live/sandbox payment controls as personal workspace. Configuration was inspected only. No charges or subscription activation performed.

Actions: link: Compare plans; combobox: Plan; spinbutton: Seat quantity; button: Save configuration; button: Checkout unavailable [disabled]; button: Refresh status; link: Verify MFA; link: set up an authenticator; combobox: Sandbox billing frequency [disabled]; spinbutton: Sandbox seat quantity [disabled]; button: Open sandbox checkout [disabled]

## 52 - Additional company workspace

Role: Individual with personal workspace

URL: http://127.0.0.1:49572/app/organisations/new

Create organisation opens /app/organisations/new with company setup form. This permits adding a company after personal onboarding; the form was inspected but not submitted.

Actions: textbox: Registered or trading company name; textbox: Country; textbox: Industry or business category; combobox: Organisation size; button: Create workspace

## 54 - Password recovery

Role: Anonymous

URL: http://127.0.0.1:49572/forgot-password

Email and Send recovery link offered; Back to sign in returns to login. No recovery email was requested, so delivery and successful reset are unverified.

Actions: textbox: Email address; button: Send recovery link; link: Back to sign in; button: Pause background video

## 55 - Reset without token

Role: Anonymous

URL: http://127.0.0.1:49572/reset-password

/reset-password without a valid token shows This link is invalid. Request a new link. No password reset was attempted; token restriction preserved.

Actions: link: Request a new link; button: Pause background video

## 56 - Invitation without token

Role: Anonymous

URL: http://127.0.0.1:49572/accept-invitation?organisationId=

/accept-invitation without an invitation shows unavailable and asks for the original email link/new invitation. Try again offered. No membership granted and no bypass attempted.

Actions: button: Try again; button: Pause background video

## 57 - Privacy policy placeholder

Role: Anonymous

URL: http://127.0.0.1:49572/privacy-policy

Policy says it is pending approval and advises waiting before registering outside testing. Return to registration offered. This conflicts with mandatory policy agreement on signup for real users.

Actions: link: Return to registration; button: Pause background video

## 58 - Second-factor challenge

Role: Anonymous

URL: http://127.0.0.1:49572/two-factor

Authenticator code and recovery-code alternative offered. No valid challenge or authenticator supplied; completion not tested. Page states challenge alone grants no access.

Actions: textbox: Authenticator code; button: Verify second factor; button: Use a recovery code; link: sign in again; button: Pause background video

## 59 - Anonymous protected workspace

Role: Anonymous

URL: http://127.0.0.1:49572/login

Opening /app without cookies redirects to /login. Authentication boundary observed; no protected workspace contents exposed.

Actions: textbox: Email address; link: Forgot password?; textbox: Password; button: Show password; button: Sign In; link: Need a verification code?; link: Create an account; button: Pause background video

## 29 - Platform administration blocker

Role: Individual without operator grant

URL: http://127.0.0.1:49572/admin

/admin displays Platform access unavailable. Operator grant, fresh sign-in and recent server-verified MFA are required. Links lead to MFA, login and workspaces. No privileges were provisioned or restrictions bypassed.

Actions: link: Set up or verify MFA; link: Refresh your sign-in; link: Return to workspaces

