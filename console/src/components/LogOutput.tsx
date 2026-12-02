import { memo } from "react";

// Geth starts with a level and [MM-DD|time]; tracing and Elixir put the time first.
const header = /^(\s*(?:(?:\d{4}-\d\d-\d\d[T ]|(?=\d\d:\d\d:))\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)?\s+(?:[\w.]+=[^\s]+\s+)*)?)((?:\[(?:emergency|alert|critical|crit|fatal|error|warn(?:ing)?|notice|info|debug|trace|trce)\]|(?:emergency|alert|critical|crit|fatal|error|warn(?:ing)?|notice|info|debug|trace|trce)\b))([ \t]*(?:\[\d\d-\d\d\|[\d:.]+\])?)(.*)$/i;
const tones: Record<string, string> = {
  emergency: "text-bad", alert: "text-bad", critical: "text-bad", crit: "text-bad",
  fatal: "text-bad", error: "text-bad", warning: "text-warn", warn: "text-warn",
  notice: "text-info", info: "text-info", debug: "text-ink-soft",
  trace: "text-ink-soft", trce: "text-ink-soft",
};
const success = /^\s*(?:success(?:fully)?\b|wrote \/data\/deployments\.json\b|router already deployed\b|\S+ 0x[\da-f]{40} 0x[\da-f]{64}$)/i;

function renderLine(line: string) {
  const parts = header.exec(line);
  if (!parts) {
    const tone = success.test(line) ? "text-ok"
      : /^(?:\w*Error:|failed\b|panic:)/i.test(line) ? "text-bad"
      : /^rpc not ready:/i.test(line) ? "text-warn" : "";
    return <span className={tone}>{line}</span>;
  }
  const [, before, label, after, message] = parts;
  const tone = tones[label.replace(/[\[\]]/g, "").toLowerCase()];
  const bodyTone = tone === "text-bad" || tone === "text-warn" ? tone : success.test(message) ? "text-ok" : "";
  return <>
    <span className="text-ink-soft">{before}</span><strong className={tone}>{label}</strong>
    <span className="text-ink-soft">{after}</span><span className={bodyTone}>{message}</span>
  </>;
}

export const LogOutput = memo(function LogOutput({ lines }: { lines: string }) {
  // Replace terminal styling with theme-aware colors. Keep the original lines for copying.
  const clean = lines.replace(/\x1b\[[0-9;]*m/g, "");
  return clean.split("\n").map((line, i) => (
    <span key={i}>{i > 0 && "\n"}{renderLine(line)}</span>
  ));
});
