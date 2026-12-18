/**
 * dsh-theme-kit 自动化验收测试套件：
 * 覆盖宿主统计聚合与 DST 夏令时、实时流式遥测、安全围栏与有界缓存、
 * 客户端双语渲染、Hooks 防死循环、DOM 增强器与原型补丁完整卸载还原。
 */
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, existsSync, rmSync, writeFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const testFoldCache = join(tmpdir(), `dtk-red-test-fold-${process.pid}-${Date.now()}.json`);
process.env.DTK_FOLD_CACHE_PATH = testFoldCache;
const testConfigPath = join(tmpdir(), `dtk-red-test-config-${process.pid}-${Date.now()}.json`);
process.env.DTK_CONFIG_PATH = testConfigPath;
const staleTmpFile = testFoldCache + '.tmp.99999';
const cleanupVerifyTemps = () => {
	try { rmSync(testFoldCache, { force: true }); } catch {}
	try { rmSync(testConfigPath, { force: true }); } catch {}
	try { rmSync(testConfigPath + '.dst', { force: true }); } catch {}
	try { rmSync(staleTmpFile, { force: true }); } catch {}
};
process.on('exit', cleanupVerifyTemps);
writeFileSync(staleTmpFile, '{"broken":true}', 'utf8');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const readme = readFileSync(join(root, 'README.md'), 'utf8');

// 基础与约束检查：版本号必须与本次发布 tag 对齐
assert.equal(pkg.name, 'dsh-theme-kit');
assert.equal(pkg.version, '1.1.2', 'package.json version 应为 1.1.2');
assert.ok(existsSync(join(root, 'lib/index.js')));
assert.ok(existsSync(join(root, 'lib/client.js')));
assert.ok(existsSync(join(root, 'icon.svg')), '应包含插件图标 icon.svg');
assert.equal(pkg.icon, './icon.svg');
assert.equal(pkg.dsh.icon, './icon.svg');
assert.equal(pkg.exports['./icon'], './icon.svg');
assert.equal(pkg.exports['./cordis.patch.yml'], './cordis.patch.yml', 'package.json exports 应导出 ./cordis.patch.yml');

// P1-8: engines.dsh 放宽至覆盖未来版本及更高版本预发布
assert.ok(pkg.engines && typeof pkg.engines.dsh === 'string');
assert.ok(pkg.engines.dsh.includes('>=0.2.3-0'), 'engines.dsh 应能兜住 0.2.3-alpha.x 等预发布');
assert.ok(pkg.engines.dsh.includes('>=0.3.0-0'), 'engines.dsh 应覆盖 0.3.x 预发布');
assert.ok(pkg.engines.dsh.includes('>=1.0.0-0'), 'engines.dsh 应覆盖未来主版本');
assert.equal(pkg.dsh.compatibility.dsh, pkg.engines.dsh, 'dsh.compatibility.dsh 应与 engines.dsh 一致');

const hostMod = await import(pathToFileURL(join(root, 'lib/index.js')).href);
assert.equal(hostMod.name, 'dsh-theme-kit');
assert.equal(hostMod.inject, undefined);

// 自动模型上下文窗口推断
assert.equal(hostMod.inferContextWindow('DeepSeek-V4.1-Flash'), 1000000);
assert.equal(hostMod.inferContextWindow('Gemini 4 Hydrogen'), 1000000);
assert.equal(hostMod.inferContextWindow('claude-sonnet-4'), 200000);
assert.equal(hostMod.inferContextWindow('deepseek-reasoner'), 128000);

// =========================================================================
// P0-1: 遍历 2026 年每个月的 15 号，断言 buildDaily182 & aggregate 均严格 182 天
// （含夏令时 DST 跨越月，需配合 TZ=America/New_York 实测）
// =========================================================================
for (let month = 1; month <= 12; month++) {
	const ts = new Date(2026, month - 1, 15, 12, 0, 0, 0).getTime();
	const dailyMap = hostMod.buildDaily182(ts);
	assert.equal(dailyMap.size, 182, `2026-${String(month).padStart(2, '0')}-15 buildDaily182 必须为 182 天`);
	const aggCheck = hostMod.aggregate(ts, [], [], new Map(), 0, 1);
	assert.equal(aggCheck.daily182.length, 182, `2026-${String(month).padStart(2, '0')}-15 aggregate.daily182 必须为 182 天`);
	assert.equal(aggCheck.daily365.length, 365, `2026-${String(month).padStart(2, '0')}-15 aggregate.daily365 必须为 365 天`);
	assert.equal(new Set(aggCheck.daily365.map((d) => d.date)).size, 365, `2026-${String(month).padStart(2, '0')}-15 daily365 日期必须全部唯一无重复`);
	const uniqueDates = new Set(aggCheck.daily182.map((d) => d.date));
	assert.equal(uniqueDates.size, 182, `2026-${String(month).padStart(2, '0')}-15 daily182 日期必须全部唯一无重复`);
}

// =========================================================================
// 闰年与跨年边界校验（2028-03-01 / 2027-01-01 / 2026-12-31）
for (const edge of [
	new Date(2028, 2, 1, 12, 0, 0, 0).getTime(),
	new Date(2027, 0, 1, 0, 30, 0, 0).getTime(),
	new Date(2026, 11, 31, 23, 30, 0, 0).getTime()
]) {
	assert.equal(hostMod.buildDaily182(edge).size, 182, '闰年/跨年边界 buildDaily182 必须为 182 天');
	assert.equal(hostMod.buildDaily365(edge).size, 365, '闰年/跨年边界 buildDaily365 必须为 365 天');
}

// DSH v2 内嵌流解析单元测试（ev.data.stream: reasoning-chunks / text-chunks / chunk）
{
	const t0 = 1760000000000;
	const st = hostMod.extractStreamTiming([
		{ type: 'chunk', time: t0 + 1800, chunk: { type: 'block-start' } },
		{ type: 'reasoning-chunks', time0: t0 + 2000, index: 0, dt: [500, 500, 1000], chunks: ['思考1', '思考2', '思考3', '思考4'] },
		{ type: 'text-chunks', time0: t0 + 4500, index: 1, dt: [1000, 1500], chunks: ['正文内容A', '正文内容B', '正文内容C'] }
	]);
	assert.equal(st.blockStartTs, t0 + 1800, '应提取 block-start 时间戳');
	assert.equal(st.firstTokenTs, t0 + 2000, '应提取首个 token 时间戳 time0');
	assert.equal(st.lastChunkTs, t0 + 7000, '应按 time0 + sum(dt) 精确计算末分片时间');
	assert.equal(st.streamSpanMs, 5000, '流式跨度应为 5000ms');
	assert.ok(st.reasoningChars > 0 && st.contentChars > 0, '应统计思考链与正文字符长度');
}

// P1-6: extractContextWindowFromEvent 拒绝 limit/window/capacity 等通用名
// =========================================================================
assert.equal(hostMod.extractContextWindowFromEvent({ data: { limit: 50000 } }), 0, '通用字段 limit 不得被当成上下文窗口');
assert.equal(hostMod.extractContextWindowFromEvent({ data: { window: 32000, capacity: 64000 } }), 0, '通用字段 window/capacity 不得被当成上下文窗口');
assert.equal(hostMod.extractContextWindowFromEvent({ data: { contextWindow: 1000000 } }), 1000000);
assert.equal(hostMod.extractContextWindowFromEvent({ data: { maxContextTokens: 200000 } }), 200000);
assert.equal(hostMod.extractContextWindowFromEvent({ data: { maxInputTokens: 128000 } }), 128000);
assert.equal(hostMod.extractContextWindowFromEvent({ data: { context: { contextLength: 256000 } } }), 256000);

// =========================================================================
// P1-7: isNewerVersion 完整 SemVer 2.0.0 预发布比较
// =========================================================================
assert.equal(hostMod.isNewerVersion('0.1.7', '0.1.7-rc.2'), true, '正式版 0.1.7 应高于预发布 0.1.7-rc.2');
assert.equal(hostMod.isNewerVersion('0.1.7-rc.2', '0.1.7'), false, '预发布 0.1.7-rc.2 不应高于正式版 0.1.7');
assert.equal(hostMod.isNewerVersion('0.1.7-rc.2', '0.1.7-rc.1'), true, '0.1.7-rc.2 应高于 0.1.7-rc.1');
assert.equal(hostMod.isNewerVersion('0.1.7-rc.10', '0.1.7-rc.2'), true, '数字预发布段应按数值比较（10 > 2）');
assert.equal(hostMod.isNewerVersion('0.1.8-rc.1', '0.1.7'), true, '更高补丁版本的预发布应高于旧正式版');
assert.equal(hostMod.isNewerVersion('0.1.7', '0.1.7'), false);

// =========================================================================
// P1-9: readAllTitles 分批拉取超过 60 个会话标题（100 个会话全部命中）
// =========================================================================
const hundredIds = Array.from({ length: 100 }, (_, i) => `sess-bulk-${i + 1}`);
let titleBatchCalls = 0;
const titleMap100 = await hostMod.readAllTitles({
	readTitleSnapshots: async (batch) => {
		titleBatchCalls += 1;
		assert.ok(batch.length <= 60, '单批查询应不超过 60 条');
		return batch.map((id) => ({ id, title: `真实标题-${id}` }));
	}
}, hundredIds);
assert.equal(titleBatchCalls, 2, '100 个会话应分 2 批拉取标题');
assert.equal(titleMap100.size, 100, '100 个会话标题应全部拉齐');
assert.equal(titleMap100.get('sess-bulk-100'), '真实标题-sess-bulk-100');

// =========================================================================
// P0-7: readBody 超过 64KB 时暂停读流（不提前 destroy 导致收不到 413），提前拦截 Content-Length，并处理 aborted/close
// =========================================================================
{
	const fakeReq = new EventEmitter();
	let destroyed = false;
	let paused = false;
	fakeReq.destroy = () => { destroyed = true; };
	fakeReq.pause = () => { paused = true; };
	const p = hostMod.readBody(fakeReq);
	fakeReq.emit('data', Buffer.alloc(40000, 'a'));
	fakeReq.emit('data', Buffer.alloc(40000, 'b'));
	await assert.rejects(p, /payload too large/);
	assert.equal(paused, true, 'readBody 超限时应暂停读流以停止继续收集');
	assert.equal(destroyed, false, 'readBody 超限时不应提前 destroy，确保响应能写完 413');

	const clReq = new EventEmitter();
	clReq.headers = { 'content-length': '70000' };
	let clPaused = false;
	clReq.pause = () => { clPaused = true; };
	await assert.rejects(hostMod.readBody(clReq), /payload too large/);
	assert.equal(clPaused, true, 'Content-Length 超 64KB 应提前拒绝并暂停读流');

	const abortReq = new EventEmitter();
	const abortP = hostMod.readBody(abortReq);
	abortReq.emit('aborted');
	await assert.rejects(abortP, /request aborted/);
}

// =========================================================================
// 宿主路由集成测试：P0-2 / P0-3 / P1-5 / P2-10 / P2-11 / P2-12 / 流式 vs E2E 速度
// =========================================================================
const routes = new Map();
const hostDisposers = [];
const eventHandlers = [];
const streamHandlers = [];
let openCalls = 0;
let rejectReason = null;
const now = Date.now();

const liveSessions = [
	{
		id: 'sess-live-1',
		seq: 5,
		header: { id: 'sess-live-1', title: '实机测试', createdAt: now - 120000 },
		snapshotEvents: () => [{
			type: 'user/message',
			time: now - 53000,
			data: { text: '测试实时遥测' }
		}, {
			type: 'assistant/delta',
			time: now - 46000
		}, {
			type: 'request/context',
			time: now - 31000,
			data: { contextWindow: 1000000, totalTokens: 54000 }
		}, {
			type: 'assistant/message',
			time: now - 30000,
			data: {
				message: { source: { provider: 'deepseek', model: 'DeepSeek-V4.1-Flash' } },
				usage: { inputTokens: 10000, cacheReadTokens: 80000, cacheWriteTokens: 500, outputTokens: 2500, reasoningTokens: 1125 }
			}
		}]
	},
	// DSH v2 真实格式会话：turn/start -> step/start -> assistant/message（内嵌 stream，无顶层 assistant/delta）
	{
		id: 'sess-dsh-v2',
		seq: 4,
		header: { id: 'sess-dsh-v2', title: 'DSH v2 实机格式', createdAt: now - 60000 },
		snapshotEvents: () => [{
			type: 'turn/start',
			time: now - 30000,
			data: { turn: 2 }
		}, {
			type: 'step/start',
			time: now - 29500,
			data: { turn: 2, step: 1 }
		}, {
			type: 'user/message',
			time: now - 29400,
			data: { message: { source: { kind: 'user' } } }
		}, {
			type: 'assistant/message',
			time: now - 10000,
			data: {
				turn: 2,
				step: 1,
				message: {
					source: { provider: 'deepseek', model: 'DeepSeek-V4.1-Flash' },
					content: [
						{ type: 'reasoning', reasoning: '先分析一下问题的根因'.repeat(10) },
						{ type: 'text', text: '最终给出的解决方案如下'.repeat(10) }
					]
				},
				stream: [
					{ type: 'reasoning-chunks', time0: now - 24500, index: 0, dt: [2000, 3000], chunks: ['a', 'b', 'c'] },
					{ type: 'text-chunks', time0: now - 19000, index: 1, dt: [4000, 5000], chunks: ['d', 'e', 'f'] }
				],
				usage: { inputTokens: 8000, cacheReadTokens: 12000, cacheWriteTokens: 0, outputTokens: 2900 }
			}
		}]
	},
	// v0.1.9/0.1.10 关键回归：多步轮次（2 个已结算步骤共输出 2400 tok，随后第 3 步刚开始流式吐字）
	{
		id: 'sess-multistep',
		seq: 6,
		header: { id: 'sess-multistep', title: '多步轮次防虚高测试', createdAt: now - 50000 },
		_snapCalls: 0,
		snapshotEvents() { this._snapCalls += 1; return [{
			type: 'turn/start',
			time: now - 20000,
			data: { turn: 1 }
		}, {
			type: 'step/start',
			time: now - 19500,
			data: { turn: 1, step: 1 }
		}, {
			type: 'assistant/message',
			time: now - 12000,
			data: {
				turn: 1, step: 1,
				message: { source: { provider: 'deepseek', model: 'DeepSeek-V4.1-Flash' } },
				stream: [{ type: 'text-chunks', time0: now - 18000, index: 0, dt: [3000, 3000], texts: ['a', 'b', 'c'] }],
				usage: { inputTokens: 1000, cacheReadTokens: 99000, cacheWriteTokens: 0, outputTokens: 1200 }
			}
		}, {
			type: 'step/start',
			time: now - 11000,
			data: { turn: 1, step: 2 }
		}, {
			type: 'assistant/message',
			time: now - 4000,
			data: {
				turn: 1, step: 2,
				message: { source: { provider: 'deepseek', model: 'DeepSeek-V4.1-Flash' } },
				stream: [{ type: 'text-chunks', time0: now - 10000, index: 0, dt: [3000, 3000], texts: ['d', 'e', 'f'] }],
				usage: { inputTokens: 500, cacheReadTokens: 99500, cacheWriteTokens: 0, outputTokens: 1200 }
			}
		}]; }
	},
	// 思考链回退回归：content 仅保留 text 块，但 stream 含 reasoning-chunks(300) + text-chunks(700)，期望 30%
	{
		id: 'sess-stream-reason-fallback',
		seq: 7,
		header: { id: 'sess-stream-reason-fallback', title: '思考链流回退测试', createdAt: now - 45000 },
		snapshotEvents: () => [{
			type: 'turn/start',
			time: now - 15000,
			data: { turn: 1 }
		}, {
			type: 'step/start',
			time: now - 14500,
			data: { turn: 1, step: 1 }
		}, {
			type: 'assistant/message',
			time: now - 5000,
			data: {
				turn: 1, step: 1,
				message: {
					source: { provider: 'deepseek', model: 'DeepSeek-V4.1-Flash' },
					content: [{ type: 'text', text: '仅保留压缩后的正文块' }]
				},
				stream: [
					{ type: 'reasoning-chunks', time0: now - 13000, index: 0, dt: [1000], chunks: ['r'.repeat(300)] },
					{ type: 'text-chunks', time0: now - 11000, index: 1, dt: [2000], chunks: ['t'.repeat(700)] }
				],
				usage: { inputTokens: 500, cacheReadTokens: 4500, cacheWriteTokens: 0, outputTokens: 350 }
			}
		}]
	},
	// DSH v2 中断/失败尝试会话：仅有 assistant/attempt（含 stream，无 usage）
	{
		id: 'sess-attempt-only',
		seq: 3,
		header: { id: 'sess-attempt-only', title: '中断流测试', createdAt: now - 40000 },
		snapshotEvents: () => [{
			type: 'turn/start',
			time: now - 12000,
			data: { turn: 1 }
		}, {
			type: 'step/start',
			time: now - 11000,
			data: { turn: 1, step: 1 }
		}, {
			type: 'assistant/attempt',
			time: now - 5000,
			data: {
				turn: 1,
				step: 1,
				stream: [
					{ type: 'text-chunks', time0: now - 9000, index: 0, dt: [1500, 2500], texts: ['部分', '中断', '输出'] }
				]
			}
		}]
	},
	// P0-2: 新建会话刚发问、尚未产生任何 usage
	{
		id: 'sess-brand-new',
		seq: 1,
		header: { id: 'sess-brand-new', title: '新建对话', createdAt: now - 1000 },
		snapshotEvents: () => [{
			type: 'user/message',
			time: now - 500,
			data: { text: '你好' }
		}]
	},
	// 仅有 user/message + assistant/message（无 delta / 无 TTFT）：验证不会把端到端速度冒充为流式速度
	{
		id: 'sess-no-ttft',
		seq: 2,
		header: { id: 'sess-no-ttft', title: '无流式时间戳', createdAt: now - 20000 },
		snapshotEvents: () => [{
			type: 'user/message',
			time: now - 10000,
			data: { text: 'hi' }
		}, {
			type: 'assistant/message',
			time: now - 5000,
			data: {
				message: { source: { provider: 'deepseek', model: 'deepseek-chat' } },
				usage: { inputTokens: 1000, cacheReadTokens: 0, outputTokens: 500 }
			}
		}]
	}
];

const mockWebCtx = {
	logger: { warn: () => {} },
	get: () => null,
	on: (evt, fn) => { if (evt === 'session/event') eventHandlers.push(fn); if (evt === 'agent/assistant-stream') streamHandlers.push(fn); },
	effect: (fn) => {
		const d = fn();
		if (typeof d === 'function') hostDisposers.push(d);
	},
	settings: {
		register: (_ns, schema) => {
			let st = schema({});
			return { get: () => st, watch: () => () => {}, update: async (x) => { st = schema(x); } };
		}
	},
	sessions: { list: () => liveSessions },
	sessionPersistence: {
		list: async () => [
			{
				header: { id: 'sess-disk-1', title: '子代理', origin: 'subagent', parentSession: 'sess-live-1', createdAt: now - 2 * 86400000 },
				revision: 'rev-42'
			},
			// 300 天前的历史记录：属于「一年（365天）」窗口，不属于「半年（182天）」窗口
			{
				header: { id: 'sess-old-300d', title: '300天前旧会话', createdAt: now - 300 * 86400000 },
				revision: 'rev-old-300'
			},
			// P1-5: 400 天前的历史记录（200 万 token）：超出一年窗口，必须同时被 daily365 与 slices 排除
			{
				header: { id: 'sess-old-400d', title: '400天前超窗会话', createdAt: now - 400 * 86400000, updatedAt: now - 400 * 86400000 },
				revision: 'rev-old-400'
			}
		],
		open: async (id) => {
			openCalls += 1;
			if (id === 'sess-old-300d') {
				return {
					read: async () => ({
						events: [{
							type: 'assistant/message',
							time: now - 300 * 86400000,
							data: {
								message: { source: { provider: 'deepseek', model: 'deepseek-chat' } },
								usage: { inputTokens: 1000000, cacheReadTokens: 0, outputTokens: 50000 }
							}
						}]
					}),
					close: async () => {}
				};
			}
			if (id === 'sess-old-400d') {
				return {
					read: async () => ({
						events: [{
							type: 'assistant/message',
							time: now - 400 * 86400000,
							data: {
								message: { source: { provider: 'deepseek', model: 'deepseek-chat' } },
								usage: { inputTokens: 2000000, cacheReadTokens: 0, outputTokens: 100000 }
							}
						}]
					}),
					close: async () => {}
				};
			}
			return {
				read: async () => ({
					events: [{
						type: 'assistant/message',
						time: now - 2 * 86400000,
						data: {
							message: { source: { provider: 'deepseek', model: 'deepseek-chat' } },
							usage: { inputTokens: 3000, cacheReadTokens: 2000, outputTokens: 1000 }
						}
					}]
				}),
				close: async () => {}
			};
		}
	},
	webServer: {
		register: (route) => {
			routes.set(route.path, route.handler);
			return () => routes.delete(route.path);
		}
	}
};

const mockConnCtx = {
	connection: { requestRejection: () => rejectReason },
	effect: (fn) => {
		const d = fn();
		if (typeof d === 'function') hostDisposers.push(d);
	}
};

const strictProxy = (allowed, target) => new Proxy(target, {
	get(obj, prop) {
		if (['sessions', 'sessionPersistence', 'webServer', 'settings', 'connection'].includes(String(prop)) && !allowed.includes(String(prop))) {
			throw new Error(`cannot get property ${String(prop)} without inject`);
		}
		return obj[prop];
	}
});

hostMod.apply({
	inject: (deps, cb) => {
		if (deps.includes('connection')) cb(strictProxy(deps, mockConnCtx));
		if (deps.includes('webServer')) cb(strictProxy(deps, mockWebCtx));
	}
});

const invokeReq = async (path, { method = 'GET', headers = {}, url = path, bodyStr = null } = {}) => {
	let status = 0, resHeaders = {}, body = '';
	const req = new EventEmitter();
	req.method = method;
	req.headers = headers;
	req.url = url;
	req.destroy = () => {};
	const handlerPromise = routes.get(path)(req, {
		writeHead: (s, h) => { status = s; resHeaders = h || {}; },
		end: (b) => { body = b || ''; }
	});
	if (bodyStr !== null) {
		req.emit('data', Buffer.from(bodyStr, 'utf8'));
		req.emit('end');
	}
	await handlerPromise;
	return { status, headers: resHeaders, text: body, json: body ? JSON.parse(body) : null };
};

// 启动时应自动清理崩溃残留的 .tmp.* 垃圾文件
assert.equal(existsSync(staleTmpFile), false, '启动加载磁盘预聚合缓存时应自动清理残留 .tmp.* 文件');

// 并发请求合并 + P1-5 + P2-11 + P2-12 校验
const [res1, res2] = await Promise.all([invokeReq('/theme-kit/stats'), invokeReq('/theme-kit/stats')]);
assert.equal(res1.status, 200);
assert.equal(res2.status, 200);
assert.equal(openCalls, 2, '超 366 天旧会话应直接跳过不读盘，仅 open 2 个有效磁盘会话');
assert.equal(res1.json.daily182.length, 182, '应返回近 26 周（182 天）贡献网格数据');

// P1-5: daily365 与 slices 严格一致（包含 300 天前、排除 400 天前）；daily182 严格排除 300 天前
assert.equal(res1.json.daily365.length, 365, '应返回近一年（365 天）贡献网格数据');
const sumDaily182 = res1.json.daily182.reduce((a, d) => a + d.totalTokens, 0);
const sumDaily365 = res1.json.daily365.reduce((a, d) => a + d.totalTokens, 0);
const sumSlicesTotal = res1.json.slices.reduce((a, s) => a + s.uncached + s.cacheRead + s.cacheWrite + s.output, 0);
const daily182Dates = new Set(res1.json.daily182.map((d) => d.date));
const sumSlices182 = res1.json.slices.filter((s) => daily182Dates.has(s.date)).reduce((a, s) => a + s.uncached + s.cacheRead + s.cacheWrite + s.output, 0);
assert.equal(sumSlicesTotal, sumDaily365, 'P1-5: slices 与 daily365（一年）总 Token 口径必须严格一致');
assert.equal(sumSlices182, sumDaily182, 'P1-5: 半年窗口内 slices 与 daily182 总 Token 口径必须严格一致');
assert.ok(sumDaily182 < 500000, '半年窗口必须排除 300 天前的 105 万 token 记录');
assert.ok(sumDaily365 >= 1050000 && sumDaily365 < 2000000, '一年窗口应包含 300 天前的 105 万记录并排除 400 天前的 210 万记录');

