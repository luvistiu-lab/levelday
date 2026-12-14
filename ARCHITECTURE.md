# ARCHITECTURE.md - LevelDay 技术架构与工程规范

## 1. 全平台技术栈（Web 核心 + 轻量原生壳）
- **核心业务与 UI**：React 18/19 + TypeScript（`strict: true`）+ Vite + Tailwind CSS + shadcn/ui + `lucide-react`
- **本地数据库**：IndexedDB（通过 `Dexie.js` 封装），结合 `dexie-react-hooks`（`useLiveQuery`）实现响应式数据更新
- **运行时校验**：`Zod`（用于快照导入校验、LLM Tool Calling 参数校验、表单校验）
- **独立端打包**：
  - **Web**：标准静态构建（`dist/`），响应式适配桌面与移动端浏览器
  - **Windows 独立端**：Tauri v2（`src-tauri/`，原生 WebView2）
  - **Android 独立端**：Capacitor（`android/`，调用原生通知、音频焦点与文件导出能力）
- **自动化测试护栏**：
  - **单元测试**：`Vitest` + `@testing-library/react`
  - **端到端测试**：`Playwright`

## 2. 目录结构规范
严禁将业务逻辑、网络请求或数据库操作直接堆砌在 UI 组件中，必须按以下分层隔离：

```text
src/
├── domain/                  # 纯 TypeScript 领域模型、Zod Schema 与纯算法（无 React/DB 依赖）
│   ├── types.ts             # 实体类型定义
│   ├── schemas.ts           # Zod 运行时校验 Schema（含 Snapshot Schema）
│   ├── gamification.ts      # 升级曲线、EXP 计算、撤销回退、连击与成就判定
│   └── recommendation.ts    # 本地 Next Action 推荐排序算法
├── db/                      # Dexie 数据库定义、Repository 与快照服务
│   ├── database.ts          # 表结构与索引定义
│   ├── repositories/        # 各实体 CRUD（统一处理软删除与事务）
│   └── snapshotService.ts   # 快照导出、Zod 校验、全量覆盖与按 ID 智能合并
├── platform/                # 跨平台隔离层（屏蔽 Web / Tauri / Capacitor 差异）
│   ├── types.ts             # PlatformService & HttpService 接口定义
│   ├── platformService.ts   # 统一封装系统通知、文件导出/导入
│   └── httpService.ts       # Tauri/Capacitor 原生 HTTP；Web 直连 + 可选 CORS Proxy
├── services/                # 外部与媒体服务层
│   ├── llm/                 # 多原生 LLM 协议适配器（LLMProvider）
│   │   ├── types.ts         # 统一消息流、SSE 流式输出与 Tool Calling 内部格式
│   │   ├── openaiAdapter.ts
│   │   ├── geminiAdapter.ts
│   │   ├── anthropicAdapter.ts
│   │   └── coachEngine.ts   # 导师读写分离 Tool Calling 调度引擎
│   ├── search/              # 可切换搜索适配器（SearchProvider）
│   │   ├── types.ts
│   │   └── tavilyAdapter.ts
│   └── audio/               # 极简白噪音与提示音合成/播放服务
├── features/                # 业务功能模块
│   ├── console/             # 控制台（今日焦点、Next Action、成长概览）
│   ├── goals/               # 里程碑与冲刺看板 + 详情页（Markdown 笔记/链接/复盘）
│   ├── schedule/            # 日程模块 + 可插拔视图注册表（今日视图、月历视图）
│   ├── flow/                # 心流模式（倒计时/正计时、白噪音、中断原因记录）
│   ├── growth/              # 多维能力面板（雷达图/属性条）与成就徽章
│   ├── coach/               # 导师对话界面、三态搜索开关、提案卡片
│   └── settings/            # 多模型预设、Tavily、CORS Proxy、主题、快照管理
├── components/              # shadcn/ui 基础组件与全局布局组件（含 ErrorBoundary）
└── utils/                   # 日期处理、UUID 生成等纯工具函数
```

## 3. 数据库表结构与云存档预留约定
### 3.1 通用实体基类（云存档预留）
所有业务实体必须包含以下字段：
- `id: string`（UUID v4）
- `createdAt: number`（Unix 毫秒时间戳）
- `updatedAt: number`（Unix 毫秒时间戳）
- `deletedAt: number | null`（软删除时间戳，未删除为 `null`，所有常规查询默认过滤 `deletedAt === null`）

### 3.2 核心数据表（Dexie Tables）
1. `milestones`：里程碑（含 Markdown 笔记、参考链接、复盘记录、截止日期）
2. `sprints`：冲刺（必含 `milestoneId`，含笔记、链接、复盘、截止日期）
3. `actions`：行动（可选 `sprintId`、可选 `attributeId`、优先级、预计耗时、今日焦点标记、`awardedExp`）
4. `focusSessions`：心流记录（模式、绑定 `actionId`、开始/结束时间、有效时长、是否完成、中断原因标签与短语、`awardedExp`）
5. `attributes`：用户自定义多维能力（名称、图标、颜色、累计经验值）
6. `achievements`：成就徽章状态（徽章 ID、解锁时间）
7. `aiConversations`：导师对话历史与挂起/已确认的提案记录
8. `settings`：全局偏好、多组 LLM 预设、Search 配置、可选 CORS Proxy

## 4. 导师读写分离 Tool Calling 架构
- **只读类工具**（如 `query_milestones`, `query_sprints`, `query_actions`, `get_flow_analytics`, `web_search`）：由 `coachEngine` 自动静默执行，将结构化 JSON 结果回传给当前 `LLMProvider` 继续推理。
- **写入/变更类工具**（如 `propose_create_milestone`, `propose_create_sprint`, `propose_create_action`, `propose_update_action`, `propose_delete_entity`）：
  - `coachEngine` 拦截执行，使用 `Zod` 校验工具参数。
  - 将合法提案转为 `ProposalCard` 对象挂起在消息流中，向模型返回“已生成提案等待用户确认”。
  - 用户在 UI 勾选/微调并点击确认后，由 Repository 在 Dexie 事务中统一写入。

## 5. 代码质量与自动化验收命令
- 严禁使用 `any`（需用 `unknown` + `Zod` 收窄类型）。
- 根组件必须包裹 `ErrorBoundary`；所有异步 I/O、网络与解析逻辑必须有完整错误处理与用户 Toast 反馈。
- 每次任务完成必须全部通过以下护栏命令：
  - `npm run typecheck`（`tsc --noEmit`）
  - `npm run lint`
  - `npm run test`（Vitest）
  - `npm run build`
- 核心链路完成后必须通过：`npm run test:e2e`（Playwright）
