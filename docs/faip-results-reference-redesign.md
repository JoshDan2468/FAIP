# Reference-driven results and visualization prototype

Status: implemented working prototype, awaiting product-owner visual acceptance. Previous visualization remains unaccepted; this report does not assert photorealistic equivalence to the supplied references.

## Delivered user journey
Actual browser journey recorded: dashboard → Quick Prediction → Load Demonstration Data → review all18values → associate actual QA project/asset → save draft → prepare immutable assessment → Run Analysis → actual private Python execution → automatic navigation to dedicated results URL. Dedicated results contain no workspace selector or preparation controls. Persisted summary, interactive3D, actual temporal chart and submitted conditions render together by default. Section links scroll rather than hide the visualization. Completion history offers genuine results links. Viewing/refresh does not rerun the model (attempt count remained1).

Running application: http://127.0.0.1:57061/login
Authorized local QA operator: qa-owner@faip.example / Local-QA-password-2026!
Direct saved result: http://127.0.0.1:57061/app/workspaces/032df9f8-9522-4df4-9191-c2c448ab5957/results/85686c5a-9fc3-4e20-b018-bdd5e7d870d9
Both disposable app and loopbackPython service are running. Fixture lasts8hours from startup. No external email delivery was triggered. Earlier fixture had expired; current fixture uses fresh isolated QA data and an actual new baseline execution.

## Changed files and implementation
Under apps/web/src:
- lib/assessment-results.ts: new authenticated cookie-forwarding private/no-store completed-assessment loader, strict associations/model consistency, missing currentasset/project preserved as unavailable rather than discarding immutable results.
- routes/app.workspaces.$organisationId.results.$assessmentId.tsx: dedicated authorized completedresults route, loading/error/retry states.
- components/app/CompletedAnalysisPage.tsx and completed-analysis.css: reference-driven page composition, completion/model header, results/asset sidebar, dominant scene, chart and conditions, concise notice and limitations; desktop compact layout and mobile adaptation.
- components/app/TransientAnalysisChart.tsx: reusable existing Recharts temporal presentation; no synthetic data.
- components/app/AssessmentResults.tsx: chart reuse compatibility.
- components/app/PersistentAssessmentHistory.tsx: navigate only an explicitly initiated execution when persisted completion arrives; completed-history results links; original idempotency/poll/stale protections retained.
- routes/app.workspaces.$organisationId.tsx: hide redundant workspace header/selectors only on dedicatedresults path; authorization and shell retained.
- routeTree.gen.ts: generated routing registration.
- components/app/PipelineScene.tsx, pipeline-display-geometry.ts, pipeline-camera.ts, PipelineAssetExplorer.tsx and AnalysisPipelinePanel.tsx: authoredindustrialassembly, associatedasset visualization, layerlegend and existingcamera/viewport reuse.
- test/completed-analysis.test.tsx, assessment-execution.test.tsx and relevant visualization/geometry/explorer tests: completedroute data, associations, automaticnavigation and visualization behavior.

Rendering strategy changed from a plain hollow specimen to original reusable proceduralindustrial assets: sample protectivejacket/insulation/armour, actualsteel wall/bore dimensions, collars/clamps/fasteners/supports, detailedlongitudinal andtransverse assembly, generatedseabedtexture/rocks/backgroundinfrastructure andunderwateratmosphere. All are real WebGLgeometry with orbit/pan/zoom/reset/fullscreen. No static referenceimage used inapplication. No purchased/downloaded3Dassets, externaltextures or newdependencies. Blender was not available; customgeometry/textures were authored in the existing engine, with no third-party licence additions.

Saved steel dimensions influence the appropriate pipewall/bore. Additional layers/supports/environment are explicitly illustrative samples; unknownlayerthickness is not presented as an asset specification. No surveyed topology, spatial temperature/pressure/hydrate distribution, blockage location or operational recommendation was invented. Actual results remain separate from illustrative scene. No original model, backend execution, scientific authorization, database schema, authentication or billing changes.

## Verification and evidence
- Frontend192tests passed; backend139integration tests passed.
- Frontend typecheck and final productionbuild passed.
- Changed-source lint passed. Full frontend lint remains1existing reports-route formatting error and10warnings; it is not a clean full lint result. A new hook-naming lint error found during implementation was fixed.
- ActualPython model executed through browser; automatic results navigation observed and recorded.
- Results integrity: completed,18immutable inputs,100persisted samples,rawseverity0.2049,attempt count1, no visible UUIDs, no preparation controls/workspacepicker onresults.
- Foreign assessment API404 and actual foreign results route shows Workspace unavailable, no leaked analysis.
- Actual WebGL external/cutaway/transverse modes, rotation/pan/zoom/reset/fullscreen and mobile capture checked. No model rerun for visualization.

Evidence folder: evidence/faip-results-reference-redesign. Final01-default-results.png uses1672x941 viewport approximately matching suppliedreference. 02-cutaway.png,03-cross-section.png,04-expanded.png,05-mobile.png andfull-page.png showactualbrowser. reference-comparison.png is a clearly labelled side-by-side suppliedreference/actualapp; it is not an application background. execution-to-results.webm recordsactualworkflow and short-demonstration.mp4 is its2x-speed version. results-integrity.json andtenant-check.json provide sanitized verification. Full logs retained.

## Visual comparison and limits
The composition now follows the primaryreference: navy shell, clean completedheader, result/asset sidebar, dominantlayeredvisualization, accessiblelegend, technicalchart andoperatingconditions. The scene is a substantially more detailedindustrialassembly rather than the previous barecylinder. However it remains a proceduralillustration and is not equivalent to the reference's photorealistic terrain, fabricatedHDRlighting or bespoke high-detail art assets. Numerical examples, units and chartshapes fromreferences were never copied; model maximumsubcooling is24 with unconfirmedunit, not the examples7.86/8.42°C. Temporal data is returnedtemperature, not an inventedsubcoolingcurve.

Direct referencecomparison was performed and artifacts supplied. Independent final evaluation was not completed following agent usage interruptions. Visual acceptance remains expressly with owner; no declaration of visual completion is made. Reportexport is only linked where existinginput-review functionality genuinely exists; no fakeShare or fullresultreport action was added. No M06 reporting implementation began.

No persistentPostgreSQL modification, commit,push or deployment occurred. Review this prototype and its recording before accepting the visualdesign or authorizing another milestone.
