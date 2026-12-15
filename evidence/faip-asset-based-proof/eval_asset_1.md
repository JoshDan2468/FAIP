# Evaluation — Attempt 1

## Overall Verdict: NEEDS REVISION

## Overall Assessment
The hybrid Blender/GLB proof is a real strategy change and preserves the usable results page. Detailed flanges, bolt patterns, saddles and valve trees, a visible longitudinal opening, scanned rocks and photographic seabed materials now render interactively. It does not yet meet the supplied reference quality: surfaces remain uniformly clean, the water is a plain blue field with a distinct ground horizon, and the foreground composition lacks the reference's continuous industrial depth and authored material detail.

## Scores
| Criterion | Score | Status | Weight | Notes |
|-----------|-------|--------|--------|-------|
| Design Quality | 1/3 | FAIL | HIGH | Results UI is coherent, but the main visual deliverable still reads as a clean technical demonstration rather than the reference's realistic subsea assembly. |
| Originality | 2/3 | PASS | HIGH | Custom Blender valve assemblies, layered jackets and a hybrid saved-dimension core demonstrate deliberate production changes rather than another lighting-only adjustment. |
| Craft | 1/3 | PASS | MEDIUM | Clean UI hierarchy and legible actual results. Near saddle foot is clipped at the desktop viewport bottom; cross-section layers remain flat and uniform. |
| Functionality | 2/3 | PASS | MEDIUM | Real browser cutaway, external and transverse views load; controls remain accessible; optional information does not obstruct scene. Desktop actual result/chart/conditions are immediately present. |

## Browser inspection
Fresh independent named browser session `faip-proof-evaluation`, actual fixture login, 1672×941 desktop, 768×1024 tablet and 375×812 mobile. Waited for `canvas.dataset.assetProof=loaded` and mode transition settling before screenshots. Source edits were not made. The final inspection includes the newly integrated scanned coast rock outcrops. Screenshots: `evaluation-desktop.png`, `evaluation-external.png`, `evaluation-section.png`, `evaluation-tablet.png`, `evaluation-mobile.png`, `evaluation-mobile-scene.png`.

## What's Working Well
- Dedicated results page retains actual risk, severity, subcooling with unit warning, transient chart and submitted values together on desktop.
- Cutaway mode now displays the bore and layered opening. External and transverse controls function.
- Valve trees include wheels, side connectors, bent lines and bolted bodies; collars and supports have meaningful mechanical detail.
- Optional properties/layer information is outside the viewport. Concise illustrative geometry and research warnings remain visible.
- Tablet/mobile stack remains readable without a tab prerequisite to load 3D; mode controls wrap usefully.

## Issues Found
### Issue 1: Uniform, unweathered material finish
- **What**: Yellow coating has a continuous smooth gold gradient, steel is broad polished bands, and layer cut edges lack convincing material grain. Close inspection exposes simple uniform surfaces despite the richer geometry.
- **Where**: Foreground jacket, cutaway edges, bolted collars and transverse layer slice.
- **Why it matters**: The references rely heavily on subtle surface wear, coating thickness, roughness variation, machined highlights and material-specific microdetail.
- **Suggested fix**: Use an artist-authored or carefully curated UV-material set with baked normals/AO and distinct paint/metal/insulation roughness, controlled wear and edge detail. Do not apply generic diamond-plate normals to all surfaces.

### Issue 2: Underwater environment remains a plain stage
- **What**: A broad uniform blue field meets the seabed at a horizon; no visible depth-dependent light pattern or water surface contributes the reference atmosphere. Scanned rocks help grounding but do not close this gap.
- **Where**: Upper half and far distance of the viewport.
- **Why it matters**: The supplied references feel submerged through depth, light attenuation, suspended detail and layered infrastructure; the proof still resembles equipment on a textured stage.
- **Suggested fix**: Build one authored subsea environment and lighting/material pass, with physically restrained atmospheric depth, contact integration and optional subtle particles/caustics that remain illustrative. Establish a quality/performance budget before expanding scene scope.

### Issue 3: Desktop near support is cropped
- **What**: The closest support foot is cut by the bottom viewport edge; valve tree at left can be clipped. The foreground pipe occupies roughly half the scene width rather than the requested dominant reference composition.
- **Where**: Desktop default cutaway and external view.
- **Why it matters**: This weakens the carefully framed engineering assembly and makes the zoom adjustment look accidental.
- **Suggested fix**: Author the camera and assembly composition together, preserving the full near support while bringing the pipeline diagonally across more of the frame. Avoid indiscriminate distance multipliers.

## Priority Fixes for Next Attempt
1. Treat this as a successful technical asset-loading proof, not final visual acceptance. Obtain one credible authored pipeline material/assembly set before further full implementation.
2. Use that set in a single representative subsea composition with cohesive water, ground contact, supports and material treatment; compare the fully loaded browser scene against the reference before broad integration.
3. Adjust the camera composition to retain the foreground support and pipe silhouette; preserve current results layout, actual values and scientific disclosures.

## Should the next attempt REFINE or PIVOT?
REFINE the asset-based production strategy; it is technically viable and materially different from the previous pure procedural scene. Pivot away from treating generated geometry alone as sufficient for reference-level realism. The remaining gap is authored materials, environmental art direction and composition, rather than authentication, model execution or database architecture. Do not claim that another small lighting change will resolve it.
