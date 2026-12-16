import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';

/**
 * dsh-theme-kit — 宿主侧插件入口
 *
 * 职责：
 * - 增量扫描本机 DSH 会话（内存实时态 + 磁盘预聚合折叠缓存），按 182/365 天日历日与 24h 昼夜分布聚合 Token 用量
 * - 监听 session/event 与 agent/assistant-stream，按 turn/step 隔离追踪实时流式 TTFT、吐字速度与思考链比例
 * - 提供 /theme-kit/{stats,live,update-check,diag,config} 路由，统一接入 connection.requestRejection 安全围栏与 64KB 请求体上限
 */

export const name = 'dsh-theme-kit';

const PLUGIN_VERSION = '__PLUGIN_VERSION__';
const ALLOWED_THEME_IDS = ['crimson-vinyl', 'violet-bloom', 'willow-rain', 'autumn-grove', 'snow-sled', 'native'];
const LEGACY_THEME_ID_MAP = Object.freeze({
	'music-rhythm': 'crimson-vinyl',
	'meadow-soft': 'willow-rain',
	'celadon-ink': 'willow-rain',
	'spring-blossom': 'violet-bloom',
	'summer-rain': 'willow-rain',
	'autumn-maple': 'autumn-grove',
	'winter-snow': 'snow-sled'
});
function normalizeThemeId(v) {
	const raw = typeof v === 'string' ? v.trim() : '';
	const s = LEGACY_THEME_ID_MAP[raw] || raw;
	return ALLOWED_THEME_IDS.includes(s) ? s : 'crimson-vinyl';
}
const ALLOWED_MIX_SLOT_IDS = ['follow', 'none', ...ALLOWED_THEME_IDS];
function normalizeMixSlotId(v) {
	const raw = typeof v === 'string' ? v.trim() : '';
	if (!raw || raw === 'follow') return 'follow';
	if (raw === 'none') return 'none';
	const s = LEGACY_THEME_ID_MAP[raw] || raw;
	return ALLOWED_MIX_SLOT_IDS.includes(s) ? s : 'follow';
}
function normalizeRate(v, fallback, maxVal = 2.0, step = 0.25, minVal = 0.5) {
	const n = Number(v);
	if (!Number.isFinite(n)) return fallback;
	const inv = step > 0 ? Math.round(1 / step) : 4;
	return Math.max(minVal, Math.min(maxVal, Math.round(n * inv) / inv));
}
const DEFAULT_CONFIG = Object.freeze({
	themeId: 'crimson-vinyl',
	ambientTheme: 'follow',
	stageDecorTheme: 'follow',
	iconTheme: 'follow',
	paletteDepth: 1.0,
	appearance: 'auto',
	contrast: 'default',
	statsEnabled: true,
	capsuleEnabled: true,
	autoUpdateCheck: true,
	soundEnabled: false,
	statsRefreshSec: 180,
	ambientFx: true,
	eqDock: true,
	stageActors: true,
	stageWeather: true,
	composerDecor: true,
	composerTopArt: true,
	composerCornerArt: true,
	sidebarEq: true,
	sidebarEqAnim: true,
	workspaceVinyl: true,
	playStopBtn: true,
	playBtnStyle: 'arrow',
	playBtnPulse: true,
	lowSpecMode: false,
	ambientDensity: 2.5,
	ambientScale: 2.5,
	ambientSpeed: 1.0,
	ambientOpacity: 0.6
});
const ALLOWED_STATS_REFRESH_SEC = [60, 180, 300, 600, 1800, 0];
function normalizeStatsRefreshSec(v) {
	const n = Number(v);
	return Number.isFinite(n) && ALLOWED_STATS_REFRESH_SEC.includes(n) ? n : DEFAULT_CONFIG.statsRefreshSec;
}
const GITHUB_REPO = 'fsk2142/dsh-theme-kit';
const RELEASE_API_URL = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
const RELEASE_TGZ_URL = `https://github.com/${GITHUB_REPO}/releases/latest/download/dsh-theme-kit.tgz`;
const RELEASE_PAGE_URL = `https://github.com/${GITHUB_REPO}/releases`;
const UPDATE_CACHE_TTL_MS = 6 * 3600 * 1000;

const CACHE_TTL_MS = 60000;
const LIST_TTL_MS = 30000;
const DISK_CONCURRENCY = 6;
const TITLE_BATCH_SIZE = 60;
const LIVE_STREAM_IDLE_TIMEOUT_MS = 60000;
const LIVE_STREAM_GC_MS = 5 * 60 * 1000;
const LIVE_STREAM_MAX_ENTRIES = 256;
const DIAG_LOG_MAX = 200;

function nonNeg(value) {
	const n = Number(value);
	return Number.isFinite(n) && n > 0 ? n : 0;
}

/** 根据模型名自动推断上下文窗口大小（tokens） */
export function inferContextWindow(modelName) {
	const m = String(modelName || '').toLowerCase();
	if (!m || m === 'unknown') return 128000;
	if (/1m|1000k|1048576|gemini|v4|flash|deepseek-v4/.test(m)) return 1000000;
	if (/kimi-k[23]|256k/.test(m)) return 256000;
	if (/claude|sonnet|opus|haiku|gpt-5|gpt-4\.1|o3|o4|200k/.test(m)) return 200000;
	if (/64k|deepseek-r1-distill/.test(m)) return 64000;
	return 128000;
}

function inferProvider(modelName, rawProvider) {
	if (rawProvider && rawProvider !== 'unknown') return rawProvider;
	const m = String(modelName || '').toLowerCase();
	if (m.includes('deepseek')) return 'DeepSeek';
	if (m.includes('gemini')) return 'Gemini';
	if (m.includes('claude')) return 'Claude';
	if (m.includes('gpt') || /^o[134]/.test(m)) return 'OpenAI';
	if (m.includes('kimi')) return 'Kimi';
	if (m.includes('qwen')) return 'Qwen';
	if (m.includes('glm')) return 'GLM';
	return 'Local / Other';
}

function calcWeighted(uncached, cacheRead, cacheWrite, output) {
	return Math.round(uncached + cacheRead * 0.1 + cacheWrite * 1.25 + output * 4);
}

/** 完整 SemVer 2.0.0 解析与比较（支持 prerelease 段） */
export function parseSemver(v) {
	const cleaned = String(v || '').trim().replace(/^v/i, '').split('+')[0];
	const m = cleaned.match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/);
	if (!m) return null;
	const pre = m[4] ? m[4].split('.').map((p) => (/^\d+$/.test(p) ? Number(p) : p)) : [];
	return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]), pre };
}

export function isNewerVersion(latest, current) {
	const a = parseSemver(latest);
	const b = parseSemver(current);
	if (!a || !b) return false;
	if (a.major !== b.major) return a.major > b.major;
	if (a.minor !== b.minor) return a.minor > b.minor;
	if (a.patch !== b.patch) return a.patch > b.patch;
	// 正式版 > 预发布版
	if (a.pre.length === 0 && b.pre.length === 0) return false;
	if (a.pre.length === 0) return true;
	if (b.pre.length === 0) return false;
	const len = Math.max(a.pre.length, b.pre.length);
	for (let i = 0; i < len; i++) {
		if (i >= a.pre.length) return false;
		if (i >= b.pre.length) return true;
		const ai = a.pre[i];
		const bi = b.pre[i];
		if (ai === bi) continue;
		const aNum = typeof ai === 'number';
		const bNum = typeof bi === 'number';
		if (aNum && bNum) return ai > bi;
		if (aNum !== bNum) return !aNum; // SemVer: 字符串标识优先级高于数字标识
		return String(ai) > String(bi);
	}
	return false;
}

function localDayKey(ts) {
	const d = new Date(ts);
	const y = d.getFullYear();
	const m = String(d.getMonth() + 1).padStart(2, '0');
	const day = String(d.getDate()).padStart(2, '0');
	return `${y}-${m}-${day}`;
}

/** 仅提取明确指向模型上下文容量的字段，避免通用名 limit/window/capacity 误匹配 */
export function extractContextWindowFromEvent(ev) {
	const d = ev && ev.data;
	if (!d || typeof d !== 'object') return 0;
	const candidates = [
		d.contextWindow,
		d.contextLength,
		d.maxContextTokens,
		d.maxInputTokens,
		d.context && d.context.contextWindow,
		d.context && d.context.contextLength,
		d.modelInfo && d.modelInfo.contextWindow,
		d.usage && d.usage.contextWindow
	];
	for (const v of candidates) {
		const n = Number(v);
		if (Number.isFinite(n) && n >= 4096 && n <= 10000000) return Math.round(n);
	}
	return 0;
}

function resolveModelAndProvider(ev, fallbackModel) {
	const d = ev && ev.data ? ev.data : {};
	const src = d.message && d.message.source ? d.message.source : {};
	const modelCand =
		src.model ||
		d.model ||
		d.modelId ||
		(d.usage && (d.usage.model || d.usage.modelId)) ||
		fallbackModel;
	const model = typeof modelCand === 'string' && modelCand.trim() ? modelCand.trim() : 'unknown';
	const provider = inferProvider(model, typeof src.provider === 'string' ? src.provider.trim() : '');
	return { model, provider };
}

/**
 * 解析 DSH v2 assistant/message 中嵌入的紧凑流记录（ev.data.stream: AssistantStreamRecord[]）
 * 支持 text-chunks / reasoning-chunks / tool-call-chunks（含 time0 与 dt[]）以及 { type: 'chunk', time, chunk }
 */
export function extractStreamTiming(stream) {
	let firstTokenTs = 0;
	let blockStartTs = 0;
	let lastChunkTs = 0;
	let reasoningChars = 0;
	let contentChars = 0;

	if (!Array.isArray(stream) || stream.length === 0) {
		return { firstTokenTs: 0, blockStartTs: 0, lastChunkTs: 0, streamSpanMs: 0, reasoningChars: 0, contentChars: 0 };
	}

	const touchFirst = (ts) => {
		if (Number.isFinite(ts) && ts > 0 && (firstTokenTs === 0 || ts < firstTokenTs)) firstTokenTs = ts;
	};
	const touchBlock = (ts) => {
		if (Number.isFinite(ts) && ts > 0 && (blockStartTs === 0 || ts < blockStartTs)) blockStartTs = ts;
	};
	const touchLast = (ts) => {
		if (Number.isFinite(ts) && ts > lastChunkTs) lastChunkTs = ts;
	};
	const sumDeltaChars = (arr) => {
		if (!Array.isArray(arr)) return 0;
		let total = 0;
		for (const item of arr) {
			if (typeof item === 'string') total += item.length;
			else if (item && typeof item === 'object') {
				const s = item.text || item.delta || item.reasoning || item.thinking || item.argumentsDelta || item.arguments || '';
				if (typeof s === 'string') total += s.length;
			}
		}
		return total;
	};

	for (const rec of stream) {
		if (!rec || typeof rec !== 'object') continue;
		const rt = String(rec.type || '');
		if (rt === 'text-chunks' || rt === 'reasoning-chunks' || rt === 'tool-call-chunks') {
			const t0 = Number(rec.time0 ?? rec.time ?? rec.timestamp ?? 0);
			let dtSum = 0;
			if (Array.isArray(rec.dt)) {
				for (const d of rec.dt) {
					const n = Number(d);
					if (Number.isFinite(n) && n > 0) dtSum += n;
				}
			}
			const hasRealSpan = dtSum > 0 || (Array.isArray(rec.dt) && rec.dt.length > 0);
			if (t0 > 0) {
				// 避免单包直出 tool-call-chunks（无 dt）把结算瞬间误标为首 token
				if (rt !== 'tool-call-chunks' || hasRealSpan || rec.name !== undefined) {
					touchFirst(t0);
				}
				touchBlock(t0);
				touchLast(t0 + dtSum);
			}
			const members = rec.chunks || rec.deltas || rec.texts || rec.reasonings || rec.values || rec.arguments || rec.args || rec.items;
			const chars = sumDeltaChars(members);
			if (rt === 'reasoning-chunks') reasoningChars += chars;
			else contentChars += chars;
		} else if (rt === 'chunk' || rec.chunk) {
			const ts = Number(rec.time ?? rec.ts ?? rec.timestamp ?? 0);
			const ch = rec.chunk && typeof rec.chunk === 'object' ? rec.chunk : rec;
			const ct = String(ch.type || '').toLowerCase();
			const textStr = ch.delta || ch.text || ch.reasoning || ch.thinking || ch.argumentsDelta || ch.args || '';
			const hasText = typeof textStr === 'string' && textStr.length > 0;
			if (ts > 0) {
				touchLast(ts);
				if (ct === 'block-start' || ct === 'block_start' || ct === 'content_block_start') {
					touchBlock(ts);
				} else if (
					(hasText && (ct.includes('delta') || ct === 'text' || ct === 'reasoning' || ct === 'thinking')) ||
					((ct === 'tool-call' || ct === 'tool_call') && (hasText || ch.name !== undefined))
				) {
					touchFirst(ts);
				}
			}
			if (hasText) {
				if (ct.includes('reason') || ct.includes('think')) reasoningChars += textStr.length;
				else contentChars += textStr.length;
			}
		}
	}

	const anchor = firstTokenTs || blockStartTs;
	const streamSpanMs = anchor > 0 && lastChunkTs > anchor ? (lastChunkTs - anchor) : 0;
	return { firstTokenTs, blockStartTs, lastChunkTs, streamSpanMs, reasoningChars, contentChars };
}

