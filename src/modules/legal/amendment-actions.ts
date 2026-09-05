export const actionTypes = ["ADD", "MODIFY", "REPLACE", "REPEAL", "RENUMBER"] as const;
export type AmendmentActionType = (typeof actionTypes)[number];
