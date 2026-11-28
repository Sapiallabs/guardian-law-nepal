"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import { EditorContent, useEditor, type JSONContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { TableKit } from "@tiptap/extension-table";
import Underline from "@tiptap/extension-underline";

import {
  AmendmentCitationNode,
  outdentIndentedParagraphAtStart,
  ParagraphFormatting,
  Superscript,
} from "./citation-editor-extension";

type DraftEditorProps = {
  content: JSONContent;
  name?: string;
  sectionId?: string;
  showBlockTypeSelector?: boolean;
};

type CitationDialog =
  | { mode: "insert"; number: number }
  | { citationId: string; mode: "edit"; number: number };

function TableAction({
  children,
  disabled = false,
  onClick,
}: {
  children: ReactNode;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      className="block w-full rounded px-2 py-1.5 text-left text-sm transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
      disabled={disabled}
      onClick={onClick}
      type="button"
    >
      {children}
    </button>
  );
}

function ToolbarButton({
  active = false,
  children,
  disabled = false,
  label,
  onClick,
}: {
  active?: boolean;
  children: ReactNode;
  disabled?: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      aria-label={label}
      aria-pressed={active || undefined}
      className={`inline-flex h-8 min-w-8 items-center justify-center rounded-md px-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 ${
        active
          ? "bg-primary text-primary-foreground"
          : "text-primary hover:bg-muted"
      }`}
      disabled={disabled}
      onClick={onClick}
      title={label}
      type="button"
    >
      {children}
    </button>
  );
}

