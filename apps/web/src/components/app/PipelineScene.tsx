import {
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
} from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import * as THREE from "three";
import { AssetBasedPipelineScene } from "./AssetBasedPipelineScene";
import {
  cameraTransitionDuration,
  easeCameraTransition,
  fitCameraToBounds,
  interpolatePoint,
  syncOrbitControlsTarget,
  type CameraMode,
} from "./pipeline-camera";
import {
  toPipelineDisplayGeometry,
  pipelineModeSections,
  illustrativeAssemblyLayers,
  type SavedPipelineDimensions,
} from "./pipeline-display-geometry";

export type HydrateStage = "none" | "early" | "progressive" | "severe";

export type PipelineSceneProps = {
  mode: CameraMode;
  selectedSection: number;
  hydrateStage: HydrateStage;
  savedDimensions: SavedPipelineDimensions | null;
  cameraResetVersion: number;
  onSelectSection(section: number): void;
  ariaLabel: string;
  analysis?: boolean;
  interactionMode?: "rotate" | "pan" | "zoom";
  /** Optional one-shot capture of the existing scene for an engineering report. */
  onReportCapture?: (image: string | null) => void;
};

type SceneContentProps = PipelineSceneProps & {
  onGeometryReady(group: THREE.Group): void;
};

export function HollowTube({
  length,
  outerRadius,
  innerRadius,
  open = false,
  x = 0,
  finish = "steel",
}: {
  length: number;
  outerRadius: number;
  innerRadius: number;
  open?: boolean;
  x?: number;
  finish?: "steel" | "insulation" | "armour" | "jacket";
}) {
  const brushed = useMemo(() => {
    const data = new Uint8Array(256 * 64 * 4);
    for (let y = 0; y < 64; y++)
      for (let x = 0; x < 256; x++) {
        const index = (y * 256 + x) * 4;
        const grain = ((x * 73 + y * 17) % 7) - 3;
        const value =
          finish === "armour"
            ? 115 + ((x + y) % 12 < 4 ? 55 : 0) + ((x - y + 256) % 12 < 4 ? 30 : 0)
            : finish === "insulation"
              ? 145 + ((x * 31 + y * 17 + x * y) % 47)
              : 150 + Math.sin(x * 1.7) * 2 + grain;
        data[index] = data[index + 1] = data[index + 2] = value;
        data[index + 3] = 255;
      }
    const texture = new THREE.DataTexture(data, 256, 64);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(2, 1);
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.needsUpdate = true;
    return texture;
  }, [finish]);
  useEffect(() => () => brushed.dispose(), [brushed]);
  const tones = {
    steel: { outside: "#9ca7b0", cut: "#c2c8cd", inside: "#66717c", metal: 0.88, rough: 0.56 },
    insulation: { outside: "#d8b15a", cut: "#dfbc69", inside: "#c3a058", metal: 0.08, rough: 0.92 },
    armour: { outside: "#69767a", cut: "#9aa5a6", inside: "#646f72", metal: 0.78, rough: 0.66 },
    jacket: { outside: "#b78c0a", cut: "#263849", inside: "#344951", metal: 0.16, rough: 0.53 },
  }[finish];
  const start = open ? Math.PI / 4 : 0,
    arc = open ? Math.PI * 1.5 : Math.PI * 2;
  const wall = outerRadius - innerRadius,
    center = (outerRadius + innerRadius) / 2;
  return (
    <group position={[x, 0, 0]}>
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
        <cylinderGeometry args={[outerRadius, outerRadius, length, 128, 1, true, start, arc]} />
        <meshPhysicalMaterial
          color={finish === "jacket" && length < outerRadius ? "#263849" : tones.outside}
          metalness={tones.metal}
          roughness={tones.rough}
          roughnessMap={brushed}
          bumpMap={brushed}
          bumpScale={finish === "insulation" ? 0.008 : finish === "armour" ? 0.0015 : 0.00008}
          anisotropy={0.45}
          anisotropyRotation={Math.PI / 2}
          clearcoat={0.16}
          clearcoatRoughness={0.4}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
        <cylinderGeometry args={[innerRadius, innerRadius, length, 128, 1, true, start, arc]} />
        <meshStandardMaterial
          color={tones.inside}
          metalness={0.72}
          roughness={0.4}
          side={THREE.BackSide}
        />
      </mesh>
      {[-length / 2, length / 2].map((end) => (
        <mesh
          key={end}
          position={[end, 0, 0]}
          rotation={[0, Math.PI / 2, 0]}
          castShadow
          receiveShadow
        >
          <ringGeometry args={[innerRadius, outerRadius, 128, 1, Math.PI - start - arc, arc]} />
          <meshPhysicalMaterial
            color={tones.cut}
            metalness={tones.metal}
            roughness={finish === "steel" ? 0.36 : 0.82}
            roughnessMap={finish === "steel" ? null : brushed}
            bumpMap={finish === "steel" ? null : brushed}
            bumpScale={finish === "insulation" ? 0.006 : 0.0015}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
      {!open &&
        finish === "steel" &&
        [-length / 2, length / 2].flatMap((end) =>
          [
            innerRadius + (outerRadius - innerRadius) * 0.08,
            outerRadius - (outerRadius - innerRadius) * 0.08,
          ].map((radius) => (
            <mesh
              key={`${end}:${radius}`}
              position={[end, 0, 0]}
              rotation={[0, Math.PI / 2, 0]}
              castShadow
            >
              <torusGeometry
                args={[radius, Math.min((outerRadius - innerRadius) * 0.08, 0.008), 12, 128]}
              />
              <meshPhysicalMaterial color="#cbd0d4" metalness={0.85} roughness={0.22} />
            </mesh>
          )),
        )}
      {open &&
        [start, start + arc].map((angle) => (
          <mesh
            key={angle}
            position={[0, center * Math.sin(angle), center * Math.cos(angle)]}
            rotation={[Math.PI / 2 - angle, 0, 0]}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[length, wall, 0.008]} />
            <meshStandardMaterial
              color={tones.cut}
              metalness={tones.metal}
              roughness={finish === "insulation" ? 0.95 : 0.35}
            />
          </mesh>
        ))}
    </group>
  );
}

function HydrateIllustration({
  geometry,
  stage,
}: {
  geometry: ReturnType<typeof toPipelineDisplayGeometry>;
  stage: HydrateStage;
}) {
  // Fractions and faceted sizes are conceptual display geometry, never measured values.
  const positions: Record<
    Exclude<HydrateStage, "none">,
    Array<[number, number, number, number]>
  > = {
    early: [
      [-0.16, 0.76, 0, 0.16],
      [0.15, 0.78, 0.03, 0.145],
    ],
    progressive: [
      [-0.41, 0.79, 0, 0.15],
      [-0.25, 0.64, 0.04, 0.2],
      [0, 0.56, -0.03, 0.22],
      [0.24, 0.65, 0.03, 0.2],
      [0.41, 0.79, 0, 0.15],
    ],
    severe: [
      [-0.46, 0.78, 0, 0.17],
      [-0.34, 0.58, 0.02, 0.22],
      [-0.17, 0.45, -0.03, 0.25],
      [0, 0.39, 0.02, 0.27],
      [0.19, 0.47, -0.02, 0.25],
      [0.36, 0.61, 0.03, 0.22],
      [0.47, 0.79, 0, 0.17],
    ],
  };
  if (stage === "none") return null;
  return (
    <group>
      {positions[stage].map(([xFraction, depthFraction, zFraction, radiusFraction], index) => (
        <mesh
          key={`${stage}-${index}`}
          position={[
            xFraction * geometry.length,
            -geometry.innerRadius * depthFraction,
            geometry.innerRadius * zFraction,
          ]}
          scale={[1.25, 0.62, 0.78]}
        >
          <dodecahedronGeometry args={[geometry.innerRadius * radiusFraction, 0]} />
          <meshPhysicalMaterial
            color={stage === "early" ? "#69c8b4" : "#55a994"}
            metalness={0.12}
            roughness={0.42}
            clearcoat={0.28}
          />
        </mesh>
      ))}
    </group>
  );
}

function ClampCollar({ x, radius }: { x: number; radius: number }) {
  return (
    <group position={[x, 0, 0]}>
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[radius + 0.025, radius + 0.025, 0.12, 96, 1, true]} />
        <meshStandardMaterial
          color="#35454f"
          metalness={0.86}
          roughness={0.38}
          side={THREE.DoubleSide}
        />
      </mesh>
      {[-0.065, 0.065].map((end) => (
        <mesh key={end} position={[end, 0, 0]} rotation={[0, Math.PI / 2, 0]} castShadow>
          <torusGeometry args={[radius + 0.027, 0.018, 12, 96]} />
          <meshStandardMaterial color="#a4adb0" metalness={0.82} roughness={0.3} />
        </mesh>
      ))}
      {Array.from({ length: 12 }, (_, i) => (i * Math.PI) / 6).map((angle) => (
        <group
          key={angle}
          position={[0.085, (radius + 0.03) * Math.cos(angle), (radius + 0.03) * Math.sin(angle)]}
        >
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.032, 0.032, 0.035, 6]} />
            <meshStandardMaterial color="#b9c2c4" metalness={0.82} roughness={0.32} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
function SupportSaddle({ x, radius, ground }: { x: number; radius: number; ground: number }) {
  return (
    <group position={[x, 0, 0]}>
      <mesh position={[0, ground + 0.09, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.9, 0.18, radius * 3]} />
        <meshStandardMaterial color="#6c7e83" roughness={0.96} />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[0, (ground - radius) / 2, side * radius * 0.78]} castShadow>
            <boxGeometry args={[0.32, -radius - ground, radius * 0.28]} />
            <meshStandardMaterial color="#40525c" metalness={0.64} roughness={0.54} />
          </mesh>
          {[-0.28, 0.28].map((offset) => (
            <mesh key={offset} position={[offset, ground + 0.2, side * radius * 1.1]} castShadow>
              <cylinderGeometry args={[0.042, 0.042, 0.035, 6]} />
              <meshStandardMaterial color="#b9c3c5" metalness={0.8} roughness={0.36} />
            </mesh>
          ))}
        </group>
      ))}
      <ClampCollar x={0} radius={radius} />
    </group>
  );
}
function SubseaEnvironment({ ground }: { ground: number }) {
  const terrain = useMemo(() => {
    const mesh = new THREE.PlaneGeometry(90, 65, 120, 90);
    const points = mesh.attributes["position"]!;
    for (let i = 0; i < points.count; i++) {
      const x = points.getX(i),
        y = points.getY(i);
      points.setZ(
        i,
        0.045 * Math.sin(x * 1.3) * Math.cos(y * 1.7) + 0.025 * Math.sin(x * 4.6 + y * 2.3),
      );
    }
    mesh.computeVertexNormals();
    return mesh;
  }, []);
  const sand = useMemo(() => {
    const data = new Uint8Array(256 * 256 * 4);
    for (let y = 0; y < 256; y++)
      for (let x = 0; x < 256; x++) {
        const i = (y * 256 + x) * 4,
          n = ((x * 17 + y * 59 + x * y * 13) % 31) - 15;
        data[i] = 155 + n;
        data[i + 1] = 158 + n;
        data[i + 2] = 149 + n;
        data[i + 3] = 255;
      }
    const texture = new THREE.DataTexture(data, 256, 256);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(20, 16);
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.needsUpdate = true;
    return texture;
  }, []);
  useEffect(
    () => () => {
      terrain.dispose();
      sand.dispose();
    },
    [terrain, sand],
  );
  return (
    <group>
      <mesh
        geometry={terrain}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, ground, 0]}
        receiveShadow
      >
        <meshStandardMaterial
          color="#477489"
          map={sand}
          bumpMap={sand}
          bumpScale={0.035}
          roughness={0.98}
        />
      </mesh>
      {Array.from({ length: 36 }, (_, i) => {
        const x = (((i * 17) % 29) - 14) * 0.55,
          z = (((i * 11) % 23) - 11) * 0.65;
        const size = 0.08 + (i % 6) * 0.055;
        return (
          <mesh
            key={i}
            position={[x, ground + size * 0.27, z]}
            rotation={[i * 0.2, i * 0.5, i * 0.9]}
            scale={[1.2 + (i % 3) * 0.25, 0.65 + (i % 2) * 0.2, 0.9 + (i % 4) * 0.15]}
            castShadow
            receiveShadow
          >
            <dodecahedronGeometry args={[size, i % 3 === 0 ? 1 : 0]} />
            <meshStandardMaterial
              flatShading
              color={i % 2 ? "#284a5a" : "#466775"}
              roughness={0.95}
            />
          </mesh>
        );
      })}
      <group position={[2.8, ground, -4.2]}>
        <mesh position={[0, 0.18, 0]} castShadow>
          <boxGeometry args={[2.4, 0.36, 1.5]} />
          <meshStandardMaterial color="#4b656d" roughness={0.86} />
        </mesh>
        {[-0.9, 0.9].flatMap((x) =>
          [-0.5, 0.5].map((z) => (
            <mesh key={`${x}:${z}`} position={[x, 1.05, z]} castShadow>
              <cylinderGeometry args={[0.035, 0.035, 1.7, 12]} />
              <meshStandardMaterial color="#b79d3d" metalness={0.44} roughness={0.56} />
            </mesh>
          )),
        )}
        {[0.75, 1.4, 1.9].map((y) => (
          <group key={y}>
            <mesh position={[0, y, 0.5]} castShadow>
              <boxGeometry args={[1.85, 0.038, 0.035]} />
              <meshStandardMaterial color="#c5a63c" metalness={0.4} roughness={0.6} />
            </mesh>
            <mesh position={[0, y, -0.5]} castShadow>
              <boxGeometry args={[1.85, 0.038, 0.035]} />
              <meshStandardMaterial color="#c5a63c" metalness={0.4} roughness={0.6} />
            </mesh>
          </group>
        ))}
        <mesh position={[0, 0.78, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.19, 0.19, 2.2, 48]} />
          <meshStandardMaterial color="#839a9e" metalness={0.75} roughness={0.4} />
        </mesh>
        <mesh position={[0, 1.2, 0]} castShadow>
          <cylinderGeometry args={[0.095, 0.095, 0.75, 32]} />
          <meshStandardMaterial color="#b09b40" metalness={0.54} roughness={0.47} />
        </mesh>
        <mesh position={[0, 1.64, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.23, 0.025, 10, 48]} />
          <meshStandardMaterial color="#bca23e" metalness={0.5} roughness={0.45} />
        </mesh>
      </group>
    </group>
  );
}
function SceneContent({ mode, hydrateStage, savedDimensions, onGeometryReady }: SceneContentProps) {
  const geometry = toPipelineDisplayGeometry(savedDimensions);
  const geometryRef = useCallback(
    (group: THREE.Group | null) => {
      if (group) {
        onGeometryReady(group);
      }
    },
    [onGeometryReady],
  );

  const tube = { outerRadius: geometry.outerRadius, innerRadius: geometry.innerRadius };
  const isSection = mode === "cross-section",
    layers = illustrativeAssemblyLayers(geometry),
    jacketRadius = geometry.outerRadius * 1.4;
  const ground = isSection ? -jacketRadius - 0.01 : -jacketRadius - 0.52;
  return (
    <>
      <group ref={geometryRef}>
        {pipelineModeSections(geometry, mode).map((piece, index) => (
          <HollowTube key={`steel:${mode}:${index}`} {...tube} {...piece} />
        ))}
        {layers.map((layer) => (
          <group key={layer.name}>
            {pipelineModeSections(
              {
                ...geometry,
                length: geometry.length * layer.lengthRatio,
                outerRadius: layer.outerRadius,
              },
              mode,
            ).map((piece, index) => (
              <HollowTube
                key={`${layer.name}:${mode}:${index}`}
                outerRadius={layer.outerRadius}
                innerRadius={layer.innerRadius}
                {...piece}
                finish={layer.name}
              />
            ))}
          </group>
        ))}
        {!isSection &&
          [-0.38, 0.38].map((position) => (
            <SupportSaddle
              key={position}
              x={geometry.length * position}
              radius={jacketRadius}
              ground={ground}
            />
          ))}
        {mode === "external" &&
          [-0.18, 0.18].map((position) => (
            <ClampCollar key={position} x={geometry.length * position} radius={jacketRadius} />
          ))}
        {mode === "hydrate" && <HydrateIllustration geometry={geometry} stage={hydrateStage} />}
      </group>
      {isSection ? (
        <>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, ground, 0]} receiveShadow>
            <planeGeometry args={[100, 100]} />
            <meshStandardMaterial color="#d6dde4" roughness={0.88} />
          </mesh>
          <gridHelper args={[40, 40, "#b5c1cb", "#d0d7de"]} position={[0, ground + 0.001, 0]}>
            <lineBasicMaterial color="#c0cbd4" transparent opacity={0.16} />
          </gridHelper>
        </>
      ) : (
        <SubseaEnvironment ground={ground} />
      )}
      <ambientLight color="#80b8d1" intensity={0.8} />
      <directionalLight
        castShadow
        position={[-3, 6, 5]}
        intensity={3.2}
        color="#d0edff"
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-7}
        shadow-camera-right={7}
        shadow-camera-top={5}
        shadow-camera-bottom={-5}
        shadow-bias={-0.0003}
        shadow-normalBias={0.03}
        shadow-radius={5}
      />
      <directionalLight position={[4, 3, -5]} intensity={1.7} color="#90c2dd" />
      <Environment resolution={128} frames={1}>
        <Lightformer
          form="rect"
          intensity={3}
          position={[0, 5, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[10, 4, 1]}
        />
        <Lightformer
          form="rect"
          intensity={4}
          position={[-3, 2, 4]}
          rotation={[0, 0.65, 0]}
          scale={[2, 6, 1]}
        />
        <Lightformer
          form="rect"
          intensity={2}
          position={[3, 1, -4]}
          rotation={[0, Math.PI, 0]}
          scale={[8, 1, 1]}
        />
      </Environment>
    </>
  );
}

