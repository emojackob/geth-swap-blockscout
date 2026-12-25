import assert from "node:assert/strict";
import test from "node:test";
import { bls12_381 as bls } from "@noble/curves/bls12-381";
import { encodePacked, hexToBytes, keccak256, parseEther } from "viem";
import { ensureValidator, signer } from "./init-validator.mjs";

const operator = "0x90F79bf6EB2c4f870365E785982E1f101E93b906";

function mockClient() {
  return {
    getChainId: async () => 56056,
    info: [[], [], [], 0n],
    readContract({ functionName }) {
      switch (functionName) {
        case "getValidatorElectionInfo": return this.info;
        case "consensusToOperator": return operator;
        case "minSelfDelegationBNB": return parseEther("2000");
        case "LOCK_AMOUNT": return parseEther("1");
        default: assert.fail(functionName);
      }
    },
  };
}

test("StakeHub registration uses a valid proof and only funds the validator once", async () => {
  const client = mockClient();
  await ensureValidator(client, async (hub, abi, name, [address, vote, proof], value, sender) => {
    assert.equal(hub, "0x0000000000000000000000000000000000002002");
    assert.equal(name, "createValidator");
    assert.equal(address, signer);
    assert.equal(sender.address, operator);
    assert.equal(value, parseEther("2001"));
    const digest = keccak256(encodePacked(["address", "bytes", "uint256"], [operator, vote, 56056n]));
    assert.ok(bls.verify(hexToBytes(proof), hexToBytes(digest), hexToBytes(vote), {
      DST: "BLS_SIG_BLS12381G2_XMD:SHA-256_SSWU_RO_POP_",
    }));
    client.info = [[address], [value], [vote], 1n];
    return "mock-receipt";
  });
  await ensureValidator(client, assert.fail);
  client.info[1][0] = 0n;
  await assert.rejects(ensureValidator(client, assert.fail), /eligible/);
});

test("rejects the wrong network, unexpected candidates and unsuccessful registration", async () => {
  const client = mockClient();
  await assert.rejects(ensureValidator({ ...client, getChainId: () => 56 }, assert.fail), /chain 56/);
  await assert.rejects(ensureValidator(client, async () => "no-state-change"), /eligible/);
  client.info = [[operator], [1n], ["0x"], 1n];
  await assert.rejects(ensureValidator(client, assert.fail), /eligible/);
  client.info = [[signer], [1n], ["0x"], 2n];
  await assert.rejects(ensureValidator(client, assert.fail), /eligible/);
});
