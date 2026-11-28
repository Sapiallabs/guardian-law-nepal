export type CommunityQuestionActionState = {
  message: string;
  questionHref?: string;
  status: "error" | "idle" | "success";
};

export const initialCommunityQuestionActionState: CommunityQuestionActionState = {
  message: "",
  status: "idle",
};
