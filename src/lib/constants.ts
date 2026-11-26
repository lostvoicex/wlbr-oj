export const DIFF_LABELS = ["", "⭐", "⭐⭐", "⭐⭐⭐", "⭐⭐⭐⭐", "⭐⭐⭐⭐⭐"];

export const KNOWLEDGE_POINTS = [
  "综合",
  "输入输出",
  "变量与赋值",
  "算术运算",
  "数据类型",
  "if 分支",
  "循环",
  "数组与列表",
  "字符串处理",
  "函数",
  "嵌套循环",
  "排序查找",
  "计数统计",
];

export const TYPE_LABELS: Record<string, string> = {
  choice: "单选题",
  multi: "多选题",
  judge: "判断题",
  program: "编程题",
};

export const LANG_LABELS: Record<string, string> = {
  cpp: "C++",
  python: "Python",
  both: "C++/Python",
};

export const JUDGE_LABELS: Record<string, string> = {
  AC: "通过",
  WA: "答案错误",
  TLE: "运行超时",
  RE: "运行出错",
  CE: "编译错误",
  correct: "答对",
  wrong: "答错",
};