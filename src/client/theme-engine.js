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


var DTK_NATIVE_THEME_META = {
	id: 'native',
	name: '原生蓝鲸',
	description: '纯净原生白/暗黑底色 + DeepSeek 蓝鲸图标与海韵装饰',
	iconMotion: 'sway',
	light: { accent: '#2578EB' },
	dark: { accent: '#3B82F6' },
	iconSvg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true"><defs><linearGradient id="nw_b_body" x1="5" y1="6" x2="19" y2="19" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#7CB3FF"/><stop offset="48%" stop-color="#3B82F6"/><stop offset="100%" stop-color="#2578EB"/></linearGradient><linearGradient id="nw_b_belly" x1="10" y1="15" x2="20" y2="19.5" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#FFFDF7"/><stop offset="100%" stop-color="#EBF3FE"/></linearGradient><linearGradient id="nw_b_spout" x1="14" y1="2.5" x2="14" y2="8.5" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#BAE6FD"/><stop offset="100%" stop-color="#38BDF8"/></linearGradient></defs><path d="M14.2 8.2 C14.1 6.1 13.0 4.6 11.4 4.5 M14.2 8.2 C14.3 5.8 15.6 4.3 17.2 4.4" stroke="url(#nw_b_spout)" stroke-width="1.35" stroke-linecap="round"/><circle cx="10.4" cy="4.9" r="0.75" fill="#7DD3FC"/><circle cx="18.1" cy="4.8" r="0.7" fill="#7DD3FC"/><circle cx="14.3" cy="3.1" r="0.65" fill="#BAE6FD"/><path d="M4.2 12.2 C2.8 11.3 2.0 10.1 2.2 9.4 C2.5 8.8 4.1 9.5 5.1 10.7 C5.5 9.4 6.5 8.4 7.1 8.7 C7.7 9.0 7.1 10.7 6.3 11.8 C7.3 13.4 8.5 13.6 9.8 12.6 C11.1 9.6 13.4 8.2 16.2 8.4 C19.5 8.6 21.5 10.9 21.6 14.0 C21.7 16.9 19.4 19.3 15.2 19.5 C10.4 19.7 6.3 17.4 4.2 12.2 Z" fill="url(#nw_b_body)" stroke="#1A64CC" stroke-opacity="0.34" stroke-width="0.65" stroke-linejoin="round"/><path d="M10.8 18.6 C13.5 19.3 17.8 19.1 20.6 16.7 C21.1 16.2 21.3 15.5 21.2 15.0 C19.2 15.7 17.3 16.1 15.4 15.9 C13.2 15.7 11.6 16.7 10.8 18.6 Z" fill="url(#nw_b_belly)"/><path d="M12.3 9.7 C14.0 9.0 16.6 9.1 18.4 10.1" stroke="#FFFFFF" stroke-opacity="0.65" stroke-width="1.0" stroke-linecap="round"/><path d="M13.6 15.4 C12.4 16.4 11.5 17.9 11.8 18.8 C12.1 19.5 13.6 18.7 14.7 17.2 C15.2 16.4 14.6 15.1 13.6 15.4 Z" fill="#2578EB" stroke="#1A64CC" stroke-opacity="0.32" stroke-width="0.5"/><circle cx="17.8" cy="13.4" r="1.25" fill="#0F172A"/><circle cx="18.2" cy="13.0" r="0.45" fill="#FFFFFF"/><ellipse cx="16.4" cy="14.7" rx="0.95" ry="0.52" fill="#FDA4AF" opacity="0.68"/></svg>',
	workspaceIconOpenSvg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"><defs><linearGradient id="nw_fo_b" x1="3" y1="4" x2="21" y2="19" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#2578EB"/><stop offset="100%" stop-color="#1A64CC"/></linearGradient><linearGradient id="nw_fo_f" x1="3" y1="9" x2="20" y2="21" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#7CB3FF"/><stop offset="50%" stop-color="#3B82F6"/><stop offset="100%" stop-color="#2578EB"/></linearGradient></defs><path d="M2.6 6.4 A2.2 2.2 0 0 1 4.8 4.2 H9.2 C9.8 4.2 10.4 4.5 10.8 5 L11.8 6.2 H19.2 A2.2 2.2 0 0 1 21.4 8.4 V17.8 A2 2 0 0 1 19.4 19.8 H4.6 A2 2 0 0 1 2.6 17.8 Z" fill="url(#nw_fo_b)"/><rect x="4.6" y="7.1" width="14.8" height="6.8" rx="1.5" fill="#F8FAFF" stroke="#BFDBFE" stroke-width="0.6"/><path d="M6.6 9.2 H14.8 M6.6 11.1 H12.2" stroke="#3B82F6" stroke-width="0.9" stroke-linecap="round" opacity="0.65"/><path d="M2.0 10.6 C2.0 9.8 2.6 9.3 3.4 9.3 H20.6 C21.4 9.3 22.0 9.9 21.9 10.7 L20.4 18.7 A2 2 0 0 1 18.4 20.3 H5.6 A2 2 0 0 1 3.6 18.7 Z" fill="url(#nw_fo_f)"/><path d="M3.6 10.0 H20.4" stroke="#EBF3FE" stroke-width="0.85" stroke-linecap="round" opacity="0.88"/><circle cx="15.8" cy="15.2" r="3.6" fill="#FFFFFF" fill-opacity="0.95" stroke="#7CB3FF" stroke-width="0.6"/><path d="M13.1 15.1 C12.7 14.5 12.8 13.9 13.3 14.2 C13.6 14.4 13.8 14.8 14.1 14.9 C14.5 13.9 15.4 13.4 16.4 13.5 C17.7 13.6 18.4 14.5 18.4 15.5 C18.4 16.5 17.5 17.2 16.0 17.2 C14.5 17.2 13.5 16.4 13.1 15.1 Z" fill="#2578EB"/><circle cx="17.1" cy="15.1" r="0.42" fill="#FFFFFF"/><path d="M16.1 13.3 C16.0 12.6 15.6 12.3 15.2 12.3 M16.1 13.3 C16.2 12.6 16.6 12.3 17.0 12.3" stroke="#38BDF8" stroke-width="0.55" stroke-linecap="round"/></svg>',
	workspaceIconClosedSvg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"><defs><linearGradient id="nw_fc_b" x1="3" y1="5" x2="21" y2="20" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#2578EB"/><stop offset="100%" stop-color="#1A64CC"/></linearGradient><linearGradient id="nw_fc_f" x1="3" y1="8" x2="21" y2="20" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#7CB3FF"/><stop offset="50%" stop-color="#3B82F6"/><stop offset="100%" stop-color="#2578EB"/></linearGradient></defs><path d="M3 7.2 A2.2 2.2 0 0 1 5.2 5 H9.4 C10 5 10.6 5.3 11 5.8 L12 7 H18.8 A2.2 2.2 0 0 1 21 9.2 V17.8 A2.2 2.2 0 0 1 18.8 20 H5.2 A2.2 2.2 0 0 1 3 17.8 Z" fill="url(#nw_fc_b)"/><rect x="3" y="8.2" width="18" height="11.8" rx="2.2" fill="url(#nw_fc_f)"/><path d="M4.6 9.0 H19.4" stroke="#EBF3FE" stroke-width="0.85" stroke-linecap="round" opacity="0.82"/><circle cx="15.6" cy="14.6" r="3.6" fill="#FFFFFF" fill-opacity="0.95" stroke="#7CB3FF" stroke-width="0.6"/><path d="M12.9 14.5 C12.5 13.9 12.6 13.3 13.1 13.6 C13.4 13.8 13.6 14.2 13.9 14.3 C14.3 13.3 15.2 12.8 16.2 12.9 C17.5 13.0 18.2 13.9 18.2 14.9 C18.2 15.9 17.3 16.6 15.8 16.6 C14.3 16.6 13.3 15.8 12.9 14.5 Z" fill="#2578EB"/><circle cx="16.9" cy="14.5" r="0.42" fill="#FFFFFF"/></svg>',
	runningIconSvg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="14" height="14" fill="none"><defs><linearGradient id="nw_r_bg" x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#F0F7FF"/><stop offset="100%" stop-color="#DBEAFE"/></linearGradient><linearGradient id="nw_r_ring" x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#38BDF8"/><stop offset="50%" stop-color="#3B82F6"/><stop offset="100%" stop-color="#2578EB"/></linearGradient><linearGradient id="nw_r_w" x1="7" y1="8" x2="17" y2="16" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#7CB3FF"/><stop offset="55%" stop-color="#3B82F6"/><stop offset="100%" stop-color="#2578EB"/></linearGradient></defs><circle cx="12" cy="12" r="9.5" fill="url(#nw_r_bg)" stroke="url(#nw_r_ring)" stroke-width="1.45"/><circle cx="12" cy="12" r="6.8" stroke="#3B82F6" stroke-opacity="0.34" stroke-width="0.95" stroke-dasharray="5.5 3.2" stroke-linecap="round"/><path d="M6.6 12.1 C5.8 11.4 5.7 10.6 6.4 10.8 C6.9 11.0 7.3 11.6 7.8 11.9 C8.6 10.0 10.2 9.1 12.3 9.2 C14.9 9.4 16.7 10.9 16.8 12.9 C16.9 14.9 15.1 16.2 12.1 16.3 C9.2 16.4 7.3 14.8 6.6 12.1 Z" fill="url(#nw_r_w)"/><path d="M10.4 15.6 C12.4 16.0 15.0 15.6 16.2 14.2 C14.8 14.6 12.4 14.5 10.4 15.6 Z" fill="#F8FAFC"/><circle cx="14.3" cy="12.3" r="0.82" fill="#0F172A"/><circle cx="14.55" cy="12.05" r="0.3" fill="#FFFFFF"/><path d="M12.0 8.8 C11.9 7.6 11.2 7.0 10.4 7.0 M12.0 8.8 C12.1 7.6 12.8 7.0 13.6 7.0" stroke="#38BDF8" stroke-width="0.9" stroke-linecap="round"/></svg>'
};