function estimateReasoningRatio(ev, outputTokens, reasoningTokens, streamInfo) {
	if (reasoningTokens > 0 && outputTokens > 0) {
		const r = Math.max(0, Math.min(100, Math.round((reasoningTokens / outputTokens) * 100)));
		return { reasoningPct: r, contentPct: 100 - r, hasBreakdown: true };
	}
	const msg = ev && ev.data && ev.data.message;
	const blocks = msg && Array.isArray(msg.content) ? msg.content : null;
	if (blocks && blocks.length > 0) {
		let thinkLen = 0;
		let bodyLen = 0;
		for (const b of blocks) {
			if (!b || typeof b !== 'object') continue;
			const bt = String(b.type || '').toLowerCase();
			if (bt === 'thinking' || bt === 'reasoning' || bt === 'thought') {
				thinkLen += String(b.reasoning || b.thinking || b.text || b.content || '').length;
			} else if (bt === 'text' || bt === 'output_text') {
				bodyLen += String(b.text || b.content || '').length;
			} else if (bt === 'tool_use' || bt === 'tool_call' || bt === 'tool-call' || bt === 'function_call') {
				const rawArgs = b.input ?? b.arguments ?? '';
				bodyLen += (typeof rawArgs === 'string' ? rawArgs.length : JSON.stringify(rawArgs).length) + 40;
			}
		}
		// 仅当 blocks 中确实存在思考块时提前返回；若仅剩 text 块（如裁剪/压缩后），继续回退到 streamInfo
		if (thinkLen > 0 && thinkLen + bodyLen > 0) {
			const r = Math.max(0, Math.min(100, Math.round((thinkLen / (thinkLen + bodyLen)) * 100)));
			return { reasoningPct: r, contentPct: 100 - r, hasBreakdown: true };
		}
	}
	if (streamInfo && (streamInfo.reasoningChars + streamInfo.contentChars > 0)) {
		const totalC = streamInfo.reasoningChars + streamInfo.contentChars;
		const r = Math.max(0, Math.min(100, Math.round((streamInfo.reasoningChars / totalC) * 100)));
		return { reasoningPct: r, contentPct: 100 - r, hasBreakdown: true };
	}
	return { reasoningPct: 0, contentPct: 100, hasBreakdown: false };
}

function collectSessionSamples(sessionMeta, events, liveStreamState) {
	const samples = [];
	let latestModel = sessionMeta.model || '';
	let lastContextInput = 0;
	let lastContextWindow = 0;
	let lastEventTime = Number(sessionMeta.createdAt) || 0;

	if (!Array.isArray(events)) {
		return {
			samples: [],
			lastContextInput: 0,
			lastContextWindow: 0,
			lastEventTime,
			latestModel: latestModel || 'unknown',
			telemetry: null
		};
	}

	let hasExplicitTurnEvents = false;
	let userTurnCount = 0;
	let currentTurnStartTs = 0;
	let currentStepStartTs = 0;
	let currentTurnFirstTokTs = 0;
	let currentStepFirstTokTs = 0;
	let currentTurnEndTs = 0;
	let currentTurnSteps = 0;
	let currentTurnUncached = 0;
	let currentTurnCacheRead = 0;
	let currentTurnCacheWrite = 0;
	let currentTurnOutput = 0;
	let currentTurnReasoning = 0;
	let currentTurnExplicitTotalMs = 0;
	let currentTurnExplicitTtftMs = 0;
	let currentTurnExplicitStreamMs = 0;
	let currentTurnMeasuredDecodeMs = 0;
	let currentTurnMeasuredDecodeTokens = 0;
	let currentTurnMeasuredLlmMs = 0;
	let sessionTotalDecodeMs = 0;
	let sessionTotalDecodeTokens = 0;
	let prevTurnEndContext = 0;
	let lastAssistantEv = null;
	let lastStreamInfo = null;
	let hasAttemptTelemetry = false;

	const resetTurn = (ts, explicitTurnNo) => {
		if (lastContextInput > 0) prevTurnEndContext = lastContextInput;
		userTurnCount = Number.isFinite(explicitTurnNo) && explicitTurnNo > 0 ? explicitTurnNo : (userTurnCount + 1);
		currentTurnStartTs = ts;
		currentStepStartTs = 0;
		currentTurnFirstTokTs = 0;
		currentStepFirstTokTs = 0;
		currentTurnEndTs = ts;
		currentTurnSteps = 0;
		currentTurnUncached = 0;
		currentTurnCacheRead = 0;
		currentTurnCacheWrite = 0;
		currentTurnOutput = 0;
		currentTurnReasoning = 0;
		currentTurnExplicitTotalMs = 0;
		currentTurnExplicitTtftMs = 0;
		currentTurnExplicitStreamMs = 0;
		currentTurnMeasuredDecodeMs = 0;
		currentTurnMeasuredDecodeTokens = 0;
		currentTurnMeasuredLlmMs = 0;
		lastStreamInfo = null;
	};

	for (const ev of events) {
		if (!ev || typeof ev !== 'object') continue;
		const rawTime = typeof ev.time === 'string' ? Date.parse(ev.time) : Number(ev.time);
		const evTime = Number.isFinite(rawTime) && rawTime > 0 ? rawTime : 0;
		if (evTime > lastEventTime) lastEventTime = evTime;

		const cw = extractContextWindowFromEvent(ev);
		if (cw > 0) lastContextWindow = cw;

		if (ev.type === 'request/context' && ev.data && typeof ev.data === 'object') {
			const used = nonNeg(ev.data.totalTokens || ev.data.usedTokens || ev.data.inputTokens || ev.data.tokens);
			if (used > 0) lastContextInput = used;
		}
		if (ev.type === 'session/config' || ev.type === 'session/created' || ev.type === 'model/selected' || ev.type === 'model/selection') {
			const m = ev.data && (ev.data.model || ev.data.modelId);
			if (typeof m === 'string' && m.trim()) latestModel = m.trim();
		}
		if (ev.type === 'turn/start') {
			hasExplicitTurnEvents = true;
			const tNo = ev.data && Number(ev.data.turn);
			resetTurn(evTime || Date.now(), tNo);
			continue;
		}
		if (ev.type === 'step/start') {
			hasExplicitTurnEvents = true;
			if (userTurnCount === 0) resetTurn(evTime || Date.now());
			if (evTime > 0) currentStepStartTs = evTime;
			currentStepFirstTokTs = 0;
			continue;
		}
		if (ev.type === 'user/message') {
			// 若已有显式 turn/start，仅忽略 agent.inject() 合成消息；无 turn/start 时按 user/message 分轮
			const srcKind = (ev.data && ev.data.source && ev.data.source.kind) || (ev.data && ev.data.message && ev.data.message.source && ev.data.message.source.kind);
			if (!hasExplicitTurnEvents || (srcKind === 'user' && currentTurnSteps > 0)) {
				resetTurn(evTime || Date.now());
			} else if (currentTurnStartTs === 0 && evTime > 0) {
				currentTurnStartTs = evTime;
			}
			continue;
		}
		if (
			(ev.type === 'assistant/chunk' || ev.type === 'assistant/delta' || ev.type === 'assistant/thinking' || ev.type === 'llm/first-token') &&
			evTime > 0
		) {
			if (currentTurnFirstTokTs === 0) currentTurnFirstTokTs = evTime;
			if (currentStepFirstTokTs === 0) currentStepFirstTokTs = evTime;
			continue;
		}
		if (ev.type === 'turn/end') {
			if (evTime > currentTurnEndTs) currentTurnEndTs = evTime;
			continue;
		}
		if (ev.type === 'assistant/attempt') {
			const time = evTime || sessionMeta.createdAt || Date.now();
			if (userTurnCount === 0) resetTurn(time);
			const stInfo = extractStreamTiming(ev.data && ev.data.stream);
			if (stInfo.firstTokenTs > 0 || stInfo.blockStartTs > 0 || stInfo.reasoningChars > 0 || stInfo.contentChars > 0) {
				lastStreamInfo = stInfo;
				hasAttemptTelemetry = true;
			}
			const stepStart = currentStepStartTs || currentTurnStartTs || 0;
			const firstTok = stInfo.firstTokenTs || currentStepFirstTokTs || stInfo.blockStartTs || 0;
			const stepEnd = Math.max(time, stInfo.lastChunkTs || 0);
			if (stepStart > 0 && firstTok > stepStart && currentTurnExplicitTtftMs === 0) {
				currentTurnExplicitTtftMs = firstTok - stepStart;
			}
			if (stepStart > 0 && stepEnd > stepStart) {
				currentTurnMeasuredLlmMs += (stepEnd - stepStart);
			}
			let stepDecode = (firstTok > 0 && stepEnd > firstTok) ? (stepEnd - firstTok) : (stInfo.streamSpanMs || 0);
			if (stepDecode < 50 && stInfo.blockStartTs > 0 && stepEnd > stInfo.blockStartTs) {
				stepDecode = stepEnd - stInfo.blockStartTs;
			}
			if (stepDecode >= 50) currentTurnMeasuredDecodeMs += stepDecode;
			if (stepEnd > currentTurnEndTs) currentTurnEndTs = stepEnd;
			currentTurnSteps += 1;
			currentStepStartTs = 0;
			currentStepFirstTokTs = 0;
			continue;
		}
		if (ev.type !== 'assistant/message') continue;

		const usage = ev.data && ev.data.usage;
		if (typeof usage !== 'object' || usage === null) continue;

		const cacheMiss = nonNeg(usage.inputTokens);
		const cacheRead = nonNeg(usage.cacheReadTokens);
		const cacheWrite = nonNeg(usage.cacheWriteTokens);
		const output = nonNeg(usage.outputTokens);
		const reasoning = nonNeg(usage.reasoningTokens);
		if (cacheMiss === 0 && cacheRead === 0 && cacheWrite === 0 && output === 0) continue;

		const { model, provider } = resolveModelAndProvider(ev, latestModel);
		if (model !== 'unknown') latestModel = model;

		const time = evTime || sessionMeta.createdAt || Date.now();
		if (userTurnCount === 0) resetTurn(time);

		samples.push({
			sessionId: sessionMeta.id,
			sessionTitle: sessionMeta.title,
			isSubagent: sessionMeta.isSubagent,
			model,
			provider,
			time,
			day: localDayKey(time),
			hour: new Date(time).getHours(),
			cacheMiss,
			cacheRead,
			cacheWrite,
			output,
			reasoning
		});

		currentTurnSteps += 1;
		currentTurnUncached += cacheMiss;
		currentTurnCacheRead += cacheRead;
		currentTurnCacheWrite += cacheWrite;
		currentTurnOutput += output;
		currentTurnReasoning += reasoning;
		if (time > currentTurnEndTs) currentTurnEndTs = time;
		lastAssistantEv = ev;

		// 1) 优先读取事件显式 timing
		const timing = (ev.data && ev.data.timing) || ev.data || {};
		const durMs = nonNeg(timing.durationMs || timing.elapsedMs || timing.totalMs || usage.durationMs);
		const ttftMsEv = nonNeg(timing.ttftMs || timing.firstTokenMs || timing.timeToFirstTokenMs);
		const streamMsEv = nonNeg(timing.streamMs || timing.generationMs || timing.decodeMs);
		if (durMs > 0) currentTurnExplicitTotalMs += durMs;
		if (ttftMsEv > 0 && currentTurnExplicitTtftMs === 0) currentTurnExplicitTtftMs = ttftMsEv;
		if (streamMsEv > 0) currentTurnExplicitStreamMs += streamMsEv;

		// 2) 解析 DSH v2 内嵌紧凑流 ev.data.stream（AssistantStreamRecord[]）
		const stInfo = extractStreamTiming(ev.data && ev.data.stream);
		if (stInfo.firstTokenTs > 0 || stInfo.blockStartTs > 0 || stInfo.reasoningChars > 0 || stInfo.contentChars > 0) {
			lastStreamInfo = stInfo;
		}
		const stepStart = currentStepStartTs || currentTurnStartTs || 0;
		const firstTok = stInfo.firstTokenTs || currentStepFirstTokTs || stInfo.blockStartTs || 0;
		const stepEnd = Math.max(time, stInfo.lastChunkTs || 0);

		if (stepStart > 0 && firstTok > stepStart) {
			const stepTtft = firstTok - stepStart;
			if (currentTurnExplicitTtftMs === 0) currentTurnExplicitTtftMs = stepTtft;
		}
		if (stepStart > 0 && stepEnd > stepStart) {
			currentTurnMeasuredLlmMs += (stepEnd - stepStart);
		}
		let stepDecode = 0;
		if (firstTok > 0 && stepEnd > firstTok) {
			stepDecode = stepEnd - firstTok;
		} else if (stInfo.streamSpanMs > 0) {
			stepDecode = stInfo.streamSpanMs;
		}
		// 若首 token 落点过于贴近结束时间（单包 tool-call 等场景），尝试回退到 blockStartTs，避免虚高
		if (stepDecode < 50 && stInfo.blockStartTs > 0 && stepEnd > stInfo.blockStartTs) {
			stepDecode = stepEnd - stInfo.blockStartTs;
		}
		if (stepDecode >= 50) {
			currentTurnMeasuredDecodeMs += stepDecode;
			currentTurnMeasuredDecodeTokens += output;
			sessionTotalDecodeMs += stepDecode;
			sessionTotalDecodeTokens += output;
		}

		currentStepStartTs = 0;
		currentStepFirstTokTs = 0;
		lastContextInput = cacheMiss + cacheRead + cacheWrite;
	}

	// collectSessionSamples 仅计算已落盘/已结算历史基线；流式实时状态统一由 overlayLiveTelemetry() 单一路径负责
	const live = liveStreamState || null;
	let telemetry = null;

	if (samples.length > 0 || hasAttemptTelemetry) {
		let totalMs = currentTurnExplicitTotalMs;
		let ttftMs = currentTurnExplicitTtftMs;
		let streamMs = currentTurnExplicitStreamMs || currentTurnMeasuredDecodeMs;
		const effectiveOutput = currentTurnOutput;
		const decodeOutput = currentTurnMeasuredDecodeTokens > 0 ? currentTurnMeasuredDecodeTokens : currentTurnOutput;

		if (totalMs === 0) {
			if (currentTurnEndTs > currentTurnStartTs && currentTurnStartTs > 0) {
				totalMs = currentTurnEndTs - currentTurnStartTs;
			} else if (currentTurnMeasuredLlmMs > 0) {
				totalMs = currentTurnMeasuredLlmMs;
			}
		}
		if (ttftMs === 0 && live && live.lastCompletedTtftMs > 0) {
			ttftMs = live.lastCompletedTtftMs;
		}
		if (ttftMs === 0 && currentTurnFirstTokTs > currentTurnStartTs && currentTurnStartTs > 0) {
			ttftMs = currentTurnFirstTokTs - currentTurnStartTs;
		}
		if (streamMs === 0 && live && live.lastCompletedStreamMs > 0) {
			streamMs = live.lastCompletedStreamMs;
		}
		if (streamMs === 0 && ttftMs > 0 && totalMs > ttftMs) {
			streamMs = totalMs - ttftMs;
		}

		const e2eTokPerSec = totalMs >= 50 && effectiveOutput > 0
			? Math.round((effectiveOutput / (totalMs / 1000)) * 10) / 10
			: 0;
		const hasDistinctStream = streamMs >= 50 && (ttftMs > 0 || currentTurnMeasuredDecodeMs >= 50 || (totalMs > 0 && Math.abs(totalMs - streamMs) >= 50));
		const streamTokPerSec = hasDistinctStream && decodeOutput > 0
			? Math.round((decodeOutput / (streamMs / 1000)) * 10) / 10
			: 0;

		const turnInput = currentTurnUncached + currentTurnCacheRead + currentTurnCacheWrite;
		const turnCacheHitPercent = turnInput > 0 ? Math.round((currentTurnCacheRead / turnInput) * 10000) / 100 : 0;
		const sessionAvgTokPerSec = sessionTotalDecodeMs >= 50 && sessionTotalDecodeTokens > 0
			? Math.round((sessionTotalDecodeTokens / (sessionTotalDecodeMs / 1000)) * 10) / 10
			: 0;
		const turnNetDelta = Math.max(0, lastContextInput - prevTurnEndContext) || (currentTurnUncached + currentTurnOutput);
		const ratio = estimateReasoningRatio(lastAssistantEv, currentTurnOutput, currentTurnReasoning, lastStreamInfo);

		telemetry = {
			streaming: false,
			turnIndex: Math.max(1, userTurnCount),
			turnSteps: currentTurnSteps,
			totalTurns: Math.max(1, userTurnCount),
			totalCalls: samples.length,
			totalSteps: samples.length,
			sessionAvgTokPerSec,
			totalMs: Math.round(totalMs),
			ttftMs: Math.round(ttftMs),
			streamMs: Math.round(hasDistinctStream ? streamMs : 0),
			streamTokPerSec,
			e2eTokPerSec,
			turnNetDelta,
			turnCacheHitPercent,
			reasoningPercent: ratio.reasoningPct,
			contentPercent: ratio.contentPct,
			hasReasoningBreakdown: ratio.hasBreakdown
		};
	}

	return {
		samples,
		lastContextInput,
		lastContextWindow,
		lastEventTime,
		latestModel: latestModel || 'unknown',
		currentTurnOutput,
		telemetry
	};
}

