"""Build Infinity core with its upstream settings and initialized submodules."""
import argparse
import json
from pathlib import Path
import subprocess

parser = argparse.ArgumentParser()
parser.add_argument("source", type=Path)
parser.add_argument("--solc", default="solc")
args = parser.parse_args()
if "0.8.26+commit.8a97fa7a" not in subprocess.check_output([args.solc, "--version"], text=True):
    parser.error("Infinity core requires solc 0.8.26+commit.8a97fa7a")

targets = {
    "src/Vault.sol": "Vault",
    "src/pool-cl/CLPoolManager.sol": "CLPoolManager",
    "src/pool-bin/BinPoolManager.sol": "BinPoolManager",
}
settings = {
    "viaIR": True,
    "optimizer": {"enabled": True, "runs": 25666},
    "evmVersion": "cancun",
    "metadata": {"bytecodeHash": "none"},
    "remappings": ["@openzeppelin/=lib/openzeppelin-contracts/", "solmate/=lib/solmate/"],
    "outputSelection": {path: {name: ["abi", "evm.bytecode.object"]} for path, name in targets.items()},
}
request = {"language": "Solidity", "sources": {p: {"urls": [p]} for p in targets}, "settings": settings}
lib = args.source.resolve() / "lib"
allowed_paths = ",".join(str((lib / name).resolve()) for name in ("solmate", "openzeppelin-contracts"))
result = subprocess.run(
    [args.solc, "--base-path", ".", "--allow-paths", allowed_paths, "--standard-json"],
    cwd=args.source, input=json.dumps(request), capture_output=True, text=True, check=True,
)
output = json.loads(result.stdout)
for diagnostic in output.get("errors", []):
    if diagnostic["severity"] == "error":
        raise SystemExit(diagnostic["formattedMessage"])
artifacts = {}
for path, name in targets.items():
    contract = output["contracts"][path][name]
    artifacts[name] = {"abi": contract["abi"], "bytecode": "0x" + contract["evm"]["bytecode"]["object"]}
dest = Path(__file__).parent / "artifacts/pancake-infinity.json"
dest.write_text(json.dumps(artifacts, separators=(",", ":")) + "\n")
