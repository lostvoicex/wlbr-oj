// 项目教程数据 - 面向少儿的编程项目实战
export interface ProjectStep {
  title: string;
  desc: string;
  code?: string;
  tip?: string;
}

export interface Project {
  id: string;
  title: string;
  language: "scratch" | "python" | "cpp";
  difficulty: 1 | 2 | 3;
  icon: string;
  summary: string;
  steps: ProjectStep[];
  challenge?: string;
}

export const PROJECTS: Project[] = [
  {
    id: "guess-number",
    title: "猜数字游戏",
    language: "python",
    difficulty: 1,
    icon: "🎯",
    summary: "电脑随机生成一个数字，你来猜！太大了告诉你小一点，太小了告诉你大一点，看看几次能猜中。",
    steps: [
      {
        title: "第一步：让电脑想一个数字",
        desc: "使用 random 模块生成一个 1 到 100 之间的随机数字。",
        code: "import random\nanswer = random.randint(1, 100)\nprint('我想好了一个 1 到 100 之间的数字，你来猜猜看！')",
      },
      {
        title: "第二步：让玩家输入猜测",
        desc: "用 input() 让玩家输入数字，并用 int() 把文字转成数字。",
        code: "guess = int(input('请输入你猜的数字：'))",
      },
      {
        title: "第三步：判断猜大了还是小了",
        desc: "用 if-elif-else 判断玩家的猜测和答案的大小关系。",
        code: "if guess > answer:\n    print('太大了，小一点！')\nelif guess < answer:\n    print('太小了，大一点！')\nelse:\n    print('太棒了，你猜对了！')",
        tip: "elif 就是 else if 的缩写，意思是「否则如果」。",
      },
      {
        title: "第四步：让玩家反复猜",
        desc: "用 while 循环让玩家一直猜，直到猜对为止。",
        code: "import random\nanswer = random.randint(1, 100)\nprint('我想好了一个 1 到 100 之间的数字，你来猜猜看！')\ncount = 0\nwhile True:\n    guess = int(input('请输入你猜的数字：'))\n    count += 1\n    if guess > answer:\n        print('太大了，小一点！')\n    elif guess < answer:\n        print('太小了，大一点！')\n    else:\n        print(f'太棒了，你用了 {count} 次猜对了！')\n        break",
        tip: "break 可以跳出循环，count 用来记录猜了几次。",
      },
    ],
    challenge: "试试给游戏加一个限制：最多只能猜 7 次，超过就告诉玩家答案。",
  },
  {
    id: "rock-paper-scissors",
    title: "石头剪刀布",
    language: "python",
    difficulty: 1,
    icon: "✊",
    summary: "和电脑玩石头剪刀布！学会用列表存储选项，用随机选择模拟电脑出拳。",
    steps: [
      {
        title: "第一步：准备选项",
        desc: "把石头、剪刀、布放在一个列表里，方便随机选择。",
        code: "import random\nchoices = ['石头', '剪刀', '布']",
      },
      {
        title: "第二步：电脑随机出拳",
        desc: "用 random.choice() 从列表中随机选一个。",
        code: "computer = random.choice(choices)\nprint(f'电脑出了：{computer}')",
      },
      {
        title: "第三步：玩家出拳",
        desc: "让玩家输入选择。",
        code: "player = input('请输入 石头/剪刀/布：')",
      },
      {
        title: "第四步：判断输赢",
        desc: "用 if 判断平局，再判断玩家赢的情况，其余就是电脑赢。",
        code: "import random\nchoices = ['石头', '剪刀', '布']\ncomputer = random.choice(choices)\nplayer = input('请输入 石头/剪刀/布：')\nprint(f'电脑出了：{computer}')\nif player == computer:\n    print('平局！')\nelif (player == '石头' and computer == '剪刀') or \\\n     (player == '剪刀' and computer == '布') or \\\n     (player == '布' and computer == '石头'):\n    print('你赢了！')\nelse:\n    print('电脑赢了！')",
        tip: "三个条件用 or 连接，表示只要满足其中一个就赢了。",
      },
    ],
    challenge: "试试让游戏循环进行，先赢 3 局的人获得最终胜利！",
  },
  {
    id: "calculator",
    title: "简易计算器",
    language: "python",
    difficulty: 2,
    icon: "🧮",
    summary: "做一个能做加减乘除的计算器，学会函数的定义和调用。",
    steps: [
      {
        title: "第一步：定义四则运算函数",
        desc: "把每种运算封装成函数，方便调用。",
        code: "def add(a, b): return a + b\ndef sub(a, b): return a - b\ndef mul(a, b): return a * b\ndef div(a, b): return a / b if b != 0 else '除数不能为0'",
      },
      {
        title: "第二步：显示菜单",
        desc: "让用户选择要做什么运算。",
        code: "print('===== 简易计算器 =====')\nprint('1. 加法  2. 减法  3. 乘法  4. 除法')\nchoice = input('请选择运算（1-4）：')",
      },
      {
        title: "第三步：输入数字并计算",
        desc: "根据用户选择调用对应函数。",
        code: "a = float(input('请输入第一个数：'))\nb = float(input('请输入第二个数：'))\nif choice == '1':\n    print(f'{a} + {b} = {add(a, b)}')\nelif choice == '2':\n    print(f'{a} - {b} = {sub(a, b)}')\nelif choice == '3':\n    print(f'{a} * {b} = {mul(a, b)}')\nelif choice == '4':\n    print(f'{a} / {b} = {div(a, b)}')\nelse:\n    print('选择无效')",
        tip: "float() 可以把文字转成小数。",
      },
      {
        title: "第四步：循环使用",
        desc: "用 while 让计算器可以反复使用。",
        code: "while True:\n    print('\\\\n===== 简易计算器 =====')\n    print('1.加  2.减  3.乘  4.除  5.退出')\n    choice = input('请选择：')\n    if choice == '5':\n        print('再见！')\n        break\n    a = float(input('第一个数：'))\n    b = float(input('第二个数：'))\n    if choice == '1': print(f'结果：{add(a, b)}')\n    elif choice == '2': print(f'结果：{sub(a, b)}')\n    elif choice == '3': print(f'结果：{mul(a, b)}')\n    elif choice == '4': print(f'结果：{div(a, b)}')",
      },
    ],
    challenge: "试试加上「幂运算」和「取余」两个功能，让计算器更强大！",
  },
  {
    id: "star-pattern",
    title: "打印星星图案",
    language: "cpp",
    difficulty: 2,
    icon: "⭐",
    summary: "用循环打印各种星星图案，理解嵌套循环的执行过程。",
    steps: [
      {
        title: "第一步：打印一行星星",
        desc: "先用一个循环打印 5 颗星星。",
        code: "#include <iostream>\nusing namespace std;\nint main() {\n    for (int i = 0; i < 5; i++) {\n        cout << '*';\n    }\n    cout << endl;\n    return 0;\n}",
      },
      {
        title: "第二步：打印直角三角形",
        desc: "外层循环控制行数，内层循环控制每行的星星数。",
        code: "#include <iostream>\nusing namespace std;\nint main() {\n    int n = 5;\n    for (int i = 1; i <= n; i++) {\n        for (int j = 0; j < i; j++) {\n            cout << '*';\n        }\n        cout << endl;\n    }\n    return 0;\n}",
        tip: "外层循环走一次，内层循环走一遍。i=1 时内层走 1 次，i=2 时内层走 2 次...",
      },
      {
        title: "第三步：打印倒三角形",
        desc: "把循环条件改一下，让星星越来越少。",
        code: "for (int i = n; i >= 1; i--) {\n    for (int j = 0; j < i; j++) {\n        cout << '*';\n    }\n    cout << endl;\n}",
      },
      {
        title: "第四步：打印金字塔",
        desc: "每行先打印空格再打印星星，星星数是 2*i-1。",
        code: "#include <iostream>\nusing namespace std;\nint main() {\n    int n = 5;\n    for (int i = 1; i <= n; i++) {\n        // 打印空格\n        for (int j = 0; j < n - i; j++) cout << ' ';\n        // 打印星星\n        for (int j = 0; j < 2 * i - 1; j++) cout << '*';\n        cout << endl;\n    }\n    return 0;\n}",
        tip: "第 i 行有 n-i 个空格和 2*i-1 颗星星。",
      },
    ],
    challenge: "试试打印一个空心金字塔，只有边缘有星星！",
  },
  {
    id: "sum-array",
    title: "数组求和与找最大值",
    language: "cpp",
    difficulty: 2,
    icon: "📊",
    summary: "输入一组数字，计算它们的总和并找出最大的那个，学会遍历数组。",
    steps: [
      {
        title: "第一步：定义数组并输入",
        desc: "定义一个数组，让用户输入若干个整数。",
        code: "#include <iostream>\nusing namespace std;\nint main() {\n    int n;\n    cout << '要输入几个数？';\n    cin >> n;\n    int arr[100];\n    for (int i = 0; i < n; i++) {\n        cin >> arr[i];\n    }\n    return 0;\n}",
      },
      {
        title: "第二步：求和",
        desc: "用一个变量累加每个元素。",
        code: "int sum = 0;\nfor (int i = 0; i < n; i++) {\n    sum += arr[i];\n}\ncout << '总和：' << sum << endl;",
        tip: "sum 初始值一定要设为 0，否则会是随机值！",
      },
      {
        title: "第三步：找最大值",
        desc: "假设第一个数最大，然后逐个比较。",
        code: "int maxVal = arr[0];\nfor (int i = 1; i < n; i++) {\n    if (arr[i] > maxVal) {\n        maxVal = arr[i];\n    }\n}\ncout << '最大值：' << maxVal << endl;",
        tip: "maxVal 必须初始化为数组中的某个值，不能用 0。",
      },
      {
        title: "第四步：完整程序",
        desc: "把求和和找最大值合在一起。",
        code: "#include <iostream>\nusing namespace std;\nint main() {\n    int n;\n    cout << '要输入几个数？';\n    cin >> n;\n    int arr[100];\n    for (int i = 0; i < n; i++) cin >> arr[i];\n    int sum = 0, maxVal = arr[0];\n    for (int i = 0; i < n; i++) {\n        sum += arr[i];\n        if (arr[i] > maxVal) maxVal = arr[i];\n    }\n    cout << '总和：' << sum << endl;\n    cout << '最大值：' << maxVal << endl;\n    cout << '平均值：' << (double)sum / n << endl;\n    return 0;\n}",
      },
    ],
    challenge: "试试再找出最小值和第二大的值！",
  },
  {
    id: "ascii-art",
    title: "ASCII 艺术字",
    language: "python",
    difficulty: 1,
    icon: "🎨",
    summary: "用字符画出图案，学会用 print 和字符串重复来创作艺术。",
    steps: [
      {
        title: "第一步：打印简单图案",
        desc: "用 print 打印字符组成的图案。",
        code: "print('  *  ')\nprint(' *** ')\nprint('*****')\nprint(' *** ')\nprint('  *  ')",
      },
      {
        title: "第二步：用字符串重复",
        desc: "用 * 运算符重复字符串，更灵活。",
        code: "for i in range(1, 6, 2):\n    spaces = (5 - i) // 2\n    print(' ' * spaces + '*' * i)",
        tip: "'*' * 3 会变成 '***'，很方便吧！",
      },
      {
        title: "第三步：画一棵树",
        desc: "组合三角形和树干。",
        code: "# 树冠\nfor i in range(1, 8, 2):\n    spaces = (7 - i) // 2\n    print(' ' * spaces + '*' * i)\n# 树干\nprint('   *   ')\nprint('   *   ')\nprint('  ***  ')",
      },
      {
        title: "第四步：让用户选择大小",
        desc: "用 input 让用户决定树的高度。",
        code: "n = int(input('树有几层？'))\nwidth = 2 * n - 1\nfor i in range(1, width + 1, 2):\n    spaces = (width - i) // 2\n    print(' ' * spaces + '*' * i)\nfor _ in range(2):\n    print(' ' * ((width - 3) // 2) + '*  ')",
      },
    ],
    challenge: "试试用不同字符画出圣诞树，加上装饰品（用 o 或 @ 代替部分 *）！",
  },
];

export const PROJECT_LANG_LABEL: Record<string, string> = {
  scratch: "Scratch",
  python: "Python",
  cpp: "C++",
};

export const PROJECT_LANG_COLOR: Record<string, string> = {
  scratch: "#f59e0b",
  python: "#3b82f6",
  cpp: "#16a34a",
};

export const PROJECT_DIFF_LABEL: Record<number, string> = {
  1: "入门",
  2: "进阶",
  3: "挑战",
};