/** 将单会话原始 samples 预聚合为紧凑日×模型切片（每个会话从数百/数千条压缩为 1~5 条） */
function foldSamplesToCompact(samples) {
	const map = new Map();
	for (const s of samples) {
		const k = `${s.day}|${s.model}|${s.provider}`;
		let sl = map.get(k);
		if (!sl) {
			sl = {
				date: s.day,
				model: s.model,
				provider: s.provider,
				uncached: 0,
				cacheRead: 0,
				cacheWrite: 0,
				output: 0,
				reasoning: 0,
				requests: 0
			};
			map.set(k, sl);
		}
		sl.uncached += s.cacheMiss;
		sl.cacheRead += s.cacheRead;
		sl.cacheWrite += s.cacheWrite;
		sl.output += s.output;
		sl.reasoning += s.reasoning;
		sl.requests += 1;
	}
	return [...map.values()];
}

function foldSamplesToHourly(samples) {
	const tokens = new Array(24).fill(0);
	const requests = new Array(24).fill(0);
	for (const s of samples) {
		const h = Number.isInteger(s.hour) && s.hour >= 0 && s.hour < 24
			? s.hour
			: (s.time ? new Date(s.time).getHours() : -1);
		if (h < 0 || h >= 24) continue;
		const tot = (s.cacheMiss || 0) + (s.cacheRead || 0) + (s.cacheWrite || 0) + (s.output || 0);
		tokens[h] += tot;
		requests[h] += 1;
	}
	return { tokens, requests };
}

function foldSamplesToHourlySlices(samples) {
	const map = new Map();
	for (const s of samples) {
		const h = Number.isInteger(s.hour) && s.hour >= 0 && s.hour < 24
			? s.hour
			: (s.time ? new Date(s.time).getHours() : -1);
		if (h < 0 || h >= 24) continue;
		const k = `${s.day}|${h}|${s.model}|${s.provider}`;
		let sl = map.get(k);
		if (!sl) {
			sl = {
				date: s.day,
				hour: h,
				model: s.model,
				provider: s.provider,
				uncached: 0,
				cacheRead: 0,
				cacheWrite: 0,
				output: 0,
				requests: 0
			};
			map.set(k, sl);
		}
		sl.uncached += s.cacheMiss || 0;
		sl.cacheRead += s.cacheRead || 0;
		sl.cacheWrite += s.cacheWrite || 0;
		sl.output += s.output || 0;
		sl.requests += 1;
	}
	return [...map.values()];
}

/** O(1) 流式遥测叠加：复用已缓存的历史基线，在流式吐字期间无需重扫全部历史事件 */
function overlayLiveTelemetry(baseRes, live) {
	if (!live || !live.streaming) return baseRes.telemetry;
	const nowTs = Date.now();
	const baseTel = baseRes.telemetry;
	const turnStartRef = live.turnStartTs || live.stepStartTs || nowTs;
	const stepStartRef = live.stepStartTs || turnStartRef;
	const stepFirstTok = live.stepFirstTokenTs || 0;
	const turnFirstTok = live.turnFirstTokenTs || stepFirstTok;
	const totalMs = Math.max(0, nowTs - turnStartRef);
	let ttftMs = 0;
	if (turnFirstTok > turnStartRef) ttftMs = turnFirstTok - turnStartRef;
	else if (stepFirstTok > stepStartRef) ttftMs = stepFirstTok - stepStartRef;

	const liveStepTokens = live.stepDeltaChars > 0 ? Math.round(live.stepDeltaChars / 2.8) : 0;
	let streamMs = 0;
	if (stepFirstTok > 0 && nowTs > stepFirstTok) {
		const streamEndRef = (live.lastChunkTs > stepFirstTok && (nowTs - live.lastChunkTs) > 1500)
			? live.lastChunkTs
			: nowTs;
		streamMs = Math.max(0, streamEndRef - stepFirstTok);
	}
	const decodeOutput = streamMs >= 200 ? liveStepTokens : 0;
	const prevTurnOut = baseRes.currentTurnOutput || 0;
	const effectiveOutput = prevTurnOut + liveStepTokens;
	const e2eTokPerSec = totalMs >= 50 && effectiveOutput > 0
		? Math.round((effectiveOutput / (totalMs / 1000)) * 10) / 10
		: 0;
	const hasDistinctStream = streamMs >= 50 && (ttftMs > 0 || (totalMs > 0 && Math.abs(totalMs - streamMs) >= 50));
	const streamTokPerSec = hasDistinctStream && decodeOutput > 0
		? Math.round((decodeOutput / (streamMs / 1000)) * 10) / 10
		: 0;

	return {
		streaming: true,
		turnIndex: baseTel ? baseTel.turnIndex : 1,
		turnSteps: baseTel ? baseTel.turnSteps : 0,
		totalTurns: baseTel ? baseTel.totalTurns : 1,
		totalCalls: baseTel ? baseTel.totalCalls : baseRes.samples.length,
		totalSteps: baseTel ? (baseTel.totalSteps || baseTel.totalCalls) : baseRes.samples.length,
		sessionAvgTokPerSec: baseTel ? (baseTel.sessionAvgTokPerSec || 0) : 0,
		totalMs: Math.round(totalMs),
		ttftMs: Math.round(ttftMs),
		streamMs: Math.round(hasDistinctStream ? streamMs : 0),
		streamTokPerSec,
		e2eTokPerSec,
		turnNetDelta: baseTel ? baseTel.turnNetDelta : liveStepTokens,
		turnCacheHitPercent: baseTel ? baseTel.turnCacheHitPercent : 0,
		reasoningPercent: (live.stepDeltaChars || 0) > 0
			? Math.max(0, Math.min(100, Math.round(((live.stepReasoningChars || 0) / live.stepDeltaChars) * 100)))
			: (baseTel ? baseTel.reasoningPercent : 0),
		contentPercent: (live.stepDeltaChars || 0) > 0
			? (100 - Math.max(0, Math.min(100, Math.round(((live.stepReasoningChars || 0) / live.stepDeltaChars) * 100))))
			: (baseTel ? baseTel.contentPercent : 100),
		hasReasoningBreakdown: (live.stepDeltaChars || 0) > 0
			? ((live.stepReasoningChars || 0) > 0)
			: (baseTel ? baseTel.hasReasoningBreakdown : false)
	};
}

/** 持久化磁盘预聚合缓存路径（支持通过 DTK_FOLD_CACHE_PATH 覆盖以便测试隔离） */
function resolveFoldCachePath() {
	if (process.env.DTK_FOLD_CACHE_PATH) return process.env.DTK_FOLD_CACHE_PATH;
	try {
		return join(homedir(), '.dsh', 'cache', 'dtk-fold-v2.json');
	} catch {
		return join(tmpdir(), 'dsh-theme-kit-fold-v2.json');
	}
}

/** DSH 0.3 移除了 settings.register；插件自己的配置持久化到用户缓存目录（可用 DTK_CONFIG_PATH 隔离测试） */
function resolveConfigPath() {
	if (process.env.DTK_CONFIG_PATH) return process.env.DTK_CONFIG_PATH;
	try {
		return join(homedir(), '.dsh', 'cache', 'dtk-config-v1.json');
	} catch {
		return join(tmpdir(), 'dsh-theme-kit-config-v1.json');
	}
}

function loadDiskConfig(filePath) {
	try {
		if (!filePath || !existsSync(filePath)) return {};
		const raw = JSON.parse(readFileSync(filePath, 'utf8'));
		const cfg = raw && typeof raw === 'object' && raw.config && typeof raw.config === 'object' ? raw.config : raw;
		return cfg && typeof cfg === 'object' && !Array.isArray(cfg) ? cfg : {};
	} catch {
		return {};
	}
}

function saveDiskConfig(filePath, config) {
	try {
		if (!filePath || !config || typeof config !== 'object') return false;
		const dir = dirname(filePath);
		if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
		const tmp = filePath + '.tmp.' + process.pid;
		try {
			writeFileSync(tmp, JSON.stringify({ v: 1, savedAt: Date.now(), config }), 'utf8');
			renameSync(tmp, filePath);
		} catch (err) {
			try { unlinkSync(tmp); } catch {}
			throw err;
		}
		return true;
	} catch {
		return false;
	}
}

function cleanupOrphanTmpFiles(filePath) {
	try {
		if (!filePath) return;
		const dir = dirname(filePath);
		if (!existsSync(dir)) return;
		const prefix = basename(filePath) + '.tmp.';
		const names = readdirSync(dir);
		for (const name of names) {
			if (name.startsWith(prefix)) {
				try { unlinkSync(join(dir, name)); } catch {}
			}
		}
	} catch {}
}

function loadDiskFoldCache(filePath) {
	cleanupOrphanTmpFiles(filePath);
	// 顺手清理旧版 v1 缓存文件，避免目录残留
	try {
		if (filePath && filePath.endsWith('dtk-fold-v2.json')) {
			const legacy = filePath.slice(0, -7) + 'v1.json';
			if (existsSync(legacy)) unlinkSync(legacy);
		}
	} catch {}
	try {
		if (!filePath || !existsSync(filePath)) return new Map();
		const raw = JSON.parse(readFileSync(filePath, 'utf8'));
		if (!raw || raw.v !== 3 || typeof raw.entries !== 'object' || raw.entries === null) return new Map();
		const map = new Map();
		for (const [id, entry] of Object.entries(raw.entries)) {
			if (entry && typeof entry.key === 'string' && Array.isArray(entry.slices) && Array.isArray(entry.hourlySlices) && entry.hourly && Array.isArray(entry.hourly.tokens) && entry.hourly.tokens.length === 24) {
				map.set(id, entry);
			}
		}
		return map;
	} catch {
		return new Map();
	}
}

function saveDiskFoldCache(filePath, map) {
	try {
		if (!filePath) return;
		const dir = dirname(filePath);
		if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
		const entries = {};
		for (const [id, v] of map.entries()) {
			// 只持久化磁盘已落盘会话的紧凑预聚合摘要，跳过易变 live:* 条目
			if (v && typeof v.key === 'string' && v.key.startsWith('rev:')) {
				entries[id] = { key: v.key, isSubagent: Boolean(v.isSubagent), slices: v.slices, hourly: v.hourly || null, hourlySlices: Array.isArray(v.hourlySlices) ? v.hourlySlices : [] };
			}
		}
		const tmp = filePath + '.tmp.' + process.pid;
		try {
			writeFileSync(tmp, JSON.stringify({ v: 3, savedAt: Date.now(), entries }), 'utf8');
			renameSync(tmp, filePath);
		} catch {
			try { unlinkSync(tmp); } catch {}
		}
	} catch {}
}

/** 按日历日推进构建精确 N 天桶（彻底免疫夏令时 DST 23h/25h 漂移） */
export function buildDailyDays(now, days) {
	const d0 = new Date(now);
	const y = d0.getFullYear();
	const m = d0.getMonth();
	const day = d0.getDate();
	const map = new Map();
	for (let i = days - 1; i >= 0; i--) {
		const cur = new Date(y, m, day - i, 0, 0, 0, 0);
		const key = localDayKey(cur.getTime());
		map.set(key, {
			date: key,
			ts: cur.getTime(),
			uncachedInputTokens: 0,
			cacheReadTokens: 0,
			cacheWriteTokens: 0,
			outputTokens: 0,
			reasoningTokens: 0,
			totalTokens: 0,
			netTokens: 0,
			weightedTokens: 0,
			requests: 0
		});
	}
	return map;
}

export function buildDaily182(now) {
	return buildDailyDays(now, 182);
}

export function buildDaily365(now) {
	return buildDailyDays(now, 365);
}

