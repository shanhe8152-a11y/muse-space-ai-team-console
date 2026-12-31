// 演示模式（脱敏演示版）的示例数据。
//
// 打开演示模式后，控制台只显示这里编造的示例任务、示例队友状态和
// 示例群聊，真实任务、真实群聊记录一概不读、不显示、不改动；关闭
// 演示模式即恢复真实数据。演示数据里没有任何个人信息：没有用户
// 姓名、没有真实项目、没有真实账号与密钥，API 配置一律使用
// {{YOUR_API_BASE_URL}} / {{YOUR_API_KEY}} 占位符，安装者填自己的。
// 队友名字保留 ikun、WorkBuddy、ChatGPT、DeepSeek、Gemini、Claude、
// Seedance，演示对话完整走一遍工作流：CEO 下令 → ikun 秘书拆活 →
// 员工接力讨论 → 验收打回重做 → 花钱先报预算 → 发「停」全员停 →
// 汇总汇报。

export type DemoTeammate = {
  id: number;
  name: string;
  role: string;
  statusText: string;
  online: boolean;
  apiStatus: "not_connected" | "connected_api" | "desktop" | "connected";
  hairStyle: "short" | "long" | "bun" | "bow";
  hairColor: string;
  shirtColor: string;
};

export type DemoTask = {
  id: number;
  title: string;
  note: string;
  teammateId: number | null;
  status: "open" | "done";
  createdAt: string;
  completedAt: string | null;
};

export type DemoMessage = {
  id: number;
  sender:
    | "CEO"
    | "ikun"
    | "WorkBuddy"
    | "ChatGPT"
    | "DeepSeek"
    | "Gemini"
    | "Claude"
    | "Seedance";
  role: "CEO" | "秘书" | "员工";
  text: string;
  kind: "casual" | "task" | "reply" | "system";
  status: "done" | "pending";
  createdAt: string;
};

export const DEMO_TEAMMATES: DemoTeammate[] = [
  {
    id: 101,
    name: "ikun",
    role: "主理人 · 秘书",
    statusText: "统筹派活、验收结果",
    online: true,
    apiStatus: "connected",
    hairStyle: "bow",
    hairColor: "#9aa3ad",
    shirtColor: "#f5c542",
  },
  {
    id: 102,
    name: "WorkBuddy",
    role: "执行主力",
    statusText: "电脑端待命",
    online: true,
    apiStatus: "desktop",
    hairStyle: "short",
    hairColor: "#c9ced6",
    shirtColor: "#8fc3e8",
  },
  {
    id: 103,
    name: "ChatGPT",
    role: "交叉验证",
    statusText: "正在核查文案说法",
    online: true,
    apiStatus: "connected_api",
    hairStyle: "long",
    hairColor: "#e6e1f5",
    shirtColor: "#f4f2fb",
  },
  {
    id: 104,
    name: "DeepSeek",
    role: "深度推理",
    statusText: "正在核对数据口径",
    online: true,
    apiStatus: "connected_api",
    hairStyle: "long",
    hairColor: "#356fe0",
    shirtColor: "#27356e",
  },
  {
    id: 105,
    name: "Gemini",
    role: "生图担当",
    statusText: "等预算确认后配图",
    online: true,
    apiStatus: "connected_api",
    hairStyle: "long",
    hairColor: "#8b5cf6",
    shirtColor: "#7c4dff",
  },
  {
    id: 106,
    name: "Claude",
    role: "写作担当",
    statusText: "正在改介绍页文案",
    online: true,
    apiStatus: "connected_api",
    hairStyle: "long",
    hairColor: "#f07830",
    shirtColor: "#e86a2e",
  },
  {
    id: 107,
    name: "Seedance",
    role: "视频担当",
    statusText: "空闲中",
    online: true,
    apiStatus: "connected_api",
    hairStyle: "long",
    hairColor: "#22c3d6",
    shirtColor: "#0e7490",
  },
];

const demoNow = Date.now();
const minutesAgo = (minutes: number) => new Date(demoNow - minutes * 60_000).toISOString();

