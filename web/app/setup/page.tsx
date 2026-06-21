"use client";

import { useEffect, useState } from "react";
import { useWallet } from "@/components/WalletProvider";
import { useContractAction } from "@/components/useContractAction";
import { Button, Card, Field, TxFeedback } from "@/components/ui";
import { api, AppConfig } from "@/lib/api";
import { fromStroops, toStroops, shortAddr } from "@/lib/format";

export default function SetupPage() {
  const { address } = useWallet();
  const { state, run } = useContractAction(address);
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [fundAmount, setFundAmount] = useState("10000");

  useEffect(() => {
    api.getConfig().then(setConfig).catch(() => setConfig(null));
  }, []);

  const ready = Boolean(config?.contract_id && config?.token_id);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">Program Setup</h1>
        <p className="text-sm text-slate-500">
          One-time wizard to point the app at your deployed contract, initialize the
          program, and fund the escrow.
        </p>
      </div>

      <Card title="1 · Contract" subtitle="Deployed via the Stellar CLI and configured in the backend (api/.env).">
        {config ? (
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <Row label="Network" value={config.network} />
            <Row label="Grant amount" value={`${fromStroops(config.grant_amount)} (token units)`} />
            <Row label="Contract ID" value={config.contract_id ? shortAddr(config.contract_id) : "— not set —"} />
            <Row label="Token ID" value={config.token_id ? shortAddr(config.token_id) : "— not set —"} />
          </dl>
        ) : (
          <p className="text-sm text-red-600">Backend unreachable. Start the FastAPI server.</p>
        )}
        {!ready && config && (
          <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-700">
            Set <code>CONTRACT_ID</code> and <code>TOKEN_ID</code> in <code>api/.env</code>,
            then restart the backend.
          </p>
        )}
      </Card>

      <Card title="2 · Connect as admin" subtitle="The wallet you connect becomes the program admin during init.">
        {address ? (
          <p className="text-sm text-slate-700">
            Connected: <span className="font-mono">{shortAddr(address)}</span>
          </p>
        ) : (
          <p className="text-sm text-slate-500">Connect your wallet from the top-right.</p>
        )}
      </Card>

      <Card title="3 · Initialize program" subtitle="Sets the admin, payment token, and fixed grant size on-chain.">
        <Button
          disabled={!address || !ready || state.pending}
          onClick={() => run({ action: "init", body: {} })}
        >
          Run init
        </Button>
      </Card>

      <Card title="4 · Fund the escrow" subtitle="Transfer token into the contract so it can pay grants.">
        <div className="flex items-end gap-3">
          <div className="w-48">
            <Field
              label="Amount (token units)"
              type="number"
              value={fundAmount}
              onChange={(e) => setFundAmount(e.target.value)}
            />
          </div>
          <Button
            disabled={!address || !ready || state.pending}
            onClick={() => run({ action: "fund", body: { amount: toStroops(fundAmount) } })}
          >
            Fund escrow
          </Button>
        </div>
      </Card>

      <TxFeedback state={state} />
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between border-b border-slate-100 py-1.5">
      <dt className="text-slate-500">{label}</dt>
      <dd className="font-medium text-slate-800">{value}</dd>
    </div>
  );
}
