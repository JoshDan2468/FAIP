import { createFileRoute } from "@tanstack/react-router";
import { SiteNav } from "@/components/landing/SiteNav";
import { Hero } from "@/components/landing/Hero";
import {
  ChallengeSection,
  PlatformSection,
  CapabilitiesSection,
  HowItWorksSection,
  SolutionsSection,
  PreviewSection,
  PricingSection,
  FinalCtaSection,
} from "@/components/landing/LandingSections";
import { SiteFooter } from "@/components/landing/SiteFooter";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      {
        title: "FAIP — Predict the Risk. Protect the Flow.",
      },
      {
        name: "description",
        content:
          "FAIP is an AI-powered predictive engineering platform for pipeline flow assurance: hydrate risk assessment, operating scenario analysis, pipeline asset management and technical reporting.",
      },
      { property: "og:title", content: "FAIP — Predict the Risk. Protect the Flow." },
      {
        property: "og:description",
        content:
          "Intelligent pipeline flow assurance assessment for engineers, consultancies and energy operators.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LandingPage,
});

function LandingPage() {
  return (
    <div className="min-h-screen bg-background">
      <SiteNav transparent />
      <main>
        <Hero />
        <ChallengeSection />
        <PlatformSection />
        <CapabilitiesSection />
        <HowItWorksSection />
        <SolutionsSection />
        <PreviewSection />
        <PricingSection />
        <FinalCtaSection />
      </main>
      <SiteFooter />
    </div>
  );
}
