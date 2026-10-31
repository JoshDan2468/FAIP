import { Link } from "@tanstack/react-router";
import { LogoLink } from "@/components/brand/Logo";

const FOOTER_NAV = [
  {
    heading: "Platform",
    links: [
      { label: "Overview", href: "#platform" },
      { label: "Capabilities", href: "#capabilities" },
      { label: "How It Works", href: "#how-it-works" },
      { label: "Pricing", href: "#pricing" },
    ],
  },
  {
    heading: "Workspace",
    links: [
      { label: "Pipeline Assets", href: "#capabilities" },
      { label: "Assessments", href: "#platform-preview" },
      { label: "Scenario Comparison", href: "#capabilities" },
      { label: "Reports", href: "#capabilities" },
    ],
  },
  {
    heading: "Company",
    links: [
      { label: "About FAIP", href: "#solutions" },
      { label: "Contact", href: "mailto:contact@example.com" },
      { label: "Careers", href: "#solutions" },
      { label: "Support", href: "mailto:support@example.com" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-white/10 bg-navy-deep text-primary-foreground">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <LogoLink tone="light" size="sm" />
            <p className="mt-5 max-w-sm text-sm leading-relaxed text-primary-foreground/60">
              An intelligent engineering platform supporting pipeline risk assessments, operating
              scenario analysis, and informed flow assurance decisions for the energy industry.
            </p>
            <div className="mt-6 space-y-1.5 font-mono text-xs text-primary-foreground/45">
              <p>hello@example.com · +00 000 000 000</p>
              <p>Address placeholder — to be confirmed</p>
            </div>
          </div>

          {FOOTER_NAV.map((group) => (
            <div key={group.heading}>
              <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-primary-foreground/50">
                {group.heading}
              </h3>
              <ul className="mt-4 space-y-2.5">
                {group.links.map((link) => (
                  <li key={link.label}>
                    {link.href.startsWith("mailto:") ? (
                      <a
                        href={link.href}
                        className="text-sm text-primary-foreground/75 transition-colors hover:text-teal"
                      >
                        {link.label}
                      </a>
                    ) : (
                      <a
                        href={link.href}
                        className="text-sm text-primary-foreground/75 transition-colors hover:text-teal"
                      >
                        {link.label}
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-14 flex flex-col gap-4 border-t border-white/10 pt-8 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-primary-foreground/45">
            © {new Date().getFullYear()} FAIP. Prototype demonstration — not yet a commercially
            released product.
          </p>
          <div className="flex gap-6 text-xs text-primary-foreground/60">
            <a href="#privacy" className="transition-colors hover:text-teal">
              Privacy Policy
            </a>
            <a href="#terms" className="transition-colors hover:text-teal">
              Terms of Service
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
