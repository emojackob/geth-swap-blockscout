import { useQuery } from "@tanstack/react-query";
import { usePublicClient } from "wagmi";

export function RecentBlocks({ height, explorerUrl }: { height?: string; explorerUrl: string }) {
  const client = usePublicClient();
  const blocks = useQuery({
    queryKey: ["recent-blocks", height],
    enabled: Boolean(client && height),
    staleTime: 60_000,
    placeholderData: previous => previous,
    queryFn: async () => {
      if (!client || !height) return [];
      const latest = BigInt(height);
      const count = Number(latest < 11n ? latest + 1n : 12n);
      return Promise.all(Array.from({ length: count }, async (_, i) => {
        const number = latest - BigInt(count - 1 - i);
        const block = await client.getBlock({ blockNumber: number });
        return { number, transactions: block.transactions.length };
      }));
    },
  });
  if (!height || !blocks.data?.length) return null;
  const maximum = Math.max(1, ...blocks.data.map(block => block.transactions));
  return <section className="block-history" aria-label="Block activity">
    <header className="history-caption"><h2>Block activity</h2><span>Transactions per block · last {blocks.data.length}</span></header>
    <div className="block-bars" role="group" aria-label="Transaction counts for recent blocks">
      {blocks.data.map(block => {
        const label = `Block ${block.number} · ${block.transactions} transactions`;
        return <a key={String(block.number)} target="_blank" rel="noopener noreferrer" href={`${explorerUrl}/block/${block.number}`}
          aria-label={label} title={label}><i style={{ height: `${3 + 39 * block.transactions / maximum}px` }}/></a>;
      })}
    </div>
    <footer><span>#{blocks.data[0].number.toLocaleString()}</span><span>#{blocks.data[blocks.data.length - 1].number.toLocaleString()}</span></footer>
  </section>;
}
