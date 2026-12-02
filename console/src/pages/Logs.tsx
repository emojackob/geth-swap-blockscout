import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../lib/api";
import { LogOutput } from "../components/LogOutput";
import { pushToast } from "../components/ui";

const SERVICES = ["geth", "deploy", "api", "faucet", "blockscout"] as const;

export function Logs() {
  const [service, setService] = useState<(typeof SERVICES)[number]>("geth");
  const [channel, setChannel] = useState("indexer");
  const activeChannel = service === "blockscout" ? channel : undefined;
  const [q, setQ] = useState("");
  const [paused, setPaused] = useState(false);
  const logs = useQuery({
    queryKey: ["logs", service, q, activeChannel],
    queryFn: () => api.logs(service, q, activeChannel),
    refetchInterval: paused ? false : 2000,
  });

  const emptyMessage = q.trim() ? "No matching log lines." : service === "faucet" ? "No faucet transfers recorded yet." : "Log file is empty.";
  return (
    <div className="flex h-[calc(100vh-120px)] flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {SERVICES.map((name) => (
          <button
            aria-pressed={service === name}
            key={name}
            className={`h-7 rounded-[6px] px-2 text-[13px] ${service === name ? "bg-brass-subtle text-ink" : "text-ink-soft"}`}
            onClick={() => setService(name)}
          >
            {name}
          </button>
        ))}
        {activeChannel && (
          <select aria-label="Blockscout log channel" value={channel} onChange={(e) => setChannel(e.target.value)}
            className="h-8 rounded-[6px] border border-line bg-muted px-2 text-[13px]">
            <option value="indexer">Indexer</option>
            <option value="api_v2">API v2</option>
            <option value="explorer">Explorer</option>
            <option value="error">Errors</option>
          </select>
        )}
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Search log lines"
          placeholder="Filter log lines"
          className="h-8 rounded-[6px] border border-line bg-muted px-2 font-mono text-[13px]"
        />
        <button className="h-8 rounded-[6px] border border-line px-2 text-[13px]" onClick={() => setPaused((v) => !v)}>
          {paused ? "Tail" : "Pause"}
        </button>
        <button
          className="h-8 rounded-[6px] border border-line px-2 text-[13px]"
          onClick={() => {
            void navigator.clipboard.writeText(logs.data?.lines ?? "");
            pushToast("Copied log slice");
          }}
        >
          Copy slice
        </button>
      </div>
      <pre className="min-h-0 flex-1 overflow-auto rounded-[6px] bg-muted p-3 font-mono text-[12.5px] leading-4 text-ink">
        {logs.isPending ? "Loading log lines…" : logs.isError ? <span className="text-bad">Could not load log lines.</span> : logs.data?.lines ? <LogOutput lines={logs.data.lines} /> : logs.data?.present || service === "faucet" ? emptyMessage : `No ${service} log file yet. docker compose logs ${service}`}
      </pre>
    </div>
  );
}
