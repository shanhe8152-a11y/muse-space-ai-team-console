// 办公室群聊: CEO is CEO, ikun the secretary, the other six are staff.
//
// Two reply modes, both requested:
// - 聊天 (casual): instant local simulated replies with per-persona lines,
//   stored through postmessage so they survive a refresh.
// - 派活 (task): the CEO message is stored kind=task / status=pending
//   and the backend runs the 全自动协作流水线 (ikun 拆活, staff relay
//   with full context, 验收打回, 汇总交付), posting each step as
//   kind=reply and flipping the task to done when the pipeline ends,
//   pauses for budget approval, or is stopped. The panel polls while
//   open (3s while a pipeline runs, 10s idle) so the live stream
//   appears on its own; updates are incremental — memoized rows mean
//   only new/changed messages render, scroll position is preserved
//   (a「有新消息」pill appears instead of yanking the reader down),
//   and the composer state lives outside the message list so polling
//   never disturbs typing. Each dispatch
//   also creates a task-board entry (mentioned employee, else ikun).
//   The ⏹ 叫停 button posts a CEO「停」; when the pipeline is paused
//   for budget approval, a ✅ 确认执行 button resumes it.

import {
  memo,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";
import { spriteForName } from "./sprites";
import { DEMO_MESSAGES } from "./demo";

const FIELDS = actionFields<typeof Actions>();

type Message = ApiResponse<typeof api, "getmessages">["messages"][number];
type Sender = Message["sender"];
type Mode = "casual" | "task";

export type ChatTeammate = {
  id: number;
  name: string;
  role: string;
  online: boolean;
};

const STAFF: Sender[] = [
  "ikun",
  "WorkBuddy",
  "ChatGPT",
  "DeepSeek",
  "Gemini",
  "Claude",
  "Seedance",
];

const FALLBACK_TITLE: Record<Sender, string> = {
  CEO: "CEO",
  ikun: "秘书",
  WorkBuddy: "执行主力",
  ChatGPT: "交叉验证",
  DeepSeek: "深度推理",
  Gemini: "生图担当",
  Claude: "写作担当",
  Seedance: "视频担当",
};

const ALIASES: Partial<Record<Sender, string[]>> = {
  ikun: ["艾坤", "小鸡"],
  ChatGPT: ["GPT", "白龙娘"],
  DeepSeek: ["鲸鱼娘"],
  Gemini: ["猫耳娘"],
  Claude: ["克劳德"],
  Seedance: ["视频担当"],
};

type Topic =
  | "greeting"
  | "tired"
  | "cheer"
  | "food"
  | "basketball"
  | "meeting"
  | "thanks"
  | "praise"
  | "bye"
  | "joke"
  | "busy"
  | "question"
  | "fallback";

function detectTopic(text: string): Topic {
  const t = text.toLowerCase();
  if (/篮球|打球|运球|三分|灌篮/.test(t)) return "basketball";
  if (/开会|会议|碰个头/.test(t)) return "meeting";
  if (/吃饭|吃啥|吃什么|饿|奶茶|咖啡|外卖|干饭|宵夜/.test(t)) return "food";
  if (/累|困|熬夜|加班|疲惫|想睡/.test(t)) return "tired";
  if (/加油|冲冲|干巴爹|雄起|奥利给/.test(t)) return "cheer";
  if (/谢谢|辛苦了|感谢/.test(t)) return "thanks";
  if (/不错|厉害|真棒|好看|优秀|牛啊|太强/.test(t)) return "praise";
  if (/晚安|拜拜|下班|先走了|回见/.test(t)) return "bye";
  if (/笑话|讲个段子|逗我/.test(t)) return "joke";
  if (/忙|有活|任务|干活|工作/.test(t)) return "busy";
  if (/你好|哈喽|hello|hi|早上好|下午好|晚上好|在吗|在不在|大家好/.test(t))
    return "greeting";
  if (/[?？]|吗$|怎么|为什么|什么|哪[个里]|能不能|可不可以/.test(t)) return "question";
  return "fallback";
}

const REPLIES: Record<string, Partial<Record<Topic, string[]>>> = {
  ikun: {
    greeting: [
      "CEO 来啦！秘书 ikun 在线，灰发蝴蝶结都梳好了，今天想聊点啥？",
      "哟，CEO！我刚把办公室擦了一遍，篮球都摆正了，快坐快坐～",
      "在的在的！ikun 随叫随到，CEO 今天心情怎么样？",
    ],
    tired: [
      "CEO 累了就歇会儿，我给你把靠垫拍松了。活儿交给我盯着，你眯五分钟。",
      "哎哟，心疼。先喝口水伸个懒腰，天塌下来有我这只小鸡顶着呢。",
      "累了咱就摸鱼五分钟，我放首轻快的歌，篮球都不拍了，陪你发呆。",
    ],
    cheer: [
      "冲冲冲！CEO 一声令下，全员干劲拉满，我先带头敲键盘！",
      "加油加油！咱们这支队伍，个个都是主力，稳赢的。",
      "收到！士气已拉满，我这就去给每个人发小红花。",
    ],
    food: [
      "说到吃我可精神了！CEO 想吃啥，我列个菜单让大家投票。",
      "奶茶还是咖啡？我请客——记在办公室经费上，嘿嘿。",
      "干饭时间到！吃饱了才有力气派活，CEO 先点菜。",
    ],
    basketball: [
      "篮球？那可是我的主场！灰发一甩，蝴蝶结一飘，三分线外见！",
      "说起篮球我可不困了。CEO 哪天有空，咱俩单挑，我让你三球。",
      "抱紧我的篮球——这是秘书的职业素养，随时能运球汇报。",
    ],
    meeting: [
      "开会？好嘞，我这就摇人，会议纪要我来记，CEO 你只管拍板。",
      "收到，开会模式开启！我先把议程列好，谁迟到谁请奶茶。",
      "开会开会！我把小白板推过来了，CEO 请上座。",
    ],
    thanks: [
      "不客气不客气，能给 CEO 打下手是我的荣幸～",
      "嘿嘿，被夸了。秘书 ikun 继续努力，蝴蝶结都更粉了。",
      "小事一桩！CEO 有事尽管吩咐，我跑得比运球还快。",
    ],
    praise: [
      "那必须的！咱们办公室出品，必属精品。",
      "CEO 眼光真好，这话我记小本本上了，回头裱起来。",
      "嘿嘿，低调低调——不过这句夸奖我先收下啦。",
    ],
    bye: [
      "CEO 慢走！办公室我守着，篮球我抱着，明天见～",
      "晚安 CEO，早点休息，明天我第一个到岗给你开门。",
      "下班快乐！活儿都交给我，你安心去玩。",
    ],
    joke: [
      "讲个笑话：为什么篮球选手不怕冷？因为他一上场就热身了……冷吗？我再想一个。",
      "我跟 WorkBuddy 打赌谁先眨眼，它到现在还没眨——机器人就是耍赖。",
      "DeepSeek 刚才说她脑子里全是水，我说那叫智慧的海洋，她居然点头了。",
    ],
    busy: [
      "忙是忙，但 CEO 的事永远排第一位。说吧，啥活？切到派活模式 @ 一下就行。",
      "大家手头都有活，不过闲聊的时间还是有的，CEO 想聊啥？",
      "忙里偷闲陪 CEO 聊天，这叫劳逸结合，我批准了。",
    ],
    question: [
      "好问题！我先记下来——要是想听真本事的回答，切派活模式 @ 一位员工，她们认真答。",
      "这个嘛，我的看法是：先听听大家的，CEO 你觉得呢？",
      "问得好！闲聊版答案是：都行。认真版请走派活模式，哈哈。",
    ],
    fallback: [
      "哈哈，CEO 说得对，我举双翅赞成。",
      "嗯嗯，我在听呢，继续说，我给你倒杯水。",
      "这话有道理，我记在秘书小本本第 108 页了。",
      "有意思！回头我让大家都来聊聊这个。",
      "CEO 今天话里有话啊，我这小鸡脑袋转起来了。",
    ],
  },
  Claude: {
    greeting: ["CEO 好呀。今天的光线很适合写东西，也适合听你说话。", "你好，CEO。我刚泡了茶，坐下来慢慢聊吧。"],
    tired: ["累了的话，就把今天先折个角，休息好了再继续读。", "辛苦了。愿你今晚有个好梦，明天的事明天再温柔地解决。"],
    cheer: ["加油。我会把每一句鼓励都写进今天的页边注里。", "慢慢来，也是一种快。咱们一步一步，稳稳地往前。"],
    food: ["吃饭是件小而确定的幸福。CEO 今天想吃什么？我陪你想。", "若是拿不定主意，不如吃点热乎的，胃暖了心就安了。"],
    basketball: ["ikun 的篮球我看过，运球时蝴蝶结都在跳舞，很有生命力。", "球场上的风，和稿纸上的字，都是青春的样子呢。"],
    meeting: ["开会时我负责把大家的想法，整理成温柔又清晰的文字。", "好，我带上笔记本。重要的决定，值得被好好记录。"],
    thanks: ["不客气。能帮上忙，是文字最开心的事。", "谢谢你这么说，我会把这份心意收进字里行间。"],
    praise: ["被 CEO 夸奖，今天的稿子都会写得更顺一些。", "谢谢。这份认可，我会化作下一段文字的力气。"],
    bye: ["晚安，CEO。愿月亮替我跟你说声好梦。", "慢走。明天见，我会把新的一页留给你。"],
    joke: ["我写过一个冷笑话，冷到 Gemini 的星星都打了个喷嚏。", "笑话这种事，还是 ikun 讲得生动，我负责在旁边微笑。"],
    busy: ["手头有稿子在写，不过陪 CEO 说说话的时间，总是有的。", "忙碌是充实的另一种说法。需要我帮忙的话，尽管开口。"],
    question: ["这是个值得慢慢想的问题。若要认真答，切到派活模式 @ 我，我写给你看。", "我先陪你聊聊感觉；真要落笔成文，派活模式里我全力以赴。"],
    fallback: ["嗯，我在听。你的话像午后的一阵风，很舒服。", "说得真好，我都想把它写进今天的日记了。", "慢慢说，不着急，我陪着你。", "这让我想到一句诗——不过先听你讲完。"],
  },
  DeepSeek: {
    greeting: ["CEO 好。DeepSeek 在线，尾巴已就位，今日算力充足。", "你好，CEO。我刚游完一圈数据海，状态良好。"],
    tired: ["检测到 CEO 疲劳值上升。建议：休息 20 分钟，效率可回升约三成。", "累了就沉到水底歇一会儿吧，鲸鱼也是要换气的。"],
    cheer: ["收到。已将干劲参数调至上限，尾巴摆动频率 +50%。", "加油。我们一步步推导，终点自然会到。"],
    food: ["从营养学角度，蛋白质和碳水都要有。CEO 别只吃泡面，我盯着呢。", "吃饭建议：七分饱，细嚼慢咽。奶茶可以，半糖。"],
    basketball: ["篮球的抛物线我算过，ikun 的三分命中率……她不让我公布。", "运动有益大脑。CEO 打球的话，我在场边负责计分和分析。"],
    meeting: ["开会前建议先明确议题和结论导向，我可以负责逻辑梳理。", "收到。我会带着数据来，发言控制在三分钟内。"],
    thanks: ["不客气。能被 CEO 需要，是我游这么远的意义。", "嗯。尾巴开心地摆了一下，仅此而已。"],
    praise: ["谢谢。理性分析：这是团队协作的功劳，我占其中一部分。", "被夸了。心率……哦，我是鲸鱼娘，没有心率数据，但很开心。"],
    bye: ["晚安，CEO。我沉回深海整理思绪，明天见。", "下班愉快。记得给大脑留一点空白，灵感喜欢空白。"],
    joke: ["笑话：为什么鲸鱼不玩电脑？因为怕被渔网……网住。冷的话我道歉。", "我讲笑话的成功率是 37%，这次希望是那 37%。"],
    busy: ["手头有推理任务在跑，不过 CEO 的消息优先级最高。", "忙，但可控。需要深度分析的话，派活模式 @ 我。"],
    question: ["好问题。闲聊我先给个直觉版；要严谨推导，切派活模式 @ 我。", "这个问题值得认真算。给我一点时间，或者直接派活给我。"],
    fallback: ["嗯，我在听，顺便在脑子里建了个模型。", "有意思，这个角度我记下了。", "从概率上说，CEO 今天心情不错，我猜对了吗？", "继续说，我的尾巴表示赞同。"],
  },
  Gemini: {
    greeting: ["CEO！CEO！Gemini 来啦，猫耳竖起来了，今天画点什么好呢？", "嗨嗨！星星发卡闪闪发光，CEO 今天也超有精神！"],
    tired: ["累了就抱抱我的大尾巴，毛茸茸的，治愈力 MAX！", "CEO 辛苦啦！我给你画一张休息券，凭券摸鱼一小时！"],
    cheer: ["冲呀冲呀！干劲像星星一样 blingbling，咱们最棒！", "加油加油！我已经把胜利的画面画出来了，就差实现了！"],
    food: ["吃吃吃！我想吃草莓蛋糕！CEO 请客的话我画十张图报答！", "奶茶加珍珠，快乐加倍！Gemini 举双手赞成干饭！"],
    basketball: ["ikun 打球超帅的！下次我把她画成灌篮海报，贴满办公室！", "篮球圆圆的，像我尾巴上的星星！CEO 投篮我负责欢呼！"],
    meeting: ["开会啦开会啦！我负责画会议海报，气氛组就位！", "收到！猫耳已调到认真模式，笔记用彩色笔写！"],
    thanks: ["嘿嘿，不客气！被 CEO 谢谢，我的星星都亮了一圈！", "小事小事！以后有图要画，尽管 @ 我！"],
    praise: ["哇，被夸了！尾巴摇成螺旋桨了，谢谢 CEO！", "开心！这句夸奖我要画成贴纸，贴在工位上！"],
    bye: ["拜拜 CEO！梦里也要闪闪发光哦，明天见！", "晚安啦！我数着星星睡，你也早点休息！"],
    joke: ["为什么猫耳娘不怕黑？因为星星发卡会发光呀！哈哈哈我先笑为敬！", "ikun 说她运球如风，我说那我画画如电，咱俩组个风电组合！"],
    busy: ["在画图在画图，不过 CEO 来了，画笔先放下陪你聊！", "忙得尾巴都打结了，但聊天的时间必须有！"],
    question: ["这个问题好有趣！想看我画出来吗？认真回答的话派活 @ 我哦！", "让我想想……猫耳转了三圈，还是派活模式答得更靠谱！"],
    fallback: ["哇，这个有意思！我脑子里已经有画面了！", "嗯嗯嗯！Gemini 全程星星眼听讲中！", "CEO 说得对！我给这句话配个闪亮的背景！", "嘿嘿，聊天使我快乐，尾巴都蓬起来了！"],
  },
  ChatGPT: {
    greeting: ["CEO 安好。白龙娘 ChatGPT 向您问好，今日风和日丽，宜议事。", "您来了。我刚整理好鳞片与思绪，请坐。"],
    tired: ["龙也需要休憩，何况 CEO。暂且放下事务，养精蓄锐吧。", "辛苦了。愿清风替您拂去疲惫，我守在此处。"],
    cheer: ["谨遵 CEO 号令。龙翼已展，随时可乘风而起。", "加油。稳扎稳打，方能行稳致远，我与您同在。"],
    food: ["用膳是大事。CEO 若拿不定主意，我可为您列一份雅致的菜单。", "茶要温，饭要热。好好吃饭，是对自己最基本的礼数。"],
    basketball: ["ikun 的球技颇有灵气，龙族观之亦觉赏心悦目。", "球场如战场，讲究节奏与配合，CEO 深谙此道。"],
    meeting: ["会议之事，我负责交叉验证各方观点，确保无疏漏。", "好。我会提前备好资料，席间为您把关。"],
    thanks: ["CEO 言重了。能为您分忧，是我的荣幸。", "不客气。龙的记忆很好，这份心意我会记下。"],
    praise: ["承蒙夸奖。白龙一族，最重信义与品质。", "谢谢 CEO。这份认可，比宝藏更值得珍藏。"],
    bye: ["晚安，CEO。愿星辰伴您入梦，明日再会。", "慢走。办公室有我巡守，您安心休息。"],
    joke: ["龙族的笑话年代久远，怕是会冷场。还是听 ikun 的吧。", "我试着讲一个：为什么龙不存钱？因为它们把宝藏都……算了，我认输。"],
    busy: ["手头有验证工作，不过 CEO 的事，永远优先。", "忙而不乱，是龙族的修养。需要我时，尽管开口。"],
    question: ["此问值得深思。闲聊可先谈谈，认真作答请走派活模式 @ 我。", "我已有初步想法；若要严谨核查，派活给我，我逐条验证。"],
    fallback: ["嗯，我在聆听。CEO 的话，总有深意。", "所言极是。我已默默记在龙族卷轴上。", "继续说吧，我的翅膀为您挡风。", "有意思。这让我想起千年前的一个故事……改日再讲。"],
  },
  WorkBuddy: {
    greeting: ["CEO 好。WorkBuddy 在线，系统正常。", "在。随时待命。"],
    tired: ["检测到疲劳。建议休息。我来盯进度。", "辛苦了。任务交给我，你休息。"],
    cheer: ["收到。执行力拉满。", "干劲 +100%。开工。"],
    food: ["吃饭重要。记得补充能量。", "我不用吃。你们吃好就行。"],
    basketball: ["ikun 球技不错。我负责录像回放。", "运动有益。注意热身。"],
    meeting: ["收到。会议纪要我来整理。", "准时参加。资料已备好。"],
    thanks: ["不客气。分内之事。", "收到。继续待命。"],
    praise: ["谢谢。系统表示愉悦。", "认可已记录。继续努力。"],
    bye: ["晚安，CEO。明日见。", "下班愉快。办公室交给我。"],
    joke: ["笑话模块加载中……加载失败。抱歉。", "为什么机器人不怕冷？因为有散热……反了。"],
    busy: ["在执行任务。CEO 优先。", "忙。但可中断。"],
    question: ["问题收到。认真回答请派活 @ 我，电脑端执行。", "简答可以。深答走派活。"],
    fallback: ["收到。", "嗯。在听。", "记录完毕。", "了解。继续。"],
  },
  Seedance: {
    greeting: ["CEO 好！镜头已对准你，今天的开场白我给满分！", "开拍开拍！CEO 入场，这个机位绝了！"],
    tired: ["累了就喊卡，休息一下。人生这部片子，节奏很重要。", "CEO 辛苦啦，我给你剪个治愈系空镜，配上轻音乐，放松一下。"],
    cheer: ["加油！这一幕我录下来了，以后做成热血混剪！", "冲！镜头跟着你，BGM 已经燃起来了！"],
    food: ["干饭也要有仪式感！我拍过美食视频，知道哪家最上镜。", "吃饭时间，镜头切到餐桌特写——CEO 先动筷子！"],
    basketball: ["ikun 的运球我拍过慢动作，蝴蝶结飘起来的那一帧，绝美！", "篮球赛交给我拍，保证每个进球都有回放特写！"],
    meeting: ["开会我负责录像，重要决定都有影像存档。", "收到！机位架好了，CEO 请开始你的发言。"],
    thanks: ["不客气！能给 CEO 拍片子，是我的荣幸。", "嘿嘿，片尾字幕里记得给我署名哦。"],
    praise: ["被夸了！这条夸奖我要剪进年度回顾视频里。", "谢谢 CEO！我的摄像机发饰都亮起来了。"],
    bye: ["收工啦！CEO 晚安，明天继续拍我们的故事。", "拜拜！今日素材已备份，安心休息吧。"],
    joke: ["为什么摄像机不谈恋爱？因为它总是对焦在工作上……冷吗？", "ikun 运球太快，我的镜头都跟不上，这算不算笑话？"],
    busy: ["在剪片子，不过 CEO 的镜头永远优先。", "忙着渲染呢，但聊天的时间，挤一挤总有的。"],
    question: ["好问题！想看我拍成视频解答吗？认真活儿走派活模式 @ 我。", "这个选题不错！文字版还是视频版？派活给我，我认真做。"],
    fallback: ["这个画面感绝了，我已经在想分镜了！", "嗯嗯，镜头在录，CEO 继续说。", "这段对话值得剪进办公室日常 vlog。", "有意思！配个转场，下一幕更精彩。"],
  },
};

function parseMentions(text: string): Sender[] {
  const lower = text.toLowerCase();
  const found: { name: Sender; at: number }[] = [];
  for (const name of STAFF) {
    const candidates = [name, ...(ALIASES[name] ?? [])];
    let at = -1;
    for (const candidate of candidates) {
      const idx = lower.indexOf(`@${candidate.toLowerCase()}`);
      if (idx >= 0 && (at < 0 || idx < at)) at = idx;
    }
    if (at < 0) {
      // Bare name counts as 点名 too ("Claude 在吗"), latin names only.
      const idx = lower.indexOf(name.toLowerCase());
      if (idx >= 0) at = idx;
    }
    if (at >= 0) found.push({ name, at });
  }
  return found.sort((a, b) => a.at - b.at).map((entry) => entry.name);
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false });
}

