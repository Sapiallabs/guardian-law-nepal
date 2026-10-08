import Link from "next/link";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";
import { requirePagePermission } from "@/modules/auth/access";
import { listRoles } from "@/modules/auth/roles";

export default async function RolesPage() {
  await requirePagePermission("roles:manage");
  const roles = await listRoles();
  return (
    <main className="py-10 sm:py-12">
      <Container>
        <PageHeader
          actions={
            <>
              <Link className="rounded border px-4 py-2 text-sm" href="/admin/roles/permissions">
                Manage permissions
              </Link>
              <Link className="rounded bg-primary px-4 py-2 text-sm text-primary-foreground" href="/admin/roles/new">
                Create role
              </Link>
            </>
          }
          description="Roles use the application permission catalogue."
          eyebrow="Administration"
          title="Roles & permissions"
        />
        <div className="mt-8 overflow-x-auto rounded border">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                <th className="p-3">Role</th>
                <th>Description</th>
                <th>Users</th>
                <th>Permissions</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {roles.map((role) => (
                <tr className="border-t" key={role.id}>
                  <td className="p-3 font-medium">
                    {role.name}
                    {role.systemRole ? " (system)" : ""}
                  </td>
                  <td>{role.description}</td>
                  <td>{role.users}</td>
                  <td>{role.permissions}</td>
                  <td>
                    <Link className="text-primary" href={`/admin/roles/${role.id}`}>
                      Edit
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Container>
    </main>
  );
}
