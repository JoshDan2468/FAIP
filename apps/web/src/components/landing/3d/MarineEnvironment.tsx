import { useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";

interface MarineEnvironmentProps {
  lightIntensityMultiplier?: number;
}

export function MarineEnvironment({ lightIntensityMultiplier = 1 }: MarineEnvironmentProps) {
  // Generate bathymetric seabed terrain with organic contours and trench depression
  const seabedGeometry = useMemo(() => {
    const width = 80;
    const height = 60;
    const segmentsW = 64;
    const segmentsH = 48;
    const geo = new THREE.PlaneGeometry(width, height, segmentsW, segmentsH);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes["position"] as THREE.BufferAttribute;
    const vertex = new THREE.Vector3();

    for (let i = 0; i < pos.count; i++) {
      vertex.fromBufferAttribute(pos, i);

      // Procedural bathymetric height calculation
      // Sinuous submarine trench depression near the center
      const trench = -Math.sin(vertex.x * 0.08) * 0.8 - Math.cos(vertex.z * 0.1) * 0.6;
      // Gentle continental slope
      const slope = -vertex.z * 0.04;
      // High-frequency sediment ripples
      const ripples = Math.sin(vertex.x * 0.4 + vertex.z * 0.3) * 0.12;

      // Base elevation
      const elevation = -1.2 + trench + slope + ripples;
      pos.setY(i, elevation);
    }

    geo.computeVertexNormals();
    return geo;
  }, []);

  // Marine Snow / Abyssal Particulates
  const { particleGeo, particleSpeeds } = useMemo(() => {
    const count = 1200;
    const positions = new Float32Array(count * 3);
    const speeds = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 60;
      positions[i * 3 + 1] = Math.random() * 10 - 2;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 40;

      speeds[i * 3] = (Math.random() - 0.5) * 0.008; // X current drift
      speeds[i * 3 + 1] = -0.004 - Math.random() * 0.006; // Y settling rate
      speeds[i * 3 + 2] = (Math.random() - 0.5) * 0.008; // Z drift
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    return { particleGeo: geo, particleSpeeds: speeds };
  }, []);

  const particlesRef = useRef<THREE.Points>(null);
  const spotlightRef = useRef<THREE.SpotLight>(null);

  useFrame((state, delta) => {
    // Animate marine snow drift
    if (particlesRef.current) {
      const posAttr = particlesRef.current.geometry.attributes["position"] as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const count = arr.length / 3;

      for (let i = 0; i < count; i++) {
        const idxX = i * 3;
        const idxY = i * 3 + 1;
        const idxZ = i * 3 + 2;

        const spdX = particleSpeeds[idxX] ?? 0;
        const spdY = particleSpeeds[idxY] ?? -0.005;
        const spdZ = particleSpeeds[idxZ] ?? 0;

        const curX = arr[idxX] ?? 0;
        const curY = arr[idxY] ?? 0;
        const curZ = arr[idxZ] ?? 0;

        let nextX = curX + spdX + Math.sin(state.clock.elapsedTime * 0.4 + i) * 0.001;
        let nextY = curY + spdY;
        const nextZ = curZ + spdZ;

        // Wrap around boundaries
        if (nextY < -2.2) {
          nextY = 8.0;
        }
        if (nextX > 30) nextX = -30;
        if (nextX < -30) nextX = 30;

        arr[idxX] = nextX;
        arr[idxY] = nextY;
        arr[idxZ] = nextZ;
      }
      posAttr.needsUpdate = true;
    }

    // Gentle sway of ROV inspection spotlight
    if (spotlightRef.current) {
      spotlightRef.current.position.x = Math.sin(state.clock.elapsedTime * 0.25) * 3;
    }
  });

  return (
    <group name="marine-environment">
      {/* 1. Bathymetric Seafloor */}
      <mesh geometry={seabedGeometry} receiveShadow>
        <meshStandardMaterial
          color="#06121E"
          roughness={0.92}
          metalness={0.08}
          flatShading={false}
        />
      </mesh>

      {/* 2. Marine Snow / Turbidity Floating Particles */}
      <points ref={particlesRef} geometry={particleGeo}>
        <pointsMaterial
          size={0.07}
          color="#A5F3FC"
          transparent
          opacity={0.4}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </points>

      {/* 3. Atmospheric Underwater Lighting Rig */}
      {/* Ambient abyssal depth light */}
      <ambientLight color="#041527" intensity={0.8 * lightIntensityMultiplier} />

      {/* Overhead ocean surface light with teal/cyan scatter */}
      <directionalLight
        color="#0EA5E9"
        intensity={1.2 * lightIntensityMultiplier}
        position={[0, 18, 5]}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={1}
        shadow-camera-far={35}
        shadow-camera-left={-25}
        shadow-camera-right={25}
        shadow-camera-top={20}
        shadow-camera-bottom={-20}
      />

      {/* ROV / Subsea Inspection Spotlight (focusing on the pipeline) */}
      <spotLight
        ref={spotlightRef}
        color="#E0F2FE"
        intensity={2.8 * lightIntensityMultiplier}
        position={[0, 7.5, 6]}
        target-position={[0, 0, 0]}
        angle={0.65}
        penumbra={0.7}
        distance={25}
        castShadow
      />

      {/* Distant deepwater fill light (dark navy rim light) */}
      <directionalLight
        color="#0284C7"
        intensity={0.6 * lightIntensityMultiplier}
        position={[-15, 6, -15]}
      />
    </group>
  );
}
