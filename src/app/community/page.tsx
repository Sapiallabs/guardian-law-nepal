import Link from "next/link";

import { CommunityQuestionCard } from "@/components/community/community-question-card";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";
import { getCurrentPrincipal } from "@/modules/auth/access";
import { listCommunityCategories, listCommunityQuestions } from "@/modules/community/community";

function value(value: string | string[] | undefined) {
  return typeof value === "string" ? value.trim() : "";
}

function communityHref(input: { category?: string; q?: string; sectionId?: string; sort?: string }) {
  const params = new URLSearchParams();
  if (input.category) params.set("category", input.category);
  if (input.q) params.set("q", input.q);
  if (input.sectionId) params.set("sectionId", input.sectionId);
  if (input.sort && input.sort !== "active") params.set("sort", input.sort);
  const query = params.toString();
  return query ? `/community?${query}` : "/community";
}

export default async function CommunityPage({ searchParams }: PageProps<"/community">) {
  const query = await searchParams;
  const category = value(query.category);
  const q = value(query.q);
  const sectionId = value(query.sectionId);
  const sortValue = value(query.sort);
  const sort = sortValue === "recent" || sortValue === "unanswered" ? sortValue : "active";
  const [principal, categories, questions] = await Promise.all([
    getCurrentPrincipal(),
    listCommunityCategories(),
    listCommunityQuestions({ categorySlug: category || undefined, query: q || undefined, sectionId: sectionId || undefined, sort }),
  ]);

  return (
    <main className="py-10 sm:py-12">
      <Container>
        <PageHeader
          actions={principal ? <Link className="rounded bg-primary px-4 py-2 text-sm font-medium text-primary-foreground" href="/community/ask">Ask a question</Link> : <Link className="rounded bg-primary px-4 py-2 text-sm font-medium text-primary-foreground" href="/login">Sign in to ask</Link>}
          description="Practical Nepalese legal questions, professional interpretations, and cited research — separate from the official Legal Library."
          eyebrow="Guardian Community"
          title="Professional legal discussion"
        />
        <form className="mt-8 grid gap-3 rounded-xl border bg-card p-4 lg:grid-cols-[minmax(0,1fr)_12rem_10rem_auto]" method="get">
          {sectionId ? <input name="sectionId" type="hidden" value={sectionId} /> : null}
          <input className="rounded border bg-background px-3 py-2" defaultValue={q} name="q" placeholder="Search Community questions" type="search" />
          <select className="rounded border bg-background px-3 py-2" defaultValue={category} name="category">
            <option value="">All categories</option>
            {categories.map((item) => <option key={item.id} value={item.slug}>{item.name}</option>)}
          </select>
          <select className="rounded border bg-background px-3 py-2" defaultValue={sort} name="sort">
            <option value="active">Recently active</option>
            <option value="recent">Recent questions</option>
            <option value="unanswered">Unanswered</option>
          </select>
          <button className="rounded border px-4 py-2 text-sm font-medium text-primary hover:bg-muted" type="submit">Search</button>
        </form>
        <div className="mt-5 flex flex-wrap gap-2" aria-label="Community categories">
          <Link className={`rounded-full border px-3 py-1 text-sm ${!category ? "bg-primary text-primary-foreground" : "text-primary hover:bg-muted"}`} href={communityHref({ q, sectionId, sort })}>All</Link>
          {categories.map((item) => <Link className={`rounded-full border px-3 py-1 text-sm ${category === item.slug ? "bg-primary text-primary-foreground" : "text-primary hover:bg-muted"}`} href={communityHref({ category: item.slug, q, sectionId, sort })} key={item.id}>{item.name}</Link>)}
        </div>
        <section className="mt-8" aria-labelledby="community-questions-heading">
          <div className="flex items-center justify-between gap-4"><div><h2 className="text-xl font-semibold" id="community-questions-heading">{sort === "unanswered" ? "Unanswered questions" : sectionId ? "Discussions citing this provision" : "Questions"}</h2>{sectionId ? <Link className="text-sm text-primary hover:underline" href="/community">Clear provision filter</Link> : null}</div><p className="text-sm text-muted-foreground">{questions.length} shown</p></div>
          {questions.length ? <div className="mt-4 space-y-3">{questions.map((question) => <CommunityQuestionCard {...question} key={question.id} />)}</div> : <div className="mt-4 rounded-xl border border-dashed p-6 text-muted-foreground"><p className="font-medium text-foreground">No questions match these filters.</p><p className="mt-1 text-sm">Try a broader search, or be the first to ask a practical legal question.</p></div>}
        </section>
      </Container>
    </main>
  );
}
