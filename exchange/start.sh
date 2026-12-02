#!/bin/sh
set -eu
jq -ec '
  select(.chainId == 56056 and .feeBps == 25) |
  {router: .contracts.PancakeRouter.address, factory: .contracts.PancakeFactory.address,
   wbnb: .contracts.WBNB.address, lab: .contracts.LabToken.address,
   multicall: .contracts.Multicall3.address, initCodeHash} |
  select(all(del(.initCodeHash)[]; test("^0x[0-9a-fA-F]{40}$")) and
         (.initCodeHash | test("^0x[0-9a-fA-F]{64}$")))
' /data/deployments.json > /tmp/contracts.json
printf 'window.bscLab = %s;\n' "$(cat /tmp/contracts.json)" > /usr/share/nginx/html/lab.js