// P2-11 & P2-12: 移除冗余 sessionsById / topSessions / today
assert.equal(res1.json.sessionsById, undefined, 'P2-11: /stats 不再下发冗余 sessionsById');
assert.equal(res1.json.topSessions, undefined, 'P2-12: /stats 不再下发客户端零引用的 topSessions');
assert.equal(res1.json.today, undefined, 'P2-12: /stats 不再下发客户端零引用的 today');
assert.equal(res1.json.meta.mainSessionCount, 6);
assert.equal(res1.json.meta.subagentSessionCount, 1);

// ETag 304 校验
const res304 = await invokeReq('/theme-kit/stats', { headers: { 'if-none-match': res1.headers.etag } });
assert.equal(res304.status, 304);
const strongTag = String(res1.headers.etag || '').replace(/^W\//i, '');
const res304Weak = await invokeReq('/theme-kit/stats', { headers: { 'if-none-match': `"other", ${strongTag}` } });
assert.equal(res304Weak.status, 304, 'If-None-Match 弱比较与多值列表应命中 304');

// P0-2 & 流式 vs 端到端速度区分：/theme-kit/live 按 sessionId 精确查询
const live1 = await invokeReq('/theme-kit/live', { headers: { 'x-dtk-session-id': 'sess-live-1' } });
assert.equal(live1.status, 200);
assert.ok(live1.text.length < 1536, 'P2-11: /theme-kit/live 轻量响应应小于 1.5KB');
assert.equal(live1.json.session.id, 'sess-live-1');
assert.equal(live1.json.session.contextLimit, 1000000);
const tel1 = live1.json.session.telemetry;
assert.equal(tel1.ttftMs, 7000, '应精确计算出 TTFT 7000ms');
assert.equal(tel1.streamMs, 16000, '流式耗时应为 16000ms');
assert.equal(tel1.totalMs, 23000, '总耗时应为 23000ms');
assert.ok(tel1.streamTokPerSec > tel1.e2eTokPerSec, '有 TTFT 时流式速度必须严格大于端到端速度');
assert.equal(tel1.reasoningPercent, 45);
assert.equal(tel1.contentPercent, 55);

// 验证无 TTFT 时，不会把端到端速度冒充为流式速度
const liveNoTtft = await invokeReq('/theme-kit/live', { headers: { 'x-dtk-session-id': 'sess-no-ttft' } });
assert.equal(liveNoTtft.status, 200);
assert.equal(liveNoTtft.json.session.telemetry.streamTokPerSec, 0, '无明确流式耗时数据时 streamTokPerSec 应为 0（显示 —），而非冒充端到端速度');
assert.ok(liveNoTtft.json.session.telemetry.e2eTokPerSec > 0, '端到端速度仍应正常计算');

// DSH v2 真实格式集成校验：无顶层 delta 时，从 ev.data.stream 精确算出 TTFT / 流式耗时 / 流式速度 / 思考链比例
const liveV2 = await invokeReq('/theme-kit/live', { headers: { 'x-dtk-session-id': 'sess-dsh-v2' } });
assert.equal(liveV2.status, 200);
const telV2 = liveV2.json.session.telemetry;
assert.equal(telV2.turnIndex, 2, '应识别 turn/start 中的 turn=2');
assert.equal(telV2.ttftMs, 5000, 'DSH v2 应从 step/start -> stream.time0 精确算出 TTFT=5000ms');
assert.equal(telV2.streamMs, 14500, 'DSH v2 应从 stream.time0 -> settled time 精确算出 streamMs=14500ms');
assert.ok(telV2.streamTokPerSec > telV2.e2eTokPerSec && telV2.streamTokPerSec > 0, 'DSH v2 流式速度应大于端到端速度且非零');
assert.equal(telV2.hasReasoningBreakdown, true, '应从 reasoning/text 内容块算出思考链比例');
assert.ok(telV2.reasoningPercent > 0 && telV2.contentPercent > 0, '思考链与正文比例均应大于 0');

// 验证 DSH v2 assistant/attempt（无 usage）也能产出真实 telemetry
const liveAttempt = await invokeReq('/theme-kit/live', { headers: { 'x-dtk-session-id': 'sess-attempt-only' } });
assert.equal(liveAttempt.status, 200);
assert.ok(liveAttempt.json.session.telemetry !== null, 'assistant/attempt 场景下 telemetry 不得为 null');
assert.equal(liveAttempt.json.session.telemetry.ttftMs, 2000, 'assistant/attempt 应精确算出 TTFT=2000ms');
assert.equal(liveAttempt.json.session.telemetry.streamMs, 4000, 'assistant/attempt 应精确算出 streamMs=4000ms');

// v0.1.9/0.1.10 关键回归：多步轮次 turn/step 计时分离，杜绝 9787 / 19200 tok/s 虚高
{
	const msSess = { id: 'sess-multistep', header: { id: 'sess-multistep' } };
	for (const h of eventHandlers) {
		h(msSess, { type: 'turn/start', time: now - 20000, data: { turn: 1 } });
		h(msSess, { type: 'step/start', time: now - 1000, data: { turn: 1, step: 3 } });
	}
	for (const sh of streamHandlers) {
		sh({ frame: { type: 'start', attemptId: 'sess-multistep:3', revision: 1, turn: 1, step: 3, time: now - 900 } });
		sh({ frame: { type: 'chunk', attemptId: 'sess-multistep:3', revision: 1, turn: 1, step: 3, time: now - 500, chunk: { type: 'text-delta', delta: '本步流式输出测试文本大约二十八个字符长度内容' } } });
	}
	const msTarget = liveSessions.find((s) => s.id === 'sess-multistep');
	const beforeSnaps = msTarget._snapCalls;
	const liveMs = await invokeReq('/theme-kit/live', { headers: { 'x-dtk-session-id': 'sess-multistep' } });
	for (let k = 0; k < 4; k++) {
		await invokeReq('/theme-kit/live', { headers: { 'x-dtk-session-id': 'sess-multistep' } });
	}
	assert.equal(msTarget._snapCalls - beforeSnaps, 1, '方案 A: 流式期间 seq 未变时连续 5 次 /live 只能触发 1 次 snapshotEvents()（O(1) 缓存命中）');
	const telMs = liveMs.json.session.telemetry;
	assert.equal(telMs.streaming, true, '多步第 3 步应处于 streaming=true');
	assert.ok(telMs.e2eTokPerSec > 0 && telMs.e2eTokPerSec < 500, `多步轮次 e2e 不得被 step/start 截断导致虚高（当前 ${telMs.e2eTokPerSec}）`);
	assert.ok(telMs.streamTokPerSec >= 0 && telMs.streamTokPerSec < 500, `单步流式不得混入已结算旧步 token 导致 19200 tok/s 虚高（当前 ${telMs.streamTokPerSec}）`);
	assert.equal(liveMs.json.session.cacheHitPercent, 99.25, '全会话缓存命中率应精确保留 2 位小数（198500/200000 = 99.25%）');
	assert.equal(liveMs.json.session.totalTokens, 202400, '全会话 totalTokens 应精确汇总所有步骤');
	assert.equal(liveMs.json.session.uncachedInputTokens, 1500);
	assert.equal(liveMs.json.session.cacheReadTokens, 198500);
	assert.equal(liveMs.json.session.outputTokens, 2400);
	assert.ok(telMs.sessionAvgTokPerSec > 0 && telMs.sessionAvgTokPerSec < 500, `全会话均速应为合理值（当前 ${telMs.sessionAvgTokPerSec}）`);
	for (const sh of streamHandlers) {
		sh({ frame: { type: 'end', attemptId: 'sess-multistep:3', revision: 1, turn: 1, step: 3, time: now - 100 } });
	}
}

// 思考链回归 ①：content 仅剩 text 块时，streamInfo 回退不被遮蔽，正确算出 30%
{
	const liveFb = await invokeReq('/theme-kit/live', { headers: { 'x-dtk-session-id': 'sess-stream-reason-fallback' } });
	assert.equal(liveFb.json.session.telemetry.reasoningPercent, 30, 'content 无 thinking 块时应回退到 streamInfo 算出 30%');
	assert.equal(liveFb.json.session.telemetry.contentPercent, 70);
}

// 思考链回归 ②：流式期间 reasoning-delta + text-delta 实时驱动双色条（不再恒 0%）
{
	for (const sh of streamHandlers) {
		sh({ frame: { type: 'start', attemptId: 'sess-brand-new:reason-live', revision: 1, turn: 1, step: 1, time: now - 3000 } });
		sh({ frame: { type: 'chunk', attemptId: 'sess-brand-new:reason-live', revision: 1, turn: 1, step: 1, time: now - 2000, chunk: { type: 'reasoning-delta', delta: '思'.repeat(60) } } });
		sh({ frame: { type: 'chunk', attemptId: 'sess-brand-new:reason-live', revision: 1, turn: 1, step: 1, time: now - 1000, chunk: { type: 'text-delta', delta: '正'.repeat(40) } } });
	}
	const liveR = await invokeReq('/theme-kit/live', { headers: { 'x-dtk-session-id': 'sess-brand-new' } });
	assert.equal(liveR.json.session.telemetry.reasoningPercent, 60, '流式期间思考链比例应实时为 60%（不再恒 0%）');
	assert.equal(liveR.json.session.telemetry.contentPercent, 40);
	assert.equal(liveR.json.session.telemetry.hasReasoningBreakdown, true);
	for (const sh of streamHandlers) {
		sh({ frame: { type: 'end', attemptId: 'sess-brand-new:reason-live', revision: 1, turn: 1, step: 1, time: now - 500 } });
	}
}

// 验证 DSH v2 真实 agent/assistant-stream 签名：{ frame }（无顶层 sessionId，sessionId 位于 frame.attemptId 冒号前，用 frame.type）
for (const sh of streamHandlers) {
	sh({ frame: { type: 'start', attemptId: 'sess-brand-new:1', revision: 1, turn: 1, step: 1, time: now - 3000 } });
	sh({ frame: { type: 'chunk', attemptId: 'sess-brand-new:1', revision: 1, turn: 1, step: 1, time: now - 2000, chunk: { type: 'text-delta', delta: '实时流式输出内容测试片段' } } });
}
const liveAgentStream = await invokeReq('/theme-kit/live', { headers: { 'x-dtk-session-id': 'sess-brand-new' } });
assert.equal(liveAgentStream.json.session.telemetry.streaming, true, 'DSH 真实 { frame } 签名下 agent/assistant-stream 应进入 streaming=true');
assert.ok(liveAgentStream.json.session.telemetry.ttftMs >= 900, 'DSH 真实 { frame } 签名下应实时记录 TTFT');
for (const sh of streamHandlers) {
	sh({ frame: { type: 'end', attemptId: 'sess-brand-new:1', revision: 1, turn: 1, step: 1, time: now - 500 } });
}

// 断连/崩溃超时回收校验：超过 60s 无新分片且未收到 end/assistant/message，必须自动结束 streaming 防止 1.5s 死轮询
for (const sh of streamHandlers) {
	sh({ frame: { type: 'start', attemptId: 'sess-brand-new:stale', revision: 1, turn: 1, step: 1, time: now - 125000 } });
	sh({ frame: { type: 'chunk', attemptId: 'sess-brand-new:stale', revision: 1, turn: 1, step: 1, time: now - 120000, chunk: { type: 'text-delta', delta: '断连前的最后一个分片' } } });
}
const liveStale = await invokeReq('/theme-kit/live', { headers: { 'x-dtk-session-id': 'sess-brand-new' } });
assert.equal(liveStale.json.session.telemetry, null, '僵尸流超时自动回收后，无已落盘样本的新会话应恢复等待状态');
assert.equal(liveStale.json.session.hasUsage, false, '僵尸流回收后不应继续停留在 streaming=true 触发 1.5s 高频轮询');

// P0-2: 新建会话尚未产生用量时，hasUsage 为 false，绝不串到 sess-live-1
const liveNew = await invokeReq('/theme-kit/live', { headers: { 'x-dtk-session-id': 'sess-brand-new' } });
assert.equal(liveNew.status, 200);
assert.equal(liveNew.json.session.id, 'sess-brand-new');
assert.equal(liveNew.json.session.hasUsage, false, 'P0-2: 无 usage 的新会话 hasUsage 应为 false');

// P0-3: 使用 DSH 真实双参签名 (session, event) + assistant/chunk 验证流式状态更新与 ETag 失效
const realSessionObj = { id: 'sess-brand-new', header: { id: 'sess-brand-new' } };
for (const h of eventHandlers) {
	h(realSessionObj, { type: 'turn/start', time: now - 2000, data: { turn: 1 } });
	h(realSessionObj, { type: 'assistant/chunk', time: now - 1000, data: { chunk: { delta: '这是一段流式生成的测试文本内容' } } });
}
const liveStreaming = await invokeReq('/theme-kit/live', { headers: { 'x-dtk-session-id': 'sess-brand-new' } });
assert.equal(liveStreaming.json.session.telemetry.streaming, true, 'P0-3: assistant/delta 后应标记 streaming=true');
const resAfterDelta = await invokeReq('/theme-kit/stats', { headers: { 'if-none-match': res1.headers.etag } });
assert.equal(resAfterDelta.status, 200, 'P0-3: assistant/delta 必须使 /stats 失效且更新 ETag，不得继续返回 304');
assert.notEqual(resAfterDelta.headers.etag, res1.headers.etag);

// P2-10: 所有 4 个路由均接入 connection.requestRejection 安全围栏
rejectReason = 'unauthorized origin';
for (const ep of ['/theme-kit/stats', '/theme-kit/live', '/theme-kit/update-check', '/theme-kit/diag']) {
	const blocked = await invokeReq(ep);
	assert.equal(blocked.status, 403, `P2-10: ${ep} 必须校验 requestRejection 并返回 403`);
}
const blockedCfg = await invokeReq('/theme-kit/config', { method: 'POST', bodyStr: '{}' });
assert.equal(blockedCfg.status, 403, 'P2-10: /theme-kit/config 必须校验 requestRejection 并返回 403');
rejectReason = null;

// 诊断日志端点校验：返回版本、缓存大小与有界日志数组，不含敏感内容
const diagRes = await invokeReq('/theme-kit/diag');
assert.equal(diagRes.status, 200, '/theme-kit/diag 应返回 200');
assert.equal(diagRes.json.version, pkg.version);
assert.ok(Array.isArray(diagRes.json.logs) && diagRes.json.logs.length > 0, '/theme-kit/diag 应记录启动与聚合诊断日志');
assert.ok(diagRes.json.caches && typeof diagRes.json.caches.liveStreamMapSize === 'number');

// 有界容量回归 ①：liveStreamMap 上限 256 校验（防内存无限增长，能挡住 while(false) 变异）
{
	for (let i = 0; i < 300; i++) {
		for (const sh of streamHandlers) {
			sh({ frame: { type: 'start', attemptId: `sess-cap-${i}:1`, revision: 1, turn: 1, step: 1, time: now - 1000 } });
		}
	}
	await invokeReq('/theme-kit/stats');
	const diagAfter300 = await invokeReq('/theme-kit/diag');
	assert.ok(diagAfter300.json.caches.liveStreamMapSize <= 256, `liveStreamMap 必须严格受 256 上限约束（当前 ${diagAfter300.json.caches.liveStreamMapSize}）`);
	// 结束后超过 5 分钟的条目应被自动 GC 删除
	for (const sh of streamHandlers) {
		sh({ frame: { type: 'start', attemptId: 'sess-gc-old:1', revision: 1, turn: 1, step: 1, time: now - 400000 } });
		sh({ frame: { type: 'end', attemptId: 'sess-gc-old:1', revision: 1, turn: 1, step: 1, time: now - 399000 } });
	}
	await invokeReq('/theme-kit/stats');
	const diagAfterGc = await invokeReq('/theme-kit/diag');
	assert.ok(diagAfterGc.json.caches.liveStreamMapSize <= 256);
}

// 有界容量回归 ②：DIAG_LOG_MAX = 200 上限校验（连续写入 230 条日志后严格截断至 200）
{
	for (let i = 0; i < 230; i++) {
		await invokeReq('/theme-kit/config', { method: 'POST', bodyStr: JSON.stringify({ autoUpdateCheck: i % 2 === 0 }) });
	}
	const diagAfter230 = await invokeReq('/theme-kit/diag');
	assert.equal(diagAfter230.json.logs.length, 200, `诊断环形日志必须严格封顶 200 条（当前 ${diagAfter230.json.logs.length}）`);
	assert.ok(existsSync(testConfigPath), '配置更新后应写入持久化 JSON 文件');
	const persistedCfg = JSON.parse(readFileSync(testConfigPath, 'utf8'));
	assert.equal(persistedCfg.v, 1, '配置缓存版本应为 1');
	assert.equal(typeof persistedCfg.config, 'object', '持久化配置应包含 config 对象');
	assert.equal(typeof persistedCfg.config.autoUpdateCheck, 'boolean', '持久化配置应保留更新开关');
}

// P2-17: /theme-kit/config 超大请求体返回 413
const hugeCfg = await invokeReq('/theme-kit/config', { method: 'POST', bodyStr: 'x'.repeat(70000) });
assert.equal(hugeCfg.status, 413, 'P2-17: /theme-kit/config 超过 64KB 应返回 413');

// v0.1.15 路由级断言（卸载前执行）
{
	// 1) /theme-kit/stats 返回 hourly (24 小时桶 + peakHour + nightSharePct)
	const v15StatsRes = await invokeReq('/theme-kit/stats');
	assert.equal(v15StatsRes.status, 200);
	const v15Stats = v15StatsRes.json;
	assert.ok(v15Stats.hourly && Array.isArray(v15Stats.hourly.tokens) && v15Stats.hourly.tokens.length === 24, 'v0.1.15: /stats 必须返回 24 小时 tokens 分布');
	assert.ok(Array.isArray(v15Stats.hourly.requests) && v15Stats.hourly.requests.length === 24, 'v0.1.15: /stats 必须返回 24 小时 requests 分布');
	assert.ok(typeof v15Stats.hourly.peakHour === 'number' && v15Stats.hourly.peakHour >= 0 && v15Stats.hourly.peakHour < 24, 'v0.1.15: peakHour 必须在 0~23 之间');
	assert.ok(typeof v15Stats.hourly.nightSharePct === 'number', 'v0.1.15: 必须返回 nightSharePct');

	// 2) /theme-kit/config 支持 appearance (light/dark/auto) 与 soundEnabled (默认 false)
	assert.equal(v15Stats.config.soundEnabled, false, 'v0.1.15: 完成提示音默认必须关闭');
	assert.equal(v15Stats.config.appearance, 'auto', 'v0.1.16: 外观主题默认必须为跟随宿主 auto');
	const cfgSetRes = await invokeReq('/theme-kit/config', {
		method: 'POST',
		bodyStr: JSON.stringify({ appearance: 'dark', soundEnabled: true })
	});
	assert.equal(cfgSetRes.status, 200);
	assert.equal(cfgSetRes.json.config.appearance, 'dark', 'v0.1.15: appearance 应持久化为 dark');
	assert.equal(cfgSetRes.json.config.soundEnabled, true, 'v0.1.15: soundEnabled 应持久化为 true');
	// 非法 appearance 值应被忽略
	const cfgBadRes = await invokeReq('/theme-kit/config', {
		method: 'POST',
		bodyStr: JSON.stringify({ appearance: 'neon-invalid' })
	});
	assert.equal(cfgBadRes.json.config.appearance, 'dark', 'v0.1.15: 非法 appearance 不得覆盖原值');
	// ETag 必须感知 themeId 与特性开关变更，防止跨标签页返回过期 304
	const etagBeforeTheme = (await invokeReq('/theme-kit/stats')).headers.etag;
	await invokeReq('/theme-kit/config', { method: 'POST', bodyStr: JSON.stringify({ themeId: 'snow-sled', ambientFx: false }) });
	const etagAfterTheme = (await invokeReq('/theme-kit/stats')).headers.etag;
	assert.notEqual(etagAfterTheme, etagBeforeTheme, '修改 themeId/ambientFx 后 /theme-kit/stats 的 ETag 必须更新');

	const stageToggleRes = await invokeReq('/theme-kit/config', {
		method: 'POST',
		bodyStr: JSON.stringify({ stageActors: false, stageWeather: false, composerTopArt: false, composerCornerArt: true, sidebarEqAnim: false, playBtnStyle: 'plane', playBtnPulse: false, ambientDensity: 5.0, ambientScale: 4.5, ambientSpeed: 0 })
	});
	assert.equal(stageToggleRes.status, 200);
	assert.equal(stageToggleRes.json.config.stageActors, false, 'stageActors 应支持独立关闭并持久化');
	assert.equal(stageToggleRes.json.config.stageWeather, false, 'stageWeather 应支持独立关闭并持久化');
	assert.equal(stageToggleRes.json.config.composerTopArt, false, 'composerTopArt 应支持独立关闭');
	assert.equal(stageToggleRes.json.config.composerCornerArt, true, 'composerCornerArt 应支持独立保持开启');
	assert.equal(stageToggleRes.json.config.sidebarEqAnim, false, 'sidebarEqAnim 应支持独立关闭');
	assert.equal(stageToggleRes.json.config.playBtnStyle, 'plane', 'playBtnStyle 应支持 plane 样式持久化');
	assert.equal(stageToggleRes.json.config.playBtnPulse, false, 'playBtnPulse 应支持独立关闭');
	assert.equal(stageToggleRes.json.config.ambientDensity, 5.0, 'ambientDensity 应支持 5.0x');
	assert.equal(stageToggleRes.json.config.ambientScale, 4.5, 'ambientScale 应支持 4.5x');
	assert.equal(stageToggleRes.json.config.ambientSpeed, 0, 'ambientSpeed 应支持 0.0x 静止悬停');
	const speedMaxRes = await invokeReq('/theme-kit/config', {
		method: 'POST',
		bodyStr: JSON.stringify({ ambientSpeed: 5.0, ambientOpacity: 1.0 })
	});
	assert.equal(speedMaxRes.status, 200);
	assert.equal(speedMaxRes.json.config.ambientSpeed, 5.0, 'ambientSpeed 应支持最高 5.0x');
	assert.equal(speedMaxRes.json.config.ambientOpacity, 1.0, 'ambientOpacity 应支持 100% 最深');
	const opacityMinRes = await invokeReq('/theme-kit/config', {
		method: 'POST',
		bodyStr: JSON.stringify({ ambientOpacity: 0.1 })
	});
	assert.equal(opacityMinRes.status, 200);
	assert.equal(opacityMinRes.json.config.ambientOpacity, 0.1, 'ambientOpacity 应支持 10% 最浅');
	// 恢复默认配置
	await invokeReq('/theme-kit/config', {
		method: 'POST',
		bodyStr: JSON.stringify({ themeId: 'crimson-vinyl', ambientFx: true, stageActors: true, stageWeather: true, composerTopArt: true, composerCornerArt: true, sidebarEqAnim: true, playBtnStyle: 'arrow', playBtnPulse: true, ambientDensity: 2.5, ambientScale: 2.5, ambientSpeed: 1.0, ambientOpacity: 0.6, appearance: 'auto', soundEnabled: false })
	});

	// 3) /theme-kit/live 返回 activeSessionIds 数组
	const liveCheck = await invokeReq('/theme-kit/live', { url: '/theme-kit/live?sessionId=s-real-a' });
	assert.equal(liveCheck.status, 200);
	assert.ok(Array.isArray(liveCheck.json.activeSessionIds), 'v0.1.15: /live 必须返回 activeSessionIds 数组');
}

for (const d of hostDisposers) d();
// 防御性校验：webServer 缺失时优雅降级不抛异常
hostMod.apply({ inject: (_deps, cb) => cb({ webServer: null, logger: { warn: () => {} } }) });

// =========================================================================
// 客户端产物静态与运行时断言：P0-2 / P0-4 / P2-11 / P2-12 / P2-13 / P2-14 / P2-15 / P2-16
// =========================================================================
const clientCode = readFileSync(join(root, 'lib/client.js'), 'utf8');
assert.ok(!clientCode.includes('body::before'), '禁止占用 body::before');
assert.ok(!clientCode.includes('[data-row-key]::after'), 'P2-16: 禁止占用 [data-row-key]::after 伪元素');
assert.ok(!clientCode.includes('[data-chat-running]::after'), 'P2-16: 禁止占用 [data-chat-running]::after 伪元素');
assert.ok(!clientCode.includes('ContextRingSvg'), 'P2-12: 已清理死代码 ContextRingSvg');
assert.ok(!clientCode.includes('.dtk-pop-header') && !clientCode.includes('.dtk-pop-grid'), 'P2-12: 已清理 9 条未使用的 .dtk-pop-* CSS');
assert.ok(clientCode.includes('prefers-reduced-motion'), 'P2-15: 应支持 prefers-reduced-motion');
assert.ok(clientCode.includes('dtk-vinyl-spin'), '应包含黑胶旋转动效');
assert.ok(clientCode.includes('dtk-playhead-dot'), '应包含播放器进度圆点样式');
assert.ok(!clientCode.includes('data-dtk-hide-st-strip') && !clientCode.includes('/save-token/') && !clientCode.includes('Token Saver'), '已移除 DSH 不存在的 Token Saver 收纳与轮询逻辑');
assert.ok(clientCode.includes('[data-composer-dock] [data-composer-stat]') && clientCode.includes('[data-composer-dock] > span:has(button[aria-haspopup="dialog"])'), '官方 activity/usage 胶囊与上下文环应按 DSH 0.3 官方 DOM 结构隐藏（重新渲染也不丢失）');
assert.ok(clientCode.includes('data-dtk-hide-official-ctx'), '应包含隐藏官方重复上下文环的 CSS 规则');
assert.ok(clientCode.includes('data-dtk-ws-icon="open"') && clientCode.includes('data-dtk-ws-icon="closed"'), '应包含工作区展开/折叠黑胶唱片图标 CSS 规则');
assert.ok(clientCode.includes('--dtk-composer-bezel') && clientCode.includes('#FAFAFB'), '应包含反重力同款灰底与外框渲染样式');
assert.ok(clientCode.includes('data-dtk-play-btn="play"') && clientCode.includes('data-dtk-play-btn="stop"'), '应包含播放/暂停发送键样式');
assert.ok(!clientCode.includes('[data-dtk-play-btn].dtk-settle-pulse'), '禁止对未限定 button 的 [data-dtk-play-btn] 施加缩放脉冲（防误缩放 <html>）');
assert.ok(clientCode.includes('button[data-dtk-play-btn="play"].dtk-settle-pulse'), '完成脉冲 CSS 必须限定到播放/停止按钮');
assert.ok(clientCode.includes('stageActors') && clientCode.includes('stageWeather'), '客户端应包含舞台动物与舞台天气独立开关');
assert.ok(!clientCode.includes('dtk-top-accent-bar') && clientCode.includes('data-dtk-streaming="1"'), '已彻底移除顶部装饰红条，保留流式频谱与黑胶加速规则');
assert.ok(clientCode.includes('width: 520px') && clientCode.includes('max-width: 100%') && !clientCode.includes('100vw'), '底栏胶囊与弹卡应固定 520px 等宽且禁用 100vw，防止 token 数值变化导致宽度抖动与横向溢出');
assert.ok(clientCode.includes('border-radius: 0 0 14px 14px') && clientCode.includes('justify-content: center') && clientCode.includes('data-dtk-composer-focused="1"] [data-composer-seat] .dtk-capsule-pill'), '底栏胶囊应保持紧凑居中并在聚焦输入时同步变红，42 根频谱条居中发散');
assert.ok(clientCode.includes('.dtk-dock-wrap { position: relative; z-index: 50;') && clientCode.includes('z-index: 60;'), '胶囊容器需建立高于氛围/巡游/输入框装饰的叠层，弹卡不被装饰框盖住');
assert.ok(clientCode.includes('workspaceIconOpenSvg') && clientCode.includes('workspaceIconClosedSvg'), '工作区图标应支持每个主题独立的展开/折叠 SVG 图标');
assert.ok(clientCode.includes('dtk-tool-pulse') && clientCode.includes('dtk-heart-pop') && clientCode.includes('blockquote'), '应包含工具调用脉动、引用块样式与点赞微动效（主题视觉保持不变）');
const hostSrcCheck = readFileSync(join(root, 'src/index.js'), 'utf8');
assert.ok(!hostSrcCheck.includes('if (isStreaming && live)'), '已彻底清理 collectSessionSamples 中的流式死代码分支');
assert.ok(clientCode.includes('用量统计术语对照') && clientCode.includes('openPluginSettingsPage') && clientCode.includes('加权用量') && clientCode.includes('总 Token'), '用量统计应包含 ? 术语对照卡、⚙ 插件设置跳转与完整统计词条');
assert.ok(!clientCode.includes('正在演奏中') && !clientCode.includes('曲目') && !clientCode.includes('律动统计') && !clientCode.includes('网易云') && !clientCode.includes("'♪ '") && !clientCode.includes('HeadphoneSvg') && !clientCode.includes('EqBarsSvg') && !clientCode.includes('DiscSpinnerSvg'), '客户端不得残留网易云风格文案、音符/耳机/黑胶统计图标与原生标签改写');
assert.ok(clientCode.includes('[data-dtk-composer-host="1"] { position: relative !important; overflow: visible !important; }'), '输入框宿主必须设置 overflow: visible !important 防止顶部弧线装饰被裁剪');
assert.ok(!clientCode.includes('opacity: 0.84; transition: opacity 0.28s ease'), '输入框空闲装饰不得附带 0.84 衰减与 280ms opacity 过渡，以免与工作态交叉淡化产生双层拖影');
assert.ok(!clientCode.includes('html[data-atk-mode]') && !clientCode.includes('[data-atk-track-hdr="1"]'), 'extras.css 不得残留仅在 Antigravity 生效的死选择器');
assert.ok(clientCode.includes('conversationChanged: true') && clientCode.includes('dtkLiveSessionCache'), '切换会话时应通知动效层静默暂停并命中会话缓存，防止窗口抖动');
assert.ok(clientCode.includes('/theme-kit/diag') && clientCode.includes('导出日志'), '客户端应包含一键导出诊断日志按钮');
assert.ok(!clientCode.includes('background-size: 200% 3px'), '已移除对话框上沿多余的 3px 红色条形背景');
assert.ok(clientCode.includes('atk-composer-top-art') && clientCode.includes('atk-composer-corner-art'), '应包含输入框顶部弧线与角落点画/霜纹装饰样式');
assert.ok(clientCode.includes('atk-ambient-canvas') && clientCode.includes('dtk-running-icon') && clientCode.includes('data-dtk-now-playing="1"') && clientCode.includes('data-dtk-track-hdr="1"'), '应包含 Canvas 粒子画布、侧栏运行呼吸条与代码块音轨栏样式');
assert.ok(!clientCode.includes('contextWindowLimit'), '已移除手动上下文基准设置');

// P2-13: README 同步检查
assert.ok(!readme.includes('右下角迷你遥测胶囊'), 'P2-13: README 不应再写过时的「右下角迷你遥测胶囊」');
assert.ok(!readme.includes('调整上下文基准'), 'P2-13: README 不应再写已删除的「调整上下文基准」');
assert.ok(readme.includes('dsh-theme-kit') && readme.includes('crimson-vinyl') && readme.includes('violet-bloom') && readme.includes('willow-rain') && readme.includes('autumn-grove') && readme.includes('snow-sled'), 'README 应列出全部 5 套旗舰内置主题');
assert.ok(readme.includes('ambientFx') && readme.includes('composerDecor'), 'README 应说明主题视觉动效开关');
assert.ok(!clientCode.includes('9999'), '客户端时间窗上限应与 182 天口径一致，不再使用 9999');

// =========================================================================
// P2-18: README 中出现的本地脚本引用必须真实存在，已废弃脚本不得再被提及
// 历史：已 5 次出现「删了脚本但 README 仍教用户执行」的断链，本条用于永久防回归。
// 若此处被删除或跳过，断链会再次静默上线，请勿移除。
// =========================================================================
{
	// 1) README 里任何 .ps1 / .bat / .cmd 文件名，若指向包内本地文件则必须存在
	const scriptRefs = [...readme.matchAll(/([\w\u4e00-\u9fa5.-]+\.(?:ps1|bat|cmd))/g)].map((m) => m[1]);
	for (const name of new Set(scriptRefs)) {
		assert.ok(
			existsSync(join(root, name)),
			`P2-18: README 引用的 .\\${name} 必须真实存在于仓库根目录（否则用户照做会报「找不到文件」）`
		);
	}
	// 2) 已永久移除的脚本不得以任何形式出现在 README
	for (const gone of ['install-win11.ps1', 'push-to-github.ps1', '一键推送到GitHub.bat']) {
		assert.ok(!readme.includes(gone), `P2-18: ${gone} 已永久移除，README 不得再提及`);
	}
	// 3) 这三种已移除的脚本也不得回到 package.json 的 files 字段
	const filesField = Array.isArray(pkg.files) ? pkg.files : [];
	for (const gone of ['install-win11.ps1', 'push-to-github.ps1', '一键推送到GitHub.bat']) {
		assert.ok(!filesField.includes(gone), `P2-18: package.json files 不得再包含已移除的 ${gone}`);
	}
	// 4) files 字段里列出的每一项都必须真实存在
	for (const entry of filesField) {
		assert.ok(existsSync(join(root, entry)), `P2-18: package.json files 中的 ${entry} 必须真实存在`);
	}
}


// 客户端沙箱运行时测试（含 P0-4 隐藏胶囊逻辑 + P2-14 英文全覆盖 + P0-2 等待首次用量）
let loadedModule = null;
const rootAttrs = new Map();
let localStorageWrites = 0;
const sandbox = {
	window: { __ModuleLoader__: { load: (entry) => { loadedModule = entry; } }, addEventListener: () => {}, removeEventListener: () => {} },
	document: {
		visibilityState: 'visible',
		documentElement: {
			setAttribute: (k, v) => rootAttrs.set(k, v),
			removeAttribute: (k) => rootAttrs.delete(k)
		},
		head: { appendChild: () => {} },
		body: { appendChild: () => {} },
		createElement: () => ({ dataset: {}, style: {}, setAttribute: () => {}, appendChild: () => {}, remove: () => {} }),
		addEventListener: () => {}, removeEventListener: () => {}
	},
	localStorage: {
		getItem: () => JSON.stringify(res1.json),
		setItem: () => { localStorageWrites += 1; }
	},
	fetch: async (url) => {
		if (String(url).includes('/theme-kit/live')) {
			return { ok: true, status: 200, headers: { get: () => '' }, json: async () => live1.json };
		}
		return { ok: true, status: 200, headers: { get: () => res1.headers.etag }, json: async () => res1.json };
	},
	setInterval: () => 1, clearInterval: () => {},
	setTimeout: (fn) => { fn(); return 1; }, clearTimeout: () => {},
	CustomEvent: class {}
};
vm.runInNewContext(clientCode, sandbox);

const reactMock = {
	createElement(type, props, ...children) {
		if (typeof type === 'function') return type({ ...(props || {}), children });
		return { type, props, children };
	},
	useState(init) { return [typeof init === 'function' ? init() : init, () => {}]; },
	useEffect() {},
	useRef(v) { return { current: v }; }
};
const clientExports = loadedModule.factory(() => reactMock);

const registeredSlots = new Map();
const registeredLocales = {};
const mockClientCtx = {
	theme: { overrideTokens: () => () => {} },
	locale: {
		register: (lang, dict) => { registeredLocales[lang] = dict; return () => {}; },
		bind: () => (k) => k
	},
	slots: (() => {
		let activeInjectSlot = null;
		return {
			inject: (slotName, fn) => {
				activeInjectSlot = slotName;
				try { return fn(); } finally { activeInjectSlot = null; }
			},
			register: (meta, comp) => {
				if (activeInjectSlot !== null) {
					assert.equal(meta.name, activeInjectSlot, `slots.inject('${activeInjectSlot}') 内部注册的 slot.name 必须匹配`);
				}
				registeredSlots.set(meta.name, { meta, comp });
				return () => {};
			}
		};
	})(),
	inject: (_deps, cb) => cb(mockClientCtx),
	effect: (fn) => fn()
};
clientExports.apply(mockClientCtx);

// P2-14: 中英双语字典完整覆盖弹卡所有文案
const nsLocale = registeredLocales['dsh-theme-kit'] || {};
const zhDict = nsLocale.zh;
const enDict = nsLocale.en;
assert.ok(zhDict && enDict, '应同时注册 zh-CN 与 en-US 语言包');
assert.equal(zhDict.nav, '用量统计', '设置侧栏入口名应为「用量统计」');
assert.equal(zhDict.title, '用量统计', '看板标题应为「用量统计」');
assert.equal(enDict.nav, 'Usage Stats', '英文入口名应为 Usage Stats');
assert.equal(zhDict.wHalfYear, '半年', '中文第 5 时间窗标签应为「半年」');
assert.equal(zhDict.wYear, '一年', '中文第 6 时间窗标签应为「一年」');
assert.equal(enDict.wHalfYear, '6m', '英文第 5 时间窗标签应为「6m」');
assert.equal(enDict.wYear, '1y', '英文第 6 时间窗标签应为「1y」');
for (const key of ['popCurrentTurn', 'popSpeed', 'popStreamSpeed', 'popE2eSpeed', 'popLatency', 'popNetDelta', 'popOutputRatio', 'popReasoning', 'popContent', 'popSessionTotal', 'pillWaiting']) {
	assert.ok(zhDict[key], `LOCALE_ZH 缺少 ${key}`);
	assert.ok(enDict[key], `LOCALE_EN 缺少 ${key}`);
	assert.ok(!/[\u4e00-\u9fa5]/.test(enDict[key]), `P2-14: LOCALE_EN.${key} 不应包含硬编码中文`);
}
// 英文双语全量字典校验：中英键集合严格一致且 LOCALE_EN 零中文字符
assert.deepEqual(Object.keys(enDict).sort(), Object.keys(zhDict).sort(), 'LOCALE_EN 与 LOCALE_ZH 的词条键集合必须严格一致');
for (const [k, v] of Object.entries(enDict)) {
	assert.ok(typeof v === 'string' && v.length > 0, `LOCALE_EN.${k} 不应为空`);
	assert.ok(!/[\u4e00-\u9fa5]/.test(v), `LOCALE_EN.${k} 存在残留中文: ${v}`);
}

// 看板渲染
assert.equal(registeredSlots.has('settings.section'), false, '不再占用设置页侧栏，应迁移至左侧全局面板列表');
assert.ok(registeredSlots.has('sidebar.panellist'), '应注册到 sidebar.panellist（新会话下方插件栏）');
assert.equal(registeredSlots.get('sidebar.panellist').meta.id, 'dsh-theme-kit-rhythm');
assert.ok(registeredSlots.has('main'), '应注册到 main 面板槽位');
assert.equal(registeredSlots.get('main').meta.key, 'dsh-theme-kit-rhythm');
assert.ok(registeredSlots.has('plugins.bundle.config'), '应注册插件详情页配置卡 plugins.bundle.config');
assert.equal(registeredSlots.get('plugins.bundle.config').meta.key, 'dsh-theme-kit');
const iconTree = JSON.stringify(registeredSlots.get('sidebar.panellist').comp({ size: 16, active: true }));
assert.ok((iconTree.includes('<svg') || iconTree.includes('"type":"svg"')) && !iconTree.includes('atk_nr_d'), '侧栏用量统计图标应渲染中性统计 SVG，而非音乐图标');
const bundleCfgTree = JSON.stringify(registeredSlots.get('plugins.bundle.config').comp({ t: (k) => zhDict[k] || k }));
assert.ok(bundleCfgTree.includes('启用用量统计') && bundleCfgTree.includes('导出日志') && bundleCfgTree.includes('crimson-vinyl') && bundleCfgTree.includes('violet-bloom'), '插件详情页配置卡应包含 5 套主题选择、开关、更新与导出日志');
const settingsTree = JSON.stringify(registeredSlots.get('main').comp({ t: (k) => zhDict[k] || k }));
assert.ok(settingsTree.includes('DeepSeek-V4.1-Flash'), '横向模型条应渲染 DeepSeek-V4.1-Flash');
assert.ok(settingsTree.includes('"type":"svg"'), '26 周贡献网格 SVG 应成功渲染');
for (const zhFrag of ['次调用', '未缓存 ', '缓存读取 ', '输出 ', '主会话', '当前连续活跃', '窗口内日均用量', '"少"', '"多"']) {
	assert.ok(settingsTree.includes(zhFrag), `中文看板展示应完整保留「${zhFrag}」`);
}

// 英文界面全量渲染零中文泄漏校验（看板 + 插件配置卡）
const settingsTreeEn = JSON.stringify(registeredSlots.get('main').comp({ t: (k) => enDict[k] || k }));
assert.ok(settingsTreeEn.includes('DeepSeek-V4.1-Flash'), '英文看板应正常渲染模型数据');
assert.ok(!/[\u4e00-\u9fa5]/.test(settingsTreeEn), '英文环境下用量统计看板不得包含任何残留硬编码中文');
const bundleCfgTreeEn = JSON.stringify(registeredSlots.get('plugins.bundle.config').comp({ t: (k) => enDict[k] || k }));
assert.ok(bundleCfgTreeEn.includes('Enable Usage Stats') && !/[\u4e00-\u9fa5]/.test(bundleCfgTreeEn), '英文环境下插件详情页配置卡不得包含任何残留硬编码中文');

// P0-2: 新会话无数据时，底栏胶囊应显示「等待首次用量」且绝不回退到旧会话
const dockWaitingZh = JSON.stringify(registeredSlots.get('conversation.composer.dock').comp({
	sessionId: 'sess-brand-new',
	t: (k) => zhDict[k] || k
}));
assert.ok(dockWaitingZh.includes('dtk-capsule-pill'));
assert.ok(dockWaitingZh.includes('等待首次用量'), 'P0-2: 找不到当前会话用量时应显示「等待首次用量」');

// P2-14: 英文环境下底栏胶囊应渲染英文「Waiting for usage」，零硬编码中文
const dockWaitingEn = JSON.stringify(registeredSlots.get('conversation.composer.dock').comp({
	sessionId: 'sess-brand-new',
	t: (k) => enDict[k] || k
}));
assert.ok(dockWaitingEn.includes(enDict.pillWaiting), 'P2-14: 英文环境底栏胶囊应使用 LOCALE_EN');
assert.ok(!/[\u4e00-\u9fa5]/.test(dockWaitingEn), 'P2-14: 英文环境底栏胶囊不得包含硬编码中文');

// P0-4: 验证「隐藏胶囊」时自动释放 data-dtk-hide-st-strip，不让两个胶囊同时消失
{
	let loadedMod2 = null;
	const rootAttrs2 = new Map([['data-dtk-hide-st-strip', '1']]);
	const sb2 = {
		...sandbox,
		window: { __ModuleLoader__: { load: (entry) => { loadedMod2 = entry; } }, addEventListener: () => {}, removeEventListener: () => {} },
		document: {
			...sandbox.document,
			documentElement: {
				setAttribute: (k, v) => rootAttrs2.set(k, v),
				removeAttribute: (k) => rootAttrs2.delete(k)
			}
		},
		localStorage: {
			getItem: () => JSON.stringify({
				...res1.json,
				config: { statsEnabled: true, capsuleEnabled: false, autoUpdateCheck: true }
			}),
			setItem: () => {}
		}
	};
	vm.runInNewContext(clientCode, sb2);
	const exports2 = loadedMod2.factory(() => reactMock);
	const slots2 = new Map();
	const ctx2 = {
		theme: { overrideTokens: () => () => {} },
		locale: { register: () => () => {}, bind: () => (k) => k },
		slots: {
			inject: (_name, fn) => fn(),
			register: (meta, comp) => { slots2.set(meta.name, { meta, comp }); return () => {}; }
		},
		inject: (_deps, cb) => cb(ctx2),
		effect: (fn) => fn()
	};
	exports2.apply(ctx2);
	const hiddenDock = slots2.get('conversation.composer.dock').comp({ sessionId: 'sess-live-1', t: (k) => k });
	assert.equal(hiddenDock, null, 'capsuleEnabled=false 时本插件胶囊应隐藏');
	assert.equal(rootAttrs2.has('data-dtk-hide-official-ctx'), false, '隐藏本插件胶囊时必须同步释放 data-dtk-hide-official-ctx，恢复官方上下文占用环');
}

// 清理与模块化校验：全部 6 个拆分后的客户端源码与宿主源码不含死代码 ContextRingSvg 与散落硬编码版本号
const clientSrcFiles = [
	'src/client/theme-engine.js',
	'src/client/ambient.js',
	'src/client/locale.js',
	'src/client/dom-enhancer.js',
	'src/client/telemetry-pill.js',
	'src/client/plugin-config-card.js',
	'src/client/rhythm-dashboard.js'
];
for (const rel of clientSrcFiles) {
	const src = readFileSync(join(root, rel), 'utf8');
	assert.ok(!src.includes('ContextRingSvg'), `${rel} 中不应残留死代码 ContextRingSvg 名称`);
	const legacyRe = new RegExp(['net','ease'].join('') + '|' + ['网','易'].join('') + '|' + ['云','村'].join('') + '|' + ['n','c','m'].join(''), 'i');
	assert.ok(!legacyRe.test(src), `${rel} 不应残留旧版品牌命名标识`);
	assert.ok(!src.includes(`'${pkg.version}'`) && !src.includes(`"${pkg.version}"`), `${rel} 不应硬编码版本号，应通过 PLUGIN_VERSION 构建期注入`);
}
assert.ok(!hostSrcCheck.includes(`'${pkg.version}'`) && !hostSrcCheck.includes(`"${pkg.version}"`), 'src/index.js 不应硬编码版本号，应通过 __PLUGIN_VERSION__ 构建期注入');
assert.ok(!existsSync(join(root, 'dsh-theme-music-rhythm-0.1.16.tgz')), '根目录不应残留旧版 .tgz 打包产物');

// =========================================================================
// P0 回归测试：真实有状态 React Hooks 运行时验证流式期间绝不触发渲染/请求死循环
// 同时校验旧版 localStorage v2 缓存键自动清理 + 间隔从 6000ms 动态切换至 1500ms
// =========================================================================
{
	let loadedModLoop = null;
	const removedKeys = [];
	const intervals = [];
	let fetchLiveCount = 0;
	let renders = 0;
	let effectRuns = 0;

	const sbLoop = {
		window: { __ModuleLoader__: { load: (entry) => { loadedModLoop = entry; } }, addEventListener: () => {}, removeEventListener: () => {} },
		document: {
			visibilityState: 'visible',
			documentElement: { setAttribute: () => {}, removeAttribute: () => {} },
			head: { appendChild: () => {} },
			body: { appendChild: () => {} },
			createElement: () => ({ dataset: {}, style: {}, setAttribute: () => {}, appendChild: () => {}, remove: () => {} }),
			addEventListener: () => {}, removeEventListener: () => {}
		},
		localStorage: {
			getItem: () => JSON.stringify(res1.json),
			setItem: () => {},
			removeItem: (k) => removedKeys.push(k)
		},
		fetch: async (url) => {
			if (String(url).includes('/theme-kit/live')) {
				fetchLiveCount += 1;
				return {
					ok: true,
					status: 200,
					headers: { get: () => '' },
					json: async () => ({
						enabled: true,
						config: { statsEnabled: true, capsuleEnabled: true, autoUpdateCheck: true },
						session: {
							id: 'sess-streaming-loop-test',
							model: 'DeepSeek-V4.1-Flash',
							hasUsage: true,
							contextTokens: 54000,
							contextLimit: 1000000,
							cacheHitPercent: 80,
							telemetry: {
								streaming: true,
								turnIndex: 1,
								turnSteps: 1,
								totalTurns: 1,
								totalCalls: 1,
								totalMs: 4000,
								ttftMs: 1200,
								streamMs: 2800,
								streamTokPerSec: 120.5,
								e2eTokPerSec: 84.3,
								turnNetDelta: 3000,
								turnCacheHitPercent: 80,
								reasoningPercent: 40,
								contentPercent: 60,
								hasReasoningBreakdown: true
							}
						}
					})
				};
			}
			return { ok: true, status: 200, headers: { get: () => res1.headers.etag }, json: async () => res1.json };
		},
		setInterval: (_fn, ms) => { intervals.push(ms); return intervals.length; },
		clearInterval: () => {},
		setTimeout: () => 1,
		clearTimeout: () => {},
		CustomEvent: class {}
	};
	vm.runInNewContext(clientCode, sbLoop);

	// 最小有状态 Hooks 运行时（完整模拟 deps 浅比较与 state 触发重渲染）
	const states = [];
	const effects = [];
	let hookIdx = 0;
	let pendingRerender = false;
	const statefulReact = {
		createElement(type, props, ...children) {
			if (typeof type === 'function') return type({ ...(props || {}), children });
			return { type, props, children };
		},
		useState(init) {
			const idx = hookIdx++;
			if (!(idx in states)) states[idx] = typeof init === 'function' ? init() : init;
			const setState = (next) => {
				const val = typeof next === 'function' ? next(states[idx]) : next;
				if (!Object.is(states[idx], val)) {
					states[idx] = val;
					pendingRerender = true;
				}
			};
			return [states[idx], setState];
		},
		useEffect(fn, deps) {
			const idx = hookIdx++;
			const prev = effects[idx];
			const changed = !prev || !deps || !prev.deps || deps.length !== prev.deps.length || deps.some((d, i) => !Object.is(d, prev.deps[i]));
			if (changed) {
				effects[idx] = { fn, deps, pending: true, cleanup: prev && prev.cleanup };
			}
		},
		useRef(v) {
			const idx = hookIdx++;
			if (!(idx in states)) states[idx] = { current: v };
			return states[idx];
		}
	};

	const exportsLoop = loadedModLoop.factory(() => statefulReact);
	const slotsLoop = new Map();
	const ctxLoop = {
		theme: { overrideTokens: () => () => {} },
		locale: { register: () => () => {}, bind: () => (k) => k },
		slots: {
			inject: (_name, fn) => fn(),
			register: (meta, comp) => { slotsLoop.set(meta.name, { meta, comp }); return () => {}; }
		},
		inject: (_deps, cb) => cb(ctxLoop),
		effect: (fn) => fn()
	};
	exportsLoop.apply(ctxLoop);

	const pillComp = slotsLoop.get('conversation.composer.dock').comp;
	const renderOnce = () => {
		hookIdx = 0;
		pendingRerender = false;
		renders += 1;
		pillComp({ sessionId: 'sess-streaming-loop-test', t: (k) => k });
		for (const eff of effects) {
			if (eff && eff.pending) {
				eff.pending = false;
				if (typeof eff.cleanup === 'function') eff.cleanup();
				effectRuns += 1;
				eff.cleanup = eff.fn();
			}
		}
	};

	renderOnce();
	for (let step = 0; step < 20; step++) {
		await new Promise((r) => setImmediate(r));
		if (pendingRerender) renderOnce();
		if (renders > 10) break;
	}

	assert.ok(renders <= 4, `P0 回归: 流式状态下绝不能发生渲染死循环（当前 renders=${renders}）`);
	assert.equal(effectRuns, 3, `P0 回归: 仅允许首次挂载执行 3 个 effect（[theme], [sessionId], [pinned]），不得重跑（当前 effectRuns=${effectRuns}）`);
	assert.equal(fetchLiveCount, 1, `P0 回归: 首轮挂载仅应发起 1 次 /live 请求（当前 fetches=${fetchLiveCount}）`);
	assert.deepEqual(intervals, [12000, 1500], '流式开始后轮询间隔应从 6000ms 自动切至 1500ms 且不重跑 effect');
}

// =========================================================================
// =========================================================================
// DOM 增强器验收：1) 官方 ○ 61% 上下文环精准标记隐藏  2) 工作区文件夹展开=open/折叠=closed 黑胶图标
// =========================================================================
{
	let loadedDomMod = null;
	const rootAttrsDom = new Map();
	const mkEl = (attrs = {}, extra = {}) => {
		const map = new Map(Object.entries(attrs));
		return {
			...extra,
			getAttribute: (k) => (map.has(k) ? map.get(k) : null),
			setAttribute: (k, v) => map.set(k, String(v)),
			removeAttribute: (k) => map.delete(k),
			_attrs: map
		};
	};

	const officialCtxBtn = mkEl({ 'aria-label': '上下文已用 61%' }, {
		className: 'ContextMeter_btn',
		textContent: '61%',
		closest: () => null,
		querySelector: (sel) => (sel === 'svg circle' ? {} : null)
	});
	const officialUsageBtn = mkEl({}, {
		className: 'StatsPills_usage',
		textContent: '177M tok · 缓存命中 99%',
		closest: () => null,
		querySelector: () => null
	});
	const officialActivityBtn = mkEl({}, {
		className: 'StatsPills_activity',
		textContent: '23 轮 598 步 · 300 tok/s',
		closest: () => null,
		querySelector: () => null
	});
	const ourPillBtn = mkEl({}, {
		className: 'dtk-capsule-pill',
		textContent: '61%',
		closest: () => ({}),
		querySelector: () => ({})
	});
	const openIconWrap = mkEl();
	const closedIconWrap = mkEl();
	const openWsRow = mkEl({ 'data-row-key': 'workspace:dsh-plug-in', 'aria-expanded': 'true' }, {
		querySelector: (sel) => (sel.includes('_folder') ? openIconWrap : null),
		nextElementSibling: null
	});
	const deepTextNode = { nodeType: 3, nodeValue: '深度求索中，用时 1 秒 …' };
	const deepStatusEl = mkEl({ 'data-chat-running': '' }, { childNodes: [deepTextNode], querySelectorAll: () => [] });
	const closedWsRow = mkEl({ 'data-row-key': 'workspace:fpga_prj', 'aria-expanded': 'false' }, {
		querySelector: (sel) => (sel.includes('_folder') ? closedIconWrap : null),
		nextElementSibling: null
	});

	const sbDom = {
		...sandbox,
		window: { __ModuleLoader__: { load: (entry) => { loadedDomMod = entry; } }, addEventListener: () => {}, removeEventListener: () => {} },
		document: {
			...sandbox.document,
			documentElement: {
				setAttribute: (k, v) => rootAttrsDom.set(k, v),
				removeAttribute: (k) => rootAttrsDom.delete(k)
			},
			querySelectorAll: (sel) => {
				if (sel.includes('[data-composer-seat]')) return [officialCtxBtn, officialUsageBtn, officialActivityBtn, ourPillBtn];
				if (sel.includes('workspace:')) return [openWsRow, closedWsRow];
				if (sel.includes('_deepDiving')) return [deepStatusEl];
				return [];
			}
		}
	};
	vm.runInNewContext(clientCode, sbDom);
	const exportsDom = loadedDomMod.factory(() => reactMock);
	const ctxDom = {
		theme: { overrideTokens: () => () => {} },
		locale: { register: () => () => {}, bind: () => (k) => k },
		slots: { inject: () => {}, register: () => () => {} },
		inject: (_deps, cb) => cb(ctxDom),
		effect: (fn) => fn()
	};
	exportsDom.apply(ctxDom);

	assert.equal(rootAttrsDom.get('data-dtk-hide-official-ctx'), '1', '胶囊启用时应开启隐藏官方上下文环标记');
	assert.equal(officialCtxBtn.getAttribute('data-dtk-official-ctx'), '1', '官方 61% 上下文圆环按钮应被精准标记隐藏');
	assert.equal(officialUsageBtn.getAttribute('data-dtk-official-ctx'), '1', '官方 Token 用量胶囊应被精准标记隐藏');
	assert.equal(officialActivityBtn.getAttribute('data-dtk-official-ctx'), '1', '官方轮次步数胶囊应被精准标记隐藏');
	assert.equal(ourPillBtn.getAttribute('data-dtk-official-ctx'), null, '本插件自己的胶囊按钮不得被误标隐藏');
	assert.equal(openIconWrap.getAttribute('data-dtk-ws-icon'), 'open', '展开的工作区文件夹应切换为完整黑胶唱片（open）');
	assert.equal(closedIconWrap.getAttribute('data-dtk-ws-icon'), 'closed', '折叠的工作区文件夹应切换为半露唱片袋黑胶（closed）');
	assert.equal(deepTextNode.nodeValue, '深度求索中，用时 1 秒 …', 'DSH 原生状态文案不得被主题改写');

	// 性能回归校验：400ms 最小扫描间隔 + 过滤纯文本流式变动，避免 60fps 全树重扫
	let moCb = null;
	let qsaCalls = 0;
	let scheduledTimers = 0;
	const sbPerf = {
		...sbDom,
		MutationObserver: class {
			constructor(cb) { moCb = cb; }
			observe() {}
			disconnect() {}
		},
		setTimeout: (fn, ms) => { scheduledTimers += 1; return scheduledTimers; },
		clearTimeout: () => {},
		document: {
			...sbDom.document,
			querySelectorAll: () => { qsaCalls += 1; return []; }
		}
	};
	let loadedPerfMod = null;
	sbPerf.window = { __ModuleLoader__: { load: (entry) => { loadedPerfMod = entry; } }, addEventListener: () => {}, removeEventListener: () => {} };
	vm.runInNewContext(clientCode, sbPerf);
	const exportsPerf = loadedPerfMod.factory(() => reactMock);
	exportsPerf.apply(ctxDom);
	const initCalls = qsaCalls;
	// 模拟 20 次纯文本流式变动（nodeType=3）：应完全忽略，零定时、零扫描
	for (let i = 0; i < 20; i++) {
		moCb([{ type: 'childList', addedNodes: [{ nodeType: 3 }] }]);
	}
	assert.equal(qsaCalls, initCalls, '纯文本节点变动不得触发 DOM 全树扫描');
	assert.equal(scheduledTimers, 0, '纯文本节点变动不得排期节流定时器');
	// 模拟 React 每秒刷新「深度求索中，用时 2 秒 …」的 characterData 变动：必须 0ms 同步替换且零全树扫描
	const tickerHost = { nodeType: 1, closest: (sel) => (sel.includes('data-markdown-root') ? null : tickerHost) };
	const menuHost = { nodeType: 1, closest: (sel) => (sel.includes('data-markdown-root') ? null : menuHost) };
	const liveTickerNode = { nodeType: 3, nodeValue: '深度求索中，用时 2 秒 …', parentElement: tickerHost };
	const menuNode = { nodeType: 3, nodeValue: '启用智能体团队协作', parentElement: menuHost };
	const userContentNode = { nodeType: 3, nodeValue: '深度求索中，用户正文不能变', parentElement: { nodeType: 1, closest: (sel) => (sel.includes('data-markdown-root') ? {} : null) } };
	moCb([{ type: 'characterData', target: liveTickerNode }, { type: 'characterData', target: menuNode }]);
	assert.equal(liveTickerNode.nodeValue, '深度求索中，用时 2 秒 …', '原生状态文案保持不变');
	assert.equal(menuNode.nodeValue, '启用智能体团队协作', '原生菜单文案保持不变');
	moCb([{ type: 'characterData', target: userContentNode }]);
	assert.equal(userContentNode.nodeValue, '深度求索中，用户正文不能变', '用户内容/正文区域文本绝不能被音乐文案改写');
	assert.equal(qsaCalls, initCalls, 'characterData 拦截不得触发全树扫描');
	// 模拟首次挂载 Element 节点（内含「深度求索中，用时 0 秒 …」）：必须 0ms 同步替换，绝不先闪现「深度求索中」
	const mountedHost = { nodeType: 1, closest: (sel) => (sel.includes('data-markdown-root') ? null : mountedHost) };
	const mountedText = { nodeType: 3, nodeValue: '深度求索中，用时 0 秒 …', parentElement: mountedHost };
	const mountedEl = { nodeType: 1, textContent: '深度求索中，用时 0 秒 …', childNodes: [mountedText], closest: (sel) => (sel.includes('data-markdown-root') ? null : mountedEl) };
	moCb([{ type: 'childList', addedNodes: [mountedEl] }]);
	assert.equal(mountedText.nodeValue, '深度求索中，用时 0 秒 …', '首次挂载的原生状态文案保持不变');
	// 模拟 20 次高频元素节点变动（nodeType=1）：400ms 内最多只合并排期 1 次，不得立即重复扫描
	for (let i = 0; i < 20; i++) {
		moCb([{ type: 'childList', addedNodes: [{ nodeType: 1 }] }]);
	}
	assert.equal(qsaCalls, initCalls, '400ms 节流窗口内高频元素变动不得同步触发全树扫描');
	assert.equal(scheduledTimers, 1, '400ms 节流窗口内 20 次元素变动应合并为 1 次 trailing 定时器');
}


// =========================================================================
// v0.1.15 专项断言：24h 昼夜律动、黑胶报告卡、进度环、迷你音轨、暗夜皮肤、提示音
// =========================================================================
{

	// 4) 主题 CSS 包含暗夜皮肤、迷你音轨柱、落针微动效与 prefers-reduced-motion 覆盖
	assert.ok(clientCode.includes('data-dtk-theme'), 'v0.1.15: 必须包含黑胶暗夜皮肤 CSS');
	assert.ok(clientCode.includes('.dtk-running-icon'), 'v0.1.15: 必须包含侧栏 3 根迷你音轨柱 CSS');
	assert.ok(clientCode.includes('dtk-settle-pulse'), 'v0.1.15: 必须包含完成瞬间落针回弹动效');
	assert.ok(clientCode.includes('StatsBarsSvg') && clientCode.includes('LayersModelSvg'), '统计看板应使用中性柱状图与模型层级图标（已移除旧黑胶/耳机/音浪图标）');
	assert.ok(clientCode.includes('生成用量报告卡'), 'v0.1.15: 必须包含一键生成用量报告卡按钮');
	assert.ok(clientCode.includes('24 小时用量分布'), 'v0.1.15: 必须包含 24 小时用量分布卡片');
	assert.ok(clientCode.includes('亮色') && clientCode.includes('暗色'), 'v0.1.15: 插件设置必须包含亮色与暗色选项');
	assert.ok(clientCode.includes('完成提示音'), 'v0.1.15: 插件设置必须包含完成提示音开关');
	// v0.1.16 专项断言：深色 dual 令牌、移除 body:has、createTextNode 0ms 拦截、双源并集流式防提前消失、null apply 防御
	assert.ok(!clientCode.includes('body:has([data-composer-card]:focus-within)'), 'v0.1.16: 不得包含全文档 body:has() 以免缩放窗口卡顿');
	assert.ok(!clientCode.includes('Node.prototype.nodeValue') && !clientCode.includes('Element.prototype.setAttribute'), 'v0.1.18: 不得再通过全局原型补丁拦截文字');
	assert.ok(!clientCode.includes('深度探索中') && !clientCode.includes('深度求索中') && !clientCode.includes('正在演奏中'), '不再替换 DSH 原生状态文案');
	assert.ok(clientCode.includes('dtkDomRunning') && clientCode.includes('dtkLiveStreaming'), 'v0.1.16: 必须以 DOM+Live 并集维持流式频谱与侧栏 3 柱，避免多步工具调用间隙提前消失');
	assert.ok(clientCode.includes('"--dtk-composer-bg"') || clientCode.includes("'--dtk-composer-bg'"), 'v0.1.16: 输入框令牌必须接入 DTK_THEME_TOKENS dual() 原生深浅双色');
	hostMod.apply(null);
	assert.ok(!clientCode.includes('[data-theme="dark"]'), '不得保留永不匹配的 [data-theme="dark"] 死代码');
	assert.ok(clientCode.includes('data-dtk-theme') && clientCode.includes('buildDtkForcedThemeCss'), '必须包含强制浅/暗色模式下的 body/#root 覆盖规则');
	assert.ok(clientCode.includes('[data-dtk-mode="dark"] [data-composer-card]') || clientCode.includes('composerBezel'), '暗色模式必须覆盖输入框外框与光环');
	// v0.1.17 零闪烁与消除双层重影专项测试：同步拦截 nodeValue / data / textContent / setAttribute，卸载后完整还原
	{
		class FakeNode {
			constructor(nodeType, tagName) { this.nodeType = nodeType; this.tagName = tagName || ''; this._nv = ''; this._tc = ''; }
			get nodeValue() { return this._nv; }
			set nodeValue(v) { this._nv = v; }
			get textContent() { return this._tc; }
			set textContent(v) { this._tc = v; }
		}
		class FakeCharData extends FakeNode {
			constructor() { super(3, ''); this._d = ''; }
			get data() { return this._d; }
			set data(v) { this._d = v; }
		}
		class FakeElement extends FakeNode {
			constructor(tagName) { super(1, tagName || 'SPAN'); this._attrs = new Map(); }
			setAttribute(k, v) { this._attrs.set(k, v); }
			getAttribute(k) { return this._attrs.has(k) ? this._attrs.get(k) : null; }
		}
		const origNvSet = Object.getOwnPropertyDescriptor(FakeNode.prototype, 'nodeValue').set;
		const origSetAttr = FakeElement.prototype.setAttribute;
		let loaded2 = null;
		const sb2 = {
			Node: FakeNode,
			CharacterData: FakeCharData,
			Element: FakeElement,
			window: { __ModuleLoader__: { load: (e) => { loaded2 = e; } }, addEventListener: () => {}, removeEventListener: () => {} },
			document: {
				visibilityState: 'visible',
				documentElement: { setAttribute: () => {}, removeAttribute: () => {} },
				head: { appendChild: () => {} },
				body: { appendChild: () => {} },
				createElement: () => ({ dataset: {}, style: {}, setAttribute: () => {}, appendChild: () => {}, remove: () => {} }),
				createTextNode: (d) => ({ nodeType: 3, nodeValue: d }),
				querySelectorAll: () => [],
				addEventListener: () => {}, removeEventListener: () => {}
			},
			MutationObserver: class { observe() {} disconnect() {} },
			localStorage: { getItem: () => null, setItem: () => {} },
			fetch: async () => ({ ok: false, status: 500, headers: { get: () => '' }, json: async () => ({}) }),
			setInterval: () => 1, clearInterval: () => {},
			setTimeout: () => 1, clearTimeout: () => {},
			CustomEvent: class {}
		};
		vm.runInNewContext(clientCode, sb2);
		const exp2 = loaded2.factory(() => reactMock);
		const cleanupFns = [];
		const ctx2 = {
			theme: { overrideTokens: () => () => {} },
			locale: { register: () => () => {}, bind: () => (k) => k },
			slots: { inject: (_s, fn) => fn(), register: () => () => {} },
			inject: (_d, cb) => cb(ctx2),
			effect: (fn) => { const r = fn(); if (typeof r === 'function') cleanupFns.push(r); }
		};
		exp2.apply(ctx2);
		const tNode = new FakeCharData();
		tNode.nodeValue = '深度探索中，用时 20 秒 …';
		assert.equal(tNode.nodeValue, '深度探索中，用时 20 秒 …', 'v0.1.18: 不得全局改写 nodeValue');
		tNode.data = '深度探索中，用时 21 秒 …';
		assert.equal(tNode.data, '深度探索中，用时 21 秒 …', 'v0.1.18: 不得全局改写 CharacterData.data');
		const spanEl = new FakeElement('SPAN');
		spanEl.textContent = '深度探索中，用时 22 秒 …';
		assert.equal(spanEl.textContent, '深度探索中，用时 22 秒 …', 'v0.1.18: 不得全局改写 textContent');
		spanEl.setAttribute('data-text', '深度探索中，用时 20 秒 …');
		assert.equal(spanEl.getAttribute('data-text'), '深度探索中，用时 20 秒 …', 'v0.1.18: 不得全局改写 setAttribute');
		const codeEl = new FakeElement('CODE');
		codeEl.textContent = '深度探索中';
		assert.equal(codeEl.textContent, '深度探索中', 'v0.1.17: CODE/PRE 代码块内的 textContent 不得被误改');
		for (const fn of cleanupFns) fn();
		assert.equal(Object.getOwnPropertyDescriptor(FakeNode.prototype, 'nodeValue').set, origNvSet, 'v0.1.17: 卸载插件后必须完整还原 Node.prototype.nodeValue');
		assert.equal(FakeElement.prototype.setAttribute, origSetAttr, 'v0.1.17: 卸载插件后必须完整还原 Element.prototype.setAttribute');

		// 回归校验：无 MutationObserver 环境早退分支下，卸载插件仍必须完整还原全部 5 项原型/方法补丁
		const origCreateText = (d) => ({ nodeType: 3, nodeValue: d });
		const origCharDataSet = Object.getOwnPropertyDescriptor(FakeCharData.prototype, 'data').set;
		const origTextContentSet = Object.getOwnPropertyDescriptor(FakeNode.prototype, 'textContent').set;
		let loadedNoMo = null;
		const sbNoMo = {
			Node: FakeNode,
			CharacterData: FakeCharData,
			Element: FakeElement,
			window: { __ModuleLoader__: { load: (e) => { loadedNoMo = e; } }, addEventListener: () => {}, removeEventListener: () => {} },
			document: {
				visibilityState: 'visible',
				documentElement: { setAttribute: () => {}, removeAttribute: () => {} },
				head: { appendChild: () => {} },
				body: { appendChild: () => {} },
				createElement: () => ({ dataset: {}, style: {}, setAttribute: () => {}, appendChild: () => {}, remove: () => {} }),
				createTextNode: origCreateText,
				querySelectorAll: () => [],
				addEventListener: () => {}, removeEventListener: () => {}
			},
			localStorage: { getItem: () => null, setItem: () => {} },
			fetch: async () => ({ ok: false, status: 500, headers: { get: () => '' }, json: async () => ({}) }),
			setInterval: () => 1, clearInterval: () => {},
			setTimeout: () => 1, clearTimeout: () => {},
			CustomEvent: class {}
		};
		vm.runInNewContext(clientCode, sbNoMo);
		const expNoMo = loadedNoMo.factory(() => reactMock);
		const cleanupsNoMo = [];
		const ctxNoMo = {
			theme: { overrideTokens: () => () => {} },
			locale: { register: () => () => {}, bind: () => (k) => k },
			slots: { inject: (_s, fn) => fn(), register: () => () => {} },
			inject: (_d, cb) => cb(ctxNoMo),
			effect: (fn) => { const r = fn(); if (typeof r === 'function') cleanupsNoMo.push(r); }
		};
		expNoMo.apply(ctxNoMo);
		assert.equal(sbNoMo.document.createTextNode, origCreateText, '无 MutationObserver 环境也不得改写 createTextNode');
		assert.equal(sbNoMo.document.createTextNode('深度探索中').nodeValue, '深度探索中');
		for (const fn of cleanupsNoMo) fn();
		assert.equal(sbNoMo.document.createTextNode, origCreateText, '无 MutationObserver 分支卸载后必须还原 document.createTextNode');
		assert.equal(Object.getOwnPropertyDescriptor(FakeNode.prototype, 'nodeValue').set, origNvSet, '无 MutationObserver 分支卸载后必须还原 Node.prototype.nodeValue');
		assert.equal(Object.getOwnPropertyDescriptor(FakeCharData.prototype, 'data').set, origCharDataSet, '无 MutationObserver 分支卸载后必须还原 CharacterData.prototype.data');
		assert.equal(Object.getOwnPropertyDescriptor(FakeNode.prototype, 'textContent').set, origTextContentSet, '无 MutationObserver 分支卸载后必须还原 Node.prototype.textContent');
		assert.equal(FakeElement.prototype.setAttribute, origSetAttr, '无 MutationObserver 分支卸载后必须还原 Element.prototype.setAttribute');
	}
	// v0.1.17 频谱避让插话排队栏测试：输入框上方出现排队消息条时，频谱自动上移至排队条上方不遮挡文字
	{
		let eqEl = null;
		const queuedBar = {
			className: 'queued-bar',
			getAttribute: () => null,
			contains: () => false,
			getBoundingClientRect: () => ({ left: 100, width: 600, top: 640, bottom: 688, height: 48 })
		};
		const composerCard = {
			className: 'composer-card',
			getBoundingClientRect: () => ({ left: 100, width: 600, top: 696, bottom: 800, height: 104 }),
			closest: (sel) => (sel === '[data-composer-seat]' ? seatEl : null),
			parentElement: null
		};
		const seatEl = { children: [queuedBar, composerCard] };
		composerCard.parentElement = seatEl;
		let loaded3 = null;
		const noopCtx = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }) });
		const sb3 = {
			window: { innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1, __ModuleLoader__: { load: (e) => { loaded3 = e; } }, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => {} },
			document: {
				visibilityState: 'visible',
				documentElement: { setAttribute: () => {}, removeAttribute: () => {}, getAttribute: () => null },
				head: { appendChild: () => {} },
				body: { getAttribute: () => null, appendChild: (el) => { if (el && (el.id === 'atk-ambient-canvas' || el.className === 'atk-ambient-canvas')) eqEl = el; } },
				createElement: () => ({ id: '', className: '', dataset: {}, isConnected: true, style: { setProperty: () => {} }, setAttribute: () => {}, removeAttribute: () => {}, getAttribute: () => null, appendChild: () => {}, remove: () => {}, getContext: () => noopCtx, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }) }),
				querySelector: (sel) => (sel === '[data-composer-card]' ? composerCard : null),
				querySelectorAll: () => [],
				addEventListener: () => {}, removeEventListener: () => {}
			},
			MutationObserver: class { observe() {} disconnect() {} },
			localStorage: { getItem: () => null, setItem: () => {} },
			fetch: async () => ({ ok: false, status: 500, headers: { get: () => '' }, json: async () => ({}) }),
			setInterval: () => 1, clearInterval: () => {},
			setTimeout: () => 1, clearTimeout: () => {},
			CustomEvent: class {}
		};
		vm.runInNewContext(clientCode, sb3);
		const exp3 = loaded3.factory(() => reactMock);
		const ctx3 = {
			theme: { overrideTokens: () => () => {} },
			locale: { register: () => () => {}, bind: () => (k) => k },
			slots: { inject: (_s, fn) => fn(), register: () => () => {} },
			inject: (_d, cb) => cb(ctx3),
			effect: (fn) => fn()
		};
		exp3.apply(ctx3);
		assert.ok(eqEl, '应挂载全屏环境粒子与巡游画布 #atk-ambient-canvas');
	}
	// v0.1.20 跨会话严格隔离 + 非聊天页自动隐藏频谱 + 侧栏原生 spinner 兜底识别测试
	{
		const docAttrs = new Map();
		let eqEl = null;
		const mkRow = (sid, selected, hasSpinner) => {
			const attrs = new Map([['data-row-key', 'session:' + sid]]);
			if (selected) attrs.set('aria-selected', 'true');
			const kids = [];
			return {
				className: 'session-row',
				getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
				setAttribute: (k, val) => attrs.set(k, String(val)),
				removeAttribute: (k) => attrs.delete(k),
				appendChild: (c) => kids.push(c),
				querySelector: (sel) => {
					if (sel === '.dtk-running-icon') return kids.find((k) => k.className === 'dtk-running-icon') || null;
					if (hasSpinner && sel.includes('_spinner')) return { className: 'ds_spinner' };
					return null;
				}
			};
		};
		const idleSelectedRow = mkRow('idle-sess', true, false);
		const busyOtherRow = mkRow('busy-sess', false, true);
		let composerPresent = true;
		const mockCard = {
			getBoundingClientRect: () => (composerPresent ? { left: 100, width: 600, top: 700, bottom: 800, height: 100 } : { left: 0, width: 0, top: 0, bottom: 0, height: 0 }),
			closest: () => null,
			parentElement: null
		};
		let loaded4 = null;
		const sb4 = {
			window: { __ModuleLoader__: { load: (e) => { loaded4 = e; } }, addEventListener: () => {}, removeEventListener: () => {} },
			document: {
				visibilityState: 'visible',
				documentElement: {
					setAttribute: (k, val) => docAttrs.set(k, val),
					removeAttribute: (k) => docAttrs.delete(k)
				},
				head: { appendChild: () => {} },
				body: { appendChild: (el) => { if (el && el.className === 'atk-ambient-canvas') eqEl = el; } },
				createElement: () => ({ className: '', dataset: {}, style: { setProperty: () => {} }, setAttribute: () => {}, appendChild: () => {}, remove: () => {} }),
				querySelector: (sel) => (sel === '[data-composer-card]' ? (composerPresent ? mockCard : null) : null),
				querySelectorAll: (sel) => {
					if (sel.includes('data-row-key^="session:"')) return [idleSelectedRow, busyOtherRow];
					return [];
				},
				addEventListener: () => {}, removeEventListener: () => {}
			},
			MutationObserver: class { observe() {} disconnect() {} },
			localStorage: { getItem: () => null, setItem: () => {} },
			fetch: async () => ({ ok: false, status: 500, headers: { get: () => '' }, json: async () => ({}) }),
			setInterval: () => 1, clearInterval: () => {},
			setTimeout: () => 1, clearTimeout: () => {},
			CustomEvent: class {}
		};
		vm.runInNewContext(clientCode, sb4);
		const exp4 = loaded4.factory(() => reactMock);
		const ctx4 = {
			theme: { overrideTokens: () => () => {} },
			locale: { register: () => () => {}, bind: () => (k) => k },
			slots: { inject: (_s, fn) => fn(), register: () => () => {} },
			inject: (_d, cb) => cb(ctx4),
			effect: (fn) => fn()
		};
		exp4.apply(ctx4);
		assert.equal(busyOtherRow.getAttribute('data-dtk-now-playing'), '1', 'v0.1.20: 带原生 spinner 的后台运行会话必须显示侧栏 3 柱律动条');
		assert.equal(idleSelectedRow.getAttribute('data-dtk-now-playing'), null, 'v0.1.20: 空闲的当前选中会话不得显示侧栏 3 柱律动条');
		assert.equal(docAttrs.get('data-dtk-streaming'), undefined, 'v0.1.20: 仅后台其他会话运行时，当前空闲会话不得触发全局 42 根频谱条');
		// 切到非聊天页（律动统计/插件/设置，无可见 composer-card）时，eqEl 必须强制 display: none
		composerPresent = false;
		exp4.apply(ctx4);
		assert.equal(docAttrs.get('data-dtk-streaming'), undefined, 'v0.1.20: 非聊天页无可见输入框时，不得设置 data-dtk-streaming');

		// v0.1.20 回归：切到非聊天页只做视觉收束，绝不能把「看不见输入框」误判为「生成完成」
		// （否则会误触发 dtk-settle-pulse 落针动画与完成提示音，而后台生成其实仍在继续）
		{
			const attrTrace = [];
			const settleTrace = [];
			let audioCalls = 0;
			class FakeAudioCtx {
				constructor() { audioCalls++; this.currentTime = 0; this.destination = {}; }
				createOscillator() { return { type: '', frequency: { setValueAtTime: () => {} }, connect: () => {}, start: () => {}, stop: () => {} }; }
				createGain() { return { gain: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} }, connect: () => {} }; }
			}
			let moCb5 = null;
			let loaded5 = null;
			let composerOn5 = true;
			const selRow5 = {
				className: 'session-row',
				getAttribute: (k) => (k === 'data-row-key' ? 'session:cur-v0120' : (k === 'aria-selected' ? 'true' : null)),
				setAttribute: () => {}, removeAttribute: () => {},
				appendChild: () => {},
				querySelector: () => null
			};
			const playBtn5 = {
				className: '',
				classList: { _s: new Set(), add(c) { this._s.add(c); settleTrace.push(c); }, remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); } }
			};
			const card5 = {
				getBoundingClientRect: () => (composerOn5
					? { left: 100, width: 600, top: 700, bottom: 800, height: 100 }
					: { left: 0, width: 0, top: 0, bottom: 0, height: 0 }),
				closest: () => null,
				parentElement: null
			};
			const sb5 = {
				window: {
					__ModuleLoader__: { load: (e) => { loaded5 = e; } },
					addEventListener: () => {}, removeEventListener: () => {},
					AudioContext: FakeAudioCtx
				},
				document: {
					visibilityState: 'visible',
					documentElement: {
						setAttribute: (k, v) => attrTrace.push(['set', k, v]),
						removeAttribute: (k) => attrTrace.push(['remove', k]),
						style: { setProperty: () => {} }
					},
					head: { appendChild: () => {} },
					body: { appendChild: () => {} },
					createElement: () => ({ className: '', dataset: {}, style: { setProperty: () => {} }, setAttribute: () => {}, appendChild: () => {}, remove: () => {} }),
					createTextNode: (d) => ({ nodeType: 3, nodeValue: d }),
					querySelector: (sel) => {
						if (sel === '[data-composer-card]') return composerOn5 ? card5 : null;
						if (sel === '[data-dtk-play-btn="stop"]') return composerOn5 ? playBtn5 : null;
						if (sel === '.dtk-capsule-popover') return null;
						return null;
					},
					querySelectorAll: (sel) => {
						if (sel.includes('data-row-key^="session:"')) return [selRow5];
						if (sel === '[data-dtk-play-btn]') return [playBtn5];
						return [];
					},
					addEventListener: () => {}, removeEventListener: () => {}
				},
				MutationObserver: class { constructor(cb) { moCb5 = cb; } observe() {} disconnect() {} },
				localStorage: { getItem: () => null, setItem: () => {} },
				fetch: async () => ({ ok: false, status: 500, headers: { get: () => '' }, json: async () => ({}) }),
				setInterval: () => 1, clearInterval: () => {},
				setTimeout: (fn) => setTimeout(fn, 0), clearTimeout: (id) => clearTimeout(id),
				requestAnimationFrame: (fn) => setTimeout(fn, 0), cancelAnimationFrame: (id) => clearTimeout(id),
				CustomEvent: class {},
				Node: class { constructor() { this.nodeType = 1; } },
				CharacterData: class {},
				Element: class {}
			};
			vm.runInNewContext(clientCode, sb5);
			const exp5 = loaded5.factory(() => reactMock);
			const ctx5 = {
				theme: { overrideTokens: () => () => {} },
				locale: { register: () => () => {}, bind: () => (k) => k },
				slots: { inject: (_s, fn) => fn(), register: () => () => {} },
				inject: (_d, cb) => cb(ctx5),
				effect: (fn) => fn()
			};
			exp5.apply(ctx5);

			const attrRecords5 = [{ type: 'attributes', attributeName: 'data-chat-running', addedNodes: [], removedNodes: [], target: {} }];
			const waitTick = (ms) => new Promise((r) => setTimeout(r, ms));

			await (async () => {
				await waitTick(450);
				attrTrace.length = 0;
				settleTrace.length = 0;
				if (moCb5) moCb5(attrRecords5);
				await waitTick(80);

				assert.ok(attrTrace.some((a) => a[1] === 'data-dtk-streaming'),
					'v0.1.20 回归: 聊天页且当前会话流式时，必须设置 data-dtk-streaming');

				const audioBefore5 = audioCalls;
				attrTrace.length = 0;
				settleTrace.length = 0;
				composerOn5 = false;
				await waitTick(450);
				if (moCb5) moCb5(attrRecords5);
				await waitTick(80);

				assert.ok(attrTrace.some((a) => a[0] === 'remove' && a[1] === 'data-dtk-streaming'),
					'v0.1.20 回归: 切到非聊天页必须移除 data-dtk-streaming');
				assert.equal(settleTrace.filter((c) => c === 'dtk-settle-pulse').length, 0,
					'v0.1.20 回归: 切到非聊天页不得误触发 dtk-settle-pulse 落针动画（生成其实还在继续）');
				assert.equal(audioCalls - audioBefore5, 0,
					'v0.1.20 回归: 切到非聊天页不得误触发完成提示音');
			})();
		}
	}

}

