import { useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { type SceneMode, type TelemetryPoint, TELEMETRY_STATIONS } from "./types";

interface SubseaPipelineProps {
  mode: SceneMode;
  activeStationId?: string | undefined;
  onSelectStation?: (station: TelemetryPoint) => void;
}

export function SubseaPipeline({ mode, activeStationId, onSelectStation }: SubseaPipelineProps) {
  // Define the central spline path of the subsea pipeline across the seabed
  const curve = useMemo(() => {
    return new THREE.CatmullRomCurve3([
      new THREE.Vector3(-22, 0.4, 9.5),
      new THREE.Vector3(-14, 0.3, 6.0),
      new THREE.Vector3(-6, -0.2, 2.5),
      new THREE.Vector3(0, -0.6, 0.0),
      new THREE.Vector3(7, -0.2, -2.8),
      new THREE.Vector3(14, 0.2, -6.0),
      new THREE.Vector3(22, 0.6, -9.5),
    ]);
  }, []);

  // Main 28-inch insulated pipe geometry
  const pipeGeometry = useMemo(() => {
    return new THREE.TubeGeometry(curve, 180, 0.38, 24, false);
  }, [curve]);

  // Digital twin internal fluid core geometry
  const coreGeometry = useMemo(() => {
    return new THREE.TubeGeometry(curve, 160, 0.26, 18, false);
  }, [curve]);

  // Generate field joint rings, sacrificial anodes, and support locations along the spline
  const { fieldJoints, anodes, supports } = useMemo(() => {
    const joints: { position: THREE.Vector3; tangent: THREE.Vector3; rotation: THREE.Euler }[] = [];
    const anodeList: { position: THREE.Vector3; rotation: THREE.Euler }[] = [];
    const supportList: { position: THREE.Vector3 }[] = [];

    const totalJoints = 32;
    for (let i = 1; i < totalJoints; i++) {
      const t = i / totalJoints;
      const pt = curve.getPointAt(t);
      const tangent = curve.getTangentAt(t);

      // Create rotation looking along tangent
      const dummy = new THREE.Object3D();
      dummy.position.copy(pt);
      dummy.lookAt(pt.clone().add(tangent));
      dummy.rotateX(Math.PI / 2);

      joints.push({
        position: pt,
        tangent,
        rotation: dummy.rotation.clone(),
      });

      // Anodes every 3rd joint
      if (i % 3 === 0) {
        anodeList.push({
          position: pt.clone(),
          rotation: dummy.rotation.clone(),
        });
      }

      // Concrete sleeper supports every 4th joint
      if (i % 4 === 1) {
        supportList.push({
          position: new THREE.Vector3(pt.x, pt.y - 0.5, pt.z),
        });
      }
    }

    return { fieldJoints: joints, anodes: anodeList, supports: supportList };
  }, [curve]);

  // Animated pulse / scan ring
  const scanRingRef = useRef<THREE.Mesh>(null);
  const fluidCoreRef = useRef<THREE.Mesh>(null);
  const particleGroupRef = useRef<THREE.Group>(null);

  // Internal multiphase flow particles in digital twin mode
  const internalParticles = useMemo(() => {
    const count = 280;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const speeds = new Float32Array(count);
    const offsets = new Float32Array(count);

    const safeColor = new THREE.Color("#00E5FF");
    const warningColor = new THREE.Color("#F59E0B");
    const criticalColor = new THREE.Color("#EF4444");

    for (let i = 0; i < count; i++) {
      const t = Math.random();
      offsets[i] = t;
      speeds[i] = 0.04 + Math.random() * 0.08;

      const pt = curve.getPointAt(t);
      // Small radial scatter inside pipe
      const rad = Math.random() * 0.18;
      const angle = Math.random() * Math.PI * 2;
      positions[i * 3] = pt.x + Math.cos(angle) * rad;
      positions[i * 3 + 1] = pt.y + Math.sin(angle) * rad;
      positions[i * 3 + 2] = pt.z;

      // Color based on progression (t: 0 = safe inlet, 1 = subcooled hydrate outlet)
      let c: THREE.Color;
      if (t < 0.45) {
        c = safeColor.clone().lerp(warningColor, t / 0.45);
      } else {
        c = warningColor.clone().lerp(criticalColor, (t - 0.45) / 0.55);
      }
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    return { geometry: geo, speeds, offsets };
  }, [curve]);

  useFrame((state, delta) => {
    // Animate scan ring along the spline
    if (scanRingRef.current) {
      const time = (state.clock.getElapsedTime() * 0.12) % 1;
      const pos = curve.getPointAt(time);
      const tangent = curve.getTangentAt(time);
      scanRingRef.current.position.copy(pos);
      scanRingRef.current.lookAt(pos.clone().add(tangent));
      scanRingRef.current.visible = mode === "digital-twin";
    }

    // Animate internal fluid particles
    if (particleGroupRef.current && internalParticles.geometry) {
      const posAttr = internalParticles.geometry.attributes["position"] as THREE.BufferAttribute;
      const positions = posAttr.array as Float32Array;

      for (let i = 0; i < internalParticles.offsets.length; i++) {
        const offset = internalParticles.offsets[i];
        const speed = internalParticles.speeds[i];
        if (offset === undefined || speed === undefined) continue;

        const nextOffset = (offset + speed * delta * 0.5) % 1;
        internalParticles.offsets[i] = nextOffset;
        const pt = curve.getPointAt(nextOffset);
        const tangent = curve.getTangentAt(nextOffset);
        const normal = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();

        const rad = 0.12;
        const phase = i * 0.4;
        positions[i * 3] = pt.x + normal.x * Math.cos(phase) * rad;
        positions[i * 3 + 1] = pt.y + Math.sin(phase) * rad;
        positions[i * 3 + 2] = pt.z + normal.z * Math.cos(phase) * rad;
      }
      posAttr.needsUpdate = true;
    }
  });

  const isDigital = mode === "digital-twin";

  return (
    <group name="subsea-pipeline-assembly">
      {/* 1. Main Pipeline Tube */}
      <mesh geometry={pipeGeometry} castShadow receiveShadow>
        <meshStandardMaterial
          color={isDigital ? "#0A2540" : "#1B2A38"}
          roughness={isDigital ? 0.2 : 0.65}
          metalness={isDigital ? 0.9 : 0.4}
          transparent={isDigital}
          opacity={isDigital ? 0.42 : 1.0}
          wireframe={false}
        />
      </mesh>

      {/* Subtle holographic wireframe overlay when in Digital Twin mode */}
      {isDigital && (
        <mesh geometry={pipeGeometry}>
          <meshBasicMaterial color="#00E5FF" wireframe opacity={0.16} transparent />
        </mesh>
      )}

      {/* 2. Field Joint Rings (Heat-shrink sleeves) */}
      {fieldJoints.map((fj, idx) => (
        <mesh key={`fj-${idx}`} position={fj.position} rotation={fj.rotation}>
          <cylinderGeometry args={[0.405, 0.405, 0.22, 20]} />
          <meshStandardMaterial
            color={isDigital ? "#00A6A6" : "#0E1822"}
            roughness={0.7}
            metalness={isDigital ? 0.7 : 0.2}
            transparent={isDigital}
            opacity={isDigital ? 0.6 : 1.0}
          />
        </mesh>
      ))}

      {/* 3. Cathodic Protection Zinc Anode Bracelets */}
      {anodes.map((anode, idx) => (
        <group key={`anode-${idx}`} position={anode.position} rotation={anode.rotation}>
          {/* Anode collar clamp */}
          <mesh>
            <cylinderGeometry args={[0.435, 0.435, 0.35, 16]} />
            <meshStandardMaterial
              color={isDigital ? "#38BDF8" : "#94A3B8"}
              roughness={0.25}
              metalness={0.88}
            />
          </mesh>
          {/* Anode bonding wire strap */}
          <mesh position={[0, 0.22, 0]}>
            <boxGeometry args={[0.08, 0.08, 0.42]} />
            <meshStandardMaterial color="#E2E8F0" metalness={0.9} roughness={0.2} />
          </mesh>
        </group>
      ))}

      {/* 4. Concrete Mattress / Saddle Supports */}
      {supports.map((sup, idx) => (
        <group key={`sup-${idx}`} position={sup.position}>
          {/* Lower concrete mudmat sleeper */}
          <mesh position={[0, -0.15, 0]}>
            <boxGeometry args={[1.4, 0.28, 1.6]} />
            <meshStandardMaterial color="#2B3945" roughness={0.9} metalness={0.1} />
          </mesh>
          {/* Pipeline saddle cradle */}
          <mesh position={[0, 0.08, 0]}>
            <cylinderGeometry args={[0.48, 0.52, 0.2, 16, 1, false, Math.PI, Math.PI]} />
            <meshStandardMaterial color="#1E293B" roughness={0.8} metalness={0.3} />
          </mesh>
        </group>
      ))}

      {/* 5. Subsea Telemetry Stations / Sensor Collars */}
      {TELEMETRY_STATIONS.map((station) => {
        const isActive = activeStationId === station.id;
        const statusColor =
          station.status === "safe"
            ? "#00E5FF"
            : station.status === "advisory"
              ? "#F59E0B"
              : "#EF4444";

        return (
          <group
            key={station.id}
            position={station.position}
            onClick={(e) => {
              e.stopPropagation();
              onSelectStation?.(station);
            }}
          >
            {/* Clamped instrumentation housing */}
            <mesh>
              <cylinderGeometry args={[0.46, 0.46, 0.48, 24]} />
              <meshStandardMaterial
                color={isActive ? "#0284C7" : "#0F172A"}
                metalness={0.8}
                roughness={0.3}
                emissive={isActive ? statusColor : "#000000"}
                emissiveIntensity={isActive ? 0.3 : 0}
              />
            </mesh>

            {/* Diagnostic LED Telemetry Ring */}
            <mesh position={[0, 0.12, 0]}>
              <torusGeometry args={[0.47, 0.03, 12, 24]} />
              <meshBasicMaterial color={statusColor} />
            </mesh>

            {/* Sensor Transmitter Pod */}
            <mesh position={[0, 0.58, 0]}>
              <boxGeometry args={[0.24, 0.32, 0.24]} />
              <meshStandardMaterial color="#1E293B" metalness={0.6} roughness={0.4} />
            </mesh>

            {/* Pulsing Beacon Light */}
            <pointLight
              color={statusColor}
              intensity={isActive ? 2.5 : 1.2}
              distance={4.5}
              decay={2}
            />
          </group>
        );
      })}

      {/* 6. PLEM (Pipeline End Manifold) at line termination */}
      <group position={[21.5, 0.2, -9.8]} rotation={[0, -Math.PI / 4, 0]}>
        {/* Structural mudmat */}
        <mesh position={[0, -0.3, 0]}>
          <boxGeometry args={[4.2, 0.2, 3.8]} />
          <meshStandardMaterial color="#1E293B" roughness={0.8} metalness={0.2} />
        </mesh>

        {/* Tubular crash protection frame (Industrial Yellow / Deep Sea Blue) */}
        <mesh position={[0, 0.8, 0]}>
          <boxGeometry args={[3.8, 1.8, 3.4]} />
          <meshStandardMaterial color="#0284C7" roughness={0.4} metalness={0.7} wireframe />
        </mesh>

        {/* Manifold Header Piping */}
        <mesh position={[0, 0.6, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.3, 0.3, 2.8, 16]} />
          <meshStandardMaterial color="#334155" roughness={0.4} metalness={0.8} />
        </mesh>

        {/* Valve Handwheels / ROV docking buckets */}
        {[-0.8, 0, 0.8].map((xOffset, i) => (
          <group key={`valve-${i}`} position={[xOffset, 1.1, 0.3]}>
            <cylinderGeometry args={[0.14, 0.14, 0.2, 12]} />
            <meshStandardMaterial color="#F59E0B" metalness={0.7} roughness={0.3} />
          </group>
        ))}
      </group>

      {/* 7. Digital Twin Core & Multiphase Particles */}
      {isDigital && (
        <>
          {/* Glowing internal fluid core */}
          <mesh ref={fluidCoreRef} geometry={coreGeometry}>
            <meshStandardMaterial
              color="#00A6A6"
              emissive="#005B66"
              emissiveIntensity={0.6}
              transparent
              opacity={0.45}
              roughness={0.1}
            />
          </mesh>

          {/* Multiphase Flow Particles (Gas/Condensate/Water streamlines) */}
          <group ref={particleGroupRef}>
            <points geometry={internalParticles.geometry}>
              <pointsMaterial
                size={0.09}
                vertexColors
                transparent
                opacity={0.85}
                blending={THREE.AdditiveBlending}
              />
            </points>
          </group>
        </>
      )}

      {/* 8. Volumetric Scan Ring (Sweeping down pipeline in Digital Twin Mode) */}
      <mesh ref={scanRingRef} visible={isDigital}>
        <torusGeometry args={[0.55, 0.04, 16, 32]} />
        <meshBasicMaterial color="#00E5FF" transparent opacity={0.85} />
      </mesh>
    </group>
  );
}
