import { createFileRoute } from "@tanstack/react-router";
import { SiteNav } from "@/components/landing/SiteNav";
import { Hero } from "@/components/landing/Hero";
import { IndustrialGallery } from "@/components/landing/IndustrialGallery";
import {
  ChallengeSection,
  HowItWorksSection,
  PreviewSection,
  FinalCtaSection,
} from "@/components/landing/LandingSections";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { underwaterMedia } from "@/components/landing/underwater-media";
import "@/components/landing/landing.css";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "FAIP — Understand the Flow. Anticipate the Risk." },
      {
        name: "description",
        content:
          "A digital workspace for pipeline flow assurance teams. Create your account, establish an organisation and build shared engineering context.",
      },
      { property: "og:title", content: "FAIP — Understand the Flow. Anticipate the Risk." },
      {
        property: "og:description",
        content:
          "Explore FAIP's organisation workspace and the engineering workflows being developed for pipeline flow assurance.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LandingPage,
});

function LandingPage() {
  return (
    <div className="landing-page">
      <SiteNav />
      <main id="main-content">
        <Hero media={underwaterMedia} />
        <ChallengeSection />
        <IndustrialGallery />
        <HowItWorksSection />
        <PreviewSection />
        <FinalCtaSection />
      </main>
      <SiteFooter />
    </div>
  );
}
