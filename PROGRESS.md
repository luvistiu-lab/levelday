# PROGRESS.md - LevelDay 开发进度

> 更新时间：2026-12-14
> 依据：`SPEC.md`、`ARCHITECTURE.md`、`PLAN.md`
> 状态：**PLAN 全部 15 项已勾选，Phase 1–6 完成，1.0.0 已出三端产物**

---

## 1. 【已完成】

### Phase 1 — 基础与数据层
- 工程骨架：React 19 + TypeScript(strict) + Vite 6 + Tailwind CSS 4 + shadcn/ui 风格组件；路径别名 `@/`。
- 领域模型（`src/domain/`）：里程碑 / 冲刺 / 行动 / 属性 / 心流会话 / 成就 / 设置的类型、Zod Schema 与工厂函数；纯函数化的经验曲线、等级、连续打卡、成就判定、进度计算。
- 本地存储（`src/db/`）：Dexie 4 数据库 `levelday`（8 张表），`EntityRepository` 基类（软删除 / 时间戳保护），目标、行动、进度、设置的仓储；完成行动的事务内结算（经验 + 属性成长 + 等级提升 + 成就解锁）。
- 快照（`src/db/snapshotService.ts`）：整库 JSON 导出 / 解析 / 导入，覆盖与合并两种策略，默认剔除 API Key。

### Phase 2 — 平台层与应用外壳
- `src/platform/`：`PlatformService`（通知 / 文件导出导入）与 `HttpService`（Tauri 直连、Web 走可配置 CORS 代理），运行时平台探测。
- 主题：`ThemeProvider` + `useTheme`，system / light / dark 三态，`data-theme` + `dark` class 单一真相源。
- 布局：桌面左侧导航 + 移动底部 Tab，7 个页面路由（控制台 / 目标 / 日程 / 心流 / 成长 / 导师 / 设置），HashRouter、ErrorBoundary、Toaster。

### Phase 3 — 核心功能
- 目标页：里程碑 → 冲刺 → 行动三层管理与进度条、链接与复盘。
- 日程页、控制台：今日待办、进行中心流、里程碑/冲刺进度总览。
- 心流：倒计时 / 正计时、休息阶段、白噪音（白噪音 / 雨声 / 棕噪音，WebAudio 合成）、中断标签与中断记录、≥5 分钟才计有效时长。
- 成长页：经验曲线、等级、属性雷达、连续打卡、成就墙。

### Phase 4 — AI 导师与设置
- `src/services/llm/`：OpenAI 兼容 / Anthropic / Gemini 三种协议适配，统一流式事件，SSE 解析（含跨 chunk 缓冲与流末 tool_call 冲刷修复）；Mock 提供者用于离线演示与测试。
- `src/services/search/`：Tavily 搜索适配器（开发与测试阶段走 Mock）。
- `src/services/coach/`：只读工具自动执行、写入工具转为"提案卡"由用户确认后落库（proposalExecutor），系统提示词注入领域知识与当前数据。
- 设置页：模型预设与 Key、搜索配置、CORS 代理、心流偏好、快照导入导出、数据清理。

### Phase 5 — 端到端测试与三端打包
- Playwright：4 条核心链路（目标链路 / 心流放弃 / 导师 Mock 提案 / 快照导入导出），桌面与移动两套 project。
- Tauri v2：`src-tauri/`（lib `levelday_lib`，注册 http / notification / dialog / fs 插件，identifier `com.levelday.app`），图标整套生成。
- Capacitor 7：`android/` 工程，同步 filesystem / local-notifications / share 三插件，`local.properties` 指向本机 SDK（已忽略提交）。

### Phase 6 — 全库审查与交付
- 审查：`src` 无 `any`、无 console 调试残留、无硬编码 Key、无 TODO 占位。
- 全量护栏 `npm run check`：typecheck / lint(max-warnings 0) / vitest **154 用例 25 文件** / build 全绿；E2E 4/4 通过。
- 交付文档：`README.md`、`DELIVERY.md`（启动方式、三端打包命令、测试摘要、人工手测路径）。

### 1.0.0 打包产物（本机实测）
| 产物 | 路径 | 体积 |
|---|---|---|
| Windows 桌面可执行 | `src-tauri/target/release/levelday.exe` | 11.73 MB |
| NSIS 安装包 | `src-tauri/target/release/bundle/nsis/LevelDay_1.0.0_x64-setup.exe` | 3.23 MB |
| MSI 安装包 | `src-tauri/target/release/bundle/msi/LevelDay_1.0.0_x64_en-US.msi` | 4.46 MB |
| Android 调试包 | `android/app/build/outputs/apk/debug/app-debug.apk` | 4.3 MB |

### 本机开发环境（构建验证用）
Rust 1.100.1、MSVC 14.44 + Windows SDK 10.0.26100、JDK 21、Android SDK 35 / build-tools 35.0.0、Gradle，均安装在 `D:\Apps` 各自的子目录下。

---

## 2. 【待补充】

PLAN.md 15 项已全部 `[x]`，无未完成任务。

后续增量需求（新功能、体验优化、issue 修复）通过 GitHub Issues 跟踪，按同一开发循环推进。

---

## 3. 【下一步】

1.0.0 已交付。下一里程碑：按你的实际使用反馈定义 1.1 范围（候选：行动重复周期、统计图表增强、导师多轮上下文持久化、数据增量备份）。

---

## 4. 开发循环（协作约定）

实现 → 补测试 → `npm run check`（typecheck + lint + test + build）全绿 → `npm run test:e2e` → 更新 PLAN / PROGRESS → 语义化 commit → 继续下一项。
任何 Task 未跑通护栏不标记 `[x]`；不引入账号系统、云端后端、金币商店或失败惩罚机制。

---

## 5. 变更记录

- **2026-12-14** 发布 1.0.0：三端产物打齐，仓库公开。
- **2026-12-14** 修复 `PROGRESS.md` 混合编码问题（旧版本尾部 190 个非 UTF-8 字节导致 GitHub 页面乱码），整份文件重写为纯 UTF-8 并同步为当前真实进度。
