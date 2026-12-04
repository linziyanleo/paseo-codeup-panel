import type { PluginTheme } from "@getpaseo/plugin";
import type { AuthStatus, CrComment, MrDetail, ReviewerItem } from "../shared/contracts";

export type BadgeTone = "muted" | "accent" | "success" | "warning" | "danger";

export interface ToneBadge {
  label: string;
  tone: BadgeTone;
}

export function toneColor(theme: PluginTheme, tone: BadgeTone): string {
  switch (tone) {
    case "accent":
      return theme.colors.accent;
    case "success":
      return theme.colors.statusSuccess;
    case "warning":
      return theme.colors.statusWarning;
    case "danger":
      return theme.colors.statusDanger;
    default:
      return theme.colors.foregroundMuted;
  }
}

export function formatRelativeTime(iso: string | null): string {
  if (!iso) return "";
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  const diffSec = Math.floor((Date.now() - ms) / 1000);
  if (diffSec < 0) return "刚刚";
  if (diffSec < 60) return "刚刚";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} 分钟前`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} 小时前`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 14) return `${diffDay} 天前`;
  const d = new Date(ms);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${mm}-${dd}`;
}

export function formatClockTime(iso: string | null): string {
  if (!iso) return "";
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  const d = new Date(ms);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

export function formatDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return "";
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  const remSec = seconds % 60;
  if (mins < 60) return remSec > 0 ? `${mins}m ${remSec}s` : `${mins}m`;
  const hours = Math.floor(mins / 60);
  const remMin = mins % 60;
  return remMin > 0 ? `${hours}h ${remMin}m` : `${hours}h`;
}

export function mrStateBadge(state: string): ToneBadge {
  const key = state.toUpperCase();
  switch (key) {
    case "UNDER_REVIEW":
      return { label: "评审中", tone: "accent" };
    case "UNDER_DEV":
      return { label: "开发中", tone: "warning" };
    case "TO_BE_MERGED":
      return { label: "待合并", tone: "success" };
    case "REOPENED":
      return { label: "重开", tone: "accent" };
    case "MERGED":
      return { label: "已合并", tone: "success" };
    case "CLOSED":
      return { label: "已关闭", tone: "muted" };
    default:
      return { label: state || "未知", tone: "muted" };
  }
}

export function reviewerOpinionBadge(reviewer: ReviewerItem): ToneBadge {
  const opinion = (reviewer.opinion ?? "").toUpperCase();
  if (opinion === "PASS" || opinion === "APPROVED") {
    return { label: "通过", tone: "success" };
  }
  if (opinion === "NOT_PASS" || opinion === "REJECTED") {
    return { label: "打回", tone: "danger" };
  }
  if (reviewer.hasCommented) {
    return { label: "已评论", tone: "warning" };
  }
  if (reviewer.hasReviewed) {
    return { label: "已阅", tone: "muted" };
  }
  return { label: "待评审", tone: "muted" };
}

export function isRunActive(state: string): boolean {
  const key = state.toUpperCase();
  return (
    key === "RUNNING" ||
    key === "IN_PROGRESS" ||
    key === "EXECUTING" ||
    key === "WAITING" ||
    key === "PENDING" ||
    key === "QUEUED" ||
    key === "INIT"
  );
}

export function runStateBadge(state: string): ToneBadge {
  const key = state.toUpperCase();
  switch (key) {
    case "RUNNING":
    case "IN_PROGRESS":
    case "EXECUTING":
      return { label: "运行中", tone: "accent" };
    case "WAITING":
    case "PENDING":
    case "QUEUED":
    case "INIT":
      return { label: "等待中", tone: "warning" };
    case "SUCCESS":
    case "SUCCEEDED":
    case "PASSED":
    case "FINISH":
    case "FINISHED":
      return { label: "成功", tone: "success" };
    case "FAIL":
    case "FAILED":
    case "ERROR":
      return { label: "失败", tone: "danger" };
    case "CANCELED":
    case "CANCELLED":
    case "STOPPED":
    case "ABORTED":
      return { label: "已取消", tone: "muted" };
    default:
      return { label: state || "未知", tone: "muted" };
  }
}

export function authSourceLabel(source: AuthStatus["source"]): string {
  switch (source) {
    case "settings":
      return "插件设置";
    case "env":
      return "环境变量";
    case "env_file":
      return "~/.config/yunxiao/env.zsh";
    default:
      return "未配置";
  }
}

export function formatSingleCommentForAgent(detail: MrDetail, comment: CrComment): string {
  const loc = comment.filePath
    ? `${comment.filePath}${comment.lineNumber ? `:${comment.lineNumber}` : ""}`
    : "全局评论";
  const lines = [
    `请处理 Codeup MR !${detail.localId}（${detail.title}）的以下 CR 意见：`,
    `位置：${loc}`,
    `评审人：${comment.authorName}`,
    `内容：${comment.content}`,
  ];
  for (const reply of comment.replies) {
    lines.push(`回复（${reply.authorName}）：${reply.content}`);
  }
  return lines.join("\n");
}

export function buildCrSummaryForAgent(detail: MrDetail, onlyUnresolved: boolean): string {
  const list = onlyUnresolved
    ? detail.comments.filter((c) => !c.resolved)
    : detail.comments;
  const header = [
    `请查看并处理 Codeup MR !${detail.localId}（${detail.title}，${detail.sourceBranch} -> ${detail.targetBranch}）的 CR 意见：`,
  ];
  if (detail.detailUrl) {
    header.push(`链接：${detail.detailUrl}`);
  }
  if (list.length === 0) {
    header.push("当前筛选下暂无评论。");
    return header.join("\n");
  }
  const items = list.map((c, idx) => {
    const loc = c.filePath
      ? `${c.filePath}${c.lineNumber ? `:${c.lineNumber}` : ""}`
      : "全局评论";
    const statusTag = c.resolved ? "[已解决]" : "[未解决]";
    const block = [`${idx + 1}. ${statusTag} ${loc} (${c.authorName})`, c.content];
    for (const r of c.replies) {
      block.push(`   - ${r.authorName}: ${r.content}`);
    }
    return block.join("\n");
  });
  return `${header.join("\n")}\n\n${items.join("\n\n")}`;
}
