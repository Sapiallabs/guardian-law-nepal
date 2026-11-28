import Link from "next/link";

import { CommunityAvatar } from "@/components/community/community-avatar";
import { withoutCommunityCitationMarkers } from "@/modules/community/question-title";

type QuestionCardProps = {
  answerCount: number;
  authorId: string;
  authorImage: string | null;
  authorName: string;
  categoryName: string;
  createdAt: Date;
  id: string;
  lastActivityAt: Date;
  latestResponderId?: string;
  latestResponderImage?: string | null;
  latestResponderName?: string;
  slug: string;
  title: string;
  viewCount: number;
};

/** A deliberately compact index row. Reading and interacting happen on the
 * question page, leaving the Community landing page easy to scan. */
export function CommunityQuestionCard(props: QuestionCardProps) {
  const title = withoutCommunityCitationMarkers(props.title);
  const latestResponderId = props.latestResponderId ?? props.authorId;
  const latestResponderImage = props.latestResponderImage ?? props.authorImage;
  const latestResponderName = props.latestResponderName ?? props.authorName;
  return <article className="community-question-row rounded-xl border bg-card px-4 py-4 shadow-sm transition hover:border-primary/35 sm:px-5">
    <div className="flex min-w-0 items-start gap-3">
      <CommunityAvatar className="size-9 text-xs sm:size-10" image={props.authorImage} name={props.authorName} />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">{props.categoryName}</span>
          <Link className="min-w-0 truncate text-sm font-semibold text-primary hover:underline sm:text-base" href={`/community/questions/${props.slug}`} title={title}>{title}</Link>
        </div>
        <p className="mt-1 truncate text-xs text-muted-foreground"><Link className="font-medium text-foreground hover:text-primary hover:underline" href={`/community/users/${props.authorId}`}>{props.authorName}</Link> · Asked {props.createdAt.toLocaleDateString()}</p>
      </div>
      <div className="hidden shrink-0 grid-cols-2 gap-x-5 gap-y-1 text-right text-xs sm:grid">
        <span className="font-semibold text-foreground">{props.answerCount}</span><span className="font-semibold text-foreground">{props.viewCount}</span>
        <span className="text-muted-foreground">Responses</span><span className="text-muted-foreground">Views</span>
      </div>
      <div className="hidden min-w-32 items-center gap-2 border-l pl-4 text-xs lg:flex">
        <CommunityAvatar className="size-7 text-[10px]" image={latestResponderImage} name={latestResponderName} />
        <div className="min-w-0"><Link className="block truncate font-medium text-primary hover:underline" href={`/community/users/${latestResponderId}`}>{latestResponderName}</Link><span className="block truncate text-muted-foreground">{props.lastActivityAt.toLocaleDateString()}</span></div>
      </div>
    </div>
    <div className="mt-3 flex items-center justify-between gap-3 text-xs text-muted-foreground sm:hidden"><span>{props.answerCount} responses · {props.viewCount} views</span><span>Active {props.lastActivityAt.toLocaleDateString()}</span></div>
  </article>;
}
