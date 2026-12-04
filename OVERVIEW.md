# CodeUp Panel

CodeUp Panel adds a read-only workspace and explorer panel in Paseo for Alibaba Cloud Yunxiao Codeup and AppStack.

## What it does

- Lists Codeup merge requests for the active Git workspace, highlights the merge request matching the checked-out branch, and filters by opened, merged, closed, or all states.
- Opens inline code review details for any merge request: branch ahead and behind counts, conflict and check requirement status, reviewer decisions, and both inline and global comments with replies.
- Inserts selected or unresolved review comments into the focused agent composer, or copies them to the clipboard when no composer is focused.
- Tracks watched AppStack applications, their release workflows and stages, latest pipeline job breakdown, recent stage executions, and AppStack change requests.

## How it works

The server runtime runs on the Paseo daemon host. It runs read-only `git` commands (`rev-parse`, `symbolic-ref`, `remote -v`) in the active workspace to detect `codeup.aliyun.com` remotes and the checked-out branch, checks for an optional `.paseo/codeup.json` metadata file, and queries Yunxiao OpenAPI v1 endpoints (`https://openapi-rdc.aliyuncs.com`) directly with your personal access token.

## Setup

- Requires Paseo `>=0.19.1`, `git` on the daemon host, and a Yunxiao personal access token with read permissions for Codeup, AppStack, and Flow.
- Credential resolution order: host plugin settings (`Settings > Plugins > CodeUp Panel`), daemon environment variables (`YUNXIAO_ACCESS_TOKEN`, `ALIBABA_CLOUD_YUNXIAO_ACCESS_TOKEN`, or `YUNXIAO_TOKEN`), then static assignment parsing of `~/.config/yunxiao/env.zsh` without executing shell code.
- Organization ID is resolved from plugin settings, the workspace Git remote or `.paseo/codeup.json`, environment variables, `~/.config/yunxiao/env.zsh`, or the authenticated user's default organization.
- Watched AppStack applications can be toggled directly in the AppStack tab or in plugin settings. When the watched list is empty, the plugin falls back to the `app` field in `.paseo/codeup.json` if present.

## Capabilities, data access, and limits

- Strictly read-only toward Yunxiao: the plugin never approves reviews, merges requests, modifies branches, or triggers AppStack deployments.
- Outbound network requests go only to `https://openapi-rdc.aliyuncs.com` using the `x-yunxiao-token` header.
- Access tokens are read only on the daemon host and are never logged, echoed in the UI, or returned in RPC payloads.
- Inserting a review comment into the focused composer places the formatted comment text into your draft prompt; that text is sent to an agent provider only if you submit the prompt.
- Works on macOS, Linux, Windows, web, iOS, and Android clients.
