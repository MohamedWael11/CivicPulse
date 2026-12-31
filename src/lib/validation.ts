import { z } from "zod";
import { CATEGORIES, ROLES, SEVERITIES, STATUSES } from "./constants";

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  email: z.string().trim().email("Valid email address required").max(160),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128),
  phone: z.string().trim().max(32).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email("Valid email address required"),
  password: z.string().min(1, "Password is required"),
});

export const verifyOtpSchema = z.object({
  challengeId: z.string().trim().min(5, "Verification challenge ID is required"),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Please enter the 6-digit verification code."),
});

export const resendOtpSchema = z.object({
  challengeId: z.string().trim().min(5, "Verification challenge ID is required"),
});

export const createReportSchema = z.object({
  title: z.string().trim().min(4, "Title must be at least 4 characters").max(120),
  description: z
    .string()
    .trim()
    .min(10, "Please provide at least 10 characters of detail")
    .max(2000),
  category: z.enum(CATEGORIES).optional(),
  severity: z.enum(SEVERITIES).optional(),
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
  address: z.string().trim().min(3, "Address or location label is required").max(240),
  neighborhood: z.string().trim().max(80).optional(),
  imageUrl: z
    .string()
    .trim()
    .refine(
      (val) => !val || val.startsWith("/uploads/") || val.startsWith("https://"),
      "Invalid image URL"
    )
    .optional(),
});

export const updateReportSchema = z.object({
  status: z.enum(STATUSES).optional(),
  severity: z.enum(SEVERITIES).optional(),
  category: z.enum(CATEGORIES).optional(),
  priorityScore: z.number().int().min(0).max(100).optional(),
  assignedToId: z.string().nullable().optional(),
  completionImageUrl: z
    .string()
    .trim()
    .refine(
      (val) => !val || val.startsWith("/uploads/") || val.startsWith("https://"),
      "Invalid completion image URL"
    )
    .nullable()
    .optional(),
  note: z.string().trim().max(1000).optional(),
});

export const createNoteSchema = z.object({
  message: z.string().trim().min(2, "Note cannot be empty").max(1000),
  isInternal: z.boolean().optional().default(false),
  imageUrl: z
    .string()
    .trim()
    .refine(
      (val) => !val || val.startsWith("/uploads/") || val.startsWith("https://"),
      "Invalid image URL"
    )
    .optional(),
});

export const aiAnalyzeSchema = z.object({
  title: z.string().trim().max(120).default(""),
  description: z.string().trim().max(2000).default(""),
  latitude: z.number().finite().min(-90).max(90).optional(),
  longitude: z.number().finite().min(-180).max(180).optional(),
});

export const updateUserSchema = z.object({
  role: z.enum(ROLES).optional(),
  department: z.string().trim().max(80).nullable().optional(),
  isActive: z.boolean().optional(),
  phone: z.string().trim().max(32).nullable().optional(),
});

export const aiChatSchema = z.object({
  question: z
    .string()
    .trim()
    .min(2, "Please enter a question (at least 2 characters).")
    .max(1500, "Question is too long (max 1500 characters)."),
  conversationId: z.string().trim().min(1).optional(),
});

export const ingestKnowledgeSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(3)
    .max(80)
    .regex(/^[a-z0-9-]+$/, "Slug must contain only lowercase letters, numbers, and hyphens."),
  title: z.string().trim().min(4).max(160),
  category: z.string().trim().min(2).max(40).default("GENERAL"),
  sourceType: z.enum(["GUIDELINE", "SOP", "POLICY", "FAQ"]).default("GUIDELINE"),
  visibility: z.enum(["PUBLIC", "STAFF_ONLY", "ADMIN_ONLY"]).default("PUBLIC"),
  content: z.string().trim().min(20, "Document content must be at least 20 characters.").max(30000),
});
