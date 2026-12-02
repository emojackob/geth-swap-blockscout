// Rebuild with solc 0.7.6 and the upstream source tree given on the command line.
const fs = require('node:fs');
const path = require('node:path');
const solc = require('solc');
const { keccak256 } = require('viem');
const sourceRoot = process.argv[2];
if (!sourceRoot || !solc.version().startsWith('0.7.6+commit.7338295f')) {
  throw new Error('Expected solc 0.7.6 and the pancake-v3-contracts checkout path');
}
const artifacts = {};
function compile(project, entry, runs) {
  const name = path.basename(entry);
  const projectRoot = path.join(sourceRoot, 'projects', project);
  function load(file) {
    const repoPath = file.replace(/^@pancakeswap\/(v3-(?:core|lm-pool))\//, 'projects/$1/');
    const candidates = [path.join(projectRoot, file), path.join(sourceRoot, repoPath), path.join(__dirname, 'node_modules', file)];
    const found = candidates.find(candidate => fs.existsSync(candidate));
    return found ? {contents: fs.readFileSync(found, 'utf8')} : {error: 'Missing ' + file};
  }
  const file = 'contracts/' + entry + '.sol';
  const input = {language: 'Solidity', sources: {[file]: {content: load(file).contents}}, settings: {
    evmVersion: 'istanbul', optimizer: {enabled: true, runs}, metadata: {bytecodeHash: 'none'},
    outputSelection: {'*': {'*': ['abi', 'evm.bytecode.object']}},
  }};
  const result = JSON.parse(solc.compile(JSON.stringify(input), {import: load}));
  const errors = result.errors?.filter(e => e.severity === 'error');
  if (errors?.length) throw new Error(errors.map(e => e.formattedMessage).join('\n'));
  const {abi, evm} = result.contracts[file][name];
  artifacts[name] = {abi, bytecode: '0x' + evm.bytecode.object};
  if (name === 'PancakeV3PoolDeployer') {
    const pool = result.contracts['contracts/PancakeV3Pool.sol'].PancakeV3Pool;
    const hash = keccak256('0x' + pool.evm.bytecode.object);
    if (hash !== '0x6ce8eb472fa82df5469c6ab6d485f17c3ad13c8cd7af59b3d4a8026c5ce0f7e2') throw new Error('Unexpected V3 pool init hash: ' + hash);
  }
}
compile('v3-core', 'PancakeV3PoolDeployer', 400);
compile('v3-core', 'PancakeV3Factory', 1000000);
compile('v3-periphery', 'SwapRouter', 1000000);
compile('v3-periphery', 'lens/QuoterV2', 1000000);
compile('v3-periphery', 'NFTDescriptorEx', 1);
compile('v3-periphery', 'NonfungibleTokenPositionDescriptor', 1000);
compile('v3-periphery', 'NonfungiblePositionManager', 2000);
fs.writeFileSync(path.join(__dirname, 'artifacts/pancake-v3.json'), JSON.stringify(artifacts) + '\n');
