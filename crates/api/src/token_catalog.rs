use std::{
    collections::{HashMap, HashSet},
    sync::Arc,
    time::{Duration, Instant},
};

use alloy::{
    primitives::Address,
    providers::{Provider, ProviderBuilder},
};
use axum::{extract::State, Json};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::{error::ApiError, AppState};

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Token {
    address: Address,
    symbol: String,
    name: String,
    decimals: u8,
    deployed_at: Option<u64>,
}

#[derive(Default)]
pub struct Catalog {
    snapshot: Option<(Instant, Vec<Token>)>,
}

#[derive(Deserialize)]
struct Page {
    items: Vec<IndexedToken>,
    next_page_params: Option<HashMap<String, Value>>,
}

#[derive(Deserialize)]
struct IndexedToken {
    address_hash: Address,
    name: Option<String>,
    symbol: Option<String>,
    decimals: Option<String>,
}

fn upstream(error: impl std::fmt::Display) -> ApiError {
    ApiError::Upstream(format!("Token directory: {error}"))
}

// Archive state also covers CREATE2 and contracts created inside another transaction.
async fn deployment_time(provider: &impl Provider, address: Address, mut high: u64) -> Option<u64> {
    if provider
        .get_code_at(address)
        .number(high)
        .await
        .ok()?
        .is_empty()
    {
        return None;
    }
    let mut low = 0;
    while low < high {
        let mid = low + (high - low) / 2;
        if provider
            .get_code_at(address)
            .number(mid)
            .await
            .ok()?
            .is_empty()
        {
            low = mid + 1;
        } else {
            high = mid;
        }
    }
    let block = provider.get_block_by_number(low.into()).await.ok()??;
    Some(block.header.timestamp)
}

pub async fn list(State(state): State<Arc<AppState>>) -> Result<Json<Vec<Token>>, ApiError> {
    let mut cache = state.catalog.lock().await;
    if let Some((at, tokens)) = &cache.snapshot {
        if at.elapsed() < Duration::from_secs(5) {
            return Ok(Json(tokens.clone()));
        }
    }
    let known: HashMap<_, _> = cache
        .snapshot
        .iter()
        .flat_map(|(_, tokens)| tokens)
        .filter_map(|t| Some((t.address, t.deployed_at?)))
        .collect();
    let provider = ProviderBuilder::new()
        .connect(&state.cfg.rpc_url)
        .await
        .map_err(upstream)?;
    let height = provider.get_block_number().await.map_err(upstream)?;
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(8))
        .build()
        .map_err(upstream)?;
    let base =
        std::env::var("BLOCKSCOUT_API_URL").unwrap_or_else(|_| "http://localhost:4000".into());
    let mut params = HashMap::new();
    let mut seen = HashSet::new();
    let mut cursors = HashSet::new();
    let mut tokens = Vec::new();
    loop {
        params.insert("type".to_owned(), "ERC-20".to_owned());
        let response = client
            .get(format!("{base}/api/v2/tokens"))
            .query(&params)
            .send()
            .await
            .map_err(upstream)?
            .error_for_status()
            .map_err(upstream)?;
        let page: Page =
            serde_json::from_slice(&response.bytes().await.map_err(upstream)?).map_err(upstream)?;
        for item in page.items {
            let address = item.address_hash;
            let Some(decimals) = item.decimals.and_then(|d| d.parse().ok()) else {
                continue;
            };
            if !seen.insert(address) {
                continue;
            }
            let deployed_at = match known.get(&address) {
                Some(time) => Some(*time),
                None => deployment_time(&provider, address, height).await,
            };
            tokens.push(Token {
                address,
                symbol: item.symbol.unwrap_or_else(|| "UNKNOWN".into()),
                name: item.name.unwrap_or_else(|| "Unknown token".into()),
                decimals,
                deployed_at,
            });
        }
        let Some(next) = page.next_page_params else {
            break;
        };
        let cursor: std::collections::BTreeMap<_, _> = next
            .into_iter()
            .map(|(k, v)| {
                (
                    k,
                    v.as_str()
                        .map(str::to_owned)
                        .unwrap_or_else(|| v.to_string()),
                )
            })
            .collect();
        if !cursors.insert(cursor.clone()) {
            return Err(upstream("repeated pagination cursor"));
        }
        params = cursor.into_iter().collect();
    }
    tokens.sort_by(|a, b| {
        b.deployed_at
            .cmp(&a.deployed_at)
            .then(a.address.cmp(&b.address))
    });
    cache.snapshot = Some((Instant::now(), tokens.clone()));
    Ok(Json(tokens))
}
