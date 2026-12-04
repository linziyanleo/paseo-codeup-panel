import type { PluginSettings } from "@getpaseo/plugin/server";
import type {
  AuthStatus,
  MrDetail,
  MrStateFilter,
  MrSummary,
  OrgAppItem,
  AppStackAppProgress,
  RepoContext,
} from "../shared/contracts";
import type { codeupSettingsSchema } from "../shared/settings";
import { readCurrentSettings, resolveCredentials } from "./auth";
import { detectWorkspaceRepoContext } from "./git";
import { YunxiaoClient } from "./yunxiao-api";

export async function buildAuthStatus(
  settings: PluginSettings<typeof codeupSettingsSchema>,
): Promise<{ auth: AuthStatus; client: YunxiaoClient | null }> {
  const creds = await resolveCredentials(settings);
  if (!creds.token) {
    return {
      auth: {
        configured: false,
        source: "none",
        organizationId: creds.organizationId,
        userName: null,
        userId: null,
        error: "未检测到云效 PAT；请在插件设置填写或配置 ~/.config/yunxiao/env.zsh。",
      },
      client: null,
    };
  }
  const client = new YunxiaoClient(creds.token);
  try {
    const user = await client.getCurrentUser();
    return {
      auth: {
        configured: true,
        source: creds.source,
        organizationId: creds.organizationId ?? user.lastOrganization,
        userName: user.name,
        userId: user.id,
        error: null,
      },
      client,
    };
  } catch (error) {
    return {
      auth: {
        configured: true,
        source: creds.source,
        organizationId: creds.organizationId,
        userName: null,
        userId: null,
        error: error instanceof Error ? error.message : "云效鉴权校验失败。",
      },
      client: null,
    };
  }
}

export async function handleWorkspaceMrs(
  input: { cwd: string; state: MrStateFilter },
  settings: PluginSettings<typeof codeupSettingsSchema>,
): Promise<{
  auth: AuthStatus;
  repo: RepoContext;
  mrs: MrSummary[];
  fetchedAt: string;
  error: string | null;
}> {
  const fetchedAt = new Date().toISOString();
  const [repo, { auth, client }] = await Promise.all([
    detectWorkspaceRepoContext(input.cwd),
    buildAuthStatus(settings),
  ]);

  if (!client || auth.error) {
    return { auth, repo, mrs: [], fetchedAt, error: auth.error };
  }
  if (!repo.isCodeupRepo || !repo.repoPath) {
    return { auth, repo, mrs: [], fetchedAt, error: null };
  }

  const orgId = repo.organizationId ?? auth.organizationId;
  if (!orgId) {
    return { auth, repo, mrs: [], fetchedAt, error: "未能确定云效组织 ID，请在插件设置中填写。" };
  }

  try {
    let repoId = repo.repoId;
    let defaultBranch = repo.defaultBranch;
    let webUrl = repo.webUrl;
    if (!repoId) {
      const info = await client.getRepository(orgId, repo.repoPath).catch(() => null);
      if (info) {
        repoId = info.id;
        defaultBranch = info.defaultBranch;
        webUrl = info.webUrl ?? webUrl;
      }
    }
    const projectSelector = repoId ?? repo.repoPath;
    const mrs = await client.listChangeRequests(orgId, projectSelector, input.state, repo.currentBranch);
    return {
      auth,
      repo: { ...repo, organizationId: orgId, repoId, defaultBranch, webUrl },
      mrs,
      fetchedAt,
      error: null,
    };
  } catch (error) {
    return {
      auth,
      repo: { ...repo, organizationId: orgId },
      mrs: [],
      fetchedAt,
      error: error instanceof Error ? error.message : "拉取 Codeup MR 列表失败。",
    };
  }
}

export async function handleMrDetail(
  input: {
    organizationId: string;
    repoIdentifier: string;
    localId: number;
    includeResolved: boolean;
  },
  settings: PluginSettings<typeof codeupSettingsSchema>,
): Promise<{ detail: MrDetail | null; fetchedAt: string; error: string | null }> {
  const fetchedAt = new Date().toISOString();
  const { auth, client } = await buildAuthStatus(settings);
  if (!client || auth.error) {
    return { detail: null, fetchedAt, error: auth.error };
  }
  try {
    const detail = await client.getChangeRequestDetail(
      input.organizationId,
      input.repoIdentifier,
      input.localId,
      input.includeResolved,
    );
    return { detail, fetchedAt, error: null };
  } catch (error) {
    return {
      detail: null,
      fetchedAt,
      error: error instanceof Error ? error.message : "读取 MR 详情与 CR 评论失败。",
    };
  }
}

export async function handleAppStackOverview(
  input: { cwd?: string; watchedAppsOverride?: string[] },
  settings: PluginSettings<typeof codeupSettingsSchema>,
): Promise<{
  auth: AuthStatus;
  linkedAppName: string | null;
  watchedApps: string[];
  usingAutoDefault: boolean;
  orgApps: OrgAppItem[];
  apps: AppStackAppProgress[];
  hasAnyRunning: boolean;
  fetchedAt: string;
  error: string | null;
}> {
  const fetchedAt = new Date().toISOString();
  const [saved, repo, { auth, client }] = await Promise.all([
    readCurrentSettings(settings),
    input.cwd ? detectWorkspaceRepoContext(input.cwd) : Promise.resolve(null),
    buildAuthStatus(settings),
  ]);

  const linkedAppName = repo?.linkedAppName ?? null;
  const configuredList = input.watchedAppsOverride ?? saved.watchedApps;
  const usingAutoDefault = configuredList.length === 0 && Boolean(linkedAppName);
  const watchedApps =
    configuredList.length > 0
      ? [...new Set(configuredList.map((s) => s.trim()).filter(Boolean))]
      : linkedAppName
        ? [linkedAppName]
        : [];

  if (!client || auth.error) {
    return {
      auth,
      linkedAppName,
      watchedApps,
      usingAutoDefault,
      orgApps: [],
      apps: [],
      hasAnyRunning: false,
      fetchedAt,
      error: auth.error,
    };
  }

  const orgId = repo?.organizationId ?? auth.organizationId;
  if (!orgId) {
    return {
      auth,
      linkedAppName,
      watchedApps,
      usingAutoDefault,
      orgApps: [],
      apps: [],
      hasAnyRunning: false,
      fetchedAt,
      error: "未能确定云效组织 ID，请在插件设置中填写。",
    };
  }

  try {
    const orgApps = await client.listOrgApps(orgId).catch(() => [] as OrgAppItem[]);
    const descByName = new Map(orgApps.map((a) => [a.name, a.description]));

    // Cap concurrent app fan-out to first 8 watched apps for responsive panel loading
    const targets = watchedApps.slice(0, 8);
    const apps = await Promise.all(
      targets.map((appName) =>
        client.getAppStackProgress(orgId, appName, descByName.get(appName) ?? null),
      ),
    );
    const hasAnyRunning = apps.some((a) => a.hasRunning);
    return {
      auth: { ...auth, organizationId: orgId },
      linkedAppName,
      watchedApps,
      usingAutoDefault,
      orgApps,
      apps,
      hasAnyRunning,
      fetchedAt,
      error: null,
    };
  } catch (error) {
    return {
      auth: { ...auth, organizationId: orgId },
      linkedAppName,
      watchedApps,
      usingAutoDefault,
      orgApps: [],
      apps: [],
      hasAnyRunning: false,
      fetchedAt,
      error: error instanceof Error ? error.message : "读取 AppStack 研发流程失败。",
    };
  }
}
