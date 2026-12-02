import { NextResponse } from "next/server";

/** 编程书籍推荐 + 注意力提升建议（静态策展内容，定期更新） */
export async function GET() {
  return NextResponse.json({
    ok: true,
    books: [
      { level: "入门（1-3年级）", items: [
        { title: "Scratch少儿编程趣味入门", author: "MIT Media Lab", desc: "拖拽积木学编程逻辑，适合零基础" },
        { title: "Hello Ruby：儿童编程启蒙", author: "Linda Liukas", desc: "故事+手工学计算思维" },
        { title: "Python编程：从入门到实践（少儿版）", author: "Eric Matthes", desc: "Python基础+小项目实战" },
      ]},
      { level: "基础（4-6年级）", items: [
        { title: "C++ Primer Plus（第6版）", author: "Stephen Prata", desc: "C++系统学习，竞赛前置" },
        { title: "啊哈C语言！逻辑思维与编程", author: "啊哈磊", desc: "中文入门经典，趣味讲解" },
        { title: "信息学奥赛一本通（初赛篇）", author: "董永建", desc: "NOIP/CSP-J入门标准教材" },
      ]},
      { level: "进阶（竞赛预备）", items: [
        { title: "算法竞赛入门经典（第二版）", author: "刘汝佳", desc: "CSP-J/S必备，紫书" },
        { title: "信息学奥赛一本通（提高篇）", author: "董永建", desc: "提高组算法与数据结构" },
        { title: "挑战程序设计竞赛", author: "秋叶拓哉", desc: "经典算法题集，适合冲奖" },
      ]},
      { level: "拓展阅读", items: [
        { title: "编程小白的第一本Python入门书", author: "侯惠杰", desc: "项目驱动，趣味性强" },
        { title: "给孩子的计算机科学", author: "Carrie Anne Philbin", desc: "了解计算机原理与历史" },
        { title: "数学建模与数学竞赛", author: "陈志强", desc: "编程+数学交叉拓展" },
      ]},
    ],
    attention: [
      { title: "番茄工作法", desc: "学习25分钟→休息5分钟，完成4个番茄后长休息15分钟。用计时器辅助，让大脑有节奏地工作。", icon: "timer" },
      { title: "分解小目标", desc: "把一道编程题分解成「读题→画流程→写代码→测试」四步，每完成一步打勾，成就感驱动专注。", icon: "list" },
      { title: "减少干扰源", desc: "做题时手机放另一个房间，桌面只留纸笔和电脑。关闭不相关的浏览器标签页。", icon: "shield" },
      { title: "身体动起来", desc: "每学45分钟站起来活动3分钟：拉伸、喝水、远眺窗外。运动能刷新注意力和记忆力。", icon: "activity" },
      { title: "睡眠是最好的老师", desc: "每天保证9-10小时睡眠。睡眠中大脑会整理白天学到的知识，睡眠不足会直接影响编程调试能力。", icon: "moon" },
      { title: "错题复盘法", desc: "做错的题不要急着看答案，先自己想5分钟。实在想不出再看解析，然后用自己的话复述一遍思路。", icon: "refresh" },
    ],
    competitions: [
      { name: "CSP-J/S（非专业级软件能力认证）", time: "每年9-10月", desc: "信息学奥赛入门和提高组，适合4年级以上", level: "基础-进阶" },
      { name: "NOIP（全国青少年信息学奥林匹克联赛）", time: "每年11月", desc: "省赛选拔，需CSP-S成绩达标", level: "进阶" },
      { name: "蓝桥杯青少年组", time: "每年4-5月", desc: "创意编程+算法，门槛较低适合入门", level: "入门-基础" },
      { name: "全国青少年电子信息智能创新大赛", time: "每年6-8月", desc: "教育部白名单赛事，含编程赛道", level: "入门-提高" },
      { name: "NOC（全国中小学信息技术创新与实践大赛）", time: "每年5-7月", desc: "教育部白名单，编程赛道丰富", level: "入门-提高" },
    ],
  });
}
