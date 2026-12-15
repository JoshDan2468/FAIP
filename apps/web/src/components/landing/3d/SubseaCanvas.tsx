import { Suspense, useEffect, useState, useTransition } from "react";
import { Canvas } from "@react-three/fiber";
import { Preload } from "@react-three/drei";
import * as THREE from "three";
import { SubseaPipeline } from "./SubseaPipeline";
import { MarineEnvironment } from "./MarineEnvironment";
import { InteractiveCamera } from "./InteractiveCamera";
import { SubseaAnnotations } from "./SubseaAnnotations";
import { type SceneMode, type TelemetryPoint } from "./types";
import heroPoster from "@/assets/hero-poster.jpg";
import { Loader2 } from "lucide-react";

interface SubseaCanvasProps {
  mode: SceneMode;
  activeStation: TelemetryPoint | null;
  scrollProgress?: number;
  onSelectStation: (station: TelemetryPoint) => void;
}

export function SubseaCanvas({
  mode,
  activeStation,
  scrollProgress = 0,
  onSelectStation,
}: SubseaCanvasProps) {
  const [mounted, setMounted] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    setMounted(true);
    if (typeof window !== "undefined") {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      setPrefersReducedMotion(mq.matches);
      const listener = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
      mq.addEventListener("change", listener);
      return () => {
        mq.removeEventListener("change", listener);
      };
    }
    return undefined;
  }, []);

  // SSR or reduced-motion static fallback
  if (!mounted) {
    return (
      <div className="absolute inset-0 -z-10 bg-[#030c18] overflow-hidden">
        <img
          src={heroPoster}
          alt="Subsea pipeline simulation environment"
          className="h-full w-full object-cover opacity-60"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-navy-deep via-navy-deep/60 to-transparent" />
        <div className="absolute bottom-8 right-8 flex items-center gap-2 rounded-md bg-navy-deep/80 px-3 py-1.5 text-xs font-mono text-teal border border-teal/20 backdrop-blur-sm">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          <span>INITIALIZING SUBSEA WEBGL RIG...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="absolute inset-0 -z-10 bg-[#030c18]">
      <Canvas
        camera={{ position: [0, 4.5, 11], fov: 42, near: 0.1, far: 70 }}
        dpr={[1, Math.min(typeof window !== "undefined" ? window.devicePixelRatio : 1, 2)]}
        gl={{
          antialias: true,
          alpha: false,
          powerPreference: "high-performance",
          stencil: false,
          depth: true,
        }}
        onCreated={({ scene, gl }) => {
          scene.background = new THREE.Color("#030c18");
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.1;
        }}
      >
        <fogExp2 attach="fog" args={["#030c18", 0.032]} />

        <Suspense fallback={null}>
          <InteractiveCamera
            mode={mode}
            activeStation={activeStation}
            scrollProgress={prefersReducedMotion ? 0 : scrollProgress}
          />

          <MarineEnvironment lightIntensityMultiplier={mode === "digital-twin" ? 0.85 : 1.0} />

          <SubseaPipeline
            mode={mode}
            activeStationId={activeStation?.id}
            onSelectStation={onSelectStation}
          />

          <SubseaAnnotations
            activeStationId={activeStation?.id}
            onSelectStation={onSelectStation}
          />

          <Preload all />
        </Suspense>
      </Canvas>

      {/* Atmospheric depth gradients to blend 3D canvas seamlessly into surrounding sections */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-navy-deep to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-navy-deep/70 to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 left-0 w-32 bg-gradient-to-r from-navy-deep/60 to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 w-32 bg-gradient-to-l from-navy-deep/60 to-transparent" />
    </div>
  );
}
