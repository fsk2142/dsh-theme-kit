/*
 * dsh-theme-kit — 插件详情页配置卡（plugins.bundle.config 槽位）
 *
 * 职责：
 * - 提供 5 套内置主题 + 官方原版可视化选择器（含每套主题 SVG 图标与实时预览）
 * - 提供浅色/深色/跟随宿主极性切换、9 项独立视觉/遥测开关、粒子密度/速度调节、统计刷新频率
 * - 提供完成提示音试听、版本检测、更新链接复制与本地诊断日志导出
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
	var sliderTimerRef = react.useRef({});
	var pendingSliderRef = react.useRef({});
	var cfgRef = react.useRef(cfg);
	cfgRef.current = cfg;
	var applyPatchRef = react.useRef(null);
	react.useEffect(function () {
		return function () {
			var tm = sliderTimerRef.current || {};
			Object.keys(tm).forEach(function (k) { if (tm[k]) clearTimeout(tm[k]); });
			sliderTimerRef.current = {};
			var pend = pendingSliderRef.current;
			var pKeys = pend ? Object.keys(pend) : [];
			pendingSliderRef.current = {};
			if (pKeys.length > 0 && typeof fetch === 'function') {
				try {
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
		var mergedPatch = Object.assign({}, pendingSliderRef.current || {}, patch || {});
		pendingSliderRef.current = {};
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

	var rowCss = {
		display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '16px',
		padding: '10px 0', borderBottom: '1px solid var(--dsw-alias-border-l1, #ECECEF)'
	};
	var groupHdrCss = {
		fontSize: '12px', fontWeight: '700', color: 'var(--atk-accent, #EC4141)',
		marginTop: '14px', marginBottom: '4px', letterSpacing: '0.2px'
	};
	var toggleBtn = function (on, onClick, ariaLabel, isDisabled) {
		var dis = Boolean(busy || isDisabled);
		return react.createElement('button', {
			type: 'button',
			role: 'switch',
			className: 'dtk-ios-switch',
			'aria-checked': on,
			'aria-label': ariaLabel || (on ? 'ON' : 'OFF'),
			disabled: dis,
			onClick: function () { if (!dis) onClick(); },
			style: {
				cursor: busy ? 'wait' : (isDisabled ? 'not-allowed' : 'pointer'),
				opacity: dis ? 0.55 : 1,
				background: on ? 'var(--atk-accent, #EC4141)' : 'var(--dsw-alias-bg-layer-3, #D6CFCB)'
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
				style: { transform: on ? 'translateX(16px)' : 'translateX(0px)' }
			})
		);
	};
	var subRowStyle = function (isDisabled) {
		return Object.assign({}, rowCss, {
			paddingLeft: '14px',
			marginLeft: '4px',
			borderLeft: '2px solid var(--dsw-alias-border-l2, #E6E2DF)',
			opacity: isDisabled ? 0.48 : 1,
			transition: 'opacity 0.16s ease'
		});
	};
	var renderToggleRow = function (labelKey, descKey, cfgKey, defaultOn, opts) {
		var isOn = defaultOn ? (cfg[cfgKey] !== false) : Boolean(cfg[cfgKey]);
		var isSub = Boolean(opts && opts.sub);
		var isDis = Boolean(opts && opts.disabled);
		return react.createElement('div', { style: isSub ? subRowStyle(isDis) : rowCss, key: cfgKey },
			react.createElement('div', null,
				react.createElement('div', { style: { fontWeight: '600' } }, t(labelKey)),
				react.createElement('div', { style: { fontSize: '11.5px', color: 'var(--dsw-alias-label-tertiary)', marginTop: '2px' } }, t(descKey))
			),
			toggleBtn(isOn, function () {
				var p = {};
				p[cfgKey] = !isOn;
				applyPatch(p);
			}, t(labelKey), isDis)
		);
	};

	var themesList = (Array.isArray(DTK_THEMES) ? DTK_THEMES : []).concat([{
		id: 'native',
		name: t('themeNative'),
		description: t('themeNativeDesc'),
		iconSvg: ''
	}]);

	var themeCards = react.createElement('div', {
		style: { padding: '10px 0 12px', borderBottom: '1px solid var(--dsw-alias-border-l1, #ECECEF)' }
	},
		react.createElement('div', { style: { fontWeight: '600', marginBottom: '2px' } }, t('cfgThemeLabel')),
		react.createElement('div', { style: { fontSize: '11.5px', color: 'var(--dsw-alias-label-tertiary)', marginBottom: '10px' } }, t('cfgThemeDesc')),
		react.createElement('div', {
			style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))', gap: '8px' }
		},
			themesList.map(function (th) {
				var active = (cfg.themeId || 'crimson-vinyl') === th.id;
				var accent = (th.light && th.light.accent) || 'var(--dsw-alias-brand-primary, #1A73E8)';
				return react.createElement('button', {
					key: th.id,
					type: 'button',
					disabled: busy,
					onClick: function () { if (!busy && !active) applyPatch({ themeId: th.id }); },
					className: 'dtk-theme-card',
					'data-active': active ? '1' : '0',
					style: {
						display: 'flex', alignItems: 'center', gap: '9px', textAlign: 'left',
						padding: '9px 11px', borderRadius: '10px', cursor: 'pointer',
						border: active ? ('1.5px solid ' + accent) : '1px solid var(--dsw-alias-border-l2)',
						background: active ? 'var(--atk-accent-soft, rgba(236,65,65,0.10))' : 'var(--dsw-alias-bg-layer-1)',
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
						react.createElement('div', { style: { fontWeight: '700', fontSize: '12.5px', color: active ? accent : 'var(--dsw-alias-label-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } }, (t('themeName_' + th.id) !== ('themeName_' + th.id) ? t('themeName_' + th.id) : th.name)),
						react.createElement('div', { style: { fontSize: '10.5px', color: 'var(--dsw-alias-label-tertiary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: '1px' } }, (t('themeDesc_' + th.id) !== ('themeDesc_' + th.id) ? t('themeDesc_' + th.id) : th.description))
					)
				);
			})
		)
	);

	var curUrl = (upd && (upd.downloadUrl || upd.releaseUrl)) || '';
	applyPatchRef.current = applyPatch;
	var topFxKeys = ['ambientFx', 'eqDock', 'composerDecor', 'sidebarEq', 'workspaceVinyl', 'playStopBtn'];
	var fxKeys = ['ambientFx', 'eqDock', 'stageActors', 'stageWeather', 'composerDecor', 'composerTopArt', 'composerCornerArt', 'sidebarEq', 'sidebarEqAnim', 'workspaceVinyl', 'playStopBtn', 'playBtnPulse'];
	var isPaletteOnly = topFxKeys.every(function (k) { return cfg[k] === false; });
	var isAllFxOn = fxKeys.every(function (k) { return cfg[k] !== false; });
	var ambientOff = cfg.ambientFx === false;
	var dockOff = cfg.eqDock === false;
	var decorOff = cfg.composerDecor === false;
	var sidebarEqOff = cfg.sidebarEq === false;
	var playBtnOff = cfg.playStopBtn === false;
	var presetPillStyle = function (active) {
		return {
			padding: '3px 9px', borderRadius: '999px', fontSize: '11px', fontWeight: '600',
			cursor: busy ? 'wait' : 'pointer',
			border: active ? '1px solid var(--atk-accent, #EC4141)' : '1px solid var(--dsw-alias-border-l2)',
			background: active ? 'var(--atk-accent-soft, rgba(236,65,65,0.12))' : 'var(--dsw-alias-bg-layer-2)',
			color: active ? 'var(--atk-accent, #EC4141)' : 'var(--dsw-alias-label-secondary)'
		};
	};

	return react.createElement('div', { 'data-dtk-config-card': '1', style: { fontSize: '13px', color: 'var(--dsw-alias-label-primary)' } },
		saveErr ? react.createElement('div', {
			role: 'status',
			'aria-live': 'polite',
			style: {
				marginBottom: '10px', padding: '8px 12px', borderRadius: '8px', fontSize: '12px',
				color: 'var(--atk-accent, #EC4141)',
				background: 'color-mix(in srgb, var(--atk-accent, #EC4141) 10%, transparent)',
				border: '1px solid color-mix(in srgb, var(--atk-accent, #EC4141) 30%, transparent)'
			}
		}, saveErr) : null,
		themeCards,
		react.createElement('div', { style: rowCss },
			react.createElement('div', null,
				react.createElement('div', { style: { fontWeight: '600' } }, t('cfgAppearanceLabel')),
				react.createElement('div', { style: { fontSize: '11.5px', color: 'var(--dsw-alias-label-tertiary)', marginTop: '2px' } }, t('cfgAppearanceDesc'))
			),
			react.createElement(SegmentedControl, {
				disabled: busy,
				value: (cfg.appearance === 'light' || cfg.appearance === 'dark') ? cfg.appearance : 'auto',
				items: [['light', t('themeLight')], ['dark', t('themeDark')], ['auto', t('themeAuto')]],
				onChange: function (v) { if (!busy) applyPatch({ appearance: v }); }
			})
		),
		react.createElement('div', { style: rowCss },
			react.createElement('div', null,
				react.createElement('div', { style: { fontWeight: '600' } }, t('cfgContrastLabel')),
				react.createElement('div', { style: { fontSize: '11.5px', color: 'var(--dsw-alias-label-tertiary)', marginTop: '2px' } }, t('cfgContrastDesc'))
			),
			react.createElement(SegmentedControl, {
				disabled: busy,
				value: cfg.contrast === 'strong' ? 'strong' : 'default',
				items: [['default', t('contrastDefault')], ['strong', t('contrastStrong')]],
				onChange: function (v) { if (!busy) applyPatch({ contrast: v }); }
			})
		),
		react.createElement('div', { style: Object.assign({}, groupHdrCss, { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }) },
			react.createElement('span', null, t('cfgFxGroup')),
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
		renderToggleRow('cfgAmbientFx', 'cfgAmbientFxDesc', 'ambientFx', true),
		(function () {
			var renderStepSlider = function (labelKey, cfgKey, fallbackVal, minVal, maxVal, stepVal, fmtVal) {
				var lo = typeof minVal === 'number' ? minVal : 0.5;
				var hi = typeof maxVal === 'number' ? maxVal : 5.0;
				var st = typeof stepVal === 'number' && stepVal > 0 ? stepVal : 0.5;
				var inv = Math.round(1 / st);
				var fmt = typeof fmtVal === 'function' ? fmtVal : function (v) { return v.toFixed(1) + 'x'; };
				var hasDraft = sliderDraft && typeof sliderDraft[cfgKey] === 'number';
				var raw = hasDraft ? sliderDraft[cfgKey] : (typeof cfg[cfgKey] === 'number' ? cfg[cfgKey] : Number(cfg[cfgKey]));
				var cur = Number.isFinite(raw) ? Math.max(lo, Math.min(hi, Math.round(raw * inv) / inv)) : fallbackVal;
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
					if (ambientOff) return;
					if (immediate && busy) return;
					var clamped = Math.max(lo, Math.min(hi, Math.round(next * inv) / inv));
					if (clamped === cur) return;
					scheduleCommit(clamped, Boolean(immediate));
				};
				var stepBtnStyle = function (btnDis) {
					return {
						width: '24px', height: '24px', borderRadius: '6px', padding: 0,
						display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
						fontSize: '13px', fontWeight: '700', lineHeight: 1,
						cursor: btnDis ? 'not-allowed' : 'pointer',
						opacity: btnDis ? 0.45 : 1,
						border: '1px solid var(--dsw-alias-border-l2)',
						background: 'var(--dsw-alias-bg-layer-2)',
						color: 'var(--dsw-alias-label-primary)'
					};
				};
				return react.createElement('div', { style: subRowStyle(ambientOff), key: cfgKey },
					react.createElement('div', { style: { fontWeight: '600' } }, t(labelKey)),
					react.createElement('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '8px' } },
						react.createElement('button', {
							type: 'button',
							disabled: busy || ambientOff || cur <= lo,
							'aria-label': t(labelKey) + ' -',
							onClick: function () { setVal(cur - st, true); },
							style: stepBtnStyle(busy || ambientOff || cur <= lo)
						}, '−'),
						react.createElement('input', {
							type: 'range',
							min: lo,
							max: hi,
							step: st,
							value: cur,
							disabled: ambientOff,
							'aria-label': t(labelKey),
							onChange: function (e) { setVal(parseFloat(e.target.value), false); },
							style: { width: '116px', accentColor: 'var(--atk-accent, #EC4141)', cursor: ambientOff ? 'not-allowed' : 'pointer' }
						}),
						react.createElement('button', {
							type: 'button',
							disabled: busy || ambientOff || cur >= hi,
							'aria-label': t(labelKey) + ' +',
							onClick: function () { setVal(cur + st, true); },
							style: stepBtnStyle(busy || ambientOff || cur >= hi)
						}, '+'),
						react.createElement('span', {
							style: {
								minWidth: '40px', textAlign: 'right', fontSize: '12px', fontWeight: '700',
								fontVariantNumeric: 'tabular-nums', color: 'var(--atk-accent, #EC4141)'
							}
						}, fmt(cur))
					)
				);
			};
			return [
				renderStepSlider('cfgDensity', 'ambientDensity', 2.5, 0.5, 5.0, 0.5),
				renderStepSlider('cfgScale', 'ambientScale', 2.5, 0.5, 5.0, 0.5),
				renderStepSlider('cfgSpeed', 'ambientSpeed', 1.0, 0, 5.0, 0.5),
				renderStepSlider('cfgOpacity', 'ambientOpacity', 0.6, 0.1, 1.0, 0.1, function (v) { return Math.round(v * 100) + '%'; })
			];
		})(),
		renderToggleRow('cfgEqDock', 'cfgEqDockDesc', 'eqDock', true),
		renderToggleRow('cfgStageActors', 'cfgStageActorsDesc', 'stageActors', true, { sub: true, disabled: dockOff }),
		renderToggleRow('cfgStageWeather', 'cfgStageWeatherDesc', 'stageWeather', true, { sub: true, disabled: dockOff }),
		renderToggleRow('cfgComposerDecor', 'cfgComposerDecorDesc', 'composerDecor', true),
		renderToggleRow('cfgComposerTopArt', 'cfgComposerTopArtDesc', 'composerTopArt', true, { sub: true, disabled: decorOff }),
		renderToggleRow('cfgComposerCornerArt', 'cfgComposerCornerArtDesc', 'composerCornerArt', true, { sub: true, disabled: decorOff }),
		renderToggleRow('cfgSidebarEq', 'cfgSidebarEqDesc', 'sidebarEq', true),
		renderToggleRow('cfgSidebarEqAnim', 'cfgSidebarEqAnimDesc', 'sidebarEqAnim', true, { sub: true, disabled: sidebarEqOff }),
		renderToggleRow('cfgWorkspaceVinyl', 'cfgWorkspaceVinylDesc', 'workspaceVinyl', true),
		renderToggleRow('cfgPlayStopBtn', 'cfgPlayStopBtnDesc', 'playStopBtn', true),
		react.createElement('div', { style: subRowStyle(playBtnOff) },
			react.createElement('div', { style: { fontWeight: '600' } }, t('cfgPlayBtnStyle')),
			react.createElement(SegmentedControl, {
				disabled: busy || playBtnOff,
				value: (cfg.playBtnStyle === 'plane' || cfg.playBtnStyle === 'vinyl') ? cfg.playBtnStyle : 'arrow',
				items: [['arrow', t('cfgPlayBtnStyleArrow')], ['plane', t('cfgPlayBtnStylePlane')], ['vinyl', t('cfgPlayBtnStyleVinyl')]],
				onChange: function (v) { if (!busy && !playBtnOff) applyPatch({ playBtnStyle: v }); }
			})
		),
		renderToggleRow('cfgPlayBtnPulse', 'cfgPlayBtnPulseDesc', 'playBtnPulse', true, { sub: true, disabled: playBtnOff }),
		react.createElement('div', { style: groupHdrCss }, t('cfgInfoGroup')),
		renderToggleRow('cfgStatsLabel', 'cfgStatsDesc', 'statsEnabled', true),
		react.createElement('div', { style: rowCss },
			react.createElement('div', null,
				react.createElement('div', { style: { fontWeight: '600' } }, t('cfgRefreshLabel')),
				react.createElement('div', { style: { fontSize: '11.5px', color: 'var(--dsw-alias-label-tertiary)', marginTop: '2px' } }, t('cfgRefreshDesc'))
			),
			react.createElement(SegmentedControl, {
				disabled: busy,
				value: typeof cfg.statsRefreshSec === 'number' ? cfg.statsRefreshSec : 180,
				items: [[60, t('refresh1m')], [180, t('refresh3m')], [300, t('refresh5m')], [600, t('refresh10m')], [1800, t('refresh30m')], [0, t('refreshManual')]],
				onChange: function (v) { if (!busy) applyPatch({ statsRefreshSec: v }); }
			})
		),
		renderToggleRow('cfgPillLabel', 'cfgPillDesc', 'capsuleEnabled', true),
		react.createElement('div', { style: groupHdrCss }, t('cfgCompatGroup')),
		renderToggleRow('cfgLowSpecMode', 'cfgLowSpecModeDesc', 'lowSpecMode', false),
		react.createElement('div', { style: rowCss },
			react.createElement('div', null,
				react.createElement('div', { style: { fontWeight: '600' } }, t('cfgSoundLabel')),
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
		react.createElement('div', { style: Object.assign({}, rowCss, { borderBottom: 'none', paddingBottom: '2px' }) },
			react.createElement('div', null,
				react.createElement('div', { style: { fontWeight: '600' } }, t('cfgVersionLabel') + ' · v' + PLUGIN_VERSION),
				react.createElement('div', { style: { fontSize: '11.5px', color: (upd && upd.hasUpdate) ? 'var(--atk-accent, #EC4141)' : 'var(--dsw-alias-label-tertiary)', marginTop: '2px' } },
					updBusy ? t('updateChecking') : (upd && upd.hasUpdate ? fmtTpl(t('updateBanner'), { latest: upd.latestVersion, current: upd.currentVersion }) : t('updateLatest'))
				)
			),
			react.createElement('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
				react.createElement('button', {
					type: 'button',
					className: 'dtk-btn-interactive',
					onClick: function () { checkUpd(true); },
					style: { padding: '5px 11px', borderRadius: '8px', fontSize: '12px', cursor: 'pointer', border: '1px solid var(--dsw-alias-border-l2)', background: 'var(--dsw-alias-bg-layer-2)', color: 'var(--dsw-alias-label-secondary)' }
				}, t('checkUpdate')),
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
	);
}

function PluginBundleConfigCard(props) {
	try {
		return PluginBundleConfigCardInner(props);
	} catch (_) {
		return null;
	}
}
