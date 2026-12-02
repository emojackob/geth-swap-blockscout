import { OrbitSurface } from "../components/OrbitSurface";
import { useQuery } from "@tanstack/react-query";
import { Activity as ActivityIcon, ArrowUpRight, Coins, Database, Droplets, Fuel, Layers3, Network } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { RecentBlocks } from "../components/RecentBlocks";
import { api } from "../lib/api";
import { age, explorer, formatAmount, gwei, short } from "../lib/format";
import { CopyButton, Mono, StatusPill } from "../components/ui";
import { pushToast } from "../components/ui";

export function Overview() {
  const config = useQuery({ queryKey: ["config"], queryFn: api.config });
  const overview = useQuery({ queryKey: ["overview"], queryFn: api.overview, refetchInterval: 4000 });
  const activity = useQuery({ queryKey: ["activity"], queryFn: api.activity, refetchInterval: 8000 });
  const data = overview.data;
  const verdict = !data ? "Checking node" : !data.reachable ? "Unreachable" : data.syncing ? "Syncing" : "Geth ready";
  const tone = !data?.reachable ? "bad" : data.syncing ? "warn" : "ok";

  return (
    <div className="flex flex-col gap-6">
      <section className="telemetry" aria-label="Network telemetry" aria-busy={overview.isPending}>
        <div className="ledger-primary">
          <OrbitSurface className="ledger-art" />
          <div className="ledger-label"><Layers3 size={17}/> Latest block</div>
          <div className="block-number">{data?.blockNumber ? BigInt(data.blockNumber).toLocaleString() : "—"}</div>
          <StatusPill tone={data ? tone : "warn"} label={verdict}/>

          {data && !data.reachable && <p className="offline-note">Check the BSC node and its RPC connection.</p>}
        </div>
        <dl className="ledger-metrics">
          <Stat icon={Fuel} label="Gas price" value={gwei(data?.gasPrice)} />
          <Stat icon={Droplets} label="Faucet balance" value={formatAmount(data?.faucetNative)} unit="BNB" />
          <Stat icon={Network} label="Peers" value={String(data?.peerCount ?? "—")} />
          <Stat icon={Coins} label="Liquidity pools" value={String(data?.poolCount ?? "—")} />
        </dl>
      </section>
      {config.data && <RecentBlocks height={data?.blockNumber} explorerUrl={config.data.blockscoutUrl}/>}
      <div className="system-strip"><span><Database size={15}/>Blockscout <strong>{data?.blockscout ?? "—"}</strong></span><span>Client <strong>{data?.clientVersion ?? "—"}</strong></span></div>
      <div className="grid items-start gap-6 min-[1100px]:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.8fr)]">
        <section className="panel p-5">
          <h2 className="section-heading"><ActivityIcon size={19}/> Recent activity</h2>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead className="text-[13px] text-ink-soft">
                <tr className="border-b border-line">
                  <th className="py-2 pr-3 font-normal">Age</th>
                  <th className="py-2 pr-3 font-normal">Type</th>
                  <th className="py-2 pr-3 font-normal">Hash</th>
                  <th className="py-2 font-normal">Result</th>
                </tr>
              </thead>
              <tbody>
                {(activity.data ?? []).length === 0 ? (
                  <tr><td className="py-4 text-ink-faint" colSpan={4}>{activity.isPending ? "Loading activity…" : activity.isError ? "Activity could not be loaded." : "No faucet sends or deployments yet."}</td></tr>
                ) : activity.data!.map((row) => (
                  <tr key={`${row.hash}-${row.at}`} className="h-9 border-b border-line hover:bg-muted">
                    <td className="pr-3 text-ink-soft">{age(row.at)}</td>
                    <td className="pr-3">{row.kind}</td>
                    <td className="pr-3">
                      <span className="inline-flex items-center gap-1">
                        <Mono>{short(row.hash, 8, 6)}</Mono>
                        <CopyButton value={row.hash} />
                        {config.data ? <a className="text-info" target="_blank" rel="noopener noreferrer" href={explorer(config.data.blockscoutUrl, "tx", row.hash)}>Blockscout</a> : null}
                      </span>
                    </td>
                    <td>{row.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section className="panel p-4">
          <h2 className="section-heading">Quick actions</h2>
          <div className="quick-links">
            <a target="_blank" rel="noopener noreferrer" href="http://localhost:18081/#/swap">Open PancakeSwap <ArrowUpRight size={16}/></a>
            <Link to="/faucet" className="text-info">Fund an address</Link>
            {config.data ? <a className="text-info" target="_blank" rel="noopener noreferrer" href={config.data.blockscoutUrl}>Open Blockscout</a> : null}
            <button
              className="text-info"
              onClick={() => {
                if (!config.data) return;
                void navigator.clipboard.writeText(config.data.rpcUrl);
                pushToast("Copied RPC URL");
              }}
            >
              Copy RPC URL
            </button>
            <button className="text-info" onClick={() => document.querySelector<HTMLButtonElement>("[data-add-chain]")?.click()}>
              Add chain to wallet
            </button>
            <AddChainButton />
          </div>
        </section>
      </div>
    </div>
  );
}

function Stat({ icon: Icon, label, value, unit }: { icon: LucideIcon; label: string; value: string; unit?: string }) {
  return (
    <div>
      <dt><Icon size={15}/>{label}</dt>
      <dd className={value.length > 12 ? "metric-long" : undefined}>{value} <small>{unit}</small></dd>
    </div>
  );
}

function AddChainButton() {
  const config = useQuery({ queryKey: ["config"], queryFn: api.config });
  return (
    <button
      data-add-chain
      className="sr-only"
      onClick={() => {
        if (!config.data) return;
        const ethereum = (window as Window & { ethereum?: { request: (args: unknown) => Promise<unknown> } }).ethereum;
        void ethereum?.request({
          method: "wallet_addEthereumChain",
          params: [{
            chainId: `0x${config.data.chainId.toString(16)}`,
            chainName: config.data.chainName,
            nativeCurrency: { name: "BNB", symbol: "BNB", decimals: 18 },
            rpcUrls: [config.data.rpcUrl],
            blockExplorerUrls: [config.data.blockscoutUrl],
          }],
        });
      }}
    >
      Add chain
    </button>
  );
}
