//! LevelDay 桌面端入口：注册 HTTP / 通知 / 对话框 / 文件系统插件。
//! 前端通过 `src/platform/platformService.ts` 与 `httpService.ts` 动态调用这些能力。

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .run(tauri::generate_context!())
        .expect("error while running LevelDay");
}