// =========================================================================
// v0.1.22 专项断言：24h 昼夜律动固定基线 + hourlySlices/sessionScopes 筛选联动 + 船板风格悬停浮卡 + 2x2 KPI 宫格
// =========================================================================
{
	assert.ok(Array.isArray(res1.json.hourlySlices) && res1.json.hourlySlices.length > 0, 'v0.1.22: /stats 必须返回 hourlySlices 以支持按时间窗/日期/模型联动刷新 24h 昼夜律动');
	assert.ok(Array.isArray(res1.json.sessionScopes) && res1.json.sessionScopes.length > 0, 'v0.1.22: /stats 必须返回 sessionScopes 以支持专辑收录范围随筛选联动');
	assert.ok(clientCode.includes('dtkHourlyAreaGrad') && clientCode.includes('tabTrend15'), 'v0.1.22: 24h 昼夜律动应渲染平滑曲线图，每日律动应支持15日可滑动音浪切换');
	assert.ok(clientCode.includes('repeat(2, minmax(0, 1fr))'), 'v0.1.22: KPI 卡片应采用 2x2 均衡四宫格排版');
	assert.ok(clientCode.includes('kpiFormulaTitle') && clientCode.includes('hoverBreakdownSub'), 'v0.1.22: 必须包含船板同款鼠标悬停公式与构成浮卡');
	assert.ok(clientCode.includes('hoveredRectEl') && clientCode.includes("overflow: 'visible'"), 'v0.1.22: 热力图悬停方块必须放大突出并置顶渲染');
	for (const key of ['kpiFormulaTitle', 'kpiFormulaWeighted', 'kpiFormulaDesc', 'kpiHitFormulaTitle', 'kpiHitFormulaEq', 'hoverBreakdownSub', 'hoverSharePlays']) {
		assert.ok(zhDict[key] && enDict[key], `v0.1.22: 双语字典缺少 ${key}`);
		assert.ok(!/[\u4e00-\u9fa5]/.test(enDict[key]), `v0.1.22: LOCALE_EN.${key} 不得包含硬编码中文`);
	}
}

