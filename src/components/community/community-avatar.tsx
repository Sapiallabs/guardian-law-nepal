"use client";

import { useState } from "react";

function initialsFor(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase() || "?";
}

export function CommunityAvatar({
  className = "size-9 text-xs",
  image,
  name,
}: {
  className?: string;
  image?: string | null;
  name: string;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  if (image && !imageFailed) {
    // Community profile images may be supplied by an identity provider, so a
    // plain image keeps this independent of a fixed Next image remote allowlist.
    // eslint-disable-next-line @next/next/no-img-element
    return <img alt={`${name}'s profile`} className={`shrink-0 rounded-full object-cover ${className}`} onError={() => setImageFailed(true)} referrerPolicy="no-referrer" src={image} />;
  }
  return <span aria-label={`${name}'s profile`} className={`inline-flex shrink-0 items-center justify-center rounded-full bg-primary/10 font-semibold text-primary ${className}`}>{initialsFor(name)}</span>;
}
