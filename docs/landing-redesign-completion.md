# FAIP public homepage redesign

Completed 4 November 2026 following approval of the illustrated-scene storyboard.

## Implementation

The homepage now follows the pipeline from a subsea scene through the engineering challenge, a conceptual cutaway, the workspace foundation, interactive capabilities, a working/planned walkthrough, professional audiences, an actual application capture, account access and the final invitation. Navigation and footer link to working sections and the existing authentication routes. Inter Variable uses the existing root font configuration throughout the public page.

The desktop scene uses the existing React Three Fiber and Three.js dependencies. It contains procedural pipeline joints, sediment variation, instanced stones, drifting particles, distant fish and light shafts. Scroll progress changes the camera and material emphasis without updating React on every scroll. The scene is explicitly labelled illustrative. Desktop rendering caps pixel ratio at 1.5 and pauses when hidden or offscreen. Mobile widths below 900px and reduced-motion preferences use the existing poster and skip the scene import. A scene error or context loss leaves the poster and page content available.

The current account and organisation features are labelled available. Assets, scenarios and engineering assessment/reporting workflows carry planned or validation-required labels. Placeholder prices and synthetic telemetry were removed from the homepage. The product image was captured from a disposable local organisation named FAIP Demonstration Workspace using the actual application.

## Files

All frontend paths below are relative to apps/web.

| Files | Purpose |
| --- | --- |
| src/routes/index.tsx | Homepage assembly, scoped styling and corrected public metadata |
| src/components/landing/Hero.tsx | Readable hero, existing signup route and discovery links |
| src/components/landing/LandingSections.tsx | All narrative chapters, actual workspace image and access information |
| src/components/landing/CapabilitiesSection.tsx | Keyboard-accessible tabs and accurate availability states |
| src/components/landing/SiteNav.tsx, SiteFooter.tsx | Desktop/mobile navigation, Escape focus handling and working footer links |
| src/components/landing/landing.css | Responsive typography, depth, cutaway diagram and reduced-motion rules |
| src/components/landing/SceneBackdrop.tsx | Lazy scene loading, poster, visibility and error fallback |
| src/components/landing/CinematicScene.tsx | Isolated rendering layer |
| src/test/landing.test.tsx, landing-hero.test.tsx | Narrative, links, tabs, mobile menu and fallback regressions |
| public/landing/workspace-demo.png | Actual 1600 by 1000 local demonstration workspace capture |
| src/components/landing/3d/ | Existing prototype retained with lint formatting and const cleanup |

Dependencies added: none. Backend, database, authentication and commercial logic were outside the change scope. Existing billing and prediction gates remain disabled.

## Verification

- All 74 web tests passed across ten files, including authentication and MFA regressions. The seven landing tests cover the full narrative, accurate product labels, links, keyboard tabs, mobile-menu focus, mobile and reduced-motion fallbacks, and scene unavailability. Old telemetry-hero assertions were replaced to match the approved design.
- Root build passed for API and web. Web TypeScript passed. Root lint passed with zero errors and eight existing React Refresh warnings. Existing dependency build-directive warnings remain.
- Browser checks covered desktop at 1440 by 1000, laptop at 1280 by 720, tablet at 768 by 1024 and mobile at 390 by 844. Document widths matched viewport widths in the measured mobile/tablet/laptop layouts.
- Mobile navigation opened and Escape restored focus to its toggle. Capability selection changed its panel. All internal anchors resolved. Signup navigation rendered the existing full-name/email/password form. Login and authenticated refresh reached the actual workspace.
- Fresh mobile and reduced-motion page loads each had zero canvas elements and zero requests for CinematicScene. A forced desktop WEBGL_lose_context event removed the canvas while the headline and signup links remained available.
- The browser error buffer was empty during the checked journey. Three.js emitted its upstream Clock deprecation warning during development.
- Local browser sessions and disposable PostgreSQL/API/web services were stopped after inspection.

## Measurements and practical limits

These are local development/headless-browser measurements and production artifact sizes, not a deployed performance benchmark.

| Measurement | Result |
| --- | --- |
| Warm local navigation DOMContentLoaded / load | 349 ms / 405 ms |
| Desktop animation callback intervals, 60 samples with an active canvas | Median 16.7 ms, mean 18.9 ms |
| Production lazy scene JavaScript | 921.86 kB, 243.97 kB gzip |
| Scoped homepage CSS artifact | 16.45 kB, 3.88 kB gzip |
| Existing poster JPEG | 189.09 kB |
| Workspace capture PNG | 58,535 bytes |

Animation callback timing measures browser scheduling rather than isolated GPU render time. Stable 60 FPS on target hardware still requires a production-device benchmark. The mobile fallback avoids loading the scene module. The scene chunk remains a material desktop download, even though it is deferred.

The environment is a procedural illustration. Production-quality subsea geometry, coating/seabed textures or commissioned/licensed cinematic footage are still required for the photorealistic finish described in the original brief. No new production video or scanned model was supplied. The existing JPEG and the real workspace capture are the raster assets used here. A different-provider external design evaluator was unavailable, so direct browser inspection and automated checks provided QA.

## Preview

From the repository root run `npm run dev:demo` and open the printed frontend URL. Type `stop` and press Enter to close the disposable setup. Homepage development alone can use `npm run dev --workspace=@faip/web` when dependencies are installed.

Local visual QA artifacts are saved in the conversation visualization directory as landing-desktop.png, landing-desktop-full.png, landing-mobile.png, landing-mobile-full.png, landing-capabilities-desktop.png and landing-product-desktop.png. The screenshot in public/landing is the product asset served by the page. No commit, push or deployment was performed.
