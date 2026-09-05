"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

import { normalizeSectionNumber } from "@/modules/legal/labels";
import { isActiveReaderSection, sectionReaderHref } from "@/modules/legal/reader-navigation";

type Section = { id: string; sectionNumber: string; title: string; status: string };
type Chapter = { id: string; chapterNumber: string | null; title: string | null; sections: Section[] };

export function LawContentsNav({ lawSlug, chapters, provisionLabel = "Section" }: { lawSlug: string; chapters: Chapter[]; provisionLabel?: string }) {
  const pathname = usePathname();
  const activeChapterIds = chapters.filter((chapter) => chapter.sections.some((section) => isActiveReaderSection(pathname, lawSlug, section.id))).map((chapter) => chapter.id);
  const [expanded, setExpanded] = useState<string[]>(activeChapterIds);
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const contents = <div className="space-y-3">{chapters.map((chapter) => {
    const open = !collapsed.includes(chapter.id) && (expanded.includes(chapter.id) || activeChapterIds.includes(chapter.id));
    const listId = `chapter-${chapter.id}-sections`;
    return <section key={chapter.id}><button aria-controls={listId} aria-expanded={open} className="flex w-full items-center gap-2 rounded px-1 py-2 text-left text-sm font-semibold hover:bg-muted" onClick={() => { if (open) setCollapsed((current) => current.includes(chapter.id) ? current : [...current, chapter.id]); else { setCollapsed((current) => current.filter((id) => id !== chapter.id)); setExpanded((current) => current.includes(chapter.id) ? current : [...current, chapter.id]); } }} type="button"><span aria-hidden="true">{open ? "⌄" : "›"}</span>{chapter.chapterNumber ? `Chapter ${chapter.chapterNumber} — ` : ""}{chapter.title || "Untitled chapter"}</button>{open ? <div className="mt-1 space-y-1 pl-3" id={listId}>{chapter.sections.map((section) => { const href = sectionReaderHref(lawSlug, section.id); const active = isActiveReaderSection(pathname, lawSlug, section.id); return <Link aria-current={active ? "page" : undefined} className={`block rounded-md px-3 py-2 text-sm ${active ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`} href={href} key={section.id}>{provisionLabel} {normalizeSectionNumber(section.sectionNumber)} — {section.title}{section.status === "REPEALED" ? <span className={`ml-1 text-xs font-semibold ${active ? "text-primary-foreground" : "text-destructive"}`}>· REPEALED</span> : null}</Link>; })}</div> : null}</section>;
  })}</div>;
  return <><aside className="sticky top-4 hidden h-[calc(100vh-6rem)] w-80 shrink-0 overflow-y-auto rounded-xl border bg-card p-4 lg:block"><p className="mb-4 font-semibold">Contents</p>{contents}</aside><details className="mb-5 rounded-xl border bg-card p-4 lg:hidden"><summary className="cursor-pointer font-semibold">Contents</summary><div className="mt-4 max-h-80 overflow-y-auto">{contents}</div></details></>;
}
