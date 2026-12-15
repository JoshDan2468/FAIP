from pathlib import Path
r=Path.cwd()
p=r/'apps/web/src/routes/signup.tsx';s=p.read_text().replace('      if (!active) return;\n      setAccountType', '      if (!active) return;\n      setAccountType')
s=s.replace('      if (!active) return;\n      setInvited', '      if (!active) return;\n      setInvited') if False else s
s=s.replace('      if (!active) return;\n    }).finally', '      if (!active) return;\n    }).finally') if False else s
s=s.replace('      if (!active) return;\n      ', '      if (!active) return;\n      ',1)
s=s.replace('      if (!active) return;\n    ', '      if (!active) return;\n    ',1) if False else s
# The effect must restore intent and distinguish joining from company creation.
s=s.replace('      if (!active) return;\n      setChecking', '      if (!active) return;\n      setChecking') if False else s
s=s.replace('      if (!active) return;\n    }).catch', '      if (!active) return;\n    }).catch') if False else s
needle='''      if (!active) return;
    }).finally'''
# Insert immediately after successful pending lookup.
s=s.replace('''      if (!active) return;
    ''','''      if (!active) return;
    ''',1) if False else s
s=s.replace('''      if (!active) return;
    }).''','''      if (!active) return;
    }).''',1) if False else s
s=s.replace('''      if (!active) return;
''','''      if (!active) return;
      if (pending.pending) { setInvited(true); setAccountType("company"); }
      else {
        setInvited(false);
        let saved: string | null = null;
        try { saved = sessionStorage.getItem("faip.registrationType"); } catch { /* Optional draft. */ }
        const requested = new URLSearchParams(window.location.search).get("type");
        if (requested === "company" || saved === "company") setAccountType("company");
        else if (saved === "individual") setAccountType("individual");
      }
''',1)
p.write_text(s)
# Type-only compatibility correction: the existing caller explicitly supplies undefined.
p=r/'apps/web/src/lib/assessment-review-pdf.ts';s=p.read_text().replace('project?: Pick<EngineeringProject, "id" | "name">;','project?: Pick<EngineeringProject, "id" | "name"> | undefined;').replace('asset?: Pick<EngineeringAsset, "id" | "identifier" | "name">;','asset?: Pick<EngineeringAsset, "id" | "identifier" | "name"> | undefined;');p.write_text(s)
# Keep an actual professional-profile test; move its rendering away from onboarding.
p=r/'apps/web/src/test/authentication.test.tsx';s=p.read_text().replace('import { Route as SignupRoute }','import { ProfessionalProfileForm } from "@/components/auth/ProfessionalProfileForm";\nimport { Route as SignupRoute }',1)
s=s.replace('  session: vi.fn(),','  session: vi.fn(),\n  workspaces: vi.fn(),')
s=s.replace('vi.mock("@/lib/session",','vi.mock("@/lib/workspaces", () => ({ getServerOrganisations: mocks.workspaces }));\nvi.mock("@/lib/session",',1)
s=s.replace('  mocks.invalidate.mockResolvedValue(undefined);','  mocks.invalidate.mockResolvedValue(undefined);\n  mocks.workspaces.mockResolvedValue({ items: [], nextCursor: null });\n  window.history.replaceState({}, "", "/");')
# Replace obsolete second account-type selection test with no-repeat provisioning/intent tests.
start=s.index('  it("offers distinct personal, company and invitation paths')
end=s.index('  it("creates a company workspace',start)
s=s[:start]+'''  it("automatically opens a provisioned personal workspace without a repeated choice", async () => {
    const id = "00000000-0000-4000-8000-000000000001";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ accountType: "individual", pendingInvitation: false, workspaceId: id })));
    const Component = OnboardingRoute.options.component as ComponentType;
    render(<StrictMode><Component /></StrictMode>);
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({ to: "/app/workspaces/$organisationId", params: { organisationId: id } }));
    expect(screen.queryByText("Choose your workspace")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Professional title")).not.toBeInTheDocument();
  });
  it("resumes invitation review without unrelated workspace creation", async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({ accountType: "invitation", pendingInvitation: true, workspaceId: null }));
    vi.stubGlobal("fetch", fetcher);
    const Component = OnboardingRoute.options.component as ComponentType;
    render(<Component />);
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({ to: "/accept-invitation", search: { organisationId: "" } }));
    expect(fetcher).not.toHaveBeenCalledWith("/api/v1/workspaces", expect.anything());
  });
''' + s[end:]
# Existing professional draft persistence behavior remains exercised directly.
start=s.index('  it("saves a draft profile')
end=s.index('  it("automatically opens',start)
block=s[start:end]
block=block.replace('const Component = OnboardingRoute.options.component as ComponentType;\n    render(<Component />);','render(<ProfessionalProfileForm initial={initial} />);')
s=s[:start]+block+s[end:]
# Company starts with saved company intent, not another type choice.
start=s.index('  it("creates a company workspace');end=s.index('  it("keeps signup entries',start)
block=s[start:end]
block=block.replace('      if (url === "/api/v1/me/profile")','      if (url === "/api/v1/invitations/setup") return Response.json({ accountType: "company", pendingInvitation: false, workspaceId: null });\n      if (url === "/api/v1/me/profile")')
block=block.replace('    fireEvent.click(await screen.findByRole("button", { name: /Create a company workspace/ }));','    await screen.findByRole("heading", { name: "Set up your company workspace" });')
s=s[:start]+block+s[end:]
# Signup form tests include the pre-registration choice and pending invitation lookup.
for title,nexttitle in [('registers account credentials','allows a direct verification'),('keeps signup entries','toggles signup'),('toggles signup','shows the same recovery')]:
 start=s.index('  it("'+title);end=s.index('  it("'+nexttitle,start);block=s[start:end]
 block=block.replace('it("toggles signup and login password fields independently", () =>','it("toggles signup and login password fields independently", async () =>')
 block=block.replace('const fetcher = vi.fn();','const fetcher = vi.fn().mockResolvedValue(Response.json({ pending: false }));')
 block=block.replace('new Response("{}", { status: 200 })','Response.json({ pending: false })')
 block=block.replace('    const Signup = SignupRoute.options.component', '    vi.stubGlobal("fetch", vi.fn().mockImplementation(() => Promise.resolve(Response.json({ pending: false }))));\n    const Signup = SignupRoute.options.component')
 block=block.replace('    render(<Component />);','    render(<Component />);\n    fireEvent.click(await screen.findByRole("button", { name: /Individual —/ }));')
 block=block.replace('    const signup = render(<Signup />);','    const signup = render(<Signup />);\n    fireEvent.click(await screen.findByRole("button", { name: /Individual —/ }));')
 block=block.replace('expect(fetcher).toHaveBeenCalledTimes(1);','expect(fetcher).toHaveBeenCalledTimes(2);').replace('fetcher.mock.calls[0]!','fetcher.mock.calls[1]!')
 block=block.replace('      privacyAccepted: true,','      privacyAccepted: true,\n      persona: "individual-engineer",\n      onboardingKind: "individual",')
 block=block.replace('expect(fetcher).not.toHaveBeenCalled();','expect(fetcher).not.toHaveBeenCalledWith("/api/auth/sign-up/email", expect.anything());')
 s=s[:start]+block+s[end:]
p.write_text(s)
