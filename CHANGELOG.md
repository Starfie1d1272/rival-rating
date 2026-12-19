# @rivalhub/rival-rating

## 0.3.1

### Patch Changes

- 发布标准编译 ESM 与 `.d.ts` 产物（`dist/index.{js,d.ts}` 与 `dist/weights/*.json`），移除源码入口；`src/index.ts` 默认权重改为具名 `const` 导出以消除根 `.d.ts` 对 `.json` 的引用，兼容显式 `resolveJsonModule: false` 的严格消费者。无公式或权重变更。

## 0.3.0

### Minor Changes

- 6704c78: 发布 provisional pro baseline fixtures：frozen-pro-baseline 单场绝对分模型的临时职业基线数据（rr-six-account-pro-baseline-v0），供下游（cs2-demo-analysis-kit）在无赛季聚合上下文时做单 demo 评分。

## 0.2.0

### Minor Changes

- Promote RR to the six-account model and clean up old intermediate exports.

  - Replace the old value-accounts v2 lite model with `computeRRSixAccounts` and `rrSixAccountsModel`.
  - Add the `RRSignals` six-account contract with MapControl, spatial Utility, and `strategicIsolationDeaths`.
  - Rename HLTV 2.0 baseline weights to `hltv-2-baseline-v1.json` and export them as `hltv2BaselineWeightsV1`.
  - Add conservative first-pass RR weight calibration with `score.base`, `score.scale`, per-round caps, lower non-Combat priors, and clutch shrinkage.
  - Improve PRISM no-signal handling with `hasSignal` and `availableSignalWeight`.

  Breaking changes:

  - Removed old public exports for `AccountSignalsV2`, `ValueAccountsWeights`, `RRResultV2`, `computeValueAccountsRR`, `computeLeagueMeanV2`, `valueAccountsV2LiteModel`, `rrWeightsV1`, and `rrValueAccountsV2Lite`.
  - Use `RRSignals`, `RRSixAccountWeights`, `RRSixAccountResult`, `computeRRSixAccounts`, `computeRRSixAccountMean`, `rrSixAccountsModel`, `hltv2BaselineWeightsV1`, and `rrSixAccountWeightsV1` instead.
