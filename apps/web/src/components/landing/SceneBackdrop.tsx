import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import heroPoster from "@/assets/hero-poster.jpg";

const CinematicScene = lazy(() => import("./CinematicScene"));

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Decorative illustration. Public navigation and content render independently. */
export function SceneBackdrop() {
  const host = useRef<HTMLDivElement>(null);
  const [enabled, setEnabled] = useState(false);
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState(true);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 900px)");
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateQuality = () => setEnabled(desktop.matches && !motion.matches);
    const updateVisibility = () => setActive(!document.hidden);
    updateQuality();
    updateVisibility();
    desktop.addEventListener("change", updateQuality);
    motion.addEventListener("change", updateQuality);
    document.addEventListener("visibilitychange", updateVisibility);

    const page = host.current?.closest(".landing-page");
    const observer =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(([entry]) => {
            setActive(entry?.isIntersecting === true && !document.hidden);
          });
    if (page) observer?.observe(page);

    return () => {
      desktop.removeEventListener("change", updateQuality);
      motion.removeEventListener("change", updateQuality);
      document.removeEventListener("visibilitychange", updateVisibility);
      observer?.disconnect();
    };
  }, []);

  return (
    <div
      ref={host}
      aria-hidden="true"
      style={{
        position: "fixed",
        inset: 0,
        pointerEvents: "none",
        zIndex: 0,
        background: "#030e16",
      }}
    >
      <img
        src={heroPoster}
        alt=""
        width="1920"
        height="1080"
        fetchPriority="high"
        style={{ width: "100%", height: "100%", objectFit: "cover", opacity: 0.38 }}
      />
      {enabled && !failed && (
        <SceneBoundary>
          <Suspense fallback={null}>
            <CinematicScene active={active} onUnavailable={() => setFailed(true)} />
          </Suspense>
        </SceneBoundary>
      )}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "linear-gradient(90deg,rgba(3,14,22,.89) 0%,rgba(3,14,22,.59) 35%,rgba(3,14,22,.08) 75%),linear-gradient(0deg,rgba(3,14,22,.55),transparent 50%)",
        }}
      />
    </div>
  );
}
