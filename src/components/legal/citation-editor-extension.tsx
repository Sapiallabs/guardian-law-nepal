"use client";

import { Extension, Mark, mergeAttributes, Node } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import type { ResolvedPos } from "@tiptap/pm/model";
import type { EditorState, Transaction } from "@tiptap/pm/state";
import {
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from "@tiptap/react";
import { useEffect, useState } from "react";

import { amendmentCitationNodeType } from "@/modules/legal/citations";
import {
  MAX_PARAGRAPH_INDENT,
  normalizedParagraphIndent,
  PARAGRAPH_INDENT_WIDTH_EM,
} from "@/modules/legal/paragraph-indentation";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    amendmentCitation: {
      insertAmendmentCitation: (attributes: {
        citationId: string;
        description: string;
      }) => ReturnType;
    };
    superscript: {
      toggleSuperscript: () => ReturnType;
    };
    paragraphFormatting: {
      decreaseIndent: () => ReturnType;
      decreaseIndentAtParagraphStart: () => ReturnType;
      increaseIndent: () => ReturnType;
      setTextAlign: (alignment: ParagraphAlignment) => ReturnType;
    };
  }
}

export type ParagraphAlignment = "left" | "center" | "right";

const alignmentValues = new Set<ParagraphAlignment>(["left", "center", "right"]);

/**
 * Adds the small set of paragraph controls used by the legal editor without
 * changing the document model outside paragraph attributes. A range of legal
 * paragraphs is updated in one transaction so it remains one undo step. List
 * indentation continues to use TipTap's native list commands.
 */
export const ParagraphFormatting = Extension.create({
  name: "paragraphFormatting",
  priority: 1_000,

  addGlobalAttributes() {
    return [
      {
        types: ["paragraph"],
        attributes: {
          indent: {
            default: 0,
            parseHTML: (element) => {
              const value = Number.parseInt(element.getAttribute("data-indent") || "0", 10);
              return normalizedParagraphIndent(value);
            },
            renderHTML: (attributes) =>
              attributes.indent
                ? {
                    "data-indent": attributes.indent,
                    style: `margin-left: ${attributes.indent * PARAGRAPH_INDENT_WIDTH_EM}em`,
                  }
                : {},
          },
          textAlign: {
            default: "left",
            parseHTML: (element) => {
              const value = element.style.textAlign as ParagraphAlignment;
              return alignmentValues.has(value) ? value : "left";
            },
            renderHTML: (attributes) =>
              attributes.textAlign && attributes.textAlign !== "left"
                ? { style: `text-align: ${attributes.textAlign}` }
                : {},
          },
        },
      },
    ];
  },

  addCommands() {
    return {
      decreaseIndent:
        () =>
        ({ editor, commands, dispatch, state, tr }) => {
          if (editor.isActive("listItem")) {
            return commands.liftListItem("listItem");
          }

          return updateSelectedParagraphIndents(state, tr, dispatch, -1);
        },
      decreaseIndentAtParagraphStart:
        () =>
        ({ dispatch, state }) => outdentIndentedParagraphAtStart(state, dispatch),
      increaseIndent:
        () =>
        ({ editor, commands, dispatch, state, tr }) => {
          if (editor.isActive("listItem")) {
            return commands.sinkListItem("listItem");
          }

          return updateSelectedParagraphIndents(state, tr, dispatch, 1);
        },
      setTextAlign:
        (alignment) =>
        ({ commands }) =>
          commands.updateAttributes("paragraph", { textAlign: alignment }),
    };
  },

  addKeyboardShortcuts() {
    return {
      Tab: () => {
        this.editor.commands.increaseIndent();
        return true;
      },
      "Shift-Tab": () => {
        this.editor.commands.decreaseIndent();
        return true;
      },
      Backspace: () => this.editor.commands.decreaseIndentAtParagraphStart(),
      "Mod-z": () => {
        this.editor.commands.undo();
        return true;
      },
      "Mod-y": () => {
        this.editor.commands.redo();
        return true;
      },
      "Mod-Shift-z": () => {
        this.editor.commands.redo();
        return true;
      },
    };
  },
});

function updateSelectedParagraphIndents(
  state: EditorState,
  transaction: Transaction,
  dispatch: ((transaction: Transaction) => void) | undefined,
  change: 1 | -1,
) {
  const positions = paragraphPositionsInSelection(state);
  let changed = false;

  for (const position of positions) {
    const node = state.doc.nodeAt(position);
    if (!node) continue;

    const current = normalizedParagraphIndent(node.attrs.indent);
    const next = Math.min(MAX_PARAGRAPH_INDENT, Math.max(0, current + change));
    if (current === next) continue;

    transaction.setNodeMarkup(position, undefined, { ...node.attrs, indent: next });
    changed = true;
  }

  if (changed && dispatch) dispatch(closeHistory(transaction));
  return changed;
}

