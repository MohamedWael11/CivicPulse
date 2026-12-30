import { test } from "node:test";
import assert from "node:assert/strict";
import { hashPassword, verifyPassword, hashToken } from "../src/lib/auth";
import { haversineDistanceKm, generateTrackingCode } from "../src/lib/utils";
import { detectHotspots } from "../src/lib/ai";
import { createReportSchema, registerSchema } from "../src/lib/validation";
import {
  getDbProvider,
  getStorageProvider,
  shouldUseSecureCookies,
} from "../src/lib/env";

test("hashPassword and verifyPassword use salted scrypt safely", () => {
  const pw = "StrongCivicPass!2026";
  const h1 = hashPassword(pw);
  const h2 = hashPassword(pw);
  assert.ok(h1.startsWith("scrypt:"));
  assert.notEqual(h1, h2, "Each password hash must have a unique salt");
  assert.equal(verifyPassword(pw, h1), true);
  assert.equal(verifyPassword("WrongPassword", h1), false);
});

test("hashToken produces deterministic SHA-256 hex", () => {
  const t1 = hashToken("abc123");
  const t2 = hashToken("abc123");
  assert.equal(t1, t2);
  assert.equal(t1.length, 64);
  assert.notEqual(t1, hashToken("abc124"));
});

test("haversineDistanceKm calculates realistic distance", () => {
  // NYC City Hall to Fulton St (~0.4 km)
  const d = haversineDistanceKm(40.7128, -74.006, 40.7098, -74.0074);
  assert.ok(d > 0.25 && d < 0.5, `Expected ~0.35km, got ${d}`);
  assert.equal(haversineDistanceKm(40.7, -74.0, 40.7, -74.0), 0);
});

test("generateTrackingCode follows CP-YYYY-XXXX format", () => {
  const code = generateTrackingCode(1042);
  assert.match(code, /^CP-\d{4}-1042$/);
});

test("detectHotspots clusters nearby reports and ignores rejected", () => {
  const clusters = detectHotspots([
    {
      latitude: 40.7101,
      longitude: -74.0091,
      category: "POTHOLE",
      priorityScore: 70,
      neighborhood: "Financial District",
      status: "SUBMITTED",
    },
    {
      latitude: 40.7104,
      longitude: -74.0093,
      category: "POTHOLE",
      priorityScore: 80,
      neighborhood: "Financial District",
      status: "IN_PROGRESS",
    },
    {
      latitude: 40.7501,
      longitude: -73.9801,
      category: "GRAFFITI",
      priorityScore: 20,
      neighborhood: "Midtown",
      status: "REJECTED",
    },
  ]);

  assert.equal(clusters.length, 1);
  assert.equal(clusters[0].count, 2);
  assert.equal(clusters[0].dominantCategory, "POTHOLE");
  assert.equal(clusters[0].avgPriority, 75);
});

test("validation schemas enforce input constraints", () => {
  assert.equal(
    registerSchema.safeParse({
      name: "Alice",
      email: "alice@example.com",
      password: "short",
    }).success,
    false
  );
  assert.equal(
    createReportSchema.safeParse({
      title: "Broken streetlight",
      description: "Lamp post is completely dark near the crosswalk.",
      latitude: 999,
      longitude: -74.0,
      address: "100 Main St",
    }).success,
    false
  );
  assert.equal(
    createReportSchema.safeParse({
      title: "Broken streetlight",
      description: "Lamp post is completely dark near the crosswalk.",
      latitude: 40.7128,
      longitude: -74.006,
      address: "100 Main St",
    }).success,
    true
  );
});

test("env helpers detect postgresql, blob storage, and secure cookies safely", () => {
  const prevDb = process.env.DATABASE_URL;
  const prevBlob = process.env.BLOB_READ_WRITE_TOKEN;
  const prevVercel = process.env.VERCEL;
  const prevCookie = process.env.COOKIE_SECURE;

  try {
    process.env.DATABASE_URL = "postgresql://user:pass@host:6543/postgres";
    assert.equal(getDbProvider(), "postgresql");

    process.env.DATABASE_URL = "file:./dev.db";
    assert.equal(getDbProvider(), "sqlite");

    delete process.env.BLOB_READ_WRITE_TOKEN;
    process.env.VERCEL = "1";
    assert.equal(getStorageProvider(), "unconfigured");
    assert.equal(shouldUseSecureCookies(), true);

    process.env.BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_test";
    assert.equal(getStorageProvider(), "vercel-blob");

    process.env.COOKIE_SECURE = "false";
    assert.equal(shouldUseSecureCookies(), false);
  } finally {
    if (prevDb === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = prevDb;
    if (prevBlob === undefined) delete process.env.BLOB_READ_WRITE_TOKEN;
    else process.env.BLOB_READ_WRITE_TOKEN = prevBlob;
    if (prevVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = prevVercel;
    if (prevCookie === undefined) delete process.env.COOKIE_SECURE;
    else process.env.COOKIE_SECURE = prevCookie;
  }
});
