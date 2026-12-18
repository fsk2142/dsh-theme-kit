/*
 * dsh-theme-kit — 客户端共享数据请求、本地缓存与底栏全合一遥测胶囊
 *
 * 职责：
 * - localStorage 缓存读写（含旧版 v1/v2 键清理）与 ETag 去重
 * - /theme-kit/stats 与 /theme-kit/live 共享请求层
 * - 挂载于 conversation.composer.dock 的 ComposerTelemetryPill 组件与悬停/固定明细弹卡
 */

function readLocalCache() {
	try {
		if (typeof localStorage === 'undefined') return null;
		var raw = localStorage.getItem(STORAGE_KEY);
		if (!raw) return null;
		var parsed = JSON.parse(raw);
		if (parsed && typeof parsed === 'object' && Array.isArray(parsed.daily182) && Array.isArray(parsed.slices)) return parsed;
	} catch (_) {}
	return null;
}

var lastWrittenEtag = '';
function writeLocalCache(payload, etag) {
	try {
		if (typeof localStorage === 'undefined' || !payload) return;
		if (etag && etag === lastWrittenEtag) return;
		lastWrittenEtag = etag || String(payload.generatedAt || '');
		var writeNow = function () {
			try {
				// 剥离重型明细数组，仅缓存首屏秒开所需轻量快照，避免阻塞主线程与超限
				var slim = Object.assign({}, payload);
				delete slim.hourlySlices;
				delete slim.allTimeHourlySlices;
				delete slim.sessionScopes;
				delete slim.allTimeSessionScopes;
				delete slim.allTimeSlices;
				localStorage.setItem(STORAGE_KEY, JSON.stringify(slim));
			} catch (_) {}
		};
		if (typeof requestIdleCallback === 'function') {
			requestIdleCallback(writeNow, { timeout: 1500 });
		} else {
			setTimeout(writeNow, 0);
		}
	} catch (_) {}
}

var sharedEtag = '';
var sharedPayload = readLocalCache();
var sharedInflight = null;
var sharedStatsGen = 0;

function bumpSharedStatsGen() {
	sharedStatsGen += 1;
	sharedEtag = '';
	sharedInflight = null;
}

function fetchStatsShared(force) {
	if (typeof fetch !== 'function') return Promise.resolve(sharedPayload);
	if (sharedInflight && !force) return sharedInflight;
	if (force) sharedStatsGen += 1;
	var reqGen = sharedStatsGen;
	var headers = {};
	if (!force && sharedEtag) headers['if-none-match'] = sharedEtag;
	var myPromise = fetch('/theme-kit/stats', { headers: headers })
		.then(function (res) {
			if (res.status === 304 && sharedPayload) return sharedPayload;
			if (!res.ok) throw new Error('HTTP ' + res.status);
			var etag = res.headers && typeof res.headers.get === 'function' ? res.headers.get('etag') : '';
			return res.json().then(function (json) {
				if (reqGen !== sharedStatsGen) return sharedPayload;
				if (etag) sharedEtag = etag;
				sharedPayload = json;
				writeLocalCache(json, etag);
				return json;
			});
		})
		.finally(function () {
			if (sharedInflight === myPromise) sharedInflight = null;
		});
	sharedInflight = myPromise;
	return myPromise;
}

function fetchLiveSession(sessionId) {
	if (typeof fetch !== 'function') return Promise.resolve(null);
	var headers = { accept: 'application/json' };
	if (sessionId) headers['x-dtk-session-id'] = sessionId;
	var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
	var timer = ctrl ? setTimeout(function () { try { ctrl.abort(); } catch (_) {} }, 12000) : null;
	var opts = ctrl ? { headers: headers, signal: ctrl.signal } : { headers: headers };
	try {
		return fetch('/theme-kit/live', opts)
			.then(function (res) { return res.ok ? res.json() : null; })
			.catch(function () { return null; })
			.finally(function () { if (timer !== null) clearTimeout(timer); });
	} catch (_) {
		if (timer !== null) clearTimeout(timer);
		return Promise.resolve(null);
	}
}

