export const ROLES = ["CITIZEN", "STAFF", "ADMIN"] as const;
export type Role = (typeof ROLES)[number];

export const CATEGORIES = [
  "POTHOLE",
  "STREETLIGHT",
  "WATER_LEAK",
  "SANITATION",
  "TRAFFIC_SIGNAL",
  "SIDEWALK",
  "GRAFFITI",
  "PARK_FACILITY",
  "DRAINAGE",
  "OTHER",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const SEVERITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
export type Severity = (typeof SEVERITIES)[number];

export const STATUSES = [
  "SUBMITTED",
  "TRIAGED",
  "ASSIGNED",
  "IN_PROGRESS",
  "PENDING_VERIFICATION",
  "RESOLVED",
  "REJECTED",
] as const;
export type ReportStatus = (typeof STATUSES)[number];

export const CATEGORY_LABELS: Record<Category, string> = {
  POTHOLE: "Pothole / Road Damage",
  STREETLIGHT: "Streetlight Outage",
  WATER_LEAK: "Water Leak / Main Break",
  SANITATION: "Sanitation & Waste",
  TRAFFIC_SIGNAL: "Traffic Signal",
  SIDEWALK: "Sidewalk & Curb",
  GRAFFITI: "Graffiti & Vandalism",
  PARK_FACILITY: "Park Facility",
  DRAINAGE: "Storm Drainage",
  OTHER: "Other Infrastructure",
};

export const CATEGORY_OPEN311_CODES: Record<Category, string> = {
  POTHOLE: "CP-ROAD-01",
  STREETLIGHT: "CP-LIGHT-02",
  WATER_LEAK: "CP-WATER-03",
  SANITATION: "CP-SAN-04",
  TRAFFIC_SIGNAL: "CP-TRAF-05",
  SIDEWALK: "CP-WALK-06",
  GRAFFITI: "CP-GRAF-07",
  PARK_FACILITY: "CP-PARK-08",
  DRAINAGE: "CP-DRAIN-09",
  OTHER: "CP-OTHER-10",
};

export const CATEGORY_DEPARTMENTS: Record<Category, string> = {
  POTHOLE: "Roads & Paving",
  STREETLIGHT: "Electrical & Lighting",
  WATER_LEAK: "Water & Utilities",
  SANITATION: "Sanitation & Waste",
  TRAFFIC_SIGNAL: "Traffic Engineering",
  SIDEWALK: "Roads & Paving",
  GRAFFITI: "Parks & Public Spaces",
  PARK_FACILITY: "Parks & Public Spaces",
  DRAINAGE: "Water & Utilities",
  OTHER: "General Maintenance",
};

export const STATUS_LABELS: Record<ReportStatus, string> = {
  SUBMITTED: "Submitted",
  TRIAGED: "Triaged",
  ASSIGNED: "Assigned",
  IN_PROGRESS: "In Progress",
  PENDING_VERIFICATION: "Pending Verification",
  RESOLVED: "Resolved",
  REJECTED: "Rejected",
};

export const SEVERITY_LABELS: Record<Severity, string> = {
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
  CRITICAL: "Critical",
};

export const STATUS_COLORS: Record<ReportStatus, string> = {
  SUBMITTED: "bg-slate-100 text-slate-700 ring-slate-200",
  TRIAGED: "bg-sky-50 text-sky-700 ring-sky-200",
  ASSIGNED: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  IN_PROGRESS: "bg-amber-50 text-amber-800 ring-amber-200",
  PENDING_VERIFICATION: "bg-purple-50 text-purple-700 ring-purple-200",
  RESOLVED: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  REJECTED: "bg-rose-50 text-rose-700 ring-rose-200",
};

export const SEVERITY_COLORS: Record<Severity, string> = {
  LOW: "bg-slate-100 text-slate-600 ring-slate-200",
  MEDIUM: "bg-blue-50 text-blue-700 ring-blue-200",
  HIGH: "bg-orange-50 text-orange-700 ring-orange-200",
  CRITICAL: "bg-rose-50 text-rose-700 ring-rose-200",
};

export const STATUS_MARKER_HEX: Record<ReportStatus, string> = {
  SUBMITTED: "#64748b",
  TRIAGED: "#0284c7",
  ASSIGNED: "#4f46e5",
  IN_PROGRESS: "#d97706",
  PENDING_VERIFICATION: "#7c3aed",
  RESOLVED: "#059669",
  REJECTED: "#e11d48",
};
