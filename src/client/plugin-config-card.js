/*
 * dsh-theme-kit — 插件详情页配置卡（plugins.bundle.config 槽位）
 *
 * 职责：
 * - 提供 macOS / iOS 系统设置风格的圆角分组折叠卡片与平滑手风琴动效（无非法交互嵌套、收起态 inert + aria-hidden）
 * - 提供 5 套内置主题 + 深海蓝鲸原生主题可视化选择器、配色深浅滑块、极性/对比度切换与 4 槽自由混搭
 * - 提供粒子密度/大小/速度/深浅调节、统计刷新频率、完成提示音试听、版本检测与本地诊断日志导出
 */

function PluginBundleConfigCardInner(props) {
	var t = (props && typeof props.t === 'function') ? props.t : function (k) { return LOCALE_ZH[k] || k; };
	var cfgState = react.useState(function () {
		return Object.assign({}, DEFAULT_CONFIG, (sharedPayload && sharedPayload.config) || dtkRuntimeConfig || {});
	});
	var cfg = cfgState[0];
	var setCfg = cfgState[1];
	var busyState = react.useState(false);
	var sliderDraftState = react.useState({});
	var sliderDraft = sliderDraftState[0];
	var setSliderDraft = sliderDraftState[1];
	var openGroupsState = react.useState({
		appearance: true,
		ambient: true,
		stage: false,
		icons: false,
		info: false,
		compat: false
	});
	var openGroups = openGroupsState[0];
	var setOpenGroups = openGroupsState[1];
	var toggleGroup = function (key) {
		setOpenGroups(function (prev) {
			var next = Object.assign({}, prev);
			next[key] = !prev[key];
			return next;
		});
	};
	var sliderTimerRef = react.useRef({});
	var pendingSliderRef = react.useRef({});
	var inFlightPatchRef = react.useRef({});
	var cfgRef = react.useRef(cfg);
	cfgRef.current = cfg;
	var applyPatchRef = react.useRef(null);
	react.useEffect(function () {
		return function () {
			var tm = sliderTimerRef.current || {};
			Object.keys(tm).forEach(function (k) { if (tm[k]) clearTimeout(tm[k]); });
			sliderTimerRef.current = {};
			var pend = Object.assign({}, inFlightPatchRef.current || {}, pendingSliderRef.current || {});
			var pKeys = Object.keys(pend);
			pendingSliderRef.current = {};
			inFlightPatchRef.current = {};
			if (pKeys.length > 0 && typeof fetch === 'function') {
				try {
					bumpSharedStatsGen();
					var flushedCfg = Object.assign({}, cfgRef.current || {}, pend);
					if (sharedPayload) sharedPayload = Object.assign({}, sharedPayload, { config: flushedCfg });
					if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('dtk-stats-config-changed'));
					fetch('/theme-kit/config', {
						method: 'POST',
						headers: { 'content-type': 'application/json' },
						body: JSON.stringify(pend),
						keepalive: true
					}).catch(function () {});
				} catch (_) {}
			}
		};
	}, []);
	var busy = busyState[0];
	var setBusy = busyState[1];
	var updState = react.useState(null);
	var upd = updState[0];
	var setUpd = updState[1];
	var updBusyState = react.useState(false);
	var updBusy = updBusyState[0];
	var setUpdBusy = updBusyState[1];
	var copiedState = react.useState('');
	var copied = copiedState[0];
	var setCopied = copiedState[1];
	var saveErrState = react.useState('');
	var saveErr = saveErrState[0];
	var setSaveErr = saveErrState[1];
	var mountedRef = react.useRef ? react.useRef(true) : { current: true };
	var copyTimerRef = react.useRef ? react.useRef(null) : { current: null };
	var confirmedCfgRef = react.useRef ? react.useRef(cfg) : { current: cfg };
	var reqSeqRef = react.useRef ? react.useRef(0) : { current: 0 };
	var dirtyEpochRef = react.useRef ? react.useRef(0) : { current: 0 };
	var activeCtrlRef = react.useRef ? react.useRef(null) : { current: null };

	var checkUpd = function (force) {
		if (typeof fetch !== 'function') return;
		if (mountedRef.current) setUpdBusy(true);
		fetch('/theme-kit/update-check', force ? { headers: { 'x-dtk-force': '1' } } : void 0)
			.then(function (r) { return r.ok ? r.json() : null; })
			.then(function (j) { if (mountedRef.current && j) setUpd(j); })
			.catch(function () {})
			.finally(function () { if (mountedRef.current) setUpdBusy(false); });
	};

	react.useEffect(function () {
		mountedRef.current = true;
		var initEpoch = dirtyEpochRef.current;
		fetchStatsShared(false).then(function (json) {
			if (mountedRef.current && dirtyEpochRef.current === initEpoch && json && json.config) {
				var hydrated = Object.assign({}, DEFAULT_CONFIG, json.config);
				confirmedCfgRef.current = hydrated;
				cfgRef.current = hydrated;
				setCfg(hydrated);
			}
		}).catch(function () {});
		checkUpd(false);
		return function () {
			mountedRef.current = false;
			reqSeqRef.current += 1;
			activeCtrlRef.current = null;
			if (copyTimerRef.current) { clearTimeout(copyTimerRef.current); copyTimerRef.current = null; }
		};
	}, []);

	var applyPatch = function (patch) {
		var tm = sliderTimerRef.current || {};
		Object.keys(tm).forEach(function (k) { if (tm[k]) { clearTimeout(tm[k]); tm[k] = null; } });
		var mergedPatch = Object.assign({}, inFlightPatchRef.current || {}, pendingSliderRef.current || {}, patch || {});
		pendingSliderRef.current = {};
		inFlightPatchRef.current = Object.assign({}, mergedPatch);
		patch = mergedPatch;
		dirtyEpochRef.current += 1;
		bumpSharedStatsGen();
		var seq = ++reqSeqRef.current;
		var baseCfg = cfgRef.current || cfg;
		var prevConfirmed = Object.assign({}, DEFAULT_CONFIG, confirmedCfgRef.current || baseCfg);
		var next = Object.assign({}, baseCfg, patch);
		cfgRef.current = next;
		if (mountedRef.current) setSliderDraft({});
		if (mountedRef.current) {
			setSaveErr('');
			setCfg(next);
			setBusy(true);
		}
		syncOfficialContextPill(computeShouldHideOfficialCtx(next));
		if (patch.appearance !== void 0) syncThemeAppearance(next.appearance);
		else syncThemeAndFeatures(next);
		if (sharedPayload) sharedPayload = Object.assign({}, sharedPayload, { config: next });
		if (activeCtrlRef.current) { try { activeCtrlRef.current.abort(); } catch (_) {} activeCtrlRef.current = null; }
		var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
		activeCtrlRef.current = ctrl;
		var ctrlTimer = ctrl ? setTimeout(function () { try { ctrl.abort(); } catch (_) {} }, 15000) : null;
		fetch('/theme-kit/config', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(patch),
			signal: ctrl ? ctrl.signal : void 0
		})
			.then(function (r) {
				if (!r.ok) throw new Error('HTTP ' + r.status);
				return r.json();
			})
			.then(function (res) {
				if (seq !== reqSeqRef.current) return;
				if (!res || res.ok === false || !res.config) throw new Error('invalid config response');
				inFlightPatchRef.current = {};
				bumpSharedStatsGen();
				var confirmed = Object.assign({}, DEFAULT_CONFIG, res.config);
				confirmedCfgRef.current = confirmed;
				var effective = Object.assign({}, confirmed, pendingSliderRef.current || {});
				cfgRef.current = effective;
				if (mountedRef.current) {
					setCfg(confirmed);
					setSaveErr('');
				}
				syncOfficialContextPill(computeShouldHideOfficialCtx(effective));
				if (patch.appearance !== void 0) syncThemeAppearance(effective.appearance);
				syncThemeAndFeatures(effective);
				if (sharedPayload) sharedPayload = Object.assign({}, sharedPayload, { config: effective });
				if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('dtk-stats-config-changed'));
			})
			.catch(function () {
				if (seq !== reqSeqRef.current) return;
				inFlightPatchRef.current = {};
				bumpSharedStatsGen();
				cfgRef.current = prevConfirmed;
				if (mountedRef.current) {
					setCfg(prevConfirmed);
					setSaveErr(t('cfgSaveFailed'));
				}
				syncOfficialContextPill(computeShouldHideOfficialCtx(prevConfirmed));
				syncThemeAppearance(prevConfirmed.appearance);
				syncThemeAndFeatures(prevConfirmed);
				if (sharedPayload) sharedPayload = Object.assign({}, sharedPayload, { config: prevConfirmed });
			})
			.finally(function () {
				if (ctrlTimer !== null) clearTimeout(ctrlTimer);
				if (activeCtrlRef.current === ctrl) activeCtrlRef.current = null;
				if (mountedRef.current && seq === reqSeqRef.current) setBusy(false);
			});
	};

	var GROUP_ICONS = {
		appearance: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.5-.75 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16c2.76 0 5-2.24 5-5 0-4.42-4.03-8-9-8z"/></svg>',
		ambient: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="14" r="4"/><circle cx="16.5" cy="8.5" r="2.5"/><circle cx="16" cy="17.5" r="1.5"/></svg>',
		stage: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18"/><path d="M8 14h8"/></svg>',
		icons: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><circle cx="17.5" cy="17.5" r="3.5"/></svg>',
		info: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="m7 14 4-4 3 3 5-6"/></svg>',
		compat: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>'
	};
	var CHEVRON_SVG = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 6 15 12 9 18"/></svg>';

	var readDocDark = function () {
		return typeof document !== 'undefined' &&
			document.documentElement &&
			typeof document.documentElement.getAttribute === 'function' &&
			document.documentElement.getAttribute('data-dtk-mode') === 'dark';
	};
	var docDarkState = react.useState(readDocDark);
	var docDark = docDarkState[0];
	var setDocDark = docDarkState[1];
	react.useEffect(function () {
		if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
		var onThemeChanged = function () {
			if (mountedRef.current) setDocDark(readDocDark());
		};
		window.addEventListener('dtk-theme-changed', onThemeChanged);
		return function () {
			try { window.removeEventListener('dtk-theme-changed', onThemeChanged); } catch (_) {}
		};
	}, []);
	var isDarkMode = cfg.appearance === 'dark' || (cfg.appearance !== 'light' && docDark);

	var toggleBtn = function (on, onClick, ariaLabel, isDisabled) {
		var dis = Boolean(busy || isDisabled);
		return react.createElement('button', {
			type: 'button',
			role: 'switch',
			className: 'dtk-ios-switch',
			'aria-checked': on,
			'aria-label': ariaLabel || (on ? 'ON' : 'OFF'),
			disabled: dis,
			onClick: function (e) {
				if (e && e.stopPropagation) e.stopPropagation();
				if (!dis) onClick();
			},
			onKeyDown: function (e) {
				if (e && e.stopPropagation) e.stopPropagation();
			},
			style: {
				cursor: busy ? 'wait' : (isDisabled ? 'not-allowed' : 'pointer'),
				opacity: dis ? 0.55 : 1,
				background: on ? 'var(--atk-accent, #1557B0)' : 'var(--dtk-switch-off-bg, #CBD5E1)'
			}
		},
			react.createElement('span', {
				'aria-hidden': 'true',
				className: 'dtk-ios-switch-dash',
				style: { left: '6px', background: 'rgba(255, 255, 255, 0.92)', opacity: on ? 1 : 0 }
			}),
			react.createElement('span', {
				'aria-hidden': 'true',
				className: 'dtk-ios-switch-dash',
				style: { right: '6px', background: 'var(--dsw-alias-label-tertiary, #7B726D)', opacity: on ? 0 : 0.82 }
			}),
			react.createElement('span', {
				'aria-hidden': 'true',
				className: 'dtk-ios-switch-knob',
				style: { '--dtk-knob-x': on ? '16px' : '0px', transform: on ? 'translateX(16px)' : 'translateX(0px)' }
			})
		);
	};

	var renderToggleRow = function (labelKey, descKey, cfgKey, defaultOn, opts) {
		var isOn = defaultOn ? (cfg[cfgKey] !== false) : Boolean(cfg[cfgKey]);
		var isSub = Boolean(opts && opts.sub);
		var isDis = Boolean(opts && opts.disabled);
		var rightExtra = opts && opts.rightExtra ? opts.rightExtra : null;
		var sw = toggleBtn(isOn, function () {
			var p = {};
			p[cfgKey] = !isOn;
			applyPatch(p);
		}, t(labelKey), isDis);
		return react.createElement('div', {
			className: isSub ? 'dtk-cfg-row dtk-cfg-row-sub' : 'dtk-cfg-row',
			style: isDis ? { opacity: 0.48 } : void 0,
			key: cfgKey
		},
			react.createElement('div', { style: { minWidth: 0 } },
				react.createElement('div', { style: { fontWeight: '600', fontSize: '12.5px' } }, t(labelKey)),
				descKey ? react.createElement('div', { style: { fontSize: '11.5px', color: 'var(--dsw-alias-label-tertiary)', marginTop: '2px', lineHeight: 1.4 } }, t(descKey)) : null
			),
			rightExtra
				? react.createElement('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '8px', flexShrink: 0 } }, rightExtra, sw)
				: sw
		);
	};

	var nativeCardMeta = {
		id: 'native',
		name: t('cfgNativeWhaleName') !== 'cfgNativeWhaleName' ? t('cfgNativeWhaleName') : t('themeNative'),
		description: t('cfgNativeWhaleDesc') !== 'cfgNativeWhaleDesc' ? t('cfgNativeWhaleDesc') : t('themeNativeDesc'),
		light: { accent: '#2578EB', accentLink: '#2578EB' },
		dark: { accent: '#3B82F6', accentLink: '#8AB8FF' },
		iconSvg: (typeof DTK_NATIVE_THEME_META === 'object' && DTK_NATIVE_THEME_META && DTK_NATIVE_THEME_META.iconSvg) ? DTK_NATIVE_THEME_META.iconSvg : ''
	};
	var themesList = (Array.isArray(DTK_THEMES) ? DTK_THEMES : []).concat([nativeCardMeta]);
	var curAmbientSlot = cfg.ambientTheme || 'follow';
	var curStageDecorSlot = cfg.stageDecorTheme || 'follow';
	var curIconSlot = cfg.iconTheme || 'follow';
	var isCustomMix = curAmbientSlot !== 'follow' || curStageDecorSlot !== 'follow' || curIconSlot !== 'follow';
	var resolvedAmbientSlotId = typeof resolveDtkSlotThemeId === 'function' ? resolveDtkSlotThemeId(curAmbientSlot, cfg.themeId || 'crimson-vinyl') : (cfg.themeId || 'crimson-vinyl');
	var resolvedStageDecorSlotId = typeof resolveDtkSlotThemeId === 'function' ? resolveDtkSlotThemeId(curStageDecorSlot, cfg.themeId || 'crimson-vinyl') : (cfg.themeId || 'crimson-vinyl');
	var resolvedIconSlotId = typeof resolveDtkSlotThemeId === 'function' ? resolveDtkSlotThemeId(curIconSlot, cfg.themeId || 'crimson-vinyl') : (cfg.themeId || 'crimson-vinyl');

	var getThemeShortName = function (th) {
		if (!th) return '';
		if (th.id === 'native') return nativeCardMeta.name;
		return t('themeName_' + th.id) !== ('themeName_' + th.id) ? t('themeName_' + th.id) : th.name;
	};
	var activeThemeObj = themesList.find(function (th) { return th.id === (cfg.themeId || 'crimson-vinyl'); }) || themesList[0];

	var renderSlotSelect = function (cfgKey, ariaLabel) {
		var curVal = cfg[cfgKey] || 'follow';
		var isOverridden = curVal !== 'follow';
		return react.createElement('select', {
			disabled: busy,
			value: curVal,
			className: 'dtk-cfg-select',
			'data-override': isOverridden ? '1' : '0',
			'aria-label': ariaLabel || t('cfgSlotSourceLabel'),
			onClick: function (e) { if (e && e.stopPropagation) e.stopPropagation(); },
			onMouseDown: function (e) { if (e && e.stopPropagation) e.stopPropagation(); },
			onKeyDown: function (e) { if (e && e.stopPropagation) e.stopPropagation(); },
			onChange: function (e) {
				if (e && e.stopPropagation) e.stopPropagation();
				if (busy) return;
				var p = {};
				p[cfgKey] = e.target.value;
				applyPatch(p);
			}
		},
			react.createElement('option', { value: 'follow' }, t('cfgSlotFollow')),
			react.createElement('option', { value: 'none' }, t('cfgSlotNone')),
			react.createElement('option', { value: 'native' }, nativeCardMeta.name),
			(Array.isArray(DTK_THEMES) ? DTK_THEMES : []).map(function (th) {
				return react.createElement('option', { key: th.id, value: th.id }, getThemeShortName(th));
			})
		);
	};

	var curUrl = (upd && (upd.downloadUrl || upd.releaseUrl)) || '';
	applyPatchRef.current = applyPatch;
	var topFxKeys = ['ambientFx', 'eqDock', 'composerDecor', 'sidebarEq', 'workspaceVinyl', 'playStopBtn'];
	var fxKeys = ['ambientFx', 'eqDock', 'stageActors', 'stageWeather', 'composerDecor', 'composerTopArt', 'composerCornerArt', 'sidebarEq', 'sidebarEqAnim', 'workspaceVinyl', 'playStopBtn', 'playBtnPulse'];
	var isPaletteOnly = topFxKeys.every(function (k) { return cfg[k] === false; });
	var isAllFxOn = fxKeys.every(function (k) { return cfg[k] !== false; });
	var ambientOff = cfg.ambientFx === false || resolvedAmbientSlotId === 'none';
	var stageSlotNone = resolvedStageDecorSlotId === 'none';
	var dockOff = cfg.eqDock === false || stageSlotNone;
	var decorOff = cfg.composerDecor === false || stageSlotNone;
	var iconSlotNone = resolvedIconSlotId === 'none';
	var sidebarEqOff = cfg.sidebarEq === false || iconSlotNone;
	var playBtnOff = cfg.playStopBtn === false || iconSlotNone;

	var renderRangeRow = function (labelKey, descKey, cfgKey, fallbackVal, minVal, maxVal, stepVal, fmtVal, opts) {
		var lo = typeof minVal === 'number' ? minVal : 0.5;
		var hi = typeof maxVal === 'number' ? maxVal : 5.0;
		var st = typeof stepVal === 'number' && stepVal > 0 ? stepVal : 0.5;
		var inv = Math.round(1 / st);
		var fmt = typeof fmtVal === 'function' ? fmtVal : function (v) { return v.toFixed(1) + 'x'; };
		var isDis = Boolean(opts && opts.disabled);
		var isSub = Boolean(opts && opts.sub);
		var hasDraft = sliderDraft && typeof sliderDraft[cfgKey] === 'number';
		var raw = hasDraft ? sliderDraft[cfgKey] : (typeof cfg[cfgKey] === 'number' ? cfg[cfgKey] : Number(cfg[cfgKey]));
		var cur = Number.isFinite(raw) ? Math.max(lo, Math.min(hi, Math.round(raw * inv) / inv)) : fallbackVal;
		var pct = hi > lo ? Math.max(0, Math.min(100, ((cur - lo) / (hi - lo)) * 100)) : 0;
		var scheduleCommit = function (clamped, immediate) {
			var patch = {};
			patch[cfgKey] = clamped;
			pendingSliderRef.current[cfgKey] = clamped;
			if (typeof syncThemeAndFeatures === 'function') {
				try { syncThemeAndFeatures(patch); } catch (_) {}
			}
			if (sliderTimerRef.current[cfgKey]) {
				clearTimeout(sliderTimerRef.current[cfgKey]);
				sliderTimerRef.current[cfgKey] = null;
			}
			var commit = function () {
				sliderTimerRef.current[cfgKey] = null;
				if (!pendingSliderRef.current || Object.keys(pendingSliderRef.current).length === 0) return;
				if (typeof applyPatchRef.current === 'function') applyPatchRef.current({});
			};
			if (immediate) {
				commit();
			} else {
				setSliderDraft(function (prev) {
					var next = Object.assign({}, prev);
					next[cfgKey] = clamped;
					return next;
				});
				sliderTimerRef.current[cfgKey] = setTimeout(commit, 180);
			}
		};
		var setVal = function (next, immediate) {
			if (isDis || busy) return;
			var clamped = Math.max(lo, Math.min(hi, Math.round(next * inv) / inv));
			if (clamped === cur) return;
			scheduleCommit(clamped, Boolean(immediate));
		};
		return react.createElement('div', {
			className: isSub ? 'dtk-cfg-row dtk-cfg-row-sub' : 'dtk-cfg-row',
			style: isDis ? { opacity: 0.48 } : void 0,
			key: cfgKey
		},
			react.createElement('div', { style: { minWidth: 0 } },
				react.createElement('div', { style: { fontWeight: '600', fontSize: '12.5px' } }, t(labelKey)),
				descKey ? react.createElement('div', { style: { fontSize: '11.5px', color: 'var(--dsw-alias-label-tertiary)', marginTop: '2px', lineHeight: 1.4 } }, t(descKey)) : null
			),
			react.createElement('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '8px', flexShrink: 0 } },
				react.createElement('button', {
					type: 'button',
					className: 'dtk-cfg-step-btn',
					disabled: busy || isDis || cur <= lo,
					'aria-label': t(labelKey) + ' -',
					onClick: function () { setVal(cur - st, true); },
					style: { cursor: (busy || isDis || cur <= lo) ? 'not-allowed' : 'pointer', opacity: (busy || isDis || cur <= lo) ? 0.42 : 1 }
				}, '−'),
				react.createElement('input', {
					type: 'range',
					className: 'dtk-cfg-range',
					min: lo,
					max: hi,
					step: st,
					value: cur,
					disabled: busy || isDis,
					'aria-label': t(labelKey),
					onChange: function (e) { setVal(parseFloat(e.target.value), false); },
					style: { '--dtk-range-pct': pct.toFixed(1) + '%', cursor: (busy || isDis) ? 'not-allowed' : 'pointer', opacity: busy ? 0.65 : 1 }
				}),
				react.createElement('button', {
					type: 'button',
					className: 'dtk-cfg-step-btn',
					disabled: busy || isDis || cur >= hi,
					'aria-label': t(labelKey) + ' +',
					onClick: function () { setVal(cur + st, true); },
					style: { cursor: (busy || isDis || cur >= hi) ? 'not-allowed' : 'pointer', opacity: (busy || isDis || cur >= hi) ? 0.42 : 1 }
				}, '+'),
				react.createElement('span', {
					style: {
						minWidth: '42px', textAlign: 'right', fontSize: '12px', fontWeight: '700',
						fontVariantNumeric: 'tabular-nums', color: 'var(--atk-accent-link, var(--atk-accent, #1557B0))'
					}
				}, fmt(cur))
			)
		);
	};

	var presetPillStyle = function (active) {
		return {
			padding: '3px 10px', borderRadius: '999px', fontSize: '11px', fontWeight: '600',
			cursor: busy ? 'wait' : 'pointer',
			border: active ? '1px solid var(--atk-accent, #1557B0)' : '1px solid var(--dsw-alias-border-l2)',
			background: active ? 'var(--atk-accent-soft, rgba(21, 87, 176, 0.12))' : 'var(--dsw-alias-bg-layer-2)',
			color: active ? 'var(--atk-accent-link, var(--atk-accent, #1557B0))' : 'var(--dsw-alias-label-secondary)'
		};
	};

	var renderGroupCard = function (groupKey, title, subtitle, headerRight, children) {
		var isOpen = Boolean(openGroups[groupKey]);
		return react.createElement('div', { className: 'dtk-cfg-card', key: 'grp_' + groupKey },
			react.createElement('div', { className: 'dtk-cfg-card-hdr' },
				react.createElement('button', {
					type: 'button',
					'aria-expanded': isOpen,
					className: 'dtk-cfg-card-hdr-btn',
					onClick: function () { toggleGroup(groupKey); }
				},
					react.createElement('span', {
						className: 'dtk-cfg-card-icon',
						'aria-hidden': 'true',
						dangerouslySetInnerHTML: { __html: GROUP_ICONS[groupKey] || '' }
					}),
					react.createElement('div', { style: { minWidth: 0, flex: 1 } },
						react.createElement('div', { style: { fontWeight: '700', fontSize: '13px', lineHeight: 1.25 } }, title),
						subtitle ? react.createElement('div', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-tertiary)', marginTop: '1px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } }, subtitle) : null
					)
				),
				react.createElement('div', { className: 'dtk-cfg-card-hdr-actions' },
					headerRight || null,
					react.createElement('button', {
						type: 'button',
						tabIndex: -1,
						'aria-hidden': 'true',
						className: 'dtk-cfg-chevron-btn',
						onClick: function () { toggleGroup(groupKey); }
					},
						react.createElement('span', {
							className: 'dtk-cfg-chevron',
							'data-open': isOpen ? '1' : '0',
							dangerouslySetInnerHTML: { __html: CHEVRON_SVG }
						})
					)
				)
			),
			react.createElement('div', {
				className: 'dtk-cfg-body-wrap',
				'data-open': isOpen ? '1' : '0',
				'aria-hidden': !isOpen ? 'true' : void 0,
				ref: function (el) { if (el) { try { el.inert = !isOpen; } catch (_) {} } }
			},
				react.createElement('div', { className: 'dtk-cfg-body-inner' },
					react.createElement('div', { className: 'dtk-cfg-body-pad' }, children)
				)
			)
		);
	};

	var curDepthRaw = (sliderDraft && typeof sliderDraft.paletteDepth === 'number')
		? sliderDraft.paletteDepth
		: (typeof cfg.paletteDepth === 'number' ? cfg.paletteDepth : 1.0);
	var curDepthPct = Math.round(Math.max(0.2, Math.min(1.5, curDepthRaw)) * 100) + '%';

	var themeGrid = react.createElement('div', {
		style: { padding: '10px 0 12px', borderBottom: '1px solid var(--dsw-alias-border-l1, rgba(15, 23, 42, 0.06))' }
	},
		react.createElement('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' } },
			react.createElement('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' } },
				isCustomMix ? react.createElement('span', { className: 'dtk-cfg-pill-badge' }, t('cfgMixCustomBadge')) : null,
				isCustomMix ? react.createElement('button', {
					type: 'button',
					disabled: busy,
					className: 'dtk-btn-interactive',
					onClick: function () { if (!busy) applyPatch({ ambientTheme: 'follow', stageDecorTheme: 'follow', iconTheme: 'follow' }); },
					style: {
						padding: '2px 9px', borderRadius: '999px', fontSize: '11px', fontWeight: '600',
						cursor: busy ? 'wait' : 'pointer',
						border: '1px solid var(--dsw-alias-border-l2, rgba(15, 23, 42, 0.14))',
						background: 'var(--dsw-alias-bg-layer-2)',
						color: 'var(--dsw-alias-label-secondary)'
					}
				}, t('cfgMixResetFollow')) : null
			),
			react.createElement('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '6px' } },
				react.createElement('button', {
					type: 'button',
					disabled: busy,
					'aria-pressed': isPaletteOnly,
					className: 'dtk-btn-interactive',
					onClick: function () { if (!busy && !isPaletteOnly) applyPatch({ ambientFx: false, eqDock: false, composerDecor: false, sidebarEq: false, workspaceVinyl: false, playStopBtn: false }); },
					style: presetPillStyle(isPaletteOnly)
				}, t('cfgPresetPaletteOnly')),
				react.createElement('button', {
					type: 'button',
					disabled: busy,
					'aria-pressed': isAllFxOn,
					className: 'dtk-btn-interactive',
					onClick: function () { if (!busy && !isAllFxOn) applyPatch({ ambientFx: true, eqDock: true, stageActors: true, stageWeather: true, composerDecor: true, composerTopArt: true, composerCornerArt: true, sidebarEq: true, sidebarEqAnim: true, workspaceVinyl: true, playStopBtn: true, playBtnPulse: true }); },
					style: presetPillStyle(isAllFxOn)
				}, t('cfgPresetAllFx'))
			)
		),
		react.createElement('div', {
			style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(172px, 1fr))', gap: '8px' }
		},
			themesList.map(function (th) {
				var active = (cfg.themeId || 'crimson-vinyl') === th.id;
				var cardBorderAccent = isDarkMode
					? ((th.dark && (th.dark.accent || th.dark.accentLink)) || '#74ACFA')
					: ((th.light && th.light.accent) || '#1557B0');
				var cardTitleAccent = isDarkMode
					? 'color-mix(in srgb, ' + ((th.dark && (th.dark.accentLink || th.dark.accentHover || th.dark.accent)) || '#8AB4F8') + ' 58%, #FFFFFF)'
					: ((th.light && th.light.accent) || '#1557B0');
				return react.createElement('button', {
					key: th.id,
					type: 'button',
					disabled: busy,
					onClick: function () {
						if (busy) return;
						if (!active || isCustomMix) {
							applyPatch({ themeId: th.id, ambientTheme: 'follow', stageDecorTheme: 'follow', iconTheme: 'follow' });
						}
					},
					className: 'dtk-theme-card',
					'data-active': active ? '1' : '0',
					style: {
						display: 'flex', alignItems: 'center', gap: '9px', textAlign: 'left',
						padding: '9px 11px', borderRadius: '8px', cursor: 'pointer',
						border: active ? ('1.5px solid ' + cardBorderAccent) : '1px solid var(--dsw-alias-border-l2, rgba(15, 23, 42, 0.12))',
						background: active ? 'var(--atk-accent-soft, rgba(21, 87, 176, 0.10))' : 'var(--dsw-alias-bg-layer-2, rgba(15, 23, 42, 0.02))',
						color: 'var(--dsw-alias-label-primary)'
					}
				},
					th.iconSvg
						? react.createElement('span', {
							className: 'dtk-theme-card-icon',
							style: { width: '20px', height: '20px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
							dangerouslySetInnerHTML: { __html: typeof dtkScopeSvgIds === 'function' ? dtkScopeSvgIds(th.iconSvg, 'dtk_cfg_' + th.id) : th.iconSvg }
						})
						: react.createElement('span', {
							className: 'dtk-theme-card-icon',
							style: { width: '20px', height: '20px', borderRadius: '50%', border: '1.5px dashed var(--dsw-alias-border-l3)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: '11px', flexShrink: 0 }
						}, '○'),
					react.createElement('div', { style: { minWidth: 0, flex: 1 } },
						react.createElement('div', { style: { fontWeight: '700', fontSize: '12.5px', color: active ? cardTitleAccent : 'var(--dsw-alias-label-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } }, getThemeShortName(th)),
						react.createElement('div', { style: { fontSize: '10.5px', color: 'var(--dsw-alias-label-tertiary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: '1px' } }, (th.id === 'native' ? nativeCardMeta.description : (t('themeDesc_' + th.id) !== ('themeDesc_' + th.id) ? t('themeDesc_' + th.id) : th.description)))
					)
				);
			})
		)
	);

	return react.createElement('div', { 'data-dtk-config-card': '1', className: 'dtk-cfg-root' },
		saveErr ? react.createElement('div', {
			role: 'status',
			'aria-live': 'polite',
			style: {
				padding: '8px 12px', borderRadius: '8px', fontSize: '12px',
				color: 'var(--atk-accent-link, var(--atk-accent, #1557B0))',
				background: 'color-mix(in srgb, var(--atk-accent, #1557B0) 10%, transparent)',
				border: '1px solid color-mix(in srgb, var(--atk-accent, #1557B0) 28%, transparent)'
			}
		}, saveErr) : null,

		/* 1. 主题与配色（默认展开，内置显眼的配色深浅调整条） */
		renderGroupCard(
			'appearance',
			t('cfgThemeLabel'),
			t('cfgThemeDesc'),
			react.createElement('span', { className: 'dtk-cfg-pill-badge' }, getThemeShortName(activeThemeObj) + ' · ' + curDepthPct),
			[
				react.createElement('div', { key: 'themeGrid' }, themeGrid),
				renderRangeRow('cfgPaletteDepthLabel', 'cfgPaletteDepthDesc', 'paletteDepth', 1.0, 0.2, 1.5, 0.1, function (v) { return Math.round(v * 100) + '%'; }),
				react.createElement('div', { className: 'dtk-cfg-row', key: 'appearance' },
					react.createElement('div', null,
						react.createElement('div', { style: { fontWeight: '600', fontSize: '12.5px' } }, t('cfgAppearanceLabel')),
						react.createElement('div', { style: { fontSize: '11.5px', color: 'var(--dsw-alias-label-tertiary)', marginTop: '2px' } }, t('cfgAppearanceDesc'))
					),
					react.createElement(SegmentedControl, {
						disabled: busy,
						value: (cfg.appearance === 'light' || cfg.appearance === 'dark') ? cfg.appearance : 'auto',
						items: [['light', t('themeLight')], ['dark', t('themeDark')], ['auto', t('themeAuto')]],
						onChange: function (v) { if (!busy) applyPatch({ appearance: v }); }
					})
				),
				react.createElement('div', { className: 'dtk-cfg-row', key: 'contrast' },
					react.createElement('div', null,
						react.createElement('div', { style: { fontWeight: '600', fontSize: '12.5px' } }, t('cfgContrastLabel')),
						react.createElement('div', { style: { fontSize: '11.5px', color: 'var(--dsw-alias-label-tertiary)', marginTop: '2px' } }, t('cfgContrastDesc'))
					),
					react.createElement(SegmentedControl, {
						disabled: busy,
						value: cfg.contrast === 'strong' ? 'strong' : 'default',
						items: [['default', t('contrastDefault')], ['strong', t('contrastStrong')]],
						onChange: function (v) { if (!busy) applyPatch({ contrast: v }); }
					})
				)
			]
		),

		/* 2. 全屏主题氛围飘落（默认展开，支持一键折叠） */
		renderGroupCard(
			'ambient',
			t('cfgAmbientFx'),
			t('cfgAmbientFxDesc'),
			react.createElement('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '8px' } },
				renderSlotSelect('ambientTheme', t('cfgAmbientFx')),
				toggleBtn(cfg.ambientFx !== false, function () { applyPatch({ ambientFx: cfg.ambientFx === false }); }, t('cfgAmbientFx'))
			),
			[
				renderRangeRow('cfgDensity', null, 'ambientDensity', 2.5, 0.5, 5.0, 0.5, null, { disabled: ambientOff }),
				renderRangeRow('cfgScale', null, 'ambientScale', 2.5, 0.5, 5.0, 0.5, null, { disabled: ambientOff }),
				renderRangeRow('cfgSpeed', null, 'ambientSpeed', 1.0, 0, 5.0, 0.5, null, { disabled: ambientOff }),
				renderRangeRow('cfgOpacity', null, 'ambientOpacity', 0.6, 0.1, 1.0, 0.1, function (v) { return Math.round(v * 100) + '%'; }, { disabled: ambientOff })
			]
		),

		/* 3. 输入框舞台与边饰（默认收起） */
		renderGroupCard(
			'stage',
			t('cfgStageDecorGroup'),
			t('cfgComposerDecorDesc'),
			react.createElement('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '8px' } },
				renderSlotSelect('stageDecorTheme', t('cfgStageDecorGroup')),
				toggleBtn(
					!stageSlotNone && (cfg.eqDock !== false || cfg.composerDecor !== false),
					function () {
						var nextOn = !(cfg.eqDock !== false || cfg.composerDecor !== false);
						applyPatch({ eqDock: nextOn, composerDecor: nextOn });
					},
					t('cfgStageDecorGroup'),
					stageSlotNone
				)
			),
			[
				renderToggleRow('cfgEqDock', 'cfgEqDockDesc', 'eqDock', true, { disabled: stageSlotNone }),
				renderToggleRow('cfgStageActors', 'cfgStageActorsDesc', 'stageActors', true, { sub: true, disabled: dockOff }),
				renderToggleRow('cfgStageWeather', 'cfgStageWeatherDesc', 'stageWeather', true, { sub: true, disabled: dockOff }),
				renderToggleRow('cfgComposerDecor', 'cfgComposerDecorDesc', 'composerDecor', true, { disabled: stageSlotNone }),
				renderToggleRow('cfgComposerTopArt', 'cfgComposerTopArtDesc', 'composerTopArt', true, { sub: true, disabled: decorOff }),
				renderToggleRow('cfgComposerCornerArt', 'cfgComposerCornerArtDesc', 'composerCornerArt', true, { sub: true, disabled: decorOff })
			]
		),

		/* 4. 侧栏与交互图标（默认收起） */
		renderGroupCard(
			'icons',
			t('cfgIconSlotGroup'),
			t('cfgSidebarEqDesc'),
			react.createElement('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '8px' } },
				renderSlotSelect('iconTheme', t('cfgIconSlotGroup')),
				toggleBtn(
					!iconSlotNone && (cfg.sidebarEq !== false || cfg.workspaceVinyl !== false || cfg.playStopBtn !== false),
					function () {
						var nextOn = !(cfg.sidebarEq !== false || cfg.workspaceVinyl !== false || cfg.playStopBtn !== false);
						applyPatch({ sidebarEq: nextOn, workspaceVinyl: nextOn, playStopBtn: nextOn });
					},
					t('cfgIconSlotGroup'),
					iconSlotNone
				)
			),
			[
				renderToggleRow('cfgSidebarEq', 'cfgSidebarEqDesc', 'sidebarEq', true, { disabled: iconSlotNone }),
				renderToggleRow('cfgSidebarEqAnim', 'cfgSidebarEqAnimDesc', 'sidebarEqAnim', true, { sub: true, disabled: sidebarEqOff }),
				renderToggleRow('cfgWorkspaceVinyl', 'cfgWorkspaceVinylDesc', 'workspaceVinyl', true, { disabled: iconSlotNone }),
				renderToggleRow('cfgPlayStopBtn', 'cfgPlayStopBtnDesc', 'playStopBtn', true, { disabled: iconSlotNone }),
				react.createElement('div', {
					className: 'dtk-cfg-row dtk-cfg-row-sub',
					style: playBtnOff ? { opacity: 0.48 } : void 0,
					key: 'playBtnStyle'
				},
					react.createElement('div', { style: { fontWeight: '600', fontSize: '12.5px' } }, t('cfgPlayBtnStyle')),
					react.createElement(SegmentedControl, {
						disabled: busy || playBtnOff,
						value: (cfg.playBtnStyle === 'plane' || cfg.playBtnStyle === 'vinyl') ? cfg.playBtnStyle : 'arrow',
						items: [['arrow', t('cfgPlayBtnStyleArrow')], ['plane', t('cfgPlayBtnStylePlane')], ['vinyl', t('cfgPlayBtnStyleVinyl')]],
						onChange: function (v) { if (!busy && !playBtnOff) applyPatch({ playBtnStyle: v }); }
					})
				),
				renderToggleRow('cfgPlayBtnPulse', 'cfgPlayBtnPulseDesc', 'playBtnPulse', true, { sub: true, disabled: playBtnOff })
			]
		),

		/* 5. 统计与遥测（默认收起） */
		renderGroupCard(
			'info',
			t('cfgInfoGroup'),
			t('cfgStatsDesc'),
			toggleBtn(
				cfg.statsEnabled !== false || cfg.capsuleEnabled !== false,
				function () {
					var nextOn = !(cfg.statsEnabled !== false || cfg.capsuleEnabled !== false);
					applyPatch({ statsEnabled: nextOn, capsuleEnabled: nextOn });
				},
				t('cfgInfoGroup')
			),
			[
				renderToggleRow('cfgStatsLabel', 'cfgStatsDesc', 'statsEnabled', true),
				react.createElement('div', { className: 'dtk-cfg-row', key: 'statsRefreshSec' },
					react.createElement('div', null,
						react.createElement('div', { style: { fontWeight: '600', fontSize: '12.5px' } }, t('cfgRefreshLabel')),
						react.createElement('div', { style: { fontSize: '11.5px', color: 'var(--dsw-alias-label-tertiary)', marginTop: '2px' } }, t('cfgRefreshDesc'))
					),
					react.createElement(SegmentedControl, {
						disabled: busy,
						value: typeof cfg.statsRefreshSec === 'number' ? cfg.statsRefreshSec : 180,
						items: [[60, t('refresh1m')], [180, t('refresh3m')], [300, t('refresh5m')], [600, t('refresh10m')], [1800, t('refresh30m')], [0, t('refreshManual')]],
						onChange: function (v) { if (!busy) applyPatch({ statsRefreshSec: v }); }
					})
				),
				renderToggleRow('cfgPillLabel', 'cfgPillDesc', 'capsuleEnabled', true)
			]
		),

		/* 6. 性能、音效与版本（默认收起） */
		renderGroupCard(
			'compat',
			t('cfgCompatGroup'),
			t('cfgVersionLabel') + ' · v' + PLUGIN_VERSION,
			react.createElement('span', { className: 'dtk-cfg-pill-badge' }, 'v' + PLUGIN_VERSION),
			[
				renderToggleRow('cfgLowSpecMode', 'cfgLowSpecModeDesc', 'lowSpecMode', false),
				react.createElement('div', { className: 'dtk-cfg-row', key: 'soundEnabled' },
					react.createElement('div', null,
						react.createElement('div', { style: { fontWeight: '600', fontSize: '12.5px' } }, t('cfgSoundLabel')),
						react.createElement('div', { style: { fontSize: '11.5px', color: 'var(--dsw-alias-label-tertiary)', marginTop: '2px' } }, t('cfgSoundDesc'))
					),
					react.createElement('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '8px' } },
						react.createElement('button', {
							type: 'button',
							className: 'dtk-btn-interactive',
							onClick: function () { playDtkCompletionChime(); },
							style: {
								padding: '4px 10px', borderRadius: '999px', fontSize: '11.5px', cursor: 'pointer',
								border: '1px solid var(--dsw-alias-border-l2)', background: 'var(--dsw-alias-bg-layer-2)',
								color: 'var(--dsw-alias-label-secondary)'
							}
						}, t('cfgSoundTest')),
						toggleBtn(Boolean(cfg.soundEnabled), function () { applyPatch({ soundEnabled: !cfg.soundEnabled }); }, t('cfgSoundLabel'))
					)
				),
				renderToggleRow('cfgAutoUpdLabel', 'cfgAutoUpdDesc', 'autoUpdateCheck', true),
				react.createElement('div', { className: 'dtk-cfg-row', key: 'versionRow' },
					react.createElement('div', null,
						react.createElement('div', { style: { fontWeight: '600', fontSize: '12.5px' } }, t('cfgVersionLabel') + ' · v' + PLUGIN_VERSION),
						react.createElement('div', { style: { fontSize: '11.5px', color: (upd && upd.hasUpdate) ? 'var(--atk-accent-link, var(--atk-accent, #1557B0))' : 'var(--dsw-alias-label-tertiary)', marginTop: '2px' } },
							updBusy ? t('updateChecking') : (upd && upd.hasUpdate ? fmtTpl(t('updateBanner'), { latest: upd.latestVersion, current: upd.currentVersion }) : t('updateLatest'))
						)
					),
					react.createElement('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
						react.createElement('button', {
							type: 'button',
							disabled: updBusy,
							className: 'dtk-btn-interactive',
							onClick: function () { if (!updBusy) checkUpd(true); },
							style: { minWidth: '82px', padding: '5px 11px', borderRadius: '8px', fontSize: '12px', cursor: updBusy ? 'wait' : 'pointer', opacity: updBusy ? 0.65 : 1, border: '1px solid var(--dsw-alias-border-l2)', background: 'var(--dsw-alias-bg-layer-2)', color: 'var(--dsw-alias-label-secondary)' }
						}, updBusy ? t('updateChecking') : t('checkUpdate')),
						curUrl ? react.createElement('button', {
							type: 'button',
							className: 'dtk-btn-interactive',
							onClick: function () {
								if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
									navigator.clipboard.writeText(curUrl).then(function () { if (!mountedRef.current) return; setCopied(t('copiedOk')); if (copyTimerRef.current) clearTimeout(copyTimerRef.current); copyTimerRef.current = setTimeout(function () { if (mountedRef.current) setCopied(''); }, 2000); }).catch(function () {});
								}
							},
							style: { padding: '5px 11px', borderRadius: '8px', fontSize: '12px', cursor: 'pointer', border: '1px solid var(--dsw-alias-border-l2)', background: 'var(--dsw-alias-bg-layer-2)', color: 'var(--dsw-alias-label-secondary)' }
						}, copied || t('copyPkgUrl')) : null,
						react.createElement('button', {
							type: 'button',
							className: 'dtk-btn-interactive',
							onClick: function () { downloadDiagLog(''); },
							style: { padding: '5px 11px', borderRadius: '8px', fontSize: '12px', cursor: 'pointer', border: '1px solid var(--dsw-alias-border-l2)', background: 'var(--dsw-alias-bg-layer-2)', color: 'var(--dsw-alias-label-secondary)' }
						}, t('exportDiag'))
					)
				)
			]
		)
	);
}

function PluginBundleConfigCard(props) {
	try {
		return PluginBundleConfigCardInner(props);
	} catch (_) {
		return null;
	}
}
