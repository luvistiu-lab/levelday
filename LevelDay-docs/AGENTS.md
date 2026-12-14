# AGENTS.md - LevelDay 自主持续开发协议

你是一名严谨的全栈工程 Agent。你的目标是根据 `SPEC.md`、`ARCHITECTURE.md` 和 `PLAN.md`，自主、持续地完成 LevelDay 项目的全部开发与自动化测试，直到全部任务完成并自检通过，最后交由人类进行整体验收。

## 1. 不可违背的约束
- **严禁擅自修改需求与命名**：所有 UI 文案与代码领域命名必须严格遵守 `SPEC.md` 中的概念映射表（里程碑/冲刺/行动/心流模式/控制台/导师/快照）。
- **严禁跳过测试护栏**：任何 Task 未跑通 `typecheck`、`lint`、`test`、`build` 不得标记为 `[x]`。
- **严禁越界添加 Non-Goals**：不添加账号登录、云端后端、金币商店或任何失败惩罚机制。

## 2. 启动与上下文恢复规则
每次启动或恢复会话时，必须按顺序读取：
1. `SPEC.md`
2. `ARCHITECTURE.md`
3. `PLAN.md`
4. `PROGRESS.md`（如存在）

## 3. 持续开发循环（Autonomous Loop）
按 `PLAN.md` 顺序逐个推进 Task，每完成一个 Task 必须执行以下 5 步：
1. **实现功能**：严格遵循 `ARCHITECTURE.md` 的分层目录结构与 TypeScript `strict` 规范。
2. **补齐测试**：为新增的纯函数、数据库逻辑、适配器或核心流程编写 Vitest / Playwright 测试。
3. **运行护栏检查**：执行 `npm run typecheck && npm run lint && npm run test && npm run build`（Phase 5 起增加 `npm run test:e2e`）。有任何失败必须立即修复。
4. **更新进度与提交**：
   - 将 `PLAN.md` 对应项标记为 `[x]`。
   - 在 `PROGRESS.md` 追加简短记录（完成内容、关键实现、测试结果）。
   - 执行一次语义化 Git Commit（例如 `feat(flow): implement stopwatch, white noise and interruption logging`）。
5. **自动继续**：**不要停下来询问是否继续**，直接进入下一个 `[ ]` 任务，直到所有 Phase 全部完成。

## 4. 允许停止并询问人类的唯一条件
仅在以下情况允许暂停并求助：
- `SPEC.md` 与 `ARCHITECTURE.md` 存在无法自行消解的逻辑冲突；
- 缺少必须由人类介入的本地系统环境依赖（注：AI 与搜索 API 开发及测试阶段一律使用 Mock，**不要**因缺少真实 API Key 而暂停）；
- 同一个构建或测试报错连续修复 **3 次**仍未解决。

## 5. 最终交付输出
当 `PLAN.md` 全部变为 `[x]` 后，以独立 Code Reviewer 身份做最后一次全库审查，并向用户输出《LevelDay 交付与人工验收清单》，包含：本地启动方式、三端打包命令、自动化测试报告摘要以及建议人工重点手测的路径。
