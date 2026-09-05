export function toggleChapter(ids: string[], chapterId: string) { return ids.includes(chapterId) ? ids.filter((id) => id !== chapterId) : [...ids, chapterId]; }