function paragraphPositionsInSelection(state: EditorState) {
  const positions = new Set<number>();
  const { selection } = state;

  if (selection.empty) {
    const paragraphPosition = currentLegalParagraphPosition(selection.$from);
    if (paragraphPosition !== null) positions.add(paragraphPosition);
    return [...positions];
  }

  state.doc.nodesBetween(selection.from, selection.to, (node, position) => {
    if (
      node.type === state.schema.nodes.paragraph &&
      !isInsideList(state.doc.resolve(position + 1))
    ) {
      positions.add(position);
    }
  });

  return [...positions];
}

function currentLegalParagraphPosition(position: ResolvedPos) {
  for (let depth = position.depth; depth > 0; depth -= 1) {
    if (position.node(depth).type.name !== "paragraph") continue;
    if (isInsideList(position, depth)) return null;
    return position.before(depth);
  }

  return null;
}

function isAtStartOfIndentedLegalParagraph(state: EditorState) {
  if (!state.selection.empty) return false;

  const { $from } = state.selection;
  const paragraphPosition = currentLegalParagraphPosition($from);
  if (paragraphPosition === null || $from.parentOffset !== 0) return false;

  const paragraph = state.doc.nodeAt(paragraphPosition);
  return normalizedParagraphIndent(paragraph?.attrs.indent) > 0;
}

/**
 * Handles Backspace at the beginning of an indented legal paragraph without
 * allowing the browser's native editing behavior to merge it with a sibling.
 */
export function outdentIndentedParagraphAtStart(
  state: EditorState,
  dispatch: ((transaction: Transaction) => void) | undefined,
) {
  if (!isAtStartOfIndentedLegalParagraph(state)) return false;
  return updateSelectedParagraphIndents(state, state.tr, dispatch, -1);
}

function isInsideList(position: ResolvedPos, maximumDepth = position.depth) {
  for (let depth = Math.min(maximumDepth, position.depth); depth > 0; depth -= 1) {
    const type = position.node(depth).type.name;
    if (type === "bulletList" || type === "orderedList" || type === "listItem") {
      return true;
    }
  }

  return false;
}

/** A semantic equivalent of TipTap's Superscript extension. */
export const Superscript = Mark.create({
  name: "superscript",

  parseHTML() {
    return [{ tag: "sup" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["sup", mergeAttributes(HTMLAttributes), 0];
  },

  addCommands() {
    return {
      toggleSuperscript:
        () =>
        ({ commands }) =>
          commands.toggleMark(this.name),
    };
  },
});

/**
 * A citation is an inline, atomic TipTap node. Its description and durable UID
 * travel with the same node as the marker, while its number is calculated only
 * from the node's current document position.
 */
export const AmendmentCitationNode = Node.create({
  name: amendmentCitationNodeType,
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      citationId: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-citation-id"),
        renderHTML: (attributes) =>
          attributes.citationId
            ? { "data-citation-id": attributes.citationId }
            : {},
      },
      description: {
        default: "",
      },
    };
  },

  parseHTML() {
    return [{ tag: "sup[data-citation-id]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "sup",
      mergeAttributes(HTMLAttributes, { "data-amendment-citation": "true" }),
      "†",
    ];
  },

  addCommands() {
    return {
      insertAmendmentCitation:
        (attributes) =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs: attributes }),
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(AmendmentCitationNodeView);
  },
});

function AmendmentCitationNodeView({ editor, getPos, node, selected }: NodeViewProps) {
  const [number, setNumber] = useState(() => citationNumber(editor, getPos));

  useEffect(() => {
    const updateNumber = () => setNumber(citationNumber(editor, getPos));
    updateNumber();
    editor.on("transaction", updateNumber);
    return () => {
      editor.off("transaction", updateNumber);
    };
  }, [editor, getPos]);

  return (
    <NodeViewWrapper
      as="sup"
      className={`ml-0.5 cursor-pointer text-xs font-semibold text-primary ${
        selected ? "rounded bg-primary/15 ring-1 ring-primary" : ""
      }`}
      contentEditable={false}
      data-citation-id={typeof node.attrs.citationId === "string" ? node.attrs.citationId : undefined}
      data-citation-node="true"
      title="Amendment citation"
    >
      {number}
    </NodeViewWrapper>
  );
}

function citationNumber(editor: NodeViewProps["editor"], getPos: NodeViewProps["getPos"]) {
  const resolvedPosition = typeof getPos === "function" ? getPos() : undefined;
  const position = typeof resolvedPosition === "number" ? resolvedPosition : 0;
  let number = 1;
  editor.state.doc.nodesBetween(0, position, (earlier) => {
    if (earlier.type.name === amendmentCitationNodeType) number += 1;
  });
  return number;
}
