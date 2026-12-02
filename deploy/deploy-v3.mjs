import { parseAbi, parseEther, stringToHex, zeroAddress } from "viem";

// Save each address before configuring the next contract so an interrupted
// upgrade resumes against the same factory and pool.
export async function installV3(doc, { client, account, ensure: ensureContract, write, abiOf, save }) {
  const contracts = doc.contracts;
  const ensure = (name, args) => ensureContract(doc, name, args);
  function read(address, abi, functionName, args = []) {
    return client.readContract({ address, abi, functionName, args });
  }
  const lab = contracts.LabToken.address;
  const wbnb = contracts.WBNB.address;
  const deployer = await ensure("PancakeV3PoolDeployer");
  const factory = await ensure("PancakeV3Factory", [deployer]);
  const bound = await read(deployer, abiOf("PancakeV3PoolDeployer"), "factoryAddress");
  if (bound === zeroAddress) {
    await write(deployer, abiOf("PancakeV3PoolDeployer"), "setFactoryAddress", [factory]);
  } else if (bound.toLowerCase() !== factory.toLowerCase()) {
    throw new Error("V3 pool deployer is bound to a different factory");
  }
  const args = [deployer, factory, wbnb];
  await ensure("SwapRouter", args);
  await ensure("QuoterV2", args);
  const renderer = await ensure("NFTDescriptorEx");
  if (!contracts.NFTDescriptorEx.configureTx) {
    contracts.NFTDescriptorEx.configureTx = await write(renderer, abiOf("NFTDescriptorEx"), "toggleSwitchAndUpdateNFTDomain", [false, ""]);
    save(doc);
  }
  const descriptor = await ensure("NonfungibleTokenPositionDescriptor", [wbnb, stringToHex("BNB", { size: 32 }), renderer]);
  const manager = await ensure("NonfungiblePositionManager", [...args, descriptor]);
  const managerAbi = abiOf("NonfungiblePositionManager");
  const fee = 2500;
  const [token0, token1] = [lab, wbnb].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
  const labFirst = token0 === lab;
  const getPool = () => read(factory, abiOf("PancakeV3Factory"), "getPool", [token0, token1, fee]);
  const poolAbi = parseAbi([
    "function liquidity() view returns (uint128)",
    "function slot0() view returns (uint160,int24,uint16,uint16,uint16,uint32,bool)",
  ]);
  let pool = await getPool();
  // V2 starts with 1000 LAB per BNB. sqrtPriceX96 encodes sqrt(token1/token0).
  if (pool === zeroAddress || (await read(pool, poolAbi, "slot0"))[0] === 0n) {
    const ratio = labFirst ? (1n << 192n) / 1000n : (1n << 192n) * 1000n;
    await write(manager, managerAbi, "createAndInitializePoolIfNecessary", [token0, token1, fee, sqrt(ratio)]);
    pool = await getPool();
  }
  let needsSeed = false;
  if (await read(pool, poolAbi, "liquidity") === 0n) {
    const seed = doc.v3?.seedTx && await client.getTransactionReceipt({ hash: doc.v3.seedTx }).catch(error => {
      if (error.name === "TransactionReceiptNotFoundError") return null;
      throw error;
    });
    needsSeed = !seed || seed.status !== "success" ||
      (await client.getBlock({ blockNumber: seed.blockNumber })).hash !== seed.blockHash;
  }
  if (needsSeed) {
    const labAmount = parseEther("10000");
    const wbnbAmount = parseEther("10");
    for (const [name, token, desired] of [["LabToken", lab, labAmount], ["WBNB", wbnb, wbnbAmount]]) {
      const abi = abiOf(name);
      const balance = await read(token, abi, "balanceOf", [account]);
      if (balance < desired) {
        const deficit = desired - balance;
        if (name === "LabToken") await write(lab, abi, "mint", [account, deficit]);
        else await write(wbnb, abi, "deposit", [], deficit);
      }
      if (await read(token, abi, "allowance", [account, manager]) < desired) {
        await write(token, abi, "approve", [manager, desired]);
      }
    }
    const seedTx = await write(manager, managerAbi, "mint", [{
      token0, token1, fee, tickLower: -887250, tickUpper: 887250,
      amount0Desired: labFirst ? labAmount : wbnbAmount, amount1Desired: labFirst ? wbnbAmount : labAmount,
      amount0Min: 0n, amount1Min: 0n, recipient: account, deadline: BigInt(Math.floor(Date.now() / 1000) + 600),
    }]);
    doc.v3 = { pool, token0, token1, fee, seedTx };
  } else {
    doc.v3 = { ...doc.v3, pool, token0, token1, fee };
  }
  save(doc);
}

export function sqrt(value) {
  let result = value;
  let next = (value + 1n) / 2n;
  while (next < result) {
    result = next;
    next = (result + value / result) / 2n;
  }
  return result;
}