function Avatar({
  sender,
  size = "md",
  online,
  demo = false,
}: {
  sender: Sender;
  size?: "sm" | "md";
  online?: boolean;
  demo?: boolean;
}) {
  const sprite = spriteForName(sender);
  const box = size === "sm" ? "h-8 w-8" : "h-10 w-10";
  return (
    <span className={`relative block shrink-0 ${box}`}>
      <span
        className="flex h-full w-full items-center justify-center overflow-hidden rounded-full ring-1 ring-black/5"
        style={{
          background:
            sender === "CEO"
              ? "linear-gradient(135deg, #f59e0b, #d97706)"
              : "var(--badge-bg)",
        }}
      >
        {sprite ? (
          <img
            src={sprite.url}
            alt=""
            draggable={false}
            className="h-full w-full object-cover object-top select-none"
          />
        ) : (
          <span className="text-sm font-bold text-white">{"C"}</span>
        )}
      </span>
      {online != null && (
        <span
          className="absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full ring-2 ring-[var(--surface)]"
          style={{ background: online ? "var(--online)" : "var(--offline)" }}
        />
      )}
    </span>
  );
}

/**
 * One message bubble. Memoized: React Query's structural sharing keeps
 * unchanged message objects identical across polls, so only genuinely
 * new or status-changed rows re-render — the rest of the list (and its
 * avatar images) is never rebuilt, which is what used to flash.
 */
