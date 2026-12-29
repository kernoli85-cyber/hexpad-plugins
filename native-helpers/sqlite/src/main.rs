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
    let conn = open_sqlite_readonly(path)?;
    inspect_conn(&conn, path)
}

fn inspect_conn(conn: &Connection, path: &str) -> Result<SqliteInspectResult, String> {
    let p = Path::new(path);
    let file_size = fs::metadata(p).map(|m| m.len()).unwrap_or(0);
    let name = p
        .file_name()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_else(|| path.to_string());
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


// ============================================================================
// 2. Editing + optional password-encrypted container
// ============================================================================
use aes_gcm::aead::{Aead, KeyInit, Payload};
use aes_gcm::{Aes256Gcm, Nonce};
use rusqlite::types::Value as SqlVal;
use serde_json::{json, Value};

const MAGIC: &[u8; 8] = b"HXPENC01";
const KDF_ITERS: u32 = 600_000;
const HDR: usize = 8 + 4 + 16 + 12;

fn rand_bytes<const N: usize>() -> Result<[u8; N], String> {
    let mut b = [0u8; N];
    getrandom::getrandom(&mut b).map_err(|e| e.to_string())?;
    Ok(b)
}
fn derive(password: &str, salt: &[u8], iters: u32) -> [u8; 32] {
    let mut k = [0u8; 32];
    pbkdf2::pbkdf2_hmac::<sha2::Sha256>(password.as_bytes(), salt, iters, &mut k);
    k
}
fn is_encrypted(path: &str) -> bool {
    let mut m = [0u8; 8];
    fs::File::open(path).and_then(|mut f| f.read_exact(&mut m)).is_ok() && &m == MAGIC
}
fn read_header(data: &[u8]) -> Result<(u32, [u8; 16], [u8; 12]), String> {
    if data.len() < HDR + 16 || &data[..8] != MAGIC { return Err("Not an encrypted HexPad database".into()); }
    let iters = u32::from_le_bytes(data[8..12].try_into().unwrap());
    if !(100_000..=10_000_000).contains(&iters) { return Err("Unsupported key derivation parameters".into()); }
    Ok((iters, data[12..28].try_into().unwrap(), data[28..40].try_into().unwrap()))
}
fn seal(plain: &[u8], key: &[u8; 32], salt: &[u8; 16], iters: u32) -> Result<Vec<u8>, String> {
    let nonce: [u8; 12] = rand_bytes()?;
    let mut out = Vec::with_capacity(HDR + plain.len() + 16);
    out.extend_from_slice(MAGIC);
    out.extend_from_slice(&iters.to_le_bytes());
    out.extend_from_slice(salt);
    out.extend_from_slice(&nonce);
    let c = Aes256Gcm::new_from_slice(key).map_err(|e| e.to_string())?;
    let ct = c.encrypt(Nonce::from_slice(&nonce), Payload { msg: plain, aad: &out }).map_err(|_| "Encryption failed".to_string())?;
    out.extend_from_slice(&ct);
    Ok(out)
}
fn unseal(data: &[u8], key: &[u8; 32]) -> Result<Vec<u8>, String> {
    let (_, _, nonce) = read_header(data)?;
    let c = Aes256Gcm::new_from_slice(key).map_err(|e| e.to_string())?;
    c.decrypt(Nonce::from_slice(&nonce), Payload { msg: &data[HDR..], aad: &data[..HDR] }).map_err(|_| "WRONG_PASSWORD".to_string())
}
fn atomic_write(path: &str, data: &[u8]) -> Result<(), String> {
    let tmp = format!("{path}.hxtmp");
    fs::write(&tmp, data).map_err(|e| format!("Cannot write {tmp}: {e}"))?;
    fs::rename(&tmp, path).map_err(|e| { let _ = fs::remove_file(&tmp); format!("Cannot write {path}: {e}") })
}
fn mem_from_bytes(bytes: &[u8]) -> Result<Connection, String> {
    let mut conn = Connection::open_in_memory().map_err(|e| e.to_string())?;
    if !bytes.is_empty() {
        let mut b = bytes.to_vec();
        // WAL-mode images cannot be opened from memory; switch header to rollback journal.
        if b.len() > 19 && b[18] == 2 { b[18] = 1; b[19] = 1; }
        // SAFETY: buffer is allocated with sqlite3_malloc64 and ownership passes to SQLite.
        let data = unsafe {
            let ptr = rusqlite::ffi::sqlite3_malloc64(b.len() as u64) as *mut u8;
            let nn = std::ptr::NonNull::new(ptr).ok_or("Out of memory")?;
            std::ptr::copy_nonoverlapping(b.as_ptr(), ptr, b.len());
            rusqlite::serialize::OwnedData::from_raw_nonnull(nn, b.len())
        };
        conn.deserialize(rusqlite::DatabaseName::Main, data, false).map_err(|e| e.to_string())?;
    }
    Ok(conn)
}
fn mem_to_bytes(conn: &Connection) -> Result<Vec<u8>, String> {
    let d = conn.serialize(rusqlite::DatabaseName::Main).map_err(|e| e.to_string())?;
    Ok(d.to_vec())
}
fn b64e(b: &[u8]) -> String { base64::engine::general_purpose::STANDARD.encode(b) }
fn key_from(s: &str) -> Result<[u8; 32], String> {
    base64::engine::general_purpose::STANDARD.decode(s).ok().and_then(|v| v.try_into().ok()).ok_or_else(|| "Invalid session key".to_string())
}

struct Db { conn: Connection, path: String, enc: Option<([u8; 32], [u8; 16], u32)>, changes0: u64, schema0: i64 }

fn schema_ver(c: &Connection) -> i64 { c.query_row("PRAGMA schema_version", [], |r| r.get(0)).unwrap_or(0) }

fn open_db(p: &Value) -> Result<Db, String> {
    let path = p.get("path").and_then(|v| v.as_str()).ok_or("Missing path")?.to_string();
    if !Path::new(&path).exists() { return Err(format!("File not found: {path}")); }
    let (conn, enc) = if is_encrypted(&path) {
        let key = key_from(p.get("key").and_then(|v| v.as_str()).ok_or("PASSWORD_REQUIRED")?)?;
        let data = fs::read(&path).map_err(|e| e.to_string())?;
        let (iters, salt, _) = read_header(&data)?;
        let plain = unseal(&data, &key)?;
        (mem_from_bytes(&plain)?, Some((key, salt, iters)))
    } else {
        let c = Connection::open_with_flags(&path, OpenFlags::SQLITE_OPEN_READ_WRITE | OpenFlags::SQLITE_OPEN_NO_MUTEX)
            .or_else(|_| Connection::open_with_flags(&path, OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX))
            .map_err(|e| format!("Failed to open SQLite database: {e}"))?;
        (c, None)
    };
    let _ = conn.busy_timeout(std::time::Duration::from_secs(3));
    let _ = conn.pragma_update(None, "foreign_keys", "ON");
    let changes0 = conn.total_changes();
    let schema0 = schema_ver(&conn);
    Ok(Db { conn, path, enc, changes0, schema0 })
}
impl Db {
    fn finish(self) -> Result<(), String> {
        if let Some((key, salt, iters)) = self.enc {
            if self.conn.total_changes() != self.changes0 || schema_ver(&self.conn) != self.schema0 {
                let plain = mem_to_bytes(&self.conn)?;
                atomic_write(&self.path, &seal(&plain, &key, &salt, iters)?)?;
            }
        }
        Ok(())
    }
}

fn to_sql(v: &Value) -> SqlVal {
    match v {
        Value::Null => SqlVal::Null,
        Value::Bool(b) => SqlVal::Integer(*b as i64),
        Value::Number(n) => n.as_i64().map(SqlVal::Integer).unwrap_or_else(|| SqlVal::Real(n.as_f64().unwrap_or(0.0))),
        Value::String(s) => SqlVal::Text(s.clone()),
        o => SqlVal::Text(o.to_string()),
    }
}
fn cell(v: rusqlite::types::ValueRef<'_>) -> Value {
    match v { rusqlite::types::ValueRef::Null => Value::Null, o => Value::String(value_ref_to_string(o)) }
}
fn collect(stmt: &mut rusqlite::Statement<'_>, params: &[SqlVal], max: usize) -> Result<(Vec<String>, Vec<Vec<Value>>, bool), String> {
    let n = stmt.column_count();
    let cols: Vec<String> = (0..n).map(|i| stmt.column_name(i).unwrap_or("?").to_string()).collect();
    let mut rows = Vec::new();
    let mut trunc = false;
    let mut it = stmt.query(rusqlite::params_from_iter(params.iter())).map_err(|e| format!("SQL error: {e}"))?;
    while let Some(r) = it.next().map_err(|e| format!("SQL error: {e}"))? {
        if rows.len() >= max { trunc = true; break; }
        rows.push((0..n).map(|i| r.get_ref(i).map(cell).unwrap_or(Value::Null)).collect());
    }
    Ok((cols, rows, trunc))
}
fn s<'a>(p: &'a Value, k: &str) -> Result<&'a str, String> { p.get(k).and_then(|v| v.as_str()).ok_or_else(|| format!("Missing {k}")) }
fn err(e: rusqlite::Error) -> String { format!("SQL error: {e}") }

