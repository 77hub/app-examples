# GanttChart 甘特图

零外部依赖的纯数据驱动项目排期甘特图（左 WBS 树 + 右 Grid/SVG 时间轴），面向项目里程碑计划、生产排程、交付进度对比与依赖管理等 ERP 场景设计。

- **零外部依赖**：无需重型甘特图商业库，内置纯原生时间刻度引擎（`time-scale.ts`）与 SVG 依赖连线，直接通过 `qw app check` 依赖白名单。
- **单滚动容器精准对齐**：左侧 sticky WBS 层级树与右侧时间轴共享同一滚动视口，纵向滚动天然零延迟同步，支持层级折叠展开与一键展开/折叠。
- **4 档时间缩放 + 精致今日指示线**：支持 `day`（日）/ `week`（周）/ `month`（月）/ `quarter`（季）4 档双层刻度缩放与周末软色列带，表头支持圆角「今天」微徽标与 1.5px 半透明虚线及「定位今日」平滑滚动。
- **分层现代任务条、3px 基准对比与圆角依赖连线**：汇总行采用细深色顶横条 + 两端向下尖角括号（bracket cap），普通子任务采用低饱和语义色双层进度胶囊条 + 外部右侧微徽标/进度百分比，存在实际排期时以实际条为主条并在下方贴合 3px 计划基准虚线细条，支持双环光晕里程碑菱形、二次贝塞尔圆角正交 SVG 依赖连线（hover 联动高亮）与防视口溢出的悬浮详情卡片。
- **原生 Pointer Events 拖拽调期 + 乐观回滚**：开启 `editable` 后鼠标悬停任务条浮现细腻左右拖拽手柄，可拖拽主体平移排期或缩放工期；松手触发 `onTaskDatesChange` 并立即乐观更新，若后端校验失败抛错则自动回滚至原日期并顶部提示错误。

## 依赖安装

无需安装任何第三方甘特图包，仅需标准 ExtApp 模板内置的 `lucide-react`：

```sh
npm install lucide-react
```

基线要求：React 18+、TypeScript（兼容 `verbatimModuleSyntax`）、Tailwind CSS。

## Props 契约

### `GanttChartProps<T extends GanttTask>`

| 属性 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `tasks` | `ReadonlyArray<T>` | 必填 | 扁平任务列表，通过 `parentId` 自动组装 WBS 树 |
| `zoom` | `'day' \| 'week' \| 'month' \| 'quarter'` | - | 受控时间缩放档位 |
| `defaultZoom` | `'day' \| 'week' \| 'month' \| 'quarter'` | `'week'` | 非受控初始缩放档位 |
| `onZoomChange` | `(zoom: GanttZoomLevel) => void` | - | 缩放档位变化回调 |
| `rangeStart` / `rangeEnd` | `Date \| string` | 自动推导 | 显式时间轴范围；省略时自动根据任务起止并留白计算 |
| `editable` | `boolean` | `false` | 开启 Pointer Events 拖拽平移 / 边缘缩放工期 |
| `onTaskDatesChange` | `(taskId, { startDate, endDate }, task) => Promise<void> \| void` | - | 调期提交回调；抛错或 reject 时自动回滚并提示错误 |
| `onTaskDatesError` | `(error, context) => void` | - | 调期失败回滚后的附加错误回调 |
| `onTaskClick` | `(task: T) => void` | - | 点击左侧行或右侧条/里程碑回调（推荐衔接 `sdk.nav.openRecord`） |
| `renderTaskLabel` | `(task: T, depth: number) => ReactNode` | 默认 WBS 标题 | 自定义左侧任务名插槽 |
| `showDependencies` | `boolean` | `true` | 是否渲染前置依赖 SVG 折线箭头 |
| `showTodayLine` | `boolean` | `true` | 是否显示今日红线与「定位今日」按钮 |
| `defaultExpandedIds` | `ReadonlyArray<string>` | 全部展开 | 初始展开的父节点 ID 列表 |
| `sidebarWidth` | `number` | `290` | 左侧 WBS 树列宽（px） |
| `rowHeight` | `number` | `44` | 单行高度（px） |
| `height` | `number \| string` | `500` | 视口高度（不含工具栏） |
| `toolbarExtra` | `ReactNode` | - | 工具栏右侧扩展槽位 |
| `loading` | `boolean` | `false` | 加载中遮罩 |
| `emptyText` | `string` | `'暂无排期任务'` | 空态提示文案 |
| `className` | `string` | - | 外层容器扩展类名 |

## 使用示例

```tsx
import { useState } from 'react';
import {
  GanttChart,
  type GanttTask,
  type GanttTaskDates,
} from './components/data-views/gantt';

export function ProjectScheduleDemo({
  initialTasks,
  saveTaskDates,
  openRecord,
}: {
  initialTasks: GanttTask[];
  saveTaskDates: (taskId: string, dates: GanttTaskDates) => Promise<void>;
  openRecord: (taskId: string) => void;
}) {
  const [tasks, setTasks] = useState<GanttTask[]>(initialTasks);

  const handleDatesChange = async (taskId: string, dates: GanttTaskDates) => {
    // 若后端因依赖冲突或冻结期抛错，GanttChart 自动回滚时间条并展示顶部错误提示
    await saveTaskDates(taskId, dates);
    setTasks((prev) =>
      prev.map((item) =>
        item.id === taskId
          ? { ...item, startDate: dates.startDate, endDate: dates.endDate }
          : item,
      ),
    );
  };

  return (
    <GanttChart
      tasks={tasks}
      defaultZoom="week"
      editable
      height={520}
      onTaskDatesChange={handleDatesChange}
      onTaskClick={(task) => openRecord(task.id)}
    />
  );
}
```

## 注意事项

1. **闭区间日期语义**：`startDate` 与 `endDate` 均按包含当天计算（如 `2026-05-01` 至 `2026-05-01` 工期为 1 天），与常见 ERP 排期字段语义一致。
2. **依赖连线自动随折叠更新**：当前置任务或后置任务处于折叠隐藏状态时，对应 SVG 依赖线自动隐藏；展开后即时重绘。
3. **Pointer Capture 流畅拖拽**：拖拽基于浏览器原生 `setPointerCapture`，鼠标移出任务条仍可持续平滑拖动，且内置 `4px` 位移阈值防止点击误触发拖拽。
