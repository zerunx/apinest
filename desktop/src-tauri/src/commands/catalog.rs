use std::cmp::Ordering;

use rusqlite::params;
use serde::Serialize;
use serde_json::Value;
use tauri::State;

use crate::commands::auth::current_server_id;
use crate::db::{get_setting, set_setting, Db};
use crate::error::{AppError, AppResult};

/// Case-insensitive natural (alphanumeric) comparison: `a2` < `a10`.
pub(crate) fn natural_cmp(a: &str, b: &str) -> Ordering {
    let a_chars: Vec<char> = a.chars().flat_map(|c| c.to_lowercase()).collect();
    let b_chars: Vec<char> = b.chars().flat_map(|c| c.to_lowercase()).collect();
    let mut i = 0;
    let mut j = 0;
    while i < a_chars.len() && j < b_chars.len() {
        let ac = a_chars[i];
        let bc = b_chars[j];
        if ac.is_ascii_digit() && bc.is_ascii_digit() {
            let (an, ni) = read_natural_num(&a_chars, i);
            let (bn, nj) = read_natural_num(&b_chars, j);
            match an.cmp(&bn) {
                Ordering::Equal => {
                    // Same value: shorter digit run (fewer leading zeros) first.
                    let alen = ni - i;
                    let blen = nj - j;
                    if alen != blen {
                        return alen.cmp(&blen);
                    }
                    i = ni;
                    j = nj;
                }
                other => return other,
            }
        } else {
            match ac.cmp(&bc) {
                Ordering::Equal => {
                    i += 1;
                    j += 1;
                }
                other => return other,
            }
        }
    }
    a_chars.len().cmp(&b_chars.len())
}

fn read_natural_num(chars: &[char], start: usize) -> (u64, usize) {
    let mut n = 0u64;
    let mut i = start;
    while i < chars.len() && chars[i].is_ascii_digit() {
        n = n
            .saturating_mul(10)
            .saturating_add(u64::from(chars[i].to_digit(10).unwrap_or(0)));
        i += 1;
    }
    (n, i)
}

#[derive(Debug, Serialize)]
pub struct WorkspaceRow {
    pub id: i64,
    pub name: String,
    pub role: Option<i64>,
}

#[derive(Debug, Serialize)]
pub struct ProjectRow {
    pub id: i64,
    pub workspace_id: i64,
    pub name: String,
}

#[derive(Debug, Serialize)]
#[serde(tag = "type")]
pub enum TreeItem {
    #[serde(rename = "folder")]
    Folder {
        id: i64,
        name: String,
        children: Vec<TreeItem>,
    },
    #[serde(rename = "api")]
    Api {
        id: i64,
        name: String,
        method: String,
        url: String,
    },
}

#[derive(Debug, Serialize)]
pub struct InterfaceRow {
    pub id: i64,
    pub workspace_id: i64,
    pub project_id: i64,
    pub folder_id: i64,
    pub name: String,
    pub method: String,
    pub url: String,
    pub detail: Option<Value>,
}

#[derive(Debug, Serialize)]
pub struct EnvironmentRow {
    pub id: i64,
    pub name: String,
    pub remark: String,
    pub is_default: bool,
}

#[derive(Debug, Serialize)]
pub struct EnvironmentVariableRow {
    pub id: i64,
    pub environment_id: i64,
    pub key: String,
    pub value: String,
    pub description: String,
    pub enabled: bool,
}

