# PLAN.md - LevelDay 分步开发计划与验收清单

> 状态说明：`[ ]` 未开始 | `[~]` 进行中 | `[x]` 已完成（必须通过全部验收标准）

## Phase 1：工程地基、领域模型与核心纯算法
- [x] **Task 1.1：初始化工程与质量护栏**
  - 初始化 Vite + React + TypeScript (`strict: true`) + Tailwind CSS + shadcn/ui。
  - 配置 ESLint、Vitest、Playwright，在 `package.json` 中配齐 `typecheck`、`lint`、`test`、`test:e2e`、`build` 脚本。
  - **验收标准**：`typecheck`、`lint`、`test`、`build` 全部 0 报错通过。
- [x] **Task 1.2：领域模型、Zod Schema 与游戏化/推荐纯算法**
  - 在 `src/domain/` 实现所有实体类型、软删除约定与 Zod Schema（含 `SnapshotSchema`）。
  - 实现 `gamification.ts`（前快后稳升级曲线、行动/心流 EXP 计算、满 5 分钟有效门槛、取消勾选原路扣除总 EXP 与维度 EXP、连击与成就判定）。
  - 实现 `recommendation.ts`（综合截止时间、优先级、预计耗时的本地 Next Action 排序算法）。
  - **验收标准**：Vitest 单元测试 100% 覆盖上述纯算法与边界条件（含防刷分回退、不足 5 分钟不计分、无每日上限）。
- [x] **Task 1.3：Dexie 本地数据库、Repository 与快照服务**
  - 在 `src/db/` 配置 8 张核心表及索引，实现带软删除过滤的 Repository 层。
  - 实现 `snapshotService.ts`：导出带 `schemaVersion` 的 JSON；导入前执行 Zod 校验，支持「全量覆盖恢复」与「按 ID 智能合并」。
  - **验收标准**：编写 Vitest 测试覆盖 CRUD 软删除、快照导出、非法 JSON 拦截、覆盖恢复与智能合并。

## Phase 2：跨平台隔离层与全局极简微游戏 UI 骨架
- [x] **Task 2.1：平台隔离层（`PlatformService` & `HttpService`）**
  - 抽象并实现系统通知、文件导出/导入及统一 HTTP 请求层（自动识别 Web / Tauri / Capacitor 环境，Web 端支持可选 CORS Proxy 前缀）。
  - **验收标准**：单元测试验证环境分发与 CORS Proxy URL 拼接逻辑。
- [x] **Task 2.2：主题系统与响应式全局布局**
  - 实现跟随系统自动切换浅色/深色主题 + 手动覆盖开关。
  - 搭建极简现代 + 微游戏化风格的全局布局（桌面端左侧导航 + 移动端底部导航）、ErrorBoundary 与 Toast 反馈系统。
  - **验收标准**：桌面端与移动端视口无溢出、无错位，主题切换生效。

## Phase 3：核心业务模块（目标、日程、控制台、心流、成长）
- [x] **Task 3.1：里程碑与冲刺看板 + 详情页**
  - 实现混合层级看板（Sprint 必属 Milestone；进度条由下级自动汇总）。
  - 实现详情页：基础进度区（含截止日期与倒计时）+ 扩展信息区（Markdown 笔记、参考链接、复盘记录）。
  - **验收标准**：创建里程碑 → 挂载冲刺 → 挂载行动 → 勾选行动后进度条自动联动更新，刷新持久化。
- [x] **Task 3.2：日程管理与可插拔视图架构**
  - 实现 `ScheduleViewRegistry` 插件化视图注册机制。
  - 交付 MVP 视图：**今日视图** 与 **月历视图**，支持行动的完整 CRUD、自由关联冲刺/能力维度、完成与取消勾选（触发原路 EXP 增减）。
  - **验收标准**：今日与月历视图数据实时同步；取消勾选行动准确回退总经验与维度经验。
