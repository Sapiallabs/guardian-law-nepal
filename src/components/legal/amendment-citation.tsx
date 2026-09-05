"use client";

import Link from "next/link";
import { useState } from "react";

export function AmendmentCitation({ lawSlug, serial, title, shortTitle, year, particulars, amendmentId }: { lawSlug: string; serial: number; title: string; shortTitle: string | null; year: string | null; particulars: string | null; amendmentId: string }) {
  const [open, setOpen] = useState(false);
  return <span className="relative ml-1 inline-block"><button aria-expanded={open} aria-label={`View Amendment ${serial}`} className="align-super text-xs font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" onClick={() => setOpen((value) => !value)} type="button">{serial}</button>{open ? <span className="absolute left-0 top-5 z-20 w-72 rounded-lg border bg-card p-3 text-left text-sm shadow-lg"><b>Amendment {serial}</b><span className="mt-1 block">{shortTitle || title}{year ? `, ${year}` : ""}</span><span className="mt-2 block text-muted-foreground">{particulars || "Amendment details are available in the Act register."}</span><Link className="mt-3 inline-block text-primary hover:underline" href={`/laws/${lawSlug}/amendments#amendment-${amendmentId}`}>View amendment</Link></span> : null}</span>;
}
