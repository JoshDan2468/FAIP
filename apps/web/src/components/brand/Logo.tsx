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
  subtitleLayout = "inline",
}: {
  className?: string;
  tone?: "dark" | "light";
  size?: "sm" | "md" | "lg";
  showSubtitle?: boolean;
  subtitleLayout?: "inline" | "stacked";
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
        <path d="M10 7h13v3H13v4h9v3h-9v8h-3z" fill="white" />
      </svg>
      <span className={cn(subtitleLayout === "stacked" && "flex min-w-0 flex-col gap-1")}>
        <span
          className={cn(
            "font-semibold tracking-tight",
            textSize,
            tone === "light" ? "text-primary-foreground" : "text-foreground",
          )}
        >
          FAIP
        </span>
        {showSubtitle && (
          <span
            className={cn(
              subtitleLayout === "inline" && "ml-2",
              "font-normal text-[10px] leading-none tracking-normal",
              subtitleLayout === "inline" && "whitespace-nowrap",
              tone === "light" ? "text-primary-foreground/60" : "text-muted-foreground",
            )}
          >
            Flow assurance intelligence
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
