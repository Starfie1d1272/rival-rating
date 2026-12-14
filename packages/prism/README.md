# @rivalhub/prism

PRISM 2.0 七维选手画像。ESM，零运行时依赖，使用原生 JSON 模块。输入单个选手的累计事实，可在没有 RR、赛事数据库或完整参赛队列的环境中计算。

```ts
import { computePrism, mergePrismFacts } from '@rivalhub/prism';
import example from '@rivalhub/prism/spec/example.json' with { type: 'json' };

const facts = mergePrismFacts([example.facts]);
const nju = computePrism(facts);
const pro = computePrism(facts, 'PRO');
console.log(nju.scores.firepower, pro.scores.firepower); // 56.21621621621622, 80.4
```

已有累计事实可直接调用 `computePrism(facts, reference)`。上游按[规范](spec/prism-v2.md)提取每位选手每张地图的计数。只合并同一选手、互不重叠的记录。缺失字段直接省略。狙击来源完整且无狙杀时，三个计分计数都填 0。缺档案时省略 `zip`。

- `scores` 给出未取整的七维分数，`null` 表示无法计算。展示时用 `Math.floor(score + 0.5)`。
- `signals` 按公式顺序列出查表前的值，可用于核对经济调整与平滑。
- `details` 提供常驻展示值，`zip` 单独给出可选详情和实际覆盖量。
- 切换参照时对原始事实重新计算。包版本通过 Changesets 管理，结果中的 `version` 标识算法版本。

## 跨语言实现

[算法和数据字典](spec/prism-v2.md)及其引用的 JSON 随包分发。其他语言只需读取 `spec/`，按 [输入](spec/facts.schema.json) 和 [输出](spec/result.schema.json) 两份 Draft 2020-12 Schema 交换数据，并对照 [双参照样例](spec/example.json) 核对分数及中间值。

## 本地构建

在仓库根目录执行 `pnpm install --frozen-lockfile` 和 `pnpm --filter @rivalhub/prism build`。在包目录执行 `pnpm pack` 会自动构建 JS 和类型声明。
