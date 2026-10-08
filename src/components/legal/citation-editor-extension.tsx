"use client";

import { Extension, Mark, mergeAttributes, Node } from "@tiptap/core";
import {
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from "@tiptap/react";
import { useEffect, useState } from "react";

import { amendmentCitationNodeType } from "@/modules/legal/citations";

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
      increaseIndent: () => ReturnType;
      setTextAlign: (alignment: ParagraphAlignment) => ReturnType;
    };
  }
}

export type ParagraphAlignment = "left" | "center" | "right";

const alignmentValues = new Set<ParagraphAlignment>(["left", "center", "right"]);

/**
 * Adds the small set of paragraph controls used by the legal editor without
 * changing the document model outside paragraph attributes. List indentation
 * continues to use TipTap's native list commands.
 */
export const ParagraphFormatting = Extension.create({
  name: "paragraphFormatting",

  addGlobalAttributes() {
    return [
      {
        types: ["paragraph"],
        attributes: {
          indent: {
            default: 0,
            parseHTML: (element) => {
              const value = Number.parseInt(element.getAttribute("data-indent") || "0", 10);
              return Number.isInteger(value) && value > 0 ? Math.min(value, 5) : 0;
            },
            renderHTML: (attributes) =>
              attributes.indent
                ? {
                    "data-indent": attributes.indent,
                    style: `margin-left: ${attributes.indent * 2}em`,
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
        ({ editor, commands }) => {
          if (editor.isActive("listItem")) {
            return commands.liftListItem("listItem");
          }

          const current = Number(editor.getAttributes("paragraph").indent) || 0;
          return commands.updateAttributes("paragraph", {
            indent: Math.max(0, current - 1),
          });
        },
      increaseIndent:
        () =>
        ({ editor, commands }) => {
          if (editor.isActive("listItem")) {
            return commands.sinkListItem("listItem");
          }

          const current = Number(editor.getAttributes("paragraph").indent) || 0;
          return commands.updateAttributes("paragraph", {
            indent: Math.min(5, current + 1),
          });
        },
      setTextAlign:
        (alignment) =>
        ({ commands }) =>
          commands.updateAttributes("paragraph", { textAlign: alignment }),
    };
  },
});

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
