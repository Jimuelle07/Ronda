"use client";

import { useEffect, useState } from "react";
import { Badge, Button, Card } from "@/components/ui";
import { api, AuditRow } from "@/lib/api";
import { shortAddr } from "@/lib/format";

export default function AuditPage() {
  const [cycle, setCycle] = useState(1);
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load(c: number) {
    setLoading(true);
    setError(null);
    try {
      setRows(await api.getAudit(c));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load(1);
  }, []);

  const paidCount = rows.filter((r) => r.paid).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">Public Audit</h1>
        <p className="text-sm text-slate-500">
          Anyone can verify exactly who was paid each cycle — read straight from the chain.
        </p>
      </div>

      <Card>
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <label className="text-sm font-medium text-slate-700">Cycle</label>
          <input
            type="number"
            min={1}
            value={cycle}
            onChange={(e) => setCycle(Number(e.target.value))}
            className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-sm"
          />
          <Button variant="secondary" onClick={() => load(cycle)} disabled={loading}>
            {loading ? "Loading…" : "Refresh"}
          </Button>
          <span className="ml-auto text-sm text-slate-500">
            {paidCount} of {rows.length} paid this cycle
          </span>
        </div>

        {error && <p className="text-sm text-red-600">⚠ {error}</p>}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-slate-500">
              <tr className="border-b border-slate-200">
                <th className="py-2 pr-4">Name</th>
                <th className="py-2 pr-4">Barangay</th>
                <th className="py-2 pr-4">Region</th>
                <th className="py-2 pr-4">Wallet</th>
                <th className="py-2">Paid (cycle {cycle})</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.beneficiary_id} className="border-b border-slate-100">
                  <td className="py-2 pr-4 font-medium text-slate-800">{r.full_name}</td>
                  <td className="py-2 pr-4 text-slate-600">{r.barangay}</td>
                  <td className="py-2 pr-4 text-slate-600">{r.region}</td>
                  <td className="py-2 pr-4 font-mono text-xs text-slate-500">
                    {shortAddr(r.wallet)}
                  </td>
                  <td className="py-2">
                    <Badge ok={r.paid}>{r.paid ? "paid" : "not yet"}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length === 0 && !loading && (
          <p className="mt-2 text-sm text-slate-500">No beneficiaries registered yet.</p>
        )}
      </Card>
    </div>
  );
}
