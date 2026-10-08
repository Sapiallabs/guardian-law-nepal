import Link from "next/link";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";
import { requirePagePermission } from "@/modules/auth/access";
import { getRecentViews, getUserBookmarks } from "@/modules/legal/workspace";

export default async function DashboardPage() {
  const principal = await requirePagePermission("law:read-published");
  const [bookmarks, recent] = await Promise.all([
    getUserBookmarks(principal.id),
    getRecentViews(principal.id),
  ]);
  const entries = (items: typeof bookmarks | typeof recent) =>
    items.length ? (
      <div className="mt-4 space-y-2">
        {items.map((item) => (
          <Link
            className="block rounded border bg-card p-3 hover:border-primary"
            href={`/laws/${item.lawSlug}/sections/${item.sectionId}`}
            key={item.sectionId}
          >
            <b>{item.lawTitle}</b>
            <span className="ml-2 text-sm text-muted-foreground">
              Section {item.sectionNumber} — {item.sectionTitle}
            </span>
          </Link>
        ))}
      </div>
    ) : (
      <p className="mt-4 text-muted-foreground">Nothing here yet.</p>
    );

  return (
    <main className="py-10 sm:py-12">
      <Container>
        <PageHeader
          description="Return to the provisions you have bookmarked or recently viewed."
          title="Your research dashboard"
        />
        <section className="mt-8">
          <h2 className="text-xl font-semibold">Bookmarks</h2>
          {entries(bookmarks)}
        </section>
        <section className="mt-10">
          <h2 className="text-xl font-semibold">Recently viewed</h2>
          {entries(recent)}
        </section>
      </Container>
    </main>
  );
}
