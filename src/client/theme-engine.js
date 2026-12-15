/*
 * dsh-theme-kit — 客户端动态主题引擎
 *
 * 职责：
 * - 将 themes/<id>/theme.json (47 色键 + 4 声明式 SVG 图标) 自动映射为 DSH --dsw-* / --dtk-* / --atk-* 令牌
 * - 支持 5 套内置主题 + native（官方原版）热切换，并支持 light / dark / auto 极性强制覆盖
 * - 统一管理输入框 2.5px/3.5px 柔光外框、顶边与边角氛围纹理、侧栏双态图标、运行态旋转图标与 ▶/❚❚ 播放键样式
 */

var DTK_FONT_UI = "'Segoe UI Variable Text', 'Microsoft YaHei UI', 'Microsoft YaHei', 'PingFang SC', 'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif";
var DTK_FONT_CODE = "'Cascadia Mono', 'JetBrains Mono', 'Sarasa Mono Slab SC', Consolas, 'Microsoft YaHei UI', monospace";

function dual(light, dark) {
	return { light: light, dark: dark };
}

function dtkCssClass(localName) {
	return ':is([class$="_' + localName + '"], [class*="_' + localName + ' "], [class*="_' + localName + '_"])';
}

var DTK_LEGACY_THEME_MAP = {
	'music-rhythm': 'crimson-vinyl',
	'meadow-soft': 'willow-rain',
	'celadon-ink': 'willow-rain',
	'spring-blossom': 'violet-bloom',
	'summer-rain': 'willow-rain',
	'autumn-maple': 'autumn-grove',
	'winter-snow': 'snow-sled'
};
function getDtkThemeById(id) {
	if (!id || id === 'native' || !Array.isArray(DTK_THEMES)) return null;
	var resolvedId = DTK_LEGACY_THEME_MAP[id] || id;
	for (var i = 0; i < DTK_THEMES.length; i++) {
		if (DTK_THEMES[i] && DTK_THEMES[i].id === resolvedId) return DTK_THEMES[i];
	}
	return DTK_THEMES[0] || null;
}

var _dtkSvgUriCache = Object.create(null);
function dtkSvgRawDataUri(svg) {
	if (!svg || typeof svg !== 'string') return '';
	var cached = _dtkSvgUriCache[svg];
	if (cached !== undefined) return cached;
	var uri = 'data:image/svg+xml,' + encodeURIComponent(svg);
	_dtkSvgUriCache[svg] = uri;
	return uri;
}

function dtkSvgDataUrl(svg) {
	var uri = dtkSvgRawDataUri(svg);
	return uri ? ('url("' + uri + '")') : 'none';
}

function dtkScopeSvgIds(svg, scope) {
	if (!svg || typeof svg !== 'string' || !scope) return svg || '';
	var ids = [];
	var out = svg.replace(/\bid="([^"]+)"/g, function (_, id) {
		ids.push(id);
		return 'id="' + scope + '_' + id + '"';
	});
	for (var i = 0; i < ids.length; i++) {
		var esc = ids[i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
		out = out.replace(new RegExp('url\\(#' + esc + '\\)', 'g'), 'url(#' + scope + '_' + ids[i] + ')');
	}
	return out;
}

function dtkHexToRgba(hex, alpha) {
	var s = String(hex || '').trim();
	var m = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
	if (!m) return 'rgba(236, 65, 65, ' + alpha + ')';
	var h = m[1];
	if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
	var r = parseInt(h.slice(0, 2), 16);
	var g = parseInt(h.slice(2, 4), 16);
	var b = parseInt(h.slice(4, 6), 16);
	return 'rgba(' + r + ', ' + g + ', ' + b + ', ' + alpha + ')';
}

function dtkApplyContrastPalette(rawP, polarity, strongContrast) {
	if (!rawP || !strongContrast) return rawP;
	var ink = polarity === 'dark' ? '#FFFFFF' : '#000000';
	var mixInk = function (c, pct) {
		return c ? ('color-mix(in srgb, ' + c + ' ' + (100 - pct) + '%, ' + ink + ')') : c;
	};
	return Object.assign({}, rawP, {
		accent: polarity === 'dark' ? (rawP.accentHover || rawP.accent) : (rawP.accentDeep || rawP.accent),
		text1: mixInk(rawP.text1, 48),
		text2: mixInk(rawP.text2, 36),
		text3: mixInk(rawP.text3, 30),
		text4: mixInk(rawP.text4, 28),
		text5: mixInk(rawP.text5, 24),
		border1: mixInk(rawP.border1, 30),
		border2: mixInk(rawP.border2, 34),
		border3: mixInk(rawP.border3, 36),
		border4: mixInk(rawP.border4, 38),
		composerBorder: mixInk(rawP.composerBorder, 32),
		sidebar: polarity === 'dark'
			? ('color-mix(in srgb, ' + rawP.sidebar + ' 78%, #000000)')
			: ('color-mix(in srgb, ' + rawP.sidebar + ' 92%, #000000)'),
		bg1: polarity === 'dark'
			? ('color-mix(in srgb, ' + rawP.bg1 + ' 82%, #000000)')
			: ('color-mix(in srgb, ' + rawP.bg1 + ' 91%, #000000)'),
		bg2: polarity === 'dark'
			? ('color-mix(in srgb, ' + rawP.bg2 + ' 84%, #000000)')
			: ('color-mix(in srgb, ' + rawP.bg2 + ' 93%, #000000)')
	});
}

