export type ObjectiveAnswerInput = string | string[] | null | undefined;

/** 多选统一保存为 A,C 形式，顺序和重复选项不影响判分。 */
export function normalizeMultiAnswer(value: ObjectiveAnswerInput): string {
  const raw = Array.isArray(value) ? value.join("") : String(value ?? "");
  const compact = raw.toUpperCase().replace(/[\s,，、;；/|]+/g, "");
  if (!/^[A-Z]*$/.test(compact)) return "";
  return Array.from(new Set(compact.split(""))).sort().join(",");
}

export function isValidMultiKey(value: ObjectiveAnswerInput, optionCount: number): boolean {
  const normalized = normalizeMultiAnswer(value);
  if (!normalized) return false;
  const answers = normalized.split(",");
  return answers.length >= 2 && answers.length <= 3 && answers.every((letter) => {
    const index = letter.charCodeAt(0) - 65;
    return index >= 0 && index < optionCount;
  });
}

export function normalizeAnswer(value: ObjectiveAnswerInput, type: string): string[] {
  if (type === "multi") return normalizeMultiAnswer(value).split(",").filter(Boolean);
  const answer = String(value ?? "").trim().toUpperCase();
  return answer ? [answer] : [];
}

export function checkObjectiveAnswer(type: string, submitted: ObjectiveAnswerInput, answer: string): boolean {
  if (type === "multi") {
    const expected = normalizeMultiAnswer(answer);
    return expected.length > 0 && normalizeMultiAnswer(submitted) === expected;
  }
  return String(submitted ?? "").trim().toUpperCase() === String(answer).trim().toUpperCase();
}

export function formatObjectiveAnswer(type: string, answer: string): string {
  return type === "multi" ? normalizeMultiAnswer(answer).split(",").filter(Boolean).join("、") : answer;
}
