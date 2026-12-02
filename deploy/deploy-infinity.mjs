import { encodeAbiParameters, keccak256, parseAbiParameters, toHex, zeroAddress } from "viem";
import { sqrt } from "./deploy-v3.mjs";

export async function installInfinity(doc, { ensure, client, abiOf, write, save }) {
  const vault = await ensure(doc, "Vault");
  const vaultAbi = abiOf("Vault");
  const lab = doc.contracts.LabToken.address;
  const wbnb = doc.contracts.WBNB.address;
  const [currency0, currency1] = [lab, wbnb].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
  const labFirst = currency0 === lab;
  const fee = 2500;
  const binStep = 25;
  // Each bin advances the token1/token0 price by a factor of 1 + binStep/10000.
  const activeId = 2 ** 23 + Math.round(Math.log(labFirst ? 0.001 : 1000) / Math.log1p(binStep / 10000));
  const sqrtPriceX96 = sqrt(labFirst ? (1n << 192n) / 1000n : (1n << 192n) * 1000n);
  doc.infinity ??= {};
  for (const [name, spacing, price] of [["CLPoolManager", 50, sqrtPriceX96], ["BinPoolManager", binStep, activeId]]) {
    const address = await ensure(doc, name, [vault]);
    const registered = await client.readContract({ address: vault, abi: vaultAbi, functionName: "isAppRegistered", args: [address] });
    if (!registered) await write(vault, vaultAbi, "registerApp", [address]);
    const parameters = toHex(BigInt(spacing) << 16n, { size: 32 });
    const key = { currency0, currency1, hooks: zeroAddress, poolManager: address, fee, parameters };
    const poolId = keccak256(encodeAbiParameters(
      parseAbiParameters("address,address,address,address,uint24,bytes32"),
      [currency0, currency1, zeroAddress, address, fee, parameters],
    ));
    const abi = abiOf(name);
    const slot = await client.readContract({ address, abi, functionName: "getSlot0", args: [poolId] });
    const previous = doc.infinity[name];
    let initializeTx = previous?.poolId === poolId ? previous.initializeTx : undefined;
    if (BigInt(slot[0]) === 0n) initializeTx = await write(address, abi, "initialize", [key, price]);
    doc.infinity[name] = { key, poolId, initializeTx };
    save(doc);
  }
}
