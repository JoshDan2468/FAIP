from pathlib import Path
r=Path.cwd()
p=r/'apps/web/src/routes/app.index.tsx';s=p.read_text().replace('workspaces.items[0].id','workspaces.items[0]!.id').replace('useState(initial),','useState<{ items: typeof initial.items; nextCursor: string | null }>(initial),');p.write_text(s)
p=r/'apps/web/src/components/app/OperatingScenarioWorkspace.tsx';s=p.read_text().replace('initialScenarioId?: string;','initialScenarioId?: string | undefined;');p.write_text(s)
p=r/'apps/web/src/test/authentication.test.tsx';s=p.read_text();start=s.index('  it("saves a draft profile');end=s.index('  it("automatically opens',start);block=s[start:end].replace('      completedAt: null,\n    };','      completedAt: null,\n    } as const;').replace('''    expect(
      await screen.findByRole("heading", { name: "Your engineering profile" }),
    ).toBeInTheDocument();''','    expect(screen.getByLabelText(/Professional title/)).toBeInTheDocument();').replace('''    expect(
      await screen.findByRole("heading", { name: "Choose your workspace" }),
    ).toBeInTheDocument();''','    await waitFor(() => expect(fetcher.mock.calls.some(([url]) => url === "/api/v1/me/profile/complete")).toBe(true));');s=s[:start]+block+s[end:];p.write_text(s)