fn run_sql(c: &Connection, sql: &str, max: usize) -> Result<Value, String> {
    if sql.trim().is_empty() { return Err("SQL query is empty.".into()); }
    let t0 = Instant::now();
    let before = c.total_changes();
    let mut batch = rusqlite::Batch::new(c, sql);
    let mut last: Option<(Vec<String>, Vec<Vec<Value>>, bool)> = None;
    let mut count = 0;
    while let Some(mut st) = batch.next().map_err(err)? {
        count += 1;
        if st.column_count() > 0 { last = Some(collect(&mut st, &[], max)?); } else { st.execute([]).map_err(err)?; }
    }
    let (columns, rows, truncated) = last.unwrap_or_default();
    Ok(json!({ "columns": columns, "total_returned": rows.len(), "rows": rows, "truncated": truncated,
        "changes": c.total_changes() - before, "statements": count, "duration_ms": t0.elapsed().as_millis() as u64 }))
}

fn table_rows(c: &Connection, p: &Value) -> Result<Value, String> {
    let t = s(p, "table")?;
    let q = sql_quote_ident(t);
    let cols: Vec<String> = {
        let mut st = c.prepare(&format!("PRAGMA table_info({q})")).map_err(err)?;
        let v = st.query_map([], |r| r.get::<_, String>(1)).map_err(err)?.flatten().collect();
        v
    };
    if cols.is_empty() { return Err(format!("Unknown table {t}")); }
    let editable = c.prepare(&format!("SELECT rowid FROM {q} LIMIT 0")).is_ok()
        && !cols.iter().any(|x| x.eq_ignore_ascii_case("rowid"))
        && c.query_row("SELECT type FROM sqlite_master WHERE name=?1", [t], |r| r.get::<_, String>(0)).map(|k| k == "table").unwrap_or(false);
    let filter = p.get("filter").and_then(|v| v.as_str()).unwrap_or("");
    let mut params = Vec::new();
    let wh = if filter.is_empty() { String::new() } else {
        params.push(SqlVal::Text(format!("%{filter}%")));
        format!(" WHERE {}", cols.iter().map(|x| format!("CAST({} AS TEXT) LIKE ?1", sql_quote_ident(x))).collect::<Vec<_>>().join(" OR "))
    };
    let order = match p.get("sort").and_then(|v| v.as_str()) {
        Some(sc) if cols.iter().any(|x| x == sc) => format!(" ORDER BY {} {}", sql_quote_ident(sc), if p.get("desc").and_then(|v| v.as_bool()).unwrap_or(false) { "DESC" } else { "ASC" }),
        _ => String::new(),
    };
    let limit = p.get("limit").and_then(|v| v.as_u64()).unwrap_or(100).clamp(1, 100_000) as usize;
    let offset = p.get("offset").and_then(|v| v.as_u64()).unwrap_or(0);
    let total: i64 = c.query_row(&format!("SELECT COUNT(*) FROM {q}{wh}"), rusqlite::params_from_iter(params.iter()), |r| r.get(0)).map_err(err)?;
    let sel = if editable { "rowid, *" } else { "*" };
    let mut st = c.prepare(&format!("SELECT {sel} FROM {q}{wh}{order} LIMIT {limit} OFFSET {offset}")).map_err(err)?;
    let (mut columns, mut rows, _) = collect(&mut st, &params, limit)?;
    let mut ids = Vec::new();
    if editable {
        columns.remove(0);
        for r in rows.iter_mut() { let id = r.remove(0); ids.push(id.as_str().and_then(|x| x.parse::<i64>().ok()).unwrap_or(0)); }
    }
    Ok(json!({ "columns": columns, "rows": rows, "rowids": ids, "editable": editable, "total": total }))
}

