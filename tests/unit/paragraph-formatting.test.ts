import { Editor, type JSONContent } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ParagraphFormatting } from "@/components/legal/citation-editor-extension";
import { ReaderContent } from "@/components/legal/reader-content";
import { MAX_PARAGRAPH_INDENT } from "@/modules/legal/paragraph-indentation";

function paragraph(text: string, indent = 0): JSONContent {
  return {
    type: "paragraph",
    ...(indent ? { attrs: { indent } } : {}),
    content: [{ type: "text", text }],
  };
}

function createEditor(content: JSONContent) {
  const editor = new Editor({ extensions: [StarterKit, ParagraphFormatting], content });

  // Tiptap attaches extension plugins when its browser view mounts. Register
  // them in this headless test editor so UndoRedo uses the same history plugin.
  for (const plugin of editor.extensionManager.plugins) editor.registerPlugin(plugin);

  return editor;
}

function paragraphIndents(editor: Editor) {
  return (editor.getJSON().content || [])
    .filter((node) => node.type === "paragraph")
    .map((node) => Number(node.attrs?.indent || 0));
}

function paragraphPosition(editor: Editor, index = 0) {
  let found: number | null = null;
  let current = 0;

  editor.state.doc.descendants((node, position) => {
    if (node.type.name !== "paragraph" || found !== null) return;
    if (current === index) found = position + 1;
    current += 1;
  });

  if (found === null) throw new Error(`Could not find paragraph ${index}.`);
  return found;
}

function runLegalEditorShortcut(editor: Editor, shortcut: string) {
  const parts = shortcut.split("-");
  const key = parts.at(-1) || shortcut;
  const event = {
    altKey: false,
    ctrlKey: parts.includes("Mod"),
    key,
    metaKey: false,
    preventDefault: () => undefined,
    shiftKey: parts.includes("Shift"),
  };

  for (const plugin of editor.state.plugins) {
    const handler = plugin.props.handleKeyDown;
    if (handler?.call(plugin, editor.view, event as unknown as KeyboardEvent)) {
      return true;
    }
  }

  return false;
}

