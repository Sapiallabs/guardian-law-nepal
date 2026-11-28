import { Container } from "@/components/layout/container";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { getCurrentPrincipal } from "@/modules/auth/access";
import { getRecentViews, getUserBookmarks } from "@/modules/legal/workspace";

export default async function Home() {
  const principal = await getCurrentPrincipal();
  const [bookmarks, recent] = principal ? await Promise.all([getUserBookmarks(principal.id), getRecentViews(principal.id)]) : [[], []];
  if (principal) return (
    <main className="py-12"><Container><p className="text-sm font-semibold tracking-[0.16em] text-primary uppercase">Guardian Learning Hub</p><h1 className="mt-3 text-4xl font-semibold">Welcome back, {principal.name}</h1><p className="mt-3 text-lg text-muted-foreground">Your legal research workspace</p><div className="mt-7 flex flex-wrap gap-3"><Button render={<Link href="/laws" />}>Open Library</Button><Button render={<Link href="/search" />}>Search Laws</Button><Button render={<Link href="/my-community" />}>My Community</Button>{principal.permissions.includes("laws:manage") ? <Button render={<Link href="/admin/laws" />}>Start Drafting</Button> : null}</div><div className="mt-10 grid gap-6 md:grid-cols-2"><section className="rounded-xl border bg-card p-5"><h2 className="font-semibold">Recently viewed</h2>{recent.length ? <ul className="mt-3 space-y-2">{recent.slice(0,5).map((item)=><li key={item.sectionId}><Link className="text-primary hover:underline" href={`/laws/${item.lawSlug}/sections/${item.sectionId}`}>{item.lawTitle} · Section {item.sectionNumber}</Link></li>)}</ul> : <p className="mt-3 text-sm text-muted-foreground">No recently viewed provisions yet.</p>}</section><section className="rounded-xl border bg-card p-5"><h2 className="font-semibold">Bookmarks</h2>{bookmarks.length ? <ul className="mt-3 space-y-2">{bookmarks.slice(0,5).map((item)=><li key={item.sectionId}><Link className="text-primary hover:underline" href={`/laws/${item.lawSlug}/sections/${item.sectionId}`}>{item.lawTitle} · Section {item.sectionNumber}</Link></li>)}</ul> : <p className="mt-3 text-sm text-muted-foreground">No bookmarks yet.</p>}</section></div></Container></main>
  );
  return (
    <main className="flex min-h-[calc(100vh-4rem)] items-center">
      <Container className="py-16 sm:py-24">
        <section className="max-w-3xl">
          <p className="text-sm font-semibold tracking-[0.16em] text-primary uppercase">
            Professional Legal Reference Workspace
          </p>
          <h1 className="mt-5 text-4xl font-semibold tracking-tight text-foreground sm:text-6xl">
            Guardian Learning Hub
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-8 text-muted-foreground">
            Browse published Nepalese legislation and professional Community
            discussion. Sign in to participate and maintain private research notes.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Button render={<Link href="/laws" />}>Browse Library</Button>
            <Button render={<Link href="/community" />}>Explore Community</Button>
            <Link className="text-sm font-medium text-primary hover:underline" href="/login">Sign in</Link>
            <span className="text-sm text-muted-foreground">
              Users &amp; roles are now available
            </span>
          </div>
        </section>
      </Container>
    </main>
  );
}
