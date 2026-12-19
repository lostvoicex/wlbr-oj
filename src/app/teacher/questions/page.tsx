"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BrandLogo, BRAND_NAME } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Plus, Search, Filter, Download, Edit, Trash2, Eye, Copy } from "lucide-react";
import { toast } from "sonner";
import { teacherApi } from "@/lib/teacher-client";

interface Question {
  id: number;
  type: string;
  language: string;
  knowledge_point: string;
  difficulty: number;
  title: string;
  exam_ref: string;
  exam_sys: string;
  exam_level: number | null;
  visibility: string;
  submit_count: number;
  correct_count: number;
  accuracy: number | null;
  created_at: string;
}

const TYPE_LABELS: Record<string, string> = {
  choice: "单选",
  multi: "多选",
  judge: "判断",
  program: "编程",
};
const LANG_LABELS: Record<string, string> = {
  cpp: "C++",
  python: "Python",
  both: "双语",
};
const DIFFICULTY_LABELS: Record<number, string> = {
  1: "入门",
  2: "简单",
  3: "中等",
  4: "困难",
  5: "地狱",
};

export default function TeacherQuestionsPage() {
  const router = useRouter();
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [difficultyFilter, setDifficultyFilter] = useState("all");
  const [languageFilter, setLanguageFilter] = useState("all");
  const [visibilityFilter, setVisibilityFilter] = useState("all");

  useEffect(() => {
    fetchQuestions();
  }, [typeFilter, difficultyFilter, languageFilter, visibilityFilter, search]);

  async function fetchQuestions() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.set("q", search);
      if (typeFilter && typeFilter !== "all") params.set("type", typeFilter);
      if (difficultyFilter && difficultyFilter !== "all") params.set("difficulty", difficultyFilter);
      if (languageFilter && languageFilter !== "all") params.set("language", languageFilter);
      if (visibilityFilter && visibilityFilter !== "all") params.set("visibility", visibilityFilter);

      const data = await teacherApi<{ ok: boolean; questions: Question[]; error?: string }>(`/api/teacher/questions?${params.toString()}`);
      if (data.ok) {
        setQuestions(data.questions);
      } else {
        toast.error(data.error || "加载题库失败");
      }
    } catch (e: any) {
      if (e?.status === 401) { router.push("/teacher/login"); return; }
      toast.error(e?.message || "网络错误");
    } finally {
      setLoading(false);
    }
  }

  async function handleDeleteQuestion(id: number) {
    if (!confirm("确定要删除这道题吗？此操作不可恢复。")) return;
    try {
      const data = await teacherApi<{ ok: boolean; error?: string }>(`/api/teacher/questions/${id}`, {
        method: "DELETE",
      });
      if (data.ok) {
        toast.success("题目已删除");
        fetchQuestions();
      } else {
        toast.error(data.error || "删除失败");
      }
    } catch (e: any) {
      if (e?.status === 401) { router.push("/teacher/login"); return; }
      toast.error(e?.message || "网络错误");
    }
  }

  async function exportQuestions() {
    const csv = [
      ["ID", "题型", "语言", "知识点", "难度", "标题", "出处", "体系", "等级", "可见性", "提交数", "通过数", "通过率", "创建时间"],
      ...questions.map((q) => [
        q.id,
        TYPE_LABELS[q.type] || q.type,
        LANG_LABELS[q.language] || q.language,
        q.knowledge_point,
        DIFFICULTY_LABELS[q.difficulty as keyof typeof DIFFICULTY_LABELS] || q.difficulty,
        q.title.replace(/"/g, '""'),
        q.exam_ref,
        q.exam_sys,
        q.exam_level ?? "",
        q.visibility === "public" ? "公开" : "私有",
        q.submit_count,
        q.correct_count,
        q.accuracy !== null ? `${q.accuracy}%` : "—",
        new Date(q.created_at).toLocaleString("zh-CN"),
      ]),
    ].map((row) => row.map((v) => `"${v}"`).join(",")).join("\n");
    const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `题库导出_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("题库已导出 CSV");
  }

  function getTypeBadge(type: string) {
    const variants: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
      choice: "default",
      multi: "secondary",
      judge: "outline",
      program: "destructive",
    };
    return <Badge variant={variants[type] || "outline"} className="text-xs">{TYPE_LABELS[type] || type}</Badge>;
  }

  function getDifficultyBadge(diff: number) {
    const colors = ["", "bg-green-100 text-green-700", "bg-blue-100 text-blue-700", "bg-yellow-100 text-yellow-700", "bg-orange-100 text-orange-700", "bg-red-100 text-red-700"];
    return (
      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${colors[diff] || colors[1]}`}>
        {DIFFICULTY_LABELS[diff as keyof typeof DIFFICULTY_LABELS] || diff}
      </span>
    );
  }

  return (
    <div className="min-h-screen bg-background font-sans">
      {/* 顶部导航栏 */}
      <header className="sticky top-0 z-40 w-full border-b border-border/50 bg-background/80 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-6">
            <Button variant="ghost" size="icon" onClick={() => router.back()} className="md:hidden">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M19 12H5M12 19l-7-7 7-7" />
              </svg>
            </Button>
            <BrandLogo size={36} />
            <span className="hidden sm:block text-lg font-bold text-foreground">{BRAND_NAME}</span>
          </div>
          <nav className="flex items-center gap-1 overflow-x-auto pb-1">
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher")}>概览</Button>
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher")}>我的班级</Button>
            <Button variant="default" size="sm" className="bg-primary text-primary-foreground whitespace-nowrap">题库管理</Button>
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher")}>AI 出题</Button>
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher/assignments")}>作业布置</Button>
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher")}>学情分析</Button>
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher")}>学生档案</Button>
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher")}>设置</Button>
            <Button variant="outline" size="sm" onClick={() => router.push("/teacher/login")}>退出登录</Button>
          </nav>
        </div>
      </header>

      {/* 页面主体 */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-foreground">题库管理</h1>
            <p className="text-muted-foreground mt-1">管理个人题库，支持筛选、搜索、导出</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={exportQuestions} disabled={questions.length === 0} className="gap-1">
              <Download className="h-3.5 w-3.5" /> 导出 CSV
            </Button>
            <Button variant="default" size="sm" onClick={() => router.push("/teacher")} className="gap-1">
              <Plus className="h-3.5 w-3.5" /> AI 出题
            </Button>
          </div>
        </div>

        {/* 筛选栏 */}
        <Card className="rounded-2xl border-border/50 mb-4">
          <CardContent className="pt-4 pb-2">
            <div className="flex flex-col sm:flex-row gap-3 flex-wrap">
              <div className="relative flex-1 min-w-[200px] max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="搜索标题、知识点、出处…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && fetchQuestions()}
                  className="pl-9"
                />
              </div>
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger className="w-full sm:w-36"><SelectValue placeholder="题型" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部</SelectItem>
                  <SelectItem value="choice">单选</SelectItem>
                  <SelectItem value="multi">多选</SelectItem>
                  <SelectItem value="judge">判断</SelectItem>
                  <SelectItem value="program">编程</SelectItem>
                </SelectContent>
              </Select>
              <Select value={difficultyFilter} onValueChange={setDifficultyFilter}>
                <SelectTrigger className="w-full sm:w-36"><SelectValue placeholder="难度" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部</SelectItem>
                  <SelectItem value="1">入门</SelectItem>
                  <SelectItem value="2">简单</SelectItem>
                  <SelectItem value="3">中等</SelectItem>
                  <SelectItem value="4">困难</SelectItem>
                  <SelectItem value="5">地狱</SelectItem>
                </SelectContent>
              </Select>
              <Select value={languageFilter} onValueChange={setLanguageFilter}>
                <SelectTrigger className="w-full sm:w-36"><SelectValue placeholder="语言" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部</SelectItem>
                  <SelectItem value="cpp">C++</SelectItem>
                  <SelectItem value="python">Python</SelectItem>
                  <SelectItem value="both">双语</SelectItem>
                </SelectContent>
              </Select>
              <Select value={visibilityFilter} onValueChange={setVisibilityFilter}>
                <SelectTrigger className="w-full sm:w-36"><SelectValue placeholder="可见性" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部</SelectItem>
                  <SelectItem value="public">公开</SelectItem>
                  <SelectItem value="private">私有</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* 题目表格 */}
        <Card className="rounded-2xl border-border/50">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg">题目列表（共 {questions.length} 道）</CardTitle>
            <CardDescription>点击题目标题查看详情，点击复制图标可复制题目 ID</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="py-12 text-center text-muted-foreground">加载中…</div>
            ) : questions.length === 0 ? (
              <div className="py-12 text-center text-muted-foreground">
                <p className="mb-2">暂无题目</p>
                <Button variant="outline" onClick={() => router.push("/teacher")} className="gap-1">
                  <Plus className="h-3.5 w-3.5" /> 去 AI 出题
                </Button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-12">ID</TableHead>
                      <TableHead className="w-24">题型</TableHead>
                      <TableHead className="w-24">语言</TableHead>
                      <TableHead>标题 / 知识点</TableHead>
                      <TableHead className="w-28">难度</TableHead>
                      <TableHead className="w-28">出处</TableHead>
                      <TableHead className="w-24">可见性</TableHead>
                      <TableHead className="w-32">通过率</TableHead>
                      <TableHead className="w-40">创建时间</TableHead>
                      <TableHead className="w-24 text-right">操作</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {questions.map((q) => (
                      <TableRow key={q.id} className="hover:bg-muted/50">
                        <TableCell className="font-mono text-sm text-muted-foreground">{q.id}</TableCell>
                        <TableCell>{getTypeBadge(q.type)}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-xs">{LANG_LABELS[q.language] || q.language}</Badge>
                        </TableCell>
                        <TableCell>
                          <div className="font-medium truncate max-w-xs" title={q.title}>{q.title}</div>
                          <div className="text-xs text-muted-foreground truncate max-w-xs">{q.knowledge_point}</div>
                        </TableCell>
                        <TableCell>{getDifficultyBadge(q.difficulty)}</TableCell>
                        <TableCell className="text-sm text-muted-foreground truncate max-w-xs">
                          {q.exam_ref || (q.exam_sys ? `${q.exam_sys}${q.exam_level ? ` L${q.exam_level}` : ""}` : "—")}
                        </TableCell>
                        <TableCell>
                          <Badge variant={q.visibility === "public" ? "default" : "outline"} className="text-xs">
                            {q.visibility === "public" ? "公开" : "私有"}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-mono text-sm">
                          {q.accuracy !== null ? (
                            <span className={q.accuracy >= 80 ? "text-green-600" : q.accuracy >= 50 ? "text-yellow-600" : "text-red-600"}>
                              {q.accuracy}%
                            </span>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                          <span className="text-muted-foreground ml-1">({q.correct_count}/{q.submit_count})</span>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {new Date(q.created_at).toLocaleDateString("zh-CN")}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button variant="ghost" size="icon" onClick={() => window.open(`/question/${q.id}`, "_blank")} title="预览题目">
                              <Eye className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={() => window.open(`/question/${q.id}`, "_blank")} title="查看">
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={() => {
                              navigator.clipboard.writeText(String(q.id));
                              toast.success("题目 ID 已复制");
                            }} title="复制 ID">
                              <Copy className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={() => handleDeleteQuestion(q.id)} className="text-destructive hover:bg-destructive/10" title="删除">
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </main>

      {/* 页脚 */}
      <footer className="border-t border-border/50 mt-12">
        <div className="mx-auto max-w-7xl px-4 py-6 text-center text-sm text-muted-foreground">
          © 2024 {BRAND_NAME} · 教师工作台
        </div>
      </footer>
    </div>
  );
}