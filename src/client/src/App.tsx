// 你的工作台 — an AI team console built around a 3D cartoon office
// (Office3D): teammates sit at their desks, click one to edit; below the
// scene sit status chips, the task board, and a bottom bar with
// 全员加速 / 派个活. Without WebGL it falls back to the original 2D grid.
// All state (teammates, tasks) persists through server actions. Each
// teammate carries an API-connection badge; the 接入 API panel explains how
// to connect them. API keys are never entered on this page — they go into
// the secure vault entry ikun sends in chat.

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";
import { Office3D } from "./Office3D";
import { GroupChat } from "./GroupChat";
import { spriteForName } from "./sprites";
import { DEMO_TASKS, DEMO_TEAMMATES } from "./demo";

const FIELDS = actionFields<typeof Actions>();

type State = ApiResponse<typeof api, "getState">;
type Teammate = State["teammates"][number];
type Task = State["tasks"][number];
type HairStyle = Teammate["hairStyle"];
type ApiStatus = Teammate["apiStatus"];

const API_STATUS_OPTIONS: { value: ApiStatus; label: string }[] = [
  { value: "not_connected", label: "未接入 API" },
  { value: "connected_api", label: "已接入 API" },
  { value: "desktop", label: "电脑端操作" },
  { value: "connected", label: "已接入" },
];

const API_STATUS_STYLE: Record<ApiStatus, { bg: string; text: string; dot: string }> = {
  not_connected: { bg: "var(--warn-bg)", text: "var(--warn-text)", dot: "#f59e0b" },
  connected_api: { bg: "var(--ok-bg)", text: "var(--ok-text)", dot: "var(--online)" },
  desktop: { bg: "var(--badge-bg)", text: "var(--badge-text)", dot: "var(--accent)" },
  connected: { bg: "var(--ok-bg)", text: "var(--ok-text)", dot: "var(--online)" },
};

function apiStatusLabel(status: ApiStatus): string {
  return API_STATUS_OPTIONS.find((option) => option.value === status)?.label ?? status;
}

function ApiStatusBadge({ status }: { status: ApiStatus }) {
  const style = API_STATUS_STYLE[status];
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap"
      style={{ background: style.bg, color: style.text }}
    >
      <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: style.dot }} />
      {apiStatusLabel(status)}
    </span>
  );
}

const HAIR_STYLES: { value: HairStyle; label: string }[] = [
  { value: "short", label: "短发" },
  { value: "long", label: "长发" },
  { value: "bun", label: "丸子头" },
  { value: "bow", label: "蝴蝶结" },
];
const HAIR_COLORS = ["#2b2b30", "#7a4a2b", "#b08968", "#27408f", "#8e44ad", "#c0392b", "#9aa3ad"];
const SHIRT_COLORS = ["#1f6f5b", "#b84a2b", "#2e9e5b", "#2f5fe0", "#7c4dff", "#e08a00", "#d94f70", "#33526b"];

/** Flat cartoon teammate sitting behind a desk, drawn as inline SVG.
 *  Known teammates get their mascot look (鲸鱼娘 / 白龙娘 / 机器人 /
 *  紫色猫耳娘 / 小鸡) matching the 3D office; others use hair/shirt. */
