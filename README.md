# BSC Lab

一条命令在本机拉起一条 **BNB Smart Chain 兼容的单节点测试链**，部署 PancakeSwap V2、V3 和 Infinity 核心合约，并提供 Blockscout、免登录水龙头，以及支持账号密码或钱包签名登录的管理台。

```bash
./up.sh
```

停止：`./down.sh`。连同链数据、浏览器数据库和已部署地址一起删除：`./down.sh -v`。

## 地址

| 用途 | 地址 |
| --- | --- |
| HTTP RPC | http://localhost:8545 |
| WebSocket | ws://localhost:8546 |
| Chain ID | **56056** |
| 原生币 | BNB |
| Blockscout | http://localhost:4000 （后端直连 http://localhost:4001） |
| PancakeSwap 本地 V2 交易页 | http://localhost:18081/#/swap |
| PancakeSwap 完整 Web 应用（上游网络） | http://localhost:18082 |
| 管理台 | http://localhost:18080 |
| 数据存储路径（登录后） | http://localhost:18080/storage |
| 水龙头（无需登录） | http://localhost:18080/faucet |
| 水龙头 API | `POST http://localhost:18080/api/faucet` |
| 已部署合约 | `GET http://localhost:18080/api/deployments`，文件在 Docker volume `lab-data` 的 `/data/deployments.json` |

所有已发布端口都监听宿主机的所有网卡。局域网设备可将上表的 `localhost` 替换为宿主机 IP，登录时请始终使用同一地址。管理台按访问 IP 生成 RPC、WebSocket、Blockscout 地址和 SIWE 域名。经典交易页也使用当前主机的 8545 端口。完整 Web 应用仍使用上游网络。

仅适用于可信测试网络。节点会解锁公开测试钥，RPC 开启了 debug，数据库和 Redis 端口也已发布。请在防火墙限制来源，避免在公网暴露这些服务。

容器之间的 Docker 网桥在部分 Linux 上转发不稳定，而且这版客户端把 `0.0.0.0` 绑成只监听 IPv6。所以 RPC 绑在容器自己的 IPv4 地址上，Postgres 和 Redis 也发布到宿主机，其余服务通过 `host.docker.internal` 访问已发布的端口。宿主机上的 RPC 仍然是 http://localhost:8545。

## 为什么是这条链

执行客户端是官方 **bnb-chain/bsc**（二进制名仍是 `geth`），镜像 **`ghcr.io/bnb-chain/bsc:1.8.2`**（标签没有 `v` 前缀；`v1.8.2-td-enhancement` 是另一条临时标签，这里不用）。对应提交 `54afaff4da31ac9e49ba646a4f65104edac5a2f3`。

没有用上游 go-ethereum。上游客户端没有 Parlia，也没有 BSC 预编译（`IsInBSC`）以及 Haber、Bohr、Pascal、Lorentz、Maxwell、Fermi、Osaka、Mendel、Pasteur、Jenner 这些 BSC 分叉。BSC 从 v1.5.2 起删除了 `--dev`，所以本环境使用 **一个验证人的 Parlia**，这是当前客户端能出块的最小形态。

创世文件来自 `bnb-chain/bsc-genesis-contract` 提交 `84641812a013eda1593e058aeed4dc116c7746eb` 的 `genesis-dev.json`，并做了三处本地修改：

- `chainId` 改为 **56056**（官方 dev 创世是 714）
- 补上客户端要求的 Osaka blob schedule（与 BSC 的 Cancun 参数相同）
- `pasteurTime` 设为 0，让主网已上线的 Pasteur 从创世生效。Jenner 留在客户端里但不激活：官方 dev 系统合约没有 payment lane 配置，打开 Jenner 会在第 9 块停出块

其余 BSC 分叉（到 Mendel / Osaka）在官方 dev 创世里已经是 0。

### 单验证人注册和跨天出块

请用 `./up.sh` 启动整套服务。只启动 `bsc` 容器不会完成新链注册。如果本地还缓存着旧的部署镜像，先执行 `./compose.sh build deploy`。已经停块且允许丢弃全部本地数据时，可以在构建后执行 `./down.sh -v` 再执行 `./up.sh`，这也会删除管理台设置。

