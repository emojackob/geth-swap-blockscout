import { ensureValidator } from "./init-validator.mjs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { installInfinity } from "./deploy-infinity.mjs";
import { installV3 } from "./deploy-v3.mjs";
import { createPublicClient, createWalletClient, http, parseEther, parseGwei } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { defineChain } from "viem";
import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from "node:fs";
import { dirname } from "node:path";

const chainId = 56056;
// Anvil/Hardhat account 0. Test only. Same key the faucet uses.
const pk = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";
const dataRoot = existsSync("/data") ? "/data" : "data";
const outPath = `${dataRoot}/deployments.json`;
const activityPath = `${dataRoot}/activity.jsonl`;
const artifactPath = new URL("./artifacts/pancake-v2.json", import.meta.url);

async function pickRpc() {
  for (const url of ["http://127.0.0.1:8545", "http://host.docker.internal:8545"]) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: '{"jsonrpc":"2.0","id":1,"method":"eth_chainId","params":[]}',
      });
      if (res.ok) return url;
    } catch {
      // try the next candidate
    }
  }
  return "http://127.0.0.1:8545";
}

const rpcUrl = process.env.LAB_DEPLOY_RPC || await pickRpc();

const artifacts = JSON.parse(readFileSync(artifactPath, "utf8"));
// Use the same Multicall3 creation bytecode shipped with the lockfile-pinned viem.
const { multicall3Bytecode } = await import(new URL('../constants/contracts.js', import.meta.resolve('viem/actions')));
artifacts.contracts.Multicall3 = { abi: [], bytecode: multicall3Bytecode };
Object.assign(artifacts.contracts, JSON.parse(readFileSync(new URL("./artifacts/pancake-v3.json", import.meta.url), "utf8")));
Object.assign(artifacts.contracts, JSON.parse(readFileSync(new URL("./artifacts/pancake-infinity.json", import.meta.url), "utf8")));
const account = privateKeyToAccount(pk.startsWith("0x") ? pk : `0x${pk}`);
const chain = defineChain({
  id: chainId,
  name: "BSC Lab",
  nativeCurrency: { name: "BNB", symbol: "BNB", decimals: 18 },
  rpcUrls: { default: { http: [rpcUrl] } },
});
const publicClient = createPublicClient({ chain, transport: http(rpcUrl), pollingInterval: 500 });
const wallet = createWalletClient({ account, chain, transport: http(rpcUrl) });

function abiOf(name) {
  return artifacts.contracts[name].abi;
}
function bytecodeOf(name) {
  return artifacts.contracts[name].bytecode;
}

