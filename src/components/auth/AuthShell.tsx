import type { ReactNode } from "react";
import { Logo, LogoLink } from "@/components/brand/Logo";

/**
 * Shared shell for the authentication screens: navy brand panel with the
 * platform tagline on desktop, centred form column on the right.
 */
export function AuthShell({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="grid min-h-svh lg:grid-cols-[1.05fr_1fr]">
      {/* Brand panel */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-navy p-10 text-primary-foreground lg:flex">
        <div
          className="grid-texture pointer-events-none absolute inset-0 opacity-[0.07]"
          aria-hidden="true"
        />
        <div
          className="absolute -bottom-40 -left-40 h-96 w-96 rounded-full bg-teal/10 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative">
          <LogoLink tone="light" />
        </div>
        <div className="relative max-w-md">
          <p className="font-mono text-xs uppercase tracking-[0.22em] text-teal">
            Flow Assurance Intelligence Platform
          </p>
          <p className="mt-5 text-balance text-2xl font-semibold leading-snug tracking-tight">
            Predict the Risk. Protect the Flow.
          </p>
          <p className="mt-4 text-sm leading-relaxed text-primary-foreground/60">
            Structured hydrate risk assessments, operating scenario analysis and technical reporting
            for engineering teams.
          </p>
        </div>
        <p className="relative font-mono text-[11px] uppercase tracking-widest text-primary-foreground/35">
          Prototype build · Demonstration data
        </p>
      </div>

      {/* Form column */}
      <div className="flex flex-col bg-background">
        <div className="flex h-16 items-center border-b border-border px-4 sm:px-8">
          <span className="lg:hidden">
            <LogoLink size="sm" />
          </span>
          <span className="hidden lg:block">
            <Logo
              size="sm"
              tone="dark"
              className="opacity-0 pointer-events-none"
              aria-hidden="true"
            />
          </span>
        </div>
        <div className="flex flex-1 items-center justify-center px-4 py-12 sm:px-8">
          <div className="w-full max-w-md">{children}</div>
        </div>
        {footer && (
          <div className="border-t border-border px-4 py-4 text-center text-xs text-muted-foreground sm:px-8">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
