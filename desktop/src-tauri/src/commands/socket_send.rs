use std::net::SocketAddr;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use tauri::State;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{lookup_host, TcpStream, UdpSocket};
use tokio::time::timeout;
use url::Url;

use super::http_send::{
    record_history, resolve_request_options, HttpRequestHub, CONNECT_TIMEOUT_SECS,
    REQUEST_CANCELLED,
};
use crate::db::Db;
use crate::error::{AppError, AppResult};

const MAX_BYTES: usize = 1024 * 1024;

#[derive(Deserialize)]
pub struct SocketRequest {
    protocol: String,
    url: String,
    body: String,
    hex: bool,
    wait_reply: bool,
    request_id: String,
    interface_id: Option<i64>,
    folder_id: Option<i64>,
}

#[derive(Serialize)]
pub struct SocketReply {
    body: String,
    bytes: usize,
    hex: bool,
    duration_ms: u128,
    history_id: i64,
}

fn decode_payload(body: &str, hex: bool) -> AppResult<Vec<u8>> {
    if !hex {
        if body.len() > MAX_BYTES {
            return Err(AppError::msg("Message exceeds 1 MiB"));
        }
        return Ok(body.as_bytes().to_vec());
    }
    let mut data = Vec::new();
    let mut high = None;
    for c in body.chars().filter(|c| !c.is_ascii_whitespace()) {
        let digit = c
            .to_digit(16)
            .ok_or_else(|| AppError::msg("Invalid HEX digit"))? as u8;
        if let Some(h) = high.take() {
            if data.len() >= MAX_BYTES {
                return Err(AppError::msg("Message exceeds 1 MiB"));
            }
            data.push(h << 4 | digit);
        } else {
            high = Some(digit);
        }
    }
    if high.is_some() {
        return Err(AppError::msg("HEX requires two digits per byte"));
    }
    Ok(data)
}

fn endpoint(protocol: &str, raw: &str) -> AppResult<(String, u16)> {
    let invalid = || AppError::msg("Expected host:port or [IPv6]:port");
    let url = Url::parse(raw).map_err(|_| invalid())?;
    if !matches!(protocol, "TCP" | "UDP")
        || !url.scheme().eq_ignore_ascii_case(protocol)
        || !matches!(url.path(), "" | "/")
        || url.query().is_some()
        || url.fragment().is_some()
        || !url.username().is_empty()
        || url.password().is_some()
    {
        return Err(invalid());
    }
    let host = match url.host().ok_or_else(invalid)? {
        url::Host::Ipv6(ip) => ip.to_string(),
        other => other.to_string(),
    };
    Ok((host, url.port().filter(|p| *p > 0).ok_or_else(invalid)?))
}

async fn exchange(protocol: &str, raw: &str, data: &[u8], wait: bool) -> AppResult<Vec<u8>> {
    let (host, port) = endpoint(protocol, raw)?;
    let target = (host.as_str(), port);
    if protocol == "UDP" {
        if data.len() > 65507 {
            return Err(AppError::msg("UDP payload exceeds 65507 bytes"));
        }
        let addr: SocketAddr = lookup_host(target)
            .await?
            .next()
            .ok_or_else(|| AppError::msg("Host not found"))?;
        let socket = UdpSocket::bind(if addr.is_ipv4() {
            "0.0.0.0:0"
        } else {
            "[::]:0"
        })
        .await?;
        socket.connect(addr).await?;
        socket.send(data).await?;
        if !wait {
            return Ok(Vec::new());
        }
        let mut buf = vec![0; 65535];
        let n = socket.recv(&mut buf).await?;
        buf.truncate(n);
        return Ok(buf);
    }

    let mut stream = timeout(
        Duration::from_secs(CONNECT_TIMEOUT_SECS),
        TcpStream::connect(target),
    )
    .await
    .map_err(|_| AppError::msg("TCP connection timed out"))??;
    stream.write_all(data).await?;
    stream.shutdown().await?;
    let mut reply = Vec::new();
    let mut buf = [0; 8192];
    while wait {
        // Raw TCP has no message boundaries. Stop on EOF or a pause after the first byte.
        let n = if reply.is_empty() {
            stream.read(&mut buf).await?
        } else {
            match timeout(Duration::from_millis(300), stream.read(&mut buf)).await {
                Ok(n) => n?,
                Err(_) => break,
            }
        };
        if n == 0 {
            break;
        }
        if reply.len() + n > MAX_BYTES {
            return Err(AppError::msg("TCP reply exceeds 1 MiB"));
        }
        reply.extend_from_slice(&buf[..n]);
    }
    Ok(reply)
}

