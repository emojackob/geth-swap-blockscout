import { bls12_381 as bls } from "@noble/curves/bls12-381";
import { encodePacked, hexToBytes, isAddressEqual, keccak256, parseAbi, toBytes, toHex } from "viem";
import { mnemonicToAccount } from "viem/accounts";

export const signer = "0x9fB29AAc15b9A4B7F17c3385939b007540f4d791";
const hub = "0x0000000000000000000000000000000000002002";
const abi = parseAbi([
  "function getValidatorElectionInfo(uint256,uint256) view returns (address[], uint256[], bytes[], uint256)",
  "function consensusToOperator(address) view returns (address)",
  "function minSelfDelegationBNB() view returns (uint256)",
  "function LOCK_AMOUNT() view returns (uint256)",
  "function createValidator(address,bytes,bytes,(uint64,uint64,uint64),(string,string,string,string)) payable",
]);

// Public Hardhat account 3 and a deterministic BLS key for this local chain only.
// Keep the operator separate from both the miner and the DEX deployer.
const operator = mnemonicToAccount("test test test test test test test test test test test junk", { addressIndex: 3 });
const voteKey = hexToBytes(keccak256(toBytes("BSC Lab vote key")));
const vote = toHex(bls.getPublicKey(voteKey));

function proof(chainId) {
  // StakeHub._checkVoteAddress verifies this packed hash via precompile 0x66.
  const digest = keccak256(encodePacked(["address", "bytes", "uint256"], [operator.address, vote, BigInt(chainId)]));
  return toHex(bls.sign(hexToBytes(digest), voteKey, { DST: "BLS_SIG_BLS12381G2_XMD:SHA-256_SSWU_RO_POP_" }));
}

export async function ensureValidator(client, write) {
  const chainId = await client.getChainId();
  if (chainId !== 56056) throw new Error(`Refusing to register on chain ${chainId}`);
  const read = (functionName, args = []) => client.readContract({ address: hub, abi, functionName, args });
  const election = () => read("getValidatorElectionInfo", [0n, 1n]);
  let info = await election();
  if (info[3] === 0n) {
    const [minimum, lock] = await Promise.all([read("minSelfDelegationBNB"), read("LOCK_AMOUNT")]);
    const hash = await write(hub, abi, "createValidator", [
      signer, vote, proof(chainId), [100n, 1000n, 100n], ["BscLab", "", "", ""],
    ], minimum + lock, operator);
    console.log(`Registered BscLab validator in ${hash}`);
    info = await election();
  }
  const [addresses, powers, votes, total] = info;
  if (total !== 1n || !isAddressEqual(addresses[0], signer) || !(powers[0] > 0n) ||
      votes[0] !== vote || !isAddressEqual(await read("consensusToOperator", [signer]), operator.address)) {
    throw new Error("StakeHub must have exactly one eligible BscLab validator with the configured signer, vote key and operator");
  }
  console.log(`StakeHub validator ready: ${signer}, voting power ${powers[0]}`);
}
