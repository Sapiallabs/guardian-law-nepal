"use client";

import { useEffect } from "react";
import { Container } from "@/components/layout/container";

type ErrorPageProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function ErrorPage({ error, reset }: ErrorPageProps) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-[calc(100vh-4rem)] items-center">
      <Container className="py-16">
        <p className="text-sm font-semibold tracking-[0.16em] text-primary uppercase">
          Something went wrong
        </p>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight">
          The workspace could not be loaded.
        </h1>
        <p className="mt-4 max-w-xl text-muted-foreground">
          Please try again. If the problem continues, return to the home page
          and try later.
        </p>
        <button
          className="mt-7 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          onClick={reset}
          type="button"
        >
          Try again
        </button>
      </Container>
    </main>
  );
}
