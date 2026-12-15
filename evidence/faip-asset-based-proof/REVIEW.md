# FAIP — Asset-based visualization proof

29 November 2026. **Proof completed; mandatory visual target not yet met.** No claim of visual acceptance or completion of M05 is made.

The working dedicated results route and automatic results navigation remain intact. The existing viewer used runtime procedural assemblies. This proof adds Blender-authored GLBs to the same Three.js/React Three Fiber Canvas, camera, controls and error boundary. The runtime steel wall and bore still use saved asset dimensions through the existing display transform. Added construction and scenery are illustrative. Actual model outputs, chart data and immutable submitted inputs remain separate.

## Review evidence

- [Side-by-side reference comparison](reference-comparison.png)
- [Fully loaded desktop results](final-desktop.png) and [full page](final-full-page.png)
- [Expanded interactive scene](final-fullscreen.png)
- [External view](final-external.png), [transverse section](final-section.png)
- [32-second browser recording](interactive-proof.mp4): rotation, reset, mode changes and expanded inspection
- [Mobile](evaluation-mobile.png), [tablet](evaluation-tablet.png)
- [Persisted assessment values](persisted-analysis.json), [browser performance](performance-final.json)

Screenshots are actual browser captures after GLB/PBR loading. The comparison is an evidence montage only; reference images are not used as application backgrounds.

## Assets and licences

