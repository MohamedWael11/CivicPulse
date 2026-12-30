import assert from "node:assert/strict";

const BASE = process.env.E2E_BASE_URL || "http://127.0.0.1:3000";

function extractCookie(res: Response): string {
  const setCookie = res.headers.get("set-cookie") || "";
  const pair = setCookie.split(";")[0];
  return pair || "";
}

async function run() {
  console.log(`Running CivicPulse E2E verification against ${BASE}...`);

  // 1. Health & Open311
  const healthRes = await fetch(`${BASE}/api/health`);
  assert.equal(healthRes.status, 200, "Health endpoint must return 200");
  const health = await healthRes.json();
  assert.equal(health.database, "connected");
  console.log("  [PASS] /api/health connected (aiEngine:", health.aiEngine + ")");

  const svcRes = await fetch(`${BASE}/api/open311/v2/services`);
  assert.equal(svcRes.status, 200);
  const svcs = await svcRes.json();
  assert.ok(Array.isArray(svcs) && svcs.length >= 10);
  console.log(`  [PASS] Open311 /services returned ${svcs.length} services`);

  const req311Res = await fetch(`${BASE}/api/open311/v2/requests`);
  assert.equal(req311Res.status, 200);
  const req311 = await req311Res.json();
  assert.ok(Array.isArray(req311) && req311.length >= 1);
  console.log(`  [PASS] Open311 /requests returned ${req311.length} public requests`);

  // 2. RBAC Unauthenticated check
  const unauthAnalytics = await fetch(`${BASE}/api/analytics`);
  assert.equal(unauthAnalytics.status, 401, "Unauthenticated /api/analytics must be 401");
  console.log("  [PASS] RBAC blocks unauthenticated admin analytics (401)");

  // 3. JOURNEY A — Citizen registers, analyzes with AI, submits report
  const email = `e2e-citizen-${Date.now()}@example.com`;
  const regRes = await fetch(`${BASE}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "E2E Citizen",
      email,
      password: "CitizenTestPassword123!",
    }),
  });
  assert.equal(regRes.status, 201, "Citizen registration should return 201");
  const citizenCookie = extractCookie(regRes);
  assert.ok(citizenCookie.startsWith("cp_session="));
  console.log("  [PASS] Journey A: Citizen registered with HttpOnly session cookie");

  // Citizen forbidden from admin analytics
  const citAnalytics = await fetch(`${BASE}/api/analytics`, {
    headers: { Cookie: citizenCookie },
  });
  assert.equal(citAnalytics.status, 403, "Citizen must get 403 on /api/analytics");
  console.log("  [PASS] RBAC blocks citizen from admin analytics (403)");

  // AI analyze preview
  const aiRes = await fetch(`${BASE}/api/ai/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      title: "Burst water pipe flooding Broadway intersection",
      description: "Water is gushing violently and causing dangerous flooding near the school zone.",
      latitude: 40.7099,
      longitude: -74.0075,
    }),
  });
  assert.equal(aiRes.status, 200);
  const aiData = await aiRes.json();
  assert.equal(aiData.suggestedCategory, "WATER_LEAK");
  assert.equal(aiData.severity, "CRITICAL");
  console.log(`  [PASS] AI classify: ${aiData.suggestedCategory}/${aiData.severity} (P${aiData.priorityScore}), duplicates found: ${aiData.potentialDuplicates.length}`);

  // Create report
  const createRes = await fetch(`${BASE}/api/reports`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: citizenCookie },
    body: JSON.stringify({
      title: "E2E Burst water pipe flooding Broadway",
      description: "Water is gushing across the crosswalk creating an urgent safety hazard.",
      latitude: 40.7099,
      longitude: -74.0075,
      address: "114 Fulton St, New York",
      neighborhood: "Financial District",
    }),
  });
  assert.equal(createRes.status, 201);
  const { report } = await createRes.json();
  assert.ok(report.id && report.trackingCode);
  console.log(`  [PASS] Journey A: Report created (${report.trackingCode})`);

  // Citizen cannot change workflow status
  const citPatch = await fetch(`${BASE}/api/reports/${report.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: citizenCookie },
    body: JSON.stringify({ status: "RESOLVED" }),
  });
  assert.equal(citPatch.status, 403, "Citizen must get 403 when trying to resolve report");
  console.log("  [PASS] RBAC blocks citizen from mutating report status (403)");

  // 4. JOURNEY B — Admin logs in, reviews & assigns staff
  const adminLogin = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "admin@civicpulse.org",
      password: "AdminPass123!",
    }),
  });
  assert.equal(adminLogin.status, 200);
  const adminCookie = extractCookie(adminLogin);

  const staffListRes = await fetch(`${BASE}/api/users?role=STAFF`, {
    headers: { Cookie: adminCookie },
  });
  assert.equal(staffListRes.status, 200);
  const { users: staffUsers } = await staffListRes.json();
  const marcus = staffUsers.find((u: { email: string }) => u.email === "marcus@civicpulse.org");
  assert.ok(marcus, "Marcus staff user must exist");

  const assignRes = await fetch(`${BASE}/api/reports/${report.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: adminCookie },
    body: JSON.stringify({ assignedToId: marcus.id, status: "ASSIGNED" }),
  });
  assert.equal(assignRes.status, 200);
  const assignedData = await assignRes.json();
  assert.equal(assignedData.report.status, "ASSIGNED");
  assert.equal(assignedData.report.assignedTo.id, marcus.id);
  console.log("  [PASS] Journey B: Admin assigned task to Marcus Reyes (ASSIGNED)");

  // 5. JOURNEY C — Staff logs in, updates to IN_PROGRESS and PENDING_VERIFICATION
  const staffLogin = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "marcus@civicpulse.org",
      password: "StaffPass123!",
    }),
  });
  assert.equal(staffLogin.status, 200);
  const staffCookie = extractCookie(staffLogin);

  const inProgRes = await fetch(`${BASE}/api/reports/${report.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: staffCookie },
    body: JSON.stringify({
      status: "IN_PROGRESS",
      note: "Crew arrived and shut off isolation valve.",
    }),
  });
  assert.equal(inProgRes.status, 200);

  const verifRes = await fetch(`${BASE}/api/reports/${report.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: staffCookie },
    body: JSON.stringify({
      status: "PENDING_VERIFICATION",
      note: "Pipe clamp installed and street cleaned.",
    }),
  });
  assert.equal(verifRes.status, 200);
  console.log("  [PASS] Journey C: Staff moved task IN_PROGRESS -> PENDING_VERIFICATION");

  // 6. JOURNEY D — Admin verifies, resolves & checks analytics
  const closeRes = await fetch(`${BASE}/api/reports/${report.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: adminCookie },
    body: JSON.stringify({
      status: "RESOLVED",
      note: "Verified resolved by Operations Admin.",
    }),
  });
  assert.equal(closeRes.status, 200);
  const closedData = await closeRes.json();
  assert.equal(closedData.report.status, "RESOLVED");
  assert.ok(closedData.report.resolvedAt);

  const analyticsRes = await fetch(`${BASE}/api/analytics`, {
    headers: { Cookie: adminCookie },
  });
  assert.equal(analyticsRes.status, 200);
  const analytics = await analyticsRes.json();
  assert.ok(analytics.kpis.total >= 11);
  assert.ok(analytics.kpis.resolved >= 4);
  console.log(`  [PASS] Journey D: Resolved & verified. Analytics total=${analytics.kpis.total}, resolved=${analytics.kpis.resolved}, hotspots=${analytics.hotspots.length}`);

  // Cleanup test report so DB stays neat
  const delRes = await fetch(`${BASE}/api/reports/${report.id}`, {
    method: "DELETE",
    headers: { Cookie: adminCookie },
  });
  assert.equal(delRes.status, 200);
  console.log("  [PASS] Cleanup: removed synthetic E2E test report");

  console.log("\nALL E2E JOURNEYS (A, B, C, D) & RBAC CHECKS PASSED.");
}

run().catch((err) => {
  console.error("E2E FAILED:", err);
  process.exit(1);
});
