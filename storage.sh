#!/usr/bin/env bash
# Only send mount paths to the admin service. Keep the Docker socket on the host.
set -euo pipefail
cd "$(dirname "$0")"

ids=$(./compose.sh ps -q bsc blockscout-db blockscout-redis blockscout blockscout-proxy api)
[[ -n "$ids" ]] || { echo "No running lab containers" >&2; exit 1; }
mapfile -t containers <<< "$ids"
mounts=$(./docker.sh inspect --type container --format '
{{- $service := index .Config.Labels "com.docker.compose.service" -}}
{{- range .Mounts -}}
{"service":{{json $service}},"host":{{json .Source}},"target":{{json .Destination}}}
{{end -}}' "${containers[@]}")
[[ -n "$mounts" ]]
./compose.sh exec -T api sh -ec '
  tmp=$(mktemp /data/storage.XXXXXX)
  cat > "$tmp"
  mv "$tmp" /data/storage.jsonl
' <<< "$mounts"
