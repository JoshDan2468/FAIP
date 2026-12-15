import { useCallback, useEffect, useMemo } from "react";
import { Environment, Lightformer, useGLTF, useTexture } from "@react-three/drei";
import { addAfterEffect, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { HollowTube, type PipelineSceneProps } from "./PipelineScene";
import { toPipelineDisplayGeometry, pipelineModeSections } from "./pipeline-display-geometry";

// These original Blender assemblies and CC0 photographic materials are decorative,
// not inferred asset properties, surveyed infrastructure, or model outputs.
function Assembly({
  file,
  position = [0, 0, 0],
  scale = [1, 1, 1],
  rotation = [0, 0, 0],
}: {
  file: string;
  position?: [number, number, number];
  scale?: [number, number, number];
  rotation?: [number, number, number];
}) {
  const { scene } = useGLTF(`/models/faip-proof/${file}.glb?proof=20261129-2`);
  const [normal, roughness] = useTexture([
    "/textures/faip-proof/metal_plate_nor_gl.jpg",
    "/textures/faip-proof/metal_plate_rough.jpg",
  ]);
  const copy = useMemo(() => {
    const object = scene.clone(true);
    object.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        const originals = Array.isArray(child.material) ? child.material : [child.material];
        const materials = originals.map((source) => {
          const material = source.clone();
          if (material instanceof THREE.MeshStandardMaterial && /Steel/.test(material.name)) {
            material.normalMap = normal!;
            material.normalScale.set(0.025, 0.025);
            material.roughnessMap = roughness!;
            material.roughness = 0.65;
          }
          return material;
        });
        child.material = Array.isArray(child.material) ? materials : materials[0]!;
      }
    });
    return object;
  }, [scene, normal, roughness]);
  useEffect(
    () => () =>
      copy.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          (Array.isArray(child.material) ? child.material : [child.material]).forEach(
            (material: THREE.Material) => material.dispose(),
          );
        }
      }),
    [copy],
  );
  return <primitive object={copy} position={position} scale={scale} rotation={rotation} />;
}

function RenderEvidence() {
  const { gl, invalidate } = useThree();
  useEffect(() => {
    const previousReset = gl.info.autoReset;
    gl.info.autoReset = false;
    gl.domElement.dataset["assetProof"] = "loaded";
    const removeAfterFrame = addAfterEffect(() => {
      gl.domElement.dataset["renderCalls"] = String(gl.info.render.calls);
      gl.domElement.dataset["renderTriangles"] = String(gl.info.render.triangles);
      gl.domElement.dataset["renderTextures"] = String(gl.info.memory.textures);
    });
    invalidate();
    return () => {
      removeAfterFrame();
      gl.info.autoReset = previousReset;
      delete gl.domElement.dataset["assetProof"];
    };
  }, [gl, invalidate]);
  useFrame(() => gl.info.reset(), -1000);
  return null;
}

function PhotographicSeabed({ ground }: { ground: number }) {
  const textures = useTexture([
    "/textures/faip-proof/coast_sand_01_diffuse.jpg",
    "/textures/faip-proof/coast_sand_01_nor_gl.jpg",
    "/textures/faip-proof/coast_sand_01_rough.jpg",
  ]);
  const maps = useMemo(
    () =>
      textures.map((source, i) => {
        const texture = source.clone();
        texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
        texture.repeat.set(14, 14);
        texture.colorSpace = i === 0 ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        texture.anisotropy = 8;
        texture.needsUpdate = true;
        return texture;
      }),
    [textures],
  );
  const terrain = useMemo(() => {
    const geometry = new THREE.PlaneGeometry(70, 70, 140, 140);
    const points = geometry.attributes["position"]!;
    for (let i = 0; i < points.count; i++) {
      const x = points.getX(i),
        z = points.getY(i);
      points.setZ(i, 0.08 * Math.sin(x * 0.7) * Math.cos(z * 0.5) + 0.025 * Math.sin(x * 3 + z));
    }
    geometry.computeVertexNormals();
    return geometry;
  }, []);
  useEffect(
    () => () => {
      maps.forEach((map) => map.dispose());
      terrain.dispose();
    },
    [maps, terrain],
  );
  return (
    <mesh
      geometry={terrain}
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, ground, 0]}
      receiveShadow
    >
      <meshStandardMaterial
        color="#a6b7ae"
        map={maps[0]!}
        normalMap={maps[1]!}
        normalScale={new THREE.Vector2(1.1, 1.1)}
        roughnessMap={maps[2]!}
        roughness={0.94}
      />
    </mesh>
  );
}

