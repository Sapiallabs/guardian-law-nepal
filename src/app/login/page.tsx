import { Container } from "@/components/layout/container";
import { signInAction } from "./actions";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error, next } = await searchParams;
  return (
    <main className="min-h-[calc(100vh-4rem)] py-14">
      <Container className="max-w-md">
        <section className="rounded-xl border bg-card p-6 shadow-sm">
          <p className="text-sm font-semibold tracking-[0.16em] text-primary uppercase">Secure access</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">Sign in</h1>
          <p className="mt-2 text-sm text-muted-foreground">Use the account created by your Super Admin.</p>
          {error ? <p className="mt-4 rounded-md bg-destructive/10 p-3 text-sm text-destructive">Unable to sign in with those credentials.</p> : null}
          <form action={signInAction} className="mt-6 space-y-4">
            <input name="next" type="hidden" value={typeof next === "string" ? next : ""} />
            <label className="grid gap-1.5 text-sm font-medium">Email<input className="h-10 rounded-md border bg-background px-3" name="email" type="email" autoComplete="email" required /></label>
            <label className="grid gap-1.5 text-sm font-medium">Password<input className="h-10 rounded-md border bg-background px-3" name="password" type="password" autoComplete="current-password" minLength={8} required /></label>
            <button className="h-10 w-full rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/80" type="submit">Sign in</button>
          </form>
        </section>
      </Container>
    </main>
  );
}
