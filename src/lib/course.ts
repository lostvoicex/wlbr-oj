/**
 * 课程体系统一分类：常规课 / 考级·集训 / 比赛。
 * 依据题目的 exam_sys（对标体系）字段归类，供学情报告分布统计与出题面板使用。
 */
export type CourseCategory = "regular" | "exam" | "contest";

/** 比赛（竞赛集训）体系：与考级体系区分，单独统计 */
export const CONTEST_SYSTEMS = ["csp-j", "csp-s", "noip", "lanqiao"] as const;

export const CATEGORY_LABEL: Record<CourseCategory, string> = {
  regular: "常规课",
  exam: "考级·集训",
  contest: "比赛",
};

/** 分布图配色（与学情报告整体暖色/绿色系一致） */
export const CATEGORY_COLOR: Record<CourseCategory, string> = {
  regular: "#3b82f6", // 科技蓝：常规课
  exam: "#f59e0b", // 琥珀：考级集训
  contest: "#8b5cf6", // 紫：比赛
};

/** 依 exam_sys 判定课程类别 */
export function categoryOfExamSys(examSys?: string | null): CourseCategory {
  const s = (examSys || "").trim();
  if (!s || s === "none") return "regular";
  if ((CONTEST_SYSTEMS as readonly string[]).includes(s)) return "contest";
  return "exam";
}

/** SQL 片段：比赛体系 IN 列表（用于 CASE 分类） */
export const CONTEST_SYSTEMS_SQL = CONTEST_SYSTEMS.map((s) => `'${s}'`).join(",");
