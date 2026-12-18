/*
 * dsh-theme-kit — 用量统计看板、热力图、趋势图、用量报告卡、SVG 图标与客户端装配入口（全主题联动）
 */

function downloadDiagLog(lastErr) {
	if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof fetch !== 'function') return;
	fetch('/theme-kit/diag', { headers: { accept: 'application/json' } })
		.then(function (r) { return r.ok ? r.json() : { error: 'HTTP ' + r.status }; })
		.catch(function (e) { return { error: String(e && e.message ? e.message : e) }; })
		.then(function (hostDiag) {
			var rootEl = document.documentElement;
			var clientDiag = {
				userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
				viewport: typeof window !== 'undefined' ? (window.innerWidth + 'x' + window.innerHeight) : '',
				rootFlags: {
					hideOfficialCtx: rootEl ? rootEl.getAttribute('data-dtk-hide-official-ctx') : null,
					streaming: rootEl ? rootEl.getAttribute('data-dtk-streaming') : null,
					themeId: rootEl ? rootEl.getAttribute('data-dtk-id') : null,
					mode: rootEl ? rootEl.getAttribute('data-dtk-mode') : null
				},
				lastClientError: lastErr || null
			};
			var lines = [
				'=== dsh-theme-kit Diagnostic Log ===',
				JSON.stringify({ host: hostDiag, client: clientDiag }, null, 2)
			];
			var blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
			var url = URL.createObjectURL(blob);
			var a = document.createElement('a');
			a.href = url;
			a.download = 'dsh-theme-kit-diag.log';
			document.body.appendChild(a);
			a.click();
			a.remove();
			setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
		});
}

function downloadCsv(daily182) {
	if (typeof document === 'undefined' || typeof Blob === 'undefined') return;
	var lines = ['Date,UncachedInput,CacheRead,CacheWrite,Output,Weighted,Total,Requests'];
	for (var i = 0; i < daily182.length; i++) {
		var d = daily182[i];
		if (d.requests === 0) continue;
		lines.push([d.date, d.uncachedInputTokens, d.cacheReadTokens, d.cacheWriteTokens, d.outputTokens, d.weightedTokens, d.totalTokens, d.requests].join(','));
	}
	var blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
	var url = URL.createObjectURL(blob);
	var a = document.createElement('a');
	a.href = url;
	a.download = 'dsh-token-analytics.csv';
	document.body.appendChild(a);
	a.click();
	a.remove();
	setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
}

var S = {
	root: { padding: '2px 0 28px', maxWidth: '940px' },
	headRow: { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '4px' },
	title: { margin: 0, fontSize: '18px', fontWeight: '700', color: 'var(--dsw-alias-label-primary)' },
	metaBadge: { fontSize: '11.5px', padding: '2px 10px', borderRadius: '999px', border: '1px solid var(--dsw-alias-border-l2)', background: 'var(--dsw-alias-bg-layer-2)', color: 'var(--dsw-alias-label-tertiary)', fontVariantNumeric: 'tabular-nums' },
	desc: { margin: '0 0 14px', fontSize: '12.5px', color: 'var(--dsw-alias-label-tertiary)' },
	ctrlRow: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', marginBottom: '12px' },
	segBox: { display: 'inline-flex', alignItems: 'center', gap: '2px', padding: '3px', borderRadius: '8px', border: '1px solid var(--dsw-alias-border-l2)', background: 'var(--dsw-alias-bg-layer-2)' },
	segItem: function (active) {
		return {
			font: 'inherit', cursor: 'pointer', border: active ? '1px solid var(--atk-accent-ring, rgba(21,87,176,0.42))' : '1px solid transparent',
			borderRadius: '6px', padding: '4px 10px', fontSize: '12px', fontWeight: active ? '600' : '400',
			background: active ? 'var(--dsw-alias-bg-overlay, #FFFFFF)' : 'transparent',
			color: active ? 'var(--atk-accent, #1557B0)' : 'var(--dsw-alias-label-secondary)'
		};
	},
	btn: { font: 'inherit', cursor: 'pointer', border: '1px solid var(--dsw-alias-border-l2, rgba(15, 23, 42, 0.14))', background: 'var(--dsw-alias-bg-overlay, #FFFFFF)', color: 'var(--dsw-alias-label-primary)', borderRadius: '8px', padding: '5px 10px', fontSize: '12px' },
	btnRed: { font: 'inherit', cursor: 'pointer', border: '1px solid var(--atk-accent, #1557B0)', background: 'var(--atk-accent, #1557B0)', color: '#FFFFFF', borderRadius: '8px', padding: '5px 10px', fontSize: '12px', fontWeight: '600' },
	filterBar: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--dsw-alias-border-l2)', background: 'var(--dsw-alias-bg-layer-2)', fontSize: '12px', color: 'var(--dsw-alias-label-tertiary)', marginBottom: '14px' },
	filterChip: { display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '2px 8px', borderRadius: '999px', background: 'var(--atk-accent-soft, rgba(21,87,176,0.12))', color: 'var(--atk-accent-link, var(--atk-accent, #1557B0))', fontWeight: '600', fontSize: '11.5px', cursor: 'pointer', border: 'none' },
	kpiGrid: { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px', marginBottom: '14px' },
	kpiCard: { position: 'relative', border: '1px solid var(--dsw-alias-border-l2)', borderRadius: '12px', padding: '13px 15px', background: 'var(--dsw-alias-card-fill)' },
	hoverTip: {
		position: 'absolute', zIndex: 90, pointerEvents: 'none',
		padding: '10px 13px', borderRadius: '10px',
		border: '1px solid var(--atk-accent-ring, rgba(21,87,176,0.28))',
		background: 'var(--dsw-alias-bg-overlay, #FFFFFF)',
		boxShadow: '0 10px 28px rgba(0,0,0,0.16)',
		color: 'var(--dsw-alias-label-primary)',
		fontSize: '12px', lineHeight: '1.5', minWidth: '210px', maxWidth: '300px',
		fontVariantNumeric: 'tabular-nums'
	},
	kpiLabel: { fontSize: '12px', color: 'var(--dsw-alias-label-tertiary)', marginBottom: '6px' },
	kpiVal: { fontSize: '24px', fontWeight: '700', lineHeight: '1.2', fontVariantNumeric: 'tabular-nums', color: 'var(--dsw-alias-label-primary)', marginBottom: '6px' },
	kpiSub: { fontSize: '11.5px', color: 'var(--dsw-alias-label-tertiary)', lineHeight: '1.45', fontVariantNumeric: 'tabular-nums' },
	cardBox: { border: '1px solid var(--dsw-alias-border-l2)', borderRadius: '12px', padding: '14px 16px', background: 'var(--dsw-alias-card-fill)', marginBottom: '14px' },
	cardHead: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px', marginBottom: '4px' },
	cardTitle: { margin: 0, fontSize: '14px', fontWeight: '700', color: 'var(--dsw-alias-label-primary)' },
	cardSub: { margin: '0 0 12px', fontSize: '11.5px', color: 'var(--dsw-alias-label-tertiary)' }
};

function StatsBarsSvg(props) {
	var size = props && props.size ? props.size : 14;
	return react.createElement('svg', { width: String(size), height: String(size), viewBox: '0 0 16 16', fill: 'none', stroke: 'var(--atk-accent, #EC4141)', strokeWidth: '1.6', strokeLinecap: 'round', strokeLinejoin: 'round', style: { display: 'block', flexShrink: 0 } },
		react.createElement('line', { x1: '3', y1: '13', x2: '3', y2: '8' }),
		react.createElement('line', { x1: '8', y1: '13', x2: '8', y2: '3' }),
		react.createElement('line', { x1: '13', y1: '13', x2: '13', y2: '6' })
	);
}

function LayersModelSvg() {
	return react.createElement('svg', { width: '15', height: '15', viewBox: '0 0 24 24', fill: 'none', stroke: 'var(--atk-accent, #EC4141)', strokeWidth: '2', strokeLinecap: 'round', strokeLinejoin: 'round', style: { display: 'block', flexShrink: 0 } },
		react.createElement('polygon', { points: '12 2 2 7 12 12 22 7 12 2' }),
		react.createElement('polyline', { points: '2 17 12 22 22 17' }),
		react.createElement('polyline', { points: '2 12 12 17 22 12' })
	);
}

function GearSvg() {
	return react.createElement('svg', { width: '14', height: '14', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: '2', strokeLinecap: 'round', strokeLinejoin: 'round', style: { display: 'block' } },
		react.createElement('circle', { cx: '12', cy: '12', r: '3' }),
		react.createElement('path', { d: 'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z' })
	);
}

function UpArrowSvg() {
	return react.createElement('svg', { width: '14', height: '14', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: '2', strokeLinecap: 'round', strokeLinejoin: 'round', style: { display: 'block' } },
		react.createElement('path', { d: 'M12 4L5.5 11.5H9.5V20H14.5V11.5H18.5L12 4Z' })
	);
}

function SpinnerCircleSvg() {
	return react.createElement('svg', {
		width: '14', height: '14', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
		strokeWidth: '2.2', strokeLinecap: 'round',
		className: 'dtk-vinyl-spin',
		style: { display: 'block', animationDuration: '0.85s' }
	},
		react.createElement('path', { d: 'M21 12a9 9 0 1 1-3.2-6.9' })
	);
}

function RefreshSvg(props) {
	var spinning = Boolean(props && props.spin);
	return react.createElement('svg', {
		width: '12', height: '12', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
		strokeWidth: '2.2', strokeLinecap: 'round', strokeLinejoin: 'round',
		className: spinning ? 'dtk-vinyl-spin' : '',
		style: { display: 'block', flexShrink: 0, animationDuration: '0.75s' }
	},
		react.createElement('path', { d: 'M21 12a9 9 0 1 1-2.64-6.36L21 8' }),
		react.createElement('polyline', { points: '21 3 21 8 16 8' })
	);
}

function SegmentedControl(props) {
	var items = (props && Array.isArray(props.items)) ? props.items : ((props && Array.isArray(props.options)) ? props.options : []);
	var value = props ? props.value : '';
	var onChange = props ? props.onChange : null;
	var isDisabled = Boolean(props && props.disabled);
	var boxRef = react.useRef ? react.useRef(null) : { current: null };
	var indState = react.useState({ left: 0, width: 0, ready: false, animated: false });
	var ind = indState[0];
	var setInd = indState[1];
	var itemsKey = items.map(function (p) { return String(p[0]) + ':' + String(p[1]); }).join('|');
	var useSegEffect = react.useLayoutEffect || react.useEffect;

	if (useSegEffect) {
		useSegEffect(function () {
			var box = boxRef && boxRef.current;
			if (!box || typeof box.querySelector !== 'function') return;
			var measure = function (allowAnim) {
				try {
					var activeBtn = box.querySelector('[data-seg-active="1"]');
					if (activeBtn && typeof activeBtn.offsetLeft === 'number' && activeBtn.offsetWidth > 0) {
						var nextL = activeBtn.offsetLeft;
						var nextW = activeBtn.offsetWidth;
						setInd(function (prev) {
							var nextAnim = Boolean(allowAnim && prev.ready);
							if (prev.ready && prev.left === nextL && prev.width === nextW && prev.animated === nextAnim) return prev;
							return { left: nextL, width: nextW, ready: true, animated: nextAnim };
						});
					}
				} catch (_) {}
			};
			measure(true);
			var t1 = setTimeout(function () { measure(true); }, 60);
			var ro = null;
			if (typeof ResizeObserver === 'function') {
				try {
					ro = new ResizeObserver(function () { measure(false); });
					ro.observe(box);
				} catch (_) { ro = null; }
			}
			var onResize = function () { measure(false); };
			if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
				window.addEventListener('resize', onResize);
			}
			return function () {
				clearTimeout(t1);
				if (ro && typeof ro.disconnect === 'function') ro.disconnect();
				if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') window.removeEventListener('resize', onResize);
			};
		}, [value, itemsKey]);
	}

	return react.createElement('div', {
		ref: boxRef,
		style: Object.assign({}, S.segBox, { position: 'relative', flexShrink: 0 })
	},
		ind.ready ? react.createElement('span', {
			'aria-hidden': 'true',
			style: {
				position: 'absolute',
				top: '3px',
				bottom: '3px',
				left: '0px',
				width: ind.width + 'px',
				transform: 'translate3d(' + ind.left + 'px, 0, 0)',
				borderRadius: '6px',
				boxSizing: 'border-box',
				border: '1px solid var(--atk-accent-ring, rgba(21,87,176,0.42))',
				background: 'var(--dsw-alias-bg-overlay, #FFFFFF)',
				boxShadow: '0 1px 3px rgba(0, 0, 0, 0.06)',
				pointerEvents: 'none',
				willChange: 'transform',
				transition: ind.animated ? 'transform 0.2s cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
				zIndex: 0
			}
		}) : null,
		items.map(function (p) {
			var active = value === p[0];
			var btnStyle = ind.ready
				? {
					position: 'relative', zIndex: 1, font: 'inherit', boxSizing: 'border-box',
					cursor: isDisabled ? 'not-allowed' : 'pointer', opacity: isDisabled ? 0.55 : 1, whiteSpace: 'nowrap',
					border: '1px solid transparent', borderRadius: '6px', padding: '4px 10px',
					fontSize: '12px', fontWeight: active ? '600' : '400', background: 'transparent',
					color: active ? 'var(--atk-accent-link, var(--atk-accent, #1557B0))' : 'var(--dsw-alias-label-secondary)'
				}
				: Object.assign({}, S.segItem(active), { boxSizing: 'border-box', whiteSpace: 'nowrap', cursor: isDisabled ? 'not-allowed' : 'pointer', opacity: isDisabled ? 0.55 : 1 });
			return react.createElement('button', {
				key: p[0],
				type: 'button',
				disabled: isDisabled,
				'aria-disabled': isDisabled ? 'true' : undefined,
				className: 'dtk-seg-btn',
				'data-seg-active': active ? '1' : '0',
				'aria-pressed': active,
				style: btnStyle,
				onClick: function () { if (typeof onChange === 'function') onChange(p[0]); }
			}, p[1]);
		})
	);
}

function SidebarRhythmIcon(props) {
	var size = (props && Number(props.size)) || 16;
	var active = Boolean(props && props.active);
	var getCurIconSlotId = function () {
		return (typeof dtkActiveIconThemeId === 'string' && dtkActiveIconThemeId) ? dtkActiveIconThemeId : dtkActiveThemeId;
	};
	var themeState = react.useState(getCurIconSlotId);
	var activeIconId = themeState[0];
	var setActiveIconId = themeState[1];
	react.useEffect(function () {
		var onTheme = function () { setActiveIconId(getCurIconSlotId()); };
		if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
			window.addEventListener('dtk-theme-changed', onTheme);
			return function () { window.removeEventListener('dtk-theme-changed', onTheme); };
		}
	}, []);
	var activeTheme = typeof getDtkThemeMetaById === 'function' ? getDtkThemeMetaById(activeIconId) : (typeof getDtkThemeById === 'function' ? getDtkThemeById(activeIconId) : null);
	var rawSvg = (activeTheme && activeTheme.iconSvg) ? activeTheme.iconSvg : DTK_STATS_ICON_SVG;
	var scopedRaw = typeof dtkScopeSvgIds === 'function' ? dtkScopeSvgIds(rawSvg, 'dtk_dash_' + size) : rawSvg;
	var sizedSvg = scopedRaw
		.replace(/\bwidth="[^"]*"/, 'width="' + size + '"')
		.replace(/\bheight="[^"]*"/, 'height="' + size + '"');
	return react.createElement('span', {
		className: active ? 'dtk-stats-icon-active' : '',
		style: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: size + 'px', height: size + 'px', flexShrink: 0 },
		dangerouslySetInnerHTML: { __html: sizedSvg }
	});
}

function computeListeningPersona(opts) {
	var t = (opts && typeof opts.t === 'function') ? opts.t : function (k) { return LOCALE_ZH[k] || k; };
	var peakHour = opts && typeof opts.peakHour === 'number' ? opts.peakHour : -1;
	var nightShare = opts && typeof opts.nightSharePct === 'number' ? opts.nightSharePct : 0;
	var hitRate = opts && typeof opts.hitRate === 'number' ? opts.hitRate : 0;
	var streak = opts && typeof opts.streak === 'number' ? opts.streak : 0;
	var calls = opts && typeof opts.calls === 'number' ? opts.calls : 0;
	if (nightShare >= 35 || (peakHour >= 0 && peakHour <= 4) || peakHour === 23) {
		return { title: t('personaNightTitle'), subtitle: t('personaNightSub') };
	}
	if (hitRate >= 85 && calls >= 20) {
		return { title: t('personaCacheTitle'), subtitle: t('personaCacheSub') };
	}
	if (streak >= 7) {
		return { title: t('personaStreakTitle'), subtitle: fmtTpl(t('personaStreakSub'), { n: streak }) };
	}
	if (calls >= 200) {
		return { title: t('personaDrummerTitle'), subtitle: t('personaDrummerSub') };
	}
	return { title: t('personaIndieTitle'), subtitle: t('personaIndieSub') };
}

