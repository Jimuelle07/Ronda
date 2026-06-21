"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { signXdr } from "@/lib/wallet";

type Action = "init" | "fund" | "register" | "disburse";

interface RunArgs {
  action: Action;
  /** Body for POST /tx/{action}; `source` is injected from the connected wallet. */
  body: Record<string, unknown>;
  /** Extra fields for POST /tx/submit so the backend can update its registry. */
  submit?: { beneficiary_id?: number; cycle?: number };
}

export interface ActionState {
  pending: boolean;
  error: string | null;
  txHash: string | null;
}

/**
 * Reusable write flow: build (backend) -> sign (wallet) -> submit (backend).
 * Every on-chain button in the app goes through this single path.
 */
export function useContractAction(address: string | null) {
  const [state, setState] = useState<ActionState>({
    pending: false,
    error: null,
    txHash: null,
  });

  async function run({ action, body, submit }: RunArgs): Promise<boolean> {
    if (!address) {
      setState({ pending: false, error: "Connect your wallet first", txHash: null });
      return false;
    }
    setState({ pending: true, error: null, txHash: null });
    try {
      const { xdr } = await api.buildTx(action, { source: address, ...body });
      const signed = await signXdr(xdr, address);
      const res = await api.submitTx({
        signed_xdr: signed,
        intent: action,
        ...submit,
      });
      setState({ pending: false, error: null, txHash: res.tx_hash });
      return true;
    } catch (e) {
      setState({
        pending: false,
        error: e instanceof Error ? e.message : String(e),
        txHash: null,
      });
      return false;
    }
  }

  function reset() {
    setState({ pending: false, error: null, txHash: null });
  }

  return { state, run, reset };
}
