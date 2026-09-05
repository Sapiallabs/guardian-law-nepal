import Link from "next/link";
import { Container } from "@/components/layout/container";
import { requirePagePermission } from "@/modules/auth/access";
import { listRoles } from "@/modules/auth/roles";

export default async function RolesPage() {
  await requirePagePermission("roles:manage");
  const roles = await listRoles();
  return <main className="py-10"><Container><div className="flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-3xl font-semibold">Roles & permissions</h1><p className="mt-2 text-muted-foreground">Roles use the application permission catalogue.</p></div><div className="flex gap-2"><Link className="rounded border px-4 py-2 text-sm" href="/admin/roles/permissions">Manage permissions</Link><Link className="rounded bg-primary px-4 py-2 text-sm text-primary-foreground" href="/admin/roles/new">Create role</Link></div></div><div className="mt-8 overflow-x-auto rounded border"><table className="w-full text-left text-sm"><thead><tr><th className="p-3">Role</th><th>Description</th><th>Users</th><th>Permissions</th><th/></tr></thead><tbody>{roles.map((role) => <tr className="border-t" key={role.id}><td className="p-3 font-medium">{role.name}{role.systemRole ? " (system)" : ""}</td><td>{role.description}</td><td>{role.users}</td><td>{role.permissions}</td><td><Link className="text-primary" href={`/admin/roles/${role.id}`}>Edit</Link></td></tr>)}</tbody></table></div></Container></main>;
}