function CameraRig({
  mode,
  resetVersion,
  reducedMotion,
  geometryRef,
  geometryVersion,
  interactionMode = "rotate",
  analysis = false,
}: {
  mode: CameraMode;
  resetVersion: number;
  reducedMotion: boolean;
  geometryRef: MutableRefObject<THREE.Group | null>;
  geometryVersion: string;
  interactionMode?: "rotate" | "pan" | "zoom" | undefined;
  analysis?: boolean;
}) {
  const { camera, size, invalidate } = useThree();
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const startPose = useRef<{ position: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const targetPose = useRef<{ position: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const startedAt = useRef(0);
  const duration = useRef(0);
  const userInteracting = useRef(false);

  useLayoutEffect(() => {
    const group = geometryRef.current;
    if (!group || !(camera instanceof THREE.PerspectiveCamera)) return;
    group.updateWorldMatrix(true, true);
    const bounds = new THREE.Box3().setFromObject(group);
    if (bounds.isEmpty()) return;
    const pose = fitCameraToBounds(
      {
        min: { x: bounds.min.x, y: bounds.min.y, z: bounds.min.z },
        max: { x: bounds.max.x, y: bounds.max.y, z: bounds.max.z },
      },
      { width: size.width, height: size.height, verticalFovDegrees: camera.fov },
      mode,
    );
    const nextPosition = new THREE.Vector3(pose.position.x, pose.position.y, pose.position.z);
    const nextTarget = new THREE.Vector3(pose.target.x, pose.target.y, pose.target.z);
    // The results proof deliberately fills the foreground. Generic asset inspection
    // retains the conservative whole-object framing, including its supports.
    if (analysis && mode !== "cross-section" && size.width > 600) {
      nextPosition.sub(nextTarget).multiplyScalar(0.78).add(nextTarget);
    }
    const isFirstFit = !targetPose.current;
    startPose.current = {
      position: camera.position.clone(),
      target: controlsRef.current?.target.clone() ?? new THREE.Vector3(),
    };
    targetPose.current = { position: nextPosition, target: nextTarget };
    duration.current = cameraTransitionDuration(reducedMotion);
    startedAt.current = 0;
    userInteracting.current = false;
    if (controlsRef.current) controlsRef.current.enableDamping = false;
    if (isFirstFit || duration.current === 0) {
      camera.position.copy(nextPosition);
      if (controlsRef.current) {
        syncOrbitControlsTarget(controlsRef.current, pose.target, true);
        controlsRef.current.enableDamping = !reducedMotion;
      } else {
        camera.lookAt(nextTarget);
      }
      startPose.current = null;
    }
    camera.updateProjectionMatrix();
    invalidate();
  }, [
    camera,
    geometryRef,
    geometryVersion,
    invalidate,
    mode,
    reducedMotion,
    resetVersion,
    size.height,
    size.width,
    analysis,
  ]);

  useFrame((state) => {
    if (!startPose.current || !targetPose.current || userInteracting.current) return;
    if (startedAt.current === 0) startedAt.current = state.clock.elapsedTime;
    const progress =
      duration.current === 0
        ? 1
        : ((state.clock.elapsedTime - startedAt.current) * 1000) / duration.current;
    const eased = easeCameraTransition(progress);
    camera.position.lerpVectors(startPose.current.position, targetPose.current.position, eased);
    if (controlsRef.current) {
      const target = interpolatePoint(startPose.current.target, targetPose.current.target, eased);
      syncOrbitControlsTarget(controlsRef.current, target, progress >= 1);
      if (progress >= 1) controlsRef.current.enableDamping = !reducedMotion;
    } else {
      camera.lookAt(targetPose.current.target);
    }
    invalidate();
    if (progress >= 1) startPose.current = null;
  });

  const stopTransition = useCallback(() => {
    userInteracting.current = true;
    startPose.current = null;
  }, []);

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping={!reducedMotion}
      dampingFactor={reducedMotion ? 0 : 0.08}
      enablePan
      enableZoom
      enableRotate
      mouseButtons={{
        LEFT:
          interactionMode === "pan"
            ? THREE.MOUSE.PAN
            : interactionMode === "zoom"
              ? THREE.MOUSE.DOLLY
              : THREE.MOUSE.ROTATE,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: THREE.MOUSE.PAN,
      }}
      minDistance={0.6}
      maxDistance={24}
      onStart={stopTransition}
    />
  );
}

function ReportFrameCapture({
  readyVersion,
  onCapture,
}: {
  readyVersion: number;
  onCapture: (image: string | null) => void;
}) {
  const { gl, scene, camera, invalidate } = useThree();
  useEffect(() => {
    if (!readyVersion) return;
    // Allow the shared camera's bounded transition and environment passes to finish.
    // Render and read synchronously: normal interactive rendering does not need
    // preserveDrawingBuffer, nor does exporting alter the visible viewer's camera.
    invalidate();
    const timer = window.setTimeout(() => {
      try {
        gl.render(scene, camera);
        const image = gl.domElement.toDataURL("image/png");
        onCapture(image.startsWith("data:image/png;base64,") && image.length > 5000 ? image : null);
      } catch {
        onCapture(null);
      }
    }, 750);
    return () => window.clearTimeout(timer);
  }, [readyVersion, gl, scene, camera, invalidate, onCapture]);
  return null;
}

export function PipelineScene(props: PipelineSceneProps) {
  const geometryRef = useRef<THREE.Group | null>(null);
  const [readyVersion, setReadyVersion] = useState(0);
  const geometryVersion = props.savedDimensions
    ? `${props.savedDimensions.lengthM}:${props.savedDimensions.outerDiameterMm}:${props.savedDimensions.wallThicknessMm ?? "unspecified"}:${props.hydrateStage}`
    : `generic-schematic:${props.hydrateStage}`;
  const [reducedMotion, setReducedMotion] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(query.matches);
    const onChange = (event: MediaQueryListEvent) => {
      setReducedMotion(event.matches);
    };
    query.addEventListener?.("change", onChange);
    return () => query.removeEventListener?.("change", onChange);
  }, []);
  const onGeometryReady = useCallback((group: THREE.Group) => {
    geometryRef.current = group;
    setReadyVersion((version) => version + 1);
  }, []);

  return (
    <Canvas
      shadows
      dpr={[1, 1.75]}
      frameloop="demand"
      camera={{ position: [0, 2.8, 10], fov: 43, near: 0.1, far: 80 }}
      gl={{ antialias: true, alpha: false, powerPreference: "high-performance" }}
      aria-label={props.ariaLabel}
      role="img"
    >
      <color attach="background" args={[props.mode === "cross-section" ? "#e8edf3" : "#083b59"]} />
      <fog
        attach="fog"
        args={[
          props.mode === "cross-section" ? "#e8edf3" : "#083b59",
          props.mode === "cross-section" ? 12 : 7,
          props.mode === "cross-section" ? 48 : 26,
        ]}
      />
      <Suspense fallback={null}>
        {props.analysis ? (
          <AssetBasedPipelineScene {...props} onGeometryReady={onGeometryReady} />
        ) : (
          <SceneContent {...props} onGeometryReady={onGeometryReady} />
        )}
      </Suspense>
      <CameraRig
        analysis={props.analysis ?? false}
        interactionMode={props.interactionMode}
        mode={props.mode}
        resetVersion={props.cameraResetVersion}
        reducedMotion={reducedMotion}
        geometryRef={geometryRef}
        geometryVersion={`${geometryVersion}:${readyVersion}`}
      />
      {props.onReportCapture && (
        <ReportFrameCapture readyVersion={readyVersion} onCapture={props.onReportCapture} />
      )}
    </Canvas>
  );
}
