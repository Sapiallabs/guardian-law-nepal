import { notFound } from "next/navigation";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";
import { getCommunityProfile } from "@/modules/community/community";

export default async function CommunityProfilePage({ params }: PageProps<"/community/users/[userId]">) {
  const { userId } = await params;
  const profile = await getCommunityProfile(userId);
  if (!profile) notFound();
  return <main className="py-10 sm:py-12"><Container className="max-w-3xl"><PageHeader description={profile.publicBio || "Guardian Community contributor."} eyebrow={profile.verified ? "Verified professional" : "Community member"} title={profile.name} /><section className="mt-8 rounded-xl border bg-card p-6"><p className="text-lg font-medium">{profile.profession || "Professional profile not supplied"}{profile.verified ? <span className="ml-2 rounded-full bg-primary/10 px-2 py-1 text-xs text-primary">Verified</span> : null}</p>{profile.expertise.length ? <p className="mt-3 text-sm text-muted-foreground">{profile.expertise.join(" · ")}</p> : null}<dl className="mt-6 grid gap-4 sm:grid-cols-2"><div><dt className="text-sm text-muted-foreground">Answers</dt><dd className="text-2xl font-semibold">{profile.answerCount}</dd></div><div><dt className="text-sm text-muted-foreground">Helpful</dt><dd className="text-2xl font-semibold">{profile.helpfulCount}</dd></div></dl></section></Container></main>;
}