每天 UTC 零点（北京时间 08:00），Parlia 从 StakeHub 读取候选人并更新验证人集合。开发版创世状态有出块地址，但 StakeHub 候选人列表为空。若到换日时仍为空，验证人合约会读取越界，导致出块失败。首次创世若距 UTC 零点不足两分钟，节点会等到新的一天再启动。

`deploy` 在第 12 块后、部署交易所之前，使用 Hardhat 3 号账户（`0x90F7…b906`）为原出块地址注册 BscLab。注册金额按合约读取，目前包含 2,000 测试 BNB 自质押和 1 测试 BNB 锁定额。投票密钥固定且公开，仅供本地使用。重启时脚本核对唯一候选人的地址、投票密钥、操作账户和正投票权。已有正确注册会跳过质押，遇到不匹配的名单则停止部署。

`bsc` 的健康检查每 5 秒检查区块高度是否增长、最新区块是否在 30 秒内，以及 StakeHub 是否只有一个有投票权且与出块地址一致的候选人。检查失败时可用 `./compose.sh logs --tail 30 deploy bsc` 查看启动和出块日志。Docker 标为 unhealthy 不会自动重置链数据。

运行注册逻辑测试可用 `cd deploy && npm ci && node --test init-validator.test.mjs`。

### 不要用 chain id 56

MetaMask 按 chain id 识别网络。本地节点如果广播 56，会和官方 BNB Smart Chain 撞车：钱包可能把本地 RPC 当成主网，或把测试交易发到主网。没有任何依赖强制要求 56，所以这里用 **56056**。请用下面的测试账户或单独的浏览器配置，不要导入持有真实资产的钱包。

## 测试账户

这些私钥是公开的测试钥。Anvil / Hardhat 账户，以及 BSC 创世仓库里注明 “only use in dev” 的验证人钥。**不要**把它们用于任何公共网络。

水龙头账户的创世余额为 9,999,999,999,999 BNB，其余四个测试账户各有 1,000,000,000 BNB。

| 名称 | 地址 | 私钥 | 权限 |
| --- | --- | --- | --- |
| 水龙头 / 管理员 | `0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266` | `0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80` | 水龙头签名、默认可登录管理台 |
| 管理员 | `0x70997970C51812dc3A010C7d01b50e0d17dc79C8` | `0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d` | 默认可登录 |
| 普通账户 | `0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC` | `0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a` | 有余额，不能登录管理台 |
| 普通账户 | `0x90F79bf6EB2c4f870365E785982E1f101E93b906` | `0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6` | 有余额，不能登录管理台 |
| 验证人 | `0x9fB29AAc15b9A4B7F17c3385939b007540f4d791` | `0x9b28f36fbd67381120752d6172ecdcf10e06ab2d9a1367aac00cdcd6ac7855d3` | 出块；默认可登录。节点为了出块会解锁这把钥，RPC 只应留在本机 |

管理台允许名单存在数据卷 `lab-data` 的 `settings.json` 里，启动时写入水龙头账户、Hardhat 1 和验证人。登录后在 Settings 里增减。不是“谁先签名谁就是管理员”。

## 水龙头

`POST /api/faucet` 不需要登录、签名或 API key。

```bash
curl -s http://localhost:18080/api/faucet \
  -H 'content-type: application/json' \
  -d '{"address":"0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC","asset":"bnb","amount":"10000"}'
```

`asset` 为 `bnb` 或 `lab`。`amount` 是整币数量。默认单次最多 1,000,000，超过 10,000 会再确认一次。这两个数，以及快捷金额和管理员名单，都在管理台 Settings 里改，不靠环境变量。按 IP 限流，只适合本机实验室。

## PancakeSwap

首次启动时 `deploy` 容器会等链出块，然后部署并写入 `deployments.json`。重复启动如果链上已有代码会直接跳过。

部署内容：

- WBNB
- LabToken（`LAB`，水龙头是 owner，可以 mint）
- PancakeFactory、PancakeRouter（V2，手续费 0.25%）
- 一笔初始流动性：1,000,000 LAB 和 1,000 WBNB

合约来自 Uniswap V2 core（GPL-3.0，改名为 Pancake）和 `pancakeswap/pancake-swap-periphery` `d769a6d`，手续费常量改成当前 V2 的 9975/10000，并用本次编译的 pair creation code 填上 init code hash。产物在 `deploy/artifacts/pancake-v2.json`。

