import type {
  AppStackAppProgress,
  AppStackCrItem,
  CrComment,
  MrDetail,
  MrStateFilter,
  MrSummary,
  OrgAppItem,
  PipelineJob,
  ReleaseStageProgress,
  ReleaseWorkflowProgress,
  ReviewerItem,
  StageRunSummary,
} from "../shared/contracts";

const YUNXIAO_API_BASE = "https://openapi-rdc.aliyuncs.com";
const REQUEST_TIMEOUT_MS = 15_000;

export class YunxiaoApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asString(value: unknown): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed ? trimmed : null;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }
  return null;
}

function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

/** Unwrap Codeup's `{"htmlValue": "<article>...</article>"}` rich-text JSON into clean plain text. */
export function normalizeCommentContent(raw: unknown): string {
  const str = typeof raw === "string" ? raw.trim() : "";
  if (!str) return "";
  let html: string | null = null;
  if (str.startsWith("{") && str.includes("htmlValue")) {
    try {
      const parsed = JSON.parse(str) as Record<string, unknown>;
      if (typeof parsed.htmlValue === "string") {
        html = parsed.htmlValue;
      }
    } catch {
      // Keep raw string
    }
  }
  if (html === null) return str;
  const plain = decodeHtmlEntities(
    html
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|li|h[1-6]|pre|blockquote|tr)>/gi, "\n")
      .replace(/<li[^>]*>/gi, "• ")
      .replace(/<[^>]+>/g, ""),
  );
  return plain
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function durationBetweenIso(start: string | null, end: string | null): number | null {
  if (!start || !end) return null;
  const s = Date.parse(start);
  const e = Date.parse(end);
  if (!Number.isFinite(s) || !Number.isFinite(e) || e < s) return null;
  return Math.round((e - s) / 1000);
}

function mapReviewer(raw: unknown): ReviewerItem {
  const r = asRecord(raw);
  return {
    name: asString(r.name) ?? asString(r.username) ?? "未知评审人",
    userId: asString(r.userId) ?? asString(r.id),
    hasReviewed: Boolean(r.hasReviewed),
    hasCommented: Boolean(r.hasCommented),
    opinion: asString(r.reviewOpinionStatus),
    reviewTime: asString(r.reviewTime),
  };
}

export class YunxiaoClient {
  readonly #token: string;

  constructor(token: string) {
    this.#token = token;
  }

