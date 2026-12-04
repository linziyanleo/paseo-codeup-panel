import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const REFRESH_INTERVAL_OPTIONS = ["0", "30", "60", "120"] as const;

export const codeupSettingsSchema = z.object({
  organizationId: z.string().trim().catch(""),
  accessToken: z.string().trim().catch(""),
  watchedApps: z.array(z.string().trim().min(1)).catch([]),
  autoRefreshSeconds: z.enum(REFRESH_INTERVAL_OPTIONS).catch("60"),
});

export type CodeupSettings = z.output<typeof codeupSettingsSchema>;

export const CODEUP_SETTINGS = defineSettings({
  id: "codeup-panel",
  scope: "host",
  version: 1,
  schema: codeupSettingsSchema,
});
