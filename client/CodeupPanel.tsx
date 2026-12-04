import {
  useRpc,
  useSettings,
  useWorkspace,
  type PluginWorkspacePanelProps,
} from "@getpaseo/plugin/client";
import { Icon, ScrollView, useToast } from "@getpaseo/plugin/client/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import {
  appstackOverviewRpc,
  workspaceMrsRpc,
  type MrStateFilter,
} from "../shared/contracts";
import { CODEUP_SETTINGS } from "../shared/settings";
import { AppStackSection } from "./AppStackSection";
import { MrSection } from "./MrSection";
import { formatClockTime } from "./format";

type ActiveTab = "mr" | "appstack";

export interface CodeupPanelProps extends PluginWorkspacePanelProps {
  onOpenSettings: () => void;
}

export function CodeupPanel({
  theme,
  layout,
  workspaceId,
  onOpenSettings,
}: CodeupPanelProps) {
  const cwd = useWorkspace(workspaceId, (w) => w.directory);
  const workspaceName = useWorkspace(workspaceId, (w) => w.title || w.name);
  const branch = useWorkspace(workspaceId, (w) => w.branch);

  const settings = useSettings(CODEUP_SETTINGS);
  const readWorkspaceMrs = useRpc(workspaceMrsRpc);
  const readAppStack = useRpc(appstackOverviewRpc);
  const queryClient = useQueryClient();
  const toast = useToast();

  const [activeTab, setActiveTab] = useState<ActiveTab>("mr");
  const [mrState, setMrState] = useState<MrStateFilter>("opened");

  const refreshSeconds =
    settings.status === "ready" ? Number(settings.values.autoRefreshSeconds) : 60;
  const watchedAppsKey =
    settings.status === "ready" ? settings.values.watchedApps.join(",") : "";
  const settingsRev = settings.status === "ready" ? settings.revision : "loading";

  const mrsQuery = useQuery({
    queryKey: ["codeup", "workspaceMrs", cwd, mrState, settingsRev],
    enabled: Boolean(cwd),
    queryFn: () => readWorkspaceMrs({ cwd: cwd!, state: mrState }),
    refetchInterval: refreshSeconds > 0 ? refreshSeconds * 1000 : false,
    staleTime: 15_000,
    retry: false,
  });

  const appstackQuery = useQuery({
    queryKey: ["codeup", "appstack", cwd, watchedAppsKey, settingsRev],
    enabled: Boolean(cwd),
    queryFn: () => readAppStack({ cwd: cwd ?? undefined }),
    refetchInterval: (query) => {
      if (refreshSeconds <= 0) return false;
      if (query.state.data?.hasAnyRunning) {
        return Math.min(refreshSeconds * 1000, 20_000);
      }
      return refreshSeconds * 1000;
    },
    staleTime: 15_000,
    retry: false,
  });

  const isRefreshing = mrsQuery.isFetching || appstackQuery.isFetching;
  const auth = mrsQuery.data?.auth ?? appstackQuery.data?.auth ?? null;
  const authUnconfigured = Boolean(auth && !auth.configured);
  const repo = mrsQuery.data?.repo ?? null;
  const appstack = appstackQuery.data ?? null;

  const headerTitle = repo?.repoName || workspaceName || "CodeUp";
  const currentBranch = repo?.currentBranch || branch;
  const mrCount = mrsQuery.data?.mrs.length ?? 0;
  const hasRunningPipeline = appstack?.hasAnyRunning ?? false;
  const watchedCount = appstack?.watchedApps.length ?? 0;

  async function handleRefresh() {
    await Promise.all([
      mrsQuery.refetch(),
      appstackQuery.refetch(),
      queryClient.invalidateQueries({ queryKey: ["codeup", "mrDetail"] }),
    ]);
  }

  async function handleToggleWatchApp(appName: string) {
    if (settings.status !== "ready") {
      toast.error("插件设置尚未就绪，请稍后重试");
      return;
    }
    const currentBase =
      settings.values.watchedApps.length > 0
        ? settings.values.watchedApps
        : (appstack?.watchedApps ?? []);
    const exists = currentBase.includes(appName);
    const nextList = exists
      ? currentBase.filter((n) => n !== appName)
      : [...currentBase, appName];

    const ok = await settings.save(
      { ...settings.values, watchedApps: nextList },
      settings.revision,
    );
    if (!ok) {
      toast.error(settings.saveError ?? "保存关注列表失败");
      return;
    }
    toast.show(exists ? `已取消关注 ${appName}` : `已关注 ${appName}`, {
      variant: "success",
    });
    void queryClient.invalidateQueries({ queryKey: ["codeup", "appstack"] });
  }

  const lastFetched =
    activeTab === "mr"
      ? (mrsQuery.data?.fetchedAt ?? null)
      : (appstack?.fetchedAt ?? null);

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: theme.colors.surface0,
      }}
    >
      <View
        style={{
          paddingHorizontal: layout.compact ? 10 : 12,
          paddingVertical: 10,
          borderBottomWidth: 1,
          borderBottomColor: theme.colors.border,
          gap: 8,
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
            <Icon name="GitPullRequest" size={15} color={theme.colors.accent} />
            <Text
              style={{
                color: theme.colors.foreground,
                fontSize: 13,
                fontWeight: "600",
                flexShrink: 1,
              }}
              numberOfLines={1}
            >
              {headerTitle}
            </Text>
            {currentBranch ? (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 3,
                  paddingHorizontal: 6,
                  paddingVertical: 2,
                  borderRadius: 4,
                  backgroundColor: theme.colors.surface2,
                  maxWidth: layout.compact ? 110 : 160,
                }}
              >
                <Icon name="GitBranch" size={10} color={theme.colors.foregroundMuted} />
                <Text
                  style={{ color: theme.colors.foregroundMuted, fontSize: 10 }}
                  numberOfLines={1}
                >
                  {currentBranch}
                </Text>
              </View>
            ) : null}
          </View>

          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="刷新 CodeUp 数据"
              disabled={isRefreshing}
              onPress={() => void handleRefresh()}
              style={{
                padding: 5,
                borderRadius: 6,
                backgroundColor: theme.colors.surface1,
                borderWidth: 1,
                borderColor: theme.colors.border,
                opacity: isRefreshing ? 0.5 : 1,
              }}
            >
              <Icon name="RefreshCw" size={13} color={theme.colors.foregroundMuted} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="打开 CodeUp 插件设置"
              onPress={onOpenSettings}
              style={{
                padding: 5,
                borderRadius: 6,
                backgroundColor: theme.colors.surface1,
                borderWidth: 1,
                borderColor: theme.colors.border,
              }}
            >
              <Icon name="Settings" size={13} color={theme.colors.foregroundMuted} />
            </Pressable>
          </View>
        </View>

        <View
          style={{
            flexDirection: "row",
            padding: 3,
            borderRadius: 8,
            backgroundColor: theme.colors.surface1,
            borderWidth: 1,
            borderColor: theme.colors.border,
            gap: 4,
          }}
        >
          <Pressable
            accessibilityRole="button"
            onPress={() => setActiveTab("mr")}
            style={{
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 5,
              paddingVertical: 5,
              borderRadius: 6,
              backgroundColor: activeTab === "mr" ? theme.colors.surface2 : "transparent",
            }}
          >
            <Icon
              name="GitPullRequest"
              size={12}
              color={activeTab === "mr" ? theme.colors.foreground : theme.colors.foregroundMuted}
            />
            <Text
              style={{
                color:
                  activeTab === "mr" ? theme.colors.foreground : theme.colors.foregroundMuted,
                fontSize: 12,
                fontWeight: activeTab === "mr" ? "600" : "400",
              }}
            >
              MR & CR
            </Text>
            {repo?.isCodeupRepo ? (
              <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>
                {mrCount}
              </Text>
            ) : null}
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={() => setActiveTab("appstack")}
            style={{
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 5,
              paddingVertical: 5,
              borderRadius: 6,
              backgroundColor: activeTab === "appstack" ? theme.colors.surface2 : "transparent",
            }}
          >
            <Icon
              name="Rocket"
              size={12}
              color={
                activeTab === "appstack" ? theme.colors.foreground : theme.colors.foregroundMuted
              }
            />
            <Text
              style={{
                color:
                  activeTab === "appstack"
                    ? theme.colors.foreground
                    : theme.colors.foregroundMuted,
                fontSize: 12,
                fontWeight: activeTab === "appstack" ? "600" : "400",
              }}
            >
              AppStack
            </Text>
            {hasRunningPipeline ? (
              <View
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: 3,
                  backgroundColor: theme.colors.accent,
                }}
              />
            ) : watchedCount > 0 ? (
              <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>
                {watchedCount}
              </Text>
            ) : null}
          </Pressable>
        </View>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          padding: layout.compact ? 10 : 12,
          gap: 10,
        }}
      >
        {authUnconfigured ? (
          <View
            style={{
              padding: 12,
              borderRadius: 8,
              backgroundColor: theme.colors.surface1,
              borderWidth: 1,
              borderColor: theme.colors.statusWarning,
              gap: 8,
            }}
          >
            <Text style={{ color: theme.colors.foreground, fontSize: 13, fontWeight: "600" }}>
              需要配置云效访问令牌
            </Text>
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12, lineHeight: 17 }}>
              {auth?.error ?? "未检测到云效 PAT。"}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={onOpenSettings}
              style={{
                alignSelf: "flex-start",
                flexDirection: "row",
                alignItems: "center",
                gap: 5,
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 6,
                backgroundColor: theme.colors.accent,
              }}
            >
              <Icon name="Settings" size={12} color={theme.colors.accentForeground} />
              <Text
                style={{
                  color: theme.colors.accentForeground,
                  fontSize: 12,
                  fontWeight: "500",
                }}
              >
                打开插件设置
              </Text>
            </Pressable>
          </View>
        ) : activeTab === "mr" ? (
          <MrSection
            theme={theme}
            compact={layout.compact}
            repo={repo}
            mrs={mrsQuery.data?.mrs ?? []}
            stateFilter={mrState}
            onChangeStateFilter={setMrState}
            isLoading={mrsQuery.isLoading}
            error={
              mrsQuery.data?.error ??
              (mrsQuery.error instanceof Error ? mrsQuery.error.message : null)
            }
            onSwitchToAppStack={() => setActiveTab("appstack")}
          />
        ) : (
          <AppStackSection
            theme={theme}
            compact={layout.compact}
            watchedApps={appstack?.watchedApps ?? []}
            usingAutoDefault={appstack?.usingAutoDefault ?? false}
            linkedAppName={appstack?.linkedAppName ?? null}
            orgApps={appstack?.orgApps ?? []}
            apps={appstack?.apps ?? []}
            isLoading={appstackQuery.isLoading}
            savingWatchList={settings.saving}
            error={
              appstack?.error ??
              (appstackQuery.error instanceof Error ? appstackQuery.error.message : null)
            }
            onToggleWatchApp={(name) => void handleToggleWatchApp(name)}
          />
        )}
      </ScrollView>

      <View
        style={{
          paddingHorizontal: 12,
          paddingVertical: 6,
          borderTopWidth: 1,
          borderTopColor: theme.colors.border,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 10 }} numberOfLines={1}>
          {auth?.userName ? `${auth.userName} · 只读` : "只读"}
        </Text>
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 10 }}>
          {isRefreshing
            ? "同步中..."
            : lastFetched
              ? `更新 ${formatClockTime(lastFetched)}`
              : ""}
        </Text>
      </View>
    </View>
  );
}
