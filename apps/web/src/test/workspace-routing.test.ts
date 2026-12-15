import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock("@/lib/workspaces", () => ({ getServerOrganisations: mocks.list }));
import { Route } from "@/routes/app.index";
const load = Route.options.loader as (context: { deps: { choose?: boolean } }) => Promise<unknown>;
beforeEach(() => vi.clearAllMocks());
describe("authenticated workspace destination", () => {
  it("opens exactly one authorised workspace without a chooser", async () => {
    mocks.list.mockResolvedValue({ items: [{ id: "workspace-a" }], nextCursor: null });
    await expect(load({ deps: {} })).rejects.toMatchObject({
      options: { to: "/app/workspaces/$organisationId", params: { organisationId: "workspace-a" } },
    });
  });
  it("resumes setup with no authorised memberships", async () => {
    mocks.list.mockResolvedValue({ items: [], nextCursor: null });
    await expect(load({ deps: {} })).rejects.toMatchObject({ options: { to: "/onboarding" } });
  });
  it("keeps the complete chooser and never treats an incomplete page as a sole membership", async () => {
    const page = { items: [{ id: "workspace-a" }], nextCursor: "more" };
    mocks.list.mockResolvedValue(page);
    await expect(load({ deps: {} })).resolves.toEqual(page);
  });
  it("allows opening All workspaces even with one membership", async () => {
    const page = { items: [{ id: "workspace-a" }], nextCursor: null };
    mocks.list.mockResolvedValue(page);
    await expect(load({ deps: { choose: true } })).resolves.toEqual(page);
  });
});
