import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  memberListSchema,
  invitationListSchema,
  invitationSummarySchema,
  invitationInputSchema,
  type Workspace,
  type DirectoryMember,
} from "@faip/contracts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogHeader,
  DialogTrigger,
} from "@/components/ui/dialog";
import { workspaceRequest, emptyResponse } from "@/lib/workspace-client";

const roleLabel = (role: string) =>
  role === "admin" ? "Administrator" : role[0]!.toUpperCase() + role.slice(1);
function MemberControls({
  member,
  workspace,
  busy,
  onRole,
  onRemove,
}: {
  member: DirectoryMember;
  workspace: Workspace;
  busy: boolean;
  onRole(role: string): void;
  onRemove(): void;
}) {
  const [role, setRole] = useState(member.role);
  const canManage =
    workspace.membership.role === "owner" ||
    (workspace.membership.role === "admin" && ["engineer", "viewer"].includes(member.role));
  return canManage ? (
    <div className="flex flex-wrap items-center gap-2">
      <select
        aria-label={`Role for ${member.displayName}`}
        className="rounded-md border border-input bg-background p-2 text-sm"
        value={role}
        disabled={busy}
        onChange={(event) => setRole(event.target.value as typeof role)}
      >
        {member.role === "owner" && (
          <option value="owner" disabled>
            Owner
          </option>
        )}
        {workspace.membership.role === "owner" && <option value="admin">Administrator</option>}
        <option value="engineer">Engineer</option>
        <option value="viewer">Viewer</option>
      </select>
      <Button
        size="sm"
        variant="outline"
        disabled={busy || role === member.role}
        onClick={() => onRole(role)}
      >
        Save role
      </Button>
      <Button size="sm" variant="ghost" disabled={busy} onClick={onRemove}>
        Remove
      </Button>
    </div>
  ) : (
    <span className="text-sm">{roleLabel(member.role)}</span>
  );
}
export function OrganisationTeam({
  workspace,
  onRefresh,
  onLeave,
}: {
  workspace: Workspace;
  onRefresh(): Promise<void>;
  onLeave(): Promise<void>;
}) {
  const org = workspace.organisation.id,
    base = `/organisations/${org}`,
    client = useQueryClient();
  const [memberAfter, setMemberAfter] = useState<string>(),
    [invitationAfter, setInvitationAfter] = useState<string>();
  const [inviteOpen, setInviteOpen] = useState(false),
    [leaveOpen, setLeaveOpen] = useState(false),
    [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [transferId, setTransferId] = useState("");
  const [leftWorkspace, setLeftWorkspace] = useState(false);
  const actionPending = useRef(false);
  const [cancelInvitation, setCancelInvitation] = useState<{ id: string; email: string } | null>(
    null,
  );
  const [confirmation, setConfirmation] = useState<{
    kind: "remove" | "transfer";
    member: DirectoryMember;
  } | null>(null);
  const manageInvites = workspace.permissions.includes("invitations.manage");
  const query = useQuery({
    queryKey: [
      "team",
      org,
      workspace.membership.userId,
      manageInvites,
      memberAfter,
      invitationAfter,
    ],
    queryFn: async () => {
      const [members, invitations] = await Promise.all([
        workspaceRequest(
          `${base}/members?limit=25${memberAfter ? `&after=${memberAfter}` : ""}`,
          memberListSchema,
        ),
        manageInvites
          ? workspaceRequest(
              `${base}/invitations?limit=25${invitationAfter ? `&after=${invitationAfter}` : ""}`,
              invitationListSchema,
            )
          : Promise.resolve({ items: [], nextCursor: null }),
      ]);
      return { members, invitations };
    },
  });
  async function perform(key: string, action: () => Promise<unknown>) {
    if (actionPending.current) return false;
    actionPending.current = true;
    setBusy(key);
    setError("");
    setNotice("");
    try {
      await action();
      setNotice("Workspace updated.");
      try {
        await client.invalidateQueries({ queryKey: ["team", org] });
        await onRefresh();
      } catch {
        setNotice(
          "Workspace updated, but the latest details could not be refreshed. Reload to check.",
        );
      }
      return true;
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unable to complete this action.");
      await client.invalidateQueries({ queryKey: ["team", org] }).catch(() => undefined);
      return false;
    } finally {
      actionPending.current = false;
      setBusy("");
    }
  }
  async function leaveWorkspace() {
    if (actionPending.current) return;
    actionPending.current = true;
    setBusy("leave");
    setError("");
    try {
      await workspaceRequest(`/me/organisations/${org}`, emptyResponse, "DELETE");
      setLeaveOpen(false);
      setLeftWorkspace(true);
      client.clear();
      try {
        await onLeave();
      } catch {
        setError(
          "You left this workspace, but the workspace list could not open. Return to your workspaces to continue.",
        );
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to leave this workspace.");
    } finally {
      actionPending.current = false;
      setBusy("");
    }
  }
  if (leftWorkspace)
    return (
      <section role="status" className="rounded-lg border border-border p-4 text-sm">
        <p>{error || "You left this workspace."}</p>
        <a href="/app" className="mt-2 inline-block underline">
          Return to workspaces
        </a>
      </section>
    );
  return (
    <section>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">Team members</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Membership permissions are checked by the server for every action.
          </p>
        </div>
        {manageInvites && (
          <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
            <DialogTrigger asChild>
              <Button>Invite member</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Invite a colleague</DialogTitle>
                <DialogDescription>
                  The invitation expires in seven days. It grants membership after the recipient
                  verifies their email and accepts.
                </DialogDescription>
              </DialogHeader>
              <form
                className="space-y-4"
                onSubmit={async (event) => {
                  event.preventDefault();
                  const values = new FormData(event.currentTarget);
                  const input = invitationInputSchema.safeParse({
                    email: String(values.get("email")),
                    role: String(values.get("role")),
                  });
                  if (!input.success) {
                    setError("Enter a valid email and role.");
                    return;
                  }
                  if (
                    await perform("invite", () =>
                      workspaceRequest(
                        `${base}/invitations`,
                        invitationSummarySchema,
                        "POST",
                        input.data,
                      ),
                    )
                  )
                    setInviteOpen(false);
                }}
              >
                {error && (
                  <p role="alert" className="text-sm text-destructive">
                    {error}
                  </p>
                )}
                <div className="space-y-1.5">
                  <Label htmlFor="invite-email">Email address</Label>
                  <Input
                    id="invite-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    maxLength={320}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="invite-role">Organisation role</Label>
                  <select
                    id="invite-role"
                    name="role"
                    className="w-full rounded-md border border-input bg-background p-2 text-sm"
                    defaultValue="engineer"
                  >
                    {workspace.membership.role === "owner" && (
                      <option value="admin">Administrator</option>
                    )}
                    <option value="engineer">Engineer</option>
                    <option value="viewer">Viewer</option>
                  </select>
                </div>
                <p className="text-xs text-muted-foreground">
                  Invitations do not allocate paid seats or charge the organisation.
                </p>
                <Button type="submit" disabled={!!busy}>
                  {busy === "invite" ? "Sending…" : "Send invitation"}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>
      <div className="mb-6 flex justify-end">
        <Dialog open={leaveOpen} onOpenChange={setLeaveOpen}>
          <DialogTrigger asChild>
            <Button type="button" variant="outline">
              Leave workspace
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Leave {workspace.organisation.name}?</DialogTitle>
              <DialogDescription>
                You will lose access to this workspace and its engineering records. An owner must
                transfer ownership before leaving.
              </DialogDescription>
            </DialogHeader>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <div className="flex justify-end gap-3">
              <Button
                type="button"
                variant="outline"
                disabled={!!busy}
                onClick={() => setLeaveOpen(false)}
              >
                Keep access
              </Button>
              <Button type="button" disabled={!!busy} onClick={() => void leaveWorkspace()}>
                {busy === "leave" ? "Leaving…" : "Leave workspace"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
      {error && !inviteOpen && !leaveOpen && !confirmation && !cancelInvitation && (
        <p role="alert" className="mb-4 text-sm text-destructive">
          {error}{" "}
          <a href="/login" className="underline">
            Sign in again if required
          </a>
          .
        </p>
      )}
      {notice && (
        <p role="status" className="mb-4 text-sm text-teal-strong">
          {notice}
        </p>
      )}
      {query.isPending ? (
        <p role="status">Loading team…</p>
      ) : query.isError ? (
        <div role="alert" className="rounded-xl border border-border bg-background p-5">
          <p>Unable to load this team.</p>
          <Button variant="outline" className="mt-3" onClick={() => void query.refetch()}>
            Retry
          </Button>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border border-border bg-background">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Organisation members and roles</caption>
              <thead className="border-b border-border">
                <tr>
                  <th className="p-4" scope="col">
                    Member
                  </th>
                  <th className="p-4" scope="col">
                    Status
                  </th>
                  <th className="p-4" scope="col">
                    Role and actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {query.data.members.items.map((member) => (
                  <tr
                    key={`${member.id}:${member.role}:${member.status}`}
                    className="border-b border-border last:border-0"
                  >
                    <td className="p-4">
                      <p className="font-medium">
                        {member.displayName}
                        {member.userId === workspace.membership.userId ? " (you)" : ""}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">{member.email}</p>
                    </td>
                    <td className="p-4 capitalize">{member.status}</td>
                    <td className="p-4">
                      <MemberControls
                        member={member}
                        workspace={workspace}
                        busy={!!busy}
                        onRole={(role) =>
                          void perform(member.id, () =>
                            workspaceRequest(
                              `${base}/members/${member.id}`,
                              emptyResponse,
                              "PATCH",
                              { role },
                            ),
                          )
                        }
                        onRemove={() => setConfirmation({ kind: "remove", member })}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!query.data.members.items.length && (
              <p className="p-5 text-muted-foreground">No members on this page.</p>
            )}
          </div>
          <div className="mt-3 flex gap-3">
            {memberAfter && (
              <Button size="sm" variant="outline" onClick={() => setMemberAfter(undefined)}>
                First page
              </Button>
            )}
            {query.data.members.nextCursor && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setMemberAfter(query.data.members.nextCursor!)}
              >
                Next members
              </Button>
            )}
          </div>
          {manageInvites && (
            <div className="mt-10">
              <h3 className="mb-4 font-semibold">Invitations</h3>
              {query.data.invitations.items.length ? (
                <ul className="divide-y divide-border rounded-xl border border-border bg-background">
                  {query.data.invitations.items.map((invitation) => (
                    <li
                      key={invitation.id}
                      className="flex flex-wrap items-center justify-between gap-3 p-4"
                    >
                      <div>
                        <p className="text-sm font-medium">{invitation.email}</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {roleLabel(invitation.role)} · {invitation.status} · expires{" "}
                          {new Date(invitation.expiresAt).toLocaleDateString()}
                        </p>
                      </div>
                      {invitation.status === "pending" &&
                        (workspace.membership.role === "owner" || invitation.role !== "admin") && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={!!busy}
                            onClick={() => {
                              setError("");
                              setCancelInvitation({ id: invitation.id, email: invitation.email });
                            }}
                          >
                            Cancel invitation
                          </Button>
                        )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-xl border border-dashed border-border p-5 text-sm text-muted-foreground">
                  No invitations yet. Invite a colleague to get started.
                </p>
              )}
              <div className="mt-3 flex gap-3">
                {invitationAfter && (
                  <Button size="sm" variant="outline" onClick={() => setInvitationAfter(undefined)}>
                    First invitations
                  </Button>
                )}
                {query.data.invitations.nextCursor && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setInvitationAfter(query.data.invitations.nextCursor!)}
                  >
                    Next invitations
                  </Button>
                )}
              </div>
            </div>
          )}
          {workspace.permissions.includes("ownership.transfer") && (
            <div className="mt-10 rounded-xl border border-border bg-background p-5">
              <h3 className="font-semibold">Transfer ownership</h3>
              <p className="mt-2 text-sm text-muted-foreground">
                Select another active member. You will become an administrator. Signing in within
                the last five minutes is required.
              </p>
              <label htmlFor="transfer-member" className="mt-4 block text-sm">
                New owner
              </label>
              <div className="mt-2 flex flex-wrap gap-3">
                <select
                  id="transfer-member"
                  value={transferId}
                  onChange={(event) => setTransferId(event.target.value)}
                  className="max-w-full rounded-md border border-input bg-background p-2 text-sm"
                >
                  <option value="">Select a member on this page</option>
                  {query.data.members.items
                    .filter(
                      (member) =>
                        member.userId !== workspace.membership.userId && member.status === "active",
                    )
                    .map((member) => (
                      <option key={member.id} value={member.id}>
                        {member.displayName}
                      </option>
                    ))}
                </select>
                <Button
                  variant="outline"
                  disabled={!transferId || !!busy}
                  onClick={() => {
                    const member = query.data.members.items.find(
                      (member) => member.id === transferId,
                    );
                    if (member) setConfirmation({ kind: "transfer", member });
                  }}
                >
                  Transfer ownership
                </Button>
              </div>
            </div>
          )}
        </>
      )}
      <Dialog
        open={!!confirmation}
        onOpenChange={(open) => {
          if (!open && !busy) setConfirmation(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {confirmation?.kind === "remove" ? "Remove member?" : "Transfer ownership?"}
            </DialogTitle>
            <DialogDescription>
              {confirmation?.kind === "remove"
                ? `${confirmation.member.displayName} will lose access to this workspace. The last owner cannot be removed.`
                : `${confirmation?.member.displayName ?? "The selected member"} will become owner and you will become an administrator.`}
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-3">
            <Button variant="outline" disabled={!!busy} onClick={() => setConfirmation(null)}>
              Keep current access
            </Button>
            <Button
              disabled={!!busy}
              onClick={async () => {
                if (!confirmation) return;
                const change = confirmation;
                const success = await perform(change.member.id, () =>
                  change.kind === "remove"
                    ? workspaceRequest(
                        `${base}/members/${change.member.id}`,
                        emptyResponse,
                        "DELETE",
                      )
                    : workspaceRequest(`${base}/ownership`, emptyResponse, "POST", {
                        membershipId: change.member.id,
                      }),
                );
                if (success) {
                  setConfirmation(null);
                  if (
                    change.kind === "remove" &&
                    change.member.userId === workspace.membership.userId
                  )
                    await onLeave();
                }
              }}
            >
              {busy ? "Updating…" : "Confirm"}
            </Button>
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!cancelInvitation}
        onOpenChange={(open) => {
          if (!open && !busy) setCancelInvitation(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel invitation?</DialogTitle>
            <DialogDescription>
              The invitation for {cancelInvitation?.email} will no longer be usable. You can send a
              new invitation later.
            </DialogDescription>
          </DialogHeader>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-3">
            <Button variant="outline" disabled={!!busy} onClick={() => setCancelInvitation(null)}>
              Keep invitation
            </Button>
            <Button
              disabled={!!busy}
              onClick={async () => {
                if (!cancelInvitation) return;
                const invitationId = cancelInvitation.id;
                if (
                  await perform(invitationId, () =>
                    workspaceRequest(
                      `${base}/invitations/${invitationId}`,
                      emptyResponse,
                      "DELETE",
                    ),
                  )
                )
                  setCancelInvitation(null);
              }}
            >
              {busy ? "Cancelling…" : "Cancel invitation"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
