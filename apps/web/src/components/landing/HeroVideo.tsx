import { useEffect, useRef, useState } from "react";
import heroPoster from "@/assets/hero-poster.jpg";
import "./hero-video.css";

/** Supply clean, approved compressed desktop and mobile masters together. */
export interface HeroVideoSources {
  desktop: string;
  mobile: string;
  desktopPoster?: string;
  mobilePoster?: string;
}

type Connection = EventTarget & { saveData?: boolean };

export function HeroVideo({
  sources,
  showStatus = true,
  showControls = true,
}: {
  sources?: HeroVideoSources;
  showStatus?: boolean;
  showControls?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [reduced, setReduced] = useState(true);
  const [mobile, setMobile] = useState(false);
  const [visible, setVisible] = useState(false);
  const [inView, setInView] = useState(false);
  const [visited, setVisited] = useState(false);
  const [paused, setPaused] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!sources || typeof IntersectionObserver === "undefined") return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const smallScreen = window.matchMedia("(max-width: 767px)");
    const connection = (navigator as Navigator & { connection?: Connection }).connection;
    const updatePreferences = () => {
      setReduced(motion.matches || connection?.saveData === true);
      setMobile(smallScreen.matches);
    };
    const updateVisibility = () => setVisible(!document.hidden);
    updatePreferences();
    updateVisibility();
    motion.addEventListener("change", updatePreferences);
    smallScreen.addEventListener("change", updatePreferences);
    connection?.addEventListener("change", updatePreferences);
    document.addEventListener("visibilitychange", updateVisibility);
    const observer = new IntersectionObserver(([entry]) => {
      const intersects = entry?.isIntersecting === true;
      setInView(intersects);
      if (intersects) setVisited(true);
    });
    if (host.current) observer.observe(host.current);
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", updatePreferences);
      smallScreen.removeEventListener("change", updatePreferences);
      connection?.removeEventListener("change", updatePreferences);
      document.removeEventListener("visibilitychange", updateVisibility);
    };
  }, [sources]);

  const shouldPlay = Boolean(sources && !reduced && visible && inView && !paused && !failed);
  const renderVideo = Boolean(sources && !reduced && visited && !failed);
  const desktopPoster = sources?.desktopPoster ?? heroPoster;
  useEffect(() => {
    const element = video.current;
    if (!element) return;
    if (shouldPlay) {
      element.play().catch(() => {
        setPlaying(false);
        setPaused(true);
      });
    } else element.pause();
    return () => element.pause();
  }, [shouldPlay, renderVideo, mobile]);

  return (
    <>
      <div ref={host} className="hero-film">
        <picture>
          {sources?.mobilePoster && (
            <source media="(max-width: 767px)" srcSet={sources.mobilePoster} />
          )}
          <img
            className="hero-film-poster"
            src={desktopPoster}
            alt=""
            fetchPriority="high"
            aria-hidden="true"
          />
        </picture>
        {renderVideo && sources && (
          <video
            ref={video}
            className={`hero-film-video${playing ? " is-playing" : ""}`}
            src={mobile ? sources.mobile : sources.desktop}
            poster={mobile ? (sources.mobilePoster ?? desktopPoster) : desktopPoster}
            autoPlay={shouldPlay}
            muted
            loop
            playsInline
            preload="none"
            aria-hidden="true"
            tabIndex={-1}
            onPlaying={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onError={() => {
              setFailed(true);
              setPlaying(false);
            }}
          />
        )}
        <div className="hero-film-shade" aria-hidden="true" />
      </div>
      {showControls && sources && !reduced && !failed && (
        <button
          className="hero-film-control"
          type="button"
          aria-pressed={paused}
          onClick={() => setPaused(!paused)}
        >
          {paused ? "Play background video" : "Pause background video"}
        </button>
      )}
      {showStatus && (!sources || failed) && (
        <span className="hero-film-status">
          {failed
            ? "Background video unavailable · still preview"
            : "Still preview · final video pending"}
        </span>
      )}
    </>
  );
}
