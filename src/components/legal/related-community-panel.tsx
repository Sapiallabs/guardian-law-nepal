import Link from "next/link";

export function RelatedCommunityPanel({
  questions,
  sectionId,
}: {
  questions: readonly { answerCount: number; id: string; slug: string; title: string; viewCount: number }[];
  sectionId: string;
}) {
  return <section aria-labelledby="related-community-heading" className="border-t pt-5">
    <div className="flex items-start justify-between gap-3"><div><h2 className="font-semibold" id="related-community-heading">Related Community</h2><p className="mt-1 text-xs text-muted-foreground">Discussions that cite this provision.</p></div><Link className="shrink-0 text-xs font-medium text-primary hover:underline" href={`/community?sectionId=${sectionId}`}>View all</Link></div>
    {questions.length ? <ul className="mt-3 divide-y border-y">{questions.map((question) => <li className="py-3" key={question.id}><Link className="block truncate text-sm font-medium text-primary hover:underline" href={`/community/questions/${question.slug}`} title={question.title}>{question.title}</Link><p className="mt-1 text-xs text-muted-foreground">{question.answerCount} responses · {question.viewCount} views</p></li>)}</ul> : <p className="mt-3 text-sm text-muted-foreground">No Community discussions cite this provision yet.</p>}
    <Link className="mt-4 inline-flex w-full justify-center rounded-md border border-primary/40 px-3 py-2 text-sm font-medium text-primary hover:bg-primary/5" href={`/community/ask?sectionId=${sectionId}`}>Ask about this section</Link>
  </section>;
}
