import type {
  PluginClientContext,
  PluginWorkspacePanelProps,
} from "@getpaseo/plugin/client";
import { CodeupPanel } from "./client/CodeupPanel";
import { SettingsScreen } from "./client/SettingsScreen";

export default function contribute(client: PluginClientContext) {
  function Panel(props: PluginWorkspacePanelProps) {
    return (
      <CodeupPanel
        {...props}
        onOpenSettings={() => client.openSettings("settings")}
      />
    );
  }

  const removePanel = client.addWorkspacePanel({
    id: "codeup",
    title: "CodeUp",
    icon: "GitPullRequest",
    locations: ["workspace", "explorer"],
    Component: Panel,
  });

  const removeCommand = client.addCommandCenterItem({
    id: "open-codeup-panel",
    title: "打开 CodeUp 面板",
    icon: "GitPullRequest",
    keywords: ["codeup", "mr", "cr", "appstack", "yunxiao", "pipeline"],
    context: "workspace",
    onSelect({ openPanel }) {
      openPanel("codeup", { location: "explorer" });
    },
  });

  const removeSettings = client.addSettingsScreen({
    id: "settings",
    title: "CodeUp Panel",
    icon: "GitPullRequest",
    Component: SettingsScreen,
  });

  return () => {
    removePanel();
    removeCommand();
    removeSettings();
  };
}