export function aggregate(now, allSamples, sessionSummaries, titleMap, totalScannedSessions, elapsedMs) {
	const daily365Map = buildDaily365(now);
	const daily182Map = buildDaily182(now);
	const todayKey = localDayKey(now);

	const sliceMap = new Map();
	const hourlySliceMap = new Map();
	const sessionMap = new Map();
	const sessionScopeMap = new Map();
	const allTimeSliceMap = new Map();
	const allTimeHourlySliceMap = new Map();
	const allTimeSessionScopeMap = new Map();
	let earliestDate = '';
	const hourlyTokens = new Array(24).fill(0);
	const hourlyRequests = new Array(24).fill(0);
	let allTotalTokens = 0;

	const recordScopeInto = (targetMap, sessionId, isSubagent, dateStr, model, provider) => {
		if (!sessionId || !dateStr) return;
		let sc = targetMap.get(sessionId);
		if (!sc) {
			sc = { isSubagent: Boolean(isSubagent), combos: new Set() };
			targetMap.set(sessionId, sc);
		}
		sc.combos.add(`${dateStr}|${model || ''}|${provider || ''}`);
	};

	const recordSessionScope = (sessionId, isSubagent, dateStr, model, provider) => {
		recordScopeInto(sessionScopeMap, sessionId, isSubagent, dateStr, model, provider);
	};

	const addHourlyInto = (targetMap, dateStr, h, model, provider, unc, cr, cw, out, reqs) => {
		const k = `${dateStr}|${h}|${model}|${provider}`;
		let hsl = targetMap.get(k);
		if (!hsl) {
			hsl = { date: dateStr, hour: h, model, provider, uncached: 0, cacheRead: 0, cacheWrite: 0, output: 0, requests: 0 };
			targetMap.set(k, hsl);
		}
		hsl.uncached += unc;
		hsl.cacheRead += cr;
		hsl.cacheWrite += cw;
		hsl.output += out;
		hsl.requests += reqs;
	};

	const addHourlySlice = (dateStr, h, model, provider, unc, cr, cw, out, reqs) => {
		if (!dateStr || !Number.isInteger(h) || h < 0 || h >= 24) return;
		addHourlyInto(allTimeHourlySliceMap, dateStr, h, model, provider, unc, cr, cw, out, reqs);
		if (!daily365Map.has(dateStr)) return;
		addHourlyInto(hourlySliceMap, dateStr, h, model, provider, unc, cr, cw, out, reqs);
	};

	const addToBucket = (bucket, s, total, net, weighted) => {
		bucket.uncachedInputTokens += s.cacheMiss;
		bucket.cacheReadTokens += s.cacheRead;
		bucket.cacheWriteTokens += s.cacheWrite;
		bucket.outputTokens += s.output;
		bucket.reasoningTokens += s.reasoning;
		bucket.totalTokens += total;
		bucket.netTokens += net;
		bucket.weightedTokens += weighted;
		bucket.requests += 1;
	};

	const addSlice = (sessionId, isSubagent, slIn) => {
		const dayKey = slIn.date || slIn.day;
		if (!dayKey || typeof dayKey !== 'string') return;
		const uncached = slIn.uncached !== void 0 ? slIn.uncached : slIn.cacheMiss;
		const cacheRead = slIn.cacheRead || 0;
		const cacheWrite = slIn.cacheWrite || 0;
		const output = slIn.output || 0;
		const reasoning = slIn.reasoning || 0;
		const reqs = slIn.requests !== void 0 ? slIn.requests : 1;
		if (!earliestDate || dayKey < earliestDate) earliestDate = dayKey;
		const allSk = `${dayKey}|${slIn.model}|${slIn.provider}`;
		let allSl = allTimeSliceMap.get(allSk);
		if (!allSl) {
			allSl = {
				date: dayKey,
				ts: slIn.ts || 0,
				model: slIn.model,
				provider: slIn.provider,
				uncached: 0,
				cacheRead: 0,
				cacheWrite: 0,
				output: 0,
				reasoning: 0,
				requests: 0
			};
			allTimeSliceMap.set(allSk, allSl);
		}
		allSl.uncached += uncached;
		allSl.cacheRead += cacheRead;
		allSl.cacheWrite += cacheWrite;
		allSl.output += output;
		allSl.reasoning += reasoning;
		allSl.requests += reqs;
		recordScopeInto(allTimeSessionScopeMap, sessionId, isSubagent, dayKey, slIn.model, slIn.provider);
		const dayBucket = daily365Map.get(dayKey);
		if (!dayBucket) return;

		const input = uncached + cacheRead + cacheWrite;
		const total = input + output;
		const net = uncached + output;
		const weighted = calcWeighted(uncached, cacheRead, cacheWrite, output);
		allTotalTokens += total;

		const fakeS = { cacheMiss: uncached, cacheRead, cacheWrite, output, reasoning };
		addToBucket(dayBucket, fakeS, total, net, weighted);
		dayBucket.requests += (reqs - 1);
		const bucket182 = daily182Map.get(dayKey);
		if (bucket182) {
			addToBucket(bucket182, fakeS, total, net, weighted);
			bucket182.requests += (reqs - 1);
		}

		const sk = `${dayKey}|${slIn.model}|${slIn.provider}`;
		let sl = sliceMap.get(sk);
		if (!sl) {
			sl = {
				date: dayKey,
				ts: dayBucket.ts,
				model: slIn.model,
				provider: slIn.provider,
				uncached: 0,
				cacheRead: 0,
				cacheWrite: 0,
				output: 0,
				reasoning: 0,
				requests: 0
			};
			sliceMap.set(sk, sl);
		}
		sl.uncached += uncached;
		sl.cacheRead += cacheRead;
		sl.cacheWrite += cacheWrite;
		sl.output += output;
		sl.reasoning += reasoning;
		sl.requests += reqs;

		if (sessionId && !sessionMap.has(sessionId)) {
			sessionMap.set(sessionId, { id: sessionId, isSubagent: Boolean(isSubagent) });
		}
		recordSessionScope(sessionId, isSubagent, dayKey, slIn.model, slIn.provider);
	};

	for (const s of allSamples) {
		if (s && Array.isArray(s.slices)) {
			for (const slIn of s.slices) addSlice(s.id, s.isSubagent, slIn);
			if (Array.isArray(s.hourlySlices)) {
				for (const hs of s.hourlySlices) {
					addHourlySlice(hs.date, hs.hour, hs.model, hs.provider, hs.uncached || 0, hs.cacheRead || 0, hs.cacheWrite || 0, hs.output || 0, hs.requests || 0);
				}
			}
			if (s.hourly && Array.isArray(s.hourly.tokens) && Array.isArray(s.hourly.requests)) {
				for (let h = 0; h < 24; h++) {
					hourlyTokens[h] += Number(s.hourly.tokens[h]) || 0;
					hourlyRequests[h] += Number(s.hourly.requests[h]) || 0;
				}
			}
		} else if (s) {
			addSlice(s.sessionId, s.isSubagent, s);
			const h = Number.isInteger(s.hour) && s.hour >= 0 && s.hour < 24
				? s.hour
				: (s.time ? new Date(s.time).getHours() : -1);
			if (h >= 0 && h < 24) {
				const unc = s.cacheMiss || 0;
				const cr = s.cacheRead || 0;
				const cw = s.cacheWrite || 0;
				const out = s.output || 0;
				hourlyTokens[h] += unc + cr + cw + out;
				hourlyRequests[h] += 1;
				addHourlySlice(s.day || (s.time ? localDayKey(s.time) : ''), h, s.model || 'unknown', s.provider || 'unknown', unc, cr, cw, out, 1);
			}
		}
	}

	let peakHour = -1;
	let peakHourVal = 0;
	let totalHourTokens = 0;
	let nightHourTokens = 0;
	for (let h = 0; h < 24; h++) {
		const v = hourlyTokens[h];
		totalHourTokens += v;
		if (h >= 22 || h <= 4) nightHourTokens += v;
		if (v > peakHourVal) {
			peakHourVal = v;
			peakHour = h;
		}
	}
	const nightSharePct = totalHourTokens > 0 ? Math.round((nightHourTokens / totalHourTokens) * 100) : 0;

	let mainSessionCount = 0;
	let subagentSessionCount = 0;
	for (const s of sessionMap.values()) {
		if (s.isSubagent) subagentSessionCount += 1;
		else mainSessionCount += 1;
	}

	const sessionScopes = [...sessionScopeMap.values()].map((sc) => ({
		isSubagent: sc.isSubagent,
		combos: [...sc.combos]
	}));
	const allTimeSessionScopes = [...allTimeSessionScopeMap.values()].map((sc) => ({
		isSubagent: sc.isSubagent,
		combos: [...sc.combos]
	}));
	const firstDate = earliestDate || todayKey;
	let allSpanDays = 1;
	try {
		const d0 = Date.parse(firstDate + 'T00:00:00Z');
		const d1 = Date.parse(todayKey + 'T00:00:00Z');
		if (Number.isFinite(d0) && Number.isFinite(d1) && d1 >= d0) {
			allSpanDays = Math.max(1, Math.round((d1 - d0) / 86400000) + 1);
		}
	} catch {}

	return {
		todayKey,
		daily182: [...daily182Map.values()],
		daily365: [...daily365Map.values()],
		slices: [...sliceMap.values()],
		hourlySlices: [...hourlySliceMap.values()],
		sessionScopes,
		...(allTimeSliceMap.size > sliceMap.size ? {
			allTimeSlices: [...allTimeSliceMap.values()],
			allTimeHourlySlices: [...allTimeHourlySliceMap.values()],
			allTimeSessionScopes
		} : {}),
		allTimeBounds: { firstDate, lastDate: todayKey, totalDays: allSpanDays },
		hourly: {
			tokens: hourlyTokens,
			requests: hourlyRequests,
			peakHour,
			nightSharePct
		},
		meta: {
			scannedSessions: totalScannedSessions,
			attributedSessions: sessionMap.size,
			mainSessionCount,
			subagentSessionCount,
			totalRequests: [...sliceMap.values()].reduce((acc, x) => acc + x.requests, 0),
			elapsedMs: Math.round(elapsedMs * 100) / 100
		},
		_allTotalTokens: allTotalTokens
	};
}

function makeSettingsSchema() {
	const uid = 'dsh-theme-kit.settings';
	const snapshot = {
		type: 'object',
		dict: {
			themeId: { type: 'string', default: DEFAULT_CONFIG.themeId },
			ambientTheme: { type: 'string', default: DEFAULT_CONFIG.ambientTheme },
			stageDecorTheme: { type: 'string', default: DEFAULT_CONFIG.stageDecorTheme },
			iconTheme: { type: 'string', default: DEFAULT_CONFIG.iconTheme },
			paletteDepth: { type: 'number', default: DEFAULT_CONFIG.paletteDepth },
			appearance: { type: 'string', default: DEFAULT_CONFIG.appearance },
			contrast: { type: 'string', default: DEFAULT_CONFIG.contrast },
			statsEnabled: { type: 'boolean', default: DEFAULT_CONFIG.statsEnabled },
			capsuleEnabled: { type: 'boolean', default: DEFAULT_CONFIG.capsuleEnabled },
			autoUpdateCheck: { type: 'boolean', default: DEFAULT_CONFIG.autoUpdateCheck },
			soundEnabled: { type: 'boolean', default: DEFAULT_CONFIG.soundEnabled },
			statsRefreshSec: { type: 'number', default: DEFAULT_CONFIG.statsRefreshSec },
			ambientFx: { type: 'boolean', default: DEFAULT_CONFIG.ambientFx },
			eqDock: { type: 'boolean', default: DEFAULT_CONFIG.eqDock },
			stageActors: { type: 'boolean', default: DEFAULT_CONFIG.stageActors },
			stageWeather: { type: 'boolean', default: DEFAULT_CONFIG.stageWeather },
			composerDecor: { type: 'boolean', default: DEFAULT_CONFIG.composerDecor },
			composerTopArt: { type: 'boolean', default: DEFAULT_CONFIG.composerTopArt },
			composerCornerArt: { type: 'boolean', default: DEFAULT_CONFIG.composerCornerArt },
			sidebarEq: { type: 'boolean', default: DEFAULT_CONFIG.sidebarEq },
			sidebarEqAnim: { type: 'boolean', default: DEFAULT_CONFIG.sidebarEqAnim },
			workspaceVinyl: { type: 'boolean', default: DEFAULT_CONFIG.workspaceVinyl },
			playStopBtn: { type: 'boolean', default: DEFAULT_CONFIG.playStopBtn },
			playBtnStyle: { type: 'string', default: DEFAULT_CONFIG.playBtnStyle },
			playBtnPulse: { type: 'boolean', default: DEFAULT_CONFIG.playBtnPulse },
			lowSpecMode: { type: 'boolean', default: DEFAULT_CONFIG.lowSpecMode },
			ambientDensity: { type: 'number', default: DEFAULT_CONFIG.ambientDensity },
			ambientScale: { type: 'number', default: DEFAULT_CONFIG.ambientScale },
			ambientSpeed: { type: 'number', default: DEFAULT_CONFIG.ambientSpeed },
			ambientOpacity: { type: 'number', default: DEFAULT_CONFIG.ambientOpacity }
		},
		meta: {}
	};
	const schema = (value) => {
		const s = value !== null && typeof value === 'object' && !Array.isArray(value) ? value : {};
		const ap = s.appearance === 'light' || s.appearance === 'dark' ? s.appearance : DEFAULT_CONFIG.appearance;
		const ct = s.contrast === 'strong' ? 'strong' : DEFAULT_CONFIG.contrast;
		return {
			themeId: normalizeThemeId(s.themeId),
			ambientTheme: normalizeMixSlotId(s.ambientTheme),
			stageDecorTheme: normalizeMixSlotId(s.stageDecorTheme),
			iconTheme: normalizeMixSlotId(s.iconTheme),
			paletteDepth: normalizeRate(s.paletteDepth, DEFAULT_CONFIG.paletteDepth, 1.5, 0.1, 0.2),
			appearance: ap,
			contrast: ct,
			statsEnabled: s.statsEnabled === void 0 ? DEFAULT_CONFIG.statsEnabled : Boolean(s.statsEnabled),
			capsuleEnabled: s.capsuleEnabled === void 0 ? DEFAULT_CONFIG.capsuleEnabled : Boolean(s.capsuleEnabled),
			autoUpdateCheck: s.autoUpdateCheck === void 0 ? DEFAULT_CONFIG.autoUpdateCheck : Boolean(s.autoUpdateCheck),
			soundEnabled: s.soundEnabled === void 0 ? DEFAULT_CONFIG.soundEnabled : Boolean(s.soundEnabled),
			statsRefreshSec: normalizeStatsRefreshSec(s.statsRefreshSec),
			ambientFx: s.ambientFx === void 0 ? DEFAULT_CONFIG.ambientFx : Boolean(s.ambientFx),
			eqDock: s.eqDock === void 0 ? DEFAULT_CONFIG.eqDock : Boolean(s.eqDock),
			stageActors: s.stageActors === void 0 ? DEFAULT_CONFIG.stageActors : Boolean(s.stageActors),
			stageWeather: s.stageWeather === void 0 ? DEFAULT_CONFIG.stageWeather : Boolean(s.stageWeather),
			composerDecor: s.composerDecor === void 0 ? DEFAULT_CONFIG.composerDecor : Boolean(s.composerDecor),
			composerTopArt: s.composerTopArt === void 0 ? DEFAULT_CONFIG.composerTopArt : Boolean(s.composerTopArt),
			composerCornerArt: s.composerCornerArt === void 0 ? DEFAULT_CONFIG.composerCornerArt : Boolean(s.composerCornerArt),
			sidebarEq: s.sidebarEq === void 0 ? DEFAULT_CONFIG.sidebarEq : Boolean(s.sidebarEq),
			sidebarEqAnim: s.sidebarEqAnim === void 0 ? DEFAULT_CONFIG.sidebarEqAnim : Boolean(s.sidebarEqAnim),
			workspaceVinyl: s.workspaceVinyl === void 0 ? DEFAULT_CONFIG.workspaceVinyl : Boolean(s.workspaceVinyl),
			playStopBtn: s.playStopBtn === void 0 ? DEFAULT_CONFIG.playStopBtn : Boolean(s.playStopBtn),
			playBtnStyle: (s.playBtnStyle === 'plane' || s.playBtnStyle === 'vinyl') ? s.playBtnStyle : 'arrow',
			playBtnPulse: s.playBtnPulse === void 0 ? DEFAULT_CONFIG.playBtnPulse : Boolean(s.playBtnPulse),
			lowSpecMode: s.lowSpecMode === void 0 ? DEFAULT_CONFIG.lowSpecMode : Boolean(s.lowSpecMode),
			ambientDensity: normalizeRate(s.ambientDensity, DEFAULT_CONFIG.ambientDensity, 5.0, 0.5),
			ambientScale: normalizeRate(s.ambientScale, DEFAULT_CONFIG.ambientScale, 5.0, 0.5),
			ambientSpeed: normalizeRate(s.ambientSpeed, DEFAULT_CONFIG.ambientSpeed, 5.0, 0.5, 0),
			ambientOpacity: normalizeRate(s.ambientOpacity, DEFAULT_CONFIG.ambientOpacity, 1.0, 0.1, 0.1)
		};
	};
	schema.type = 'object';
	schema.dict = snapshot.dict;
	schema.meta = snapshot.meta;
	schema.toJSON = () => ({ uid, refs: { [uid]: snapshot } });
	return schema;
}