// =========================================================================
// dsh-theme-kit v1.0.0 专项断言：5 套旗舰内置主题完整性、动态换色、Canvas 静置/工作态舞台、特性开关与双语词条
// =========================================================================
{
	const expectedIds = ['crimson-vinyl', 'violet-bloom', 'willow-rain', 'autumn-grove', 'snow-sled'];
	const requiredPaletteKeys = [
		'accent', 'accentDeep', 'gold', 'bg0', 'bg1', 'composerBg', 'composerBezel',
		'hm1', 'hm4', 'hm7', 'chartCache', 'chartUncached', 'chartOutput'
	];
	assert.ok(Array.isArray(clientExports.DTK_THEMES) && clientExports.DTK_THEMES.length === 5, 'DTK_THEMES 必须包含全部 5 套旗舰内置主题');
	assert.ok(clientCode.includes("'celadon-ink': 'willow-rain'") && clientCode.includes("'meadow-soft': 'willow-rain'"), '旧版 celadon-ink 与 meadow-soft 应自动迁移至 willow-rain');
	assert.ok(clientCode.includes('createAtlas') && clientCode.includes('sceneDirector') && clientCode.includes('stageReplacesTopDecor'), 'client.js 应完整内置新版 ambient v3.2.0 图集、场景导演与顶沿交叉淡出引擎');
	assert.ok(clientCode.includes('drawComposerTopCanvas') && clientCode.includes('drawComposerCornerCanvas'), 'client.js 应完整内置新版 Canvas 输入框静置顶沿与边角装饰绘制');
	assert.ok(clientCode.includes('hasActiveDock ? 0'), 'client.js 活动动效帧率应保持原生刷新率无 60fps 锁帧');
	for (const id of expectedIds) {
		const th = clientExports.DTK_THEMES.find((t) => t.id === id);
		assert.ok(th, `缺少内置主题: ${id}`);
		assert.ok(th.iconSvg && th.iconSvg.includes('<svg'), `${id}: 必须包含 iconSvg`);
		assert.ok(th.workspaceIconOpenSvg && th.workspaceIconClosedSvg, `${id}: 必须包含双态工作区 SVG`);
		assert.ok(th.runningIconSvg, `${id}: 必须包含 runningIconSvg`);
		assert.ok(Object.keys(th.light || {}).length === 47 && Object.keys(th.dark || {}).length === 47, `${id}: light/dark 必须完整包含 47 个色板键`);
		for (const ck of requiredPaletteKeys) {
			assert.ok(th.light[ck] && th.dark[ck], `${id}: light/dark 缺少 ${ck}`);
		}
		const tokens = clientExports.themeJsonToDshTokens(th);
		assert.ok(tokens['--atk-accent'] && tokens['--dsw-alias-brand-primary'] && tokens['--dtk-hm-4'], `${id}: themeJsonToDshTokens 输出不完整`);
	}

	// 动态切换 5 套旗舰主题 + native + 开关验证
	const overrideCalls = [];
	const dtkAttrs = new Map();
	let dtkLoaded = null;
	const sbDtk = {
		window: { __ModuleLoader__: { load: (e) => { dtkLoaded = e; } }, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => {} },
		document: {
			visibilityState: 'visible',
			documentElement: { setAttribute: (k, v) => dtkAttrs.set(k, String(v)), removeAttribute: (k) => dtkAttrs.delete(k), getAttribute: (k) => dtkAttrs.get(k) || null },
			head: { appendChild: () => {} },
			body: { appendChild: () => {} },
			createElement: () => ({ className: '', dataset: {}, style: { setProperty: () => {} }, setAttribute: () => {}, appendChild: () => {}, remove: () => {} }),
			querySelector: () => null,
			querySelectorAll: () => [],
			addEventListener: () => {}, removeEventListener: () => {}
		},
		MutationObserver: class { observe() {} disconnect() {} },
		localStorage: { getItem: () => null, setItem: () => {} },
		fetch: async () => ({ ok: false, status: 500, headers: { get: () => '' }, json: async () => ({}) }),
		setInterval: () => 1, clearInterval: () => {},
		setTimeout: () => 1, clearTimeout: () => {},
		CustomEvent: class {}
	};
	vm.runInNewContext(clientCode, sbDtk);
	const dtkExp = dtkLoaded.factory(() => reactMock);
	const dtkCtx = {
		theme: { overrideTokens: (k, t) => { overrideCalls.push(k); return () => {}; } },
		locale: { register: () => () => {}, bind: () => (k) => k },
		slots: { inject: (_s, fn) => fn(), register: () => () => {} },
		inject: (_d, cb) => cb(dtkCtx),
		effect: (fn) => fn()
	};
	dtkExp.apply(dtkCtx);
	for (const id of expectedIds) {
		dtkExp.syncThemeAndFeatures({ themeId: id, appearance: 'dark', ambientFx: false, lowSpecMode: true });
		assert.equal(dtkAttrs.get('data-dtk-id'), id, `切换主题 ${id} 后 data-dtk-id 应同步更新`);
		assert.equal(dtkAttrs.get('data-dtk-mode'), 'dark', `切换主题 ${id} 为 dark 后 data-dtk-mode 应为 dark`);
		assert.equal(dtkAttrs.get('data-dtk-ambient-fx'), '0', 'ambientFx=false 应同步到 data-dtk-ambient-fx=0');
		assert.equal(dtkAttrs.get('data-dtk-low-spec'), '1', 'lowSpecMode=true 应同步到 data-dtk-low-spec=1');
	}
	dtkExp.syncThemeAndFeatures({ themeId: 'native', appearance: 'auto', ambientFx: true, lowSpecMode: false });
	assert.equal(dtkAttrs.get('data-dtk-id'), 'native', '切回 native 后 data-dtk-id 应为 native');
	assert.ok(overrideCalls.includes('dsh-theme-kit-snow-sled'), '切换主题必须调用 ctx.theme.overrideTokens');

	// 审计回归断言：禁止未定义 fetchStats( 调用、禁止 overflow:hidden 裁剪顶边弧线、脏检查幂等性
	assert.ok(!/\bfetchStats\s*\(/.test(clientCode), '不得存在未定义的 fetchStats() 调用（应使用 fetchStatsShared）');
	assert.ok(!clientCode.includes('[data-dtk-composer-card-host="1"] { position: relative !important; overflow: hidden !important; }'), '不得对 [data-dtk-composer-card-host="1"] 强制 overflow:hidden，避免裁剪输入框顶边弧线与浮层');

	// 脏检查与性能幂等性断言：相同配置重复调用 syncThemeAndFeatures 必须零重注册 overrideTokens、零重写 style.textContent、零派发事件
	let styleWriteCount = 0;
	let dispatchCount = 0;
	const idempOverrides = [];
	let idempLoaded = null;
	const sbIdemp = {
		window: {
			__ModuleLoader__: { load: (e) => { idempLoaded = e; } },
			addEventListener: () => {},
			removeEventListener: () => {},
			dispatchEvent: () => { dispatchCount += 1; }
		},
		document: {
			visibilityState: 'visible',
			documentElement: { setAttribute: () => {}, removeAttribute: () => {}, getAttribute: () => null },
			head: { appendChild: () => {} },
			body: { appendChild: () => {} },
			createElement: () => {
				let _txt = '';
				return {
					className: '', dataset: {}, style: { setProperty: () => {} },
					setAttribute: () => {}, appendChild: () => {}, remove: () => {},
					get textContent() { return _txt; },
					set textContent(v) { styleWriteCount += 1; _txt = v; }
				};
			},
			querySelector: () => null,
			querySelectorAll: () => [],
			addEventListener: () => {}, removeEventListener: () => {}
		},
		MutationObserver: class { observe() {} disconnect() {} },
		localStorage: { getItem: () => null, setItem: () => {} },
		fetch: async () => ({ ok: false, status: 500, headers: { get: () => '' }, json: async () => ({}) }),
		setInterval: () => 1, clearInterval: () => {},
		setTimeout: () => 1, clearTimeout: () => {},
		CustomEvent: class {}
	};
	vm.runInNewContext(clientCode, sbIdemp);
	const idempExp = idempLoaded.factory(() => reactMock);
	const idempCtx = {
		theme: { overrideTokens: (k) => { idempOverrides.push(k); return () => {}; } },
		locale: { register: () => () => {}, bind: () => (k) => k },
		slots: { inject: (_s, fn) => fn(), register: () => () => {} },
		inject: (_d, cb) => cb(idempCtx),
		effect: (fn) => fn()
	};
	idempExp.apply(idempCtx);
	idempExp.syncThemeAndFeatures({ themeId: 'autumn-grove', appearance: 'dark', ambientFx: true });
	const ovAfterSwitch = idempOverrides.length;
	const swAfterSwitch = styleWriteCount;
	const dpAfterSwitch = dispatchCount;
	for (let rep = 0; rep < 10; rep++) {
		idempExp.syncThemeAndFeatures({ themeId: 'autumn-grove', appearance: 'dark', ambientFx: true });
	}
	assert.equal(idempOverrides.length, ovAfterSwitch, '相同配置重复轮询不得重复调用 overrideTokens');
	assert.equal(styleWriteCount, swAfterSwitch, '相同配置重复轮询不得重写全局 <style>');
	assert.equal(dispatchCount, dpAfterSwitch, '相同配置重复轮询不得重复派发 dtk-theme-changed');
	// 仅切极性（同主题）不应重写全局 <style> 或重新 overrideTokens
	idempExp.syncThemeAndFeatures({ themeId: 'autumn-grove', appearance: 'light', ambientFx: true });
	assert.equal(idempOverrides.length, ovAfterSwitch, '同主题切换明暗极性不得重注册 overrideTokens');
	assert.equal(styleWriteCount, swAfterSwitch, '同主题切换明暗极性不得重写已包含双极性的全局 <style>');
	assert.equal(dispatchCount, dpAfterSwitch + 1, '切换明暗极性应精确派发 1 次 dtk-theme-changed');

	// 架构优化回归：切至非 music-rhythm 主题时必须彻底卸载原型钩子回归原生快路径，切回时自动恢复
	{
		class FakeElArch { setAttribute(k, v) { this._a = [k, v]; } }
		const origSetA = FakeElArch.prototype.setAttribute;
		const origCtn = (d) => ({ nodeType: 3, nodeValue: d });
		let archLoaded = null;
		let obsCalls = [];
		const sbArch = {
			window: { __ModuleLoader__: { load: (e) => { archLoaded = e; } }, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => {} },
			document: {
				visibilityState: 'visible',
				documentElement: { setAttribute: () => {}, removeAttribute: () => {}, getAttribute: () => null },
				head: { appendChild: () => {} },
				body: { appendChild: () => {} },
				createElement: () => ({ className: '', dataset: {}, style: { setProperty: () => {} }, setAttribute: () => {}, appendChild: () => {}, remove: () => {} }),
				createTextNode: origCtn,
				querySelector: () => null,
				querySelectorAll: () => [],
				addEventListener: () => {}, removeEventListener: () => {}
			},
			Element: FakeElArch,
			MutationObserver: class { observe(_t, opts) { obsCalls.push(opts); } disconnect() {} },
			localStorage: { getItem: () => null, setItem: () => {} },
			fetch: async () => ({ ok: false, status: 500, headers: { get: () => '' }, json: async () => ({}) }),
			setInterval: () => 1, clearInterval: () => {},
			setTimeout: () => 1, clearTimeout: () => {},
			CustomEvent: class {}
		};
		vm.runInNewContext(clientCode, sbArch);
		const archExp = archLoaded.factory(() => reactMock);
		const archDisposers = [];
		const archCtx = {
			theme: { overrideTokens: () => () => {} },
			locale: { register: () => () => {}, bind: () => (k) => k },
			slots: { inject: (_s, fn) => fn(), register: () => () => {} },
			inject: (_d, cb) => cb(archCtx),
			effect: (fn) => { const d = fn(); if (typeof d === 'function') archDisposers.push(d); }
		};
		archExp.apply(archCtx);
		assert.equal(sbArch.document.createTextNode, origCtn, 'crimson-vinyl 激活时也不得劫持 createTextNode');
		assert.equal(FakeElArch.prototype.setAttribute, origSetA, 'crimson-vinyl 激活时也不得劫持 Element.prototype.setAttribute');
		assert.ok(!obsCalls[obsCalls.length - 1].characterData, '不再改写原生文案，MutationObserver 不启用 characterData');
		archExp.syncThemeAndFeatures({ themeId: 'snow-sled' });
		assert.equal(sbArch.document.createTextNode, origCtn, '切换至 snow-sled 后 createTextNode 保持原生');
		assert.equal(FakeElArch.prototype.setAttribute, origSetA, '切换至 snow-sled 后 Element.prototype.setAttribute 保持原生');
		assert.ok(!obsCalls[obsCalls.length - 1].characterData, '非 crimson-vinyl 主题下 MutationObserver 不启用 characterData');
		archExp.syncThemeAndFeatures({ themeId: 'crimson-vinyl' });
		assert.equal(sbArch.document.createTextNode, origCtn, '切回 crimson-vinyl 后也不得劫持 createTextNode');
		assert.ok(!obsCalls[obsCalls.length - 1].characterData, '切回 crimson-vinyl 后也不启用 characterData 监听');
		for (const d of archDisposers) d();
		assert.equal(sbArch.document.createTextNode, origCtn, '卸载后 createTextNode 仍为原生');
	}

	// 隐形 BUG 回归：1) music-rhythm 不得误改 AI 回复 Markdown/代码块内的 "模型"；2) 后台切回前台必须补刷挂起扫描
	{
		let bugLoaded = null;
		let obsCb = null;
		let rafQueue = [];
		const visListeners = [];
		const mdText = { nodeType: 3, nodeValue: '模型', parentElement: { tagName: 'STRONG', closest: (sel) => sel.includes('data-markdown-root') ? {} : null } };
		const mdNode = {
			nodeType: 1, tagName: 'DIV', textContent: '模型',
			closest: (sel) => sel.includes('data-markdown-root') ? {} : null,
			childNodes: [mdText]
		};
		const uiText = { nodeType: 3, nodeValue: '模型', parentElement: { tagName: 'SPAN', closest: () => null } };
		const uiNode = {
			nodeType: 1, tagName: 'BUTTON', textContent: '模型',
			closest: () => null,
			childNodes: [uiText]
		};
		const sbBug = {
			window: { __ModuleLoader__: { load: (e) => { bugLoaded = e; } }, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => {} },
			document: {
				visibilityState: 'hidden',
				documentElement: { setAttribute: () => {}, removeAttribute: () => {}, getAttribute: () => null },
				head: { appendChild: () => {} },
				body: { appendChild: () => {}, firstChild: null },
				createElement: () => ({ className: '', dataset: {}, style: { setProperty: () => {} }, setAttribute: () => {}, appendChild: () => {}, remove: () => {}, getContext: () => ({ clearRect: () => {}, save: () => {}, restore: () => {}, setTransform: () => {} }) }),
				createTextNode: (d) => ({ nodeType: 3, nodeValue: d }),
				querySelector: () => null,
				querySelectorAll: () => [],
				addEventListener: (ev, fn) => { if (ev === 'visibilitychange') visListeners.push(fn); },
				removeEventListener: () => {}
			},
			Element: class { setAttribute() {} },
			MutationObserver: class { constructor(cb) { obsCb = cb; } observe() {} disconnect() {} },
			requestAnimationFrame: (fn) => { rafQueue.push(fn); return rafQueue.length; },
			cancelAnimationFrame: () => {},
			localStorage: { getItem: () => null, setItem: () => {} },
			fetch: async () => ({ ok: false, status: 500, headers: { get: () => '' }, json: async () => ({}) }),
			setInterval: () => 1, clearInterval: () => {},
			setTimeout: () => 1, clearTimeout: () => {},
			CustomEvent: class {}
		};
		vm.runInNewContext(clientCode, sbBug);
		const bugExp = bugLoaded.factory(() => reactMock);
		const bugDisposers = [];
		const bugCtx = {
			theme: { overrideTokens: () => () => {} },
			locale: { register: () => () => {}, bind: () => (k) => k },
			slots: { inject: (_s, fn) => fn(), register: () => () => {} },
			inject: (_d, cb) => cb(bugCtx),
			effect: (fn) => { const d = fn(); if (typeof d === 'function') bugDisposers.push(d); }
		};
		bugExp.apply(bugCtx);
		assert.ok(typeof obsCb === 'function', 'MutationObserver 回调应已注册');
		// 后台标签页期间发生 DOM 变更：不得改写 Markdown 内 "模型"，且应将待刷新任务挂起而非丢弃
		obsCb([
			{ type: 'childList', target: mdNode, addedNodes: [mdNode] },
			{ type: 'childList', target: uiNode, addedNodes: [uiNode] }
		]);
		assert.equal(mdText.nodeValue, '模型', 'crimson-vinyl 不得误改 AI 回复 Markdown 内的 "模型"');
		assert.equal(uiText.nodeValue, '模型', '普通 UI 按钮内的 "模型" 保持原生默认文案');
		assert.equal(rafQueue.length, 0, '后台不可见状态不应立即调度 rAF 扫描');
		// 切回前台触发 visibilitychange：应自动补刷挂起的 rAF 扫描
		sbBug.document.visibilityState = 'visible';
		for (const fn of visListeners) fn();
		assert.ok(rafQueue.length >= 1, '切回前台后必须自动补刷后台期间挂起的 DOM 扫描');
		for (const d of bugDisposers) d();
	}

	// 节能与视觉细节回归（后台休眠、切主题防闪锁、低配去毛玻璃、输入框聚焦联动）
	{
		const rootAttrs = new Map();
		const docListeners = { visibilitychange: [], focusin: [], focusout: [] };
		const rafCbs = [];
		let alignLoaded = null;
		let styleEl = null;
		const sbAlign = {
			window: { __ModuleLoader__: { load: (e) => { alignLoaded = e; } }, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => {}, innerWidth: 1280, innerHeight: 800 },
			document: {
				visibilityState: 'hidden',
				documentElement: {
					attributes: [],
					setAttribute: (k, v) => rootAttrs.set(k, v),
					removeAttribute: (k) => rootAttrs.delete(k),
					getAttribute: (k) => rootAttrs.get(k) || null
				},
				head: { appendChild: (el) => { styleEl = el; } },
				body: { attributes: [], appendChild: () => {}, firstChild: null },
				createElement: () => ({ className: '', dataset: {}, textContent: '', style: { setProperty: () => {} }, setAttribute: () => {}, appendChild: () => {}, remove: () => {}, getContext: () => ({ clearRect: () => {}, save: () => {}, restore: () => {}, setTransform: () => {} }) }),
				createTextNode: (d) => ({ nodeType: 3, nodeValue: d }),
				querySelector: () => null,
				querySelectorAll: () => [],
				addEventListener: (ev, fn) => { if (docListeners[ev]) docListeners[ev].push(fn); },
				removeEventListener: () => {}
			},
			Element: class { setAttribute() {} },
			MutationObserver: class { observe() {} disconnect() {} },
			requestAnimationFrame: (fn) => { rafCbs.push(fn); return rafCbs.length; },
			cancelAnimationFrame: () => {},
			localStorage: { getItem: () => null, setItem: () => {} },
			fetch: async () => ({ ok: false, status: 500, headers: { get: () => '' }, json: async () => ({}) }),
			setInterval: () => 1, clearInterval: () => {},
			setTimeout: () => 1, clearTimeout: () => {},
			CustomEvent: class {}
		};
		vm.runInNewContext(clientCode, sbAlign);
		const alignExp = alignLoaded.factory(() => reactMock);
		const alignDisposers = [];
		const alignCtx = {
			theme: { overrideTokens: () => () => {} },
			locale: { register: () => () => {}, bind: () => (k) => k },
			slots: { inject: (_s, fn) => fn(), register: () => () => {} },
			inject: (_d, cb) => cb(alignCtx),
			effect: (fn) => { const d = fn(); if (typeof d === 'function') alignDisposers.push(d); }
		};
		alignExp.apply(alignCtx);
		assert.equal(rootAttrs.get('data-dtk-window-hidden'), '1', '初始后台不可见时应挂载 data-dtk-window-hidden="1" 冻结 CSS 动画');
		assert.equal(rootAttrs.has('data-dtk-holiday-yield'), false, '已移除 Antigravity 专属的官方节日特效避让');
		assert.equal(rootAttrs.has('data-dtk-official-holiday'), false, '已移除 Antigravity 专属的官方节日状态标记');
		// 切换主题时应挂起 data-dtk-switching="1" 并在 2 帧后释放
		alignExp.syncThemeAndFeatures({ themeId: 'snow-sled' });
		assert.equal(rootAttrs.get('data-dtk-switching'), '1', '切换主题瞬间必须挂载 data-dtk-switching="1" 防止跨组件过渡闪白');
		while (rafCbs.length > 0) { const fn = rafCbs.shift(); fn(); }
		assert.equal(rootAttrs.has('data-dtk-switching'), false, '切换主题 2 帧后应自动移除 data-dtk-switching');
		// 切回前台应移除 data-dtk-window-hidden
		sbAlign.document.visibilityState = 'visible';
		for (const fn of docListeners.visibilitychange) fn();
		assert.equal(rootAttrs.has('data-dtk-window-hidden'), false, '切回前台后应移除 data-dtk-window-hidden 恢复 CSS 动画');
		// 输入框聚焦/失焦联动 data-dtk-composer-focused
		for (const fn of docListeners.focusin) fn({ target: { closest: (sel) => sel.includes('data-composer-card') ? {} : null } });
		assert.equal(rootAttrs.get('data-dtk-composer-focused'), '1', '聚焦输入框时应标记 data-dtk-composer-focused="1"');
		for (const fn of docListeners.focusout) fn({ relatedTarget: null });
		assert.equal(rootAttrs.has('data-dtk-composer-focused'), false, '离开输入框时应移除 data-dtk-composer-focused');
		// CSS 必须包含 5 项规则
		assert.ok(styleEl && styleEl.textContent.includes('data-dtk-window-hidden="1"'), '样式必须包含后台动画休眠规则');
		assert.ok(styleEl.textContent.includes('data-dtk-switching="1"'), '样式必须包含切主题过渡锁规则');
		assert.ok(styleEl.textContent.includes('backdrop-filter: none !important'), '低配模式样式必须关闭 backdrop-filter');
		assert.ok(styleEl.textContent.includes('data-dtk-composer-focused="1"'), '样式必须包含输入框聚焦胶囊联动高亮');
		assert.ok(!styleEl.textContent.includes('data-dtk-official-holiday'), '样式不应再包含 Antigravity 专属节日避让规则');
		for (const d of alignDisposers) d();
	}

	// 客户端所有静态 t('...') 翻译键全覆盖校验，防止配置页出现裸键名
	{
		const clientDir = join(root, 'src', 'client');
		for (const f of readdirSync(clientDir)) {
			if (!f.endsWith('.js') || f === 'locale.js') continue;
			const code = readFileSync(join(clientDir, f), 'utf8');
			for (const m of code.matchAll(/\bt\(\s*'([A-Za-z0-9_-]+)'/g)) {
				const k = m[1];
				if (k.endsWith('_')) continue;
				assert.ok(Object.prototype.hasOwnProperty.call(zhDict, k), `${f} 使用的国际化键 ${k} 在 LOCALE_ZH 中缺失`);
				assert.ok(Object.prototype.hasOwnProperty.call(enDict, k), `${f} 使用的国际化键 ${k} 在 LOCALE_EN 中缺失`);
			}
			for (const m of code.matchAll(/renderToggleRow\(\s*'([A-Za-z0-9_-]+)'\s*,\s*'([A-Za-z0-9_-]+)'/g)) {
				for (const k of [m[1], m[2]]) {
					assert.ok(Object.prototype.hasOwnProperty.call(zhDict, k), `${f} 开关国际化键 ${k} 在 LOCALE_ZH 中缺失`);
					assert.ok(Object.prototype.hasOwnProperty.call(enDict, k), `${f} 开关国际化键 ${k} 在 LOCALE_EN 中缺失`);
				}
			}
		}
	}

	// 中英文双语键完整对齐
	for (const key of Object.keys(zhDict)) {
		assert.ok(typeof enDict[key] === 'string' && enDict[key].length > 0, `LOCALE_EN 缺少键: ${key}`);
		assert.ok(!/[\u4e00-\u9fa5]/.test(enDict[key]), `LOCALE_EN.${key} 不得包含中文字符`);
	}
}

	// =========================================================================
	// 审查回归校验：P0-1 / P0-2 / P0-3 / P0-4 / P0-5 / P0-6 / P1-5 / P1-7
	// =========================================================================
	{
		// P0-1: 无缓存冷启动（data === null -> enabled === false -> enabled === true）Hook 调用序列必须完全一致
		const rdSrc = readFileSync(join(root, 'src', 'client', 'rhythm-dashboard.js'), 'utf8');
		const firstEarlyRetIdx = rdSrc.indexOf('if (err && !data) return');
		const lateRefIdx = rdSrc.indexOf('refreshTimersRef = react.useRef');
		assert.ok(firstEarlyRetIdx > 0 && lateRefIdx > 0 && lateRefIdx < firstEarlyRetIdx, 'P0-1: refreshTimersRef 必须在任何条件 return 之前调用');

		// P0-2: plugin-config-card 必须检查 !r.ok、存在回滚与 reqSeqRef/dirtyEpochRef 防并发覆盖
		const pccSrc = readFileSync(join(root, 'src', 'client', 'plugin-config-card.js'), 'utf8');
		assert.ok(pccSrc.includes('reqSeqRef') && pccSrc.includes('dirtyEpochRef') && pccSrc.includes('prevConfirmed'), 'P0-2: plugin-config-card 必须具备快照回滚与请求序号保护');
		assert.ok(pccSrc.includes("t('cfgSaveFailed')"), 'P0-2: plugin-config-card 保存失败必须提示 cfgSaveFailed');

		// P0-3: willow-rain 必须与导演机移动状态词汇一致，不得写入私有状态 walk
		const wrSrc = readFileSync(join(root, 'themes', 'willow-rain', 'extras.js'), 'utf8');
		assert.ok(!wrSrc.includes("c.state = 'walk'"), 'P0-3: willow-rain 不得向导演机写入未识别的 walk 状态');
		assert.ok(wrSrc.includes("s === 'enter' || s === 'run' || s === 'chase' || s === 'exit'"), 'P0-3: willow-rain 必须使用导演机移动状态集合');
		assert.ok(wrSrc.includes('delete window.__ATK_WILLOW_WEATHER__'), 'P0-5: willow-rain 卸载必须清理全局钩子');

		// P0-4: dom-enhancer 不得存在无限逐帧 _retryRaf，且 ResizeObserver 必须 unobserve 旧卡片
		const deSrc = readFileSync(join(root, 'src', 'client', 'dom-enhancer.js'), 'utf8');
		assert.ok(!deSrc.includes('_retryRaf'), 'P0-4: dom-enhancer 不得保留无限逐帧 _retryRaf 重试');
		assert.ok(deSrc.includes('dtkDecorResizeObs.unobserve('), 'P0-4: dom-enhancer 必须 unobserve 已脱离或失效的 composer 卡片');

		// P0-5: ambient reduced-motion 监听必须在 dispose 时移除，violet/crimson 卸载清理全局钩子
		const ambSrc = readFileSync(join(root, 'src', 'client', 'ambient.js'), 'utf8');
		assert.ok(ambSrc.includes("removeEventListener('change', onReducedMotion)"), 'P0-5: ambient dispose 必须解绑 prefers-reduced-motion 监听');
		const vbSrc = readFileSync(join(root, 'themes', 'violet-bloom', 'extras.js'), 'utf8');
		assert.ok(vbSrc.includes('delete window.__ATK_VIOLET_WEATHER__'), 'P0-5: violet-bloom 卸载必须清理全局钩子');
		const cvSrc = readFileSync(join(root, 'themes', 'crimson-vinyl', 'extras.js'), 'utf8');
		assert.ok(cvSrc.includes('delete window.__ATK_CRIMSON_STATUS__'), 'P0-5: crimson-vinyl 卸载必须清理全局钩子');

		// P0-6: telemetry-pill 点击刷新走统一 pullRef 且带 reqSeq + sessionId 校验
		const tpSrc = readFileSync(join(root, 'src', 'client', 'telemetry-pill.js'), 'utf8');
		assert.ok(tpSrc.includes('liveReqSeqRef') && tpSrc.includes('json.session.id !== reqSid'), 'P0-6: telemetry-pill 必须校验请求序号与 sessionId 防止跨会话串扰');

		// P1-5: autumn-grove seedBedLeaves 必须受 MAX_BED_LEAVES 上限约束
		const agSrc = readFileSync(join(root, 'themes', 'autumn-grove', 'extras.js'), 'utf8');
		assert.ok(agSrc.includes('leafSys.bedLeaves.length + 2 <= MAX_BED_LEAVES'), 'P1-5: autumn-grove seedBedLeaves 必须受 MAX_BED_LEAVES 上限约束');

		// P1-7: theme-engine 不再对输入框聚焦胶囊联动使用高开销 :has([data-composer-card]:focus-within)
		const teSrc = readFileSync(join(root, 'src', 'client', 'theme-engine.js'), 'utf8');
		assert.ok(!teSrc.includes(':has([data-composer-card]:focus-within)'), 'P1-7: theme-engine 应使用 data-dtk-composer-focused 替代 :has(focus-within)');
	}

// =========================================================================
// 二轮只读复审回归断言（多锚点 dt=0、共享 stats epoch、真实 HTTP 413、冷启动有状态 Hooks 等）
// =========================================================================
{
	// 1. 静态与架构不变量
	const agSrc2 = readFileSync(join(root, 'themes', 'autumn-grove', 'extras.js'), 'utf8');
	const ssSrc2 = readFileSync(join(root, 'themes', 'snow-sled', 'extras.js'), 'utf8');
	const wrSrc2 = readFileSync(join(root, 'themes', 'willow-rain', 'extras.js'), 'utf8');
	const vbSrc2 = readFileSync(join(root, 'themes', 'violet-bloom', 'extras.js'), 'utf8');
	const cvSrc2 = readFileSync(join(root, 'themes', 'crimson-vinyl', 'extras.js'), 'utf8');
	const idxSrc2 = readFileSync(join(root, 'src', 'index.js'), 'utf8');
	assert.ok(!agSrc2.includes('Math.max(0.004, dtSec)') && agSrc2.includes('if (!dtSec || dtSec <= 0)'), 'R2 P1-1: autumn-grove 禁止正下限 dt 且次锚点 dt<=0 须跳过物理步进');
	assert.ok(!ssSrc2.includes('Math.max(0.005, dtSec)') && ssSrc2.includes('if (!dtSec || dtSec <= 0)') && ssSrc2.includes('_baseSpeed'), 'R2 P1-1: snow-sled 禁止正下限 dt 并在天气转晴后恢复 _baseSpeed');
	assert.ok(wrSrc2.includes('if (!dt || dt <= 0)') && !wrSrc2.includes('pond.waveH') && wrSrc2.includes('pond.h = null'), 'R2 P1-1/P2-5: willow-rain 须守卫 dt<=0 并清理 pond.h/pond.v');
	assert.ok(wrSrc2.includes("state === 'sniff'") && wrSrc2.includes("state === 'look'") && wrSrc2.includes("state === 'dig'") && wrSrc2.includes("state === 'hop'"), 'R2 P1-4: willow-rain 必须映射群戏动作 sniff/look/dig/hop');
	assert.ok(vbSrc2.includes('if (dt <= 0)') && vbSrc2.includes('meadow.grass.length = 0') && vbSrc2.includes('meadow.bee = null'), 'R2 P1-1/P2-5: violet-bloom 须守卫 dt<=0 并在 dispose 完整清理舞台对象');
	assert.ok(cvSrc2.includes('if (dt > 0)'), 'R2 P1-1: crimson-vinyl 次锚点 dt=0 不得推进共享状态机');
	assert.ok(clientCode.includes('bumpSharedStatsGen') && clientCode.includes('sharedStatsGen'), 'R2 P1-2: 共享 stats 拉取必须具备单调 epoch 防迟到 GET 覆盖配置');
	assert.ok(clientCode.includes('pluginNavigation') && clientCode.includes('openBundle'), 'R2 P1-6: openPluginSettingsPage 须优先使用 DSH pluginNavigation.openBundle');
	assert.ok(clientCode.includes('.dtk-vinyl-spin'), 'R2 P2-7: theme-engine 必须定义 .dtk-vinyl-spin 样式');
	assert.ok(idxSrc2.includes("session/disposed") && idxSrc2.includes("createHash('sha1')") && idxSrc2.includes('internal server error'), 'R2 P1-5/P2-8: 服务端须订阅 session/disposed、使用 SHA-1 ETag 并脱敏 500 响应');

	// 2. 有状态冷启动 Hooks 回归测试：无本地缓存 -> 首帧 loading -> setData(payload) 重渲染，Hook 数量与顺序必须严格恒定
	{
		let stateSlots = [];
		let hookIdx = 0;
		let expectedHookCount = -1;
		let capturedSetData = null;
		let renderPass = 0;
		const statefulReact = {
			createElement: (type, props, ...children) => ({ type, props: props || {}, children }),
			memo: (c) => c,
			useState: (init) => {
				const idx = hookIdx++;
				if (renderPass === 0) stateSlots[idx] = typeof init === 'function' ? init() : init;
				const setter = (val) => {
					stateSlots[idx] = typeof val === 'function' ? val(stateSlots[idx]) : val;
				};
				if (idx === 0) capturedSetData = setter;
				return [stateSlots[idx], setter];
			},
			useRef: (init) => {
				const idx = hookIdx++;
				if (renderPass === 0) stateSlots[idx] = { current: init };
				return stateSlots[idx];
			},
			useMemo: (fn) => {
				const idx = hookIdx++;
				stateSlots[idx] = fn();
				return stateSlots[idx];
			},
			useCallback: (fn) => {
				const idx = hookIdx++;
				stateSlots[idx] = fn;
				return fn;
			},
			useEffect: () => { hookIdx++; },
			useLayoutEffect: () => { hookIdx++; }
		};
		let coldLoaded = null;
		const sbCold = {
			window: { __ModuleLoader__: { load: (e) => { coldLoaded = e; } }, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => {} },
			document: {
				visibilityState: 'visible',
				documentElement: { setAttribute: () => {}, removeAttribute: () => {}, getAttribute: () => null },
				head: { appendChild: () => {} },
				body: { appendChild: () => {} },
				createElement: () => ({ className: '', dataset: {}, style: { setProperty: () => {} }, setAttribute: () => {}, appendChild: () => {}, remove: () => {} }),
				querySelector: () => null,
				querySelectorAll: () => [],
				addEventListener: () => {}, removeEventListener: () => {}
			},
			MutationObserver: class { observe() {} disconnect() {} },
			localStorage: { getItem: () => null, setItem: () => {} },
			fetch: async () => ({ ok: true, status: 200, headers: { get: () => '' }, json: async () => res1.json }),
			CustomEvent: class { constructor(t) { this.type = t; } },
			setTimeout, clearTimeout, setInterval, clearInterval, console, Date, Math, JSON, Object, Array, Number, String, Boolean, RegExp, Error, Promise, Map, Set, URLSearchParams, parseFloat, parseInt, isNaN, isFinite
		};
		vm.runInNewContext(clientCode, sbCold);
		const coldExp = coldLoaded.factory(() => statefulReact);
		let coldMainComp = null;
		const coldCtx = {
			theme: { overrideTokens: () => () => {} },
			locale: { register: () => () => {}, bind: () => (k) => zhDict[k] || k },
			slots: { inject: (_s, fn) => fn(), register: (meta, comp) => { if (meta && meta.name === 'main') coldMainComp = comp; return () => {}; } },
			inject: (_d, cb) => cb(coldCtx),
			effect: (fn) => fn()
		};
		coldExp.apply(coldCtx);
		assert.ok(typeof coldMainComp === 'function', 'R2 P0-1: 冷启动测试应获取到 main 看板组件');
		// Pass 0: localStorage 为空，data === null -> 返回 loading
		hookIdx = 0; renderPass = 0;
		const tree0 = JSON.stringify(coldMainComp({ t: (k) => zhDict[k] || k }));
		expectedHookCount = hookIdx;
		assert.ok(!tree0.includes('renderError') && expectedHookCount > 0, 'R2 P0-1: 冷启动首帧不应触发渲染异常');
		// Pass 1: 模拟 fetch 成功后 setData(res1.json) 重渲染
		assert.ok(typeof capturedSetData === 'function', 'R2 P0-1: 应捕获到 data state setter');
		capturedSetData(res1.json);
		hookIdx = 0; renderPass = 1;
		const tree1 = JSON.stringify(coldMainComp({ t: (k) => zhDict[k] || k }));
		assert.equal(hookIdx, expectedHookCount, `R2 P0-1: 冷启动加载完成后 Hook 数量必须严格恒定 (${expectedHookCount} === ${hookIdx})`);
		assert.ok(tree1.includes('DeepSeek-V4.1-Flash'), 'R2 P0-1: 冷启动加载完成后应正常渲染完整看板数据');
		// Pass 2: statsEnabled 关闭 (enabled: false) -> Hook 数量必须恒定
		capturedSetData({ enabled: false, version: res1.json.version, config: { ...res1.json.config, statsEnabled: false }, generatedAt: Date.now() });
		hookIdx = 0; renderPass = 2;
		const tree2 = JSON.stringify(coldMainComp({ t: (k) => zhDict[k] || k }));
		assert.equal(hookIdx, expectedHookCount, `R3: statsEnabled=false 切换时 Hook 数量必须严格恒定 (${expectedHookCount} === ${hookIdx})`);
		assert.ok(!tree2.includes('renderError'), 'R3: statsEnabled=false 渲染不应报错');
		// Pass 3: 从已关闭重新切回启用 (enabled: true) -> Hook 数量必须恒定且恢复看板
		capturedSetData(res1.json);
		hookIdx = 0; renderPass = 3;
		const tree3 = JSON.stringify(coldMainComp({ t: (k) => zhDict[k] || k }));
		assert.equal(hookIdx, expectedHookCount, `R3: enabled=false->true 重新启用时 Hook 数量必须严格恒定 (${expectedHookCount} === ${hookIdx})`);
		assert.ok(tree3.includes('DeepSeek-V4.1-Flash'), 'R3: enabled=false->true 重新启用后应正常渲染完整看板数据');
	}

	// 3. 真实 Node HTTP 413 回归测试（Content-Length 与 chunked 超限均返回 413 + connection: close）
	{
		const httpMod = await import('node:http');
		let cfgHandler = routes.get('/theme-kit/config');
		const httpDisposers = [];
		if (typeof cfgHandler !== 'function') {
			const freshCtx = {
				webServer: {
					register: (route) => {
						if (route && route.path === '/theme-kit/config') cfgHandler = route.handler;
						return () => {};
					}
				},
				inject: (_deps, cb) => cb(freshCtx),
				effect: (fn) => { const d = fn(); if (typeof d === 'function') httpDisposers.push(d); },
				on: () => () => {}
			};
			hostMod.apply(freshCtx);
		}
		assert.ok(typeof cfgHandler === 'function', 'R2 P2-10: 应注册 /theme-kit/config 路由');
		const srv = httpMod.createServer((req, res) => { cfgHandler(req, res); });
		await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
		const port = srv.address().port;
		try {
			// Case A: Content-Length > 64KB（严禁 req.on('error') 伪造 413，必须真正收到 413 响应头与 JSON 体）
			const bigBody = JSON.stringify({ themeId: 'crimson-vinyl', pad: 'x'.repeat(70 * 1024) });
			const resA = await new Promise((resolve, reject) => {
				let gotRes = false;
				const req = httpMod.request({
					hostname: '127.0.0.1', port, path: '/theme-kit/config', method: 'POST',
					headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(bigBody) }
				}, (res) => {
					gotRes = true;
					let out = '';
					res.on('data', (c) => { out += c; });
					res.on('end', () => resolve({ status: res.statusCode, conn: res.headers.connection, body: out }));
				});
				req.on('error', (err) => {
					if (!gotRes && err && err.code !== 'EPIPE' && err.code !== 'ECONNRESET') reject(err);
				});
				req.end(bigBody);
			});
			assert.equal(resA.status, 413, 'R3 P1-8: 真实 HTTP Content-Length 超限必须真正返回 413');
			assert.equal(String(resA.conn || '').toLowerCase(), 'close', 'R3 P1-8: 413 响应必须带 connection: close');
			assert.ok(JSON.parse(resA.body).error.includes('too large'), 'R3 P1-8: 413 响应体须为合法 JSON 错误');

			// Case B: Transfer-Encoding: chunked > 64KB
			const resB = await new Promise((resolve, reject) => {
				let gotRes = false;
				const req = httpMod.request({
					hostname: '127.0.0.1', port, path: '/theme-kit/config', method: 'POST',
					headers: { 'content-type': 'application/json', 'transfer-encoding': 'chunked' }
				}, (res) => {
					gotRes = true;
					let out = '';
					res.on('data', (c) => { out += c; });
					res.on('end', () => resolve({ status: res.statusCode, conn: res.headers.connection, body: out }));
				});
				req.on('error', (err) => {
					if (!gotRes && err && err.code !== 'EPIPE' && err.code !== 'ECONNRESET') reject(err);
				});
				const chunk = 'a'.repeat(16 * 1024);
				req.write('{"pad":"');
				for (let k = 0; k < 5; k++) req.write(chunk);
				req.end('"}');
			});
			assert.equal(resB.status, 413, 'R3 P1-8: 真实 HTTP chunked 超限必须真正返回 413');
			assert.equal(String(resB.conn || '').toLowerCase(), 'close', 'R3 P1-8: chunked 413 响应必须带 connection: close');
			assert.ok(JSON.parse(resB.body).error.includes('too large'), 'R3 P1-8: chunked 413 响应体须为合法 JSON 错误');
		} finally {
			await new Promise((resolve) => srv.close(resolve));
			for (const d of httpDisposers) { try { d(); } catch {} }
		}
	}

	// 4. 三轮回归断言：静态不变量 + computeSnapshot 并发失效防脏缓存 + session/disposed 行为测试
	{
		const ssSrc3 = readFileSync(join(root, 'themes', 'snow-sled', 'extras.js'), 'utf8');
		const ambSrc3 = readFileSync(join(root, 'src', 'client', 'ambient.js'), 'utf8');
		const idxSrc3 = readFileSync(join(root, 'src', 'index.js'), 'utf8');
		assert.ok(!ssSrc3.includes('snowSys.baseDepth') && ssSrc3.includes('if (!snowSys.depth) ensureSnowField(w)') && ssSrc3.includes('_weatherSlowed'), 'R3 P0-1/P2-1: snow-sled 须检查 snowSys.depth 并按天气切换恢复 _baseSpeed');
		assert.ok(ambSrc3.includes('if (!api || !api.IS_TOP_WINDOW || !document.body) return null;'), 'R3 P1-7: ambient mount 早退必须返回 null 以防全局钩子泄漏');
		assert.ok(idxSrc3.includes('invalidationSeq') && idxSrc3.includes('configWriteChain') && !idxSrc3.includes('buildConfigEtagSuffix'), 'R3 P1-5/P2-11: 服务端须具备 invalidationSeq、配置写串行化并清理死代码 buildConfigEtagSuffix');

		// 并发 computeSnapshot 期间触发失效 + session/disposed 清理 liveStreamMap
		const concRoutes = new Map();
		const concListeners = new Map();
		const concDisposers = [];
		let listCalls = 0;
		let releaseFirstList = null;
		const concCtx = {
			webServer: {
				register: (r) => {
					if (r && r.path) concRoutes.set(r.path, r.handler);
					return () => {};
				}
			},
			sessions: { list: () => [] },
			sessionPersistence: {
				list: async () => {
					listCalls += 1;
					if (listCalls === 1) {
						await new Promise((r) => { releaseFirstList = r; });
						return [{ header: { id: 'sess-conc-1', createdAt: Date.now() - 5000 }, revision: 'r1' }];
					}
					return [
						{ header: { id: 'sess-conc-1', createdAt: Date.now() - 5000 }, revision: 'r1' },
						{ header: { id: 'sess-conc-2', createdAt: Date.now() - 1000 }, revision: 'r2' }
					];
				},
				readEvents: async () => []
			},
			on: (evName, fn) => {
				if (!concListeners.has(evName)) concListeners.set(evName, []);
				concListeners.get(evName).push(fn);
				return () => {};
			},
			inject: (_deps, cb) => cb(concCtx),
			effect: (fn) => { const d = fn(); if (typeof d === 'function') concDisposers.push(d); }
		};
		hostMod.apply(concCtx);
		const callConc = async (path, headers = {}) => {
			const h = concRoutes.get(path);
			assert.ok(typeof h === 'function', `R3: 应注册路由 ${path}`);
			let status = 200;
			let body = '';
			const res = {
				headersSent: false,
				writableEnded: false,
				writeHead(code) { status = code; this.headersSent = true; },
				end(chunk) { if (chunk) body += String(chunk); this.writableEnded = true; }
			};
			await h({ method: 'GET', url: path, headers: { host: '127.0.0.1:3000', ...headers } }, res);
			return { status, json: body ? JSON.parse(body) : null };
		};
		try {
			// 发起第 1 次 /theme-kit/stats 并卡在 list()
			const p1 = callConc('/theme-kit/stats');
			await new Promise((r) => setTimeout(r, 20));
			assert.equal(listCalls, 1, 'R3 P1-5: 首次 stats 应进入 list()');
			// 在 inflight 期间通过 session/event 触发失效
			for (const fn of (concListeners.get('session/event') || [])) {
				fn({ id: 'sess-conc-2' }, { type: 'turn/end', time: Date.now() });
			}
			// 放行第 1 次 list()
			releaseFirstList();
			const r1 = await p1;
			assert.equal(r1.json.meta.scannedSessions, 1, 'R3 P1-5: 首次响应应返回 1 个会话');
			// 第 2 次请求不得命中第 1 次的脏缓存，必须重新扫描得到 2 个会话
			const r2 = await callConc('/theme-kit/stats');
			assert.equal(listCalls, 2, 'R3 P1-5: 并发失效后不得写入并复用脏缓存，必须触发重扫');
			assert.equal(r2.json.meta.scannedSessions, 2, 'R3 P1-5: 重扫后应反映最新 2 个会话');

			// session/disposed 行为测试：先进入 streaming，再触发 session/disposed，activeSessionIds 须立即移除
			for (const fn of (concListeners.get('agent/assistant-stream') || [])) {
				fn({ frame: { type: 'start', attemptId: 'sess-disp:1', time: Date.now() } });
			}
			const liveBefore = await callConc('/theme-kit/live', { 'x-dtk-session-id': 'sess-disp' });
			assert.ok(Array.isArray(liveBefore.json.activeSessionIds) && liveBefore.json.activeSessionIds.includes('sess-disp'), 'R3: 流式开始后 activeSessionIds 应包含 sess-disp');
			for (const fn of (concListeners.get('session/disposed') || [])) {
				fn({ sessionId: 'sess-disp' });
			}
			const liveAfter = await callConc('/theme-kit/live', { 'x-dtk-session-id': 'sess-disp' });
			assert.ok(!liveAfter.json.activeSessionIds.includes('sess-disp'), 'R3: session/disposed 后 activeSessionIds 必须立即移除 sess-disp');
		} finally {
			for (const d of concDisposers) { try { d(); } catch {} }
		}
	}
}

// =========================================================================
// R7 回归测试：5 套主题 Canvas 真实渲染（含 stageActors/stageWeather 开关与次锚 dt=0）+ build.mjs mtime 不变性
// =========================================================================
if (process.env.DTK_DST_CHILD !== '1') {
	const themeIds = ['autumn-grove', 'snow-sled', 'willow-rain', 'violet-bloom', 'crimson-vinyl'];
	class MockCanvasImage {
		constructor() { this.complete = true; this.naturalWidth = 64; this.naturalHeight = 64; this.width = 64; this.height = 64; }
		set src(v) { this._src = v; if (this.onload) this.onload(); }
		get src() { return this._src; }
	}
	const makeMockCtx = (tag) => {
		let saveDepth = 0;
		let drawCalls = 0;
		const checkNum = (fn, args) => {
			drawCalls += 1;
			for (let i = 0; i < args.length; i += 1) {
				if (typeof args[i] === 'number') {
					assert.ok(Number.isFinite(args[i]), `${tag}: ${fn}(arg[${i}]) must be finite, got ${args[i]}`);
				}
			}
		};
		const grad = { addColorStop: (...a) => checkNum('addColorStop', a) };
		return {
			canvas: { width: 800, height: 100 },
			globalAlpha: 1, fillStyle: '#000', strokeStyle: '#000', lineWidth: 1,
			lineCap: 'butt', lineJoin: 'miter', shadowColor: 'transparent', shadowBlur: 0,
			shadowOffsetX: 0, shadowOffsetY: 0, font: '12px sans-serif', textAlign: 'left',
			textBaseline: 'alphabetic', globalCompositeOperation: 'source-over',
			save() { saveDepth += 1; },
			restore() { saveDepth -= 1; assert.ok(saveDepth >= 0, `${tag}: ctx.restore() underflow`); },
			getDepth() { return saveDepth; },
			getDrawCalls() { return drawCalls; },
			beginPath() {}, closePath() {}, fill() { drawCalls += 1; }, stroke() { drawCalls += 1; },
			clip() {}, setLineDash() {},
			moveTo(...a) { checkNum('moveTo', a); }, lineTo(...a) { checkNum('lineTo', a); },
			quadraticCurveTo(...a) { checkNum('quadraticCurveTo', a); },
			bezierCurveTo(...a) { checkNum('bezierCurveTo', a); },
			arc(...a) { checkNum('arc', a); }, ellipse(...a) { checkNum('ellipse', a); },
			rect(...a) { checkNum('rect', a); }, roundRect(...a) { checkNum('roundRect', a); },
			fillRect(...a) { checkNum('fillRect', a); }, strokeRect(...a) { checkNum('strokeRect', a); },
			clearRect(...a) { checkNum('clearRect', a); },
			translate(...a) { checkNum('translate', a); }, rotate(...a) { checkNum('rotate', a); },
			scale(...a) { checkNum('scale', a); }, transform(...a) { checkNum('transform', a); },
			setTransform(...a) { checkNum('setTransform', a); },
			drawImage(...a) { checkNum('drawImage', a.slice(1)); },
			fillText(_t, ...a) { checkNum('fillText', a); }, strokeText(_t, ...a) { checkNum('strokeText', a); },
			measureText() { return { width: 20 }; },
			createLinearGradient(...a) { checkNum('createLinearGradient', a); return grad; },
			createRadialGradient(...a) { checkNum('createRadialGradient', a); return grad; },
		};
	};

	for (const tid of themeIds) {
		const extraCode = readFileSync(join(root, 'themes', tid, 'extras.js'), 'utf8');
		const stFlags = { stageActors: true, stageWeather: true, ambientFx: true, eqDock: true };
		let spec = null;
		const engineApi = {
			mount(_api, sp) { spec = sp; return () => { if (sp && sp.onDisposeExtra) sp.onDisposeExtra(); }; },
			getSetting(k) { return stFlags[k]; },
			drawSticker() {},
		};
		const win = { devicePixelRatio: 2, __ATK_EXTRAS_REGISTRY__: {}, __ATK_AMBIENT_ENGINE__: engineApi, Image: MockCanvasImage };
		const sb = {
			Math, Date, Array, Object, Number, String, Boolean, JSON, Map, Set, WeakMap,
			Float32Array, Uint8Array, Uint32Array, Int32Array, Image: MockCanvasImage,
			console, isFinite, isNaN, parseInt, parseFloat, performance: { now: () => 1000 },
			document: {
				documentElement: { getAttribute: (k) => k === 'data-dtk-stage-actors' ? (stFlags.stageActors ? '1' : '0') : (stFlags.stageWeather ? '1' : '0') },
				createElement: () => ({ width: 100, height: 100, getContext: () => makeMockCtx(`${tid}:off`) }),
			},
			window: win,
		};
		sb.globalThis = sb;
		vm.runInNewContext(extraCode, sb, { filename: `themes/${tid}/extras.js` });
		const dispose = win.__ATK_EXTRAS_REGISTRY__[tid](engineApi);
		assert.ok(spec, `R7: ${tid} 必须调用 engine.mount(api, spec)`);
		const sd = spec.sceneDirector || null;
		const eqH = spec.eqHeight || 62;
		const groundY = eqH - 6;
		const fakeCast = [
			{ id: 'a1', x: 120, y: 0, vx: 1, dir: 1, speed: 0.8, _baseSpeed: 0.8, curSpeed: 0.8, state: 'walk', kind: 'fox', size: 32, sinkY: 0 },
		];
		const fakeSt = { cast: fakeCast, group: null, cooldown: 0 };
		let calls = 0;
		for (const cfg of [{ a: true, w: true }, { a: false, w: true }, { a: true, w: false }, { a: false, w: false }]) {
			stFlags.stageActors = cfg.a;
			stFlags.stageWeather = cfg.w;
			const ctx = makeMockCtx(`${tid}:${cfg.a}:${cfg.w}`);
			const entry = { _actorsOn: cfg.a, _weatherOn: cfg.w, alpha: 1, ctx };
			const cast = cfg.a ? fakeCast : [];
			fakeSt.cast = cast;
			for (let f = 0; f < 30; f += 1) {
				if (sd && sd.drawStageBg) sd.drawStageBg(ctx, 800, eqH, groundY, 0.0167, f >= 20, cast, fakeSt);
				if (spec.drawCustomDock) spec.drawCustomDock(ctx, entry, 800, eqH, 1.0, f >= 20);
				if (sd && sd.drawStageFg) sd.drawStageFg(ctx, 800, eqH, groundY, 0.0167, f >= 20, cast, fakeSt);
				assert.equal(ctx.getDepth(), 0, `${tid}: primary save/restore 不平衡`);
			}
			calls += ctx.getDrawCalls();
			for (const secW of [380, 1100]) {
				const sctx = makeMockCtx(`${tid}:sec${secW}`);
				const sentry = { _actorsOn: cfg.a, _weatherOn: cfg.w, alpha: 1, ctx: sctx };
				if (sd && sd.drawStageBg) sd.drawStageBg(sctx, secW, eqH, groundY, 0, false, cast, fakeSt);
				if (spec.drawCustomDock) spec.drawCustomDock(sctx, sentry, secW, eqH, 0, false);
				if (sd && sd.drawStageFg) sd.drawStageFg(sctx, secW, eqH, groundY, 0, false, cast, fakeSt);
				assert.equal(sctx.getDepth(), 0, `${tid}: secondary(${secW}) save/restore 不平衡`);
				calls += sctx.getDrawCalls();
			}
		}
		dispose();
		assert.ok(calls > 0, `R7: ${tid} Canvas 绘制调用数必须大于 0`);
	}

	// build.mjs 幂等写盘断言：连续两次构建不改写内容未变的 lib/client.js 与 lib/index.js mtime
	const bIdxBefore = statSync(join(root, 'lib', 'index.js')).mtimeMs;
	const bCliBefore = statSync(join(root, 'lib', 'client.js')).mtimeMs;
	const bRun = spawnSync(process.execPath, [join(root, 'scripts', 'build.mjs')], { stdio: 'pipe' });
	assert.equal(bRun.status, 0, 'R7: 二次执行 scripts/build.mjs 必须成功');
	assert.equal(statSync(join(root, 'lib', 'index.js')).mtimeMs, bIdxBefore, 'R7: 内容未变时 build.mjs 不得改写 lib/index.js mtime');
	assert.equal(statSync(join(root, 'lib', 'client.js')).mtimeMs, bCliBefore, 'R7: 内容未变时 build.mjs 不得改写 lib/client.js mtime');
}

// 自动在子进程中以 TZ=America/New_York 复测 DST，确保 UTC 环境下 npm test 同样覆盖夏令时
// =========================================================================
if (process.env.DTK_DST_CHILD !== '1') {
	const child = spawnSync(process.execPath, [fileURLToPath(import.meta.url)], {
		env: { ...process.env, TZ: 'America/New_York', DTK_DST_CHILD: '1', DTK_CONFIG_PATH: testConfigPath + '.dst' },
		stdio: 'inherit'
	});
	assert.equal(child.status, 0, 'TZ=America/New_York 夏令时子进程回归测试必须全绿');
}

cleanupVerifyTemps();

// v1.0.x 回归守护：native 深海主题、macOS/iOS 折叠设置卡、无星光全屏气泡与能力门控
assert.ok(clientCode.includes('DTK_NATIVE_PALETTE_THEME'), 'native 主题必须具备完整亮/暗强制配色令牌');
assert.ok(clientCode.includes('border-top-color: transparent !important;'), '强制模式底部胶囊必须保持顶边透明');
assert.ok(clientCode.includes("className: 'dtk-cfg-card-hdr-btn'") && !clientCode.includes("role: 'button'"), '折叠分组卡头必须使用语义化平级 button，避免嵌套交互');
assert.ok(clientCode.includes('el.inert = !isOpen') && clientCode.includes('visibility: hidden; transition: grid-template-rows'), '收起态分组必须设置 inert 与 visibility:hidden');
assert.ok(clientCode.includes('inFlightPatchRef') && clientCode.includes('disabled: busy || isDis'), 'busy 期间滑块禁用且累积合并未确认 patch');
assert.ok(clientCode.includes("window.addEventListener('dtk-theme-changed'"), '设置面板需响应系统极性实时切换');
assert.ok(clientCode.includes('dockCapable') && clientCode.includes('ambientCapable'), 'ambient 引擎需对无舞台/无粒子槽位做能力门控');
assert.ok(!clientCode.includes('isMote') && clientCode.includes('Math.max(72, Math.ceil(32 * cachedScale))'), '原生深蓝气泡不得包含星光且边界缓冲需覆盖底端重生范围');


// v1.0.x 真实行为级回归测试：CSS LRU 缓存淘汰、native 全量令牌与 WCAG 按钮对比度、构建内容哈希一致
{
	const { createHash } = await import('node:crypto');
	const vm = await import('node:vm');
	const genCode = readFileSync(join(root, 'src', 'client', 'generated-themes.js'), 'utf8');
	const teCode = readFileSync(join(root, 'src', 'client', 'theme-engine.js'), 'utf8');
	const teSandbox = vm.createContext({
		Object, Array, String, Number, Math, RegExp, JSON, Date, Boolean, Error,
		encodeURIComponent, decodeURIComponent, parseInt, parseFloat, isNaN, isFinite,
		console,
		window: { __ATK_EXTRAS_REGISTRY__: {} },
		document: { documentElement: { getAttribute: () => null } }
	});
	vm.runInContext(genCode + '\n' + teCode + '\nthis.__EXPORT__ = { DTK_THEMES, DTK_NATIVE_PALETTE_THEME, themeJsonToDshTokens, buildDtkSharedCss, clearDtkCssCache, getCache: () => ({ map: DTK_CSS_CACHE, keys: DTK_CSS_CACHE_KEYS }) };', teSandbox);
	const te = teSandbox.__EXPORT__;
	const crimson = te.DTK_THEMES.find((t) => t.id === 'crimson-vinyl');
	assert.ok(crimson, '行为测试：必须能加载 crimson-vinyl 主题');

	// 1) CSS 缓存真实 LRU 行为：生成 28 个内置主题变体 + native 变体，缓存必须严格受限于 24 条
	te.clearDtkCssCache();
	const depths = [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 1.1, 1.2, 1.3, 1.4, 1.5];
	for (const c of ['default', 'strong']) {
		for (const d of depths) {
			const toks = te.themeJsonToDshTokens(crimson, c, d);
			const css = te.buildDtkSharedCss(crimson, toks, '', c, d, crimson.id);
			assert.ok(css.length > 5000, '行为测试：内置主题 CSS 应非空');
		}
	}
	const cacheAfter28 = te.getCache();
	assert.equal(Object.keys(cacheAfter28.map).length, 24, '行为测试：28 个内置主题变体后 DTK_CSS_CACHE 必须淘汰至 24 条');
	assert.equal(cacheAfter28.keys.length, 24, '行为测试：DTK_CSS_CACHE_KEYS 长度必须与缓存一致为 24');

	// 验证真实 LRU 命中提权：再次访问最旧键后，再写入 1 条 native，最旧键应存活
	const oldestKey = cacheAfter28.keys[0];
	const [, oldC, oldD] = oldestKey.split('|');
	const oldDNum = parseFloat(oldD);
	te.buildDtkSharedCss(crimson, te.themeJsonToDshTokens(crimson, oldC, oldDNum), '', oldC, oldDNum, crimson.id);
	assert.equal(te.getCache().keys[te.getCache().keys.length - 1], oldestKey, '行为测试：命中缓存后应将 key 移至 LRU 队尾');
	te.buildDtkSharedCss(null, null, '', 'strong', 1.5, 'native');
	assert.equal(Object.keys(te.getCache().map).length, 24, '行为测试：追加 native 后缓存总数仍不得超过 24');
	assert.ok(Object.prototype.hasOwnProperty.call(te.getCache().map, oldestKey), '行为测试：刚命中的旧键不应被新条目淘汰');
	te.clearDtkCssCache();
	assert.equal(Object.keys(te.getCache().map).length, 0, '行为测试：clearDtkCssCache 必须清空 DTK_CSS_CACHE');
	assert.equal(te.getCache().keys.length, 0, '行为测试：clearDtkCssCache 必须清空 DTK_CSS_CACHE_KEYS');

	// 2) native 全量令牌有效性 & 主按钮/hover 真实 WCAG 2.1 对比度计算
	const hexContrastWithWhite = (hex) => {
		const m = /^#([0-9a-f]{6})$/i.exec(String(hex || '').trim());
		assert.ok(m, `行为测试：期望有效 #RRGGBB 颜色，实际收到 ${hex}`);
		const n = parseInt(m[1], 16);
		const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
			const s = v / 255;
			return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
		});
		const lum = 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
		return 1.05 / (lum + 0.05);
	};
	for (const c of ['default', 'strong']) {
		for (const d of [0.2, 0.5, 1.0, 1.3, 1.5]) {
			const nt = te.themeJsonToDshTokens(te.DTK_NATIVE_PALETTE_THEME, c, d);
			const nKeys = Object.keys(nt);
			assert.ok(nKeys.length >= 90, `行为测试：native(${c},${d}) 令牌数应 >= 90，实际 ${nKeys.length}`);
			for (const k of nKeys) {
				for (const m of ['light', 'dark']) {
					const v = nt[k][m];
					assert.ok(typeof v === 'string' && v.length > 0 && !v.includes('NaN') && !v.includes('undefined'), `行为测试：native 令牌 ${k}.${m} 非法: ${v}`);
				}
			}
		}
		const ntBase = te.themeJsonToDshTokens(te.DTK_NATIVE_PALETTE_THEME, c, 1.0);
		for (const m of ['light', 'dark']) {
			const fillCr = hexContrastWithWhite(ntBase['--dsw-alias-button-primary-fill'][m]);
			const hoverCr = hexContrastWithWhite(ntBase['--dsw-alias-button-primary-hover'][m]);
			assert.ok(fillCr >= 3.5, `行为测试：native(${m},${c}) 主按钮填充对比度需 >= 3.5:1，实际 ${fillCr.toFixed(2)}:1`);
			assert.ok(hoverCr >= 3.5, `行为测试：native(${m},${c}) 主按钮 hover 对比度需 >= 3.5:1，实际 ${hoverCr.toFixed(2)}:1`);
		}
	}

	// 2b) native auto 在 100% / 默认对比度时也必须下发完整 DSW 调色板，不能回退到宿主原色。
	// 只匹配无 !important 的普通声明（autoTokens 块），强制主题块带 !important，不会误通过。
	const ntAuto100 = te.themeJsonToDshTokens(te.DTK_NATIVE_PALETTE_THEME, 'default', 1.0);
	const nativeAuto100Css = te.buildDtkSharedCss(null, null, '', 'default', 1.0, 'native');
	for (const m of ['light', 'dark']) {
		for (const token of ['--dsw-alias-bg-base', '--dsw-alias-bg-layer-1', '--dsw-alias-label-caption', '--dsw-alias-button-primary-fill']) {
			assert.ok(nativeAuto100Css.includes('  ' + token + ': ' + ntAuto100[token][m] + ';'), `行为测试：native auto 100% 必须包含 ${token}.${m} 普通声明`);
		}
	}

	// 3) 构建三产物内容哈希幂等 + 无残留临时文件断言
	const sha256 = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
	const targets = [
		join(root, 'src', 'client', 'generated-themes.js'),
		join(root, 'lib', 'index.js'),
		join(root, 'lib', 'client.js')
	];
	const beforeHashes = targets.map(sha256);
	const rerun = spawnSync(process.execPath, [join(root, 'scripts', 'build.mjs')], { stdio: 'pipe' });
	assert.equal(rerun.status, 0, '行为测试：scripts/build.mjs 二次执行必须成功');
	const afterHashes = targets.map(sha256);
	assert.deepEqual(afterHashes, beforeHashes, '行为测试：二次构建三产物 SHA-256 必须完全一致');
	for (const dir of [join(root, 'src', 'client'), join(root, 'lib')]) {
		const leftovers = readdirSync(dir).filter((f) => f.includes('.tmp.'));
		assert.equal(leftovers.length, 0, `行为测试：${dir} 不得残留 .tmp. 临时文件`);
	}
}