export function DraftEditor({
  content,
  name = "contentJson",
  sectionId,
  showBlockTypeSelector = true,
}: DraftEditorProps) {
  const [json, setJson] = useState(JSON.stringify(content));
  const [isInTable, setIsInTable] = useState(false);
  const [activeCitation, setActiveCitation] = useState<{
    citationId: string;
    description: string;
  } | null>(null);
  const [citationDialog, setCitationDialog] = useState<CitationDialog | null>(null);
  const [citationDescription, setCitationDescription] = useState("");
  const [, setToolbarRevision] = useState(0);
  const editorContainerRef = useRef<HTMLDivElement>(null);

  const syncEditorState = (currentEditor: Editor) => {
    setIsInTable(currentEditor.isActive("table"));
    setToolbarRevision((revision) => revision + 1);
    const attrs = currentEditor.getAttributes("amendmentCitation");
    setActiveCitation(
      typeof attrs.citationId === "string" && typeof attrs.description === "string"
        ? { citationId: attrs.citationId, description: attrs.description }
        : null,
    );
  };

  const editor = useEditor({
    extensions: [
      StarterKit,
      Underline,
      Superscript,
      ParagraphFormatting,
      AmendmentCitationNode,
      TableKit.configure({
        table: {
          HTMLAttributes: { class: "legal-rich-text-table" },
          resizable: false,
        },
      }),
    ],
    content,
    editorProps: {
      attributes: {
        "aria-describedby": "legal-editor-shortcuts",
        "aria-label": "Legal text editor",
        "aria-multiline": "true",
        role: "textbox",
      },
      handleKeyDown: (view, event) => {
        if (event.key !== "Backspace") return false;

        const handled = outdentIndentedParagraphAtStart(view.state, view.dispatch);
        if (handled) event.preventDefault();
        return handled;
      },
    },
    onSelectionUpdate: ({ editor: currentEditor }) => {
      syncEditorState(currentEditor);
    },
    onTransaction: ({ editor: currentEditor }) => {
      syncEditorState(currentEditor);
    },
    onUpdate: ({ editor: currentEditor }) => {
      setJson(JSON.stringify(currentEditor.getJSON()));
    },
  });

  useEffect(() => {
    if (!editor) return;
    editor.commands.setContent(content, { emitUpdate: true });
  }, [content, editor]);

  if (!editor) return null;

  const runTableCommand = (command: () => boolean) => () => {
    command();
    setIsInTable(editor.isActive("table"));
  };

  const openCitationDialog = (dialog: CitationDialog, description = "") => {
    setCitationDescription(description);
    setCitationDialog(dialog);
  };

  const citationNumberAtSelection = () => {
    let number = 1;
    editor.state.doc.nodesBetween(0, editor.state.selection.from, (node) => {
      if (node.type.name === "amendmentCitation") number += 1;
    });
    return number;
  };

  const insertCitation = () => {
    if (!sectionId) return;
    openCitationDialog({ mode: "insert", number: citationNumberAtSelection() });
  };

  const editCitation = () => {
    if (!activeCitation) return;
    openCitationDialog(
      {
        citationId: activeCitation.citationId,
        mode: "edit",
        number: citationNumberAtSelection(),
      },
      activeCitation.description,
    );
  };

  const saveCitation = () => {
    if (!citationDialog || !citationDescription.trim()) return;
    if (citationDialog.mode === "insert") {
      editor
        .chain()
        .focus()
        .insertAmendmentCitation({
          citationId: `cit_${crypto.randomUUID()}`,
          description: citationDescription.trim(),
        })
        .run();
    } else {
      editor
        .chain()
        .focus()
        .updateAttributes("amendmentCitation", {
          description: citationDescription.trim(),
        })
        .run();
    }
    setCitationDialog(null);
    setCitationDescription("");
  };

  const alignment = editor.getAttributes("paragraph").textAlign || "left";
  const blockType = editor.isActive("heading", { level: 2 })
    ? "heading-2"
    : editor.isActive("heading", { level: 3 })
      ? "heading-3"
      : "paragraph";

  const setBlockType = (value: string) => {
    const chain = editor.chain().focus();
    if (value === "heading-2") return chain.setHeading({ level: 2 }).run();
    if (value === "heading-3") return chain.setHeading({ level: 3 }).run();
    return chain.setParagraph().run();
  };

  const moveFocusAfterEditor = () => {
    const container = editorContainerRef.current;
    if (!container) return;

    const focusable = Array.from(
      document.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    );
    const next = focusable.find((element) => {
      if (container.contains(element)) return false;
      const position = container.compareDocumentPosition(element);
      return Boolean(position & Node.DOCUMENT_POSITION_FOLLOWING);
    });

    if (next) next.focus();
  };

  return (
    <div className="rounded border" onKeyDownCapture={(event) => {
      const target = event.target as HTMLElement;
      if (
        target.isContentEditable &&
        event.ctrlKey &&
        !event.altKey &&
        !event.metaKey &&
        event.key.toLowerCase() === "m"
      ) {
        event.preventDefault();
        moveFocusAfterEditor();
      }
    }} ref={editorContainerRef}>
      <input name={name} type="hidden" value={json} />
      <div aria-label="Legal text formatting" className="flex flex-wrap items-center gap-1 border-b p-2" role="toolbar">
        {showBlockTypeSelector ? (
          <label className="flex h-8">
            <span className="sr-only">Paragraph style</span>
            <select
              aria-label="Paragraph style"
              className="rounded-md border bg-background px-2 text-sm text-foreground"
              onChange={(event) => setBlockType(event.target.value)}
              value={blockType}
            >
              <option value="paragraph">Paragraph</option>
              <option value="heading-2">Heading 2</option>
              <option value="heading-3">Heading 3</option>
            </select>
          </label>
        ) : null}
        <ToolbarButton active={editor.isActive("bold")} label="Bold" onClick={() => editor.chain().focus().toggleBold().run()}><strong aria-hidden="true">B</strong></ToolbarButton>
        <ToolbarButton active={editor.isActive("italic")} label="Italic" onClick={() => editor.chain().focus().toggleItalic().run()}><em aria-hidden="true">I</em></ToolbarButton>
        <ToolbarButton active={editor.isActive("underline")} label="Underline" onClick={() => editor.chain().focus().toggleUnderline().run()}><span aria-hidden="true" className="underline">U</span></ToolbarButton>
        <ToolbarButton active={editor.isActive("bulletList")} label="Bulleted list" onClick={() => editor.chain().focus().toggleBulletList().run()}><span aria-hidden="true">•≡</span></ToolbarButton>
        <ToolbarButton active={editor.isActive("orderedList")} label="Numbered list" onClick={() => editor.chain().focus().toggleOrderedList().run()}><span aria-hidden="true">1≡</span></ToolbarButton>
        <ToolbarButton disabled={!editor.can().decreaseIndent()} label="Decrease indent (Shift+Tab)" onClick={() => editor.chain().focus().decreaseIndent().run()}><span aria-hidden="true">←≡</span></ToolbarButton>
        <ToolbarButton disabled={!editor.can().increaseIndent()} label="Increase indent (Tab)" onClick={() => editor.chain().focus().increaseIndent().run()}><span aria-hidden="true">≡→</span></ToolbarButton>
        <ToolbarButton active={alignment === "left"} label="Align left" onClick={() => editor.chain().focus().setTextAlign("left").run()}><span aria-hidden="true">☰</span></ToolbarButton>
        <ToolbarButton active={alignment === "center"} label="Align center" onClick={() => editor.chain().focus().setTextAlign("center").run()}><span aria-hidden="true">≡</span></ToolbarButton>
        <ToolbarButton active={alignment === "right"} label="Align right" onClick={() => editor.chain().focus().setTextAlign("right").run()}><span aria-hidden="true">☷</span></ToolbarButton>
        <ToolbarButton disabled={!editor.can().undo()} label="Undo" onClick={() => editor.chain().focus().undo().run()}><span aria-hidden="true">↶</span></ToolbarButton>
        <ToolbarButton disabled={!editor.can().redo()} label="Redo" onClick={() => editor.chain().focus().redo().run()}><span aria-hidden="true">↷</span></ToolbarButton>
        {sectionId ? <ToolbarButton label="Insert Citation" onClick={insertCitation}>Insert Citation</ToolbarButton> : null}
        {activeCitation ? <>
          <ToolbarButton label="Edit Citation" onClick={editCitation}>Edit</ToolbarButton>
          <ToolbarButton label="Remove Citation" onClick={() => editor.chain().focus().deleteSelection().run()}>Remove</ToolbarButton>
        </> : null}
        <details className="relative">
          <summary className="flex h-8 cursor-pointer list-none items-center rounded-md px-2 text-sm font-medium text-primary transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            Table <span aria-hidden="true">▼</span>
          </summary>
          <div className="absolute left-0 z-20 mt-1 w-52 rounded border bg-card p-1 shadow-lg">
            <TableAction
              onClick={runTableCommand(() =>
                editor.chain().focus().insertTable({ cols: 3, rows: 3, withHeaderRow: true }).run(),
              )}
            >
              Insert table
            </TableAction>
            <div className="my-1 border-t" />
            <TableAction disabled={!isInTable} onClick={runTableCommand(() => editor.chain().focus().addRowBefore().run())}>Add row above</TableAction>
            <TableAction disabled={!isInTable} onClick={runTableCommand(() => editor.chain().focus().addRowAfter().run())}>Add row below</TableAction>
            <TableAction disabled={!isInTable} onClick={runTableCommand(() => editor.chain().focus().deleteRow().run())}>Delete row</TableAction>
            <TableAction disabled={!isInTable} onClick={runTableCommand(() => editor.chain().focus().addColumnBefore().run())}>Add column before</TableAction>
            <TableAction disabled={!isInTable} onClick={runTableCommand(() => editor.chain().focus().addColumnAfter().run())}>Add column after</TableAction>
            <TableAction disabled={!isInTable} onClick={runTableCommand(() => editor.chain().focus().deleteColumn().run())}>Delete column</TableAction>
            <TableAction disabled={!isInTable} onClick={runTableCommand(() => editor.chain().focus().toggleHeaderRow().run())}>Toggle header row</TableAction>
            <TableAction disabled={!isInTable} onClick={runTableCommand(() => editor.chain().focus().mergeCells().run())}>Merge selected cells</TableAction>
            <TableAction disabled={!isInTable} onClick={runTableCommand(() => editor.chain().focus().splitCell().run())}>Split cell</TableAction>
            <div className="my-1 border-t" />
            <TableAction disabled={!isInTable} onClick={runTableCommand(() => editor.chain().focus().deleteTable().run())}>Delete table</TableAction>
          </div>
        </details>
      </div>
      <EditorContent
        editor={editor}
        className="min-h-72 overflow-x-auto p-4 [&_.ProseMirror]:min-h-64 [&_.ProseMirror]:outline-none [&_.ProseMirror_table]:my-4 [&_.ProseMirror_table]:w-full [&_.ProseMirror_table]:border-collapse [&_.ProseMirror_td]:min-w-24 [&_.ProseMirror_td]:border [&_.ProseMirror_td]:p-2 [&_.ProseMirror_th]:min-w-24 [&_.ProseMirror_th]:border [&_.ProseMirror_th]:bg-muted [&_.ProseMirror_th]:p-2 [&_.ProseMirror_th]:text-left"
      />
      <p className="border-t px-4 py-2 text-xs text-muted-foreground" id="legal-editor-shortcuts">
        Keyboard: Tab and Shift+Tab adjust indentation; Ctrl+M moves focus to the next control.
      </p>
      {citationDialog ? (
        <div
          aria-modal="true"
          className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
          role="dialog"
        >
          <div className="w-full max-w-lg rounded-lg border bg-card p-5 shadow-xl">
            <h3 className="text-lg font-semibold">
              {citationDialog.mode === "insert"
                ? "Insert Amendment Citation"
                : "Edit Amendment Citation"}
            </h3>
            <label className="mt-4 block text-sm font-medium">
              Citation Number
              <input
                aria-label="Citation Number"
                className="mt-1 w-full border bg-muted p-2"
                readOnly
                value={citationDialog.number}
              />
            </label>
            <label className="mt-4 block text-sm font-medium">
              Amendment Description
              <textarea
                aria-label="Amendment Description"
                className="mt-1 min-h-28 w-full border p-2"
                onChange={(event) => setCitationDescription(event.target.value)}
                required
                value={citationDescription}
              />
            </label>
            <div className="mt-5 flex justify-end gap-3">
              <button
                onClick={() => {
                  setCitationDialog(null);
                  setCitationDescription("");
                }}
                type="button"
              >
                Cancel
              </button>
              <button
                className="rounded bg-primary px-3 py-2 text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"
                disabled={!citationDescription.trim()}
                onClick={saveCitation}
                type="button"
              >
                {citationDialog.mode === "insert" ? "Insert Citation" : "Save Citation"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
