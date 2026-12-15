# FAIP feedback coverage review

This matrix records code inspection and the tests listed below. “Automated” means a component or integration test with a controlled dependency; it is not proof of real external delivery, payment, or scientific execution. Browser checks used an isolated local PostgreSQL fixture and local email capture, not the persistent database.

| Operation | Success or information | Failure / warning | Loading | Verification |
| --- | --- | --- | --- | --- |
| Registration, duplicate address | Neutral request guidance links to verification, sign-in and recovery; no account-existence claim | Field and request errors | Registration button | Browser: validation and duplicate guidance in prior review; database integration: normalized duplicate and concurrent identity uniqueness |
| Login | Navigates after authenticated response | Inline credentials/network error | Sign-in button | Browser: failed and successful sign-in in local fixture; automated authentication tests |
| Email verification and resend | Verified state only after code accepted; resend acknowledges a request, not provider submission or delivery | Invalid, expired or exhausted code; request error | Verify/resend buttons and resend countdown | Automated authentication tests; live inbox delivery not verified in this review |
| Password recovery/reset | Neutral recovery request; reset success after backend confirmation | Invalid token vs connectivity/service error | Request/update buttons | Automated authentication tests; reset guidance browser-inspected with placeholder token; no actual reset in this review |
| Project and asset create/update | Confirmed revision toast; post-save refresh warning | Inline save errors | Disabled saving controls | Browser: project and asset creation; automated form tests |
| Project/asset delete | Confirmation dialog; status after confirmed deletion | Error or confirmed-delete/refresh warning | Disabled confirmation | Browser: project and asset dialogs and cancellation; actual deletion outcome not browser-tested |
| Scenario and engineering inputs | Saved revision/readiness state; warning if subsequent list/history refresh fails | Inline validation and save error, inputs retained | Saving state | Automated scenario tests; no browser save in this review |
| Temporary form drafts | Restore status distinguishes applied, unchanged, expired and partial restoration | Browser-storage warning | Local operation | Automated draft tests, including a controlled input; browser restore not verified |
| Prediction preparation and execution | Prepared snapshot distinguished from completed prediction; queued/running/completed state comes from backend | Inline preparation, execution and ambiguous-request errors | Loading/running states | Existing automated assessment tests; actual model execution not run in this review |
| Reports and PDFs | Download-start feedback after PDF generation; does not claim file was opened | Export/access error | Export controls | Automated report/assessment tests; PDF downloads not browser-tested in this review |
| Company/workspace creation | Creation confirmed separately from opening; retry opens existing workspace without another create request | Validation, request error, or opening warning | Creating/opening controls | Automated workspace tests; company creation not browser-tested in this review |
| Invitations and membership changes | Workspace action status; provider submission is not described as inbox delivery | Action and follow-up refresh warnings | Busy controls | Automated team tests; no external invitation sent; confirmation dialogs inspected in code |
| Profile and security settings | Profile saved state; MFA setup/codes shown only after response | Validation, request and post-action refresh warnings | Busy controls | Automated profile/MFA tests; no real MFA enrollment in browser |
| Recovery-code replacement and MFA disable | Explicit confirmation dialogs; separate post-action navigation warning | Inline security errors | Busy controls | Automated MFA tests; not exercised against a real account |
| Subscription and billing | Request recorded / server verification pending; no payment-success claim on request alone | Error or post-request checkout/refresh warning | Busy controls | Automated billing tests; no payment provider interaction in this review |
| Admin demonstration | Returned results and PDF download-start feedback | Inline execution/export error | Disabled running/exporting controls | Automated admin tests; no real model execution in this review |
| Network and server failures | Not applicable | Shared workspace client maps known safe codes and uses safe generic messages for unknown or malformed responses | Operation-specific | Automated client tests; browser asset save with a deliberately blocked request; coverage across every route remains unverified |

No claim of full application-wide browser coverage is made. User-facing feedback still varies between inline messages and the shared Sonner host by design, to avoid duplicate announcements. External email delivery is distinct from a request or SMTP acceptance and was not retested.

## Files changed in this follow-up

- Password/auth: `apps/web/src/components/auth/PasswordGuidance.tsx`, `MfaChallenge.tsx`, `MfaSettings.tsx`; `apps/web/src/routes/signup.tsx`, `reset-password.tsx`; `apps/web/src/lib/auth-client.ts`.
- Engineering and reporting: `apps/web/src/components/app/EngineeringDraft.tsx`, `OperatingScenarioWorkspace.tsx`, `AssessmentWorkspace.tsx`, `EngineeringReports.tsx`; `apps/web/src/components/admin/ModelDemonstration.tsx`; workspace project and asset routes.
- Workspace/billing and network: `apps/web/src/components/app/WorkspaceCreateForm.tsx`, `OrganisationTeam.tsx`, `SandboxBilling.tsx`; `apps/web/src/lib/workspace-client.ts`.
- Tests: `apps/web/src/test/authentication.test.tsx`, `engineering-draft.test.tsx`, `operating-scenarios.test.tsx`, `mfa.test.tsx`, `organisations.test.tsx`, `paddle-billing.test.tsx`, `workspace-create-feedback.test.tsx`, `workspace-client.test.ts`.
- Evidence: this matrix and the screenshots linked in the completion response.
