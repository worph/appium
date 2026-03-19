import { z } from "zod";

// ── Config Schemas ─────────────────────────────────────────────────────────

export const EmulatorConfigSchema = z.object({
  device: z.string().default("Samsung Galaxy S10"),
  version: z.string().default("14.0"),
  headless: z.boolean().default(false),
});

export const AppiumConfigSchema = z.object({
  host: z.string().default("localhost"),
  port: z.number().int().min(1).max(65535).default(4723),
  basePath: z.string().default(""),
  sessionTimeout: z.number().int().min(30).default(300),
  autoCreateSession: z.boolean().default(true),
});

export const AppConfigSchema = z.object({
  port: z.number().int().min(1).max(65535).default(9745),
  hostname: z.string().default("appiummcp"),
  emulator: EmulatorConfigSchema.default({}),
  appium: AppiumConfigSchema.default({}),
});

export type EmulatorConfig = z.infer<typeof EmulatorConfigSchema>;
export type AppiumConfig = z.infer<typeof AppiumConfigSchema>;
export type AppConfig = z.infer<typeof AppConfigSchema>;

// ── Tool Input Schemas ─────────────────────────────────────────────────────

export const TapSchema = z.object({
  selector: z.string().optional(),
  strategy: z.enum(["id", "text", "text_contains", "accessibility_id", "xpath", "class"]).optional(),
  x: z.number().optional(),
  y: z.number().optional(),
});

export const TypeTextSchema = z.object({
  text: z.string(),
  selector: z.string().optional(),
  strategy: z.enum(["id", "text", "text_contains", "accessibility_id", "xpath", "class"]).optional(),
});

export const SwipeSchema = z.object({
  startX: z.number(),
  startY: z.number(),
  endX: z.number(),
  endY: z.number(),
  duration: z.number().optional().default(800),
});

export const PressKeySchema = z.object({
  key: z.enum(["home", "back", "recent", "enter", "delete", "volume_up", "volume_down", "power"]),
});

export const ScrollSchema = z.object({
  direction: z.enum(["up", "down", "left", "right"]),
  amount: z.number().optional().default(0.5),
});

export const FindElementSchema = z.object({
  selector: z.string(),
  strategy: z.enum(["id", "text", "text_contains", "accessibility_id", "xpath", "class"]),
});

export const LaunchAppSchema = z.object({
  package: z.string(),
  activity: z.string().optional(),
});

export const OpenUrlSchema = z.object({
  url: z.string(),
});

export const InstallAppSchema = z.object({
  path: z.string(),
});

export const CloseAppSchema = z.object({
  package: z.string(),
});

export const CreateSessionSchema = z.object({
  capabilities: z.record(z.unknown()).optional(),
});

// ── Interfaces ─────────────────────────────────────────────────────────────

export interface ElementInfo {
  elementId: string;
  text: string;
  className: string;
  resourceId: string;
  contentDesc: string;
  enabled: boolean;
  displayed: boolean;
  bounds: { x: number; y: number; width: number; height: number } | null;
}

export interface DeviceInfo {
  model: string;
  version: string;
  screenSize: string;
}

export interface SessionStatus {
  active: boolean;
  sessionId: string | null;
}