function getDtkThemeMetaById(id) {
	if (!id || id === 'none') return null;
	if (id === 'native') return DTK_NATIVE_THEME_META;
	return getDtkThemeById(id);
}

function resolveDtkSlotThemeId(slotVal, baseThemeId) {
	var raw = typeof slotVal === 'string' ? slotVal.trim() : '';
	if (raw === 'none') return 'none';
	if (!raw || raw === 'follow') return baseThemeId || 'native';
	if (raw === 'native') return 'native';
	var mapped = DTK_LEGACY_THEME_MAP[raw] || raw;
	if (Array.isArray(DTK_THEMES)) {
		for (var i = 0; i < DTK_THEMES.length; i++) {
			if (DTK_THEMES[i] && DTK_THEMES[i].id === mapped) return mapped;
		}
	}
	return baseThemeId || 'native';
}

function normalizeDtkPaletteDepth(depth) {
	var n = Number(depth);
	if (!Number.isFinite(n)) return 1.0;
	return Math.max(0.2, Math.min(1.5, Math.round(n * 10) / 10));
}

function dtkApplyPaletteDepth(rawP, polarity, depth) {
	if (!rawP) return rawP;
	var d = normalizeDtkPaletteDepth(depth);
	if (Math.abs(d - 1.0) < 0.001) return rawP;
	var isDark = polarity === 'dark';
	var neutralBg = isDark ? '#141518' : '#FFFFFF';
	var neutralCard = isDark ? '#1A1C21' : '#FFFFFF';
	var neutralSub = isDark ? '#202229' : '#F8FAFC';
	var mixCol = function (c, target, pct) {
		if (!c || pct <= 0) return c;
		var keep = Math.max(5, Math.min(100, Math.round(100 - pct)));
		return 'color-mix(in srgb, ' + c + ' ' + keep + '%, ' + target + ')';
	};
	if (d < 1.0) {
		var factor = (1.0 - d) / 0.8; // 0..1 as depth goes 1.0..0.2
		var bgPct = Math.round(factor * 84);
		var subPct = Math.round(factor * 76);
		var borderPct = Math.round(factor * 38);
		return Object.assign({}, rawP, {
			bg0: mixCol(rawP.bg0, neutralBg, bgPct),
			bg1: mixCol(rawP.bg1, neutralCard, bgPct),
			bg2: mixCol(rawP.bg2, neutralSub, subPct),
			bg3: mixCol(rawP.bg3, neutralSub, subPct),
			bg4: mixCol(rawP.bg4, neutralSub, Math.round(subPct * 0.8)),
			sidebar: mixCol(rawP.sidebar, neutralSub, bgPct),
			sidebarActive: mixCol(rawP.sidebarActive, neutralSub, Math.round(subPct * 0.65)),
			card: mixCol(rawP.card, neutralCard, bgPct),
			composerBg: mixCol(rawP.composerBg, neutralCard, bgPct),
			composerBezel: mixCol(rawP.composerBezel, neutralSub, subPct),
			bubble: mixCol(rawP.bubble, neutralSub, subPct),
			bubbleHi: mixCol(rawP.bubbleHi, neutralSub, Math.round(subPct * 0.7)),
			popover: mixCol(rawP.popover, neutralCard, Math.round(bgPct * 0.85)),
			codeBlock: mixCol(rawP.codeBlock, neutralSub, Math.round(subPct * 0.7)),
			codeBanner: mixCol(rawP.codeBanner, neutralSub, Math.round(subPct * 0.7)),
			codeInline: mixCol(rawP.codeInline, neutralSub, Math.round(subPct * 0.55)),
			border1: mixCol(rawP.border1, neutralBg, borderPct),
			border2: mixCol(rawP.border2, neutralBg, Math.round(borderPct * 0.85)),
			composerBorder: mixCol(rawP.composerBorder, neutralBg, Math.round(borderPct * 0.75))
		});
	}
	// depth > 1.0 (1.1 .. 1.5): richer tint & deeper surface contrast
	var over = (d - 1.0) / 0.5; // 0..1
	var tintPct = Math.round(over * (isDark ? 14 : 11));
	var sidePct = Math.round(over * (isDark ? 18 : 14));
	var bdrPct = Math.round(over * 22);
	var accent = rawP.accent || '#4D6BFE';
	var shade = isDark ? '#000000' : (rawP.accentDeep || accent);
	return Object.assign({}, rawP, {
		bg0: mixCol(rawP.bg0, accent, tintPct),
		bg1: mixCol(rawP.bg1, accent, Math.round(tintPct * 1.1)),
		bg2: mixCol(rawP.bg2, accent, sidePct),
		bg3: mixCol(rawP.bg3, accent, sidePct),
		sidebar: mixCol(rawP.sidebar, accent, sidePct),
		sidebarActive: mixCol(rawP.sidebarActive, accent, Math.round(sidePct * 1.25)),
		card: mixCol(rawP.card, accent, Math.round(tintPct * 0.85)),
		composerBg: mixCol(rawP.composerBg, accent, Math.round(tintPct * 0.65)),
		composerBezel: mixCol(rawP.composerBezel, accent, sidePct),
		bubble: mixCol(rawP.bubble, accent, Math.round(sidePct * 1.1)),
		border1: mixCol(rawP.border1, shade, Math.round(bdrPct * 0.8)),
		border2: mixCol(rawP.border2, shade, bdrPct),
		composerBorder: mixCol(rawP.composerBorder, shade, bdrPct)
	});
}

