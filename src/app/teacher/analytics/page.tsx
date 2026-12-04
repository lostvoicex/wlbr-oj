"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BrandLogo, BRAND_NAME } from "@/components/brand";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Download, TrendingUp, Users, Target, BookOpen, Clock } from "lucide-react";
import { toast } from "sonner";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartLegend,
  ChartLegendContent,
} from "@/components/ui/chart";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
} from "recharts";

interface ClassItem {
  id: number;
  name: string;
  code: string;
}

interface ClassStats {
  classId: number;
  className: string;
  totalStudents: number;
  activeStudents: number;
  totalSubmissions: number;
  avgAccuracy: number;
  submissionsByDate: Array<{ date: string; count: number }>;
  accuracyDistribution: Array<{ range: string; count: number }>;
  knowledgePoints: Array<{ point: string; accuracy: number; attempts: number }>;
  topStudents: Array<{ id: number; name: string; accuracy: number; submissions: number }>;
  strugglingStudents: Array<{ id: number; name: string; accuracy: number; submissions: number }>;
}

export default function TeacherAnalyticsPage() {
  const router = useRouter();
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [selectedClassId, setSelectedClassId] = useState("");
  const [stats, setStats] = useState<ClassStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [timeRange, setTimeRange] = useState("7d");

  useEffect(() => {
    fetchClasses();
  }, []);

  useEffect(() => {
    if (selectedClassId) {
      fetchClassStats();
    } else {
      setStats(null);
    }
  }, [selectedClassId, timeRange]);

  async function fetchClasses() {
    try {
      const res = await fetch("/api/teacher/classes", { credentials: "include" });
      const data = await res.json();
      if (data.ok) {
        setClasses(data.classes);
        if (data.classes.length > 0 && !selectedClassId) {
          setSelectedClassId(String(data.classes[0].id));
        }
      } else if (res.status === 401) {
        router.push("/teacher/login");
      }
    } catch {
      toast.error("网络错误");
    }
  }

  async function fetchClassStats() {
    setLoading(true);
    try {
      const res = await fetch(`/api/teacher/class-stats/${selectedClassId}?range=${timeRange}`, { credentials: "include" });
      const data = await res.json();
      if (data.ok) {
        setStats(data.stats);
      } else if (res.status === 401) {
        router.push("/teacher/login");
      } else {
        toast.error(data.error || "加载统计失败");
      }
    } catch {
      toast.error("网络错误");
    } finally {
      setLoading(false);
    }
  }

  async function exportReport() {
    if (!stats) return;
    const csv = [
      ["指标", "数值"],
      ["班级", stats.className],
      ["总学生数", stats.totalStudents],
      ["活跃学生数", stats.activeStudents],
      ["总提交数", stats.totalSubmissions],
      ["平均正确率", `${stats.avgAccuracy.toFixed(1)}%`],
      ["", ""],
      ["日期", "提交数"],
      ...stats.submissionsByDate.map((d) => [d.date, d.count]),
      ["", ""],
      ["正确率区间", "人数"],
      ...stats.accuracyDistribution.map((d) => [d.range, d.count]),
      ["", ""],
      ["知识点", "正确率", "尝试次数"],
      ...stats.knowledgePoints.map((k) => [k.point, `${k.accuracy.toFixed(1)}%`, k.attempts]),
    ].map((row) => row.map((v) => `"${v}"`).join(",")).join("\n");
    const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${stats.className}_学情报告_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("学情报告已导出 CSV");
  }

  const COLORS = ["#ff7a45", "#22c55e", "#3b82f6", "#f59e0b", "#a855f7", "#ec4899", "#06b6d4", "#84cc16"];

  if (!selectedClassId && classes.length === 0) {
    return (
      <div className="min-h-screen bg-background font-sans flex items-center justify-center">
        <Card className="max-w-md w-full mx-4">
          <CardContent className="py-12 text-center">
            <Users className="h-12 w-12 mx-auto mb-3 text-muted-foreground/50" />
            <h3 className="text-lg font-medium text-foreground mb-1">暂无班级</h3>
            <p className="text-muted-foreground mb-4">请先在「我的班级」创建班级并添加学生</p>
            <Button onClick={() => router.push("/teacher/classes")} className="w-full gap-1">
              <Users className="h-3.5 w-3.5" /> 去创建班级
            </Button>
          </CardContent>
        </Card>
      </div>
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
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher/classes")}>我的班级</Button>
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher/questions")}>题库管理</Button>
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher/generate")}>AI 出题</Button>
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher/assignments")}>作业布置</Button>
            <Button variant="default" size="sm" className="bg-primary text-primary-foreground whitespace-nowrap">学情分析</Button>
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher/students")}>学生档案</Button>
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
              <TrendingUp className="h-6 w-6 text-primary" /> 学情分析
            </h1>
            <p className="text-muted-foreground mt-1">多维度洞察班级学习情况，精准定位薄弱知识点</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={exportReport} disabled={!stats || loading} className="gap-1">
              <Download className="h-3.5 w-3.5" /> 导出报告
            </Button>
          </div>
        </div>

        {/* 班级选择 + 时间范围 */}
        <Card className="rounded-2xl border-border/50 mb-6">
          <CardContent className="pt-4 pb-2">
            <div className="flex flex-col sm:flex-row gap-3 flex-wrap">
              <Select value={selectedClassId} onValueChange={setSelectedClassId}>
                <SelectTrigger className="w-full sm:w-64"><SelectValue placeholder="选择班级" /></SelectTrigger>
                <SelectContent>
                  {classes.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>{c.name} (码: {c.code})</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={timeRange} onValueChange={setTimeRange}>
                <SelectTrigger className="w-full sm:w-40"><SelectValue placeholder="时间范围" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="7d">近 7 天</SelectItem>
                  <SelectItem value="30d">近 30 天</SelectItem>
                  <SelectItem value="90d">近 90 天</SelectItem>
                  <SelectItem value="all">全部</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <Card key={i} className="rounded-2xl border-border/50 animate-pulse">
                <CardContent className="py-6"> <div className="h-4 bg-muted rounded w-3/4 mx-auto mb-2" /><div className="h-8 bg-muted rounded w-1/2 mx-auto" /></CardContent>
              </Card>
            ))}
          </div>
        ) : stats ? (
          <>
            {/* 核心指标卡片 */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-6">
              <Card className="rounded-2xl border-border/50">
                <CardContent className="pt-6 pb-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-muted-foreground">总学生数</p>
                      <p className="text-3xl font-bold text-foreground mt-1">{stats.totalStudents}</p>
                    </div>
                    <Users className="h-10 w-10 text-primary/30" />
                  </div>
                </CardContent>
              </Card>
              <Card className="rounded-2xl border-border/50">
                <CardContent className="pt-6 pb-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-muted-foreground">活跃学生数</p>
                      <p className="text-3xl font-bold text-foreground mt-1">{stats.activeStudents}</p>
                    </div>
                    <Target className="h-10 w-10 text-green-500/30" />
                  </div>
                  <p className="text-xs text-muted-foreground mt-2">
                    {stats.totalStudents > 0 ? Math.round((stats.activeStudents / stats.totalStudents) * 100) : 0}% 活跃率
                  </p>
                </CardContent>
              </Card>
              <Card className="rounded-2xl border-border/50">
                <CardContent className="pt-6 pb-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-muted-foreground">总提交数</p>
                      <p className="text-3xl font-bold text-foreground mt-1">{stats.totalSubmissions}</p>
                    </div>
                    <BookOpen className="h-10 w-10 text-blue-500/30" />
                  </div>
                </CardContent>
              </Card>
              <Card className="rounded-2xl border-border/50">
                <CardContent className="pt-6 pb-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-muted-foreground">平均正确率</p>
                      <p className="text-3xl font-bold text-primary mt-1">{stats.avgAccuracy.toFixed(1)}%</p>
                    </div>
                    <TrendingUp className="h-10 w-10 text-primary/30" />
                  </div>
                  <p className="text-xs text-muted-foreground mt-2">
                    {stats.avgAccuracy >= 80 ? "优秀" : stats.avgAccuracy >= 60 ? "良好" : "需关注"}
                  </p>
                </CardContent>
              </Card>
            </div>

            {/* 图表区域 */}
            <div className="grid gap-6 lg:grid-cols-2 mb-6">
              {/* 提交趋势 */}
              <Card className="rounded-2xl border-border/50">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <TrendingUp className="h-5 w-5" /> 提交趋势
                  </CardTitle>
                  <CardDescription>每日提交量变化，观察学习活跃度</CardDescription>
                </CardHeader>
                <CardContent>
                  <ChartContainer config={{ count: { label: "提交数", color: "#ff7a45" } }} className="h-[300px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={stats.submissionsByDate.length > 0 ? stats.submissionsByDate : [{ date: "暂无", count: 0 }]}>
                        <CartesianGrid strokeDasharray="3 3" className="stroke-border/50" />
                        <XAxis dataKey="date" className="text-xs" tickLine={false} axisLine={{ stroke: "hsl(var(--border))" }} />
                        <YAxis className="text-xs" tickLine={false} axisLine={{ stroke: "hsl(var(--border))" }} />
                        <Tooltip content={<ChartTooltipContent />} />
                        <Line
                          type="monotone"
                          dataKey="count"
                          stroke="#ff7a45"
                          strokeWidth={2}
                          dot={{ r: 4, fill: "#ff7a45", strokeWidth: 2 }}
                          activeDot={{ r: 6, strokeWidth: 0 }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </ChartContainer>
                </CardContent>
              </Card>

              {/* 正确率分布 */}
              <Card className="rounded-2xl border-border/50">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Target className="h-5 w-5" /> 正确率分布
                  </CardTitle>
                  <CardDescription>学生正确率分布区间，识别两极分化</CardDescription>
                </CardHeader>
                <CardContent>
                  <ChartContainer config={{ count: { label: "提交数", color: "#ff7a45" } }} className="h-[300px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={stats.accuracyDistribution.length > 0 ? stats.accuracyDistribution : [{ range: "暂无", count: 0 }]}>
                        <CartesianGrid strokeDasharray="3 3" className="stroke-border/50" />
                        <XAxis dataKey="range" className="text-xs" tickLine={false} axisLine={{ stroke: "hsl(var(--border))" }} />
                        <YAxis className="text-xs" tickLine={false} axisLine={{ stroke: "hsl(var(--border))" }} />
                        <Tooltip content={<ChartTooltipContent />} />
                        <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                          {stats.accuracyDistribution.map((_, i) => (
                            <Cell key={i} fill={COLORS[i % COLORS.length]} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </ChartContainer>
                </CardContent>
              </Card>

              {/* 知识点薄弱排行 */}
              <Card className="rounded-2xl border-border/50 lg:col-span-2">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <BookOpen className="h-5 w-5" /> 知识点薄弱排行
                  </CardTitle>
                  <CardDescription>按正确率升序排列，优先关注正确率低且尝试次数多的知识点</CardDescription>
                </CardHeader>
                <CardContent>
                  {stats.knowledgePoints.length === 0 ? (
                    <div className="py-12 text-center text-muted-foreground">暂无知识点数据</div>
                  ) : (
                    <div className="space-y-2 max-h-96 overflow-y-auto">
                      {stats.knowledgePoints.map((k, i) => (
                        <div
                          key={k.point}
                          className="flex items-center gap-3 p-3 rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors"
                        >
                          <span className="w-8 text-center text-sm font-medium text-muted-foreground">{i + 1}</span>
                          <div className="flex-1 min-w-0">
                            <p className="font-medium truncate">{k.point}</p>
                            <p className="text-xs text-muted-foreground">尝试 {k.attempts} 次</p>
                          </div>
                          <div className="w-32 h-4 bg-muted rounded-full overflow-hidden flex-1">
                            <div
                              className="h-full rounded-full transition-all duration-500"
                              style={{
                                width: `${k.accuracy}%`,
                                background: k.accuracy >= 80 ? "#22c55e" : k.accuracy >= 60 ? "#f59e0b" : "#ef4444",
                              }}
                            />
                          </div>
                          <span className="w-16 text-right font-mono font-medium text-sm"
                            style={{ color: k.accuracy >= 80 ? "#22c55e" : k.accuracy >= 60 ? "#f59e0b" : "#ef4444" }}>
                            {k.accuracy.toFixed(1)}%
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* 优秀学生 */}
              <Card className="rounded-2xl border-border/50">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <TrendingUp className="h-5 w-5 text-green-500" /> 优秀学生 TOP 5
                  </CardTitle>
                  <CardDescription>正确率高、提交积极的学生</CardDescription>
                </CardHeader>
                <CardContent>
                  {stats.topStudents.length === 0 ? (
                    <div className="py-8 text-center text-muted-foreground">暂无数据</div>
                  ) : (
                    <div className="space-y-2">
                      {stats.topStudents.map((s, i) => (
                        <div key={s.id} className="flex items-center gap-3 p-2 rounded-lg bg-green-50/50">
                          <span className="w-8 text-center font-bold text-green-600">{i + 1}</span>
                          <span className="font-medium flex-1 truncate">{s.name}</span>
                          <Badge variant="secondary" className="text-xs text-green-700 bg-green-100">
                            {s.accuracy.toFixed(1)}%
                          </Badge>
                          <span className="text-xs text-muted-foreground">{s.submissions} 次提交</span>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* 需关注学生 */}
              <Card className="rounded-2xl border-border/50">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Target className="h-5 w-5 text-red-500" /> 需关注学生 TOP 5
                  </CardTitle>
                  <CardDescription>正确率低或长期未提交的学生</CardDescription>
                </CardHeader>
                <CardContent>
                  {stats.strugglingStudents.length === 0 ? (
                    <div className="py-8 text-center text-muted-foreground">暂无数据</div>
                  ) : (
                    <div className="space-y-2">
                      {stats.strugglingStudents.map((s, i) => (
                        <div key={s.id} className="flex items-center gap-3 p-2 rounded-lg bg-red-50/50">
                          <span className="w-8 text-center font-bold text-red-600">{i + 1}</span>
                          <span className="font-medium flex-1 truncate">{s.name}</span>
                          <Badge variant="secondary" className="text-xs text-red-700 bg-red-100">
                            {s.accuracy.toFixed(1)}%
                          </Badge>
                          <span className="text-xs text-muted-foreground">{s.submissions} 次提交</span>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </>
        ) : (
          <Card className="rounded-2xl border-border/50">
            <CardContent className="py-12 text-center">
              <Target className="h-12 w-12 mx-auto mb-3 text-muted-foreground/50" />
              <p className="text-muted-foreground">请选择一个班级查看学情分析</p>
            </CardContent>
          </Card>
        )}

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