"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BrandLogo, BRAND_NAME } from "@/components/brand";
import { api } from "@/lib/client";
import { fmtBJ, fmtBJDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";

/* ============================= 类型 ============================= */
type AdminQuestion = {
  id: number;
  title: string;
  type: string;
  language: string;
  difficulty: number;
  knowledge_point: string;
  createdAt: string;
  teacherId: number | null;
  teacherName: string;
  submitCount: number;
  correctCount: number;
  overallAccuracy: number;
  classes: {
    classId: number;
    className: string;
    studentCount: number;
    attempted: number;
    coverage: number;
    accuracy: number;
  }[];
};

type AdminTeacher = {
  id: number;
  name: string;
  username: string;
};

/* ============================= 工具 ============================= */
const typeText = (t: string) =>
  t === "choice" ? "单选" : t === "multi" ? "多选" : t === "judge" ? "判断" : "编程";

const fmtTime = (iso?: string | null) => {
  const v = fmtBJ(iso);
  return v ? v : "—";
};

function fmtDate(iso?: string) {
  return fmtBJDate(iso);
}

/* ============================= 主页面 ============================= */
export default function AdminQuestionsPage() {
  const router = useRouter();
  const [authed, setAuthed] = useState(false);
  const [questions, setQuestions] = useState<AdminQuestion[]>([]);
  const [teachers, setTeachers] = useState<AdminTeacher[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // 筛选
  const [fTeacher, setFTeacher] = useState("all");
  const [fType, setFType] = useState("all");
  const [fDiff, setFDiff] = useState("all");
  const [fKw, setFKw] = useState("");

  useEffect(() => {
    if (!localStorage.getItem("oj_admin")) {
      router.replace("/admin/login");
    } else {
      setAuthed(true);
    }
  }, [router]);

  const adminReq = (url: string) => {
    const t = localStorage.getItem("oj_admin") || "";
    return api<any>(url, { headers: { "x-admin-token": t } });
  };

  const load = useCallback(async () => {
    setError("");
    setLoading(true);
    try {
      const [q, t] = await Promise.all([
        adminReq("/api/admin/questions"),
        adminReq("/api/admin/overview/teachers"),
      ]);
      if (q.ok) setQuestions(q.questions || []);
      else if (q.error === "未授权") router.push("/admin/login");
      else setError(q.error || "加载题目失败");
      if (t.ok) setTeachers((t.teachers || []).map((x: any) => ({ id: x.id, name: x.name, username: x.username })));
    } catch (e: any) {
      setError(e?.message || "加载失败，请稍后再试");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = questions.filter((q) => {
    if (fTeacher && fTeacher !== "all" && q.teacherId !== Number(fTeacher)) return false;
    if (fType && fType !== "all" && q.type !== fType) return false;
    if (fDiff && fDiff !== "all" && q.difficulty !== Number(fDiff)) return false;
    if (fKw && !q.title.toLowerCase().includes(fKw.toLowerCase())) return false;
    return true;
  });

  if (!authed) return null;
  if (loading) return <div className="py-20 text-center text-muted-foreground">题库加载中…</div>;
  if (error) return (
    <div className="py-20 text-center">
      <div className="text-muted-foreground mb-3">🌧️ 网络开小差啦</div>
      <Button onClick={load} className="bg-primary text-primary-foreground hover:bg-primary/90 rounded-full px-6 py-2 font-bold">点我重试</Button>
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur border-b border-border">
        <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BrandLogo size={34} />
            <span className="font-bold text-foreground">{BRAND_NAME} · 管理员</span>
          </div>
          <div className="flex items-center gap-2">
            <Tabs defaultValue="questions" className="hidden sm:flex">
              <TabsList className="gap-1 bg-muted p-1 rounded-xl">
                <TabsTrigger value="questions">题目审核</TabsTrigger>
                <TabsTrigger value="archive">教学记录</TabsTrigger>
                <TabsTrigger value="teachers">教师账号</TabsTrigger>
                <TabsTrigger value="overview">全局看板</TabsTrigger>
                <TabsTrigger value="settings">系统设置</TabsTrigger>
              </TabsList>
            </Tabs>
            <Button variant="ghost" size="sm" onClick={() => { localStorage.removeItem("oj_admin"); router.push("/admin/login"); }} className="text-muted-foreground hover:text-foreground">退出</Button>
          </div>
        </div>
      </header>
      <main className="max-w-7xl mx-auto px-4 py-6">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-6">
          <div>
            <h1 className="text-xl font-extrabold text-foreground">题目审核</h1>
            <p className="text-sm text-muted-foreground mt-1">审核全库题目，查看各班级作答情况，必要时可直接停用/删除</p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={load} disabled={loading} className="rounded-xl">刷新</Button>
          </div>
        </div>

        {/* 筛选栏 */}
        <Card className="rounded-2xl border-border mb-4">
          <CardContent className="p-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">教师</Label>
                <Select value={fTeacher} onValueChange={setFTeacher}>
                  <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="全部教师" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">全部教师</SelectItem>
                    {teachers.map((t) => <SelectItem key={t.id} value={String(t.id)}>{t.name} (@{t.username})</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">题型</Label>
                <Select value={fType} onValueChange={setFType}>
                  <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="全部题型" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">全部题型</SelectItem>
                    <SelectItem value="choice">单选</SelectItem>
                    <SelectItem value="multi">多选</SelectItem>
                    <SelectItem value="judge">判断</SelectItem>
                    <SelectItem value="coding">编程</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">难度</Label>
                <Select value={fDiff} onValueChange={setFDiff}>
                  <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="全部难度" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">全部难度</SelectItem>
                    <SelectItem value="1">1 星</SelectItem>
                    <SelectItem value="2">2 星</SelectItem>
                    <SelectItem value="3">3 星</SelectItem>
                    <SelectItem value="4">4 星</SelectItem>
                    <SelectItem value="5">5 星</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
                <Label className="text-xs text-muted-foreground">关键词</Label>
                <Input value={fKw} onChange={(e) => setFKw(e.target.value)} placeholder="搜索题目标题…" className="h-9 text-sm" />
              </div>
              <div className="space-y-1.5 lg:col-span-1 flex justify-end">
                <Badge variant="outline" className="text-xs">共 {filtered.length} 道题</Badge>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* 题目表格 */}
        <Card className="rounded-2xl border-border">
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-b border-border">
                    <TableHead className="px-4 py-3 font-semibold text-muted-foreground w-10">ID</TableHead>
                    <TableHead className="px-4 py-3 font-semibold text-muted-foreground min-w-[200px]">题目</TableHead>
                    <TableHead className="px-3 py-3 font-semibold text-muted-foreground">题型</TableHead>
                    <TableHead className="px-3 py-3 font-semibold text-muted-foreground">难度</TableHead>
                    <TableHead className="px-3 py-3 font-semibold text-muted-foreground">语言</TableHead>
                    <TableHead className="px-3 py-3 font-semibold text-muted-foreground">知识点</TableHead>
                    <TableHead className="px-3 py-3 font-semibold text-muted-foreground">归属教师</TableHead>
                    <TableHead className="px-3 py-3 font-semibold text-muted-foreground">创建时间</TableHead>
                    <TableHead className="px-3 py-3 font-semibold text-muted-foreground text-right">整体正确率</TableHead>
                    <TableHead className="px-4 py-3 font-semibold text-muted-foreground text-right">操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={10} className="px-4 py-12 text-center text-muted-foreground">
                        暂无符合条件的题目
                      </TableCell>
                    </TableRow>
                  ) : (
                    filtered.map((q) => (
                      <QuestionRow key={q.id} q={q} onUpdate={load} />
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        {/* 页脚 */}
        <footer className="border-t border-border/50 mt-12">
          <div className="max-w-7xl mx-auto px-4 py-6 text-center text-sm text-muted-foreground">
            © 2024 {BRAND_NAME} · 管理员题目审核
          </div>
        </footer>
      </main>
    </div>
  );
}

/* ============================= 题目行 ============================= */
function QuestionRow({ q, onUpdate }: { q: AdminQuestion; onUpdate: () => void }) {
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function doDelete() {
    setDeleting(true);
    try {
      const t = localStorage.getItem("oj_admin") || "";
      const d = await api<any>(`/api/admin/questions/${q.id}`, {
        method: "DELETE",
        headers: { "x-admin-token": t },
      });
      if (d.ok) {
        window.alert("已删除");
        onUpdate();
      } else {
        window.alert(d.error || "删除失败");
      }
    } catch (e: any) {
      window.alert(e?.message || "删除失败");
    } finally {
      setDeleting(false);
      setConfirmDelete(false);
    }
  }

  return (
    <>
      <TableRow className="border-b border-border/50 hover:bg-muted/50">
        <TableCell className="px-4 py-3 text-muted-foreground font-mono text-sm">{q.id}</TableCell>
        <TableCell className="px-4 py-3">
          <div className="font-medium text-foreground truncate max-w-[300px]">{q.title}</div>
          <div className="text-xs text-muted-foreground">知识点：{q.knowledge_point || "—"}</div>
        </TableCell>
        <TableCell className="px-3 py-3 text-muted-foreground">
          <Badge variant="secondary">{typeText(q.type)}</Badge>
        </TableCell>
        <TableCell className="px-3 py-3 text-amber-500">{"★".repeat(Math.max(0, Math.min(5, q.difficulty))) || "—"}</TableCell>
        <TableCell className="px-3 py-3 text-muted-foreground">
          <Badge variant="outline">{q.language}</Badge>
        </TableCell>
        <TableCell className="px-3 py-3 text-muted-foreground text-sm truncate max-w-[120px]">{q.knowledge_point || "—"}</TableCell>
        <TableCell className="px-3 py-3 text-muted-foreground text-sm">{q.teacherName}</TableCell>
        <TableCell className="px-3 py-3 text-muted-foreground text-sm">{fmtDate(q.createdAt)}</TableCell>
        <TableCell className="px-3 py-3 text-right">
          <Badge className={q.overallAccuracy >= 60 ? "bg-green-50 text-green-700" : q.overallAccuracy > 0 ? "bg-amber-50 text-amber-700" : "bg-gray-100 text-gray-400"}>
            {q.submitCount ? `${q.overallAccuracy}%` : "未做"}
          </Badge>
        </TableCell>
        <TableCell className="px-4 py-3 text-right space-x-1">
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-foreground hover:bg-muted rounded-full" aria-label="更多操作">⋮</Button>
            </PopoverTrigger>
            <PopoverContent side="bottom" align="end" className="w-48">
              <div className="space-y-1 p-1">
                <button className="w-full text-left px-3 py-2 text-sm rounded-md hover:bg-muted flex items-center gap-2" onClick={() => setConfirmDelete(true)}>
                  <span className="text-destructive">🗑️</span> 删除
                </button>
              </div>
            </PopoverContent>
          </Popover>
        </TableCell>
      </TableRow>
      {/* 班级作答详情行 - 默认折叠，可通过点击展开，这里简化为始终显示在下一行，或者后续做成可展开 */}
      {q.classes.length > 0 && (
        <TableRow className="bg-muted/20 border-b border-border/50">
          <TableCell colSpan={10} className="px-4 py-2">
            <div className="flex flex-wrap gap-2">
              {q.classes.map((c) => (
                <Card key={c.classId} className="rounded-xl border-border p-2 text-xs">
                  <div className="font-semibold text-foreground">{c.className}</div>
                  <div className="text-muted-foreground">
                    完成率 <b>{c.coverage}%</b>（{c.attempted}/{c.studentCount} 人） · 正确率{" "}
                    <b className="text-green-600">{c.accuracy}%</b>
                  </div>
                </Card>
              ))}
            </div>
          </TableCell>
        </TableRow>
      )}

      {/* 删除确认 Dialog */}
      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent className="rounded-2xl max-w-md">
          <DialogHeader>
            <DialogTitle>确认删除题目</DialogTitle>
            <DialogDescription>题目「{q.title}」将被永久删除，关联的作答记录也将一并清除，不可恢复。</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDelete(false)}>取消</Button>
            <Button variant="destructive" onClick={doDelete} disabled={deleting}>{deleting ? "删除中…" : "确认删除"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}