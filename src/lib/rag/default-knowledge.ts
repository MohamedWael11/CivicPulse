import type { IngestDocumentInput } from "./vector-store";
import { ingestKnowledgeDocument } from "./vector-store";
import { prisma } from "../prisma";

export const DEFAULT_KNOWLEDGE_DOCUMENTS: IngestDocumentInput[] = [
  {
    slug: "road-pothole-repair-sop",
    title: "Road & Pothole Repair Standard Operating Procedure",
    category: "POTHOLE",
    sourceType: "SOP",
    visibility: "PUBLIC",
    content: `Pothole and asphalt surface defects are managed by the Roads & Paving division.
Severity & SLA: Critical potholes in high-speed lanes or school zones have a 12-hour response target. Standard arterial potholes have a 24-hour SLA, and residential surface cracks have a 72-hour SLA.
Repair Procedure:
1. Establish a visible traffic cone safety perimeter and high-visibility signage before entering the roadway.
2. Remove loose asphalt, standing water, and debris from the pothole cavity using an air lance or stiff broom.
3. Square off vertical edges and apply tack coat along the perimeter walls for adhesion.
4. Fill with hot-mix asphalt (or cold-patch asphalt during winter/emergency stabilization) in 2-inch lifts.
5. Compact thoroughly with a vibratory plate compactor or roller until flush with the surrounding grade.
6. Capture a clear after-repair completion photograph showing the compacted patch and surrounding lane markings before submitting for Admin verification.`,
  },
  {
    slug: "water-leak-main-break-sop",
    title: "Water Leakage & Main Break Emergency Guidelines",
    category: "WATER_LEAK",
    sourceType: "SOP",
    visibility: "PUBLIC",
    content: `Water leaks, burst pipes, and hydrant failures are handled by the Water & Utilities division.
Triage & Urgency: Active gushing water main breaks or roadway flooding are classified as CRITICAL with a 12-hour emergency SLA. Minor curb seepage is classified as MEDIUM (72-hour SLA).
Response Procedure:
1. Locate the nearest upstream isolation valve and assess pressure drop or nearby basement flooding risk.
2. Place slip-hazard barriers and route pedestrian traffic away from pooling water or winter ice patches.
3. Excavate or expose the damaged joint, install an approved stainless-steel repair clamp or replace the defective section, and pressure-test before backfilling.
4. Coordinate with Sanitation/Drainage if sediment entered nearby storm drains.
5. Upload a completion verification photo showing dry pavement and restored surface integrity.`,
  },
  {
    slug: "storm-drainage-flood-prevention",
    title: "Storm Drainage & Catch Basin Maintenance Guidelines",
    category: "DRAINAGE",
    sourceType: "GUIDELINE",
    visibility: "PUBLIC",
    content: `Clogged storm drains, blocked catch basins, and standing water issues are managed by Water & Utilities.
Common Causes: Seasonal leaf accumulation, construction silt, and litter obstructing intake grates.
Maintenance Procedure:
1. Inspect the grate and clear surface debris manually using rakes and safety gloves.
2. Check the catch basin sump for sediment buildup; deploy vacuum truck clearing if capacity is reduced by more than 30%.
3. Verify unobstructed flow into the lateral storm pipe and inspect for structural grate damage or missing manhole covers (missing covers are CRITICAL safety hazards).
4. Document restored drainage flow with an after-repair photograph.`,
  },
  {
    slug: "street-lighting-maintenance-guide",
    title: "Street Lighting & Electrical Outage Maintenance",
    category: "STREETLIGHT",
    sourceType: "SOP",
    visibility: "PUBLIC",
    content: `Streetlight outages, flickering LEDs, and damaged lamp posts are serviced by Electrical & Lighting specialists.
Priority Rules: Consecutive outages (3+ poles) along pedestrian corridors or intersections are elevated to HIGH severity (24-hour SLA). Single residential pole flickers are LOW/MEDIUM priority (72–120 hours).
Maintenance Steps:
1. De-energize the pole circuit and verify zero voltage before opening the handhole access panel.
2. Inspect the photocell relay, surge protector, fuse holder, and LED driver module.
3. Replace failed photocell relays or LED luminaires with municipal-approved 4000K shielded fixtures.
4. Test illumination at dusk or via photocell cover test and upload verification evidence.`,
  },
  {
    slug: "waste-management-sanitation-guidelines",
    title: "Waste Management & Public Sanitation Guidelines",
    category: "SANITATION",
    sourceType: "GUIDELINE",
    visibility: "PUBLIC",
    content: `Overflowing public waste bins, illegal dumping, broken glass, and debris are handled by the Sanitation & Waste division.
Collection & Cleanup Policy:
1. Overflowing park or transit plaza bins are scheduled for priority pickup within 24–72 hours.
2. Hazardous debris (broken glass on sidewalks, blocked ADA ramps) is escalated to HIGH priority.
3. Illegal dumping reports should record volume estimates and nearby camera/alley landmarks without disturbing potential evidence.
4. Crews must sanitize the surrounding pad if organic waste leakage occurred and upload a post-cleanup photograph.`,
  },
  {
    slug: "civicpulse-service-sla-policy",
    title: "CivicPulse Service Levels, Tracking & Verification Policy",
    category: "GENERAL",
    sourceType: "POLICY",
    visibility: "PUBLIC",
    content: `CivicPulse connects Citizens, Maintenance Crews, and Operations Administrators through a closed-loop workflow:
1. SUBMITTED: Citizen logs an issue with GPS coordinates and optional photo. AI estimates category, urgency score (P10–P99), SLA target, and checks for nearby duplicates.
2. TRIAGED / ASSIGNED: Operations Administrators review priority and dispatch a departmental specialist.
3. IN_PROGRESS: Field crew arrives on site and logs progress notes.
4. PENDING_VERIFICATION: Crew uploads an after-repair completion photograph and submits for supervisor review.
5. RESOLVED: Administrator verifies the completion photo side-by-side with the original report and closes the ticket.
Target SLAs: CRITICAL = 12 hours, HIGH = 24 hours, MEDIUM = 72 hours, LOW = 120 hours. CivicPulse also exposes Open311 GeoReport v2 endpoints at /api/open311/v2/services and /api/open311/v2/requests.`,
  },
  {
    slug: "staff-internal-field-escalation-sop",
    title: "Internal Field Escalation & Utility Coordination Protocol",
    category: "GENERAL",
    sourceType: "SOP",
    visibility: "STAFF_ONLY",
    content: `Internal Operations Protocol for Maintenance Staff & Administrators:
- If an assigned repair uncovers energized downed power lines, gas odors, or structural road collapse, immediately halt work, establish a 50-foot exclusion zone, mark the ticket with an internal escalation note, and notify City Operations Command.
- Never mark a ticket RESOLVED directly from the field; staff must transition to PENDING_VERIFICATION with completion photo evidence so an Administrator can perform independent QA sign-off.`,
  },
];

export async function ensureDefaultKnowledgeSeeded(): Promise<void> {
  const count = await prisma.knowledgeDocument.count();
  if (count > 0) return;

  for (const doc of DEFAULT_KNOWLEDGE_DOCUMENTS) {
    await ingestKnowledgeDocument(doc);
  }
}
