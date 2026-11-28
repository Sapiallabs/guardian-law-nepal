/** Community authoring is deliberately separate from role-based moderation. */
export function isCommunityContentOwner(authorId: string, authenticatedUserId: string) {
  return authorId === authenticatedUserId;
}
