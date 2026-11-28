import Link from "next/link";

import { updateCommunityProfileAction } from "@/app/community/actions";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";
import { requirePagePermission } from "@/modules/auth/access";
import { listCommunityProfilesForAdmin } from "@/modules/community/community";

export default async function CommunityProfilesAdminPage() {
  await requirePagePermission("community:manage-profiles");
  const profiles = await listCommunityProfilesForAdmin();
  return <main className="py-10 sm:py-12"><Container><PageHeader actions={<Link className="rounded border px-3 py-2 text-sm text-primary" href="/admin/community">Moderation</Link>} description="Professional verification and expertise are public trust metadata only. They do not grant moderation or law-drafting authority." eyebrow="Administration" title="Community profiles" /><div className="mt-8 space-y-4">{profiles.map((profile) => <form action={updateCommunityProfileAction} className="rounded-xl border bg-card p-5" key={profile.id}><input name="userId" type="hidden" value={profile.id}/><div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="font-semibold">{profile.name}</h2><span className="text-sm text-muted-foreground">{profile.email}</span></div><div className="mt-4 grid gap-3 sm:grid-cols-2"><label className="text-sm">Profession<input className="mt-1 w-full rounded border p-2" defaultValue={profile.profession || ""} name="profession" placeholder="Chartered Accountant" /></label><label className="text-sm">Verification<select className="mt-1 w-full rounded border p-2" defaultValue={profile.verified ? "true" : "false"} name="verified"><option value="false">Not verified</option><option value="true">Verified Professional</option></select></label><label className="text-sm sm:col-span-2">Expertise <span className="text-muted-foreground">comma-separated</span><input className="mt-1 w-full rounded border p-2" defaultValue={profile.expertise.join(", ")} name="expertise" placeholder="Tax Expert, Company Law Expert" /></label><label className="text-sm sm:col-span-2">Public bio<textarea className="mt-1 min-h-20 w-full rounded border p-2" defaultValue={profile.publicBio || ""} name="publicBio" /></label></div><button className="mt-4 rounded bg-primary px-3 py-2 text-sm text-primary-foreground">Save profile</button></form>)}</div></Container></main>;
}
