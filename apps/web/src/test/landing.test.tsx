import type { ComponentType, ReactNode } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<typeof import("@tanstack/react-router")>()),
  Link: ({ to, children, ...props }: { to: string; children: ReactNode }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));
vi.mock("@/components/landing/IndustrialGallery", () => ({
  IndustrialGallery: () => <section id="industrial-gallery" />,
}));
vi.mock("@/components/landing/HeroVideo", () => ({
  HeroVideo: ({ sources }: { sources?: { desktop: string; mobile: string } }) => (
    <div data-testid="hero-media" data-desktop={sources?.desktop} data-mobile={sources?.mobile} />
  ),
}));
import { Route } from "@/routes/index";
import { CapabilitiesSection } from "@/components/landing/CapabilitiesSection";
import { SiteNav } from "@/components/landing/SiteNav";

afterEach(cleanup);

describe("public landing narrative", () => {
  it("renders every chapter, real navigation and truthful product access", () => {
    const Page = Route.options.component as ComponentType;
    const { container } = render(<Page />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Understand the flow. Anticipate the risk.",
    );
    for (const id of ["challenge", "industrial-gallery", "how-it-works", "platform-preview"])
      expect(container.querySelector(`#${id}`)).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: /conceptual subsea pipeline cutaway/i }),
    ).toHaveAttribute("src", "/landing/flow-assurance-pipeline.jpg");
    expect(
      screen.getByText(/not an asset-specific or measured operating view/i),
    ).toBeInTheDocument();
    const media = screen.getByTestId("hero-media");
    expect(media).toHaveAttribute("data-desktop", "/landing/underwater-loop.mp4");
    expect(media).toHaveAttribute("data-mobile", "/landing/underwater-loop-mobile.mp4");
    expect(screen.getByRole("img", { name: /Actual FAIP application/ })).toHaveAttribute(
      "src",
      "/landing/workspace-demo.png",
    );
    expect(screen.getByRole("link", { name: /Start your workspace/ })).toHaveAttribute(
      "href",
      "/signup",
    );
    for (const link of container.querySelectorAll<HTMLAnchorElement>('a[href^="#"]'))
      expect(container.querySelector(link.getAttribute("href")!)).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/\$XX|Real-Time Digital Twin|99%/);
  });

  it("supports keyboard capability exploration and labels planned workflows", () => {
    render(<CapabilitiesSection />);
    const workspaces = screen.getByRole("tab", { name: /Organisation workspaces/ });
    fireEvent.keyDown(workspaces, { key: "ArrowDown" });
    expect(screen.getByRole("tab", { name: /Team access/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Invite colleagues");
    fireEvent.click(screen.getByRole("tab", { name: /Assets & operating/ }));
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Planned workflow");
    fireEvent.keyDown(screen.getByRole("tab", { name: /Assets & operating/ }), { key: "End" });
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Validation required");
    fireEvent.keyDown(screen.getByRole("tab", { name: /Assessment & reporting/ }), { key: "Home" });
    expect(workspaces).toHaveAttribute("aria-selected", "true");
  });

  it("closes the mobile navigation with Escape and restores toggle focus", () => {
    render(<SiteNav />);
    fireEvent.click(screen.getByRole("button", { name: "Open navigation" }));
    expect(screen.getByRole("navigation", { name: "Mobile" })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("navigation", { name: "Mobile" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open navigation" })).toHaveFocus();
  });
});