var dtkLiveSessionCache = Object.create(null);
var DTK_LIVE_CACHE_TTL_MS = 120000;
function getCachedLiveSession(sid) {
	if (!sid) return null;
	var ent = dtkLiveSessionCache[sid];
	if (!ent || !ent.session || ent.session.id !== sid) return null;
	if (Date.now() - ent.ts > DTK_LIVE_CACHE_TTL_MS) {
		delete dtkLiveSessionCache[sid];
		return null;
	}
	return ent.session;
}
var PILL_ROW_STYLE = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', marginBottom: '7px', fontSize: '12px' };
var PILL_LABEL_STYLE = { color: 'var(--dsw-alias-label-tertiary, #737373)', whiteSpace: 'nowrap' };
var PILL_VAL_STYLE = { fontFamily: 'var(--ds-font-family-code, monospace)', fontVariantNumeric: 'tabular-nums', color: 'var(--dsw-alias-label-primary, #262626)', fontWeight: '600', whiteSpace: 'nowrap' };

function ComposerTelemetryPillInner(props) {
	var t = (props && typeof props.t === 'function') ? props.t : function (k) { return LOCALE_ZH[k] || k; };
	var sessionId = props && props.sessionId ? String(props.sessionId) : '';
	var themeIdState = react.useState(function () { return dtkActiveIconThemeId || dtkActiveThemeId; });
	var activeIconId = themeIdState[0];
	var setActiveIconId = themeIdState[1];
	react.useEffect(function () {
		var onTheme = function () { setActiveIconId(dtkActiveIconThemeId || dtkActiveThemeId); };
		if (typeof window !== 'undefined') window.addEventListener('dtk-theme-changed', onTheme);
		return function () {
			if (typeof window !== 'undefined') window.removeEventListener('dtk-theme-changed', onTheme);
			syncOfficialContextPill(false);
		};
	}, []);
	var liveState = react.useState(function () {
		var cachedSess = getCachedLiveSession(sessionId);
		return cachedSess ? { enabled: true, config: (sharedPayload && sharedPayload.config) || DEFAULT_CONFIG, session: cachedSess } : null;
	});
	var liveResp = liveState[0];
	var setLiveResp = liveState[1];
	var waitState = react.useState(true);
	var waitingReady = waitState[0];
	var setWaitingReady = waitState[1];
	var pinnedState = react.useState(false);
	var pinned = pinnedState[0];
	var setPinned = pinnedState[1];
	var hoveredState = react.useState(false);
	var hovered = hoveredState[0];
	var setHovered = hoveredState[1];
	var popPosState = react.useState(null);
	var popPos = popPosState[0];
	var setPopPos = popPosState[1];
	var wrapRef = react.useRef ? react.useRef(null) : { current: null };
	var popRef = react.useRef ? react.useRef(null) : { current: null };
	var leaveTimerRef = react.useRef ? react.useRef(null) : { current: null };
	var mountedRef = react.useRef ? react.useRef(true) : { current: true };
	var pullRef = react.useRef ? react.useRef(null) : { current: null };
	var liveReqSeqRef = react.useRef ? react.useRef(0) : { current: 0 };
	react.useEffect(function () {
		mountedRef.current = true;
		var alive = true;
		var currentMs = 12000;
		var timer = null;
		var lastLiveSig = '';
		liveReqSeqRef.current += 1;
		// 仅在 sessionId 变化时平滑切换会话显示，优先命中会话缓存避免胶囊闪烁与布局抖动
		var isRealSwitch = Boolean(dtkCurrentSessionId && dtkCurrentSessionId !== sessionId);
		dtkCurrentSessionId = sessionId;
		syncStreamingState(false, 'switch');
		if (isRealSwitch && typeof window !== 'undefined' && typeof window.__ATK_EXTRAS_REFRESH__ === 'function') {
			try { window.__ATK_EXTRAS_REFRESH__({ conversationChanged: true }); } catch (_) {}
		}
		var switchRafId = 0;
		if (typeof requestAnimationFrame === 'function') {
			switchRafId = requestAnimationFrame(function () { if (alive) scanDtkDomEnhancements(DTK_DIRTY_COMPOSER | DTK_DIRTY_SIDEBAR); });
		} else {
			scanDtkDomEnhancements(DTK_DIRTY_COMPOSER | DTK_DIRTY_SIDEBAR);
		}
		var switchHealTimer = setTimeout(function () { if (alive) scanDtkDomEnhancements(DTK_DIRTY_COMPOSER | DTK_DIRTY_SIDEBAR); }, 140);
		var cachedSess = getCachedLiveSession(sessionId);
		var waitRevealTimer = null;
		if (cachedSess) {
			setWaitingReady(true);
			setLiveResp(function (prev) {
				var baseCfg = (prev && prev.config) || (sharedPayload && sharedPayload.config) || DEFAULT_CONFIG;
				return { enabled: prev ? prev.enabled : true, config: baseCfg, session: cachedSess, activeSessionIds: prev ? prev.activeSessionIds : undefined };
			});
		} else {
			if (isRealSwitch) {
				setWaitingReady(false);
				waitRevealTimer = setTimeout(function () { if (alive) setWaitingReady(true); }, 120);
			} else {
				setWaitingReady(true);
			}
			setLiveResp(function (prev) {
				if (!prev) return null;
				return { enabled: prev.enabled, config: prev.config, session: null, activeSessionIds: prev.activeSessionIds };
			});
		}
		var hasLiveSuccess = Boolean(cachedSess);
		var pullInflight = false;
		var pull = function (forcePull) {
			if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
			if (pullInflight && !forcePull) return;
			pullInflight = true;
			var reqSeq = ++liveReqSeqRef.current;
			var reqSid = sessionId;
			var reqPromise;
			try {
				reqPromise = fetchLiveSession(reqSid);
			} catch (_) {
				if (reqSeq === liveReqSeqRef.current) pullInflight = false;
				return;
			}
			Promise.resolve(reqPromise).then(function (json) {
				if (!alive || reqSeq !== liveReqSeqRef.current) return;
				if (!json) {
					syncStreamingState(false, 'live');
					if (!hasLiveSuccess) syncOfficialContextPill(false);
					if (currentMs !== 12000) {
						if (timer !== null) clearInterval(timer);
						currentMs = 12000;
						timer = setInterval(pull, currentMs);
					}
					return;
				}
				if (reqSid && json.session && json.session.id && json.session.id !== reqSid) return;
				hasLiveSuccess = true;
				if (waitRevealTimer !== null) { clearTimeout(waitRevealTimer); waitRevealTimer = null; }
				setWaitingReady(true);
				var sObj = json.session || null;
				var tObj = sObj && sObj.telemetry ? sObj.telemetry : null;
				var cObj = json.config || null;
				var liveSig = [
					json.enabled === false ? 0 : 1,
					cObj ? (cObj.themeId + '|' + cObj.statsEnabled + '|' + cObj.capsuleEnabled) : '',
					sObj ? (sObj.id + '|' + (sObj.hasUsage ? 1 : 0) + '|' + (sObj.contextTokens || 0) + '|' + (sObj.contextLimit || 0) + '|' + (sObj.cacheHitPercent || 0) + '|' + (sObj.totalTokens || 0) + '|' + (sObj.uncachedInputTokens || 0) + '|' + (sObj.cacheReadTokens || 0) + '|' + (sObj.outputTokens || 0)) : '',
					tObj ? ((tObj.streaming ? 1 : 0) + '|' + (tObj.totalTurns || 0) + '|' + (tObj.totalSteps || tObj.totalCalls || 0) + '|' + (tObj.totalCalls || 0) + '|' + (tObj.turnIndex || 0) + '|' + (tObj.turnSteps || 0) + '|' + (tObj.ttftMs || 0) + '|' + (tObj.streamMs || 0) + '|' + (tObj.totalMs || 0) + '|' + (tObj.streamTokPerSec || 0) + '|' + (tObj.e2eTokPerSec || 0) + '|' + (tObj.sessionAvgTokPerSec || 0) + '|' + (tObj.turnNetDelta || 0) + '|' + (tObj.turnCacheHitPercent || 0) + '|' + (tObj.reasoningPercent || 0)) : ''
				].join('#');
				if (sessionId && sObj && sObj.id === sessionId) {
					dtkLiveSessionCache[sessionId] = { session: sObj, ts: Date.now() };
				}
				if (liveSig !== lastLiveSig) {
					lastLiveSig = liveSig;
					setLiveResp(json);
				}
				if (json.config) {
					dtkSoundEnabled = Boolean(json.config.soundEnabled);
					syncThemeAndFeatures(json.config);
					syncThemeAppearance(json.config.appearance);
				}
				var streaming = Boolean(tObj && tObj.streaming);
				var hasComposerNow = Boolean(wrapRef.current && wrapRef.current.isConnected) || (typeof document !== 'undefined' && typeof document.querySelector === 'function' && Boolean(document.querySelector('[data-composer-card]')));
				syncStreamingState(hasComposerNow && streaming, 'live');
				if (Array.isArray(json.activeSessionIds)) {
					var prevKey = dtkActiveSessionIds.join(',');
					var nextKey = json.activeSessionIds.join(',');
					dtkActiveSessionIds = json.activeSessionIds;
					if (nextKey !== prevKey) {
						if (typeof requestAnimationFrame === 'function') {
							requestAnimationFrame(function () { if (alive) scanDtkDomEnhancements(DTK_DIRTY_COMPOSER | DTK_DIRTY_SIDEBAR); });
						} else {
							scanDtkDomEnhancements(DTK_DIRTY_COMPOSER | DTK_DIRTY_SIDEBAR);
						}
					}
				}
				var nextMs = streaming ? 1500 : 12000;
				if (nextMs !== currentMs) {
					if (timer !== null) clearInterval(timer);
					currentMs = nextMs;
					timer = setInterval(pull, currentMs);
				}
				syncOfficialContextPill(computeShouldHideOfficialCtx(json.config));
			}).catch(function () {
				if (alive && reqSeq === liveReqSeqRef.current) syncStreamingState(false, 'live');
			}).finally(function () {
				if (reqSeq === liveReqSeqRef.current) pullInflight = false;
			});
		};
		pullRef.current = pull;
		timer = setInterval(pull, currentMs);
		pull();
		var onCfg = function () { pull(true); };
		var onVis = function () { if (typeof document !== 'undefined' && document.visibilityState === 'visible') pull(true); };
		if (typeof window !== 'undefined') window.addEventListener('dtk-stats-config-changed', onCfg);
		if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVis);
		return function () {
			mountedRef.current = false;
			alive = false;
			pullInflight = false;
			syncStreamingState(false, 'switch');
			if (pullRef.current === pull) pullRef.current = null;
			liveReqSeqRef.current += 1;
			if (switchRafId && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(switchRafId);
			clearTimeout(switchHealTimer);
			if (waitRevealTimer !== null) { clearTimeout(waitRevealTimer); waitRevealTimer = null; }
			if (leaveTimerRef.current) { clearTimeout(leaveTimerRef.current); leaveTimerRef.current = null; }
			if (timer !== null) clearInterval(timer);
			if (typeof window !== 'undefined') window.removeEventListener('dtk-stats-config-changed', onCfg);
			if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVis);
		};
	}, [sessionId]);

	react.useEffect(function () {
		var cleanups = [];
		if (pinned && typeof document !== 'undefined') {
			var onDocClick = function (e) {
				var tgt = e && e.target;
				var isNode = tgt && (typeof Node === 'function' ? (tgt instanceof Node) : typeof tgt.nodeType === 'number');
				var inWrap = isNode && wrapRef.current && typeof wrapRef.current.contains === 'function' && wrapRef.current.contains(tgt);
				var inPop = isNode && popRef.current && typeof popRef.current.contains === 'function' && popRef.current.contains(tgt);
				if (!inWrap && !inPop) {
					setPinned(false);
				}
			};
			var onDocKeyDown = function (e) {
				if (e && e.key === 'Escape') {
					setPinned(false);
					setHovered(false);
				}
			};
			document.addEventListener('click', onDocClick);
			document.addEventListener('keydown', onDocKeyDown);
			cleanups.push(function () {
				document.removeEventListener('click', onDocClick);
				document.removeEventListener('keydown', onDocKeyDown);
			});
		}
		if (!pinned && !hovered) {
			setPopPos(null);
		}
		if (pinned || hovered) {
			var updatePopPos = function () {
				try {
					var el = wrapRef.current;
					if (!el || typeof el.getBoundingClientRect !== 'function') return;
					var r = el.getBoundingClientRect();
					var vh = (typeof window !== 'undefined' && typeof window.innerHeight === 'number') ? window.innerHeight : 0;
					if (!(r.width > 0) || !(vh > 0)) return;
					var next = { left: Math.round(r.left), width: Math.round(r.width), bottom: Math.max(8, Math.round(vh - r.top + 8)) };
					setPopPos(function (prev) {
						if (prev && prev.left === next.left && prev.width === next.width && prev.bottom === next.bottom) return prev;
						return next;
					});
				} catch (_) {}
			};
			updatePopPos();
			if (typeof ResizeObserver === 'function' && wrapRef.current) {
				try {
					var popRo = new ResizeObserver(updatePopPos);
					popRo.observe(wrapRef.current);
					cleanups.push(function () { try { popRo.disconnect(); } catch (_) {} });
				} catch (_) {}
			}
			if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
				window.addEventListener('resize', updatePopPos);
				window.addEventListener('scroll', updatePopPos, true);
				cleanups.push(function () {
					window.removeEventListener('resize', updatePopPos);
					window.removeEventListener('scroll', updatePopPos, true);
				});
			}
		}
		return function () { for (var i = 0; i < cleanups.length; i++) cleanups[i](); };
	}, [pinned, hovered, sessionId]);


	var cfg = (liveResp && liveResp.config) || (sharedPayload && sharedPayload.config) || DEFAULT_CONFIG;
	if ((liveResp && liveResp.enabled === false) || cfg.statsEnabled === false || cfg.capsuleEnabled === false) {
		syncOfficialContextPill(false);
		return null;
	}

	var curSess = (liveResp && liveResp.session) || null;
	var hasUsage = Boolean(curSess && curSess.hasUsage);
	var limit = (curSess && curSess.contextLimit) || 128000;
	var ctxTokens = hasUsage ? (curSess.contextTokens || 0) : 0;
	var ctxPct = limit > 0 ? Math.min(100, Math.round((ctxTokens / limit) * 100)) : 0;
	var avgCache = hasUsage ? Number(curSess.cacheHitPercent || 0) : 0;
	var tel = (hasUsage && curSess.telemetry) || null;

	var showPop = pinned || hovered;
	var rowStyle = PILL_ROW_STYLE;
	var labelStyle = PILL_LABEL_STYLE;
	var valStyle = PILL_VAL_STYLE;
	var keepPopoverOpen = function () {
		if (leaveTimerRef.current) { clearTimeout(leaveTimerRef.current); leaveTimerRef.current = null; }
		setHovered(true);
	};
	var schedulePopoverClose = function (e, wrapSideRef, targetSideRef) {
		var to = e && e.relatedTarget;
		var isNode = to && (typeof Node === 'function' ? (to instanceof Node) : typeof to.nodeType === 'number');
		if (isNode && targetSideRef && targetSideRef.current && typeof targetSideRef.current.contains === 'function') {
			try { if (targetSideRef.current.contains(to)) return; } catch (_) {}
		}
		if (leaveTimerRef.current) clearTimeout(leaveTimerRef.current);
		leaveTimerRef.current = setTimeout(function () { setHovered(false); leaveTimerRef.current = null; }, 140);
	};

	/* DSH 0.3 的 .composerSeat 自带 z-index:9 层叠上下文，内部 z-index:50 无法越过 body 级 42/45 的粒子/巡游画布；
	 * 因此有 react-dom 时把弹卡 portal 到 body 并 fixed 定位，无 react-dom 的旧环境/单测仍走原内联路径。 */
	var portalMode = Boolean(dtkReactCreatePortal && typeof document !== 'undefined' && document.body);
	var popoverStyle = portalMode && popPos ? {
		position: 'fixed',
		left: popPos.left + 'px',
		width: popPos.width + 'px',
		bottom: popPos.bottom + 'px',
		right: 'auto',
		zIndex: 1001,
		maxHeight: 'calc(100vh - ' + (popPos.bottom + 12) + 'px)',
		overflowY: 'auto'
	} : undefined;
	var popoverNode = showPop ? react.createElement('div', {
		className: 'dtk-capsule-popover' + (portalMode ? ' dtk-capsule-popover-portal' : ''),
		ref: popRef,
		style: popoverStyle,
		onClick: function (e) { e.stopPropagation(); },
		onMouseEnter: keepPopoverOpen,
		onMouseLeave: function (e) { schedulePopoverClose(e, popRef, wrapRef); }
	},
		react.createElement('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '8px', marginBottom: '9px', borderBottom: '1px solid var(--dsw-alias-border-l1, #ECECEF)' } },
			react.createElement('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '7px' } },
				react.createElement('span', {
					className: 'dtk-pill-icon',
					dangerouslySetInnerHTML: { __html: DTK_STATS_ICON_SVG.replace('width="16" height="16"', 'width="16" height="16"') }
				}),
				react.createElement('strong', { style: { fontSize: '13.5px', color: 'var(--dsw-alias-label-primary)' } }, t('popCurrentTurn')),
				tel && tel.streaming ? react.createElement('span', { style: { padding: '1px 6px', borderRadius: '99px', fontSize: '10.5px', background: 'var(--atk-accent-soft, rgba(77,107,254,0.12))', color: 'var(--atk-accent, #4D6BFE)', fontWeight: '600' } }, t('popStreamingBadge')) : null
			),
			react.createElement('span', { style: { fontSize: '12px', color: 'var(--dsw-alias-label-tertiary)', fontVariantNumeric: 'tabular-nums' } },
				tel
					? fmtTpl(t('popTurnMeta'), { turn: tel.turnIndex, steps: tel.turnSteps, sec: tel.totalMs > 0 ? Math.round(tel.totalMs / 1000) + 's' : '—' })
					: t('popWaitingTurn')
			)
		),
		react.createElement('div', { style: rowStyle },
			react.createElement('span', { style: labelStyle }, t('popSpeed')),
			react.createElement('span', { style: valStyle }, t('popStreamSpeed') + ' ' + fmtSpeed(tel && tel.streamTokPerSec) + '  |  ' + t('popE2eSpeed') + ' ' + fmtSpeed(tel && tel.e2eTokPerSec))
		),
		react.createElement('div', { style: rowStyle },
			react.createElement('span', { style: labelStyle }, t('popLatency')),
			react.createElement('span', { style: valStyle }, 'TTFT ' + fmtSec(tel && tel.ttftMs) + '  |  ' + t('popStreamDur') + ' ' + fmtSec(tel && tel.streamMs) + '  |  ' + t('popTotalDur') + ' ' + fmtSec(tel && tel.totalMs))
		),
		react.createElement('div', { style: rowStyle },
			react.createElement('span', { style: labelStyle }, t('popNetDelta')),
			react.createElement('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '8px' } },
				react.createElement('span', { style: valStyle }, tel ? ('+' + fmtTok(tel.turnNetDelta)) : '—'),
				react.createElement('span', {
					style: {
						padding: '1px 8px', borderRadius: '6px', fontSize: '11.5px', fontWeight: '600',
						border: '1px solid ' + ((tel && tel.turnCacheHitPercent >= 50) ? 'var(--dtk-gold-border, rgba(198,125,26,0.34))' : 'var(--atk-accent-ring, rgba(77,107,254,0.34))'),
						background: (tel && tel.turnCacheHitPercent >= 50) ? 'var(--dtk-gold-soft, rgba(198,125,26,0.13))' : 'rgba(236,65,65,0.12)',
						color: (tel && tel.turnCacheHitPercent >= 50) ? 'var(--dtk-gold, #C67D1A)' : 'var(--atk-accent, #4D6BFE)',
						fontVariantNumeric: 'tabular-nums'
					}
				}, t('popCacheRate') + ' ' + (tel ? Number(tel.turnCacheHitPercent || 0).toFixed(2) : '0.00') + '%')
			)
		),
		react.createElement('div', { style: Object.assign({}, rowStyle, { marginBottom: '10px' }) },
			react.createElement('span', { style: labelStyle }, t('popOutputRatio')),
			react.createElement('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '11.5px', fontVariantNumeric: 'tabular-nums' } },
				react.createElement('span', { style: { color: 'var(--atk-accent, #4D6BFE)', fontWeight: '600' } }, t('popReasoning') + ' ' + (tel ? tel.reasoningPercent : 0) + '%'),
				react.createElement('div', { style: { width: '92px', height: '7px', borderRadius: '99px', background: 'var(--dsw-alias-bg-layer-3, #EFEFF2)', overflow: 'hidden', display: 'flex' } },
					tel && tel.reasoningPercent > 0 ? react.createElement('div', { style: { width: tel.reasoningPercent + '%', background: 'var(--atk-accent, #4D6BFE)' } }) : null,
					react.createElement('div', { style: { width: (tel ? tel.contentPercent : 100) + '%', background: 'var(--dtk-gold, #D98A2B)' } })
				),
				react.createElement('span', { style: { color: 'var(--dtk-gold, #D98A2B)', fontWeight: '600' } }, t('popContent') + ' ' + (tel ? tel.contentPercent : 100) + '%')
			)
		),
		react.createElement('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 0', borderTop: '1px solid var(--dsw-alias-border-l1, #ECECEF)', borderBottom: '1px solid var(--dsw-alias-border-l1, #ECECEF)', marginBottom: '8px' } },
			react.createElement('strong', { style: { fontSize: '13px', color: 'var(--dsw-alias-label-primary)' } }, t('popTokenUsage')),
			react.createElement('strong', { style: valStyle }, curSess && curSess.totalTokens > 0 ? (fmtInt(curSess.totalTokens) + ' tok') : '—')
		),
		react.createElement('div', { style: rowStyle },
			react.createElement('span', { style: labelStyle }, t('popCacheHit')),
			react.createElement('span', { style: Object.assign({}, valStyle, { color: avgCache >= 50 ? 'var(--dtk-gold, #C67D1A)' : 'var(--atk-accent, #4D6BFE)' }) }, avgCache.toFixed(2) + '%')
		),
		react.createElement('div', { style: rowStyle },
			react.createElement('span', { style: labelStyle }, t('popUncachedIn')),
			react.createElement('span', { style: valStyle }, curSess ? (fmtInt(curSess.uncachedInputTokens || 0) + ' tok') : '—')
		),
		react.createElement('div', { style: rowStyle },
			react.createElement('span', { style: labelStyle }, t('popCacheRead')),
			react.createElement('span', { style: valStyle }, curSess ? (fmtInt(curSess.cacheReadTokens || 0) + ' tok') : '—')
		),
		react.createElement('div', { style: Object.assign({}, rowStyle, { marginBottom: '9px' }) },
			react.createElement('span', { style: labelStyle }, t('popOutputTok')),
			react.createElement('span', { style: valStyle }, curSess ? (fmtInt(curSess.outputTokens || 0) + ' tok') : '—')
		),
		react.createElement('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', paddingTop: '8px', borderTop: '1px solid var(--dsw-alias-border-l1, #ECECEF)', fontSize: '12px', fontVariantNumeric: 'tabular-nums' } },
			react.createElement('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '8px' } },
				react.createElement('div', { className: 'dtk-playhead-bar', style: { width: '76px', height: '6px', borderRadius: '99px', background: 'var(--dsw-alias-bg-layer-3, #EFEFF2)', border: '1px solid var(--dsw-alias-border-l2)' } },
					react.createElement('div', { style: { position: 'relative', height: '100%', width: Math.max(ctxTokens > 0 ? 6 : 0, ctxPct) + '%', background: 'linear-gradient(90deg, var(--atk-accent-deep, #3550D6), var(--atk-accent, #4D6BFE))', borderRadius: '99px' } },
						ctxTokens > 0 ? react.createElement('span', { className: 'dtk-playhead-dot' }) : null
					)
				),
				react.createElement('strong', { style: { color: 'var(--dtk-gold, #C67D1A)', whiteSpace: 'nowrap', flexShrink: 0 } }, fmtTok(ctxTokens) + '/' + fmtTok(limit) + ' (' + ctxPct + '%)')
			),
			react.createElement('span', { style: { color: 'var(--dsw-alias-label-tertiary)' } },
				fmtTpl(t('popTurnsCalls'), { turns: tel ? tel.totalTurns : 0, calls: tel ? tel.totalCalls : 0 }) +
				(tel && tel.sessionAvgTokPerSec > 0 ? (' · ' + fmtTpl(t('popSessionAvgSpeed'), { v: fmtSpeed(tel.sessionAvgTokPerSec) })) : '')
			)
		)
	) : null;
	var renderedPopover = popoverNode;
	if (portalMode && popoverNode) renderedPopover = popPos ? dtkReactCreatePortal(popoverNode, document.body) : null;

	var displaySpeed = tel && (tel.streamTokPerSec || tel.e2eTokPerSec);
	var sessAvgSpeed = tel && Number(tel.sessionAvgTokPerSec) > 0 ? Number(tel.sessionAvgTokPerSec) : 0;
	var sessTotalTok = curSess && curSess.totalTokens > 0 ? curSess.totalTokens : 0;

	return react.createElement('div', {
		className: 'dtk-dock-wrap',
		ref: wrapRef,
		'data-plugin': PLUGIN_ID,
		onMouseEnter: keepPopoverOpen,
		onMouseLeave: function () {
			schedulePopoverClose(arguments[0], wrapRef, popRef);
		}
	},
		renderedPopover,
		react.createElement('button', {
			type: 'button',
			className: 'dtk-capsule-pill',
			'aria-expanded': showPop,
			'aria-haspopup': 'dialog',
			title: t('pillTitle') + (hasUsage && ctxPct >= 85 ? t('pillDiscFullHint') : ''),
			onClick: function (e) {
				e.stopPropagation();
				setPinned(function (v) { return !v; });
				if (typeof pullRef.current === 'function') pullRef.current(true);
			}
		},
			(function () {
				var ringR = 8.4;
				var ringC = 52.78;
				var ringPct = hasUsage ? (ctxTokens > 0 && ctxPct === 0 ? 2 : Math.max(0, Math.min(100, ctxPct))) : 0;
				var ringOffset = Number((ringC * (1 - ringPct / 100)).toFixed(2));
				var ringStroke = ctxPct >= 85 ? '#E03131' : 'var(--atk-accent, #4D6BFE)';
				var activeTheme = typeof getDtkThemeMetaById === 'function' ? getDtkThemeMetaById(activeIconId) : (typeof getDtkThemeById === 'function' ? getDtkThemeById(activeIconId) : null);
				var innerUri = (activeTheme && activeTheme.iconSvg && typeof dtkSvgRawDataUri === 'function')
					? dtkSvgRawDataUri(activeTheme.iconSvg)
					: '';
				var motionCls = (activeTheme && activeTheme.iconMotion === 'spin') ? ' dtk-icon-spin' : ' dtk-icon-sway';
				return react.createElement('span', { className: 'dtk-pill-icon dtk-context-ring', 'aria-hidden': 'true' },
					react.createElement('svg', { viewBox: '0 0 20 20', width: '18', height: '18', fill: 'none' },
						react.createElement('circle', {
							cx: '10', cy: '10', r: String(ringR),
							stroke: 'var(--dsw-alias-border-l2, rgba(128,128,128,0.28))',
							strokeWidth: '1.8',
							opacity: hasUsage ? '0.85' : '0.6'
						}),
						hasUsage && ringPct > 0 ? react.createElement('circle', {
							cx: '10', cy: '10', r: String(ringR),
							stroke: ringStroke,
							strokeWidth: '1.8',
							strokeLinecap: 'round',
							strokeDasharray: String(ringC),
							strokeDashoffset: String(ringOffset),
							transform: 'rotate(-90 10 10)',
							style: { transition: 'stroke-dashoffset 0.35s ease' }
						}) : null
					),
					innerUri ? react.createElement('span', { className: 'dtk-context-ring-inner' + motionCls },
						react.createElement('img', { src: innerUri, width: 11, height: 11, alt: '', draggable: false })
					) : null
				);
			})(),
			hasUsage
				? react.createElement('span', { style: { fontWeight: '600', color: 'var(--atk-accent, #4D6BFE)' } }, ctxPct + '%')
				: react.createElement('span', { style: { color: 'var(--dsw-alias-label-tertiary)' } }, waitingReady ? t('pillWaiting') : ''),
			hasUsage && displaySpeed ? react.createElement('span', { className: 'dtk-capsule-sep' }, '·') : null,
			hasUsage && displaySpeed ? react.createElement('span', null, Number(displaySpeed || 0).toFixed(0) + ' tok/s') : null,
			hasUsage && tel ? react.createElement('span', { className: 'dtk-capsule-sep' }, '·') : null,
			hasUsage && tel ? react.createElement('span', null, fmtTpl(t('pillTurnsSteps'), { turns: tel.totalTurns, steps: tel.totalSteps || tel.totalCalls })) : null,
			hasUsage && sessAvgSpeed ? react.createElement('span', { className: 'dtk-capsule-sep' }, '·') : null,
			hasUsage && sessAvgSpeed ? react.createElement('span', null, fmtTpl(t('pillAvgSpeed'), { v: sessAvgSpeed.toFixed(0) })) : null,
			hasUsage && sessTotalTok ? react.createElement('span', { className: 'dtk-capsule-sep' }, '·') : null,
			hasUsage && sessTotalTok ? react.createElement('span', null, fmtTok(sessTotalTok) + ' tok') : null,
			hasUsage ? react.createElement('span', { className: 'dtk-capsule-sep' }, '·') : null,
			hasUsage ? react.createElement('span', null, t('pillCache') + ' ' + avgCache.toFixed(2) + '%') : null,
			null
		)
	);
}

function ComposerTelemetryPill(props) {
	try {
		return ComposerTelemetryPillInner(props);
	} catch (_) {
		syncOfficialContextPill(false);
		return null;
	}
}