export const DEMO_TASKS: DemoTask[] = [
  {
    id: 201,
    title: "示例：做一份新产品介绍页",
    note: "文案、核查、配图都要，最后由 ikun 汇总汇报。演示数据，不是真实任务。",
    teammateId: 101,
    status: "open",
    createdAt: minutesAgo(52),
    completedAt: null,
  },
  {
    id: 202,
    title: "示例：写介绍页文案（标题 12 字内、卖点前置）",
    note: "第一稿被验收打回：标题太长、卖点埋太深，改完重新交。",
    teammateId: 106,
    status: "open",
    createdAt: minutesAgo(48),
    completedAt: null,
  },
  {
    id: 203,
    title: "示例：核查文案里的参数和说法",
    note: "逐条交叉验证，查不到依据的说法直接删掉，不编造。",
    teammateId: 103,
    status: "open",
    createdAt: minutesAgo(48),
    completedAt: null,
  },
  {
    id: 204,
    title: "示例：核对介绍页的数据口径",
    note: "数字要能对上来源，口径不一致先标出来请 CEO 拍板。",
    teammateId: 104,
    status: "done",
    createdAt: minutesAgo(47),
    completedAt: minutesAgo(31),
  },
  {
    id: 205,
    title: "示例：给介绍页配一张主视觉图",
    note: "生图是花钱动作：先报预算、CEO 确认后再执行。接入配置示例：接口地址 {{YOUR_API_BASE_URL}}，密钥 {{YOUR_API_KEY}}（填你自己的，不要把真密钥写进代码）。",
    teammateId: 105,
    status: "open",
    createdAt: minutesAgo(44),
    completedAt: null,
  },
  {
    id: 206,
    title: "示例：把介绍页剪成 15 秒短视频",
    note: "CEO 发「停」后已叫停，先不做；要重启再下命令。",
    teammateId: 107,
    status: "open",
    createdAt: minutesAgo(20),
    completedAt: null,
  },
  {
    id: 207,
    title: "示例：整理本周选题清单",
    note: "已交付，清单在群聊汇总里。",
    teammateId: 102,
    status: "done",
    createdAt: minutesAgo(180),
    completedAt: minutesAgo(120),
  },
];