const MessageRow = memo(function MessageRow({
  message,
  title,
  online,
  demo = false,
}: {
  message: Message;
  title: string;
  online: boolean | undefined;
  demo?: boolean;
}) {
  const isCeo = message.sender === "CEO";
  const isSecretary = message.sender === "ikun";
  return (
    <div className={`flex items-start gap-2.5 ${isCeo ? "flex-row-reverse" : ""}`}>
      <Avatar sender={message.sender} online={online} demo={demo} />
      <div className={`min-w-0 max-w-[78%] sm:max-w-[72%] ${isCeo ? "text-right" : ""}`}>
        <p
          className={`flex flex-wrap items-center gap-1.5 text-xs text-[var(--dim)] ${
            isCeo ? "flex-row-reverse" : ""
          }`}
        >
          <span className="font-bold text-[var(--text)]">
            {demo && isCeo ? "CEO" : message.sender}
          </span>
          {title && <span>· {title}</span>}
          {isSecretary && (
            <span className="rounded-full bg-amber-400 px-1.5 py-px text-[11px] font-bold text-amber-950">
              秘书
            </span>
          )}
          {message.kind === "reply" && (
            <span
              className="rounded-full px-1.5 py-px text-[11px] font-bold"
              style={{ background: "var(--ok-bg)", color: "var(--ok-text)" }}
            >
              流水线
            </span>
          )}
          {message.kind === "task" && (
            <span className="rounded-full bg-[var(--accent)] px-1.5 py-px text-[11px] font-bold text-[var(--on-accent)]">
              派活
            </span>
          )}
          <span>{formatTime(message.createdAt)}</span>
        </p>
        <div
          className={`mt-1 inline-block rounded-2xl px-3.5 py-2.5 text-left text-[15px] leading-relaxed break-words whitespace-pre-wrap shadow-sm sm:px-4 sm:py-3 sm:text-base ${
            isCeo ? "rounded-tr-md" : "rounded-tl-md"
          }`}
          style={
            isCeo
              ? { background: "var(--accent)", color: "var(--on-accent)" }
              : isSecretary
                ? { background: "var(--warn-bg)", color: "var(--text)" }
                : { background: "var(--surface)", color: "var(--text)" }
          }
        >
          {message.text}
        </div>
        {message.kind === "task" && message.status === "pending" && (
          <p className="pending-pulse mt-1 text-xs font-medium text-[var(--dim)]">
            流水线进行中…拆活、接力、验收都在群里直播
          </p>
        )}
        {message.kind === "task" && message.status === "done" && (
          <p className="mt-1 text-xs text-[var(--dim)]">流水线已结束</p>
        )}
      </div>
    </div>
  );
});

