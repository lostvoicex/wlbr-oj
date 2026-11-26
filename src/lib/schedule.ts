/** 课表与任务使用北京时间；无时区的日期时间按 UTC+8 解析。 */
export function parseScheduleDate(value: unknown): Date | null {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  const normalized = raw.replace(/\//g, "-").replace(" ", "T");
  const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalized);
  const candidate = hasZone ? normalized : `${normalized}+08:00`;
  const date = new Date(candidate);
  return Number.isNaN(date.getTime()) ? null : date;
}

export interface ScheduleCsvRow {
  className: string;
  publishAt: string;
  lessonContent: string;
  knowledgePoint: string;
  count: number;
  deadline: string;
}

const HEADER_ALIASES: Record<string, keyof ScheduleCsvRow> = {
  班级: "className",
  班级名称: "className",
  班级码: "className",
  发布时间: "publishAt",
  定时发布时间: "publishAt",
  上课内容: "lessonContent",
  课程内容: "lessonContent",
  知识点: "knowledgePoint",
  题量: "count",
  题目数量: "count",
  截止时间: "deadline",
  任务截止时间: "deadline",
};

/** 支持逗号、引号、转义双引号及 BOM，兼容 Excel 导出的 UTF-8 CSV。 */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const source = String(text || "").replace(/^\uFEFF/, "");
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (quoted) {
      if (ch === '"' && source[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && source[i + 1] === "\n") i++;
      row.push(cell.trim());
      if (row.some((v) => v !== "")) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((v) => v !== "")) rows.push(row);
  if (quoted) throw new Error("CSV 中有未闭合的引号，请检查文件内容");
  return rows;
}

export function parseScheduleCsv(text: string): ScheduleCsvRow[] {
  const rows = parseCsv(text);
  if (rows.length < 2) throw new Error("请保留表头，并至少填写一行课表");
  const headers = rows[0].map((h) => h.trim());
  const keys = headers.map((h) => HEADER_ALIASES[h]);
  const required: Array<keyof ScheduleCsvRow> = [
    "className",
    "publishAt",
    "lessonContent",
    "knowledgePoint",
    "count",
  ];
  for (const key of required) {
    if (!keys.includes(key)) {
      const label = Object.entries(HEADER_ALIASES).find(([, value]) => value === key)?.[0];
      throw new Error(`缺少「${label || key}」列`);
    }
  }
  if (rows.length - 1 > 100) throw new Error("单次最多导入 100 行课表");
  return rows.slice(1).map((cells) => {
    const record: Record<string, string | number> = {
      className: "",
      publishAt: "",
      lessonContent: "",
      knowledgePoint: "",
      count: 0,
      deadline: "",
    };
    keys.forEach((key, index) => {
      if (!key) return;
      record[key] = key === "count" ? Number(cells[index] || 0) : String(cells[index] || "").trim();
    });
    return record as unknown as ScheduleCsvRow;
  });
}