本地经典 Exchange 界面接入 V2 工厂、路由和默认池。

## 管理台登录

打开 http://localhost:18080 ，默认用户名为 `admin`，密码为 `123456`。账号登录无需连接钱包；发起兑换时仍需钱包签名。水龙头可直接访问。

账号登录使用 `POST /api/auth/login`，JSON 字段为 `username` 和 `password`。可以在启动前设置环境变量 `ADMIN_USERNAME` 和 `ADMIN_PASSWORD` 覆盖本地默认值。两种登录方式共用会话和退出接口。

选择钱包登录时：

1. `POST /api/auth/siwe-message`，body 只有地址和 chain id。服务端自己构造 EIP-4361 消息（domain、URI、chain id、nonce、issued-at、10 分钟过期、30 秒 not-before）。
2. 钱包对**原文**做 `personal_sign`。连接钱包不会自动要签名。
3. `POST /api/auth/verify`。服务端用 `signinwithethereum` 0.8 校验 domain、URI、chain id、nonce、时间和签名。合约钱包走本地节点上的 ERC-1271 / ERC-6492，不会去打公共 BSC RPC。
4. 成功后轮换 session id，把身份放进服务端 session。Cookie 名 `id`，HttpOnly，SameSite=Strict，Path=/，不设 Domain。空闲 12 小时过期。本地 HTTP 不设 Secure。
5. 签名有效但不在允许名单里返回 403，不建立会话。

变更类的 `/api/auth/*` 和管理接口校验当前管理台的 `Origin` 或 `Referer`。使用 curl 调登录接口时，来源要与访问地址一致，例如访问 localhost 时加上 `-H 'Origin: http://localhost:18080'`。

管理服务的监听地址由 `LISTEN` 指定，默认 `0.0.0.0:18080`。不需要 `.env`。`./up.sh` 启用 Compose 的 upstream profile，首次构建会下载完整 Web 工作区的依赖。本地跑同样的检查用 `./ci.sh`，它不会接到 GitHub。

## 持久化

登录管理台，选择侧栏 **Storage**。默认显示 Docker 宿主机的绝对路径，切换到 **Container** 可以查看对应服务和容器内路径。可逐行复制。文件位置由 `./up.sh` 调用 `./storage.sh` 从 Docker 当前的挂载信息生成。直接使用 Compose 重建容器后，请执行 `./storage.sh` 并刷新页面，尤其是 Redis 的匿名卷可能变化。管理台只读取路径清单，不挂载 Docker 控制套接字。

| 数据 | 位置 | 说明 |
| --- | --- | --- |
| 链数据 | volume `bsc-data` | 保留 |
| Blockscout Postgres | volume `blockscout-db` | 保留 |
| Redis 缓存 | Docker 匿名卷 | 可重建 |
| Blockscout 日志 | volume `blockscout-logs` | 保留 |
| 部署地址、水龙头记录、允许名单、session 密钥 | volume `lab-data` | 保留 |
| 容器日志副本 | volume `lab-logs` | 保留 |
| 登录 session | API 进程内存 | 重启管理台后要重新登录 |

`./down.sh` 不删 volume。`./down.sh -v` 会清空上面这些数据，下次启动会重新创世并重新部署合约。

## Blockscout

镜像是 GHCR 上实际存在的标签，而不是 GitHub release 页上尚未发布到仓库的版本号：

- 后端 `ghcr.io/blockscout/blockscout:9.0.2`
- 前端 `ghcr.io/blockscout/frontend:v2.3.5`

内部交易索引在 compose 里关掉了，避免本地 trace 在第一次启动时拖垮索引器。浏览器仍然显示区块、交易和余额。需要内部交易时改 `docker-compose.yml` 里 Blockscout 的那一项再 `./up.sh`。

## 布局

- `chain/` 创世、验证人测试钥、启动脚本
- `deploy/` PancakeSwap 部署
- `crates/api/` Axum API（SIWE、水龙头、只读链信息）
- `console/` Vite + React 管理台，由 API 同源托管
- `blockscout/nginx.conf` 把浏览器的 `/api` 转到后端

## English

