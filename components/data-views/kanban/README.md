# KanbanBoard 看板视图

基于 `@dnd-kit/core` 的纯数据驱动看板组件，面向商机阶段推进、项目任务流转、工单状态看板等 ERP 场景设计。

- **跨列拖拽防误触**：基于 `PointerSensor`（`activationConstraint: { distance: 6 }`）与 `DragOverlay`，区分普通点击与拖拽，点击卡片可直接穿透详情。
- **乐观更新 + 失败自动回滚**：`onMoveCard` 返回 `Promise` 时立刻乐观切换列并展示「同步中」状态；若后端审批/校验失败抛错，自动将卡片回滚回原列并在顶部弹出明确错误提示，避免界面与真实状态不一致。
- **列头自动统计与金额汇总**：自动计算每列卡片数（可选 `wipLimit` 超限高亮），支持通过 `sumField` 或 `summaryFormatter` 展示列金额/工时汇总。
- **零业务实体耦合**：不绑定任何具体租户、环境或业务对象，整目录拷贝即可使用（Copy-and-Own）。

## 依赖安装

本组件依赖 `@dnd-kit/core` 与图标库 `lucide-react`：

```sh
npm install @dnd-kit/core lucide-react
```

基线要求：React 18+、TypeScript（兼容 `verbatimModuleSyntax`）、Tailwind CSS。

## Props 契约

### `KanbanBoardProps<T extends KanbanCard>`

| 属性 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `columns` | `ReadonlyArray<KanbanColumn>` | 必填 | 分栏定义（ID、标题、色点、说明、WIP 上限、是否禁拖入） |
| `cards` | `ReadonlyArray<T>` | 必填 | 卡片数据列表 |
| `onMoveCard` | `(cardId, fromCol, toCol, card) => Promise<void> \| void` | - | 跨列移动回调；抛错或 reject 时自动回滚并提示错误 |
| `onMoveError` | `(error, context) => void` | - | 移动失败回滚后的附加错误回调（可用于上报或埋点） |
| `onCardClick` | `(card, column) => void` | - | 点击卡片回调（推荐衔接 `sdk.nav.openRecord`） |
| `renderCard` | `(card, context) => ReactNode` | 默认 ERP 卡片 | 自定义卡片渲染槽位 |
| `sumField` | `keyof T \| ((card: T) => number \| null \| undefined)` | - | 列头数值/金额汇总字段（采用分精度防浮点累加） |
| `summaryFormatter` | `(summary: KanbanColumnSummary<T>) => ReactNode` | - | 自定义列头汇总渲染 |
| `emptyColumnText` | `string` | `'暂无卡片，可拖拽至此'` | 空列提示文案 |
| `renderEmptyColumn` | `(column, isOver) => ReactNode` | - | 自定义空列占位内容 |
| `columnWidth` | `number` | `300` | 单列宽度（px） |
| `height` | `number \| string` | - | 固定高度（设置后每列内部独立纵向滚动） |
| `disabled` | `boolean` | `false` | 全局禁用拖拽 |
| `loading` | `boolean` | `false` | 加载中遮罩 |
| `className` | `string` | - | 外层容器扩展类名 |

## 使用示例

```tsx
import { useState } from 'react';
import {
  KanbanBoard,
  type KanbanCard,
  type KanbanColumn,
} from './components/data-views/kanban';

interface OpportunityCard extends KanbanCard {
  customerName: string;
}

const COLUMNS: KanbanColumn[] = [
  { id: 'lead', title: '初步接触', color: '#64748b' },
  { id: 'proposal', title: '方案报价', color: '#2563eb', wipLimit: 8 },
  { id: 'negotiation', title: '商务谈判', color: '#d97706' },
  { id: 'won', title: '赢单签约', color: '#10b981' },
];

export function OpportunityKanbanDemo({
  initialCards,
  updateStage,
  openRecord,
}: {
  initialCards: OpportunityCard[];
  updateStage: (id: string, targetStage: string) => Promise<void>;
  openRecord: (id: string) => void;
}) {
  const [cards, setCards] = useState<OpportunityCard[]>(initialCards);

  const handleMoveCard = async (
    cardId: string,
    _fromCol: string,
    toCol: string,
  ) => {
    // 若后端校验失败抛出 Error，KanbanBoard 会自动将卡片回滚到原列并展示错误条
    await updateStage(cardId, toCol);
    setCards((prev) =>
      prev.map((item) => (item.id === cardId ? { ...item, columnId: toCol } : item)),
    );
  };

  return (
    <KanbanBoard
      columns={COLUMNS}
      cards={cards}
      sumField="amount"
      summaryFormatter={({ total }) =>
        `¥ ${total.toLocaleString('zh-CN', { minimumFractionDigits: 2 })}`
      }
      height={560}
      onMoveCard={handleMoveCard}
      onCardClick={(card) => openRecord(card.id)}
    />
  );
}
```

## 注意事项

1. **列内防重复拖拽**：单张卡片在 `onMoveCard` Promise 未结束前处于 `isPending` 状态，期间自动禁止重复拖动该卡片，同时不影响其他卡片并发操作。
2. **自定义卡片点击与拖拽共存**：`PointerSensor` 已配置 `distance: 6` 阈值；若自定义 `renderCard` 内包含独立按钮，请在该按钮的 `onPointerDown` 与 `onClick` 上调用 `e.stopPropagation()`。
3. **只做跨列流转**：本组件聚焦状态/阶段跨列流转（不强依赖 `@dnd-kit/sortable`），保持依赖最小化与体积轻量化。
