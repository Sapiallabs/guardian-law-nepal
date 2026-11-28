"use client";

import { ReaderContent } from "@/components/legal/reader-content";

function withoutCitationMarkers(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutCitationMarkers);
  if (!value || typeof value !== "object") return value;
  const node = value as Record<string, unknown>;
  return {
    ...node,
    ...(typeof node.text === "string"
      ? { text: node.text.replace(/\s*\[(?:\s*\d+\s*)(?:,\s*\d+\s*)*\]/g, "") }
      : {}),
    ...(Array.isArray(node.content) ? { content: node.content.map(withoutCitationMarkers) } : {}),
  };
}

/** A read-only, allowlisted projection of Community TipTap JSON. */
export function CommunityContent({ content }: { content: unknown }) {
  return <ReaderContent annotations={[]} content={withoutCitationMarkers(content)} sectionId="community" />;
}