| Asset | Source and licence | Use |
|---|---|---|
| Valve tree, collar/saddle, external/cutaway/transverse jacket | Original Blender Python geometry generated for FAIP; source and redistribution statement in `apps/web/public/models/faip-proof/ASSET-LICENSE.md` | Six-sided fasteners/washers, bevelled flanges, valve blocks, handwheels, bent tubing, cables, supports and layered construction. Five GLBs total 4,905,700 bytes; 3–4 material batches each. |
| Coast Rocks 01 | [Poly Haven asset](https://polyhaven.com/a/coast_rocks_01), [CC0 licence](https://polyhaven.com/license) | Genuine scanned scenery, optimized in Blender to 17,999 triangles, 566,492-byte GLB, embedded 512px PBR maps. Photography/processing Rob Tuytel; cleanup Rico Cilliers. |
| Coast Sand 01 | [Poly Haven asset](https://polyhaven.com/a/coast_sand_01), same CC0 licence | 1K diffuse, OpenGL normal and roughness maps on gently displaced terrain. |
| Metal Plate | [Poly Haven asset](https://polyhaven.com/a/metal_plate), same CC0 licence | 1K normal/roughness maps at restrained strength on illustrative steel accessories. Not a saved material specification. |

Poly Haven explicitly permits commercial use, modification and redistribution, including raw assets in products. Source URLs, SHA-256 checksums, downloaded source files, editable `.blend` files and optimization/GLB validation reports are retained in this evidence folder and the public asset manifests. Blender **5.1.2** was found at `C:/Program Files/Blender Foundation/Blender 5.1/blender.exe`; background Python generation/export succeeded.

[ambientCG Rock 026](https://ambientcg.com/view?id=Rock026) was investigated; its [CC0 terms](https://docs.ambientcg.com/license/) permit commercial redistribution. It was not incorporated because the selected Poly Haven scan already supplies actual rock geometry. A [Sketchfab subsea tree candidate](https://sketchfab.com/3d-models/subsea-xmas-tree-5acfc869c0e74ebebb1b5cfcc105830e) was found, but its page returned HTTP 403; download availability and item-specific licence could not be verified, so it was not incorporated. Additional downloaded material candidates are retained under `material-candidates/`, outside public application assets. No assets were purchased, provider introduced or dependency installed.

## Files changed for this proof

| Files | Reason |
|---|---|
| `apps/web/src/components/app/AssetBasedPipelineScene.tsx` | Local GLB/PBR loading, photographic terrain, scanned outcrops, illustrative industrial equipment and sanitized frame metrics. |
| `apps/web/src/components/app/PipelineScene.tsx` | Analysis-only hybrid assembly branch, loading-aware camera refit and closer desktop framing; existing general explorer retained. |
| `apps/web/src/components/app/AnalysisPipelinePanel.tsx` | Default longitudinal cutaway; layer legend moved into a collapsed information panel. |
| `apps/web/src/test/analysis-visualization.test.tsx` | Default cutaway and collapsed-legend regression assertions. |
| `scripts/assets-generation/build_faip_industrial.py`, `build_coast_rocks.py`, `verify_glb.py`, `verify_cutaway.py` | Reproducible Blender authoring, scanned-rock optimization and geometry validation. |
| `apps/web/public/models/faip-proof/`, `apps/web/public/textures/faip-proof/` | Local model/material files and provenance/licence manifests. |
| `evidence/faip-asset-based-proof/` | Captures, comparison, recording, authoring sources, validation and review report. |

No predictive model, authentication, execution authorization, database architecture or persistent database changes. No commit, push or deployment.

## Verification and performance

| Check | Actual result |
|---|---|
| Web regression suite | **192 tests passed, 26 files.** Existing React act/Recharts/JSPDF diagnostic warnings remain. |
| Focused visualization/explorer/camera tests | **18 passed.** |
| Web TypeScript | Passed, `tsc --noEmit`; log `typecheck.log`. |
| Changed-source ESLint | Passed; log `lint-changed.log`. Repository-wide lint was not rerun. |
| Web build | Passed; log `build-final.log`; existing bundler directive/chunk diagnostics remain. |
| GLB integrity | Binary headers/lengths, UVs, bounds and material batches checked. Actual indexed cutaway geometry confirms the camera-facing opening. Reports under `source/`. |
| Browser controls | External/cutaway/transverse, rotate, reset and expanded inspection exercised; no browser page errors reported. |
| Actual persisted results | Fresh authorized baseline assessment executed by the existing worker/private Python service in a disposable fixture; completed results show MEDIUM, raw severity 0.2049, hydrate detected, raw max subcooling 24 and 100 transient samples. No units or spatial predictions added. |
| Rendering sample | AMD Radeon integrated GPU through ANGLE/D3D11; desktop 1672×941, canvas 1088×320. Five-second sample including a two-second drag: 300 browser animation frames, mean interval 16.66 ms, p95 16.8 ms, none over 33 ms. This is browser scheduling evidence, not a portable GPU benchmark. |
| Scene workload | Sampled 80 draw calls / 674,278 submitted triangles across render passes including shadows; 20 textures. Counts vary with camera and mode. Demand rendering stops continuous scene redraw when idle. |

Local asset resource requests were measured on loopback with warm/revalidated caches. They do not establish cold-load or internet delivery performance. Mobile visual captures are available; mobile GPU performance and context-loss/load-failure injection were not tested in this proof. Backend security regression suites were not rerun because no backend logic changed; existing execution restrictions were used, not bypassed.

## Visual verdict and concrete next step

Independent evaluation: **NEEDS REVISION**. The hybrid strategy is technically feasible and more detailed, but the supplied rendering quality is not achieved. Coating is too uniform, layers lack authored surface detail, the water reads as a plain blue horizon, and the nearest support is clipped in the desktop composition. Water-surface caustics, particles and a convincing underwater volume are not implemented. The photo references' repeated pipeline route and infrastructure composition are also not reproduced.

There is no Blender/export/WebGL blocker. The missing deliverable is a cohesive art asset with authored UVs, baked edge wear/AO/normal detail, differentiated coating/metal/insulation materials and an underwater environment. The investigated industrial download could not be licence-verified; automatic mesh generation alone has not supplied that finish.

Recommended next proof: author one complete foreground pipeline module and matching valve tree in Blender, with dedicated 2K PBR bakes, restrained surface wear and a designed underwater scene; optimize to GLB and test that single composition in this existing viewer. A 3D artist can produce this using the retained editable sources and CC0 scan/material library. Alternatively, the owner can nominate a commercially redistributable industrial asset pack for licence review; no purchase or incorporation is authorized by this report. Obtain visual approval of that proof before further integration. Do not continue a cycle of minor lighting/material-factor adjustments to the present meshes.

## Running manual review

- Login: **http://127.0.0.1:57749/login**
- Results: **http://127.0.0.1:57749/app/workspaces/0c9845fe-8a3e-46e5-954b-829c0970963a/results/c2bbb616-41ce-4dd3-aee4-d3fb14debdea**
- Disposable QA account: `qa-owner@faip.example` / `Local-QA-password-2026!` (actual Better Auth login, no platform administrator privilege).
- Open results, inspect default cutaway, rotate/zoom, choose external and cross-section, expand inspection, and open the optional properties/legend panel. Compare actual values/chart/input data with the saved assessment evidence.

Frontend, API, isolated PostgreSQL and private inference service remain running. The existing disposable launcher has an eight-hour lifetime, approximately until **10:08 WAT on 29 November 2026**; services can also stop if the host sleeps or exits. This is a new disposable visual-review fixture, not recovery or replacement of a persistent database. Email remains isolated local capture.

Stopped at the requested rendering-proof gate. M05 visual acceptance remains outstanding; M06 has not begun.

