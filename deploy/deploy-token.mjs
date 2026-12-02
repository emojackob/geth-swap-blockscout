#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import solc from 'solc'
import { createPublicClient, createWalletClient, defineChain, getAddress, http, maxUint256, parseGwei, parseUnits, zeroAddress } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'

const usage = '用法: ./deploy/deploy-token.mjs "代币名称" 符号 [发行量=1000000] [精度=18] [接收地址]'
const require = createRequire(import.meta.url)
const source = `// SPDX-License-Identifier: MIT
pragma solidity 0.7.6;
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";

contract TestToken is ERC20 {
    constructor(string memory name_, string memory symbol_, uint8 decimals_, uint256 supply_, address recipient_)
        ERC20(name_, symbol_) {
        _setupDecimals(decimals_);
        _mint(recipient_, supply_);
    }
}`

function compile() {
  const input = {
    language: 'Solidity',
    sources: { 'TestToken.sol': { content: source } },
    settings: {
      optimizer: { enabled: true, runs: 200 },
      outputSelection: { '*': { TestToken: ['abi', 'evm.bytecode.object'] } },
    },
  }
  const output = JSON.parse(solc.compile(JSON.stringify(input), {
    import: path => ({ contents: readFileSync(require.resolve(path), 'utf8') }),
  }))
  const errors = output.errors?.filter(issue => issue.severity === 'error') ?? []
  if (errors.length) throw new Error(errors.map(issue => issue.formattedMessage).join('\n'))
  return output.contracts['TestToken.sol'].TestToken
}

async function main(args) {
  if (args.length === 1 && ['-h', '--help'].includes(args[0])) {
    console.log(usage)
    return
  }
  const [name, symbol, supply = '1000000', precision = '18', recipientArg] = args
  if (!name?.trim() || !symbol?.trim() || args.length > 5) throw new Error(usage)
  const decimals = Number(precision)
  if (!/^\d+$/.test(precision) || decimals > 255) throw new Error('精度必须为 0 至 255 的整数')
  if (!/^\d+(\.\d+)?$/.test(supply) || (supply.split('.')[1]?.length ?? 0) > decimals) {
    throw new Error('发行量必须为正数，小数位不能超过代币精度')
  }
  const amount = parseUnits(supply, decimals)
  if (amount === 0n || amount > maxUint256) throw new Error('发行量超出范围')

  const rpc = new URL(process.env.LAB_TOKEN_RPC ?? 'http://127.0.0.1:8545')
  if (!['localhost', '127.0.0.1', '[::1]'].includes(rpc.hostname)) throw new Error('请使用本机测试链 RPC')
  const chain = defineChain({
    id: 56056, name: 'BSC Lab', nativeCurrency: { name: 'BNB', symbol: 'BNB', decimals: 18 },
    rpcUrls: { default: { http: [rpc.href] } },
  })
  const transport = http(rpc.href)
  const client = createPublicClient({ chain, transport, pollingInterval: 500 })
  if (await client.getChainId() !== chain.id) throw new Error('请连接 chain ID 56056 的本地链')
  const accounts = JSON.parse(readFileSync(new URL('../chain/dev-accounts.json', import.meta.url), 'utf8'))
  const account = privateKeyToAccount(accounts[0].privateKey)
  const recipient = recipientArg ? getAddress(recipientArg) : account.address
  if (recipient === zeroAddress) throw new Error('接收地址不能为零地址')
  const { abi, evm } = compile()
  const wallet = createWalletClient({ account, chain, transport })
  const hash = await wallet.deployContract({
    abi, bytecode: '0x' + evm.bytecode.object, args: [name, symbol, decimals, amount, recipient],
    gasPrice: parseGwei('2'),
  })
  console.log('交易已提交:', hash)
  const receipt = await client.waitForTransactionReceipt({ hash, timeout: 120000 })
  if (receipt.status !== 'success' || !receipt.contractAddress) throw new Error('部署失败，请检查交易回执')
  const address = getAddress(receipt.contractAddress)
  console.log(`${name} (${symbol}) 已部署在区块 ${receipt.blockNumber}
合约地址: ${address}  尾号: ${address.slice(-6)}
发行量: ${supply}  精度: ${decimals}  接收地址: ${recipient}
Blockscout: http://localhost:4000/address/${address}
PancakeSwap: http://localhost:18081/#/swap （完成索引后可搜索 ${symbol}）`)
}

main(process.argv.slice(2)).catch(error => {
  console.error(error.shortMessage ?? error.message)
  process.exitCode = 1
})
