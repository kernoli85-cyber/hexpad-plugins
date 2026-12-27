use base64::Engine;
use rusqlite::{Connection, OpenFlags};
use serde::{Deserialize, Serialize};
use std::fs;
use std::io::Read;
use std::path::Path;
use std::time::Instant;

// ============================================================================
// 1. SQLite Browser
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SqliteColumnInfo {
    pub name: String,
    pub col_type: String,
    pub notnull: bool,
    pub pk: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SqliteObjectInfo {
    pub name: String,
    pub kind: String, // "table" | "view" | "index"
    pub sql: String,
    pub row_count: Option<i64>,
    pub columns: Vec<SqliteColumnInfo>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SqliteInspectResult {
    pub path: String,
    pub name: String,
    pub file_size: u64,
    pub page_size: i64,
    pub encoding: String,
    pub tables: Vec<SqliteObjectInfo>,
    pub views: Vec<SqliteObjectInfo>,
    pub indexes: Vec<SqliteObjectInfo>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SqliteQueryResult {
    pub columns: Vec<String>,
    pub rows: Vec<Vec<String>>,
    pub total_returned: usize,
    pub truncated: bool,
    pub duration_ms: u64,
}

fn open_sqlite_readonly(path: &str) -> Result<Connection, String> {
    let conn = Connection::open_with_flags(
        path,
        OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX,
    )
    .map_err(|e| format!("Failed to open SQLite database: {e}"))?;
    let _ = conn.pragma_update(None, "query_only", "ON");
    Ok(conn)
}

fn sql_quote_ident(name: &str) -> String {
    format!("\"{}\"", name.replace('"', "\"\""))
}

fn value_ref_to_string(v: rusqlite::types::ValueRef<'_>) -> String {
    use rusqlite::types::ValueRef;
    match v {
        ValueRef::Null => "NULL".to_string(),
        ValueRef::Integer(i) => i.to_string(),
        ValueRef::Real(f) => {
            if f.fract() == 0.0 && f.abs() < 1e15 {
                format!("{f:.1}")
            } else {
                f.to_string()
            }
        }
        ValueRef::Text(bytes) => String::from_utf8_lossy(bytes).into_owned(),
        ValueRef::Blob(bytes) => {
            let preview_len = bytes.len().min(16);
            let hex: Vec<String> = bytes[..preview_len]
                .iter()
                .map(|b| format!("{b:02X}"))
                .collect();
            if bytes.len() > preview_len {
                format!("<BLOB {} B: {}…>", bytes.len(), hex.join(" "))
            } else {
                format!("<BLOB {} B: {}>", bytes.len(), hex.join(" "))
            }
        }
    }
}

pub fn inspect_sqlite_file(path: &str) -> Result<SqliteInspectResult, String> {
    let p = Path::new(path);
    let file_size = fs::metadata(p).map(|m| m.len()).unwrap_or(0);
    let name = p
        .file_name()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_else(|| path.to_string());

    let conn = open_sqlite_readonly(path)?;
    let page_size: i64 = conn
        .query_row("PRAGMA page_size", [], |r| r.get(0))
        .unwrap_or(4096);
    let encoding: String = conn
        .query_row("PRAGMA encoding", [], |r| r.get(0))
        .unwrap_or_else(|_| "UTF-8".to_string());

    let mut stmt = conn
        .prepare(
            "SELECT type, name, COALESCE(sql, '') FROM sqlite_master              WHERE name NOT LIKE 'sqlite_%' ORDER BY type, name",
        )
        .map_err(|e| format!("Failed to read sqlite_master: {e}"))?;

    let raw_objs: Vec<(String, String, String)> = stmt
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
        .map_err(|e| format!("Query failed: {e}"))?
        .filter_map(|r| r.ok())
        .collect();

    let mut tables = Vec::new();
    let mut views = Vec::new();
    let mut indexes = Vec::new();

    for (kind, obj_name, sql) in raw_objs {
        if kind == "table" || kind == "view" {
            let quoted = sql_quote_ident(&obj_name);
            let row_count = conn
                .query_row(&format!("SELECT COUNT(*) FROM {quoted}"), [], |r| {
                    r.get::<_, i64>(0)
                })
                .ok();
            let mut columns = Vec::new();
            if let Ok(mut cstmt) = conn.prepare(&format!("PRAGMA table_info({quoted})")) {
                if let Ok(rows) = cstmt.query_map([], |r| {
                    Ok(SqliteColumnInfo {
                        name: r.get::<_, String>(1)?,
                        col_type: r.get::<_, String>(2).unwrap_or_default(),
                        notnull: r.get::<_, i64>(3).unwrap_or(0) != 0,
                        pk: r.get::<_, i64>(5).unwrap_or(0) != 0,
                    })
                }) {
                    for c in rows.flatten() {
                        columns.push(c);
                    }
                }
            }
            let obj = SqliteObjectInfo {
                name: obj_name,
                kind: kind.clone(),
                sql,
                row_count,
                columns,
            };
            if kind == "table" {
                tables.push(obj);
            } else {
                views.push(obj);
            }
        } else if kind == "index" {
            indexes.push(SqliteObjectInfo {
                name: obj_name,
                kind,
                sql,
                row_count: None,
                columns: Vec::new(),
            });
        }
    }

    Ok(SqliteInspectResult {
        path: path.to_string(),
        name,
        file_size,
        page_size,
        encoding,
        tables,
        views,
        indexes,
    })
}

pub fn query_sqlite_file(
    path: &str,
    sql: &str,
    limit: Option<usize>,
) -> Result<SqliteQueryResult, String> {
    let trimmed = sql.trim();
    if trimmed.is_empty() {
        return Err("SQL query is empty.".to_string());
    }
    let upper = trimmed.to_uppercase();
    let allowed = upper.starts_with("SELECT")
        || upper.starts_with("PRAGMA")
        || upper.starts_with("WITH")
        || upper.starts_with("EXPLAIN");
    if !allowed {
        return Err(
            "SQLite Browser is read-only: only SELECT, WITH, PRAGMA, and EXPLAIN queries are allowed."
                .to_string(),
        );
    }

    let max_rows = limit.unwrap_or(500).clamp(1, 5000);
    let t0 = Instant::now();
    let conn = open_sqlite_readonly(path)?;
    let mut stmt = conn
        .prepare(trimmed)
        .map_err(|e| format!("SQL error: {e}"))?;

    let col_count = stmt.column_count();
    let columns: Vec<String> = (0..col_count)
        .map(|i| stmt.column_name(i).unwrap_or("?").to_string())
        .collect();

    let mut rows_iter = stmt.query([]).map_err(|e| format!("Query failed: {e}"))?;
    let mut rows = Vec::new();
    let mut truncated = false;

    while let Some(row) = rows_iter
        .next()
        .map_err(|e| format!("Row read error: {e}"))?
    {
        if rows.len() >= max_rows {
            truncated = true;
            break;
        }
        let mut vals = Vec::with_capacity(col_count);
        for i in 0..col_count {
            let v = row
                .get_ref(i)
                .map(value_ref_to_string)
                .unwrap_or_else(|_| "ERR".to_string());
            vals.push(v);
        }
        rows.push(vals);
    }

    let total_returned = rows.len();
    Ok(SqliteQueryResult {
        columns,
        rows,
        total_returned,
        truncated,
        duration_ms: t0.elapsed().as_millis() as u64,
    })
}

#[derive(Deserialize)]
struct HelperReq {
    action: String,
    #[serde(default)]
    payload: serde_json::Value,
    #[serde(default)]
    app_dir: String,
}

#[derive(Serialize)]
struct HelperResp {
    ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    data: Option<serde_json::Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<String>,
}

fn read_req() -> Result<HelperReq, String> {
    let mut buf = String::new();
    std::io::stdin().read_to_string(&mut buf).map_err(|e| format!("stdin read error: {e}"))?;
    serde_json::from_str(&buf).map_err(|e| format!("invalid json request: {e}"))
}

fn write_resp(res: Result<serde_json::Value, String>) {
    let out = match res {
        Ok(data) => HelperResp { ok: true, data: Some(data), error: None },
        Err(error) => HelperResp { ok: false, data: None, error: Some(error) },
    };
    if let Ok(s) = serde_json::to_string(&out) {
        println!("{s}");
    }
}


fn dispatch(req: HelperReq) -> Result<serde_json::Value, String> {
    let _ = &req.app_dir;
    match req.action.as_str() {
        "inspect" => {
            let path = req.payload.get("path").and_then(|v| v.as_str()).ok_or("Missing path")?;
            let info = inspect_sqlite_file(path)?;
            serde_json::to_value(info).map_err(|e| e.to_string())
        }
        "query" => {
            let path = req.payload.get("path").and_then(|v| v.as_str()).ok_or("Missing path")?;
            let sql = req.payload.get("sql").and_then(|v| v.as_str()).ok_or("Missing sql")?;
            let limit = req.payload.get("limit").and_then(|v| v.as_u64()).map(|n| n as usize);
            let res = query_sqlite_file(path, sql, limit)?;
            serde_json::to_value(res).map_err(|e| e.to_string())
        }
        other => Err(format!("Unknown sqlite action: {other}")),
    }
}

fn main() {
    let res = read_req().and_then(dispatch);
    write_resp(res);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_sqlite_inspect_and_query() {
        let tmp = std::env::temp_dir().join(format!("hexpad_v230_sqlite_{}.sqlite", std::process::id()));
        let _ = fs::remove_file(&tmp);
        {
            let conn = Connection::open(&tmp).expect("create db");
            conn.execute_batch(
                "CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, score REAL);
                 INSERT INTO users (name, score) VALUES ('Alice', 95.5), ('Bob', 42.0);"
            ).expect("seed db");
        }
        let path_str = tmp.to_string_lossy().into_owned();
        let info = inspect_sqlite_file(&path_str).expect("inspect");
        assert_eq!(info.tables.len(), 1);
        assert_eq!(info.tables[0].row_count, Some(2));
        let q = query_sqlite_file(&path_str, "SELECT name FROM users ORDER BY id", Some(1)).expect("query");
        assert_eq!(q.rows[0][0], "Alice");
        assert!(q.truncated);
        assert!(query_sqlite_file(&path_str, "DELETE FROM users", None).is_err());
        let _ = fs::remove_file(&tmp);
    }
}
