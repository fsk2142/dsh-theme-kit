/*
 * dsh-theme-kit — 客户端 DOM 视觉增强与多主题运行时控制器
 *
 * 职责：
 * - 统一协调主题切换（5 套内置主题 + native）、明暗极性同步、8 项功能开关与 extras.js 动效生命周期
 * - 挂载输入框贴弧顶沿 + 边角氛围纹理（buildComposerDecorSvgs / syncComposerDecor）
 * - 增强侧栏工作区双态图标、运行中会话主题旋转图标、▶/❚❚ 播放停止键、思考/工具/代码块装饰
 * - 不替换 DSH 原生文案；仅处理主题装饰、图标与状态标记
 */

var dtkRuntimeConfig = Object.assign({}, DEFAULT_CONFIG);
var dtkActiveThemeId = 'crimson-vinyl';
var dtkActiveAmbientThemeId = 'crimson-vinyl';
var dtkActiveStageDecorThemeId = 'crimson-vinyl';
var dtkActiveIconThemeId = 'crimson-vinyl';
var dtkLastAppliedPaletteDepth = null;
var dtkLastAppliedAmbientId = null;
var dtkLastAppliedStageDecorId = null;
var dtkLastAppliedIconId = null;
var dtkResolvedMode = 'light';
var dtkThemeCtx = null;
var dtkSyncingTheme = false;
var dtkTokenDisposer = null;
var dtkStyleTag = null;
var dtkActiveExtrasId = null;
var dtkActiveExtrasDispose = null;
var dtkExtrasRegistered = false;
var dtkMediaQueryCleanup = null;
var dtkSoundEnabled = false;
var dtkDomRunning = false;
var dtkLiveStreaming = false;
var dtkWasStreaming = false;
var dtkCurrentSessionId = '';
var dtkObservedSessionId = '';
var dtkObservedSessionReady = false;
var dtkActiveSessionIds = [];
var dtkLastAppliedThemeId = null;
var dtkLastAppliedMode = null;
var dtkLastAppliedAppearance = null;
var dtkLastAppliedContrast = null;
var dtkLastAppliedFlagsSig = null;
var dtkLastAppliedDecorSig = null;
var dtkLastWatchedAppearance = null;
var dtkSyncCopyHookState = null;
function resetDtkSyncCache() {
	dtkLastAppliedThemeId = null;
	dtkLastAppliedMode = null;
	dtkLastAppliedAppearance = null;
	dtkLastAppliedContrast = null;
	if (typeof dtkLastAppliedPaletteDepth !== 'undefined') dtkLastAppliedPaletteDepth = null;
	if (typeof dtkLastAppliedAmbientId !== 'undefined') dtkLastAppliedAmbientId = null;
	if (typeof dtkLastAppliedStageDecorId !== 'undefined') dtkLastAppliedStageDecorId = null;
	if (typeof dtkLastAppliedIconId !== 'undefined') dtkLastAppliedIconId = null;
	dtkLastAppliedFlagsSig = null;
	dtkLastAppliedDecorSig = null;
	dtkLastWatchedAppearance = null;
	dtkLastHideOfficialCtx = null;
	dtkLastStreamingAttr = null;
	dtkObservedSessionId = '';
	dtkObservedSessionReady = false;
	dtkLastWorkspacePresent = null;
	if (typeof clearDtkCssCache === 'function') clearDtkCssCache();
}
var dtkLastWorkspacePresent = null;

function computeShouldHideOfficialCtx(cfg) {
	if (!cfg) return true;
	return cfg.capsuleEnabled !== false && cfg.statsEnabled !== false;
}

var dtkLastHideOfficialCtx = null;
function syncOfficialContextPill(hide) {
	try {
		var next = Boolean(hide);
		if (dtkLastHideOfficialCtx === next) return;
		dtkLastHideOfficialCtx = next;
		if (typeof document === 'undefined' || !document.documentElement) return;
		if (next) document.documentElement.setAttribute('data-dtk-hide-official-ctx', '1');
		else document.documentElement.removeAttribute('data-dtk-hide-official-ctx');
	} catch (_) {}
}

function detectHostPolarity(appearance) {
	if (appearance === 'light' || appearance === 'dark') return appearance;
	try {
		/* DSH 0.3 的权威极性来自主题快照（active.colorScheme 已把 system 解析为 light/dark） */
		var themeSvc = dtkThemeCtx && dtkThemeCtx.theme;
		if (themeSvc && typeof themeSvc.getTheme === 'function') {
			var snap = themeSvc.getTheme();
			var scheme = snap && snap.active && snap.active.colorScheme;
			if (scheme === 'light' || scheme === 'dark') return scheme;
		}
	} catch (_) {}
	try {
		if (typeof document !== 'undefined') {
			var root = document.documentElement;
			var body = document.body;
			var rootSrc = root && typeof root.getAttribute === 'function' ? root.getAttribute('data-ds-theme-source') : null;
			if (rootSrc === 'dark') return 'dark';
			if (body && typeof body.hasAttribute === 'function' && body.hasAttribute('data-ds-dark-theme')) return 'dark';
			if (root && root.classList && typeof root.classList.contains === 'function' && root.classList.contains('dark')) return 'dark';
			if (root && typeof root.getAttribute === 'function' && (root.getAttribute('data-theme') === 'dark' || root.getAttribute('data-color-mode') === 'dark')) return 'dark';
			if (body && body.classList && typeof body.classList.contains === 'function' && body.classList.contains('dark')) return 'dark';
			if (body && typeof body.getAttribute === 'function' && body.getAttribute('data-theme') === 'dark') return 'dark';
			if (rootSrc === 'light') return 'light';
			if (root && root.classList && typeof root.classList.contains === 'function' && root.classList.contains('light')) return 'light';
			if (root && typeof root.getAttribute === 'function' && root.getAttribute('data-theme') === 'light') return 'light';
			if (body && body.classList && typeof body.classList.contains === 'function' && body.classList.contains('light')) return 'light';
			if (body && typeof body.getAttribute === 'function' && body.getAttribute('data-theme') === 'light') return 'light';
			/* data-ds-theme-source 存在（包括 system）但 body 未带暗色属性：DSH 已解析为浅色 */
			if (root && typeof root.hasAttribute === 'function' && root.hasAttribute('data-ds-theme-source')) return 'light';
		}
		if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
			if (window.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark';
		}
	} catch (_) {}
	return 'light';
}