function dtkApplyContrastPalette(rawP, polarity, strongContrast, paletteDepth) {
	rawP = dtkApplyPaletteDepth(rawP, polarity, paletteDepth);
	if (!rawP || !strongContrast) return rawP;
	var ink = polarity === 'dark' ? '#FFFFFF' : '#000000';
	var mixInk = function (c, pct) {
		return c ? ('color-mix(in srgb, ' + c + ' ' + (100 - pct) + '%, ' + ink + ')') : c;
	};
	return Object.assign({}, rawP, {
		accent: polarity === 'dark' ? rawP.accent : (rawP.accentDeep || rawP.accent),
		accentHover: polarity === 'dark' ? rawP.accent : (rawP.accentDeep || rawP.accentHover || rawP.accent),
		accentLink: polarity === 'dark' ? (rawP.accentLink || rawP.accentHover || rawP.accent) : (rawP.accentDeep || rawP.accentLink || rawP.accent),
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

function themeJsonToDshTokens(theme, contrast, paletteDepth) {
	if (!theme || !theme.light || !theme.dark) return {};
	var strong = contrast === 'strong';
	var l = dtkApplyContrastPalette(theme.light, 'light', strong, paletteDepth);
	var d = dtkApplyContrastPalette(theme.dark, 'dark', strong, paletteDepth);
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

function buildDtkPolarityVarsCss(theme, mode, strongContrast, paletteDepth, iconMeta) {
	var pal = dtkApplyContrastPalette(theme[mode], mode, strongContrast, paletteDepth);
	var sel = mode === 'dark'
		? 'html[data-dtk-mode="dark"]'
		: 'html[data-dtk-mode="light"], :root';
	var ic = iconMeta === undefined ? theme : iconMeta;
	var wsOpen = ic ? dtkSvgDataUrl(ic.workspaceIconOpenSvg || ic.iconSvg) : 'none';
	var wsClosed = ic ? dtkSvgDataUrl(ic.workspaceIconClosedSvg || ic.iconSvg) : 'none';
	var switchOffBg = mode === 'dark' ? '#3A3F4B' : '#CBD5E1';
	var switchOffBorder = mode === 'dark' ? 'rgba(255, 255, 255, 0.16)' : 'rgba(15, 23, 42, 0.14)';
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
		'  --dtk-switch-off-bg: ' + switchOffBg + ';',
		'  --dtk-switch-off-border: ' + switchOffBorder + ';',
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

function buildDtkForcedThemeCss(theme, mode, tokens, strongContrast, paletteDepth) {
	var pal = dtkApplyContrastPalette(theme[mode], mode, strongContrast, paletteDepth);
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
		'html[data-dtk-theme="' + mode + '"] .dtk-capsule-pill { background-color: ' + pal.composerBg + ' !important; border-color: ' + pal.composerBorder + ' !important; border-top-color: transparent !important; color: ' + pal.text2 + ' !important; box-shadow: 0 1px 0 2.5px ' + pal.composerBezel + ', 0 2px 0 3.5px ' + pal.composerBezelEdge + ', 0 3px 10px ' + (isDark ? 'rgba(0, 0, 0, 0.36)' : 'rgba(0, 0, 0, 0.04)') + ' !important; }',
		'html[data-dtk-theme="' + mode + '"] .dtk-capsule-pill:hover { background-color: ' + pal.sidebarActive + ' !important; color: ' + (isDark ? '#FFFFFF' : pal.text1) + ' !important; }',
		'html[data-dtk-theme="' + mode + '"] .dtk-capsule-popover { background: ' + pal.popover + ' !important; color: ' + pal.text1 + ' !important; border-color: ' + dtkHexToRgba(pal.accent, isDark ? 0.42 : 0.28) + ' !important; box-shadow: ' + (isDark ? '0 14px 36px rgba(0, 0, 0, 0.48)' : '0 12px 32px rgba(0, 0, 0, 0.14)') + ' !important; }'
	].join('\n');
}

var DTK_NATIVE_PALETTE_THEME = {
	id: 'native',
	light: {
		bg0: '#FFFFFF', bg1: '#FFFFFF', bg2: '#F4F7FB', bg3: '#EAF0F9', bg4: '#DDE6F4',
		sidebar: '#F7FAFD', sidebarActive: '#EBF3FE', card: '#FFFFFF', popover: '#FFFFFF',
		bubble: '#EEF5FE', bubbleHi: '#DFECFD',
		composerBg: '#FFFFFF', composerBorder: 'rgba(37, 120, 235, 0.24)',
		composerBezel: 'rgba(235, 243, 254, 0.82)', composerBezelEdge: 'rgba(37, 120, 235, 0.08)', composerHighlight: 'rgba(255, 255, 255, 0.94)',
		border1: '#E5EBF4', border2: '#D5DFEE', border3: '#BCCAE0', border4: '#9AAECA',
		text1: '#0F172A', text2: '#334155', text3: '#64748B', text4: '#7B8AA1', text5: '#94A3B8',
		accent: '#2578EB', accentDeep: '#1A64CC', accentHover: '#1B6AD8', accentLink: '#2578EB',
		accentSoft: '#EBF3FE', accentSoftAlpha: 'rgba(37, 120, 235, 0.11)',
		scrollbar: 'rgba(37, 120, 235, 0.24)', codeInline: '#F1F5F9', codeBlock: '#F8FAFC', codeBanner: '#EEF3FA',
		gold: '#C67D1A', chartCache: '#2578EB', chartUncached: '#60A5FA', chartOutput: '#0D9488',
		hm0: '#EEF4FB', hm1: '#DCEBFF', hm2: '#B8D7FE', hm3: '#8CBDFD', hm4: '#5AA0FA', hm5: '#3B82F6', hm6: '#2578EB', hm7: '#1A64CC'
	},
	dark: {
		bg0: '#0F131C', bg1: '#151A26', bg2: '#1C2333', bg3: '#242D40', bg4: '#2D374E',
		sidebar: '#121621', sidebarActive: '#1C2A44', card: '#161C29', popover: '#1B2232',
		bubble: '#182740', bubbleHi: '#203556',
		composerBg: '#181E2C', composerBorder: 'rgba(138, 184, 255, 0.26)',
		composerBezel: 'rgba(59, 130, 246, 0.08)', composerBezelEdge: 'rgba(138, 184, 255, 0.12)', composerHighlight: 'rgba(255, 255, 255, 0.05)',
		border1: '#232B3D', border2: '#2E3850', border3: '#3E4B68', border4: '#526284',
		text1: '#F1F5F9', text2: '#CBD5E1', text3: '#94A3B8', text4: '#7C8BA1', text5: '#64748B',
		accent: '#3B82F6', accentDeep: '#2563EB', accentHover: '#2E76EC', accentLink: '#8AB8FF',
		accentSoft: 'rgba(59, 130, 246, 0.20)', accentSoftAlpha: 'rgba(59, 130, 246, 0.22)',
		scrollbar: 'rgba(138, 184, 255, 0.36)', codeInline: '#1E2638', codeBlock: '#131824', codeBanner: '#1A2130',
		gold: '#F5B841', chartCache: '#60A5FA', chartUncached: '#93C5FD', chartOutput: '#2DD4BF',
		hm0: '#1A2130', hm1: '#182E54', hm2: '#1D427D', hm3: '#2259AD', hm4: '#2B72DE', hm5: '#3B82F6', hm6: '#7CB3FF', hm7: '#B8D7FE'
	}
};

var DTK_CSS_CACHE = Object.create(null);
var DTK_CSS_CACHE_KEYS = [];
var DTK_CSS_CACHE_MAX = 24;
function dtkCssCacheGet(k) {
	if (!Object.prototype.hasOwnProperty.call(DTK_CSS_CACHE, k)) return '';
	var idx = DTK_CSS_CACHE_KEYS.indexOf(k);
	if (idx >= 0 && idx < DTK_CSS_CACHE_KEYS.length - 1) {
		DTK_CSS_CACHE_KEYS.splice(idx, 1);
		DTK_CSS_CACHE_KEYS.push(k);
	}
	return DTK_CSS_CACHE[k];
}
function dtkCssCacheSet(k, v) {
	if (Object.prototype.hasOwnProperty.call(DTK_CSS_CACHE, k)) {
		var idx = DTK_CSS_CACHE_KEYS.indexOf(k);
		if (idx >= 0) DTK_CSS_CACHE_KEYS.splice(idx, 1);
		DTK_CSS_CACHE_KEYS.push(k);
	} else {
		DTK_CSS_CACHE_KEYS.push(k);
		while (DTK_CSS_CACHE_KEYS.length > DTK_CSS_CACHE_MAX) {
			var oldest = DTK_CSS_CACHE_KEYS.shift();
			if (oldest !== undefined) delete DTK_CSS_CACHE[oldest];
		}
	}
	DTK_CSS_CACHE[k] = v;
}
function clearDtkCssCache() {
	DTK_CSS_CACHE = Object.create(null);
	DTK_CSS_CACHE_KEYS.length = 0;
}
function dtkFastStrHash(str) {
	if (!str) return '0';
	var h1 = 5381;
	var h2 = 2166136261;
	for (var i = 0; i < str.length; i++) {
		var c = str.charCodeAt(i);
		h1 = ((h1 << 5) + h1) ^ c;
		h2 = Math.imul(h2 ^ c, 16777619);
	}
	return (h1 >>> 0).toString(36) + '_' + (h2 >>> 0).toString(36) + '_' + str.length;
}
function buildDtkNativePolarityVarsCss(mode, strong, depth, iconMeta) {
	var isDark = mode === 'dark';
	var sel = isDark ? 'html[data-dtk-id="native"][data-dtk-mode="dark"]' : 'html[data-dtk-id="native"][data-dtk-mode="light"], html[data-dtk-id="native"]';
	var d = normalizeDtkPaletteDepth(depth);
	// 亮清蔚蓝配色（#2578EB 亮 / #3B82F6 暗，通透明亮且与雪原冰蓝 #468CD6 保持区隔），统一派生自 DTK_NATIVE_PALETTE_THEME
	var pal = dtkApplyContrastPalette(DTK_NATIVE_PALETTE_THEME[mode], mode, strong, d);
	var accent = isDark ? '#3B82F6' : (strong ? '#1557B0' : '#2578EB');
	var accentLink = isDark ? '#8AB8FF' : accent;
	if (d < 1.0) {
		var softPct = Math.round(((1.0 - d) / 0.8) * 32);
		accent = 'color-mix(in srgb, ' + accent + ' ' + (100 - softPct) + '%, ' + (isDark ? '#94A3B8' : '#64748B') + ')';
	} else if (d > 1.0) {
		var deepPct = Math.round(((d - 1.0) / 0.5) * 26);
		accent = 'color-mix(in srgb, ' + accent + ' ' + (100 - deepPct) + '%, ' + (isDark ? '#2563EB' : '#1557B0') + ')';
	}
	var accentDeep = isDark ? '#2563EB' : '#1A64CC';
	var accentHover = isDark ? '#2E76EC' : '#1B6AD8';
	var accentSoft = isDark ? 'rgba(59, 130, 246, 0.20)' : 'rgba(37, 120, 235, 0.11)';
	var accentRing = isDark ? 'rgba(138, 184, 255, 0.40)' : 'rgba(37, 120, 235, 0.30)';
	var wsOpen = iconMeta ? dtkSvgDataUrl(iconMeta.workspaceIconOpenSvg || iconMeta.iconSvg) : 'none';
	var wsClosed = iconMeta ? dtkSvgDataUrl(iconMeta.workspaceIconClosedSvg || iconMeta.iconSvg) : 'none';
	var compBg = pal.composerBg;
	var compBorder = pal.composerBorder;
	var compBezel = pal.composerBezel;
	var compBezelEdge = pal.composerBezelEdge;
	var compHi = pal.composerHighlight;
	var lines = [
		sel + ' {',
		'  --atk-accent: ' + accent + ';',
		'  --atk-accent-deep: ' + accentDeep + ';',
		'  --atk-accent-hover: ' + accentHover + ';',
		'  --atk-accent-soft: ' + accentSoft + ';',
		'  --atk-accent-ring: ' + accentRing + ';',
		'  --atk-accent-link: ' + accentLink + ';',
		'  --atk-scrollbar: ' + (isDark ? 'rgba(138, 184, 255, 0.36)' : 'rgba(37, 120, 235, 0.24)') + ';',
		'  --atk-ws-icon-open: ' + wsOpen + ';',
		'  --atk-ws-icon-closed: ' + wsClosed + ';',
		'  --dtk-composer-bg: ' + compBg + ';',
		'  --dtk-composer-border: ' + compBorder + ';',
		'  --dtk-composer-bezel: ' + compBezel + ';',
		'  --dtk-composer-bezel-edge: ' + compBezelEdge + ';',
		'  --dtk-composer-highlight: ' + compHi + ';',
		'  --dtk-switch-off-bg: ' + (isDark ? '#3A3F4B' : '#CBD5E1') + ';',
		'  --dtk-switch-off-border: ' + (isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(15, 23, 42, 0.14)') + ';',
		'  --dtk-gold: ' + (isDark ? '#F5B841' : '#C67D1A') + ';',
		'  --dtk-gold-soft: ' + (isDark ? 'rgba(245, 184, 65, 0.16)' : 'rgba(198, 125, 26, 0.12)') + ';',
		'  --dtk-gold-border: ' + (isDark ? 'rgba(245, 184, 65, 0.36)' : 'rgba(198, 125, 26, 0.34)') + ';',
		'  --dtk-chart-cache: ' + (isDark ? '#60A5FA' : '#2578EB') + ';',
		'  --dtk-chart-uncached: ' + (isDark ? '#93C5FD' : '#60A5FA') + ';',
		'  --dtk-chart-output: ' + (isDark ? '#2DD4BF' : '#0D9488') + ';',
		'  --dtk-hm-0: ' + (isDark ? '#1A2130' : '#EEF4FB') + ';',
		'  --dtk-hm-1: ' + (isDark ? '#182E54' : '#DCEBFF') + ';',
		'  --dtk-hm-2: ' + (isDark ? '#1D427D' : '#B8D7FE') + ';',
		'  --dtk-hm-3: ' + (isDark ? '#2259AD' : '#8CBDFD') + ';',
		'  --dtk-hm-4: ' + (isDark ? '#2B72DE' : '#5AA0FA') + ';',
		'  --dtk-hm-5: ' + (isDark ? '#3B82F6' : '#3B82F6') + ';',
		'  --dtk-hm-6: ' + (isDark ? '#7CB3FF' : '#2578EB') + ';',
		'  --dtk-hm-7: ' + (isDark ? '#B8D7FE' : '#1A64CC') + ';',
		'}'
	];
	if (d > 1.05) {
		var tintP = Math.round(((d - 1.0) / 0.5) * (isDark ? 9 : 6));
		var tintBg = isDark
			? ('color-mix(in srgb, #141720 ' + (100 - tintP) + '%, #2578EB)')
			: ('color-mix(in srgb, #FFFFFF ' + (100 - tintP) + '%, #2578EB)');
		var tintSide = isDark
			? ('color-mix(in srgb, #181B25 ' + (100 - tintP - 2) + '%, #2578EB)')
			: ('color-mix(in srgb, #F8FAFC ' + (100 - tintP - 2) + '%, #2578EB)');
		lines.push(sel + ' body, ' + sel + ' #root { --dsw-alias-bg-base: ' + tintBg + '; --dsw-specific-sidebar-fill: ' + tintSide + '; }');
	}
	// 始终下发完整的原生蓝鲸 DSW 令牌，100% / 默认对比度也不例外；
	// 否则 auto 模式在 100% 会回退到宿主原色，拖动滑块离开 100% 才突然变色。
	var autoTokens = themeJsonToDshTokens(DTK_NATIVE_PALETTE_THEME, strong ? 'strong' : 'default', d);
	var autoKeys = Object.keys(autoTokens);
	var autoLines = [sel + ' body, ' + sel + ' #root {'];
	for (var ai = 0; ai < autoKeys.length; ai++) {
		var ak = autoKeys[ai];
		var av = autoTokens[ak] && autoTokens[ak][mode];
		if (av) autoLines.push('  ' + ak + ': ' + av + ';');
	}
	autoLines.push('}');
	lines.push(autoLines.join('\n'));
	return lines.join('\n');
}

function buildDtkSharedCss(theme, tokens, extrasCss, contrast, paletteDepth, iconThemeId) {
	var isNative = !theme;
	var strong = contrast === 'strong';
	var depthNorm = normalizeDtkPaletteDepth(paletteDepth);
	var resolvedIconId = iconThemeId || (isNative ? 'native' : theme.id);
	var iconMeta = getDtkThemeMetaById(resolvedIconId);
	var cacheKey = (isNative ? 'native' : theme.id) + '|' + (strong ? 'strong' : 'default') + '|' + depthNorm.toFixed(1) + '|' + resolvedIconId + '|' + dtkFastStrHash(extrasCss);
	var cachedCss = dtkCssCacheGet(cacheKey);
	if (cachedCss) return cachedCss;
	var commonStatsAndCapsuleCss = [
		'html[data-dtk-hide-official-ctx="1"] [data-dtk-official-ctx="1"],',
		'html[data-dtk-hide-official-ctx="1"] [data-composer-dock] [data-composer-stat],',
		'html[data-dtk-hide-official-ctx="1"] [data-composer-dock] > span:has(button[aria-haspopup="dialog"]),',
		'html[data-dtk-hide-official-ctx="1"] [data-composer-seat] button[aria-label*="上下文"],',
		'html[data-dtk-hide-official-ctx="1"] [data-composer-seat] button[aria-label*="context" i] { display: none !important; }',
		/* 独立叠层：盖过输入框顶边/边角装饰(z:3/0)、氛围粒子(z:42)与 eq 巡游画布(z:45)，弹卡不再被遮住 */
		'.dtk-dock-wrap { position: relative; z-index: 50; display: inline-flex; align-items: center; justify-content: center; width: 520px; min-width: 0; flex-shrink: 1; max-width: 100%; box-sizing: border-box; font-family: var(--dsw-font-family); user-select: none; contain: layout style; }',
		'.dtk-capsule-pill { display: inline-flex; align-items: center; justify-content: center; gap: 7px; width: 100%; max-width: 100%; box-sizing: border-box; overflow: hidden; height: 22px; margin-top: 0; padding: 0 12px; border-radius: 0 0 14px 14px; border: 1px solid var(--dtk-composer-border, rgba(15, 23, 42, 0.11)); border-top-color: transparent; background: var(--dtk-composer-bg, var(--dsw-alias-card-fill, #FAFAFB)); box-shadow: 0 1px 0 2.5px var(--dtk-composer-bezel, rgba(241, 245, 249, 0.78)), 0 2px 0 3.5px var(--dtk-composer-bezel-edge, rgba(15, 23, 42, 0.05)), 0 3px 10px rgba(0, 0, 0, 0.04); color: var(--dsw-alias-label-secondary, #475569); font-size: 11.5px; line-height: 1; font-variant-numeric: tabular-nums; cursor: pointer; white-space: nowrap; transition: border-color 0.16s ease, background-color 0.16s ease, color 0.16s ease, box-shadow 0.16s cubic-bezier(0.22, 1, 0.36, 1); }',
		'.dtk-capsule-pill:focus-visible { outline: 2px solid var(--atk-accent, #1557B0); outline-offset: 2px; }',
		'.dtk-capsule-sep { opacity: 0.35; }',
		'@keyframes dtk-pop-in { from { opacity: 0; transform: translateY(6px) scale(0.98); } to { opacity: 1; transform: translateY(0) scale(1); } }',
		'@keyframes dtk-tip-in { from { opacity: 0; transform: translateY(5px) scale(0.98); } to { opacity: 1; transform: translateY(0) scale(1); } }',
		'@keyframes dtk-arrow-bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-2.5px); } }',
		'@keyframes dtk-peak-glow { 0%, 100% { opacity: 0.72; } 50% { opacity: 1; } }',
		'@keyframes dtk-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }',
		'@keyframes dtk-sway { 0%, 100% { transform: rotate(-6deg); } 50% { transform: rotate(6deg); } }',
		'@keyframes dtk-skel-pulse { 0%, 100% { opacity: 0.55; } 50% { opacity: 0.92; } }',
		'.dtk-skel-block { border-radius: 8px; background: var(--dsw-alias-bg-layer-2, rgba(15, 23, 42, 0.06)); animation: dtk-skel-pulse 1.5s ease-in-out infinite; }',
		'.dtk-capsule-popover { position: absolute; left: 0; right: 0; bottom: calc(100% + 8px); z-index: 60; width: 100%; max-width: 100%; box-sizing: border-box; border-radius: 12px; border: 1px solid color-mix(in srgb, var(--atk-accent, #1557B0) 28%, transparent); background: var(--dsw-alias-bg-overlay, #FFFFFF); color: var(--dsw-alias-label-primary, #262626); box-shadow: 0 12px 32px rgba(0, 0, 0, 0.16); padding: 13px 15px; font-size: 12px; line-height: 1.5; animation: dtk-pop-in 0.16s cubic-bezier(0.22, 1, 0.36, 1) both; }',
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
		'.dtk-playhead-dot { position: absolute; top: 50%; right: -4px; width: 9px; height: 9px; border-radius: 50%; background: #FFFFFF; border: 2px solid var(--atk-accent, #1557B0); transform: translateY(-50%); box-shadow: 0 0 6px color-mix(in srgb, var(--atk-accent, #1557B0) 55%, transparent); }',
		'.dtk-kpi-card { transition: transform 0.16s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.16s ease, box-shadow 0.16s ease; }',
		'.dtk-model-row { transition: background-color 0.14s ease; border-radius: 8px; padding: 4px 6px; margin: 0 -6px; }',
		'.dtk-model-row:focus-visible { outline: 2px solid var(--atk-accent, #1557B0); outline-offset: 1px; }',
		'.dtk-btn-interactive { transition: transform 0.13s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.15s ease, background-color 0.15s ease, color 0.15s ease; }',
		'.dtk-btn-interactive:active:not(:disabled) { transform: scale(0.97); }',
		'.dtk-btn-interactive:focus-visible { outline: 2px solid var(--atk-accent, #1557B0); outline-offset: 2px; }',
		'.dtk-theme-card { transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.18s ease, background-color 0.18s ease, box-shadow 0.18s cubic-bezier(0.22, 1, 0.36, 1); }',
		'.dtk-theme-card:active:not(:disabled) { transform: scale(0.985); }',
		'.dtk-theme-card:focus-visible { outline: 2px solid var(--atk-accent, #1557B0); outline-offset: 2px; }',
		'.dtk-theme-card[data-active="1"] { box-shadow: 0 2px 10px color-mix(in srgb, var(--atk-accent, #1557B0) 14%, transparent), 0 0 0 1px color-mix(in srgb, var(--atk-accent, #1557B0) 18%, transparent); }',
		'.dtk-theme-card-icon { transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1); }',
		'.dtk-theme-card[data-active="1"] .dtk-theme-card-icon { transform: scale(1.08); }',
		'.dtk-seg-btn { transition: color 0.15s ease, transform 0.13s cubic-bezier(0.22, 1, 0.36, 1); }',
		'.dtk-seg-btn:active:not(:disabled) { transform: scale(0.97); }',
		'.dtk-seg-btn:focus-visible { outline: 2px solid var(--atk-accent, #1557B0); outline-offset: -1px; }',
		'.dtk-ios-switch { position: relative; display: inline-flex; align-items: center; width: 36px !important; min-width: 36px !important; max-width: 36px !important; height: 20px !important; min-height: 20px !important; padding: 0 !important; margin: 0; border: 1px solid var(--dtk-switch-off-border, rgba(15, 23, 42, 0.14)) !important; border-radius: 999px !important; corner-shape: round !important; box-sizing: border-box !important; flex-shrink: 0; transition: background-color 0.18s ease, border-color 0.18s ease, opacity 0.15s ease; }',
		'.dtk-ios-switch:focus-visible { outline: 2px solid var(--atk-accent, #1557B0); outline-offset: 2px; }',
		'.dtk-ios-switch[aria-checked="true"] { border-color: transparent !important; }',
		'.dtk-ios-switch-knob { position: absolute; top: 1px; left: 1px; width: 16px !important; height: 16px !important; border-radius: 50% !important; corner-shape: round !important; background: #FFFFFF; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.22), 0 0.5px 1px rgba(0, 0, 0, 0.10); pointer-events: none; transform-origin: center; transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1); }',
		'.dtk-ios-switch:active:not(:disabled) .dtk-ios-switch-knob { transform: translateX(var(--dtk-knob-x, 0px)) scaleX(1.12); }',
		'.dtk-cfg-root { display: flex; flex-direction: column; gap: 10px; font-size: 13px; color: var(--dsw-alias-label-primary); -webkit-font-smoothing: antialiased; }',
		'.dtk-cfg-card { box-sizing: border-box; border-radius: 12px; border: 1px solid var(--dsw-alias-border-l1, rgba(15, 23, 42, 0.09)); background: var(--dsw-alias-bg-layer-1, #FFFFFF); box-shadow: 0 1px 3px rgba(15, 23, 42, 0.03); overflow: hidden; transition: border-color 0.18s ease, box-shadow 0.18s ease; }',
		'.dtk-cfg-card-hdr { box-sizing: border-box; display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%; padding: 0 10px 0 0; background: transparent; transition: background-color 0.15s ease; }',
		'.dtk-cfg-card-hdr-btn { box-sizing: border-box; display: flex; align-items: center; gap: 10px; flex: 1; min-width: 0; padding: 11px 4px 11px 14px; background: transparent; border: none; cursor: pointer; user-select: none; text-align: left; color: var(--dsw-alias-label-primary); outline: 2px solid transparent; outline-offset: -2px; }',
		'.dtk-cfg-card-hdr-btn:focus-visible { outline-color: color-mix(in srgb, var(--atk-accent, #1557B0) 65%, transparent); border-radius: 12px 0 0 12px; }',
		'.dtk-cfg-card-hdr-actions { display: inline-flex; align-items: center; gap: 8px; flex-shrink: 0; }',
		'.dtk-cfg-chevron-btn { position: relative; display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; padding: 0; border: none; border-radius: 6px; background: transparent; cursor: pointer; flex-shrink: 0; color: var(--dsw-alias-label-tertiary, #64748B); transition: background-color 0.14s ease, color 0.15s ease; }',
		'.dtk-cfg-chevron-btn::after { content: ""; position: absolute; inset: -4px; }',
		'.dtk-cfg-card-icon { width: 24px; height: 24px; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; background: color-mix(in srgb, var(--atk-accent, #1557B0) 11%, transparent); color: var(--atk-accent-link, var(--atk-accent, #1557B0)); transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.16s ease; }',
		'.dtk-cfg-chevron { width: 16px; height: 16px; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), color 0.15s ease; }',
		'.dtk-cfg-chevron svg { display: block; width: 13px; height: 13px; }',
		'.dtk-cfg-chevron[data-open="1"] { transform: rotate(90deg); color: var(--atk-accent-link, var(--atk-accent, #1557B0)); }',
		'.dtk-cfg-body-wrap { display: grid; grid-template-rows: 0fr; opacity: 0; visibility: hidden; transition: grid-template-rows 0.24s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.18s ease, visibility 0.24s ease; }',
		'.dtk-cfg-body-wrap[data-open="1"] { grid-template-rows: 1fr; opacity: 1; visibility: visible; }',
		'.dtk-cfg-body-inner { overflow: hidden; min-height: 0; }',
		'.dtk-cfg-body-pad { box-sizing: border-box; padding: 2px 14px 6px; border-top: 1px solid var(--dsw-alias-border-l1, rgba(15, 23, 42, 0.07)); }',
		'.dtk-cfg-row { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 10px 0; border-bottom: 1px solid var(--dsw-alias-border-l1, rgba(15, 23, 42, 0.06)); transition: opacity 0.16s ease; }',
		'.dtk-cfg-row:last-child { border-bottom: none; padding-bottom: 6px; }',
		'.dtk-cfg-row-sub { padding-left: 12px; margin-left: 2px; border-left: 2px solid color-mix(in srgb, var(--atk-accent, #1557B0) 18%, var(--dsw-alias-border-l1, #E5E7EB)); }',
		'.dtk-cfg-select { appearance: none; -webkit-appearance: none; height: 26px; padding: 0 24px 0 10px; border-radius: 6px; font-size: 11.5px; font-weight: 500; cursor: pointer; outline: 2px solid transparent; outline-offset: 2px; max-width: 138px; border: 1px solid var(--dsw-alias-border-l2, rgba(15, 23, 42, 0.14)); background-color: var(--dsw-alias-bg-layer-2, #F1F5F9); background-image: url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2212%22%20height%3D%2212%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22%2364748B%22%20stroke-width%3D%222.4%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpolyline%20points%3D%226%209%2012%2015%2018%209%22%2F%3E%3C%2Fsvg%3E"); background-repeat: no-repeat; background-position: right 7px center; background-size: 11px 11px; color: var(--dsw-alias-label-secondary); transition: border-color 0.15s ease, background-color 0.15s ease, box-shadow 0.15s ease, color 0.15s ease; }',
		'.dtk-cfg-select:focus-visible { border-color: var(--atk-accent, #1557B0); outline-color: color-mix(in srgb, var(--atk-accent, #1557B0) 55%, transparent); }',
		'.dtk-cfg-select[data-override="1"] { font-weight: 600; border-color: color-mix(in srgb, var(--atk-accent, #1557B0) 55%, transparent); background-color: var(--atk-accent-soft, rgba(21, 87, 176, 0.10)); color: var(--atk-accent-link, var(--atk-accent, #1557B0)); }',
		'.dtk-cfg-range { -webkit-appearance: none; appearance: none; width: 120px; height: 4px; border-radius: 999px; outline: 2px solid transparent; outline-offset: 4px; background: linear-gradient(to right, var(--atk-accent, #1557B0) var(--dtk-range-pct, 50%), color-mix(in srgb, var(--dsw-alias-label-tertiary, #94A3B8) 26%, transparent) var(--dtk-range-pct, 50%)); transition: opacity 0.15s ease; }',
		'.dtk-cfg-range:focus-visible { outline-color: var(--atk-accent, #1557B0); }',
		'.dtk-cfg-range::-webkit-slider-thumb { -webkit-appearance: none; appearance: none; width: 16px; height: 16px; border-radius: 50%; background: #FFFFFF; border: 1.5px solid color-mix(in srgb, var(--atk-accent, #1557B0) 65%, rgba(15, 23, 42, 0.18)); box-shadow: 0 1px 3px rgba(15, 23, 42, 0.22); cursor: pointer; transition: transform 0.15s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.15s ease, border-color 0.15s ease; }',
		'.dtk-cfg-range:active:not(:disabled)::-webkit-slider-thumb { transform: scale(1.06); box-shadow: 0 0 0 3px color-mix(in srgb, var(--atk-accent, #1557B0) 22%, transparent); }',
		'.dtk-cfg-range::-moz-range-thumb { width: 15px; height: 15px; border-radius: 50%; background: #FFFFFF; border: 1.5px solid color-mix(in srgb, var(--atk-accent, #1557B0) 65%, rgba(15, 23, 42, 0.18)); box-shadow: 0 1px 3px rgba(15, 23, 42, 0.22); cursor: pointer; }',
		'.dtk-cfg-step-btn { position: relative; width: 24px; height: 24px; border-radius: 6px; padding: 0; display: inline-flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 700; line-height: 1; border: 1px solid var(--dsw-alias-border-l2, rgba(15, 23, 42, 0.14)); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); transition: transform 0.12s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.14s ease, color 0.14s ease, background-color 0.14s ease; }',
		'.dtk-cfg-step-btn::after { content: ""; position: absolute; inset: -4px; }',
		'.dtk-cfg-step-btn:active:not(:disabled) { transform: scale(0.94); }',
		'.dtk-cfg-step-btn:focus-visible { outline: 2px solid var(--atk-accent, #1557B0); outline-offset: 2px; }',
		'.dtk-cfg-pill-badge { font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 999px; background: color-mix(in srgb, var(--atk-accent, #1557B0) 9%, transparent); color: var(--atk-accent-link, var(--atk-accent, #1557B0)); font-variant-numeric: tabular-nums; white-space: nowrap; }',
		'.dtk-ios-switch-dash { position: absolute; top: 50%; width: 6px; height: 1.8px; border-radius: 999px !important; corner-shape: round !important; transform: translateY(-50%); pointer-events: none; transition: opacity 0.16s ease; }',
		'@media (hover: hover) and (pointer: fine) {',
		'  .dtk-capsule-pill:hover { border-color: color-mix(in srgb, var(--atk-accent, #1557B0) 52%, transparent); border-top-color: transparent; background: var(--atk-accent-soft, rgba(21, 87, 176, 0.10)); color: var(--dsw-alias-label-primary, #1E293B); }',
		'  .dtk-kpi-card:hover { transform: translateY(-1.5px); border-color: color-mix(in srgb, var(--atk-accent, #1557B0) 40%, transparent) !important; box-shadow: 0 4px 14px color-mix(in srgb, var(--atk-accent, #1557B0) 10%, transparent) !important; }',
		'  .dtk-model-row:hover { background-color: color-mix(in srgb, var(--atk-accent, #1557B0) 5%, transparent); }',
		'  .dtk-btn-interactive:hover:not(:disabled) { border-color: color-mix(in srgb, var(--atk-accent, #1557B0) 50%, transparent) !important; color: var(--atk-accent-link, var(--atk-accent, #1557B0)) !important; }',
		'  .dtk-theme-card:hover:not(:disabled) { transform: translateY(-1px); border-color: color-mix(in srgb, var(--atk-accent, #1557B0) 46%, transparent) !important; box-shadow: 0 4px 12px color-mix(in srgb, var(--atk-accent, #1557B0) 11%, transparent); }',
		'  .dtk-theme-card:hover:not(:disabled) .dtk-theme-card-icon { transform: scale(1.08); }',
		'  .dtk-seg-btn:hover:not([data-seg-active="1"]):not(:disabled) { color: var(--dsw-alias-label-primary, #262626) !important; }',
		'  .dtk-cfg-card:hover { border-color: color-mix(in srgb, var(--atk-accent, #1557B0) 22%, var(--dsw-alias-border-l1, rgba(15, 23, 42, 0.12))); }',
		'  .dtk-cfg-card-hdr:hover { background: color-mix(in srgb, var(--atk-accent, #1557B0) 4.5%, transparent); }',
		'  .dtk-cfg-chevron-btn:hover { background: color-mix(in srgb, var(--atk-accent, #1557B0) 10%, transparent); color: var(--atk-accent-link, var(--atk-accent, #1557B0)); }',
		'  .dtk-cfg-card-hdr:hover .dtk-cfg-card-icon { transform: scale(1.04); background: color-mix(in srgb, var(--atk-accent, #1557B0) 15%, transparent); }',
		'  .dtk-cfg-card-hdr:hover .dtk-cfg-chevron { color: var(--atk-accent-link, var(--atk-accent, #1557B0)); }',
		'  .dtk-cfg-select:hover:not(:disabled) { border-color: color-mix(in srgb, var(--atk-accent, #1557B0) 45%, transparent); }',
		'  .dtk-cfg-range:hover:not(:disabled)::-webkit-slider-thumb { transform: scale(1.08); border-color: var(--atk-accent, #1557B0); box-shadow: 0 2px 6px color-mix(in srgb, var(--atk-accent, #1557B0) 30%, rgba(15, 23, 42, 0.16)); }',
		'  .dtk-cfg-step-btn:hover:not(:disabled) { border-color: color-mix(in srgb, var(--atk-accent, #1557B0) 50%, transparent); color: var(--atk-accent-link, var(--atk-accent, #1557B0)); background: var(--atk-accent-soft, rgba(21, 87, 176, 0.08)); }',
		'}',
		'.dtk-vinyl-spin { animation: dtk-spin 6s linear infinite; }',
		'.dtk-hover-tip { animation: dtk-tip-in 0.14s cubic-bezier(0.22, 1, 0.36, 1) both; }',
		'.dtk-update-arrow-hot svg { animation: dtk-arrow-bob 1.5s ease-in-out infinite; }',
		'.dtk-peak-bar { animation: dtk-peak-glow 2.4s ease-in-out infinite; }',
		'.dtk-hm-scroll::-webkit-scrollbar { height: 7px; }',
		'.dtk-hm-scroll::-webkit-scrollbar-track { background: transparent; border-radius: 999px; }',
		'.dtk-hm-scroll::-webkit-scrollbar-thumb { background: color-mix(in srgb, var(--atk-accent, #1557B0) 22%, transparent); border-radius: 999px; }',
		'.dtk-hm-scroll::-webkit-scrollbar-thumb:hover { background: color-mix(in srgb, var(--atk-accent, #1557B0) 45%, transparent); }',
		'html[data-dtk-switching="1"] *, html[data-dtk-switching="1"] *::before, html[data-dtk-switching="1"] *::after { transition: none !important; }',
		'html[data-dtk-window-hidden="1"] :is(.dtk-pill-icon svg, .dtk-context-ring-inner img, .dtk-running-icon svg, .dtk-vinyl-spin, .dtk-settle-pulse, .dtk-capsule-popover, [data-dtk-now-playing="1"], [class*="_toolCall"], .dtk-hover-tip, .dtk-update-arrow-hot svg, .dtk-peak-bar, .dtk-skel-block, .shimmer-text-track, .shimmer-text-track *) { animation-play-state: paused !important; }',
		'html[data-dtk-composer-focused="1"] .dtk-capsule-pill { border-color: color-mix(in srgb, var(--atk-accent, #1557B0) 52%, var(--dtk-composer-border, rgba(15, 23, 42, 0.11))); border-top-color: transparent; box-shadow: 0 2px 10px color-mix(in srgb, var(--atk-accent, #1557B0) 16%, transparent); }',
		'html[data-dtk-low-spec="1"] :is(.dtk-pill-icon svg, .dtk-context-ring-inner img, .dtk-running-icon svg, .dtk-vinyl-spin, [class*="_toolCall"][class*="_running"], .dtk-peak-bar, .dtk-update-arrow-hot svg, .dtk-settle-pulse, .dtk-skel-block) { animation: none !important; }',
		'html[data-dtk-low-spec="1"] :is(.dtk-capsule-pill, .dtk-capsule-popover, .dtk-hover-tip, [data-dtk-owned="1"]) { backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }',
		'@media (prefers-reduced-motion: reduce) { .dtk-pill-icon svg, .dtk-context-ring-inner img, .dtk-running-icon svg, .dtk-vinyl-spin, .dtk-settle-pulse, .dtk-capsule-popover, [class*="_toolCall"], .dtk-hover-tip, .dtk-update-arrow-hot svg, .dtk-peak-bar, .dtk-skel-block { animation: none !important; } .dtk-cfg-card, .dtk-cfg-card-hdr, .dtk-cfg-card-icon, .dtk-cfg-chevron, .dtk-cfg-body-wrap, .dtk-cfg-row, .dtk-cfg-select, .dtk-cfg-range, .dtk-cfg-step-btn, .dtk-ios-switch, .dtk-ios-switch-knob, .dtk-theme-card, .dtk-theme-card-icon, .dtk-seg-btn, .dtk-btn-interactive, .dtk-kpi-card, .dtk-model-row, .dtk-capsule-pill { transition-duration: 0.01ms !important; } }',
		'html[data-dtk-composer-decor="1"] [data-composer-card]:not(' + dtkCssClass('cardWorkspaceTrigger') + '), [data-dtk-composer-host="1"] { position: relative !important; overflow: visible !important; }',
		'[data-dtk-composer-card-host="1"] { position: relative !important; }',
		'[data-dtk-composer-card-host="1"] > :not(.atk-composer-top-art):not(.atk-composer-corner-art):not([data-composer-overlay]) { z-index: 1; }',
		'.atk-composer-top-art { position: absolute; left: 0; right: 0; top: -14px; height: 26px; pointer-events: none; z-index: 3; overflow: visible; contain: layout style; }',
		'.atk-composer-top-art svg, .atk-composer-top-art canvas { width: 100%; height: 100%; display: block; overflow: visible; }',
		'.atk-composer-corner-art { position: absolute; inset: 0; border-radius: inherit; pointer-events: none; z-index: 0; overflow: hidden; contain: layout style; }',
		'.atk-composer-corner-art svg, .atk-composer-corner-art canvas { width: 100%; height: 100%; display: block; }',
		'html[data-dtk-composer-decor="0"] :is(.atk-composer-top-art, .atk-composer-corner-art) { display: none !important; }',
		'html[data-dtk-composer-top-art="0"] .atk-composer-top-art { display: none !important; }',
		'html[data-dtk-composer-corner-art="0"] .atk-composer-corner-art { display: none !important; }',
		'html[data-dtk-ws-vinyl="1"][data-dtk-has-icon-theme="1"] [data-dtk-ws-icon="open"], html[data-dtk-ws-vinyl="1"][data-dtk-has-icon-theme="1"] [data-dtk-ws-icon="closed"] { background-repeat: no-repeat !important; background-position: center !important; background-size: 16px 16px !important; transition: background-image 0.15s ease; }',
		'html[data-dtk-ws-vinyl="1"][data-dtk-has-icon-theme="1"] [data-dtk-ws-icon="open"] { background-image: var(--atk-ws-icon-open, none) !important; }',
		'html[data-dtk-ws-vinyl="1"][data-dtk-has-icon-theme="1"] [data-dtk-ws-icon="closed"] { background-image: var(--atk-ws-icon-closed, none) !important; }',
		'html[data-dtk-ws-vinyl="1"][data-dtk-has-icon-theme="1"] [data-dtk-ws-icon="open"] svg, html[data-dtk-ws-vinyl="1"][data-dtk-has-icon-theme="1"] [data-dtk-ws-icon="closed"] svg { opacity: 0 !important; }',
		'html[data-dtk-sidebar-eq="1"] [data-dtk-now-playing="1"] { position: relative; padding-right: 26px !important; }',
		'html[data-dtk-sidebar-eq="1"] [data-dtk-now-playing="1"] :is([role="progressbar"], [class*="spinner" i], [class*="animate-spin"]) { opacity: 0 !important; }',
		'.dtk-running-icon { position: absolute; right: 8px; top: 50%; transform: translateY(-50%); display: inline-flex; align-items: center; justify-content: center; width: 14px; height: 14px; pointer-events: none; z-index: 2; transition: opacity 0.14s ease; contain: layout style; }',
		'.dtk-running-icon svg { width: 14px; height: 14px; display: block; transform-origin: center; animation: dtk-spin 2.4s linear infinite; }',
		'html[data-dtk-sidebar-eq="0"] .dtk-running-icon { display: none !important; }',
		'html[data-dtk-sidebar-eq-anim="0"] :is(.dtk-running-icon svg, [data-dtk-now-playing="1"]) { animation: none !important; }',
		'html[data-dtk-play-btn="1"][data-dtk-has-icon-theme="1"] button[data-dtk-play-btn="play"], html[data-dtk-play-btn="1"][data-dtk-has-icon-theme="1"] button[data-dtk-play-btn="stop"] { background-color: var(--atk-accent, #4D6BFE) !important; border-color: var(--atk-accent, #4D6BFE) !important; color: transparent !important; font-size: 0 !important; background-repeat: no-repeat !important; background-position: center !important; background-size: 16px 16px !important; }',
		'html[data-dtk-play-btn="1"][data-dtk-has-icon-theme="1"] button[data-dtk-play-btn="play"] { background-image: url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22%23FFFFFF%22%20stroke-width%3D%222.4%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpath%20d%3D%22M12%2018.5V5.5%22%2F%3E%3Cpath%20d%3D%22M6.5%2011L12%205.5L17.5%2011%22%2F%3E%3C%2Fsvg%3E") !important; }',
		'html[data-dtk-play-btn="1"][data-dtk-has-icon-theme="1"][data-dtk-play-btn-style="plane"] button[data-dtk-play-btn="play"] { background-image: url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%3E%3Cpath%20d%3D%22M3.5%2011.4L20.5%204.2l-4.1%2015.6-4.7-4.5-3.4%202.6.5-4.2%208.1-6.5-9.8%205.1z%22%20fill%3D%22%23FFFFFF%22%2F%3E%3C%2Fsvg%3E") !important; }',
		'html[data-dtk-play-btn="1"][data-dtk-has-icon-theme="1"][data-dtk-play-btn-style="vinyl"] button[data-dtk-play-btn="play"] { background-image: url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%3E%3Cpolygon%20points%3D%228%2C5.5%2019.5%2C12%208%2C18.5%22%20fill%3D%22%23FFFFFF%22%20stroke%3D%22%23FFFFFF%22%20stroke-width%3D%221.2%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E") !important; }',
		'html[data-dtk-play-btn="1"][data-dtk-has-icon-theme="1"] button[data-dtk-play-btn="stop"] { background-image: url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%3E%3Crect%20x%3D%226.5%22%20y%3D%226.5%22%20width%3D%2211%22%20height%3D%2211%22%20rx%3D%222.4%22%20fill%3D%22%23FFFFFF%22%2F%3E%3C%2Fsvg%3E") !important; box-shadow: 0 1px 6px color-mix(in srgb, var(--atk-accent, #4D6BFE) 34%, transparent) !important; }',
		'html[data-dtk-play-btn="1"][data-dtk-has-icon-theme="1"] button[data-dtk-play-btn="play"]:not(:disabled):hover, html[data-dtk-play-btn="1"][data-dtk-has-icon-theme="1"] button[data-dtk-play-btn="stop"]:hover { background-color: var(--atk-accent-hover, #3B55E6) !important; }',
		'html[data-dtk-play-btn="1"][data-dtk-has-icon-theme="1"] button[data-dtk-play-btn="play"] > *, html[data-dtk-play-btn="1"][data-dtk-has-icon-theme="1"] button[data-dtk-play-btn="stop"] > * { opacity: 0 !important; }',
		'@keyframes dtk-settle-ring { 0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--atk-accent, #4D6BFE) 45%, transparent); transform: scale(1.07); } 100% { box-shadow: 0 0 0 11px transparent; transform: scale(1); } }',
		'html[data-dtk-play-btn-pulse="1"][data-dtk-has-icon-theme="1"] button[data-dtk-play-btn="play"].dtk-settle-pulse, html[data-dtk-play-btn-pulse="1"][data-dtk-has-icon-theme="1"] button[data-dtk-play-btn="stop"].dtk-settle-pulse { animation: dtk-settle-ring 0.36s cubic-bezier(0.22, 1, 0.36, 1); }',
		'html[data-dtk-eq-dock="0"] .atk-eq-canvas { display: none !important; }',
		'html[data-dtk-ambient-fx="0"] .atk-ambient-canvas, html[data-dtk-ambient-fx="0"] #atk-ambient-css-layer { display: none !important; }'
	];

	if (isNative) {
		var nativeTokens = themeJsonToDshTokens(DTK_NATIVE_PALETTE_THEME, contrast, depthNorm);
		commonStatsAndCapsuleCss.push(
			buildDtkNativePolarityVarsCss('light', strong, depthNorm, iconMeta),
			buildDtkNativePolarityVarsCss('dark', strong, depthNorm, iconMeta),
			buildDtkForcedThemeCss(DTK_NATIVE_PALETTE_THEME, 'light', nativeTokens, strong, depthNorm),
			buildDtkForcedThemeCss(DTK_NATIVE_PALETTE_THEME, 'dark', nativeTokens, strong, depthNorm)
		);
		if (strong) {
			commonStatsAndCapsuleCss.push(
				'html[data-dtk-id="native"][data-dtk-contrast="strong"][data-dtk-mode="light"]:not([data-dtk-theme]) body, html[data-dtk-id="native"][data-dtk-contrast="strong"][data-dtk-mode="light"]:not([data-dtk-theme]) #root { --dsw-alias-label-primary: #000000; --dsw-alias-label-secondary: #1F2328; --dsw-alias-label-tertiary: #424A53; --dsw-alias-border-l1: rgba(0, 0, 0, 0.16); --dsw-alias-border-l2: rgba(0, 0, 0, 0.24); --dsw-alias-border-l3: rgba(0, 0, 0, 0.34); }',
				'html[data-dtk-id="native"][data-dtk-contrast="strong"][data-dtk-mode="dark"]:not([data-dtk-theme]) body, html[data-dtk-id="native"][data-dtk-contrast="strong"][data-dtk-mode="dark"]:not([data-dtk-theme]) #root { --dsw-alias-label-primary: #FFFFFF; --dsw-alias-label-secondary: #E6EDF3; --dsw-alias-label-tertiary: #B1BAC4; --dsw-alias-border-l1: rgba(255, 255, 255, 0.18); --dsw-alias-border-l2: rgba(255, 255, 255, 0.28); --dsw-alias-border-l3: rgba(255, 255, 255, 0.38); }'
			);
		}
		if (extrasCss && typeof extrasCss === 'string') {
			commonStatsAndCapsuleCss.push(extrasCss);
		}
		commonStatsAndCapsuleCss.push(
			'html[data-dtk-id="native"] ::selection { background: color-mix(in srgb, var(--atk-accent) 20%, transparent) !important; }',
			'html[data-dtk-id="native"] [data-composer-card]:not(' + dtkCssClass('cardWorkspaceTrigger') + ') { background-color: var(--dtk-composer-bg) !important; border: 1px solid var(--dtk-composer-border) !important; box-shadow: 0 0 0 2.5px var(--dtk-composer-bezel), 0 0 0 3.5px var(--dtk-composer-bezel-edge), inset 0 1px 0 var(--dtk-composer-highlight), 0 2px 10px rgba(0, 0, 0, 0.04) !important; transition: box-shadow 0.18s cubic-bezier(0.4, 0, 0.2, 1), border-color 0.18s ease, background-color 0.18s ease; }',
			'html[data-dtk-id="native"] [data-composer-card]:not(' + dtkCssClass('cardWorkspaceTrigger') + '):focus-within { border-color: color-mix(in srgb, var(--atk-accent) 58%, var(--dtk-composer-border)) !important; box-shadow: 0 0 0 2.5px color-mix(in srgb, var(--atk-accent) 12%, var(--dtk-composer-bezel)), 0 0 0 3.5px color-mix(in srgb, var(--atk-accent) 26%, transparent), inset 0 1px 0 var(--dtk-composer-highlight), 0 4px 14px color-mix(in srgb, var(--atk-accent) 12%, transparent) !important; }',
			'html[data-dtk-id="native"][data-dtk-composer-focused="1"] [data-composer-seat] .dtk-capsule-pill { border-color: color-mix(in srgb, var(--atk-accent) 58%, var(--dtk-composer-border)) !important; border-top-color: transparent !important; box-shadow: 0 1px 0 2.5px color-mix(in srgb, var(--atk-accent) 12%, var(--dtk-composer-bezel)), 0 2px 0 3.5px color-mix(in srgb, var(--atk-accent) 26%, transparent), 0 4px 14px color-mix(in srgb, var(--atk-accent) 10%, transparent) !important; }'
		);
		var nativeOut = commonStatsAndCapsuleCss.join('\n');
		dtkCssCacheSet(cacheKey, nativeOut);
		return nativeOut;
	}

	var themeSkinCss = [
		buildDtkPolarityVarsCss(theme, 'light', strong, depthNorm, iconMeta),
		buildDtkPolarityVarsCss(theme, 'dark', strong, depthNorm, iconMeta),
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
		/* 共享输入框边饰、侧栏图标与发送键规则已前置到 commonStatsAndCapsuleCss 以支持原生主题与自由混搭 */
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
		buildDtkForcedThemeCss(theme, 'light', tokens, strong, depthNorm),
		buildDtkForcedThemeCss(theme, 'dark', tokens, strong, depthNorm),
		/* 开关门控已前置到 commonStatsAndCapsuleCss */
	];

	var result = commonStatsAndCapsuleCss.concat(themeSkinCss);
	if (extrasCss && typeof extrasCss === 'string') {
		result.push(extrasCss);
	}
	var fullOut = result.join('\n');
	dtkCssCacheSet(cacheKey, fullOut);
	return fullOut;
}