export function Character({
  name = "",
  hairStyle,
  hairColor,
  shirtColor,
  offline = false,
  className = "",
}: {
  name?: string;
  hairStyle: HairStyle;
  hairColor: string;
  shirtColor: string;
  offline?: boolean;
  className?: string;
}) {
  // Known teammates use their Q 版精灵贴图 (same art as the 3D office);
  // the SVG figure below is for teammates without dedicated artwork.
  const sprite = spriteForName(name);
  if (sprite) {
    return (
      <img
        src={sprite.url}
        alt=""
        draggable={false}
        className={`${className} object-contain select-none ${offline ? "opacity-60 grayscale" : ""}`}
      />
    );
  }
  const n = name.trim().toLowerCase();
  const kind =
    n === "ikun" || n === "muse"
      ? "ikun"
      : n === "workbuddy"
        ? "workbuddy"
        : n === "chatgpt" || n === "gpt"
          ? "chatgpt"
          : n === "deepseek"
            ? "deepseek"
            : n === "gemini"
            ? "gemini"
            : n === "claude"
              ? "claude"
              : n === "grok" || n.includes("seedance") || n.includes("视频")
                ? "video"
                : "generic";
  const skin = "#ffd9b8";
  const hair =
    kind === "deepseek"
      ? "#356fe0"
      : kind === "chatgpt"
        ? "#e6e1f5"
        : kind === "gemini"
        ? "#8b5cf6"
        : kind === "claude"
          ? "#f07830"
          : kind === "video"
            ? "#22c3d6"
            : kind === "workbuddy"
            ? "#c9ced6"
            : kind === "ikun"
              ? "#ffd93b"
              : hairColor;
  const shirt =
    kind === "deepseek"
      ? "#27356e"
      : kind === "chatgpt"
        ? "#f4f2fb"
        : kind === "gemini"
          ? "#7c4dff"
          : kind === "claude"
            ? "#e86a2e"
            : kind === "video"
              ? "#0e7490"
              : kind === "workbuddy"
            ? "#8fc3e8"
            : kind === "ikun"
              ? "#ffd93b"
              : shirtColor;
  const eyeColor =
    kind === "deepseek"
      ? "#2456c8"
      : kind === "chatgpt"
        ? "#7c6bb5"
        : kind === "gemini"
          ? "#d97706"
          : kind === "claude"
            ? "#b45309"
            : kind === "video"
              ? "#0e7490"
              : "#33383f";
  const girl =
    kind === "deepseek" ||
    kind === "chatgpt" ||
    kind === "gemini" ||
    kind === "claude" ||
    kind === "video";
  const longHair = girl || hairStyle === "long" || hairStyle === "bow";
  const handColor = kind === "workbuddy" ? "#2b2f36" : kind === "ikun" ? "#f5c542" : skin;
  return (
    <svg
      viewBox="0 0 200 168"
      role="img"
      aria-hidden="true"
      className={className}
      style={offline ? { filter: "saturate(0.25)", opacity: 0.6 } : undefined}
    >
      {/* dragon wings behind the chair */}
      {kind === "chatgpt" && (
        <g fill="#d9d2f2">
          <path d="M62 84 C34 68 22 42 30 16 C44 34 58 46 68 54 Z" />
          <path d="M138 84 C166 68 178 42 170 16 C156 34 142 46 132 54 Z" />
          <path d="M60 104 C40 100 28 88 26 72 C42 80 54 88 62 94 Z" fill="#c9bfe8" />
          <path d="M140 104 C160 100 172 88 174 72 C158 80 146 88 138 94 Z" fill="#c9bfe8" />
        </g>
      )}
      {/* chair */}
      <rect x="52" y="14" width="96" height="106" rx="30" fill="#b9c9dd" />
      <rect x="60" y="22" width="80" height="90" rx="24" fill="#c7d5e6" />
      {/* tails sticking out beside the chair */}
      {kind === "deepseek" && (
        <g>
          <path
            d="M136 120 C160 114 176 98 180 78 C189 92 187 108 177 117 C187 121 191 133 185 143 C168 141 148 133 136 129 Z"
            fill="#3a7bd5"
          />
          <path d="M142 126 C158 124 172 116 180 104 C178 120 164 132 146 133 Z" fill="#cfe6ff" />
        </g>
      )}
      {kind === "gemini" && (
        <g>
          <circle cx="152" cy="124" r="17" fill="#8b5cf6" />
          <circle cx="166" cy="104" r="19" fill="#9668f7" />
          <circle cx="172" cy="80" r="18" fill="#a37cf8" />
          <circle cx="168" cy="58" r="15" fill="#d9c8ff" />
        </g>
      )}
      {kind === "chatgpt" && (
        <g>
          <path
            d="M64 122 C42 126 26 136 18 150 C34 155 56 149 68 137 Z"
            fill="#efeaf9"
            stroke="#cfc4ec"
            strokeWidth="2"
          />
          <polygon points="40,128 48,118 52,130" fill="#b7a8e0" />
          <polygon points="58,124 66,114 70,126" fill="#b7a8e0" />
        </g>
      )}
      {/* long hair behind the shoulders */}
      {longHair && kind !== "ikun" && kind !== "workbuddy" && (
        <rect x="58" y="26" width="84" height="98" rx="40" fill={hair} />
      )}
      {/* body */}
      {kind === "ikun" ? (
        <g>
          <ellipse cx="100" cy="112" rx="43" ry="35" fill={shirt} />
          <ellipse cx="100" cy="119" rx="26" ry="22" fill="#fff6d8" />
        </g>
      ) : (
        <g>
          <path d="M50 134 C50 106 70 92 100 92 C130 92 150 106 150 134 Z" fill={shirt} />
          {(kind === "deepseek" || kind === "gemini" || kind === "claude" || kind === "video") && (
            <path d="M83 95 L117 95 L125 134 L75 134 Z" fill="#ffffff" opacity="0.96" />
          )}
          {kind === "video" && (
            <g fill="#22c3d6">
              <polygon points="100,104 84,95 85,112" />
              <polygon points="100,104 116,95 115,112" />
              <circle cx="100" cy="104" r="5" fill="#e23b4e" />
            </g>
          )}
          {kind === "claude" && (
            <g fill="#ffffff">
              <polygon points="100,104 86,96 87,111" />
              <polygon points="100,104 114,96 113,111" />
              <circle cx="100" cy="104" r="4.5" fill="#f5c542" />
            </g>
          )}
          {kind === "workbuddy" && (
            <g>
              <polygon points="88,93 112,93 108,134 92,134" fill="#ffffff" />
              <rect x="120" y="103" width="13" height="16" rx="2" fill="#ffffff" />
              <circle cx="126.5" cy="109" r="3" fill="#22c3d6" />
            </g>
          )}
          {kind === "chatgpt" && (
            <g fill="none" stroke="#10a37f" strokeWidth="3">
              <ellipse cx="100" cy="111" rx="8" ry="6" />
              <ellipse cx="100" cy="111" rx="8" ry="6" transform="rotate(60 100 111)" />
              <ellipse cx="100" cy="111" rx="8" ry="6" transform="rotate(120 100 111)" />
            </g>
          )}
          {(girl || kind === "generic") && (
            <polygon points="85,93 100,113 115,93 106,90 100,100 94,90" fill="#ffffff" opacity="0.94" />
          )}
        </g>
      )}
      {/* head */}
      {kind === "workbuddy" ? (
        <g>
          <polygon points="70,34 78,10 94,28" fill={hair} />
          <polygon points="130,34 122,10 106,28" fill={hair} />
          <polygon points="75,29 79,18 88,27" fill="#8f97a5" />
          <polygon points="125,29 121,18 112,27" fill="#8f97a5" />
          <circle cx="100" cy="58" r="36" fill={hair} />
          <rect x="71" y="36" width="58" height="44" rx="21" fill="#151b24" />
          <rect x="85" y="47" width="7" height="21" rx="3.5" fill="#2ee6e6" />
          <rect x="108" y="47" width="7" height="21" rx="3.5" fill="#2ee6e6" />
          <path d="M64 52 A38 38 0 0 1 136 52" fill="none" stroke="#3a414c" strokeWidth="6" />
          <rect x="57" y="50" width="12" height="26" rx="6" fill="#454e5c" />
          <rect x="131" y="50" width="12" height="26" rx="6" fill="#454e5c" />
          <circle cx="63" cy="63" r="4" fill="#22c3d6" />
          <circle cx="137" cy="63" r="4" fill="#22c3d6" />
        </g>
      ) : kind === "ikun" ? (
        <g>
          <circle cx="100" cy="58" r="35" fill={hair} />
          <polygon points="92,26 96,12 102,24" fill="#f5c542" />
          <polygon points="102,25 110,13 112,27" fill="#f5c542" />
          <g fill="#f472b6">
            <polygon points="122,28 143,15 145,37" />
            <polygon points="122,28 104,12 99,32" />
            <circle cx="122" cy="28" r="6.5" />
          </g>
          <circle cx="86" cy="56" r="4" fill="#33383f" />
          <circle cx="114" cy="56" r="4" fill="#33383f" />
          <circle cx="87.5" cy="54.5" r="1.4" fill="#ffffff" />
          <circle cx="115.5" cy="54.5" r="1.4" fill="#ffffff" />
          <polygon points="89,65 111,65 100,79" fill="#f59e0b" />
          <ellipse cx="74" cy="67" rx="6" ry="4" fill="#ffb3a0" opacity="0.85" />
          <ellipse cx="126" cy="67" rx="6" ry="4" fill="#ffb3a0" opacity="0.85" />
        </g>
      ) : (
        <g>
          <rect x="92" y="78" width="16" height="18" rx="6" fill="#f2c49b" />
          <circle cx="66" cy="60" r="7" fill={skin} />
          <circle cx="134" cy="60" r="7" fill={skin} />
          <circle cx="100" cy="58" r="34" fill={skin} />
          {hairStyle === "bun" && !girl && <circle cx="100" cy="17" r="13" fill={hair} />}
          {longHair ? (
            <path
              d="M64 64 C59 28 79 19 100 19 C121 19 141 28 136 64 C131 42 117 32 100 32 C83 32 69 42 64 64 Z"
              fill={hair}
            />
          ) : (
            <path
              d="M66 59 C64 30 81 21 100 21 C119 21 136 30 134 59 C127 40 115 33 100 33 C85 33 73 40 66 59 Z"
              fill={hair}
            />
          )}
          {hairStyle === "bow" && !girl && (
            <g fill="#e23b4e">
              <polygon points="120,27 141,14 143,36" />
              <polygon points="120,27 102,11 97,31" />
              <circle cx="120" cy="27" r="6.5" />
            </g>
          )}
          {kind === "deepseek" && (
            <g>
              <polygon points="67,54 43,42 50,68" fill="#8fc1f5" />
              <polygon points="133,54 157,42 150,68" fill="#8fc1f5" />
              <path d="M67 46 A35 35 0 0 1 133 46" fill="none" stroke="#ffffff" strokeWidth="10" />
              <circle cx="72" cy="34" r="6" fill="#ffffff" />
              <circle cx="88" cy="26" r="6" fill="#ffffff" />
              <circle cx="104" cy="24" r="6" fill="#ffffff" />
              <circle cx="120" cy="29" r="6" fill="#ffffff" />
              <g fill="#8fc1f5">
                <polygon points="128,40 144,31 145,47" />
                <circle cx="128" cy="40" r="4.5" />
              </g>
            </g>
          )}
          {kind === "chatgpt" && (
            <g fill="#ffffff" stroke="#cfc4ec" strokeWidth="1.5">
              <polygon points="74,30 66,8 86,22" />
              <polygon points="126,30 134,8 114,22" />
            </g>
          )}
          {kind === "gemini" && (
            <g>
              <polygon points="70,34 78,9 95,27" fill={hair} />
              <polygon points="130,34 122,9 105,27" fill={hair} />
              <polygon points="75,29 79,17 89,26" fill="#f9a8d4" />
              <polygon points="125,29 121,17 111,26" fill="#f9a8d4" />
              <polygon
                points="128,13 131.5,21.5 140,21.5 133.5,27 135.5,35.5 128,30.5 120.5,35.5 122.5,27 116,21.5 124.5,21.5"
                fill="#f5c542"
              />
            </g>
          )}
          {kind === "claude" && (
            <g>
              <g fill="#ffffff">
                <circle cx="128" cy="22" r="6" />
                <circle cx="137" cy="29" r="6" />
                <circle cx="133" cy="39" r="6" />
                <circle cx="122" cy="39" r="6" />
                <circle cx="119" cy="29" r="6" />
              </g>
              <circle cx="128" cy="31" r="5" fill="#f5c542" />
            </g>
          )}
          {kind === "video" && (
            <g>
              {/* cyan twin tails */}
              <rect x="38" y="34" width="24" height="84" rx="12" fill={hair} />
              <rect x="138" y="34" width="24" height="84" rx="12" fill={hair} />
              <circle cx="54" cy="34" r="7" fill="#e23b4e" />
              <circle cx="146" cy="34" r="7" fill="#e23b4e" />
              {/* little video-camera hairpin */}
              <g>
                <rect x="112" y="10" width="34" height="22" rx="5" fill="#2b2f36" />
                <circle cx="132" cy="21" r="7" fill="#454e5c" />
                <circle cx="132" cy="21" r="3.5" fill="#7dd3fc" />
                <circle cx="119" cy="8" r="4.5" fill="#e23b4e" />
                <circle cx="133" cy="8" r="4.5" fill="#f5c542" />
              </g>
            </g>
          )}
          <circle cx="87" cy="60" r={girl ? 4.2 : 3.2} fill={eyeColor} />
          <circle cx="113" cy="60" r={girl ? 4.2 : 3.2} fill={eyeColor} />
          {girl && (
            <g fill="#ffffff">
              <circle cx="88.5" cy="58.5" r="1.4" />
              <circle cx="114.5" cy="58.5" r="1.4" />
            </g>
          )}
          <path
            d="M90 70 Q100 79 110 70"
            fill="none"
            stroke="#33383f"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <ellipse cx="75" cy="69" rx="6" ry="4" fill="#ffb3a0" opacity="0.85" />
          <ellipse cx="125" cy="69" rx="6" ry="4" fill="#ffb3a0" opacity="0.85" />
        </g>
      )}
      {/* desk */}
      <rect x="34" y="140" width="8" height="18" rx="3" fill="#c9a173" />
      <rect x="158" y="140" width="8" height="18" rx="3" fill="#c9a173" />
      <rect x="16" y="128" width="168" height="13" rx="6.5" fill="#ecc79c" />
      <rect x="16" y="128" width="168" height="4.5" rx="2.25" fill="#f7ddba" />
      {/* hands resting on the desk */}
      <ellipse cx="68" cy="130" rx="11" ry="6" fill={handColor} />
      <ellipse cx="132" cy="130" rx="11" ry="6" fill={handColor} />
      {/* ikun's basketball beside the desk */}
      {kind === "ikun" && (
        <g>
          <circle cx="171" cy="143" r="16" fill="#e07b39" />
          <path d="M155 143 H187 M171 127 V159" stroke="#5b3421" strokeWidth="2" fill="none" />
          <path d="M159 132 C166 139 166 147 159 154 M183 132 C176 139 176 147 183 154" stroke="#5b3421" strokeWidth="2" fill="none" />
        </g>
      )}
      {/* video teammate's clapperboard beside the desk */}
      {kind === "video" && (
        <g transform="rotate(-8 172 140)">
          <rect x="152" y="126" width="40" height="30" rx="3" fill="#23262b" />
          <rect x="158" y="134" width="28" height="3" fill="#e8edf3" />
          <rect x="158" y="142" width="28" height="3" fill="#e8edf3" />
          <g transform="rotate(-18 152 126)">
            <rect x="152" y="114" width="42" height="11" rx="2" fill="#23262b" />
            <polygon points="160,114 167,114 163,125 156,125" fill="#ffffff" />
            <polygon points="176,114 183,114 179,125 172,125" fill="#ffffff" />
          </g>
        </g>
      )}
    </svg>
  );
}

function BoltIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true" fill="currentColor">
      <path d="M13 2 4.5 13.5H11L9.5 22 19 10h-6.5L13 2Z" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true" fill="currentColor">
      <path d="M7 4.5v15l13-7.5-13-7.5Z" />
    </svg>
  );
}

function PencilIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-3.5 w-3.5"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1 1-4L16.5 4.5Z" />
    </svg>
  );
}

function PlugIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M9 2v6M15 2v6M6 8h12v3a6 6 0 0 1-12 0V8ZM12 17v5" />
    </svg>
  );
}

function WarningIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="mt-0.5 h-5 w-5 shrink-0"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 3 2.5 20h19L12 3ZM12 10v4.5M12 17.2v.3" />
    </svg>
  );
}

function Sheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <button
        type="button"
        aria-label="关闭"
        onClick={onClose}
        className="absolute inset-0 h-full w-full cursor-default bg-[#10233f]/45"
      />
      <div className="sheet-in relative max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl bg-[var(--surface)] p-5 pb-safe text-[var(--text)] shadow-2xl sm:max-w-md sm:rounded-3xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold">{title}</h2>
          <button
            type="button"
            aria-label="关闭弹窗"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--badge-bg)] text-[var(--badge-text)]"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <path d="M5 5l14 14M19 5L5 19" />
            </svg>
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

const inputClass =
  "w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-base text-[var(--text)] outline-none focus:border-[var(--accent)]";
const labelClass = "mb-1.5 block text-sm font-medium text-[var(--dim)]";

function errorText(error: unknown): string {
  return error instanceof Error && error.message ? error.message : "保存失败，请重试";
}

type ApiGuideEntry = {
  text: string;
  steps?: string[];
  link?: { href: string; label: string };
};

function apiGuideFor(member: Teammate, demo = false): ApiGuideEntry {
  const name = member.name.toLowerCase();
  if (name === "ikun" || name === "muse") {
    return {
      text: "已接入，无需 Key。ikun 本人就是主理人，在这里统筹派活、验收结果，你直接在聊天里跟他说就行。",
    };
  }
  if (name === "workbuddy") {
    return {
      text: "不走 API，由 ikun 操作你电脑上的 WorkBuddy 应用来派活。WorkBuddy 的官方 API 面向企业管理，不支持个人 API Key，所以不用找 Key 入口——想让它干活，跟 ikun 说一声就行。",
    };
  }
  if (name === "chatgpt" || name === "gpt") {
    if (member.apiStatus === "connected_api") {
      return {
        text: "已经接入 API，可以直接派活了。以后想更换 Key，回到与 ikun 的聊天里点安全入口链接重新填入即可。",
      };
    }
    return {
      text: "需要一个 OpenAI 的 API Key，按下面三步来：",
      steps: [
        "打开 OpenAI 平台的 API keys 页，登录后点「Create new secret key」创建一个 Key。Key 只显示一次，先别关那个页面。",
        "注意：ChatGPT 订阅不等于 API 额度。API 按量付费，需要在 OpenAI 平台里单独充值，没额度时 Key 也调不通。",
        "回到与 ikun 的聊天，点 ikun 给你的安全入口链接，把 Key 填进去。ikun 验证通过后，这里的徽章会变成「已接入 API」。",
      ],
      link: { href: "https://platform.openai.com/api-keys", label: "去 OpenAI 平台创建 API Key" },
    };
  }
  if (name === "deepseek") {
    if (member.apiStatus === "connected_api") {
      return {
        text: "已经接入 API，可以直接派活了。以后想更换 Key，回到与 ikun 的聊天里点安全入口链接重新填入即可。",
      };
    }
    return {
      text: "需要一个 DeepSeek 开放平台的 API Key，按下面三步来：",
      steps: [
        "打开 DeepSeek 开放平台的 API keys 页，登录后创建一个新的 API Key。Key 只显示一次，先别关那个页面。",
        "注意：DeepSeek API 按量付费，需要先在开放平台充值余额，没余额时 Key 也调不通。",
        "回到与 ikun 的聊天，点 ikun 给你的安全入口链接，把 Key 填进去。ikun 验证通过后，这里的徽章会变成「已接入 API」。",
      ],
      link: { href: "https://platform.deepseek.com/api_keys", label: "去 DeepSeek 开放平台创建 API Key" },
    };
  }
  if (
    name === "claude" ||
    name === "grok" ||
    name.includes("seedance") ||
    name.includes("视频")
  ) {
    const label = name === "claude" ? "Claude（写作担当）" : "视频担当（视频模型）";
    if (demo) {
      return {
        text: `${label}通过你自己的 API 接口接入（演示占位符）：接口地址填 {{YOUR_API_BASE_URL}}，密钥填 {{YOUR_API_KEY}}，通过安全入口存入保险库，不要把真密钥写进代码或发到聊天里。`,
      };
    }
    if (member.apiStatus === "connected_api") {
      return {
        text: `${label}已经通过你自己的接口（{{YOUR_API_BASE_URL}}）接入 API，可以直接派活了。以后想更换 Key，回到与 ikun 的聊天里点安全入口链接重新填入即可。`,
      };
    }
    return {
      text: `${label}走你自己的接口接入：在你的模型服务商后台创建一个 Key，再回到与 ikun 的聊天里点安全入口链接把 Key 填进去，ikun 验证通过后，这里的徽章会变成「已接入 API」。`,
    };
  }
  switch (member.apiStatus) {
    case "connected":
      return { text: "已接入，无需 Key。" };
    case "connected_api":
      return { text: "已接入 API，可以直接派活。如需更换 Key，回到与 ikun 的聊天里点安全入口链接重新填入。" };
    case "desktop":
      return { text: "不走 API，由 ikun 操作电脑端应用派活。" };
    default:
      return {
        text: "还没接入 API。先在对方平台创建 API Key，再回到与 ikun 的聊天里点安全入口链接填入，验证通过后徽章会变成「已接入 API」。",
      };
  }
}