/* ==========================================================================
   输入框贴弧顶沿 + 边角氛围纹理（Canvas 高清离屏一次绘制 + 65ms 防抖 ResizeObserver）
   与 antigravity-theme-kit 视觉 100% 同步：外框圆弧精准镂空 + 5 套旗舰主题专属静置场景
   ========================================================================== */
  const cdMkRng = (seed) => {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  };

  // 按真实宽度 W 与外框圆角 boxR 动态生成起伏控制点：
  // 顶沿雪地从最左铺满到最右，两端沿外框渲染层圆弧（R_out = boxR + 3.5）向下弯曲并精确切合接触，绝不侵入框内或压住外框
  const cdTopRimY = (x, W, boxR, topPad = 14, bezel = 3.5) => {
    const rOut = boxR + bezel;
    const flatY = topPad - bezel; // 10.5px：外框光环顶沿
    if (x < boxR) {
      const dx = Math.min(rOut - 0.1, Math.max(0, boxR - x));
      return (topPad + boxR) - Math.sqrt(Math.max(0, rOut * rOut - dx * dx));
    }
    if (x > W - boxR) {
      const dx = Math.min(rOut - 0.1, Math.max(0, x - (W - boxR)));
      return (topPad + boxR) - Math.sqrt(Math.max(0, rOut * rOut - dx * dx));
    }
    return flatY;
  };

  const cdGenRidgePts = (W, seed, yMin, yMax, stepPx = 66, boxR = 22) => {
    const sh = Math.min(Math.max(16, boxR + 4), W * 0.22);
    const innerW = Math.max(20, W - sh * 2);
    const segs = Math.max(2, Math.round(innerW / stepPx));
    const r = cdMkRng(seed);
    const pts = [];
    const midY = (yMin + yMax) * 0.5;
    const amp = (yMax - yMin) * 0.5;
    for (let i = 0; i <= segs; i += 1) {
      const t = i / segs;
      const x = sh + t * innerW;
      let y;
      if (i === 0 || i === segs) {
        y = midY + (r() - 0.5) * amp * 0.35;
      } else {
        const alt = (i % 2 === 1 ? -1 : 1);
        y = midY + alt * amp * (0.55 + r() * 0.45);
      }
      pts.push([x, y]);
    }
    return { pts, sh, boxR };
  };

  const cdSampleRidgeY = (pts, sh, W, x, boxR = 22) => {
    const endX = 2;
    if (x <= sh) {
      const rim = cdTopRimY(x, W, boxR);
      const t = Math.max(0, Math.min(1, (x - endX) / Math.max(1, sh - endX)));
      const thick = (cdTopRimY(sh, W, boxR) - pts[0][1]) * Math.pow(t, 0.82);
      return rim - thick;
    }
    if (x >= W - sh) {
      const rim = cdTopRimY(x, W, boxR);
      const t = Math.max(0, Math.min(1, (W - endX - x) / Math.max(1, sh - endX)));
      const thick = (cdTopRimY(W - sh, W, boxR) - pts[pts.length - 1][1]) * Math.pow(t, 0.82);
      return rim - thick;
    }
    for (let i = 0; i < pts.length - 1; i += 1) {
      if (x >= pts[i][0] && x <= pts[i + 1][0]) {
        const t = (x - pts[i][0]) / Math.max(1e-3, pts[i + 1][0] - pts[i][0]);
        return pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t;
      }
    }
    return 4.5;
  };

  // 全宽铺满、贴合外框圆弧的起伏填充路径：底边逐点紧贴外框圆弧 R_out，顶脊在左右肩部随圆弧顺滑弯下收束到外弧接触点
  const cdTraceUndulatingFill = (ctx, pts, sh, W, boxR = 22) => {
    const endX = 2;
    const steps = 10;
    const leftRim0 = cdTopRimY(endX, W, boxR);
    ctx.beginPath();
    ctx.moveTo(endX, leftRim0);
    // 左肩顶脊：从外弧接触点 (endX, leftRim0) 随弧度向上增厚过渡到 pts[0]
    for (let i = 1; i <= steps; i += 1) {
      const x = endX + (sh - endX) * (i / steps);
      ctx.lineTo(x, cdSampleRidgeY(pts, sh, W, x, boxR));
    }
    for (let i = 0; i < pts.length - 1; i += 1) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[i + 1];
      ctx.quadraticCurveTo(x0, y0, (x0 + x1) * 0.5, (y0 + y1) * 0.5);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last[0], last[1]);
    // 右肩顶脊：从 last 随外弧顺滑弯下收束到右端外弧接触点 (W - endX, rightRim0)
    for (let i = 1; i <= steps; i += 1) {
      const x = (W - sh) + (sh - endX) * (i / steps);
      ctx.lineTo(x, cdSampleRidgeY(pts, sh, W, x, boxR));
    }
    // 底边回程：严格贴合外框圆弧 R_out（右圆弧 -> 顶部直边 -> 左圆弧）
    for (let i = steps - 1; i >= 0; i -= 1) {
      const x = (W - sh) + (sh - endX) * (i / steps);
      ctx.lineTo(x, cdTopRimY(x, W, boxR));
    }
    ctx.lineTo(sh, cdTopRimY(sh, W, boxR));
    for (let i = steps - 1; i >= 0; i -= 1) {
      const x = endX + (sh - endX) * (i / steps);
      ctx.lineTo(x, cdTopRimY(x, W, boxR));
    }
    ctx.closePath();
  };

  const cdTraceCrestStroke = (ctx, pts, sh, W, boxR = 22) => {
    const endX = 3;
    const steps = 10;
    ctx.beginPath();
    ctx.moveTo(endX, cdSampleRidgeY(pts, sh, W, endX, boxR));
    for (let i = 1; i <= steps; i += 1) {
      const x = endX + (sh - endX) * (i / steps);
      ctx.lineTo(x, cdSampleRidgeY(pts, sh, W, x, boxR));
    }
    for (let i = 0; i < pts.length - 1; i += 1) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[i + 1];
      ctx.quadraticCurveTo(x0, y0, (x0 + x1) * 0.5, (y0 + y1) * 0.5);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last[0], last[1]);
    for (let i = 1; i <= steps; i += 1) {
      const x = (W - sh) + (sh - endX) * (i / steps);
      ctx.lineTo(x, cdSampleRidgeY(pts, sh, W, x, boxR));
    }
  };

  const cdDrawFrostFern = (ctx, x, y, ang, len, depth, maxDepth = depth) => {
    if (depth <= 0 || len < 2.0) return;
    const x2 = x + Math.cos(ang) * len;
    const y2 = y + Math.sin(ang) * len;
    const prevAlpha = ctx.globalAlpha;
    // 越靠近外沿（depth 大）越清晰，向内梢部逐渐变淡柔和
    const fadeMul = 0.55 + 0.45 * (depth / Math.max(1, maxDepth));
    ctx.globalAlpha = prevAlpha * fadeMul;
    ctx.lineWidth = 0.36 + depth * 0.17;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.globalAlpha = prevAlpha;
    const steps = depth >= 3 ? 3 : 2;
    for (let i = 1; i <= steps; i += 1) {
      const t = i / (steps + 0.55);
      const bx = x + (x2 - x) * t;
      const by = y + (y2 - y) * t;
      const subLen = len * (0.45 - t * 0.12);
      cdDrawFrostFern(ctx, bx, by, ang - 0.65, subLen, depth - 1, maxDepth);
      cdDrawFrostFern(ctx, bx, by, ang + 0.65, subLen, depth - 1, maxDepth);
    }
    cdDrawFrostFern(ctx, x2, y2, ang + (depth % 2 ? 0.06 : -0.06), len * 0.54, depth - 1, maxDepth);
  };

  // 发丝级淡蓝微裂纹（穿插交叠在冬日冰晶霜蕨枝杈之间）
  const cdDrawIceCrack = (ctx, pts, d, alphaScale = 1) => {
    if (!pts || pts.length < 2) return;
    const n = pts.length - 1;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < n; i += 1) {
      const x0 = pts[i][0];
      const y0 = pts[i][1];
      const x1 = pts[i + 1][0];
      const y1 = pts[i + 1][1];
      const fade = (1 - (i / n) * 0.72) * alphaScale;
      ctx.strokeStyle = d
        ? `rgba(147, 210, 255, ${(0.34 * fade).toFixed(3)})`
        : `rgba(82, 148, 232, ${(0.28 * fade).toFixed(3)})`;
      ctx.lineWidth = Math.max(0.32, 0.56 - i * 0.09);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
    ctx.restore();
  };

  // 固定像素角落区域正圆微粒（对话框内部右上角 115px + 左下角 55px，浓度由外向内自然递减）
  // 秋日浅淡枯树枝与迷你沙棘果簇（低饱和微透明，不突兀）
  const cdDrawMapleTwig = (ctx, x, y, ang, len, depth, d, berryCols) => {
    if (depth <= 0 || len < 3.5) return;
    const x2 = x + Math.cos(ang) * len;
    const y2 = y + Math.sin(ang) * len;
    ctx.save();
    ctx.strokeStyle = d ? 'rgba(214,178,148,0.28)' : 'rgba(146,105,76,0.24)';
    ctx.lineWidth = 0.42 + depth * 0.14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo((x + x2) / 2 + Math.sin(ang) * 2.0, (y + y2) / 2 - Math.cos(ang) * 2.0, x2, y2);
    ctx.stroke();
    if (depth <= 2) {
      const berries = depth === 2 ? [[0, 0], [2.4, -1.6]] : [[0, 0]];
      berries.forEach(([bx, by], idx) => {
        ctx.fillStyle = berryCols[(depth + idx) % berryCols.length];
        ctx.globalAlpha = d ? 0.42 : 0.48;
        ctx.beginPath();
        ctx.arc(x2 + bx, y2 + by, depth === 2 ? 1.55 : 1.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,250,240,0.55)';
        ctx.beginPath();
        ctx.arc(x2 + bx - 0.4, y2 + by - 0.4, 0.42, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    ctx.restore();
    cdDrawMapleTwig(ctx, x2, y2, ang - 0.50, len * 0.64, depth - 1, d, berryCols);
    cdDrawMapleTwig(ctx, x2, y2, ang + 0.46, len * 0.58, depth - 1, d, berryCols);
  };

  const cdDrawWillowLeaf = (ctx, x, y, ang, len, wid, d, alpha = 1) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.globalAlpha *= alpha;
    // 细长尖瓣柳叶（嫩青浅绿半透填充 + 柔和叶脉）
    const g = ctx.createLinearGradient(0, 0, len, 0);
    if (d) {
      g.addColorStop(0, 'rgba(52,211,153,0.46)');
      g.addColorStop(0.55, 'rgba(110,231,183,0.34)');
      g.addColorStop(1, 'rgba(167,243,208,0.22)');
    } else {
      g.addColorStop(0, 'rgba(16,185,129,0.44)');
      g.addColorStop(0.55, 'rgba(52,211,153,0.30)');
      g.addColorStop(1, 'rgba(110,231,183,0.18)');
    }
    ctx.fillStyle = g;
    ctx.strokeStyle = d ? 'rgba(110,231,183,0.52)' : 'rgba(13,148,136,0.42)';
    ctx.lineWidth = 0.48;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(len * 0.28, -wid, len * 0.74, -wid * 0.65, len, 0);
    ctx.bezierCurveTo(len * 0.74, wid * 0.65, len * 0.28, wid, 0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 细叶中脉
    ctx.strokeStyle = d ? 'rgba(167,243,208,0.42)' : 'rgba(15,118,110,0.30)';
    ctx.lineWidth = 0.35;
    ctx.beginPath();
    ctx.moveTo(0.8, 0);
    ctx.lineTo(len * 0.82, 0);
    ctx.stroke();
    ctx.restore();
  };

  const cdDrawWillowBranch = (ctx, x0, y0, cx, cy, x1, y1, leafCount, leafLen, d, seed = 101) => {
    // 随风轻拂、疏密错落的自然垂柳枝（打破对称，角度/长短/间距带随机扰动）
    const rng = cdMkRng(seed);
    ctx.save();
    ctx.strokeStyle = d ? 'rgba(110,231,183,0.42)' : 'rgba(15,118,110,0.36)';
    ctx.lineWidth = 0.65 + rng() * 0.25;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx, cy, x1, y1);
    ctx.stroke();

    let side = rng() > 0.5 ? 1 : -1;
    for (let i = 0; i < leafCount; i += 1) {
      const baseT = (i + 0.45) / (leafCount + 0.35);
      const t = Math.max(0.08, Math.min(0.95, baseT + (rng() - 0.5) * 0.14));
      const mt = 1 - t;
      const px = mt * mt * x0 + 2 * mt * t * cx + t * t * x1;
      const py = mt * mt * y0 + 2 * mt * t * cy + t * t * y1;
      const tx = 2 * mt * (cx - x0) + 2 * t * (x1 - cx);
      const ty = 2 * mt * (cy - y0) + 2 * t * (y1 - cy);
      const tang = Math.atan2(ty, tx);
      // 偶尔同侧连生两片或跳过，打破机械左右交替
      if (rng() > 0.24) side = -side;
      const spread = 0.20 + rng() * 0.62;
      const windBias = (rng() - 0.35) * 0.28;
      const ll = leafLen * (0.62 + rng() * 0.68);
      const lw = ll * (0.17 + rng() * 0.10);
      cdDrawWillowLeaf(ctx, px, py, tang + side * spread + windBias, ll, lw, d, 0.72 + rng() * 0.26);
      // 约 25% 概率在同一节点多生一片歪斜小嫩叶，更有自然杂乱感
      if (rng() < 0.26) {
        const ll2 = leafLen * (0.48 + rng() * 0.40);
        cdDrawWillowLeaf(ctx, px, py, tang - side * (0.28 + rng() * 0.55), ll2, ll2 * 0.21, d, 0.62 + rng() * 0.24);
      }
    }
    const endAng = Math.atan2(y1 - cy, x1 - cx) + (rng() - 0.5) * 0.35;
    cdDrawWillowLeaf(ctx, x1, y1, endAng, leafLen * (0.68 + rng() * 0.35), leafLen * 0.18, d, 0.76);
    ctx.restore();
  };

  const cdDrawMusicCorner = (ctx, W, H, d) => {
    // 飘逸浅淡五线谱丝带 + 错落跳动小音符（右上角为主、左下角轻呼应）
    const rng = cdMkRng(119);
    const staffCol = d ? 'rgba(252,165,165,0.28)' : 'rgba(225,29,72,0.22)';
    const drawRibbonStaff = (x0, y0, cx1, cy1, x1, y1, gap) => {
      ctx.save();
      ctx.strokeStyle = staffCol;
      ctx.lineWidth = 0.55;
      for (let i = -2; i <= 2; i += 1) {
        const dy = i * gap;
        ctx.beginPath();
        ctx.moveTo(x0, y0 + dy);
        ctx.quadraticCurveTo(cx1, cy1 + dy * 1.15, x1, y1 + dy * 0.85);
        ctx.stroke();
      }
      ctx.restore();
    };
    const drawMiniNote = (nx, ny, sc, rot, dbl, gold) => {
      ctx.save();
      ctx.translate(nx, ny);
      ctx.rotate(rot);
      ctx.scale(sc, sc);
      const col = gold
        ? (d ? 'rgba(253,224,138,0.62)' : 'rgba(217,119,6,0.52)')
        : (d ? 'rgba(252,165,165,0.62)' : 'rgba(225,29,72,0.50)');
      ctx.fillStyle = col;
      ctx.strokeStyle = col;
      ctx.lineWidth = 0.95;
      ctx.lineCap = 'round';
      if (!dbl) {
        ctx.beginPath(); ctx.ellipse(-1.4, 2.0, 2.2, 1.5, -0.35, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.moveTo(0.6, 1.5); ctx.lineTo(0.6, -5.2); ctx.quadraticCurveTo(3.4, -4.4, 2.6, -2.0); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.ellipse(-3.2, 2.2, 2.0, 1.4, -0.35, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(2.6, 1.0, 2.0, 1.4, -0.35, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.moveTo(-1.3, 1.8); ctx.lineTo(-1.3, -4.6); ctx.lineTo(4.5, -5.8); ctx.lineTo(4.5, 0.5); ctx.stroke();
      }
      ctx.restore();
    };
    // 右上角两条错落交织的柔和五线谱弧带
    drawRibbonStaff(W - 118, -2, W - 56, 18, W + 4, Math.min(48, H * 0.56), 2.5);
    drawRibbonStaff(W - 76, -4, W - 34, 26, W + 2, Math.min(72, H * 0.80), 2.2);
    // 右上角 7 个大小错落、角度微乱的红金小音符
    const trNotes = [
      [W - 102, 10, 0.72, -0.22, false, false],
      [W - 78,  17, 0.86,  0.14, true,  true],
      [W - 56,  11, 0.68, -0.18, false, false],
      [W - 38,  26, 0.96,  0.10, true,  false],
      [W - 22,  16, 0.76, -0.26, false, true],
      [W - 16,  42, 0.84,  0.20, false, false],
      [W - 10,  62, 0.66, -0.14, true,  true],
    ];
    trNotes.forEach(([x, y, sc, rot, dbl, gold]) => {
      drawMiniNote(x + (rng() - 0.5) * 4, y + (rng() - 0.5) * 3, sc, rot, dbl, gold);
    });
    // 左下角轻呼应短五线谱 + 2 枚小音符
    drawRibbonStaff(-2, H - 14, 16, H - 18, 38, H + 2, 2.1);
    drawMiniNote(12, H - 14, 0.74, -0.18, false, false);
    drawMiniNote(26, H - 8,  0.66,  0.16, true,  true);
  };

  const cdDrawStippleCorners = (ctx, W, H, seed, count, colMain, colHi, d) => {
    const r = cdMkRng(seed);
    for (let i = 0; i < count; i += 1) {
      const zone = i < count * 0.78 ? 'right' : 'left';
      const u = Math.pow(r(), 2.35);
      const v = r();
      let x, y, fade;
      if (zone === 'right') {
        if (i % 3 === 0) {
          const dTop = Math.pow(r(), 1.85);
          x = W - 1 - dTop * Math.min(120, W * 0.34);
          y = 1 + Math.pow(r(), 2.5) * Math.min(22, H * 0.28);
          fade = Math.pow(1 - dTop, 1.45) * Math.pow(Math.max(0, 1 - y / 26), 1.3);
        } else {
          x = W - 1 - u * Math.min(92, W * 0.26);
          y = 2 + Math.pow(v, 1.25) * Math.max(12, H - 8);
          fade = Math.pow(1 - u, 1.65) * Math.pow(Math.max(0.15, 1 - y / Math.max(24, H * 1.1)), 0.75);
        }
      } else {
        const ul = Math.pow(r(), 2.25);
        const vl = Math.pow(r(), 1.85);
        x = 1 + ul * Math.min(54, W * 0.2);
        y = H - 1 - vl * Math.min(36, H * 0.45);
        fade = Math.pow(1 - ul, 1.5) * Math.pow(1 - vl * 0.9, 1.3);
      }
      const rad = 0.35 + r() * 0.65;
      ctx.fillStyle = (i % 5 === 0) ? colHi : colMain;
      ctx.globalAlpha = Math.max(0.015, fade * (d ? 0.30 : 0.36) * (0.45 + r() * 0.75));
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  };

  const drawComposerTopCanvas = (canvas, W, H, themeId, polarity, lowSpec, boxR = 22) => {
    const dpr = lowSpec ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
    const pw = Math.max(1, Math.round(W * dpr));
    const ph = Math.max(1, Math.round(H * dpr));
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    if (!canvas || typeof canvas.getContext !== 'function') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const d = polarity === 'dark';
    const gradH = 14;
    const dotScale = (lowSpec ? 0.55 : 1) * Math.min(2.2, Math.max(0.7, W / 740));

    if (themeId === 'native') {
      // 原生主题保持会话框上沿绝对干净，不绘制波浪
      return;
    } else if (themeId === 'snow-sled') {
      // 平缓三层淡冰蓝松软雪坡（贴合顶边圆角、无大波浪、无蓝点）
      const drawSnowLayer = (amp, baseH, freq, phase, topCol, botCol, shadowBlur = 0) => {
        ctx.save();
        ctx.beginPath();
        const xStart = Math.max(8, boxR * 0.7);
        const xEnd = Math.max(xStart + 16, W - xStart);
        const span = xEnd - xStart;
        const steps = 40;
        ctx.moveTo(xStart, cdTopRimY(xStart, W, boxR) + 1.5);
        for (let i = 0; i <= steps; i += 1) {
          const t = i / steps;
          const x = xStart + span * t;
          const rimY = cdTopRimY(x, W, boxR);
          const edge = Math.sin(Math.min(1, t * 7) * Math.PI * 0.5) * Math.sin(Math.min(1, (1 - t) * 7) * Math.PI * 0.5);
          const undul = Math.sin(t * Math.PI * freq + phase) * amp + Math.sin(t * Math.PI * (freq * 1.9) + phase * 1.7) * (amp * 0.35);
          const y = rimY - (baseH + undul) * edge;
          ctx.lineTo(x, y);
        }
        for (let i = steps; i >= 0; i -= 1) {
          const t = i / steps;
          const x = xStart + span * t;
          ctx.lineTo(x, cdTopRimY(x, W, boxR) + 1.5);
        }
        ctx.closePath();
        const g = ctx.createLinearGradient(0, 0, 0, gradH + 2);
        g.addColorStop(0, topCol);
        g.addColorStop(1, botCol);
        ctx.fillStyle = g;
        ctx.fill();
        if (shadowBlur > 0) {
          ctx.strokeStyle = d ? 'rgba(15,23,42,0.28)' : 'rgba(148,175,205,0.24)';
          ctx.lineWidth = 0.9;
          ctx.stroke();
        }
        ctx.restore();
      };

      // 远层淡冰蓝雪影
      drawSnowLayer(
        1.4, 7.6, 3.2, 0.4,
        d ? 'rgba(147,197,253,0.30)' : 'rgba(206,229,252,0.86)',
        d ? 'rgba(96,165,250,0.14)' : 'rgba(186,217,248,0.72)'
      );
      // 中层浅冰蓝粉雪
      drawSnowLayer(
        1.1, 5.5, 4.1, 2.1,
        d ? 'rgba(186,224,255,0.52)' : 'rgba(230,243,254,0.95)',
        d ? 'rgba(147,197,253,0.28)' : 'rgba(207,230,252,0.86)'
      );
      // 前层微蓝柔白雪面
      drawSnowLayer(
        0.85, 3.6, 2.7, 4.0,
        d ? 'rgba(224,242,254,0.82)' : '#F6FAFF',
        d ? 'rgba(176,214,250,0.58)' : '#E2F0FD',
        2.5
      );

      // 前层雪脊极细高光
      ctx.save();
      ctx.beginPath();
      const xStart = Math.max(8, boxR * 0.7);
      const xEnd = Math.max(xStart + 16, W - xStart);
      const span = xEnd - xStart;
      for (let i = 0; i <= 40; i += 1) {
        const t = i / 40;
        const x = xStart + span * t;
        const rimY = cdTopRimY(x, W, boxR);
        const edge = Math.sin(Math.min(1, t * 7) * Math.PI * 0.5) * Math.sin(Math.min(1, (1 - t) * 7) * Math.PI * 0.5);
        const undul = Math.sin(t * Math.PI * 2.7 + 4.0) * 0.85 + Math.sin(t * Math.PI * 5.13 + 6.8) * 0.30;
        const y = rimY - (3.6 + undul) * edge + 0.4;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = d ? 'rgba(255,255,255,0.52)' : 'rgba(255,255,255,0.92)';
      ctx.lineWidth = 0.95;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();
    } else if (themeId === 'violet-bloom') {
      // 双层嫩绿春日草坡 + 细密草叶 + 四瓣淡紫小野花（与工作态春日紫陌草坪 1:1 统一）
      const xStart = Math.max(8, boxR * 0.72);
      const xEnd = Math.max(xStart + 16, W - xStart);
      const span = xEnd - xStart;
      const drawHill = (baseH, amp, freq, phase, c0, c1) => {
        ctx.beginPath();
        ctx.moveTo(xStart, cdTopRimY(xStart, W, boxR) + 1.5);
        for (let i = 0; i <= 48; i += 1) {
          const t = i / 48;
          const x = xStart + span * t;
          const edge = Math.sin(Math.min(1, t * 8) * Math.PI * 0.5) * Math.sin(Math.min(1, (1 - t) * 8) * Math.PI * 0.5);
          const y = cdTopRimY(x, W, boxR) - (baseH + Math.sin(t * Math.PI * freq + phase) * amp) * edge;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(xEnd, cdTopRimY(xEnd, W, boxR) + 1.5);
        ctx.closePath();
        const g = ctx.createLinearGradient(0, 4, 0, gradH + 1);
        g.addColorStop(0, c0);
        g.addColorStop(1, c1);
        ctx.fillStyle = g;
        ctx.fill();
      };
      drawHill(
        7.4, 1.2, 3.6, 0.5,
        d ? 'rgba(74,160,96,0.42)' : 'rgba(168,220,120,0.82)',
        d ? 'rgba(34,92,58,0.22)' : 'rgba(217,245,186,0.86)'
      );
      drawHill(
        5.0, 0.9, 5.1, 2.2,
        d ? 'rgba(100,196,120,0.52)' : 'rgba(140,203,94,0.88)',
        d ? 'rgba(46,125,74,0.34)' : 'rgba(200,238,162,0.92)'
      );

      const r = cdMkRng(323);
      const grassCols = d ? ['#4ADE80', '#22C55E', '#86EFAC'] : ['#65A30D', '#4D9F3C', '#84CC16'];
      const flowerCols = d ? ['#DDD6FE', '#C4B5FD', '#E9D5FF'] : ['#8B5CF6', '#A78BFA', '#9333EA'];
      const bn = Math.max(24, Math.round(92 * dotScale));
      ctx.lineCap = 'round';
      for (let i = 0; i < bn; i += 1) {
        const t = (i + 0.5) / bn;
        const x = xStart + 6 + t * Math.max(10, span - 12) + (r() - 0.5) * 4.0;
        const edge = Math.sin(Math.min(1, t * 8) * Math.PI * 0.5) * Math.sin(Math.min(1, (1 - t) * 8) * Math.PI * 0.5);
        const baseY = cdTopRimY(x, W, boxR) - (4.8 + Math.sin(t * Math.PI * 5.1 + 2.2) * 0.9) * edge + 1.4;
        const h = (3.0 + r() * 3.8) * edge;
        const lean = (r() - 0.48) * 3.0;
        ctx.strokeStyle = grassCols[i % grassCols.length];
        ctx.lineWidth = 0.65 + r() * 0.35;
        ctx.globalAlpha = 0.72;
        ctx.beginPath();
        ctx.moveTo(x, baseY);
        ctx.quadraticCurveTo(x + lean * 0.4, baseY - h * 0.55, x + lean, baseY - h);
        ctx.stroke();

        if ((i % 5 === 1 || i % 7 === 3) && edge > 0.65) {
          const fx = x + lean;
          const fy = baseY - h - 0.6;
          const rad = 1.45 + r() * 0.55;
          ctx.fillStyle = flowerCols[i % flowerCols.length];
          ctx.globalAlpha = 0.90;
          for (let p = 0; p < 4; p += 1) {
            const a = (p * Math.PI) / 2 + 0.4;
            ctx.beginPath();
            ctx.ellipse(fx + Math.cos(a) * rad * 0.7, fy + Math.sin(a) * rad * 0.7, rad * 0.62, rad * 0.38, a, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = d ? '#FEF08A' : '#FACC15';
          ctx.beginPath();
          ctx.arc(fx, fy, 0.55, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    } else if (themeId === 'willow-rain') {
      // 温润清透的青碧双层静水 + 浮萍小荷叶与点点粉荷花苞（与工作态荷塘 1:1 统一）
      const xStart = Math.max(8, boxR * 0.72);
      const xEnd = Math.max(xStart + 16, W - xStart);
      const span = xEnd - xStart;
      const drawWaterLayer = (baseH, amp, freq, phase, c0, c1) => {
        ctx.beginPath();
        ctx.moveTo(xStart, cdTopRimY(xStart, W, boxR) + 1.5);
        for (let i = 0; i <= 48; i += 1) {
          const t = i / 48;
          const x = xStart + span * t;
          const edge = Math.sin(Math.min(1, t * 8) * Math.PI * 0.5) * Math.sin(Math.min(1, (1 - t) * 8) * Math.PI * 0.5);
          const y = cdTopRimY(x, W, boxR) - (baseH + Math.sin(t * Math.PI * freq + phase) * amp) * edge;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(xEnd, cdTopRimY(xEnd, W, boxR) + 1.5);
        ctx.closePath();
        const g = ctx.createLinearGradient(0, 4, 0, gradH + 1);
        g.addColorStop(0, c0);
        g.addColorStop(1, c1);
        ctx.fillStyle = g;
        ctx.fill();
      };
      drawWaterLayer(
        7.2, 0.75, 4.2, 0.6,
        d ? 'rgba(45,212,191,0.28)' : 'rgba(103,232,249,0.44)',
        d ? 'rgba(14,165,164,0.12)' : 'rgba(204,251,241,0.18)'
      );

      const padCount = Math.max(4, Math.round((W / 120) * (lowSpec ? 0.7 : 1)));
      const r = cdMkRng(419);
      for (let i = 0; i < padCount; i += 1) {
        const px = xStart + span * ((i + 0.35 + r() * 0.3) / padCount);
        const py = cdTopRimY(px, W, boxR) - 6.8 + (r() - 0.5) * 1.0;
        const pw = 6.5 + r() * 3.5;
        ctx.save();
        ctx.fillStyle = d ? '#1F8A70' : '#3DAE7E';
        ctx.beginPath();
        ctx.ellipse(px, py, pw, 2.1, 0, 0.18, Math.PI * 2 - 0.18);
        ctx.lineTo(px, py);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = d ? 'rgba(167,243,208,0.40)' : 'rgba(220,252,231,0.70)';
        ctx.lineWidth = 0.55;
        ctx.stroke();
        if (i % 2 === 0) {
          ctx.fillStyle = d ? '#F9A8D4' : '#F472B6';
          ctx.beginPath();
          ctx.ellipse(px + pw * 0.35, py - 2.2, 2.0, 3.0, -0.15, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = d ? '#FCE7F3' : '#FBCFE8';
          ctx.beginPath();
          ctx.ellipse(px + pw * 0.35, py - 2.6, 1.0, 2.0, -0.15, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      drawWaterLayer(
        5.2, 0.55, 3.1, 2.3,
        d ? 'rgba(56,189,248,0.34)' : 'rgba(76,181,174,0.44)',
        d ? 'rgba(13,148,136,0.22)' : 'rgba(153,246,228,0.68)'
      );

      ctx.beginPath();
      for (let i = 0; i <= 48; i += 1) {
        const t = i / 48;
        const x = xStart + span * t;
        const edge = Math.sin(Math.min(1, t * 8) * Math.PI * 0.5) * Math.sin(Math.min(1, (1 - t) * 8) * Math.PI * 0.5);
        const y = cdTopRimY(x, W, boxR) - (5.2 + Math.sin(t * Math.PI * 3.1 + 2.3) * 0.55) * edge;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = d ? 'rgba(204,251,241,0.46)' : 'rgba(255,255,255,0.82)';
      ctx.lineWidth = 0.9;
      ctx.lineCap = 'round';
      ctx.stroke();
    } else if (themeId === 'autumn-grove') {
      // 深褐泥底 + 3 层密实错落的红枫/银杏/橡树叶/小橡果落叶地毯（与工作态秋林落叶毯 1:1 统一）
      const xStart = Math.max(8, boxR * 0.72);
      const xEnd = Math.max(xStart + 16, W - xStart);
      const span = xEnd - xStart;

      ctx.beginPath();
      ctx.moveTo(xStart, cdTopRimY(xStart, W, boxR) + 1.5);
      for (let i = 0; i <= 48; i += 1) {
        const t = i / 48;
        const x = xStart + span * t;
        const edge = Math.sin(Math.min(1, t * 9) * Math.PI * 0.5) * Math.sin(Math.min(1, (1 - t) * 9) * Math.PI * 0.5);
        const mound = 5.4 + Math.sin(t * Math.PI * 4.5 + 0.5) * 1.4 + Math.sin(t * Math.PI * 11 + 1.2) * 0.7;
        ctx.lineTo(x, cdTopRimY(x, W, boxR) - mound * edge);
      }
      ctx.lineTo(xEnd, cdTopRimY(xEnd, W, boxR) + 1.5);
      ctx.closePath();
      const ug = ctx.createLinearGradient(0, 4, 0, gradH + 1);
      if (d) {
        ug.addColorStop(0, 'rgba(138,52,20,0.72)');
        ug.addColorStop(1, 'rgba(72,26,12,0.86)');
      } else {
        ug.addColorStop(0, 'rgba(186,88,36,0.58)');
        ug.addColorStop(1, 'rgba(128,50,18,0.72)');
      }
      ctx.fillStyle = ug;
      ctx.fill();

      const drawLeaf = (lx, ly, sc, rot, kind, col, veinCol, alpha) => {
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(rot);
        ctx.scale(sc, sc);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = col;
        ctx.beginPath();
        if (kind === 0) {
          ctx.moveTo(0, -5.8);
          ctx.lineTo(1.3, -2.2); ctx.lineTo(4.8, -3.1); ctx.lineTo(2.4, -0.3);
          ctx.lineTo(5.0, 1.6); ctx.lineTo(1.5, 1.4); ctx.lineTo(0.8, 3.3);
          ctx.lineTo(0, 2.3); ctx.lineTo(-0.8, 3.3); ctx.lineTo(-1.5, 1.4);
          ctx.lineTo(-5.0, 1.6); ctx.lineTo(-2.4, -0.3); ctx.lineTo(-4.8, -3.1);
          ctx.lineTo(-1.3, -2.2);
        } else if (kind === 1) {
          ctx.moveTo(0, 3.2);
          ctx.quadraticCurveTo(-4.6, 0.2, -3.8, -3.4);
          ctx.quadraticCurveTo(-1.2, -4.6, -0.3, -2.4);
          ctx.lineTo(0, -3.2);
          ctx.lineTo(0.3, -2.4);
          ctx.quadraticCurveTo(1.2, -4.6, 3.8, -3.4);
          ctx.quadraticCurveTo(4.6, 0.2, 0, 3.2);
        } else if (kind === 2) {
          ctx.moveTo(0, -5.2);
          ctx.bezierCurveTo(3.4, -3.2, 3.6, 2.2, 0, 4.4);
          ctx.bezierCurveTo(-3.6, 2.2, -3.4, -3.2, 0, -5.2);
        } else {
          ctx.arc(0, 0.8, 2.6, 0, Math.PI * 2);
        }
        ctx.closePath();
        ctx.fill();
        if (kind !== 3 && veinCol) {
          ctx.strokeStyle = veinCol;
          ctx.lineWidth = 0.55;
          ctx.beginPath();
          ctx.moveTo(0, 2.6);
          ctx.lineTo(0, -3.6);
          ctx.stroke();
        } else if (kind === 3) {
          ctx.fillStyle = '#5c2d16';
          ctx.beginPath();
          ctx.ellipse(0, -1.3, 2.7, 1.35, 0, Math.PI, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      };

      const r = cdMkRng(517);
      const pal = d
        ? ['#DC4A26', '#EA6A2A', '#EAB308', '#F59E0B', '#B93518', '#D97706', '#FBBF24']
        : ['#C93B1D', '#E05A24', '#E6A117', '#F2B830', '#A82E16', '#D4681E', '#EB8424'];
      const vein = d ? 'rgba(255,235,190,0.45)' : 'rgba(120,40,12,0.35)';
      const count = Math.max(48, Math.round(136 * dotScale));
      for (let pass = 0; pass <= 2; pass += 1) {
        for (let i = 0; i < count; i += 1) {
          const t = (i + (r() - 0.5) * 0.9) / count;
          if (t < 0.015 || t > 0.985) continue;
          const x = xStart + span * t;
          const edge = Math.sin(Math.min(1, t * 9) * Math.PI * 0.5) * Math.sin(Math.min(1, (1 - t) * 9) * Math.PI * 0.5);
          const mound = (5.4 + Math.sin(t * Math.PI * 4.5 + 0.5) * 1.4 + Math.sin(t * Math.PI * 11 + 1.2) * 0.7) * edge;
          const rimY = cdTopRimY(x, W, boxR);
          const yFrac = pass === 0 ? (0.35 + r() * 0.55) : (pass === 1 ? (0.55 + r() * 0.50) : (0.75 + r() * 0.35));
          const y = rimY - mound * yFrac + (pass === 0 ? 1.2 : 0.2);
          const kind = (i + pass * 3) % 9 === 0 ? 3 : ((i + pass) % 3);
          const sc = (0.62 + r() * 0.36) * (pass === 2 ? 1.05 : 0.92);
          const rot = (r() - 0.5) * 2.4;
          drawLeaf(x, y, sc, rot, kind, pal[(i + pass * 2) % pal.length], vein, pass === 0 ? 0.85 : 0.96);
        }
      }
      ctx.globalAlpha = 1;
    } else {
      // crimson-vinyl 及默认兜底：柔波声浪弧沿 & 丝绸五线谱
      const ridge = cdGenRidgePts(W, 111, 2.8, 6.0, 76, boxR);
      const gf = ctx.createLinearGradient(0, 0, 0, gradH);
      gf.addColorStop(0, d ? 'rgba(255,128,128,0.34)' : 'rgba(244,139,139,0.40)');
      gf.addColorStop(1, d ? 'rgba(255,128,128,0.08)' : 'rgba(252,232,232,0.76)');
      cdTraceUndulatingFill(ctx, ridge.pts, ridge.sh, W, boxR);
      ctx.fillStyle = gf;
      ctx.fill();
      ctx.strokeStyle = d ? 'rgba(255,148,148,0.56)' : 'rgba(236,107,107,0.56)';
      ctx.lineWidth = 0.65;
      ctx.stroke();

      ctx.save();
      ctx.clip();
      ctx.strokeStyle = d ? 'rgba(255,168,168,0.36)' : 'rgba(220,56,56,0.30)';
      ctx.lineWidth = 0.45;
      for (const dy of [0, 1.8]) {
        ctx.beginPath();
        for (let x = 8; x <= W - 8; x += 12) {
          const y = 7.2 + dy + Math.sin(x * 0.025) * 0.8;
          if (x === 8) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      const r = cdMkRng(111);
      const dn = Math.round(70 * dotScale);
      for (let i = 0; i < dn; i += 1) {
        const x = 6 + r() * Math.max(10, W - 12);
        const topY = cdSampleRidgeY(ridge.pts, ridge.sh, W, x, boxR);
        const rimY = cdTopRimY(x, W, boxR);
        const y = topY + 0.8 + r() * Math.max(1.2, rimY - topY - 0.8);
        ctx.fillStyle = i % 3 === 0 ? (d ? '#F5C451' : '#D98A1A') : (d ? '#FFA3A3' : '#E04848');
        ctx.globalAlpha = 0.16 + r() * 0.30;
        ctx.beginPath();
        ctx.arc(x, y, 0.28 + r() * 0.46, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      ctx.strokeStyle = d ? 'rgba(252,165,165,0.42)' : 'rgba(255,255,255,0.78)';
      ctx.lineWidth = 0.85;
      cdTraceCrestStroke(ctx, ridge.pts, ridge.sh, W, boxR);
      ctx.stroke();

      // 1:1 比例精致小音符点缀
      const noteCol = d ? '#FFA3A3' : '#D93838';
      ctx.fillStyle = noteCol;
      ctx.strokeStyle = noteCol;
      ctx.globalAlpha = d ? 0.62 : 0.56;
      const drawTinyNote = (nx, ny, dbl) => {
        ctx.beginPath(); ctx.ellipse(nx, ny, 1.5, 0.95, -0.35, 0, Math.PI * 2); ctx.fill();
        ctx.lineWidth = 0.72; ctx.lineCap = 'round';
        if (dbl) {
          ctx.beginPath(); ctx.ellipse(nx + 7, ny - 0.6, 1.45, 0.95, -0.35, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.moveTo(nx + 1.2, ny - 0.3); ctx.lineTo(nx + 1.2, ny - 4.0); ctx.lineTo(nx + 8.2, ny - 4.5); ctx.lineTo(nx + 8.2, ny - 0.9); ctx.stroke();
        } else {
          ctx.beginPath(); ctx.moveTo(nx + 1.3, ny - 0.3); ctx.lineTo(nx + 1.3, ny - 4.1); ctx.quadraticCurveTo(nx + 3.8, ny - 4.6, nx + 5.2, ny - 3.3); ctx.stroke();
        }
      };
      if (W > 220) drawTinyNote(Math.round(W * 0.22), 8.0, false);
      if (W > 360) drawTinyNote(Math.round(W * 0.64), 7.2, true);
      ctx.globalAlpha = 1;
    }

    // 末步用外框圆角矩形精确镂空，确保顶沿饰带只与外框圆弧外沿刚好接触，0 像素压住外框或侵入框内
    const bezel = 3.5;
    const punchR = boxR + bezel;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(-bezel, 14 - bezel, W + bezel * 2, Math.max(80, H + 60), punchR);
    } else {
      const px = -bezel, py = 14 - bezel, pw2 = W + bezel * 2, ph2 = Math.max(80, H + 60);
      ctx.moveTo(px + punchR, py);
      ctx.arcTo(px + pw2, py, px + pw2, py + ph2, punchR);
      ctx.arcTo(px + pw2, py + ph2, px, py + ph2, punchR);
      ctx.arcTo(px, py + ph2, px, py, punchR);
      ctx.arcTo(px, py, px + pw2, py, punchR);
      ctx.closePath();
    }
    ctx.fill();
    ctx.restore();
  };

  
  const cdDrawSpringCorner = (ctx, W, H, d) => {
    const r = cdMkRng(319);
    const stemCol = d ? 'rgba(134,239,172,0.52)' : 'rgba(90,152,118,0.56)';
    const budCols = d
      ? ['rgba(221,214,254,0.82)', 'rgba(196,181,253,0.78)', 'rgba(167,139,250,0.74)']
      : ['rgba(124,92,230,0.68)', 'rgba(139,92,246,0.62)', 'rgba(167,139,250,0.66)'];
    const petalCol = d ? 'rgba(233,213,255,0.72)' : 'rgba(147,112,238,0.54)';
    const goldCol = d ? 'rgba(253,224,71,0.82)' : 'rgba(234,179,8,0.78)';

    const drawBud = (x, y, ang, len, wid, ci) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.fillStyle = budCols[ci % budCols.length];
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(len * 0.32, -wid, len * 0.85, -wid * 0.72, len, 0);
      ctx.bezierCurveTo(len * 0.85, wid * 0.72, len * 0.32, wid, 0, 0);
      ctx.fill();
      ctx.restore();
    };

    const drawSprig = (x0, y0, cx, cy, x1, y1, pairs, scale) => {
      ctx.save();
      ctx.strokeStyle = stemCol;
      ctx.lineWidth = (1.15 * scale);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(cx, cy, x1, y1);
      ctx.stroke();

      for (let i = 0; i < pairs; i += 1) {
        const t = 0.28 + (i / Math.max(1, pairs - 1)) * 0.68;
        const mt = 1 - t;
        const px = mt * mt * x0 + 2 * mt * t * cx + t * t * x1;
        const py = mt * mt * y0 + 2 * mt * t * cy + t * t * y1;
        const tx = 2 * mt * (cx - x0) + 2 * t * (x1 - cx);
        const ty = 2 * mt * (cy - y0) + 2 * t * (y1 - cy);
        const tang = Math.atan2(ty, tx);
        const sz = (1.0 - t * 0.32) * scale;
        const jitterL = (r() - 0.5) * 0.42;
        const jitterR = (r() - 0.5) * 0.42;
        if (r() > 0.14) {
          drawBud(px, py, tang - 0.58 + jitterL, 6.4 * sz, 2.25 * sz, i);
        }
        if (r() > 0.16) {
          drawBud(px, py, tang + 0.58 + jitterR, 6.0 * sz, 2.15 * sz, i + 1);
        }
      }
      const endAng = Math.atan2(y1 - cy, x1 - cx);
      drawBud(x1, y1, endAng + (r() - 0.5) * 0.2, 5.4 * scale, 2.0 * scale, 2);
      ctx.restore();
    };

    const drawMiniBlossom = (x, y, rad, rot) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.fillStyle = petalCol;
      for (let k = 0; k < 5; k += 1) {
        ctx.save();
        ctx.rotate((k * Math.PI * 2) / 5);
        ctx.beginPath();
        ctx.ellipse(rad * 0.58, 0, rad * 0.54, rad * 0.30, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = goldCol;
      ctx.beginPath();
      ctx.arc(0, 0, rad * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const drawLoosePetal = (x, y, ang, len, wid, ci) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.fillStyle = budCols[ci % budCols.length];
      ctx.globalAlpha = d ? 0.68 : 0.56;
      ctx.beginPath();
      ctx.moveTo(-len * 0.5, 0);
      ctx.bezierCurveTo(-len * 0.1, -wid, len * 0.35, -wid * 0.8, len * 0.5, 0);
      ctx.bezierCurveTo(len * 0.35, wid * 0.8, -len * 0.1, wid, -len * 0.5, 0);
      ctx.fill();
      ctx.restore();
    };

    ctx.save();
    ctx.globalAlpha = d ? 0.78 : 0.82;
    drawSprig(W - 122, -2, W - 118, 12, W - 138, 22, 4, 0.82);
    drawSprig(W - 88,  -2, W - 98,  17, W - 88,  36, 5, 0.94);
    drawSprig(W - 58,  -2, W - 66,  24, W - 86,  42, 6, 1.02);
    drawSprig(W - 28,  -2, W - 44,  21, W - 36,  50, 6, 0.98);
    drawSprig(W + 2,   Math.min(12, H * 0.16), W - 26, Math.min(26, H * 0.34), W - 42, Math.min(54, H * 0.62), 5, 0.92);
    drawSprig(W + 2,   Math.min(36, H * 0.44), W - 16, Math.min(48, H * 0.58), W - 30, Math.min(70, H * 0.80), 4, 0.82);
    drawMiniBlossom(W - 64, 15, 6.2, 0.35);
    drawMiniBlossom(W - 22, 34, 5.2, 1.15);
    drawLoosePetal(W - 104, 24, 2.45, 7.2, 2.3, 0);
    drawLoosePetal(W - 72,  46, 1.92, 6.6, 2.1, 1);
    drawLoosePetal(W - 48,  60, 2.75, 6.2, 2.0, 2);
    drawLoosePetal(W - 16,  66, 2.10, 5.8, 1.9, 0);
    drawLoosePetal(W - 136, 14, 2.60, 5.4, 1.8, 1);
    drawSprig(-2, H - 14, 15, H - 22, 32, H - 15, 4, 0.80);
    drawSprig(14, H + 2,  24, H - 12, 40, H - 24, 3, 0.72);
    drawLoosePetal(46, H - 12, -0.45, 6.0, 2.0, 2);
    drawLoosePetal(26, H - 30, -0.82, 5.2, 1.8, 0);
    ctx.restore();
  };

const drawComposerCornerCanvas = (canvas, W, H, themeId, polarity, lowSpec) => {
    // 边角冰晶与氛围微粒位于对话框内部（.surface-composer-card），底色由外角边缘向框内平滑递减至 0
    const dpr = lowSpec ? 1 : Math.min(window.devicePixelRatio || 1, 1.25);
    const pw = Math.max(1, Math.round(W * dpr));
    const ph = Math.max(1, Math.round(H * dpr));
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    if (!canvas || typeof canvas.getContext !== 'function') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const d = polarity === 'dark';
    const dotScale = lowSpec ? 0.55 : 1;

    // 锚定在外角顶点处的 5 段平滑径向衰减渐变：外沿最浓，向对话框内部逐层淡化归零
    const drawCornerGlow = (cx, cy, rad, col, op0) => {
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      g.addColorStop(0, `rgba(${col},${op0.toFixed(3)})`);
      g.addColorStop(0.28, `rgba(${col},${(op0 * 0.56).toFixed(3)})`);
      g.addColorStop(0.56, `rgba(${col},${(op0 * 0.22).toFixed(3)})`);
      g.addColorStop(0.80, `rgba(${col},${(op0 * 0.06).toFixed(3)})`);
      g.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = g;
      const x0 = Math.max(0, Math.floor(cx - rad));
      const y0 = Math.max(0, Math.floor(cy - rad));
      const x1 = Math.min(W, Math.ceil(cx + rad));
      const y1 = Math.min(H, Math.ceil(cy + rad));
      if (x1 > x0 && y1 > y0) ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    };

    if (themeId === 'native') {
      drawCornerGlow(W, 0, 150, d ? '92,124,250' : '30,58,138', d ? 0.20 : 0.14);
      drawCornerGlow(0, H, 92, d ? '92,124,250' : '30,64,175', d ? 0.14 : 0.11);
      const rngCoral = cdMkRng(20261216);
      const drawCoralBranch = (x, y, ang, len, depth) => {
        if (depth <= 0 || len < 2.2) return;
        const bend = (rngCoral() - 0.5) * 0.28;
        const mx = x + Math.cos(ang + bend * 0.5) * len * 0.52;
        const my = y + Math.sin(ang + bend * 0.5) * len * 0.52;
        const ex = x + Math.cos(ang + bend) * len;
        const ey = y + Math.sin(ang + bend) * len;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(mx, my, ex, ey);
        ctx.lineWidth = Math.max(0.55, depth * 0.5);
        ctx.lineCap = 'round';
        ctx.stroke();
        if (depth === 1 && rngCoral() < 0.6) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(ex, ey, 1.15, 0, Math.PI * 2);
          ctx.fillStyle = d ? 'rgba(224,242,254,0.65)' : 'rgba(147,197,253,0.82)';
          ctx.fill();
          ctx.restore();
        }
        const sp = 0.36 + rngCoral() * 0.24;
        drawCoralBranch(ex, ey, ang + bend - sp, len * 0.69, depth - 1);
        drawCoralBranch(ex, ey, ang + bend + sp * 0.92, len * 0.67, depth - 1);
      };
      ctx.save();
      const cg = ctx.createLinearGradient(W - 120, 0, W, 80);
      cg.addColorStop(0, d ? '#93C5FD' : '#60A5FA');
      cg.addColorStop(0.55, d ? '#60A5FA' : '#3B82F6');
      cg.addColorStop(1, d ? '#3B82F6' : '#2578EB');
      ctx.strokeStyle = cg;
      ctx.globalAlpha = d ? 0.30 : 0.32;
      drawCoralBranch(W - 104, -1, Math.PI * 0.56, 10.0, 3);
      drawCoralBranch(W - 72,  -1, Math.PI * 0.60, 13.0, 3);
      drawCoralBranch(W - 40,  -1, Math.PI * 0.66, 15.0, 4);
      drawCoralBranch(W - 10,   3, Math.PI * 0.78, 16.5, 4);
      drawCoralBranch(W + 1, Math.min(24, H * 0.26), Math.PI * 0.88, 14.0, 3);
      drawCoralBranch(W + 1, Math.min(48, H * 0.52), Math.PI * 0.96, 12.0, 3);
      drawCoralBranch(W + 1, Math.min(72, H * 0.76), Math.PI * 1.04, 9.5, 2);
      ctx.globalAlpha = d ? 0.26 : 0.28;
      drawCoralBranch(-1, H - 10, -Math.PI * 0.14, 11.5, 3);
      drawCoralBranch(14, H + 1,  -Math.PI * 0.38, 10.0, 3);
      ctx.restore();
      cdDrawStippleCorners(ctx, W, H, 518, Math.round(95 * dotScale), d ? '#8AB8FF' : '#2578EB', d ? '#B8D7FE' : '#60A5FA', d);
    } else if (themeId === 'snow-sled') {
      drawCornerGlow(W, 0, 148, d ? '124,181,249' : '157,199,245', d ? 0.28 : 0.36);
      drawCornerGlow(0, H, 92, d ? '124,181,249' : '157,199,245', d ? 0.22 : 0.28);
      ctx.save();
      ctx.strokeStyle = d ? '#CFE7FF' : '#7AAEE6';
      ctx.lineCap = 'round';
      ctx.globalAlpha = d ? 0.30 : 0.36;
      cdDrawFrostFern(ctx, W - 104, 0, Math.PI * 0.54, 10, 2);
      cdDrawFrostFern(ctx, W - 74, 0, Math.PI * 0.58, 13, 3);
      cdDrawFrostFern(ctx, W - 44, 0, Math.PI * 0.64, 15, 3);
      cdDrawFrostFern(ctx, W - 12, 4, Math.PI * 0.78, 17, 3);
      cdDrawFrostFern(ctx, W - 1, Math.min(22, H * 0.26), Math.PI * 0.88, 15, 3);
      cdDrawFrostFern(ctx, W - 1, Math.min(44, H * 0.52), Math.PI * 0.96, 13, 2);
      cdDrawFrostFern(ctx, W - 1, Math.min(68, H * 0.78), Math.PI * 1.04, 10, 2);
      cdDrawFrostFern(ctx, 1, H - 7, -Math.PI * 0.16, 11, 2);
      cdDrawFrostFern(ctx, 12, H - 1, -Math.PI * 0.40, 9, 2);
      ctx.restore();
      // 发丝级淡蓝微裂纹：与原版冰晶枝杈相互交叠穿插
      cdDrawIceCrack(ctx, [[W - 102, 1], [W - 107, 9], [W - 114, 15], [W - 121, 18]], d, 0.90);
      cdDrawIceCrack(ctx, [[W - 107, 9], [W - 101, 16]], d, 0.70);
      cdDrawIceCrack(ctx, [[W - 72, 1], [W - 77, 10], [W - 84, 18], [W - 92, 24], [W - 98, 28]], d, 0.95);
      cdDrawIceCrack(ctx, [[W - 77, 10], [W - 70, 18], [W - 73, 25]], d, 0.72);
      cdDrawIceCrack(ctx, [[W - 84, 18], [W - 88, 27]], d, 0.65);
      cdDrawIceCrack(ctx, [[W - 42, 1], [W - 48, 11], [W - 56, 20], [W - 64, 27], [W - 71, 33]], d, 1.0);
      cdDrawIceCrack(ctx, [[W - 48, 11], [W - 41, 21], [W - 45, 29]], d, 0.75);
      cdDrawIceCrack(ctx, [[W - 56, 20], [W - 53, 30]], d, 0.64);
      cdDrawIceCrack(ctx, [[W - 10, 3], [W - 20, 12], [W - 30, 23], [W - 39, 32], [W - 46, 39]], d, 1.0);
      cdDrawIceCrack(ctx, [[W - 20, 12], [W - 17, 23], [W - 23, 32]], d, 0.76);
      cdDrawIceCrack(ctx, [[W - 30, 23], [W - 26, 34]], d, 0.66);
      cdDrawIceCrack(ctx, [[W - 2, 22], [W - 12, 30], [W - 22, 39], [W - 30, 48]], d, 0.92);
      cdDrawIceCrack(ctx, [[W - 12, 30], [W - 11, 41], [W - 17, 49]], d, 0.70);
      cdDrawIceCrack(ctx, [[W - 2, 44], [W - 12, 51], [W - 20, 59], [W - 26, 66]], d, 0.85);
      cdDrawIceCrack(ctx, [[W - 12, 51], [W - 8, 61]], d, 0.62);
      cdDrawIceCrack(ctx, [[W - 2, 68], [W - 10, 74], [W - 16, 80]], d, 0.76);
      cdDrawIceCrack(ctx, [[2, H - 7], [11, H - 10], [19, H - 14], [27, H - 16]], d, 0.90);
      cdDrawIceCrack(ctx, [[11, H - 10], [15, H - 18], [20, H - 24]], d, 0.70);
      cdDrawIceCrack(ctx, [[12, H - 2], [16, H - 10], [23, H - 18], [28, H - 24]], d, 0.82);
      cdDrawStippleCorners(ctx, W, H, 619, Math.round(160 * dotScale), d ? '#A5D0FC' : '#74AEED', '#FFFFFF', d);
    } else if (themeId === 'violet-bloom') {
      drawCornerGlow(W, 0, 150, '196,181,253', d ? 0.24 : 0.30);
      drawCornerGlow(0, H, 92, '196,181,253', d ? 0.18 : 0.22);
      cdDrawSpringCorner(ctx, W, H, d);
    } else if (themeId === 'willow-rain') {
      drawCornerGlow(W, 0, 148, d ? '45,212,191' : '125,211,252', d ? 0.22 : 0.26);
      drawCornerGlow(0, H, 92, d ? '45,212,191' : '125,211,252', d ? 0.16 : 0.22);
      ctx.save();
      ctx.globalAlpha = d ? 0.62 : 0.70;
      // 右上角 7 枝自然风拂垂柳（长短、弯弧、交叉角度各异，随风微乱）
      cdDrawWillowBranch(ctx, W - 118, 0, W - 122, 13, W - 134, 21, 4, 7.2, d, 401);
      cdDrawWillowBranch(ctx, W - 88,  0, W - 98,  15, W - 94,  33, 5, 8.6, d, 409);
      cdDrawWillowBranch(ctx, W - 56,  0, W - 64,  22, W - 82,  41, 6, 9.4, d, 417);
      cdDrawWillowBranch(ctx, W - 32,  0, W - 46,  19, W - 42,  48, 7, 9.6, d, 423);
      cdDrawWillowBranch(ctx, W - 4,  Math.min(10, H * 0.14), W - 26, Math.min(26, H * 0.34), W - 36, Math.min(54, H * 0.62), 6, 9.0, d, 431);
      cdDrawWillowBranch(ctx, W - 1,  Math.min(30, H * 0.36), W - 12, Math.min(46, H * 0.54), W - 28, Math.min(68, H * 0.76), 5, 8.0, d, 439);
      cdDrawWillowBranch(ctx, W - 1,  Math.min(54, H * 0.62), W - 15, Math.min(66, H * 0.74), W - 14, Math.min(82, H * 0.90), 4, 7.0, d, 447);
      // 几片随风飘散的零星小柳叶
      cdDrawWillowLeaf(ctx, W - 76, 18, 2.35, 6.8, 1.5, d, 0.58);
      cdDrawWillowLeaf(ctx, W - 54, 44, 1.85, 6.2, 1.35, d, 0.52);
      cdDrawWillowLeaf(ctx, W - 26, 62, 2.65, 5.8, 1.3, d, 0.48);
      // 左下角 2 枝自然歪斜小柳枝
      cdDrawWillowBranch(ctx, 0, H - 12, 11, H - 19, 26, H - 20, 4, 7.4, d, 457);
      cdDrawWillowBranch(ctx, 11, H, 23, H - 7, 30, H - 16, 3, 6.6, d, 463);
      ctx.restore();
      cdDrawStippleCorners(ctx, W, H, 420, Math.round(115 * dotScale), d ? '#5EEAD4' : '#38BDF8', '#FFFFFF', d);
      ctx.globalAlpha = 1;
    } else if (themeId === 'autumn-grove') {
      drawCornerGlow(W, 0, 148, d ? '251,146,60' : '253,186,116', d ? 0.22 : 0.26);
      drawCornerGlow(0, H, 92, d ? '245,158,11' : '253,230,138', d ? 0.16 : 0.22);
      const twigCols = d ? ['#FDBA74', '#FCD34D', '#FB923C'] : ['#F59E0B', '#FB923C', '#EA580C'];
      ctx.save();
      ctx.globalAlpha = d ? 0.52 : 0.60;
      // 参照冬日主题布局：右上角沿顶边与右边错落排布大大小小 7 簇枯树枝+沙棘果
      cdDrawMapleTwig(ctx, W - 104, 0, Math.PI * 0.54, 9.5, 2, d, twigCols);
      cdDrawMapleTwig(ctx, W - 74, 0, Math.PI * 0.58, 12.5, 3, d, twigCols);
      cdDrawMapleTwig(ctx, W - 44, 0, Math.PI * 0.64, 14.5, 3, d, twigCols);
      cdDrawMapleTwig(ctx, W - 12, 4, Math.PI * 0.78, 16.5, 3, d, twigCols);
      cdDrawMapleTwig(ctx, W - 1, Math.min(22, H * 0.26), Math.PI * 0.88, 14.5, 3, d, twigCols);
      cdDrawMapleTwig(ctx, W - 1, Math.min(44, H * 0.52), Math.PI * 0.96, 12.0, 2, d, twigCols);
      cdDrawMapleTwig(ctx, W - 1, Math.min(68, H * 0.78), Math.PI * 1.04, 9.5, 2, d, twigCols);
      // 左下角 2 簇呼应小枝
      cdDrawMapleTwig(ctx, 1, H - 7, -Math.PI * 0.16, 10.5, 2, d, twigCols);
      cdDrawMapleTwig(ctx, 12, H - 1, -Math.PI * 0.40, 8.5, 2, d, twigCols);
      ctx.restore();
      cdDrawStippleCorners(ctx, W, H, 519, Math.round(140 * dotScale), d ? '#FB923C' : '#EA7430', d ? '#FDE68A' : '#F59E0B', d);
    } else {
      drawCornerGlow(W, 0, 148, d ? '255,122,122' : '244,138,138', d ? 0.22 : 0.26);
      drawCornerGlow(0, H, 88, d ? '255,122,122' : '244,138,138', d ? 0.14 : 0.18);
      cdDrawMusicCorner(ctx, W, H, d);
      cdDrawStippleCorners(ctx, W, H, 119, Math.round(135 * dotScale), d ? '#FF9494' : '#E86868', d ? '#F5C451' : '#E5A93C', d);
    }
  };

var dtkDecorResizeObs = null;
var dtkDecorResizeTimer = 0;
var dtkDecorFallbackTimer = 0;
var dtkDecorDisposed = false;
var dtkDecorObservedCards = typeof Set === 'function' ? new Set() : null;
var dtkDecorFallbackRetries = 0;

function clearDtkComposerDecor(markDisposed) {
	try {
		if (markDisposed) dtkDecorDisposed = true;
		if (dtkDecorResizeTimer) { clearTimeout(dtkDecorResizeTimer); dtkDecorResizeTimer = 0; }
		if (dtkDecorFallbackTimer) { clearTimeout(dtkDecorFallbackTimer); dtkDecorFallbackTimer = 0; }
		if (dtkDecorResizeObs) { try { dtkDecorResizeObs.disconnect(); } catch (_) {} dtkDecorResizeObs = null; }
		if (dtkDecorObservedCards) dtkDecorObservedCards.clear();
		dtkDecorFallbackRetries = 0;
		if (typeof document === 'undefined') return;
		var oldEls = document.querySelectorAll('.atk-composer-top-art, .atk-composer-corner-art');
		for (var i = 0; i < oldEls.length; i++) oldEls[i].remove();
		var h1 = document.querySelectorAll('[data-dtk-composer-host="1"]');
		for (var j = 0; j < h1.length; j++) h1[j].removeAttribute('data-dtk-composer-host');
		var h2 = document.querySelectorAll('[data-dtk-composer-card-host="1"]');
		for (var k = 0; k < h2.length; k++) h2[k].removeAttribute('data-dtk-composer-card-host');
	} catch (_) {}
}

function ensureDtkDecorResizeObserver() {
	if (dtkDecorDisposed || dtkDecorResizeObs || typeof ResizeObserver !== 'function') return;
	dtkDecorResizeObs = new ResizeObserver(function () {
		if (dtkDecorDisposed || (typeof document !== 'undefined' && document.hidden)) return;
		if (dtkDecorResizeTimer) clearTimeout(dtkDecorResizeTimer);
		dtkDecorResizeTimer = setTimeout(function () {
			dtkDecorResizeTimer = 0;
			if (dtkDecorDisposed || (typeof document !== 'undefined' && document.hidden)) return;
			try {
				var th = getDtkThemeMetaById(dtkActiveStageDecorThemeId);
				syncDtkComposerDecor(th, dtkResolvedMode, dtkRuntimeConfig);
			} catch (_) {}
		}, 65);
	});
}

function syncDtkComposerDecor(theme, polarity, cfg, prequeriedCards) {
	try {
		if (dtkDecorDisposed || typeof document === 'undefined' || !document.querySelectorAll) return;
		var wantTopArt = Boolean(cfg && cfg.composerDecor !== false && cfg.composerTopArt !== false);
		var wantCornerArt = Boolean(cfg && cfg.composerDecor !== false && cfg.composerCornerArt !== false);
		if (!theme || !polarity || !cfg || (!wantTopArt && !wantCornerArt)) {
			clearDtkComposerDecor(false);
			return;
		}
		var cards = prequeriedCards || document.querySelectorAll('[data-composer-card]');
		if (dtkDecorResizeObs && dtkDecorObservedCards && dtkDecorObservedCards.size > 0) {
			var liveSet = typeof Set === 'function' ? new Set() : null;
			if (liveSet && cards) {
				for (var li = 0; li < cards.length; li++) if (cards[li]) liveSet.add(cards[li]);
			}
			dtkDecorObservedCards.forEach(function (oldCard) {
				if (!oldCard || !oldCard.isConnected || (liveSet && !liveSet.has(oldCard))) {
					try { dtkDecorResizeObs.unobserve(oldCard); } catch (_) {}
					dtkDecorObservedCards.delete(oldCard);
				}
			});
		}
		if (!cards || cards.length === 0) return;
		var lowSpec = Boolean(cfg.lowSpecMode);
		var baseSig = theme.id + '|' + polarity + '|' + (lowSpec ? 1 : 0);
		ensureDtkDecorResizeObserver();

		var hadPendingCard = false;
		var observeFailed = false;
		for (var i = 0; i < cards.length; i++) {
			var card = cards[i];
			if (!card) continue;
			if (dtkDecorResizeObs && dtkDecorObservedCards && !dtkDecorObservedCards.has(card)) {
				try {
					dtkDecorResizeObs.observe(card);
					dtkDecorObservedCards.add(card);
				} catch (_) {
					observeFailed = true;
				}
			}
			var r = typeof card.getBoundingClientRect === 'function' ? card.getBoundingClientRect() : null;
			if (!r || r.width < 120 || r.height < 24) {
				hadPendingCard = true;
				continue;
			}
			if (card.getAttribute('data-dtk-composer-host') !== '1') card.setAttribute('data-dtk-composer-host', '1');
			if (card.getAttribute('data-dtk-composer-card-host') !== '1') card.setAttribute('data-dtk-composer-card-host', '1');

			var boxR = 16;
			var radiusCacheKey = theme.id + '|' + Math.round(r.width);
			try {
				if (card.dataset && card.dataset.dtkRadiusCached !== void 0 && card.dataset.dtkRadiusTheme === radiusCacheKey) {
					var cachedR = parseFloat(card.dataset.dtkRadiusCached);
					if (Number.isFinite(cachedR) && cachedR >= 0) boxR = cachedR;
				} else if (typeof getComputedStyle === 'function') {
					var parsedR = parseFloat(getComputedStyle(card).borderTopLeftRadius);
					if (Number.isFinite(parsedR) && parsedR >= 0) {
						boxR = parsedR === 0 ? 0 : Math.max(10, Math.min(30, parsedR));
						if (card.dataset) {
							card.dataset.dtkRadiusCached = String(boxR);
							card.dataset.dtkRadiusTheme = radiusCacheKey;
						}
					}
				}
			} catch (_) {}
			var topW = Math.max(120, Math.round(r.width));
			var topH = 26;
			var cornerW = Math.max(120, Math.round(r.width));
			var cornerH = Math.max(40, Math.round(r.height));

			var topArt = card.querySelector(':scope > .atk-composer-top-art');
			if (!wantTopArt) {
				if (topArt && topArt.parentNode) topArt.parentNode.removeChild(topArt);
			} else {
				if (!topArt) {
					topArt = document.createElement('div');
					topArt.className = 'atk-composer-top-art';
					topArt.setAttribute('data-plugin', PLUGIN_ID);
					topArt.setAttribute('data-dtk-owned', '1');
					topArt.setAttribute('aria-hidden', 'true');
					card.appendChild(topArt);
				}
				var topCv = topArt.querySelector(':scope > canvas');
				if (!topCv) {
					topArt.innerHTML = '';
					topCv = document.createElement('canvas');
					topCv.setAttribute('data-plugin', PLUGIN_ID);
					topCv.setAttribute('data-dtk-owned', '1');
					topArt.appendChild(topCv);
				}
				var prevTopW = Number(topArt.getAttribute('data-atk-decor-w') || 0);
				var prevTopR = Number(topArt.getAttribute('data-atk-decor-r') || 0);
				var prevTopBase = topArt.getAttribute('data-atk-decor-base') || '';
				if (prevTopBase !== baseSig || Math.abs(topW - prevTopW) >= 2 || Math.abs(Math.round(boxR) - prevTopR) >= 1) {
					drawComposerTopCanvas(topCv, topW, topH, theme.id, polarity, lowSpec, boxR);
					var topSig = baseSig + '|' + topW + 'x' + topH + '|' + Math.round(boxR);
					topArt.setAttribute('data-dtk-sig', topSig);
					topArt.setAttribute('data-atk-decor-sig', topSig);
					topArt.setAttribute('data-atk-decor-base', baseSig);
					topArt.setAttribute('data-atk-decor-w', String(topW));
					topArt.setAttribute('data-atk-decor-r', String(Math.round(boxR)));
				}
			}

			var cornerArt = card.querySelector(':scope > .atk-composer-corner-art');
			if (!wantCornerArt) {
				if (cornerArt && cornerArt.parentNode) cornerArt.parentNode.removeChild(cornerArt);
			} else {
				if (!cornerArt) {
					cornerArt = document.createElement('div');
					cornerArt.className = 'atk-composer-corner-art';
					cornerArt.setAttribute('data-plugin', PLUGIN_ID);
					cornerArt.setAttribute('data-dtk-owned', '1');
					cornerArt.setAttribute('aria-hidden', 'true');
					card.insertBefore(cornerArt, card.firstChild);
				}
				var cornerCv = cornerArt.querySelector(':scope > canvas');
				if (!cornerCv) {
					cornerArt.innerHTML = '';
					cornerCv = document.createElement('canvas');
					cornerCv.setAttribute('data-plugin', PLUGIN_ID);
					cornerCv.setAttribute('data-dtk-owned', '1');
					cornerArt.appendChild(cornerCv);
				}
				var prevCW = Number(cornerArt.getAttribute('data-atk-decor-w') || 0);
				var prevCH = Number(cornerArt.getAttribute('data-atk-decor-h') || 0);
				var prevCBase = cornerArt.getAttribute('data-atk-decor-base') || '';
				if (prevCBase !== baseSig || Math.abs(cornerW - prevCW) >= 2 || Math.abs(cornerH - prevCH) >= 2) {
					drawComposerCornerCanvas(cornerCv, cornerW, cornerH, theme.id, polarity, lowSpec);
					var cornerSig = baseSig + '|' + cornerW + 'x' + cornerH;
					cornerArt.setAttribute('data-dtk-sig', cornerSig);
					cornerArt.setAttribute('data-atk-decor-sig', cornerSig);
					cornerArt.setAttribute('data-atk-decor-base', baseSig);
					cornerArt.setAttribute('data-atk-decor-w', String(cornerW));
					cornerArt.setAttribute('data-atk-decor-h', String(cornerH));
				}
			}
		}
		if (!hadPendingCard && !observeFailed) {
			dtkDecorFallbackRetries = 0;
		} else if ((!dtkDecorResizeObs || observeFailed) && !dtkDecorFallbackTimer && !dtkDecorDisposed && dtkDecorFallbackRetries < 3 && !(typeof document !== 'undefined' && document.hidden)) {
			dtkDecorFallbackRetries += 1;
			dtkDecorFallbackTimer = setTimeout(function () {
				dtkDecorFallbackTimer = 0;
				if (!dtkDecorDisposed) syncDtkComposerDecor(getDtkThemeMetaById(dtkActiveStageDecorThemeId), dtkResolvedMode, dtkRuntimeConfig);
			}, 300);
		}
	} catch (_) {}
}

var dtkSwitchingTimer = null;
var dtkSwitchingRaf = 0;

function triggerDtkSwitchingLock() {
	if (typeof document === 'undefined' || !document.documentElement) return;
	var root = document.documentElement;
	root.setAttribute('data-dtk-switching', '1');
	if (dtkSwitchingTimer !== null) { clearTimeout(dtkSwitchingTimer); dtkSwitchingTimer = null; }
	if (dtkSwitchingRaf && typeof cancelAnimationFrame === 'function') { cancelAnimationFrame(dtkSwitchingRaf); dtkSwitchingRaf = 0; }
	var release = function () {
		dtkSwitchingRaf = 0;
		if (dtkSwitchingTimer !== null) { clearTimeout(dtkSwitchingTimer); dtkSwitchingTimer = null; }
		try { if (document.documentElement) document.documentElement.removeAttribute('data-dtk-switching'); } catch (_) {}
	};
	if (typeof requestAnimationFrame === 'function') {
		dtkSwitchingRaf = requestAnimationFrame(function () {
			dtkSwitchingRaf = requestAnimationFrame(release);
		});
	}
	dtkSwitchingTimer = setTimeout(release, 120);
}

function makeDtkAmbientApi() {
	return {
		IS_TOP_WINDOW: (function () { try { return typeof window !== 'undefined' && (!window.top || window.top === window); } catch (_) { return false; } })(),
		getSetting: function (key) {
			if (dtkRuntimeConfig && dtkRuntimeConfig[key] !== undefined && dtkRuntimeConfig[key] !== null && dtkRuntimeConfig[key] !== '') return dtkRuntimeConfig[key];
			return DEFAULT_CONFIG[key];
		},
		getAmbientDensity: function () {
			var v = dtkRuntimeConfig && typeof dtkRuntimeConfig.ambientDensity === 'number' ? dtkRuntimeConfig.ambientDensity : 2.5;
			return Math.max(0.5, Math.min(5.0, Math.round(v * 2) / 2));
		},
		getAmbientScale: function () {
			var v = dtkRuntimeConfig && typeof dtkRuntimeConfig.ambientScale === 'number' ? dtkRuntimeConfig.ambientScale : 2.5;
			return Math.max(0.5, Math.min(5.0, Math.round(v * 2) / 2));
		},
		getAmbientSpeed: function () {
			var v = dtkRuntimeConfig && typeof dtkRuntimeConfig.ambientSpeed === 'number' ? dtkRuntimeConfig.ambientSpeed : 1.0;
			return Math.max(0, Math.min(5.0, Math.round(v * 2) / 2));
		},
		getAmbientOpacity: function () {
			var v = dtkRuntimeConfig && typeof dtkRuntimeConfig.ambientOpacity === 'number' ? dtkRuntimeConfig.ambientOpacity : 0.6;
			return Math.max(0.1, Math.min(1.0, Math.round(v * 10) / 10));
		},
		markNode: function (el) {
			if (el && typeof el.setAttribute === 'function') {
				el.setAttribute('data-plugin', PLUGIN_ID);
				el.setAttribute('data-dtk-owned', '1');
			}
			return el;
		}
	};
}

function syncThemeAndFeatures(cfgPatch) {
	if (dtkSyncingTheme) return;
	dtkSyncingTheme = true;
	try {
		if (cfgPatch && typeof cfgPatch === 'object') {
			dtkRuntimeConfig = Object.assign({}, dtkRuntimeConfig, cfgPatch);
		}
		var cfg = dtkRuntimeConfig;
		var theme = getDtkThemeById(cfg.themeId);
		var themeId = theme ? theme.id : 'native';
		var paletteDepth = normalizeDtkPaletteDepth(cfg.paletteDepth);
		var resolvedAmbientId = resolveDtkSlotThemeId(cfg.ambientTheme, themeId);
		var resolvedStageDecorId = resolveDtkSlotThemeId(cfg.stageDecorTheme, themeId);
		var resolvedIconId = resolveDtkSlotThemeId(cfg.iconTheme, themeId);
		dtkActiveThemeId = themeId;
		dtkActiveAmbientThemeId = resolvedAmbientId;
		dtkActiveStageDecorThemeId = resolvedStageDecorId;
		dtkActiveIconThemeId = resolvedIconId;
		dtkSoundEnabled = Boolean(cfg.soundEnabled);

		var ap = (cfg.appearance === 'light' || cfg.appearance === 'dark') ? cfg.appearance : 'auto';
		var contrast = cfg.contrast === 'strong' ? 'strong' : 'default';
		var resolved = detectHostPolarity(ap);
		dtkResolvedMode = resolved;

		var flagsSig = [
			cfg.ambientFx !== false ? 1 : 0,
			cfg.eqDock !== false ? 1 : 0,
			cfg.stageActors !== false ? 1 : 0,
			cfg.stageWeather !== false ? 1 : 0,
			cfg.composerDecor !== false ? 1 : 0,
			cfg.composerTopArt !== false ? 1 : 0,
			cfg.composerCornerArt !== false ? 1 : 0,
			cfg.sidebarEq !== false ? 1 : 0,
			cfg.sidebarEqAnim !== false ? 1 : 0,
			cfg.workspaceVinyl !== false ? 1 : 0,
			cfg.playStopBtn !== false ? 1 : 0,
			(cfg.playBtnStyle === 'plane' || cfg.playBtnStyle === 'vinyl') ? cfg.playBtnStyle : 'arrow',
			cfg.playBtnPulse !== false ? 1 : 0,
			cfg.lowSpecMode ? 1 : 0,
			typeof cfg.ambientDensity === 'number' ? cfg.ambientDensity : 2.5,
			typeof cfg.ambientScale === 'number' ? cfg.ambientScale : 2.5,
			typeof cfg.ambientSpeed === 'number' ? cfg.ambientSpeed : 1.0,
			typeof cfg.ambientOpacity === 'number' ? cfg.ambientOpacity : 0.6,
			resolvedAmbientId,
			resolvedStageDecorId,
			resolvedIconId
		].join('|');
		var decorSig = resolvedStageDecorId + '|' + resolved + '|' + (cfg.composerDecor !== false ? 1 : 0) + '|' + (cfg.composerTopArt !== false ? 1 : 0) + '|' + (cfg.composerCornerArt !== false ? 1 : 0) + '|' + (cfg.lowSpecMode ? 1 : 0);

		var themeChanged = dtkLastAppliedThemeId !== themeId;
		var depthChanged = dtkLastAppliedPaletteDepth !== paletteDepth;
		var ambientChanged = dtkLastAppliedAmbientId !== resolvedAmbientId;
		var stageDecorChanged = dtkLastAppliedStageDecorId !== resolvedStageDecorId;
		var iconChanged = dtkLastAppliedIconId !== resolvedIconId;
		var modeChanged = dtkLastAppliedMode !== resolved;
		var apChanged = dtkLastAppliedAppearance !== ap;
		var contrastChanged = dtkLastAppliedContrast !== contrast;
		var flagsChanged = dtkLastAppliedFlagsSig !== flagsSig;
		var decorChanged = dtkLastAppliedDecorSig !== decorSig;

		if (!themeChanged && !depthChanged && !ambientChanged && !stageDecorChanged && !iconChanged && !modeChanged && !apChanged && !contrastChanged && !flagsChanged && !decorChanged) {
			return;
		}

		if ((themeChanged || depthChanged || ambientChanged || stageDecorChanged || iconChanged || modeChanged || apChanged || contrastChanged || flagsChanged) && typeof document !== 'undefined' && document.documentElement) {
			var root = document.documentElement;
			root.setAttribute('data-dtk-id', themeId);
			root.setAttribute('data-dtk-mode', resolved);
			root.setAttribute('data-dtk-contrast', contrast);
			root.setAttribute('data-dtk-ambient-theme', resolvedAmbientId);
			root.setAttribute('data-dtk-stage-theme', resolvedStageDecorId);
			root.setAttribute('data-dtk-icon-theme', resolvedIconId);
			root.setAttribute('data-dtk-has-icon-theme', resolvedIconId !== 'none' ? '1' : '0');
			if (contrast === 'strong') root.setAttribute('data-atk-contrast', 'strong');
			else root.removeAttribute('data-atk-contrast');
			if (ap === 'light' || ap === 'dark') root.setAttribute('data-dtk-theme', ap);
			else root.removeAttribute('data-dtk-theme');
			root.setAttribute('data-dtk-ambient-fx', (cfg.ambientFx !== false && resolvedAmbientId !== 'none') ? '1' : '0');
			root.setAttribute('data-dtk-eq-dock', (cfg.eqDock !== false && resolvedStageDecorId !== 'none') ? '1' : '0');
			root.setAttribute('data-dtk-stage-actors', cfg.stageActors !== false ? '1' : '0');
			root.setAttribute('data-dtk-stage-weather', cfg.stageWeather !== false ? '1' : '0');
			root.setAttribute('data-dtk-composer-decor', (cfg.composerDecor !== false && resolvedStageDecorId !== 'none') ? '1' : '0');
			root.setAttribute('data-dtk-composer-top-art', (cfg.composerDecor !== false && cfg.composerTopArt !== false && resolvedStageDecorId !== 'none') ? '1' : '0');
			root.setAttribute('data-dtk-composer-corner-art', (cfg.composerDecor !== false && cfg.composerCornerArt !== false && resolvedStageDecorId !== 'none') ? '1' : '0');
			root.setAttribute('data-dtk-sidebar-eq', (cfg.sidebarEq !== false && resolvedIconId !== 'none') ? '1' : '0');
			root.setAttribute('data-dtk-sidebar-eq-anim', (cfg.sidebarEq !== false && cfg.sidebarEqAnim !== false) ? '1' : '0');
			root.setAttribute('data-dtk-ws-vinyl', (cfg.workspaceVinyl !== false && resolvedIconId !== 'none') ? '1' : '0');
			if ((themeChanged || modeChanged) && dtkLastAppliedThemeId !== null) {
				triggerDtkSwitchingLock();
			}
			root.setAttribute('data-dtk-play-btn', (cfg.playStopBtn !== false && resolvedIconId !== 'none') ? '1' : '0');
			root.setAttribute('data-dtk-play-btn-style', (cfg.playBtnStyle === 'plane' || cfg.playBtnStyle === 'vinyl') ? cfg.playBtnStyle : 'arrow');
			root.setAttribute('data-dtk-play-btn-pulse', (cfg.playStopBtn !== false && cfg.playBtnPulse !== false && resolvedIconId !== 'none') ? '1' : '0');
			root.setAttribute('data-dtk-low-spec', cfg.lowSpecMode ? '1' : '0');
		}

		// 1 & 2. DSH theme.overrideTokens + Global CSS
		var paletteChanged = themeChanged || contrastChanged || depthChanged;
		var styleNeedsRebuild = paletteChanged || iconChanged || ambientChanged || stageDecorChanged;
		var themeTokens = styleNeedsRebuild ? (theme ? themeJsonToDshTokens(theme, contrast, paletteDepth) : {}) : null;
		if (paletteChanged && dtkThemeCtx && dtkThemeCtx.theme && typeof dtkThemeCtx.theme.overrideTokens === 'function') {
			if (dtkTokenDisposer) {
				try { dtkTokenDisposer(); } catch (_) {}
				dtkTokenDisposer = null;
			}
			if (theme) {
				try {
					dtkTokenDisposer = dtkThemeCtx.theme.overrideTokens('dsh-theme-kit-' + theme.id, themeTokens);
				} catch (_) {}
			}
		}
		if (styleNeedsRebuild && dtkStyleTag) {
			var extrasCssParts = [];
			if (typeof DTK_EXTRAS_CSS_MAP === 'object') {
				if (resolvedAmbientId !== 'none' && DTK_EXTRAS_CSS_MAP[resolvedAmbientId]) extrasCssParts.push(DTK_EXTRAS_CSS_MAP[resolvedAmbientId]);
				if (resolvedStageDecorId !== 'none' && resolvedStageDecorId !== resolvedAmbientId && DTK_EXTRAS_CSS_MAP[resolvedStageDecorId]) extrasCssParts.push(DTK_EXTRAS_CSS_MAP[resolvedStageDecorId]);
			}
			dtkStyleTag.textContent = buildDtkSharedCss(theme, themeTokens, extrasCssParts.join('\n'), contrast, paletteDepth, resolvedIconId);
		}

		// 3. Extras (Canvas ambient particles + composer top stage — supports independent mix-and-match + native whale)
		if ((!dtkExtrasRegistered || (typeof window !== 'undefined' && !window.__ATK_EXTRAS_REGISTRY__)) && typeof dtkRegisterBuiltinExtras === 'function') {
			dtkRegisterBuiltinExtras();
			dtkExtrasRegistered = true;
		}
		if (typeof window !== 'undefined' && window.__ATK_EXTRAS_REGISTRY__ && !window.__ATK_EXTRAS_REGISTRY__.native && window.__ATK_AMBIENT_ENGINE__ && typeof window.__ATK_AMBIENT_ENGINE__.createNativeWhaleExtras === 'function') {
			window.__ATK_EXTRAS_REGISTRY__.native = window.__ATK_AMBIENT_ENGINE__.createNativeWhaleExtras;
		}
		var extrasPairKey = resolvedAmbientId + '|' + resolvedStageDecorId;
		if (dtkActiveExtrasId !== extrasPairKey) {
			if (dtkActiveExtrasDispose) {
				try { dtkActiveExtrasDispose(); } catch (_) {}
				dtkActiveExtrasDispose = null;
			}
			dtkActiveExtrasId = extrasPairKey;
			var reg = typeof window !== 'undefined' ? window.__ATK_EXTRAS_REGISTRY__ : null;
			var eng = typeof window !== 'undefined' ? window.__ATK_AMBIENT_ENGINE__ : null;
			var ambFn = (resolvedAmbientId !== 'none' && reg && typeof reg[resolvedAmbientId] === 'function') ? reg[resolvedAmbientId] : null;
			var stgFn = (resolvedStageDecorId !== 'none' && reg && typeof reg[resolvedStageDecorId] === 'function') ? reg[resolvedStageDecorId] : null;
			if ((ambFn || stgFn) && eng && typeof eng.mountPair === 'function') {
				try {
					dtkActiveExtrasDispose = eng.mountPair(makeDtkAmbientApi(), ambFn, stgFn);
				} catch (_) {}
			}
		} else if ((modeChanged || flagsChanged) && typeof window !== 'undefined' && typeof window.__ATK_EXTRAS_REFRESH__ === 'function') {
			try { window.__ATK_EXTRAS_REFRESH__({ __fromApplyAll: true }); } catch (_) {}
		}

		// 4. Composer arc & corner decor (follows stageDecorTheme)
		if (decorChanged) {
			syncDtkComposerDecor(getDtkThemeMetaById(resolvedStageDecorId), resolved, cfg);
		}

		// 4.2 Refresh existing sidebar running icons when iconTheme changes
		if (iconChanged && typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') {
			try {
				var runRows = document.querySelectorAll('[data-dtk-now-playing="1"]');
				for (var ri = 0; ri < runRows.length; ri++) syncRunningIconOnRow(runRows[ri], true);
			} catch (_) {}
		}

		dtkLastAppliedThemeId = themeId;
		dtkLastAppliedPaletteDepth = paletteDepth;
		dtkLastAppliedAmbientId = resolvedAmbientId;
		dtkLastAppliedStageDecorId = resolvedStageDecorId;
		dtkLastAppliedIconId = resolvedIconId;
		dtkLastAppliedMode = resolved;
		dtkLastAppliedAppearance = ap;
		dtkLastAppliedContrast = contrast;
		dtkLastAppliedFlagsSig = flagsSig;
		dtkLastAppliedDecorSig = decorSig;

		// 4.5 同步 MutationObserver 监听模式
		if ((themeChanged || iconChanged || stageDecorChanged) && typeof dtkSyncCopyHookState === 'function') {
			try { dtkSyncCopyHookState(); } catch (_) {}
		}

		// 5. Notify React subscribers
		if ((themeChanged || depthChanged || iconChanged || modeChanged || contrastChanged) && typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
			window.dispatchEvent(new CustomEvent('dtk-theme-changed', { detail: { themeId: themeId, iconThemeId: resolvedIconId, mode: resolved, contrast: contrast, paletteDepth: paletteDepth } }));
		}
	} catch (_) {
	} finally {
		dtkSyncingTheme = false;
	}
}

function syncThemeAppearance(appearance) {
	var ap = (appearance === 'light' || appearance === 'dark') ? appearance : 'auto';
	syncThemeAndFeatures({ appearance: ap });
	if (dtkLastWatchedAppearance === ap) return;
	dtkLastWatchedAppearance = ap;
	if (dtkMediaQueryCleanup) {
		try { dtkMediaQueryCleanup(); } catch (_) {}
		dtkMediaQueryCleanup = null;
	}
	if (ap === 'auto' && typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
		var mq = window.matchMedia('(prefers-color-scheme: dark)');
		var onChange = function () { syncThemeAndFeatures(); };
		if (mq && typeof mq.addEventListener === 'function') {
			mq.addEventListener('change', onChange);
			dtkMediaQueryCleanup = function () { mq.removeEventListener('change', onChange); };
		}
	}
}

function playDtkCompletionChime() {
	try {
		if (typeof window === 'undefined') return false;
		var AudioCtx = window.AudioContext || window.webkitAudioContext;
		if (typeof AudioCtx !== 'function') return false;
		var ac = new AudioCtx();
		var now = ac.currentTime;
		var notes = [587.33, 880.0];
		for (var i = 0; i < notes.length; i++) {
			var osc = ac.createOscillator();
			var gain = ac.createGain();
			osc.type = 'sine';
			osc.frequency.setValueAtTime(notes[i], now + i * 0.11);
			gain.gain.setValueAtTime(0.0001, now + i * 0.11);
			gain.gain.exponentialRampToValueAtTime(0.045, now + i * 0.11 + 0.02);
			gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.11 + 0.28);
			osc.connect(gain);
			gain.connect(ac.destination);
			osc.start(now + i * 0.11);
			osc.stop(now + i * 0.11 + 0.30);
		}
		setTimeout(function () { try { ac.close(); } catch (_) {} }, 700);
		return true;
	} catch (_) {
		return false;
	}
}

var dtkSettlePulseGen = 0;
function triggerSettlePulse() {
	try {
		if (dtkRuntimeConfig && (dtkRuntimeConfig.playStopBtn === false || dtkRuntimeConfig.playBtnPulse === false)) return;
		if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
		var gen = ++dtkSettlePulseGen;
		var btns = document.querySelectorAll('button[data-dtk-play-btn="play"], button[data-dtk-play-btn="stop"]');
		for (var i = 0; i < btns.length; i++) {
			var btn = btns[i];
			if (!btn || !btn.classList) continue;
			btn.classList.remove('dtk-settle-pulse');
			var pulseFn = (function (b, myGen) {
				return function () {
					try {
						if (dtkSettlePulseGen !== myGen || !b || !b.classList) return;
						b.classList.add('dtk-settle-pulse');
						setTimeout(function () { try { if (dtkSettlePulseGen === myGen && b && b.classList) b.classList.remove('dtk-settle-pulse'); } catch (_) {} }, 400);
					} catch (_) {}
				};
			})(btn, gen);
			if (typeof requestAnimationFrame === 'function') requestAnimationFrame(pulseFn);
			else setTimeout(pulseFn, 0);
		}
	} catch (_) {}
}

function syncRunningIconOnRow(row, active) {
	try {
		if (!row || typeof row.querySelector !== 'function') return;
		var existing = row.querySelector('.dtk-running-icon');
		if (dtkRuntimeConfig && dtkRuntimeConfig.sidebarEq === false) {
			if (row.getAttribute('data-dtk-now-playing') !== null) row.removeAttribute('data-dtk-now-playing');
			if (existing) existing.remove();
			return;
		}
		var theme = getDtkThemeMetaById(dtkActiveIconThemeId);
		var svg = theme && (theme.runningIconSvg || theme.iconSvg);
		if (active && theme) {
			if (row.getAttribute('data-dtk-now-playing') !== '1') row.setAttribute('data-dtk-now-playing', '1');
			if (!existing) {
				var wrap = document.createElement('span');
				wrap.className = 'dtk-running-icon';
				wrap.setAttribute('data-plugin', PLUGIN_ID);
				wrap.setAttribute('aria-hidden', 'true');
				wrap.innerHTML = svg || '';
				wrap.setAttribute('data-dtk-theme-id', theme.id);
				row.appendChild(wrap);
			} else if (existing.getAttribute('data-dtk-theme-id') !== theme.id) {
				existing.innerHTML = svg || '';
				existing.setAttribute('data-dtk-theme-id', theme.id);
			}
		} else {
			if (row.getAttribute('data-dtk-now-playing') !== null) row.removeAttribute('data-dtk-now-playing');
			if (existing) existing.remove();
		}
	} catch (_) {}
}

function cleanupAllRunningIcons() {
	try {
		if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
		var nodes = document.querySelectorAll('.dtk-running-icon');
		for (var i = 0; i < nodes.length; i++) nodes[i].remove();
		var rows = document.querySelectorAll('[data-dtk-now-playing]');
		for (var j = 0; j < rows.length; j++) rows[j].removeAttribute('data-dtk-now-playing');
	} catch (_) {}
}

var dtkLastStreamingAttr = null;
function syncStreamingState(isStreaming, source) {
	try {
		if (typeof document === 'undefined' || !document.documentElement) return;
		if (source === 'dom') dtkDomRunning = Boolean(isStreaming);
		else if (source === 'live') dtkLiveStreaming = Boolean(isStreaming);
		else { dtkDomRunning = Boolean(isStreaming); dtkLiveStreaming = Boolean(isStreaming); }
		var next = Boolean(dtkDomRunning || dtkLiveStreaming);
		if (source !== 'switch' && dtkWasStreaming && !next) {
			triggerSettlePulse();
			if (dtkSoundEnabled) playDtkCompletionChime();
		}
		dtkWasStreaming = next;
		if (typeof window !== 'undefined') window.__DTK_IS_STREAMING__ = next;
		if (dtkLastStreamingAttr !== next) {
			dtkLastStreamingAttr = next;
			if (next) document.documentElement.setAttribute('data-dtk-streaming', '1');
			else document.documentElement.removeAttribute('data-dtk-streaming');
			if (source !== 'switch' && typeof window !== 'undefined' && typeof window.__ATK_EXTRAS_REFRESH__ === 'function') {
				try { window.__ATK_EXTRAS_REFRESH__({ streamingChanged: true, __fromApplyAll: true }); } catch (_) {}
			}
		}
	} catch (_) {}
}

function readDtkConversationSessionId() {
	try {
		if (typeof document === 'undefined' || typeof document.querySelector !== 'function') return null;
		var host = document.querySelector('[data-conversation-session]');
		if (!host || typeof host.getAttribute !== 'function') return null;
		var val = host.getAttribute('data-conversation-session');
		return typeof val === 'string' ? val : '';
	} catch (_) {
		return null;
	}
}

/* 会话切换检测放在始终运行的 DOM 层，覆盖 hero/空白会话（不挂载胶囊）以及胶囊 effect 晚于 DOM 扫描的情况 */
function syncDtkSessionFromDom() {
	var sid = readDtkConversationSessionId();
	if (sid === null) return false;
	if (!dtkObservedSessionReady) {
		dtkObservedSessionReady = true;
		dtkObservedSessionId = sid;
		if (sid) dtkCurrentSessionId = sid;
		return false;
	}
	if (sid === dtkObservedSessionId) return false;
	dtkObservedSessionId = sid;
	if (sid) dtkCurrentSessionId = sid;
	/* 静默复位流式状态，避免旧会话的 dtkWasStreaming 在 DOM 下降沿误触发回弹与提示音 */
	syncStreamingState(false, 'switch');
	try {
		if (typeof window !== 'undefined' && typeof window.__ATK_EXTRAS_REFRESH__ === 'function') {
			window.__ATK_EXTRAS_REFRESH__({ conversationChanged: true });
		}
	} catch (_) {}
	return true;
}

var DTK_DIRTY_COMPOSER = 1;
var DTK_DIRTY_SIDEBAR = 2;
var DTK_DIRTY_CONTENT = 4;
var DTK_DIRTY_ALL = 7;

var DTK_ROW_RUN_SEL = '[data-chat-running], [data-status="running"], [aria-busy="true"], [role="progressbar"], [class*="_running"], [class*="_spinner"], [class*="spinner" i], [class*="_loading"], [class*="animate-spin"]';

function scanDtkDomEnhancements(dirtyMask, contentRoots) {
	try {
		if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
		syncDtkSessionFromDom();
		var mask = typeof dirtyMask === 'number' ? dirtyMask : DTK_DIRTY_ALL;
		var wantComposer = (mask & DTK_DIRTY_COMPOSER) !== 0;
		var wantSidebar = (mask & DTK_DIRTY_SIDEBAR) !== 0;
		var wantContent = (mask & DTK_DIRTY_CONTENT) !== 0;

		var cards = (wantComposer || wantSidebar) ? document.querySelectorAll('[data-composer-card]') : null;
		if (wantComposer || mask === DTK_DIRTY_ALL) {
			var wsNow = Boolean((cards && cards.length > 0) || (typeof document.querySelector === 'function' && document.querySelector('[data-testid="conversation-view"]')));
			if (wsNow !== dtkLastWorkspacePresent) {
				dtkLastWorkspacePresent = wsNow;
				if (typeof window !== 'undefined' && typeof window.__ATK_EXTRAS_REFRESH__ === 'function') {
					try { window.__ATK_EXTRAS_REFRESH__({ workspaceVisibleChanged: true, __fromApplyAll: true }); } catch (_) {}
				}
			}
		}

		// 1) 标记官方自带的统计胶囊：DSH 0.3 官方节点带稳定的 data-composer-stat（activity / usage），
		// 直接标记该锚点；同时保留下方启发式作为旧版本/异常结构兜底。
		var dockStatAnchors = document.querySelectorAll('[data-composer-dock] [data-composer-stat]:not([data-dtk-official-ctx="1"])');
		for (var sai = 0; sai < dockStatAnchors.length; sai++) {
			var statAnchor = dockStatAnchors[sai];
			if (statAnchor && !(typeof statAnchor.closest === 'function' && statAnchor.closest('.dtk-dock-wrap'))) {
				statAnchor.setAttribute('data-dtk-official-ctx', '1');
			}
		}
		var dockBtns = wantComposer ? document.querySelectorAll('[data-composer-dock] button:not([data-dtk-official-ctx="1"]), [data-composer-seat] button:not([data-dtk-official-ctx="1"]), [data-composer-card] button:not([data-dtk-official-ctx="1"])') : [];
		for (var i = 0; i < dockBtns.length; i++) {
			var btn = dockBtns[i];
			if (!btn || (typeof btn.closest === 'function' && btn.closest('.dtk-dock-wrap, [data-plugin]'))) continue;
			var cls = String(btn.className || '');
			if (cls.indexOf('dtk-capsule-pill') >= 0) continue;
			var txt = String(btn.textContent || '').trim();
			var label = String((btn.getAttribute && (btn.getAttribute('aria-label') || btn.getAttribute('title'))) || '');
			var ctxSig = txt + '|' + label;
			if (btn._dtkCtxSig === ctxSig) continue;
			btn._dtkCtxSig = ctxSig;
			var hasRingSvg = typeof btn.querySelector === 'function' && Boolean(btn.querySelector('svg circle'));
			var isPctRing = hasRingSvg && /^\d{1,3}%$/.test(txt);
			var isCtxLabel = /(上下文|context)/i.test(label) && (/%/.test(label) || /%/.test(txt));
			var isUsagePill = /tok\b/i.test(txt) && /(缓存|cache)/i.test(txt);
			var isActivityPill = (/\d+\s*轮\s*\d+\s*步/.test(txt) || /\d+\s*turns?/i.test(txt)) && (/tok\/s/i.test(txt) || /步/.test(txt));
			if (isPctRing || isCtxLabel || isUsagePill || isActivityPill) {
				if (btn.getAttribute('data-dtk-official-ctx') !== '1') btn.setAttribute('data-dtk-official-ctx', '1');
				var statOwner = typeof btn.closest === 'function' ? btn.closest('[data-composer-stat]') : null;
				if (statOwner && statOwner.getAttribute('data-dtk-official-ctx') !== '1') statOwner.setAttribute('data-dtk-official-ctx', '1');
				if (isPctRing || isCtxLabel) {
					// DSH ContextMeter 的根 <span> 是 dock 的直接子元素，与 slot 渲染容器并列
					var dockEl = typeof btn.closest === 'function' ? btn.closest('[data-composer-dock]') : null;
					var cmRoot = btn;
					while (dockEl && cmRoot && cmRoot.parentElement && cmRoot.parentElement !== dockEl) cmRoot = cmRoot.parentElement;
					if (cmRoot && cmRoot.parentElement === dockEl && cmRoot.getAttribute('data-dtk-official-ctx') !== '1') {
						cmRoot.setAttribute('data-dtk-official-ctx', '1');
					}
				}
			}
		}

		// 2) 标记侧栏工作区双态图标
		var wsRows = wantSidebar ? document.querySelectorAll('[data-row-key^="workspace:"], [class$="_projectRow"], [class*="_projectRow "], [class*="_projectRow_"]') : [];
		for (var j = 0; j < wsRows.length; j++) {
			var row = wsRows[j];
			if (!row || typeof row.querySelector !== 'function') continue;
			var isOpen = null;
			var expAttr = row.getAttribute ? row.getAttribute('aria-expanded') : null;
			if (expAttr === 'true' || expAttr === 'false') isOpen = expAttr === 'true';
			else {
				var expBtn = row.querySelector('[aria-expanded]');
				if (expBtn && expBtn.getAttribute) {
					var bExp = expBtn.getAttribute('aria-expanded');
					if (bExp === 'true' || bExp === 'false') isOpen = bExp === 'true';
				}
			}
			if (isOpen === null && row.getAttribute) {
				var dExp = row.getAttribute('data-expanded') || row.getAttribute('data-open');
				if (dExp === 'true' || dExp === '1') isOpen = true;
				else if (dExp === 'false' || dExp === '0') isOpen = false;
			}
			if (isOpen === null) {
				var nextEl = row.nextElementSibling;
				var nextKey = nextEl && nextEl.getAttribute ? String(nextEl.getAttribute('data-row-key') || '') : '';
				isOpen = nextKey.indexOf('session:') === 0 || nextKey.indexOf('overflow:') === 0;
			}
			var iconWrap = row.querySelector('[class$="_folder"], [class*="_folder "], [class*="_folder_"]') ||
				row.querySelector('[class$="_slot"], [class*="_slot "], [class*="_slot_"]');
			if (!iconWrap) {
				var firstSvg = row.querySelector('svg');
				if (firstSvg && firstSvg.parentElement && firstSvg.parentElement !== row) iconWrap = firstSvg.parentElement;
			}
			if (iconWrap && typeof iconWrap.setAttribute === 'function') {
				var desired = isOpen ? 'open' : 'closed';
				if (iconWrap.getAttribute('data-dtk-ws-icon') !== desired) iconWrap.setAttribute('data-dtk-ws-icon', desired);
			}
		}

		// 3) 标记发送/停止按钮为 ▶ / ❚❚
		for (var ci = 0; wantComposer && cards && ci < cards.length; ci++) {
			var card = cards[ci];
			if (!card || typeof card.querySelectorAll !== 'function') continue;
			var cardBtns = card.querySelectorAll('button');
			var targetBtn = null;
			var btnMode = 'play';
			for (var bi = 0; bi < cardBtns.length; bi++) {
				var cb = cardBtns[bi];
				if (!cb || (typeof cb.closest === 'function' && cb.closest('.dtk-dock-wrap'))) continue;
				var lbl = String((cb.getAttribute && (cb.getAttribute('aria-label') || cb.getAttribute('title'))) || '');
				var bType = String((cb.getAttribute && cb.getAttribute('type')) || '').toLowerCase();
				if (/(停止|中止|取消生成|stop|abort|cancel)/i.test(lbl)) {
					targetBtn = cb; btnMode = 'stop'; break;
				}
				if (bType === 'submit' || /(发送|send|submit)/i.test(lbl)) {
					targetBtn = cb; btnMode = 'play';
				}
			}
			if (!targetBtn && cardBtns.length > 0) {
				var lastBtn = cardBtns[cardBtns.length - 1];
				if (lastBtn && !(typeof lastBtn.closest === 'function' && lastBtn.closest('.dtk-dock-wrap')) &&
					!String(lastBtn.textContent || '').trim() && typeof lastBtn.querySelector === 'function' && lastBtn.querySelector('svg')) {
					targetBtn = lastBtn;
					btnMode = (typeof document.querySelector === 'function' && document.querySelector('[data-chat-running]')) ? 'stop' : 'play';
				}
			}
			for (var bi2 = 0; bi2 < cardBtns.length; bi2++) {
				var staleBtn = cardBtns[bi2];
				if (staleBtn && staleBtn !== targetBtn && typeof staleBtn.getAttribute === 'function' && staleBtn.getAttribute('data-dtk-play-btn')) {
					try { staleBtn.removeAttribute('data-dtk-play-btn'); if (staleBtn.classList) staleBtn.classList.remove('dtk-settle-pulse'); } catch (_) {}
				}
			}
			if (targetBtn && typeof targetBtn.setAttribute === 'function') {
				if (targetBtn.getAttribute('data-dtk-play-btn') !== btnMode) targetBtn.setAttribute('data-dtk-play-btn', btnMode);
			}
		}

		// 4) 同步输入框顶边弧线装饰（复用已查询的 cards）
		if (wantComposer) {
			var theme = getDtkThemeMetaById(dtkActiveStageDecorThemeId);
			syncDtkComposerDecor(theme, dtkResolvedMode, dtkRuntimeConfig, cards);
		}

		// 5) 标记运行中会话行（仅在侧栏或输入框脏时执行）
		if (wantSidebar || wantComposer) {
		var hasVisibleComposer = false;
		if (cards && cards.length > 0) {
			for (var vci = 0; vci < cards.length; vci++) {
				var cCard = cards[vci];
				if (!cCard) continue;
				if (typeof cCard.getBoundingClientRect !== 'function') { hasVisibleComposer = true; break; }
				var cRect = cCard.getBoundingClientRect();
				if (cRect && cRect.width >= 120 && cRect.height >= 20 && (typeof cRect.bottom !== 'number' || cRect.bottom > 0)) {
					hasVisibleComposer = true; break;
				}
			}
		}
		var domActiveNow = false;
		if (hasVisibleComposer && typeof document.querySelector === 'function') {
			if (document.querySelector('[data-dtk-play-btn="stop"]')) {
				domActiveNow = true;
			} else if (typeof document.querySelectorAll === 'function') {
				var chatRunEls = document.querySelectorAll('[data-chat-running]');
				for (var cri = 0; cri < chatRunEls.length; cri++) {
					var cre = chatRunEls[cri];
					if (cre && (typeof cre.closest !== 'function' || !cre.closest('[data-row-key]'))) {
						domActiveNow = true; break;
					}
				}
			}
		}
		var activeSet = {};
		for (var ai = 0; ai < dtkActiveSessionIds.length; ai++) activeSet[dtkActiveSessionIds[ai]] = true;
		if ((domActiveNow || (hasVisibleComposer && dtkLiveStreaming)) && dtkCurrentSessionId) activeSet[dtkCurrentSessionId] = true;
		var selectedRowRunning = false;
		var selectedRowFound = false;
		var selectedRowSid = '';
		if (wantSidebar || domActiveNow !== dtkDomRunning) {
			var runningRows = document.querySelectorAll('[data-row-key^="session:"]');
			var ROW_RUN_SEL = DTK_ROW_RUN_SEL;
			for (var ri = 0; ri < runningRows.length; ri++) {
				var sRow = runningRows[ri];
				if (!sRow || typeof sRow.getAttribute !== 'function') continue;
				var rowKey = String(sRow.getAttribute('data-row-key') || '');
				var rowSid = rowKey.indexOf('session:') === 0 ? rowKey.slice(8) : '';
				var isSelected = sRow.getAttribute('aria-selected') === 'true' || sRow.getAttribute('data-active') === 'true';
				var isRun = Boolean(rowSid && activeSet[rowSid]) ||
					(domActiveNow && isSelected) ||
					sRow.getAttribute('data-chat-running') !== null ||
					sRow.getAttribute('aria-busy') === 'true' ||
					String(sRow.className || '').indexOf('_running') >= 0 ||
					(typeof sRow.querySelector === 'function' && Boolean(sRow.querySelector(ROW_RUN_SEL)));
				if (isSelected) {
					selectedRowFound = true;
					selectedRowSid = rowSid;
					if (isRun) selectedRowRunning = true;
				}
				syncRunningIconOnRow(sRow, isRun);
			}
		}
		if (!hasVisibleComposer) {
			dtkDomRunning = false;
			dtkLiveStreaming = false;
			dtkWasStreaming = false;
			if (typeof window !== 'undefined') window.__DTK_IS_STREAMING__ = false;
			try { if (document.documentElement) document.documentElement.removeAttribute('data-dtk-streaming'); } catch (_) {}
		} else {
			var currentSidForCheck = selectedRowSid || dtkCurrentSessionId;
			var currentRunning = domActiveNow || selectedRowRunning || Boolean(!selectedRowFound && currentSidForCheck && activeSet[currentSidForCheck]);
			syncStreamingState(currentRunning, 'dom');
		}
		}

		// 6) 扫描根（保持 DSH 原生文案不变；全量回退优先限定在对话视图容器内，避免全页扫描）
		var contentScanRoots;
		if (Array.isArray(contentRoots) && contentRoots.length > 0) {
			contentScanRoots = contentRoots;
		} else {
			var convViews = typeof document.querySelectorAll === 'function' ? document.querySelectorAll('[data-testid="conversation-view"]') : null;
			contentScanRoots = (convViews && convViews.length > 0) ? convViews : [document];
		}

		// 7) 标记思考链折叠标题 & 代码块标题栏（有增量新增子树时仅扫描新增节点，同时检查 sRoot 自身）
		if (wantContent) {
			var THINK_SEL = 'button[aria-expanded]:not([data-dtk-thinking-hdr]), summary:not([data-dtk-thinking-hdr])';
			var CODE_HDR_SEL = '[data-code-block-banner]:not([data-dtk-track-hdr="1"]), [class*="_codeBlock"] [class*="_banner"]:not([data-dtk-track-hdr="1"]), [class*="_codeBlock"] [class*="_header"]:not([data-dtk-track-hdr="1"])';
			var markThinkBtn = function (tb) {
				if (!tb || typeof tb.setAttribute !== 'function') return;
				if (typeof tb.closest === 'function' && (tb.closest('[data-composer-card]') || tb.closest('[data-row-key]'))) {
					tb.setAttribute('data-dtk-thinking-hdr', '0');
					return;
				}
				var tTxt = String(tb.textContent || '').trim();
				tb.setAttribute('data-dtk-thinking-hdr', /^(思考过程|深度思考|正在思考|已思考|Thinking|Thought|Reasoning)/i.test(tTxt) ? '1' : '0');
			};
			var scanRoots = contentScanRoots;
			for (var rIdx = 0; rIdx < scanRoots.length; rIdx++) {
				var sRoot = scanRoots[rIdx];
				if (!sRoot || typeof sRoot.querySelectorAll !== 'function') continue;
				if (typeof sRoot.matches === 'function') {
					try {
						if (sRoot.matches(THINK_SEL)) markThinkBtn(sRoot);
						if (sRoot.matches(CODE_HDR_SEL)) sRoot.setAttribute('data-dtk-track-hdr', '1');
					} catch (_) {}
				}
				var thinkBtns = sRoot.querySelectorAll(THINK_SEL);
				for (var ti = 0; ti < thinkBtns.length; ti++) markThinkBtn(thinkBtns[ti]);
				var codeHdrs = sRoot.querySelectorAll(CODE_HDR_SEL);
				for (var chi = 0; chi < codeHdrs.length; chi++) {
					var chEl = codeHdrs[chi];
					if (chEl && typeof chEl.setAttribute === 'function') chEl.setAttribute('data-dtk-track-hdr', '1');
				}
			}
		}
	} catch (_) {}
}

function classifyDomMutations(records, outRoots) {
	if (!Array.isArray(records) || records.length === 0) return DTK_DIRTY_ALL;
	// 大批量突发变更：无损扫描所有属性域标记，并按父容器缓存分类新增元素节点（不盲采样、不误推父容器）
	if (records.length > 48) {
		var bigMask = 0;
		var bLastParent = null;
		var bLastInSidebar = false;
		var bLastInComposer = false;
		for (var bi = 0; bi < records.length; bi++) {
			var br = records[bi];
			if (!br || br.type === 'characterData') continue;
			if (br.type === 'attributes') {
				var bt = br.target;
				var baname = br.attributeName || '';
				if (baname === 'data-conversation-session' || baname === 'data-chat-running') {
					bigMask |= (DTK_DIRTY_COMPOSER | DTK_DIRTY_SIDEBAR);
				} else if (bt && bt.nodeType === 1) {
					if (bt.getAttribute && bt.getAttribute('data-dtk-owned') === '1') continue;
					if (typeof bt.closest === 'function') {
						if (bt.closest('[data-row-key], [class*="_projectRow"], nav, aside')) bigMask |= DTK_DIRTY_SIDEBAR;
						else if (bt.closest('[data-composer-card], [data-composer-seat]')) bigMask |= DTK_DIRTY_COMPOSER;
						else {
							bigMask |= DTK_DIRTY_CONTENT;
							if (outRoots && outRoots.length < 24 && outRoots.indexOf(bt) < 0) outRoots.push(bt);
						}
					} else {
						bigMask |= DTK_DIRTY_ALL;
					}
				}
				continue;
			}
			if (br.type === 'childList' && br.addedNodes && br.addedNodes.length > 0) {
				var bp = br.target && br.target.nodeType === 1 ? br.target : null;
				var bInSidebar, bInComposer;
				if (bp && bp === bLastParent) {
					bInSidebar = bLastInSidebar;
					bInComposer = bLastInComposer;
				} else {
					bInSidebar = bp && typeof bp.closest === 'function' && Boolean(bp.closest('[data-row-key], [class*="_projectRow"], nav, aside'));
					bInComposer = !bInSidebar && bp && typeof bp.closest === 'function' && Boolean(bp.closest('[data-composer-card], [data-composer-seat]'));
					bLastParent = bp;
					bLastInSidebar = bInSidebar;
					bLastInComposer = bInComposer;
				}
				for (var bj = 0; bj < br.addedNodes.length; bj++) {
					var ban = br.addedNodes[bj];
					if (!ban || ban.nodeType !== 1) continue;
					if (ban.getAttribute && ban.getAttribute('data-dtk-owned') === '1') continue;
					if (bInSidebar || (ban.getAttribute && ban.getAttribute('data-row-key'))) {
						bigMask |= DTK_DIRTY_SIDEBAR;
						if (bInSidebar) break;
					} else if (bInComposer || (ban.getAttribute && (ban.getAttribute('data-composer-card') !== null || ban.getAttribute('data-composer-seat') !== null))) {
						bigMask |= DTK_DIRTY_COMPOSER;
						if (bInComposer) break;
					} else {
						bigMask |= DTK_DIRTY_CONTENT;
						if (outRoots && outRoots.length < 24 && outRoots.indexOf(ban) < 0) outRoots.push(ban);
					}
				}
			}
		}
		return bigMask;
	}
	var mask = 0;
	var lastParent = null;
	var lastInSidebar = false;
	var lastInComposer = false;
	var lastInMarkdown = false;
	for (var i = 0; i < records.length; i++) {
		var r = records[i];
		if (!r) continue;
		if (r.type === 'characterData') continue;
		if (r.type === 'attributes') {
			var t = r.target;
			var aname = r.attributeName || '';
			if (aname === 'data-conversation-session' || aname === 'data-chat-running') { mask |= (DTK_DIRTY_COMPOSER | DTK_DIRTY_SIDEBAR); }
			else if (t && typeof t.closest === 'function') {
				if (t.closest('[data-row-key], [class*="_projectRow"]')) mask |= DTK_DIRTY_SIDEBAR;
				else if (t.closest('[data-composer-card], [data-composer-seat]')) mask |= DTK_DIRTY_COMPOSER;
				else {
					mask |= DTK_DIRTY_CONTENT;
					if (outRoots && t.nodeType === 1 && outRoots.length < 24 && outRoots.indexOf(t) < 0) outRoots.push(t);
				}
			} else {
				mask |= DTK_DIRTY_ALL;
			}
			continue;
		}
		if (r.type === 'childList' && r.addedNodes && r.addedNodes.length > 0) {
			var parentEl = r.target && r.target.nodeType === 1 ? r.target : null;
			var inSidebar, inComposer, inMarkdown;
			if (parentEl && parentEl === lastParent) {
				inSidebar = lastInSidebar;
				inComposer = lastInComposer;
				inMarkdown = lastInMarkdown;
			} else {
				inSidebar = parentEl && typeof parentEl.closest === 'function' && Boolean(parentEl.closest('[data-row-key], [class*="_projectRow"], nav, aside'));
				inComposer = !inSidebar && parentEl && typeof parentEl.closest === 'function' && Boolean(parentEl.closest('[data-composer-card], [data-composer-seat]'));
				inMarkdown = !inSidebar && !inComposer && parentEl && typeof parentEl.closest === 'function' && Boolean(parentEl.closest('[data-markdown-root], .prose, .markdown, [class$="_markdown"], [class*="_markdown "], [class*="_markdown_"]'));
				lastParent = parentEl;
				lastInSidebar = inSidebar;
				lastInComposer = inComposer;
				lastInMarkdown = inMarkdown;
			}
			for (var j = 0; j < r.addedNodes.length; j++) {
				var an = r.addedNodes[j];
				if (!an) continue;
				if (an.nodeType === 1) {
					if (an.getAttribute && an.getAttribute('data-dtk-owned') === '1') continue;
					if (inSidebar || (an.getAttribute && an.getAttribute('data-row-key'))) {
						mask |= DTK_DIRTY_SIDEBAR;
					} else if (inComposer || (an.getAttribute && (an.getAttribute('data-composer-card') !== null || an.getAttribute('data-composer-seat') !== null))) {
						mask |= DTK_DIRTY_COMPOSER;
					} else if (!inMarkdown && an.childElementCount !== 0 && typeof an.querySelector === 'function' && an.querySelector('[data-composer-card], [data-row-key]')) {
						mask |= DTK_DIRTY_ALL;
					} else {
						mask |= DTK_DIRTY_CONTENT;
						if (outRoots && outRoots.length < 24) outRoots.push(an);
					}
				}
			}
		}
	}
	return mask;
}

function installDtkDomEnhancer() {
	dtkDecorDisposed = false;
	var MIN_SCAN_INTERVAL_MS = 400;
	var lastScanAt = Date.now();
	var pendingTimer = null;
	var pendingRafId = 0;
	var pendingFrame = false;
	var pendingMask = 0;
	var pendingRoots = [];
	var pendingFullContent = false;
	var disposed = false;
	var cleanupTaggedAttrs = function () {
		try {
			if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') {
				var tagged = document.querySelectorAll('[data-dtk-ws-icon], [data-dtk-official-ctx], [data-dtk-play-btn], [data-dtk-now-playing], [data-dtk-thinking-hdr], [data-dtk-track-hdr]');
				for (var k = 0; k < tagged.length; k++) {
					tagged[k].removeAttribute('data-dtk-ws-icon');
					tagged[k].removeAttribute('data-dtk-official-ctx');
					tagged[k].removeAttribute('data-dtk-play-btn');
					tagged[k].removeAttribute('data-dtk-now-playing');
					tagged[k].removeAttribute('data-dtk-thinking-hdr');
					tagged[k].removeAttribute('data-dtk-track-hdr');
				}
			}
		} catch (_) {}
	};

	var observer = null;
	var observingCharData = null;
	var syncObserverMode = function () {
		if (!observer || disposed || typeof document === 'undefined' || !document.body) return;
		// 不再改写 DSH 原生文案，字符级变化无需重新扫描
		if (observingCharData === false) return;
		observingCharData = false;
		try {
			observer.disconnect();
			observer.observe(document.body, {
				childList: true,
				subtree: true,
				attributes: true,
				attributeFilter: ['aria-expanded', 'data-expanded', 'data-open', 'data-chat-running', 'data-conversation-session', 'aria-label', 'title']
			});
		} catch (_) {}
	};

	var syncCopyHooks = function () {
		if (disposed) return;
		// 不再改写 DOM 原型，也不替换 DSH 原生文案。
		syncObserverMode();
	};
	dtkSyncCopyHookState = syncCopyHooks;
	syncCopyHooks();

	scanDtkDomEnhancements(DTK_DIRTY_ALL);
	if (typeof MutationObserver !== 'function' || typeof document === 'undefined' || !document.body) {
		return function () {
			disposed = true;
			dtkSyncCopyHookState = null;
			cleanupTaggedAttrs();
			clearDtkComposerDecor(true);
		};
	}

	var runScan = function () {
		pendingFrame = false;
		pendingRafId = 0;
		if (disposed) return;
		if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
		lastScanAt = Date.now();
		var mask = pendingMask || DTK_DIRTY_ALL;
		var roots = pendingFullContent ? null : (pendingRoots.length > 0 ? pendingRoots.slice() : null);
		pendingMask = 0;
		pendingRoots.length = 0;
		pendingFullContent = false;
		scanDtkDomEnhancements(mask, roots);
	};

	var schedule = function (records) {
		if (disposed) return;
		if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
			pendingMask |= DTK_DIRTY_ALL;
			return;
		}
		// 已排队全量扫描时直接短路，避免流式输出期间重复遍历大量 MutationRecord
		if ((pendingFrame || pendingTimer !== null) && (pendingMask & DTK_DIRTY_ALL) === DTK_DIRTY_ALL && pendingFullContent) return;
		var batchRoots = [];
		var mask = records ? classifyDomMutations(records, batchRoots) : DTK_DIRTY_ALL;
		if (!mask) return;
		pendingMask |= mask;
		if ((mask & DTK_DIRTY_ALL) === DTK_DIRTY_ALL || batchRoots.length === 0) {
			if (mask & DTK_DIRTY_CONTENT) pendingFullContent = true;
		} else if (!pendingFullContent) {
			for (var ri = 0; ri < batchRoots.length; ri++) {
				if (pendingRoots.length >= 24) { pendingFullContent = true; pendingRoots.length = 0; break; }
				pendingRoots.push(batchRoots[ri]);
			}
		}
		if (pendingFrame || pendingTimer !== null) return;
		var isStreamingNow = (typeof window !== 'undefined' && window.__DTK_IS_STREAMING__);
		var intervalMs = isStreamingNow ? 650 : MIN_SCAN_INTERVAL_MS;
		var elapsed = Date.now() - lastScanAt;
		if (elapsed < intervalMs) {
			pendingTimer = setTimeout(function () {
				pendingTimer = null;
				if (disposed) return;
				if (typeof requestAnimationFrame === 'function') { pendingFrame = true; pendingRafId = requestAnimationFrame(runScan); }
				else runScan();
			}, intervalMs - elapsed);
			return;
		}
		if (typeof requestAnimationFrame === 'function') { pendingFrame = true; pendingRafId = requestAnimationFrame(runScan); }
		else runScan();
	};

	var syncWindowHiddenAttr = function () {
		if (typeof document === 'undefined' || !document.documentElement) return;
		if (document.visibilityState === 'hidden') document.documentElement.setAttribute('data-dtk-window-hidden', '1');
		else document.documentElement.removeAttribute('data-dtk-window-hidden');
	};
	syncWindowHiddenAttr();
	var onVisFlush = function () {
		if (disposed) return;
		syncWindowHiddenAttr();
		if (pendingMask === 0 || pendingFrame || pendingTimer !== null) return;
		if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
		if (typeof requestAnimationFrame === 'function') { pendingFrame = true; pendingRafId = requestAnimationFrame(runScan); }
		else runScan();
	};
	var onComposerFocusIn = function (ev) {
		if (disposed || typeof document === 'undefined' || !document.documentElement) return;
		var t = ev && ev.target;
		if (t && typeof t.closest === 'function' && t.closest('[data-composer-card], [data-composer-seat]')) {
			document.documentElement.setAttribute('data-dtk-composer-focused', '1');
		}
	};
	var onComposerFocusOut = function (ev) {
		if (disposed || typeof document === 'undefined' || !document.documentElement) return;
		var next = ev && ev.relatedTarget;
		if (next && typeof next.closest === 'function' && next.closest('[data-composer-card], [data-composer-seat]')) return;
		document.documentElement.removeAttribute('data-dtk-composer-focused');
	};
	if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
		document.addEventListener('visibilitychange', onVisFlush);
		document.addEventListener('focusin', onComposerFocusIn);
		document.addEventListener('focusout', onComposerFocusOut);
	}

	observer = new MutationObserver(schedule);
	syncObserverMode();
	return function () {
		disposed = true;
		dtkSyncCopyHookState = null;
		if (pendingTimer !== null) { clearTimeout(pendingTimer); pendingTimer = null; }
		if (pendingRafId && typeof cancelAnimationFrame === 'function') { cancelAnimationFrame(pendingRafId); pendingRafId = 0; }
		if (dtkSwitchingTimer !== null) { clearTimeout(dtkSwitchingTimer); dtkSwitchingTimer = null; }
		if (dtkSwitchingRaf && typeof cancelAnimationFrame === 'function') { cancelAnimationFrame(dtkSwitchingRaf); dtkSwitchingRaf = 0; }
		if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
			document.removeEventListener('visibilitychange', onVisFlush);
			document.removeEventListener('focusin', onComposerFocusIn);
			document.removeEventListener('focusout', onComposerFocusOut);
		}
		if (typeof document !== 'undefined' && document.documentElement) {
			document.documentElement.removeAttribute('data-dtk-window-hidden');
			document.documentElement.removeAttribute('data-dtk-composer-focused');
			document.documentElement.removeAttribute('data-dtk-switching');
		}
		try { observer.disconnect(); } catch (_) {}
		cleanupTaggedAttrs();
		clearDtkComposerDecor(true);
	};
}
