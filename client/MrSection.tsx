import type { PluginTheme } from "@getpaseo/plugin";
import { openExternalUrl, useComposers, useRpc } from "@getpaseo/plugin/client";
import { Icon, Loading, copyText, useToast } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import {
  mrDetailRpc,
  type CrComment,
  type MrDetail,
  type MrStateFilter,
  type MrSummary,
  type RepoContext,
} from "../shared/contracts";
import {
  buildCrSummaryForAgent,
  formatRelativeTime,
  formatSingleCommentForAgent,
  mrStateBadge,
  reviewerOpinionBadge,
  toneColor,
  type BadgeTone,
} from "./format";

const STATE_OPTIONS: readonly { value: MrStateFilter; label: string }[] = [
  { value: "opened", label: "开启中" },
  { value: "merged", label: "已合并" },
  { value: "closed", label: "已关闭" },
  { value: "all", label: "全部" },
];

function Pill({
  theme,
  label,
  tone = "muted",
}: {
  theme: PluginTheme;
  label: string;
  tone?: BadgeTone;
}) {
  const color = toneColor(theme, tone);
  return (
    <View
      style={{
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
        borderWidth: 1,
        borderColor: tone === "muted" ? theme.colors.border : color,
        backgroundColor: theme.colors.surface2,
      }}
    >
      <Text style={{ color, fontSize: 11, fontWeight: "500" }}>{label}</Text>
    </View>
  );
}

function summarizeReviewers(mr: MrSummary): { pass: number; reject: number; total: number } {
  let pass = 0;
  let reject = 0;
  for (const r of mr.reviewers) {
    const op = (r.opinion ?? "").toUpperCase();
    if (op === "PASS" || op === "APPROVED") pass += 1;
    else if (op === "NOT_PASS" || op === "REJECTED") reject += 1;
  }
  return { pass, reject, total: mr.reviewers.length };
}