function ApiGuide({ teammates, demo = false }: { teammates: Teammate[]; demo?: boolean }) {
  return (
    <div className="space-y-4">
      <div
        role="alert"
        className="flex gap-2.5 rounded-2xl px-4 py-3.5 text-sm leading-relaxed font-medium"
        style={{ background: "var(--danger-bg)", color: "var(--danger-text)" }}
      >
        <WarningIcon />
        <p>
          不要把 API Key 粘贴到这个页面里，也不要直接发到聊天里。只能填进 ikun
          给你的安全入口——Key 存放在安全保险库中，不会显示在控制台里。
        </p>
      </div>

      {teammates.map((member) => {
        const guide = apiGuideFor(member, demo);
        return (
          <section
            key={member.id}
            aria-label={`${member.name} 的接入方式`}
            className="rounded-2xl border border-[var(--border)] p-4"
          >
            <div className="flex items-center gap-3">
              <Character
                name={member.name}
                hairStyle={member.hairStyle}
                hairColor={member.hairColor}
                shirtColor={member.shirtColor}
                offline={!member.online}
                className="h-auto w-14 shrink-0"
              />
              <div className="min-w-0">
                <p className="font-bold break-words">
                  {member.name}
                  {member.role && <span className="font-normal text-[var(--dim)]"> · {member.role}</span>}
                </p>
                <p className="mt-1">
                  <ApiStatusBadge status={member.apiStatus} />
                </p>
              </div>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">{guide.text}</p>
            {guide.steps && (
              <ol className="mt-2.5 list-decimal space-y-2 pl-5 text-sm leading-relaxed">
                {guide.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            )}
            {guide.link && (
              <a
                href={guide.link.href}
                target="_blank"
                rel="noreferrer"
                className="mt-3.5 inline-flex items-center gap-1.5 rounded-full bg-[var(--badge-bg)] px-3.5 py-2 text-sm font-semibold text-[var(--badge-text)]"
              >
                {guide.link.label}
                <svg
                  viewBox="0 0 24 24"
                  className="h-3.5 w-3.5"
                  aria-hidden="true"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M7 17 17 7M9 7h8v8" />
                </svg>
              </a>
            )}
          </section>
        );
      })}
    </div>
  );
}

export function App() {
  const queryClient = useQueryClient();
  // 演示模式（脱敏演示版）：开启后只显示 demo.ts 里的编造示例，
  // 真实任务/群聊不读、不显示、不改动；关闭即恢复。网址带 #demo
  // 打开时直接进演示模式，方便截图分享工作流。
  const [demo, setDemo] = useState(
    () => typeof window !== "undefined" && window.location.hash.includes("demo"),
  );
  const [demoTeammates, setDemoTeammates] = useState(() =>
    DEMO_TEAMMATES.map((member) => ({ ...member })),
  );
  const [demoTasks, setDemoTasks] = useState<Task[]>(() =>
    DEMO_TASKS.map((task) => ({ ...task })),
  );
  const state = useQuery({
    queryKey: ["state"],
    queryFn: () => api.getState({}),
    enabled: !demo,
  });
  const invalidate = useCallback(
    () => queryClient.invalidateQueries({ queryKey: ["state"] }),
    [queryClient],
  );

  const [apiSheetOpen, setApiSheetOpen] = useState(false);
  const [taskSheet, setTaskSheet] = useState<{ task: Task | null } | null>(null);
  const [teammateSheet, setTeammateSheet] = useState<{ teammate: Teammate | null } | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const [boosting, setBoosting] = useState(false);
  const [boostCount, setBoostCount] = useState(0);
  const [webglFailed, setWebglFailed] = useState(false);
  const resetViewRef = useRef<(() => void) | null>(null);
  const [confirmDeleteTaskId, setConfirmDeleteTaskId] = useState<number | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(timer);
  }, [toast]);

  const showToast = (text: string) => setToast({ id: Date.now(), text });

  const boost = useMutation({
    mutationFn: () => api.setAllOnline({}),
    onSuccess: () => {
      setBoosting(true);
      setBoostCount((count) => count + 1);
      showToast("全员已上线，干劲拉满！");
      setTimeout(() => setBoosting(false), 1600);
    },
    onError: (error) => showToast(errorText(error)),
    onSettled: invalidate,
  });

  const toggleTask = useMutation({
    mutationFn: (task: Task) =>
      api.setTaskStatus({ id: task.id, status: task.status === "open" ? "done" : "open" }),
    onSuccess: (_data, task) =>
      showToast(task.status === "open" ? "任务已完成，干得漂亮！" : "任务已恢复为进行中"),
    onError: (error) => showToast(errorText(error)),
    onSettled: invalidate,
  });

  const deleteTask = useMutation({
    mutationFn: (id: number) => api.deleteTask({ id }),
    onSuccess: () => {
      setConfirmDeleteTaskId(null);
      showToast("任务已删除");
    },
    onError: (error) => showToast(errorText(error)),
    onSettled: invalidate,
  });

  const handleBoost = () => {
    if (!demo) {
      boost.mutate();
      return;
    }
    setDemoTeammates((current) => current.map((member) => ({ ...member, online: true })));
    setBoosting(true);
    setBoostCount((count) => count + 1);
    showToast("演示模式：全员已上线（示例状态）");
    setTimeout(() => setBoosting(false), 1600);
  };

  const handleToggleTask = (task: Task) => {
    if (!demo) {
      toggleTask.mutate(task);
      return;
    }
    setDemoTasks((current) =>
      current.map((item) =>
        item.id === task.id
          ? {
              ...item,
              status: item.status === "open" ? ("done" as const) : ("open" as const),
              completedAt: item.status === "open" ? new Date().toISOString() : null,
            }
          : item,
      ),
    );
    showToast(task.status === "open" ? "演示任务已完成" : "演示任务已恢复为进行中");
  };

  const handleDeleteTask = (id: number) => {
    if (!demo) {
      deleteTask.mutate(id);
      return;
    }
    setDemoTasks((current) => current.filter((item) => item.id !== id));
    setConfirmDeleteTaskId(null);
    showToast("演示任务已删除（真实数据不受影响）");
  };

  const data = state.data;
  const restricted = data?.restricted ?? false;
  // 身份确认前（加载中 / 访客）只用通用标题，避免真实姓名首屏闪现；
  // 服务端确认是 CEO 本人（返回真实数据且非 restricted）后才显示。
  const ownerConfirmed = !!data && !restricted;
  // 访客（非 CEO 本人）读不到真实数据：服务端返回 restricted，
  // 页面自动切到演示模式，只展示示例工作流。
  useEffect(() => {
    if (restricted && !demo) setDemo(true);
  }, [restricted, demo]);
  const tasks: Task[] = demo ? demoTasks : (data?.tasks ?? []);
  const teammates: Teammate[] = demo
    ? demoTeammates.map((member) => ({
        ...member,
        openTaskCount: demoTasks.filter(
          (task) => task.teammateId === member.id && task.status === "open",
        ).length,
      }))
    : (data?.teammates ?? []);
  const onlineCount = teammates.filter((member) => member.online).length;
  const openCount = tasks.filter((task) => task.status === "open").length;
  const doneCount = tasks.length - openCount;
  const teammateName = (id: number | null) =>
    teammates.find((member) => member.id === id)?.name ?? "未指派";
  const notConnected = teammates.filter((member) => member.apiStatus === "not_connected");

  // Stable callbacks so the memoized 3D office doesn't re-render (or
  // reset its camera) when unrelated UI — e.g. group chat — updates.
  const handleSelectTeammate = useCallback(
    (id: number) => {
      const member = teammates.find((m) => m.id === id);
      if (member) setTeammateSheet({ teammate: member });
    },
    [teammates],
  );
  const handleWebglFallback = useCallback(() => setWebglFailed(true), []);

  return (
    <div
      className="min-h-screen text-[var(--text)]"
      style={{
        background: "linear-gradient(180deg, var(--bg-grad-a) 0%, var(--bg-grad-b) 55%, var(--bg-grad-b) 100%)",
      }}
    >
      <SafeAreaTopScrim backgroundColor="var(--bg-grad-a)" />

      <main className="mx-auto w-full max-w-5xl px-4 sm:px-5">
        {/* header */}
        <header className="flex items-end justify-between pt-6 pb-2">
          <div>
            <h1 className="text-[26px] leading-tight font-bold tracking-tight">
              {demo || !ownerConfirmed ? "AI 团队工作台" : "你的工作台"}
            </h1>
            <p className="mt-0.5 text-sm text-[var(--dim)]">
              {demo
                ? "演示模式 · 示例数据 · 3D 办公室"
                : "3D 办公室 · 点一位队友查看详情"}
            </p>
          </div>
          <p className="flex items-center gap-1.5 pb-1 text-sm text-[var(--dim)]">
            <span
              className="inline-block h-2.5 w-2.5 rounded-full"
              style={{ background: onlineCount > 0 ? "var(--online)" : "var(--offline)" }}
            />
            {onlineCount > 0 ? `${onlineCount} 位队友在线` : "暂时没人在线"}
          </p>
        </header>

        {/* 演示模式开关：开启后真实任务与群聊全部隐藏，只看示例工作流 */}
        <div className="mt-3 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            aria-pressed={demo}
            aria-label={demo ? "关闭演示模式，恢复真实数据" : "开启演示模式，查看脱敏示例"}
            onClick={() => {
              if (restricted) {
                showToast("访客只能看演示示例，真实数据只有 CEO 本人能看");
                return;
              }
              setDemo((current) => !current);
              setConfirmDeleteTaskId(null);
              showToast(
                demo
                  ? "已关闭演示模式，恢复真实数据"
                  : "演示模式已开启：下面全是示例，真实任务和群聊已隐藏",
              );
            }}
            className="rounded-full px-4 py-2 text-sm font-bold shadow-sm"
            style={
              demo
                ? { background: "#f59e0b", color: "#451a03" }
                : { background: "var(--surface)", color: "var(--accent)" }
            }
          >
            {restricted
              ? "🎬 演示模式（访客只能看示例）"
              : demo
                ? "🎬 演示模式开启中 · 点此关闭"
                : "🎬 演示模式（脱敏示例）"}
          </button>
          {demo && (
            <p className="min-w-0 flex-1 text-sm text-[var(--dim)]" role="status">
              任务板和群聊都是编造的示例，真实记录已隐藏；演示里的编辑只改示例，不动真实数据。
            </p>
          )}
        </div>

        {(demo || ownerConfirmed) && (
          <GroupChat teammates={teammates} onTaskCreated={invalidate} demo={demo} />
        )}

        {!demo && state.isPending && (
          <p className="py-20 text-center text-[var(--dim)]">正在打开工作台…</p>
        )}
        {!demo && state.isError && (
          <div className="py-20 text-center">
            <p className="mb-4 text-[var(--dim)]">工作台没打开，{errorText(state.error)}</p>
            <button
              type="button"
              onClick={() => state.refetch()}
              className="rounded-full bg-[var(--accent)] px-5 py-2.5 font-semibold text-[var(--on-accent)]"
            >
              重新打开
            </button>
          </div>
        )}

        {(demo || data) && (
          <>
            {!webglFailed ? (
              <>
                {/* 3D office */}
                <section
                  aria-label="3D 办公室"
                  className="relative mt-3 h-[54dvh] max-h-[620px] min-h-[400px] overflow-hidden rounded-[28px] shadow-lg ring-1 ring-black/5 sm:h-[62dvh]"
                >
                  <Office3D
                    teammates={teammates}
                    boostCount={boostCount}
                    onSelect={handleSelectTeammate}
                    onFallback={handleWebglFallback}
                    resetRef={resetViewRef}
                  />
                  <p className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-full bg-white/85 px-3 py-1.5 text-xs font-medium whitespace-nowrap text-[#33526b] shadow-sm backdrop-blur-sm">
                    拖动旋转 · 双指缩放 · 点队友编辑
                  </p>
                  <div className="absolute top-3 right-3 z-10 flex gap-2">
                    <button
                      type="button"
                      onClick={() => resetViewRef.current?.()}
                      className="rounded-full bg-white/90 px-3.5 py-2 text-sm font-semibold text-[#2456e6] shadow backdrop-blur-sm"
                    >
                      重置视角
                    </button>
                    <button
                      type="button"
                      onClick={() => setTeammateSheet({ teammate: null })}
                      className="rounded-full bg-[#2456e6]/95 px-3.5 py-2 text-sm font-semibold text-white shadow backdrop-blur-sm"
                    >
                      + 添加队友
                    </button>
                  </div>
                </section>

        {/* API connection entry */}
        <button
          type="button"
          onClick={() => setApiSheetOpen(true)}
          disabled={!demo && !data}
          className="mx-auto mt-4 flex w-full max-w-3xl items-center gap-3 rounded-2xl bg-[var(--accent)] px-4 py-3.5 text-left text-[var(--on-accent)] shadow-md disabled:opacity-60"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/20">
            <PlugIcon />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-base font-bold">接入 API</span>
            <span className="block text-sm leading-snug opacity-85">
              {!demo && !data
                ? "看看每位队友怎么接"
                : notConnected.length > 0
                  ? `${notConnected.map((member) => member.name).join("、")} 还没接入，点这里看怎么接`
                  : "队友都已就绪，点这里查看接入方式"}
            </span>
          </span>
          <svg
            viewBox="0 0 24 24"
            className="h-5 w-5 shrink-0 opacity-85"
            aria-hidden="true"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m9 5 7 7-7 7" />
          </svg>
        </button>

                {/* teammate status chips */}
                <section aria-label="队友状态" className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {teammates.map((member) => (
                    <button
                      key={member.id}
                      type="button"
                      aria-label={`编辑队友 ${member.name}`}
                      onClick={() => setTeammateSheet({ teammate: member })}
                      className="rounded-2xl bg-[var(--surface)] p-3.5 text-left shadow-sm"
                    >
                      <span className="flex items-center gap-1.5">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ background: member.online ? "var(--online)" : "var(--offline)" }}
                        />
                        <span className="font-bold break-words">{member.name}</span>
                        {member.role && (
                          <span className="text-sm break-words text-[var(--dim)]">· {member.role}</span>
                        )}
                      </span>
                      <span className="mt-1.5 block text-sm break-words text-[var(--dim)]">
                        {member.online ? member.statusText : `离线 · ${member.statusText}`}
                      </span>
                      <span className="mt-2 flex flex-wrap items-center gap-1.5">
                        <ApiStatusBadge status={member.apiStatus} />
                        {member.openTaskCount > 0 && (
                          <span className="rounded-full bg-[var(--badge-bg)] px-2.5 py-1 text-xs font-medium text-[var(--badge-text)]">
                            手头 {member.openTaskCount} 个活
                          </span>
                        )}
                      </span>
                    </button>
                  ))}
                </section>
              </>
            ) : (
              <>
                <p className="mt-3 rounded-2xl bg-[var(--warn-bg)] px-4 py-3 text-sm font-medium text-[var(--warn-text)]">
                  当前设备不支持 WebGL，3D 办公室打不开，已切换到 2D 视图，功能照常可用。
                </p>
        {/* API connection entry */}
        <button
          type="button"
          onClick={() => setApiSheetOpen(true)}
          disabled={!demo && !data}
          className="mx-auto mt-4 flex w-full max-w-3xl items-center gap-3 rounded-2xl bg-[var(--accent)] px-4 py-3.5 text-left text-[var(--on-accent)] shadow-md disabled:opacity-60"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/20">
            <PlugIcon />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-base font-bold">接入 API</span>
            <span className="block text-sm leading-snug opacity-85">
              {!demo && !data
                ? "看看每位队友怎么接"
                : notConnected.length > 0
                  ? `${notConnected.map((member) => member.name).join("、")} 还没接入，点这里看怎么接`
                  : "队友都已就绪，点这里查看接入方式"}
            </span>
          </span>
          <svg
            viewBox="0 0 24 24"
            className="h-5 w-5 shrink-0 opacity-85"
            aria-hidden="true"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m9 5 7 7-7 7" />
          </svg>
        </button>

            {/* teammate grid */}
            <section aria-label="队友" className="grid grid-cols-2 gap-x-3 gap-y-9 pt-4 sm:gap-x-10">
              {teammates.map((member, index) => (
                <div key={member.id} className="flex flex-col items-center text-center">
                  <button
                    type="button"
                    aria-label={`编辑队友 ${member.name}`}
                    onClick={() => setTeammateSheet({ teammate: member })}
                    className="relative block w-full max-w-[176px] cursor-pointer sm:max-w-[200px]"
                  >
                    <span
                      className={`block ${boosting ? "desk-boost" : member.online ? "desk-bob" : ""}`}
                      style={{ animationDelay: `${index * 0.45}s` }}
                    >
                      <Character
                        name={member.name}
                        hairStyle={member.hairStyle}
                        hairColor={member.hairColor}
                        shirtColor={member.shirtColor}
                        offline={!member.online}
                        className="h-auto w-full"
                      />
                    </span>
                    <span className="absolute top-1 right-1 flex h-7 w-7 items-center justify-center rounded-full bg-[var(--surface-soft)] text-[var(--dim)] shadow-sm">
                      <PencilIcon />
                    </span>
                  </button>
                  <p className="mt-1 inline-flex max-w-full items-center gap-1 rounded-full bg-[var(--surface)] px-3 py-1.5 text-[13px] whitespace-nowrap shadow-sm sm:gap-1.5 sm:px-3.5 sm:text-sm">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ background: member.online ? "var(--online)" : "var(--offline)" }}
                    />
                    <span className="font-bold">{member.name}</span>
                    {member.role && <span className="text-[var(--dim)]">· {member.role}</span>}
                  </p>
                  <p className="mt-2">
                    <ApiStatusBadge status={member.apiStatus} />
                  </p>
                  <p className="mt-2 min-h-5 px-1 text-sm text-[var(--dim)]">
                    {member.online ? member.statusText : `离线 · ${member.statusText}`}
                  </p>
                  {member.openTaskCount > 0 && (
                    <p className="mt-1.5 rounded-full bg-[var(--badge-bg)] px-2.5 py-0.5 text-xs font-medium text-[var(--badge-text)]">
                      手头 {member.openTaskCount} 个活
                    </p>
                  )}
                </div>
              ))}

              {/* add teammate tile */}
              <div className="flex flex-col items-center text-center">
                <button
                  type="button"
                  onClick={() => setTeammateSheet({ teammate: null })}
                  className="flex aspect-[200/168] w-full max-w-[176px] flex-col sm:max-w-[200px] items-center justify-center gap-2 rounded-3xl border-2 border-dashed border-[var(--border)] text-[var(--dim)]"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--surface-soft)] text-2xl leading-none shadow-sm">
                    +
                  </span>
                  <span className="text-sm font-medium">添加队友</span>
                </button>
                <p className="mt-2 text-sm text-[var(--dim)]">新伙伴入座</p>
              </div>
            </section>

              </>
            )}

            {/* task board */}
            <section aria-label="任务板" className="mx-auto mt-10 w-full max-w-3xl">
              <div className="mb-3 flex items-baseline justify-between">
                <h2 className="text-xl font-bold">任务板</h2>
                <p className="text-sm text-[var(--dim)]">
                  进行中 {openCount} · 已完成 {doneCount}
                </p>
              </div>

              {tasks.length === 0 ? (
                <div className="rounded-2xl bg-[var(--surface-soft)] px-5 py-8 text-center text-[var(--dim)] shadow-sm">
                  任务板空空的，点下面「派个活」给队友安排第一件事。
                </div>
              ) : (
                <ul className="space-y-3">
                  {tasks.map((task) => {
                    const assignee = teammates.find((member) => member.id === task.teammateId);
                    const confirming = confirmDeleteTaskId === task.id;
                    return (
                      <li
                        key={task.id}
                        className="flex items-start gap-3 rounded-2xl bg-[var(--surface)] p-4 shadow-sm"
                      >
                        <button
                          type="button"
                          aria-label={
                            task.status === "open"
                              ? `标记完成：${task.title}`
                              : `恢复进行中：${task.title}`
                          }
                          onClick={() => handleToggleTask(task)}
                          className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2"
                          style={{
                            borderColor: task.status === "done" ? "var(--online)" : "var(--border)",
                            background: task.status === "done" ? "var(--online)" : "transparent",
                            color: "#fff",
                          }}
                        >
                          {task.status === "done" && (
                            <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M4.5 12.5 9.5 17.5 19.5 6.5" />
                            </svg>
                          )}
                        </button>
                        <div className="min-w-0 flex-1">
                          <p
                            className={`font-medium break-words ${
                              task.status === "done" ? "text-[var(--dim)] line-through" : ""
                            }`}
                          >
                            {task.title}
                          </p>
                          {task.note && (
                            <p className="mt-1 text-sm break-words text-[var(--dim)]">{task.note}</p>
                          )}
                          <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[var(--dim)]">
                            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--badge-bg)] px-2 py-0.5 font-medium text-[var(--badge-text)]">
                              <span
                                className="h-1.5 w-1.5 rounded-full"
                                style={{
                                  background: assignee?.online ? "var(--online)" : "var(--offline)",
                                }}
                              />
                              {teammateName(task.teammateId)}
                            </span>
                            <span>{task.status === "open" ? "进行中" : "已完成"}</span>
                          </p>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          {confirming ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleDeleteTask(task.id)}
                                className="rounded-full bg-red-500 px-3 py-1 text-sm font-semibold text-white"
                              >
                                确认删除
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteTaskId(null)}
                                className="px-3 py-1 text-sm text-[var(--dim)]"
                              >
                                取消
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                aria-label={`编辑任务：${task.title}`}
                                onClick={() => setTaskSheet({ task })}
                                className="px-2 py-1 text-sm font-medium text-[var(--accent)]"
                              >
                                编辑
                              </button>
                              <button
                                type="button"
                                aria-label={`删除任务：${task.title}`}
                                onClick={() => setConfirmDeleteTaskId(task.id)}
                                className="px-2 py-1 text-sm text-[var(--dim)]"
                              >
                                删除
                              </button>
                            </>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <p className="mt-10 px-2 text-center text-xs leading-relaxed text-[var(--dim)]">
              接入状态以每位队友的徽章为准；标着「未接入 API」的队友暂时还不能通过 API
              派活，点上方「接入 API」看怎么接。
            </p>
          </>
        )}

        {/* bottom action bar */}
        <div className="sticky bottom-0 mx-auto mt-6 w-full max-w-3xl pb-safe">
          <div
            className="flex gap-3 pt-12 pb-4"
            style={{
              background:
                "linear-gradient(180deg, transparent 0%, var(--bg-grad-b) 55%)",
            }}
          >
            <button
              type="button"
              onClick={handleBoost}
              disabled={boost.isPending || (!demo && !data)}
              className="flex shrink-0 items-center gap-1.5 rounded-2xl bg-[var(--surface)] px-5 py-3.5 font-bold text-amber-600 shadow-md disabled:opacity-60"
            >
              <BoltIcon />
              全员加速
            </button>
            <button
              type="button"
              onClick={() => setTaskSheet({ task: null })}
              disabled={!demo && !data}
              className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] py-3.5 text-lg font-bold text-[var(--on-accent)] shadow-md disabled:opacity-60"
            >
              <PlayIcon />
              派个活
            </button>
          </div>
        </div>
      </main>

      {toast && (
        <div
          key={toast.id}
          role="status"
          className="toast-in fixed bottom-28 left-1/2 z-[60] -translate-x-1/2 rounded-full bg-[#1d2b3f] px-4 py-2.5 text-sm font-medium whitespace-nowrap text-white shadow-xl"
        >
          {toast.text}
        </div>
      )}

      {apiSheetOpen && (demo || data) && (
        <Sheet title="接入 API" onClose={() => setApiSheetOpen(false)}>
          <ApiGuide teammates={teammates} demo={demo} />
        </Sheet>
      )}

      {taskSheet && (demo || data) && (
        <Sheet
          title={taskSheet.task ? "编辑任务" : "派个活"}
          onClose={() => setTaskSheet(null)}
        >
          <TaskForm
            key={taskSheet.task?.id ?? "new"}
            task={taskSheet.task}
            teammates={teammates}
            demo={demo}
            onDemoSave={(payload) => {
              if (taskSheet.task) {
                const editingId = taskSheet.task.id;
                setDemoTasks((current) =>
                  current.map((item) => (item.id === editingId ? { ...item, ...payload } : item)),
                );
              } else {
                setDemoTasks((current) => [
                  {
                    id: Math.max(200, ...current.map((item) => item.id)) + 1,
                    ...payload,
                    status: "open" as const,
                    createdAt: new Date().toISOString(),
                    completedAt: null,
                  },
                  ...current,
                ]);
              }
            }}
            onClose={() => setTaskSheet(null)}
            onSaved={(text) => {
              setTaskSheet(null);
              showToast(text);
              invalidate();
            }}
          />
        </Sheet>
      )}

      {teammateSheet && (demo || data) && (
        <Sheet
          title={teammateSheet.teammate ? `编辑队友 · ${teammateSheet.teammate.name}` : "添加队友"}
          onClose={() => setTeammateSheet(null)}
        >
          <TeammateForm
            key={teammateSheet.teammate?.id ?? "new"}
            teammate={teammateSheet.teammate}
            demo={demo}
            onDemoSave={(payload) => {
              if (teammateSheet.teammate) {
                const editingId = teammateSheet.teammate.id;
                setDemoTeammates((current) =>
                  current.map((member) =>
                    member.id === editingId ? { ...member, ...payload } : member,
                  ),
                );
              } else {
                setDemoTeammates((current) => [
                  ...current,
                  {
                    id: Math.max(100, ...current.map((member) => member.id)) + 1,
                    ...payload,
                  },
                ]);
              }
            }}
            onDemoDelete={() => {
              const removingId = teammateSheet.teammate?.id;
              if (removingId == null) return;
              setDemoTeammates((current) =>
                current.filter((member) => member.id !== removingId),
              );
              setDemoTasks((current) =>
                current.map((task) =>
                  task.teammateId === removingId ? { ...task, teammateId: null } : task,
                ),
              );
            }}
            onClose={() => setTeammateSheet(null)}
            onSaved={(text) => {
              setTeammateSheet(null);
              showToast(text);
              invalidate();
            }}
          />
        </Sheet>
      )}
    </div>
  );
}