// v1.0.x 真实 UI/DOM 行为级测试：PluginConfigCard 键盘隔离/inert/并发合并/卸载 flush + ambient wsVisible 启停 timer
{
	const vm = await import('node:vm');

	// --- A) PluginConfigCard 真实 React 渲染行为测试 ---
	const hooks = [];
	let hookIdx = 0;
	let effectsToRun = [];
	const effectCleanups = [];
	const reactHarness = {
		createElement: (type, props, ...children) => ({ type, props: props || {}, children: children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false) }),
		Fragment: Symbol.for('react.fragment'),
		useState: (init) => {
			const i = hookIdx++;
			if (hooks.length <= i) hooks.push(typeof init === 'function' ? init() : init);
			const setState = (val) => {
				hooks[i] = typeof val === 'function' ? val(hooks[i]) : val;
			};
			return [hooks[i], setState];
		},
		useRef: (init) => {
			const i = hookIdx++;
			if (hooks.length <= i) hooks.push({ current: init });
			return hooks[i];
		},
		useEffect: (fn, deps) => {
			const i = hookIdx++;
			const prev = hooks[i];
			const changed = !prev || !deps || !prev.deps || deps.length !== prev.deps.length || deps.some((d, idx) => !Object.is(d, prev.deps[idx]));
			if (changed) {
				hooks[i] = { deps, fn };
				effectsToRun.push(i);
			}
		},
		useCallback: (fn) => fn,
		useMemo: (fn) => fn()
	};

	const fetchCalls = [];
	let loadedUi = null;
	const uiRootAttrs = new Map([['data-dtk-mode', 'light'], ['data-dtk-id', 'native']]);
	const uiSandbox = {
		console, Object, Array, String, Number, Math, Date, JSON, Boolean, Error, Promise, Set, Map, RegExp,
		AbortController,
		setTimeout, clearTimeout, setInterval: () => 1, clearInterval: () => {},
		requestAnimationFrame: () => 1, cancelAnimationFrame: () => {},
		CustomEvent: class { constructor(t, o) { this.type = t; this.detail = o && o.detail; } },
		localStorage: { getItem: () => null, setItem: () => {} },
		fetch: (url, opts) => {
			let resolveFn;
			const p = new Promise((r) => { resolveFn = r; });
			const rec = { url, opts, body: opts && opts.body ? JSON.parse(opts.body) : null, resolve: resolveFn };
			fetchCalls.push(rec);
			return p;
		},
		window: {
			__ModuleLoader__: { load: (e) => { loadedUi = e; } },
			addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => {},
			innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1
		},
		document: {
			documentElement: {
				getAttribute: (k) => uiRootAttrs.get(k) || null,
				setAttribute: (k, v) => uiRootAttrs.set(k, String(v)),
				removeAttribute: (k) => uiRootAttrs.delete(k)
			},
			head: { appendChild: () => {} },
			body: { appendChild: () => {} },
			createElement: () => ({ id: '', style: {}, dataset: {}, setAttribute: () => {}, appendChild: () => {}, remove: () => {} }),
			querySelector: () => null, querySelectorAll: () => [],
			addEventListener: () => {}, removeEventListener: () => {}
		}
	};
	uiSandbox.globalThis = uiSandbox;
	vm.runInNewContext(clientCode, uiSandbox);
	const uiExp = loadedUi.factory(() => reactHarness);
	let ConfigCardComp = null;
	const uiDisposers = [];
	const uiCtx = {
		theme: { overrideTokens: () => () => {} },
		locale: { register: () => () => {}, bind: () => (k) => k },
		slots: {
			inject: (_s, fn) => fn(),
			register: (meta, comp) => { if (meta && meta.name === 'plugins.bundle.config') ConfigCardComp = comp; return () => {}; }
		},
		inject: (_d, cb) => cb(uiCtx),
		effect: (fn) => { const d = fn(); if (typeof d === 'function') uiDisposers.push(d); }
	};
	uiExp.apply(uiCtx);
	assert.ok(typeof ConfigCardComp === 'function', '行为测试：必须注册 PluginConfigCard 组件');

	const renderCard = () => {
		hookIdx = 0;
		effectsToRun = [];
		const tree = ConfigCardComp({ plugin: { id: 'dsh-theme-kit' }, t: (k) => k });
		for (const idx of effectsToRun) {
			const cl = hooks[idx].fn();
			if (typeof cl === 'function') effectCleanups[idx] = cl;
		}
		return tree;
	};
	const findAll = (node, pred, out = []) => {
		if (!node || typeof node !== 'object') return out;
		if (pred(node)) out.push(node);
		if (Array.isArray(node.children)) {
			for (const ch of node.children) findAll(ch, pred, out);
		}
		return out;
	};

	let tree = renderCard();
	// 初始 GET config 请求返回默认配置
	const initGet = fetchCalls.find((c) => !c.opts || !c.opts.method || c.opts.method === 'GET');
	if (initGet) {
		initGet.resolve({ ok: true, json: async () => ({ themeId: 'native', appearance: 'auto', contrast: 'default', paletteDepth: 1.0, ambientFx: true, eqDock: true, composerDecor: true, sidebarEq: true, statsEnabled: true, capsuleEnabled: true }) });
		await Promise.resolve();
		await Promise.resolve();
		tree = renderCard();
	}

	// 1) 验证分组卡头为平级 <button className="dtk-cfg-card-hdr-btn">，无嵌套 select/button
	const hdrBtns = findAll(tree, (n) => n.type === 'button' && String(n.props.className || '').includes('dtk-cfg-card-hdr-btn'));
	assert.ok(hdrBtns.length >= 5, `行为测试：应渲染至少 5 个语义化分组卡头按钮，实际 ${hdrBtns.length}`);
	for (const hb of hdrBtns) {
		const nestedInteractive = findAll(hb, (n) => n !== hb && (n.type === 'button' || n.type === 'select' || n.type === 'input'));
		assert.equal(nestedInteractive.length, 0, '行为测试：分组卡头 <button> 内部不得嵌套任何交互控件');
	}

	// 2) 验证右侧操作区内 select 与开关按钮均阻止 keydown 冒泡
	const actionBoxes = findAll(tree, (n) => String(n.props.className || '').includes('dtk-cfg-card-hdr-actions'));
	assert.ok(actionBoxes.length >= 4, '行为测试：应存在分组右侧操作区');
	const hdrSelects = actionBoxes.flatMap((b) => findAll(b, (n) => n.type === 'select'));
	const hdrSwitches = actionBoxes.flatMap((b) => findAll(b, (n) => n.type === 'button' && n.props.role === 'switch'));
	assert.ok(hdrSelects.length >= 3 && hdrSwitches.length >= 4, '行为测试：卡头操作区应包含下拉框与总开关');
	for (const ctrl of [...hdrSelects, ...hdrSwitches]) {
		let stopped = false;
		assert.equal(typeof ctrl.props.onKeyDown, 'function', '行为测试：卡头内嵌控件必须绑定 onKeyDown');
		ctrl.props.onKeyDown({ key: 'Enter', stopPropagation: () => { stopped = true; } });
		assert.ok(stopped, '行为测试：卡头内嵌控件按 Enter 必须 stopPropagation');
	}

	// 3) 验证收起态分组体设置 aria-hidden="true" 且 ref 写入 el.inert = true，展开后变为 false
	const bodiesBefore = findAll(tree, (n) => String(n.props.className || '').includes('dtk-cfg-body-wrap'));
	const collapsedBodies = bodiesBefore.filter((b) => b.props['data-open'] === '0');
	assert.ok(collapsedBodies.length >= 3, '行为测试：默认应有至少 3 个收起态分组');
	for (const cb of collapsedBodies) {
		assert.equal(cb.props['aria-hidden'], 'true', '行为测试：收起态分组体必须带 aria-hidden="true"');
		const fakeDom = { inert: false };
		assert.equal(typeof cb.props.ref, 'function', '行为测试：分组体必须绑定 ref 以同步 inert');
		cb.props.ref(fakeDom);
		assert.equal(fakeDom.inert, true, '行为测试：收起态分组体 ref 必须将 el.inert 设为 true');
	}
	// 点击第 3 个卡头（默认收起的 stage）展开，验证 inert 变为 false
	hdrBtns[2].props.onClick();
	tree = renderCard();
	const bodiesAfterOpen = findAll(tree, (n) => String(n.props.className || '').includes('dtk-cfg-body-wrap'));
	const stageBody = bodiesAfterOpen[2];
	assert.ok(stageBody.props['data-open'] === '1', '行为测试：点击卡头后对应分组应展开');
	const fakeStageDom = { inert: true };
	stageBody.props.ref(fakeStageDom);
	assert.equal(fakeStageDom.inert, false, '行为测试：展开态分组体 ref 必须将 el.inert 设为 false');

	// 4) 验证慢请求期间 busy 禁用所有范围滑块 + 并发请求 abort 旧请求并累积合并 patch
	fetchCalls.length = 0;
	const swNow = findAll(tree, (n) => n.type === 'button' && n.props.role === 'switch');
	assert.ok(swNow.length >= 2, '行为测试：应渲染至少 2 个开关按钮');
	swNow[0].props.onClick({ stopPropagation: () => {} });
	tree = renderCard();
	const rangesWhileBusy = findAll(tree, (n) => n.type === 'input' && n.props.type === 'range');
	assert.ok(rangesWhileBusy.length >= 1, '行为测试：面板应渲染范围滑块');
	for (const r of rangesWhileBusy) {
		assert.equal(r.props.disabled, true, '行为测试：busy 期间所有范围滑块必须 disabled=true');
	}
	assert.equal(fetchCalls.length, 1, '行为测试：首次点击开关应发起 1 次 POST');
	const req1 = fetchCalls[0];
	const req1Keys = Object.keys(req1.body || {});
	assert.ok(req1Keys.length >= 1, '行为测试：首次 POST body 应包含变更字段');
	// 在 req1 未完成时快速点击第二个开关（并发写入）
	swNow[1].props.onClick({ stopPropagation: () => {} });
	tree = renderCard();
	assert.equal(fetchCalls.length, 2, '行为测试：第二次并发点击应发起新 POST');
	const req2 = fetchCalls[1];
	assert.equal(req1.opts.signal.aborted, true, '行为测试：新请求必须 abort 未完成的旧请求');
	for (const k of req1Keys) {
		assert.equal(req2.body[k], req1.body[k], `行为测试：并发新请求必须累积保留前一次未确认的 ${k} patch`);
	}
	assert.ok(Object.keys(req2.body || {}).length > req1Keys.length, '行为测试：并发新请求应包含本次新增字段');
	req2.resolve({ ok: true, json: async () => Object.assign({ themeId: 'native', appearance: 'auto', contrast: 'default', paletteDepth: 1.0 }, req2.body) });
	await new Promise((r) => setImmediate(r));
	tree = renderCard();

	// 5) 验证滑块防抖未落地时卸载组件会触发 keepalive flush
	fetchCalls.length = 0;
	const depthSlider = findAll(tree, (n) => n.type === 'input' && n.props.type === 'range')[0];
	assert.ok(depthSlider, '行为测试：应存在配色深浅滑块');
	depthSlider.props.onChange({ target: { value: '1.3' } });
	for (const cl of effectCleanups) { if (typeof cl === 'function') cl(); }
	const keepaliveReq = fetchCalls.find((c) => c.opts && c.opts.keepalive === true);
	assert.ok(keepaliveReq && keepaliveReq.body && keepaliveReq.body.paletteDepth === 1.3, '行为测试：卸载时必须以 keepalive=true 刷出待发送的滑块 patch');
	for (const d of uiDisposers) d();

	// --- B) ambient.js wsVisible 1 -> 0 -> 1 立即停启 pollTimer 行为测试 ---
	const ambCode = readFileSync(join(root, 'src', 'client', 'ambient.js'), 'utf8');
	let hasConv = true;
	let nextTid = 1;
	const activeTimers = new Set();
	const ambWin = {
		innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1,
		addEventListener: () => {}, removeEventListener: () => {}
	};
	const makeFakeCanvas = () => ({
		id: '', style: {}, dataset: {}, isConnected: true, width: 0, height: 0,
		setAttribute: () => {}, removeAttribute: () => {},
		getContext: () => ({ clearRect: () => {}, setTransform: () => {}, save: () => {}, restore: () => {}, beginPath: () => {}, arc: () => {}, fill: () => {}, stroke: () => {} }),
		remove: function () { this.isConnected = false; }
	});
	const ambDoc = {
		hidden: false,
		documentElement: { getAttribute: () => 'light', setAttribute: () => {}, removeAttribute: () => {} },
		body: { appendChild: () => {}, contains: () => true },
		getElementById: () => null,
		createElement: () => makeFakeCanvas(),
		querySelector: (sel) => (hasConv && String(sel).includes('conversation-view') ? { getBoundingClientRect: () => ({ left: 260, top: 0, right: 1280, bottom: 800, width: 1020, height: 800 }), querySelectorAll: () => [] } : null),
		querySelectorAll: (sel) => (hasConv && String(sel).includes('conversation-view') ? [{ getBoundingClientRect: () => ({ left: 260, top: 0, right: 1280, bottom: 800, width: 1020, height: 800 }), querySelectorAll: () => [] }] : []),
		addEventListener: () => {}, removeEventListener: () => {}
	};
	const ambSb = vm.createContext({
		console, Object, Array, String, Number, Math, Date, JSON, Boolean, Error, Set, Map, RegExp,
		window: ambWin, document: ambDoc,
		requestAnimationFrame: () => 1, cancelAnimationFrame: () => {},
		setTimeout: () => 1, clearTimeout: () => {},
		setInterval: () => { const id = nextTid++; activeTimers.add(id); return id; },
		clearInterval: (id) => { activeTimers.delete(id); }
	});
	vm.runInContext(ambCode, ambSb);
	const ambEngine = ambWin.__ATK_AMBIENT_ENGINE__;
	assert.ok(ambEngine && typeof ambEngine.mount === 'function', '行为测试：ambient 引擎必须挂载 mount');
	const disposeAmb = ambEngine.mount({
		IS_TOP_WINDOW: true,
		getSetting: (k) => k === 'ambientFx',
		markNode: (n) => n,
		getAmbientDensity: () => 1, getAmbientScale: () => 1, getAmbientSpeed: () => 1, getAmbientOpacity: () => 0.6
	}, {
		id: 'native',
		baseAmbientCount: 8,
		resetAmbient: (p, w, h) => Object.assign(p || {}, { x: w * 0.5, y: h * 0.5, _w: w, _h: h }),
		stepAmbient: () => {},
		drawAmbient: () => {},
		stage: null
	});
	assert.equal(activeTimers.size, 1, '行为测试：聊天页 wsVisible=true 时应启动 1 个 pollTimer');
	hasConv = false;
	ambWin.__ATK_EXTRAS_REFRESH__({ workspaceVisibleChanged: true, __fromApplyAll: true });
	assert.equal(activeTimers.size, 0, '行为测试：离开聊天页触发 workspaceVisibleChanged 后必须立即停止 pollTimer（无需等 10s）');
	hasConv = true;
	ambWin.__ATK_EXTRAS_REFRESH__({ workspaceVisibleChanged: true, __fromApplyAll: true });
	assert.equal(activeTimers.size, 1, '行为测试：切回聊天页触发 workspaceVisibleChanged 后必须立即恢复 pollTimer');
	disposeAmb();
	assert.equal(activeTimers.size, 0, '行为测试：dispose 后不得残留任何 pollTimer');
}

