mod backup;
mod commands;
mod domain;
mod export;
mod media;
mod notes;
mod storage;

use tauri::Manager;

use media::ImageStore;
use notes::NotesSettings;
use storage::Storage;

/// SurrealDB recurses deeply while parsing and planning queries, which
/// overflows tokio's default 2 MiB worker stacks in unoptimised builds.
const WORKER_STACK_SIZE: usize = 16 * 1024 * 1024;

pub fn run() {
    let runtime = tokio::runtime::Builder::new_multi_thread()
        .enable_all()
        .thread_stack_size(WORKER_STACK_SIZE)
        .build()
        .expect("error while starting the async runtime");
    tauri::async_runtime::set(runtime.handle().clone());

    tauri::Builder::default()
        // The folder dialog for exports.
        .plugin(tauri_plugin_dialog::init())
        // Checks GitHub Releases for a newer signed version and installs it.
        .plugin(tauri_plugin_updater::Builder::new().build())
        // Restarts the app after an update was installed.
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            let data = app.path().app_data_dir()?;
            // A restore that was prepared is applied before the database opens.
            std::fs::create_dir_all(&data)?;
            backup::apply_pending_restore(&data)?;
            let storage = tauri::async_runtime::block_on(Storage::open(&data.join("db")))?;
            app.manage(storage);
            app.manage(ImageStore::open(&data.join("images"))?);
            app.manage(NotesSettings::open(&data.join("settings.json")));
            app.manage(backup::BackupService::default());
            tauri::async_runtime::spawn(commands::backup::run_scheduler(app.handle().clone()));
            Ok(())
        })
        // Serves stored images to the WebView, and nothing else.
        .register_uri_scheme_protocol(media::SCHEME, |context, request| {
            let name = request.uri().path().trim_start_matches('/');
            let image = context
                .app_handle()
                .try_state::<ImageStore>()
                .and_then(|images| images.read(name));

            match image {
                Some((bytes, mime)) => tauri::http::Response::builder()
                    .header("Content-Type", mime)
                    .header("Cache-Control", "private, max-age=31536000, immutable")
                    .body(bytes),
                None => tauri::http::Response::builder()
                    .status(404)
                    .body(Vec::new()),
            }
            .expect("a response with static headers is valid")
        })
        .invoke_handler(tauri::generate_handler![
            commands::app::app_info,
            commands::pages::list_pages,
            commands::pages::create_page,
            commands::pages::rename_page,
            commands::pages::set_favorite,
            commands::pages::update_appearance,
            commands::pages::set_banner_position,
            commands::pages::set_lock,
            commands::pages::move_page,
            commands::pages::delete_page,
            commands::databases::create_database,
            commands::databases::load_database,
            commands::databases::open_notes_database,
            commands::databases::create_property,
            commands::databases::update_property,
            commands::databases::list_rows,
            commands::databases::create_row,
            commands::databases::move_row,
            commands::databases::move_row_out,
            commands::databases::set_cell,
            commands::databases::delete_property,
            commands::databases::delete_select_option,
            commands::databases::change_property_type,
            commands::databases::list_incoming_relations,
            commands::blocks::load_blocks,
            commands::blocks::save_blocks,
            commands::images::save_image,
            commands::images::download_image,
            commands::links::list_backlinks,
            commands::search::search,
            commands::export::export_page,
            commands::export::export_all,
            commands::views::create_view,
            commands::views::update_view,
            commands::views::delete_view,
            commands::notes::get_notes_folder,
            commands::notes::set_notes_folder,
            commands::notes::clear_notes_folder,
            commands::notes::list_notes,
            commands::notes::read_note,
            commands::notes::create_note,
            commands::notes::save_note,
            commands::notes::rename_note,
            commands::notes::delete_note,
            commands::backup::get_backup_settings,
            commands::backup::set_backup_settings,
            commands::backup::create_backup,
            commands::backup::list_backups,
            commands::backup::inspect_backup,
            commands::backup::restore_backup,
            commands::backup::restore_backup_to_folder,
            commands::backup::backup_status,
            commands::backup::restart_app,
            commands::trash::list_trash,
            commands::trash::restore_page,
            commands::trash::delete_page_permanently,
            commands::trash::empty_trash,
            commands::trash::get_trash_settings,
            commands::trash::set_trash_retention,
            commands::trash::list_page_versions,
            commands::trash::load_page_version,
            commands::trash::restore_page_version,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
