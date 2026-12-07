## 2.0.1

- 首个 2.x 版本（版本号方案变更：此后版本号更新须经维护者确认，未确认时原地覆盖不再升号）。
- 汇总「注意项」状态同步修复：OverviewPanel 的插件异常计数原只认 `installed`，漏掉 bundle-only 模式的 `bundle-internal`——17 个内嵌组件被误计为异常（「总体状态=需要关注」「运行时插件=17」），与顶部「插件已装 17/17」不一致；现已把 `bundle-internal` 计入正常态。
- 吸收 1.3.5/1.3.6（未发布）的改动：宿主启动时自动修复 17 个内嵌组件的 profile 链接（Windows junction 免管理员）；客户端 bundle 现含该修复。

## 1.3.5

- **内嵌组件链接改为宿主启动时自动修复**（`healEmbeddedLinks`，随 bundle 启动钩子执行）：装完重启即生效，桌面端用户不再需要手动跑 `scripts/maintenance.mjs`；Windows 用 junction（免管理员），链接目标改绝对路径（junction 必需）。
- 保留 `scripts/maintenance.mjs` 作为手动收尾（幂等）；1.3.4 的手动步骤在桌面端一直没被可靠执行，是「装完仍然全部激活失败」的直接原因。

## 1.3.4

- Windows/桌面端安装修复：`scripts/maintenance.mjs` 在 win32 用 junction（免管理员权限，符号链接需提权）创建 17 个内嵌组件链接；支持 `DSH_PROFILE` 环境变量与 argv profile 参数（桌面端 profile 名为 `desktop`）。
- 背景：tgz 安装后若不跑收尾脚本，patch 行的 `@dsh-external/<名>` 包名在 profile 中无解析目标 → 全部插件激活失败（Windows 桌面端用户实测）。

# Changelog

## 1.3.3 — 2026-12-05

- **修复单包模式内嵌行加载（终版方案）**：宿主把 bundle patch 行中的 `file:` 相对路径按 `/` 解析（1.3.0 的 `file:./plugins/<名>` 与 1.3.1 的 `file:node_modules/@dsh-external/dsh-redteam-model/plugins/<名>` 均报 17 行 `ERR_MODULE_NOT_FOUND`）。改为**包名引用 + profile 符号链接**：patch 行恢复 `@dsh-external/<名>` 包名，安装脚本在 profile `node_modules/@dsh-external/` 为 17 个子插件建指向主包 `plugins/` 的符号链接——与原 17 包架构解析路径完全等价，稳定且可移植。预设平面内嵌引用（scanner-tools / semgrep-audit）仍按已装副本 `plugins/` 树改写为绝对 file: URL。

## 1.3.2 — 2026-12-05

- **管理界面精简**：PluginSection 不再渲染 bundle-internal 组件行（安装主包即全部自动就绪，无单独安装控件）；`buildStatus` 把 bundle-internal 计入 pluginsInstalled，概览从「插件已装 0/17」变为「17/17」。

## 1.3.1 — 2026-12-05

- 尝试 `file:node_modules/@dsh-external/dsh-redteam-model/plugins/<名>` 相对路径加载（1.3.0 的 `file:./plugins/<名>` 同样失败）——`file:` 相对路径方案被 1.3.3 的包名引用方案取代。

## 1.3.0 — 2026-12-05

- **单包模式（bundle-only）**：新增 `dsh.bundle.bundleOnly` 集合开关。开启后 17 个子插件不再作为独立包安装进 profile——预设行在部署时按 file: 路径直接从集合包自身的 `plugins/` 树解析（externalEntryMap 机制），管理界面从 ~28 条降为 11 条（1 个集合包 + 10 个 preset 行）。
  - manager：`pluginStatus` 对子插件报 `bundle-internal`（界面显示「内嵌于主包」）；`installOne`/`uninstallOne`/`updateOne` 拒绝单独管理子插件；`healPresetPlanePlugins`、`reconcileProfileBundles` 在单包模式下不再写子插件行。
  - deploy.mjs：patchProfile 在单包模式跳过子插件依赖登记。
- 客户端契约新增 `bundle-internal` 安装态（contracts/locales/PluginSection）。

## 1.2.1 — 2026-12-02

- **预设挂载失败修复**：宿主 `@deepseek-ai/dsh-tool-subagent-control@0.2.2-rc.5` 的包根入口已内置 `list-agents`/`wait-agent` 注册（src/index.ts 直接调用 registerListAgents/registerWaitAgent），但全部 10 个预设配置仍引用其子路径入口 `@deepseek-ai/dsh-tool-subagent-control/list-agents`——该子路径在宿主包的 exports 映射中不存在，条目无法解析导致「never started」，进而 10 个预设全部挂载失败（「加载失败」徽标）。删除全部 20 处冗余子路径行（cordis.patch.yml 10 行 + modes/*/agent.cordis.yml 10 处），能力由根入口 `tool-subagent-control` 提供，无功能损失。

# Changelog

## 1.2.0 — 2026-12-02

Deployment-layer hardening for the `.agent-presets` plane. The preset
declaration rows in `cordis.patch.yml` were already correct for DSH 0.2; the
failures lived in the deploy engine that copies mode directories into
`~/.dsh/.agent-presets`:

- **Foreign-entry conflicts are now reported by name.** A directory in
  `.agent-presets` written by another tool (for example a legacy preset left
  behind by an unrelated plugin) that occupies one of this package's mode ids
  used to be silently skipped as "existing entry". It now appears in the
  deploy detail as `skipped existing entries: <id> (existing entry — foreign or
  non-directory; move it aside to deploy)`, so the conflict is visible instead
  of invisible.
- **One broken mode no longer sinks the batch.** `deployModes` used to abort
  the whole deploy on the first mode whose copy failed; every other mode was
  left unrestored. Failures are now collected per mode and raised together as
  one `AggregateError` listing every offender, after the healthy modes have
  been deployed and their marker entries written.
- **Digest validation reports all offenders at once.** A packaged mode
  missing from `lib/mode-digests.json` (a broken build) now fails with every
  missing id in one message instead of only the first.
- Version metadata drift fixed: the description claimed "nine presets" while
  the package ships ten (asset-mapping was added after 1.1.2).

No preset composition, mode content, or runtime plugin behavior changed.

## 1.1.2

Original release (upstream, unmaintained since).