function themeJsonToDshTokens(theme, contrast) {
	if (!theme || !theme.light || !theme.dark) return {};
	var strong = contrast === 'strong';
	var l = dtkApplyContrastPalette(theme.light, 'light', strong);
	var d = dtkApplyContrastPalette(theme.dark, 'dark', strong);
	return {
		'--dsw-font-family': dual(DTK_FONT_UI, DTK_FONT_UI),
		'--ds-font-family-code': dual(DTK_FONT_CODE, DTK_FONT_CODE),
		'--dsw-alias-bg-base': dual(l.bg0, d.bg0),
		'--dsw-alias-bg-layer-1': dual(l.bg1, d.bg1),
		'--dsw-alias-bg-layer-2': dual(l.bg2, d.bg2),
		'--dsw-alias-bg-layer-3': dual(l.bg3, d.bg3),
		'--dsw-alias-bg-layer-4': dual(l.bg4, d.bg4),
		'--dsw-alias-bg-overlay': dual(l.popover, d.popover),
		'--dsw-alias-bg-module-platform': dual(l.bg2, d.bg2),
		'--dsw-alias-bg-skeleton': dual(dtkHexToRgba(l.accent, 0.06), dtkHexToRgba(d.accent, 0.10)),
		'--dsw-alias-bg-document-preview': dual(l.bg2, d.bg1),
		'--dsw-alias-card-fill': dual(l.card, d.card),
		'--dsw-alias-card-fill-hover': dual(l.bg2, d.bg3),
		'--dsw-alias-card-tile-fill': dual(l.card, d.card),
		'--dsw-alias-border-l1': dual(l.border1, d.border1),
		'--dsw-alias-border-l2': dual(l.border2, d.border2),
		'--dsw-alias-border-l3': dual(l.border3, d.border3),
		'--dsw-alias-border-l4': dual(l.border4, d.border4),
		'--dsw-alias-separator-primary': dual(l.border1, d.border1),
		'--dsw-alias-brand-primary': dual(l.accent, d.accent),
		'--dsw-alias-button-primary-fill': dual(l.accent, d.accent),
		'--dsw-alias-button-primary-hover': dual(l.accentHover, d.accentHover),
		'--dsw-alias-button-info-fill': dual(l.accent, d.accent),
		'--dsw-alias-button-info-hover': dual(l.accentHover, d.accentHover),
		'--dsw-alias-state-business-primary': dual(l.accent, d.accentLink),
		'--dsw-alias-state-business-tertiary': dual(l.accentSoft, d.accentSoft),
		'--dsw-alias-link': dual(l.accentLink, d.accentLink),
		'--dsw-alias-label-deep-diving': dual(l.accentLink, d.accentLink),
		'--dsw-alias-label-deep-diving-shimmer': dual(dtkHexToRgba(l.accent, 0.55), dtkHexToRgba(d.accentLink, 0.65)),
		'--dsw-alias-label-shimmer': dual(dtkHexToRgba(l.accent, 0.42), dtkHexToRgba(d.accent, 0.48)),
		'--dsw-alias-label-primary': dual(l.text1, d.text1),
		'--dsw-alias-label-secondary': dual(l.text2, d.text2),
		'--dsw-alias-label-tertiary': dual(l.text3, d.text3),
		'--dsw-alias-label-caption': dual(l.text4, d.text4),
		'--dsw-alias-label-dimmed': dual(l.text5, d.text5),
		'--dsw-alias-label-primary-bluish': dual(l.text1, d.text1),
		'--dsw-alias-label-primary-dimmed': dual(l.text2, d.text2),
		'--dsw-alias-menu-icon': dual(l.text3, d.text2),
		'--dsw-alias-interactive-bg-hover': dual(dtkHexToRgba(l.accent, 0.06), 'rgba(255, 255, 255, 0.06)'),
		'--dsw-alias-interactive-bg-active': dual(l.accentSoftAlpha, d.accentSoftAlpha),
		'--dsw-alias-interactive-bg-hover-accent': dual(dtkHexToRgba(l.accent, 0.14), dtkHexToRgba(d.accent, 0.24)),
		'--dsw-alias-interactive-bg-hover-solid': dual(l.sidebarActive, d.bg3),
		'--dsw-alias-button-elevated-fill': dual(l.card, d.bg3),
		'--dsw-alias-button-floating-fill': dual(l.card, d.bg3),
		'--dsw-alias-button-floating-hover': dual(l.accentSoft, d.bg4),
		'--dsw-alias-button-ghost-active-fill': dual(l.accentSoft, d.accentSoft),
		'--dsw-alias-button-ghost-active-border': dual(dtkHexToRgba(l.accent, 0.36), dtkHexToRgba(d.accent, 0.42)),
		'--dsw-alias-button-contrast-fill': dual(l.accentDeep, d.accentDeep),
		'--dsw-alias-markdown-code-block': dual(l.codeBlock, d.codeBlock),
		'--dsw-alias-markdown-code-block-banner': dual(l.codeBanner, d.codeBanner),
		'--dsw-alias-markdown-inline-code': dual(l.codeInline, d.codeInline),
		'--dsw-alias-markdown-citation': dual(l.accentSoft, d.accentSoft),
		'--dsw-alias-markdown-tag': dual(l.accentSoft, d.accentSoft),
		'--dsw-alias-turn-trigger-bg': dual(l.bg2, d.bg3),
		'--dsw-alias-turn-trigger-bg-hover': dual(dtkHexToRgba(l.accent, 0.08), dtkHexToRgba(d.accent, 0.16)),
		'--dsw-alias-scrollbar-bg-l1': dual(l.scrollbar, d.scrollbar),
		'--dsw-alias-scrollbar-bg-l2': dual(l.scrollbar, d.scrollbar),
		'--dsw-alias-scrollbar-hover-l1': dual(l.accent, d.accent),
		'--dsw-alias-scrollbar-hover-l2': dual(l.accent, d.accent),
		'--dsw-specific-sidebar-fill': dual(l.sidebar, d.sidebar),
		'--dsw-specific-sidebar-nav-item-active': dual(l.sidebarActive, d.sidebarActive),
		'--dsw-specific-sidebar-nav-item-active-accent': dual(l.accentSoft, d.accentSoftAlpha),
		'--dsw-specific-sidebar-wash-top': dual('transparent', 'transparent'),
		'--dsw-specific-sidebar-wash-top-clear': dual('transparent', 'transparent'),
		'--dsw-specific-sidebar-wash-bottom': dual('transparent', 'transparent'),
		'--dsw-specific-sidebar-wash-bottom-clear': dual('transparent', 'transparent'),
		'--dsw-specific-sidebar-tint': dual('transparent', 'transparent'),
		'--dsw-specific-sidebar-glass-fill': dual(l.card, d.bg1),
		'--dsw-specific-sidebar-glass-hover': dual(l.accentSoft, d.bg2),
		'--dsw-specific-sidebar-glass-collapsed-fill': dual('transparent', 'transparent'),
		'--dsw-specific-sidebar-glass-collapsed-hover': dual(dtkHexToRgba(l.accent, 0.08), dtkHexToRgba(d.accent, 0.16)),
		'--dsw-specific-bubble': dual(l.bubble, d.bubble),
		'--dsw-specific-bubble-highlight': dual(l.bubbleHi, d.bubbleHi),
		'--dsw-specific-input-major': dual(l.composerBg, d.composerBg),
		'--dsw-specific-selector': dual(l.bg2, d.bg3),
		'--dsw-specific-menu': dual(l.popover, d.popover),
		'--dsw-menu-surface-fill': dual(l.popover, d.popover),
		'--dsw-alias-menu-group-header-fill': dual(l.popover, d.popover),
		'--dsw-alias-settings-card-fill': dual(l.card, d.card),
		'--dsw-alias-settings-card-stroke': dual(l.border2, d.border2),
		'--dtk-composer-bg': dual(l.composerBg, d.composerBg),
		'--dtk-composer-border': dual(l.composerBorder, d.composerBorder),
		'--dtk-composer-bezel': dual(l.composerBezel, d.composerBezel),
		'--dtk-composer-bezel-edge': dual(l.composerBezelEdge, d.composerBezelEdge),
		'--dtk-composer-highlight': dual(l.composerHighlight, d.composerHighlight),
		'--dtk-gold': dual(l.gold, d.gold),
		'--dtk-gold-soft': dual(dtkHexToRgba(l.gold, 0.13), dtkHexToRgba(d.gold, 0.16)),
		'--dtk-gold-border': dual(dtkHexToRgba(l.gold, 0.36), dtkHexToRgba(d.gold, 0.38)),
		'--dtk-chart-cache': dual(l.chartCache, d.chartCache),
		'--dtk-chart-uncached': dual(l.chartUncached, d.chartUncached),
		'--dtk-chart-output': dual(l.chartOutput, d.chartOutput),
		'--dtk-hm-0': dual(l.hm0, d.hm0),
		'--dtk-hm-1': dual(l.hm1, d.hm1),
		'--dtk-hm-2': dual(l.hm2, d.hm2),
		'--dtk-hm-3': dual(l.hm3, d.hm3),
		'--dtk-hm-4': dual(l.hm4, d.hm4),
		'--dtk-hm-5': dual(l.hm5, d.hm5),
		'--dtk-hm-6': dual(l.hm6, d.hm6),
		'--dtk-hm-7': dual(l.hm7, d.hm7),
		'--atk-accent': dual(l.accent, d.accent),
		'--atk-accent-deep': dual(l.accentDeep, d.accentDeep),
		'--atk-accent-hover': dual(l.accentHover, d.accentHover),
		'--atk-accent-soft': dual(l.accentSoft, d.accentSoft)
	};
}

