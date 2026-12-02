import { useQuery } from "@tanstack/react-query";
import { formatUnits } from "viem";
import { api } from "../lib/api";
import { explorer, formatAmount, short } from "../lib/format";
import { CopyButton, Mono } from "../components/ui";

export function Swap() {
  const pools = useQuery({ queryKey: ["pools"], queryFn: api.pools });
  const config = useQuery({ queryKey: ["config"], queryFn: api.config });
  const data = pools.data;

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-wrap gap-3">
        <Chip label="Factory" value={data?.factory} href={config.data && data?.factory ? explorer(config.data.blockscoutUrl, "address", data.factory) : undefined} />
        <Chip label="Router" value={data?.router} href={config.data && data?.router ? explorer(config.data.blockscoutUrl, "address", data.router) : undefined} />
        <Chip label="WBNB" value={data?.wbnb} href={config.data && data?.wbnb ? explorer(config.data.blockscoutUrl, "address", data.wbnb) : undefined} />
      </section>
      {!data?.deployed ? (
        <p className="text-[14px] text-ink-soft">No pools yet. The deploy service runs `deploy/deploy.mjs` on first boot and seeds LAB/WBNB. Check `docker compose logs deploy` if this stays empty.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="sticky top-0 bg-canvas text-[13px] text-ink-soft">
              <tr className="border-b border-line">
                <th className="py-2 font-normal">V2 pair</th>
                <th className="py-2 text-right font-normal">Reserve 0</th>
                <th className="py-2 text-right font-normal">Reserve 1</th>
                <th className="py-2 text-right font-normal">Spot</th>
                <th className="py-2 font-normal">Fee</th>
                <th className="py-2 font-normal">Contract</th>
              </tr>
            </thead>
            <tbody>
              {data.pools.map((pool) => {
                const r0 = Number(formatUnits(BigInt(pool.reserve0), 18));
                const r1 = Number(formatUnits(BigInt(pool.reserve1), 18));
                const spot = r0 > 0 ? (r1 / r0).toLocaleString(undefined, { maximumFractionDigits: 4 }) : "—";
                return (
                  <tr key={pool.address} className="h-9 border-b border-line hover:bg-muted">
                    <td>{pool.symbol0}/{pool.symbol1}</td>
                    <td className="text-right font-mono nums">{formatAmount(String(r0))}</td>
                    <td className="text-right font-mono nums">{formatAmount(String(r1))}</td>
                    <td className="text-right font-mono nums">{spot}</td>
                    <td>{(pool.feeBps / 100).toFixed(2)}%</td>
                    <td><Mono>{short(pool.address)}</Mono></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {data?.v3 && <section className="panel p-5">
        <h2 className="section-heading">V3 concentrated liquidity</h2>
        <div className="flex flex-wrap items-center gap-4">
          <strong>LAB / WBNB</strong><span>{data.v3.fee / 10000}% fee</span>
          <Chip label="Pool" value={data.v3.pool} href={config.data && explorer(config.data.blockscoutUrl, "address", data.v3.pool)}/>
        </div>
      </section>}
      {Object.entries(data?.infinity ?? {}).map(([name, pool]) => (
        <section className="panel p-5" key={pool.poolId}>
          <h2 className="section-heading">Infinity {name === "CLPoolManager" ? "concentrated liquidity" : "liquidity book"}</h2>
          <div className="flex flex-wrap items-center gap-4">
            <strong>LAB / WBNB</strong><span>{pool.key.fee / 10000}% fee</span>
            <Chip label="Pool ID" value={pool.poolId} />
            <Chip label="Manager" value={pool.key.poolManager} href={config.data && explorer(config.data.blockscoutUrl, "address", pool.key.poolManager)} />
          </div>
        </section>
      ))}
      <a className="self-start rounded-lg bg-brass px-4 py-2 font-medium text-on-brass" target="_blank" rel="noopener noreferrer" href="http://localhost:18081/#/swap">Open V2 exchange ↗</a>
    </div>
  );
}

function Chip({ label, value, href }: { label: string; value?: string; href?: string }) {
  if (!value) return null;
  return (
    <span className="inline-flex items-center gap-2 rounded-[6px] border border-line bg-surface px-2 py-1">
      <span className="text-[13px] text-ink-soft">{label}</span>
      <Mono>{short(value, 8, 4)}</Mono>
      <CopyButton value={value} />
      {href ? <a className="text-[13px] text-info" target="_blank" rel="noopener noreferrer" href={href}>Blockscout</a> : null}
    </span>
  );
}
