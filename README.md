# dsh-theme-kit

DeepSeek Harness (DSH) 多主题视觉与用量统计套件，内置 5 套旗舰主题、原生蓝鲸主题 (`native`) 与全量用量看板：

- **5 套旗舰内置主题**：赤金红韵 (`crimson-vinyl`)、紫陌花开 (`violet-bloom`)、柳岸夏雨 (`willow-rain`)、秋林漫步 (`autumn-grove`)、雪原橇行 (`snow-sled`)；旧版主题 ID（如 `celadon-ink`、`meadow-soft`）会自动平滑迁移至 `willow-rain`。
- **原生蓝鲸主题 (`native`)**：保留宿主原生白/暗底色，使用深海蓝鲸图标与海蓝强调色；原生主题下不创建额外舞台角色/波浪与空 EQ canvas，仅保留输入框边角细枝底纹和清透气泡氛围。
- **独立槽位与外观调节**：主主题、氛围粒子 (`ambientTheme`)、输入框舞台 (`stageDecorTheme`)、图标 (`iconTheme`) 可分别选择 `follow` / `none` / `native` / 任一内置主题；支持 `paletteDepth` 20%–150% 配色深浅、「默认/强烈」对比度 (`contrast`) 与亮色/暗色/跟随系统 (`appearance`)。
- **全主题联动用量看板**：24 小时用量分布曲线、固定 3 个月可滑动每日用量热力图、15 日堆叠趋势图、自定义日期区间选择器、模型/供应商分布以及实时流式遥测胶囊，均随当前主主题与独立图标槽位自动换色。
- **完整视觉动效**：三层景深视差 Canvas 2D 环境粒子 (`ambientFx`)、输入框顶部 Q 版巡游小队与紫陌花开随机开花 (`eqDock`)、输入框弧顶与角落描点 (`composerDecor`)、侧栏双态工作区图标 (`workspaceVinyl`)、侧栏运行脉冲与主题图标 (`sidebarEq`)、主题发送/停止键 (`playStopBtn`)、低配流畅模式 (`lowSpecMode`) 与完成提示音 (`soundEnabled`)。
- **分组设置面板**：采用语义化折叠卡头、右侧独立操作区与收起态 `inert`/`aria-hidden`；开关、下拉与范围滑块在保存期间禁用并合并未确认 patch，卸载时以 keepalive 刷出。

## 安装与构建

```bash
npm test
```

`npm test` 会自动执行 `scripts/build.mjs`（编译 `themes/*` 为 `src/client/generated-themes.js`，以事务方式打包 `lib/index.js` 与 `lib/client.js`）及 `tests/verify.mjs` 全量自动化验收测试（含多时区 DST 回归、CSS LRU/对比度、构建哈希幂等、设置面板与 ambient 定时器行为测试）。

单独构建可执行：

```bash
node scripts/build.mjs
node tests/verify.mjs
```

## 运行时产物

- `lib/index.js`：Host ESM 入口（配置读写、统计聚合、更新检查与 diag）。
- `lib/client.js`：DSH 浏览器端预构建产物，包含主题引擎、氛围引擎、DOM 增强、遥测胶囊、设置卡与统计看板。
- `src/client/generated-themes.js`：由主题 JSON/CSS/JS 自动生成，请勿手动修改。

当前版本：`1.1.2`。
