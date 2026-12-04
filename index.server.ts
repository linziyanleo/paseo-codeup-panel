import type { PluginServerContext } from "@getpaseo/plugin/server";
import {
  appstackOverviewRpc,
  authStatusRpc,
  mrDetailRpc,
  workspaceMrsRpc,
} from "./shared/contracts";
import { CODEUP_SETTINGS } from "./shared/settings";
import {
  buildAuthStatus,
  handleAppStackOverview,
  handleMrDetail,
  handleWorkspaceMrs,
} from "./server/handlers";

export default function contribute(server: PluginServerContext) {
  const settings = server.registerSettings(CODEUP_SETTINGS);

  server.handle(authStatusRpc, async () => {
    const { auth } = await buildAuthStatus(settings);
    return auth;
  });

  server.handle(workspaceMrsRpc, async (input) => {
    return handleWorkspaceMrs(input, settings);
  });

  server.handle(mrDetailRpc, async (input) => {
    return handleMrDetail(input, settings);
  });

  server.handle(appstackOverviewRpc, async (input) => {
    return handleAppStackOverview(input, settings);
  });

  return () => {};
}