  async #request<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await fetch(`${YUNXIAO_API_BASE}${path}`, {
        method,
        headers: {
          "x-yunxiao-token": this.#token,
          "Content-Type": "application/json",
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
      const text = await response.text();
      if (!response.ok) {
        if (response.status === 401) {
          throw new YunxiaoApiError(401, "云效 PAT 鉴权失败（HTTP 401），请检查凭据是否有效或已过期。");
        }
        if (response.status === 403) {
          throw new YunxiaoApiError(403, "云效 PAT 权限不足（HTTP 403），请确认已授予 Codeup 与 AppStack 只读权限。");
        }
        if (response.status === 404) {
          throw new YunxiaoApiError(404, "目标仓库、合并请求或应用不存在（HTTP 404）。");
        }
        throw new YunxiaoApiError(response.status, `云效接口请求失败（HTTP ${response.status}）。`);
      }
      if (!text.trim()) {
        return {} as T;
      }
      return JSON.parse(text) as T;
    } catch (error) {
      if (error instanceof YunxiaoApiError) throw error;
      if (error instanceof Error && error.name === "AbortError") {
        throw new YunxiaoApiError(504, "云效接口请求超时，请稍后刷新。");
      }
      throw new YunxiaoApiError(0, "无法连接云效开放平台（openapi-rdc.aliyuncs.com），请检查网络。");
    } finally {
      clearTimeout(timer);
    }
  }

  async getCurrentUser(): Promise<{ id: string | null; name: string | null; lastOrganization: string | null }> {
    const raw = asRecord(await this.#request<unknown>("GET", "/oapi/v1/platform/user"));
    return {
      id: asString(raw.id),
      name: asString(raw.name) ?? asString(raw.username),
      lastOrganization: asString(raw.lastOrganization),
    };
  }

  async getRepository(
    orgId: string,
    repoIdentifier: string,
  ): Promise<{ id: string | null; defaultBranch: string | null; webUrl: string | null }> {
    const encoded = encodeURIComponent(repoIdentifier);
    const raw = asRecord(
      await this.#request<unknown>("GET", `/oapi/v1/codeup/organizations/${encodeURIComponent(orgId)}/repositories/${encoded}`),
    );
    return {
      id: asString(raw.id),
      defaultBranch: asString(raw.defaultBranch),
      webUrl: asString(raw.webUrl),
    };
  }

  async listChangeRequests(
    orgId: string,
    projectIdOrPath: string,
    state: MrStateFilter,
    currentBranch: string | null,
  ): Promise<MrSummary[]> {
    const params = new URLSearchParams({
      projectIds: projectIdOrPath,
      perPage: "30",
      orderBy: "updated_at",
      sort: "desc",
      ...(state !== "all" ? { state } : {}),
    });
    const rawList = await this.#request<unknown>(
      "GET",
      `/oapi/v1/codeup/organizations/${encodeURIComponent(orgId)}/changeRequests?${params.toString()}`,
    );
    const rows = Array.isArray(rawList) ? rawList : [];
    const mapped: MrSummary[] = rows
      .map((item) => {
        const m = asRecord(item);
        const localId = asNumber(m.localId);
        if (localId === null) return null;
        const author = asRecord(m.author);
        const reviewers = Array.isArray(m.reviewers) ? m.reviewers.map(mapReviewer) : [];
        const sourceBranch = asString(m.sourceBranch) ?? "";
        const targetBranch = asString(m.targetBranch) ?? "";
        const detailUrl =
          asString(m.detailUrl) ??
          (asString(m.webUrl) ? `${asString(m.webUrl)}/change/${localId}` : null);
        return {
          localId,
          title: asString(m.title) ?? `MR !${localId}`,
          state: asString(m.state) ?? asString(m.status) ?? "UNKNOWN",
          sourceBranch,
          targetBranch,
          authorName: asString(author.name) ?? asString(author.username) ?? "未知",
          hasConflict: Boolean(m.hasConflict),
          workInProgress: Boolean(m.workInProgress),
          totalCommentCount: asNumber(m.totalCommentCount) ?? 0,
          unresolvedCommentCount: asNumber(m.unResolvedCommentCount) ?? 0,
          createdAt: asString(m.createdAt),
          updatedAt: asString(m.updatedAt),
          detailUrl,
          isCurrentBranch: Boolean(currentBranch && sourceBranch === currentBranch),
          reviewers,
        };
      })
      .filter((x): x is MrSummary => x !== null);

    // Pin current branch MR(s) to the top while preserving recency order
    mapped.sort((a, b) => {
      if (a.isCurrentBranch !== b.isCurrentBranch) return a.isCurrentBranch ? -1 : 1;
      return (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "");
    });
    return mapped;
  }

  async getChangeRequestDetail(
    orgId: string,
    repoIdentifier: string,
    localId: number,
    includeResolved: boolean,
  ): Promise<MrDetail> {
    const encOrg = encodeURIComponent(orgId);
    const encRepo = encodeURIComponent(repoIdentifier);
    const base = `/oapi/v1/codeup/organizations/${encOrg}/repositories/${encRepo}/changeRequests/${localId}`;

    const commentQueries: Array<{ commentType: "GLOBAL_COMMENT" | "INLINE_COMMENT"; resolved: boolean }> = [
      { commentType: "INLINE_COMMENT", resolved: false },
      { commentType: "GLOBAL_COMMENT", resolved: false },
    ];
    if (includeResolved) {
      commentQueries.push(
        { commentType: "INLINE_COMMENT", resolved: true },
        { commentType: "GLOBAL_COMMENT", resolved: true },
      );
    }

    const [detailRaw, ...commentBuckets] = await Promise.all([
      this.#request<unknown>("GET", base),
      ...commentQueries.map((q) =>
        this.#request<unknown>("POST", `${base}/comments/list`, {
          commentType: q.commentType,
          state: "OPENED",
          resolved: q.resolved,
        }).catch(() => []),
      ),
    ]);

    const d = asRecord(detailRaw);
    const author = asRecord(d.author);
    const reviewers = Array.isArray(d.reviewers) ? d.reviewers.map(mapReviewer) : [];

    const byId = new Map<string, CrComment>();
    const allRaw: Record<string, unknown>[] = [];
    for (const bucket of commentBuckets) {
      if (!Array.isArray(bucket)) continue;
      for (const item of bucket) {
        const rec = asRecord(item);
        if (rec.is_deleted) continue;
        allRaw.push(rec);
      }
    }

    for (const raw of allRaw) {
      const id = asString(raw.comment_biz_id) ?? asString(raw.id) ?? `${Math.random()}`;
      if (byId.has(id)) continue;
      const loc = asRecord(raw.location);
      const cAuthor = asRecord(raw.author);
      const childrenRaw = Array.isArray(raw.child_comments_list) ? raw.child_comments_list : [];
      const replies = childrenRaw
        .map((child) => {
          const cr = asRecord(child);
          if (cr.is_deleted) return null;
          const ca = asRecord(cr.author);
          return {
            id: asString(cr.comment_biz_id) ?? asString(cr.id) ?? `${id}-reply`,
            authorName: asString(ca.name) ?? asString(ca.username) ?? "未知",
            commentTime: asString(cr.comment_time),
            content: normalizeCommentContent(cr.content),
          };
        })
        .filter((x): x is CrComment["replies"][number] => x !== null && x.content.length > 0);

      byId.set(id, {
        id,
        commentType: asString(raw.comment_type) ?? "GLOBAL_COMMENT",
        state: asString(raw.state),
        resolved: Boolean(raw.resolved),
        outdated: Boolean(raw.out_dated),
        filePath: asString(raw.filePath) ?? asString(loc.located_file_path),
        lineNumber: asNumber(raw.line_number) ?? asNumber(loc.located_line_number),
        authorName: asString(cAuthor.name) ?? asString(cAuthor.username) ?? "未知",
        commentTime: asString(raw.comment_time),
        content: normalizeCommentContent(raw.content),
        replies,
      });
    }

    const comments = [...byId.values()].sort((a, b) => {
      if (a.resolved !== b.resolved) return a.resolved ? 1 : -1;
      return (b.commentTime ?? "").localeCompare(a.commentTime ?? "");
    });

    const unresolvedCount = comments.filter((c) => !c.resolved).length;

    return {
      localId,
      title: asString(d.title) ?? `MR !${localId}`,
      description: normalizeCommentContent(d.description),
      state: asString(d.status) ?? asString(d.state) ?? "UNKNOWN",
      sourceBranch: asString(d.sourceBranch) ?? "",
      targetBranch: asString(d.targetBranch) ?? "",
      authorName: asString(author.name) ?? asString(author.username) ?? "未知",
      ahead: asNumber(d.ahead),
      behind: asNumber(d.behind),
      hasConflict: asString(d.conflictCheckStatus) === "HAS_CONFLICT" || Boolean(d.hasConflict),
      allRequirementsPass: typeof d.allRequirementsPass === "boolean" ? d.allRequirementsPass : null,
      detailUrl: asString(d.detailUrl),
      updatedAt: asString(d.updateTime) ?? asString(d.updatedAt),
      reviewers,
      comments,
      unresolvedCount,
      totalCount: comments.length,
    };
  }

  async listOrgApps(orgId: string): Promise<OrgAppItem[]> {
    const encOrg = encodeURIComponent(orgId);
    const out: OrgAppItem[] = [];
    let nextToken: string | null = null;
    for (let page = 0; page < 4; page++) {
      const params = new URLSearchParams({
        orderBy: "id",
        sort: "asc",
        pagination: "keyset",
        perPage: "50",
        ...(nextToken ? { nextToken } : {}),
      });
      const res = asRecord(
        await this.#request<unknown>("GET", `/oapi/v1/appstack/organizations/${encOrg}/apps:search?${params.toString()}`),
      );
      const data = Array.isArray(res.data) ? res.data : [];
      for (const item of data) {
        const r = asRecord(item);
        const name = asString(r.name);
        if (name) {
          out.push({ name, description: asString(r.description) });
        }
      }
      nextToken = asString(res.nextToken);
      if (!nextToken) break;
    }
    return out;
  }

  async #getPipelineRunDetail(
    orgId: string,
    pipelineId: string,
    runNumber: string,
  ): Promise<{ sourceBranch: string | null; jobs: PipelineJob[] }> {
    try {
      const raw = asRecord(
        await this.#request<unknown>(
          "GET",
          `/oapi/v1/flow/organizations/${encodeURIComponent(orgId)}/pipelines/${encodeURIComponent(pipelineId)}/runs/${encodeURIComponent(runNumber)}`,
        ),
      );
      let sourceBranch: string | null = null;
      const sources = Array.isArray(raw.sources) ? raw.sources : [];
      if (sources.length > 0) {
        const sData = asRecord(asRecord(sources[0]).data);
        sourceBranch = asString(sData.branch);
      }
      const jobs: PipelineJob[] = [];
      const stages = Array.isArray(raw.stages) ? raw.stages : [];
      for (const st of stages) {
        const stRec = asRecord(st);
        const info = asRecord(stRec.stageInfo);
        const stageName = asString(info.name) ?? asString(stRec.name) ?? "阶段";
        const stageJobs = Array.isArray(info.jobs) ? info.jobs : [];
        for (const j of stageJobs) {
          const jr = asRecord(j);
          const start = asNumber(jr.startTime);
          const end = asNumber(jr.endTime);
          jobs.push({
            name: asString(jr.name) ?? "任务",
            stageName,
            status: asString(jr.status) ?? "INIT",
            durationSeconds: start && end && end >= start ? Math.round((end - start) / 1000) : null,
          });
        }
      }
      return { sourceBranch, jobs };
    } catch {
      return { sourceBranch: null, jobs: [] };
    }
  }

  async getAppStackProgress(
    orgId: string,
    appName: string,
    description: string | null,
  ): Promise<AppStackAppProgress> {
    const encOrg = encodeURIComponent(orgId);
    const encApp = encodeURIComponent(appName);
    const appUrl = `https://devops.aliyun.com/appstack/app/${encApp}`;
    try {
      const [wfRaw, crRaw] = await Promise.all([
        this.#request<unknown>("GET", `/oapi/v1/appstack/organizations/${encOrg}/apps/${encApp}/releaseWorkflows`),
        this.#request<unknown>(
          "POST",
          `/oapi/v1/appstack/organizations/${encOrg}/apps/${encApp}/changeRequests:search`,
          { current: 1, pageSize: 10 },
        ).catch(() => ({ records: [] })),
      ]);

      const wfList = Array.isArray(wfRaw) ? wfRaw : [];
      let hasRunning = false;

      const workflows: ReleaseWorkflowProgress[] = await Promise.all(
        wfList.map(async (wfItem) => {
          const wf = asRecord(wfItem);
          const wfSn = asString(wf.sn) ?? "";
          const wfName = asString(wf.name) ?? "发布流程";
          const stagesRaw = Array.isArray(wf.releaseStages) ? wf.releaseStages : [];

          const stages: ReleaseStageProgress[] = await Promise.all(
            stagesRaw.map(async (stItem) => {
              const st = asRecord(stItem);
              const stSn = asString(st.sn) ?? "";
              const stName = asString(st.name) ?? "阶段";
              const pipelineId = asString(asRecord(st.pipeline).engineSn);
              const stageUrl = `https://devops.aliyun.com/appstack/app/${encApp}/workflow/${wfSn}/stage/${stSn}/current`;

              let latestRun: StageRunSummary | null = null;
              const recentRuns: ReleaseStageProgress["recentRuns"] = [];

              if (wfSn && stSn) {
                try {
                  const execRes = asRecord(
                    await this.#request<unknown>(
                      "GET",
                      `/oapi/v1/appstack/organizations/${encOrg}/apps/${encApp}/releaseWorkflows/${encodeURIComponent(wfSn)}/releaseStages/${encodeURIComponent(stSn)}/executions?perPage=5&sort=desc`,
                    ),
                  );
                  const execData = Array.isArray(execRes.data) ? execRes.data : [];
                  for (const row of execData) {
                    const r = asRecord(row);
                    const num = asString(r.number);
                    if (!num) continue;
                    const state = asString(r.state) ?? "UNKNOWN";
                    if (state === "RUNNING" || state === "WAITING" || state === "QUEUED") {
                      hasRunning = true;
                    }
                    recentRuns.push({
                      number: num,
                      state,
                      startTime: asString(r.startTime),
                    });
                  }
                  if (execData.length > 0) {
                    const top = asRecord(execData[0]);
                    const num = asString(top.number) ?? "";
                    const state = asString(top.state) ?? "UNKNOWN";
                    const startTime = asString(top.startTime);
                    const endTime = asString(top.endTime);
                    const detail =
                      pipelineId && num
                        ? await this.#getPipelineRunDetail(orgId, pipelineId, num)
                        : { sourceBranch: null, jobs: [] };
                    latestRun = {
                      number: num,
                      state,
                      triggerMode: asString(top.triggerMode),
                      startTime,
                      endTime,
                      durationSeconds: durationBetweenIso(startTime, endTime),
                      sourceBranch: detail.sourceBranch,
                      jobs: detail.jobs,
                    };
                  }
                } catch {
                  // Stage may have no executions yet
                }
              }

              return {
                sn: stSn,
                name: stName,
                pipelineId,
                url: stageUrl,
                latestRun,
                recentRuns,
              };
            }),
          );

          return {
            sn: wfSn,
            name: wfName,
            type: asString(wf.type),
            stages,
          };
        }),
      );

      const crRecords = Array.isArray(asRecord(crRaw).records) ? (asRecord(crRaw).records as unknown[]) : [];
      const changeRequests: AppStackCrItem[] = crRecords
        .map((item): AppStackCrItem | null => {
          const r = asRecord(item);
          const sn = asString(r.sn) ?? asString(r.id);
          if (!sn) return null;
          const owner = asRecord(r.owner);
          return {
            sn,
            name: asString(r.name) ?? sn,
            state: asString(r.state) ?? "UNKNOWN",
            ownerName: asString(owner.name) ?? asString(r.ownerName) ?? asString(r.creatorName),
            branchName: asString(r.branchName),
            updatedAt: asString(r.gmtModified) ?? asString(r.updatedAt) ?? asString(r.gmtCreate),
            url: `https://devops.aliyun.com/appstack/app/${encApp}/changeRequests/${encodeURIComponent(sn)}`,
          };
        })
        .filter((x): x is AppStackCrItem => x !== null);

      return {
        appName,
        description,
        url: appUrl,
        workflows,
        changeRequests,
        hasRunning,
        error: null,
      };
    } catch (error) {
      return {
        appName,
        description,
        url: appUrl,
        workflows: [],
        changeRequests: [],
        hasRunning: false,
        error: error instanceof Error ? error.message : "读取 AppStack 应用进展失败。",
      };
    }
  }
}