function buildDtkPolarityVarsCss(theme, mode, strongContrast) {
	var pal = dtkApplyContrastPalette(theme[mode], mode, strongContrast);
	var sel = mode === 'dark'
		? 'html[data-dtk-mode="dark"]'
		: 'html[data-dtk-mode="light"], :root';
	var wsOpen = dtkSvgDataUrl(theme.workspaceIconOpenSvg || theme.iconSvg);
	var wsClosed = dtkSvgDataUrl(theme.workspaceIconClosedSvg || theme.iconSvg);
	return [
		sel + ' {',
		'  --atk-accent: ' + pal.accent + ';',
		'  --atk-accent-deep: ' + pal.accentDeep + ';',
		'  --atk-accent-hover: ' + pal.accentHover + ';',
		'  --atk-accent-soft: ' + pal.accentSoft + ';',
		'  --atk-accent-ring: ' + dtkHexToRgba(pal.accent, 0.22) + ';',
		'  --atk-accent-link: ' + pal.accentLink + ';',
		'  --atk-bg0: ' + pal.bg0 + ';',
		'  --atk-sidebar: ' + pal.sidebar + ';',
		'  --atk-card: ' + pal.card + ';',
		'  --atk-composer-bg: ' + pal.composerBg + ';',
		'  --atk-composer-border: ' + pal.composerBorder + ';',
		'  --atk-composer-bezel: ' + pal.composerBezel + ';',
		'  --atk-composer-bezel-edge: ' + pal.composerBezelEdge + ';',
		'  --atk-composer-highlight: ' + pal.composerHighlight + ';',
		'  --atk-bubble: ' + pal.bubble + ';',
		'  --atk-popover: ' + pal.popover + ';',
		'  --atk-border1: ' + pal.border1 + ';',
		'  --atk-border2: ' + pal.border2 + ';',
		'  --atk-code-inline: ' + pal.codeInline + ';',
		'  --atk-code-block: ' + pal.codeBlock + ';',
		'  --atk-code-banner: ' + pal.codeBanner + ';',
		'  --atk-text1: ' + pal.text1 + ';',
		'  --atk-text2: ' + pal.text2 + ';',
		'  --atk-scrollbar: ' + pal.scrollbar + ';',
		'  --atk-ws-icon-open: ' + wsOpen + ';',
		'  --atk-ws-icon-closed: ' + wsClosed + ';',
		'  --dtk-red: ' + pal.accent + ';',
		'  --dtk-red-soft: ' + pal.accentSoft + ';',
		'  --dtk-red-link: ' + pal.accentLink + ';',
		'  --dtk-text-2: ' + pal.text2 + ';',
		'  --dtk-code-banner-bg: ' + pal.codeBanner + ';',
		'  --dtk-code-inline-bg: ' + pal.codeInline + ';',
		'  --dtk-composer-bg: ' + pal.composerBg + ';',
		'  --dtk-composer-border: ' + pal.composerBorder + ';',
		'  --dtk-composer-bezel: ' + pal.composerBezel + ';',
		'  --dtk-composer-bezel-edge: ' + pal.composerBezelEdge + ';',
		'  --dtk-composer-highlight: ' + pal.composerHighlight + ';',
		'  --dtk-gold: ' + pal.gold + ';',
		'  --dtk-gold-soft: ' + dtkHexToRgba(pal.gold, mode === 'dark' ? 0.16 : 0.13) + ';',
		'  --dtk-gold-border: ' + dtkHexToRgba(pal.gold, 0.36) + ';',
		'  --dtk-chart-cache: ' + pal.chartCache + ';',
		'  --dtk-chart-uncached: ' + pal.chartUncached + ';',
		'  --dtk-chart-output: ' + pal.chartOutput + ';',
		'  --dtk-hm-0: ' + pal.hm0 + ';',
		'  --dtk-hm-1: ' + pal.hm1 + ';',
		'  --dtk-hm-2: ' + pal.hm2 + ';',
		'  --dtk-hm-3: ' + pal.hm3 + ';',
		'  --dtk-hm-4: ' + pal.hm4 + ';',
		'  --dtk-hm-5: ' + pal.hm5 + ';',
		'  --dtk-hm-6: ' + pal.hm6 + ';',
		'  --dtk-hm-7: ' + pal.hm7 + ';',
		'}'
	].join('\n');
}

