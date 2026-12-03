export function RefIcon({ kind, title }: { kind: "advantage" | "spot" | "yellow" | "red" | "flag"; title: string }) {
  return (
    <svg viewBox="0 0 32 32" className="size-9 shrink-0 rounded-lg bg-white/[.06] p-1" role="img" aria-label={title}>
      <title>{title}</title>
      <circle cx="16" cy="7" r="3.2" fill="#eef3ee" />
      <path d="M16 11 v9 M16 20 l-4 8 M16 20 l4 8" stroke="#eef3ee" strokeWidth="2.2" strokeLinecap="round" fill="none" />
      {kind === "advantage" && <path d="M16 13 l9 -3 M16 13 l9 1" stroke="var(--color-mark)" strokeWidth="2.2" strokeLinecap="round" />}
      {kind === "spot" && <><path d="M16 13 l9 5" stroke="var(--color-mark)" strokeWidth="2.2" strokeLinecap="round" /><circle cx="28" cy="20" r="1.6" fill="var(--color-mark)" /></>}
      {(kind === "yellow" || kind === "red") && <><path d="M16 13 l6 -7" stroke="#eef3ee" strokeWidth="2.2" strokeLinecap="round" /><rect x="21" y="1.5" width="6" height="8" rx="1" fill={kind === "yellow" ? "#ffd43b" : "#ff5a4f"} /></>}
      {kind === "flag" && <><path d="M16 13 l5 -9" stroke="#eef3ee" strokeWidth="2" strokeLinecap="round" /><path d="M21 4 l6 1.5 l-4 3.5 z" fill="var(--color-mark)" /></>}
    </svg>
  );
}
