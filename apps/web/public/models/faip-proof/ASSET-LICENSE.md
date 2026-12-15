# Original FAIP illustrative asset library

These five GLB files were generated specifically for this FAIP proof using the accompanying Blender Python source. They contain no downloaded or third-party mesh geometry. They may be used, modified and redistributed with the FAIP application. This statement covers these original meshes and their simple generated material definitions, not separately downloaded texture maps.

Source: `scripts/assets-generation/build_faip_industrial.py`.
Authoring runtime: Blender 5.1.2, background Python.

All equipment, supports, coating and insulation construction is illustrative. It is not a surveyed asset, approved engineering drawing, spatial model prediction, or assertion about saved pipeline construction. No hydrate geometry or spatial model output is embedded.

## Integration contract

- Pipeline axis: glTF +X; pipe centre at Y=Z=0.
- Jacket nominal inner radius: 1; outer radius: 1.27. Scale against the renderer's illustrative jacket radius.
- `jacket-external.glb`: length 8, closed concentric jacket.
- `jacket-cutaway.glb`: length 8, longitudinal opening centred between glTF +Y and +Z, full end cuffs.
- `jacket-section.glb`: length 0.65, transverse layered slice.
- `collar-saddle.glb`: nominal clear bore radius 1, outer flange radius 1.24, centred at pipe origin. Feet extend to approximately Y=-1.96; scale with jacket radius and position along X.
- `manifold.glb`: upright glTF +Y; base at Y=0, approximate height 5.65 and width 5.6. Background illustrative subsea equipment, not actual saved asset properties.
- Batched material names: `FAIP_PaintedYellow`, `FAIP_Steel`, `FAIP_DarkSteel`, `FAIP_Insulation`, `FAIP_Rubber` (only used materials appear per file).
- UVs: Blender smart projected islands, available for local PBR maps. Metallic/roughness factors are already supplied.

The pipeline jacket is separate from the runtime dimension-driven steel core and bore. Do not treat the illustrative jacket dimensions as submitted engineering input.
