import { prisma } from "./prisma";
import type { Category, Severity } from "./constants";
import { haversineDistanceKm } from "./utils";

export interface DuplicateCandidate {
  id: string;
  trackingCode: string;
  title: string;
  category: string;
  status: string;
  distanceMeters: number;
  similarityScore: number;
  combinedScore: number;
  address: string;
}

export interface AIAnalysisResult {
  suggestedCategory: Category;
  confidence: number;
  severity: Severity;
  priorityScore: number;
  slaHours: number;
  reasons: string[];
  engine: "gemini" | "local-heuristic";
  potentialDuplicates: DuplicateCandidate[];
}

const CATEGORY_KEYWORDS: Record<Category, { weight: number; terms: string[] }[]> = {
  POTHOLE: [
    { weight: 4, terms: ["pothole", "sinkhole", "crater", "asphalt", "pavement"] },
    { weight: 2, terms: ["road", "lane", "crack", "bump", "hole", "street surface", "resurface"] },
  ],
  STREETLIGHT: [
    { weight: 4, terms: ["streetlight", "street light", "lamp post", "lamppost", "light pole"] },
    { weight: 2, terms: ["dark", "bulb", "flickering", "outage", "unlit", "night", "lamp"] },
  ],
  WATER_LEAK: [
    { weight: 4, terms: ["water main", "water leak", "burst pipe", "hydrant", "gushing", "main break"] },
    { weight: 2, terms: ["leak", "pipe", "flooding", "spraying", "water", "puddle"] },
  ],
  SANITATION: [
    { weight: 4, terms: ["trash", "garbage", "dumping", "overflowing bin", "debris", "waste"] },
    { weight: 2, terms: ["litter", "bin", "dumpster", "odor", "smell", "glass", "mattress", "illegal"] },
  ],
  TRAFFIC_SIGNAL: [
    { weight: 4, terms: ["traffic light", "traffic signal", "stoplight", "crosswalk signal", "red light"] },
    { weight: 2, terms: ["intersection", "signal", "blinking", "pedestrian", "stop sign", "signage"] },
  ],
  SIDEWALK: [
    { weight: 4, terms: ["sidewalk", "footpath", "curb", "wheelchair ramp", "trip hazard"] },
    { weight: 2, terms: ["concrete", "slab", "uneven", "cracked", "blocked", "pedestrian"] },
  ],
  GRAFFITI: [
    { weight: 4, terms: ["graffiti", "spray paint", "vandalism", "tagging", "mural damage"] },
    { weight: 2, terms: ["defaced", "paint", "wall", "marker", "damaged sign"] },
  ],
  PARK_FACILITY: [
    { weight: 4, terms: ["playground", "park bench", "swing", "fountain", "park fence"] },
    { weight: 2, terms: ["park", "bench", "trail", "tree", "branch", "picnic"] },
  ],
  DRAINAGE: [
    { weight: 4, terms: ["storm drain", "sewer", "manhole", "catch basin", "drainage", "clogged drain"] },
    { weight: 2, terms: ["flood", "grate", "standing water", "blocked drain", "runoff"] },
  ],
  OTHER: [],
};

const CRITICAL_TERMS = [
  "burst", "collapsed", "sinkhole", "live wire", "sparking", "emergency",
  "accident", "injury", "injured", "impassable", "flooding", "gas", "open manhole",
  "signal out", "traffic light out", "major intersection", "school zone", "hospital",
  "dangerous", "hazard", "exposed",
];

const HIGH_TERMS = [
  "deep", "large", "broken", "severe", "dark street", "blocked", "wheelchair",
  "sharp", "overflowing", "leaking", "gushing", "multiple", "urgent", "unsafe",
];

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "near", "have", "has",
  "been", "very", "there", "their", "about", "into", "over", "after", "under",
  "on", "in", "at", "to", "of", "is", "are", "was", "a", "an", "it", "by",
]);

