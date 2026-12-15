import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Menu, X, ArrowUpRight } from "lucide-react";
import { LogoLink } from "@/components/brand/Logo";

const links = [
  ["The systems", "#industrial-gallery"],
  ["The workflow", "#how-it-works"],
  ["The workspace", "#platform-preview"],
];

export function SiteNav() {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        toggle.current?.focus();
      }
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [open]);
  return (
    <header className="landing-nav">
      <a href="#main-content" className="landing-skip">
        Skip to content
      </a>
      <div className="landing-nav-inner landing-width">
        <div className="landing-brand">
          <LogoLink tone="light" size="sm" />
          <span className="landing-brand-subtitle">
            Flow assurance
            <br />
            Intelligence platform
          </span>
        </div>
        <nav className="landing-desktop-nav" aria-label="Primary">
          {links.map(([label, href]) => (
            <a key={href} href={href}>
              {label}
            </a>
          ))}
        </nav>
        <div className="landing-nav-account">
          <Link to="/login">Sign in</Link>
          <Link to="/signup" className="landing-nav-start">
            Create account <ArrowUpRight aria-hidden="true" />
          </Link>
        </div>
        <button
          ref={toggle}
          className="landing-menu-toggle"
          type="button"
          aria-label={open ? "Close navigation" : "Open navigation"}
          aria-expanded={open}
          aria-controls="landing-mobile-nav"
          onClick={() => setOpen(!open)}
        >
          {open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </button>
      </div>
      {open && (
        <nav id="landing-mobile-nav" className="landing-mobile-nav" aria-label="Mobile">
          {links.map(([label, href]) => (
            <a key={href} href={href} onClick={() => setOpen(false)}>
              {label}
            </a>
          ))}
          <Link to="/login">Sign in</Link>
          <Link to="/signup">
            Create an account <ArrowUpRight aria-hidden="true" />
          </Link>
        </nav>
      )}
    </header>
  );
}
