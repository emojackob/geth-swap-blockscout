#!/usr/bin/env bash
# One command. No env file. Defaults are in the compose file and the admin service.
set -euo pipefail
cd "$(dirname "$0")"

if ! command -v docker >/dev/null 2>&1; then
  echo "Docker is required. Install Docker Engine and the compose plugin, then run ./up.sh again."
  exit 1
fi

./compose.sh up -d "$@" || {
  status=$?
  if [[ $(./compose.sh ps -a --format '{{.ExitCode}}' deploy) =~ ^[1-9][0-9]*$ ]]; then
    ./compose.sh logs --no-color --tail 30 deploy >&2
  fi
  exit "$status"
}
if [[ -n "$(./compose.sh ps -q api)" ]]; then
  ./storage.sh
fi
echo
echo "BSC Lab is starting."
echo "  RPC        http://localhost:8545   chain id 56056"
echo "  WebSocket  ws://localhost:8546"
echo "  Blockscout http://localhost:4000"
echo "  Admin      http://localhost:18080"
echo "  PancakeSwap Web  http://localhost:18082 (upstream networks)"
echo "  Local V2 swap    http://localhost:18081/#/swap (chain 56056)"
echo "  Storage    http://localhost:18080/storage"
echo "  Faucet     http://localhost:18080/faucet"
echo
echo "For LAN access, replace localhost with this host’s IP address."
echo "Deployed addresses: GET http://localhost:18080/api/deployments"
echo "Allowlist and faucet limits: Admin, Settings."
echo "Stop with ./down.sh"