function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((t) => t.length >= 3 && !STOP_WORDS.has(t))
  );
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function classifyLocally(title: string, description: string): {
  category: Category;
  confidence: number;
  severity: Severity;
  priorityScore: number;
  slaHours: number;
  reasons: string[];
} {
  const combined = `${title} ${description}`.toLowerCase();
  const scores: Record<Category, number> = {
    POTHOLE: 0, STREETLIGHT: 0, WATER_LEAK: 0, SANITATION: 0, TRAFFIC_SIGNAL: 0,
    SIDEWALK: 0, GRAFFITI: 0, PARK_FACILITY: 0, DRAINAGE: 0, OTHER: 0,
  };
  const reasons: string[] = [];

  for (const [cat, groups] of Object.entries(CATEGORY_KEYWORDS) as [Category, { weight: number; terms: string[] }[]][]) {
    for (const g of groups) {
      for (const term of g.terms) {
        if (combined.includes(term)) {
          scores[cat] += g.weight;
        }
      }
    }
  }

  let bestCat: Category = "OTHER";
  let bestScore = 0;
  let totalScore = 0;
  for (const [cat, val] of Object.entries(scores) as [Category, number][]) {
    totalScore += val;
    if (val > bestScore) {
      bestScore = val;
      bestCat = cat;
    }
  }

  const confidence =
    bestScore === 0
      ? 0.42
      : Math.min(0.96, Number((0.55 + (bestScore / Math.max(totalScore, bestScore)) * 0.35 + Math.min(bestScore, 8) * 0.01).toFixed(2)));

  if (bestScore > 0) {
    reasons.push(`Matched infrastructure taxonomy for ${bestCat.replace("_", " ").toLowerCase()}`);
  } else {
    reasons.push("No strong keyword match; defaulted to general infrastructure review");
  }

  let urgency = 35;
  if (bestCat === "TRAFFIC_SIGNAL" || bestCat === "WATER_LEAK") {
    urgency += 24;
    reasons.push(`Elevated baseline risk for ${bestCat.replace("_", " ").toLowerCase()}`);
  } else if (bestCat === "POTHOLE" || bestCat === "DRAINAGE" || bestCat === "STREETLIGHT") {
    urgency += 14;
  } else if (bestCat === "GRAFFITI") {
    urgency -= 10;
  }

  const criticalHits = CRITICAL_TERMS.filter((t) => combined.includes(t));
  const highHits = HIGH_TERMS.filter((t) => combined.includes(t));

  if (criticalHits.length > 0) {
    urgency += Math.min(35, criticalHits.length * 16);
    reasons.push(`Critical safety indicators detected: ${criticalHits.slice(0, 3).join(", ")}`);
  }
  if (highHits.length > 0) {
    urgency += Math.min(20, highHits.length * 8);
    reasons.push(`High-impact descriptors detected: ${highHits.slice(0, 3).join(", ")}`);
  }

  const priorityScore = Math.max(10, Math.min(99, Math.round(urgency)));
  let severity: Severity = "LOW";
  let slaHours = 120;
  if (priorityScore >= 80) {
    severity = "CRITICAL";
    slaHours = 12;
  } else if (priorityScore >= 62) {
    severity = "HIGH";
    slaHours = 24;
  } else if (priorityScore >= 40) {
    severity = "MEDIUM";
    slaHours = 72;
  }

  return {
    category: bestCat,
    confidence,
    severity,
    priorityScore,
    slaHours,
    reasons,
  };
}

async function tryGeminiClassification(
  title: string,
  description: string
): Promise<{
  category: Category;
  confidence: number;
  severity: Severity;
  priorityScore: number;
  slaHours: number;
  reasons: string[];
} | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  try {
    const model = process.env.LLM_MODEL || "gemini-flash-latest";
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const prompt = `Classify this civic infrastructure report. Respond ONLY with valid JSON: {"category": one of POTHOLE|STREETLIGHT|WATER_LEAK|SANITATION|TRAFFIC_SIGNAL|SIDEWALK|GRAFFITI|PARK_FACILITY|DRAINAGE|OTHER, "confidence": 0-1, "severity": one of LOW|MEDIUM|HIGH|CRITICAL, "priorityScore": 10-99, "reasons": ["short reason"]}.
Title: ${title}
Description: ${description}`;

    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.1, responseMimeType: "application/json" },
      }),
      signal: AbortSignal.timeout(6000),
    });

    if (!res.ok) return null;
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) return null;
    const parsed = JSON.parse(text);
    const severity = (["LOW", "MEDIUM", "HIGH", "CRITICAL"].includes(parsed.severity)
      ? parsed.severity
      : "MEDIUM") as Severity;
    const slaMap: Record<Severity, number> = {
      CRITICAL: 12,
      HIGH: 24,
      MEDIUM: 72,
      LOW: 120,
    };

    return {
      category: parsed.category as Category,
      confidence: Math.min(0.99, Math.max(0.4, Number(parsed.confidence) || 0.78)),
      severity,
      priorityScore: Math.min(99, Math.max(10, Math.round(Number(parsed.priorityScore) || 55))),
      slaHours: slaMap[severity],
      reasons: Array.isArray(parsed.reasons)
        ? parsed.reasons.map(String).slice(0, 3)
        : ["Classified by Gemini AI"],
    };
  } catch {
    return null;
  }
}

