import { PrismaClient } from "@prisma/client";
import crypto from "node:crypto";
import { DEFAULT_KNOWLEDGE_DOCUMENTS } from "../src/lib/rag/default-knowledge";
import { ingestKnowledgeDocument } from "../src/lib/rag/vector-store";

const prisma = new PrismaClient();

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

async function main() {
  console.log("Seeding CivicPulse database...");

  const adminPassword = process.env.SEED_ADMIN_PASSWORD || "AdminPass123!";
  const staffPassword = process.env.SEED_STAFF_PASSWORD || "StaffPass123!";
  const citizenPassword = process.env.SEED_CITIZEN_PASSWORD || "CitizenPass123!";

  const admin = await prisma.user.upsert({
    where: { email: "admin@civicpulse.org" },
    update: { emailVerified: true },
    create: {
      name: "Elena Vance",
      email: "admin@civicpulse.org",
      passwordHash: hashPassword(adminPassword),
      role: "ADMIN",
      department: "City Operations Command",
      phone: "+1-555-0100",
      emailVerified: true,
    },
  });

  const staffRoads = await prisma.user.upsert({
    where: { email: "marcus@civicpulse.org" },
    update: { emailVerified: true },
    create: {
      name: "Marcus Reyes",
      email: "marcus@civicpulse.org",
      passwordHash: hashPassword(staffPassword),
      role: "STAFF",
      department: "Roads & Paving",
      phone: "+1-555-0111",
      emailVerified: true,
    },
  });

  const staffLight = await prisma.user.upsert({
    where: { email: "priya@civicpulse.org" },
    update: { emailVerified: true },
    create: {
      name: "Priya Nair",
      email: "priya@civicpulse.org",
      passwordHash: hashPassword(staffPassword),
      role: "STAFF",
      department: "Electrical & Lighting",
      phone: "+1-555-0112",
      emailVerified: true,
    },
  });

  const staffWater = await prisma.user.upsert({
    where: { email: "david@civicpulse.org" },
    update: { emailVerified: true },
    create: {
      name: "David Chen",
      email: "david@civicpulse.org",
      passwordHash: hashPassword(staffPassword),
      role: "STAFF",
      department: "Water & Utilities",
      phone: "+1-555-0113",
      emailVerified: true,
    },
  });

  const citizen1 = await prisma.user.upsert({
    where: { email: "sarah@example.com" },
    update: { emailVerified: true },
    create: {
      name: "Sarah Lin",
      email: "sarah@example.com",
      passwordHash: hashPassword(citizenPassword),
      role: "CITIZEN",
      phone: "+1-555-0201",
      emailVerified: true,
    },
  });

  const citizen2 = await prisma.user.upsert({
    where: { email: "james@example.com" },
    update: { emailVerified: true },
    create: {
      name: "James Carter",
      email: "james@example.com",
      passwordHash: hashPassword(citizenPassword),
      role: "CITIZEN",
      phone: "+1-555-0202",
      emailVerified: true,
    },
  });

  const existingCount = await prisma.report.count();
  if (existingCount > 0) {
    console.log(`Database already has ${existingCount} reports. Skipping report seed.`);
    return;
  }

  const now = Date.now();
  const hoursAgo = (h: number) => new Date(now - h * 3600 * 1000);
  const hoursAhead = (h: number) => new Date(now + h * 3600 * 1000);

  const seedReports = [
    {
      trackingCode: "CP-2026-1001",
      title: "Deep pothole near Broadway & Cortlandt crosswalk",
      description:
        "Large asphalt crater roughly 18 inches wide in the right northbound lane. Multiple cars swerving abruptly during rush hour; urgent road hazard.",
      category: "POTHOLE",
      severity: "HIGH",
      status: "IN_PROGRESS",
      priorityScore: 78,
      latitude: 40.7104,
      longitude: -74.0099,
      address: "170 Broadway, Lower Manhattan",
      neighborhood: "Financial District",
      aiSuggestedCategory: "POTHOLE",
      aiConfidence: 0.94,
      aiSeverityReason: "Matched road damage taxonomy; high-impact descriptors detected: large, hazard",
      upvotes: 19,
      slaHours: 24,
      dueAt: hoursAhead(10),
      reporterId: citizen1.id,
      assignedToId: staffRoads.id,
      createdAt: hoursAgo(14),
    },
    {
      trackingCode: "CP-2026-1002",
      title: "Water main leak flooding Fulton Street curb",
      description:
        "Continuous clean water gushing from beneath the pavement near the hydrant. Water is pooling across the crosswalk and creating a dangerous slip hazard.",
      category: "WATER_LEAK",
      severity: "CRITICAL",
      status: "ASSIGNED",
      priorityScore: 92,
      latitude: 40.7098,
      longitude: -74.0074,
      address: "112 Fulton St, New York",
      neighborhood: "Financial District",
      aiSuggestedCategory: "WATER_LEAK",
      aiConfidence: 0.95,
      aiSeverityReason: "Critical safety indicators detected: flooding, dangerous, hazard",
      upvotes: 27,
      slaHours: 12,
      dueAt: hoursAhead(4),
      reporterId: citizen2.id,
      assignedToId: staffWater.id,
      createdAt: hoursAgo(8),
    },
    {
      trackingCode: "CP-2026-1003",
      title: "Three consecutive streetlights out along Chambers St",
      description:
        "Entire north sidewalk block between Church and Broadway is completely dark after sunset, making pedestrian crossings unsafe.",
      category: "STREETLIGHT",
      severity: "HIGH",
      status: "PENDING_VERIFICATION",
      priorityScore: 71,
      latitude: 40.7145,
      longitude: -74.0068,
      address: "88 Chambers St, Tribeca",
      neighborhood: "Tribeca",
      aiSuggestedCategory: "STREETLIGHT",
      aiConfidence: 0.92,
      aiSeverityReason: "Elevated baseline risk for streetlight; high-impact descriptors detected: dark, unsafe",
      upvotes: 14,
      slaHours: 24,
      dueAt: hoursAhead(2),
      reporterId: citizen1.id,
      assignedToId: staffLight.id,
      createdAt: hoursAgo(22),
    },
    {
      trackingCode: "CP-2026-1004",
      title: "Traffic signal stuck on flashing red at Canal & Lafayette",
      description:
        "Major intersection traffic signal has been blinking red in all directions since morning commute. Severe congestion and near-miss collisions observed.",
      category: "TRAFFIC_SIGNAL",
      severity: "CRITICAL",
      status: "TRIAGED",
      priorityScore: 95,
      latitude: 40.7186,
      longitude: -74.0007,
      address: "Canal St & Lafayette St",
      neighborhood: "Chinatown",
      aiSuggestedCategory: "TRAFFIC_SIGNAL",
      aiConfidence: 0.96,
      aiSeverityReason: "Critical safety indicators detected: major intersection; elevated risk for traffic signal",
      upvotes: 31,
      slaHours: 12,
      dueAt: hoursAhead(8),
      reporterId: citizen2.id,
      assignedToId: null,
      createdAt: hoursAgo(4),
    },
    {
      trackingCode: "CP-2026-1005",
      title: "Overflowing trash bins outside City Hall Park entrance",
      description:
        "Three public waste bins have been overflowing for two days with loose garbage scattered across the footpath and attracting pests.",
      category: "SANITATION",
      severity: "MEDIUM",
      status: "SUBMITTED",
      priorityScore: 52,
      latitude: 40.7126,
      longitude: -74.0056,
      address: "City Hall Park South Plaza",
      neighborhood: "Civic Center",
      aiSuggestedCategory: "SANITATION",
      aiConfidence: 0.89,
      aiSeverityReason: "Matched sanitation taxonomy; high-impact descriptor: overflowing",
      upvotes: 9,
      slaHours: 72,
      dueAt: hoursAhead(50),
      reporterId: citizen1.id,
      assignedToId: null,
      createdAt: hoursAgo(6),
    },
    {
      trackingCode: "CP-2026-1006",
      title: "Cracked uneven sidewalk slab blocking wheelchair ramp",
      description:
        "Concrete slab lifted roughly 3 inches right at the ADA curb ramp, creating a serious trip hazard for pedestrians and wheelchair users.",
      category: "SIDEWALK",
      severity: "HIGH",
      status: "ASSIGNED",
      priorityScore: 68,
      latitude: 40.7112,
      longitude: -74.0091,
      address: "42 Park Row, Civic Center",
      neighborhood: "Civic Center",
      aiSuggestedCategory: "SIDEWALK",
      aiConfidence: 0.91,
      aiSeverityReason: "High-impact descriptor: wheelchair; trip hazard near curb ramp",
      upvotes: 16,
      slaHours: 24,
      dueAt: hoursAhead(14),
      reporterId: citizen2.id,
      assignedToId: staffRoads.id,
      createdAt: hoursAgo(10),
    },
    {
      trackingCode: "CP-2026-1007",
      title: "Clogged storm drain causing standing water after rain",
      description:
        "Storm drain grate is completely choked with leaves and construction debris, flooding half the turning lane whenever it rains.",
      category: "DRAINAGE",
      severity: "MEDIUM",
      status: "RESOLVED",
      priorityScore: 58,
      latitude: 40.7109,
      longitude: -74.0062,
      address: "35 Nassau St, Financial District",
      neighborhood: "Financial District",
      aiSuggestedCategory: "DRAINAGE",
      aiConfidence: 0.93,
      aiSeverityReason: "Matched storm drainage taxonomy; standing water reported",
      upvotes: 11,
      slaHours: 72,
      dueAt: hoursAgo(24),
      resolvedAt: hoursAgo(18),
      reporterId: citizen1.id,
      assignedToId: staffWater.id,
      createdAt: hoursAgo(68),
    },
    {
      trackingCode: "CP-2026-1008",
      title: "Flickering lamp post near Washington Square footbridge",
      description:
        "Single LED streetlight flickers rapidly all evening. Not completely out yet but distracting to cyclists and pedestrians.",
      category: "STREETLIGHT",
      severity: "LOW",
      status: "RESOLVED",
      priorityScore: 34,
      latitude: 40.7158,
      longitude: -74.0038,
      address: "195 West Broadway",
      neighborhood: "Tribeca",
      aiSuggestedCategory: "STREETLIGHT",
      aiConfidence: 0.87,
      aiSeverityReason: "Matched streetlight taxonomy; localized minor impact",
      upvotes: 4,
      slaHours: 120,
      dueAt: hoursAgo(12),
      resolvedAt: hoursAgo(36),
      reporterId: citizen2.id,
      assignedToId: staffLight.id,
      createdAt: hoursAgo(96),
    },
    {
      trackingCode: "CP-2026-1009",
      title: "Broken wooden slats on Battery Park walkway bench",
      description:
        "Two support slats are splintered on the south-facing bench near the lawn edge, leaving exposed metal bolts.",
      category: "PARK_FACILITY",
      severity: "MEDIUM",
      status: "SUBMITTED",
      priorityScore: 46,
      latitude: 40.7061,
      longitude: -74.0148,
      address: "Battery Park Promenade",
      neighborhood: "Battery Park",
      aiSuggestedCategory: "PARK_FACILITY",
      aiConfidence: 0.85,
      aiSeverityReason: "Matched park facility taxonomy; exposed bolt noted",
      upvotes: 6,
      slaHours: 72,
      dueAt: hoursAhead(60),
      reporterId: citizen1.id,
      assignedToId: null,
      createdAt: hoursAgo(12),
    },
    {
      trackingCode: "CP-2026-1010",
      title: "Spray paint graffiti on municipal utility box",
      description:
        "Green utility cabinet on the corner covered with fresh spray paint tags obstructing the safety inspection decal.",
      category: "GRAFFITI",
      severity: "LOW",
      status: "RESOLVED",
      priorityScore: 26,
      latitude: 40.7138,
      longitude: -74.0085,
      address: "120 Church St",
      neighborhood: "Tribeca",
      aiSuggestedCategory: "GRAFFITI",
      aiConfidence: 0.91,
      aiSeverityReason: "Matched graffiti taxonomy; cosmetic maintenance",
      upvotes: 3,
      slaHours: 120,
      dueAt: hoursAgo(20),
      resolvedAt: hoursAgo(50),
      reporterId: citizen2.id,
      assignedToId: staffRoads.id,
      createdAt: hoursAgo(120),
    },
  ];

  const created = [];
  for (const data of seedReports) {
    const report = await prisma.report.create({ data });
    created.push(report);

    await prisma.reportUpdate.create({
      data: {
        reportId: report.id,
        authorId: report.reporterId,
        type: "AI_TRIAGE",
        toStatus: "SUBMITTED",
        message: `Report submitted and automatically analyzed (${report.aiEngine ?? "local-heuristic"}, ${Math.round(
          (report.aiConfidence ?? 0.85) * 100
        )}% confidence). Suggested severity: ${report.severity}.`,
      },
    });

    if (report.assignedToId) {
      await prisma.reportUpdate.create({
        data: {
          reportId: report.id,
          authorId: admin.id,
          type: "ASSIGNMENT",
          fromStatus: "SUBMITTED",
          toStatus: "ASSIGNED",
          message: `Assigned to field crew specialist for action within ${report.slaHours}h SLA.`,
        },
      });
    }

    if (report.status === "IN_PROGRESS") {
      await prisma.reportUpdate.create({
        data: {
          reportId: report.id,
          authorId: report.assignedToId!,
          type: "STATUS_CHANGE",
          fromStatus: "ASSIGNED",
          toStatus: "IN_PROGRESS",
          message: "Crew dispatched on-site with cold-patch asphalt unit. Lane cones placed.",
        },
      });
    }

    if (report.status === "PENDING_VERIFICATION") {
      await prisma.reportUpdate.create({
        data: {
          reportId: report.id,
          authorId: report.assignedToId!,
          type: "STATUS_CHANGE",
          fromStatus: "IN_PROGRESS",
          toStatus: "PENDING_VERIFICATION",
          message: "Replaced faulty photocell relay and tested all three luminaires at dusk. Ready for admin verification.",
        },
      });
    }

    if (report.status === "RESOLVED") {
      await prisma.reportUpdate.create({
        data: {
          reportId: report.id,
          authorId: admin.id,
          type: "VERIFICATION",
          fromStatus: "PENDING_VERIFICATION",
          toStatus: "RESOLVED",
          message: "Resolution verified and ticket closed. Thank you for helping keep the city safe.",
        },
      });
    }
  }

  await prisma.notification.createMany({
    data: [
      {
        userId: citizen1.id,
        reportId: created[0].id,
        title: "Work in progress on CP-2026-1001",
        body: "Roads & Paving crew is actively repairing the pothole near Broadway & Cortlandt.",
        type: "STATUS",
      },
      {
        userId: citizen1.id,
        reportId: created[2].id,
        title: "Completion submitted for CP-2026-1003",
        body: "Repairs are done and awaiting final supervisor verification.",
        type: "VERIFICATION",
      },
      {
        userId: staffLight.id,
        reportId: created[2].id,
        title: "Verification pending on CP-2026-1003",
        body: "Your completed streetlight task is waiting in the admin verification queue.",
        type: "INFO",
      },
      {
        userId: admin.id,
        reportId: created[3].id,
        title: "Critical traffic signal alert: CP-2026-1004",
        body: "AI Priority Score 95/100 at Canal & Lafayette. Needs immediate staff dispatch.",
        type: "ALERT",
      },
      {
        userId: staffWater.id,
        reportId: created[1].id,
        title: "New critical assignment: CP-2026-1002",
        body: "Water main leak flooding Fulton Street curb. 12h SLA active.",
        type: "ASSIGNMENT",
      },
    ],
  });

  await prisma.auditLog.create({
    data: {
      actorId: admin.id,
      action: "SYSTEM_SEED",
      entityType: "Database",
      entityId: "initial",
      details: `Initialized CivicPulse with 6 demo accounts and ${created.length} civic reports.`,
    },
  });

  console.log(`Seed complete: 6 users, ${created.length} reports.`);

  console.log("Ingesting default CivicPulse knowledge base documents...");
  for (const doc of DEFAULT_KNOWLEDGE_DOCUMENTS) {
    const res = await ingestKnowledgeDocument({ ...doc, createdById: admin.id });
    console.log(`  - ${res.slug}: ${res.status} (${res.chunksStored} chunks, ${res.embeddingModel})`);
  }
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
