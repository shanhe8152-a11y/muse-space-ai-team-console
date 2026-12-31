// Widget: how many teammates are online, plus the open tasks on the board
// (task rows only at the large size, where titles have room to breathe).

import { useQuery } from "@tanstack/react-query";
import { widgetId } from "./spaceTarget";
import { Glance, WidgetFrame, useWidgetSize } from "./widget-kit";
import { api } from "./api";

function WidgetBody() {
  const size = useWidgetSize();
  const state = useQuery({ queryKey: ["state"], queryFn: () => api.getState({}) });
  const data = state.data;
  const teammates = data?.teammates ?? [];
  const tasks = data?.tasks ?? [];
  const online = teammates.filter((member) => member.online).length;
  const open = tasks.filter((task) => task.status === "open");
  const done = tasks.length - open.length;

  // 身份确认前（加载中 / 出错 / 访客）只用通用标题，避免真实姓名闪现；
  // 服务端确认是 CEO 本人（返回真实数据且非 restricted）后才显示。
  if (state.isPending) {
    return <Glance label="AI 团队工作台" value="–" caption="正在打开…" />;
  }
  if (data?.restricted) {
    return <Glance label="AI 团队工作台" value="演示模式" caption="示例数据" />;
  }
  if (state.isError || !data) {
    return <Glance label="AI 团队工作台" value="–" caption="暂时没打开，点进来看看" />;
  }
  return (
    <Glance
      label="你的工作台"
      value={`${online} 位在线`}
      caption={`进行中 ${open.length} · 已完成 ${done}`}
      rows={
        size === "large"
          ? open.slice(0, 3).map((task) => ({
              id: String(task.id),
              title:
                task.title.length > 18 ? `${task.title.slice(0, 18)}…` : task.title,
              detail:
                teammates.find((member) => member.id === task.teammateId)?.name ?? "未指派",
            }))
          : undefined
      }
    />
  );
}

export function Widget() {
  return (
    <WidgetFrame>
      <div data-widget={widgetId ?? "default"} style={{ display: "contents" }}>
        <WidgetBody />
      </div>
    </WidgetFrame>
  );
}