// 示例群聊：完整演示一条全自动协作流水线。sender 里的 "CEO" 是
// 群聊的 CEO 席位标识，演示模式下界面只显示「CEO」，不显示姓名。
export const DEMO_MESSAGES: DemoMessage[] = [
  {
    id: 301,
    sender: "ikun",
    role: "秘书",
    text: "欢迎来到演示版办公室群聊～下面是一条编造的示例流水线：CEO 下令，我拆活分工，大家接力干活互相把关，最后汇总汇报。花钱的活我先报预算等 CEO 点头，CEO 随时发「停」全员停下。",
    kind: "system",
    status: "done",
    createdAt: minutesAgo(55),
  },
  {
    id: 302,
    sender: "CEO",
    role: "CEO",
    text: "帮我做一份新产品介绍页：文案、核查、配图都要，最后汇总给我。",
    kind: "task",
    status: "done",
    createdAt: minutesAgo(52),
  },
  {
    id: 303,
    sender: "ikun",
    role: "秘书",
    text: "收到，CEO！我拆成四步：① @Claude 写介绍页文案；② @ChatGPT 交叉核查文案里的参数和说法；③ @DeepSeek 核对数据口径；④ @Gemini 配一张主视觉图（花钱动作，执行前我先报预算）。大家按顺序接力，我验收后汇总。CEO 你只看直播和拍板就行～",
    kind: "reply",
    status: "done",
    createdAt: minutesAgo(51),
  },
  {
    id: 304,
    sender: "Claude",
    role: "员工",
    text: "文案初稿交啦。标题：「让每一次打开都成为一次愉快的相遇——全新一代智能助手正式登场」；正文先讲品牌故事，再讲三大卖点，最后放参数表。@ChatGPT 麻烦核查一下说法。",
    kind: "reply",
    status: "done",
    createdAt: minutesAgo(45),
  },
  {
    id: 305,
    sender: "ChatGPT",
    role: "员工",
    text: "核查完毕：参数和说法都能对上依据，没有编造。但提个意见——标题太长，卖点埋在品牌故事后面，读者三秒内抓不住重点。建议标题压短、卖点前置。",
    kind: "reply",
    status: "done",
    createdAt: minutesAgo(41),
  },
  {
    id: 306,
    sender: "DeepSeek",
    role: "员工",
    text: "数据口径核对完成：文案里的数字与来源一致，统计周期已标注。没有需要 CEO 拍板的冲突项。",
    kind: "reply",
    status: "done",
    createdAt: minutesAgo(38),
  },
  {
    id: 307,
    sender: "ikun",
    role: "秘书",
    text: "验收：数据和说法都过关，但文案这稿我打回——@Claude 标题压到 12 字以内，卖点提到第一段，品牌故事砍一半。改完重新交，我再验收。",
    kind: "reply",
    status: "done",
    createdAt: minutesAgo(36),
  },
  {
    id: 308,
    sender: "Claude",
    role: "员工",
    text: "改好啦！新标题：「三秒懂你，快人一步」；第一段直接上三大卖点，品牌故事压缩成两句放在页尾。请秘书验收～",
    kind: "reply",
    status: "done",
    createdAt: minutesAgo(30),
  },
  {
    id: 309,
    sender: "ikun",
    role: "秘书",
    text: "验收通过，文案定稿。接下来配图：生图要调用模型、会花钱，我先报预算。\n⏸ 流水线暂停：等 CEO 确认预算\n方案：@Gemini 生成 1 张主视觉图（产品居中、明亮背景、留标题区）；费用按你自己的接口计费（配置示例 {{YOUR_API_BASE_URL}} / {{YOUR_API_KEY}}，准确费用以账单为准）。CEO 回复「确认执行」我就开干，回复「停」取消。",
    kind: "reply",
    status: "done",
    createdAt: minutesAgo(28),
  },
  {
    id: 310,
    sender: "CEO",
    role: "CEO",
    text: "确认执行",
    kind: "casual",
    status: "done",
    createdAt: minutesAgo(26),
  },
  {
    id: 311,
    sender: "Gemini",
    role: "员工",
    text: "主视觉图画好啦！产品居中、背景是清爽的渐变蓝，顶部留了标题区，和 Claude 的新标题正好搭。需要换配色随时 @ 我～",
    kind: "reply",
    status: "done",
    createdAt: minutesAgo(22),
  },
  {
    id: 312,
    sender: "Seedance",
    role: "员工",
    text: "文案和图都有了，要不要我顺手剪一条 15 秒短视频？分镜我都想好了：开场特写、卖点快闪、结尾定格标题。",
    kind: "reply",
    status: "done",
    createdAt: minutesAgo(20),
  },
  {
    id: 313,
    sender: "CEO",
    role: "CEO",
    text: "停",
    kind: "casual",
    status: "done",
    createdAt: minutesAgo(19),
  },
  {
    id: 314,
    sender: "ikun",
    role: "秘书",
    text: "⏹ 已叫停，流水线停下。视频先不做，已完成到：文案定稿、说法核查、数据口径、主视觉图。CEO 想继续时再下命令就行。",
    kind: "reply",
    status: "done",
    createdAt: minutesAgo(19),
  },
  {
    id: 315,
    sender: "CEO",
    role: "CEO",
    text: "好，把成果汇总给我。",
    kind: "casual",
    status: "done",
    createdAt: minutesAgo(17),
  },
  {
    id: 316,
    sender: "ikun",
    role: "秘书",
    text: "汇总汇报：① 介绍页文案已定稿（标题「三秒懂你，快人一步」，卖点前置）；② 参数与说法经 ChatGPT 核查、数据口径经 DeepSeek 核对，均无编造；③ 主视觉图已生成（预算经 CEO 确认后执行）；④ 15 秒短视频按 CEO 叫停未做，任务留在任务板上。下一步建议：CEO 过目定稿后即可发布，需要视频再下命令。这就是我们的日常工作流：你下令，我拆活，大家接力验收，你拍板。",
    kind: "reply",
    status: "done",
    createdAt: minutesAgo(16),
  },
  {
    id: 317,
    sender: "WorkBuddy",
    role: "员工",
    text: "收到。发布前的电脑端排版检查交给我，CEO 下令即执行。",
    kind: "reply",
    status: "done",
    createdAt: minutesAgo(15),
  },
];
