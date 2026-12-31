// Q 版精灵贴图：7 位队友的专属形象（透明底 webp），按名字匹配。
// 3D 办公室里做 billboard 坐在工位上，2D 降级视图里做头像。
// 没有专属贴图的队友（后来新加的）走通用几何小人 / SVG 小人。

import ikunUrl from "./assets/sprites/ikun.webp";
import workbuddyUrl from "./assets/sprites/workbuddy.webp";
import chatgptUrl from "./assets/sprites/chatgpt.webp";
import deepseekUrl from "./assets/sprites/deepseek.webp";
import geminiUrl from "./assets/sprites/gemini.webp";
import claudeUrl from "./assets/sprites/claude.webp";
import seedanceUrl from "./assets/sprites/seedance.webp";

export type SpriteKind =
  | "ikun"
  | "workbuddy"
  | "chatgpt"
  | "deepseek"
  | "gemini"
  | "claude"
  | "video";

export type TeammateSprite = {
  url: string;
  /** width / height of the cropped artwork */
  aspect: number;
};

const SPRITES: Record<SpriteKind, TeammateSprite> = {
  ikun: { url: ikunUrl, aspect: 384 / 284 },
  workbuddy: { url: workbuddyUrl, aspect: 271 / 384 },
  chatgpt: { url: chatgptUrl, aspect: 337 / 384 },
  deepseek: { url: deepseekUrl, aspect: 384 / 316 },
  gemini: { url: geminiUrl, aspect: 344 / 384 },
  claude: { url: claudeUrl, aspect: 384 / 360 },
  video: { url: seedanceUrl, aspect: 356 / 384 },
};

export function spriteKindOf(name: string): SpriteKind | null {
  const n = name.trim().toLowerCase();
  if (n === "ikun" || n === "muse") return "ikun";
  if (n === "workbuddy") return "workbuddy";
  if (n === "chatgpt" || n === "gpt") return "chatgpt";
  if (n === "deepseek") return "deepseek";
  if (n === "gemini") return "gemini";
  if (n === "claude") return "claude";
  if (n === "grok" || n.includes("seedance") || n.includes("视频")) return "video";
  return null;
}

export function spriteForName(name: string): TeammateSprite | null {
  const kind = spriteKindOf(name);
  return kind ? SPRITES[kind] : null;
}
