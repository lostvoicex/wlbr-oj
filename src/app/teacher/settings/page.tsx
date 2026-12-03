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
import { Separator } from "@/components/ui/separator";
import { User, Lock, Bell, Palette, Save, AlertCircle, CheckCircle } from "lucide-react";
import { toast } from "sonner";

interface TeacherProfile {
  id: number;
  username: string;
  name: string;
  email: string;
  avatar: string | null;
  notifications: {
    email: boolean;
    push: boolean;
    assignmentReminder: boolean;
    weeklyReport: boolean;
  };
  theme: "light" | "dark" | "system";
}

export default function TeacherSettingsPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<TeacherProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<"profile" | "security" | "notifications" | "appearance">("profile");

  // 表单状态
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
    notifications: {
      email: true,
      push: true,
      assignmentReminder: true,
      weeklyReport: true,
    },
    theme: "system" as "light" | "dark" | "system",
  });

  useEffect(() => {
    fetchProfile();
  }, []);

  async function fetchProfile() {
    try {
      const res = await fetch("/api/teacher/profile", { credentials: "include" });
      const data = await res.json();
      if (data.ok) {
        setProfile(data.teacher);
        setFormData({
          name: data.teacher.name,
          email: data.teacher.email || "",
          currentPassword: "",
          newPassword: "",
          confirmPassword: "",
          notifications: data.teacher.notifications || formData.notifications,
          theme: data.teacher.theme || "system",
        });
      } else if (res.status === 401) {
        router.push("/teacher/login");
      } else {
        toast.error(data.error || "加载个人信息失败");
      }
    } catch {
      toast.error("网络错误");
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveProfile() {
    if (!formData.name.trim()) {
      toast.error("姓名不能为空");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/teacher/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ name: formData.name.trim(), email: formData.email.trim() }),
      });
      const data = await res.json();
      if (data.ok) {
        toast.success("个人信息已保存");
        setProfile({ ...profile!, name: formData.name.trim(), email: formData.email.trim() });
      } else {
        toast.error(data.error || "保存失败");
      }
    } catch {
      toast.error("网络错误");
    } finally {
      setSaving(false);
    }
  }

  async function handleChangePassword() {
    if (!formData.currentPassword) { toast.error("请输入当前密码"); return; }
    if (!formData.newPassword) { toast.error("请输入新密码"); return; }
    if (formData.newPassword.length < 8) { toast.error("新密码至少 8 位"); return; }
    if (formData.newPassword !== formData.confirmPassword) { toast.error("两次输入的新密码不一致"); return; }

    setSaving(true);
    try {
      const res = await fetch("/api/teacher/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          currentPassword: formData.currentPassword,
          newPassword: formData.newPassword,
        }),
      });
      const data = await res.json();
      if (data.ok) {
        toast.success("密码已修改，请重新登录");
        setFormData({ ...formData, currentPassword: "", newPassword: "", confirmPassword: "" });
        setTimeout(() => router.push("/teacher/login"), 1500);
      } else {
        toast.error(data.error || "修改失败");
      }
    } catch {
      toast.error("网络错误");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveNotifications() {
    setSaving(true);
    try {
      const res = await fetch("/api/teacher/notifications", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(formData.notifications),
      });
      const data = await res.json();
      if (data.ok) {
        toast.success("通知设置已保存");
      } else {
        toast.error(data.error || "保存失败");
      }
    } catch {
      toast.error("网络错误");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveTheme() {
    setSaving(true);
    try {
      const res = await fetch("/api/teacher/theme", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ theme: formData.theme }),
      });
      const data = await res.json();
      if (data.ok) {
        toast.success("主题设置已保存");
        // 应用主题
        document.documentElement.classList.remove("light", "dark");
        if (formData.theme !== "system") {
          document.documentElement.classList.add(formData.theme);
        } else if (window.matchMedia("(prefers-color-scheme: dark)").matches) {
          document.documentElement.classList.add("dark");
        }
      } else {
        toast.error(data.error || "保存失败");
      }
    } catch {
      toast.error("网络错误");
    } finally {
      setSaving(false);
    }
  }

  const tabs = [
    { id: "profile", label: "个人信息", icon: User },
    { id: "security", label: "账号安全", icon: Lock },
    { id: "notifications", label: "通知设置", icon: Bell },
    { id: "appearance", label: "界面外观", icon: Palette },
  ] as const;

  if (loading) {
    return (
      <div className="min-h-screen bg-background font-sans flex items-center justify-center">
        <div className="text-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent mx-auto mb-3" />
          <p className="text-muted-foreground">加载设置…</p>
        </div>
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
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher/analytics")}>学情分析</Button>
            <Button variant="ghost" size="sm" onClick={() => router.push("/teacher/students")}>学生档案</Button>
            <Button variant="default" size="sm" className="bg-primary text-primary-foreground whitespace-nowrap">设置</Button>
            <Button variant="outline" size="sm" onClick={() => router.push("/teacher/login")}>退出登录</Button>
          </nav>
        </div>
      </header>

      {/* 页面主体 */}
      <main className="mx-auto max-w-3xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Palette className="h-6 w-6 text-primary" /> 设置中心
          </h1>
          <p className="text-muted-foreground mt-1">管理个人资料、账号安全、通知偏好与界面外观</p>
        </div>

        {/* 侧边栏 Tab 导航 */}
        <div className="flex flex-col lg:flex-row gap-6">
          <nav className="lg:w-56 flex-shrink-0">
            <div className="rounded-2xl border border-border/50 bg-background p-2">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                      isActive
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                    }`}
                  >
                    <Icon className="h-4 w-4 flex-shrink-0" />
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </nav>

          {/* Tab 内容 */}
          <div className="flex-1 min-w-0">
            {/* 个人信息 */}
            {activeTab === "profile" && (
              <Card className="rounded-2xl border-border/50">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <User className="h-5 w-5" /> 个人信息
                  </CardTitle>
                  <CardDescription>修改显示名称、联系邮箱，用于系统通知与找回密码</CardDescription>
                </CardHeader>
                <CardContent className="space-y-5">
                  <div className="space-y-2">
                    <Label htmlFor="teacher-name" className="text-sm font-medium">显示名称 *</Label>
                    <Input
                      id="teacher-name"
                      placeholder="您的真实姓名或昵称"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="teacher-email" className="text-sm font-medium">联系邮箱</Label>
                    <Input
                      id="teacher-email"
                      type="email"
                      placeholder="example@school.edu.cn"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    />
                    <p className="text-xs text-muted-foreground">用于接收系统通知、周报、找回密码等</p>
                  </div>
                  <div className="flex items-center gap-3 pt-4 border-t border-border/50">
                    <Button onClick={handleSaveProfile} disabled={saving} className="gap-1">
                      {saving ? <span>保存中…</span> : <> <Save className="h-3.5 w-3.5" /> 保存个人信息</>}
                    </Button>
                    {profile && (
                      <span className="text-sm text-muted-foreground">
                        用户名：<code className="bg-muted px-1.5 py-0.5 rounded font-mono">{profile.username}</code>
                        {profile.id && <span className="ml-3">教师 ID：<code className="bg-muted px-1.5 py-0.5 rounded font-mono">#{profile.id}</code></span>}
                      </span>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* 账号安全 */}
            {activeTab === "security" && (
              <Card className="rounded-2xl border-border/50">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Lock className="h-5 w-5" /> 账号安全
                  </CardTitle>
                  <CardDescription>修改登录密码，建议使用 8 位以上强密码，定期更换</CardDescription>
                </CardHeader>
                <CardContent className="space-y-5">
                  <div className="space-y-2">
                    <Label htmlFor="current-password" className="text-sm font-medium">当前密码 *</Label>
                    <Input
                      id="current-password"
                      type="password"
                      placeholder="输入当前登录密码"
                      value={formData.currentPassword}
                      onChange={(e) => setFormData({ ...formData, currentPassword: e.target.value })}
                      autoComplete="current-password"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="new-password" className="text-sm font-medium">新密码 *</Label>
                    <Input
                      id="new-password"
                      type="password"
                      placeholder="至少 8 位，建议包含大小写、数字、符号"
                      value={formData.newPassword}
                      onChange={(e) => setFormData({ ...formData, newPassword: e.target.value })}
                      autoComplete="new-password"
                      minLength={8}
                    />
                    <p className="text-xs text-muted-foreground">密码强度：{formData.newPassword.length >= 8 ? "✓ 达到最小长度" : "✗ 至少 8 位"}</p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="confirm-password" className="text-sm font-medium">确认新密码 *</Label>
                    <Input
                      id="confirm-password"
                      type="password"
                      placeholder="再次输入新密码"
                      value={formData.confirmPassword}
                      onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                      autoComplete="new-password"
                    />
                    {formData.confirmPassword && formData.newPassword !== formData.confirmPassword && (
                      <p className="text-xs text-destructive flex items-center gap-1">
                        <AlertCircle className="h-3 w-3" /> 两次输入不一致
                      </p>
                    )}
                    {formData.confirmPassword && formData.newPassword === formData.confirmPassword && formData.newPassword.length >= 8 && (
                      <p className="text-xs text-green-600 flex items-center gap-1">
                        <CheckCircle className="h-3 w-3" /> 密码匹配
                      </p>
                    )}
                  </div>
                  <div className="pt-4 border-t border-border/50">
                    <Button onClick={handleChangePassword} disabled={saving} className="gap-1 bg-destructive hover:bg-destructive/90">
                      {saving ? <span>修改中…</span> : <> <Lock className="h-3.5 w-3.5" /> 修改密码</>}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* 通知设置 */}
            {activeTab === "notifications" && (
              <Card className="rounded-2xl border-border/50">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Bell className="h-5 w-5" /> 通知设置
                  </CardTitle>
                  <CardDescription>选择您希望接收的通知类型与渠道</CardDescription>
                </CardHeader>
                <CardContent className="space-y-5">
                  <div className="space-y-4">
                    {[
                      { key: "email", label: "邮件通知", desc: "重要通知发送到绑定邮箱" },
                      { key: "push", label: "推送通知", desc: "浏览器/客户端实时推送" },
                      { key: "assignmentReminder", label: "作业提醒", desc: "发布/截止前提醒学生作业" },
                      { key: "weeklyReport", label: "周报推送", desc: "每周一发送班级学情周报" },
                    ].map(({ key, label, desc }) => (
                      <label key={key} className="flex items-center justify-between p-3 rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors cursor-pointer">
                        <div className="flex-1">
                          <p className="font-medium">{label}</p>
                          <p className="text-xs text-muted-foreground">{desc}</p>
                        </div>
                        <input
                          type="checkbox"
                          checked={formData.notifications[key as keyof typeof formData.notifications]}
                          onChange={(e) => setFormData({
                            ...formData,
                            notifications: { ...formData.notifications, [key]: e.target.checked },
                          })}
                          className="h-5 w-5 rounded border-border text-primary focus:ring-primary"
                        />
                      </label>
                    ))}
                  </div>
                  <div className="pt-4 border-t border-border/50">
                    <Button onClick={handleSaveNotifications} disabled={saving} className="gap-1">
                      {saving ? <span>保存中…</span> : <> <Save className="h-3.5 w-3.5" /> 保存通知设置</>}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* 界面外观 */}
            {activeTab === "appearance" && (
              <Card className="rounded-2xl border-border/50">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Palette className="h-5 w-5" /> 界面外观
                  </CardTitle>
                  <CardDescription>选择主题模式，支持跟随系统自动切换</CardDescription>
                </CardHeader>
                <CardContent className="space-y-5">
                  <div className="space-y-3">
                    <Label className="text-sm font-medium">主题模式</Label>
                    <div className="grid gap-3 sm:grid-cols-3">
                      {[
                        { value: "light", label: "浅色模式", desc: "始终使用浅色背景", icon: "☀️" },
                        { value: "dark", label: "深色模式", desc: "始终使用深色背景", icon: "🌙" },
                        { value: "system", label: "跟随系统", desc: "根据系统设置自动切换", icon: "💻" },
                      ].map(({ value, label, desc, icon }) => (
                        <label
                          key={value}
                          className={`relative cursor-pointer p-4 rounded-xl border-2 transition-all ${
                            formData.theme === value
                              ? "border-primary bg-primary/5"
                              : "border-border/50 hover:border-primary/30"
                          }`}
                        >
                          <input
                            type="radio"
                            name="theme"
                            value={value}
                            checked={formData.theme === value}
                            onChange={(e) => setFormData({ ...formData, theme: e.target.value as "light" | "dark" | "system" })}
                            className="sr-only"
                          />
                          <div className="flex items-center gap-3">
                            <span className="text-2xl">{icon}</span>
                            <div>
                              <p className="font-medium">{label}</p>
                              <p className="text-xs text-muted-foreground">{desc}</p>
                            </div>
                          </div>
                          {formData.theme === value && (
                            <div className="absolute top-2 right-2 text-primary">
                              <CheckCircle className="h-5 w-5" />
                            </div>
                          )}
                        </label>
                      ))}
                    </div>
                  </div>
                  <div className="pt-4 border-t border-border/50">
                    <Button onClick={handleSaveTheme} disabled={saving} className="gap-1">
                      {saving ? <span>保存中…</span> : <> <Save className="h-3.5 w-3.5" /> 保存主题设置</>}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* 危险区域 */}
            <Card className="rounded-2xl border-destructive/20 bg-destructive/5 mt-6">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2 text-destructive">
                  <AlertCircle className="h-5 w-5" /> 危险操作
                </CardTitle>
                <CardDescription>以下操作不可恢复，请谨慎操作</CardDescription>
              </CardHeader>
              <CardContent>
                <Button
                  variant="destructive"
                  onClick={() => {
                    if (confirm("确定要退出登录吗？")) {
                      router.push("/teacher/login");
                    }
                  }}
                  className="gap-1"
                >
                  退出登录
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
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