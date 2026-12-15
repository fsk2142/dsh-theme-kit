# dsh-theme-kit

DeepSeek Harness (DSH) 多主题视觉套件，与 `antigravity-theme-kit` 视觉与动效 100% 同步，内置 5 套旗舰主题与全量用量统计看板：

- **5 套旗舰内置主题**：赤金红韵 (`crimson-vinyl`)、紫陌花开 (`violet-bloom`)、柳岸夏雨 (`willow-rain`)、秋林漫步 (`autumn-grove`)、雪原橇行 (`snow-sled`)，并支持一键切回 DSH 原生主题 (`native`)；旧版主题 ID（如 `celadon-ink`、`meadow-soft`）会自动平滑迁移至 `willow-rain`。
- **全主题联动用量看板**：24 小时用量分布曲线、固定 3 个月可滑动每日用量热力图、15 日堆叠趋势图、自定义日期区间选择器、模型/供应商分布以及实时流式遥测胶囊，均随当前主题自动换色。
- **完整视觉动效**：三层景深视差 Canvas 2D 环境粒子 (`ambientFx`)、输入框顶部 Q 版 WebP 巡游小队与紫陌花开随机开花 (`eqDock`)、输入框弧顶与角落描点 (`composerDecor`)、侧栏双态工作区图标 (`workspaceVinyl`)、侧栏运行脉冲与主题图标 (`sidebarEq`)、主题发送/停止键 (`playStopBtn`)、低配流畅模式 (`lowSpecMode`) 与完成提示音 (`soundEnabled`)。

## 安装与构建

```bash
npm test
```

`npm test` 会自动执行 `scripts/build.mjs`（编译 `themes/*` 为 `src/client/generated-themes.js` 并打包 `lib/index.js` 与 `lib/client.js`）及 `tests/verify.mjs` 全量自动化验收测试（含多时区 DST 回归）。
