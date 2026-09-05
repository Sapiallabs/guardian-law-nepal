import Link from "next/link";
import { Container } from "@/components/layout/container";

export default function NotFound() {
  return (
    <main className="flex min-h-[calc(100vh-4rem)] items-center">
      <Container className="py-16">
        <p className="text-sm font-semibold tracking-[0.16em] text-primary uppercase">
          Page not found
        </p>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight">
          This legal workspace page is unavailable.
        </h1>
        <p className="mt-4 max-w-xl text-muted-foreground">
          The address may be incomplete or the page may no longer exist.
        </p>
        <Link
          className="mt-7 inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          href="/"
        >
          Return home
        </Link>
      </Container>
    </main>
  );
}
