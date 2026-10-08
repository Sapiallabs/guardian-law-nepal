import { signOutAction } from "@/app/login/actions";
import { cn } from "@/lib/utils";

type AccountMenuProps = {
  className?: string;
  email: string;
  name: string;
  roles: readonly string[];
};

function getInitials(name: string, email: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const initials = words.slice(0, 2).map((word) => word[0]).join("");
  return (initials || email.slice(0, 2)).toUpperCase();
}

function formatRole(role: string) {
  return role
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function AccountMenu({ className, email, name, roles }: AccountMenuProps) {
  const roleLabel = roles.length ? roles.map(formatRole).join(", ") : "Authenticated user";

  return (
    <details className={cn("group relative", className)}>
      <summary aria-label="Open account menu" className="flex h-10 cursor-pointer list-none items-center gap-2 rounded-md border bg-card px-2 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        <span
          aria-hidden="true"
          className="flex size-6 items-center justify-center rounded-full bg-primary text-[0.65rem] font-bold text-primary-foreground"
        >
          {getInitials(name, email)}
        </span>
        <span className="hidden max-w-32 truncate md:inline">{name || email}</span>
        <svg aria-hidden="true" className="size-3.5 text-muted-foreground" fill="none" viewBox="0 0 24 24">
          <path d="m6 9 6 6 6-6" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
        </svg>
        <span className="sr-only">Open account menu</span>
      </summary>
      <div className="absolute right-0 z-50 mt-2 w-64 rounded-lg border bg-card p-2 shadow-sm">
        <div className="border-b px-3 py-2.5">
          <p className="truncate text-sm font-semibold">{name || email}</p>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">{email}</p>
          <p className="mt-2 text-xs text-primary">{roleLabel}</p>
        </div>
        <form action={signOutAction} className="pt-2">
          <button className="w-full rounded-md px-3 py-2 text-left text-sm font-medium text-primary transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" type="submit">
            Sign out
          </button>
        </form>
      </div>
    </details>
  );
}
