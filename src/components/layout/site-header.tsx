import Link from "next/link";
import { signOutAction } from "@/app/login/actions";
import { getCurrentPrincipal } from "@/modules/auth/access";
import { AccountMenu } from "./account-menu";
import { Container } from "./container";
import { HeaderNavigation } from "./header-navigation";
import { HeaderSearch } from "./header-search";

export async function SiteHeader() {
  const principal = await getCurrentPrincipal();
  const canSearch = true;

  return (
    <header className="border-b bg-card/90 backdrop-blur">
      <Container className="py-3 xl:py-0">
        <div className="flex min-h-10 items-center gap-2.5 xl:h-16">
          <Link
            aria-label="Guardian Learning Hub home"
            className="flex shrink-0 items-center gap-2.5 font-semibold tracking-tight text-foreground"
            href="/"
          >
            <span
              aria-hidden="true"
              className="flex size-8 items-center justify-center rounded-md bg-primary text-sm font-bold text-primary-foreground"
            >
              G
            </span>
            <span className="hidden sm:inline">Guardian Learning Hub</span>
          </Link>
          <HeaderNavigation
            className="hidden shrink-0 xl:flex"
            isAuthenticated={Boolean(principal)}
            permissions={principal?.permissions ?? []}
          />
          {canSearch ? <HeaderSearch className="hidden min-w-0 flex-1 sm:block" /> : <div className="flex-1" />}
          {principal ? (
            <>
              <AccountMenu
                className="hidden shrink-0 md:block"
                email={principal.email}
                name={principal.name}
                roles={principal.roles}
              />
            </>
          ) : (
            <Link className="ml-auto text-sm font-medium text-primary hover:underline" href="/login">Sign in</Link>
          )}
          <details className="relative ml-1 shrink-0 xl:hidden">
            <summary aria-label="Open navigation menu" className="flex size-10 cursor-pointer list-none items-center justify-center rounded-md border bg-card text-primary transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
              <svg aria-hidden="true" className="size-5" fill="none" viewBox="0 0 24 24">
                <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeLinecap="round" strokeWidth="1.8" />
              </svg>
              <span className="sr-only">Open navigation menu</span>
            </summary>
            <div className="absolute right-0 z-50 mt-2 w-[min(22rem,calc(100vw-2.5rem))] rounded-lg border bg-card p-2 shadow-sm">
              {principal ? <div className="border-b px-3 py-2.5"><p className="truncate text-sm font-semibold">{principal.name || principal.email}</p><p className="mt-0.5 truncate text-xs text-muted-foreground">{principal.email}</p></div> : null}
              <HeaderNavigation
                className="mt-2 flex-col items-stretch gap-1"
                isAuthenticated={Boolean(principal)}
                linkClassName="justify-start px-3"
                permissions={principal?.permissions ?? []}
              />
              {principal ? <form action={signOutAction} className="mt-2 border-t pt-2"><button className="w-full rounded-md px-3 py-2 text-left text-sm font-medium text-primary transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" type="submit">Sign out</button></form> : <Link className="mt-2 block border-t px-3 py-2 text-sm font-medium text-primary" href="/login">Sign in</Link>}
            </div>
          </details>
        </div>
        {canSearch ? <HeaderSearch className="mt-3 sm:hidden" /> : null}
      </Container>
    </header>
  );
}
