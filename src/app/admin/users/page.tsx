import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";
import { requirePagePermission } from "@/modules/auth/access";
import { hasSuperAdminRole } from "@/modules/auth/user-deletion-policy";
import { listAssignableRoles, listManagedUsers } from "@/modules/auth/users";
import { changeUserRoleAction, createUserAction } from "./actions";
import { DeleteUserButton } from "./delete-user-button";

export default async function UsersPage({ searchParams }: PageProps<"/admin/users">) {
  const principal = await requirePagePermission("users:manage");
  const [managedUsers, query, assignableRoles] = await Promise.all([listManagedUsers(), searchParams, listAssignableRoles()]);
  const canDeleteUsers = hasSuperAdminRole(principal.roles);
  const errorMessage = query.error === "last-admin"
    ? "At least one Super Admin must remain assigned."
    : query.error === "self-delete"
    ? "You cannot delete your own account."
    : query.error === "last-super-admin"
      ? "The last Super Admin cannot be deleted."
      : query.error === "user-has-records"
        ? "This user has legal or private research records. Only accounts without retained records can be deleted."
        : query.error === "user-not-found"
          ? "That user no longer exists."
          : query.error === "not-super-admin"
            ? "Only a Super Admin can delete user accounts."
            : query.error
              ? "The requested change could not be completed."
              : null;
  return <main className="py-10 sm:py-12"><Container><PageHeader eyebrow="Administration" title="Users &amp; roles" description="Create accounts and assign exactly one current role." />
    {query.message ? <p className="mt-6 rounded-md bg-primary/10 p-3 text-sm text-primary">{query.message === "user-deleted" ? "User deleted." : "Changes saved."}</p> : null}
    {errorMessage ? <p className="mt-6 rounded-md bg-destructive/10 p-3 text-sm text-destructive">{errorMessage}</p> : null}
    <section className="mt-8 rounded-xl border bg-card p-6"><h2 className="text-lg font-semibold">Create user</h2><form action={createUserAction} className="mt-4 grid gap-4 md:grid-cols-2"><label className="grid gap-1.5 text-sm font-medium">Name<input className="h-10 rounded-md border bg-background px-3" name="name" required /></label><label className="grid gap-1.5 text-sm font-medium">Email<input className="h-10 rounded-md border bg-background px-3" name="email" type="email" required /></label><label className="grid gap-1.5 text-sm font-medium">Initial password<input className="h-10 rounded-md border bg-background px-3" name="password" type="password" minLength={12} required /></label><label className="grid gap-1.5 text-sm font-medium">Role<select className="h-10 rounded-md border bg-background px-3" name="role" defaultValue="general-user">{assignableRoles.map((role) => <option key={role.key} value={role.key}>{role.name}</option>)}</select></label><button className="h-10 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/80 md:col-span-2" type="submit">Create user</button></form></section>
    <section className="mt-8 overflow-hidden rounded-xl border bg-card"><div className="border-b px-6 py-4"><h2 className="font-semibold">Existing users</h2></div><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-muted/60 text-muted-foreground"><tr><th className="px-6 py-3 font-medium">User</th><th className="px-6 py-3 font-medium">Role</th><th className="px-6 py-3 font-medium">Change role</th></tr></thead><tbody>{managedUsers.map((user) => <tr className="border-t" key={user.id}><td className="px-6 py-4"><p className="font-medium">{user.name}</p><p className="text-muted-foreground">{user.email}</p></td><td className="px-6 py-4">{assignableRoles.find((role) => role.key === user.role)?.name ?? "Unassigned"}</td><td className="px-6 py-4"><div className="flex flex-wrap items-center gap-2"><form action={changeUserRoleAction} className="flex gap-2"><input name="userId" type="hidden" value={user.id} /><select className="h-9 rounded-md border bg-background px-2" name="role" defaultValue={user.role ?? "general-user"}>{assignableRoles.map((role) => <option key={role.key} value={role.key}>{role.name}</option>)}</select><button className="rounded-md border px-3 font-medium hover:bg-muted" type="submit">Save</button></form>{canDeleteUsers ? <DeleteUserButton disabled={user.id === principal.id} userEmail={user.email} userId={user.id} /> : null}</div></td></tr>)}</tbody></table></div></section>
  </Container></main>;
}