function TaskForm({
  task,
  teammates,
  onClose,
  onSaved,
  demo = false,
  onDemoSave,
}: {
  task: Task | null;
  teammates: Teammate[];
  onClose: () => void;
  onSaved: (toast: string) => void;
  demo?: boolean;
  onDemoSave?: (payload: {
    title: string;
    note: string;
    teammateId: number | null;
  }) => void;
}) {
  const [title, setTitle] = useState(task?.title ?? "");
  const [note, setNote] = useState(task?.note ?? "");
  const [teammateId, setTeammateId] = useState<string>(
    task?.teammateId != null ? String(task.teammateId) : teammates[0] ? String(teammates[0].id) : "",
  );
  const [error, setError] = useState("");

  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        title: title.trim(),
        note: note.trim(),
        teammateId: teammateId === "" ? null : Number(teammateId),
      };
      if (demo) {
        // 演示模式只改本地示例，绝不写入真实任务板。
        onDemoSave?.(payload);
        return { ok: true as const };
      }
      return task ? await api.updateTask({ id: task.id, ...payload }) : await api.addTask(payload);
    },
    onSuccess: () => {
      const name = teammates.find((member) => String(member.id) === teammateId)?.name;
      onSaved(task ? "任务已保存" : name ? `已派给 ${name}，开工！` : "任务已记到任务板");
    },
    onError: (err) => setError(errorText(err)),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) {
      setError("请先填写任务名");
      return;
    }
    setError("");
    save.mutate();
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label htmlFor="task-title" className={labelClass}>
          任务名
        </label>
        <input
          {...FIELDS.addTask.title}
          id="task-title"
          aria-label="任务名"
          placeholder="比如：写一篇小红书文案"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          className={inputClass}
        />
      </div>
      <div>
        <label htmlFor="task-assignee" className={labelClass}>
          指派给
        </label>
        <select
          id="task-assignee"
          aria-label="指派给"
          value={teammateId}
          onChange={(event) => setTeammateId(event.target.value)}
          className={inputClass}
        >
          <option value="">先不指派</option>
          {teammates.map((member) => (
            <option key={member.id} value={member.id}>
              {member.name}
              {member.role ? ` · ${member.role}` : ""}
              {member.online ? "" : "（离线）"}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="task-note" className={labelClass}>
          备注（可选）
        </label>
        <textarea
          {...FIELDS.addTask.note}
          id="task-note"
          aria-label="备注"
          placeholder="补充要求、截止时间、参考链接…"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          rows={3}
          className={`${inputClass} resize-none`}
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-500">
          {error}
        </p>
      )}
      <div className="flex gap-3 pt-1">
        <button
          type="button"
          onClick={onClose}
          className="rounded-2xl bg-[var(--badge-bg)] px-5 py-3 font-semibold text-[var(--badge-text)]"
        >
          取消
        </button>
        <button
          type="submit"
          disabled={save.isPending}
          className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] py-3 font-bold text-[var(--on-accent)] disabled:opacity-60"
        >
          <PlayIcon />
          {task ? "保存修改" : "派出去"}
        </button>
      </div>
    </form>
  );
}

