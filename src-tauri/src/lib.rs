mod ai_format;
mod audio;
mod commands;
mod export;
mod model_filter;
mod models;
mod providers;
mod ssml;
mod storage;
mod updates;

use storage::AppState;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let state = AppState::new(app.handle()).map_err(|e| {
                eprintln!("SoundPage initialization failed: {e}");
                Box::<dyn std::error::Error>::from(e)
            })?;
            app.manage(state);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::bootstrap,
            commands::list_projects,
            commands::create_project,
            commands::save_project,
            commands::duplicate_project,
            commands::delete_project,
            commands::save_settings,
            commands::provider_catalog_command,
            commands::synthesize_line,
            commands::auto_trim_line,
            commands::list_provider_models,
            commands::github_contributors,
            commands::render_project,
            commands::cancel_render,
            commands::import_intro_music,
            commands::import_prompt_audio,
            commands::preview_builtin_music,
            commands::transcribe_recording,
            commands::ai_format_text,
            updates::check_for_update,
            updates::download_update,
        ])
        .run(tauri::generate_context!())
        .expect("error while running SoundPage");
}
