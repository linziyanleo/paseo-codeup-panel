import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { execCommand } from "@getpaseo/plugin/server";
import type { RepoContext } from "../shared/contracts";

interface ParsedCodeupUrl {
  organizationId: string;
  repoPath: string;
  repoName: string;
  webUrl: string;
}

export function parseCodeupRemoteUrl(url: string): ParsedCodeupUrl | null {
  const trimmed = url.trim();
  // HTTPS: https://codeup.aliyun.com/<org>/<group...>/<repo>[.git]
  // SSH:   git@codeup.aliyun.com:<org>/<group...>/<repo>[.git]
  //        ssh://git@codeup.aliyun.com[:22]/<org>/<group...>/<repo>[.git]
  let rawPath: string | null = null;
  const httpsMatch = /^https?:\/\/codeup\.aliyun\.com\/(.+?)\/?$/i.exec(trimmed);
  if (httpsMatch) {
    rawPath = httpsMatch[1];
  } else {
    const scpMatch = /^[^@]+@codeup\.aliyun\.com:(.+?)\/?$/i.exec(trimmed);
    if (scpMatch) {
      rawPath = scpMatch[1];
    } else {
      const sshMatch = /^ssh:\/\/[^@]+@codeup\.aliyun\.com(?::\d+)?\/(.+?)\/?$/i.exec(trimmed);
      if (sshMatch) {
        rawPath = sshMatch[1];
      }
    }
  }
  if (!rawPath) return null;
  const cleanPath = rawPath.replace(/\.git$/i, "").replace(/^\/+/, "");
  const segments = cleanPath.split("/").filter(Boolean);
  if (segments.length < 2) return null;
  const organizationId = segments[0];
  const repoName = segments[segments.length - 1];
  return {
    organizationId,
    repoPath: cleanPath,
    repoName,
    webUrl: `https://codeup.aliyun.com/${cleanPath}`,
  };
}

interface RepoDeploymentHint {
  organization?: string;
  app?: string;
  repositoryId?: string;
}

async function readDeploymentHint(repoRoot: string): Promise<RepoDeploymentHint> {
  const candidates = [
    join(repoRoot, ".paseo", "codeup.json"),
  ];
  for (const file of candidates) {
    try {
      const parsed = JSON.parse(await readFile(file, "utf8")) as Record<string, unknown>;
      const orgRaw = parsed.organizationId ?? parsed.organization;
      const appRaw = parsed.app ?? parsed.appName;
      const repoIdRaw = parsed.repositoryId ?? parsed.repository_id;
      return {
        organization: typeof orgRaw === "string" ? orgRaw.trim() : undefined,
        app: typeof appRaw === "string" ? appRaw.trim() : undefined,
        repositoryId:
          repoIdRaw !== undefined && repoIdRaw !== null
            ? String(repoIdRaw).trim()
            : undefined,
      };
    } catch {
      // Optional repo metadata
    }
  }
  return {};
}

async function gitSafe(cwd: string, args: string[]): Promise<string | null> {
  try {
    const { stdout } = await execCommand("git", ["-C", cwd, ...args], { timeout: 5_000 });
    return stdout.trim();
  } catch {
    return null;
  }
}

export async function detectWorkspaceRepoContext(cwd: string): Promise<RepoContext> {
  const topLevel = (await gitSafe(cwd, ["rev-parse", "--show-toplevel"])) ?? cwd;
  const symbolicRef = await gitSafe(cwd, ["symbolic-ref", "--quiet", "HEAD"]);
  const currentBranchRaw = symbolicRef
    ? symbolicRef.replace(/^refs\/heads\//, "")
    : await gitSafe(cwd, ["rev-parse", "--abbrev-ref", "HEAD"]);
  const currentBranch =
    currentBranchRaw && currentBranchRaw !== "HEAD"
      ? currentBranchRaw.replace(/^heads\//, "")
      : null;

  const remotesRaw = await gitSafe(cwd, ["remote", "-v"]);
  const remotes: Array<{ name: string; url: string }> = [];
  if (remotesRaw) {
    const seen = new Set<string>();
    for (const line of remotesRaw.split(/\r?\n/)) {
      const match = /^(\S+)\s+(\S+)\s+\(fetch\)$/.exec(line.trim());
      if (match && !seen.has(match[1])) {
        seen.add(match[1]);
        remotes.push({ name: match[1], url: match[2] });
      }
    }
  }

  // Prefer `origin` if it points to codeup.aliyun.com; otherwise pick any codeup remote
  let selected: { name: string; url: string; parsed: ParsedCodeupUrl } | null = null;
  const ordered = [
    ...remotes.filter((r) => r.name === "origin"),
    ...remotes.filter((r) => r.name !== "origin"),
  ];
  for (const r of ordered) {
    const parsed = parseCodeupRemoteUrl(r.url);
    if (parsed) {
      selected = { name: r.name, url: r.url, parsed };
      break;
    }
  }

  const hint = await readDeploymentHint(topLevel);

  if (!selected) {
    return {
      isCodeupRepo: false,
      remoteName: remotes[0]?.name ?? null,
      remoteUrl: remotes[0]?.url ?? null,
      organizationId: hint.organization ?? null,
      repoPath: null,
      repoId: hint.repositoryId ?? null,
      repoName: null,
      webUrl: null,
      currentBranch,
      defaultBranch: null,
      linkedAppName: hint.app ?? null,
    };
  }

  return {
    isCodeupRepo: true,
    remoteName: selected.name,
    remoteUrl: selected.url,
    organizationId: selected.parsed.organizationId || hint.organization || null,
    repoPath: selected.parsed.repoPath,
    repoId: hint.repositoryId ?? null,
    repoName: selected.parsed.repoName,
    webUrl: selected.parsed.webUrl,
    currentBranch,
    defaultBranch: null,
    linkedAppName: hint.app ?? null,
  };
}
