#!/usr/bin/env bash
set -euo pipefail

# Terminals opened by an existing desktop session can have a stale group list.
socket=/var/run/docker.sock
if [[ -S "$socket" && ! -w "$socket" && $(stat -c %G "$socket") == docker ]] &&
   [[ ${DOCKER_CONTEXT:-default} == default && ${DOCKER_HOST:-unix:///var/run/docker.sock} == unix:///var/run/docker.sock ]] &&
   [[ $(docker context show) == default && " $(id -nG "$(id -un)") " == *" docker "* ]]; then
  printf -v command '%q ' docker compose --profile upstream "$@"
  if command -v sg >/dev/null; then
    exec sg docker -c "$command"
  fi
  exec newgrp docker -c "$command"
fi

exec docker compose --profile upstream "$@"
