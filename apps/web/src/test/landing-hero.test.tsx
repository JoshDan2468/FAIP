import type { ReactNode } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Hero } from "@/components/landing/Hero";

vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<typeof import("@tanstack/react-router")>()),
  Link: ({ to, children, ...props }: { to: string; children: ReactNode }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));
afterEach(cleanup);

it("keeps the signup link available with the poster and no configured film", () => {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  try {
    const { container } = render(<Hero />);
    expect(screen.getByRole("link", { name: "Create your account" })).toHaveAttribute(
      "href",
      "/signup",
    );
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
    expect(screen.getByRole("link", { name: "Explore the systems" })).toHaveAttribute(
      "href",
      "#industrial-gallery",
    );
    expect(screen.getByText(/final video pending/)).toBeInTheDocument();
    expect(container.querySelector("video")).toBeNull();
  } finally {
    cleanup();
    vi.unstubAllGlobals();
  }
});