`./up.sh` starts one local stack: official BSC client `ghcr.io/bnb-chain/bsc:1.8.2` as a single Parlia validator, chain id **56056**, PancakeSwap V2, V3, and Infinity core, Blockscout at http://localhost:4000, an unauthenticated faucet, and an admin console supporting passwords and wallet signatures at http://localhost:18080.

Chain id 56 is intentionally not used. MetaMask keys networks by chain id, so a local node advertising 56 collides with BNB Smart Chain mainnet. No dependency here requires 56. Use the documented test keys only.

Upstream go-ethereum is not used: it has neither Parlia nor the BSC precompiles and hardforks. BSC removed `--dev` in v1.5.2, so this lab runs the smallest setup the current client can seal with: one validator from the official dev genesis. Pasteur is active at genesis. Jenner stays in the v1.8.2 binary but is not scheduled, because the official dev system contracts have no payment-lane config and enabling Jenner stops block production at block 9.

The faucet is `POST /api/faucet` with no login. Sign in with the local account (default `admin` / `123456`) or server-built EIP-4361 SIWE (`signinwithethereum` 0.8) and an HttpOnly SameSite=Strict session cookie. The allowlist and faucet limits live in `settings.json` on the lab data volume and are edited from Settings. A valid signature from an address that is not on the list is 403.

The admin process accepts `LISTEN` (default `0.0.0.0:18080`) and optional `ADMIN_USERNAME` and `ADMIN_PASSWORD` overrides. `./up.sh` does not create or require an env file. `./ci.sh` runs the Rust tests and the console build on your machine. There is no GitHub Actions workflow.

PancakeSwap addresses are written to `/data/deployments.json` in the `lab-data` volume and served at `GET /api/deployments`. Chain data and the Blockscout database survive `./down.sh`. Sessions do not. `./down.sh -v` wipes persisted data.

Inside Compose, services reach the node, Postgres, and Redis through `host.docker.internal` and the published ports. This client's RPC socket is IPv4-only on the container address, and some Linux bridge setups drop container-to-container packets. Use localhost or the host IP on a trusted network. The authenticated Storage page lists host and container paths.

## PancakeSwap 交易前端

`./up.sh` 同时启动独立的 `pancakeswap` 服务。打开 http://localhost:18081/#/swap ，在浏览器钱包中选择 BSC Lab（链 ID `56056`，RPC `http://localhost:8545`），即可使用 BNB 与 LAB 报价和兑换。流动性页面位于 `/#/pool`。管理台和免登录水龙头仍在端口 18080。

交易页打开代币选择器时会从同源 `/api/tokens` 加载 Blockscout 已索引且已取得 decimals 的 ERC-20（含 LP 代币），选择器打开期间每 15 秒更新一次。每行显示合约地址后六位，以及按浏览器时区显示的部署时间。时间取自归档 Geth 中该地址首次出现合约代码的区块。新代币完成索引后无需重建前端；能否兑换取决于池中是否有可用流动性。