export async function findPotentialDuplicates(params: {
  title: string;
  description: string;
  latitude?: number;
  longitude?: number;
  category?: string;
  excludeId?: string;
}): Promise<DuplicateCandidate[]> {
  const activeReports = await prisma.report.findMany({
    where: {
      status: { notIn: ["REJECTED"] },
      ...(params.excludeId ? { id: { not: params.excludeId } } : {}),
    },
    select: {
      id: true,
      trackingCode: true,
      title: true,
      description: true,
      category: true,
      status: true,
      latitude: true,
      longitude: true,
      address: true,
    },
    orderBy: { createdAt: "desc" },
    take: 150,
  });

  const targetTokens = tokenize(`${params.title} ${params.description}`);
  const candidates: DuplicateCandidate[] = [];

  for (const r of activeReports) {
    const rTokens = tokenize(`${r.title} ${r.description}`);
    const textSim = jaccardSimilarity(targetTokens, rTokens);

    let distMeters = 99999;
    let spatialScore = 0;
    if (
      typeof params.latitude === "number" &&
      typeof params.longitude === "number"
    ) {
      distMeters = Math.round(
        haversineDistanceKm(params.latitude, params.longitude, r.latitude, r.longitude) * 1000
      );
      if (distMeters <= 120) spatialScore = 1.0;
      else if (distMeters <= 250) spatialScore = 0.78;
      else if (distMeters <= 500) spatialScore = 0.48;
      else if (distMeters <= 1000) spatialScore = 0.2;
    }

    const catBonus = params.category && params.category === r.category ? 0.15 : 0;
    const combinedScore = Math.min(
      1,
      Number((textSim * 0.55 + spatialScore * 0.45 + catBonus).toFixed(2))
    );

    if (
      (distMeters <= 300 && (textSim >= 0.15 || params.category === r.category)) ||
      textSim >= 0.45 ||
      combinedScore >= 0.52
    ) {
      candidates.push({
        id: r.id,
        trackingCode: r.trackingCode,
        title: r.title,
        category: r.category,
        status: r.status,
        distanceMeters: distMeters === 99999 ? -1 : distMeters,
        similarityScore: Number(textSim.toFixed(2)),
        combinedScore,
        address: r.address,
      });
    }
  }

  return candidates.sort((a, b) => b.combinedScore - a.combinedScore).slice(0, 4);
}

export async function analyzeReport(params: {
  title: string;
  description: string;
  latitude?: number;
  longitude?: number;
}): Promise<AIAnalysisResult> {
  const geminiResult = await tryGeminiClassification(params.title, params.description);
  const result = geminiResult ?? classifyLocally(params.title, params.description);
  const engine: "gemini" | "local-heuristic" = geminiResult ? "gemini" : "local-heuristic";

  const potentialDuplicates = await findPotentialDuplicates({
    title: params.title,
    description: params.description,
    latitude: params.latitude,
    longitude: params.longitude,
    category: result.category,
  });

  if (potentialDuplicates.length > 0 && potentialDuplicates[0].combinedScore >= 0.6) {
    result.reasons.push(
      `Possible duplicate near ${potentialDuplicates[0].trackingCode} (${Math.round(
        potentialDuplicates[0].combinedScore * 100
      )}% match)`
    );
  }

  return {
    suggestedCategory: result.category,
    confidence: result.confidence,
    severity: result.severity,
    priorityScore: result.priorityScore,
    slaHours: result.slaHours,
    reasons: result.reasons,
    engine,
    potentialDuplicates,
  };
}

export interface HotspotCluster {
  id: string;
  centerLat: number;
  centerLng: number;
  count: number;
  dominantCategory: string;
  avgPriority: number;
  neighborhood: string;
}

export function detectHotspots(
  reports: {
    latitude: number;
    longitude: number;
    category: string;
    priorityScore: number;
    neighborhood: string | null;
    status: string;
  }[]
): HotspotCluster[] {
  // Greedy Haversine radius clustering (~0.55 km) avoids arbitrary grid-boundary splits
  const CLUSTER_RADIUS_KM = 0.55;
  const clusters: {
    key: string;
    latSum: number;
    lngSum: number;
    prioritySum: number;
    count: number;
    categories: Map<string, number>;
    neighborhood: string;
  }[] = [];

  for (const r of reports) {
    if (r.status === "REJECTED") continue;
    let matched: (typeof clusters)[number] | null = null;
    for (const c of clusters) {
      const centerLat = c.latSum / c.count;
      const centerLng = c.lngSum / c.count;
      if (haversineDistanceKm(centerLat, centerLng, r.latitude, r.longitude) <= CLUSTER_RADIUS_KM) {
        matched = c;
        break;
      }
    }

    if (matched) {
      matched.latSum += r.latitude;
      matched.lngSum += r.longitude;
      matched.prioritySum += r.priorityScore;
      matched.count += 1;
      matched.categories.set(r.category, (matched.categories.get(r.category) ?? 0) + 1);
    } else {
      const categories = new Map<string, number>();
      categories.set(r.category, 1);
      clusters.push({
        key: `${r.latitude.toFixed(4)}:${r.longitude.toFixed(4)}`,
        latSum: r.latitude,
        lngSum: r.longitude,
        prioritySum: r.priorityScore,
        count: 1,
        categories,
        neighborhood: r.neighborhood || "Central District",
      });
    }
  }

  return clusters
    .map((c) => {
      let dominantCategory = "OTHER";
      let maxCat = 0;
      for (const [cat, cnt] of c.categories.entries()) {
        if (cnt > maxCat) {
          maxCat = cnt;
          dominantCategory = cat;
        }
      }
      return {
        id: c.key,
        centerLat: Number((c.latSum / c.count).toFixed(5)),
        centerLng: Number((c.lngSum / c.count).toFixed(5)),
        count: c.count,
        dominantCategory,
        avgPriority: Math.round(c.prioritySum / c.count),
        neighborhood: c.neighborhood,
      };
    })
    .filter((h) => h.count >= 2)
    .sort((a, b) => b.count - a.count || b.avgPriority - a.avgPriority)
    .slice(0, 6);
}
