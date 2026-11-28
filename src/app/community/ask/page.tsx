import { CommunityQuestionForm } from "@/components/community/community-question-form";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";
import { requireAuthenticatedUser } from "@/modules/auth/access";
import { listCommunityCitationTargets } from "@/modules/community/community";

export default async function AskCommunityQuestionPage({ searchParams }: PageProps<"/community/ask">) {
  await requireAuthenticatedUser();
  const params = await searchParams;
  const preselectedSectionId = typeof params.sectionId === "string" ? params.sectionId : "";
  const citationTargets = await listCommunityCitationTargets();
  const initialCitationIds = citationTargets.some((target) => target.id === preselectedSectionId) ? [preselectedSectionId] : [];
  return (
    <main className="py-10 sm:py-12"><Container className="max-w-4xl">
      <PageHeader description="Ask a focused, practical question. Citing a provision is optional — Guardian Community is designed for questions that start with real-world facts." eyebrow="Guardian Community" title="Ask a legal question" />
      <CommunityQuestionForm citationTargets={citationTargets} initialCitationIds={initialCitationIds} />
    </Container></main>
  );
}