#[tauri::command]
pub async fn send_socket_request(
    db: State<'_, Db>,
    hub: State<'_, HttpRequestHub>,
    args: SocketRequest,
) -> AppResult<SocketReply> {
    let secs = db.with_conn(|conn| {
        Ok(resolve_request_options(conn, args.folder_id, args.interface_id)?.0)
    })?;
    let data = decode_payload(&args.body, args.hex)?;
    let start = Instant::now();
    let cancel = hub.register(&args.request_id);
    let task = exchange(&args.protocol, &args.url, &data, args.wait_reply);
    let result = tokio::select! {
        biased;
        _ = cancel => Err(AppError::msg(REQUEST_CANCELLED)),
        result = async {
            if secs == 0 { task.await } else {
                timeout(Duration::from_secs(secs), task).await.map_err(|_| AppError::msg("Socket request timed out"))?
            }
        } => result,
    };
    hub.unregister(&args.request_id);
    let reply = result?;
    let duration_ms = start.elapsed().as_millis();
    let bytes = if args.wait_reply {
        reply.len()
    } else {
        data.len()
    };
    let hex = args.hex || std::str::from_utf8(&reply).is_err();
    let body = if hex {
        use std::fmt::Write;
        let mut s = String::with_capacity(reply.len() * 3);
        for byte in reply {
            if !s.is_empty() {
                s.push(' ');
            }
            let _ = write!(s, "{byte:02X}");
        }
        s
    } else {
        String::from_utf8(reply).map_err(|_| AppError::msg("Invalid UTF-8"))?
    };
    let history_id = record_history(
        &db,
        args.interface_id,
        &args.protocol,
        &args.url,
        0,
        duration_ms,
    )?;
    Ok(SocketReply {
        body,
        bytes,
        hex,
        duration_ms,
        history_id,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::net::TcpListener;

    #[test]
    fn validates_payload_and_endpoint() {
        assert_eq!(decode_payload("00 ff\n12", true).unwrap(), [0, 255, 18]);
        assert!(decode_payload("F", true).is_err());
        assert!(decode_payload("GG", true).is_err());
        assert!(endpoint("TCP", "udp://localhost:9000").is_err());
        assert!(endpoint("UDP", "udp://localhost").is_err());
        assert_eq!(
            endpoint("TCP", "tcp://[::1]:3000").unwrap(),
            ("::1".into(), 3000)
        );
    }

    #[tokio::test]
    async fn tcp_echo() {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let url = format!("tcp://{}", listener.local_addr().unwrap());
        let server = tokio::spawn(async move {
            let (mut s, _) = listener.accept().await.unwrap();
            let mut buf = Vec::new();
            s.read_to_end(&mut buf).await.unwrap();
            s.write_all(&buf).await.unwrap();
        });
        let data = vec![42; 20000];
        assert_eq!(
            timeout(Duration::from_secs(3), exchange("TCP", &url, &data, true))
                .await
                .unwrap()
                .unwrap(),
            data
        );
        server.await.unwrap();
    }

    #[tokio::test]
    async fn udp_send_only() {
        let socket = UdpSocket::bind("127.0.0.1:0").await.unwrap();
        let url = format!("udp://{}", socket.local_addr().unwrap());
        let mut buf = [0; 16];
        timeout(Duration::from_secs(3), async {
            assert!(exchange("UDP", &url, b"hello", false)
                .await
                .unwrap()
                .is_empty());
            let n = socket.recv(&mut buf).await.unwrap();
            assert_eq!(&buf[..n], b"hello");
        })
        .await
        .unwrap();
    }

    #[tokio::test]
    async fn udp_echo() {
        let socket = UdpSocket::bind("127.0.0.1:0").await.unwrap();
        let url = format!("udp://{}", socket.local_addr().unwrap());
        let server = tokio::spawn(async move {
            let mut buf = [0; 8];
            let (n, peer) = socket.recv_from(&mut buf).await.unwrap();
            socket.send_to(&buf[..n], peer).await.unwrap();
        });
        let data = [0, 255, 1];
        assert_eq!(
            timeout(Duration::from_secs(3), exchange("UDP", &url, &data, true))
                .await
                .unwrap()
                .unwrap(),
            data
        );
        server.await.unwrap();
    }
}
