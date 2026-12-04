import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import type { PluginSettings } from "@getpaseo/plugin/server";
import type { codeupSettingsSchema } from "../shared/settings";

export interface ResolvedCredentials {
  token: string | null;
  source: "settings" | "env" | "env_file" | "none";
  organizationId: string | null;
}

const ENV_TOKEN_KEYS = [
  "YUNXIAO_ACCESS_TOKEN",
  "ALIBABA_CLOUD_YUNXIAO_ACCESS_TOKEN",
  "YUNXIAO_TOKEN",
] as const;

const ENV_ORG_KEYS = [
  "ALIBABA_CLOUD_YUNXIAO_ORGANIZATION_ID",
  "YUNXIAO_ORGANIZATION_ID",
] as const;

function stripQuotes(raw: string): string {
  const s = raw.trim();
  if (
    (s.startsWith('"') && s.endsWith('"') && s.length >= 2) ||
    (s.startsWith("'") && s.endsWith("'") && s.length >= 2)
  ) {
    return s.slice(1, -1).trim();
  }
  return s;
}

/**
 * Safely parse simple `export KEY=VALUE` assignments from ~/.config/yunxiao/env.zsh
 * without executing any shell code. Never logs values.
 */
async function readYunxiaoEnvFile(): Promise<Record<string, string>> {
  const envPath = join(homedir(), ".config", "yunxiao", "env.zsh");
  const out: Record<string, string> = {};
  let raw: string;
  try {
    raw = await readFile(envPath, "utf8");
  } catch {
    return out;
  }
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const withoutExport = trimmed.startsWith("export ")
      ? trimmed.slice("export ".length).trim()
      : trimmed;
    const eq = withoutExport.indexOf("=");
    if (eq <= 0) continue;
    const key = withoutExport.slice(0, eq).trim();
    if (!/^[A-Z0-9_]+$/.test(key)) continue;
    let val = withoutExport.slice(eq + 1).trim();
    // Drop trailing unquoted inline comment
    if (!val.startsWith('"') && !val.startsWith("'")) {
      const hash = val.indexOf(" #");
      if (hash !== -1) val = val.slice(0, hash).trim();
    }
    const isSingleQuoted = val.startsWith("'") && val.endsWith("'") && val.length >= 2;
    let clean = stripQuotes(val);
    if (!clean || clean.includes("$(") || clean.includes("`")) continue;
    if (!isSingleQuoted && clean.includes("$")) {
      clean = clean.replace(/\$\{([A-Z0-9_]+)\}|\$([A-Z0-9_]+)/g, (_m, braced: string | undefined, bare: string | undefined) => {
        const ref = braced ?? bare ?? "";
        return out[ref] ?? process.env[ref] ?? "";
      }).trim();
    }
    if (clean && !clean.includes("$")) {
      out[key] = clean;
    }
  }
  return out;
}

export async function readCurrentSettings(
  settings: PluginSettings<typeof codeupSettingsSchema>,
) {
  const state = await settings.read();
  if (state.status === "ready") {
    return state.values;
  }
  return {
    organizationId: "",
    accessToken: "",
    watchedApps: [] as string[],
    autoRefreshSeconds: "60" as const,
  };
}

export async function resolveCredentials(
  settings: PluginSettings<typeof codeupSettingsSchema>,
): Promise<ResolvedCredentials> {
  const saved = await readCurrentSettings(settings);
  let token: string | null = saved.accessToken.trim() || null;
  let source: ResolvedCredentials["source"] = token ? "settings" : "none";
  let organizationId: string | null = saved.organizationId.trim() || null;

  if (!token) {
    for (const key of ENV_TOKEN_KEYS) {
      const val = (process.env[key] ?? "").trim();
      if (val) {
        token = val;
        source = "env";
        break;
      }
    }
  }

  if (!organizationId) {
    for (const key of ENV_ORG_KEYS) {
      const val = (process.env[key] ?? "").trim();
      if (val) {
        organizationId = val;
        break;
      }
    }
  }

  if (!token || !organizationId) {
    const fileEnv = await readYunxiaoEnvFile();
    if (!token) {
      for (const key of ENV_TOKEN_KEYS) {
        if (fileEnv[key]) {
          token = fileEnv[key];
          source = "env_file";
          break;
        }
      }
    }
    if (!organizationId) {
      for (const key of ENV_ORG_KEYS) {
        if (fileEnv[key]) {
          organizationId = fileEnv[key];
          break;
        }
      }
    }
  }

  return { token, source, organizationId };
}
