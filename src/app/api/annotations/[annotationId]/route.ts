import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getCurrentPrincipal } from "@/modules/auth/access";
import { getDatabase } from "@/db/client";
import { annotations } from "@/db/schema";

export async function GET(_: Request, { params }: RouteContext<"/api/annotations/[annotationId]">) {
  const principal = await getCurrentPrincipal();
  if (!principal) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { annotationId } = await params;
  const [annotation] = await getDatabase().select().from(annotations).where(and(eq(annotations.id, annotationId), eq(annotations.userId, principal.id))).limit(1);
  return annotation ? NextResponse.json(annotation) : NextResponse.json({ error: "Not found" }, { status: 404 });
}
