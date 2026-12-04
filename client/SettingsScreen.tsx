import {
  useRpc,
  useSettings,
  type PluginSurfaceProps,
} from "@getpaseo/plugin/client";
import {
  Icon,
  Loading,
  ScrollView,
  SettingsAction,
  SettingsCard,
  SettingsInput,
  SettingsRow,
  SettingsSection,
  SettingsSelect,
  useToast,
} from "@getpaseo/plugin/client/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { appstackOverviewRpc, authStatusRpc } from "../shared/contracts";
import {
  CODEUP_SETTINGS,
  type CodeupSettings,
} from "../shared/settings";
import { authSourceLabel } from "./format";

const REFRESH_OPTIONS: readonly {
  value: CodeupSettings["autoRefreshSeconds"];
  label: string;
}[] = [
  { value: "0", label: "关闭自动刷新" },
  { value: "30", label: "每 30 秒" },
  { value: "60", label: "每 60 秒" },
  { value: "120", label: "每 120 秒" },
];

function SettingsForm({
  theme,
  values,
  revision,
  saving,
  saveError,
  onSave,
  onReset,
}: {
  theme: PluginSurfaceProps["theme"];
  values: CodeupSettings;
  revision: string;
  saving: boolean;
  saveError: string | null;
  onSave: (next: CodeupSettings) => Promise<boolean>;
  onReset: () => Promise<boolean>;
}) {
  const checkAuth = useRpc(authStatusRpc);
  const readAppStack = useRpc(appstackOverviewRpc);
  const queryClient = useQueryClient();
  const toast = useToast();

  const [orgId, setOrgId] = useState(values.organizationId);
  const [tokenInput, setTokenInput] = useState("");
  const [clearSavedToken, setClearSavedToken] = useState(false);
  const [refreshSec, setRefreshSec] = useState<CodeupSettings["autoRefreshSeconds"]>(
    values.autoRefreshSeconds,
  );
  const [watchedApps, setWatchedApps] = useState<string[]>(values.watchedApps);

  const authQuery = useQuery({
    queryKey: ["codeup", "authStatus", revision],
    queryFn: () => checkAuth({}),
    staleTime: 10_000,
    retry: false,
  });

  const orgAppsQuery = useQuery({
    queryKey: ["codeup", "settingsOrgApps", revision],
    enabled: Boolean(authQuery.data?.configured && !authQuery.data?.error),
    queryFn: () => readAppStack({ watchedAppsOverride: [] }),
    staleTime: 60_000,
    retry: false,
  });

  const auth = authQuery.data ?? null;
  const hasSavedToken = Boolean(values.accessToken);
  const watchedSet = new Set(watchedApps);

  async function handleSave() {
    const nextToken = clearSavedToken
      ? ""
      : tokenInput.trim()
        ? tokenInput.trim()
        : values.accessToken;
    const ok = await onSave({
      organizationId: orgId.trim(),
      accessToken: nextToken,
      watchedApps,
      autoRefreshSeconds: refreshSec,
    });
    if (!ok) {
      toast.error(saveError ?? "保存设置失败");
      return;
    }
    setTokenInput("");
    setClearSavedToken(false);
    toast.show("已保存 CodeUp Panel 设置", { variant: "success" });
    await queryClient.invalidateQueries({ queryKey: ["codeup"] });
  }

  async function handleReset() {
    const ok = await onReset();
    if (!ok) {
      toast.error(saveError ?? "重置设置失败");
      return;
    }
    toast.show("已恢复默认设置", { variant: "info" });
    await queryClient.invalidateQueries({ queryKey: ["codeup"] });
  }

  function toggleApp(name: string) {
    setWatchedApps((prev) =>
      prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name],
    );
  }

  return (
    <View style={{ gap: 18 }}>
      <SettingsSection title="连接状态">
        <SettingsCard>
          <SettingsRow
            label="云效鉴权"
            hint={
              auth
                ? auth.error
                  ? auth.error
                  : `${auth.userName ?? "已认证"} · 来源：${authSourceLabel(auth.source)}`
                : "正在检查..."
            }
          >
            <Text
              style={{
                color:
                  auth && auth.configured && !auth.error
                    ? theme.colors.statusSuccess
                    : auth?.error
                      ? theme.colors.statusDanger
                      : theme.colors.foregroundMuted,
                fontSize: 12,
                fontWeight: "600",
              }}
            >
              {auth
                ? auth.configured && !auth.error
                  ? "已连接"
                  : auth.configured
                    ? "校验失败"
                    : "未配置"
                : "..."}
            </Text>
          </SettingsRow>
          {auth?.organizationId ? (
            <SettingsRow label="当前组织 ID" hint={auth.organizationId} />
          ) : null}
          <SettingsAction
            label="连通性检查"
            actionLabel={authQuery.isFetching ? "检查中..." : "重新校验"}
            disabled={authQuery.isFetching}
            onPress={() => void authQuery.refetch()}
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection title="云效凭据与刷新">
        <SettingsCard>
          <SettingsInput
            label="云效组织 ID"
            hint="留空时自动从本地配置、仓库 remote 或 .paseo/codeup.json 解析"
            initialValue={values.organizationId}
            placeholder="例如 64f0a1b2c3d4e5f678901234"
            onChangeText={setOrgId}
          />
          <SettingsInput
            label="云效访问令牌 (PAT)"
            hint={
              hasSavedToken && !clearSavedToken
                ? "已在插件设置中保存令牌（不回显）；重新输入可覆盖，留空则保持不变"
                : "留空时自动沿用环境变量或 ~/.config/yunxiao/env.zsh"
            }
            initialValue=""
            placeholder={hasSavedToken ? "已保存（输入新令牌可覆盖）" : "留空则复用本机配置"}
            secureTextEntry
            onChangeText={(text) => {
              setTokenInput(text);
              if (text.trim()) setClearSavedToken(false);
            }}
          />
          {hasSavedToken ? (
            <SettingsAction
              label="清除插件内保存的令牌"
              hint="清除后将回退到环境变量或 ~/.config/yunxiao/env.zsh"
              actionLabel={clearSavedToken ? "待保存清除" : "清除"}
              disabled={clearSavedToken}
              onPress={() => {
                setTokenInput("");
                setClearSavedToken(true);
              }}
            />
          ) : null}
          <SettingsSelect<CodeupSettings["autoRefreshSeconds"]>
            label="自动刷新间隔"
            hint="存在运行中的 AppStack 阶段时会缩短到 20 秒以内"
            value={refreshSec}
            options={REFRESH_OPTIONS}
            onValueChange={setRefreshSec}
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection title="关注的 AppStack 应用">
        <SettingsCard>
          <SettingsRow
            label={`已选择 ${watchedApps.length} 个应用`}
            hint="留空时自动关联当前仓库 .paseo/codeup.json 中的应用"
          >
            {watchedApps.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => setWatchedApps([])}
                style={{ paddingHorizontal: 8, paddingVertical: 4 }}
              >
                <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>清空</Text>
              </Pressable>
            ) : null}
          </SettingsRow>
          {orgAppsQuery.data?.orgApps && orgAppsQuery.data.orgApps.length > 0 ? (
            <View style={{ padding: 10, gap: 6 }}>
              {orgAppsQuery.data.orgApps.map((item) => {
                const checked = watchedSet.has(item.name);
                return (
                  <Pressable
                    key={item.name}
                    accessibilityRole="button"
                    onPress={() => toggleApp(item.name)}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      paddingHorizontal: 10,
                      paddingVertical: 7,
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
                          style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}
                          numberOfLines={1}
                        >
                          {item.description}
                        </Text>
                      ) : null}
                    </View>
                    <Icon
                      name={checked ? "CheckSquare" : "Square"}
                      size={15}
                      color={checked ? theme.colors.accent : theme.colors.foregroundMuted}
                    />
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </SettingsCard>
      </SettingsSection>

      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Pressable
          accessibilityRole="button"
          disabled={saving}
          onPress={() => void handleSave()}
          style={{
            paddingHorizontal: 16,
            paddingVertical: 9,
            borderRadius: 8,
            backgroundColor: theme.colors.accent,
            opacity: saving ? 0.6 : 1,
          }}
        >
          <Text
            style={{
              color: theme.colors.accentForeground,
              fontSize: 13,
              fontWeight: "600",
            }}
          >
            {saving ? "保存中..." : "保存设置"}
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          disabled={saving}
          onPress={() => void handleReset()}
          style={{
            paddingHorizontal: 14,
            paddingVertical: 9,
            borderRadius: 8,
            backgroundColor: theme.colors.surface1,
            borderWidth: 1,
            borderColor: theme.colors.border,
          }}
        >
          <Text style={{ color: theme.colors.foreground, fontSize: 13 }}>恢复默认</Text>
        </Pressable>
      </View>

      {saveError ? (
        <Text style={{ color: theme.colors.statusDanger, fontSize: 12 }}>{saveError}</Text>
      ) : null}
    </View>
  );
}

export function SettingsScreen({ theme, layout }: PluginSurfaceProps) {
  const settings = useSettings(CODEUP_SETTINGS);

  if (settings.status === "loading") {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.surface0 }}>
        <Loading />
      </View>
    );
  }

  if (settings.status === "error" || settings.status === "invalid") {
    return (
      <View
        style={{
          flex: 1,
          padding: layout.compact ? 16 : 24,
          backgroundColor: theme.colors.surface0,
          gap: 12,
        }}
      >
        <Text style={{ color: theme.colors.statusDanger, fontSize: 13 }}>
          设置加载异常：{settings.error}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => void settings.reset()}
          style={{
            alignSelf: "flex-start",
            paddingHorizontal: 12,
            paddingVertical: 8,
            borderRadius: 6,
            backgroundColor: theme.colors.surface1,
            borderWidth: 1,
            borderColor: theme.colors.border,
          }}
        >
          <Text style={{ color: theme.colors.foreground, fontSize: 12 }}>重置为默认设置</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.colors.surface0 }}
      contentContainerStyle={{
        padding: layout.compact ? 14 : 20,
        maxWidth: 720,
      }}
    >
      <SettingsForm
        key={settings.revision}
        theme={theme}
        values={settings.values}
        revision={settings.revision}
        saving={settings.saving}
        saveError={settings.saveError}
        onSave={(next) => settings.save(next, settings.revision)}
        onReset={() => settings.reset()}
      />
    </ScrollView>
  );
}
