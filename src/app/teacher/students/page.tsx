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
import { Search, Download, Filter, User, Award, AlertCircle, TrendingUp } from "lucide-react";
import { toast } from "sonner";

interface Student {
  id: number;
  name: string;
  classId: number;
  className: string;
  classCode: string;
  totalSubmissions: number;
  correctSubmissions: number;
  accuracy: number | null;
  lastActiveAt: string | null;
  strongPoints: string[];
  weakPoints: string[];
  rank: number;
}

export default function TeacherStudentsPage() {
  const router = useRouter();
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState("all");
  const [performanceFilter, setPerformanceFilter] = useState("all");

  useEffect(() => {
    fetchStudents();
  }, [classFilter, performanceFilter]);

  async function fetchStudents() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (classFilter && classFilter !== "all") params.set("classId", classFilter);
      if (performanceFilter && performanceFilter !== "all") params.set("performance", performanceFilter);
      if (search) params.set("q", search);

      const res = await fetch(`/api/teacher/students?${params.toString()}`, { credentials: "include" });
      const data = await res.json();
      if (data.ok) {
        setStudents(data.students);
      } else if (res.status === 401) {
        router.push("/teacher/login");
      } else {
        toast.error(data.error || "加载学生档案失败");
      }
    } catch {
      toast.error("网络错误");
    } finally {
      setLoading(false);
    }
  }

  async function exportStudents() {
    const csv = [
      ["学号", "姓名", "班级", "班级码", "总提交", "通过数", "正确率", "最后活跃", "强项", "弱项", "班级排名"],
      ...students.map((s) => [
        s.id,
        s.name,
        s.className,
        s.classCode,
        s.totalSubmissions,
        s.correctSubmissions,
        s.accuracy !== null ? `${s.accuracy.toFixed(1)}%` : "—",
        s.lastActiveAt ? new Date(s.lastActiveAt).toLocaleString("zh-CN") : "从未提交",
        s.strongPoints.join("; "),
        s.weakPoints.join("; "),
        s.rank,
      ]),
    ].map((row) => row.map((v) => `"${v}"`).join(",")).join("\n");
    const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `学生档案_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("学生档案已导出 CSV");
  }

  function getAccuracyBadge(accuracy: number | null) {
    if (accuracy === null) return <Badge variant="outline" className="text-xs">无数据</Badge>;
    if (accuracy >= 80) return <Badge variant="secondary" className="text-xs bg-green-100 text-green-700">{accuracy.toFixed(1)}%</Badge>;
    if (accuracy >= 60) return <Badge variant="secondary" className="text-xs bg-yellow-100 text-yellow-700">{accuracy.toFixed(1)}%</Badge>;
    return <Badge variant="destructive" className="text-xs">{accuracy.toFixed(1)}%</Badge>;
  }

  function getPerformanceLabel(accuracy: number | null) {
    if (accuracy === null) return "无数据";
    if (accuracy >= 80) return "优秀";
    if (accuracy >= 60) return "良好";
    return "需关注";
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
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher/classes")}>我的班级</Button>
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher/questions")}>题库管理</Button>
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher/generate")}>AI 出题</Button>
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher/assignments")}>作业布置</Button>
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher/analytics")}>学情分析</Button>
            <Button variant="default" size="sm" className="bg-primary text-primary-foreground whitespace-nowrap">学生档案</Button>
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher/settings")}>设置</Button>
            <Button variant="outline" size="sm" onClick={() => router.push("/teacher/login")}>退出登录</Button>
          </nav>
        </div>
      </header>

      {/* 页面主体 */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
              <User className="h-6 w-6 text-primary" /> 学生档案
            </h1>
            <p className="text-muted-foreground mt-1">全量学生学习画像，支持按班级、表现筛选，一键导出</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={exportStudents} disabled={students.length === 0} className="gap-1">
              <Download className="h-3.5 w-3.5" /> 导出 CSV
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
                  placeholder="搜索姓名、班级…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && fetchStudents()}
                  className="pl-9"
                />
              </div>
              <Select value={classFilter} onValueChange={setClassFilter}>
                <SelectTrigger className="w-full sm:w-48"><SelectValue placeholder="全部班级" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部班级</SelectItem>
                  {Array.from(new Set(students.map((s) => s.className))).map((name) => (
                    <SelectItem key={name} value={name}>{name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={performanceFilter} onValueChange={setPerformanceFilter}>
                <SelectTrigger className="w-full sm:w-40"><SelectValue placeholder="表现等级" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部</SelectItem>
                  <SelectItem value="excellent">优秀 (≥80%)</SelectItem>
                  <SelectItem value="good">良好 (60-79%)</SelectItem>
                  <SelectItem value="weak">需关注 (&lt;60%)</SelectItem>
                  <SelectItem value="none">无数据</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* 学生表格 */}
        <Card className="rounded-2xl border-border/50">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg">学生列表（共 {students.length} 人）</CardTitle>
            <CardDescription>正确率 = 通过数 / 总提交数，排名按班级内正确率降序</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="py-12 text-center text-muted-foreground">加载中…</div>
            ) : students.length === 0 ? (
              <div className="py-12 text-center text-muted-foreground">
                <p className="mb-2">暂无学生数据</p>
                <p className="text-sm">请先在「我的班级」添加学生，或布置作业后等待学生提交</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-12">排名</TableHead>
                      <TableHead className="w-24">学号</TableHead>
                      <TableHead>姓名</TableHead>
                      <TableHead className="w-40">所属班级</TableHead>
                      <TableHead className="w-24">总提交</TableHead>
                      <TableHead className="w-24">通过数</TableHead>
                      <TableHead className="w-28">正确率</TableHead>
                      <TableHead className="w-32">表现</TableHead>
                      <TableHead className="w-40">最后活跃</TableHead>
                      <TableHead className="w-48">强项 / 弱项</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {students.map((s) => (
                      <TableRow key={s.id} className="hover:bg-muted/50">
                        <TableCell className="font-bold text-primary">{s.rank}</TableCell>
                        <TableCell className="font-mono text-sm text-muted-foreground">{s.id}</TableCell>
                        <TableCell className="font-medium">{s.name}</TableCell>
                        <TableCell className="text-sm">
                          <span className="font-medium">{s.className}</span>
                          <span className="text-muted-foreground ml-1 text-xs">(码: {s.classCode})</span>
                        </TableCell>
                        <TableCell className="font-mono text-center">{s.totalSubmissions}</TableCell>
                        <TableCell className="font-mono text-center text-green-600">{s.correctSubmissions}</TableCell>
                        <TableCell>{getAccuracyBadge(s.accuracy)}</TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              s.accuracy === null ? "outline"
                              : s.accuracy >= 80 ? "secondary"
                              : s.accuracy >= 60 ? "default"
                              : "destructive"
                            }
                            className="text-xs"
                          >
                            {getPerformanceLabel(s.accuracy)}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {s.lastActiveAt
                            ? new Date(s.lastActiveAt).toLocaleString("zh-CN")
                            : "从未提交"}
                        </TableCell>
                        <TableCell className="text-sm">
                          <div className="flex flex-wrap gap-1">
                            {s.strongPoints.length > 0 ? (
                              <span className="text-green-600 text-xs flex items-center gap-1">
                                <TrendingUp className="h-2.5 w-2.5" /> {s.strongPoints.slice(0, 2).join(", ")}
                                {s.strongPoints.length > 2 && <span>+{s.strongPoints.length - 2}</span>}
                              </span>
                            ) : (
                              <span className="text-muted-foreground text-xs">暂无强项</span>
                            )}
                            {s.weakPoints.length > 0 && (
                              <span className="text-red-600 text-xs flex items-center gap-1">
                                <AlertCircle className="h-2.5 w-2.5" /> {s.weakPoints.slice(0, 2).join(", ")}
                                {s.weakPoints.length > 2 && <span>+{s.weakPoints.length - 2}</span>}
                              </span>
                            )}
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