前端使用 PancakeSwap 经典 Exchange 项目 `pancake-swap-interface-v1` 的源码，通过保留历史提交的 fork 下载，固定版本并校验归档 SHA-256。构建配置在 `exchange/`。上游的 Swap、钱包连接、交易确认与流动性界面直接参与构建。本地补丁配置网络、代币列表、合约地址、交易费率和浏览器链接。[固定源码版本](https://github.com/baby636/pancake-swap-interface-v1/tree/47ad7b46b7fe2aa75516d32041c1a661e2706bfd)

前端启动时读取部署卷里的 Router、Factory、WBNB、LAB、Pair 初始化代码哈希和 Multicall3。部署服务会检查已有地址并补齐缺少的合约。这里交易的是 V2 池，经典界面支持恒定乘积池的兑换和流动性操作。

### 完整 Web 应用

`pancakeswap-web` 使用包含 `apps/web` 和工作区 SDK 的完整 monorepo（2026-04-17 快照），由 `./up.sh` 一起启动，与经典本地交易页分别监听端口。要单独构建这个服务，可以使用下面的命令。构建固定源码提交与 SHA-256，并使用仓库指定的 pnpm 版本和锁文件。[源码快照](https://github.com/orbs-network/pancake-frontend/tree/380e0d9a8421d2bf139c2997415bf91dba0318c2)

```bash
./up.sh pancakeswap-web
```

嵌入式钱包和社交登录依赖 Privy、Firebase 的公开客户端配置。Compose 构建时可通过环境传入 `NEXT_PUBLIC_PRIVY_APP_ID`、`NEXT_PUBLIC_PRIVY_CLIENT_ID`、`NEXT_PUBLIC_FIREBASE_API_KEY`、`NEXT_PUBLIC_FIREBASE_APP_ID`。未传入时，本地构建读取上游开发环境公开的客户端标识。登录回调与域名授权仍由相应的外部服务控制。

完整站点入口为 http://localhost:18082 。它沿用上游的网络、索引、报价及外部服务配置，钱包选择的网络决定交易发往哪条链。56056 的本地 V2 交易入口为 http://localhost:18081 。官网已启用 pancake.xyz 和新的 Pancake 品牌。此快照早于改版，尚未验证与当前线上发布一致。[官方改版公告](https://blog.pancakeswap.finance/articles/pancake)

### 本地 V3 合约

部署脚本可在已有 V2 链上补部署 V3 PoolDeployer、Factory、SwapRouter、QuoterV2、NFT 仓位描述器和 PositionManager，并以 10 WBNB、10,000 LAB 为目标为 0.25% 费率池注入全区间流动性。地址保存在部署清单的 `contracts` 和 `v3` 字段。管理台的 Swap & Pools 页面可查看 V3 池地址。

合约产物使用 solc 0.7.6 构建。重建时在 `deploy/` 运行 `npm ci`，然后执行 `node build_v3.cjs /path/to/pancake-v3-contracts`。脚本核对官方 Pool 初始化字节码哈希。NFT 元数据渲染器使用较低的优化器 runs，以适配 EVM 部署大小限制。[合约源码](https://github.com/pancakeswap/pancake-v3-contracts/tree/986847948755cba528324d41be19480731c36c2a)

### PancakeSwap Infinity 核心

部署服务从 PancakeSwap Infinity Core 的固定提交构建产物，部署 Vault、CLPoolManager 和 BinPoolManager，向 Vault 注册两种管理器，并分别初始化一个无 Hooks 的 LAB/WBNB 池。池 ID、PoolKey 和初始化交易保存在 `deployments.json` 的 `infinity` 字段。管理台的流动性页面可查看两组池记录。Infinity 池初始流动性为零；本地种子流动性位于 V2 和 V3 池。Infinity 的仓位管理器、Universal Router、报价服务与索引服务尚未接入。[官方核心源码](https://github.com/pancakeswap/infinity-core/tree/3c5ef1be1f71442d8bc60cc6fd11f9c677b714df)

重建核心产物需要该提交及其 solmate、openzeppelin-contracts 子模块，并使用 solc 0.8.26。执行 `python3 deploy/build_infinity.py /path/to/infinity-core --solc /path/to/solc-0.8.26` 即可。

### 日志容量

| 日志 | 单文件大小 | 保留数量 |
| --- | ---: | ---: |
| 所有容器的标准输出和错误输出（Docker `local` 驱动） | 10 MiB | 每个容器 3 份，含当前文件 |
| Geth 的 `/logs/geth.log` | 16 MiB | 当前文件 + 2 个归档 |
| 管理 API、部署服务的 `/logs/api.log` 和 `/logs/deploy.log` | 8 MiB | 每种当前文件 + 2 个归档 |
| Blockscout 的 `/app/logs/prod`（含 indexer 子目录） | 8 MiB | 每个日志通道当前文件 + 2 个归档 |
| 水龙头和部署活动的 `/data/activity.jsonl` | 1 MiB | 当前文件 + 2 个归档 |

达到阈值后会自动轮转并淘汰最旧归档。升级时 Geth 会先从旧超大日志末尾保留最多 16 MiB 的完整行。管理台日志页查看当前文件。Blockscout 内部日志存放在项目卷 `blockscout-logs`，管理台以只读方式挂载该卷。日志页的 Blockscout 标签默认显示索引器日志，也可切换到 API v2、Explorer 或错误日志。用 `docker compose logs blockscout` 可以查看容器输出。这些阈值只作用于日志文件。