describe("legal paragraph formatting", () => {
  it("uses Tab and Shift+Tab to indent and outdent a legal paragraph", () => {
    const editor = createEditor({ type: "doc", content: [paragraph("(a) Text")] });
    editor.commands.setTextSelection(paragraphPosition(editor));

    expect(runLegalEditorShortcut(editor, "Tab")).toBe(true);
    expect(paragraphIndents(editor)).toEqual([1]);
    expect(runLegalEditorShortcut(editor, "Shift-Tab")).toBe(true);
    expect(paragraphIndents(editor)).toEqual([0]);
    expect(editor.getText()).toBe("(a) Text");

    editor.destroy();
  });

  it("updates all selected legal paragraphs in one transaction while preserving their individual levels and inline formatting", () => {
    const editor = createEditor({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", marks: [{ type: "bold" }], text: "(1) First" }],
        },
        paragraph("(a) Second", 2),
        paragraph("(i) Third", MAX_PARAGRAPH_INDENT),
      ],
    });
    editor.commands.setTextSelection({
      from: paragraphPosition(editor),
      to: editor.state.doc.content.size - 1,
    });
    let transactions = 0;
    editor.on("transaction", () => {
      transactions += 1;
    });

    runLegalEditorShortcut(editor, "Tab");

    expect(transactions).toBe(1);
    expect(paragraphIndents(editor)).toEqual([1, 3, MAX_PARAGRAPH_INDENT]);
    expect(editor.getJSON().content?.[0].content?.[0].marks).toEqual([{ type: "bold" }]);
    expect(editor.getText()).toBe("(1) First\n\n(a) Second\n\n(i) Third");

    runLegalEditorShortcut(editor, "Shift-Tab");
    expect(paragraphIndents(editor)).toEqual([0, 2, MAX_PARAGRAPH_INDENT - 1]);

    editor.destroy();
  });

  it("enforces the zero-to-five indentation range", () => {
    const editor = createEditor({ type: "doc", content: [paragraph("Provision")] });
    editor.commands.setTextSelection(paragraphPosition(editor));

    for (let count = 0; count < MAX_PARAGRAPH_INDENT + 2; count += 1) {
      runLegalEditorShortcut(editor, "Tab");
    }
    expect(paragraphIndents(editor)).toEqual([MAX_PARAGRAPH_INDENT]);

    for (let count = 0; count < MAX_PARAGRAPH_INDENT + 2; count += 1) {
      runLegalEditorShortcut(editor, "Shift-Tab");
    }
    expect(paragraphIndents(editor)).toEqual([0]);

    editor.destroy();
  });

  it("keeps indentation after Enter and outdents on Backspace only at the start of an indented paragraph", () => {
    const editor = createEditor({ type: "doc", content: [paragraph("Provision", 2)] });
    editor.commands.setTextSelection(paragraphPosition(editor) + 4);

    editor.commands.splitBlock();
    expect(paragraphIndents(editor)).toEqual([2, 2]);

    editor.commands.setTextSelection(paragraphPosition(editor, 1));
    expect(runLegalEditorShortcut(editor, "Backspace")).toBe(true);
    expect(paragraphIndents(editor)).toEqual([2, 1]);
    expect(editor.getText()).toBe("Prov\n\nision");

    editor.commands.setTextSelection(paragraphPosition(editor, 1) + 1);
    expect(runLegalEditorShortcut(editor, "Backspace")).toBe(false);
    expect(paragraphIndents(editor)).toEqual([2, 1]);

    editor.destroy();
  });

  it("uses the editor history for Ctrl+Z, Ctrl+Y, and Ctrl+Shift+Z", () => {
    const editor = createEditor({ type: "doc", content: [paragraph("Provision")] });
    editor.commands.setTextSelection(paragraphPosition(editor));

    runLegalEditorShortcut(editor, "Tab");
    expect(paragraphIndents(editor)).toEqual([1]);
    runLegalEditorShortcut(editor, "Mod-z");
    expect(paragraphIndents(editor)).toEqual([0]);
    runLegalEditorShortcut(editor, "Mod-y");
    expect(paragraphIndents(editor)).toEqual([1]);
    runLegalEditorShortcut(editor, "Mod-z");
    expect(paragraphIndents(editor)).toEqual([0]);
    runLegalEditorShortcut(editor, "Mod-Shift-z");
    expect(paragraphIndents(editor)).toEqual([1]);

    editor.destroy();
  });

  it("keeps consecutive paragraph indentation commands as separate undo steps", () => {
    const editor = createEditor({ type: "doc", content: [paragraph("Provision")] });
    editor.commands.setTextSelection(paragraphPosition(editor));

    runLegalEditorShortcut(editor, "Tab");
    runLegalEditorShortcut(editor, "Tab");
    expect(paragraphIndents(editor)).toEqual([2]);

    runLegalEditorShortcut(editor, "Shift-Tab");
    expect(paragraphIndents(editor)).toEqual([1]);
    runLegalEditorShortcut(editor, "Mod-z");
    expect(paragraphIndents(editor)).toEqual([2]);
    runLegalEditorShortcut(editor, "Mod-y");
    expect(paragraphIndents(editor)).toEqual([1]);

    editor.destroy();
  });

  it("undoes only the most recent range indent after splitting a paragraph", () => {
    const editor = createEditor({ type: "doc", content: [paragraph("Provision")] });
    editor.commands.setTextSelection(paragraphPosition(editor) + 4);

    runLegalEditorShortcut(editor, "Tab");
    editor.commands.splitBlock();
    editor.commands.selectAll();
    runLegalEditorShortcut(editor, "Tab");
    runLegalEditorShortcut(editor, "Shift-Tab");
    expect(paragraphIndents(editor)).toEqual([1, 1]);

    runLegalEditorShortcut(editor, "Mod-z");
    expect(paragraphIndents(editor)).toEqual([2, 2]);
    runLegalEditorShortcut(editor, "Mod-y");
    expect(paragraphIndents(editor)).toEqual([1, 1]);

    editor.destroy();
  });

  it("keeps actual lists on TipTap's nesting model rather than adding paragraph indentation", () => {
    const editor = createEditor({
      type: "doc",
      content: [
        {
          type: "bulletList",
          content: [
            { type: "listItem", content: [paragraph("First")] },
            { type: "listItem", content: [paragraph("Second")] },
          ],
        },
      ],
    });
    editor.commands.setTextSelection(paragraphPosition(editor, 1));

    runLegalEditorShortcut(editor, "Tab");

    const firstListItem = editor.getJSON().content?.[0].content?.[0] as
      | JSONContent
      | undefined;
    expect(firstListItem?.content?.[0].attrs?.indent).toBe(0);
    expect(firstListItem?.content?.some((node) => node.type === "bulletList")).toBe(true);

    editor.destroy();
  });

  it("preserves indentation through serialized drafts and the published legal reader", () => {
    const original = createEditor({ type: "doc", content: [paragraph("(a) Saved provision", 2)] });
    const savedDraft = original.getJSON();
    const reopened = createEditor(savedDraft);
    const markup = renderToStaticMarkup(
      createElement(ReaderContent, {
        annotations: [],
        content: savedDraft,
        sectionId: "section-1",
      }),
    );

    expect(paragraphIndents(reopened)).toEqual([2]);
    expect(markup).toContain('style="margin-left:4em"');
    expect(markup).toContain("(a) Saved provision");

    original.destroy();
    reopened.destroy();
  });

  it("renders legacy content without indentation unchanged", () => {
    const markup = renderToStaticMarkup(
      createElement(ReaderContent, {
        annotations: [],
        content: { type: "doc", content: [paragraph("Existing provision")] },
        sectionId: "section-1",
      }),
    );

    expect(markup).not.toContain("margin-left");
    expect(markup).toContain("Existing provision");
  });
});