// v1.1.0 构建压缩器边界回归：行尾开始的跨行块注释、模板字符串与行注释必须保持语法正确
{
	const vm = await import('node:vm');
	const buildSrc = readFileSync(join(root, 'scripts', 'build.mjs'), 'utf8');
	const compactStart = buildSrc.indexOf('function compactSafe(src) {');
	const compactEnd = buildSrc.indexOf('\nfunction injectVersion', compactStart);
	assert.ok(compactStart >= 0 && compactEnd > compactStart, '行为测试：应能从 scripts/build.mjs 提取 compactSafe');
	const compactCtx = vm.createContext({});
	vm.runInContext(buildSrc.slice(compactStart, compactEnd) + '\nthis.compactSafe = compactSafe;', compactCtx);
	const compactCases = [
		{
			name: '行尾开始的跨行块注释',
			input: 'foo(); /* open\ncomment line\n*/ bar();\n',
			include: ['foo();', 'bar();']
		},
		{
			name: '块注释前已经有代码且闭合同行',
			input: 'const a = 1; /* note */ const b = 2;\n',
			include: ['const a = 1;', 'const b = 2;']
		},
		{
			name: '模板字符串中的注释文本与缩进',
			input: 'const s = `line1\n  // not a comment\n  /* not a comment */\nline4`;\n// tail\nconst after = 3;\n',
			include: ['  // not a comment', '  /* not a comment */', 'const after = 3;']
		},
		{
			name: '行首纯块注释仍可剥离',
			input: '/* leading block\nmore\n*/\nconst kept = 1;\n',
			include: ['const kept = 1;'],
			exclude: ['leading block']
		}
	];
	for (const c of compactCases) {
		const output = compactCtx.compactSafe(c.input);
		let valid = true;
		try { new vm.Script(output); } catch { valid = false; }
		assert.equal(valid, true, `行为测试：compactSafe 处理「${c.name}」后仍须为有效 JS，输出: ${JSON.stringify(output)}`);
		for (const needle of c.include || []) assert.ok(output.includes(needle), `行为测试：compactSafe(${c.name}) 应保留 ${JSON.stringify(needle)}`);
		for (const needle of c.exclude || []) assert.ok(!output.includes(needle), `行为测试：compactSafe(${c.name}) 不应保留 ${JSON.stringify(needle)}`);
	}
}

console.log('ALL P0/P1/P2 FIXES + HOOKS LOOP GUARD + DST SUBPROCESS CHECKS PASSED! client.js bytes:', clientCode.length);
