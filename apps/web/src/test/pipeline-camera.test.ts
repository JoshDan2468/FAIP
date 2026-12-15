import {
  illustrativeAssemblyLayers,
  pipelineModeSections,
  toPipelineDisplayGeometry,
} from "@/components/app/pipeline-display-geometry";
import { describe, expect, it } from "vitest";
import {
  cameraTransitionDuration,
  easeCameraTransition,
  fitCameraToBounds,
  interpolatePoint,
  syncOrbitControlsTarget,
} from "@/components/app/pipeline-camera";

const savedGeometryBounds = {
  min: { x: -4, y: -0.52, z: -0.52 },
  max: { x: 4, y: 0.52, z: 0.52 },
};

describe("pipeline camera fitting", () => {
  it("fits the actual rendered bounds into a narrow viewport with orbit margin", () => {
    const narrow = fitCameraToBounds(
      savedGeometryBounds,
      { width: 320, height: 220, verticalFovDegrees: 35 },
      "external",
    );
    const desktop = fitCameraToBounds(
      savedGeometryBounds,
      { width: 1440, height: 430, verticalFovDegrees: 35 },
      "external",
    );

    expect(narrow.target).toEqual({ x: 0, y: 0, z: 0 });
    expect(narrow.distance).toBeGreaterThan(desktop.distance);
    expect(narrow.distance).toBeGreaterThan(4);
  });

  it("frames different saved display bounds independently", () => {
    const compactAsset = fitCameraToBounds(
      { min: { x: -2.25, y: -0.34, z: -0.34 }, max: { x: 2.25, y: 0.34, z: 0.34 } },
      { width: 1280, height: 430, verticalFovDegrees: 35 },
      "external",
    );
    const largerAsset = fitCameraToBounds(
      savedGeometryBounds,
      { width: 1280, height: 430, verticalFovDegrees: 35 },
      "external",
    );

    expect(largerAsset.distance).toBeGreaterThan(compactAsset.distance);
  });

  it("uses an elevated cutaway angle and an end-on transverse angle", () => {
    const external = fitCameraToBounds(
      savedGeometryBounds,
      { width: 800, height: 390, verticalFovDegrees: 35 },
      "external",
    );
    const cutaway = fitCameraToBounds(
      savedGeometryBounds,
      { width: 800, height: 390, verticalFovDegrees: 35 },
      "cutaway",
    );
    const hydrate = fitCameraToBounds(
      savedGeometryBounds,
      { width: 800, height: 390, verticalFovDegrees: 35 },
      "hydrate",
    );

    expect(cutaway.position.y).toBeGreaterThan(external.position.y);
    expect(hydrate.position.y).toBeGreaterThan(external.position.y);
    const crossSection = fitCameraToBounds(
      savedGeometryBounds,
      { width: 800, height: 390, verticalFovDegrees: 35 },
      "cross-section",
    );
    expect(Math.abs(crossSection.position.x / crossSection.position.z)).toBeGreaterThan(5);
  });

  it("uses smooth camera transitions and honors reduced motion", () => {
    expect(cameraTransitionDuration(true)).toBe(0);
    expect(cameraTransitionDuration(false)).toBeGreaterThan(0);
    expect(easeCameraTransition(0)).toBe(0);
    expect(easeCameraTransition(1)).toBe(1);
    expect(easeCameraTransition(0.5)).toBe(0.5);
    expect(easeCameraTransition(0.75)).toBeGreaterThan(easeCameraTransition(0.5));
  });

  it("re-centers the OrbitControls target and persists the fitted view after a pan", () => {
    const state = { target: { x: 8, y: 3, z: -4 }, updates: 0, saves: 0 };
    const controls = {
      target: {
        set(x: number, y: number, z: number) {
          state.target = { x, y, z };
        },
      },
      update() {
        state.updates += 1;
      },
      saveState() {
        state.saves += 1;
      },
    };

    const interpolatedTarget = interpolatePoint(state.target, { x: 0, y: 0, z: 0 }, 0.5);
    expect(interpolatedTarget).toEqual({ x: 4, y: 1.5, z: -2 });
    syncOrbitControlsTarget(controls, { x: 0, y: 0, z: 0 }, true);

    expect(state.target).toEqual({ x: 0, y: 0, z: 0 });
    expect(state.updates).toBe(1);
    expect(state.saves).toBe(1);
  });
});

describe("pipeline display constructions", () => {
  it("uses a continuous external tube, a central longitudinal window and a separate short transverse slice", () => {
    const geometry = toPipelineDisplayGeometry({
      lengthM: 12000,
      outerDiameterMm: 323.9,
      wallThicknessMm: 20,
    });
    const external = pipelineModeSections(geometry, "external"),
      cutaway = pipelineModeSections(geometry, "cutaway"),
      cross = pipelineModeSections(geometry, "cross-section");
    expect(external).toEqual([{ length: geometry.length, x: 0, open: false }]);
    expect(cutaway).toHaveLength(3);
    expect(cutaway.filter((piece) => piece.open)).toHaveLength(1);
    expect(cutaway[0]?.length).toBeLessThan(geometry.length);
    expect(cutaway.filter((piece) => !piece.open)).toHaveLength(2);
    expect(cross).toHaveLength(1);
    expect(cross[0]?.length).toBeLessThan(geometry.outerRadius);
    expect(cross[0]?.open).toBe(false);
  });
});

it("keeps authored sample layer geometry separate from actual saved steel dimensions", () => {
  const steel = toPipelineDisplayGeometry({
    lengthM: 12000,
    outerDiameterMm: 323.9,
    wallThicknessMm: 20,
  });
  const before = { ...steel };
  const layers = illustrativeAssemblyLayers(steel);
  expect(layers.map((layer) => layer.name)).toEqual(["insulation", "armour", "jacket"]);
  expect(steel).toEqual(before);
  expect(layers[0]!.innerRadius).toBeGreaterThan(steel.outerRadius);
  expect(layers.every((layer) => layer.outerRadius > layer.innerRadius)).toBe(true);
  const transverse = layers.map((layer) =>
    pipelineModeSections({ ...steel, outerRadius: layer.outerRadius }, "cross-section"),
  );
  expect(transverse.every((parts) => parts.length === 1 && parts[0]!.length < steel.length)).toBe(
    true,
  );
});
