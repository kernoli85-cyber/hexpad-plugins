use serde::{Deserialize, Serialize};
use std::io::Read;
use std::time::{Duration, Instant};

// ============================================================================
// 3. HTTP / REST Scratchpad (ureq v3)
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HttpResponsePayload {
    pub status: u16,
    pub status_text: String,
    pub duration_ms: u64,
    pub headers: Vec<(String, String)>,
    pub body: String,
    pub size_bytes: usize,
    pub content_type: String,
}

pub fn send_http_request_sync(
    method: &str,
    url: &str,
    headers: &[(String, String)],
    body: Option<&str>,
    timeout_ms: Option<u64>,
) -> Result<HttpResponsePayload, String> {
    let trimmed_url = url.trim();
    if !(trimmed_url.starts_with("http://") || trimmed_url.starts_with("https://")) {
        return Err("URL must start with http:// or https://".to_string());
    }
    let meth = method.trim().to_uppercase();
    let timeout = Duration::from_millis(timeout_ms.unwrap_or(15_000).clamp(1_000, 60_000));

    let tls = ureq::tls::TlsConfig::builder()
        .provider(ureq::tls::TlsProvider::NativeTls)
        .build();
    let config = ureq::Agent::config_builder()
        .tls_config(tls)
        .timeout_global(Some(timeout))
        .http_status_as_error(false)
        .build();
    let agent: ureq::Agent = config.into();

    let t0 = Instant::now();
    let resp = match meth.as_str() {
        "GET" => {
            let mut req = agent.get(trimmed_url);
            for (k, v) in headers {
                if !k.trim().is_empty() {
                    req = req.header(k.trim(), v.trim());
                }
            }
            req.call()
        }
        "HEAD" => {
            let mut req = agent.head(trimmed_url);
            for (k, v) in headers {
                if !k.trim().is_empty() {
                    req = req.header(k.trim(), v.trim());
                }
            }
            req.call()
        }
        "DELETE" => {
            let mut req = agent.delete(trimmed_url);
            for (k, v) in headers {
                if !k.trim().is_empty() {
                    req = req.header(k.trim(), v.trim());
                }
            }
            req.call()
        }
        "POST" => {
            let mut req = agent.post(trimmed_url);
            for (k, v) in headers {
                if !k.trim().is_empty() {
                    req = req.header(k.trim(), v.trim());
                }
            }
            req.send(body.unwrap_or(""))
        }
        "PUT" => {
            let mut req = agent.put(trimmed_url);
            for (k, v) in headers {
                if !k.trim().is_empty() {
                    req = req.header(k.trim(), v.trim());
                }
            }
            req.send(body.unwrap_or(""))
        }
        "PATCH" => {
            let mut req = agent.patch(trimmed_url);
            for (k, v) in headers {
                if !k.trim().is_empty() {
                    req = req.header(k.trim(), v.trim());
                }
            }
            req.send(body.unwrap_or(""))
        }
        other => return Err(format!("Unsupported HTTP method: {other}")),
    }
    .map_err(|e| format!("HTTP request failed: {e}"))?;

    let status = resp.status().as_u16();
    let status_text = resp
        .status()
        .canonical_reason()
        .unwrap_or("")
        .to_string();

    let mut resp_headers = Vec::new();
    let mut content_type = String::new();
    for (k, v) in resp.headers() {
        let ks = k.as_str().to_string();
        let vs = v.to_str().unwrap_or("").to_string();
        if ks.eq_ignore_ascii_case("content-type") {
            content_type = vs.clone();
        }
        resp_headers.push((ks, vs));
    }

    let body_bytes = resp
        .into_body()
        .with_config()
        .limit(4 * 1024 * 1024)
        .read_to_vec()
        .unwrap_or_default();
    let duration_ms = t0.elapsed().as_millis() as u64;
    let size_bytes = body_bytes.len();
    let body_str = String::from_utf8_lossy(&body_bytes).into_owned();

    Ok(HttpResponsePayload {
        status,
        status_text,
        duration_ms,
        headers: resp_headers,
        body: body_str,
        size_bytes,
        content_type,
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
        "send_request" => {
            let method = req.payload.get("method").and_then(|v| v.as_str()).unwrap_or("GET");
            let url = req.payload.get("url").and_then(|v| v.as_str()).ok_or("Missing url")?;
            let headers: Vec<(String, String)> = serde_json::from_value(
                req.payload.get("headers").cloned().unwrap_or(serde_json::json!([]))
            ).unwrap_or_default();
            let body = req.payload.get("body").and_then(|v| v.as_str());
            let timeout_ms = req.payload.get("timeout_ms").and_then(|v| v.as_u64());
            let res = send_http_request_sync(method, url, &headers, body, timeout_ms)?;
            serde_json::to_value(res).map_err(|e| e.to_string())
        }
        other => Err(format!("Unknown http action: {other}")),
    }
}

fn main() {
    let res = read_req().and_then(dispatch);
    write_resp(res);
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use std::net::TcpListener;
    use std::thread;

    #[test]
    fn test_http_local_server() {
        assert!(send_http_request_sync("GET", "ftp://example.com", &[], None, Some(2000)).is_err());
        let listener = TcpListener::bind("127.0.0.1:0").expect("bind local");
        let port = listener.local_addr().unwrap().port();
        let handle = thread::spawn(move || {
            if let Ok((mut stream, _)) = listener.accept() {
                let mut buf = [0u8; 1024];
                let _ = stream.read(&mut buf);
                let body = r#"{"ok":true,"version":"2.3.0"}"#;
                let resp = format!(
                    "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                    body.len(), body
                );
                let _ = stream.write_all(resp.as_bytes());
            }
        });
        let res = send_http_request_sync("GET", &format!("http://127.0.0.1:{port}/ping"), &[], None, Some(5000)).expect("http");
        let _ = handle.join();
        assert_eq!(res.status, 200);
        assert!(res.body.contains("2.3.0"));
    }
}