function downloadRhythmReportCard(summary) {
	try {
		if (typeof document === 'undefined') return false;
		var t = (summary && typeof summary.t === 'function') ? summary.t : function (k) { return LOCALE_ZH[k] || k; };
		var persona = computeListeningPersona(summary);
		var topModel = (summary && summary.topModel) || '—';
		var weightedTxt = (summary && summary.weightedText) || '0';
		var hitRateTxt = (summary && summary.hitRate !== void 0 ? summary.hitRate : 0) + '%';
		var activeTxt = fmtTpl(t('rcActiveFmt'), {
			days: (summary && summary.activeDays) ? summary.activeDays : 0,
			streak: (summary && summary.streak) ? summary.streak : 0
		});
		var peakTxt = (summary && summary.peakHour >= 0) ? (String(summary.peakHour).padStart(2, '0') + ':00') : '—';
		var hourlyTokens = (summary && Array.isArray(summary.hourlyTokens) && summary.hourlyTokens.length === 24) ? summary.hourlyTokens : new Array(24).fill(0);
		var maxH = 1;
		for (var hi = 0; hi < 24; hi++) if (hourlyTokens[hi] > maxH) maxH = hourlyTokens[hi];
		var dateStamp = (summary && summary.todayKey) || new Date().toISOString().slice(0, 10);
		var versionStr = (summary && summary.version) || PLUGIN_VERSION;
		var rcSlotId = (typeof dtkActiveIconThemeId === 'string' && dtkActiveIconThemeId && dtkActiveIconThemeId !== 'none') ? dtkActiveIconThemeId : dtkActiveThemeId;
		var activeTh = typeof getDtkThemeMetaById === 'function' ? getDtkThemeMetaById(rcSlotId) : (typeof getDtkThemeById === 'function' ? getDtkThemeById(rcSlotId) : null);
		var rcAccent = (activeTh && activeTh.dark && activeTh.dark.accent) || (activeTh && activeTh.light && activeTh.light.accent) || '#5C7CFA';

		var canvas = typeof document.createElement === 'function' ? document.createElement('canvas') : null;
		var ctx2d = canvas && typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
		if (ctx2d) {
			var W = 760, H = 1040;
			canvas.width = W;
			canvas.height = H;
			var bg = ctx2d.createLinearGradient(0, 0, W, H);
			bg.addColorStop(0, '#1B1114');
			bg.addColorStop(0.55, '#15151B');
			bg.addColorStop(1, '#260E12');
			ctx2d.fillStyle = bg;
			ctx2d.fillRect(0, 0, W, H);

			// 顶部统计柱装饰
			for (var rb = 0; rb < 4; rb += 1) {
				ctx2d.fillStyle = rb === 3 ? rcAccent : 'rgba(255,255,255,0.14)';
				var rh = 42 + rb * 24;
				ctx2d.fillRect(W - 208 + rb * 36, 245 - rh, 24, rh);
			}

			// 头部标题与人格标签
			ctx2d.fillStyle = rcAccent;
			ctx2d.font = '700 20px system-ui, -apple-system, sans-serif';
			ctx2d.fillText(t('rcHeader'), 56, 86);
			ctx2d.fillStyle = '#FFFFFF';
			ctx2d.font = '800 44px system-ui, -apple-system, sans-serif';
			ctx2d.fillText(persona.title, 56, 150);
			ctx2d.fillStyle = 'rgba(255,255,255,0.72)';
			ctx2d.font = '400 20px system-ui, -apple-system, sans-serif';
			ctx2d.fillText(persona.subtitle, 56, 194);

			// 常用模型卡片
			ctx2d.fillStyle = 'rgba(255,255,255,0.06)';
			ctx2d.fillRect(56, 250, W - 112, 112);
			ctx2d.fillStyle = rcAccent;
			ctx2d.fillRect(56, 250, 6, 112);
			ctx2d.fillStyle = 'rgba(255,255,255,0.6)';
			ctx2d.font = '500 17px system-ui, -apple-system, sans-serif';
			ctx2d.fillText(t('rcTopTrack'), 84, 290);
			ctx2d.fillStyle = '#FFFFFF';
			ctx2d.font = '700 30px system-ui, -apple-system, sans-serif';
			ctx2d.fillText(String(topModel).slice(0, 32), 84, 336);

			// 4 宫格核心指标
			var cards = [
				[t('rcCardWeighted'), weightedTxt],
				[t('rcCardHitRate'), hitRateTxt],
				[t('rcCardActive'), activeTxt],
				[t('rcCardPeak'), peakTxt]
			];
			for (var ci = 0; ci < cards.length; ci++) {
				var col = ci % 2, rowIdx = Math.floor(ci / 2);
				var bx = 56 + col * 334, by = 396 + rowIdx * 138;
				ctx2d.fillStyle = 'rgba(255,255,255,0.055)';
				ctx2d.fillRect(bx, by, 314, 118);
				ctx2d.fillStyle = 'rgba(255,255,255,0.58)';
				ctx2d.font = '500 16px system-ui, -apple-system, sans-serif';
				ctx2d.fillText(cards[ci][0], bx + 22, by + 40);
				ctx2d.fillStyle = ci === 0 ? '#FF6B6B' : '#FFFFFF';
				ctx2d.font = '700 28px system-ui, -apple-system, sans-serif';
				ctx2d.fillText(cards[ci][1], bx + 22, by + 88);
			}

			// 24 小时分布柱状图
			ctx2d.fillStyle = 'rgba(255,255,255,0.65)';
			ctx2d.font = '600 17px system-ui, -apple-system, sans-serif';
			ctx2d.fillText(t('rcHourlyTitle'), 56, 715);
			var chartX = 56, chartY = 740, chartW = W - 112, chartH = 165;
			var step = chartW / 24;
			for (var h = 0; h < 24; h++) {
				var ratio = hourlyTokens[h] / maxH;
				var bh = Math.max(6, Math.round(ratio * chartH));
				ctx2d.fillStyle = h === (summary && summary.peakHour) ? rcAccent : ((h >= 22 || h <= 4) ? 'rgba(255,255,255,0.48)' : 'rgba(255,255,255,0.28)');
				ctx2d.fillRect(chartX + h * step + 4, chartY + chartH - bh, Math.max(8, step - 8), bh);
				if (h % 6 === 0 || h === 23) {
					ctx2d.fillStyle = 'rgba(255,255,255,0.45)';
					ctx2d.font = '400 13px monospace';
					ctx2d.fillText(String(h).padStart(2, '0'), chartX + h * step + 4, chartY + chartH + 22);
				}
			}

			// 底部落款
			ctx2d.fillStyle = 'rgba(255,255,255,0.42)';
			ctx2d.font = '400 15px system-ui, -apple-system, sans-serif';
			ctx2d.fillText('DeepSeek Harness · dsh-theme-kit v' + versionStr + ' · ' + dateStamp, 56, H - 44);

			var url = canvas.toDataURL('image/png');
			var a = document.createElement('a');
			a.href = url;
			a.download = 'dtk-usage-report-' + dateStamp + '.png';
			a.click();
			return true;
		}
		return false;
	} catch (_) {
		return false;
	}
}

function HeatmapGrid(props) {
	var t = (props && typeof props.t === 'function') ? props.t : function (k) { return LOCALE_ZH[k] || k; };
	var days = props.days || [];
	var metric = props.metric;
	var selectedDate = props.selectedDate;
	var onSelectDate = props.onSelectDate;
	var hoverState = react.useState(null);
	var hovered = hoverState[0];
	var setHovered = hoverState[1];
	var activeLvState = react.useState(0);
	var activeLv = activeLvState[0];
	var setActiveLv = activeLvState[1];
	react.useEffect(function () { setActiveLv(0); }, [metric, props && props.winId]);
	var scrollRef = typeof react.useRef === 'function' ? react.useRef(null) : { current: null };

	var palette = [
		'var(--dsw-alias-bg-layer-3, #EFEFF2)',
		'var(--dtk-hm-1, #FDE0E0)',
		'var(--dtk-hm-2, #F9B4B4)',
		'var(--dtk-hm-3, #F27D7D)',
		'var(--dtk-hm-4, #EC4141)',
		'var(--dtk-hm-5, #C4202B)',
		'var(--dtk-hm-6, #8F1226)',
		'var(--dtk-hm-7, #5C091B)'
	];

	var tierDefs = {
		total: { cuts: [5e7, 1e8, 2.5e8, 5e8, 1e9, 2e9], labels: ['50M-', '50M+', '100M+', '250M+', '500M+', '1B+', '2B+'] },
		weighted: { cuts: [1e7, 2.5e7, 5e7, 1e8, 5e8, 1e9], labels: ['10M-', '10M+', '25M+', '50M+', '100M+', '500M+', '1B+'] },
		net: { cuts: [2e6, 5e6, 1.5e7, 4e7, 1e8, 2.5e8], labels: ['2M-', '2M+', '5M+', '15M+', '40M+', '100M+', '250M+'] },
		calls: { cuts: [50, 150, 400, 1000, 3000, 8000], labels: ['50-', '50+', '150+', '400+', '1k+', '3k+', '8k+'] }
	};
	var curTier = tierDefs[metric] || tierDefs.total;

	function getLevel(v) {
		if (!v || v <= 0) return 0;
		var cuts = curTier.cuts;
		for (var ci = 0; ci < cuts.length; ci++) {
			if (v < cuts[ci]) return ci + 1;
		}
		return 7;
	}

	function levelColor(v) {
		return palette[getLevel(v)] || palette[0];
	}

	var weeks = [];
	var col = [];
	if (days.length > 0) {
		var firstDow = (new Date(days[0].ts).getDay() + 6) % 7;
		for (var pad = 0; pad < firstDow; pad++) col.push(null);
	}
	for (var j = 0; j < days.length; j++) {
		col.push(days[j]);
		if (col.length === 7) {
			weeks.push(col);
			col = [];
		}
	}
	if (col.length > 0) {
		while (col.length < 7) col.push(null);
		weeks.push(col);
	}

	var canScroll = weeks.length > 14;
	// 使用 useLayoutEffect 在首帧绘制前同步滚到最右侧，彻底消除切「全部」时的横向闪跳
	var useIsoLayoutEffect = typeof react.useLayoutEffect === 'function' ? react.useLayoutEffect : react.useEffect;
	useIsoLayoutEffect(function () {
		try {
			var el = scrollRef.current;
			if (el && typeof el.scrollWidth === 'number') {
				el.scrollLeft = el.scrollWidth;
			}
		} catch (_) {}
	}, [days.length, props.winId]);

	var monthArr = String(t('monthNames') || '').split(',');
	var monthLabels = [];
	var lastMonth = -1;
	for (var w = 0; w < weeks.length; w++) {
		var firstDay = weeks[w].find(function (x) { return x !== null; });
		if (!firstDay) continue;
		var m = new Date(firstDay.ts).getMonth() + 1;
		if (m !== lastMonth) {
			lastMonth = m;
			monthLabels.push({ col: w, label: monthArr[m - 1] || String(m) });
		}
	}

	// 固定统一格子尺寸与间距（13px + 5px 呼吸感），切换任何时间窗卡片高度恒定不抖动
	var cell = 13, gap = 5, step = cell + gap, padL = 4, padT = 18;
	var svgW = padL + weeks.length * step + 4;
	var svgH = padT + 7 * step + 4;

	var rects = [];
	var highlightOverlays = [];
	var hoveredRectEl = null;
	var activeLvCount = 0;
	var tierCounts = [0, 0, 0, 0, 0, 0, 0, 0];
	for (var wc = 0; wc < weeks.length; wc++) {
		for (var r = 0; r < 7; r++) {
			var item = weeks[wc][r];
			if (!item) continue;
			var lv = getLevel(item.val);
			if (item.inWindow && lv > 0) tierCounts[lv] += 1;
			var isSel = selectedDate === item.date;
			var isHov = Boolean(hovered && hovered.date === item.date);
			var isLvMatch = activeLv > 0 && lv === activeLv && item.inWindow;
			if (isLvMatch) activeLvCount += 1;
			var cellOpacity = activeLv > 0 ? (isLvMatch ? 1 : 0.16) : (item.inWindow ? 1 : 0.30);
			var rx0 = padL + wc * step;
			var ry0 = padT + r * step;
			rects.push(react.createElement('rect', {
				key: item.date,
				x: rx0,
				y: ry0,
				width: cell,
				height: cell,
				rx: 3,
				fill: palette[lv] || palette[0],
				stroke: isSel ? 'var(--atk-accent-deep, #C20C0C)' : 'transparent',
				strokeWidth: isSel ? 2 : 0,
				opacity: cellOpacity,
				style: { cursor: 'pointer', transition: 'opacity 0.16s ease' },
				onMouseEnter: (function (it) { return function () { setHovered(it); }; })(item),
				onMouseLeave: function () { setHovered(null); },
				onClick: (function (dStr) { return function () { onSelectDate(selectedDate === dStr ? '' : dStr); }; })(item.date)
			}));
			if (isLvMatch && !isHov) {
				highlightOverlays.push(react.createElement('rect', {
					key: 'hl-' + item.date,
					x: rx0 - 1,
					y: ry0 - 1,
					width: cell + 2,
					height: cell + 2,
					rx: 3.5,
					fill: 'none',
					stroke: 'var(--dsw-alias-label-primary, #1F1F26)',
					strokeWidth: 1.5,
					style: { pointerEvents: 'none' }
				}));
			}
			if (isHov) {
				hoveredRectEl = react.createElement('rect', {
					key: 'hov-' + item.date,
					x: rx0 - 2,
					y: ry0 - 2,
					width: cell + 4,
					height: cell + 4,
					rx: 4,
					fill: levelColor(item.val),
					stroke: 'var(--dsw-alias-label-primary, #1F1F26)',
					strokeWidth: 1.6,
					opacity: 1,
					style: { pointerEvents: 'none' }
				});
			}
		}
	}
	for (var hi = 0; hi < highlightOverlays.length; hi++) rects.push(highlightOverlays[hi]);
	if (hoveredRectEl) rects.push(hoveredRectEl);

	var maxTierCnt = 1;
	for (var ti = 1; ti <= 7; ti++) { if (tierCounts[ti] > maxTierCnt) maxTierCnt = tierCounts[ti]; }
	var scrollByStep = function (dir) {
		try {
			var el = scrollRef.current;
			if (el && typeof el.scrollBy === 'function') el.scrollBy({ left: dir * step * 5, behavior: 'smooth' });
			else if (el) el.scrollLeft = Math.max(0, (el.scrollLeft || 0) + dir * step * 5);
		} catch (_) {}
	};
	var peakObj = props.peakDay || { date: '—', val: 0 };
	var activeDaysNum = typeof props.activeDaysCount === 'number' ? props.activeDaysCount : 0;
	var metricTagKey = metric === 'total' ? 'mTotal' : metric === 'net' ? 'mNet' : metric === 'calls' ? 'mCalls' : 'mWeighted';

	return react.createElement('div', { style: { position: 'relative' } },
		hovered ? react.createElement('div', {
			className: 'dtk-hover-tip', style: Object.assign({}, S.hoverTip, { right: '0px', top: '-6px', transform: 'translateY(-100%)' })
		},
			react.createElement('div', { style: { fontWeight: '700', marginBottom: '4px', display: 'flex', justifyContent: 'space-between', gap: '12px' } },
				react.createElement('span', null, hovered.date),
				react.createElement('span', { style: { color: 'var(--atk-accent, #EC4141)' } }, fmtMetric(hovered.val, metric))
			),
			react.createElement('div', { style: { fontSize: '11.5px', color: 'var(--dtk-gold, #C67D1A)', fontWeight: '600', marginBottom: '2px' } },
				fmtTpl(t('hoverBreakdownSub'), { unc: fmtTok(hovered.uncachedInputTokens), cr: fmtTok(hovered.cacheReadTokens), out: fmtTok(hovered.outputTokens) })
			),
			react.createElement('div', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-tertiary)' } },
				fmtTpl(t('modelPlays'), { n: fmtInt(hovered.requests) })
			)
		) : null,
		react.createElement('div', { style: { display: 'grid', gridTemplateColumns: 'minmax(296px, 316px) minmax(0, 1fr)', gap: '16px', alignItems: 'stretch' } },
			// 左侧：固定 3 个月（14 列）视口，顶部工具行与底部滚动槽恒定占位，切 90日/全部 零上下抖动
			react.createElement('div', {
				style: {
					background: 'var(--dsw-alias-bg-base, #F7F4F5)',
					border: '1px solid var(--dsw-alias-border-l1, #E5DDE0)',
					borderRadius: '11px', padding: '10px 12px',
					display: 'flex', flexDirection: 'column', justifyContent: 'flex-start',
					minHeight: '196px', minWidth: 0
				}
			},
				react.createElement('div', {
					style: { height: '22px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', marginBottom: '4px', fontSize: '11px', color: 'var(--dsw-alias-label-tertiary)', whiteSpace: 'nowrap' }
				},
					react.createElement('span', null),
					react.createElement('span', { style: { display: 'inline-flex', gap: '4px', flexShrink: 0, visibility: canScroll ? 'visible' : 'hidden' } },
						react.createElement('button', { type: 'button', onClick: function () { scrollByStep(-1); }, style: { padding: '0 6px', height: '20px', borderRadius: '5px', border: '1px solid var(--dsw-alias-border-l2)', background: 'var(--dsw-alias-card-fill)', color: 'var(--dsw-alias-label-secondary)', cursor: 'pointer', fontSize: '10px' } }, '◀'),
						react.createElement('button', { type: 'button', onClick: function () { scrollByStep(1); }, style: { padding: '0 6px', height: '20px', borderRadius: '5px', border: '1px solid var(--dsw-alias-border-l2)', background: 'var(--dsw-alias-card-fill)', color: 'var(--dsw-alias-label-secondary)', cursor: 'pointer', fontSize: '10px' } }, '▶')
					)
				),
				react.createElement('div', { style: { display: 'flex', alignItems: 'flex-start', gap: '6px', minWidth: 0 } },
					// 固定星期刻度，横向滚动时不偏移
					react.createElement('div', { style: { display: 'grid', gridTemplateRows: 'repeat(7, ' + cell + 'px)', rowGap: gap + 'px', paddingTop: padT + 'px', fontSize: '10px', lineHeight: cell + 'px', color: 'var(--dsw-alias-label-tertiary)', flexShrink: 0, width: '16px', textAlign: 'right' } },
						react.createElement('span', null, t('wdMon')),
						react.createElement('span', null, ''),
						react.createElement('span', null, t('wdWed')),
						react.createElement('span', null, ''),
						react.createElement('span', null, t('wdFri')),
						react.createElement('span', null, ''),
						react.createElement('span', null, t('wdSun'))
					),
					react.createElement('div', { ref: scrollRef, style: { overflowX: canScroll ? 'auto' : 'hidden', flex: 1, minWidth: 0, paddingBottom: '8px', scrollbarGutter: 'stable' } },
						react.createElement('svg', { width: svgW, height: svgH, viewBox: '0 0 ' + svgW + ' ' + svgH, style: { display: 'block', flexShrink: 0, overflow: 'visible' } },
							monthLabels.map(function (ml) {
								return react.createElement('text', { key: ml.col, x: padL + ml.col * step, y: 12, fontSize: '10.5', fill: 'var(--dsw-alias-label-tertiary)' }, ml.label);
							}),
							rects
						)
					)
				)
			),
			// 右侧：紧凑信息区（3 项摘要 + 7 档强度分布，点击档位直接高亮左侧对应日期）
			react.createElement('div', {
				style: {
					background: 'var(--dsw-alias-bg-base, #F7F4F5)',
					border: '1px solid var(--dsw-alias-border-l1, #E5DDE0)',
					borderRadius: '11px', padding: '12px 14px',
					display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '10px',
					minHeight: '196px', minWidth: 0
				}
			},
				react.createElement('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '8px', paddingBottom: '8px', borderBottom: '1px dashed var(--dsw-alias-border-l2, #D8CFD3)' } },
					react.createElement('div', null,
						react.createElement('div', { style: { fontSize: '10.5px', color: 'var(--dsw-alias-label-tertiary)' } }, t('hmStatActive')),
						react.createElement('div', { style: { fontSize: '14px', fontWeight: '700', color: 'var(--dsw-alias-label-primary)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' } }, fmtTpl(t('kpiDaysVal'), { n: activeDaysNum }))
					),
					react.createElement('div', null,
						react.createElement('div', { style: { fontSize: '10.5px', color: 'var(--dsw-alias-label-tertiary)' } }, t('hmStatPeak')),
						react.createElement('div', { style: { fontSize: '14px', fontWeight: '700', color: 'var(--atk-accent, #EC4141)', marginTop: '2px', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } }, peakObj.val > 0 ? (peakObj.date + ' · ' + fmtMetric(peakObj.val, metric)) : '—')
					),
					react.createElement('div', null,
						react.createElement('div', { style: { fontSize: '10.5px', color: 'var(--dsw-alias-label-tertiary)' } }, t('hmStatAvg')),
						react.createElement('div', { style: { fontSize: '14px', fontWeight: '700', color: 'var(--dtk-gold, #B87014)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' } }, fmtMetric(props.avgPerActiveDay, metric))
					)
				),
				react.createElement('div', null,
					react.createElement('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11px', color: 'var(--dsw-alias-label-tertiary)', marginBottom: '6px' } },
						react.createElement('span', null, t('hmTierTitle')),
						react.createElement('span', { style: { color: 'var(--atk-accent, #EC4141)', fontWeight: '600' } }, t(metricTagKey))
					),
					react.createElement('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '4px 12px' } },
						[7, 6, 5, 4, 3, 2, 1].map(function (lvIdx) {
							var cnt = tierCounts[lvIdx] || 0;
							var pct = cnt > 0 ? Math.max(8, Math.round((cnt / maxTierCnt) * 100)) : 0;
							var isPicked = activeLv === lvIdx;
							var lb = curTier.labels[lvIdx - 1] || '';
							return react.createElement('button', {
								key: lvIdx,
								type: 'button',
								onClick: function () { setActiveLv(isPicked ? 0 : lvIdx); },
								style: {
									display: 'grid', gridTemplateColumns: '10px 44px 1fr 28px', alignItems: 'center', gap: '6px',
									padding: '2px 5px', borderRadius: '6px', cursor: 'pointer', textAlign: 'left',
									border: isPicked ? '1px solid var(--atk-accent-ring, rgba(236,65,65,0.38))' : '1px solid transparent',
									background: isPicked ? 'var(--atk-accent-soft, rgba(236,65,65,0.10))' : 'transparent',
									transition: 'background 0.14s ease, border-color 0.14s ease'
								}
							},
								react.createElement('span', { style: { display: 'inline-block', width: '10px', height: '10px', borderRadius: '2.5px', background: palette[lvIdx] } }),
								react.createElement('span', { style: { fontSize: '10.5px', fontWeight: '600', color: 'var(--dsw-alias-label-secondary)', fontVariantNumeric: 'tabular-nums' } }, lb),
								react.createElement('span', { style: { display: 'block', height: '6px', borderRadius: '99px', background: 'var(--dsw-alias-bg-layer-3, #EAE3E6)', overflow: 'hidden' } },
									cnt > 0 ? react.createElement('span', { style: { display: 'block', height: '100%', width: pct + '%', borderRadius: '99px', background: palette[lvIdx] } }) : null
								),
								react.createElement('span', { style: { fontSize: '10.5px', color: 'var(--dsw-alias-label-tertiary)', textAlign: 'right', fontVariantNumeric: 'tabular-nums' } }, fmtTpl(t('kpiDaysVal'), { n: cnt }))
							);
						})
					)
				)
			)
		),
		react.createElement('div', { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginTop: '10px', fontSize: '11.5px', color: 'var(--dsw-alias-label-tertiary)' } },
			react.createElement('span', null,
				hovered
					? fmtTpl(t('hmHover'), { date: hovered.date, val: fmtMetric(hovered.val, metric), req: hovered.requests })
					: fmtTpl(t('hmSummary'), { streak: props.streakDays, avg: fmtMetric(props.avgPerActiveDay, metric) })
			),
			react.createElement('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' } },
				activeLv > 0 ? react.createElement('button', {
					type: 'button',
					onClick: function () { setActiveLv(0); },
					style: { padding: '1px 7px', borderRadius: '999px', border: '1px solid var(--atk-accent-ring, rgba(236,65,65,0.38))', background: 'var(--atk-accent-soft, rgba(236,65,65,0.10))', color: 'var(--atk-accent, #EC4141)', fontSize: '11px', fontWeight: '600', cursor: 'pointer', marginRight: '2px' }
				}, curTier.labels[activeLv - 1] + ' · ' + fmtTpl(t('kpiDaysVal'), { n: activeLvCount }) + ' ×') : null,
				t('hmLess'),
				palette.slice(1).map(function (c, i) {
					var lvIdx = i + 1;
					var isPicked = activeLv === lvIdx;
					var lb = curTier.labels[i] || '';
					return react.createElement('button', {
						key: lvIdx,
						type: 'button',
						title: lb,
						'aria-label': lb,
						onClick: function () { setActiveLv(isPicked ? 0 : lvIdx); },
						style: {
							display: 'inline-block', width: isPicked ? '13px' : '11px', height: isPicked ? '13px' : '11px',
							padding: 0, borderRadius: '2.5px', background: c, cursor: 'pointer',
							border: isPicked ? '1.8px solid var(--dsw-alias-label-primary, #1F1F26)' : '1px solid rgba(0,0,0,0.08)',
							boxShadow: isPicked ? '0 0 0 2px var(--atk-accent-soft, rgba(236,65,65,0.28))' : 'none',
							transition: 'transform 0.14s ease, box-shadow 0.14s ease',
							transform: isPicked ? 'scale(1.12)' : 'none'
						}
					});
				}),
				t('hmMore')
			)
		)
	);
}

