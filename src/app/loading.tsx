import { Container } from "@/components/layout/container";

export default function Loading() {
  return (
    <main aria-label="Loading Guardian Learning Hub" className="min-h-[calc(100vh-4rem)]">
      <Container className="py-16 sm:py-24">
        <div className="h-4 w-56 animate-pulse rounded bg-muted" />
        <div className="mt-6 h-12 max-w-xl animate-pulse rounded bg-muted sm:h-16" />
        <div className="mt-6 h-5 max-w-2xl animate-pulse rounded bg-muted" />
      </Container>
    </main>
  );
}
