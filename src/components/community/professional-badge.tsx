import Link from "next/link";

import { CommunityAvatar } from "@/components/community/community-avatar";

export function ProfessionalBadge({
  compact = false,
  expertise = [],
  image,
  name,
  profession,
  userId,
  verified,
}: {
  compact?: boolean;
  expertise?: string[];
  image?: string | null;
  name: string;
  profession: string | null;
  userId: string;
  verified: boolean | null;
}) {
  return (
    <div className={`flex min-w-0 items-start gap-2 ${compact ? "text-xs" : "text-sm"}`}>
      <CommunityAvatar className={compact ? "h-6 w-6 text-[10px]" : "h-8 w-8 text-xs"} image={image} name={name} />
      <div className="min-w-0">
        <Link className="font-medium text-primary hover:underline" href={`/community/users/${userId}`}>{name}</Link>
        {verified ? <span className="ml-1 inline-flex rounded-full bg-primary/10 px-1.5 py-0.5 text-[11px] font-semibold text-primary">Verified</span> : null}
        {profession ? <span className="ml-2 text-muted-foreground">{profession}</span> : null}
        {expertise.length && !compact ? <p className="mt-1 text-xs text-muted-foreground">{expertise.join(" · ")}</p> : null}
      </div>
    </div>
  );
}
