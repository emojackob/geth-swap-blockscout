import { OrbitSurface } from "../components/OrbitSurface";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAccount, useConnect, useSignMessage, useSwitchChain } from "wagmi";
import { ArrowUpRight, Boxes, Layers3 } from "lucide-react";
import { api } from "../lib/api";
import { labChain } from "../lib/wallet";
import { Button, CopyButton, Field, Mono, TextInput } from "../components/ui";

export function SignIn() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const config = useQuery({ queryKey: ["config"], queryFn: api.config });
  const status = useQuery({ queryKey: ["status"], queryFn: api.status, refetchInterval: 4000 });
  const me = useQuery({ queryKey: ["me"], queryFn: api.me });
  const account = useAccount();
  const connect = useConnect();
  const switchChain = useSwitchChain();
  const sign = useSignMessage();
  const [pending, setPending] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [phase, setPhase] = useState<"idle" | "preview" | "signing" | "error">("idle");
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (me.data) navigate({ to: "/overview" });
  }, [me.data, navigate]);

  const chainReady = Boolean(config.data && account.chainId === config.data.chainId);
  const injected = typeof window !== "undefined" && Boolean((window as Window & { ethereum?: unknown }).ethereum);

  async function onConnect() {
    setError("");
    const connector = connect.connectors[0];
    if (!connector) {
      setError("No injected wallet was found. Install a browser wallet, then reload this page.");
      return;
    }
    await connect.connectAsync({ connector });
  }

  async function onSwitch() {
    if (!config.data) return;
    const chain = labChain(config.data);
    await switchChain.switchChainAsync({ chainId: chain.id }).catch(async (err: { code?: number }) => {
      if (err.code === 4902 || String(err).includes("4902")) {
        const provider = (window as Window & { ethereum?: { request: (args: unknown) => Promise<unknown> } }).ethereum;
        await provider?.request({
          method: "wallet_addEthereumChain",
          params: [{
            chainId: `0x${chain.id.toString(16)}`,
            chainName: chain.name,
            nativeCurrency: chain.nativeCurrency,
            rpcUrls: [config.data!.rpcUrl],
            blockExplorerUrls: [config.data!.blockscoutUrl],
          }],
        });
      } else {
        throw err;
      }
    });
  }

  async function prepare() {
    if (!config.data || !account.address) return;
    setError("");
    const { message } = await api.siweMessage(account.address, config.data.chainId);
    setPreview(message);
    setPhase("preview");
  }

  async function confirmSign() {
    if (!preview) return;
    setPhase("signing");
    setError("");
    try {
      const signature = await sign.signMessageAsync({ message: preview });
      await api.verify(preview, signature);
      await queryClient.invalidateQueries({ queryKey: ["me"] });
      navigate({ to: "/overview" });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Sign-in failed.";
      setError(message.toLowerCase().includes("reject") || message.toLowerCase().includes("denied")
        ? "Signature declined. You can try again."
        : message);
      setPhase("preview");
    }
  }

  const nodeLine = !status.data
    ? "Checking the node"
    : status.data.reachable
      ? `Node ready · block ${status.data.blockNumber}`
      : `Local chain ${config.data?.chainId ?? ""} · waiting for node`;

  return (
    <div className="auth-screen">
      <div className="auth-frame">
        <aside className="network-cover">
          <div className="lab-brand"><span className="lab-mark"><Boxes size={23}/></span>BSC Lab</div>
          <OrbitSurface className="cover-blocks" />
          <div className="cover-caption"><span className="network-tag"><Layers3 size={14}/> Local network · {config.data?.chainId ?? "…"}</span>
            <h2>Network console</h2><p>{nodeLine}</p></div>
        </aside>
        <section className="auth-form">
        <h1>Sign in</h1>
        <p className="auth-intro">Access the BSC Lab workspace.</p>
        <form className="mt-5 grid gap-3" onSubmit={async (event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          setLoginError("");
          setPending(true);
          try {
            const identity = await api.login(String(form.get("username")), String(form.get("password")));
            queryClient.setQueryData(["me"], identity);
          } catch (err) {
            setLoginError(err instanceof Error ? err.message : "Sign-in failed.");
          } finally {
            setPending(false);
          }
        }}>
          <Field label="Username"><TextInput name="username" autoComplete="username" required /></Field>
          <Field label="Password"><TextInput name="password" type="password" autoComplete="current-password" required /></Field>
          {loginError && <p role="alert" className="text-[13px] text-bad">{loginError}</p>}
          <Button type="submit" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</Button>
        </form>
        <details className="mt-5 border-t border-line pt-4">
          <summary className="cursor-pointer text-[14px]">Sign in with a wallet</summary>
        <p className="mt-4 text-[14px] leading-5 text-ink-soft">
          Sign in with the wallet that holds an allowlisted lab address. The signature is a login, not a transaction, and costs no gas.
        </p>
        {!injected ? (
          <p className="mt-4 text-[13px] leading-[18px] text-ink-soft">
            No injected wallet detected. Install MetaMask or another browser wallet, then reload. The local chain id and RPC are below.
          </p>
        ) : null}
        {config.data ? (
          <dl className="mt-4 grid gap-2 text-[13px] leading-[18px]">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-ink-faint">Chain id</dt>
              <dd className="flex items-center gap-1"><Mono>{config.data.chainId}</Mono><CopyButton value={String(config.data.chainId)} /></dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-ink-faint">RPC</dt>
              <dd className="flex items-center gap-1"><Mono>{config.data.rpcUrl}</Mono><CopyButton value={config.data.rpcUrl} /></dd>
            </div>
          </dl>
        ) : null}
        <div className="mt-6 flex flex-col gap-3">
          {!account.address ? (
            <Button onClick={() => void onConnect()}>Connect wallet</Button>
          ) : !chainReady ? (
            <Button onClick={() => void onSwitch().catch((err: Error) => setError(err.message || "Could not switch network."))}>
              Switch to local chain (id {config.data?.chainId})
            </Button>
          ) : phase === "preview" || phase === "signing" ? (
            <>
              <pre className="max-h-48 overflow-auto rounded-[6px] bg-muted p-3 font-mono text-[12.5px] leading-4 whitespace-pre-wrap text-ink">{preview}</pre>
              <p className="text-[12px] leading-4 text-ink-faint">
                Domain {config.data?.siweDomain}. Chain {config.data?.chainId}. This signs a login message. It does not send a transaction.
              </p>
              <Button disabled={phase === "signing"} onClick={() => void confirmSign()}>
                {phase === "signing" ? "Waiting for wallet" : "Sign in"}
              </Button>
            </>
          ) : (
            <Button onClick={() => void prepare().catch((err: Error) => setError(err.message))}>Sign in</Button>
          )}
          {error ? <p className="text-[13px] leading-[18px] text-bad">{error}</p> : null}
        </div>
        </details>
        <div className="mt-4">
          <a className="text-[13px] text-info" href="/faucet">Open faucet</a>
          <a className="ml-5 inline-flex items-center gap-1 text-info" target="_blank" rel="noopener noreferrer" href="http://localhost:18081/#/swap">PancakeSwap <ArrowUpRight size={15}/></a>
        </div>
      </section>
      </div>
    </div>
  );
}
