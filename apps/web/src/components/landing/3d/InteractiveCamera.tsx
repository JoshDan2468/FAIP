import { useEffect, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { type SceneMode, type TelemetryPoint } from "./types";

interface InteractiveCameraProps {
  mode: SceneMode;
  activeStation: TelemetryPoint | null;
  scrollProgress: number; // 0 to 1
}

export function InteractiveCamera({ mode, activeStation, scrollProgress }: InteractiveCameraProps) {
  const { camera } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);

  // Target vectors for smooth interpolation
  const desiredCamPos = useRef(new THREE.Vector3(0, 4.5, 11));
  const desiredLookAt = useRef(new THREE.Vector3(0, -0.2, 0));
  const currentLookAt = useRef(new THREE.Vector3(0, -0.2, 0));

  // Default story trajectory waypoints
  useEffect(() => {
    if (activeStation) {
      // Focus on active station
      desiredCamPos.current.set(...activeStation.cameraPosition);
      desiredLookAt.current.set(...activeStation.cameraTarget);

      if (controlsRef.current) {
        controlsRef.current.target.set(...activeStation.cameraTarget);
      }
    } else if (mode === "story") {
      // Travel along the pipeline according to scroll progress (0 to 1)
      // Interpolate from KP 12 (-12) to KP 24 (+14)
      const t = scrollProgress;
      const x = -14 + t * 28;
      const y = 3.5 - Math.sin(t * Math.PI) * 1.2;
      const z = 10 - t * 14;

      desiredCamPos.current.set(x, y, z);
      desiredLookAt.current.set(x + 2, -0.2, z - 6);

      if (controlsRef.current) {
        controlsRef.current.target.set(x + 2, -0.2, z - 6);
      }
    } else if (mode === "digital-twin") {
      // Wide isometric diagnostic viewpoint
      desiredCamPos.current.set(2, 6.5, 12);
      desiredLookAt.current.set(0, 0, 0);

      if (controlsRef.current) {
        controlsRef.current.target.set(0, 0, 0);
      }
    }
  }, [mode, activeStation, scrollProgress]);

  useFrame((_, delta) => {
    // If in inspect mode and no specific station was just clicked, let OrbitControls handle camera freely
    if (mode === "inspect" && !activeStation) {
      return;
    }

    // Smoothly interpolate camera position and look-at target with frame-rate independent damp
    const lerpFactor = Math.min(delta * 2.8, 1);
    camera.position.lerp(desiredCamPos.current, lerpFactor);

    currentLookAt.current.lerp(desiredLookAt.current, lerpFactor);
    camera.lookAt(currentLookAt.current);

    if (controlsRef.current) {
      controlsRef.current.target.copy(currentLookAt.current);
      controlsRef.current.update();
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      enabled={mode === "inspect"}
      enableDamping
      dampingFactor={0.06}
      minDistance={2.5}
      maxDistance={28}
      maxPolarAngle={Math.PI / 2.08} // Don't clip beneath seabed
      minPolarAngle={Math.PI / 8}
    />
  );
}
