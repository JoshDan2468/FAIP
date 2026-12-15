# M05 scoped integration plan
Retain M04 persisted results and immutable input snapshot. Reuse Recharts actual100point time series and existing PipelineViewport/PipelineScene/OrbitControls. Completed analysis gains overview/charts/associated3D/inputs/limitations navigation. Associated asset is fetched through existing authorized endpoint and validated against org/project/asset; no reselect or new execution call. Its current saved revision is explicitly distinguished from assessment-time input snapshot. Only external/cutaway schematic modes, no invented hydrate deposits/spatial outputs. Expanded view uses existing dialog, not a second engine.

Files: AssessmentResults.tsx, PipelineAssetExplorer.tsx reusable exports, new AnalysisPipelinePanel.tsx, focused frontend tests. No backend/schema/scientific gate/model/dependency changes.

Invariants: immutable result/input pairing, tenant permissions server-side, no model rerun for viewing, stale asset response cancellation, meaningful loading/failure/fallback. Regression risks: WebGL failure, narrow layout, associated asset edits/deletion and stale responses, reused viewport causing legacy explorer regressions.

M06 preparation: existing assessment-review PDF can consume safe persisted result projection, immutable inputs and authorized current asset with revision label. Chart/schematic capture must include current viewport and schematic/unit limitations. No prediction-report control is added in M05.
