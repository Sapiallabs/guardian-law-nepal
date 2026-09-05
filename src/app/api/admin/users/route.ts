import { NextResponse } from "next/server";
import { getAccessResult } from "@/modules/auth/access";
import { listManagedUsers } from "@/modules/auth/users";

export async function GET() {
  const access = await getAccessResult("users:manage");
  if (access.kind === "unauthenticated") return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  if (access.kind === "forbidden") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  return NextResponse.json({ users: await listManagedUsers() });
}
