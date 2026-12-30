import assert from "node:assert/strict";

const BASE = process.env.E2E_BASE_URL || "http://127.0.0.1:3000";

function extractCookie(res: Response): string {
  const setCookie = res.headers.get("set-cookie") || "";
  return setCookie.split(";")[0] || "";
}

async function login(email: string, password: string): Promise<string> {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200, `Login failed for ${email}`);
  return extractCookie(res);
}

async function run() {
  console.log(`Running Multi-Agent RAG E2E & Security tests against ${BASE}...`);

  // 1. Unauthenticated access blocked
  const unauth = await fetch(`${BASE}/api/ai/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question: "Hello" }),
  });
  assert.equal(unauth.status, 401);
  console.log("  [PASS] Unauthenticated /api/ai/chat blocked (401)");

  const citizenCookie = await login("sarah@example.com", "CitizenPass123!");
  const staffCookie = await login("marcus@civicpulse.org", "StaffPass123!");
  const adminCookie = await login("admin@civicpulse.org", "AdminPass123!");

  // 2. Security: Citizen cannot ingest knowledge
  const citIngest = await fetch(`${BASE}/api/ai/knowledge/ingest`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: citizenCookie },
    body: JSON.stringify({
      slug: "unauthorized-doc",
      title: "Unauthorized Doc",
      category: "GENERAL",
      sourceType: "GUIDELINE",
      visibility: "PUBLIC",
      content: "This should never be ingested by a citizen account.",
    }),
  });
  assert.equal(citIngest.status, 403);
  console.log("  [PASS] Security: Citizen blocked from knowledge ingestion (403)");

  // 3. Security: Citizen knowledge list hides STAFF_ONLY docs
  const citDocsRes = await fetch(`${BASE}/api/ai/knowledge`, {
    headers: { Cookie: citizenCookie },
  });
  assert.equal(citDocsRes.status, 200);
  const citDocs = (await citDocsRes.json()).documents as { visibility: string }[];
  assert.ok(citDocs.every((d) => d.visibility === "PUBLIC"));
  console.log(`  [PASS] Security: Citizen sees only PUBLIC docs (${citDocs.length})`);

  // 4. Scenario 1: Citizen asks about their own report CP-2026-1001
  const s1Res = await fetch(`${BASE}/api/ai/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: citizenCookie },
    body: JSON.stringify({ question: "What is the status of CP-2026-1001?" }),
  });
  assert.equal(s1Res.status, 200);
  const s1 = await s1Res.json();
  assert.ok(s1.agentsUsed.includes("CitizenSupportAgent"));
  assert.ok(s1.answer.includes("CP-2026-1001"));
  console.log("  [PASS] Scenario 1: Citizen retrieved own report CP-2026-1001 via CitizenSupportAgent");

  // 5. Security: Citizen isolation — Sarah asks about James's report CP-2026-1002
  const isoRes = await fetch(`${BASE}/api/ai/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: citizenCookie },
    body: JSON.stringify({ question: "What is the status of CP-2026-1002?" }),
  });
  assert.equal(isoRes.status, 200);
  const iso = await isoRes.json();
  assert.ok(iso.answer.toLowerCase().includes("access denied"));
  console.log("  [PASS] Security: Citizen blocked from viewing another citizen's report CP-2026-1002");

  // 6. Security: Staff cannot read Sarah's private AI conversation
  const crossConv = await fetch(`${BASE}/api/ai/conversations/${s1.conversationId}`, {
    headers: { Cookie: staffCookie },
  });
  assert.equal(crossConv.status, 404);
  console.log("  [PASS] Security: Cross-user conversation access blocked (404)");

  // 7. Scenario 2: Citizen asks about pothole repair procedure (RAG)
  const s2Res = await fetch(`${BASE}/api/ai/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: citizenCookie },
    body: JSON.stringify({ question: "How are potholes repaired?" }),
  });
  assert.equal(s2Res.status, 200);
  const s2 = await s2Res.json();
  assert.ok(s2.agentsUsed.includes("KnowledgeRetrievalAgent"));
  assert.ok(s2.agentsUsed.includes("MaintenanceAgent"));
  assert.ok(s2.sources.length >= 1);
  assert.ok(s2.sources.some((src: { slug?: string; title: string }) => src.title.toLowerCase().includes("pothole")));
  console.log(`  [PASS] Scenario 2: RAG retrieved ${s2.sources.length} pothole source(s) (${s2.metadata.embeddingProvider})`);

  // 8. Scenario 3: Admin asks for recurring issues & hotspots
  const s3Res = await fetch(`${BASE}/api/ai/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: adminCookie },
    body: JSON.stringify({ question: "Why are infrastructure issues recurring in hotspots?" }),
  });
  assert.equal(s3Res.status, 200);
  const s3 = await s3Res.json();
  assert.ok(s3.agentsUsed.includes("AnalyticsAgent"));
  assert.ok(s3.agentsUsed.includes("ReportAnalysisAgent"));
  assert.ok(s3.answer.includes("Citywide"));
  console.log("  [PASS] Scenario 3: Admin AnalyticsAgent + ReportAnalysisAgent returned live hotspots");

  // 9. Scenario 4: Staff asks for maintenance guidance on assigned report CP-2026-1001
  const s4Res = await fetch(`${BASE}/api/ai/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: staffCookie },
    body: JSON.stringify({ question: "Give me repair maintenance guidance for CP-2026-1001" }),
  });
  assert.equal(s4Res.status, 200);
  const s4 = await s4Res.json();
  assert.ok(s4.agentsUsed.includes("MaintenanceAgent"));
  assert.ok(s4.sources.length >= 1);
  console.log("  [PASS] Scenario 4: Staff received MaintenanceAgent guidance grounded in SOP");

  // 10. Scenario 5: Unrelated question does not fabricate reports
  const s5Res = await fetch(`${BASE}/api/ai/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: citizenCookie },
    body: JSON.stringify({ question: "What is the recipe for chocolate soufflé?" }),
  });
  assert.equal(s5Res.status, 200);
  const s5 = await s5Res.json();
  assert.ok(!s5.answer.includes("CP-2026-"));
  console.log("  [PASS] Scenario 5: Unrelated question did not fabricate CivicPulse reports");

  // 11. Admin Knowledge Ingestion + Idempotency + Delete
  const ingestPayload = {
    slug: "e2e-test-policy",
    title: "E2E Temporary Snow Removal Policy",
    category: "GENERAL",
    sourceType: "POLICY",
    visibility: "PUBLIC",
    content:
      "Snow plows prioritize arterial routes first, followed by hospital access corridors and school zones within 12 hours.",
  };
  const ing1 = await fetch(`${BASE}/api/ai/knowledge/ingest`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: adminCookie },
    body: JSON.stringify(ingestPayload),
  });
  assert.equal(ing1.status, 201);
  const ing1Data = await ing1.json();
  assert.equal(ing1Data.status, "created");

  const ing2 = await fetch(`${BASE}/api/ai/knowledge/ingest`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: adminCookie },
    body: JSON.stringify(ingestPayload),
  });
  assert.equal(ing2.status, 200);
  assert.equal((await ing2.json()).status, "unchanged");

  const delIng = await fetch(`${BASE}/api/ai/knowledge/${ing1Data.documentId}`, {
    method: "DELETE",
    headers: { Cookie: adminCookie },
  });
  assert.equal(delIng.status, 200);
  console.log("  [PASS] Admin knowledge ingest (created -> unchanged idempotency -> deleted)");

  console.log("\nALL MULTI-AGENT RAG SCENARIOS & SECURITY TESTS PASSED.");
}

run().catch((err) => {
  console.error("RAG E2E FAILED:", err);
  process.exit(1);
});