#[tauri::command]
pub fn list_local_workspaces(db: State<'_, Db>) -> AppResult<Vec<WorkspaceRow>> {
    let server_id = current_server_id(&db)?;
    db.with_conn(|conn| {
        let mut stmt = conn.prepare(
            "SELECT id, name, role FROM workspaces WHERE server_id = ?1 ORDER BY name",
        )?;
        let rows = stmt
            .query_map(params![server_id], |r| {
                Ok(WorkspaceRow {
                    id: r.get(0)?,
                    name: r.get(1)?,
                    role: r.get(2)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    })
}

#[tauri::command]
pub fn list_local_projects(db: State<'_, Db>, workspace_id: i64) -> AppResult<Vec<ProjectRow>> {
    let server_id = current_server_id(&db)?;
    db.with_conn(|conn| {
        let mut stmt = conn.prepare(
            "SELECT id, workspace_id, name FROM projects
             WHERE server_id = ?1 AND workspace_id = ?2 ORDER BY name",
        )?;
        let rows = stmt
            .query_map(params![server_id, workspace_id], |r| {
                Ok(ProjectRow {
                    id: r.get(0)?,
                    workspace_id: r.get(1)?,
                    name: r.get(2)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    })
}

#[tauri::command]
pub fn get_local_tree(
    db: State<'_, Db>,
    workspace_id: i64,
    project_id: i64,
    search: Option<String>,
) -> AppResult<Vec<TreeItem>> {
    let server_id = current_server_id(&db)?;
    let q = search.unwrap_or_default().trim().to_lowercase();

    db.with_conn(|conn| {
        let mut folder_stmt = conn.prepare(
            "SELECT id, parent_id, name FROM folders
             WHERE server_id = ?1 AND workspace_id = ?2 AND project_id = ?3",
        )?;
        let mut folders: Vec<(i64, i64, String)> = folder_stmt
            .query_map(params![server_id, workspace_id, project_id], |r| {
                Ok((r.get(0)?, r.get(1)?, r.get(2)?))
            })?
            .collect::<Result<Vec<_>, _>>()?;
        folders.sort_by(|a, b| natural_cmp(&a.2, &b.2).then_with(|| a.0.cmp(&b.0)));

        let mut api_stmt = conn.prepare(
            "SELECT id, folder_id, name, method, url FROM interfaces
             WHERE server_id = ?1 AND workspace_id = ?2 AND project_id = ?3
             ORDER BY sort_order, id",
        )?;
        let apis: Vec<(i64, i64, String, String, String)> = api_stmt
            .query_map(params![server_id, workspace_id, project_id], |r| {
                Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?))
            })?
            .collect::<Result<Vec<_>, _>>()?;

        Ok(build_tree(&folders, &apis, 0, &q))
    })
}

fn build_tree(
    folders: &[(i64, i64, String)],
    apis: &[(i64, i64, String, String, String)],
    parent_id: i64,
    q: &str,
) -> Vec<TreeItem> {
    let mut items = Vec::new();

    for (id, pid, name) in folders {
        if *pid != parent_id {
            continue;
        }
        let children = build_tree(folders, apis, *id, q);
        let name_match = q.is_empty() || name.to_lowercase().contains(q);
        if name_match || !children.is_empty() {
            items.push(TreeItem::Folder {
                id: *id,
                name: name.clone(),
                children,
            });
        }
    }

    for (id, folder_id, name, method, url) in apis {
        if *folder_id != parent_id {
            continue;
        }
        let matched = q.is_empty()
            || name.to_lowercase().contains(q)
            || method.to_lowercase().contains(q)
            || url.to_lowercase().contains(q);
        if matched {
            items.push(TreeItem::Api {
                id: *id,
                name: name.clone(),
                method: method.clone(),
                url: url.clone(),
            });
        }
    }

    items
}

#[tauri::command]
pub fn get_interface(
    db: State<'_, Db>,
    workspace_id: i64,
    project_id: i64,
    interface_id: i64,
) -> AppResult<InterfaceRow> {
    let server_id = current_server_id(&db)?;
    db.with_conn(|conn| {
        let (mut row, payload) = conn.query_row(
            "SELECT i.folder_id, i.name, i.method, i.url, d.payload_json
             FROM interfaces i LEFT JOIN interface_details d
               ON d.server_id = i.server_id AND d.interface_id = i.id
             WHERE i.server_id = ?1 AND i.id = ?2 AND i.workspace_id = ?3 AND i.project_id = ?4",
            params![server_id, interface_id, workspace_id, project_id],
            |r| Ok((InterfaceRow {
                id: interface_id,
                workspace_id,
                project_id,
                folder_id: r.get(0)?,
                name: r.get(1)?,
                method: r.get(2)?,
                url: r.get(3)?,
                detail: None,
            }, r.get::<_, Option<String>>(4)?)),
        )?;
        let raw = payload.ok_or_else(|| AppError::msg("缺少本地接口详情，请先手动同步下载"))?;
        let mut detail = serde_json::from_str(&raw)?;
        crate::grpc::store::attach_grpc_rpcs(conn, server_id, interface_id, &mut detail);
        row.detail = Some(detail);
        Ok(row)
    })
}

#[tauri::command]
pub fn list_local_environments(
    db: State<'_, Db>,
    workspace_id: i64,
    project_id: i64,
) -> AppResult<Vec<EnvironmentRow>> {
    let server_id = current_server_id(&db)?;
    db.with_conn(|conn| {
        let mut stmt = conn.prepare(
            "SELECT id, name, IFNULL(remark, ''), is_default FROM environments
             WHERE server_id = ?1 AND workspace_id = ?2 AND project_id = ?3
             ORDER BY is_default DESC, name",
        )?;
        let rows = stmt
            .query_map(params![server_id, workspace_id, project_id], |r| {
                Ok(EnvironmentRow {
                    id: r.get(0)?,
                    name: r.get(1)?,
                    remark: r.get(2)?,
                    is_default: r.get::<_, i64>(3)? == 1,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    })
}

#[tauri::command]
pub fn list_local_variables(
    db: State<'_, Db>,
    environment_id: i64,
) -> AppResult<Vec<EnvironmentVariableRow>> {
    let server_id = current_server_id(&db)?;
    db.with_conn(|conn| {
        let mut stmt = conn.prepare(
            "SELECT id, environment_id, key, value, IFNULL(description, ''), enabled
             FROM environment_variables
             WHERE server_id = ?1 AND environment_id = ?2
             ORDER BY key",
        )?;
        let rows = stmt
            .query_map(params![server_id, environment_id], |r| {
                Ok(EnvironmentVariableRow {
                    id: r.get(0)?,
                    environment_id: r.get(1)?,
                    key: r.get(2)?,
                    value: r.get(3)?,
                    description: r.get(4)?,
                    enabled: r.get::<_, i64>(5)? == 1,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    })
}

#[tauri::command]
pub fn get_env_vars(db: State<'_, Db>, environment_id: i64) -> AppResult<Vec<(String, String)>> {
    let server_id = current_server_id(&db)?;
    db.with_conn(|conn| {
        let mut stmt = conn.prepare(
            "SELECT key, value FROM environment_variables
             WHERE server_id = ?1 AND environment_id = ?2 AND enabled = 1",
        )?;
        let rows = stmt
            .query_map(params![server_id, environment_id], |r| {
                Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    })
}

#[tauri::command]
pub fn get_active_context(db: State<'_, Db>) -> AppResult<(Option<i64>, Option<i64>, Option<i64>)> {
    db.with_conn(|conn| {
        let ws = get_setting(conn, "current_workspace_id")?
            .and_then(|s| s.parse().ok());
        let project = get_setting(conn, "current_project_id")?
            .and_then(|s| s.parse().ok());
        let env = get_setting(conn, "current_environment_id")?
            .and_then(|s| s.parse().ok());
        Ok((ws, project, env))
    })
}

#[tauri::command]
pub fn set_active_context(
    db: State<'_, Db>,
    workspace_id: Option<i64>,
    project_id: Option<i64>,
    environment_id: Option<i64>,
) -> AppResult<()> {
    db.with_conn(|conn| {
        if let Some(id) = workspace_id {
            set_setting(conn, "current_workspace_id", &id.to_string())?;
        }
        if let Some(id) = project_id {
            set_setting(conn, "current_project_id", &id.to_string())?;
        }
        if let Some(id) = environment_id {
            set_setting(conn, "current_environment_id", &id.to_string())?;
        }
        Ok(())
    })
}
