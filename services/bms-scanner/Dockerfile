# BMS Alpha Shield Scan — Rust worker for Fly.io
# Crates in the dep tree (tokio, hyper-util, uuid, etc.) need Rust >= 1.89
FROM rust:1.89-bookworm AS builder
WORKDIR /app
COPY Cargo.toml Cargo.lock* ./
COPY src ./src
RUN cargo build --release

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=builder /app/target/release/bms-scanner /app/bms-scanner
ENV BMS_SCANNER_ADDR=0.0.0.0:8787
EXPOSE 8787
CMD ["/app/bms-scanner"]