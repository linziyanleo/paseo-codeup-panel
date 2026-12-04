import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const mrStateFilterSchema = z.enum(["opened", "merged", "closed", "all"]);
export type MrStateFilter = z.output<typeof mrStateFilterSchema>;

export const authStatusSchema = z.object({
  configured: z.boolean(),
  source: z.enum(["settings", "env", "env_file", "none"]),
  organizationId: z.string().nullable(),
  userName: z.string().nullable(),
  userId: z.string().nullable(),
  error: z.string().nullable(),
});
export type AuthStatus = z.output<typeof authStatusSchema>;

export const repoContextSchema = z.object({
  isCodeupRepo: z.boolean(),
  remoteName: z.string().nullable(),
  remoteUrl: z.string().nullable(),
  organizationId: z.string().nullable(),
  repoPath: z.string().nullable(),
  repoId: z.string().nullable(),
  repoName: z.string().nullable(),
  webUrl: z.string().nullable(),
  currentBranch: z.string().nullable(),
  defaultBranch: z.string().nullable(),
  linkedAppName: z.string().nullable(),
});
export type RepoContext = z.output<typeof repoContextSchema>;

export const reviewerSchema = z.object({
  name: z.string(),
  userId: z.string().nullable(),
  hasReviewed: z.boolean(),
  hasCommented: z.boolean(),
  opinion: z.string().nullable(),
  reviewTime: z.string().nullable(),
});
export type ReviewerItem = z.output<typeof reviewerSchema>;

export const mrSummarySchema = z.object({
  localId: z.number(),
  title: z.string(),
  state: z.string(),
  sourceBranch: z.string(),
  targetBranch: z.string(),
  authorName: z.string(),
  hasConflict: z.boolean(),
  workInProgress: z.boolean(),
  totalCommentCount: z.number(),
  unresolvedCommentCount: z.number(),
  createdAt: z.string().nullable(),
  updatedAt: z.string().nullable(),
  detailUrl: z.string().nullable(),
  isCurrentBranch: z.boolean(),
  reviewers: z.array(reviewerSchema),
});
export type MrSummary = z.output<typeof mrSummarySchema>;

export const crCommentSchema = z.object({
  id: z.string(),
  commentType: z.string(),
  state: z.string().nullable(),
  resolved: z.boolean(),
  outdated: z.boolean(),
  filePath: z.string().nullable(),
  lineNumber: z.number().nullable(),
  authorName: z.string(),
  commentTime: z.string().nullable(),
  content: z.string(),
  replies: z.array(
    z.object({
      id: z.string(),
      authorName: z.string(),
      commentTime: z.string().nullable(),
      content: z.string(),
    }),
  ),
});
export type CrComment = z.output<typeof crCommentSchema>;

export const mrDetailSchema = z.object({
  localId: z.number(),
  title: z.string(),
  description: z.string(),
  state: z.string(),
  sourceBranch: z.string(),
  targetBranch: z.string(),
  authorName: z.string(),
  ahead: z.number().nullable(),
  behind: z.number().nullable(),
  hasConflict: z.boolean(),
  allRequirementsPass: z.boolean().nullable(),
  detailUrl: z.string().nullable(),
  updatedAt: z.string().nullable(),
  reviewers: z.array(reviewerSchema),
  comments: z.array(crCommentSchema),
  unresolvedCount: z.number(),
  totalCount: z.number(),
});
export type MrDetail = z.output<typeof mrDetailSchema>;

export const pipelineJobSchema = z.object({
  name: z.string(),
  stageName: z.string(),
  status: z.string(),
  durationSeconds: z.number().nullable(),
});
export type PipelineJob = z.output<typeof pipelineJobSchema>;

export const stageRunSummarySchema = z.object({
  number: z.string(),
  state: z.string(),
  triggerMode: z.string().nullable(),
  startTime: z.string().nullable(),
  endTime: z.string().nullable(),
  durationSeconds: z.number().nullable(),
  sourceBranch: z.string().nullable(),
  jobs: z.array(pipelineJobSchema),
});
export type StageRunSummary = z.output<typeof stageRunSummarySchema>;

export const releaseStageProgressSchema = z.object({
  sn: z.string(),
  name: z.string(),
  pipelineId: z.string().nullable(),
  url: z.string(),
  latestRun: stageRunSummarySchema.nullable(),
  recentRuns: z.array(
    z.object({
      number: z.string(),
      state: z.string(),
      startTime: z.string().nullable(),
    }),
  ),
});
export type ReleaseStageProgress = z.output<typeof releaseStageProgressSchema>;

export const releaseWorkflowProgressSchema = z.object({
  sn: z.string(),
  name: z.string(),
  type: z.string().nullable(),
  stages: z.array(releaseStageProgressSchema),
});
export type ReleaseWorkflowProgress = z.output<typeof releaseWorkflowProgressSchema>;

export const appstackCrSchema = z.object({
  sn: z.string(),
  name: z.string(),
  state: z.string(),
  ownerName: z.string().nullable(),
  branchName: z.string().nullable(),
  updatedAt: z.string().nullable(),
  url: z.string().nullable(),
});
export type AppStackCrItem = z.output<typeof appstackCrSchema>;

export const appstackAppProgressSchema = z.object({
  appName: z.string(),
  description: z.string().nullable(),
  url: z.string(),
  workflows: z.array(releaseWorkflowProgressSchema),
  changeRequests: z.array(appstackCrSchema),
  hasRunning: z.boolean(),
  error: z.string().nullable(),
});
export type AppStackAppProgress = z.output<typeof appstackAppProgressSchema>;

export const orgAppItemSchema = z.object({
  name: z.string(),
  description: z.string().nullable(),
});
export type OrgAppItem = z.output<typeof orgAppItemSchema>;

export const authStatusRpc = defineRpc({
  name: "codeup.auth_status",
  input: z.object({}),
  output: authStatusSchema,
});

export const workspaceMrsRpc = defineRpc({
  name: "codeup.workspace_mrs",
  input: z.object({
    cwd: z.string().min(1),
    state: mrStateFilterSchema.default("opened"),
  }),
  output: z.object({
    auth: authStatusSchema,
    repo: repoContextSchema,
    mrs: z.array(mrSummarySchema),
    fetchedAt: z.string(),
    error: z.string().nullable(),
  }),
});

export const mrDetailRpc = defineRpc({
  name: "codeup.mr_detail",
  input: z.object({
    organizationId: z.string().min(1),
    repoIdentifier: z.string().min(1),
    localId: z.number().int().positive(),
    includeResolved: z.boolean().default(true),
  }),
  output: z.object({
    detail: mrDetailSchema.nullable(),
    fetchedAt: z.string(),
    error: z.string().nullable(),
  }),
});

export const appstackOverviewRpc = defineRpc({
  name: "codeup.appstack_overview",
  input: z.object({
    cwd: z.string().optional(),
    watchedAppsOverride: z.array(z.string()).optional(),
  }),
  output: z.object({
    auth: authStatusSchema,
    linkedAppName: z.string().nullable(),
    watchedApps: z.array(z.string()),
    usingAutoDefault: z.boolean(),
    orgApps: z.array(orgAppItemSchema),
    apps: z.array(appstackAppProgressSchema),
    hasAnyRunning: z.boolean(),
    fetchedAt: z.string(),
    error: z.string().nullable(),
  }),
});
