import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

const ocean = "#071a24";

function UnderwaterWorld({ onUnavailable }: { onUnavailable: () => void }) {
  const { camera, gl } = useThree();
  const progress = useRef(0);
  const particles = useRef<THREE.Points>(null);
  const fish = useRef<THREE.Group>(null);
  const stones = useRef<THREE.InstancedMesh>(null);
  const pipeMaterial = useRef<THREE.MeshStandardMaterial>(null);
  const look = useMemo(() => new THREE.Vector3(0, 0, -9), []);
  const target = useMemo(() => new THREE.Vector3(), []);
  const curve = useMemo(
    () =>
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(16, 0, 16),
        new THREE.Vector3(12, 0.08, 5),
        new THREE.Vector3(9, 0, -10),
        new THREE.Vector3(6, 0.08, -30),
        new THREE.Vector3(3, 0.2, -60),
      ]),
    [],
  );
  const terrain = useMemo(() => {
    const geometry = new THREE.PlaneGeometry(100, 130, 45, 55);
    geometry.rotateX(-Math.PI / 2);
    const positions = geometry.getAttribute("position");
    const colors = new Float32Array(positions.count * 3);
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i),
        z = positions.getZ(i);
      positions.setY(i, -0.65 + Math.sin(x * 0.25 + z * 0.05) * 0.07 + Math.sin(z * 0.18) * 0.04);
      const sediment = 0.55 + (Math.sin(x * 0.47 + z * 0.17) + Math.cos(z * 0.31)) * 0.08;
      colors[i * 3] = sediment * 0.72;
      colors[i * 3 + 1] = sediment * 0.86;
      colors[i * 3 + 2] = sediment;
    }
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    return geometry;
  }, []);
  useLayoutEffect(() => {
    const transform = new THREE.Object3D();
    for (let i = 0; i < 70; i++) {
      const size = 0.12 + (Math.sin(i * 21.4) + 1) * 0.12;
      transform.position.set(8 + Math.sin(i * 17.4) * 13, -0.56, -6 + Math.cos(i * 7.1) * 33);
      transform.rotation.set(0.2, i * 1.9, 0.1);
      transform.scale.set(size * 1.8, size * 0.45, size);
      transform.updateMatrix();
      stones.current?.setMatrixAt(i, transform.matrix);
    }
    if (stones.current) stones.current.instanceMatrix.needsUpdate = true;
  }, []);
  const particleGeometry = useMemo(() => {
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(320 * 3);
    // Deterministic positions keep this decorative illustration stable between visits.
    for (let i = 0; i < 320; i++) {
      positions[i * 3] = Math.sin(i * 17.31) * 22;
      positions[i * 3 + 1] = (Math.sin(i * 9.7) + 1) * 6;
      positions[i * 3 + 2] = Math.cos(i * 4.13) * 35 - 12;
    }
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    return geometry;
  }, []);
  const joints = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => {
        const at = (i + 0.5) / 12;
        const tangent = curve.getTangentAt(at);
        return {
          position: curve.getPointAt(at),
          rotation: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), tangent),
        };
      }),
    [curve],
  );

  useEffect(() => {
    function updateScroll() {
      const available = document.documentElement.scrollHeight - window.innerHeight;
      progress.current = available > 0 ? Math.min(1, window.scrollY / available) : 0;
    }
    updateScroll();
    window.addEventListener("scroll", updateScroll, { passive: true });
    window.addEventListener("resize", updateScroll);
    return () => {
      window.removeEventListener("scroll", updateScroll);
      window.removeEventListener("resize", updateScroll);
    };
  }, []);

  useEffect(() => {
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 1.18;
    return () => {
      terrain.dispose();
      particleGeometry.dispose();
    };
  }, [gl, terrain, particleGeometry]);

  useEffect(() => {
    const canvas = gl.domElement;
    function contextLost(event: Event) {
      event.preventDefault();
      onUnavailable();
    }
    canvas.addEventListener("webglcontextlost", contextLost);
    return () => canvas.removeEventListener("webglcontextlost", contextLost);
  }, [gl, onUnavailable]);

  useFrame(({ clock }, delta) => {
    const time = clock.elapsedTime;
    const chapter = Math.sin(progress.current * Math.PI);
    target.set(11 - chapter * 5, 4.7 - chapter * 1.6, 18 - chapter * 7);
    target.x += Math.sin(time * 0.07) * 0.14;
    camera.position.lerp(target, 1 - Math.exp(-delta * 1.1));
    camera.lookAt(look);
    if (particles.current) particles.current.position.x = Math.sin(time * 0.025) * 0.6;
    if (fish.current) {
      fish.current.position.x = Math.sin(time * 0.04) * 6;
      fish.current.position.y = Math.sin(time * 0.12) * 0.18;
    }
    if (pipeMaterial.current) {
      pipeMaterial.current.emissiveIntensity = Math.max(0, chapter - 0.3) * 0.22;
    }
  });

  return (
    <>
      <color attach="background" args={[ocean]} />
      <fogExp2 attach="fog" args={[ocean, 0.032]} />
      <ambientLight intensity={0.65} color="#547887" />
      <hemisphereLight args={["#adcecd", "#1d333b", 1.4]} />
      <directionalLight position={[4, 18, -3]} intensity={3.5} color="#8abfc4" />
      <pointLight position={[12, 5, 8]} intensity={90} distance={30} color="#9bbcc4" />
      <mesh geometry={terrain} position={[0, 0, -20]}>
        <meshStandardMaterial color="#71828a" vertexColors roughness={0.98} />
      </mesh>
      <instancedMesh ref={stones} args={[undefined, undefined, 70]}>
        <icosahedronGeometry args={[1, 0]} />
        <meshStandardMaterial color="#40565d" roughness={0.98} />
      </instancedMesh>
      <mesh>
        <tubeGeometry args={[curve, 120, 0.53, 24, false]} />
        <meshStandardMaterial
          ref={pipeMaterial}
          color="#3b535c"
          metalness={0.45}
          roughness={0.64}
          emissive="#1a9c9d"
        />
      </mesh>
      {joints.map((joint, i) => (
        <group key={i} position={joint.position} quaternion={joint.rotation}>
          <mesh>
            <torusGeometry args={[0.548, 0.035, 8, 36]} />
            <meshStandardMaterial color="#789399" metalness={0.7} roughness={0.5} />
          </mesh>
          <mesh position={[0, 0, 0.08]}>
            <torusGeometry args={[0.544, 0.018, 6, 36]} />
            <meshStandardMaterial color="#26363c" roughness={0.9} />
          </mesh>
        </group>
      ))}
      <points ref={particles} geometry={particleGeometry}>
        <pointsMaterial color="#a0cccd" size={0.025} transparent opacity={0.3} depthWrite={false} />
      </points>
      <group ref={fish} position={[0, 0, 0]}>
        {[0, 1, 2, 3].map((i) => (
          <group
            key={i}
            position={[6 + i * 0.9, 4 + i * 0.24, -15 - i * 1.7]}
            rotation={[0, 0, 0.08]}
          >
            <mesh scale={[0.24, 0.065, 0.09]}>
              <sphereGeometry args={[1, 10, 6]} />
              <meshBasicMaterial color="#34515a" />
            </mesh>
            <mesh position={[-0.26, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
              <coneGeometry args={[0.085, 0.14, 3]} />
              <meshBasicMaterial color="#34515a" />
            </mesh>
          </group>
        ))}
      </group>
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[5 + i * 4, 10, -14 - i * 6]} rotation={[0.18, 0, -0.23]}>
          <cylinderGeometry args={[0.15, 2.2, 24, 12, 1, true]} />
          <meshBasicMaterial
            color="#94d5d3"
            transparent
            opacity={0.018}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
    </>
  );
}

export default function CinematicScene({
  active,
  onUnavailable,
}: {
  active: boolean;
  onUnavailable: () => void;
}) {
  return (
    <div style={{ position: "absolute", inset: 0 }}>
      <Canvas
        camera={{ position: [11, 4.7, 18], fov: 46, near: 0.2, far: 100 }}
        dpr={[1, 1.5]}
        frameloop={active ? "always" : "never"}
        gl={{ antialias: true, alpha: false, powerPreference: "low-power", stencil: false }}
      >
        <UnderwaterWorld onUnavailable={onUnavailable} />
      </Canvas>
    </div>
  );
}
