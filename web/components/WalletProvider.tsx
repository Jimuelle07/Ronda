"use client";

import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { connectWallet } from "@/lib/wallet";

interface WalletCtx {
  address: string | null;
  connecting: boolean;
  connect: () => Promise<void>;
  disconnect: () => void;
}

const Ctx = createContext<WalletCtx | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem("ronda.address");
    if (saved) setAddress(saved);
  }, []);

  async function connect() {
    setConnecting(true);
    try {
      const addr = await connectWallet();
      setAddress(addr);
      localStorage.setItem("ronda.address", addr);
    } finally {
      setConnecting(false);
    }
  }

  function disconnect() {
    setAddress(null);
    localStorage.removeItem("ronda.address");
  }

  return (
    <Ctx.Provider value={{ address, connecting, connect, disconnect }}>
      {children}
    </Ctx.Provider>
  );
}

export function useWallet(): WalletCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useWallet must be used within WalletProvider");
  return ctx;
}
