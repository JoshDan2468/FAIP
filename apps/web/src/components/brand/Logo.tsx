import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

/**
 * FAIP brand mark. Deliberately self-contained so the name and mark can be
 * rebranded later by editing this file only.
 */
export function Logo({
  className,
  tone = "dark",
  size = "md",
  showSubtitle = true,
}: {
  className?: string;
  tone?: "dark" | "light";
  size?: "sm" | "md" | "lg";
  showSubtitle?: boolean;
}) {
  const textSize = size === "lg" ? "text-2xl" : size === "sm" ? "text-base" : "text-xl";
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <svg
        viewBox="0 0 32 32"
        aria-hidden="true"
        className={size === "sm" ? "h-6 w-6" : "h-8 w-8"}
        fill="none"
      >
        <rect x="1.5" y="1.5" width="29" height="29" rx="7" className="fill-teal" />
        <path
          d="M8 21.5c0-5 3.6-6.8 8-6.8s8 1.2 8-4.2"
          stroke="oklch(0.128 0.027 236.9)"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <circle cx="8" cy="21.5" r="2.4" fill="oklch(0.128 0.027 236.9)" />
        <circle cx="24" cy="10.5" r="2.4" fill="oklch(1 0 0)" />
      </svg>
      <span
        className={cn(
          "font-semibold tracking-tight",
          textSize,
          tone === "light" ? "text-primary-foreground" : "text-foreground",
        )}
      >
        FAIP
        {showSubtitle && (
          <span
            className={cn(
              "ml-2 font-normal",
              tone === "light" ? "text-primary-foreground/60" : "text-muted-foreground",
            )}
          >
            <span className="hidden sm:inline">Flow Assurance Intelligence Platform</span>
            <span className="sm:hidden">FAIP</span>
          </span>
        )}
      </span>
    </span>
  );
}

export function LogoLink(props: React.ComponentProps<typeof Logo>) {
  return (
    <Link to="/" aria-label="FAIP home">
      <Logo {...props} />
    </Link>
  );
}
