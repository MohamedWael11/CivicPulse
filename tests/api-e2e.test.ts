import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { hashOtpCode } from "../src/lib/otp";

const BASE = process.env.E2E_BASE_URL || "http://127.0.0.1:3000";
const prisma = new PrismaClient();

function extractCookie(res: Response): string {
  const setCookie = res.headers.get("set-cookie") || "";
  return setCookie.split(";")[0] || "";
}

async function completeOtpLogin(email: string, password: string): Promise<string> {
  const loginRes = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(loginRes.status, 200, `Login failed for ${email}`);
  const data = await loginRes.json();
  if (!data.requiresOtp) {
    return extractCookie(loginRes);
  }

  // Test invalid OTP rejection
  const badRes = await fetch(`${BASE}/api/auth/verify-otp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ challengeId: data.challengeId, code: "000000" }),
  });
  assert.ok([400, 401].includes(badRes.status), "Invalid OTP must be rejected");

  // Set deterministic test code hash directly in DB for E2E verification without leaking secrets
  const otpRow = await prisma.emailOtp.findUnique({ where: { id: data.challengeId } });
  assert.ok(otpRow, "EmailOtp challenge record must exist in DB");
  const testCode = "654321";
  await prisma.emailOtp.update({
    where: { id: data.challengeId },
    data: { codeHash: hashOtpCode(otpRow.userId, testCode) },
  });

  const verRes = await fetch(`${BASE}/api/auth/verify-otp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ challengeId: data.challengeId, code: testCode }),
  });
  assert.equal(verRes.status, 200, `OTP verification failed for ${email}`);
  const cookie = extractCookie(verRes);
  assert.ok(cookie.startsWith("cp_session="));
  return cookie;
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

  // 3. JOURNEY A — Citizen registers + verifies OTP, analyzes with AI, submits report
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
  const regData = await regRes.json();
  assert.equal(regData.requiresOtp, true, "Registration must require OTP verification");
  assert.equal(extractCookie(regRes), "", "No session cookie may be issued before OTP verification");

  const regOtpRow = await prisma.emailOtp.findUnique({ where: { id: regData.challengeId } });
  assert.ok(regOtpRow);
  await prisma.emailOtp.update({
    where: { id: regData.challengeId },
    data: { codeHash: hashOtpCode(regOtpRow.userId, "123456") },
  });
  const regVerRes = await fetch(`${BASE}/api/auth/verify-otp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ challengeId: regData.challengeId, code: "123456" }),
  });
  assert.equal(regVerRes.status, 200);
  const citizenCookie = extractCookie(regVerRes);
  assert.ok(citizenCookie.startsWith("cp_session="));
  console.log("  [PASS] Journey A: Citizen registered & completed OTP verification");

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
  console.log(`  [PASS] AI classify: ${aiData.suggestedCategory}/${aiData.severity} (P${aiData.priorityScore})`);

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

  // 4. JOURNEY B — Admin logs in via OTP, reviews & assigns staff
  const adminCookie = await completeOtpLogin("admin@civicpulse.org", "AdminPass123!");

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
  console.log("  [PASS] Journey B: Admin OTP login & assigned task to Marcus Reyes");

  // 5. JOURNEY C — Staff logs in via OTP, updates to IN_PROGRESS and PENDING_VERIFICATION
  const staffCookie = await completeOtpLogin("marcus@civicpulse.org", "StaffPass123!");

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
  console.log("  [PASS] Journey C: Staff OTP login & moved IN_PROGRESS -> PENDING_VERIFICATION");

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

  const analyticsRes = await fetch(`${BASE}/api/analytics`, {
    headers: { Cookie: adminCookie },
  });
  assert.equal(analyticsRes.status, 200);
  const analytics = await analyticsRes.json();
  assert.ok(analytics.kpis.total >= 11);
  console.log(`  [PASS] Journey D: Resolved & verified. Analytics total=${analytics.kpis.total}, resolved=${analytics.kpis.resolved}`);

  // Cleanup test report
  const delRes = await fetch(`${BASE}/api/reports/${report.id}`, {
    method: "DELETE",
    headers: { Cookie: adminCookie },
  });
  assert.equal(delRes.status, 200);
  console.log("  [PASS] Cleanup: removed synthetic E2E test report");

  console.log("\nALL E2E JOURNEYS (A, B, C, D), OTP & RBAC CHECKS PASSED.");
}

run()
  .catch((err) => {
    console.error("E2E FAILED:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
