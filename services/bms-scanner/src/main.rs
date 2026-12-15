use axum::{
    extract::Json,
    routing::{get, post},
    Router,
};
use regex::Regex;
use serde::{Deserialize, Serialize};
use tower_http::cors::CorsLayer;
use uuid::Uuid;

#[derive(Deserialize)]
struct ScanRequest {
    code: String,
    filename: Option<String>,
}

#[derive(Serialize, Clone)]
struct Finding {
    id: String,
    title: String,
    description: String,
    severity: String,
    surface: String,
    detector: String,
    remediation: String,
    line: Option<u32>,
    snippet: Option<String>,
}

#[derive(Serialize)]
struct ScanResponse {
    findings: Vec<Finding>,
    engine: String,
    filename: Option<String>,
}

fn line_number(source: &str, byte_index: usize) -> u32 {
    source[..byte_index].bytes().filter(|b| *b == b'\n').count() as u32 + 1
}

fn scan_rust_rules(code: &str) -> Vec<Finding> {
    let rules: Vec<(&str, &str, &str, &str, &str)> = vec![
        (
            "rust-unsafe",
            "unsafe block",
            r"unsafe\s*\{",
            "medium",
            "Audit unsafe blocks; prefer safe abstractions.",
        ),
        (
            "rust-unwrap",
            "Unchecked unwrap/expect",
            r"\.(unwrap|expect)\s*\(",
            "low",
            "Handle errors explicitly instead of panicking in production paths.",
        ),
        (
            "rust-secret",
            "Possible hard-coded secret",
            r#"(?i)(api_key|secret|password)\s*[:=]\s*"[^"]{8,}""#,
            "high",
            "Load secrets from environment or a vault.",
        ),
        (
            "rust-sql-format",
            "SQL format! with user input risk",
            r#"format!\s*\(\s*"SELECT"#,
            "high",
            "Use parameterized queries via sqlx or diesel.",
        ),
    ];

    let mut findings = Vec::new();
    for (id, title, pattern, severity, remediation) in rules {
        let Ok(re) = Regex::new(pattern) else {
            continue;
        };
        for m in re.find_iter(code) {
            let line = line_number(code, m.start());
            let snippet = code
                .lines()
                .nth((line - 1) as usize)
                .unwrap_or("")
                .chars()
                .take(200)
                .collect::<String>();
            findings.push(Finding {
                id: Uuid::new_v4().to_string(),
                title: title.to_string(),
                description: format!("Rust engine rule '{id}' matched."),
                severity: severity.to_string(),
                surface: "code".to_string(),
                detector: "rust-engine".to_string(),
                remediation: remediation.to_string(),
                line: Some(line),
                snippet: Some(snippet),
            });
        }
    }
    findings
}

async fn health() -> &'static str {
    "BMS Alpha Shield Scan Rust worker OK"
}

async fn scan_code(Json(body): Json<ScanRequest>) -> Json<ScanResponse> {
    let findings = scan_rust_rules(&body.code);
    Json(ScanResponse {
        findings,
        engine: "bms-scanner-rust-0.1".to_string(),
        filename: body.filename,
    })
}

#[tokio::main]
async fn main() {
    let app = Router::new()
        .route("/health", get(health))
        .route("/scan/code", post(scan_code))
        .layer(CorsLayer::permissive());

    let addr = std::env::var("BMS_SCANNER_ADDR").unwrap_or_else(|_| {
        if let Ok(port) = std::env::var("PORT") {
            format!("0.0.0.0:{port}")
        } else {
            "127.0.0.1:8787".to_string()
        }
    });
    let listener = tokio::net::TcpListener::bind(&addr)
        .await
        .expect("bind failed");
    println!("Rust scanner listening on http://{addr}");
    axum::serve(listener, app).await.expect("server failed");
}