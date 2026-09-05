import Link from "next/link";
import { Container } from "@/components/layout/container";

export default function UnauthorizedPage() {
  return <main className="min-h-[calc(100vh-4rem)] py-14"><Container><section className="max-w-xl rounded-xl border bg-card p-7"><p className="text-sm font-semibold text-destructive">403 — Access denied</p><h1 className="mt-2 text-3xl font-semibold">You do not have permission for this area.</h1><p className="mt-3 text-muted-foreground">Ask a Super Admin if you need access.</p><Link className="mt-6 inline-block text-sm font-medium text-primary hover:underline" href="/">Return home</Link></section></Container></main>;
}
