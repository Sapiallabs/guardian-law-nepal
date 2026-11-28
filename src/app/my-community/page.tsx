import Link from "next/link";

import { CommunityQuestionCard } from "@/components/community/community-question-card";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";
import { requireAuthenticatedUser } from "@/modules/auth/access";
import { getMyCommunityWorkspace } from "@/modules/community/community";

const workspaceViews = [
  { key: "questions", label: "My Questions" },
  { key: "answers", label: "My Answers" },
  { key: "following", label: "Followed Questions" },
] as const;

type WorkspaceView = (typeof workspaceViews)[number]["key"];

function workspaceView(value: string | string[] | undefined): WorkspaceView {
  return value === "answers" || value === "following" ? value : "questions";
}

function tabClass(active: boolean) {
  return active
    ? "rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
    : "rounded-md px-3 py-2 text-sm font-medium text-primary hover:bg-muted";
}

export default async function MyCommunityPage({ searchParams }: PageProps<"/my-community">) {
  const [principal, query] = await Promise.all([requireAuthenticatedUser(), searchParams]);
  const view = workspaceView(query.view);
  const workspace = await getMyCommunityWorkspace(principal.id);

  return (
    <main className="py-10 sm:py-12">
      <Container>
        <PageHeader
          actions={<Link className="rounded bg-primary px-4 py-2 text-sm font-medium text-primary-foreground" href="/community/ask">Ask Question</Link>}
          description="Manage your questions, answers and discussions."
          title="My Community"
        />

        <section aria-label="My Community summary" className="mt-8 grid gap-3 sm:grid-cols-3">
          <Link className="rounded-xl border bg-card p-4 transition-colors hover:border-primary" href="/my-community?view=questions">
            <p className="text-sm text-muted-foreground">My Questions</p>
            <p className="mt-1 text-2xl font-semibold">{workspace.counts.questions}</p>
          </Link>
          <Link className="rounded-xl border bg-card p-4 transition-colors hover:border-primary" href="/my-community?view=answers">
            <p className="text-sm text-muted-foreground">My Answers</p>
            <p className="mt-1 text-2xl font-semibold">{workspace.counts.answers}</p>
          </Link>
          <Link className="rounded-xl border bg-card p-4 transition-colors hover:border-primary" href="/my-community?view=following">
            <p className="text-sm text-muted-foreground">Following</p>
            <p className="mt-1 text-2xl font-semibold">{workspace.counts.following}</p>
          </Link>
        </section>

        <nav aria-label="My Community views" className="mt-8 flex flex-wrap gap-1 border-b pb-3">
          {workspaceViews.map((item) => (
            <Link
              aria-current={view === item.key ? "page" : undefined}
              className={tabClass(view === item.key)}
              href={`/my-community?view=${item.key}`}
              key={item.key}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        {view === "questions" ? (
          <section aria-labelledby="my-community-content-heading" className="mt-6">
            <h2 className="text-xl font-semibold" id="my-community-content-heading">My Questions</h2>
            {workspace.questions.length ? (
              <div className="mt-4 space-y-3">
                {workspace.questions.map((question) => <CommunityQuestionCard {...question} key={question.id} />)}
              </div>
            ) : (
              <div className="mt-4 rounded-xl border border-dashed p-6 text-muted-foreground">
                <p className="font-medium text-foreground">You have not asked a question yet.</p>
                <p className="mt-1 text-sm">Start a discussion with a practical legal question.</p>
                <Link className="mt-3 inline-block text-sm font-medium text-primary hover:underline" href="/community/ask">Ask Question</Link>
              </div>
            )}
          </section>
        ) : null}

        {view === "answers" ? (
          <section aria-labelledby="my-community-content-heading" className="mt-6">
            <h2 className="text-xl font-semibold" id="my-community-content-heading">My Answers</h2>
            {workspace.answers.length ? (
              <div className="mt-4 space-y-3">
                {workspace.answers.map((answer) => (
                  <article className="rounded-xl border bg-card p-4 sm:p-5" key={answer.id}>
                    <Link className="font-semibold text-primary hover:underline" href={`/community/questions/${answer.questionSlug}`}>
                      Answer to: {answer.questionTitle}
                    </Link>
                    <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{answer.bodyText}</p>
                    <p className="mt-3 text-xs text-muted-foreground">
                      {answer.helpfulCount} helpful · Updated {answer.updatedAt.toLocaleDateString()}
                    </p>
                  </article>
                ))}
              </div>
            ) : (
              <div className="mt-4 rounded-xl border border-dashed p-6 text-muted-foreground">
                <p className="font-medium text-foreground">You have not posted an answer yet.</p>
                <p className="mt-1 text-sm">Browse Community questions to share a useful answer.</p>
                <Link className="mt-3 inline-block text-sm font-medium text-primary hover:underline" href="/community">Browse Community</Link>
              </div>
            )}
          </section>
        ) : null}

        {view === "following" ? (
          <section aria-labelledby="my-community-content-heading" className="mt-6">
            <h2 className="text-xl font-semibold" id="my-community-content-heading">Followed Questions</h2>
            {workspace.follows.length ? (
              <div className="mt-4 space-y-3">
                {workspace.follows.map((question) => <CommunityQuestionCard {...question} key={question.id} />)}
              </div>
            ) : (
              <div className="mt-4 rounded-xl border border-dashed p-6 text-muted-foreground">
                <p className="font-medium text-foreground">You are not following any questions yet.</p>
                <p className="mt-1 text-sm">Follow a question to keep its discussion in one place.</p>
                <Link className="mt-3 inline-block text-sm font-medium text-primary hover:underline" href="/community">Browse Community</Link>
              </div>
            )}
          </section>
        ) : null}
      </Container>
    </main>
  );
}
