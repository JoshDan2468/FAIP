import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { OrganisationForm } from "@/components/app/OrganisationForm";
import { OrganisationTeam } from "@/components/app/OrganisationTeam";
import { hasOrganisationPermission, permissionMatrix, type Workspace } from "@faip/contracts";
const id = "00000000-0000-4000-8000-000000000001";
const workspace: Workspace = {
  organisation: {
    id,
    name: "Pipeline Team",
    industry: "Engineering",
    country: "Nigeria",
    description: "",
    version: 1,
    status: "active",
    workspaceKind: "company",
    organisationSize: "2-10",
    website: "",
    registrationNumber: "",
    emailDomain: "",
    verificationStatus: "not_requested",
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-01T00:00:00.000Z",
  },
  membership: {
    id,
    organisationId: id,
    userId: id,
    role: "owner",
    status: "active",
    acceptedAt: "2026-11-01T00:00:00.000Z",
  },
  permissions: [...permissionMatrix.owner],
};
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
function team(value: Workspace, onLeave: () => Promise<void> = async () => {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <OrganisationTeam workspace={value} onRefresh={async () => {}} onLeave={onLeave} />
    </QueryClientProvider>,
  );
}
describe("organisation forms and permission controls", () => {
  it("lets a member leave through their own authenticated membership endpoint", async () => {
    const fetcher = vi.fn(async (url: string) =>
      url.endsWith(`/me/organisations/${id}`)
        ? new Response(null, { status: 204 })
        : Response.json({ items: [], nextCursor: null }),
    );
    vi.stubGlobal("fetch", fetcher);
    const onLeave = vi.fn().mockResolvedValue(undefined);
    team(
      {
        ...workspace,
        membership: { ...workspace.membership, role: "engineer" },
        permissions: [...permissionMatrix.engineer],
      },
      onLeave,
    );
    fireEvent.click(screen.getByRole("button", { name: "Leave workspace" }));
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Leave workspace" }),
    );
    await waitFor(() => expect(onLeave).toHaveBeenCalledOnce());
    expect(fetcher).toHaveBeenCalledWith(
      `/api/v1/me/organisations/${id}`,
      expect.objectContaining({ method: "DELETE", credentials: "include" }),
    );
  });
  it("reports a confirmed departure accurately when navigation fails", async () => {
    const fetcher = vi.fn(async (url: string) =>
      url.endsWith(`/me/organisations/${id}`)
        ? new Response(null, { status: 204 })
        : Response.json({ items: [], nextCursor: null }),
    );
    vi.stubGlobal("fetch", fetcher);
    team(
      {
        ...workspace,
        membership: { ...workspace.membership, role: "engineer" },
        permissions: [...permissionMatrix.engineer],
      },
      vi.fn().mockRejectedValue(new Error("navigation failed")),
    );
    fireEvent.click(screen.getByRole("button", { name: "Leave workspace" }));
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Leave workspace" }),
    );
    expect(await screen.findByRole("status")).toHaveTextContent("You left this workspace");
    expect(screen.queryByRole("button", { name: "Leave workspace" })).not.toBeInTheDocument();
    expect(
      fetcher.mock.calls.filter(([url]) => String(url).endsWith(`/me/organisations/${id}`)),
    ).toHaveLength(1);
  });
  it("validates and sends the organisation profile with a loading state", async () => {
    let finish!: () => void;
    const save = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    render(<OrganisationForm onSave={save} />);
    fireEvent.change(screen.getByLabelText("Organisation name"), {
      target: { value: "  New Team  " },
    });
    fireEvent.submit(screen.getByRole("button", { name: "Create organisation" }).closest("form")!);
    fireEvent.submit(screen.getByRole("button", { name: "Saving…" }).closest("form")!);
    expect(save).toHaveBeenCalledOnce();
    expect(save).toHaveBeenCalledWith({
      name: "New Team",
      industry: "",
      country: "",
      description: "",
    });
    expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
    finish();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Create organisation" })).not.toBeDisabled(),
    );
  });
  it("shows server-side stale-save errors and preserves profile version", async () => {
    const save = vi.fn().mockRejectedValue(new Error("Workspace changed; reload before saving"));
    render(<OrganisationForm workspace={workspace} onSave={save} />);
    fireEvent.submit(screen.getByRole("button", { name: "Save changes" }).closest("form")!);
    expect(await screen.findByRole("alert")).toHaveTextContent("reload before saving");
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ version: 1 }));
  });
  it("keeps viewer UI read-only and does not fetch restricted invitations", async () => {
    const fetcher = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          items: [
            {
              ...workspace.membership,
              role: "viewer",
              displayName: "Viewer",
              email: "viewer@faip.example",
            },
          ],
          nextCursor: null,
        }),
        { status: 200 },
      ),
    );
    vi.stubGlobal("fetch", fetcher);
    team({
      ...workspace,
      membership: { ...workspace.membership, role: "viewer" },
      permissions: [...permissionMatrix.viewer],
    });
    await screen.findByText("Viewer (you)");
    expect(screen.queryByRole("button", { name: "Invite member" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Remove" })).not.toBeInTheDocument();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("shows team errors with retry rather than inventing member data", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 503 })));
    team(workspace);
    expect(await screen.findByRole("alert")).toHaveTextContent("Unable to load this team");
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });
  it("opens an accessible invite dialog and enforces allowed role choices", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockImplementation(
          async () =>
            new Response(JSON.stringify({ items: [], nextCursor: null }), { status: 200 }),
        ),
    );
    team({
      ...workspace,
      membership: { ...workspace.membership, role: "admin" },
      permissions: [...permissionMatrix.admin],
    });
    await screen.findByText("No members on this page.");
    fireEvent.click(screen.getByRole("button", { name: "Invite member" }));
    expect(screen.getByRole("dialog", { name: "Invite a colleague" })).toBeInTheDocument();
    expect(screen.getByLabelText("Email address")).toHaveAttribute("type", "email");
    expect(screen.queryByRole("option", { name: "Administrator" })).not.toBeInTheDocument();
  });
  it("requires confirmation before cancelling a pending invitation", async () => {
    const invitation = {
      id,
      organisationId: id,
      email: "invitee@faip.example",
      role: "engineer",
      status: "pending",
      expiresAt: "2026-12-08T00:00:00.000Z",
      createdAt: "2026-12-01T00:00:00.000Z",
    };
    const fetcher = vi.fn(async (url: string, options?: RequestInit) => {
      if (options?.method === "DELETE") return new Response(null, { status: 204 });
      return Response.json({
        items: url.includes("/invitations") ? [invitation] : [],
        nextCursor: null,
      });
    });
    vi.stubGlobal("fetch", fetcher);
    team(workspace);
    fireEvent.click(await screen.findByRole("button", { name: "Cancel invitation" }));
    expect(fetcher.mock.calls.filter(([, options]) => options?.method === "DELETE")).toHaveLength(
      0,
    );
    const dialog = screen.getByRole("dialog", { name: "Cancel invitation?" });
    expect(dialog).toHaveTextContent(invitation.email);
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep invitation" }));
    expect(fetcher.mock.calls.filter(([, options]) => options?.method === "DELETE")).toHaveLength(
      0,
    );
    fireEvent.click(screen.getByRole("button", { name: "Cancel invitation" }));
    fireEvent.click(
      within(screen.getByRole("dialog", { name: "Cancel invitation?" })).getByRole("button", {
        name: "Cancel invitation",
      }),
    );
    await waitFor(() =>
      expect(fetcher.mock.calls.filter(([, options]) => options?.method === "DELETE")).toHaveLength(
        1,
      ),
    );
  });
  it("keeps organisation permission levels separate from platform privileges", () => {
    expect(hasOrganisationPermission("viewer", "members.manage")).toBe(false);
    expect(hasOrganisationPermission("engineer", "assessments.write")).toBe(true);
    expect(hasOrganisationPermission("admin", "ownership.transfer")).toBe(false);
    expect(hasOrganisationPermission("owner", "ownership.transfer")).toBe(true);
    expect(
      permissionMatrix.owner.some((permission) => String(permission).startsWith("platform.")),
    ).toBe(false);
  });
});
