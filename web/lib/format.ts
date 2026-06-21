/** Stroops (7 decimals) -> human string, e.g. 14000000000 -> "1,400.00". */
export function fromStroops(stroops: number): string {
  return (stroops / 1e7).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/** Human amount -> stroops, e.g. "1400" -> 14000000000. */
export function toStroops(amount: string): number {
  return Math.round(parseFloat(amount) * 1e7);
}

export function shortAddr(addr: string): string {
  return addr.length > 12 ? `${addr.slice(0, 6)}…${addr.slice(-6)}` : addr;
}