function MrDetailView({
  theme,
  compact,
  organizationId,
  repoIdentifier,
  localId,
  onBack,
}: {
  theme: PluginTheme;
  compact: boolean;
  organizationId: string;
  repoIdentifier: string;
  localId: number;
  onBack: () => void;
}) {
  const readDetail = useRpc(mrDetailRpc);
  const toast = useToast();
  const focusedComposers = useComposers({ focused: true });
  const [onlyUnresolved, setOnlyUnresolved] = useState(true);

  const detailQuery = useQuery({
    queryKey: ["codeup", "mrDetail", organizationId, repoIdentifier, localId],
    queryFn: () =>
      readDetail({
        organizationId,
        repoIdentifier,
        localId,
        includeResolved: true,
      }),
    staleTime: 15_000,
    retry: false,
  });

  const detail = detailQuery.data?.detail ?? null;
  const errorText =
    detailQuery.data?.error ??
    (detailQuery.error instanceof Error ? detailQuery.error.message : null);

  async function sendToComposerOrCopy(text: string, label: string) {
    const composer = focusedComposers[0];
    if (composer) {
      try {
        composer.insertText(text);
        await composer.focus();
        toast.show(`已插入${label}到当前对话框`, { variant: "success" });
        return;
      } catch {
        // Fall back to clipboard when composer cannot take focus
      }
    }
    try {
      await copyText(text);
      toast.show(`已复制${label}到剪贴板`, { variant: "info" });
    } catch {
      toast.error("写入剪贴板失败");
    }
  }

  async function copyOnly(text: string, label: string) {
    try {
      await copyText(text);
      toast.show(`已复制${label}`, { variant: "success" });
    } catch {
      toast.error("复制失败");
    }
  }

  async function handleOpenUrl(url: string) {
    try {
      await openExternalUrl(url);
    } catch {
      toast.error("打开浏览器失败");
    }
  }

  const visibleComments: CrComment[] = detail
    ? onlyUnresolved
      ? detail.comments.filter((c) => !c.resolved)
      : detail.comments
    : [];

  return (
    <View style={{ gap: 10 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="返回 MR 列表"
          onPress={onBack}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 5,
            paddingHorizontal: 8,
            paddingVertical: 5,
            borderRadius: 6,
            backgroundColor: theme.colors.surface1,
            borderWidth: 1,
            borderColor: theme.colors.border,
          }}
        >
          <Icon name="ArrowLeft" size={14} color={theme.colors.foreground} />
          <Text style={{ color: theme.colors.foreground, fontSize: 12, fontWeight: "500" }}>
            !{localId}
          </Text>
        </Pressable>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="刷新 MR 详情"
            onPress={() => void detailQuery.refetch()}
            style={{
              padding: 6,
              borderRadius: 6,
              backgroundColor: theme.colors.surface1,
              borderWidth: 1,
              borderColor: theme.colors.border,
            }}
          >
            <Icon name="RefreshCw" size={13} color={theme.colors.foregroundMuted} />
          </Pressable>
          {detail?.detailUrl ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="在浏览器打开 Codeup MR"
              onPress={() => void handleOpenUrl(detail.detailUrl!)}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 4,
                paddingHorizontal: 8,
                paddingVertical: 5,
                borderRadius: 6,
                backgroundColor: theme.colors.surface1,
                borderWidth: 1,
                borderColor: theme.colors.border,
              }}
            >
              <Icon name="ExternalLink" size={13} color={theme.colors.foreground} />
              <Text style={{ color: theme.colors.foreground, fontSize: 12 }}>Codeup</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {detailQuery.isLoading ? (
        <View style={{ height: 140 }}>
          <Loading />
        </View>
      ) : null}

      {errorText ? (
        <View
          style={{
            padding: 10,
            borderRadius: 8,
            backgroundColor: theme.colors.surface1,
            borderWidth: 1,
            borderColor: theme.colors.statusDanger,
          }}
        >
          <Text style={{ color: theme.colors.statusDanger, fontSize: 12 }}>{errorText}</Text>
        </View>
      ) : null}

      {detail ? (
        <>
          <View
            style={{
              padding: compact ? 10 : 12,
              borderRadius: 8,
              backgroundColor: theme.colors.surface1,
              borderWidth: 1,
              borderColor: theme.colors.border,
              gap: 8,
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 6 }}>
              <Text
                style={{
                  flex: 1,
                  color: theme.colors.foreground,
                  fontSize: 13,
                  fontWeight: "600",
                  lineHeight: 18,
                }}
              >
                {detail.title}
              </Text>
              <Pill theme={theme} {...mrStateBadge(detail.state)} />
            </View>

            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 4,
                  paddingHorizontal: 6,
                  paddingVertical: 2,
                  borderRadius: 4,
                  backgroundColor: theme.colors.surface2,
                }}
              >
                <Icon name="GitBranch" size={11} color={theme.colors.foregroundMuted} />
                <Text style={{ color: theme.colors.foreground, fontSize: 11 }} numberOfLines={1}>
                  {detail.sourceBranch} → {detail.targetBranch}
                </Text>
              </View>
              {detail.ahead !== null || detail.behind !== null ? (
                <Pill
                  theme={theme}
                  label={`+${detail.ahead ?? 0} / -${detail.behind ?? 0}`}
                  tone="muted"
                />
              ) : null}
              {detail.hasConflict ? <Pill theme={theme} label="存在冲突" tone="danger" /> : null}
              {detail.allRequirementsPass === true ? (
                <Pill theme={theme} label="卡点通过" tone="success" />
              ) : detail.allRequirementsPass === false ? (
                <Pill theme={theme} label="卡点未过" tone="warning" />
              ) : null}
            </View>

            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>
                {detail.authorName}
              </Text>
              {detail.updatedAt ? (
                <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>
                  更新于 {formatRelativeTime(detail.updatedAt)}
                </Text>
              ) : null}
            </View>

            {detail.description ? (
              <Text
                style={{
                  color: theme.colors.foregroundMuted,
                  fontSize: 12,
                  lineHeight: 17,
                  paddingTop: 4,
                  borderTopWidth: 1,
                  borderTopColor: theme.colors.border,
                }}
                numberOfLines={6}
              >
                {detail.description}
              </Text>
            ) : null}
          </View>

          <View
            style={{
              padding: compact ? 10 : 12,
              borderRadius: 8,
              backgroundColor: theme.colors.surface1,
              borderWidth: 1,
              borderColor: theme.colors.border,
              gap: 8,
            }}
          >
            <Text style={{ color: theme.colors.foreground, fontSize: 12, fontWeight: "600" }}>
              评审人 ({detail.reviewers.length})
            </Text>
            {detail.reviewers.length === 0 ? (
              <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>未指定评审人</Text>
            ) : (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {detail.reviewers.map((r, idx) => {
                  const badge = reviewerOpinionBadge(r);
                  const dotColor = toneColor(theme, badge.tone);
                  return (
                    <View
                      key={`${r.userId ?? r.name}-${idx}`}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 5,
                        paddingHorizontal: 8,
                        paddingVertical: 4,
                        borderRadius: 6,
                        backgroundColor: theme.colors.surface2,
                        borderWidth: 1,
                        borderColor: theme.colors.border,
                      }}
                    >
                      <View
                        style={{
                          width: 6,
                          height: 6,
                          borderRadius: 3,
                          backgroundColor: dotColor,
                        }}
                      />
                      <Text style={{ color: theme.colors.foreground, fontSize: 12 }}>{r.name}</Text>
                      <Text style={{ color: dotColor, fontSize: 11 }}>{badge.label}</Text>
                    </View>
                  );
                })}
              </View>
            )}
          </View>

          <View style={{ gap: 8 }}>
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 6,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setOnlyUnresolved(true)}
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 4,
                    borderRadius: 6,
                    backgroundColor: onlyUnresolved ? theme.colors.accent : theme.colors.surface1,
                    borderWidth: 1,
                    borderColor: onlyUnresolved ? theme.colors.accent : theme.colors.border,
                  }}
                >
                  <Text
                    style={{
                      color: onlyUnresolved
                        ? theme.colors.accentForeground
                        : theme.colors.foregroundMuted,
                      fontSize: 11,
                      fontWeight: "500",
                    }}
                  >
                    未解决 ({detail.unresolvedCount})
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setOnlyUnresolved(false)}
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 4,
                    borderRadius: 6,
                    backgroundColor: !onlyUnresolved ? theme.colors.accent : theme.colors.surface1,
                    borderWidth: 1,
                    borderColor: !onlyUnresolved ? theme.colors.accent : theme.colors.border,
                  }}
                >
                  <Text
                    style={{
                      color: !onlyUnresolved
                        ? theme.colors.accentForeground
                        : theme.colors.foregroundMuted,
                      fontSize: 11,
                      fontWeight: "500",
                    }}
                  >
                    全部 ({detail.totalCount})
                  </Text>
                </Pressable>
              </View>

              {visibleComments.length > 0 ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="把 CR 意见插入对话"
                    onPress={() =>
                      void sendToComposerOrCopy(
                        buildCrSummaryForAgent(detail, onlyUnresolved),
                        "CR 意见",
                      )
                    }
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 4,
                      paddingHorizontal: 8,
                      paddingVertical: 4,
                      borderRadius: 6,
                      backgroundColor: theme.colors.surface1,
                      borderWidth: 1,
                      borderColor: theme.colors.border,
                    }}
                  >
                    <Icon name="MessageSquarePlus" size={12} color={theme.colors.accent} />
                    <Text style={{ color: theme.colors.foreground, fontSize: 11 }}>插入对话</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="复制 CR 意见"
                    onPress={() =>
                      void copyOnly(buildCrSummaryForAgent(detail, onlyUnresolved), "CR 意见")
                    }
                    style={{
                      padding: 5,
                      borderRadius: 6,
                      backgroundColor: theme.colors.surface1,
                      borderWidth: 1,
                      borderColor: theme.colors.border,
                    }}
                  >
                    <Icon name="Copy" size={12} color={theme.colors.foregroundMuted} />
                  </Pressable>
                </View>
              ) : null}
            </View>

            {visibleComments.length === 0 ? (
              <View
                style={{
                  padding: 14,
                  borderRadius: 8,
                  backgroundColor: theme.colors.surface1,
                  borderWidth: 1,
                  borderColor: theme.colors.border,
                  alignItems: "center",
                }}
              >
                <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>
                  {onlyUnresolved ? "当前无未解决的 CR 评论" : "暂无 CR 评论"}
                </Text>
              </View>
            ) : (
              visibleComments.map((comment) => (
                <CommentCard
                  key={comment.id}
                  theme={theme}
                  detail={detail}
                  comment={comment}
                  onInsert={(text) => void sendToComposerOrCopy(text, "评论")}
                  onCopy={(text) => void copyOnly(text, "评论")}
                />
              ))
            )}
          </View>
        </>
      ) : null}
    </View>
  );
}

