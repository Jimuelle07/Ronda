const BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export interface AppConfig {
  contract_id: string;
  token_id: string;
  network: string;
  rpc_url: string;
  network_passphrase: string;
  grant_amount: number;
}

export interface Beneficiary {
  id: number;
  full_name: string;
  barangay: string;
  region: string;
  id_hash: string;
  wallet: string;
  registered_on_chain: boolean;
}

export interface AuditRow {
  beneficiary_id: number;
  full_name: string;
  barangay: string;
  region: string;
  wallet: string;
  registered_on_chain: boolean;
  paid: boolean;
}

export interface StatusOut {
  beneficiary_id: number;
  full_name: string;
  cycle: number;
  paid: boolean;
  balance: number;
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = await res.json();
      detail = body.detail ?? detail;
    } catch {
      /* ignore */
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getConfig: () => req<AppConfig>("/config"),

  listBeneficiaries: () => req<Beneficiary[]>("/beneficiaries"),

  createBeneficiary: (body: {
    full_name: string;
    barangay: string;
    region: string;
    philsys_id: string;
    wallet: string;
  }) =>
    req<Beneficiary>("/beneficiaries", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  buildTx: (action: "init" | "fund" | "register" | "disburse", body: object) =>
    req<{ xdr: string }>(`/tx/${action}`, {
      method: "POST",
      body: JSON.stringify(body),
    }),

  submitTx: (body: {
    signed_xdr: string;
    intent: string;
    beneficiary_id?: number;
    cycle?: number;
  }) =>
    req<{ status: string; tx_hash: string }>("/tx/submit", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  getStatus: (beneficiaryId: number, cycle: number) =>
    req<StatusOut>(`/status?beneficiary_id=${beneficiaryId}&cycle=${cycle}`),

  getAudit: (cycle: number) => req<AuditRow[]>(`/audit?cycle=${cycle}`),
};