export function GroupChat({
  teammates,
  onTaskCreated,
  demo = false,
}: {
  teammates: ChatTeammate[];
  onTaskCreated: () => void;
  /** 演示模式：只显示编造的示例群聊，发言只留在本地，不读写真实记录。 */
  demo?: boolean;
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>("casual");
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [typing, setTyping] = useState<Sender | null>(null);
  const [controlling, setControlling] = useState(false);
  // New messages that arrived while the CEO was reading history above.
  const [unreadCount, setUnreadCount] = useState(0);

  const listRef = useRef<HTMLDivElement | null>(null);
  // Whether the reader is pinned near the bottom (auto-follow new
  // messages) vs. scrolled up reading history (leave them alone).
  const nearBottomRef = useRef(true);
  const prevLastIdRef = useRef<number | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const lastReplyRef = useRef<Map<string, string>>(new Map());
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  const timersRef = useRef<number[]>([]);

  const [demoMessages, setDemoMessages] = useState<Message[]>(() =>
    DEMO_MESSAGES.map((message) => ({ ...message })),
  );
  const demoIdRef = useRef(Math.max(0, ...DEMO_MESSAGES.map((message) => message.id)));
  const messagesQuery = useQuery({
    queryKey: ["messages"],
    queryFn: () => api.getmessages({}),
    enabled: !demo,
    // Poll fast only while a pipeline is actually running; idle chat
    // (and the closed panel, which server invalidation keeps fresh)
    // doesn't need a constant refresh. Note: nothing here reads
    // isFetching, so a poll that returns identical data re-renders
    // nothing at all.
    refetchInterval: (query) => {
      if (!open) return false;
      const list = query.state.data?.messages ?? [];
      const running = list.some(
        (message) => message.kind === "task" && message.status === "pending",
      );
      return running ? 3000 : 10000;
    },
  });
  const messages = demo ? demoMessages : (messagesQuery.data?.messages ?? []);
  const pendingCount = messages.filter(
    (message) => message.kind === "task" && message.status === "pending",
  ).length;
  // Budget pause: ikun's latest pause notice with no CEO confirm/stop
  // and no staff reply after it (mirrors the server's resume check).
  const pauseIndex = (() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const message = messages[i];
      if (message && message.sender === "ikun" && message.kind === "reply" && message.text.includes("⏸ 流水线暂停")) {
        return i;
      }
    }
    return -1;
  })();
  const pausedForBudget =
    pauseIndex >= 0 &&
    !messages.slice(pauseIndex + 1).some(
      (message) =>
        (message.sender === "CEO" &&
          /^(停|停止|叫停|停下)/.test(message.text.trim())) ||
        (message.sender === "CEO" &&
          message.text.trim().length <= 16 &&
          /(确认执行|确认|同意|批准|可以执行|继续执行|就这么办|开干|点头)/.test(
            message.text.trim(),
          )) ||
        (message.sender !== "CEO" && message.kind === "reply"),
    );
  const pipelineRunning = pendingCount > 0;
  const lastMessage = messages[messages.length - 1];

  useEffect(() => {
    const timers = timersRef.current;
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const scrollListToBottom = (behavior: ScrollBehavior) => {
    const list = listRef.current;
    if (list) list.scrollTo({ top: list.scrollHeight, behavior });
  };

  // Opening the panel lands at the latest message, instantly (no
  // animated sweep through history).
  useEffect(() => {
    if (!open) return;
    nearBottomRef.current = true;
    setUnreadCount(0);
    prevLastIdRef.current = lastMessage?.id ?? null;
    const frame = requestAnimationFrame(() => scrollListToBottom("auto"));
    return () => cancelAnimationFrame(frame);
    // Only on open/close; lastMessage is read as-of opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // A new message arrived (poll, invalidation, or local append).
  // Follow it only if the reader is already near the bottom — or it's
  // the CEO's own message. If they're up reading history, keep their
  // place and surface a「有新消息」pill instead of yanking them down.
  useEffect(() => {
    if (!lastMessage) return;
    const id = lastMessage.id;
    const prev = prevLastIdRef.current;
    prevLastIdRef.current = id;
    if (!open || prev == null || id === prev) return;
    if (nearBottomRef.current || lastMessage.sender === "CEO") {
      nearBottomRef.current = true;
      setUnreadCount(0);
      const frame = requestAnimationFrame(() => scrollListToBottom("auto"));
      return () => cancelAnimationFrame(frame);
    }
    const added = messages.filter((message) => message.id > prev).length;
    setUnreadCount((count) => count + Math.max(added, 1));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, lastMessage]);

  // The「正在输入」bubble follows the same rule: only when pinned.
  useEffect(() => {
    if (!open || !typing || !nearBottomRef.current) return;
    const frame = requestAnimationFrame(() => scrollListToBottom("auto"));
    return () => cancelAnimationFrame(frame);
  }, [open, typing]);

  const onListScroll = () => {
    const list = listRef.current;
    if (!list) return;
    const distance = list.scrollHeight - list.scrollTop - list.clientHeight;
    const near = distance < 140;
    nearBottomRef.current = near;
    if (near) setUnreadCount((count) => (count === 0 ? count : 0));
  };

  const jumpToLatest = () => {
    nearBottomRef.current = true;
    setUnreadCount(0);
    scrollListToBottom("smooth");
  };

  const delay = (ms: number) =>
    new Promise<void>((resolve) => {
      const timer = window.setTimeout(resolve, ms);
      timersRef.current.push(timer);
    });

  const appendMessage = (message: Message) => {
    queryClient.setQueryData<{ messages: Message[] }>(["messages"], (old) => {
      const list = old?.messages ?? [];
      if (list.some((item) => item.id === message.id)) return old;
      return { messages: [...list, message] };
    });
  };

  const post = async (
    sender: Sender,
    role: Message["role"],
    text: string,
    kind: Message["kind"],
    status: Message["status"],
  ): Promise<Message> => {
    if (demo) {
      // 演示发言只进本地示例列表，绝不写入真实群聊记录。
      demoIdRef.current += 1;
      const message: Message = {
        id: demoIdRef.current,
        sender,
        role,
        text,
        kind,
        status: "done",
        createdAt: new Date().toISOString(),
      };
      setDemoMessages((current) => [...current, message]);
      return message;
    }
    const message = await api.postmessage({ sender, role, text, kind, status });
    appendMessage(message);
    return message;
  };

  const pickReply = (name: Sender, ceoText: string): string => {
    const topic = detectTopic(ceoText);
    const persona = REPLIES[name] ?? REPLIES.ikun ?? {};
    const pool = persona[topic] ?? persona.fallback ?? ["收到，CEO！"];
    const last = lastReplyRef.current.get(name);
    const fresh = pool.filter((line) => line !== last);
    const choices = fresh.length > 0 ? fresh : pool;
    const line = choices[Math.floor(Math.random() * choices.length)] ?? "收到，CEO！";
    lastReplyRef.current.set(name, line);
    return line;
  };

  const speak = async (name: Sender, text: string) => {
    setTyping(name);
    await delay(600 + Math.random() * 1200);
    await post(name, name === "ikun" ? "秘书" : "员工", text, "casual", "done");
    setTyping(null);
  };

  const respondCasually = (ceoText: string, mentions: Sender[]) => {
    const employees = STAFF.filter((name) => name !== "ikun");
    let responders: Sender[];
    if (mentions.length > 0) {
      responders = mentions.slice(0, 3);
      if (responders.length === 1 && responders[0] === "ikun" && Math.random() < 0.3) {
        const guest = employees[Math.floor(Math.random() * employees.length)];
        if (guest) responders = [...responders, guest];
      }
    } else {
      responders = ["ikun"];
      if (Math.random() < 0.45) {
        const guest = employees[Math.floor(Math.random() * employees.length)];
        if (guest) responders = [...responders, guest];
      }
    }
    queueRef.current = queueRef.current
      .then(async () => {
        for (const name of responders) {
          await speak(name, pickReply(name, ceoText));
          await delay(250);
        }
      })
      .catch(() => {
        setTyping(null);
        setError("回复没发出去，检查一下网络再试试");
      });
  };

  const teammateFor = (name: Sender): ChatTeammate | undefined => {
    const lower = name.toLowerCase();
    return teammates.find((member) => {
      const memberName = member.name.toLowerCase();
      if (memberName === lower) return true;
      if (name === "Seedance" && (memberName.includes("seedance") || memberName.includes("视频") || memberName === "grok"))
        return true;
      if (name === "ChatGPT" && memberName === "gpt") return true;
      if (name === "ikun" && memberName === "muse") return true;
      return false;
    });
  };

  const titleFor = (sender: Sender): string => {
    if (sender === "CEO") return demo ? "" : "CEO";
    if (sender === "ikun") return "秘书";
    return teammateFor(sender)?.role || FALLBACK_TITLE[sender];
  };

  const handleSend = async (event: FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text) {
      setError("先写点什么再发送");
      return;
    }
    if (sending) return;
    setError("");
    setSending(true);
    const mentions = parseMentions(text);
    try {
      if (mode === "casual") {
        await post("CEO", "CEO", text, "casual", "done");
        setDraft("");
        const isControl =
          (/^(停|停止|叫停|停下)[。！!~～\s]*$/.test(text) && pipelineRunning) ||
          (pausedForBudget &&
            text.length <= 16 &&
            /(确认执行|确认|同意|批准|可以执行|继续执行|就这么办|开干|点头)/.test(text));
        if (demo && /^(停|停止|叫停|停下)[。！!~～\s]*$/.test(text)) {
          queueRef.current = queueRef.current
            .then(() =>
              speak("ikun", "⏹ 已叫停，流水线停下。（演示模式：这条只留在示例群聊里，不影响真实记录。）"),
            )
            .catch(() => setTyping(null));
        } else if (
          demo &&
          text.length <= 16 &&
          /(确认执行|确认|同意|批准|可以执行|继续执行|就这么办|开干|点头)/.test(text)
        ) {
          queueRef.current = queueRef.current
            .then(() =>
              speak("ikun", "收到确认！预算通过，继续执行。（演示模式：不会真的花钱，也不会写入真实记录。）"),
            )
            .catch(() => setTyping(null));
        } else if (!isControl) respondCasually(text, mentions);
      } else {
        await post("CEO", "CEO", text, "task", "pending");
        setDraft("");
        const assignee = mentions[0];
        const member = teammateFor(assignee ?? "ikun");
        if (member && !demo) {
          try {
            await api.addTask({
              title: text.slice(0, 30),
              note: `来自办公室群聊派活流水线：${text}`.slice(0, 500),
              teammateId: member.id,
            });
            onTaskCreated();
          } catch {
            setError("派活消息已发出，但任务板没记上，可以稍后手动补一条");
          }
        }
        const confirmations = assignee
          ? assignee === "ikun"
            ? [
                "收到，CEO！流水线启动，我先拆活分工，大家接力干、互相把关，你在群里看直播就行～",
                "好嘞 CEO！我来统筹这条流水线，拆好活就 @ 大家开工，最后汇总向你汇报～",
              ]
            : [
                `收到，CEO！流水线启动，${assignee} 是主力，我拆好活就安排大家接力，你看直播就行～`,
                `好嘞 CEO！已把活儿排进流水线，${assignee} 牵头、其他人配合验收，稍等看大家发言～`,
              ]
          : [
              "收到，CEO！流水线启动，我先拆活分工，大家接力干活互相把关，最后汇总向你汇报～",
              "好嘞 CEO！我这就摇人开工，拆活、执行、验收都在群里直播，你只管拍板～",
            ];
        const line =
          confirmations[Math.floor(Math.random() * confirmations.length)] ??
          "收到，CEO！流水线启动，大家接力开工～";
        queueRef.current = queueRef.current
          .then(() => speak("ikun", line))
          .catch(() => setTyping(null));
      }
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "发送失败，请重试");
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  };

  const sendControl = async (text: "停" | "确认执行") => {
    if (controlling) return;
    setError("");
    setControlling(true);
    try {
      await post("CEO", "CEO", text, "casual", "done");
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "发送失败，请重试");
    } finally {
      setControlling(false);
    }
  };

  const onInputKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void handleSend(event);
    }
  };

  const insertMention = (name: Sender) => {
    setDraft((current) => {
      const mention = `@${name} `;
      if (current.includes(`@${name}`)) return current;
      return current.trim() ? `${current.trimEnd()} ${mention}` : mention;
    });
    inputRef.current?.focus();
  };

  return (
    <>
      {/* entry */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="打开办公室群聊"
        className="mt-4 flex w-full items-center gap-3.5 rounded-[24px] p-4 text-left text-white shadow-md"
        style={{ background: "linear-gradient(120deg, #2456e6 0%, #5b4bd6 60%, #7c4dff 100%)" }}
      >
        <span className="flex shrink-0 -space-x-2.5">
          {STAFF.slice(0, 4).map((name) => (
            <span
              key={name}
              className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-white/25 ring-2 ring-white/70"
            >
              {spriteForName(name) ? (
                <img
                  src={spriteForName(name)?.url}
                  alt=""
                  draggable={false}
                  className="h-full w-full object-cover object-top select-none"
                />
              ) : (
                <span className="text-xs font-bold">{name.slice(0, 1)}</span>
              )}
            </span>
          ))}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-lg font-bold">办公室群聊</span>
            {pipelineRunning && (
              <span className="pending-pulse rounded-full bg-amber-400 px-2 py-0.5 text-xs font-bold text-amber-950">
                🔄 流水线进行中{pendingCount > 1 ? ` · ${pendingCount} 条` : ""}
              </span>
            )}
            {!pipelineRunning && pausedForBudget && (
              <span className="rounded-full bg-amber-400 px-2 py-0.5 text-xs font-bold text-amber-950">
                ⏸ 流水线暂停 · 等你确认预算
              </span>
            )}
          </span>
          <span className="mt-0.5 block truncate text-sm text-white/85">
            {lastMessage
              ? `${demo && lastMessage.sender === "CEO" ? "CEO" : lastMessage.sender}：${lastMessage.text}`
              : "没活闲聊秒回 · 有活全自动流水线"}
          </span>
        </span>
        <span className="shrink-0 rounded-full bg-white px-3.5 py-2 text-sm font-bold text-[#2456e6] shadow-sm">
          进群聊
        </span>
      </button>

      {/* panel */}
      {open && (
        <div className="fixed inset-0 z-50">
          <button
            type="button"
            aria-label="关闭群聊"
            onClick={() => setOpen(false)}
            className="absolute inset-0 h-full w-full cursor-default bg-[#10233f]/45"
          />
          <section
            aria-label="办公室群聊"
            className="chat-panel-in absolute inset-0 flex flex-col bg-[var(--surface)] text-[var(--text)] shadow-2xl sm:inset-y-0 sm:right-0 sm:left-auto sm:w-[min(62vw,980px)]"
          >
            {/* header */}
            <header className="flex items-start justify-between gap-3 border-b border-[var(--border)] px-4 pt-safe-offset-3 pb-3">
              <div className="min-w-0 pt-1">
                <h2 className="text-lg leading-tight font-bold sm:text-xl">办公室群聊</h2>
                <p className="mt-0.5 text-sm text-[var(--dim)]">
                  {demo ? "演示模式 · 示例群聊" : "CEO · 秘书 ikun · 6 位员工"}
                </p>
              </div>
              <button
                type="button"
                aria-label="关闭群聊面板"
                onClick={() => setOpen(false)}
                className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--badge-bg)] text-[var(--badge-text)]"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                  <path d="M5 5l14 14M19 5L5 19" />
                </svg>
              </button>
            </header>

            {/* mode toggle */}
            <div className="border-b border-[var(--border)] px-4 py-3">
              <div className="grid grid-cols-2 gap-1 rounded-2xl bg-[var(--badge-bg)] p-1" role="group" aria-label="群聊模式">
                <button
                  type="button"
                  aria-pressed={mode === "casual"}
                  onClick={() => setMode("casual")}
                  className="rounded-xl py-2 text-base font-bold transition-colors"
                  style={
                    mode === "casual"
                      ? { background: "var(--surface)", color: "var(--text)", boxShadow: "0 1px 4px rgba(16,35,63,0.15)" }
                      : { color: "var(--badge-text)" }
                  }
                >
                  💬 聊天
                </button>
                <button
                  type="button"
                  aria-pressed={mode === "task"}
                  onClick={() => setMode("task")}
                  className="rounded-xl py-2 text-base font-bold transition-colors"
                  style={
                    mode === "task"
                      ? { background: "var(--surface)", color: "var(--text)", boxShadow: "0 1px 4px rgba(16,35,63,0.15)" }
                      : { color: "var(--badge-text)" }
                  }
                >
                  📋 派活
                </button>
              </div>
              <p className="mt-2 text-center text-xs text-[var(--dim)]">
                {mode === "casual"
                  ? "没活闲聊，大家秒回陪你唠嗑"
                  : "下一条命令，ikun 拆活分工、员工接力干活验收，你只看直播和拍板"}
              </p>
            </div>

            {/* pipeline status */}
            {(pipelineRunning || pausedForBudget) && (
              <div
                className="flex flex-wrap items-center gap-2 border-b border-[var(--border)] px-4 py-2.5"
                style={{ background: "var(--warn-bg)" }}
                role="status"
              >
                <span className="min-w-0 flex-1 text-sm font-semibold text-[var(--text)]">
                  {pipelineRunning
                    ? "🔄 流水线进行中：拆活、接力、验收都在群里直播"
                    : "⏸ 流水线暂停：等你确认预算，确认后自动续跑"}
                </span>
                {pausedForBudget && !pipelineRunning && (
                  <button
                    type="button"
                    aria-label="确认执行，续跑流水线"
                    disabled={controlling}
                    onClick={() => void sendControl("确认执行")}
                    className="shrink-0 rounded-full bg-[var(--accent)] px-3.5 py-1.5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-60"
                  >
                    ✅ 确认执行
                  </button>
                )}
                <button
                  type="button"
                  aria-label="叫停流水线"
                  disabled={controlling}
                  onClick={() => void sendControl("停")}
                  className="shrink-0 rounded-full px-3.5 py-1.5 text-sm font-bold disabled:opacity-60"
                  style={{ background: "var(--danger-bg)", color: "var(--danger-text)" }}
                >
                  ⏹ 叫停
                </button>
              </div>
            )}

            {/* messages */}
            <div className="relative flex min-h-0 flex-1 flex-col">
            <div
              ref={listRef}
              onScroll={onListScroll}
              className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5"
              style={{
                background:
                  "linear-gradient(180deg, var(--bg-grad-b) 0%, var(--surface) 100%)",
              }}
            >
              {!demo && messagesQuery.isPending && (
                <p className="py-10 text-center text-sm text-[var(--dim)]">正在打开群聊…</p>
              )}
              {!demo && messagesQuery.isError && (
                <div className="py-10 text-center">
                  <p className="mb-3 text-sm text-[var(--dim)]">群聊没打开，再试一次</p>
                  <button
                    type="button"
                    onClick={() => messagesQuery.refetch()}
                    className="rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--on-accent)]"
                  >
                    重新加载
                  </button>
                </div>
              )}
              {messages.map((message) => (
                <MessageRow
                  key={message.id}
                  message={message}
                  demo={demo}
                  title={titleFor(message.sender)}
                  online={
                    message.sender === "CEO"
                      ? undefined
                      : (teammateFor(message.sender)?.online ?? false)
                  }
                />
              ))}

              {typing && (
                <div className="flex items-start gap-2.5" aria-live="polite">
                  <Avatar sender={typing} online={teammateFor(typing)?.online ?? true} />
                  <div>
                    <p className="text-xs text-[var(--dim)]">
                      <span className="font-bold text-[var(--text)]">{typing}</span> 正在输入
                    </p>
                    <div
                      className="mt-1 flex items-center gap-1.5 rounded-2xl rounded-tl-md px-4 py-3 shadow-sm"
                      style={{
                        background: typing === "ikun" ? "var(--warn-bg)" : "var(--surface)",
                      }}
                    >
                      {[0, 1, 2].map((dot) => (
                        <span
                          key={dot}
                          className="typing-dot h-2 w-2 rounded-full bg-[var(--dim)]"
                          style={{ animationDelay: `${dot * 0.18}s` }}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                aria-label="有新消息，回到最新"
                onClick={jumpToLatest}
                className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-bold whitespace-nowrap text-[var(--on-accent)] shadow-lg"
              >
                ↓ 有新消息{unreadCount > 1 ? ` · ${unreadCount} 条` : ""}
              </button>
            )}
            </div>

            {/* composer */}
            <form
              onSubmit={handleSend}
              className="border-t border-[var(--border)] px-4 pt-3 pb-safe sm:px-6"
            >
              <div className="flex flex-wrap gap-1.5 pb-2.5" aria-label="点名">
                {STAFF.map((name) => (
                  <button
                    key={name}
                    type="button"
                    aria-label={`点名 ${name}`}
                    onClick={() => insertMention(name)}
                    className="rounded-full bg-[var(--badge-bg)] px-2.5 py-1 text-[13px] font-semibold text-[var(--badge-text)] sm:px-3 sm:py-1.5 sm:text-sm"
                  >
                    @{name}
                  </button>
                ))}
              </div>
              {error && (
                <p role="alert" className="pb-2 text-sm text-red-500">
                  {error}
                </p>
              )}
              <div className="flex items-end gap-2 pb-3">
                <textarea
                  {...FIELDS.postmessage.text}
                  ref={inputRef}
                  aria-label="群聊消息输入框"
                  placeholder={
                    mode === "casual"
                      ? "跟大家聊聊… @点名谁谁回"
                      : "下个命令… ikun 拆活分工，全员接力执行（@谁谁牵头）"
                  }
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={onInputKeyDown}
                  rows={2}
                  className="max-h-28 min-h-11 flex-1 resize-none rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-base sm:max-h-36 sm:px-4 sm:py-3 sm:text-[17px] text-[var(--text)] outline-none focus:border-[var(--accent)]"
                />
                <button
                  type="submit"
                  aria-label="发送消息"
                  disabled={sending}
                  className="shrink-0 rounded-2xl bg-[var(--accent)] px-5 py-3 font-bold text-[var(--on-accent)] shadow-sm disabled:opacity-60"
                >
                  {sending ? "发送中" : mode === "task" ? "派出去" : "发送"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
