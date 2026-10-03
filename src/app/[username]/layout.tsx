import type { ReactNode } from "react";
import { VisitBeacon } from "@/components/portfolio/VisitBeacon";

// The public portfolio and its project pages share one visit recorder, which stays mounted
// while a visitor moves between them, so a visit keeps the source it landed with.
export default function PortfolioLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <VisitBeacon />
    </>
  );
}
