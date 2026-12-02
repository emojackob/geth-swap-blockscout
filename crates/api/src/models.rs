use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeployedContract {
    pub address: String,
    pub tx: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PoolRecord {
    pub address: String,
    pub token0: String,
    pub token1: String,
    pub symbol0: String,
    pub symbol1: String,
    pub tx: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Deployments {
    pub chain_id: u64,
    pub deployed_at: String,
    pub deployer: String,
    pub init_code_hash: String,
    pub fee_bps: u32,
    pub contracts: std::collections::BTreeMap<String, DeployedContract>,
    pub pools: Vec<PoolRecord>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub v3: Option<V3Pool>,
    #[serde(default)]
    pub infinity: std::collections::BTreeMap<String, InfinityPool>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InfinityPool {
    pub pool_id: String,
    pub key: InfinityPoolKey,
    pub initialize_tx: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InfinityPoolKey {
    pub currency0: String,
    pub currency1: String,
    pub hooks: String,
    pub pool_manager: String,
    pub fee: u32,
    pub parameters: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct V3Pool {
    pub pool: String,
    pub token0: String,
    pub token1: String,
    pub fee: u32,
    pub seed_tx: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DevAccount {
    pub name: String,
    pub address: String,
    #[serde(rename = "privateKey")]
    pub private_key: String,
    pub role: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Activity {
    pub at: String,
    pub kind: String,
    pub hash: String,
    pub detail: String,
    pub status: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SiweMessageRequest {
    pub address: String,
    pub chain_id: u64,
}

#[derive(Deserialize)]
pub struct VerifyRequest {
    pub message: String,
    pub signature: String,
}

#[derive(Deserialize)]
pub struct PasswordLogin {
    pub username: String,
    pub password: String,
}

#[derive(Serialize, Deserialize)]
pub enum Principal {
    #[serde(rename = "address")]
    Wallet(String),
    #[serde(rename = "username")]
    Account(String),
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Identity {
    #[serde(flatten)]
    pub principal: Principal,
    pub chain_id: u64,
    pub role: &'static str,
}

#[derive(Deserialize)]
pub struct FaucetRequest {
    pub address: String,
    pub asset: String,
    pub amount: String,
}
