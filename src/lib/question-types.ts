export const QUESTION_TYPES = ["choice", "multi", "judge", "program"] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

export const QUESTION_TYPE_LABELS: Record<string, string> = {
  choice: "单选题",
  multi: "多选题",
  judge: "判断题",
  program: "编程题",
};

import { normalizeMultiAnswer as normalizeWithCommas, type ObjectiveAnswerInput } from "./answers";

/** 需要紧凑格式时复用同一判分规范化逻辑，例如 ["C", "A"] -> "AC"。 */
export function normalizeMultiAnswer(value: ObjectiveAnswerInput): string {
  return normalizeWithCommas(value).replaceAll(",", "");
}
