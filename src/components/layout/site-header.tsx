import Link from "next/link";
import { signOutAction } from "@/app/login/actions";
import { getCurrentPrincipal } from "@/modules/auth/access";
import { Container } from "./container";
import { HeaderNavigation } from "./header-navigation";

export async function SiteHeader() {
  const principal = await getCurrentPrincipal();
  return (
    <header className="border-b bg-card/90 backdrop-blur">
      <Container className="flex h-16 items-center justify-between">
        <Link
          className="flex items-center gap-3 font-semibold tracking-tight text-foreground"
          href="/"
        >
          <span
            aria-hidden="true"
            className="flex size-8 items-center justify-center rounded-md bg-primary text-sm font-bold text-primary-foreground"
          >
            G
          </span>
          <span>Guardian Law Nepal</span>
        </Link>
        {principal ? (
          <div className="flex items-center gap-1 text-sm">
            <span className="hidden text-muted-foreground sm:block">{principal.name}</span>
            <HeaderNavigation permissions={principal.permissions} />
            <form action={signOutAction}><button className="rounded-md px-2 py-1 font-medium text-primary transition-colors hover:bg-muted" type="submit">Sign out</button></form>
          </div>
        ) : (
          <Link className="text-sm font-medium text-primary hover:underline" href="/login">Sign in</Link>
        )}
      </Container>
    </header>
  );
}
