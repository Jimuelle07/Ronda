"use client";

import { ReactNode } from "react";
import type { ActionState } from "./useContractAction";

export function Card({
  title,
  subtitle,
  children,
}: {
  title?: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      {title && <h2 className="text-lg font-semibold text-slate-800">{title}</h2>}
      {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
      <div className={title ? "mt-4" : ""}>{children}</div>
    </section>
  );
}

export function Field({
  label,
  ...props
}: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>
      <input
        {...props}
        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500"
      />
    </label>
  );
}

export function Button({
  children,
  variant = "primary",
  ...props
}: {
  variant?: "primary" | "secondary";
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const base =
    "rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-60 disabled:cursor-not-allowed";
  const styles =
    variant === "primary"
      ? "bg-teal-600 text-white hover:bg-teal-700"
      : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50";
  return (
    <button {...props} className={`${base} ${styles}`}>
      {children}
    </button>
  );
}

export function Badge({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
        ok ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"
      }`}
    >
      {children}
    </span>
  );
}

/** Renders pending / error / success feedback for a useContractAction state. */
export function TxFeedback({ state }: { state: ActionState }) {
  if (state.pending)
    return <p className="mt-3 text-sm text-amber-600">Waiting for signature &amp; network…</p>;
  if (state.error)
    return <p className="mt-3 text-sm text-red-600">⚠ {state.error}</p>;
  if (state.txHash)
    return (
      <p className="mt-3 text-sm text-emerald-700">
        ✓ Confirmed —{" "}
        <a
          className="underline"
          href={`https://stellar.expert/explorer/testnet/tx/${state.txHash}`}
          target="_blank"
          rel="noreferrer"
        >
          view on explorer
        </a>
      </p>
    );
  return null;
}
