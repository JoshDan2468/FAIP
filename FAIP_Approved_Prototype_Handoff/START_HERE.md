# FAIP approved dashboard prototype — implementation source
This is the exact design preview source from Site commit 0f2451aff5af65b021beca9011ffb8bda2f3b39d.
Open prototype/index.html in a browser; no build or server is required. The relative assets must remain beside it.
Use prototype/styles.css, index.html and app.js as the visual specification, not a replacement frontend.

## Required implementation
- Translate the structure and CSS to existing React/TanStack components; reuse the real API, routing, permission checks, data, forms and billing logic.
- At desktop, the shell uses a 248px sticky sidebar, a 78px header INSIDE main (not above the sidebar), and a centered 1500px max-width content container with 32px internal padding. This is a material difference from the current implementation.
- Reproduce logo/wordmark presentation with FAIP's actual approved mark, workspace selector and account subtitle, grouped nav, sidebar plan block and HamwalTech footer.
- Reuse local 3D assets, fonts (Manrope and Inter), gradients, card typography, spacing and responsive rules directly from the prototype. Preserve licences. The generic asset icon in the prototype may be replaced by an approved engineering-specific 3D icon of the same style; never use the barrel icon to imply physical pipeline geometry.
- Keep the dashboard focused: welcome/actions, summary cards, engineering banner, recent projects and plan panel, footer. Move recent scenarios, assessments and pipeline asset lists to existing dedicated feature pages; keep routes reachable. Retain the 3D Asset Explorer as an accessible action within Pipeline Assets.
- Do not fake the prototype's four counts. Populate projects, pipeline assets, and completed predictions/reports only when the respective server values exist. If unavailable, use an explicit Unavailable status (not zero) and retain the four-card visual structure if useful. Prepared assessments remain separate from completed predictions. No backend expansion is approved.
- The prototype uses sample Free/proposed plan, preview projects, dummy UI, and nonfunctional or disabled controls. Replace all of that with real authorized functionality and actual plan status. Remove design preview labels from the integrated app. Do not copy sample user data.
- Do not change auth, database, model, billing, deployment, APIs or tenant boundaries. Preserve preexisting working tree modifications.
- Inspect existing code, show a scoped plan and list files/risks, then get approval for significant new changes. After approved implementation verify tests, typechecks, lint, build and browser comparison at 320, 390, 768, 1440 and 1920 px, same session/build/zoom. Report actual limitations. Do not push, deploy, commit, or start M02 without approval.

## Assets
Fluent Emoji 3D PNG files: Microsoft Fluent Emoji repository (https://github.com/microsoft/fluentui-emoji), MIT notice included.
Manrope and Inter: Google Fonts OFL directories (https://github.com/google/fonts/tree/main/ofl), SIL OFL notices included.
pipeline.webp: existing FAIP project asset, originally apps/web/public/landing/underwater-poster.webp; use only within the authorized FAIP project.
