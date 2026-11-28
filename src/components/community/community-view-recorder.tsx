"use client";

import { useEffect, useRef } from "react";
import { recordCommunityQuestionViewAction } from "@/app/community/actions";

export function CommunityViewRecorder({ questionId }: { questionId: string }) {
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    void recordCommunityQuestionViewAction(questionId);
  }, [questionId]);
  return null;
}
