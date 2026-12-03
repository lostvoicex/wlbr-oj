"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BrandLogo, BRAND_NAME } from "@/components/brand";
import { api } from "@/lib/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";

export default function AdminSettingsPage() {
  const router = useRouter();
  const [authed, setAuthed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // 系统设置
  const [settings, setSettings] = useState<{
    siteName: string;
    allowRegister: boolean;
    maintenanceMode: boolean;
    defaultLanguage: string;
    maxFileSize: number;
  }>({
    siteName: "瓦力贝尔成长智学平台",
    allowRegister: false,
    maintenanceMode: false,
    defaultLanguage: "zh-CN",
    maxFileSize: 10,
  });

  // 管理员账号设置
  const [currPwd, setCurrPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");
  const [pwdMsg, setPwdMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [currUser, setCurrUser] = useState("");
  const [newUser, setNewUser] = useState("");
  const [userMsg, setUserMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    if (!localStorage.getItem("oj_admin")) {
      router.replace("/admin/login");
    } else {
      setAuthed(true);
    }
  }, [router]);

  const adminReq = (url: string, opts: RequestInit = {}) => {
    const t = localStorage.getItem("oj_admin") || "";
    return api<any>(url, { ...opts, headers: { "x-admin-token": t, "Content-Type": "application/json", ...(opts.headers || {}) } });
  };

  const loadSettings = useCallback(async () => {
    try {
      const d = await adminReq("/api/admin/settings");
      if (d.ok) setSettings(d.settings || settings);
      else if (d.error === "未授权") router.push("/admin/login");
      else setError(d.error || "加载设置失败");
    } catch (e: any) {
      setError(e?.message || "加载失败");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  async function saveSettings() {
    try {
      const d = await adminReq("/api/admin/settings", { method: "PUT", body: JSON.stringify(settings) });
      if (d.ok) window.alert("系统设置已保存");
      else window.alert(d.error || "保存失败");
    } catch (e: any) {
      window.alert(e?.message || "保存失败");
    }
  }

  async function changePassword() {
    if (!currPwd || !newPwd || !confirmPwd) {
      setPwdMsg({ type: "err", text: "请填写完整" });
      return;
    }
    if (newPwd.length < 6) {
      setPwdMsg({ type: "err", text: "新密码至少 6 位" });
      return;
    }
    if (newPwd !== confirmPwd) {
      setPwdMsg({ type: "err", text: "两次输入的新密码不一致" });
      return;
    }
    setPwdMsg(null);
    try {
      const d = await adminReq("/api/admin/password", {
        method: "POST",
        body: JSON.stringify({ currentPassword: currPwd, newPassword: newPwd }),
      });
      if (d.ok) {
        setPwdMsg({ type: "ok", text: "密码已修改，请重新登录" });
        setCurrPwd(""); setNewPwd(""); setConfirmPwd("");
      } else {
        setPwdMsg({ type: "err", text: d.error || "修改失败" });
      }
    } catch (e: any) {
      setPwdMsg({ type: "err", text: e?.message || "修改失败" });
    }
  }

  async function changeUsername() {
    if (!currUser || !newUser) {
      setUserMsg({ type: "err", text: "请填写完整" });
      return;
    }
    setUserMsg(null);
    try {
      const d = await adminReq("/api/admin/username", {
        method: "POST",
        body: JSON.stringify({ currentUsername: currUser, newUsername: newUser }),
      });
      if (d.ok) {
        setUserMsg({ type: "ok", text: "用户名已修改，请重新登录" });
        setCurrUser(""); setNewUser("");
      } else {
        setUserMsg({ type: "err", text: d.error || "修改失败" });
      }
    } catch (e: any) {
      setUserMsg({ type: "err", text: e?.message || "修改失败" });
    }
  }

  if (!authed) return null;
  if (loading) return <div className="py-20 text-center text-muted-foreground">设置加载中…</div>;
  if (error) return (
    <div className="py-20 text-center">
      <div className="text-muted-foreground mb-3">🌧️ 网络开小差啦</div>
      <Button onClick={loadSettings} className="bg-primary text-primary-foreground hover:bg-primary/90 rounded-full px-6 py-2 font-bold">点我重试</Button>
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
            <Tabs defaultValue="system" className="hidden sm:flex">
              <TabsList className="gap-1 bg-muted p-1 rounded-xl">
                <TabsTrigger value="system">系统设置</TabsTrigger>
                <TabsTrigger value="account">账号安全</TabsTrigger>
                <TabsTrigger value="overview">全局看板</TabsTrigger>
                <TabsTrigger value="teachers">教师账号</TabsTrigger>
                <TabsTrigger value="questions">题目审核</TabsTrigger>
              </TabsList>
            </Tabs>
            <Button variant="ghost" size="sm" onClick={() => { localStorage.removeItem("oj_admin"); router.push("/admin/login"); }} className="text-muted-foreground hover:text-foreground">退出</Button>
          </div>
        </div>
      </header>
      <main className="max-w-7xl mx-auto px-4 py-6">
        <div className="mb-6">
          <h1 className="text-xl font-extrabold text-foreground">系统设置</h1>
          <p className="text-sm text-muted-foreground mt-1">管理平台全局配置、账号安全与维护选项</p>
        </div>

        <Tabs defaultValue="system" className="space-y-6">
          <TabsList className="flex gap-1 bg-muted p-1 rounded-xl">
            <TabsTrigger value="system">系统设置</TabsTrigger>
            <TabsTrigger value="account">账号安全</TabsTrigger>
            <TabsTrigger value="advanced">高级维护</TabsTrigger>
          </TabsList>

          {/* ---------- 系统设置 ---------- */}
          <TabsContent value="system">
            <Card className="rounded-2xl border-border">
              <CardHeader>
                <CardTitle className="text-lg font-bold text-foreground">基本配置</CardTitle>
                <CardDescription>平台名称、注册策略、默认语言等基础设置</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="space-y-2">
                  <Label htmlFor="site-name">平台名称</Label>
                  <Input
                    id="site-name"
                    value={settings.siteName}
                    onChange={(e) => setSettings((s) => ({ ...s, siteName: e.target.value }))}
                    placeholder="平台名称"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="default-lang">默认语言</Label>
                  <Select value={settings.defaultLanguage} onValueChange={(v) => setSettings((s) => ({ ...s, defaultLanguage: v }))}>
                    <SelectTrigger id="default-lang"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="zh-CN">中文（简体）</SelectItem>
                      <SelectItem value="en-US">English</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="max-file-size">上传文件最大尺寸 (MB)</Label>
                  <Input
                    id="max-file-size"
                    type="number"
                    min="1"
                    max="100"
                    value={settings.maxFileSize}
                    onChange={(e) => setSettings((s) => ({ ...s, maxFileSize: Number(e.target.value) }))}
                  />
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-2xl border-border">
              <CardHeader>
                <CardTitle className="text-lg font-bold text-foreground">功能开关</CardTitle>
                <CardDescription>控制平台核心功能的可用性</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-foreground">允许教师自主注册</p>
                    <p className="text-sm text-muted-foreground">开启后教师可自行注册账号，无需管理员创建</p>
                  </div>
                  <Switch
                    checked={settings.allowRegister}
                    onCheckedChange={(v) => setSettings((s) => ({ ...s, allowRegister: v }))}
                  />
                </div>
                <Separator />
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-foreground">维护模式</p>
                    <p className="text-sm text-muted-foreground">开启后仅管理员可访问，其他用户将看到维护提示页面</p>
                  </div>
                  <Switch
                    checked={settings.maintenanceMode}
                    onCheckedChange={(v) => setSettings((s) => ({ ...s, maintenanceMode: v }))}
                  />
                </div>
              </CardContent>
            </Card>

            <div className="flex justify-end">
              <Button onClick={saveSettings} className="bg-primary text-primary-foreground hover:bg-primary/90 rounded-full px-6 py-2 font-bold">保存系统设置</Button>
            </div>
          </TabsContent>

          {/* ---------- 账号安全 ---------- */}
          <TabsContent value="account">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card className="rounded-2xl border-border">
                <CardHeader>
                  <CardTitle className="text-lg font-bold text-foreground">修改管理员密码</CardTitle>
                  <CardDescription>建议定期更换密码，保障账号安全</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="curr-pwd">当前密码</Label>
                    <Input id="curr-pwd" type="password" value={currPwd} onChange={(e) => setCurrPwd(e.target.value)} placeholder="当前密码" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="new-pwd">新密码</Label>
                    <Input id="new-pwd" type="password" value={newPwd} onChange={(e) => setNewPwd(e.target.value)} placeholder="新密码（至少 6 位）" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="confirm-pwd">确认新密码</Label>
                    <Input id="confirm-pwd" type="password" value={confirmPwd} onChange={(e) => setConfirmPwd(e.target.value)} placeholder="再次输入新密码" />
                  </div>
                  {pwdMsg && (
                    <p className={`text-sm ${pwdMsg.type === "ok" ? "text-green-600" : "text-red-600"}`}>
                      {pwdMsg.text}
                    </p>
                  )}
                  <Button onClick={changePassword} className="w-full bg-primary text-primary-foreground hover:bg-primary/90 rounded-full py-2 font-bold">修改密码</Button>
                </CardContent>
              </Card>

              <Card className="rounded-2xl border-border">
                <CardHeader>
                  <CardTitle className="text-lg font-bold text-foreground">修改管理员用户名</CardTitle>
                  <CardDescription>用户名作为登录凭证，修改后需重新登录</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="curr-user">当前用户名</Label>
                    <Input id="curr-user" value={currUser} onChange={(e) => setCurrUser(e.target.value)} placeholder="当前用户名" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="new-user">新用户名</Label>
                    <Input id="new-user" value={newUser} onChange={(e) => setNewUser(e.target.value)} placeholder="新用户名（3-20 位字母数字）" />
                  </div>
                  {userMsg && (
                    <p className={`text-sm ${userMsg.type === "ok" ? "text-green-600" : "text-red-600"}`}>
                      {userMsg.text}
                    </p>
                  )}
                  <Button onClick={changeUsername} className="w-full bg-primary text-primary-foreground hover:bg-primary/90 rounded-full py-2 font-bold">修改用户名</Button>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* ---------- 高级维护 ---------- */}
          <TabsContent value="advanced">
            <Card className="rounded-2xl border-border border-red-200">
              <CardHeader>
                <CardTitle className="text-lg font-bold text-foreground text-red-600">危险操作区</CardTitle>
                <CardDescription className="text-red-500">以下操作不可逆，请极其谨慎操作</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="space-y-3 p-4 bg-red-50 rounded-xl border border-red-100">
                  <div className="font-semibold text-red-700">清空所有作答记录</div>
                  <p className="text-sm text-red-600">将删除所有 submissions 表记录，学生成绩、正确率、进度全部归零，不可恢复。</p>
                  <Button variant="destructive" onClick={() => { if (window.confirm("确定要清空所有作答记录吗？此操作不可恢复！")) window.alert("功能待实现，需后端配合") }} className="w-full sm:w-auto">清空作答记录</Button>
                </div>
                <div className="space-y-3 p-4 bg-red-50 rounded-xl border border-red-100">
                  <div className="font-semibold text-red-700">清空所有任务布置记录</div>
                  <p className="text-sm text-red-600">将删除所有 assignments、assignment_items、assignment_progress 记录，不可恢复。</p>
                  <Button variant="destructive" onClick={() => { if (window.confirm("确定要清空所有任务记录吗？此操作不可恢复！")) window.alert("功能待实现，需后端配合") }} className="w-full sm:w-auto">清空任务记录</Button>
                </div>
                <div className="space-y-3 p-4 bg-red-50 rounded-xl border border-red-100">
                  <div className="font-semibold text-red-700">重置数据库（保留管理员与教师账号）</div>
                  <p className="text-sm text-red-600">将删除所有班级、学生、题目、作答、任务数据，仅保留管理员和教师账号，不可恢复。</p>
                  <Button variant="destructive" onClick={() => { if (window.confirm("确定要重置数据库吗？此操作不可恢复！")) window.alert("功能待实现，需后端配合") }} className="w-full sm:w-auto">重置数据库</Button>
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-2xl border-border">
              <CardHeader>
                <CardTitle className="text-lg font-bold text-foreground">系统信息</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="grid grid-cols-2 gap-2 text-muted-foreground">
                  <span>Node.js 版本</span>
                  <span className="text-foreground font-mono">{process.version}</span>
                  <span>运行环境</span>
                  <span className="text-foreground font-mono">Next.js {process.env.NEXT_VERSION || "14"}</span>
                  <span>数据库</span>
                  <span className="text-foreground font-mono">PostgreSQL</span>
                  <span>部署模式</span>
                  <span className="text-foreground font-mono">{process.env.NODE_ENV || "development"}</span>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        <footer className="border-t border-border/50 mt-12">
          <div className="max-w-7xl mx-auto px-4 py-6 text-center text-sm text-muted-foreground">
            © 2024 {BRAND_NAME} · 管理员系统设置
          </div>
        </footer>
      </main>
    </div>
  );
}