# LevelDay

本地优先的目标管理与心流专注应用：**里程碑 → 冲刺 → 行动** 三层拆解，配合心流计时、成长曲线与 AI 导师。所有数据保存在本机 IndexedDB，不上云、不需要账号。

## 技术栈

| 层次 | 选型 |
| --- | --- |
| UI | React 19 + TypeScript(strict) + Vite 6 + Tailwind CSS 4 + shadcn 风格组件 |
| 数据 | Dexie 4 + dexie-react-hooks（IndexedDB） |
| 校验 | Zod 3 |
| 桌面 | Tauri v2（HTTP / 通知 / 对话框 / 文件系统插件） |
| 移动 | Capacitor 7（Android） |
| 测试 | Vitest 3 + jsdom + fake-indexeddb；Playwright（E2E） |

## 目录结构

```
src/
├─ domain/      纯领域模型：类型、Zod schema、经验/等级、进度、心流计时、工厂
├─ db/          Dexie 数据库、仓储层（Repository）、快照服务
├─ platform/    三端能力抽象：通知、文件导入导出、HTTP（Web 走 CORS 代理）
├─ services/    LLM 适配器（OpenAI/Anthropic/Gemini）、搜索（Tavily）、导师引擎
├─ features/    页面：控制台 / 目标 / 日程 / 心流 / 成长 / 导师 / 设置
├─ components/  主题、布局与基础 UI 组件
└─ utils/       通用工具（ID、日期、样式合并）
src-tauri/      Tauri v2 桌面壳（Cargo.toml / tauri.conf.json / capabilities）
android/        Capacitor Android 工程
e2e/            Playwright 端到端用例
```

## 快速开始

```bash
npm ci
npm run dev          # http://localhost:5173
```

## 质量护栏

```bash
npm run typecheck    # tsc -b --noEmit
npm run lint         # eslint --max-warnings 0
npm run test         # vitest run（单元/集成测试）
npm run build        # tsc -b && vite build
npm run test:e2e     # playwright test（首次需 npx playwright install chromium）
npm run check        # 一次跑完 typecheck + lint + test + build
```

## 三端打包

### 1. Web（PWA 静态站点）

```bash
npm run build        # 产物在 dist/
npm run preview      # 本地预览构建产物
```

将 `dist/` 部署到任意静态服务器即可。路由使用 HashRouter，无需服务端重写规则。

### 2. Windows 桌面（Tauri v2）

前置：安装 [Rust 工具链](https://rustup.rs)（含 MSVC 工具链）与 WebView2 运行时。

```bash
npm run tauri:dev      # 开发模式（热更新）
npm run tauri:build    # 生成安装包，产物在 src-tauri/target/release/bundle/
```

- 插件已在 `src-tauri/src/lib.rs` 注册：`http`、`notification`、`dialog`、`fs`；
- 权限声明在 `src-tauri/capabilities/default.json`；
- 应用标识 `com.levelday.app`，窗口 1200×800，最小 960×640。

### 3. Android（Capacitor 7）

前置：安装 Android Studio（含 SDK 与 JDK 17+）。

```bash
npm run build
npx cap sync android      # 同步 Web 产物与插件
npm run cap:open          # 打开 Android Studio 编译 / 真机调试
```

命令行打包 APK：

```bash
cd android && ./gradlew assembleDebug
# 产物：android/app/build/outputs/apk/debug/app-debug.apk
```

配置见 `capacitor.config.ts`（appId `com.levelday.app`，webDir `dist`，本地通知图标与强调色）。

> 说明：本仓库已生成 `android/` 工程骨架并同步 3 个 Capacitor 插件。Tauri 原生编译需要本机 Rust 工具链，未安装时 `npm run tauri:build` 会提示安装 rustup；Web 端与单元/E2E 测试不依赖任何原生工具链。

## 数据与隐私

- 全部数据存于浏览器/WebView 的 IndexedDB（库名 `levelday`）；
- 「设置 → 快照」可导出 JSON 备份或导入恢复（覆盖 / 合并两种策略）；
- AI 与搜索 API Key 仅保存在本机设置表，导出快照时默认抹除（`includeSecrets: false`）。

## 领域概念

里程碑（Milestone）→ 冲刺（Sprint）→ 行动（Action）；心流模式（FlowSession）；控制台（Console）；导师（Coach）；快照（Snapshot）。
[![Release](https://img.shields.io/github/v/release/luvistiu-lab/levelday)](https://github.com/luvistiu-lab/levelday/releases) [![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)

## 许可证

本项目采用 [MIT License](./LICENSE) 发布，版权归 Jaeyun Lee (luvistiu-lab) 所有。
