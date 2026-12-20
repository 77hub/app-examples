# CalendarView 日历视图

零外部依赖的纯数据驱动日历组件，面向回款计划、合同到期提醒、交付排期、会议与值班安排等 ERP 场景设计。

- **零外部依赖**：内置时区安全的纯原生 `Date` 工具库（`date-utils.ts`），无需 `dayjs`/`date-fns`/`FullCalendar`，直接通过 `qw app check` 依赖白名单。
- **三视图无缝切换**：支持 `month`（标准 6×7 网格，区分本月/跨月日期并高亮今日）、`week`（7 列周视图）与 `day`（单日日程清单），以及上一周期 / 今天 / 下一周期切换。
- **区间懒加载友好**：每次切换视图或翻页触发 `onRangeChange({ start, end, startKey, endKey, view })`（内部自动去重），可直接用于按日期区间调用 `sdk.data.findMany`。
- **单日溢出折叠**：月视图单日事件超过 `maxVisiblePerDay`（默认 3 条）时展示 `+N 更多`，点击打开基于原生 `<dialog>` 的轻量弹窗查看全量日程（支持点击遮罩与 `Esc` 关闭）。

## 依赖安装

无需安装任何第三方日历库，仅需标准 ExtApp 模板内置的 `lucide-react`：

```sh
npm install lucide-react
```

基线要求：React 18+、TypeScript（兼容 `verbatimModuleSyntax`）、Tailwind CSS。

## Props 契约

### `CalendarViewProps<T extends CalendarEvent>`

| 属性 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `events` | `ReadonlyArray<T>` | 必填 | 事件列表（支持单日与跨多日事件） |
| `view` | `'month' \| 'week' \| 'day'` | - | 受控视图模式 |
| `defaultView` | `'month' \| 'week' \| 'day'` | `'month'` | 非受控初始视图 |
| `onViewChange` | `(view: CalendarViewMode) => void` | - | 视图切换回调 |
| `date` | `Date \| string` | - | 受控锚点日期 |
| `defaultDate` | `Date \| string` | 今天 | 非受控初始日期 |
| `onDateChange` | `(date: Date) => void` | - | 锚点日期变化回调 |
| `onRangeChange` | `(range: CalendarRange) => void` | - | 可见区间或视图变更时触发（已去重，适合懒加载） |
| `onEventClick` | `(event: T) => void` | - | 点击事件回调（推荐衔接 `sdk.nav.openRecord`） |
| `onDateClick` | `(date: Date, dateKey: string) => void` | - | 点击空白日期格回调（点击事件与 `+N 更多` 不冒泡触发） |
| `renderEvent` | `(event: T, ctx) => ReactNode` | 默认样式 | 自定义事件渲染槽位 |
| `maxVisiblePerDay` | `number` | `3` | 月视图单日最多直接显示的条数 |
| `weekStartsOn` | `0 \| 1` | `1` | 每周起始日（`1` 为周一，`0` 为周日） |
| `toolbarExtra` | `ReactNode` | - | 工具栏右侧扩展区域 |
| `loading` | `boolean` | `false` | 加载中遮罩 |
| `emptyDayText` | `string` | `'当天暂无日程安排'` | 日视图空态提示 |
| `className` | `string` | - | 外层容器扩展类名 |

## 使用示例

```tsx
import { useCallback, useState } from 'react';
import {
  CalendarView,
  type CalendarEvent,
  type CalendarRange,
} from './components/data-views/calendar';

interface PaymentScheduleEvent extends CalendarEvent {
  billId: string;
}

export function PaymentCalendarDemo({
  fetchByRange,
  openRecord,
}: {
  fetchByRange: (startKey: string, endKey: string) => Promise<PaymentScheduleEvent[]>;
  openRecord: (billId: string) => void;
}) {
  const [events, setEvents] = useState<PaymentScheduleEvent[]>([]);
  const [loading, setLoading] = useState(false);

  const handleRangeChange = useCallback(
    async (range: CalendarRange) => {
      setLoading(true);
      try {
        // range.startKey / range.endKey 为 YYYY-MM-DD，可直接作为服务端区间过滤参数
        const rows = await fetchByRange(range.startKey, range.endKey);
        setEvents(rows);
      } finally {
        setLoading(false);
      }
    },
    [fetchByRange],
  );

  return (
    <CalendarView
      events={events}
      loading={loading}
      maxVisiblePerDay={3}
      onRangeChange={handleRangeChange}
      onEventClick={(evt) => openRecord(evt.billId)}
      onDateClick={(_date, dateKey) => {
        console.log('Clicked date:', dateKey);
      }}
    />
  );
}
```

## 注意事项

1. **纯日期字符串避免时区漂移**：`date-utils.ts` 对 `YYYY-MM-DD` 字符串统一按本地零点构造 `Date`，避免原生 `new Date('2026-05-01')` 在非 UTC 时区偏移一天。
2. **月视图区间覆盖 6×7 网格**：`onRangeChange` 在月视图下返回的 `startKey`/`endKey` 包含首尾跨月可见格子，确保跨月单元格里的事件同样被拉取展示。
3. **弹窗无层级遮挡**：`+N 更多` 弹窗使用原生 `<dialog>` 的 `showModal()` 渲染到浏览器顶层（Top Layer），不受父级 `overflow: hidden` 或 `z-index` 上下文裁切。