async function waitForChain() {
  for (let i = 0; i < 120; i++) {
    try {
      const id = await publicClient.getChainId();
      const block = await publicClient.getBlockNumber();
      if (id === chainId && block >= 12n) {
        console.log(`chain ${id} at block ${block}`);
        return;
      }
      console.log(`waiting for chain ${chainId} and block >= 12 (have ${id} / ${block})`);
    } catch (err) {
      console.log(`rpc not ready: ${err.shortMessage ?? err.message ?? err}`);
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error("timed out waiting for the local chain");
}

async function feeFields() {
  const block = await publicClient.getBlock();
  if (block.baseFeePerGas != null) {
    return {
      maxFeePerGas: parseGwei("5"),
      maxPriorityFeePerGas: parseGwei("1"),
    };
  }
  return { gasPrice: parseGwei("1") };
}

// A retained transaction index can return an old receipt for an identical
// signed transaction after genesis is replayed. Wait for canonical inclusion.
async function confirmedReceipt(hash, scanFrom) {
  const deadline = Date.now() + 180_000;
  while (Date.now() < deadline) {
    let receipt = await publicClient.request({ method: "eth_getTransactionReceipt", params: [hash] });
    if (receipt) {
      const block = await publicClient.request({ method: "eth_getBlockByNumber", params: [receipt.blockNumber, false] });
      const head = await publicClient.getBlockNumber({ cacheTime: 0 });
      if (block?.hash !== receipt.blockHash || !block.transactions.includes(hash)) {
        // An indexed receipt can still refer to a fork. Read the receipts for
        // the canonical block containing our submitted transaction instead.
        receipt = null;
        while (scanFrom < head) {
          const candidate = await publicClient.getBlock({ blockNumber: scanFrom++ });
          if (!candidate.transactions.includes(hash)) continue;
          const receipts = await publicClient.request({ method: "eth_getBlockReceipts", params: [candidate.hash] });
          receipt = receipts.find(item => item.transactionHash === hash && item.blockHash === candidate.hash);
          break;
        }
      }
      if (receipt && head > BigInt(receipt.blockNumber)) {
        if (receipt.status !== "0x1") throw new Error(`Transaction failed: ${hash} (gas used ${BigInt(receipt.gasUsed)})`);
        return receipt;
      }
    }
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  throw new Error(`Timed out waiting for canonical confirmation of ${hash}`);
}

async function deploy(name, args = []) {
  const startBlock = await publicClient.getBlockNumber({ cacheTime: 0 });
  const hash = await wallet.deployContract({
    abi: abiOf(name),
    bytecode: bytecodeOf(name),
    args,
    ...(await feeFields()),
  });
  const receipt = await confirmedReceipt(hash, startBlock);
  if (!receipt.contractAddress) {
    throw new Error(`${name} deployment failed: ${hash}`);
  }
  console.log(`${name} ${receipt.contractAddress} ${hash}`);
  return { address: receipt.contractAddress, tx: hash };
}

async function write(address, abi, functionName, args, value, sender = account) {
  // These are known lab bootstrap calls. A new BSC chain can estimate only
  // intrinsic gas for a just-created contract. Unused gas is returned.
  const startBlock = await publicClient.getBlockNumber({ cacheTime: 0 });
  const hash = await wallet.writeContract({
    account: sender,
    address,
    abi,
    functionName,
    args,
    gas: 8_000_000n,
    value,
    ...(await feeFields()),
  });
  await confirmedReceipt(hash, startBlock);
  return hash;
}

function record(kind, hash, detail) {
  try {
    const item = { at: new Date().toISOString(), kind, hash, detail, status: "success" };
    execFileSync("python3", [
      fileURLToPath(new URL("./rotate_log.py", import.meta.url)), "activity", activityPath, JSON.stringify(item),
    ]);
  } catch (err) {
    console.warn("activity log skipped", err.message);
  }
}

async function alreadyDeployed() {
  if (!existsSync(outPath)) return null;
  try {
    const prev = JSON.parse(readFileSync(outPath, "utf8"));
    if (prev.chainId !== chainId || !prev.contracts?.PancakeRouter?.address) return null;
    const code = await publicClient.getBytecode({ address: prev.contracts.PancakeRouter.address });
    if (code && code !== "0x") {
      console.log("router already deployed, resuming from", outPath);
      return prev;
    }
  } catch (err) {
    console.warn("existing deployment file ignored", err.message);
  }
  return null;
}

await waitForChain();
await ensureValidator(publicClient, write);
const existing = await alreadyDeployed();
function saveDeployment(doc) {
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath + ".tmp", JSON.stringify(doc, null, 2));
  renameSync(outPath + ".tmp", outPath);
}

async function ensure(doc, name, args = []) {
  const previous = doc.contracts[name];
  if (previous && await publicClient.getBytecode({ address: previous.address })) return previous.address;
  doc.contracts[name] = await deploy(name, args);
  saveDeployment(doc);
  return doc.contracts[name].address;
}

async function installProtocols(doc) {
  const context = { client: publicClient, account: account.address, ensure, write, abiOf, save: saveDeployment };
  await installV3(doc, context);
  await installInfinity(doc, context);
}

const savedPool = existing?.pools?.[0];
const poolOnChain = savedPool && await publicClient.readContract({
  address: existing.contracts.PancakeFactory.address, abi: abiOf("PancakeFactory"),
  functionName: "getPair", args: [savedPool.token0, savedPool.token1],
});
if (existing && savedPool && poolOnChain.toLowerCase() === savedPool.address.toLowerCase()) {
  const addr = existing.contracts.Multicall3?.address;
  if (!addr || !(await publicClient.getBytecode({ address: addr }))) {
    existing.contracts.Multicall3 = await deploy("Multicall3");
    saveDeployment(existing);
  }
  await installProtocols(existing);
  process.exit(0);
}

// Checkpoint base contracts separately until the seeded V2 manifest is ready.
const checkpointPath = `${dataRoot}/v2-contracts.json`;
const baseContracts = existsSync(checkpointPath) ? JSON.parse(readFileSync(checkpointPath, "utf8")) : {};
async function baseContract(name, args = []) {
  const previous = baseContracts[name];
  if (previous) {
    const receipt = await publicClient.getTransactionReceipt({ hash: previous.tx }).catch(() => null);
    if (receipt?.status === "success" && receipt.contractAddress?.toLowerCase() === previous.address.toLowerCase() &&
        await publicClient.getBytecode({ address: previous.address })) return previous;
  }
  baseContracts[name] = await deploy(name, args);
  mkdirSync(dataRoot, { recursive: true });
  writeFileSync(checkpointPath + ".tmp", JSON.stringify(baseContracts));
  renameSync(checkpointPath + ".tmp", checkpointPath);
  return baseContracts[name];
}

const wbnb = await baseContract("WBNB");
const lab = await baseContract("LabToken");
const factory = await baseContract("PancakeFactory", [account.address]);
const router = await baseContract("PancakeRouter", [factory.address, wbnb.address]);

const labAmount = parseEther("1000000");
const wbnbAmount = parseEther("1000");
const mintTx = await write(lab.address, abiOf("LabToken"), "mint", [account.address, labAmount]);
const depositTx = await write(wbnb.address, abiOf("WBNB"), "deposit", [], wbnbAmount);
const max = (1n << 256n) - 1n;
await write(lab.address, abiOf("LabToken"), "approve", [router.address, max]);
await write(wbnb.address, abiOf("WBNB"), "approve", [router.address, max]);
const deadline = BigInt(Math.floor(Date.now() / 1000) + 3600);
const liquidityTx = await write(router.address, abiOf("PancakeRouter"), "addLiquidity", [
  lab.address,
  wbnb.address,
  labAmount,
  wbnbAmount,
  0n,
  0n,
  account.address,
  deadline,
]);

const pair = await publicClient.readContract({
  address: factory.address,
  abi: abiOf("PancakeFactory"),
  functionName: "getPair",
  args: [lab.address, wbnb.address],
});
const token0 = await publicClient.readContract({
  address: pair,
  abi: artifacts.contracts.PancakePair.abi,
  functionName: "token0",
});
const token1 = await publicClient.readContract({
  address: pair,
  abi: artifacts.contracts.PancakePair.abi,
  functionName: "token1",
});

const doc = {
  chainId,
  deployedAt: new Date().toISOString(),
  deployer: account.address,
  initCodeHash: artifacts.initCodeHash,
  feeBps: artifacts.feeBps,
  contracts: {
    WBNB: wbnb,
    LabToken: lab,
    PancakeFactory: factory,
    PancakeRouter: router,
    Multicall3: await deploy("Multicall3"),
  },
  pools: [
    {
      address: pair,
      token0,
      token1,
      symbol0: token0.toLowerCase() === lab.address.toLowerCase() ? "LAB" : "WBNB",
      symbol1: token1.toLowerCase() === lab.address.toLowerCase() ? "LAB" : "WBNB",
      tx: liquidityTx,
    },
  ],
  notes: {
    seed: "1,000,000 LAB and 1,000 WBNB added as the default LAB/WBNB pool",
    txs: { mintTx, depositTx, liquidityTx },
  },
};

if (existing && ["WBNB", "LabToken"].every(name =>
  existing.contracts[name]?.address.toLowerCase() === doc.contracts[name].address.toLowerCase())) {
  for (const [name, contract] of Object.entries(existing.contracts)) {
    if (doc.contracts[name]) continue;
    const receipt = await publicClient.getTransactionReceipt({ hash: contract.tx }).catch(() => null);
    if (receipt?.status === "success" && receipt.contractAddress?.toLowerCase() === contract.address.toLowerCase() &&
        (await publicClient.getBlock({ blockNumber: receipt.blockNumber })).hash === receipt.blockHash) {
      doc.contracts[name] = contract;
    }
  }
  if (doc.contracts.NonfungiblePositionManager) doc.v3 = existing.v3;
  if (doc.contracts.Vault) doc.infinity = existing.infinity;
}
saveDeployment(doc);
record("deploy", router.tx, "PancakeRouter");
record("pool", liquidityTx, "LAB/WBNB");
await installProtocols(doc);
console.log("wrote", outPath);