function buildDtkForcedThemeCss(theme, mode, tokens, strongContrast) {
	var pal = dtkApplyContrastPalette(theme[mode], mode, strongContrast);
	var keys = Object.keys(tokens);
	var lines = [
		'  color-scheme: ' + mode + ';',
		'  --dsw-alias-bg-canvas: ' + pal.bg0 + ' !important;'
	];
	for (var i = 0; i < keys.length; i++) {
		var k = keys[i];
		var tok = tokens[k];
		if (tok && tok[mode]) lines.push('  ' + k + ': ' + tok[mode] + ' !important;');
	}
	var isDark = mode === 'dark';
	return [
		'html[data-dtk-theme="' + mode + '"] { color-scheme: ' + mode + '; --dsw-alias-bg-canvas: ' + pal.bg0 + '; }',
		'html[data-dtk-theme="' + mode + '"] body,\nhtml[data-dtk-theme="' + mode + '"] #root {\n' + lines.join('\n') + '\n}',
		'html[data-dtk-theme="' + mode + '"] body { background-color: ' + pal.bg0 + ' !important; color: ' + pal.text1 + ' !important; }',
		'html[data-dtk-theme="' + mode + '"] [data-composer-card]:not(' + dtkCssClass('cardWorkspaceTrigger') + ') { background-color: ' + pal.composerBg + ' !important; border-color: ' + pal.composerBorder + ' !important; color: ' + pal.text1 + ' !important; box-shadow: 0 0 0 2.5px ' + pal.composerBezel + ', 0 0 0 3.5px ' + pal.composerBezelEdge + ', inset 0 1px 0 ' + pal.composerHighlight + ', 0 2px 10px ' + (isDark ? 'rgba(0, 0, 0, 0.36)' : 'rgba(0, 0, 0, 0.04)') + ' !important; }',
		'html[data-dtk-theme="' + mode + '"] [data-composer-card] textarea, html[data-dtk-theme="' + mode + '"] [data-composer-card] input, html[data-dtk-theme="' + mode + '"] [data-composer-card] [contenteditable] { color: ' + pal.text1 + ' !important; caret-color: ' + pal.accent + ' !important; }',
		'html[data-dtk-theme="' + mode + '"] [data-composer-card] textarea::placeholder, html[data-dtk-theme="' + mode + '"] [data-composer-card] input::placeholder { color: ' + pal.text5 + ' !important; }',
		'html[data-dtk-theme="' + mode + '"] .dtk-capsule-pill { background-color: ' + pal.composerBg + ' !important; border-color: ' + pal.border2 + ' !important; color: ' + pal.text2 + ' !important; box-shadow: 0 1px 0 2.5px ' + pal.composerBezel + ', 0 2px 0 3.5px ' + pal.composerBezelEdge + ', 0 3px 10px ' + (isDark ? 'rgba(0, 0, 0, 0.36)' : 'rgba(0, 0, 0, 0.04)') + ' !important; }',
		'html[data-dtk-theme="' + mode + '"] .dtk-capsule-pill:hover { background-color: ' + pal.sidebarActive + ' !important; color: ' + (isDark ? '#FFFFFF' : pal.text1) + ' !important; }',
		'html[data-dtk-theme="' + mode + '"] .dtk-capsule-popover { background: ' + pal.popover + ' !important; color: ' + pal.text1 + ' !important; border-color: ' + dtkHexToRgba(pal.accent, isDark ? 0.42 : 0.28) + ' !important; box-shadow: ' + (isDark ? '0 14px 36px rgba(0, 0, 0, 0.48)' : '0 12px 32px rgba(0, 0, 0, 0.14)') + ' !important; }'
	].join('\n');
}