function CommentCard({
  theme,
  detail,
  comment,
  onInsert,
  onCopy,
}: {
  theme: PluginTheme;
  detail: MrDetail;
  comment: CrComment;
  onInsert: (text: string) => void;
  onCopy: (text: string) => void;
}) {
  const isInline = comment.commentType === "INLINE_COMMENT" || Boolean(comment.filePath);
  const locationText = comment.filePath
    ? `${comment.filePath}${comment.lineNumber ? `:${comment.lineNumber}` : ""}`
    : "全局评论";

  return (
    <View
      style={{
        padding: 10,
        borderRadius: 8,
        backgroundColor: theme.colors.surface1,
        borderWidth: 1,
        borderColor: comment.resolved ? theme.colors.border : theme.colors.statusWarning,
        gap: 6,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 6,
        }}
      >
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 5 }}>
          <Icon
            name={isInline ? "FileCode2" : "MessageSquare"}
            size={12}
            color={theme.colors.foregroundMuted}
          />
          <Text
            style={{
              flex: 1,
              color: theme.colors.foreground,
              fontSize: 11,
              fontWeight: "500",
            }}
            numberOfLines={1}
          >
            {locationText}
          </Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          {comment.outdated ? <Pill theme={theme} label="过时" tone="muted" /> : null}
          <Pill
            theme={theme}
            label={comment.resolved ? "已解决" : "未解决"}
            tone={comment.resolved ? "success" : "warning"}
          />
        </View>
      </View>

      <Text style={{ color: theme.colors.foreground, fontSize: 12, lineHeight: 18 }}>
        {comment.content || "(空评论)"}
      </Text>

      {comment.replies.length > 0 ? (
        <View
          style={{
            marginTop: 2,
            paddingLeft: 8,
            borderLeftWidth: 2,
            borderLeftColor: theme.colors.border,
            gap: 6,
          }}
        >
          {comment.replies.map((reply) => (
            <View key={reply.id} style={{ gap: 2 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Text style={{ color: theme.colors.foreground, fontSize: 11, fontWeight: "500" }}>
                  {reply.authorName}
                </Text>
                {reply.commentTime ? (
                  <Text style={{ color: theme.colors.foregroundMuted, fontSize: 10 }}>
                    {formatRelativeTime(reply.commentTime)}
                  </Text>
                ) : null}
              </View>
              <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12, lineHeight: 17 }}>
                {reply.content}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingTop: 4,
          borderTopWidth: 1,
          borderTopColor: theme.colors.border,
        }}
      >
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>
          {comment.authorName}
          {comment.commentTime ? ` · ${formatRelativeTime(comment.commentTime)}` : ""}
        </Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="插入此条评论到对话"
            onPress={() => onInsert(formatSingleCommentForAgent(detail, comment))}
            style={{ paddingHorizontal: 6, paddingVertical: 2 }}
          >
            <Text style={{ color: theme.colors.accent, fontSize: 11 }}>插入对话</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="复制此条评论"
            onPress={() => onCopy(formatSingleCommentForAgent(detail, comment))}
            style={{ paddingHorizontal: 4, paddingVertical: 2 }}
          >
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>复制</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

export function MrSection({
  theme,
  compact,
  repo,
  mrs,
  stateFilter,
  onChangeStateFilter,
  isLoading,
  error,
  onSwitchToAppStack,
}: {
  theme: PluginTheme;
  compact: boolean;
  repo: RepoContext | null;
  mrs: MrSummary[];
  stateFilter: MrStateFilter;
  onChangeStateFilter: (next: MrStateFilter) => void;
  isLoading: boolean;
  error: string | null;
  onSwitchToAppStack: () => void;
}) {
  const [selectedLocalId, setSelectedLocalId] = useState<number | null>(null);
  const toast = useToast();

  const repoIdentifier = repo?.repoId ?? repo?.repoPath ?? null;
  const organizationId = repo?.organizationId ?? null;

  if (selectedLocalId !== null && organizationId && repoIdentifier) {
    return (
      <MrDetailView
        theme={theme}
        compact={compact}
        organizationId={organizationId}
        repoIdentifier={repoIdentifier}
        localId={selectedLocalId}
        onBack={() => setSelectedLocalId(null)}
      />
    );
  }

  if (repo && !repo.isCodeupRepo) {
    return (
      <View
        style={{
          padding: 14,
          borderRadius: 8,
          backgroundColor: theme.colors.surface1,
          borderWidth: 1,
          borderColor: theme.colors.border,
          gap: 10,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Icon name="GitBranch" size={15} color={theme.colors.foregroundMuted} />
          <Text style={{ color: theme.colors.foreground, fontSize: 13, fontWeight: "600" }}>
            当前工作区未绑定 Codeup 远端
          </Text>
        </View>
        {repo.remoteUrl ? (
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }} numberOfLines={2}>
            远端：{repo.remoteUrl}
          </Text>
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={onSwitchToAppStack}
          style={{
            alignSelf: "flex-start",
            flexDirection: "row",
            alignItems: "center",
            gap: 5,
            paddingHorizontal: 10,
            paddingVertical: 6,
            borderRadius: 6,
            backgroundColor: theme.colors.surface2,
            borderWidth: 1,
            borderColor: theme.colors.border,
          }}
        >
          <Icon name="Rocket" size={13} color={theme.colors.accent} />
          <Text style={{ color: theme.colors.foreground, fontSize: 12 }}>查看 AppStack 进展</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
        {STATE_OPTIONS.map((opt) => {
          const active = opt.value === stateFilter;
          return (
            <Pressable
              key={opt.value}
              accessibilityRole="button"
              onPress={() => onChangeStateFilter(opt.value)}
              style={{
                paddingHorizontal: 9,
                paddingVertical: 4,
                borderRadius: 6,
                backgroundColor: active ? theme.colors.accent : theme.colors.surface1,
                borderWidth: 1,
                borderColor: active ? theme.colors.accent : theme.colors.border,
              }}
            >
              <Text
                style={{
                  color: active ? theme.colors.accentForeground : theme.colors.foregroundMuted,
                  fontSize: 12,
                  fontWeight: active ? "600" : "400",
                }}
              >
                {opt.label}
              </Text>
            </Pressable>
          );
        })}

        {repo?.webUrl ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="在浏览器打开 Codeup 仓库"
            onPress={() =>
              void openExternalUrl(repo.webUrl!).catch(() => toast.error("打开浏览器失败"))
            }
            style={{
              marginLeft: "auto",
              padding: 5,
              borderRadius: 6,
              backgroundColor: theme.colors.surface1,
              borderWidth: 1,
              borderColor: theme.colors.border,
            }}
          >
            <Icon name="ExternalLink" size={13} color={theme.colors.foregroundMuted} />
          </Pressable>
        ) : null}
      </View>

      {error ? (
        <View
          style={{
            padding: 10,
            borderRadius: 8,
            backgroundColor: theme.colors.surface1,
            borderWidth: 1,
            borderColor: theme.colors.statusDanger,
          }}
        >
          <Text style={{ color: theme.colors.statusDanger, fontSize: 12 }}>{error}</Text>
        </View>
      ) : null}

      {isLoading && mrs.length === 0 ? (
        <View style={{ height: 140 }}>
          <Loading />
        </View>
      ) : mrs.length === 0 && !error ? (
        <View
          style={{
            padding: 16,
            borderRadius: 8,
            backgroundColor: theme.colors.surface1,
            borderWidth: 1,
            borderColor: theme.colors.border,
            alignItems: "center",
          }}
        >
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>
            当前状态下没有合并请求
          </Text>
        </View>
      ) : (
        mrs.map((mr) => {
          const stateBadge = mrStateBadge(mr.state);
          const rev = summarizeReviewers(mr);
          return (
            <Pressable
              key={mr.localId}
              accessibilityRole="button"
              accessibilityLabel={`查看 MR !${mr.localId} ${mr.title}`}
              onPress={() => setSelectedLocalId(mr.localId)}
              style={{
                padding: compact ? 10 : 11,
                borderRadius: 8,
                backgroundColor: theme.colors.surface1,
                borderWidth: 1,
                borderColor: mr.isCurrentBranch ? theme.colors.accent : theme.colors.border,
                borderLeftWidth: mr.isCurrentBranch ? 3 : 1,
                gap: 6,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 6 }}>
                <Text
                  style={{
                    color: theme.colors.foregroundMuted,
                    fontSize: 12,
                    fontWeight: "600",
                  }}
                >
                  !{mr.localId}
                </Text>
                <Text
                  style={{
                    flex: 1,
                    color: theme.colors.foreground,
                    fontSize: 13,
                    fontWeight: "500",
                    lineHeight: 18,
                  }}
                  numberOfLines={2}
                >
                  {mr.title}
                </Text>
                <Pill theme={theme} {...stateBadge} />
              </View>

              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 5 }}>
                {mr.isCurrentBranch ? <Pill theme={theme} label="当前分支" tone="accent" /> : null}
                {mr.workInProgress ? <Pill theme={theme} label="WIP" tone="warning" /> : null}
                {mr.hasConflict ? <Pill theme={theme} label="有冲突" tone="danger" /> : null}
                <Text
                  style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}
                  numberOfLines={1}
                >
                  {mr.sourceBranch} → {mr.targetBranch}
                </Text>
              </View>

              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                }}
              >
                <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>
                  {mr.authorName}
                  {mr.updatedAt ? ` · ${formatRelativeTime(mr.updatedAt)}` : ""}
                </Text>

                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  {rev.total > 0 ? (
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
                      <Icon
                        name={rev.reject > 0 ? "XCircle" : "CheckCircle2"}
                        size={12}
                        color={
                          rev.reject > 0
                            ? theme.colors.statusDanger
                            : rev.pass > 0
                              ? theme.colors.statusSuccess
                              : theme.colors.foregroundMuted
                        }
                      />
                      <Text
                        style={{
                          color:
                            rev.reject > 0
                              ? theme.colors.statusDanger
                              : rev.pass > 0
                                ? theme.colors.statusSuccess
                                : theme.colors.foregroundMuted,
                          fontSize: 11,
                        }}
                      >
                        {rev.pass}/{rev.total}
                      </Text>
                    </View>
                  ) : null}

                  <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
                    <Icon
                      name="MessageSquare"
                      size={12}
                      color={
                        mr.unresolvedCommentCount > 0
                          ? theme.colors.statusWarning
                          : theme.colors.foregroundMuted
                      }
                    />
                    <Text
                      style={{
                        color:
                          mr.unresolvedCommentCount > 0
                            ? theme.colors.statusWarning
                            : theme.colors.foregroundMuted,
                        fontSize: 11,
                      }}
                    >
                      {mr.unresolvedCommentCount > 0
                        ? `${mr.unresolvedCommentCount} 未解决`
                        : String(mr.totalCommentCount)}
                    </Text>
                  </View>
                </View>
              </View>
            </Pressable>
          );
        })
      )}
    </View>
  );
}
