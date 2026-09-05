import { notFound, redirect } from "next/navigation";
import { getPublishedLawBySlug } from "@/modules/legal/reader";
export default async function LawReaderPage({ params }: PageProps<"/laws/[lawSlug]">) { const { lawSlug } = await params; const data = await getPublishedLawBySlug(lawSlug); const first = data?.chapters.flatMap((chapter) => chapter.sections)[0]; if (!first) notFound(); redirect(`/laws/${lawSlug}/sections/${first.id}`); }