var DTK_CSS_CACHE = Object.create(null);
function buildDtkSharedCss(theme, tokens, extrasCss, contrast) {
	var isNative = !theme;
	var strong = contrast === 'strong';
	var cacheKey = (isNative ? 'native' : theme.id) + '|' + (strong ? 'strong' : 'default');
	if (DTK_CSS_CACHE[cacheKey]) return DTK_CSS_CACHE[cacheKey];
	var commonStatsAndCapsuleCss = [
		'html[data-dtk-hide-official-ctx="1"] [data-dtk-official-ctx="1"],',
		'html[data-dtk-hide-official-ctx="1"] [data-composer-dock] [data-composer-stat],',
		'html[data-dtk-hide-official-ctx="1"] [data-composer-dock] > span:has(button[aria-haspopup="dialog"]),',
		'html[data-dtk-hide-official-ctx="1"] [data-composer-seat] button[aria-label*="上下文"],',
		'html[data-dtk-hide-official-ctx="1"] [data-composer-seat] button[aria-label*="context" i] { display: none !important; }',
		/* 独立叠层：盖过输入框顶边/边角装饰(z:3/0)、氛围粒子(z:42)与 eq 巡游画布(z:45)，弹卡不再被遮住 */
		'.dtk-dock-wrap { position: relative; z-index: 50; display: inline-flex; align-items: center; justify-content: center; width: 520px; min-width: 0; flex-shrink: 1; max-width: min(100%, calc(100vw - 24px)); box-sizing: border-box; font-family: var(--dsw-font-family); user-select: none; contain: layout style; }',
		'.dtk-capsule-pill { display: inline-flex; align-items: center; justify-content: center; gap: 7px; width: 100%; max-width: 100%; box-sizing: border-box; overflow: hidden; height: 22px; margin-top: 0; padding: 0 12px; border-radius: 0 0 14px 14px; border: 1px solid var(--dtk-composer-border, var(--dsw-alias-border-l2, #DDDDE0)); border-top-color: transparent; background: var(--dtk-composer-bg, var(--dsw-alias-card-fill, #FAFAFB)); box-shadow: 0 1px 0 2.5px var(--dtk-composer-bezel, var(--dsw-alias-bg-layer-2, #EFEFF2)), 0 2px 0 3.5px var(--dtk-composer-bezel-edge, rgba(0, 0, 0, 0.045)), 0 3px 10px rgba(0, 0, 0, 0.04); color: var(--dsw-alias-label-secondary, #434343); font-size: 11.5px; line-height: 1; font-variant-numeric: tabular-nums; cursor: pointer; white-space: nowrap; transition: border-color 0.18s ease, background-color 0.18s ease, color 0.18s ease, box-shadow 0.18s cubic-bezier(0.4, 0, 0.2, 1); }',
		'.dtk-capsule-pill:hover { border-color: color-mix(in srgb, var(--atk-accent, #EC4141) 55%, transparent); background: var(--atk-accent-soft, rgba(236, 65, 65, 0.10)); color: var(--dsw-alias-label-primary, #262626); }',
		'.dtk-capsule-sep { opacity: 0.35; }',
		'@keyframes dtk-pop-in { from { opacity: 0; transform: translateY(6px) scale(0.98); } to { opacity: 1; transform: translateY(0) scale(1); } }',
		'@keyframes dtk-tip-in { from { opacity: 0; transform: translateY(5px) scale(0.98); } to { opacity: 1; transform: translateY(0) scale(1); } }',
		'@keyframes dtk-arrow-bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-2.5px); } }',
		'@keyframes dtk-peak-glow { 0%, 100% { opacity: 0.72; } 50% { opacity: 1; } }',
		'@keyframes dtk-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }',
		'@keyframes dtk-sway { 0%, 100% { transform: rotate(-6deg); } 50% { transform: rotate(6deg); } }',
		'.dtk-capsule-popover { position: absolute; left: 0; right: 0; bottom: calc(100% + 8px); z-index: 60; width: 100%; max-width: 100%; box-sizing: border-box; border-radius: 12px; border: 1px solid color-mix(in srgb, var(--atk-accent, #EC4141) 28%, transparent); background: var(--dsw-alias-bg-overlay, #FFFFFF); color: var(--dsw-alias-label-primary, #262626); box-shadow: 0 12px 32px rgba(0, 0, 0, 0.16); padding: 13px 15px; font-size: 12px; line-height: 1.5; animation: dtk-pop-in 0.16s cubic-bezier(0.16, 1, 0.3, 1) both; }',
		'.dtk-pill-icon { display: inline-flex; align-items: center; justify-content: center; width: 15px; height: 15px; flex: 0 0 auto; }',
		'.dtk-pill-icon svg { width: 15px; height: 15px; display: block; }',
		'.dtk-pill-icon.dtk-context-ring { position: relative; width: 18px; height: 18px; }',
		'.dtk-pill-icon.dtk-context-ring > svg { width: 18px; height: 18px; display: block; }',
		'.dtk-context-ring-inner { position: absolute; inset: 0; display: inline-flex; align-items: center; justify-content: center; pointer-events: none; }',
		'.dtk-context-ring-inner svg, .dtk-context-ring-inner img { width: 11px; height: 11px; display: block; user-select: none; -webkit-user-drag: none; }',
		'.dtk-pill-icon.dtk-icon-spin svg, .dtk-context-ring-inner.dtk-icon-spin img, .dtk-context-ring-inner.dtk-icon-spin svg { transform-origin: center; animation: dtk-spin 9s linear infinite; }',
		'.dtk-pill-icon.dtk-icon-sway svg, .dtk-context-ring-inner.dtk-icon-sway img, .dtk-context-ring-inner.dtk-icon-sway svg { transform-origin: center; animation: dtk-sway 3.6s ease-in-out infinite; }',
		'.dtk-capsule-pill:hover .dtk-pill-icon.dtk-icon-spin svg, html[data-dtk-streaming="1"] .dtk-pill-icon.dtk-icon-spin svg, .dtk-capsule-pill:hover .dtk-context-ring-inner.dtk-icon-spin img, html[data-dtk-streaming="1"] .dtk-context-ring-inner.dtk-icon-spin img { animation-duration: 2.8s; }',
		'.dtk-capsule-pill:hover .dtk-pill-icon.dtk-icon-sway svg, html[data-dtk-streaming="1"] .dtk-pill-icon.dtk-icon-sway svg, .dtk-capsule-pill:hover .dtk-context-ring-inner.dtk-icon-sway img, html[data-dtk-streaming="1"] .dtk-context-ring-inner.dtk-icon-sway img { animation-duration: 1.5s; }',
		'.dtk-playhead-bar { position: relative; overflow: visible; }',
		'.dtk-playhead-dot { position: absolute; top: 50%; right: -4px; width: 9px; height: 9px; border-radius: 50%; background: #FFFFFF; border: 2px solid var(--atk-accent, #EC4141); transform: translateY(-50%); box-shadow: 0 0 6px color-mix(in srgb, var(--atk-accent, #EC4141) 55%, transparent); }',
		'.dtk-kpi-card { transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.18s ease, box-shadow 0.18s ease; }',
		'.dtk-kpi-card:hover { transform: translateY(-2px); border-color: color-mix(in srgb, var(--atk-accent, #EC4141) 42%, transparent) !important; box-shadow: 0 6px 18px color-mix(in srgb, var(--atk-accent, #EC4141) 10%, transparent) !important; }',
		'.dtk-model-row { transition: background-color 0.15s ease, transform 0.15s ease; border-radius: 8px; padding: 4px 6px; margin: 0 -6px; }',
		'.dtk-model-row:hover { background-color: color-mix(in srgb, var(--atk-accent, #EC4141) 5%, transparent); }',
		'.dtk-btn-interactive { transition: transform 0.12s ease, border-color 0.15s ease, background-color 0.15s ease, color 0.15s ease; }',
		'.dtk-btn-interactive:hover { border-color: color-mix(in srgb, var(--atk-accent, #EC4141) 50%, transparent) !important; color: var(--atk-accent, #EC4141) !important; }',
		'.dtk-btn-interactive:active { transform: scale(0.96); }',
		'.dtk-theme-card { transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.22s ease, background-color 0.22s ease, box-shadow 0.24s cubic-bezier(0.22, 1, 0.36, 1); }',
		'.dtk-theme-card:hover:not(:disabled) { will-change: transform; transform: translateY(-1.5px); border-color: color-mix(in srgb, var(--atk-accent, #EC4141) 46%, transparent) !important; box-shadow: 0 6px 16px color-mix(in srgb, var(--atk-accent, #EC4141) 12%, transparent); }',
		'.dtk-theme-card:active:not(:disabled) { transform: translateY(0) scale(0.985); }',
		'.dtk-theme-card[data-active="1"] { box-shadow: 0 4px 14px color-mix(in srgb, var(--atk-accent, #EC4141) 16%, transparent), 0 0 0 1px color-mix(in srgb, var(--atk-accent, #EC4141) 18%, transparent); }',
		'.dtk-theme-card-icon { transition: transform 0.28s cubic-bezier(0.34, 1.56, 0.64, 1); }',
		'.dtk-theme-card:hover:not(:disabled) .dtk-theme-card-icon, .dtk-theme-card[data-active="1"] .dtk-theme-card-icon { transform: scale(1.12) rotate(-4deg); }',
		'.dtk-seg-btn { transition: color 0.18s ease, transform 0.14s cubic-bezier(0.22, 1, 0.36, 1); }',
		'.dtk-seg-btn:hover:not([data-seg-active="1"]) { color: var(--dsw-alias-label-primary, #262626) !important; }',
		'.dtk-seg-btn:active { transform: scale(0.95); }',
		'.dtk-ios-switch { position: relative; display: inline-flex; align-items: center; width: 36px !important; min-width: 36px !important; max-width: 36px !important; height: 20px !important; min-height: 20px !important; padding: 0 !important; margin: 0; border: none !important; border-radius: 999px !important; corner-shape: round !important; box-sizing: border-box !important; flex-shrink: 0; transition: background-color 0.2s ease, opacity 0.15s ease; }',
		'.dtk-ios-switch-knob { position: absolute; top: 2px; left: 2px; width: 16px !important; height: 16px !important; border-radius: 50% !important; corner-shape: round !important; background: #FFFFFF; box-shadow: 0 1px 2.5px rgba(0, 0, 0, 0.22); pointer-events: none; transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1); }',
		'.dtk-ios-switch-dash { position: absolute; top: 50%; width: 6px; height: 1.8px; border-radius: 999px !important; corner-shape: round !important; transform: translateY(-50%); pointer-events: none; transition: opacity 0.18s ease; }',
		'.dtk-vinyl-spin { animation: dtk-spin 6s linear infinite; }',
		'.dtk-hover-tip { animation: dtk-tip-in 0.14s cubic-bezier(0.16, 1, 0.3, 1) both; }',
		'.dtk-update-arrow-hot svg { animation: dtk-arrow-bob 1.5s ease-in-out infinite; }',
		'.dtk-peak-bar { animation: dtk-peak-glow 2.4s ease-in-out infinite; }',
		'.dtk-hm-scroll::-webkit-scrollbar { height: 7px; }',
		'.dtk-hm-scroll::-webkit-scrollbar-track { background: transparent; border-radius: 999px; }',
		'.dtk-hm-scroll::-webkit-scrollbar-thumb { background: color-mix(in srgb, var(--atk-accent, #EC4141) 22%, transparent); border-radius: 999px; }',
		'.dtk-hm-scroll::-webkit-scrollbar-thumb:hover { background: color-mix(in srgb, var(--atk-accent, #EC4141) 45%, transparent); }',
		'html[data-dtk-switching="1"] *, html[data-dtk-switching="1"] *::before, html[data-dtk-switching="1"] *::after { transition: none !important; }',
		'html[data-dtk-window-hidden="1"] :is(.dtk-pill-icon svg, .dtk-context-ring-inner img, .dtk-running-icon svg, .dtk-vinyl-spin, .dtk-settle-pulse, .dtk-capsule-popover, [data-dtk-now-playing="1"], [class*="_toolCall"], .dtk-hover-tip, .dtk-update-arrow-hot svg, .dtk-peak-bar, .shimmer-text-track, .shimmer-text-track *) { animation-play-state: paused !important; }',
		'html[data-dtk-composer-focused="1"] .dtk-capsule-pill { border-color: color-mix(in srgb, var(--atk-accent) 55%, var(--dtk-composer-border, var(--dsw-alias-border-l2, #DDDDE0))); box-shadow: 0 2px 10px color-mix(in srgb, var(--atk-accent) 18%, transparent); }',
		'html[data-dtk-low-spec="1"] :is(.dtk-pill-icon svg, .dtk-context-ring-inner img, .dtk-running-icon svg, .dtk-vinyl-spin, [class*="_toolCall"][class*="_running"], .dtk-peak-bar, .dtk-update-arrow-hot svg, .dtk-settle-pulse) { animation: none !important; }',
		'html[data-dtk-low-spec="1"] :is(.dtk-capsule-pill, .dtk-capsule-popover, .dtk-hover-tip, [data-dtk-owned="1"]) { backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }',
		'@media (prefers-reduced-motion: reduce) { .dtk-pill-icon svg, .dtk-context-ring-inner img, .dtk-running-icon svg, .dtk-vinyl-spin, .dtk-settle-pulse, .dtk-capsule-popover, [class*="_toolCall"], .dtk-hover-tip, .dtk-update-arrow-hot svg, .dtk-peak-bar { animation: none !important; } }'
	];

	if (isNative) {
		if (strong) {
			commonStatsAndCapsuleCss.push(
				'html[data-dtk-id="native"][data-dtk-contrast="strong"][data-dtk-mode="light"] body, html[data-dtk-id="native"][data-dtk-contrast="strong"][data-dtk-mode="light"] #root { --dsw-alias-label-primary: #000000; --dsw-alias-label-secondary: #1F2328; --dsw-alias-label-tertiary: #424A53; --dsw-alias-border-l1: rgba(0, 0, 0, 0.16); --dsw-alias-border-l2: rgba(0, 0, 0, 0.24); --dsw-alias-border-l3: rgba(0, 0, 0, 0.34); }',
				'html[data-dtk-id="native"][data-dtk-contrast="strong"][data-dtk-mode="dark"] body, html[data-dtk-id="native"][data-dtk-contrast="strong"][data-dtk-mode="dark"] #root { --dsw-alias-label-primary: #FFFFFF; --dsw-alias-label-secondary: #E6EDF3; --dsw-alias-label-tertiary: #B1BAC4; --dsw-alias-border-l1: rgba(255, 255, 255, 0.18); --dsw-alias-border-l2: rgba(255, 255, 255, 0.28); --dsw-alias-border-l3: rgba(255, 255, 255, 0.38); }'
			);
		}
		var nativeOut = commonStatsAndCapsuleCss.join('\n');
		DTK_CSS_CACHE[cacheKey] = nativeOut;
		return nativeOut;
	}

	var themeSkinCss = [
		buildDtkPolarityVarsCss(theme, 'light', strong),
		buildDtkPolarityVarsCss(theme, 'dark', strong),
		'html[data-dtk-id]:not([data-dtk-id="native"]) ::selection { background: color-mix(in srgb, var(--atk-accent) 22%, transparent) !important; }',
		'html[data-dtk-id]:not([data-dtk-id="native"]) :is([data-row-key^="session:"][aria-selected="true"], [data-row-key^="session:"][data-active="true"], ' + dtkCssClass('sessionRow') + '[aria-selected="true"], ' + dtkCssClass('panelRow') + '[aria-current="page"]) { color: var(--atk-accent) !important; font-weight: 600 !important; }',
		'html[data-dtk-id]:not([data-dtk-id="native"]) [data-composer-card]:not(' + dtkCssClass('cardWorkspaceTrigger') + ') { letter-spacing: normal; background-color: var(--dtk-composer-bg) !important; border: 1px solid var(--dtk-composer-border) !important; border-radius: 16px; box-shadow: 0 0 0 2.5px var(--dtk-composer-bezel), 0 0 0 3.5px var(--dtk-composer-bezel-edge), inset 0 1px 0 var(--dtk-composer-highlight), 0 2px 10px rgba(0, 0, 0, 0.04) !important; transition: box-shadow 0.18s cubic-bezier(0.4, 0, 0.2, 1), border-color 0.18s ease, background-color 0.18s ease; }',
		'html[data-dtk-id]:not([data-dtk-id="native"]) [data-composer-card] ' + dtkCssClass('input') + ' { min-height: 52px; background-color: transparent !important; }',
		'html[data-dtk-id]:not([data-dtk-id="native"]) [data-composer-card]:not(' + dtkCssClass('cardWorkspaceTrigger') + '):focus-within { border-color: color-mix(in srgb, var(--atk-accent) 58%, var(--dtk-composer-border)) !important; box-shadow: 0 0 0 2.5px color-mix(in srgb, var(--atk-accent) 12%, var(--dtk-composer-bezel)), 0 0 0 3.5px color-mix(in srgb, var(--atk-accent) 26%, transparent), inset 0 1px 0 var(--dtk-composer-highlight), 0 4px 14px color-mix(in srgb, var(--atk-accent) 12%, transparent) !important; }',
		'html[data-dtk-id]:not([data-dtk-id="native"])[data-dtk-composer-focused="1"] [data-composer-seat] .dtk-capsule-pill { border-color: color-mix(in srgb, var(--atk-accent) 58%, var(--dtk-composer-border)) !important; border-top-color: transparent !important; box-shadow: 0 1px 0 2.5px color-mix(in srgb, var(--atk-accent) 12%, var(--dtk-composer-bezel)), 0 2px 0 3.5px color-mix(in srgb, var(--atk-accent) 26%, transparent), 0 4px 14px color-mix(in srgb, var(--atk-accent) 10%, transparent) !important; }',
		/* 滚动条、行内代码与引用块表面精细着色（对标 Antigravity base.css） */
		/* 主题默认 7px；同时重绑 DSH 自己的宽度变量，菜单 6px / 日程 9px 等表面仍按各自的 --dsh-scrollbar-width 对齐布局 */
		'html[data-dtk-id]:not([data-dtk-id="native"]) body { --dsh-scrollbar-width: 7px; }',
		'html[data-dtk-id]:not([data-dtk-id="native"]) ::-webkit-scrollbar { width: var(--dsh-scrollbar-width, 7px); height: var(--dsh-scrollbar-width, 7px); }',
		'html[data-dtk-id]:not([data-dtk-id="native"]) ::-webkit-scrollbar-track { background: transparent; }',
		'html[data-dtk-id]:not([data-dtk-id="native"]) ::-webkit-scrollbar-thumb { background-color: var(--atk-scrollbar); border-radius: 999px; }',
		'html[data-dtk-id]:not([data-dtk-id="native"]) ::-webkit-scrollbar-thumb:hover { background-color: var(--atk-accent); }',
		/* DSH 0.3 的 Markdown 根是 CSS Modules 哈希类（形如 GRA1Wq_markdown），必须同时匹配哈希后缀；旧 data-markdown-root/.prose/.markdown 继续保留兼容 */
		'html[data-dtk-id]:not([data-dtk-id="native"]) :is([data-markdown-root], .prose, .markdown, ' + dtkCssClass('markdown') + ') :not(pre) > code { background-color: var(--atk-code-inline) !important; border: 1px solid color-mix(in srgb, var(--atk-accent) 22%, transparent) !important; }',
		'html[data-dtk-id]:not([data-dtk-id="native"]) :is([data-markdown-root], .prose, .markdown, ' + dtkCssClass('markdown') + ') blockquote { border-left: 3px solid color-mix(in srgb, var(--atk-accent) 68%, transparent) !important; background-color: color-mix(in srgb, var(--atk-accent) 4.5%, transparent) !important; color: var(--atk-text2) !important; border-radius: 0 8px 8px 0 !important; }',
		/* 输入框贴弧顶沿 + 边角氛围纹理（首帧即允许顶沿溢出，不加 opacity 过渡以免拖影交叉淡化） */
		'html[data-dtk-id]:not([data-dtk-id="native"])[data-dtk-composer-decor="1"] [data-composer-card]:not(' + dtkCssClass('cardWorkspaceTrigger') + '), [data-dtk-composer-host="1"] { position: relative !important; overflow: visible !important; }',
		'[data-dtk-composer-card-host="1"] { position: relative !important; }',
		/* 仅提升 z-index（flex 子项即可层叠）；不要覆盖 DSH .overlayAnchor 的 position:absolute，否则会多计算一个 12px gap 并禁锢浮层菜单的 z-index */
		'[data-dtk-composer-card-host="1"] > :not(.atk-composer-top-art):not(.atk-composer-corner-art):not([data-composer-overlay]) { z-index: 1; }',
		'.atk-composer-top-art { position: absolute; left: 0; right: 0; top: -14px; height: 26px; pointer-events: none; z-index: 3; overflow: visible; contain: layout style; }',
		'.atk-composer-top-art svg, .atk-composer-top-art canvas { width: 100%; height: 100%; display: block; overflow: visible; }',
		'.atk-composer-corner-art { position: absolute; inset: 0; border-radius: inherit; pointer-events: none; z-index: 0; overflow: hidden; contain: layout style; }',
		'.atk-composer-corner-art svg, .atk-composer-corner-art canvas { width: 100%; height: 100%; display: block; }',
		'html[data-dtk-composer-decor="0"] :is(.atk-composer-top-art, .atk-composer-corner-art) { display: none !important; }',
		'html[data-dtk-composer-top-art="0"] .atk-composer-top-art { display: none !important; }',
		'html[data-dtk-composer-corner-art="0"] .atk-composer-corner-art { display: none !important; }',
		/* 侧栏工作区双态图标 */
		'html[data-dtk-ws-vinyl="1"] [data-dtk-ws-icon="open"], html[data-dtk-ws-vinyl="1"] [data-dtk-ws-icon="closed"] { background-repeat: no-repeat !important; background-position: center !important; background-size: 16px 16px !important; transition: background-image 0.15s ease; }',
		'html[data-dtk-ws-vinyl="1"] [data-dtk-ws-icon="open"] { background-image: var(--atk-ws-icon-open, none) !important; }',
		'html[data-dtk-ws-vinyl="1"] [data-dtk-ws-icon="closed"] { background-image: var(--atk-ws-icon-closed, none) !important; }',
		'html[data-dtk-ws-vinyl="1"] [data-dtk-ws-icon="open"] svg, html[data-dtk-ws-vinyl="1"] [data-dtk-ws-icon="closed"] svg { opacity: 0 !important; }',
		/* 侧栏运行中会话旋转图标（仅右侧旋转图标，不叠加左侧竖条，避免与 DSH 圆角选中行及原生条形指示器冲突） */
		'html[data-dtk-sidebar-eq="1"] [data-dtk-now-playing="1"] { position: relative; padding-right: 26px !important; }',
		'html[data-dtk-sidebar-eq="1"] [data-dtk-now-playing="1"] :is([role="progressbar"], [class*="spinner" i], [class*="animate-spin"]) { opacity: 0 !important; }',
		'.dtk-running-icon { position: absolute; right: 8px; top: 50%; transform: translateY(-50%); display: inline-flex; align-items: center; justify-content: center; width: 14px; height: 14px; pointer-events: none; z-index: 2; transition: opacity 0.14s ease; contain: layout style; }',
		'.dtk-running-icon svg { width: 14px; height: 14px; display: block; transform-origin: center; animation: dtk-spin 2.4s linear infinite; }',
		'html[data-dtk-sidebar-eq="0"] .dtk-running-icon { display: none !important; }',
		'html[data-dtk-sidebar-eq-anim="0"] :is(.dtk-running-icon svg, [data-dtk-now-playing="1"]) { animation: none !important; }',
		/* ↑ / ✈ / ▶ 发送与 ■ 停止按钮 */
		'html[data-dtk-play-btn="1"] button[data-dtk-play-btn="play"], html[data-dtk-play-btn="1"] button[data-dtk-play-btn="stop"] { background-color: var(--atk-accent) !important; border-color: var(--atk-accent) !important; color: transparent !important; font-size: 0 !important; background-repeat: no-repeat !important; background-position: center !important; background-size: 16px 16px !important; }',
		'html[data-dtk-play-btn="1"] button[data-dtk-play-btn="play"] { background-image: url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22%23FFFFFF%22%20stroke-width%3D%222.4%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpath%20d%3D%22M12%2018.5V5.5%22%2F%3E%3Cpath%20d%3D%22M6.5%2011L12%205.5L17.5%2011%22%2F%3E%3C%2Fsvg%3E") !important; }',
		'html[data-dtk-play-btn="1"][data-dtk-play-btn-style="plane"] button[data-dtk-play-btn="play"] { background-image: url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%3E%3Cpath%20d%3D%22M3.5%2011.4L20.5%204.2l-4.1%2015.6-4.7-4.5-3.4%202.6.5-4.2%208.1-6.5-9.8%205.1z%22%20fill%3D%22%23FFFFFF%22%2F%3E%3C%2Fsvg%3E") !important; }',
		'html[data-dtk-play-btn="1"][data-dtk-play-btn-style="vinyl"] button[data-dtk-play-btn="play"] { background-image: url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%3E%3Cpolygon%20points%3D%228%2C5.5%2019.5%2C12%208%2C18.5%22%20fill%3D%22%23FFFFFF%22%20stroke%3D%22%23FFFFFF%22%20stroke-width%3D%221.2%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E") !important; }',
		'html[data-dtk-play-btn="1"] button[data-dtk-play-btn="stop"] { background-image: url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%3E%3Crect%20x%3D%226.5%22%20y%3D%226.5%22%20width%3D%2211%22%20height%3D%2211%22%20rx%3D%222.4%22%20fill%3D%22%23FFFFFF%22%2F%3E%3C%2Fsvg%3E") !important; box-shadow: 0 1px 6px color-mix(in srgb, var(--atk-accent) 34%, transparent) !important; }',
		'html[data-dtk-play-btn="1"] button[data-dtk-play-btn="play"]:not(:disabled):hover, html[data-dtk-play-btn="1"] button[data-dtk-play-btn="stop"]:hover { background-color: var(--atk-accent-hover) !important; }',
		'html[data-dtk-play-btn="1"] button[data-dtk-play-btn="play"] > *, html[data-dtk-play-btn="1"] button[data-dtk-play-btn="stop"] > * { opacity: 0 !important; }',
		'@keyframes dtk-settle-ring { 0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--atk-accent) 45%, transparent); transform: scale(1.07); } 100% { box-shadow: 0 0 0 11px transparent; transform: scale(1); } }',
		'html[data-dtk-play-btn-pulse="1"] button[data-dtk-play-btn="play"].dtk-settle-pulse, html[data-dtk-play-btn-pulse="1"] button[data-dtk-play-btn="stop"].dtk-settle-pulse { animation: dtk-settle-ring 0.36s cubic-bezier(0.22, 1, 0.36, 1); }',
		/* 全主题共享微交互 */
		'[data-dtk-thinking-hdr="1"] { box-shadow: inset 2px 0 0 color-mix(in srgb, var(--atk-accent) 52%, transparent) !important; }',
		'@keyframes dtk-tool-pulse { 0%, 100% { border-left-color: color-mix(in srgb, var(--atk-accent) 35%, transparent); } 50% { border-left-color: var(--atk-accent); } }',
		'@keyframes dtk-heart-pop { 0% { transform: scale(1); } 45% { transform: scale(1.24); } 100% { transform: scale(1); } }',
		'[class*="_toolCall"], [class*="_toolCard"], [data-tool-call] { border-left: 2px solid color-mix(in srgb, var(--atk-accent) 38%, transparent) !important; }',
		'[class*="_toolCall"][class*="_running"], [class*="_toolCard"][class*="_running"], [data-tool-call][data-status="running"] { border-left-color: var(--atk-accent) !important; }',
		'button[aria-label*="新建" i], button[aria-label*="new chat" i], button[aria-label*="new session" i] { transition: box-shadow 0.16s ease, transform 0.12s ease, color 0.15s ease; }',
		'button[aria-label*="新建" i]:hover, button[aria-label*="new chat" i]:hover, button[aria-label*="new session" i]:hover { box-shadow: 0 0 0 2px color-mix(in srgb, var(--atk-accent) 22%, transparent); color: var(--atk-accent); }',
		'button[aria-label*="新建" i]:active, button[aria-label*="new chat" i]:active, button[aria-label*="new session" i]:active { transform: scale(0.95); }',
		'[data-composer-card] button[aria-haspopup], [data-composer-card] ' + dtkCssClass('selectorButton') + ' { border-radius: 7px; transition: border-color 0.15s ease, background-color 0.15s ease, color 0.15s ease; }',
		'[data-composer-card] button[aria-haspopup]:hover, [data-composer-card] button[aria-haspopup][aria-expanded="true"], [data-composer-card] ' + dtkCssClass('selectorButton') + ':hover { border-color: color-mix(in srgb, var(--atk-accent) 45%, transparent) !important; background-color: color-mix(in srgb, var(--atk-accent) 8%, transparent) !important; color: var(--atk-accent) !important; }',
		'button[aria-label*="赞" i]:hover, button[aria-label*="like" i]:hover, button[aria-label*="thumbs up" i]:hover, button[aria-label*="赞" i][aria-pressed="true"], button[aria-label*="like" i][aria-pressed="true"] { color: var(--atk-accent) !important; }',
		'button[aria-label*="赞" i]:active, button[aria-label*="like" i]:active, button[aria-label*="thumbs up" i]:active { animation: dtk-heart-pop 0.28s ease; }',
		/* 强制浅色 / 深色覆盖 */
		buildDtkForcedThemeCss(theme, 'light', tokens, strong),
		buildDtkForcedThemeCss(theme, 'dark', tokens, strong),
		/* 开关门控（其余全局休眠/低配/防闪锁规则已前置到 commonStatsAndCapsuleCss） */
		'html[data-dtk-eq-dock="0"] .atk-eq-canvas { display: none !important; }',
		'html[data-dtk-ambient-fx="0"] .atk-ambient-canvas, html[data-dtk-ambient-fx="0"] #atk-ambient-css-layer { display: none !important; }'
	];

	var result = commonStatsAndCapsuleCss.concat(themeSkinCss);
	if (extrasCss && typeof extrasCss === 'string') {
		result.push(extrasCss);
	}
	var fullOut = result.join('\n');
	DTK_CSS_CACHE[cacheKey] = fullOut;
	return fullOut;
}
