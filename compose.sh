#!/usr/bin/env bash
set -euo pipefail
exec "$(dirname "$0")/docker.sh" compose --profile upstream "$@"
