# CodeUp 面板

CodeUp 面板在 Paseo 的工作区与侧边 Explorer 中提供只读面板，用于查看阿里云云效 Codeup 合并请求、代码评审意见，以及关注的 AppStack 研发流程进展。

## 主要功能

- 列出当前 Git 工作区对应的 Codeup MR，自动高亮匹配当前本地分支的合并请求，并支持按开启中、已合并、已关闭、全部筛选。
- 内联查看任意 MR 的 CR 详情，包括分支领先/落后提交数、冲突与合并卡点状态、评审人结论，以及行内评论、全局评论和嵌套回复。
- 支持一键把未解决或单条 CR 评论插入当前聚焦的 Agent 对话框；若无聚焦对话框则自动复制到剪贴板。
- 追踪关注的 AppStack 应用及其发布流程、各发布阶段最新一次执行的流水线 Job 步骤、耗时、近期运行记录与 AppStack 变更请求。

## 工作方式

服务端代码运行在 Paseo Daemon 主机上。它会在当前工作区执行只读 `git` 命令（`rev-parse`、`symbolic-ref`、`remote -v`）以识别 `codeup.aliyun.com` 远端与当前分支，检查可选的 `.paseo/codeup.json` 关联配置，并直接携带个人访问令牌请求云效 OpenAPI v1 接口（`https://openapi-rdc.aliyuncs.com`）。

## 配置说明

- 需要 Paseo `>=0.19.1`、Daemon 主机已安装 `git`，以及具备 Codeup、AppStack、Flow 只读权限的云效个人访问令牌（PAT）。
- 凭据读取优先级：插件设置页（`Settings > Plugins > CodeUp Panel`）→ Daemon 环境变量（`YUNXIAO_ACCESS_TOKEN`、`ALIBABA_CLOUD_YUNXIAO_ACCESS_TOKEN` 或 `YUNXIAO_TOKEN`）→ 静态解析 `~/.config/yunxiao/env.zsh`（不执行 shell 脚本）。
- 组织 ID 按插件设置、工作区 Git 远端或 `.paseo/codeup.json`、环境变量、`~/.config/yunxiao/env.zsh`、当前登录用户默认组织的顺序自动解析。
- 可在 AppStack 标签页或插件设置中随时勾选/取消关注的 AppStack 应用；未显式勾选时，若仓库存在 `.paseo/codeup.json` 则默认关联其中声明的应用。

## 能力边界与数据说明

- 对云效完全只读：不会执行评审通过、合并 MR、修改分支或触发 AppStack 部署等写操作。
- 网络外连仅访问 `https://openapi-rdc.aliyuncs.com`，通过 `x-yunxiao-token` 请求头鉴权。
- 访问令牌仅在 Daemon 主机读取，不会写入日志、不会在界面明文回显，也不会通过 RPC 返回前端。
- 点击「插入对话」仅把整理后的 CR 评论写入当前输入框草稿，只有在你手动发送后才会提交给对应的 Agent 模型提供方。
- 兼容 macOS、Linux、Windows、Web、iOS 与 Android 客户端。