/** P0-7 修复：超 64KB 先停止收集/暂停读流（不提前 destroy 导致收不到 413），并监听 aborted/close 防止悬挂 */
export function readBody(req) {
	return new Promise((resolve, reject) => {
		const MAX_BYTES = 65536;
		const rawLen = req && req.headers && req.headers['content-length'];
		if (rawLen !== void 0) {
			const parsedLen = Number(rawLen);
			if (Number.isFinite(parsedLen) && parsedLen > MAX_BYTES) {
				try { if (typeof req.pause === 'function') req.pause(); } catch {}
				reject(new Error('payload too large'));
				return;
			}
		}
		const chunks = [];
		let total = 0;
		let settled = false;
		const cleanup = () => {
			try {
				if (typeof req.off === 'function') {
					req.off('data', onData);
					req.off('end', onEnd);
					req.off('error', onError);
					req.off('aborted', onAbort);
					req.off('close', onClose);
				} else if (typeof req.removeListener === 'function') {
					req.removeListener('data', onData);
					req.removeListener('end', onEnd);
					req.removeListener('error', onError);
					req.removeListener('aborted', onAbort);
					req.removeListener('close', onClose);
				}
			} catch {}
		};
		const fail = (err, pauseOnly) => {
			if (settled) return;
			settled = true;
			cleanup();
			try {
				if (pauseOnly) {
					if (typeof req.pause === 'function') req.pause();
				} else if (typeof req.destroy === 'function') {
					req.destroy();
				}
			} catch {}
			reject(err);
		};
		const onData = (chunk) => {
			if (settled) return;
			const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
			total += buf.length;
			if (total > MAX_BYTES) {
				fail(new Error('payload too large'), true);
				return;
			}
			chunks.push(buf);
		};
		const onEnd = () => {
			if (settled) return;
			settled = true;
			cleanup();
			resolve(Buffer.concat(chunks).toString('utf8'));
		};
		const onError = (err) => fail(err, false);
		const onAbort = () => fail(new Error('request aborted'), false);
		const onClose = () => {
			if (!settled && req && !req.complete) {
				fail(new Error('request closed'), false);
			}
		};
		req.on('data', onData);
		req.on('end', onEnd);
		req.on('error', onError);
		req.on('aborted', onAbort);
		req.on('close', onClose);
	});
}

async function mapConcurrent(items, limit, worker) {
	if (items.length === 0) return;
	let cursor = 0;
	const runners = [];
	const n = Math.min(limit, items.length);
	for (let i = 0; i < n; i++) {
		runners.push((async () => {
			while (cursor < items.length) {
				const idx = cursor++;
				await worker(items[idx]);
			}
		})());
	}
	await Promise.all(runners);
}

/** 修复 P1-9：分批拉取全部会话标题，不再截断前 60 条 */
export async function readAllTitles(query, ids) {
	const titleMap = new Map();
	if (!query || typeof query.readTitleSnapshots !== 'function' || !Array.isArray(ids) || ids.length === 0) {
		return titleMap;
	}
	for (let i = 0; i < ids.length; i += TITLE_BATCH_SIZE) {
		const batch = ids.slice(i, i + TITLE_BATCH_SIZE);
		try {
			const rows = await query.readTitleSnapshots(batch);
			if (Array.isArray(rows)) {
				for (const item of rows) {
					if (item && item.id && item.title) titleMap.set(String(item.id), String(item.title));
				}
			}
		} catch {}
	}
	return titleMap;
}

