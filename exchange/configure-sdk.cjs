// The classic UI imports the SDK's ESM entry. Bind its single-network constants
// to the deployment loaded by index.html before the application bundle runs.
const fs = require('fs');
const file = 'node_modules/@pancakeswap-libs/sdk/dist/sdk.esm.js';
let sdk = fs.readFileSync(file, 'utf8');
for (const [upstream, local] of [
  ['ChainId["MAINNET"] = 56', 'ChainId["MAINNET"] = 56056'],
  ["'0xBCfCcbde45cE874adCB698cC183deBcF17952812'", 'window.bscLab.factory'],
  ["'0xd0d4c4cd0848c93cb4fd1f498d7013ee6bfb25783ea21593d5834f5d250ece66'", 'window.bscLab.initCodeHash'],
  ["'0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c'", 'window.bscLab.wbnb'],
  ['JSBI.BigInt(997)', 'JSBI.BigInt(9975)'],
  ['var _1000 = /*#__PURE__*/JSBI.BigInt(1000)', 'var _1000 = /*#__PURE__*/JSBI.BigInt(10000)'],
]) {
  if (sdk.split(upstream).length !== 2) throw new Error('Unexpected SDK source: ' + upstream);
  sdk = sdk.replace(upstream, local);
}
fs.writeFileSync(file, sdk);
