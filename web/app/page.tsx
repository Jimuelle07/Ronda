"use client";

import { useEffect, useState } from "react";
import { useWallet } from "@/components/WalletProvider";
import { useContractAction } from "@/components/useContractAction";
import { Badge, Button, Card, Field, TxFeedback } from "@/components/ui";
import { api, Beneficiary } from "@/lib/api";
import { shortAddr } from "@/lib/format";

const EMPTY = { full_name: "", barangay: "", region: "", philsys_id: "", wallet: "" };

export default function Dashboard() {
  const { address } = useWallet();
  const { state, run } = useContractAction(address);

  const [beneficiaries, setBeneficiaries] = useState<Beneficiary[]>([]);
  const [form, setForm] = useState({ ...EMPTY });
  const [cycle, setCycle] = useState(1);
  const [formError, setFormError] = useState<string | null>(null);
  const [busyRow, setBusyRow] = useState<number | null>(null);

  async function refresh() {
    try {
      setBeneficiaries(await api.listBeneficiaries());
    } catch {
      /* backend may be down; ignore */
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    try {
      // 1) Store off-chain (computes id_hash, rejects duplicates).
      const b = await api.createBeneficiary(form);
      // 2) Register the id_hash on-chain (admin signs).
      const ok = await run({
        action: "register",
        body: { beneficiary_id: b.id },
        submit: { beneficiary_id: b.id },
      });
      if (ok) setForm({ ...EMPTY });
      await refresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleDisburse(b: Beneficiary) {
    setBusyRow(b.id);
    await run({
      action: "disburse",
      body: { beneficiary_id: b.id, cycle },
      submit: { beneficiary_id: b.id, cycle },
    });
    setBusyRow(null);
    await refresh();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">Officer Dashboard</h1>
        <p className="text-sm text-slate-500">
          Register GIDA beneficiaries and disburse ayuda — every payout is signed by you
          and written to the public ledger.
        </p>
      </div>

      {!address && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
          Connect your wallet (top right) to register beneficiaries and disburse.
        </div>
      )}

      <Card title="Register a beneficiary" subtitle="PhilSys ID stays off-chain; only its hash is registered.">
        <form onSubmit={handleRegister} className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Full name"
            value={form.full_name}
            onChange={(e) => setForm({ ...form, full_name: e.target.value })}
            required
          />
          <Field
            label="PhilSys ID"
            value={form.philsys_id}
            onChange={(e) => setForm({ ...form, philsys_id: e.target.value })}
            required
          />
          <Field
            label="Barangay"
            value={form.barangay}
            onChange={(e) => setForm({ ...form, barangay: e.target.value })}
            required
          />
          <Field
            label="Region"
            value={form.region}
            onChange={(e) => setForm({ ...form, region: e.target.value })}
            required
          />
          <div className="sm:col-span-2">
            <Field
              label="Beneficiary wallet (G… address)"
              value={form.wallet}
              onChange={(e) => setForm({ ...form, wallet: e.target.value })}
              required
            />
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" disabled={!address || state.pending}>
              Register on-chain
            </Button>
            {formError && <p className="mt-3 text-sm text-red-600">⚠ {formError}</p>}
            <TxFeedback state={state} />
          </div>
        </form>
      </Card>

      <Card title="Beneficiaries">
        <div className="mb-4 flex items-center gap-2">
          <label className="text-sm font-medium text-slate-700">Disbursement cycle</label>
          <input
            type="number"
            min={1}
            value={cycle}
            onChange={(e) => setCycle(Number(e.target.value))}
            className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-sm"
          />
        </div>
        {beneficiaries.length === 0 ? (
          <p className="text-sm text-slate-500">No beneficiaries yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-slate-500">
                <tr className="border-b border-slate-200">
                  <th className="py-2 pr-4">Name</th>
                  <th className="py-2 pr-4">Barangay</th>
                  <th className="py-2 pr-4">Wallet</th>
                  <th className="py-2 pr-4">On-chain</th>
                  <th className="py-2">Action</th>
                </tr>
              </thead>
              <tbody>
                {beneficiaries.map((b) => (
                  <tr key={b.id} className="border-b border-slate-100">
                    <td className="py-2 pr-4 font-medium text-slate-800">{b.full_name}</td>
                    <td className="py-2 pr-4 text-slate-600">{b.barangay}</td>
                    <td className="py-2 pr-4 font-mono text-xs text-slate-500">
                      {shortAddr(b.wallet)}
                    </td>
                    <td className="py-2 pr-4">
                      <Badge ok={b.registered_on_chain}>
                        {b.registered_on_chain ? "registered" : "pending"}
                      </Badge>
                    </td>
                    <td className="py-2">
                      <Button
                        variant="secondary"
                        disabled={!address || !b.registered_on_chain || state.pending}
                        onClick={() => handleDisburse(b)}
                      >
                        {busyRow === b.id ? "Disbursing…" : `Disburse cycle ${cycle}`}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <TxFeedback state={state} />
      </Card>
    </div>
  );
}
