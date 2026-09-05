import { Container } from "@/components/layout/container";
import { Button } from "@/components/ui/button";
import Link from "next/link";

export default function Home() {
  return (
    <main className="flex min-h-[calc(100vh-4rem)] items-center">
      <Container className="py-16 sm:py-24">
        <section className="max-w-3xl">
          <p className="text-sm font-semibold tracking-[0.16em] text-primary uppercase">
            Professional Legal Reference Workspace
          </p>
          <h1 className="mt-5 text-4xl font-semibold tracking-tight text-foreground sm:text-6xl">
            Guardian Law Nepal
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-8 text-muted-foreground">
            Sign in to browse published Nepalese legislation, search provisions,
            and maintain a private legal research workspace.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Button render={<Link href="/login" />}>Sign in</Button>
            <span className="text-sm text-muted-foreground">
              Users &amp; roles are now available
            </span>
          </div>
        </section>
      </Container>
    </main>
  );
}