function mountWebStats(webCtx, getConnection, getSettings) {
	if (!webCtx || !webCtx.webServer || typeof webCtx.webServer.register !== 'function') {
		try { if (webCtx && webCtx.logger && typeof webCtx.logger.warn === 'function') webCtx.logger.warn('dsh-theme-kit: webServer unavailable, skipping routes'); } catch {}
		return;
	}
	let cached = { at: 0, json: null, etag: '', payload: null };
	let invalidated = true;
	let invalidationSeq = 0;
	let listMemo = { at: 0, value: null };
	const markInvalidated = () => {
		invalidated = true;
		invalidationSeq += 1;
		listMemo = { at: 0, value: null };
	};
	let inflight = null;
	let inflightSeq = -1;
	let inflightCfgGen = -1;
	let configWriteChain = Promise.resolve();
	let disposed = false;
	let configGen = 0;
	const makeEtag = (str) => `W/"${createHash('sha1').update(String(str || '')).digest('hex').slice(0, 16)}"`;
	const foldCachePath = resolveFoldCachePath();
	const sessionFoldCache = loadDiskFoldCache(foldCachePath);
	const liveFoldCache = new Map(); // sessionId -> { key, res, summary }
	let diskSaveTimer = null;
	const scheduleDiskCacheSave = () => {
		if (disposed || diskSaveTimer !== null) return;
		diskSaveTimer = setTimeout(() => {
			diskSaveTimer = null;
			if (!disposed) saveDiskFoldCache(foldCachePath, sessionFoldCache);
		}, 1200);
		if (diskSaveTimer && typeof diskSaveTimer.unref === 'function') diskSaveTimer.unref();
	};
	// 实时流式遥测追踪器（严格分离 turn 级与 step 级计时，杜绝多步串台与首包虚高）
	const liveStreamMap = new Map();
	const pruneStaleStream = (st, nowTs) => {
		if (!st || !st.streaming) return st;
		const refTs = st.lastChunkTs || st.stepFirstTokenTs || st.stepStartTs || st.turnStartTs || 0;
		if (refTs > 0 && nowTs - refTs > LIVE_STREAM_IDLE_TIMEOUT_MS) {
			const baseStart = st.stepStartTs || st.turnStartTs;
			if (baseStart > 0 && st.stepFirstTokenTs > baseStart) {
				st.lastCompletedTtftMs = st.stepFirstTokenTs - baseStart;
				st.lastCompletedStreamMs = Math.max(0, refTs - st.stepFirstTokenTs);
			}
			st.streaming = false;
		}
		return st;
	};

	let updateCache = { at: 0, result: null };
	let updateInflight = null;

	const configStorePath = resolveConfigPath();
	let fallbackConfig = { ...DEFAULT_CONFIG, ...loadDiskConfig(configStorePath) };
	let scope = null;

	const diagLogs = [];
	const diagLog = (level, tag, detail) => {
		try {
			diagLogs.push({
				ts: new Date().toISOString(),
				level: String(level || 'info'),
				tag: String(tag || 'core'),
				detail: typeof detail === 'string' ? detail : JSON.stringify(detail)
			});
			if (diagLogs.length > DIAG_LOG_MAX) diagLogs.splice(0, diagLogs.length - DIAG_LOG_MAX);
		} catch {}
	};
	diagLog('info', 'boot', { version: PLUGIN_VERSION, loadedDiskCacheEntries: sessionFoldCache.size });

	const warn = (msg) => {
		diagLog('warn', 'host', String(msg));
		try {
			if (webCtx.logger && typeof webCtx.logger.warn === 'function') webCtx.logger.warn(msg);
		} catch {}
	};

	const checkSecurity = (req, res) => {
		const conn = typeof getConnection === 'function' ? getConnection() : null;
		if (conn && typeof conn.requestRejection === 'function') {
			const rejected = conn.requestRejection(req);
			if (rejected) {
				res.writeHead(403, { 'content-type': 'application/json; charset=utf-8' });
				res.end(JSON.stringify({ error: String(rejected) }));
				return false;
			}
		}
		return true;
	};

	try {
		const settingsSvc = (typeof getSettings === 'function' ? getSettings() : null);
		if (settingsSvc && typeof settingsSvc.register === 'function') {
			scope = settingsSvc.register('dsh-theme-kit', makeSettingsSchema());
		}
	} catch (err) {
		warn(`dsh-theme-kit: settings register fallback: ${String(err)}`);
	}

	const getConfig = () => {
		try {
			const cfg = (scope && typeof scope.get === 'function' ? scope.get() : fallbackConfig) || fallbackConfig;
			return {
				themeId: normalizeThemeId(cfg.themeId),
				ambientTheme: normalizeMixSlotId(cfg.ambientTheme),
				stageDecorTheme: normalizeMixSlotId(cfg.stageDecorTheme),
				iconTheme: normalizeMixSlotId(cfg.iconTheme),
				paletteDepth: normalizeRate(cfg.paletteDepth, DEFAULT_CONFIG.paletteDepth, 1.5, 0.1, 0.2),
				appearance: cfg.appearance === 'light' || cfg.appearance === 'dark' ? cfg.appearance : DEFAULT_CONFIG.appearance,
				contrast: cfg.contrast === 'strong' ? 'strong' : DEFAULT_CONFIG.contrast,
				statsEnabled: cfg.statsEnabled !== false,
				capsuleEnabled: cfg.capsuleEnabled !== false,
				autoUpdateCheck: cfg.autoUpdateCheck !== false,
				soundEnabled: Boolean(cfg.soundEnabled),
				statsRefreshSec: normalizeStatsRefreshSec(cfg.statsRefreshSec),
				ambientFx: cfg.ambientFx !== false,
				eqDock: cfg.eqDock !== false,
				stageActors: cfg.stageActors !== false,
				stageWeather: cfg.stageWeather !== false,
				composerDecor: cfg.composerDecor !== false,
				composerTopArt: cfg.composerTopArt !== false,
				composerCornerArt: cfg.composerCornerArt !== false,
				sidebarEq: cfg.sidebarEq !== false,
				sidebarEqAnim: cfg.sidebarEqAnim !== false,
				workspaceVinyl: cfg.workspaceVinyl !== false,
				playStopBtn: cfg.playStopBtn !== false,
				playBtnStyle: (cfg.playBtnStyle === 'plane' || cfg.playBtnStyle === 'vinyl') ? cfg.playBtnStyle : 'arrow',
				playBtnPulse: cfg.playBtnPulse !== false,
				lowSpecMode: Boolean(cfg.lowSpecMode),
				ambientDensity: normalizeRate(cfg.ambientDensity, DEFAULT_CONFIG.ambientDensity, 5.0, 0.5),
				ambientScale: normalizeRate(cfg.ambientScale, DEFAULT_CONFIG.ambientScale, 5.0, 0.5),
				ambientSpeed: normalizeRate(cfg.ambientSpeed, DEFAULT_CONFIG.ambientSpeed, 5.0, 0.5, 0),
				ambientOpacity: normalizeRate(cfg.ambientOpacity, DEFAULT_CONFIG.ambientOpacity, 1.0, 0.1, 0.1)
			};
		} catch {
			return { ...fallbackConfig };
		}
	};

	// DSH 0.3: title lives in the log-backed sessionTitle fold (SessionHeader no longer carries title/model/updatedAt).
	const getSessionTitleService = () => {
		try {
			if (typeof webCtx.get === 'function') return webCtx.get('sessionTitle') || null;
			return webCtx.sessionTitle || null;
		} catch {
			return null;
		}
	};

	const titleFromEvents = (events) => {
		if (!Array.isArray(events)) return '';
		for (let i = events.length - 1; i >= 0; i -= 1) {
			const ev = events[i];
			if (ev && ev.type === 'session/title' && ev.data && typeof ev.data.title === 'string' && ev.data.title) {
				return ev.data.title;
			}
		}
		return '';
	};

	const resolveSessionTitle = (session, header, events) => {
		let title = (header && (header.title || header.name)) || '';
		if (session) {
			try {
				const svc = getSessionTitleService();
				const snap = svc && typeof svc.get === 'function' ? svc.get(session) : null;
				if (snap && typeof snap.title === 'string' && snap.title) title = snap.title;
			} catch {}
		}
		if (!title) title = titleFromEvents(events);
		return title || '';
	};

	const readPersistedEvents = async (id) => {
		const sp = webCtx.sessionPersistence;
		if (!sp) return [];
		if (typeof sp.open === 'function') {
			const handle = await sp.open(id, 'read');
			try {
				const res = await handle.read();
				return (res && Array.isArray(res.events)) ? res.events : [];
			} finally {
				try {
					if (handle && typeof handle.close === 'function') await handle.close();
				} catch {}
			}
		}
		if (typeof sp.inspect === 'function') {
			const res = await sp.inspect(id);
			return (res && Array.isArray(res.events)) ? res.events : [];
		}
		return [];
	};

	const listPersistedSnapshots = async () => {
		const now = Date.now();
		if (listMemo.value && now - listMemo.at < LIST_TTL_MS) return listMemo.value;
		const sp = webCtx.sessionPersistence;
		if (!sp) return [];
		const seqBefore = invalidationSeq;
		try {
			let value = [];
			if (typeof sp.list === 'function') value = await sp.list();
			else if (typeof sp.listSnapshots === 'function') value = await sp.listSnapshots();
			const arr = Array.isArray(value) ? value : [];
			if (!disposed && seqBefore === invalidationSeq) {
				listMemo = { at: now, value: arr };
			}
			return arr;
		} catch (error) {
			warn(`dsh-theme-kit: sessionPersistence list failed: ${String(error)}`);
			return listMemo.value || [];
		}
	};

	const checkUpdate = async (force) => {
		const cfg = getConfig();
		const now = Date.now();
		if (!force && !cfg.autoUpdateCheck) {
			return {
				enabled: false,
				currentVersion: PLUGIN_VERSION,
				latestVersion: PLUGIN_VERSION,
				hasUpdate: false,
				releaseUrl: RELEASE_PAGE_URL,
				tgzUrl: RELEASE_TGZ_URL,
				cliCommand: `dsh plugin --profile web add github:${GITHUB_REPO}`,
				checkedAt: now
			};
		}
		if (!force && updateCache.result && now - updateCache.at < UPDATE_CACHE_TTL_MS) {
			return updateCache.result;
		}
		if (updateInflight) return updateInflight;

		updateInflight = (async () => {
			try {
				if (typeof fetch !== 'function') {
					return {
						enabled: true,
						currentVersion: PLUGIN_VERSION,
						latestVersion: PLUGIN_VERSION,
						hasUpdate: false,
						releaseUrl: RELEASE_PAGE_URL,
						tgzUrl: RELEASE_TGZ_URL,
						cliCommand: `dsh plugin --profile web add github:${GITHUB_REPO}`,
						checkedAt: now,
						error: 'fetch unavailable'
					};
				}
				const ac = typeof AbortController === 'function' ? new AbortController() : null;
				const timer = ac ? setTimeout(() => ac.abort(), 5000) : null;
				try {
					const resp = await fetch(RELEASE_API_URL, {
						headers: {
							accept: 'application/vnd.github+json',
							'user-agent': `dsh-theme-kit/${PLUGIN_VERSION}`
						},
						signal: ac ? ac.signal : void 0
					});
					if (!resp.ok) throw new Error(resp.status === 404 ? '尚未发布 Release' : `HTTP ${resp.status}`);
					const data = await resp.json();
					const tag = String((data && data.tag_name) || PLUGIN_VERSION).replace(/^v/i, '');
					const assets = Array.isArray(data && data.assets) ? data.assets : [];
					const tgzAsset = assets.find((a) => a && typeof a.name === 'string' && a.name.endsWith('.tgz'));
					const res = {
						enabled: true,
						currentVersion: PLUGIN_VERSION,
						latestVersion: tag,
						hasUpdate: isNewerVersion(tag, PLUGIN_VERSION),
						releaseUrl: (data && data.html_url) || RELEASE_PAGE_URL,
						tgzUrl: (tgzAsset && tgzAsset.browser_download_url) || RELEASE_TGZ_URL,
						cliCommand: `dsh plugin --profile web add github:${GITHUB_REPO}`,
						publishedAt: (data && data.published_at) || '',
						checkedAt: now
					};
					updateCache = { at: now, result: res };
					return res;
				} finally {
					if (timer) clearTimeout(timer);
				}
			} catch (error) {
				return {
					enabled: true,
					currentVersion: PLUGIN_VERSION,
					latestVersion: PLUGIN_VERSION,
					hasUpdate: false,
					releaseUrl: RELEASE_PAGE_URL,
					tgzUrl: RELEASE_TGZ_URL,
					cliCommand: `dsh plugin --profile web add github:${GITHUB_REPO}`,
					checkedAt: now,
					error: String(error && error.message ? error.message : error)
				};
			} finally {
				updateInflight = null;
			}
		})();

		return updateInflight;
	};

	const gather = async () => {
		const compactSessions = [];
		const liveMap = new Map();
		const nowTs = Date.now();
		const cutoff366d = nowTs - 366 * 86400000;
		let diskCacheDirty = false;

		try {
			const live = webCtx.sessions && typeof webCtx.sessions.list === 'function' ? webCtx.sessions.list() : [];
			for (const session of live) {
				if (!session || !session.id) continue;
				liveMap.set(String(session.id), session);
			}
		} catch (error) {
			warn(`dsh-theme-kit: sessions.list failed: ${String(error)}`);
		}

		const snapshots = await listPersistedSnapshots();
		const entries = [];
		const seen = new Set();

		for (const snap of snapshots) {
			const header = snap && snap.header ? snap.header : snap;
			if (!header || !header.id) continue;
			const id = String(header.id);
			seen.add(id);
			let updatedAtHint = header.updatedAt !== void 0 ? header.updatedAt : (snap && snap.updatedAt !== void 0 ? snap.updatedAt : void 0);
			if (updatedAtHint === void 0 && snap && snap.location && typeof snap.location.path === 'string') {
				try { updatedAtHint = statSync(snap.location.path).mtimeMs; } catch {}
			}
			entries.push({
				id,
				header,
				revision: snap && snap.revision !== void 0 ? String(snap.revision) : String(header.updatedAt || 'static'),
				updatedAtHint
			});
		}

		for (const [id, session] of liveMap) {
			if (!seen.has(id)) {
				entries.push({
					id,
					header: (session && session.header) || session,
					revision: 'live'
				});
			}
		}

		const activeIds = new Set(entries.map((e) => e.id));
		for (const key of sessionFoldCache.keys()) {
			if (!activeIds.has(key)) {
				sessionFoldCache.delete(key);
				diskCacheDirty = true;
			}
		}

		await mapConcurrent(entries, DISK_CONCURRENCY, async (entry) => {
			try {
				const liveSession = liveMap.get(entry.id);
				const st = liveStreamMap.get(entry.id) || null;
				const h = entry.header || {};
				const isSubagent = Boolean(h.origin === 'subagent' || h.kind === 'subagent');

				// P1 优化：若非活跃磁盘会话的 updatedAt 明确早于 366 天前，直接跳过不读盘
				if (!liveSession) {
					const updSource = entry.updatedAtHint !== void 0 ? entry.updatedAtHint : h.updatedAt;
					const updRaw = typeof updSource === 'string' ? Date.parse(updSource) : Number(updSource);
					if (Number.isFinite(updRaw) && updRaw > 0 && updRaw < cutoff366d) {
						return;
					}
				}

				const cacheKey = liveSession
					? `live:${liveSession.seq !== void 0 ? liveSession.seq : nowTs}:${st && st.streaming ? (st.stepDeltaChars || 0) : 0}`
					: `rev:${entry.revision}`;

				const hit = sessionFoldCache.get(entry.id);
				if (hit && hit.key === cacheKey && Array.isArray(hit.slices) && Array.isArray(hit.hourlySlices) && hit.hourly) {
					compactSessions.push({ id: entry.id, isSubagent: hit.isSubagent, slices: hit.slices, hourly: hit.hourly, hourlySlices: hit.hourlySlices });
					return;
				}

				let events = [];
				if (liveSession) {
					if (typeof liveSession.snapshotEvents === 'function') events = liveSession.snapshotEvents();
					else if (Array.isArray(liveSession.events)) events = liveSession.events;
				} else {
					events = await readPersistedEvents(entry.id);
				}

				const meta = {
					id: entry.id,
					title: resolveSessionTitle(liveSession, h, events) || entry.id.slice(0, 12),
					model: (liveSession && liveSession.header && liveSession.header.model) || h.model || '',
					createdAt: Number(h.createdAt) || 0,
					isSubagent
				};
				const res = collectSessionSamples(meta, events, st);
				const compactSlices = foldSamplesToCompact(res.samples);
				const compactHourly = foldSamplesToHourly(res.samples);
				const compactHourlySlices = foldSamplesToHourlySlices(res.samples);
				if (sessionFoldCache.has(entry.id)) sessionFoldCache.delete(entry.id);
				while (sessionFoldCache.size >= 4000) {
					const oldestFoldKey = sessionFoldCache.keys().next().value;
					if (oldestFoldKey === void 0) break;
					sessionFoldCache.delete(oldestFoldKey);
				}
				sessionFoldCache.set(entry.id, { key: cacheKey, isSubagent, slices: compactSlices, hourly: compactHourly, hourlySlices: compactHourlySlices });
				if (!liveSession) diskCacheDirty = true;
				compactSessions.push({ id: entry.id, isSubagent, slices: compactSlices, hourly: compactHourly, hourlySlices: compactHourlySlices });
			} catch (error) {
				warn(`dsh-theme-kit: summarize ${entry.id} failed: ${String(error)}`);
			}
		});

		if (diskCacheDirty) scheduleDiskCacheSave();
		diagLog('info', 'gather', { entries: entries.length, cached: sessionFoldCache.size, diskDirty: diskCacheDirty });
		return { samples: compactSessions, summaries: [], titleMap: null, totalScannedSessions: entries.length };
	};

	/** 轻量单会话实时遥测端点（只读目标 sessionId，响应体 < 500B，流式期间毫秒级刷新） */
	const getActiveStreamingIds = () => {
		const now = Date.now();
		const set = new Set();
		for (const [sid, st] of liveStreamMap.entries()) {
			if (pruneStaleStream(st, now) && st.streaming) {
				set.add(sid);
				if (set.size >= 32) break;
			}
		}
		// 兼容多步工具调用间隙：若宿主会话状态仍为 running/streaming，同样计入活跃播放列表
		try {
			const liveList = webCtx.sessions && typeof webCtx.sessions.list === 'function' ? webCtx.sessions.list() : [];
			for (const s of liveList) {
				if (!s || !s.id) continue;
				if (s.running === true || s.isRunning === true || s.status === 'running' || s.status === 'streaming') {
					set.add(String(s.id));
					if (set.size >= 32) break;
				}
			}
		} catch {}
		return [...set];
	};

	const buildLiveSessionPayload = async (sessionId) => {
		const config = getConfig();
		const activeSessionIds = getActiveStreamingIds();
		if (!config.statsEnabled) return { enabled: false, config, activeSessionIds, session: null };
		if (!sessionId) return { enabled: true, config, activeSessionIds, session: null };

		let targetLive = null;
		try {
			const live = webCtx.sessions && typeof webCtx.sessions.list === 'function' ? webCtx.sessions.list() : [];
			targetLive = live.find((s) => s && String(s.id) === sessionId) || null;
		} catch {}

		const st = pruneStaleStream(liveStreamMap.get(sessionId) || null, Date.now());
		const header = (targetLive && targetLive.header) || targetLive || {};
		const liveKey = targetLive
			? `live:${targetLive.seq !== void 0 ? targetLive.seq : 'noseq'}`
			: `disk:${Math.floor(Date.now() / 15000)}`;

		let cachedLive = liveFoldCache.get(sessionId);
		let res = null;
		let totals = null;

		if (cachedLive && cachedLive.key === liveKey && (!targetLive || targetLive.seq !== void 0)) {
			if (!(st && st.streaming) && cachedLive.idleSession) {
				return { enabled: true, config, activeSessionIds, session: cachedLive.idleSession };
			}
			res = cachedLive.res;
			totals = cachedLive.totals;
		} else {
			let events = [];
			if (targetLive) {
				events = typeof targetLive.snapshotEvents === 'function'
					? targetLive.snapshotEvents()
					: (Array.isArray(targetLive.events) ? targetLive.events : []);
			} else {
				try {
					events = await readPersistedEvents(sessionId);
				} catch {
					return { enabled: true, config, activeSessionIds, session: null };
				}
			}
			const meta = {
				id: sessionId,
				title: resolveSessionTitle(targetLive, header, events) || sessionId.slice(0, 12),
				model: (targetLive && targetLive.header && targetLive.header.model) || header.model || '',
				createdAt: Number(header.createdAt) || 0,
				isSubagent: Boolean(header.origin === 'subagent' || header.kind === 'subagent')
			};
			// 仅用已落盘/已结算事件计算历史基线，避免把瞬态 streaming 状态固化到基线缓存里
			res = collectSessionSamples(meta, events, null);
			let totUncached = 0, totCR = 0, totCW = 0, totOut = 0;
			for (const s of res.samples) {
				totUncached += s.cacheMiss;
				totCR += s.cacheRead;
				totCW += s.cacheWrite;
				totOut += s.output;
			}
			const totIn = totUncached + totCR + totCW;
			totals = {
				totUncached,
				totCR,
				totCW,
				totOut,
				totAll: totIn + totOut,
				avgCache: totIn > 0 ? Math.round((totCR / totIn) * 10000) / 100 : 0
			};
			while (liveFoldCache.size >= 32) {
				const firstKey = liveFoldCache.keys().next().value;
				if (firstKey === void 0) break;
				liveFoldCache.delete(firstKey);
			}
			cachedLive = { key: liveKey, res, totals, idleSession: null };
			liveFoldCache.set(sessionId, cachedLive);
		}

		// O(1) 叠加实时流式状态（或末次结算追踪器）
		const isLiveStreaming = Boolean(st && st.streaming);
		const effectiveTelemetry = isLiveStreaming
			? overlayLiveTelemetry(res, st)
			: res.telemetry;
		let sessionObj;
		if (res.samples.length === 0 && !isLiveStreaming && !effectiveTelemetry) {
			sessionObj = {
				id: sessionId,
				model: res.latestModel,
				hasUsage: false,
				contextTokens: res.lastContextInput,
				contextLimit: res.lastContextWindow || inferContextWindow(res.latestModel),
				cacheHitPercent: 0,
				telemetry: null
			};
		} else {
			sessionObj = {
				id: sessionId,
				model: res.latestModel,
				hasUsage: res.samples.length > 0 || isLiveStreaming || Boolean(effectiveTelemetry),
				contextTokens: res.lastContextInput,
				contextLimit: res.lastContextWindow || inferContextWindow(res.latestModel),
				cacheHitPercent: totals.avgCache,
				totalTokens: totals.totAll,
				uncachedInputTokens: totals.totUncached,
				cacheReadTokens: totals.totCR,
				cacheWriteTokens: totals.totCW,
				outputTokens: totals.totOut,
				telemetry: effectiveTelemetry
			};
		}
		if (!isLiveStreaming && cachedLive) cachedLive.idleSession = sessionObj;
		return { enabled: true, config, activeSessionIds, session: sessionObj };
	};

	const computeSnapshot = async () => {
		const config = getConfig();
		const now = Date.now();
		if (!config.statsEnabled) {
			const payload = { enabled: false, version: PLUGIN_VERSION, config, generatedAt: now };
			const json = JSON.stringify(payload);
			const etag = makeEtag(JSON.stringify({ enabled: false, version: PLUGIN_VERSION, config }));
			return { payload, json, etag };
		}
		const effectiveTtlMs = config.statsRefreshSec > 0 ? Math.min(CACHE_TTL_MS, Math.max(5000, config.statsRefreshSec * 1000)) : CACHE_TTL_MS;
		if (cached.payload !== null && !invalidated && now - cached.at < effectiveTtlMs) {
			return cached;
		}
		if (inflight && inflightSeq === invalidationSeq && inflightCfgGen === configGen) {
			return inflight;
		}

		const snapDataSeq = invalidationSeq;
		const snapCfgGen = configGen;
		const myPromise = (async () => {
			try {
				const t0 = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
				const { samples, summaries, titleMap, totalScannedSessions } = await gather();
				const t1 = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
				const agg = aggregate(now, samples, summaries, titleMap, totalScannedSessions, Math.max(0.1, t1 - t0));
				delete agg._allTotalTokens;
				const latestCfg = snapCfgGen === configGen ? config : getConfig();
				const payload = {
					enabled: true,
					version: PLUGIN_VERSION,
					config: latestCfg,
					generatedAt: now,
					...agg
				};
				const json = JSON.stringify(payload);
				for (const [sid, v] of liveStreamMap.entries()) {
					pruneStaleStream(v, now);
					const refTs = v.lastChunkTs || v.turnStartTs || v.stepStartTs || 0;
					if (!v.streaming && (refTs === 0 || now - refTs > LIVE_STREAM_GC_MS)) {
						liveStreamMap.delete(sid);
					}
				}
				while (liveStreamMap.size > LIVE_STREAM_MAX_ENTRIES) {
					const oldest = liveStreamMap.keys().next().value;
					if (oldest === void 0) break;
					liveStreamMap.delete(oldest);
				}
				const etag = makeEtag(JSON.stringify({ enabled: true, version: PLUGIN_VERSION, config: latestCfg, ...agg }));
				if (!disposed && snapDataSeq === invalidationSeq && snapCfgGen === configGen) {
					cached = { at: now, payload, json, etag };
					invalidated = false;
				}
				return { payload, json, etag };
			} finally {
				if (inflight === myPromise) {
					inflight = null;
					inflightSeq = -1;
					inflightCfgGen = -1;
				}
			}
		})();

		inflight = myPromise;
		inflightSeq = snapDataSeq;
		inflightCfgGen = snapCfgGen;
		return myPromise;
	};

	// 修复 P0-3 + 适配 DSH v2：同时订阅 agent/assistant-stream（实时流帧）与 session/event（持久事件）
	if (typeof webCtx.on === 'function') {
		const ensureLiveState = (sid) => {
			let st = liveStreamMap.get(sid);
			if (!st) {
				if (liveStreamMap.size >= LIVE_STREAM_MAX_ENTRIES) {
					const oldest = liveStreamMap.keys().next().value;
					if (oldest !== void 0) liveStreamMap.delete(oldest);
				}
				st = {
					streaming: false,
					turnStartTs: 0,
					turnFirstTokenTs: 0,
					stepStartTs: 0,
					stepFirstTokenTs: 0,
					stepDeltaChars: 0,
					stepReasoningChars: 0,
					lastChunkTs: 0,
					lastCompletedTtftMs: 0,
					lastCompletedStreamMs: 0
				};
				liveStreamMap.set(sid, st);
			}
			return st;
		};

		// DSH v2 进程本地实时流：agent/assistant-stream（DSH 真实载荷 { frame }，sessionId 位于 frame.attemptId 冒号前）
		webCtx.on('agent/assistant-stream', (payload) => {
			try {
			if (!payload || typeof payload !== 'object') return;
			const frame = (payload.frame && typeof payload.frame === 'object') ? payload.frame : payload;
			const aid = String(frame.attemptId || payload.attemptId || '');
			const sidFromAttempt = aid.includes(':') ? aid.slice(0, aid.lastIndexOf(':')) : '';
			const sid = String(
				payload.sessionId ||
				(payload.session && (payload.session.id || (payload.session.header && payload.session.header.id))) ||
				(payload.agent && payload.agent.session && payload.agent.session.id) ||
				frame.sessionId ||
				sidFromAttempt ||
				''
			);
			if (!sid) return;
			const kind = String(frame.type || frame.kind || payload.type || payload.kind || '').toLowerCase();
			const nowTs = Number(frame.time || payload.time) || Date.now();
			const st = ensureLiveState(sid);

			if (kind === 'start') {
				st.streaming = true;
				if (!st.turnStartTs) st.turnStartTs = nowTs;
				if (!st.stepStartTs) st.stepStartTs = nowTs;
				st.stepFirstTokenTs = 0;
				st.stepDeltaChars = 0;
				st.stepReasoningChars = 0;
				st.lastChunkTs = nowTs;
				markInvalidated();
			} else if (kind === 'chunk') {
				const wasStreaming = st.streaming;
				if (!st.streaming) {
					st.streaming = true;
					if (!st.turnStartTs) st.turnStartTs = nowTs;
					if (!st.stepStartTs) st.stepStartTs = nowTs;
				}
				const ch = frame.chunk && typeof frame.chunk === 'object' ? frame.chunk : frame;
				const ct = String(ch.type || '').toLowerCase();
				const hadFirstTok = Boolean(st.stepFirstTokenTs);
				const text = ch.delta || ch.text || ch.reasoning || ch.thinking || ch.argumentsDelta || '';
				const hasText = typeof text === 'string' && text.length > 0;
				st.lastChunkTs = nowTs;
				if (hasText) {
					if (ct.includes('delta') || ct === 'text' || ct === 'reasoning' || ct === 'thinking' || !ct) {
						if (!st.stepFirstTokenTs) st.stepFirstTokenTs = nowTs;
						if (!st.turnFirstTokenTs) st.turnFirstTokenTs = nowTs;
					}
					st.stepDeltaChars += text.length;
					if (ct.includes('reason') || ct.includes('think')) st.stepReasoningChars += text.length;
				}
				// 仅在流式启动/首 token 时失效一次，避免逐字高频重扫 440 个会话
				if (!wasStreaming || (!hadFirstTok && Boolean(st.stepFirstTokenTs))) markInvalidated();
			} else if (kind === 'end') {
				const baseStart = st.stepStartTs || st.turnStartTs;
				if (baseStart > 0 && st.stepFirstTokenTs > baseStart) {
					st.lastCompletedTtftMs = st.stepFirstTokenTs - baseStart;
					st.lastCompletedStreamMs = Math.max(0, nowTs - st.stepFirstTokenTs);
				}
				st.streaming = false;
				markInvalidated();
			}
			} catch {}
		});

		// DSH 真实双参签名：ctx.on('session/event', (session, event) => ...)
		webCtx.on('session/event', (session, event) => {
			try {
			const ev = event || (session && session.event) || session;
			const type = ev && ev.type;
			const sid = String(
				(session && (session.id || (session.header && session.header.id) || session.sessionId)) ||
				(ev && (ev.sessionId || (ev.data && ev.data.sessionId))) ||
				''
			);
			const nowTs = Number(ev && ev.time) || Date.now();

			if (sid) {
				const st = ensureLiveState(sid);
				const liveSrcKind = (ev && ev.data && ev.data.source && ev.data.source.kind) || (ev && ev.data && ev.data.message && ev.data.message.source && ev.data.message.source.kind);
				if (type === 'turn/start' || (type === 'user/message' && (!liveSrcKind || liveSrcKind === 'user'))) {
					st.streaming = true;
					st.turnStartTs = nowTs;
					st.turnFirstTokenTs = 0;
					st.stepStartTs = nowTs;
					st.stepFirstTokenTs = 0;
					st.stepDeltaChars = 0;
					st.stepReasoningChars = 0;
					st.lastChunkTs = nowTs;
					st.lastCompletedTtftMs = 0;
					st.lastCompletedStreamMs = 0;
				} else if (type === 'step/start') {
					// 关键修复：step/start 只重置本步计时，绝不覆盖 turnStartTs / turnFirstTokenTs
					st.streaming = true;
					if (!st.turnStartTs) st.turnStartTs = nowTs;
					st.stepStartTs = nowTs;
					st.stepFirstTokenTs = 0;
					st.stepDeltaChars = 0;
					st.stepReasoningChars = 0;
					st.lastChunkTs = nowTs;
				} else if (type === 'assistant/chunk' || type === 'assistant/delta' || type === 'assistant/thinking' || type === 'llm/first-token') {
					const wasStreaming = st.streaming;
					const hadFirstTok = Boolean(st.stepFirstTokenTs);
					if (!st.streaming) {
						st.streaming = true;
						if (!st.turnStartTs) st.turnStartTs = nowTs;
						if (!st.stepStartTs) st.stepStartTs = nowTs;
					}
					st.lastChunkTs = nowTs;
					const evCh = ev && ev.data && ev.data.chunk && typeof ev.data.chunk === 'object' ? ev.data.chunk : null;
					const evCt = String((evCh && evCh.type) || '').toLowerCase();
					const text = ev && ev.data && (ev.data.delta || ev.data.text || ev.data.content || ev.data.thinking || (evCh && (evCh.delta || evCh.text || evCh.reasoning || evCh.thinking)));
					const hasText = typeof text === 'string' && text.length > 0;
					if (type === 'llm/first-token' || hasText) {
						if (!st.stepFirstTokenTs) st.stepFirstTokenTs = nowTs;
						if (!st.turnFirstTokenTs) st.turnFirstTokenTs = nowTs;
					}
					if (hasText) {
						st.stepDeltaChars += text.length;
						if (type === 'assistant/thinking' || evCt.includes('reason') || evCt.includes('think')) st.stepReasoningChars += text.length;
					}
					if (!wasStreaming || (!hadFirstTok && Boolean(st.stepFirstTokenTs))) markInvalidated();
				} else if (type === 'assistant/message' || type === 'assistant/attempt') {
					const baseStart = st.stepStartTs || st.turnStartTs;
					if (baseStart > 0 && st.stepFirstTokenTs > baseStart) {
						st.lastCompletedTtftMs = st.stepFirstTokenTs - baseStart;
						st.lastCompletedStreamMs = Math.max(0, nowTs - st.stepFirstTokenTs);
					}
					st.stepDeltaChars = 0;
					st.stepReasoningChars = 0;
					st.streaming = false;
				} else if (type === 'turn/end') {
					st.streaming = false;
					st.turnStartTs = 0;
					st.turnFirstTokenTs = 0;
				} else if (type === 'session/deleted' || type === 'session/disposed') {
					liveStreamMap.delete(sid);
					liveFoldCache.delete(sid);
				}
			}

			// 逐字 chunk/delta/thinking 仅在流式启动/首 token 时于上方触发一次失效，避免高频重扫全部会话
			if (!type || type === 'assistant/message' || type === 'assistant/attempt' || type === 'turn/start' || type === 'step/start' || type === 'turn/end' || type === 'user/message' || type === 'session/created' || type === 'session/deleted' || type === 'session/disposed') {
				markInvalidated();
			}
			} catch {}
		});
		try {
			webCtx.on('session/disposed', (ev) => {
				try {
					const sid = String((ev && (ev.sessionId || ev.id || (ev.data && ev.data.sessionId))) || '');
					if (sid) {
						liveStreamMap.delete(sid);
						liveFoldCache.delete(sid);
						markInvalidated();
					}
				} catch {}
			});
		} catch {}
	}

	if (scope && typeof scope.watch === 'function') {
		webCtx.effect(() => scope.watch(() => {
			configGen += 1;
			markInvalidated();
		}), 'dsh-theme-kit: settings watch');
	}

	webCtx.effect(() => {
		const timer = setTimeout(() => {
			if (!disposed && getConfig().statsEnabled) computeSnapshot().catch(() => {});
		}, 800);
		if (timer && typeof timer.unref === 'function') timer.unref();
		return () => {
			disposed = true;
			clearTimeout(timer);
			if (diskSaveTimer !== null) { clearTimeout(diskSaveTimer); diskSaveTimer = null; }
			liveStreamMap.clear();
			liveFoldCache.clear();
			diagLogs.length = 0;
		};
	}, 'dsh-theme-kit: background warm-up');

	// 路由 1：看板聚合统计（接入 requestRejection 安全围栏）
	webCtx.effect(() => webCtx.webServer.register({
		kind: 'exact',
		path: '/theme-kit/stats',
		// 显式使用当前 webServer 默认的 required 策略：只允许已认证 Peer；旧版再叠加 requestRejection
		auth: 'required',
		handler: async (req, res) => {
			try {
				if (!checkSecurity(req, res)) return;
				if (req.method !== 'GET' && req.method !== 'HEAD') {
					res.writeHead(405, { 'content-type': 'application/json; charset=utf-8' });
					res.end(JSON.stringify({ error: 'method not allowed' }));
					return;
				}
				const snap = await computeSnapshot();
				const reqEtag = req.headers && req.headers['if-none-match'];
				const stripWeak = (v) => String(v || '').trim().replace(/^W\//i, '');
				const etagMatched = Boolean(reqEtag) && String(reqEtag).split(',').some((tok) => {
					const s = tok.trim();
					return s === '*' || stripWeak(s) === stripWeak(snap.etag);
				});
				if (etagMatched) {
					res.writeHead(304, { etag: snap.etag, 'cache-control': 'no-cache' });
					res.end();
					return;
				}
				res.writeHead(200, {
					'content-type': 'application/json; charset=utf-8',
					'cache-control': 'no-cache',
					etag: snap.etag
				});
				res.end(req.method === 'HEAD' ? '' : snap.json);
			} catch (error) {
				diagLog('error', 'http', String(error));
				if (!res.headersSent && !res.writableEnded) {
					res.writeHead(500, { 'content-type': 'application/json; charset=utf-8' });
					res.end(JSON.stringify({ error: 'internal server error' }));
				}
			}
		}
	}), 'dsh-theme-kit: stats route');

	// 路由 2：轻量单会话实时遥测（供底栏胶囊高速轮询，<500B，不串会话）
	webCtx.effect(() => webCtx.webServer.register({
		kind: 'exact',
		path: '/theme-kit/live',
		auth: 'required',
		handler: async (req, res) => {
			try {
				if (!checkSecurity(req, res)) return;
				if (req.method !== 'GET' && req.method !== 'HEAD') {
					res.writeHead(405, { 'content-type': 'application/json; charset=utf-8' });
					res.end(JSON.stringify({ error: 'method not allowed' }));
					return;
				}
				const hdrSid = req.headers && req.headers['x-dtk-session-id'];
				let sid = typeof hdrSid === 'string' ? hdrSid.trim() : '';
				if (!sid && req.url && String(req.url).includes('sessionId=')) {
					const m = String(req.url).match(/[?&]sessionId=([^&]+)/);
					if (m) { try { sid = decodeURIComponent(m[1]); } catch { sid = m[1]; } }
				}
				const payload = await buildLiveSessionPayload(sid);
				res.writeHead(200, {
					'content-type': 'application/json; charset=utf-8',
					'cache-control': 'no-store'
				});
				res.end(req.method === 'HEAD' ? '' : JSON.stringify(payload));
			} catch (error) {
				diagLog('error', 'http', String(error));
				if (!res.headersSent && !res.writableEnded) {
					res.writeHead(500, { 'content-type': 'application/json; charset=utf-8' });
					res.end(JSON.stringify({ error: 'internal server error' }));
				}
			}
		}
	}), 'dsh-theme-kit: live route');

	// 路由 3：更新检测（接入 requestRejection 安全围栏）
	webCtx.effect(() => webCtx.webServer.register({
		kind: 'exact',
		path: '/theme-kit/update-check',
		auth: 'required',
		handler: async (req, res) => {
			try {
				if (!checkSecurity(req, res)) return;
				if (req.method !== 'GET' && req.method !== 'HEAD') {
					res.writeHead(405, { 'content-type': 'application/json; charset=utf-8' });
					res.end(JSON.stringify({ error: 'method not allowed' }));
					return;
				}
				const urlStr = String(req.url || '');
				const forceHdr = req.headers && req.headers['x-dtk-force'];
				const force = forceHdr === '1' || urlStr.includes('force=1');
				const result = await checkUpdate(force);
				res.writeHead(200, {
					'content-type': 'application/json; charset=utf-8',
					'cache-control': 'no-store'
				});
				res.end(req.method === 'HEAD' ? '' : JSON.stringify(result));
			} catch (error) {
				diagLog('error', 'http', String(error));
				if (!res.headersSent && !res.writableEnded) {
					res.writeHead(500, { 'content-type': 'application/json; charset=utf-8' });
					res.end(JSON.stringify({ error: 'internal server error' }));
				}
			}
		}
	}), 'dsh-theme-kit: update-check route');

	// 路由 5：诊断日志导出（接入 requestRejection 安全围栏，不含任何对话正文）
	webCtx.effect(() => webCtx.webServer.register({
		kind: 'exact',
		path: '/theme-kit/diag',
		auth: 'required',
		handler: async (req, res) => {
			try {
				if (!checkSecurity(req, res)) return;
				if (req.method !== 'GET' && req.method !== 'HEAD') {
					res.writeHead(405, { 'content-type': 'application/json; charset=utf-8' });
					res.end(JSON.stringify({ error: 'method not allowed' }));
					return;
				}
				const payload = {
					plugin: 'dsh-theme-kit',
					version: PLUGIN_VERSION,
					exportedAt: new Date().toISOString(),
					runtime: {
						node: typeof process !== 'undefined' ? process.version : '',
						platform: typeof process !== 'undefined' ? process.platform : '',
						tz: Intl.DateTimeFormat().resolvedOptions().timeZone || ''
					},
					config: getConfig(),
					caches: {
						sessionFoldCacheSize: sessionFoldCache.size,
						liveFoldCacheSize: liveFoldCache.size,
						liveStreamMapSize: liveStreamMap.size,
						hasSnapshot: cached.payload !== null
					},
					logs: diagLogs.slice(-DIAG_LOG_MAX)
				};
				res.writeHead(200, {
					'content-type': 'application/json; charset=utf-8',
					'cache-control': 'no-store'
				});
				res.end(req.method === 'HEAD' ? '' : JSON.stringify(payload, null, 2));
			} catch (error) {
				diagLog('error', 'http', String(error));
				if (!res.headersSent && !res.writableEnded) {
					res.writeHead(500, { 'content-type': 'application/json; charset=utf-8' });
					res.end(JSON.stringify({ error: 'internal server error' }));
				}
			}
		}
	}), 'dsh-theme-kit: diag route');

	// 路由 4：配置写入（接入 requestRejection 安全围栏）
	webCtx.effect(() => webCtx.webServer.register({
		kind: 'exact',
		path: '/theme-kit/config',
		auth: 'required',
		handler: async (req, res) => {
			const send = (status, body) => {
				if (res.headersSent || res.writableEnded) return;
				const headers = { 'content-type': 'application/json; charset=utf-8' };
				if (status === 413) headers.connection = 'close';
				res.writeHead(status, headers);
				res.end(JSON.stringify(body));
			};
			try {
				if (!checkSecurity(req, res)) return;
				if (req.method !== 'POST') {
					send(405, { error: 'method not allowed' });
					return;
				}
				let parsed;
				try {
					parsed = JSON.parse(await readBody(req));
				} catch (err) {
					const msg = String(err && err.message || '');
					if (msg.includes('aborted') || msg.includes('closed')) return;
					const isTooLarge = msg.includes('too large');
					send(isTooLarge ? 413 : 400, { error: isTooLarge ? 'payload too large' : 'invalid JSON body' });
					return;
				}
				if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
					send(400, { error: 'body must be a JSON object' });
					return;
				}
				const writeTask = configWriteChain.then(async () => {
					if (disposed) {
						send(503, { ok: false, error: 'plugin disposed' });
						return;
					}
					const current = getConfig();
					const next = { ...current };
					if (typeof parsed.themeId === 'string') { const rawTid = parsed.themeId.trim(); const mappedTid = LEGACY_THEME_ID_MAP[rawTid] || rawTid; if (ALLOWED_THEME_IDS.includes(mappedTid)) next.themeId = mappedTid; }
					if (parsed.ambientTheme !== void 0) next.ambientTheme = normalizeMixSlotId(parsed.ambientTheme);
					if (parsed.stageDecorTheme !== void 0) next.stageDecorTheme = normalizeMixSlotId(parsed.stageDecorTheme);
					if (parsed.iconTheme !== void 0) next.iconTheme = normalizeMixSlotId(parsed.iconTheme);
					if (parsed.paletteDepth !== void 0) next.paletteDepth = normalizeRate(parsed.paletteDepth, next.paletteDepth, 1.5, 0.1, 0.2);
					if (parsed.appearance === 'light' || parsed.appearance === 'dark' || parsed.appearance === 'auto') next.appearance = parsed.appearance;
					if (parsed.contrast === 'default' || parsed.contrast === 'strong') next.contrast = parsed.contrast;
					if (typeof parsed.statsEnabled === 'boolean') next.statsEnabled = parsed.statsEnabled;
					if (typeof parsed.capsuleEnabled === 'boolean') next.capsuleEnabled = parsed.capsuleEnabled;
					if (typeof parsed.autoUpdateCheck === 'boolean') next.autoUpdateCheck = parsed.autoUpdateCheck;
					if (typeof parsed.soundEnabled === 'boolean') next.soundEnabled = parsed.soundEnabled;
					if (parsed.statsRefreshSec !== void 0) next.statsRefreshSec = normalizeStatsRefreshSec(parsed.statsRefreshSec);
					if (typeof parsed.ambientFx === 'boolean') next.ambientFx = parsed.ambientFx;
					if (typeof parsed.eqDock === 'boolean') next.eqDock = parsed.eqDock;
					if (typeof parsed.stageActors === 'boolean') next.stageActors = parsed.stageActors;
					if (typeof parsed.stageWeather === 'boolean') next.stageWeather = parsed.stageWeather;
					if (typeof parsed.composerDecor === 'boolean') next.composerDecor = parsed.composerDecor;
					if (typeof parsed.composerTopArt === 'boolean') next.composerTopArt = parsed.composerTopArt;
					if (typeof parsed.composerCornerArt === 'boolean') next.composerCornerArt = parsed.composerCornerArt;
					if (typeof parsed.sidebarEq === 'boolean') next.sidebarEq = parsed.sidebarEq;
					if (typeof parsed.sidebarEqAnim === 'boolean') next.sidebarEqAnim = parsed.sidebarEqAnim;
					if (typeof parsed.workspaceVinyl === 'boolean') next.workspaceVinyl = parsed.workspaceVinyl;
					if (typeof parsed.playStopBtn === 'boolean') next.playStopBtn = parsed.playStopBtn;
					if (parsed.playBtnStyle === 'arrow' || parsed.playBtnStyle === 'plane' || parsed.playBtnStyle === 'vinyl') next.playBtnStyle = parsed.playBtnStyle;
					if (typeof parsed.playBtnPulse === 'boolean') next.playBtnPulse = parsed.playBtnPulse;
					if (typeof parsed.lowSpecMode === 'boolean') next.lowSpecMode = parsed.lowSpecMode;
					if (parsed.ambientDensity !== void 0) next.ambientDensity = normalizeRate(parsed.ambientDensity, next.ambientDensity, 5.0, 0.5);
					if (parsed.ambientScale !== void 0) next.ambientScale = normalizeRate(parsed.ambientScale, next.ambientScale, 5.0, 0.5);
					if (parsed.ambientSpeed !== void 0) next.ambientSpeed = normalizeRate(parsed.ambientSpeed, next.ambientSpeed, 5.0, 0.5, 0);
					if (parsed.ambientOpacity !== void 0) next.ambientOpacity = normalizeRate(parsed.ambientOpacity, next.ambientOpacity, 1.0, 0.1, 0.1);
					const savedToDisk = saveDiskConfig(configStorePath, next);
					if (!savedToDisk) {
						diagLog('error', 'config', 'saveDiskConfig failed');
						send(500, { ok: false, error: 'failed to save config' });
						return;
					}
					if (scope && typeof scope.update === 'function') {
						try {
							await scope.update(next);
						} catch (scopeErr) {
							saveDiskConfig(configStorePath, current);
							throw scopeErr;
						}
					}
					if (disposed) {
						send(503, { ok: false, error: 'plugin disposed' });
						return;
					}
					fallbackConfig = next;
					configGen += 1;
					// 仅当 statsEnabled 状态切换时才重算全量统计；UI 胶囊/更新开关直接热更新缓存，避免 400+ 会话重扫 30s
					if (current.statsEnabled !== next.statsEnabled) {
						markInvalidated();
						cached.payload = null;
					} else if (cached.payload && typeof cached.payload === 'object') {
						cached.payload = { ...cached.payload, config: next };
						cached.json = JSON.stringify(cached.payload);
						cached.etag = makeEtag(cached.json);
					}
					diagLog('info', 'config', next);
					send(200, { ok: true, config: next });
				});
				configWriteChain = writeTask.catch(() => {});
				await writeTask;
			} catch (error) {
				diagLog('error', 'config', String(error));
				send(500, { ok: false, error: 'internal server error' });
			}
		}
	}), 'dsh-theme-kit: config route');
}

export function apply(ctx) {
	if (!ctx) return;
	let connectionRef = null;
	let settingsRef = null;
	if (typeof ctx.inject === 'function') {
		ctx.inject(['connection'], (connCtx) => {
			connectionRef = connCtx && connCtx.connection ? connCtx.connection : null;
			if (connCtx && typeof connCtx.effect === 'function') {
				connCtx.effect(() => () => { connectionRef = null; });
			}
		});
		ctx.inject(['settings'], (sCtx) => {
			settingsRef = sCtx && sCtx.settings ? sCtx.settings : null;
			if (sCtx && typeof sCtx.effect === 'function') {
				sCtx.effect(() => () => { settingsRef = null; });
			}
		});
		ctx.inject(['sessions', 'sessionPersistence', 'webServer'], (webCtx) => {
			mountWebStats(webCtx, () => connectionRef, () => settingsRef);
		});
	} else if (ctx && ctx.webServer && typeof ctx.webServer.register === 'function') {
		mountWebStats(ctx, () => null, () => (ctx.settings || null));
	}
}
