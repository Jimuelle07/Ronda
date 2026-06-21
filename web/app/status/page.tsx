"use client";

import { useEffect, useState } from "react";
import { Badge, Button, Card } from "@/components/ui";
import { api, Beneficiary, StatusOut } from "@/lib/api";
import { fromStroops } from "@/lib/format";

export default function StatusPage() {
  const [beneficiaries, setBeneficiaries] = useState<Beneficiary[]>([]);
  const [selected, setSelected] = useState<number | "">("");
  const [cycle, setCycle] = useState(1);
  const [result, setResult] = useState<StatusOut | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.listBeneficiaries().then(setBeneficiaries).catch(() => {});
  }, []);

  async function check() {
    if (selected === "") return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      setResult(await api.getStatus(Number(selected), cycle));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">Beneficiary Status</h1>
        <p className="text-sm text-slate-500">
          Check whether a beneficiary has been paid this cycle and see their wallet balance.
        </p>
      </div>

      <Card>
        <div className="flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700">Beneficiary</span>
            <select
              value={selected}
              onChange={(e) => setSelected(e.target.value === "" ? "" : Number(e.target.value))}
              className="w-64 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Select…</option>
              {beneficiaries.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.full_name} — {b.barangay}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700">Cycle</span>
            <input
              type="number"
              min={1}
              value={cycle}
              onChange={(e) => setCycle(Number(e.target.value))}
              className="w-20 rounded-lg border border-slate-300 px-2 py-2 text-sm"
            />
          </label>
          <Button onClick={check} disabled={selected === "" || loading}>
            {loading ? "Checking…" : "Check status"}
          </Button>
        </div>

        {error && <p className="mt-4 text-sm text-red-600">⚠ {error}</p>}

        {result && (
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-slate-200 p-4">
              <p className="text-sm text-slate-500">Paid in cycle {result.cycle}</p>
              <div className="mt-2">
                <Badge ok={result.paid}>{result.paid ? "Paid ✓" : "Not yet"}</Badge>
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 p-4">
              <p className="text-sm text-slate-500">Wallet balance</p>
              <p className="mt-1 text-2xl font-semibold text-slate-800">
                {fromStroops(result.balance)}
              </p>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