p=r/'apps/api/src/tests/database.integration.test.ts';s=p.read_text();# one exact projection gains explicit optional-profile completeness
s=s.replace('        required: false,\n      },\n    });\n    const page =', '        required: false,\n        profileComplete: false,\n      },\n    });\n    const page =',1)
start=s.index('describe("Better Auth with restricted PostgreSQL identities"')
s=s[:start]+s[start:].replace('  let authUserId: string;','  let authUserId: string;\n  let integration: ReturnType<typeof createAuthentication>;\n  let authEnv: ReturnType<typeof validateServerEnv>;',1).replace('    const authIntegration = createAuthentication(','    authEnv = env;\n    const authIntegration = integration = createAuthentication(',1)
# Insert M01 tests before the existing negative registration test, within real-auth describe.
marker='  it("does not duplicate identities or reveal duplicate registration"'
pos=s.index(marker)
addition='''  it("M01 provisions once across concurrent setup, retries and a lost response without completing enrichment", async () => {
    const email = "m01-personal@faip.example";
    await post("/sign-up/email", { name: "M01 Personal", email, password, privacyAccepted: true,
      persona: "individual-engineer", onboardingKind: "individual" }).expect(200);
    await request(app).post("/api/v1/invitations/setup").set("Origin", origin).send({}).expect(401);
    await login(email).then((response) => expect(response.status).toBe(403));
    await verifyLatest(email);
    const cookie = cookies(await login(email));
    const parallelDatabase = createDatabase(runtimeUrl, 5);
    try {
      const parallelApp = createApp({ env: authEnv, database: parallelDatabase, authIntegration: integration });
      const setup = () => request(parallelApp).post("/api/v1/invitations/setup").set("Origin", origin).set("Cookie", cookie).send({}).expect(200);
      const responses = await Promise.all(Array.from({ length: 5 }, setup));
      const list = (await request(app).get("/api/v1/me/organisations").set("Cookie", cookie).expect(200)).body;
      expect(list.items).toHaveLength(1);
      const id = list.items[0].id;
      expect(list.items[0]).toMatchObject({ name: "M01 Personal's workspace", workspaceKind: "personal", role: "owner" });
      for (const response of responses) expect(response.body.workspaceId === null || response.body.workspaceId === id).toBe(true);
      // Discarded responses and a later retry have no durable side effect beyond the one workspace.
      await setup();
      expect((await request(app).get("/api/v1/me/organisations").set("Cookie", cookie)).body.items).toHaveLength(1);
      const profile = (await request(app).get("/api/v1/me/profile").set("Cookie", cookie).expect(200)).body;
      expect(profile).toMatchObject({ jobTitle: "", discipline: "", completedAt: null, required: true });
      const me = (await request(app).get("/api/v1/me").set("Cookie", cookie).expect(200)).body;
      expect(me.registration).toMatchObject({ required: false, profileComplete: false });
      await request(app).get(`/api/v1/organisations/${id}/workspace`).set("Cookie", cookie).expect(200);
      const empty = (await request(app).get(`/api/v1/organisations/${id}/engineering-summary`).set("Cookie", cookie).expect(200)).body;
      expect(empty.projects.count).toBe(0); expect(empty.scenarios.count).toBe(0);
      // Restore an interrupted minimum-setup flag; existing engineering records must not be replaced.
      await owner.query("UPDATE users SET onboarding_required=true WHERE email=$1", [email]);
      await setup();
      expect((await request(app).get("/api/v1/me/organisations").set("Cookie", cookie)).body.items[0].id).toBe(id);
    } finally { await parallelDatabase.close(); }
  }, 20000);
  it("M01 retains Company intent, creates no personal workspace, and counts empty/populated summaries", async () => {
    for (const kind of ["personal", "company"] as const) {
      const email = `m01-summary-${kind}@faip.example`;
      await post("/sign-up/email", { name: `M01 ${kind}`, email, password, privacyAccepted: true,
        persona: kind === "company" ? "organisation" : "individual-engineer",
        onboardingKind: kind === "company" ? "new-company" : "individual" }).expect(200);
      await verifyLatest(email);
      const cookie = cookies(await login(email));
      const setup = (await request(app).post("/api/v1/invitations/setup").set("Origin", origin).set("Cookie", cookie).send({}).expect(200)).body;
      let id = setup.workspaceId;
      if (kind === "company") {
        expect(setup).toMatchObject({ accountType: "company", workspaceId: null });
        expect((await request(app).get("/api/v1/me/organisations").set("Cookie", cookie)).body.items).toHaveLength(0);
        id = (await request(app).post("/api/v1/workspaces").set("Origin", origin).set("Cookie", cookie)
          .send({ kind: "company", name: "M01 Summary Company", country: "Nigeria", industry: "Engineering", organisationSize: "2-10" }).expect(201)).body.organisationId;
      }
      const getSummary = () => request(app).get(`/api/v1/organisations/${id}/engineering-summary`).set("Cookie", cookie).expect(200);
      expect((await getSummary()).body.scenarios).toEqual({ count: 0, recent: [] });
      const project = (await request(app).post(`/api/v1/organisations/${id}/projects`).set("Origin", origin).set("Cookie", cookie)
        .send({ name: "Preserved M01 project", status: "draft", description: "Synthetic regression record" }).expect(201)).body;
      const asset = (await request(app).post(`/api/v1/organisations/${id}/assets`).set("Origin", origin).set("Cookie", cookie)
        .send({ projectId: project.id, identifier: "M01-01", name: "M01 asset", description: "", assetType: "flowline", status: "draft", material: "steel", insulation: "",
          specifications: { lengthM: 1000, outerDiameterMm: 300, wallThicknessMm: 20, designPressureBarg: 100, designTemperatureC: 80, waterDepthM: 1000 } }).expect(201)).body;
      for (const inputs of [{}, { T_inlet: 20, P_inlet: 30, insulation: 1 }]) {
        await request(app).post(`/api/v1/organisations/${id}/assets/${asset.id}/scenarios`).set("Origin", origin).set("Cookie", cookie)
          .send({ name: `M01 draft ${Object.keys(inputs).length}`, description: "Test values only", modelInputs: inputs, inputSources: {} }).expect(201);
      }
      const summary = (await getSummary()).body;
      expect(summary.projects.count).toBe(1); expect(summary.assets.count).toBe(1); expect(summary.scenarios.count).toBe(2);
      expect(summary.scenarios.recent.map((item: { providedInputCount: number }) => item.providedInputCount).sort()).toEqual([0, 3]);
      await request(app).post("/api/v1/invitations/setup").set("Origin", origin).set("Cookie", cookie).send({}).expect(200);
      expect((await getSummary()).body).toEqual(summary);
      await request(app).get(`/api/v1/organisations/${orgB}/engineering-summary`).set("Cookie", cookie).expect(404);
    }
  }, 20000);
  it("M01 never provisions an unrelated workspace for invitation intent or a sealed pending invitation", async () => {
    for (const intent of ["existing-project", "individual"] as const) {
      const email = `m01-invited-${intent}@faip.example`;
      await post("/sign-up/email", { name: "M01 Invitee", email, password, privacyAccepted: true,
        persona: "organisation", onboardingKind: intent }).expect(200);
      await verifyLatest(email);
      const cookie = cookies(await login(email));
      const pending = await request(app).post("/api/v1/invitations/pending").set("Origin", origin)
        .send({ organisationId: orgA, token: "x".repeat(43) }).expect(200);
      const combined = cookie + "; " + cookies(pending);
      const setup = await request(app).post("/api/v1/invitations/setup").set("Origin", origin).set("Cookie", combined).send({}).expect(200);
      expect(setup.body).toMatchObject({ pendingInvitation: true, workspaceId: null });
      expect((await request(app).get("/api/v1/me/organisations").set("Cookie", cookie)).body.items).toHaveLength(0);
      await request(app).post("/api/v1/invitations/pending/accept").set("Origin", origin).set("Cookie", combined).send({}).expect(404);
      expect((await request(app).get("/api/v1/me/organisations").set("Cookie", cookie)).body.items).toHaveLength(0);
    }
  }, 20000);
'''
s=s[:pos]+addition+s[pos:];p.write_text(s)