export function AssetBasedPipelineScene({
  mode,
  savedDimensions,
  onGeometryReady,
}: PipelineSceneProps & {
  onGeometryReady(group: THREE.Group): void;
}) {
  const geometry = toPipelineDisplayGeometry(savedDimensions);
  const isSection = mode === "cross-section";
  const jacketRadius = geometry.outerRadius * 1.42;
  const ground = -jacketRadius * 1.96;
  const ready = useCallback(
    (group: THREE.Group | null) => {
      if (group) onGeometryReady(group);
    },
    [onGeometryReady],
  );
  return (
    <>
      <RenderEvidence />
      <group ref={ready}>
        {pipelineModeSections(geometry, mode).map((piece, i) => (
          <HollowTube
            key={`${mode}:${i}`}
            {...piece}
            outerRadius={geometry.outerRadius}
            innerRadius={geometry.innerRadius}
          />
        ))}
        <Assembly
          file={`jacket-${isSection ? "section" : mode === "external" ? "external" : "cutaway"}`}
          scale={[
            isSection ? geometry.outerRadius : geometry.length / 8,
            geometry.outerRadius * 1.12,
            geometry.outerRadius * 1.12,
          ]}
        />
        {!isSection &&
          [-0.38, 0.38].map((fraction) => (
            <Assembly
              key={fraction}
              file="collar-saddle"
              position={[geometry.length * fraction, 0, 0]}
              scale={[jacketRadius, jacketRadius, jacketRadius]}
            />
          ))}
      </group>
      {!isSection && (
        <>
          <PhotographicSeabed ground={ground} />
          <Assembly
            file="coast-rocks"
            position={[-3.9, ground - 0.03, 2.1]}
            scale={[0.45, 0.85, 0.45]}
            rotation={[0, 0.4, 0]}
          />
          <Assembly
            file="coast-rocks"
            position={[4.3, ground - 0.03, -2.6]}
            scale={[0.7, 1.2, 0.7]}
            rotation={[0, -0.7, 0]}
          />
          <Assembly
            file="coast-rocks"
            position={[-5.5, ground - 0.03, -4.3]}
            scale={[0.52, 0.8, 0.52]}
            rotation={[0, 1.7, 0]}
          />
          <Assembly file="manifold" position={[3.2, ground, -3.2]} scale={[0.58, 0.58, 0.58]} />
          <Assembly file="manifold" position={[-5.8, ground, -7.5]} scale={[0.43, 0.43, 0.43]} />
        </>
      )}
      {isSection && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -jacketRadius, 0]} receiveShadow>
          <planeGeometry args={[80, 80]} />
          <meshStandardMaterial color="#cad4dc" roughness={0.85} />
        </mesh>
      )}
      <ambientLight color="#92c7d2" intensity={0.75} />
      <directionalLight
        castShadow
        position={[-3, 7, 4]}
        color="#d4f3f4"
        intensity={3.1}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-8}
        shadow-camera-right={8}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
        shadow-normalBias={0.02}
        shadow-bias={-0.0002}
        shadow-radius={4}
      />
      <directionalLight position={[2, 4, -6]} color="#6cb3cb" intensity={1.4} />
      <Environment resolution={128} frames={1}>
        <Lightformer
          intensity={3}
          color="#e6f6ff"
          position={[0, 5, 1]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[12, 5, 1]}
        />
        <Lightformer
          intensity={2}
          color="#adcde3"
          position={[-4, 2, 5]}
          rotation={[0, 0.65, 0]}
          scale={[3, 7, 1]}
        />
      </Environment>
    </>
  );
}
