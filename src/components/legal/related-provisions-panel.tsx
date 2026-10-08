import Link from "next/link";

export type RelatedProvision = {
  link: {
    id: string;
    linkText: string;
    editorDescription: string | null;
  };
  target: {
    id: string;
    sectionNumber: string;
    status: string;
    title: string;
  };
  targetLaw: {
    provisionLabel: string;
    slug: string;
    title: string;
  };
};

export function RelatedProvisionsPanel({
  links,
}: {
  links: RelatedProvision[];
}) {
  return (
    <aside
      aria-labelledby="related-provisions-heading"
      className="mt-6 rounded-xl border bg-card p-5 xl:sticky xl:top-4 xl:mt-0"
    >
      <h2 className="font-semibold" id="related-provisions-heading">
        Related provisions
      </h2>
      {links.length ? (
        <div className="mt-3 divide-y border-y">
          {links.map(({ link, target, targetLaw }) => (
            <Link
              className="group flex items-center justify-between gap-3 px-1 py-3 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              href={`/laws/${targetLaw.slug}/sections/${target.id}`}
              key={link.id}
            >
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{targetLaw.title}</span>
                <span className="mt-1 block text-sm text-muted-foreground">
                  {targetLaw.provisionLabel} {target.sectionNumber} — {target.title}
                </span>
              </span>
              <span className="shrink-0 text-sm font-medium text-primary group-hover:underline">
                Open →
              </span>
            </Link>
          ))}
        </div>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">
          No related provisions for this section.
        </p>
      )}
    </aside>
  );
}