- [x] **Task 3.3：心流模式（Flow）与专注辅助**
  - 实现标准倒计时与正计时模式（基于时间戳防切后台漂移），支持绑定行动。
  - 实现极简白噪音开关、完成提示音与跨端系统通知。
  - 实现中途放弃时的轻量**中断原因记录**（预设标签 + 自定义短语），满 5 分钟有效结算 EXP 与专注时长。
  - **验收标准**：计时与 5 分钟门槛逻辑通过单元测试；中断记录正确落库。
- [x] **Task 3.4：控制台（Console）与成长面板（Growth）**
  - 实现控制台：手动「今日焦点」管理 + 本地规则「Next Action」置顶推荐（附一键进入心流）+ 唤起导师入口。
  - 实现多维能力面板（支持用户自定义维度、雷达图与属性条切换）、连击展示与轻量成就徽章解锁提示。
  - **验收标准**：所有数据由 `useLiveQuery` 实时驱动，零手动刷新延迟。

## Phase 4：多协议 AI 导师（Coach）与联网搜索
- [x] **Task 4.1：三大原生 LLM 协议适配器与 Tavily 搜索适配器**
  - 实现统一 `LLMProvider` 接口及三大原生适配器：**OpenAI 兼容**、**原生 Gemini**、**原生 Anthropic**（均支持 SSE 流式输出与 Tool Calling）。
  - 实现 `SearchProvider` 接口及 **Tavily** 适配器。
  - **验收标准**：编写 Vitest Mock 测试，验证三大协议的请求构造、流式分片解析、Tool Call 解析及异常降级。
- [x] **Task 4.2：导师读写分离引擎与提案卡片 UI**
  - 实现 `coachEngine.ts`：只读工具静默执行回传；写入/变更工具拦截、Zod 校验并生成**结构化提案卡片**。
  - 实现导师界面：对话流、输入框三态联网开关（关闭 / 自动默认 / 强制本次联网）、提案卡片（支持勾选、微调字段、确认写入 Dexie 事务）。
  - 覆盖四大场景：目标拆解、动态排期、自动复盘（读取行动/心流/中断记录）、全库数据操作。
  - **验收标准**：Mock 测试覆盖只读自动执行、写入拦截、用户确认后落库、拒绝写入不污染数据库。
- [x] **Task 4.3：设置中心与快照管理页**
  - 实现多组 LLM 模型预设管理（增删改、切换激活、测试连接）、Tavily 配置、Web CORS Proxy 配置、主题与偏好设置。
  - 接入快照导出与 Zod 校验导入（覆盖 / 智能合并）。
  - **验收标准**：未配置任何 API 时离线功能 100% 正常；配置持久化。

## Phase 5：Playwright E2E 测试与三端打包配置
- [x] **Task 5.1：Playwright 端到端自动化测试**
  - 编写覆盖核心用户路径的 E2E 测试：
    1. 创建里程碑与冲刺并关联行动；
    2. 执行心流模式与中断原因记录；
    3. 导师（Mock 响应）提案卡片勾选确认写入；
    4. 快照导出与导入恢复。
  - **验收标准**：`npm run test:e2e` 全部通过。
- [x] **Task 5.2：Windows（Tauri v2）与 Android（Capacitor）打包配置**
  - 初始化并配置 `src-tauri/`（含原生 HTTP 与通知插件配置）与 Capacitor `android/` 工程配置。
  - 在 `README.md` 中写明 Web、Windows、Android 三端构建与调试命令。
  - **验收标准**：Web 生产构建通过，三端配置文件完整无语法错误。

## Phase 6：最终自检与人工验收交付
- [x] **Task 6.1：全量护栏复核与交付报告**
  - 运行全量 `typecheck`、`lint`、`test`、`test:e2e`、`build`。
  - 审查代码确保无 `any` 滥用、无硬编码密钥、无残留调试日志。
  - 输出 `PROGRESS.md` 最终交付报告与人工验收指引。
