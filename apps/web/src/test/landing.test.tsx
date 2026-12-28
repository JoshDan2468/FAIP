import type { ComponentType, ReactNode } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<typeof import("@tanstack/react-router")>()),
  Link: ({ to, children, ...props }: { to: string; children: ReactNode }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));
import { Route } from "@/routes/index";

afterEach(cleanup);

describe("public landing narrative", () => {
  it("renders a clear beta workspace story and working navigation", () => {
    const Page = Route.options.component as ComponentType;
    const { container } = render(<Page />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      /Flow assurance for\s*subsea pipelines\./,
    );
    for (const id of ["overview", "workspace", "capabilities"])
      expect(container.querySelector(`#${id}`)).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /FAIP demonstration workspace/ })).toHaveAttribute(
      "src",
      "/landing/workspace-demo.png",
    );
    expect(screen.getAllByRole("link", { name: /Create an account/ })[0]).toHaveAttribute(
      "href",
      "/signup",
    );
    for (const link of container.querySelectorAll<HTMLAnchorElement>('a[href^="#"]'))
      expect(container.querySelector(link.getAttribute("href")!)).toBeInTheDocument();
    expect(screen.getByText(/Restricted beta/)).toBeInTheDocument();
    expect(container.querySelector("video")).not.toBeInTheDocument();
    expect(container.textContent).not.toMatch(/[—–]/);
  });
});
