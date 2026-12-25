import { useQuery } from "@tanstack/react-query";
import { Database, FileText, FolderOpen } from "lucide-react";
import { useState } from "react";
import { CopyButton } from "../components/ui";
import { api } from "../lib/api";

type Entry = [label: string, service: string, mount: string, suffix?: string];

const databases: Entry[] = [
  ["BSC data directory", "bsc", "/data"],
  ["Blocks, transactions & state", "bsc", "/data", "geth/chaindata"],
  ["Validator keystore", "bsc", "/data", "keystore"],
  ["Blockscout PostgreSQL", "blockscout-db", "/var/lib/postgresql/data"],
  ["Redis cache", "blockscout-redis", "/data"],
];

const files: Entry[] = [
  ["Lab data directory", "api", "/data"],
  ["Contract deployments", "api", "/data", "deployments.json"],
  ["V2 deployment checkpoint", "api", "/data", "v2-contracts.json"],
  ["Admin & faucet settings", "api", "/data", "settings.json"],
  ["Faucet & deployment activity", "api", "/data", "activity.jsonl"],
  ["Session signing key", "api", "/data", "session-secret"],
  ["Storage inventory", "api", "/data", "storage.jsonl"],
];

const logs: Entry[] = [
  ["Geth log", "api", "/logs", "geth.log"],
  ["Deployment log", "api", "/logs", "deploy.log"],
  ["Admin API log", "api", "/logs", "api.log"],
  ["Blockscout logs", "blockscout", "/app/logs", "prod"],
  ["Genesis & node configuration", "bsc", "/lab"],
  ["Blockscout proxy", "blockscout-proxy", "/etc/nginx/conf.d/default.conf"],
];

export function Storage() {
  const [location, setLocation] = useState<"host" | "target">("host");
  const { data, isPending, isError, error, refetch } = useQuery({ queryKey: ["storage"], queryFn: api.storage });
  const archive: Entry = ["Pre-registration archive", "api", "/data", "before-stakehub"];
  const groups = [
    { title: "Chain & databases", Icon: Database, rows: databases },
    { title: "Lab files", Icon: FolderOpen, rows: data?.hasArchive ? [...files, archive] : files },
    { title: "Logs & configuration", Icon: FileText, rows: logs },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-soft">Paths recorded at startup. Run <code>./storage.sh</code> on the host after changing mounts.</p>
        <div className="inline-flex rounded-lg border border-line bg-muted p-1" role="group" aria-label="Path location">
          {(["host", "target"] as const).map((key) => (
            <button key={key} aria-pressed={location === key} onClick={() => setLocation(key)}
              className={`rounded-md px-3 py-1.5 text-[13px] font-medium ${location === key ? "bg-surface text-ink shadow-sm" : "text-ink-soft"}`}>
              {key === "host" ? "Docker host" : "Container"}
            </button>
          ))}
        </div>
      </div>
      {isPending && <p role="status">Loading storage paths…</p>}
      {isError && <p role="alert" className="text-bad">{error.message} <button onClick={() => refetch()}>Retry</button></p>}
      {data && groups.map(({ title, Icon, rows }) => (
        <section className="panel min-w-0 p-5" key={title}>
          <h2 className="mb-3 flex items-center gap-2"><Icon className="text-info" size={20} />{title}</h2>
          <dl className="divide-y divide-line">
            {rows.map(([name, service, target, suffix]) => {
              const mount = data.mounts.find((m) => m.service === service && m.target === target);
              const path = mount && (suffix ? `${mount[location]}/${suffix}` : mount[location]);
              return (
                <div key={name} className="grid items-center gap-1 py-3 min-[800px]:grid-cols-[220px_minmax(0,1fr)]">
                  <dt className="text-sm font-medium">{name}</dt>
                  <dd className="flex min-w-0 items-center justify-between gap-3">
                    <div className="min-w-0">
                      {location === "target" && <span className="mr-2 text-xs text-ink-faint">{service}</span>}
                      <code className="select-all text-[13px] text-ink-soft [overflow-wrap:anywhere]">{path ?? "Not mounted"}</code>
                    </div>
                    {path && <span className="shrink-0"><CopyButton value={path} /></span>}
                  </dd>
                </div>
              );
            })}
          </dl>
        </section>
      ))}
    </div>
  );
}