function Trend15Chart(props) {
	var t = (props && typeof props.t === 'function') ? props.t : function (k) { return LOCALE_ZH[k] || k; };
	var daily = Array.isArray(props.days) ? props.days : [];
	var hoverState = react.useState(-1);
	var hoverIdx = hoverState[0];
	var setHoverIdx = hoverState[1];
	var scrollRef = typeof react.useRef === 'function' ? react.useRef(null) : { current: null };

	// 红金双模式图表色（全部通过 dual() 令牌自动适配浅/暗模式，均达 WCAG 3:1+）
	var COL_CACHE = 'var(--dtk-chart-cache, #E03A3A)';
	var COL_CACHE_HOV = 'var(--atk-accent, #EC4141)';
	var COL_UNC = 'var(--dtk-chart-uncached, #8B1A2B)';
	var COL_OUT = 'var(--dtk-chart-output, #B56A10)';

	var canScroll = daily.length > 15;
	var useIsoLayoutEffect = typeof react.useLayoutEffect === 'function' ? react.useLayoutEffect : react.useEffect;
	useIsoLayoutEffect(function () {
		try {
			var el = scrollRef.current;
			if (el && typeof el.scrollWidth === 'number') {
				el.scrollLeft = el.scrollWidth;
			}
		} catch (_) {}
	}, [daily.length, props.winId]);

	var maxV = 1;
	for (var i = 0; i < daily.length; i++) {
		if (daily[i].totalTokens > maxV) maxV = daily[i].totalTokens;
	}
	var H = 148, padT = 12, padB = 24, plotH = H - padT - padB;
	var barStep = 44;
	var barW = 20;
	var svgW = Math.max(644, daily.length * barStep + 16);
	var hovItem = (hoverIdx >= 0 && daily[hoverIdx]) ? daily[hoverIdx] : null;
	var hovIn = hovItem ? (hovItem.uncachedInputTokens + hovItem.cacheReadTokens) : 0;
	var hovHit = hovIn > 0 ? ((hovItem.cacheReadTokens / hovIn) * 100).toFixed(2) : '0.00';

	var scrollWave = function (dir) {
		try {
			var el = scrollRef.current;
			var delta = dir * barStep * 15;
			if (el && typeof el.scrollBy === 'function') el.scrollBy({ left: delta, behavior: 'smooth' });
			else if (el) el.scrollLeft = Math.max(0, (el.scrollLeft || 0) + delta);
		} catch (_) {}
	};

	var mkLegendItem = function (color, label) {
		return react.createElement('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '5px' } },
			react.createElement('span', { style: { display: 'inline-block', width: '9px', height: '9px', borderRadius: '2px', background: color } }),
			react.createElement('span', null, label)
		);
	};

	return react.createElement('div', { style: { position: 'relative', minHeight: '216px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' } },
		react.createElement('div', { style: { display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px', fontSize: '11.5px', color: 'var(--dsw-alias-label-tertiary)', marginBottom: '6px' } },
			react.createElement('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' } },
				mkLegendItem(COL_CACHE_HOV, t('legendCache')),
				mkLegendItem(COL_UNC, t('legendUncached')),
				mkLegendItem(COL_OUT, t('legendOutput'))
			),
			react.createElement('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '8px', fontVariantNumeric: 'tabular-nums' } },
				react.createElement('span', null, hovItem ? (hovItem.date + ' · ' + fmtTok(hovItem.totalTokens)) : ('Peak: ' + fmtTok(maxV))),
				canScroll ? react.createElement('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '4px' } },
					react.createElement('span', { style: { fontSize: '11px', opacity: 0.85 } }, t('waveScrollHint')),
					react.createElement('button', { type: 'button', onClick: function () { scrollWave(-1); }, style: { padding: '0 6px', height: '20px', borderRadius: '5px', border: '1px solid var(--dsw-alias-border-l2)', background: 'var(--dsw-alias-card-fill)', color: 'var(--dsw-alias-label-secondary)', cursor: 'pointer', fontSize: '10px' } }, '◀'),
					react.createElement('button', { type: 'button', onClick: function () { scrollWave(1); }, style: { padding: '0 6px', height: '20px', borderRadius: '5px', border: '1px solid var(--dsw-alias-border-l2)', background: 'var(--dsw-alias-card-fill)', color: 'var(--dsw-alias-label-secondary)', cursor: 'pointer', fontSize: '10px' } }, '▶')
				) : null
			)
		),
		hovItem ? react.createElement('div', {
			className: 'dtk-hover-tip', style: Object.assign({}, S.hoverTip, hoverIdx >= Math.max(0, daily.length - 4) ? { left: '46px', top: '28px' } : { right: '10px', top: '28px' })
		},
			react.createElement('div', { style: { fontWeight: '700', marginBottom: '4px', display: 'flex', justifyContent: 'space-between', gap: '12px' } },
				react.createElement('span', null, hovItem.date),
				react.createElement('span', { style: { color: 'var(--atk-accent, #EC4141)' } }, fmtTok(hovItem.totalTokens) + ' tok')
			),
			react.createElement('div', { style: { fontSize: '11.5px', color: 'var(--atk-accent, #EC4141)', fontWeight: '600', marginBottom: '2px' } },
				fmtTpl(t('hoverBreakdownSub'), { unc: fmtTok(hovItem.uncachedInputTokens), cr: fmtTok(hovItem.cacheReadTokens), out: fmtTok(hovItem.outputTokens) })
			),
			react.createElement('div', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-tertiary)' } },
				fmtTpl(t('modelPlays'), { n: fmtInt(hovItem.requests) }) + ' · ' + t('kpiHitRate') + ' ' + hovHit + '%'
			)
		) : null,
		react.createElement('div', { style: { display: 'flex', alignItems: 'flex-start', gap: '4px', minWidth: 0 } },
			// 左侧固定 Y 轴刻度，横向滚动图表时纵坐标保持对齐
			react.createElement('div', { style: { width: '38px', height: H + 'px', flexShrink: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', paddingTop: (padT - 4) + 'px', paddingBottom: (padB - 4) + 'px', boxSizing: 'border-box', textAlign: 'right', fontSize: '10px', color: 'var(--dsw-alias-label-tertiary)', fontVariantNumeric: 'tabular-nums' } },
				react.createElement('span', null, fmtTok(maxV)),
				react.createElement('span', null, '0')
			),
			react.createElement('div', { ref: scrollRef, style: { overflowX: canScroll ? 'auto' : 'hidden', flex: 1, minWidth: 0, paddingBottom: canScroll ? '4px' : '0' } },
				react.createElement('svg', { width: canScroll ? svgW : '100%', height: H, viewBox: '0 0 ' + svgW + ' ' + H, preserveAspectRatio: 'xMinYMid meet', style: { display: 'block', minWidth: canScroll ? (svgW + 'px') : '100%', overflow: 'visible' } },
					react.createElement('line', { x1: 4, y1: padT, x2: svgW - 4, y2: padT, stroke: 'var(--dsw-alias-border-l1)', strokeDasharray: '3 3' }),
					react.createElement('line', { x1: 4, y1: padT + plotH, x2: svgW - 4, y2: padT + plotH, stroke: 'var(--dsw-alias-border-l2)' }),
					daily.map(function (d, idx) {
						var isHov = idx === hoverIdx;
						var isSel = props.selectedDate === d.date;
						var curW = isHov ? (barW + 6) : barW;
						var hitX = 8 + idx * barStep;
						var x = hitX + (barStep - curW) / 2;
						var hOut = (d.outputTokens / maxV) * plotH;
						var hCache = (d.cacheReadTokens / maxV) * plotH;
						var hUnc = (d.uncachedInputTokens / maxV) * plotH;
						var yOut = padT + plotH - hOut;
						var yCache = yOut - hCache;
						var yUnc = yCache - hUnc;
						var dimOthers = (hoverIdx >= 0 && !isHov) || (d.inWindow === false && !isHov && !isSel);
						return react.createElement('g', {
							key: d.date,
							onMouseEnter: function () { setHoverIdx(idx); },
							onMouseLeave: function () { setHoverIdx(-1); },
							onClick: function () { props.onSelectDate(isSel ? '' : d.date); },
							style: { cursor: 'pointer', opacity: dimOthers ? 0.45 : 1, transition: 'opacity 0.14s ease' }
						},
							react.createElement('rect', { x: hitX, y: padT, width: barStep, height: plotH + padB, fill: 'transparent' }),
							hOut > 0 ? react.createElement('rect', { x: x, y: yOut, width: curW, height: Math.max(1.5, hOut), fill: COL_OUT, rx: 2, style: { transition: 'fill 0.14s ease, opacity 0.14s ease' } }) : null,
							hCache > 0 ? react.createElement('rect', { x: x, y: yCache, width: curW, height: Math.max(1.5, hCache), fill: (isHov || isSel) ? COL_CACHE_HOV : COL_CACHE, rx: 2, style: { transition: 'fill 0.14s ease, opacity 0.14s ease' } }) : null,
							hUnc > 0 ? react.createElement('rect', { x: x, y: yUnc, width: curW, height: Math.max(1.5, hUnc), fill: COL_UNC, rx: 2, style: { transition: 'fill 0.14s ease, opacity 0.14s ease' } }) : null,
							react.createElement('text', { x: hitX + barStep / 2, y: H - 6, textAnchor: 'middle', fontSize: '10.5', fontWeight: (isHov || isSel) ? '700' : '400', fill: (isHov || isSel) ? 'var(--atk-accent, #EC4141)' : 'var(--dsw-alias-label-tertiary)' }, d.date.slice(5))
						);
					})
				)
			)
		)
	);
}


function DtkDatePicker(props) {
	var t = (props && typeof props.t === 'function') ? props.t : function (k) { return LOCALE_ZH[k] || k; };
	var value = props.value || '';
	var minDate = props.min || '';
	var maxDate = props.max || '';
	var rangeStart = props.rangeStart || '';
	var rangeEnd = props.rangeEnd || '';
	var disabled = Boolean(props.disabled);
	var openState = react.useState(false);
	var open = openState[0];
	var setOpen = openState[1];
	var wrapRef = typeof react.useRef === 'function' ? react.useRef(null) : { current: null };

	var parseYmd = function (s) {
		var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
		if (!m) return null;
		return { y: Number(m[1]), m: Number(m[2]) - 1, d: Number(m[3]) };
	};
	var fmtYmd = function (y, m, d) {
		return String(y) + '-' + String(m + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
	};
	var anchor = parseYmd(value) || parseYmd(maxDate) || parseYmd(minDate) || { y: new Date().getFullYear(), m: new Date().getMonth(), d: new Date().getDate() };
	var viewState = react.useState(function () { return { y: anchor.y, m: anchor.m }; });
	var view = viewState[0];
	var setView = viewState[1];
	var hovDayState = react.useState('');
	var hovDay = hovDayState[0];
	var setHovDay = hovDayState[1];

	react.useEffect(function () {
		if (!open) return;
		var a = parseYmd(value) || parseYmd(maxDate) || parseYmd(minDate);
		if (a) setView({ y: a.y, m: a.m });
	}, [open]);

	react.useEffect(function () {
		if (!open || typeof document === 'undefined') return;
		var onDown = function (e) {
			var tgt = e && e.target;
			var isNode = tgt && (typeof Node === 'function' ? (tgt instanceof Node) : typeof tgt.nodeType === 'number');
			if (!isNode || (wrapRef.current && typeof wrapRef.current.contains === 'function' && !wrapRef.current.contains(tgt))) {
				setOpen(false);
			}
		};
		var onKey = function (e) { if (e && e.key === 'Escape') setOpen(false); };
		document.addEventListener('mousedown', onDown);
		document.addEventListener('keydown', onKey);
		return function () {
			document.removeEventListener('mousedown', onDown);
			document.removeEventListener('keydown', onKey);
		};
	}, [open]);

	var shiftMonth = function (delta) {
		var nm = view.m + delta;
		var ny = view.y;
		while (nm < 0) { nm += 12; ny -= 1; }
		while (nm > 11) { nm -= 12; ny += 1; }
		setView({ y: ny, m: nm });
	};

	var daysInMonth = new Date(view.y, view.m + 1, 0).getDate();
	var firstDow = (new Date(view.y, view.m, 1).getDay() + 6) % 7;
	var cells = [];
	for (var b = 0; b < firstDow; b++) cells.push(null);
	for (var d = 1; d <= daysInMonth; d++) cells.push(fmtYmd(view.y, view.m, d));

	var todayObj = new Date();
	var todayStr = fmtYmd(todayObj.getFullYear(), todayObj.getMonth(), todayObj.getDate());
	var monthArr = String(t('monthNames') || '').split(',');
	var monthTitle = (monthArr[view.m] && monthArr[view.m].indexOf('月') >= 0)
		? (view.y + '年' + monthArr[view.m])
		: ((monthArr[view.m] || (view.m + 1)) + ' ' + view.y);
	var wdHeaders = (monthArr[0] && monthArr[0].indexOf('月') >= 0)
		? ['一', '二', '三', '四', '五', '六', '日']
		: ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

	var minP = parseYmd(minDate);
	var maxP = parseYmd(maxDate);
	var canPrev = !minP || (view.y > minP.y || (view.y === minP.y && view.m > minP.m));
	var canNext = !maxP || (view.y < maxP.y || (view.y === maxP.y && view.m < maxP.m));
	var canPickToday = (!minDate || todayStr >= minDate) && (!maxDate || todayStr <= maxDate);

	var calIcon = react.createElement('svg', { width: 12, height: 12, viewBox: '0 0 16 16', fill: 'none', style: { flexShrink: 0, opacity: value ? 0.95 : 0.65 } },
		react.createElement('rect', { x: 2, y: 3, width: 12, height: 11, rx: 2, stroke: value ? 'var(--atk-accent, #EC4141)' : 'currentColor', strokeWidth: 1.4 }),
		react.createElement('path', { d: 'M2 6.5h12M5.5 1.8v2.2M10.5 1.8v2.2', stroke: value ? 'var(--atk-accent, #EC4141)' : 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' })
	);

	return react.createElement('span', { ref: wrapRef, style: { position: 'relative', display: 'inline-block' } },
		react.createElement('button', {
			type: 'button',
			className: 'dtk-btn-interactive',
			'aria-expanded': open,
			disabled: disabled,
			onClick: function () { if (!disabled) setOpen(!open); },
			style: {
				display: 'inline-flex', alignItems: 'center', gap: '5px',
				padding: '3px 8px', borderRadius: '6px',
				border: open ? '1px solid var(--atk-accent, rgba(21,87,176,0.55))' : (value ? '1px solid var(--atk-accent-ring, rgba(21,87,176,0.34))' : '1px solid var(--dsw-alias-border-l2, #D8CFD3)'),
				background: 'var(--dsw-alias-card-fill, #FCFBFB)',
				color: value ? 'var(--dsw-alias-label-primary)' : 'var(--dsw-alias-label-tertiary)',
				fontSize: '11.5px', fontWeight: value ? '600' : '400',
				fontVariantNumeric: 'tabular-nums',
				cursor: disabled ? 'not-allowed' : 'pointer',
				opacity: disabled ? 0.5 : 1,
				boxShadow: open ? '0 0 0 2px var(--atk-accent-soft, rgba(21,87,176,0.14))' : 'none',
				transition: 'border-color 0.14s ease, box-shadow 0.14s ease'
			}
		}, calIcon, react.createElement('span', null, value || props.placeholder || 'YYYY-MM-DD')),
		open ? react.createElement('div', {
			className: 'dtk-hover-tip',
			style: {
				position: 'absolute', left: 0, top: 'calc(100% + 6px)', zIndex: 85,
				width: '248px', padding: '10px 11px', borderRadius: '10px',
				background: 'var(--dsw-alias-bg-overlay, #FCFBFB)',
				border: '1px solid var(--atk-accent-ring, rgba(21,87,176,0.30))',
				boxShadow: '0 12px 30px rgba(0,0,0,0.16)',
				color: 'var(--dsw-alias-label-primary)',
				userSelect: 'none'
			}
		},
			react.createElement('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' } },
				react.createElement('button', {
					type: 'button', className: 'dtk-cfg-step-btn', disabled: !canPrev, 'aria-label': 'Previous month', onClick: function () { if (canPrev) shiftMonth(-1); },
					style: { cursor: canPrev ? 'pointer' : 'not-allowed', opacity: canPrev ? 1 : 0.35 }
				}, react.createElement('svg', { width: 12, height: 12, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round', style: { display: 'block' } }, react.createElement('polyline', { points: '15 18 9 12 15 6' }))),
				react.createElement('span', { style: { fontSize: '12.5px', fontWeight: '700', color: 'var(--dsw-alias-label-primary)', fontVariantNumeric: 'tabular-nums' } }, monthTitle),
				react.createElement('button', {
					type: 'button', className: 'dtk-cfg-step-btn', disabled: !canNext, 'aria-label': 'Next month', onClick: function () { if (canNext) shiftMonth(1); },
					style: { cursor: canNext ? 'pointer' : 'not-allowed', opacity: canNext ? 1 : 0.35 }
				}, react.createElement('svg', { width: 12, height: 12, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round', style: { display: 'block' } }, react.createElement('polyline', { points: '9 18 15 12 9 6' })))
			),
			react.createElement('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: '2px', marginBottom: '4px', textAlign: 'center', fontSize: '10.5px', color: 'var(--dsw-alias-label-tertiary)' } },
				wdHeaders.map(function (wd, idx) { return react.createElement('span', { key: idx }, wd); })
			),
			react.createElement('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: '2px' } },
				cells.map(function (dStr, idx) {
					if (!dStr) return react.createElement('span', { key: 'e-' + idx });
					var outOfBounds = Boolean((minDate && dStr < minDate) || (maxDate && dStr > maxDate));
					var isSel = value === dStr;
					var isInRange = Boolean(rangeStart && rangeEnd && dStr >= rangeStart && dStr <= rangeEnd && !isSel);
					var isToday = dStr === todayStr;
					var isHov = hovDay === dStr && !outOfBounds;
					return react.createElement('button', {
						key: dStr,
						type: 'button',
						className: 'dtk-btn-interactive',
						disabled: outOfBounds,
						onMouseEnter: function () { setHovDay(dStr); },
						onMouseLeave: function () { setHovDay(''); },
						onClick: function () {
							if (outOfBounds) return;
							if (typeof props.onChange === 'function') props.onChange(dStr);
							setOpen(false);
						},
						style: {
							height: '28px', borderRadius: '6px', padding: 0,
							fontSize: '11.5px', fontWeight: (isSel || isToday) ? '700' : '500',
							fontVariantNumeric: 'tabular-nums',
							border: isToday && !isSel ? '1px solid var(--atk-accent, rgba(21,87,176,0.55))' : '1px solid transparent',
							background: isSel ? 'var(--atk-accent, #1557B0)' : (isInRange ? 'var(--atk-accent-soft, rgba(21,87,176,0.14))' : (isHov ? 'var(--atk-accent-soft, rgba(21,87,176,0.10))' : 'transparent')),
							color: isSel ? '#FFFFFF' : (isInRange ? 'var(--atk-accent-link, var(--atk-accent, #1557B0))' : 'var(--dsw-alias-label-primary)'),
							opacity: outOfBounds ? 0.26 : 1,
							cursor: outOfBounds ? 'not-allowed' : 'pointer',
							boxShadow: isSel ? '0 2px 6px var(--atk-accent-ring, rgba(21,87,176,0.32))' : 'none',
							transition: 'background-color 0.12s ease, color 0.12s ease'
						}
					}, Number(dStr.slice(8)));
				})
			),
			react.createElement('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '8px', paddingTop: '7px', borderTop: '1px solid var(--dsw-alias-border-l1)' } },
				react.createElement('button', {
					type: 'button',
					className: 'dtk-btn-interactive',
					onClick: function () { if (typeof props.onChange === 'function') props.onChange(''); setOpen(false); },
					style: { border: 'none', borderRadius: '6px', background: 'transparent', color: 'var(--dsw-alias-label-tertiary)', fontSize: '11.5px', cursor: 'pointer', padding: '2px 6px' }
				}, t('dateClear')),
				react.createElement('button', {
					type: 'button',
					className: 'dtk-btn-interactive',
					disabled: !canPickToday,
					onClick: function () { if (canPickToday && typeof props.onChange === 'function') { props.onChange(todayStr); setOpen(false); } },
					style: { border: 'none', borderRadius: '6px', background: 'transparent', color: 'var(--atk-accent-link, var(--atk-accent, #1557B0))', fontSize: '11.5px', fontWeight: '600', cursor: canPickToday ? 'pointer' : 'not-allowed', opacity: canPickToday ? 1 : 0.35, padding: '2px 6px' }
				}, t('dateToday'))
			)
		) : null
	);
}

function openPluginSettingsPage() {
	try {
		if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
		/* 若已在当前插件设置页则直接滚动聚焦，避免重复跳转 */
		var alreadyOpen = typeof document.querySelector === 'function' ? document.querySelector('[data-dtk-config-card="1"]') : null;
		if (alreadyOpen) {
			if (typeof alreadyOpen.scrollIntoView === 'function') alreadyOpen.scrollIntoView({ behavior: 'smooth', block: 'start' });
			return;
		}
		/* 优先通过 DSH 原生 pluginNavigation 服务直达本插件详情页 */
		try {
			var pluginNav = dtkThemeCtx && typeof dtkThemeCtx.get === 'function' ? dtkThemeCtx.get('pluginNavigation') : null;
			if (pluginNav && typeof pluginNav.openBundle === 'function') {
				pluginNav.openBundle(PLUGIN_ID);
				return;
			}
		} catch (_) {}
		var navCandidates = document.querySelectorAll('[data-row-key], nav button, aside button, [class*="_panelRow"]');
		var clicked = false;
		for (var i = 0; i < navCandidates.length; i++) {
			var el = navCandidates[i];
			if (!el || typeof el.click !== 'function') continue;
			var rk = el.getAttribute ? String(el.getAttribute('data-row-key') || '') : '';
			var txt = String(el.textContent || '').trim();
			if (rk.indexOf('plugin') >= 0 || txt === '插件' || /^Plugins$/i.test(txt)) {
				el.click();
				clicked = true;
				break;
			}
		}
		if (!clicked) return;
		var matchPluginText = function (tx) {
			if (!tx || tx.length >= 1200) return false;
			return tx.indexOf(PLUGIN_ID) >= 0 || tx.indexOf('主题套件') >= 0 || /\bTheme\s*kit\b/i.test(tx);
		};
		var isDangerOrToggleBtn = function (btn) {
			if (!btn || !btn.getAttribute) return false;
			var role = String(btn.getAttribute('role') || '').toLowerCase();
			var bType = String(btn.getAttribute('type') || '').toLowerCase();
			if (role === 'switch' || bType === 'checkbox' || btn.getAttribute('aria-checked') !== null) return true;
			var lbl = (String(btn.textContent || '') + ' ' + String(btn.getAttribute('aria-label') || '') + ' ' + String(btn.getAttribute('title') || '')).trim();
			return /卸载|禁用|启用|删除|更新|重载|remove|uninstall|disable|enable|toggle|reload|update/i.test(lbl);
		};
		var attempts = 0;
		var clickedTargets = [];
		var tryOpenDetail = function () {
			attempts += 1;
			try {
				if (typeof document.querySelector === 'function' && document.querySelector('[data-dtk-config-card="1"]')) return;
				var exactPkg = typeof document.querySelector === 'function' ? document.querySelector('li[data-plugin-package="' + PLUGIN_ID + '"]') : null;
				if (exactPkg) {
					var exactBtn = (typeof exactPkg.querySelector === 'function' && exactPkg.querySelector('[class*="_cardTitle"], [class*="_cardOpen"]')) || exactPkg;
					if (exactBtn && typeof exactBtn.click === 'function') {
						exactBtn.click();
						return;
					}
				}
				var items = document.querySelectorAll('[data-plugin-package], [data-bundle-id], [data-plugin-id], a, button, [role="button"], [role="listitem"], li, [class*="_card"], [class*="_row"], [class*="_item"], [class*="_plugin"], [class*="_bundle"], h1, h2, h3, h4, strong, span, div');
				var best = null;
				var bestScore = Infinity;
				for (var j = 0; j < items.length; j++) {
					var it = items[j];
					if (!it || typeof it.click !== 'function') continue;
					if (typeof it.closest === 'function' && (it.closest('aside') || it.closest('nav') || it.closest('[data-row-key^="session:"]') || it.closest('[data-dtk-config-card="1"]'))) continue;
					if (isDangerOrToggleBtn(it)) continue;
					var bid = it.getAttribute ? String(it.getAttribute('data-bundle-id') || it.getAttribute('data-plugin-id') || '') : '';
					var tx = String(it.textContent || '').trim();
					if (bid === PLUGIN_ID || matchPluginText(tx)) {
						var card = (typeof it.closest === 'function' && it.closest('[data-bundle-id], [data-plugin-id], a, button, [role="button"], [role="listitem"], li, [class*="_card"], [class*="_row"], [class*="_item"], [class*="_plugin"], [class*="_bundle"]')) || it;
						if (isDangerOrToggleBtn(card)) continue;
						var cardLen = String(card.textContent || '').trim().length;
						if (cardLen === 0 || cardLen > 1200) continue;
						var score = (bid === PLUGIN_ID ? 0 : 100) + cardLen;
						if (score < bestScore) {
							best = card;
							bestScore = score;
						}
					}
				}
				if (best) {
					var candidates = [];
					if (typeof best.querySelectorAll === 'function') {
						var actions = best.querySelectorAll('a, button, [role="button"]');
						for (var k = 0; k < actions.length; k++) {
							var act = actions[k];
							if (!act || typeof act.click !== 'function' || isDangerOrToggleBtn(act)) continue;
							var actLbl = (String(act.textContent || '') + ' ' + String((act.getAttribute && (act.getAttribute('aria-label') || act.getAttribute('title'))) || '')).trim();
							if (/设置|配置|详情|管理|settings|config|detail|manage/i.test(actLbl) || (act.getAttribute && String(act.getAttribute('href') || '').indexOf(PLUGIN_ID) >= 0)) {
								candidates.unshift(act);
							} else {
								candidates.push(act);
							}
						}
					}
					candidates.push(best);
					var target = null;
					for (var cIdx = 0; cIdx < candidates.length; cIdx++) {
						if (clickedTargets.indexOf(candidates[cIdx]) < 0) {
							target = candidates[cIdx];
							break;
						}
					}
					if (target) {
						clickedTargets.push(target);
						if (typeof target.scrollIntoView === 'function') target.scrollIntoView({ behavior: 'smooth', block: 'center' });
						target.click();
					}
				}
			} catch (_) {}
			if (attempts < 16) setTimeout(tryOpenDetail, 110);
		};
		setTimeout(tryOpenDetail, 100);
	} catch (_) {}
}

var GLOSSARY_KEYS = [
	['glossary1K', 'glossary1V'],
	['glossary2K', 'glossary2V'],
	['glossary3K', 'glossary3V'],
	['glossary4K', 'glossary4V'],
	['glossary5K', 'glossary5V'],
	['glossary6K', 'glossary6V'],
	['glossary7K', 'glossary7V']
];

var MemoSegmentedControl = typeof react.memo === 'function' ? react.memo(SegmentedControl) : SegmentedControl;
var MemoHeatmapGrid = typeof react.memo === 'function' ? react.memo(HeatmapGrid) : HeatmapGrid;
var MemoTrend15Chart = typeof react.memo === 'function' ? react.memo(Trend15Chart) : Trend15Chart;
var MemoDtkDatePicker = typeof react.memo === 'function' ? react.memo(DtkDatePicker) : DtkDatePicker;

function RhythmStatsSectionInner(props) {
	var t = props.t;
	var dataState = react.useState(function () { return sharedPayload; });
	var data = dataState[0];
	var setData = dataState[1];
	var errState = react.useState(null);
	var err = errState[0];
	var setErr = errState[1];
	var metricState = react.useState('total');
	var metric = metricState[0];
	var setMetric = metricState[1];
	var winState = react.useState('30d');
	var winId = winState[0];
	var setWinId = winState[1];
	var chartTabState = react.useState('grid');
	var chartTab = chartTabState[0];
	var setChartTab = chartTabState[1];
	var modelTabState = react.useState('models');
	var modelTab = modelTabState[0];
	var setModelTab = modelTabState[1];
	var selDateState = react.useState('');
	var selDate = selDateState[0];
	var setSelDate = selDateState[1];
	var rangeStartState = react.useState('');
	var rangeStart = rangeStartState[0];
	var setRangeStart = rangeStartState[1];
	var rangeEndState = react.useState('');
	var rangeEnd = rangeEndState[0];
	var setRangeEnd = rangeEndState[1];
	var selModelState = react.useState('');
	var selModel = selModelState[0];
	var setSelModel = selModelState[1];
	var busyState = react.useState(false);
	var busy = busyState[0];
	var setBusy = busyState[1];
	var tickState = react.useState(0);
	var tick = tickState[0];
	var setTick = tickState[1];
	var updState = react.useState(null);
	var upd = updState[0];
	var setUpd = updState[1];
	var updBusyState = react.useState(false);
	var updBusy = updBusyState[0];
	var setUpdBusy = updBusyState[1];
	var kpiTipState = react.useState('');
	var kpiTip = kpiTipState[0];
	var setKpiTip = kpiTipState[1];
	var hoverHourState = react.useState(-1);
	var hoverHour = hoverHourState[0];
	var setHoverHour = hoverHourState[1];
	var hoverModelState = react.useState('');
	var hoverModel = hoverModelState[0];
	var setHoverModel = hoverModelState[1];
	var refreshingState = react.useState(false);
	var refreshing = refreshingState[0];
	var setRefreshing = refreshingState[1];
	var refreshedState = react.useState(false);
	var refreshedDone = refreshedState[0];
	var setRefreshedDone = refreshedState[1];
	var refreshTimersRef = react.useRef ? react.useRef({ alive: true, t1: null, t2: null }) : { current: { alive: true, t1: null, t2: null } };
	var cfgReqSeqRef = react.useRef ? react.useRef(0) : { current: 0 };
	var cfgCtrlRef = react.useRef ? react.useRef(null) : { current: null };

	react.useEffect(function () {
		var st = refreshTimersRef.current;
		st.alive = true;
		return function () {
			st.alive = false;
			cfgReqSeqRef.current += 1;
			if (cfgCtrlRef.current) { try { cfgCtrlRef.current.abort(); } catch (_) {} cfgCtrlRef.current = null; }
			if (st.t1) { clearTimeout(st.t1); st.t1 = null; }
			if (st.t2) { clearTimeout(st.t2); st.t2 = null; }
		};
	}, []);

	var runUpdateCheck = function (force) {
		if (typeof fetch !== 'function') return;
		if (refreshTimersRef.current.alive) setUpdBusy(true);
		fetch('/theme-kit/update-check', force ? { headers: { 'x-dtk-force': '1' } } : void 0)
			.then(function (r) { return r.ok ? r.json() : null; })
			.then(function (j) { if (refreshTimersRef.current.alive && j) setUpd(j); })
			.catch(function () {})
			.finally(function () { if (refreshTimersRef.current.alive) setUpdBusy(false); });
	};

	react.useEffect(function () { runUpdateCheck(false); }, []);

	var refreshSec = (data && data.config && typeof data.config.statsRefreshSec === 'number' && [60, 180, 300, 600, 1800, 0].indexOf(data.config.statsRefreshSec) >= 0)
		? data.config.statsRefreshSec
		: DEFAULT_CONFIG.statsRefreshSec;

	react.useEffect(function () {
		var alive = true;
		var load = function (force) {
			if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
			fetchStatsShared(Boolean(force))
				.then(function (json) {
					if (!alive || !json) return;
					setData(json);
					setErr(null);
					if (json.config) {
						syncThemeAndFeatures(json.config);
					}
				})
				.catch(function (e) { if (alive) setErr(String(e && e.message ? e.message : e)); });
		};
		load(tick > 0);
		var timer = refreshSec > 0 ? setInterval(function () { load(false); }, refreshSec * 1000) : null;
		var onVis = function () { if (typeof document !== 'undefined' && document.visibilityState === 'visible' && refreshSec > 0) load(false); };
		var onCfgChange = function () {
			if (alive && sharedPayload) setData(sharedPayload);
		};
		if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVis);
		if (typeof window !== 'undefined') {
			window.addEventListener('dtk-stats-config-changed', onCfgChange);
		}
		return function () {
			alive = false;
			if (timer) clearInterval(timer);
			if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVis);
			if (typeof window !== 'undefined') {
				window.removeEventListener('dtk-stats-config-changed', onCfgChange);
			}
		};
	}, [tick, refreshSec]);

	var _t = typeof t === 'function' ? t : function (k) { return k; };

	var updateConfig = function (patch) {
		var seq = ++cfgReqSeqRef.current;
		var stAlive = refreshTimersRef.current;
		if (stAlive.alive) {
			setBusy(true);
			setErr(null);
		}
		bumpSharedStatsGen();
		var prevData = data;
		var prevCfg = Object.assign({}, DEFAULT_CONFIG, (data && data.config) || {});
		var mergedCfg = Object.assign({}, prevCfg, patch);
		syncOfficialContextPill(computeShouldHideOfficialCtx(mergedCfg));
		if (patch.appearance !== void 0) syncThemeAppearance(mergedCfg.appearance);
		syncThemeAndFeatures(mergedCfg);
		if (data) {
			var nextData = Object.assign({}, data, { config: mergedCfg });
			sharedPayload = nextData;
			if (stAlive.alive) setData(nextData);
		}
		if (cfgCtrlRef.current) { try { cfgCtrlRef.current.abort(); } catch (_) {} cfgCtrlRef.current = null; }
		var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
		cfgCtrlRef.current = ctrl;
		var ctrlTimer = ctrl ? setTimeout(function () { try { ctrl.abort(); } catch (_) {} }, 15000) : null;
		fetch('/theme-kit/config', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(patch),
			signal: ctrl ? ctrl.signal : void 0
		})
			.then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
			.then(function (res) {
				if (seq !== cfgReqSeqRef.current) return;
				if (!res || res.ok === false || !res.config) throw new Error('invalid config response');
				bumpSharedStatsGen();
				var finalCfg = Object.assign({}, DEFAULT_CONFIG, res.config);
				syncOfficialContextPill(computeShouldHideOfficialCtx(finalCfg));
				if (patch.appearance !== void 0) syncThemeAppearance(finalCfg.appearance);
				syncThemeAndFeatures(finalCfg);
				if (sharedPayload) {
					sharedPayload = Object.assign({}, sharedPayload, { config: finalCfg });
					if (stAlive.alive) setData(sharedPayload);
				}
				if (typeof patch.statsEnabled === 'boolean' && patch.statsEnabled !== prevCfg.statsEnabled) {
					sharedEtag = '';
					if (stAlive.alive) setTick(function (k) { return k + 1; });
				}
				if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('dtk-stats-config-changed'));
			})
			.catch(function () {
				if (seq !== cfgReqSeqRef.current) return;
				bumpSharedStatsGen();
				syncOfficialContextPill(computeShouldHideOfficialCtx(prevCfg));
				syncThemeAppearance(prevCfg.appearance);
				syncThemeAndFeatures(prevCfg);
				if (prevData) {
					sharedPayload = prevData;
					if (stAlive.alive) setData(prevData);
				}
				if (stAlive.alive) setErr(_t('cfgSaveFailed'));
			})
			.finally(function () {
				if (ctrlTimer !== null) clearTimeout(ctrlTimer);
				if (cfgCtrlRef.current === ctrl) cfgCtrlRef.current = null;
				if (stAlive.alive && seq === cfgReqSeqRef.current) setBusy(false);
			});
	};

	var meta = (data && data.meta) || { scannedSessions: 0, attributedSessions: 0, mainSessionCount: 0, subagentSessionCount: 0, totalRequests: 0, elapsedMs: 0 };

	var headerStreak = 0;
	if (data && Array.isArray(data.daily182)) {
		for (var hsi = data.daily182.length - 1; hsi >= 0; hsi--) {
			if (data.daily182[hsi] && data.daily182[hsi].requests > 0) headerStreak += 1;
			else if (hsi < data.daily182.length - 1) break;
		}
	}
	var iconBtnStyle = {
		width: '28px', height: '28px', borderRadius: '999px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
		border: '1px solid var(--dsw-alias-border-l2)', background: 'var(--dsw-alias-bg-overlay, #FFFFFF)',
		color: 'var(--dsw-alias-label-secondary)', cursor: 'pointer', fontSize: '13px', fontWeight: '700', padding: 0
	};
	var header = t === void 0 ? null : react.createElement('div', null,
		react.createElement('div', { style: Object.assign({}, S.headRow, { justifyContent: 'space-between' }) },
			react.createElement('div', { style: { display: 'inline-flex', alignItems: 'center', flexWrap: 'wrap', gap: '10px' } },
				react.createElement(SidebarRhythmIcon, { size: 22, active: true }),
				react.createElement('h2', { style: S.title }, t('title')),
				data && data.enabled !== false
					? react.createElement('span', { style: S.metaBadge }, fmtTpl(t('metaBadgeTpl'), { attributed: meta.attributedSessions, scanned: meta.scannedSessions, requests: fmtInt(meta.totalRequests), ms: meta.elapsedMs }))
					: null,
				headerStreak > 0 ? react.createElement('span', { style: { fontSize: '11.5px', padding: '2px 10px', borderRadius: '999px', background: 'var(--atk-accent-soft, rgba(236,65,65,0.12))', color: 'var(--atk-accent, #EC4141)', fontWeight: '600', fontVariantNumeric: 'tabular-nums' } }, fmtTpl(t('streakBadge'), { n: headerStreak })) : null
			),
			react.createElement('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '8px', position: 'relative' } },
				react.createElement('span', {
					onClick: (upd && upd.hasUpdate) ? openPluginSettingsPage : undefined,
					style: {
						display: 'inline-flex', alignItems: 'center', gap: '6px',
						fontSize: '11.5px', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap',
						cursor: (upd && upd.hasUpdate) ? 'pointer' : 'default'
					}
				},
					react.createElement('strong', { style: { color: 'var(--atk-accent, #EC4141)', fontWeight: '700' } }, 'v' + ((data && data.version) || PLUGIN_VERSION)),
					(upd && upd.hasUpdate)
						? react.createElement('span', { style: { padding: '1px 7px', borderRadius: '999px', background: 'var(--atk-accent-soft, rgba(236,65,65,0.14))', color: 'var(--atk-accent, #EC4141)', fontWeight: '600' } }, t('newVersionLabel') + ' v' + upd.latestVersion)
						: (upd && upd.enabled !== false && !upd.error
							? react.createElement('span', { style: { color: 'var(--dtk-gold, #B87014)', fontWeight: '500' } }, '✓ ' + t('latestLabel'))
							: null)
				),
				react.createElement('button', {
					type: 'button',
					disabled: updBusy,
					'aria-label': (upd && upd.hasUpdate) ? (t('newVersionLabel') + ' v' + upd.latestVersion) : t('checkUpdateNow'),
					title: updBusy ? t('checkingUpdate') : ((upd && upd.hasUpdate) ? (t('newVersionLabel') + ' v' + upd.latestVersion) : t('checkUpdateNow')),
					className: 'dtk-btn-interactive' + ((upd && upd.hasUpdate && !updBusy) ? ' dtk-update-arrow-hot' : ''),
					style: Object.assign({}, iconBtnStyle, (upd && upd.hasUpdate) ? { borderColor: 'var(--atk-accent, #EC4141)', color: 'var(--atk-accent, #EC4141)', background: 'var(--atk-accent-soft, rgba(236,65,65,0.10))' } : null),
					onClick: function () {
						if (upd && upd.hasUpdate) openPluginSettingsPage();
						else runUpdateCheck(true);
					}
				}, updBusy ? react.createElement(SpinnerCircleSvg) : react.createElement(UpArrowSvg)),
				react.createElement('button', {
					type: 'button',
					'aria-label': t('gearBtnTitle'),
					title: t('gearBtnTitle'),
					style: iconBtnStyle,
					onClick: openPluginSettingsPage
				}, react.createElement(GearSvg))
			)
		),
		react.createElement('p', { style: S.desc }, t('desc'))
	);

	var computeDerived = function () {
		if (!data || data.enabled === false) return null;
	var baseSlices = Array.isArray(data.slices) ? data.slices : [];
	var allTimeSlices = (Array.isArray(data.allTimeSlices) && data.allTimeSlices.length > 0) ? data.allTimeSlices : baseSlices;
	var slices = winId === 'all' ? allTimeSlices : baseSlices;
	var daily182 = Array.isArray(data.daily182) ? data.daily182 : [];
	var daily365 = Array.isArray(data.daily365) && data.daily365.length > 0 ? data.daily365 : daily182;
	var todayKey = data.todayKey || (daily365.length ? daily365[daily365.length - 1].date : '');
	var allBounds = (data.allTimeBounds && data.allTimeBounds.firstDate) ? data.allTimeBounds : { firstDate: (daily365.length ? daily365[0].date : todayKey), lastDate: todayKey, totalDays: daily365.length || 1 };
	var winDaysMap = { today: 1, '7d': 7, '30d': 30, '90d': 90 };
	var getWinBounds = function (w) {
		if (w === 'today') return { min: todayKey, max: todayKey };
		if (w === 'all') return { min: allBounds.firstDate || (daily365.length ? daily365[0].date : todayKey), max: todayKey };
		var nDays = winDaysMap[w] || 30;
		var sIdx = Math.max(0, daily365.length - nDays);
		return { min: daily365[sIdx] ? daily365[sIdx].date : todayKey, max: todayKey };
	};
	var winBounds = getWinBounds(winId);
	var winMinDate = winBounds.min;
	var winMaxDate = winBounds.max;

	// 热力图固定 3 个月（90天/14列）视口；选「全部」时内部放全量 1 年日历并支持横向滑动查看更早月份
	var activeDaily = winId === 'all' ? daily365 : daily365.slice(-90);
	var waveDailyBase = winId === 'all' ? daily365 : (winId === '90d' ? daily365.slice(-90) : (winId === '30d' ? daily365.slice(-30) : daily365.slice(-15)));

	var inWindow = function (dateStr) {
		if (!dateStr) return false;
		if (winId === 'today') return dateStr === todayKey;
		if (winId === 'all') return dateStr <= winMaxDate;
		return dateStr >= winMinDate && dateStr <= winMaxDate;
	};
	var effRangeStart = rangeStart && rangeStart >= winMinDate && rangeStart <= winMaxDate ? rangeStart : '';
	var effRangeEnd = rangeEnd && rangeEnd >= winMinDate && rangeEnd <= winMaxDate ? rangeEnd : '';
	if (effRangeStart && effRangeEnd && effRangeStart > effRangeEnd) {
		var tmpR = effRangeStart; effRangeStart = effRangeEnd; effRangeEnd = tmpR;
	}
	var hasCustomRange = Boolean(effRangeStart || effRangeEnd);
	var matchesDateFilter = function (dateStr) {
		if (!inWindow(dateStr)) return false;
		if (selDate) return dateStr === selDate;
		if (hasCustomRange) {
			if (effRangeStart && dateStr < effRangeStart) return false;
			if (effRangeEnd && dateStr > effRangeEnd) return false;
		}
		return true;
	};

	var dayAggMap = {};
	for (var si = 0; si < slices.length; si++) {
		var sl = slices[si];
		if (selModel && sl.model !== selModel && sl.provider !== selModel) continue;
		var curD = dayAggMap[sl.date];
		if (!curD) {
			curD = { uncached: 0, cacheRead: 0, cacheWrite: 0, output: 0, requests: 0 };
			dayAggMap[sl.date] = curD;
		}
		curD.uncached += sl.uncached;
		curD.cacheRead += sl.cacheRead;
		curD.cacheWrite += sl.cacheWrite;
		curD.output += sl.output;
		curD.requests += sl.requests;
	}

	var buildDayViewItem = function (d) {
		var hit = dayAggMap[d.date] || { uncached: 0, cacheRead: 0, cacheWrite: 0, output: 0, requests: 0 };
		return {
			date: d.date,
			ts: d.ts,
			inWindow: matchesDateFilter(d.date),
			val: metricValue(hit, metric),
			uncachedInputTokens: hit.uncached,
			cacheReadTokens: hit.cacheRead,
			outputTokens: hit.output,
			totalTokens: hit.uncached + hit.cacheRead + hit.cacheWrite + hit.output,
			requests: hit.requests
		};
	};
	var heatmapDays = activeDaily.map(buildDayViewItem);
	var waveDays = waveDailyBase.map(buildDayViewItem);

	var streakDays = 0;
	for (var k = daily365.length - 1; k >= 0; k--) {
		var sdHit = dayAggMap[daily365[k].date];
		if (sdHit && sdHit.requests > 0) streakDays += 1;
		else if (k < daily365.length - 1) break;
	}

	var totUnc = 0, totCR = 0, totCW = 0, totOut = 0, totReas = 0, totReq = 0;
	var activeDaySet = {};
	var peakDay = { date: '—', val: 0 };
	var dayTotalsInFilter = {};
	var groupMap = {};

	for (var idx = 0; idx < slices.length; idx++) {
		var row = slices[idx];
		if (!matchesDateFilter(row.date)) continue;
		if (selModel && row.model !== selModel && row.provider !== selModel) continue;

		totUnc += row.uncached;
		totCR += row.cacheRead;
		totCW += row.cacheWrite;
		totOut += row.output;
		totReas += row.reasoning || 0;
		totReq += row.requests;
		if (row.requests > 0) activeDaySet[row.date] = true;

		var dv = (dayTotalsInFilter[row.date] || 0) + metricValue(row, metric);
		dayTotalsInFilter[row.date] = dv;
		if (dv > peakDay.val) peakDay = { date: row.date.slice(5), val: dv };

		var gKey = modelTab === 'providers' ? row.provider : row.model;
		var g = groupMap[gKey];
		if (!g) {
			g = { key: gKey, provider: row.provider, uncached: 0, cacheRead: 0, cacheWrite: 0, output: 0, requests: 0 };
			groupMap[gKey] = g;
		}
		g.uncached += row.uncached;
		g.cacheRead += row.cacheRead;
		g.cacheWrite += row.cacheWrite;
		g.output += row.output;
		g.requests += row.requests;
	}

	var totIn = totUnc + totCR + totCW;
	var avgHitRate = totIn > 0 ? (Math.round((totCR / totIn) * 10000) / 100) : 0;
	var mainVal = metricValue({ uncached: totUnc, cacheRead: totCR, cacheWrite: totCW, output: totOut, requests: totReq }, metric);
	var activeDaysCount = Object.keys(activeDaySet).length;
	var avgPerActiveDay = activeDaysCount > 0 ? Math.round(mainVal / activeDaysCount) : 0;

	var groupRows = Object.keys(groupMap).map(function (k) {
		var g = groupMap[k];
		var gIn = g.uncached + g.cacheRead + g.cacheWrite;
		var gVal = metricValue(g, metric);
		return {
			key: g.key,
			provider: g.provider,
			requests: g.requests,
			uncached: g.uncached,
			cacheRead: g.cacheRead,
			output: g.output,
			val: gVal,
			hitRate: gIn > 0 ? Math.round((g.cacheRead / gIn) * 100) : 0,
			share: mainVal > 0 ? (Math.round((gVal / mainVal) * 1000) / 10) : 0
		};
	}).sort(function (a, b) { return b.val - a.val; });

	var maxGroupVal = groupRows.length > 0 ? Math.max(1, groupRows[0].val) : 1;
	var mainLabelKey = metric === 'total' ? 'kpiMainTotal' : metric === 'net' ? 'kpiMainNet' : metric === 'calls' ? 'kpiMainCalls' : 'kpiMainWeighted';

	// 会话统计范围随当前时间窗 / 日期 / 模型筛选实时联动去重统计
	var scopeMainCount = meta.mainSessionCount;
	var scopeSubCount = meta.subagentSessionCount;
	var scopeTotalCount = meta.attributedSessions;
	var activeScopes = (winId === 'all' && Array.isArray(data.allTimeSessionScopes) && data.allTimeSessionScopes.length > 0) ? data.allTimeSessionScopes : data.sessionScopes;
	if (Array.isArray(activeScopes) && activeScopes.length > 0) {
		scopeMainCount = 0;
		scopeSubCount = 0;
		for (var sci = 0; sci < activeScopes.length; sci++) {
			var sc = activeScopes[sci];
			if (!sc || !Array.isArray(sc.combos)) continue;
			var comboHit = false;
			for (var sdi = 0; sdi < sc.combos.length; sdi++) {
				var parts = String(sc.combos[sdi]).split('|');
				var dKey = parts[0] || '';
				var mKey = parts[1] || '';
				var pKey = parts[2] || '';
				if (!matchesDateFilter(dKey)) continue;
				if (selModel && mKey !== selModel && pKey !== selModel) continue;
				comboHit = true;
				break;
			}
			if (!comboHit) continue;
			if (sc.isSubagent) scopeSubCount += 1;
			else scopeMainCount += 1;
		}
		scopeTotalCount = scopeMainCount + scopeSubCount;
	}

	// 24 小时用量分布：基于 hourlySlices 按当前时间窗 / 日期 / 模型 / 指标实时重算
	var hBuckets = [];
	for (var hbi = 0; hbi < 24; hbi++) {
		hBuckets.push({ hour: hbi, uncached: 0, cacheRead: 0, cacheWrite: 0, output: 0, requests: 0, val: 0, total: 0 });
	}
	var activeHourlySlices = (winId === 'all' && Array.isArray(data.allTimeHourlySlices) && data.allTimeHourlySlices.length > 0) ? data.allTimeHourlySlices : data.hourlySlices;
	var hasHourlySlices = Array.isArray(activeHourlySlices) && activeHourlySlices.length > 0;
	if (hasHourlySlices) {
		for (var hsi = 0; hsi < activeHourlySlices.length; hsi++) {
			var hsl = activeHourlySlices[hsi];
			if (!hsl || !matchesDateFilter(hsl.date)) continue;
			if (selModel && hsl.model !== selModel && hsl.provider !== selModel) continue;
			var hh = hsl.hour;
			if (hh < 0 || hh >= 24) continue;
			var hb = hBuckets[hh];
			hb.uncached += hsl.uncached || 0;
			hb.cacheRead += hsl.cacheRead || 0;
			hb.cacheWrite += hsl.cacheWrite || 0;
			hb.output += hsl.output || 0;
			hb.requests += hsl.requests || 0;
		}
	} else if (data && data.hourly && Array.isArray(data.hourly.tokens)) {
		for (var hfi = 0; hfi < 24; hfi++) {
			hBuckets[hfi].total = Number(data.hourly.tokens[hfi]) || 0;
			hBuckets[hfi].requests = (Array.isArray(data.hourly.requests) ? Number(data.hourly.requests[hfi]) : 0) || 0;
		}
	}
	var hPeakHour = -1;
	var hPeakVal = 0;
	var hTotalVal = 0;
	var hNightVal = 0;
	var hTokensArr = [];
	for (var hci = 0; hci < 24; hci++) {
		var bItem = hBuckets[hci];
		if (hasHourlySlices) {
			bItem.total = bItem.uncached + bItem.cacheRead + bItem.cacheWrite + bItem.output;
			bItem.val = metricValue(bItem, metric);
		} else {
			bItem.val = metric === 'calls' ? bItem.requests : bItem.total;
		}
		hTokensArr.push(bItem.val);
		hTotalVal += bItem.val;
		if (hci >= 22 || hci <= 4) hNightVal += bItem.val;
		if (bItem.val > hPeakVal) {
			hPeakVal = bItem.val;
			hPeakHour = hci;
		}
	}
	var hNightSharePct = hTotalVal > 0 ? Math.round((hNightVal / hTotalVal) * 100) : 0;
		return {
			daily365: daily365, todayKey: todayKey, winDaysMap: winDaysMap, getWinBounds: getWinBounds,
			winMinDate: winMinDate, winMaxDate: winMaxDate, activeDaily: activeDaily,
			effRangeStart: effRangeStart, effRangeEnd: effRangeEnd, hasCustomRange: hasCustomRange,
			heatmapDays: heatmapDays, waveDays: waveDays, streakDays: streakDays,
			totUnc: totUnc, totCR: totCR, totCW: totCW, totOut: totOut, totReas: totReas, totReq: totReq, totIn: totIn,
			avgHitRate: avgHitRate, mainVal: mainVal, activeDaysCount: activeDaysCount, avgPerActiveDay: avgPerActiveDay,
			peakDay: peakDay, groupRows: groupRows, maxGroupVal: maxGroupVal, mainLabelKey: mainLabelKey,
			scopeMainCount: scopeMainCount, scopeSubCount: scopeSubCount, scopeTotalCount: scopeTotalCount,
			hBuckets: hBuckets, hasHourlySlices: hasHourlySlices, hPeakHour: hPeakHour, hPeakVal: hPeakVal,
			hTotalVal: hTotalVal, hTokensArr: hTokensArr, hNightSharePct: hNightSharePct
		};
	};
	var derived = typeof react.useMemo === 'function'
		? react.useMemo(computeDerived, [data, winId, metric, selDate, rangeStart, rangeEnd, selModel, modelTab])
		: computeDerived();
	var metricItems = typeof react.useMemo === 'function'
		? react.useMemo(function () { return t ? [['total', t('mTotal')], ['weighted', t('mWeighted')], ['net', t('mNet')], ['calls', t('mCalls')]] : []; }, [t])
		: (t ? [['total', t('mTotal')], ['weighted', t('mWeighted')], ['net', t('mNet')], ['calls', t('mCalls')]] : []);
	var winItems = typeof react.useMemo === 'function'
		? react.useMemo(function () { return t ? [['today', t('wToday')], ['7d', t('w7d')], ['30d', t('w30d')], ['90d', t('w90d')], ['all', t('wAll')]] : []; }, [t])
		: (t ? [['today', t('wToday')], ['7d', t('w7d')], ['30d', t('w30d')], ['90d', t('w90d')], ['all', t('wAll')]] : []);
	var handleSelectDay = typeof react.useCallback === 'function'
		? react.useCallback(function (dStr) {
			setSelDate(dStr);
			if (dStr) { setRangeStart(''); setRangeEnd(''); }
		}, [])
		: function (dStr) {
			setSelDate(dStr);
			if (dStr) { setRangeStart(''); setRangeEnd(''); }
		};

	if (t === void 0) return null;

	if (err && !data) return react.createElement('div', { style: S.root }, header, react.createElement('p', { role: 'status', 'aria-live': 'polite', style: { color: 'var(--atk-accent, #1557B0)', fontSize: '13px' } }, t('error') + ': ' + err));
	if (!data) return react.createElement('div', { style: S.root, role: 'status', 'aria-label': t('loading') }, header,
		react.createElement('div', { style: S.kpiGrid },
			[0, 1, 2, 3].map(function (i) {
				return react.createElement('div', { key: 'sk-' + i, style: Object.assign({}, S.kpiCard, { display: 'flex', flexDirection: 'column', gap: '8px' }) },
					react.createElement('div', { className: 'dtk-skel-block', style: { width: '42%', height: '12px' } }),
					react.createElement('div', { className: 'dtk-skel-block', style: { width: '58%', height: '24px' } }),
					react.createElement('div', { className: 'dtk-skel-block', style: { width: '76%', height: '11px' } })
				);
			})
		),
		react.createElement('div', { style: S.cardBox },
			react.createElement('div', { className: 'dtk-skel-block', style: { width: '28%', height: '14px', marginBottom: '12px' } }),
			react.createElement('div', { className: 'dtk-skel-block', style: { width: '100%', height: '112px' } })
		)
	);
	if (data.enabled === false) {
		return react.createElement('div', { style: S.root }, header,
			react.createElement('div', { style: S.ctrlRow },
				react.createElement('button', { style: S.btnRed, disabled: busy, onClick: function () { updateConfig({ statsEnabled: true }); } }, t('enableStats'))
			),
			react.createElement('p', { style: S.desc }, t('disabledMsg'))
		);
	}

	var daily365 = derived.daily365, todayKey = derived.todayKey, winDaysMap = derived.winDaysMap, getWinBounds = derived.getWinBounds;
	var winMinDate = derived.winMinDate, winMaxDate = derived.winMaxDate, activeDaily = derived.activeDaily;
	var effRangeStart = derived.effRangeStart, effRangeEnd = derived.effRangeEnd, hasCustomRange = derived.hasCustomRange;
	var heatmapDays = derived.heatmapDays, waveDays = derived.waveDays, streakDays = derived.streakDays;
	var totUnc = derived.totUnc, totCR = derived.totCR, totCW = derived.totCW, totOut = derived.totOut, totReas = derived.totReas, totReq = derived.totReq, totIn = derived.totIn;
	var avgHitRate = derived.avgHitRate, mainVal = derived.mainVal, activeDaysCount = derived.activeDaysCount, avgPerActiveDay = derived.avgPerActiveDay;
	var peakDay = derived.peakDay, groupRows = derived.groupRows, maxGroupVal = derived.maxGroupVal, mainLabelKey = derived.mainLabelKey;
	var scopeMainCount = derived.scopeMainCount, scopeSubCount = derived.scopeSubCount, scopeTotalCount = derived.scopeTotalCount;
	var hBuckets = derived.hBuckets, hasHourlySlices = derived.hasHourlySlices, hPeakHour = derived.hPeakHour, hPeakVal = derived.hPeakVal;
	var hTotalVal = derived.hTotalVal, hTokensArr = derived.hTokensArr, hNightSharePct = derived.hNightSharePct;

	var handleRangeStartChange = function (val) {
		setSelDate('');
		if (!val) { setRangeStart(''); return; }
		var clamped = val < winMinDate ? winMinDate : (val > winMaxDate ? winMaxDate : val);
		setRangeStart(clamped);
		if (rangeEnd && clamped > rangeEnd) setRangeEnd(clamped);
	};
	var handleRangeEndChange = function (val) {
		setSelDate('');
		if (!val) { setRangeEnd(''); return; }
		var clamped = val < winMinDate ? winMinDate : (val > winMaxDate ? winMaxDate : val);
		setRangeEnd(clamped);
		if (rangeStart && clamped < rangeStart) setRangeStart(clamped);
	};
	var handleWinChange = function (nextWin) {
		setWinId(nextWin);
		var nb = getWinBounds(nextWin);
		if (selDate && (selDate < nb.min || selDate > nb.max)) setSelDate('');
		if (rangeStart) {
			if (rangeStart < nb.min || rangeStart > nb.max) setRangeStart('');
		}
		if (rangeEnd) {
			if (rangeEnd < nb.min || rangeEnd > nb.max) setRangeEnd('');
		}
	};

	var handleManualRefresh = function () {
		if (refreshing) return;
		var st = refreshTimersRef.current;
		if (st.t1) { clearTimeout(st.t1); st.t1 = null; }
		if (st.t2) { clearTimeout(st.t2); st.t2 = null; }
		setRefreshing(true);
		setRefreshedDone(false);
		sharedEtag = '';
		var startedAt = Date.now();
		fetchStatsShared(true).then(function (payload) {
			if (!st.alive) return;
			if (payload) setData(payload);
			var wait = Math.max(0, 380 - (Date.now() - startedAt));
			st.t1 = setTimeout(function () {
				st.t1 = null;
				if (!st.alive) return;
				setRefreshing(false);
				setRefreshedDone(true);
				st.t2 = setTimeout(function () {
					st.t2 = null;
					if (st.alive) setRefreshedDone(false);
				}, 1300);
			}, wait);
		}).catch(function () {
			if (st.alive) setRefreshing(false);
		});
	};
	var ctrlBar = react.createElement('div', { style: S.ctrlRow },
		react.createElement(MemoSegmentedControl, {
			items: metricItems,
			value: metric,
			onChange: setMetric
		}),
		react.createElement(MemoSegmentedControl, {
			items: winItems,
			value: winId,
			onChange: handleWinChange
		}),
		react.createElement('button', {
			type: 'button',
			disabled: refreshing,
			className: 'dtk-btn-interactive',
			style: Object.assign({}, S.btn, {
				minWidth: '78px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '5px',
				cursor: refreshing ? 'wait' : 'pointer',
				color: refreshing ? 'var(--atk-accent-link, var(--atk-accent, #1557B0))' : (refreshedDone ? 'var(--dtk-gold, #B87014)' : S.btn.color)
			}, refreshing ? { borderColor: 'var(--atk-accent-ring, rgba(21,87,176,0.48))' } : (refreshedDone ? { borderColor: 'var(--dtk-gold-border, rgba(184,112,20,0.42))' } : null)),
			onClick: handleManualRefresh
		},
			refreshedDone ? null : react.createElement(RefreshSvg, { spin: refreshing }),
			refreshing ? t('refreshing') : (refreshedDone ? ('✓ ' + t('refreshed')) : t('refresh'))
		),
		react.createElement('button', { type: 'button', className: 'dtk-btn-interactive', style: S.btn, onClick: function () { downloadCsv(activeDaily); } }, t('exportCsv')),
		react.createElement('button', {
			type: 'button',
			className: 'dtk-btn-interactive',
			style: S.btnRed,
			onClick: function () {
				downloadRhythmReportCard({
					t: t,
					version: (data && data.version) || PLUGIN_VERSION,
					todayKey: todayKey,
					topModel: groupRows.length > 0 ? groupRows[0].key : '—',
					weightedText: fmtMetric(mainVal, metric),
					hitRate: avgHitRate,
					activeDays: activeDaysCount,
					streak: headerStreak,
					calls: totReq,
					peakHour: hPeakHour,
					nightSharePct: hNightSharePct,
					hourlyTokens: hTokensArr
				});
			}
		}, t('exportReportCard'))
	);

	var hasFilter = Boolean(selDate || selModel || hasCustomRange);
	var filterBar = react.createElement('div', { style: Object.assign({}, S.filterBar, { flexWrap: 'wrap', gap: '8px', position: 'relative', zIndex: 25 }) },
		react.createElement('span', { style: { fontWeight: '600', color: 'var(--dsw-alias-label-secondary)' } }, t('filterPrefix')),
		react.createElement('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '2px 8px', borderRadius: '9px', background: 'var(--dsw-alias-bg-layer-2, #F1ECEE)', border: '1px solid var(--dsw-alias-border-l1, #E5DDE0)' } },
			react.createElement('span', { style: { fontSize: '11.5px', color: 'var(--dsw-alias-label-tertiary)' } }, t('rangeLabel')),
			react.createElement(MemoDtkDatePicker, {
				t: t,
				value: effRangeStart,
				min: winMinDate,
				max: effRangeEnd || winMaxDate,
				rangeStart: effRangeStart,
				rangeEnd: effRangeEnd,
				placeholder: t('dateStartPh'),
				disabled: winId === 'today',
				onChange: handleRangeStartChange
			}),
			react.createElement('span', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-tertiary)' } }, t('rangeTo')),
			react.createElement(MemoDtkDatePicker, {
				t: t,
				value: effRangeEnd,
				min: effRangeStart || winMinDate,
				max: winMaxDate,
				rangeStart: effRangeStart,
				rangeEnd: effRangeEnd,
				placeholder: t('dateEndPh'),
				disabled: winId === 'today',
				onChange: handleRangeEndChange
			})
		),
		!hasFilter ? react.createElement('span', { style: { fontSize: '11.5px', color: 'var(--dsw-alias-label-tertiary)' } }, fmtTpl(t('rangeLimitHint'), { min: winMinDate, max: winMaxDate })) : null,
		selDate ? react.createElement('button', { style: S.filterChip, onClick: function () { setSelDate(''); } }, fmtTpl(t('chipDate'), { v: selDate })) : null,
		hasCustomRange ? react.createElement('button', { style: S.filterChip, onClick: function () { setRangeStart(''); setRangeEnd(''); } }, fmtTpl(t('chipRange'), { s: effRangeStart || winMinDate, e: effRangeEnd || winMaxDate })) : null,
		selModel ? react.createElement('button', { style: S.filterChip, onClick: function () { setSelModel(''); } }, fmtTpl(t('chipModel'), { v: selModel })) : null,
		hasFilter ? react.createElement('button', { style: { marginLeft: 'auto', border: 'none', background: 'transparent', color: 'var(--atk-accent, #EC4141)', cursor: 'pointer', fontSize: '12px', fontWeight: '600' }, onClick: function () { setSelDate(''); setRangeStart(''); setRangeEnd(''); setSelModel(''); } }, t('clearFilter')) : null
	);

	var mainFormulaKey = metric === 'total' ? 'kpiFormulaTotal' : metric === 'net' ? 'kpiFormulaNet' : metric === 'calls' ? 'kpiFormulaCalls' : 'kpiFormulaWeighted';
	var kpiCards = react.createElement('div', { style: S.kpiGrid },
		react.createElement('div', {
			className: 'dtk-kpi-card', style: Object.assign({}, S.kpiCard, { zIndex: kpiTip === 'main' ? 40 : 1 }),
			onMouseEnter: function () { setKpiTip('main'); },
			onMouseLeave: function () { setKpiTip(''); }
		},
			react.createElement('div', { style: S.kpiLabel }, t(mainLabelKey)),
			kpiTip === 'main' ? react.createElement('div', {
				className: 'dtk-hover-tip', style: Object.assign({}, S.hoverTip, { left: '12px', top: 'calc(100% + 6px)', width: '290px' })
			},
				react.createElement('div', { style: { fontWeight: '700', marginBottom: '4px', display: 'flex', justifyContent: 'space-between', gap: '8px' } },
					react.createElement('span', null, t('kpiFormulaTitle')),
					react.createElement('span', { style: { color: 'var(--atk-accent, #EC4141)' } }, fmtMetric(mainVal, metric))
				),
				react.createElement('div', { style: { color: 'var(--dtk-gold, #B87014)', fontWeight: '600', marginBottom: '4px' } }, t(mainFormulaKey)),
				react.createElement('div', { style: { fontSize: '11.5px', color: 'var(--dsw-alias-label-secondary)', marginBottom: '4px' } },
					fmtTpl(t('hoverBreakdownSub'), { unc: fmtTok(totUnc), cr: fmtTok(totCR), out: fmtTok(totOut) }) + ' · ' + fmtTpl(t('modelPlays'), { n: fmtInt(totReq) })
				),
				react.createElement('div', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-tertiary)' } }, t('kpiFormulaDesc'))
			) : null,
			react.createElement('div', { style: S.kpiVal }, fmtMetric(mainVal, metric)),
			react.createElement('div', { style: S.kpiSub }, fmtTpl(t('kpiMainSub'), { unc: fmtTok(totUnc), cr: fmtTok(totCR), out: fmtTok(totOut) }))
		),
		react.createElement('div', {
			className: 'dtk-kpi-card', style: Object.assign({}, S.kpiCard, { zIndex: kpiTip === 'hit' ? 40 : 1 }),
			onMouseEnter: function () { setKpiTip('hit'); },
			onMouseLeave: function () { setKpiTip(''); }
		},
			react.createElement('div', { style: S.kpiLabel }, t('kpiHitRate')),
			kpiTip === 'hit' ? react.createElement('div', {
				className: 'dtk-hover-tip', style: Object.assign({}, S.hoverTip, { right: '12px', top: 'calc(100% + 6px)', width: '286px' })
			},
				react.createElement('div', { style: { fontWeight: '700', marginBottom: '4px', display: 'flex', justifyContent: 'space-between', gap: '8px' } },
					react.createElement('span', null, t('kpiHitFormulaTitle')),
					react.createElement('span', { style: { color: 'var(--dtk-gold, #B87014)' } }, avgHitRate.toFixed(2) + '%')
				),
				react.createElement('div', { style: { color: 'var(--dtk-gold, #B87014)', fontWeight: '600', marginBottom: '4px' } }, t('kpiHitFormulaEq')),
				react.createElement('div', { style: { fontSize: '11.5px', color: 'var(--dsw-alias-label-secondary)', marginBottom: '4px' } },
					fmtTok(totCR) + ' ÷ ' + fmtTok(totIn) + (totReas > 0 ? fmtTpl(t('kpiHitSubReas'), { n: fmtTok(totReas) }) : '')
				),
				react.createElement('div', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-tertiary)' } }, t('kpiHitFormulaDesc'))
			) : null,
			react.createElement('div', { style: Object.assign({}, S.kpiVal, { color: 'var(--dtk-gold, #B87014)' }) }, avgHitRate.toFixed(2) + '%'),
			react.createElement('div', { style: S.kpiSub }, fmtTpl(t('kpiHitSubIn'), { n: fmtTok(totIn) }) + (totReas > 0 ? fmtTpl(t('kpiHitSubReas'), { n: fmtTok(totReas) }) : ''))
		),
		react.createElement('div', {
			className: 'dtk-kpi-card', style: Object.assign({}, S.kpiCard, { zIndex: kpiTip === 'active' ? 40 : 1 }),
			onMouseEnter: function () { setKpiTip('active'); },
			onMouseLeave: function () { setKpiTip(''); }
		},
			react.createElement('div', { style: S.kpiLabel }, t('kpiActive')),
			kpiTip === 'active' ? react.createElement('div', {
				className: 'dtk-hover-tip', style: Object.assign({}, S.hoverTip, { left: '12px', bottom: 'calc(100% + 6px)', width: '280px' })
			},
				react.createElement('div', { style: { fontWeight: '700', marginBottom: '4px' } }, t('kpiActiveTipTitle')),
				react.createElement('div', { style: { color: 'var(--dtk-gold, #B87014)', fontWeight: '600', marginBottom: '4px' } },
					fmtTpl(t('kpiActiveTipEq'), { avg: fmtMetric(avgPerActiveDay, metric), streak: streakDays })
				),
				react.createElement('div', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-tertiary)' } }, t('kpiActiveTipDesc'))
			) : null,
			react.createElement('div', { style: S.kpiVal }, fmtTpl(t('kpiDaysVal'), { n: activeDaysCount })),
			react.createElement('div', { style: S.kpiSub }, fmtTpl(t('kpiPeakSub'), { date: peakDay.date, val: fmtMetric(peakDay.val, metric) }))
		),
		react.createElement('div', {
			className: 'dtk-kpi-card', style: Object.assign({}, S.kpiCard, { zIndex: kpiTip === 'scope' ? 40 : 1 }),
			onMouseEnter: function () { setKpiTip('scope'); },
			onMouseLeave: function () { setKpiTip(''); }
		},
			react.createElement('div', { style: S.kpiLabel }, t('kpiScope')),
			kpiTip === 'scope' ? react.createElement('div', {
				className: 'dtk-hover-tip', style: Object.assign({}, S.hoverTip, { right: '12px', bottom: 'calc(100% + 6px)', width: '280px' })
			},
				react.createElement('div', { style: { fontWeight: '700', marginBottom: '4px' } }, t('kpiScopeTipTitle')),
				react.createElement('div', { style: { color: 'var(--dtk-gold, #B87014)', fontWeight: '600', marginBottom: '4px' } },
					fmtTpl(t('kpiScopeTipEq'), { main: scopeMainCount, sub: scopeSubCount, total: scopeTotalCount })
				),
				react.createElement('div', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-tertiary)' } }, t('kpiScopeTipDesc'))
			) : null,
			react.createElement('div', { style: S.kpiVal }, fmtTpl(t('kpiMainAlbumVal'), { n: scopeMainCount })),
			react.createElement('div', { style: S.kpiSub }, fmtTpl(t('kpiScopeSub'), { total: scopeTotalCount, sub: scopeSubCount }))
		)
	);

	var dailyCard = react.createElement('div', { style: S.cardBox },
		react.createElement('div', { style: S.cardHead },
			react.createElement('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '7px' } }, react.createElement(StatsBarsSvg, { size: 14 }), react.createElement('h3', { style: S.cardTitle }, t('secDaily'))),
			react.createElement(SegmentedControl, {
				items: [['grid', t('tabGrid')], ['trend15', t('tabTrend15')]],
				value: chartTab === 'grid' ? 'grid' : 'trend15',
				onChange: setChartTab
			})
		),
		react.createElement('p', { style: S.cardSub }, t('secDailyHint')),
		chartTab === 'grid'
			? react.createElement(MemoHeatmapGrid, { t: t, days: heatmapDays, metric: metric, selectedDate: selDate, onSelectDate: handleSelectDay, streakDays: streakDays, avgPerActiveDay: avgPerActiveDay, activeDaysCount: activeDaysCount, peakDay: peakDay, winId: winId })
			: react.createElement(MemoTrend15Chart, { t: t, days: waveDays, winId: winId, selectedDate: selDate, onSelectDate: handleSelectDay })
	);

	var modelCard = react.createElement('div', { style: S.cardBox },
		react.createElement('div', { style: S.cardHead },
			react.createElement('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '7px' } }, react.createElement(LayersModelSvg, null), react.createElement('h3', { style: S.cardTitle }, t('secModel'))),
			react.createElement(SegmentedControl, {
				items: [['models', t('tabModels')], ['providers', t('tabProviders')]],
				value: modelTab,
				onChange: setModelTab
			})
		),
		react.createElement('p', { style: S.cardSub }, t('secModelHint')),
		groupRows.length === 0
			? react.createElement('p', { style: S.desc }, t('noData'))
			: groupRows.map(function (g) {
				var barPct = Math.max(2, Math.round((g.val / maxGroupVal) * 100));
				var sumParts = Math.max(1, g.uncached + g.cacheRead + g.output);
				var pUnc = Math.round((g.uncached / sumParts) * 100);
				var pCR = Math.round((g.cacheRead / sumParts) * 100);
				var pOut = Math.max(0, 100 - pUnc - pCR);
				var isPicked = selModel === g.key;
				var isRowHover = hoverModel === g.key;
				return react.createElement('div', {
					key: g.key,
					onMouseEnter: function () { setHoverModel(g.key); },
					onMouseLeave: function () { setHoverModel(''); },
					onClick: function () { setSelModel(isPicked ? '' : g.key); },
					className: 'dtk-model-row', style: { position: 'relative', padding: '7px 8px', margin: '0 -8px 4px', borderRadius: '8px', cursor: 'pointer', background: isPicked ? 'var(--atk-accent-soft, rgba(236,65,65,0.08))' : (isRowHover ? 'var(--dsw-alias-bg-layer-2)' : 'transparent'), transition: 'background 0.14s ease' }
				},
					isRowHover ? react.createElement('div', {
						className: 'dtk-hover-tip', style: Object.assign({}, S.hoverTip, { right: '8px', bottom: 'calc(100% + 6px)' })
					},
						react.createElement('div', { style: { fontWeight: '700', marginBottom: '4px', display: 'flex', justifyContent: 'space-between', gap: '10px' } },
							react.createElement('span', null, g.key),
							react.createElement('span', { style: { color: 'var(--atk-accent, #EC4141)' } }, fmtMetric(g.val, metric))
						),
						react.createElement('div', { style: { fontSize: '11.5px', color: 'var(--dtk-gold, #C67D1A)', fontWeight: '600', marginBottom: '2px' } },
							fmtTpl(t('hoverBreakdownSub'), { unc: fmtTok(g.uncached), cr: fmtTok(g.cacheRead), out: fmtTok(g.output) })
						),
						react.createElement('div', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-tertiary)' } },
							fmtTpl(t('hoverSharePlays'), { share: g.share, req: fmtInt(g.requests) }) + ' · ' + g.hitRate + '%'
						)
					) : null,
					react.createElement('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '5px', fontSize: '12.5px' } },
						react.createElement('strong', { style: { color: isPicked ? 'var(--atk-accent, #EC4141)' : 'var(--dsw-alias-label-primary)' } }, g.key),
						react.createElement('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '10px', fontVariantNumeric: 'tabular-nums', fontSize: '12px', color: 'var(--dsw-alias-label-tertiary)' } },
							react.createElement('span', null, fmtTpl(t('modelPlays'), { n: fmtInt(g.requests) })),
							react.createElement('span', null, g.hitRate + '%'),
							react.createElement('strong', { style: { color: 'var(--dsw-alias-label-primary)' } }, fmtMetric(g.val, metric)),
							react.createElement('span', null, g.share + '%'),
							react.createElement('span', { style: { padding: '1px 7px', borderRadius: '6px', border: '1px solid var(--dsw-alias-border-l2)', fontSize: '11px' } }, g.provider)
						)
					),
					react.createElement('div', { style: { height: '6px', borderRadius: '99px', background: 'var(--dsw-alias-bg-layer-3, #EFEFF2)', overflow: 'hidden' } },
						react.createElement('div', { style: { height: '100%', width: barPct + '%', display: 'flex', borderRadius: '99px', overflow: 'hidden' } },
							pUnc > 0 ? react.createElement('div', { style: { width: pUnc + '%', background: 'var(--dtk-chart-uncached, #8B1A2B)' } }) : null,
							pCR > 0 ? react.createElement('div', { style: { width: pCR + '%', background: 'var(--dtk-chart-cache, #E03A3A)' } }) : null,
							pOut > 0 ? react.createElement('div', { style: { width: pOut + '%', background: 'var(--dtk-chart-output, #B56A10)' } }) : null
						)
					)
				);
			})
	);

	var updateBanner = (upd && upd.hasUpdate)
		? react.createElement('div', {
			style: {
				display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px',
				padding: '9px 14px', borderRadius: '10px', marginBottom: '12px',
				border: '1px solid var(--atk-accent-ring, rgba(236,65,65,0.35))', background: 'var(--atk-accent-soft, rgba(236,65,65,0.08))',
				color: 'var(--atk-accent, #EC4141)', fontSize: '12.5px', fontWeight: '600'
			}
		}, fmtTpl(t('updateHintBanner'), { ver: upd.latestVersion }))
		: null;

	var hMax = Math.max(1, hPeakVal);
	var hoveredHItem = (hoverHour >= 0 && hoverHour < 24) ? hBuckets[hoverHour] : null;
	var hoveredHShare = (hoveredHItem && hTotalVal > 0) ? (Math.round((hoveredHItem.val / hTotalVal) * 1000) / 10) : 0;
	var hourlyCard = react.createElement('div', { style: Object.assign({}, S.cardBox, { position: 'relative' }) },
		react.createElement('div', { style: S.cardHead },
			react.createElement('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '7px' } }, react.createElement(StatsBarsSvg, { size: 14 }), react.createElement('h3', { style: S.cardTitle }, t('secHourly'))),
			react.createElement('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
				hPeakHour >= 0 ? react.createElement('span', { style: { padding: '2px 8px', borderRadius: '999px', background: 'var(--atk-accent-soft, rgba(236,65,65,0.12))', color: 'var(--atk-accent, #EC4141)', fontSize: '11.5px', fontWeight: '600' } }, fmtTpl(t('peakHourBadge'), { h: String(hPeakHour).padStart(2, '0') })) : null,
				hNightSharePct > 0 ? react.createElement('span', { style: { padding: '2px 8px', borderRadius: '999px', background: 'var(--dsw-alias-bg-layer-2)', color: 'var(--dsw-alias-label-secondary)', fontSize: '11.5px' } }, fmtTpl(t('nightShareBadge'), { p: hNightSharePct })) : null
			)
		),
		react.createElement('p', { style: S.cardSub }, t('secHourlyHint')),
		hoveredHItem ? react.createElement('div', {
			className: 'dtk-hover-tip', style: Object.assign({}, S.hoverTip, hoverHour >= 12 ? { left: '16px', top: '44px' } : { right: '16px', top: '44px' })
		},
			react.createElement('div', { style: { fontWeight: '700', marginBottom: '4px', display: 'flex', justifyContent: 'space-between', gap: '12px' } },
				react.createElement('span', null, String(hoveredHItem.hour).padStart(2, '0') + ':00 – ' + String(hoveredHItem.hour).padStart(2, '0') + ':59'),
				react.createElement('span', { style: { color: 'var(--atk-accent, #EC4141)' } }, fmtMetric(hoveredHItem.val, metric))
			),
			hasHourlySlices ? react.createElement('div', { style: { fontSize: '11.5px', color: 'var(--dtk-gold, #C67D1A)', fontWeight: '600', marginBottom: '2px' } },
				fmtTpl(t('hoverBreakdownSub'), { unc: fmtTok(hoveredHItem.uncached), cr: fmtTok(hoveredHItem.cacheRead), out: fmtTok(hoveredHItem.output) })
			) : null,
			react.createElement('div', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-tertiary)' } },
				fmtTpl(t('hoverSharePlays'), { share: hoveredHShare, req: fmtInt(hoveredHItem.requests) })
			)
		) : null,
		(function () {
			var cW = 680, cH = 122, cPadL = 16, cPadR = 16, cPadT = 14, cPadB = 22;
			var cPlotW = cW - cPadL - cPadR, cPlotH = cH - cPadT - cPadB;
			var baseY = cPadT + cPlotH;
			var pts = hBuckets.map(function (hb, i) {
				var px = cPadL + (i / 23) * cPlotW;
				var py = baseY - (hb.val > 0 ? Math.max(2, (hb.val / hMax) * cPlotH) : 0);
				return { x: px, y: py, hb: hb };
			});
			var lineD = 'M ' + pts[0].x.toFixed(1) + ' ' + pts[0].y.toFixed(1);
			for (var pi = 0; pi < pts.length - 1; pi++) {
				var p0 = pts[Math.max(0, pi - 1)];
				var p1 = pts[pi];
				var p2 = pts[pi + 1];
				var p3 = pts[Math.min(pts.length - 1, pi + 2)];
				var cp1x = p1.x + (p2.x - p0.x) / 6;
				var cp1y = Math.max(cPadT, Math.min(baseY, p1.y + (p2.y - p0.y) / 6));
				var cp2x = p2.x - (p3.x - p1.x) / 6;
				var cp2y = Math.max(cPadT, Math.min(baseY, p2.y - (p3.y - p1.y) / 6));
				lineD += ' C ' + cp1x.toFixed(1) + ' ' + cp1y.toFixed(1) + ', ' + cp2x.toFixed(1) + ' ' + cp2y.toFixed(1) + ', ' + p2.x.toFixed(1) + ' ' + p2.y.toFixed(1);
			}
			var areaD = lineD + ' L ' + pts[pts.length - 1].x.toFixed(1) + ' ' + baseY.toFixed(1) + ' L ' + pts[0].x.toFixed(1) + ' ' + baseY.toFixed(1) + ' Z';
			var stepX = cPlotW / 23;
			var hovPt = (hoverHour >= 0 && hoverHour < 24) ? pts[hoverHour] : null;
			var peakPt = (hPeakHour >= 0 && hPeakHour < 24 && hPeakVal > 0) ? pts[hPeakHour] : null;
			return react.createElement('svg', { viewBox: '0 0 ' + cW + ' ' + cH, style: { width: '100%', height: 'auto', display: 'block', overflow: 'visible', marginTop: '4px' } },
				react.createElement('defs', null,
					react.createElement('linearGradient', { id: 'dtkHourlyAreaGrad', x1: '0', y1: '0', x2: '0', y2: '1' },
						react.createElement('stop', { offset: '0%', stopColor: 'var(--atk-accent, #EC4141)', stopOpacity: '0.28' }),
						react.createElement('stop', { offset: '100%', stopColor: 'var(--atk-accent, #EC4141)', stopOpacity: '0.02' })
					)
				),
				react.createElement('line', { x1: cPadL, y1: cPadT, x2: cW - cPadR, y2: cPadT, stroke: 'var(--dsw-alias-border-l1)', strokeDasharray: '3 3' }),
				react.createElement('line', { x1: cPadL, y1: cPadT + cPlotH / 2, x2: cW - cPadR, y2: cPadT + cPlotH / 2, stroke: 'var(--dsw-alias-border-l1)', strokeDasharray: '3 3', opacity: '0.6' }),
				react.createElement('line', { x1: cPadL, y1: baseY, x2: cW - cPadR, y2: baseY, stroke: 'var(--dsw-alias-border-l2)' }),
				react.createElement('path', { d: areaD, fill: 'url(#dtkHourlyAreaGrad)' }),
				react.createElement('path', { d: lineD, fill: 'none', stroke: 'var(--atk-accent, #EC4141)', strokeWidth: '2.2', strokeLinecap: 'round', strokeLinejoin: 'round' }),
				hovPt ? react.createElement('line', { x1: hovPt.x, y1: cPadT, x2: hovPt.x, y2: baseY, stroke: 'var(--atk-accent-ring, rgba(236,65,65,0.45))', strokeDasharray: '3 3', strokeWidth: '1.2' }) : null,
				peakPt ? react.createElement('circle', { cx: peakPt.x, cy: peakPt.y, r: '3.6', fill: 'var(--atk-accent, #EC4141)', stroke: 'var(--dsw-alias-card-fill, #FCFBFB)', strokeWidth: '1.8' }) : null,
				hovPt ? react.createElement('circle', { cx: hovPt.x, cy: hovPt.y, r: '5', fill: 'var(--atk-accent, #EC4141)', stroke: 'var(--dsw-alias-card-fill, #FCFBFB)', strokeWidth: '2', style: { filter: 'drop-shadow(0 2px 6px var(--atk-accent-ring, rgba(236,65,65,0.45)))' } }) : null,
				pts.map(function (pt, idx) {
					var isPeak = idx === hPeakHour && hPeakVal > 0;
					var isHov = idx === hoverHour;
					return react.createElement('g', {
						key: idx,
						onMouseEnter: function () { setHoverHour(idx); },
						onMouseLeave: function () { setHoverHour(-1); },
						style: { cursor: 'pointer' }
					},
						react.createElement('rect', { x: pt.x - stepX / 2, y: cPadT, width: stepX, height: cPlotH + cPadB, fill: 'transparent' }),
						(idx % 3 === 0 || idx === 23 || isPeak || isHov)
							? react.createElement('text', { x: pt.x, y: cH - 5, textAnchor: 'middle', fontSize: '10', fontWeight: (isPeak || isHov) ? '700' : '400', fill: (isPeak || isHov) ? 'var(--atk-accent, #EC4141)' : 'var(--dsw-alias-label-tertiary)' }, String(idx).padStart(2, '0'))
							: null
					);
				})
			);
		})()
	);

	var updateBar = react.createElement('div', {
		style: { display: 'flex', justifyContent: 'flex-end', marginTop: '4px' }
	},
		react.createElement('button', { className: 'dtk-btn-interactive', style: S.btn, onClick: function () { downloadDiagLog(err); } }, t('exportDiag'))
	);

	return react.createElement('div', {
		style: { width: '100%', height: '100%', overflowY: 'auto', padding: '24px 32px', boxSizing: 'border-box' }
	},
		react.createElement('div', { style: Object.assign({}, S.root, { margin: '0 auto' }) },
			updateBanner, header,
			err ? react.createElement('div', { role: 'status', 'aria-live': 'polite', style: { marginBottom: '10px', padding: '8px 12px', borderRadius: '8px', fontSize: '12px', color: 'var(--atk-accent, #EC4141)', background: 'color-mix(in srgb, var(--atk-accent, #EC4141) 10%, transparent)', border: '1px solid color-mix(in srgb, var(--atk-accent, #EC4141) 30%, transparent)' } }, err) : null,
			ctrlBar, kpiCards, hourlyCard, filterBar, dailyCard, modelCard, updateBar
		)
	);
}

function RhythmStatsSection(props) {
	try {
		return RhythmStatsSectionInner(props);
	} catch (err) {
		var tFn = (props && typeof props.t === 'function') ? props.t : function (k) { return LOCALE_ZH[k] || k; };
		return react && typeof react.createElement === 'function'
			? react.createElement('div', { style: { padding: '12px', fontSize: '13px', color: 'var(--atk-accent, #EC4141)' } }, tFn('renderError') + String(err))
			: null;
	}
}

var inject = ['theme'];

function apply(ctx) {
	dtkThemeCtx = ctx;
	if (typeof ctx.on === 'function') {
		try {
			/* DSH 0.3 主题服务事件：宿主切换 light/dark/system 或注册表变化时立即重算，auto 才跟随宿主 */
			ctx.on('theme/change', function () {
				try {
					var ap = dtkRuntimeConfig && dtkRuntimeConfig.appearance;
					if (ap === 'light' || ap === 'dark') return;
					syncThemeAndFeatures();
				} catch (_) {}
			});
		} catch (_) {}
	}

	ctx.effect(function () {
		if (typeof document === 'undefined' || !document.head) return;
		var tag = document.createElement('style');
		tag.dataset.plugin = PLUGIN_ID;
		document.head.appendChild(tag);
		dtkStyleTag = tag;

		var initCfg = (sharedPayload && sharedPayload.config) ? sharedPayload.config : DEFAULT_CONFIG;
		syncThemeAndFeatures(initCfg);
		syncThemeAppearance(initCfg.appearance);
		syncOfficialContextPill(computeShouldHideOfficialCtx(initCfg));
		var stopDomEnhancer = installDtkDomEnhancer();
		return function () {
			stopDomEnhancer();
			if (dtkActiveExtrasDispose) {
				try { dtkActiveExtrasDispose(); } catch (_) {}
				dtkActiveExtrasDispose = null;
			}
			dtkActiveExtrasId = null;
			if (dtkTokenDisposer) {
				try { dtkTokenDisposer(); } catch (_) {}
				dtkTokenDisposer = null;
			}
			if (dtkMediaQueryCleanup) {
				try { dtkMediaQueryCleanup(); } catch (_) {}
				dtkMediaQueryCleanup = null;
			}
			cleanupAllRunningIcons();
			dtkWasStreaming = false;
			dtkActiveSessionIds = [];
			syncOfficialContextPill(false);
			syncStreamingState(false);
			if (typeof document !== 'undefined' && document.documentElement) {
				var root = document.documentElement;
				['data-dtk-id', 'data-dtk-mode', 'data-dtk-theme', 'data-dtk-contrast', 'data-atk-contrast', 'data-dtk-ambient-theme', 'data-dtk-stage-theme', 'data-dtk-icon-theme', 'data-dtk-has-icon-theme', 'data-dtk-ambient-fx', 'data-dtk-eq-dock', 'data-dtk-stage-actors', 'data-dtk-stage-weather', 'data-dtk-composer-decor', 'data-dtk-composer-top-art', 'data-dtk-composer-corner-art', 'data-dtk-sidebar-eq', 'data-dtk-sidebar-eq-anim', 'data-dtk-ws-vinyl', 'data-dtk-play-btn', 'data-dtk-play-btn-style', 'data-dtk-play-btn-pulse', 'data-dtk-low-spec', 'data-dtk-switching', 'data-dtk-window-hidden', 'data-dtk-composer-focused'].forEach(function (attr) {
					try { root.removeAttribute(attr); } catch (_) {}
				});
			}
			clearDtkComposerDecor();
			resetDtkSyncCache();
			dtkStyleTag = null;
			dtkThemeCtx = null;
			if (typeof window !== 'undefined' && window.__ATK_AMBIENT_ENGINE__) {
				try { delete window.__ATK_AMBIENT_ENGINE__; } catch (_) {}
			}
			tag.remove();
		};
	}, PLUGIN_ID + ': dynamic theme engine & dom enhancer');

	var mountSettings = function (sCtx) {
		try {
			if (!sCtx || !sCtx.slots || !sCtx.locale) return;
			sCtx.effect(function () {
				return sCtx.locale.register(NS, { zh: LOCALE_ZH, en: LOCALE_EN });
			}, PLUGIN_ID + ': locale dictionaries');

			var t = sCtx.locale.bind(NS);
			sCtx.slots.inject('sidebar.panellist', function () {
				return sCtx.slots.register({
					name: 'sidebar.panellist',
					id: 'dsh-theme-kit-rhythm',
					order: 35,
					label: function () { return t('nav'); },
					locale: NS
				}, SidebarRhythmIcon);
			});
			sCtx.slots.inject('main', function () {
				return sCtx.slots.register({
					name: 'main',
					key: 'dsh-theme-kit-rhythm',
					locale: NS,
					inject: function () { return { t: t }; }
				}, RhythmStatsSection);
			});
			sCtx.slots.inject('plugins.bundle.config', function () {
				return sCtx.slots.register({
					name: 'plugins.bundle.config',
					key: PLUGIN_ID,
					locale: NS,
					inject: function () { return { t: t }; }
				}, PluginBundleConfigCard);
			});
			sCtx.slots.inject('conversation.composer.dock', function () {
				return sCtx.slots.register({
					name: 'conversation.composer.dock',
					id: 'dsh-theme-kit-telemetry',
					order: 4,
					label: function () { return t('nav'); },
					locale: NS,
					inject: function () { return { t: t }; }
				}, ComposerTelemetryPill);
			});
		} catch (_) {}
	};

	if (typeof ctx.inject === 'function') {
		ctx.inject(['slots', 'locale'], mountSettings);
	} else {
		mountSettings(ctx);
	}
}

exports.apply = apply;
exports.inject = inject;
exports.themeJsonToDshTokens = themeJsonToDshTokens;
exports.DTK_THEMES = DTK_THEMES;
exports.syncThemeAndFeatures = syncThemeAndFeatures;
