# M05 visual correction — prototype awaiting owner visual approval

The previous M05 render was not accepted. This targeted correction preserves engineering data, execution, authorization and persistence; it does not claim visual acceptance.

Current review application: http://127.0.0.1:61257/login
Disposable operator: qa-owner@faip.example / Local-QA-password-2026!
Open New Prediction → Project Prediction → completed baseline → 3D pipeline. A fresh restricted fixture was started after the previous8hour fixture expired, using the existing actualPython service and baseline. No persistent database was touched. Fixture lasts8hours from restart; inference remains loopback-only.

## Current implementation

Procedural geometry remains sufficient for this straight asset; no GLB/glTF, paid assets, external textures or new dependencies were introduced. The reference informed material finish, wall/bore visibility, depth, lighting and camera composition. Its curved surveyed-looking route, heatmap and unsupported insulation layers were not copied. The studio setting and finish are explicitly illustrative.

Continuous hollow PBR geometry replaces repeated colored segments. External shows a complete tube; Cutaway opens the central68percent while retaining solid end sections and wall edges; Cross-section constructs a short transverse annulus, not merely another rotation of the full pipe. Saved wall ratio is used where available; missing geometry remains disclosed as illustrative. No insulation thickness or engineering coating is inferred from text. Procedural subtle roughness/bump, anisotropic finish, rim highlights, studio lights/reflections, a neutral grid ground, shadows and distinct automatic framing improve visibility. An oversized contact-shadow artifact and excessive surface speckling found in the first render were removed before final captures.

One compact toolbar provides External/Cutaway/Cross-section, Rotate/Pan/Zoom, Reset and Fullscreen(expandedDialog). Analysis section coloring, badges, repeated instructions and nested explanatory cards were removed. One visible schematic notice and an accessible properties/information disclosure retain limitations and currentasset-vs-immutableinputs distinctions. Model outputs remain separately persisted results. No fabricated spatial distribution or model execution pathway was added.

## Files

Under apps/web/src/components/app: PipelineScene.tsx (geometry/materials/studio/controls); pipeline-camera.ts (distinct view framing); pipeline-display-geometry.ts (mode-specific display construction); PipelineAssetExplorer.tsx (compact analysis viewport/toolbar, legacy explorer reuse); AnalysisPipelinePanel.tsx (simplified composition, information panel and expanded view); AssessmentResults.tsx (remove repeated3Dfooter). Relevant analysis/explorer/camera geometry tests updated. Backend/model/contracts/authentication/billing/database architecture unchanged.

## Evidence and verification

Final actual browser screenshots under evidence/faip-m05-visual-correction:
01-external.png;02-longitudinal-cutaway.png;03-transverse-cross-section.png;04-expanded.png;05-complete-workspace.png. These are the final corrected renders; prototype-* and before-* files document prior iterations and are not the final standard. Controls were exercised through real browser mouse interaction and toolbar modes. No successful visualization was invented.

Frontend185tests passed; backend integration139passed; frontend typecheck and productionbuild passed; changed-source lint passed0errors0warnings. Full frontendlint remains1existing reports-route formatting error and10warnings. Initial test failure due to old mocked toolbar location was resolved; latest full suite passes. Logs are in the evidence directory.

Independent initial visual evaluation requested revision for finish/framing/depth. Those concerns were addressed, but final independent reevaluation was interrupted by agent usage limits. Direct final browser/image inspection confirmed the shadow artifact was gone and all3geometries distinct. This is not a substitute for product-owner approval. The attempted browser recording encountered an encoder error; only screenshots are claimed as final correction evidence.

No known functional regressions in tested scope. Visual fidelity relative to the supplied reference remains an owner decision. No commit,push,deploy,persistentPostgreSQL change or M06 work occurred. Stop for actual visual approval.