fn valid_type(t: &str) -> Result<String, String> {
    let t = t.trim();
    if t.is_empty() { return Ok(String::new()); }
    if t.chars().all(|c| c.is_ascii_alphanumeric() || " _(),".contains(c)) { Ok(t.to_string()) } else { Err(format!("Invalid column type: {t}")) }
}
fn col_def(c: &Value) -> Result<String, String> {
    let name = s(c, "name")?.trim();
    if name.is_empty() { return Err("Column name is empty".into()); }
    let mut d = format!("{} {}", sql_quote_ident(name), valid_type(c.get("type").and_then(|v| v.as_str()).unwrap_or(""))?);
    if c.get("pk").and_then(|v| v.as_bool()).unwrap_or(false) { d.push_str(" PRIMARY KEY"); }
    if c.get("notnull").and_then(|v| v.as_bool()).unwrap_or(false) { d.push_str(" NOT NULL"); }
    if c.get("unique").and_then(|v| v.as_bool()).unwrap_or(false) { d.push_str(" UNIQUE"); }
    if let Some(def) = c.get("default").and_then(|v| v.as_str()).filter(|x| !x.is_empty()) {
        if def.parse::<f64>().is_ok() || ["NULL", "CURRENT_TIMESTAMP", "CURRENT_DATE"].contains(&def.to_uppercase().as_str()) { d.push_str(&format!(" DEFAULT {def}")); }
        else { d.push_str(&format!(" DEFAULT '{}'", def.replace('\'', "''"))); }
    }
    Ok(d)
}
fn exec(c: &Connection, sql: &str) -> Result<(), String> { c.execute_batch(sql).map_err(err) }