function TeammateForm({
  teammate,
  onClose,
  onSaved,
  demo = false,
  onDemoSave,
  onDemoDelete,
}: {
  teammate: Teammate | null;
  onClose: () => void;
  onSaved: (toast: string) => void;
  demo?: boolean;
  onDemoSave?: (payload: {
    name: string;
    role: string;
    statusText: string;
    online: boolean;
    apiStatus: ApiStatus;
    hairStyle: HairStyle;
    hairColor: string;
    shirtColor: string;
  }) => void;
  onDemoDelete?: () => void;
}) {
  const [name, setName] = useState(teammate?.name ?? "");
  const [role, setRole] = useState(teammate?.role ?? "");
  const [statusText, setStatusText] = useState(teammate?.statusText ?? "空闲中");
  const [online, setOnline] = useState(teammate?.online ?? true);
  const [apiStatus, setApiStatus] = useState<ApiStatus>(teammate?.apiStatus ?? "not_connected");
  const [hairStyle, setHairStyle] = useState<HairStyle>(teammate?.hairStyle ?? "short");
  const [hairColor, setHairColor] = useState(teammate?.hairColor ?? "#2b2b30");
  const [shirtColor, setShirtColor] = useState(teammate?.shirtColor ?? "#1f6f5b");
  const [error, setError] = useState("");
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        name: name.trim(),
        role: role.trim(),
        statusText: statusText.trim(),
        online,
        apiStatus,
        hairStyle,
        hairColor,
        shirtColor,
      };
      if (demo) {
        onDemoSave?.(payload);
        return { ok: true as const };
      }
      return teammate
        ? await api.updateTeammate({ id: teammate.id, ...payload })
        : await api.addTeammate(payload);
    },
    onSuccess: () => onSaved(teammate ? "队友资料已保存" : `${name.trim()} 入座啦！`),
    onError: (err) => setError(errorText(err)),
  });

  const remove = useMutation({
    mutationFn: async () => {
      if (demo) {
        onDemoDelete?.();
        return { ok: true as const };
      }
      return await api.deleteTeammate({ id: teammate?.id ?? 0 });
    },
    onSuccess: () => onSaved(`${teammate?.name ?? "队友"} 已离席，任务保留在任务板`),
    onError: (err) => setError(errorText(err)),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      setError("请先填写队友名字");
      return;
    }
    setError("");
    save.mutate();
  };

  const swatches = (
    label: string,
    colors: string[],
    value: string,
    pick: (color: string) => void,
  ) => (
    <div>
      <span className={labelClass}>{label}</span>
      <div className="flex flex-wrap gap-2">
        {colors.map((color) => (
          <button
            key={color}
            type="button"
            aria-label={`${label} ${color}`}
            aria-pressed={value === color}
            onClick={() => pick(color)}
            className="h-9 w-9 rounded-full"
            style={{
              background: color,
              boxShadow:
                value === color
                  ? "0 0 0 2px var(--surface), 0 0 0 4.5px var(--accent)"
                  : "inset 0 0 0 1px rgba(0,0,0,0.12)",
            }}
          />
        ))}
      </div>
    </div>
  );

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="flex justify-center">
        <Character
          name={name}
          hairStyle={hairStyle}
          hairColor={hairColor}
          shirtColor={shirtColor}
          offline={!online}
          className="h-auto w-36"
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="mate-name" className={labelClass}>
            名字
          </label>
          <input
            {...FIELDS.addTeammate.name}
            id="mate-name"
            aria-label="队友名字"
            placeholder="比如：Muse"
            value={name}
            onChange={(event) => setName(event.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="mate-role" className={labelClass}>
            职责
          </label>
          <input
            {...FIELDS.addTeammate.role}
            id="mate-role"
            aria-label="职责"
            placeholder="比如：主理人"
            value={role}
            onChange={(event) => setRole(event.target.value)}
            className={inputClass}
          />
        </div>
      </div>
      <div>
        <label htmlFor="mate-status" className={labelClass}>
          当前状态
        </label>
        <input
          {...FIELDS.addTeammate.statusText}
          id="mate-status"
          aria-label="当前状态"
          placeholder="比如：空闲中"
          value={statusText}
          onChange={(event) => setStatusText(event.target.value)}
          className={inputClass}
        />
      </div>
      <div className="flex items-center justify-between rounded-xl border border-[var(--border)] px-3.5 py-2.5">
        <span className="flex items-center gap-2 text-sm font-medium">
          <span
            className="h-2.5 w-2.5 rounded-full"
            style={{ background: online ? "var(--online)" : "var(--offline)" }}
          />
          {online ? "在线" : "离线"}
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={online}
          aria-label="在线状态"
          onClick={() => setOnline((value) => !value)}
          className="relative h-8 w-14 shrink-0 rounded-full transition-colors"
          style={{ background: online ? "var(--online)" : "var(--offline)" }}
        >
          <span
            className="absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all"
            style={{ left: online ? "26px" : "4px" }}
          />
        </button>
      </div>
      <div>
        <label htmlFor="mate-api-status" className={labelClass}>
          接入状态
        </label>
        <select
          id="mate-api-status"
          aria-label="接入状态"
          value={apiStatus}
          onChange={(event) => setApiStatus(event.target.value as ApiStatus)}
          className={inputClass}
        >
          {API_STATUS_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <p className="mt-1.5 text-xs leading-relaxed text-[var(--dim)]">
          API Key 不要填在这里——通过聊天里的安全入口填入保险库，验证通过后 ikun
          会把状态改成「已接入 API」。
        </p>
      </div>
      <div>
        <span className={labelClass}>发型</span>
        <div className="grid grid-cols-4 gap-2">
          {HAIR_STYLES.map((style) => (
            <button
              key={style.value}
              type="button"
              aria-pressed={hairStyle === style.value}
              onClick={() => setHairStyle(style.value)}
              className="rounded-xl py-2.5 text-sm font-medium"
              style={
                hairStyle === style.value
                  ? { background: "var(--accent)", color: "var(--on-accent)" }
                  : { background: "var(--badge-bg)", color: "var(--badge-text)" }
              }
            >
              {style.label}
            </button>
          ))}
        </div>
      </div>
      {swatches("发色", HAIR_COLORS, hairColor, setHairColor)}
      {swatches("衣服颜色", SHIRT_COLORS, shirtColor, setShirtColor)}
      {error && (
        <p role="alert" className="text-sm text-red-500">
          {error}
        </p>
      )}
      <div className="flex gap-3 pt-1">
        <button
          type="button"
          onClick={onClose}
          className="rounded-2xl bg-[var(--badge-bg)] px-5 py-3 font-semibold text-[var(--badge-text)]"
        >
          取消
        </button>
        <button
          type="submit"
          disabled={save.isPending}
          className="flex-1 rounded-2xl bg-[var(--accent)] py-3 font-bold text-[var(--on-accent)] disabled:opacity-60"
        >
          {teammate ? "保存修改" : "请入座"}
        </button>
      </div>
      {teammate &&
        (confirmingDelete ? (
          <div className="flex items-center justify-center gap-3 pt-1 text-sm">
            <span className="text-[var(--dim)]">确定让 {teammate.name} 离席？</span>
            <button
              type="button"
              onClick={() => remove.mutate()}
              disabled={remove.isPending}
              className="rounded-full bg-red-500 px-3.5 py-1.5 font-semibold text-white disabled:opacity-60"
            >
              确认移除
            </button>
            <button
              type="button"
              onClick={() => setConfirmingDelete(false)}
              className="px-2 py-1.5 text-[var(--dim)]"
            >
              取消
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmingDelete(true)}
            className="mx-auto block px-3 py-1 text-sm text-red-500"
          >
            移除这位队友
          </button>
        ))}
    </form>
  );
}
