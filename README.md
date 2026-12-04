# CodeUp Panel for Paseo

A read-only [Paseo](https://paseo.sh) workspace and explorer plugin for viewing Alibaba Cloud Yunxiao **Codeup** merge requests, code review comments, and **AppStack** release workflow progress right beside your coding agents.

![CodeUp Panel Preview](assets/screenshot.png)

## Features

- **Codeup MR list**: Detects `codeup.aliyun.com` Git remotes (HTTPS or SSH), highlights the merge request matching the active branch, and filters by opened, merged, closed, or all states.
- **Inline CR viewer**: Inspect ahead/behind counts, conflict and check requirement status, reviewer decisions, and both inline (`file:line`) and global comments with replies.
- **Send CR to agent**: Insert unresolved or single review comments directly into the focused Paseo agent composer (or copy to clipboard if none is focused).
- **AppStack workflow tracker**: Follow any AppStack application in your Yunxiao organization, inspect release workflows and stages, expand pipeline jobs and durations, view recent stage runs, and check AppStack change requests.
- **Strictly read-only**: Never approves reviews, merges MRs, modifies branches, or triggers deployments.

## Installation

Install directly from GitHub:

```bash
paseo plugin add git:linziyanleo/paseo-codeup-panel
```

Or install from the Paseo plugin registry once listed:

```bash
paseo plugin add linziyanleo/paseo-codeup-panel
```

## Configuration

Open **Settings → Plugins → CodeUp Panel** in Paseo.

### Credentials

Tokens are read only on the Paseo daemon host in the following order:

1. Plugin host settings (`accessToken`, `organizationId`)
2. Daemon environment variables (`YUNXIAO_ACCESS_TOKEN`, `ALIBABA_CLOUD_YUNXIAO_ACCESS_TOKEN`, `YUNXIAO_TOKEN`, `ALIBABA_CLOUD_YUNXIAO_ORGANIZATION_ID`)
3. Static assignment parsing of `~/.config/yunxiao/env.zsh` (no shell execution)

### Optional workspace config (`.paseo/codeup.json`)

If you want a repository to auto-link a default AppStack app or explicit Codeup repository ID when no watched apps are configured yet, add an optional `.paseo/codeup.json` at the repo root:

```json
{
  "organizationId": "64f0a1b2c3d4e5f678901234",
  "repositoryId": "1234567",
  "app": "my-service"
}
```

## Development

```bash
npm install
npm run typecheck
paseo plugin install /absolute/path/to/paseo-codeup-panel
paseo plugin reload paseo-codeup-panel
```

## License

[MIT](LICENSE)
