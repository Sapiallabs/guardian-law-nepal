"use client";

import { useMemo, useState } from "react";
import { EditorContent, useEditor, type JSONContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";

import { emptyCommunityDocument } from "@/modules/community/content";
import type { CommunityCitationTarget } from "@/modules/community/community";

type CommunityComposerProps = {
  citationTargets: CommunityCitationTarget[];
  editorLabel?: string;
  initialCitationIds?: string[];
  initialContent?: JSONContent;
};

function ToolButton({
  active = false,
  children,
  onClick,
}: {
  active?: boolean;
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      aria-pressed={active || undefined}
      className={`rounded px-2 py-1 text-sm font-medium ${
        active ? "bg-primary text-primary-foreground" : "text-primary hover:bg-muted"
      }`}
      onClick={onClick}
      type="button"
    >
      {children}
    </button>
  );
}

/**
 * Rich text deliberately supports only safe text formatting.  It never
 * accepts images, links, raw HTML, or attachments; citation selections are
 * submitted as structured IDs and rendered from immutable server snapshots.
 */
export function CommunityComposer({
  citationTargets,
  editorLabel = "Rich-text editor",
  initialCitationIds = [],
  initialContent = emptyCommunityDocument,
}: CommunityComposerProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>(
    [...new Set(initialCitationIds)],
  );
  const [bodyJson, setBodyJson] = useState(() => JSON.stringify(initialContent));
  const [citationPickerOpen, setCitationPickerOpen] = useState(false);
  const [query, setQuery] = useState("");
  const editor = useEditor({
    extensions: [StarterKit, Underline],
    content: initialContent,
    editorProps: { attributes: { "aria-label": editorLabel } },
    onUpdate: ({ editor: nextEditor }) => setBodyJson(JSON.stringify(nextEditor.getJSON())),
  });
  const selected = useMemo(
    () => selectedIds
      .map((id) => citationTargets.find((target) => target.id === id))
      .map((target, index) => target ?? {
        detail: "Retained from this post; unavailable for new citations.",
        id: selectedIds[index],
        kind: "SECTION" as const,
        label: "Historical legal citation",
      }),
    [citationTargets, selectedIds],
  );
  const matches = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return citationTargets.slice(0, 80);
    return citationTargets
      .filter((target) => `${target.label} ${target.detail}`.toLowerCase().includes(normalized))
      .slice(0, 80);
  }, [citationTargets, query]);

  if (!editor) return null;

  const addCitation = (id: string) => {
    const existing = selectedIds.indexOf(id);
    if (existing < 0) setSelectedIds((current) => [...current, id]);
    editor.chain().focus().run();
    setCitationPickerOpen(false);
    setQuery("");
  };

  return (
    <div className="rounded-xl border bg-card">
      <input name="bodyJson" type="hidden" value={bodyJson} />
      {selectedIds.map((id) => <input key={id} name="citationTargetIds" type="hidden" value={id} />)}
      <div aria-label="Rich-text formatting" className="flex flex-wrap gap-1 border-b p-2" role="toolbar">
        <ToolButton active={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()}><strong>B</strong></ToolButton>
        <ToolButton active={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()}><em>I</em></ToolButton>
        <ToolButton active={editor.isActive("underline")} onClick={() => editor.chain().focus().toggleUnderline().run()}><span className="underline">U</span></ToolButton>
        <ToolButton active={editor.isActive("bulletList")} onClick={() => editor.chain().focus().toggleBulletList().run()}>List</ToolButton>
        <ToolButton active={editor.isActive("orderedList")} onClick={() => editor.chain().focus().toggleOrderedList().run()}>1. List</ToolButton>
        <ToolButton active={citationPickerOpen} onClick={() => setCitationPickerOpen((open) => !open)}>§ Cite Law or Document{selected.length ? ` (${selected.length})` : ""}</ToolButton>
      </div>
      <EditorContent
        className="min-h-44 p-4 [&_.ProseMirror]:min-h-36 [&_.ProseMirror]:outline-none [&_.ProseMirror_p]:mb-3 [&_.ProseMirror_ul]:mb-3 [&_.ProseMirror_ul]:list-disc [&_.ProseMirror_ul]:pl-6 [&_.ProseMirror_ol]:mb-3 [&_.ProseMirror_ol]:list-decimal [&_.ProseMirror_ol]:pl-6"
        editor={editor}
      />
      {citationPickerOpen ? <section className="border-t p-3" id="community-citation-picker" aria-labelledby="cite-law-heading">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-medium" id="cite-law-heading">§ Cite Law or Document</h3>
          <p className="text-xs text-muted-foreground">Choose a source. It will appear in the legal sources area below the post.</p>
        </div>
        <input
          autoFocus
          className="mt-2 w-full rounded border bg-background px-3 py-2 text-sm"
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search published Acts, Sections, and Reference Documents"
          type="search"
          value={query}
        />
        <div className="mt-2 max-h-44 overflow-y-auto rounded border">
          {matches.length ? matches.map((target) => (
            <button
              className="block w-full border-b px-3 py-2 text-left text-sm last:border-b-0 hover:bg-muted"
              key={target.id}
              onClick={() => addCitation(target.id)}
              type="button"
            >
              <span className="font-medium">{target.label}</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">{target.kind === "SECTION" ? "Law" : "Document"} · {target.detail}</span>
            </button>
          )) : <p className="p-3 text-sm text-muted-foreground">No published citation target matches that search.</p>}
        </div>
        {selected.length ? (
          <ol className="mt-3 space-y-1 text-sm">
            {selected.map((target, index) => (
              <li className="flex items-start justify-between gap-3 rounded bg-muted/60 px-2 py-1.5" key={target.id}>
                <span><strong>[{index + 1}]</strong> {target.label}</span>
                <button
                  aria-label={`Remove citation ${index + 1}`}
                  className="text-xs text-destructive hover:underline"
                  onClick={() => setSelectedIds((current) => current.filter((id) => id !== target.id))}
                  type="button"
                >
                  Remove
                </button>
              </li>
            ))}
          </ol>
        ) : null}
      </section> : null}
    </div>
  );
}
