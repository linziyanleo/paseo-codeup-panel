import type { PluginTheme } from "@getpaseo/plugin";
import { openExternalUrl } from "@getpaseo/plugin/client";
import { Icon, Loading, TextInput, useToast } from "@getpaseo/plugin/client/ui";
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type {
  AppStackAppProgress,
  OrgAppItem,
  ReleaseStageProgress,
} from "../shared/contracts";
import {
  formatDuration,
  formatRelativeTime,
  isRunActive,
  runStateBadge,
  toneColor,
} from "./format";

function StageRow({
  theme,
  stage,
}: {
  theme: PluginTheme;
  stage: ReleaseStageProgress;
}) {
  const toast = useToast();
  const latest = stage.latestRun;
  const badge = latest ? runStateBadge(latest.state) : null;
  const autoOpen = latest
    ? isRunActive(latest.state) || badge?.tone === "danger"
    : false;
  const [expanded, setExpanded] = useState(autoOpen);
  const jobCount = latest?.jobs.length ?? 0;

  return (
    <View
      style={{
        padding: 9,
        borderRadius: 6,
        backgroundColor: theme.colors.surface2,
        borderWidth: 1,
        borderColor:
          latest && isRunActive(latest.state)
            ? theme.colors.accent
            : badge?.tone === "danger"
              ? theme.colors.statusDanger
              : theme.colors.border,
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
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            if (jobCount > 0) setExpanded((v) => !v);
          }}
          style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 5 }}
        >
          {jobCount > 0 ? (
            <Icon
              name={expanded ? "ChevronDown" : "ChevronRight"}
              size={13}
              color={theme.colors.foregroundMuted}
            />
          ) : null}
          <Text
            style={{ color: theme.colors.foreground, fontSize: 12, fontWeight: "600" }}
            numberOfLines={1}
          >
            {stage.name}
          </Text>
          {latest ? (
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>
              #{latest.number}
            </Text>
          ) : null}
        </Pressable>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          {badge ? (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 4,
                paddingHorizontal: 6,
                paddingVertical: 2,
                borderRadius: 4,
                backgroundColor: theme.colors.surface1,
                borderWidth: 1,
                borderColor: toneColor(theme, badge.tone),
              }}
            >
              <View
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: 3,
                  backgroundColor: toneColor(theme, badge.tone),
                }}
              />
              <Text
                style={{
                  color: toneColor(theme, badge.tone),
                  fontSize: 11,
                  fontWeight: "500",
                }}
              >
                {badge.label}
              </Text>
            </View>
          ) : (
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>无记录</Text>
          )}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`在浏览器打开 ${stage.name}`}
            onPress={() =>
              void openExternalUrl(stage.url).catch(() => toast.error("打开浏览器失败"))
            }
            style={{ padding: 2 }}
          >
            <Icon name="ExternalLink" size={12} color={theme.colors.foregroundMuted} />
          </Pressable>
        </View>
      </View>

      {latest ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          {latest.sourceBranch ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
              <Icon name="GitBranch" size={11} color={theme.colors.foregroundMuted} />
              <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }} numberOfLines={1}>
                {latest.sourceBranch}
              </Text>
            </View>
          ) : null}
          {latest.durationSeconds !== null ? (
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>
              耗时 {formatDuration(latest.durationSeconds)}
            </Text>
          ) : null}
          {latest.startTime ? (
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>
              {formatRelativeTime(latest.startTime)}
            </Text>
          ) : null}
        </View>
      ) : null}

      {expanded && latest && latest.jobs.length > 0 ? (
        <View
          style={{
            paddingTop: 5,
            borderTopWidth: 1,
            borderTopColor: theme.colors.border,
            gap: 4,
          }}
        >
          {latest.jobs.map((job, idx) => {
            const jobBadge = runStateBadge(job.status);
            const dotColor = toneColor(theme, jobBadge.tone);
            return (
              <View
                key={`${job.stageName}-${job.name}-${idx}`}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 6,
                }}
              >
                <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <View
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: 3,
                      backgroundColor: dotColor,
                    }}
                  />
                  <Text style={{ color: theme.colors.foreground, fontSize: 11 }} numberOfLines={1}>
                    {job.stageName && job.stageName !== job.name
                      ? `${job.stageName} / ${job.name}`
                      : job.name}
                  </Text>
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  {job.durationSeconds !== null ? (
                    <Text style={{ color: theme.colors.foregroundMuted, fontSize: 10 }}>
                      {formatDuration(job.durationSeconds)}
                    </Text>
                  ) : null}
                  <Text style={{ color: dotColor, fontSize: 10 }}>{jobBadge.label}</Text>
                </View>
              </View>
            );
          })}
        </View>
      ) : null}

      {stage.recentRuns.length > 1 ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 5 }}>
          {stage.recentRuns.map((run) => {
            const rb = runStateBadge(run.state);
            const color = toneColor(theme, rb.tone);
            return (
              <View
                key={run.number}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 3,
                  paddingHorizontal: 5,
                  paddingVertical: 1,
                  borderRadius: 4,
                  backgroundColor: theme.colors.surface1,
                }}
              >
                <View
                  style={{
                    width: 5,
                    height: 5,
                    borderRadius: 2.5,
                    backgroundColor: color,
                  }}
                />
                <Text style={{ color: theme.colors.foregroundMuted, fontSize: 10 }}>
                  #{run.number}
                </Text>
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

function AppCard({
  theme,
  compact,
  app,
}: {
  theme: PluginTheme;
  compact: boolean;
  app: AppStackAppProgress;
}) {
  const toast = useToast();

  return (
    <View
      style={{
        padding: compact ? 10 : 12,
        borderRadius: 8,
        backgroundColor: theme.colors.surface1,
        borderWidth: 1,
        borderColor: app.hasRunning ? theme.colors.accent : theme.colors.border,
        gap: 10,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Icon name="Layers" size={14} color={theme.colors.accent} />
          <Text
            style={{ color: theme.colors.foreground, fontSize: 13, fontWeight: "600" }}
            numberOfLines={1}
          >
            {app.appName}
          </Text>
          {app.hasRunning ? (
            <View
              style={{
                paddingHorizontal: 6,
                paddingVertical: 1,
                borderRadius: 4,
                backgroundColor: theme.colors.surface2,
                borderWidth: 1,
                borderColor: theme.colors.accent,
              }}
            >
              <Text style={{ color: theme.colors.accent, fontSize: 10, fontWeight: "600" }}>
                进行中
              </Text>
            </View>
          ) : null}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`在浏览器打开 AppStack ${app.appName}`}
          onPress={() => void openExternalUrl(app.url).catch(() => toast.error("打开浏览器失败"))}
          style={{ padding: 4 }}
        >
          <Icon name="ExternalLink" size={13} color={theme.colors.foregroundMuted} />
        </Pressable>
      </View>

      {app.error ? (
        <Text style={{ color: theme.colors.statusDanger, fontSize: 12 }}>{app.error}</Text>
      ) : null}

      {app.workflows.length === 0 && !app.error ? (
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>暂无发布流程</Text>
      ) : (
        app.workflows.map((wf) => (
          <View key={wf.sn} style={{ gap: 6 }}>
            <Text
              style={{ color: theme.colors.foregroundMuted, fontSize: 11, fontWeight: "600" }}
              numberOfLines={1}
            >
              {wf.name}
            </Text>
            {wf.stages.map((stage) => (
              <StageRow key={stage.sn} theme={theme} stage={stage} />
            ))}
          </View>
        ))
      )}

      {app.changeRequests.length > 0 ? (
        <View
          style={{
            paddingTop: 8,
            borderTopWidth: 1,
            borderTopColor: theme.colors.border,
            gap: 6,
          }}
        >
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11, fontWeight: "600" }}>
            变更请求 ({app.changeRequests.length})
          </Text>
          {app.changeRequests.slice(0, 5).map((cr) => {
            const cb = runStateBadge(cr.state);
            return (
              <Pressable
                key={cr.sn}
                accessibilityRole="button"
                onPress={() => {
                  if (cr.url) {
                    void openExternalUrl(cr.url).catch(() => toast.error("打开浏览器失败"));
                  }
                }}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 6,
                  paddingHorizontal: 8,
                  paddingVertical: 6,
                  borderRadius: 6,
                  backgroundColor: theme.colors.surface2,
                }}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ color: theme.colors.foreground, fontSize: 12 }} numberOfLines={1}>
                    {cr.name}
                  </Text>
                  <Text style={{ color: theme.colors.foregroundMuted, fontSize: 10 }} numberOfLines={1}>
                    {[cr.branchName, cr.ownerName, formatRelativeTime(cr.updatedAt)]
                      .filter(Boolean)
                      .join(" · ")}
                  </Text>
                </View>
                <Text style={{ color: toneColor(theme, cb.tone), fontSize: 11 }}>{cb.label}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

export function AppStackSection({
  theme,
  compact,
  watchedApps,
  usingAutoDefault,
  linkedAppName,
  orgApps,
  apps,
  isLoading,
  savingWatchList,
  error,
  onToggleWatchApp,
}: {
  theme: PluginTheme;
  compact: boolean;
  watchedApps: string[];
  usingAutoDefault: boolean;
  linkedAppName: string | null;
  orgApps: OrgAppItem[];
  apps: AppStackAppProgress[];
  isLoading: boolean;
  savingWatchList: boolean;
  error: string | null;
  onToggleWatchApp: (appName: string) => void;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [searchText, setSearchText] = useState("");
  const watchedSet = useMemo(() => new Set(watchedApps), [watchedApps]);

  const filteredOrgApps = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return orgApps;
    return orgApps.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        (a.description ?? "").toLowerCase().includes(q),
    );
  }, [orgApps, searchText]);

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
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>
            已关注 {watchedApps.length} 个应用
            {usingAutoDefault && linkedAppName ? `（默认关联 ${linkedAppName}）` : ""}
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => setPickerOpen((v) => !v)}
          disabled={savingWatchList}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 4,
            paddingHorizontal: 8,
            paddingVertical: 5,
            borderRadius: 6,
            backgroundColor: pickerOpen ? theme.colors.accent : theme.colors.surface1,
            borderWidth: 1,
            borderColor: pickerOpen ? theme.colors.accent : theme.colors.border,
          }}
        >
          <Icon
            name="SlidersHorizontal"
            size={12}
            color={pickerOpen ? theme.colors.accentForeground : theme.colors.foreground}
          />
          <Text
            style={{
              color: pickerOpen ? theme.colors.accentForeground : theme.colors.foreground,
              fontSize: 11,
              fontWeight: "500",
            }}
          >
            关注应用
          </Text>
        </Pressable>
      </View>

      {pickerOpen ? (
        <View
          style={{
            padding: 10,
            borderRadius: 8,
            backgroundColor: theme.colors.surface1,
            borderWidth: 1,
            borderColor: theme.colors.border,
            gap: 8,
          }}
        >
          <TextInput
            value={searchText}
            onChangeText={setSearchText}
            placeholder="筛选组织内的 AppStack 应用..."
            placeholderTextColor={theme.colors.foregroundMuted}
            style={{
              paddingHorizontal: 9,
              paddingVertical: 6,
              borderRadius: 6,
              backgroundColor: theme.colors.surface2,
              borderWidth: 1,
              borderColor: theme.colors.border,
              color: theme.colors.foreground,
              fontSize: 12,
            }}
          />

          {filteredOrgApps.length === 0 ? (
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>
              未找到匹配应用
            </Text>
          ) : (
            <View style={{ gap: 4 }}>
              {filteredOrgApps.map((item) => {
                const checked = watchedSet.has(item.name);
                return (
                  <Pressable
                    key={item.name}
                    accessibilityRole="button"
                    disabled={savingWatchList}
                    onPress={() => onToggleWatchApp(item.name)}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                      paddingHorizontal: 8,
                      paddingVertical: 6,
                      borderRadius: 6,
                      backgroundColor: checked ? theme.colors.surface2 : theme.colors.surface0,
                      borderWidth: 1,
                      borderColor: checked ? theme.colors.accent : theme.colors.border,
                    }}
                  >
                    <View style={{ flex: 1, gap: 1 }}>
                      <Text style={{ color: theme.colors.foreground, fontSize: 12 }}>
                        {item.name}
                      </Text>
                      {item.description ? (
                        <Text
                          style={{ color: theme.colors.foregroundMuted, fontSize: 10 }}
                          numberOfLines={1}
                        >
                          {item.description}
                        </Text>
                      ) : null}
                    </View>
                    <Icon
                      name={checked ? "CheckSquare" : "Square"}
                      size={14}
                      color={checked ? theme.colors.accent : theme.colors.foregroundMuted}
                    />
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      ) : null}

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

      {isLoading && apps.length === 0 ? (
        <View style={{ height: 140 }}>
          <Loading />
        </View>
      ) : apps.length === 0 && !error ? (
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
          <Text style={{ color: theme.colors.foreground, fontSize: 12, fontWeight: "500" }}>
            暂未关注 AppStack 应用
          </Text>
          {orgApps.length > 0 ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {orgApps.slice(0, 6).map((item) => (
                <Pressable
                  key={item.name}
                  accessibilityRole="button"
                  disabled={savingWatchList}
                  onPress={() => onToggleWatchApp(item.name)}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 4,
                    paddingHorizontal: 8,
                    paddingVertical: 5,
                    borderRadius: 6,
                    backgroundColor: theme.colors.surface2,
                    borderWidth: 1,
                    borderColor: theme.colors.border,
                  }}
                >
                  <Icon name="Plus" size={12} color={theme.colors.accent} />
                  <Text style={{ color: theme.colors.foreground, fontSize: 11 }}>{item.name}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
      ) : (
        apps.map((app) => <AppCard key={app.appName} theme={theme} compact={compact} app={app} />)
      )}
    </View>
  );
}
