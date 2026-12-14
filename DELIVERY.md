# LevelDay 交付与人工验收清单

> 交付日期：2026-12-14 · 审查角色：独立 Code Reviewer

## 一、最终自检结果

| 护栏 | 命令 | 结果 |
| --- | --- | --- |
| 类型检查 | `npm run typecheck` | ✅ 0 error（TS strict） |
| 代码规范 | `npm run lint` | ✅ 0 error / 0 warning（`--max-warnings 0`） |
| 单元/集成测试 | `npm run test` | ✅ **154 passed / 25 files** |
| 生产构建 | `npm run build` | ✅ built（dist ≈ 224 kB JS / 11 kB CSS） |
| 端到端测试 | `npm run test:e2e` | ✅ **4 passed**（Chromium） |

代码审查：`src/` 内无 `any`、无调试日志、无硬编码密钥、无 TODO/FIXME。

## 二、本地启动方式

```bash
npm ci
npm run dev          # http://localhost:5173
```

## 三、三端打包命令

```bash
# Web / PWA
npm run build && npm run preview

# Windows 桌面（Tauri v2，需 rustup + MSVC + WebView2）
npm run tauri:dev
npm run tauri:build    # src-tauri/target/release/bundle/

# Android（Capacitor 7，需 Android Studio + JDK17）
npm run build && npx cap sync android && npm run cap:open
cd android && ./gradlew assembleDebug
```

## 四、已实现功能地图

| 模块 | 内容 |
| --- | --- |
| 领域层 | 里程碑/冲刺/行动模型、Zod 校验、经验等级公式、进度聚合、心流计时状态机、快照 Schema |
| 数据层 | Dexie 8 表、通用软删除仓储、目标/行动/进度/设置仓储、快照导出导入（覆盖/合并） |
| 平台层 | Web/Tauri/Capacitor 三端通知与文件导入导出、CORS 代理 HTTP |
| 控制台 | 今日焦点、本地规则 Next Action 推荐、连击与今日统计、导师入口 |
| 目标 | 里程碑/冲刺/行动 CRUD、详情页、关联与进度 |
| 日程 | 可插拔视图注册（今日 / 月历）、按日期归组、行动完成切换 |
| 心流 | 倒计时/正计时、白噪音（WebAudio 合成）、完成提示音、系统通知、中断原因记录与短语沉淀 |
| 成长 | 维度雷达/属性条、等级经验、连击、成就徽章 |
| 导师 | OpenAI/Anthropic/Gemini 适配器、Tavily 搜索、工具调用循环、提案卡片确认落库、会话持久化 |
| 设置 | 模型预设 CRUD、搜索配置、CORS 代理、主题三态、心流偏好、快照备份恢复 |

## 五、建议人工重点手测路径

1. **首次使用**：清空 IndexedDB → 控制台空态引导是否可达目标创建；主题切换（浅/深/跟随系统）是否即时生效且刷新后保持。
2. **目标链路**：新建里程碑 → 详情新建冲刺 → 添加行动（设优先级/预计时长/日期）→ 回到日程按日期查看 → 完成行动看经验与属性是否增长、连击是否推进。
3. **心流闭环**：绑定行动开始专注 → 暂停/继续 → 不足 5 分钟完成是否不计经验 → 放弃时勾选中断原因是否写入统计并在设置中沉淀短语；开声音听白噪音与结束提示音；允许通知后是否收到系统通知。
4. **成长面板**：多次完成不同属性行动后雷达图与属性条是否同步；达标是否解锁成就。
5. **导师（Mock）**：无 API Key 时应提示配置；配置 OpenAI 兼容端点后对话，提案卡片默认全选、取消某项后点「应用选中提案」只写入选中项；刷新后会话历史仍在。
6. **快照**：导出含/不含密钥两种 JSON，再用「全量覆盖」与「合并」分别导入，核对条数与设置（含主题、预设）。
7. **三端**：Tauri 桌面端窗口尺寸/通知/文件对话框；Android 真机返回键、通知权限、文件分享。

## 六、已知限制（非缺陷）

- AI 与搜索在开发/测试阶段全部使用 Mock，真实调用需用户在设置页填入自己的 Key 与端点。
- Tauri 原生编译与 Android Gradle 编译需本机安装对应工具链，本仓库提供完整配置但未在本机执行原生构建。
- 未实现（符合 Non-Goals）：账号登录、云同步后端、金币商店、失败惩罚机制。
