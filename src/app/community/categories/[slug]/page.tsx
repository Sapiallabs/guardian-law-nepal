import Link from "next/link";
import { notFound } from "next/navigation";

import { CommunityQuestionCard } from "@/components/community/community-question-card";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";
import { listCommunityCategories, listCommunityQuestions } from "@/modules/community/community";

export default async function CommunityCategoryPage({ params }: PageProps<"/community/categories/[slug]">) {
  const { slug } = await params;
  const [categories, questions] = await Promise.all([listCommunityCategories(), listCommunityQuestions({ categorySlug: slug })]);
  const category = categories.find((item) => item.slug === slug);
  if (!category) notFound();
  return <main className="py-10 sm:py-12"><Container><PageHeader actions={<Link className="rounded border px-4 py-2 text-sm text-primary" href="/community">All questions</Link>} description={category.description || "Professional legal questions in this subject area."} eyebrow="Community category" title={category.name} /><div className="mt-8 space-y-3">{questions.map((question) => <CommunityQuestionCard {...question} key={question.id} />)}{!questions.length ? <p className="rounded-xl border border-dashed p-6 text-muted-foreground">There are no public questions in this category yet.</p> : null}</div></Container></main>;
}