fn csv_cell(v: &Value) -> String {
    let s = v.as_str().unwrap_or("");
    if s.contains([',', '"', '\n', '\r']) { format!("\"{}\"", s.replace('"', "\"\"")) } else { s.to_string() }
}
fn sql_lit(v: rusqlite::types::ValueRef<'_>) -> String {
    use rusqlite::types::ValueRef::*;
    match v {
        Null => "NULL".into(), Integer(i) => i.to_string(), Real(f) => f.to_string(),
        Text(t) => format!("'{}'", String::from_utf8_lossy(t).replace('\'', "''")),
        Blob(b) => format!("X'{}'", b.iter().map(|x| format!("{x:02X}")).collect::<String>()),
    }
}
fn dump_sql(c: &Connection) -> Result<String, String> {
    let mut out = String::from("BEGIN TRANSACTION;\n");
    let mut st = c.prepare("SELECT type,name,sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY CASE type WHEN 'table' THEN 0 ELSE 1 END, name").map_err(err)?;
    let objs: Vec<(String, String, String)> = st.query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?))).map_err(err)?.flatten().collect();
    for (k, n, sql) in objs {
        out.push_str(&sql); out.push_str(";\n");
        if k == "table" {
            let q = sql_quote_ident(&n);
            let mut rs = c.prepare(&format!("SELECT * FROM {q}")).map_err(err)?;
            let nc = rs.column_count();
            let mut it = rs.query([]).map_err(err)?;
            while let Some(r) = it.next().map_err(err)? {
                let vals: Vec<String> = (0..nc).map(|i| r.get_ref(i).map(sql_lit).unwrap_or_else(|_| "NULL".into())).collect();
                out.push_str(&format!("INSERT INTO {q} VALUES({});\n", vals.join(",")));
            }
        }
    }
    out.push_str("COMMIT;\n");
    Ok(out)
}

