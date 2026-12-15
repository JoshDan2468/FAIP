import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { galleryItems } from "./gallery/galleryItems";
import "./gallery/industrial-gallery.css";

const CircularGallery = lazy(() => import("./gallery/CircularGallery.jsx"));

class GalleryBoundary extends Component<
  { children: ReactNode; onUnavailable: () => void },
  { failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch() {
    this.props.onUnavailable();
  }

  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function IndustrialGallery() {
  const host = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [motion, setMotion] = useState(false);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [opened, setOpened] = useState<number | null>(null);
  const enhance = visible && motion && !failed;
  const item = opened === null ? null : galleryItems[opened];

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined" || typeof ResizeObserver === "undefined")
      return;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotion = () => {
      setMotion(!query.matches);
      setReady(false);
    };
    updateMotion();
    query.addEventListener("change", updateMotion);
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    });
    if (host.current) observer.observe(host.current);
    return () => {
      query.removeEventListener("change", updateMotion);
      observer.disconnect();
    };
  }, []);

  return (
    <section
      id="industrial-gallery"
      className="industrial-showcase"
      aria-labelledby="industrial-title"
    >
      <div className="landing-width industrial-heading">
        <p className="landing-eyebrow">Engineering in context</p>
        <h2 id="industrial-title">
          Explore the systems
          <br />
          <em>behind the flow.</em>
        </h2>
        <p>
          Real infrastructure. Shared engineering context. Explore the environments that shape flow
          assurance work.
        </p>
      </div>
      <div ref={host} className="industrial-gallery-stage">
        {enhance && (
          <div className="industrial-gallery-enhanced" data-ready={ready} aria-hidden={!ready}>
            <GalleryBoundary onUnavailable={() => setFailed(true)}>
              <Suspense fallback={null}>
                <CircularGallery
                  items={galleryItems}
                  bend={3}
                  itemSize={0.85}
                  itemAspect={0.85}
                  gap={0.18}
                  scrollEase={0.06}
                  wave={0.35}
                  fadeEdges={0.12}
                  autoScroll={0}
                  font="600 30px Inter"
                  openOnClick={true}
                  dpr={1.5}
                  onReady={() => setReady(true)}
                  onUnavailable={() => {
                    setReady(false);
                    setFailed(true);
                  }}
                />
              </Suspense>
            </GalleryBoundary>
          </div>
        )}
        {!ready && (
          <ul className="industrial-gallery-fallback" aria-label="Industrial photographs">
            {galleryItems.map((photo, index) => (
              <li key={photo.image}>
                <button
                  type="button"
                  onClick={() => setOpened(index)}
                  aria-label={`Open ${photo.text}`}
                >
                  <img
                    src={photo.image}
                    alt={photo.alt}
                    width="960"
                    height="720"
                    loading="lazy"
                    decoding="async"
                  />
                  <span>{photo.text}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="landing-width industrial-gallery-footnote">
        <p>
          {ready
            ? "Drag sideways, use the arrow keys, or Shift + scroll. Select a photograph to explore it; press Escape to close."
            : "Select a photograph to explore it. Scroll sideways to browse the collection."}
        </p>
        <details>
          <summary>Photograph credits</summary>
          <ul>
            {galleryItems.map((photo) => (
              <li key={photo.image}>
                <a href={photo.source} target="_blank" rel="noreferrer">
                  {photo.text}
                </a>{" "}
                · {photo.author} ·{" "}
                <a href={photo.licenseUrl} target="_blank" rel="noreferrer">
                  {photo.license}
                </a>{" "}
                · resized for display
              </li>
            ))}
          </ul>
        </details>
      </div>
      <Dialog
        open={!!item}
        onOpenChange={(open) => {
          if (!open) setOpened(null);
        }}
      >
        <DialogContent className="industrial-gallery-dialog">
          {item && (
            <>
              <DialogTitle>{item.text}</DialogTitle>
              <img src={item.image} alt={item.alt} width="1200" height="900" />
              <DialogDescription>{item.description}</DialogDescription>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
