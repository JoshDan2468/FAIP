export type Bounds3 = {
  min: { x: number; y: number; z: number };
  max: { x: number; y: number; z: number };
};

export type CameraMode = "external" | "cutaway" | "cross-section" | "hydrate";

export type CameraFitPose = {
  position: { x: number; y: number; z: number };
  target: { x: number; y: number; z: number };
  distance: number;
};

export type Point3 = { x: number; y: number; z: number };

export type OrbitTargetControls = {
  target: { set(x: number, y: number, z: number): unknown };
  update(): unknown;
  saveState?(): void;
};

export function interpolatePoint(from: Point3, to: Point3, progress: number): Point3 {
  const amount = easeCameraTransition(progress);
  return {
    x: from.x + (to.x - from.x) * amount,
    y: from.y + (to.y - from.y) * amount,
    z: from.z + (to.z - from.z) * amount,
  };
}

export function syncOrbitControlsTarget(
  controls: OrbitTargetControls,
  target: Point3,
  saveState = false,
): void {
  controls.target.set(target.x, target.y, target.z);
  controls.update();
  if (saveState) controls.saveState?.();
}

const WORLD_UP = { x: 0, y: 1, z: 0 } as const;

function dot(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function normalize(value: { x: number; y: number; z: number }) {
  const length = Math.hypot(value.x, value.y, value.z) || 1;
  return { x: value.x / length, y: value.y / length, z: value.z / length };
}

function cross(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

/** Fits the rendered scene bounds into both viewport axes, with extra room for orbiting. */
export function fitCameraToBounds(
  bounds: Bounds3,
  viewport: { width: number; height: number; verticalFovDegrees: number },
  mode: CameraMode,
  margin = 1.1,
): CameraFitPose {
  const target = {
    x: (bounds.min.x + bounds.max.x) / 2,
    y: (bounds.min.y + bounds.max.y) / 2,
    z: (bounds.min.z + bounds.max.z) / 2,
  };
  const viewportWidth = Math.max(1, viewport.width);
  const viewportHeight = Math.max(1, viewport.height);
  const aspect = viewportWidth / viewportHeight;
  const halfVerticalFov = (Math.max(1, Math.min(120, viewport.verticalFovDegrees)) * Math.PI) / 360;
  const tanVertical = Math.tan(halfVerticalFov);
  const tanHorizontal = Math.max(0.001, tanVertical * aspect);
  const direction = normalize(
    mode === "external"
      ? { x: -0.85, y: 0.28, z: 1 }
      : mode === "cross-section"
        ? { x: -1, y: 0.13, z: 0.18 }
        : { x: -0.75, y: 0.32, z: 1 },
  );
  const forward = { x: -direction.x, y: -direction.y, z: -direction.z };
  const right = normalize(cross(forward, WORLD_UP));
  const cameraUp = normalize(cross(right, forward));

  let distance = 0;
  for (const x of [bounds.min.x, bounds.max.x]) {
    for (const y of [bounds.min.y, bounds.max.y]) {
      for (const z of [bounds.min.z, bounds.max.z]) {
        const relative = { x: x - target.x, y: y - target.y, z: z - target.z };
        const towardCamera = dot(relative, direction);
        distance = Math.max(
          distance,
          towardCamera + Math.abs(dot(relative, right)) / tanHorizontal,
          towardCamera + Math.abs(dot(relative, cameraUp)) / tanVertical,
        );
      }
    }
  }

  distance = Math.max(1.2, distance * Math.max(1, margin));
  return {
    target,
    distance,
    position: {
      x: target.x + direction.x * distance,
      y: target.y + direction.y * distance,
      z: target.z + direction.z * distance,
    },
  };
}

export function cameraTransitionDuration(prefersReducedMotion: boolean): number {
  return prefersReducedMotion ? 0 : 460;
}

export function easeCameraTransition(progress: number): number {
  const clamped = Math.max(0, Math.min(1, progress));
  return clamped * clamped * (3 - 2 * clamped);
}