fn info_json(db: &Db) -> Result<Value, String> {
    let mut v = serde_json::to_value(inspect_conn(&db.conn, &db.path)?).map_err(|e| e.to_string())?;
    v["encrypted"] = json!(db.enc.is_some());
    Ok(v)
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



fn dispatch(req: HelperReq) -> Result<Value, String> {
    let _ = &req.app_dir;
    let p = &req.payload;
    match req.action.as_str() {
        "query" => {
            let limit = p.get("limit").and_then(|v| v.as_u64()).map(|n| n as usize);
            return serde_json::to_value(query_sqlite_file(s(p, "path")?, s(p, "sql")?, limit)?).map_err(|e| e.to_string());
        }
        "create_db" => {
            let path = s(p, "path")?;
            let pw = p.get("password").and_then(|v| v.as_str()).unwrap_or("");
            if Path::new(path).exists() { return Err("FILE_EXISTS".into()); }
            if pw.is_empty() {
                let c = Connection::open(path).map_err(err)?;
                exec(&c, "PRAGMA user_version = 0; VACUUM;")?;
                return Ok(json!({ "path": path }));
            }
            let c = Connection::open_in_memory().map_err(err)?;
            exec(&c, "PRAGMA user_version = 1;")?;
            let salt: [u8; 16] = rand_bytes()?;
            let key = derive(pw, &salt, KDF_ITERS);
            atomic_write(path, &seal(&mem_to_bytes(&c)?, &key, &salt, KDF_ITERS)?)?;
            return Ok(json!({ "path": path, "key": b64e(&key) }));
        }
        "unlock" => {
            let data = fs::read(s(p, "path")?).map_err(|e| e.to_string())?;
            let (iters, salt, _) = read_header(&data)?;
            let key = derive(s(p, "password")?, &salt, iters);
            unseal(&data, &key)?;
            return Ok(json!({ "key": b64e(&key) }));
        }
        _ => {}
    }
    let db = open_db(p)?;
    let c = &db.conn;
    let out = match req.action.as_str() {
        "inspect" => info_json(&db)?,
        "exec" => run_sql(c, s(p, "sql")?, p.get("limit").and_then(|v| v.as_u64()).unwrap_or(1000).clamp(1, 100_000) as usize)?,
        "rows" => table_rows(c, p)?,
        "update_cell" => {
            let sql = format!("UPDATE {} SET {} = ?1 WHERE rowid = ?2", sql_quote_ident(s(p, "table")?), sql_quote_ident(s(p, "column")?));
            let id = p.get("rowid").and_then(|v| v.as_i64()).ok_or("Missing rowid")?;
            json!({ "changes": c.execute(&sql, rusqlite::params![to_sql(&p["value"]), id]).map_err(err)? })
        }
        "insert_row" => {
            let t = sql_quote_ident(s(p, "table")?);
            let vals = p.get("values").and_then(|v| v.as_object()).cloned().unwrap_or_default();
            if vals.is_empty() { c.execute(&format!("INSERT INTO {t} DEFAULT VALUES"), []).map_err(err)?; }
            else {
                let names: Vec<String> = vals.keys().map(|k| sql_quote_ident(k)).collect();
                let ph: Vec<String> = (1..=vals.len()).map(|i| format!("?{i}")).collect();
                let ps: Vec<SqlVal> = vals.values().map(to_sql).collect();
                c.execute(&format!("INSERT INTO {t} ({}) VALUES ({})", names.join(","), ph.join(",")), rusqlite::params_from_iter(ps.iter())).map_err(err)?;
            }
            json!({ "rowid": c.last_insert_rowid() })
        }
        "delete_rows" => {
            let t = sql_quote_ident(s(p, "table")?);
            let ids: Vec<i64> = serde_json::from_value(p["rowids"].clone()).map_err(|e| e.to_string())?;
            let tx = c.unchecked_transaction().map_err(err)?;
            let mut n = 0;
            for id in ids { n += tx.execute(&format!("DELETE FROM {t} WHERE rowid=?1"), [id]).map_err(err)?; }
            tx.commit().map_err(err)?;
            json!({ "changes": n })
        }
        "create_table" => {
            let name = s(p, "name")?.trim();
            if name.is_empty() { return Err("Table name is empty".into()); }
            let cols = p.get("columns").and_then(|v| v.as_array()).ok_or("Missing columns")?;
            if cols.is_empty() { return Err("At least one column is required".into()); }
            let defs = cols.iter().map(col_def).collect::<Result<Vec<_>, _>>()?;
            exec(c, &format!("CREATE TABLE {} ({})", sql_quote_ident(name), defs.join(", ")))?;
            json!({ "name": name })
        }
        "alter_table" => {
            let t = sql_quote_ident(s(p, "table")?);
            let sql = match s(p, "op")? {
                "rename" => format!("ALTER TABLE {t} RENAME TO {}", sql_quote_ident(s(p, "new_name")?)),
                "add_column" => format!("ALTER TABLE {t} ADD COLUMN {}", col_def(&p["column"])?),
                "rename_column" => format!("ALTER TABLE {t} RENAME COLUMN {} TO {}", sql_quote_ident(s(p, "column")?), sql_quote_ident(s(p, "new_name")?)),
                "drop_column" => format!("ALTER TABLE {t} DROP COLUMN {}", sql_quote_ident(s(p, "column")?)),
                "drop" => format!("DROP TABLE {t}"),
                "drop_view" => format!("DROP VIEW {t}"),
                "drop_index" => format!("DROP INDEX {t}"),
                "add_index" => { let col = s(p, "column")?; format!("CREATE INDEX {} ON {t} ({})", sql_quote_ident(&format!("idx_{}_{col}", s(p, "table")?)), sql_quote_ident(col)) }
                o => return Err(format!("Unknown alter op: {o}")),
            };
            exec(c, &sql)?;
            json!({ "ok": true })
        }
        "import_csv" => {
            let name = s(p, "name")?;
            let cols: Vec<String> = serde_json::from_value(p["columns"].clone()).map_err(|e| e.to_string())?;
            let rows: Vec<Vec<String>> = serde_json::from_value(p["rows"].clone()).map_err(|e| e.to_string())?;
            if cols.is_empty() { return Err("No columns".into()); }
            let t = sql_quote_ident(name);
            let tx = c.unchecked_transaction().map_err(err)?;
            exec(&tx, &format!("CREATE TABLE {t} ({})", cols.iter().map(|x| format!("{} TEXT", sql_quote_ident(x))).collect::<Vec<_>>().join(", ")))?;
            let ph = (1..=cols.len()).map(|i| format!("?{i}")).collect::<Vec<_>>().join(",");
            {
                let mut st = tx.prepare(&format!("INSERT INTO {t} VALUES ({ph})")).map_err(err)?;
                for r in &rows { let v: Vec<SqlVal> = (0..cols.len()).map(|i| r.get(i).map(|x| SqlVal::Text(x.clone())).unwrap_or(SqlVal::Null)).collect(); st.execute(rusqlite::params_from_iter(v.iter())).map_err(err)?; }
            }
            tx.commit().map_err(err)?;
            json!({ "rows": rows.len() })
        }
        "export" => {
            let fmt = s(p, "format")?;
            let out_path = s(p, "out_path")?;
            let text = if fmt == "sql" { dump_sql(c)? } else {
                let sql = match p.get("sql").and_then(|v| v.as_str()) { Some(q) => q.to_string(), None => format!("SELECT * FROM {}", sql_quote_ident(s(p, "table")?)) };
                let mut st = c.prepare(&sql).map_err(err)?;
                let (cols, rows, _) = collect(&mut st, &[], usize::MAX)?;
                if fmt == "json" {
                    let arr: Vec<Value> = rows.iter().map(|r| Value::Object(cols.iter().cloned().zip(r.iter().cloned()).collect())).collect();
                    serde_json::to_string_pretty(&arr).map_err(|e| e.to_string())?
                } else {
                    let mut o = cols.iter().map(|x| csv_cell(&json!(x))).collect::<Vec<_>>().join(",");
                    for r in &rows { o.push('\n'); o.push_str(&r.iter().map(csv_cell).collect::<Vec<_>>().join(",")); }
                    o
                }
            };
            fs::write(out_path, &text).map_err(|e| e.to_string())?;
            json!({ "bytes": text.len() })
        }
        "maintenance" => match s(p, "op")? {
            "vacuum" => { exec(c, "VACUUM")?; json!({ "result": "ok" }) }
            "check" => json!({ "result": c.query_row("PRAGMA integrity_check", [], |r| r.get::<_, String>(0)).map_err(err)? }),
            o => return Err(format!("Unknown op: {o}")),
        },
        "save_copy" => {
            // Writes a copy of the database, optionally password-encrypted.
            let out_path = s(p, "out_path")?;
            let pw = p.get("password").and_then(|v| v.as_str()).unwrap_or("");
            let plain = mem_to_bytes(c)?;
            if pw.is_empty() { atomic_write(out_path, &plain)?; json!({ "path": out_path }) }
            else {
                let salt: [u8; 16] = rand_bytes()?;
                let key = derive(pw, &salt, KDF_ITERS);
                atomic_write(out_path, &seal(&plain, &key, &salt, KDF_ITERS)?)?;
                json!({ "path": out_path, "key": b64e(&key) })
            }
        }
        other => return Err(format!("Unknown sqlite action: {other}")),
    };
    if req.action != "save_copy" { db.finish()?; }
    Ok(out)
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

    fn call(a: &str, p: Value) -> Result<Value, String> { dispatch(HelperReq { action: a.into(), payload: p, app_dir: String::new() }) }

    #[test]
    fn test_sqlite_edit_flow() {
        let tmp = std::env::temp_dir().join(format!("hexpad_v270_sqlite_{}.sqlite", std::process::id()));
        let path = tmp.to_string_lossy().into_owned();
        call("create_db", json!({"path": path})).unwrap();
        call("create_table", json!({"path": path, "name": "items", "columns": [{"name":"id","type":"INTEGER","pk":true},{"name":"label","type":"TEXT"}]})).unwrap();
        let r = call("insert_row", json!({"path": path, "table": "items", "values": {"label": "a"}})).unwrap();
        call("update_cell", json!({"path": path, "table": "items", "column": "label", "rowid": r["rowid"], "value": "b"})).unwrap();
        let rows = call("rows", json!({"path": path, "table": "items"})).unwrap();
        assert_eq!(rows["rows"][0][1], "b");
        assert_eq!(rows["editable"], true);
        call("alter_table", json!({"path": path, "table": "items", "op": "add_column", "column": {"name":"n","type":"INTEGER"}})).unwrap();
        let x = call("exec", json!({"path": path, "sql": "INSERT INTO items(label) VALUES('c'); SELECT COUNT(*) FROM items;"})).unwrap();
        assert_eq!(x["rows"][0][0], "2");
        call("delete_rows", json!({"path": path, "table": "items", "rowids": [r["rowid"]]})).unwrap();
        call("alter_table", json!({"path": path, "table": "items", "op": "drop"})).unwrap();
        let _ = fs::remove_file(&tmp);
    }

    #[test]
    fn test_encrypted_container() {
        let salt = [7u8; 16];
        let key = derive("pw", &salt, 100_000);
        let c = Connection::open_in_memory().unwrap();
        exec(&c, "CREATE TABLE t(a); INSERT INTO t VALUES(1);").unwrap();
        let blob = seal(&mem_to_bytes(&c).unwrap(), &key, &salt, 100_000).unwrap();
        assert!(!blob.windows(15).any(|w| w == b"SQLite format 3"));
        assert!(unseal(&blob, &derive("nope", &salt, 100_000)).is_err());
        let tmp = std::env::temp_dir().join(format!("hexpad_v270_enc_{}.hxdb", std::process::id()));
        fs::write(&tmp, &blob).unwrap();
        let path = tmp.to_string_lossy().into_owned();
        assert_eq!(call("inspect", json!({"path": path})).unwrap_err(), "PASSWORD_REQUIRED");
        let k = call("unlock", json!({"path": path, "password": "pw"})).unwrap()["key"].clone();
        call("exec", json!({"path": path, "key": k, "sql": "INSERT INTO t VALUES(2)"})).unwrap();
        let r = call("rows", json!({"path": path, "key": k, "table": "t"})).unwrap();
        assert_eq!(r["total"], 2);
        let _ = fs::remove_file(&tmp);
    }
}
