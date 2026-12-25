#!/bin/bash
set -euo pipefail

rpc="http://$(hostname -i | awk '{print $1}'):8545"
request() {
  curl -fsS --max-time 2 -H 'content-type: application/json' \
    -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"$1\",\"params\":$2}" "$rpc" |
    jq -er '.result // error(.error.message // "missing RPC result")'
}

head=$(request eth_getBlockByNumber '["latest",false]')
read -r height timestamp miner < <(jq -er '[.number,.timestamp,.miner] | @tsv' <<< "$head")
age=$(( $(date +%s) - timestamp ))
if (( height == 0 || age < -2 || age > 30 )); then
  echo "Stale or invalid head: $height, age ${age}s"
  exit 1
fi
previous=$(cat /tmp/bsc-last-height 2>/dev/null || echo 0)
echo "$height" > /tmp/bsc-last-height
if (( height <= previous )); then
  echo "Block height did not advance past $previous"
  exit 1
fi

# getValidatorElectionInfo(0,1) returns (address[],uint256[],bytes[],uint256).
# For one candidate, ABI words 3, 5 and 7 are total, consensus address and power.
input=$(printf '0x63a036b5%064x%064x' 0 1)
result=$(request eth_call "[{\"to\":\"0x0000000000000000000000000000000000002002\",\"data\":\"$input\"},\"latest\"]")
words=${result#0x}
if [[ ${words:192:64} != "$(printf '%064x' 1)" || ${words:344:40} != "${miner#0x}" ||
      ! ${words:448:64} =~ [1-9a-f] ]]; then
  echo "StakeHub must have one eligible candidate matching $miner"
  exit 1
fi
