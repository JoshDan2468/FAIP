import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Menu, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LogoLink } from "@/components/brand/Logo";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { label: "Platform", href: "#platform" },
  { label: "Capabilities", href: "#capabilities" },
  { label: "How It Works", href: "#how-it-works" },
  { label: "Solutions", href: "#solutions" },
  { label: "Pricing", href: "#pricing" },
];

export function SiteNav({ transparent = false }: { transparent?: boolean }) {
  const [open, setOpen] = useState(false);

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-50 transition-all",
        transparent
          ? "bg-navy/60 backdrop-blur-md border-b border-white/10"
          : "bg-background/90 backdrop-blur-md border-b border-border",
      )}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <LogoLink tone={transparent ? "light" : "dark"} size="sm" />

        <nav className="hidden items-center gap-7 lg:flex" aria-label="Primary">
          {NAV_ITEMS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className={cn(
                "text-sm font-medium transition-colors",
                transparent
                  ? "text-primary-foreground/80 hover:text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-3 lg:flex">
          <Button
            asChild
            variant="ghost"
            size="sm"
            className={
              transparent
                ? "text-primary-foreground/90 hover:bg-white/10 hover:text-primary-foreground"
                : ""
            }
          >
            <Link to="/login">Sign In</Link>
          </Button>
          <Button asChild size="sm" variant={transparent ? "outline-light" : "default"}>
            <Link to="/signup">Get Started</Link>
          </Button>
        </div>

        <button
          type="button"
          className={cn(
            "rounded-md p-2 lg:hidden",
            transparent ? "text-primary-foreground" : "text-foreground",
          )}
          aria-expanded={open}
          aria-label="Toggle navigation"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {open && (
        <div
          className={cn(
            "border-t px-4 pb-6 pt-3 lg:hidden",
            transparent ? "border-white/10 bg-navy/95" : "border-border bg-background",
          )}
        >
          <nav className="flex flex-col gap-1" aria-label="Mobile">
            {NAV_ITEMS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className={cn(
                  "rounded-md px-3 py-2.5 text-sm font-medium",
                  transparent
                    ? "text-primary-foreground/85 hover:bg-white/10"
                    : "text-foreground hover:bg-secondary",
                )}
              >
                {item.label}
              </a>
            ))}
            <div className="mt-3 flex gap-3">
              <Button
                asChild
                variant="outline"
                className={cn(
                  "flex-1",
                  transparent && "border-white/25 text-primary-foreground hover:bg-white/10",
                )}
              >
                <Link to="/login">Sign In</Link>
              </Button>
              <Button asChild className="flex-1">
                <Link to="/signup">Get Started</Link>
              </Button>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
