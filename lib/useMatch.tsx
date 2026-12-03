"use client";
import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { MatchBundle } from "./bundle";
import { Match } from "./match";

const Ctx = createContext<Match | null>(null);

export function MatchProvider({ bundle, children }: { bundle: MatchBundle; children: ReactNode }) {
  const mx = useMemo(() => new Match(bundle), [bundle]);
  return <Ctx.Provider value={mx}>{children}</Ctx.Provider>;
}

export function useMatch(): Match {
  const mx = useContext(Ctx);
  if (!mx) throw new Error("useMatch outside MatchProvider");
  return mx;
}
