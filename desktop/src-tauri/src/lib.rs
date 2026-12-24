mod commands;
mod db;
mod error;
mod grpc;
mod nest;

use tauri::Manager;

use commands::*;
use db::Db;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default();

    // Must be registered first so a second launch exits early and focuses the existing window.
    #[cfg(desktop)]
    {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }));
    }

    builder
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let data_dir = app
                .path()
                .app_data_dir()
                .map_err(|e| format!("app data dir: {e}"))?;
            let database = Db::open(data_dir).map_err(|e| e.to_string())?;
            app.manage(database);
            app.manage(WsHub::new());
            app.manage(HttpRequestHub::new());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_session,
            login,
            logout,
            test_connection,
            sync_now,
            sync_upload,
            clear_local_cache,
            list_local_workspaces,
            list_local_projects,
            get_local_tree,
            get_interface,
            list_local_environments,
            list_local_variables,
            get_env_vars,
            get_active_context,
            set_active_context,
            create_local_workspace,
            update_local_workspace,
            delete_local_workspace,
            create_local_project,
            update_local_project,
            delete_local_project,
            create_local_folder,
            create_local_interface,
            update_local_interface,
            parse_proto_source,
            import_grpc_proto,
            invoke_grpc,
            export_apinest,
            preview_import,
            import_apinest,
            save_json_file,
            reorder_local_interfaces,
            move_reorder_local_interfaces,
            list_local_folders,
            rename_local_folder,
            get_folder_settings,
            update_folder_settings,
            delete_local_folder,
            rename_local_interface,
            delete_local_interface,
            create_local_environment,
            update_local_environment,
            delete_local_environment,
            create_local_variable,
            update_local_variable,
            delete_local_variable,
            list_system_dictionaries,
            list_workspace_dictionaries,
            create_workspace_dictionary,
            update_workspace_dictionary,
            delete_workspace_dictionary,
            import_system_dictionary,
            send_http_request,
            send_socket_request,
            cancel_http_request,
            ws_connect,
            ws_send,
            ws_disconnect,
            list_request_history,
            get_setting_value,
            set_setting_value,
            get_db_path,
            export_local_database,
            import_local_database,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
