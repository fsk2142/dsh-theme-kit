/**
 * dsh-theme-kit · 统一动效与多锚点导演机引擎 (src/client/ambient.js · v3.2.0)
 *
 * 与最新版 antigravity-theme-kit 核心动效引擎保持 100% 视觉、动效与性能对齐：
 *   1. 可靠工作状态检测（优先 dom-enhancer 精确停止键与流式信号，杜绝误判）
 *   2. 多锚点池（主窗口与任意子 Agent 面板各自独立运行输入框顶边舞台/巡游/随机开花）
 *   3. 完整支持 WebP Sprite Sheet 异步解码 (createAtlas)、directDraw 直绘、CSS 合成器零 CPU 飘落 (cssAmbient)
 *   4. 完整支持多动作角色导演机 (sceneDirector: 1-3 角色动态出场/独行优先/群戏剧本/drawStageBg/drawStageFg/drawGroupFx)
 *   5. 工作态自带地面/水体/草坪舞台 (drawStageBg / drawCustomDock) 时自动平滑淡出底层 .atk-composer-top-art，彻底消除双层重影
 *   6. 原生匹配显示器刷新率（60Hz/120Hz/144Hz/240Hz 零人为跳帧；仅低配模式或失焦空闲降频至 30fps）
 *   7. 切换主题 / 卸载时彻底归零离屏画布与精灵缓存，释放显存与内存
 */
;(() => {
  const COMPOSER_SEL = '[data-composer-card]';
  const STOP_BTN_SEL = [
    '[data-dtk-play-btn="stop"]',
    'button[data-testid="input-cancel-button"]',
    'button[data-testid*="cancel" i]',
    'button[data-testid*="stop" i]',
    'button[aria-label*="停止" i]',
    'button[aria-label*="中断" i]',
    'button[aria-label*="Stop" i]',
    'button[aria-label*="Cancel" i]',
  ].join(',');

  const rrect = (c, x, y, w, h, r) => {
    if (typeof c.roundRect === 'function') { c.roundRect(x, y, w, h, r); return; }
    const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    c.moveTo(x + rr, y);
    c.arcTo(x + w, y, x + w, y + h, rr);
    c.arcTo(x + w, y + h, x, y + h, rr);
    c.arcTo(x, y + h, x, y, rr);
    c.arcTo(x, y, x + w, y, rr);
    c.closePath();
  };

  let cachedReducedMotion = false;
  let rmMqRef = null;
  try {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      rmMqRef = window.matchMedia('(prefers-reduced-motion: reduce)');
      cachedReducedMotion = Boolean(rmMqRef && rmMqRef.matches);
    }
  } catch {}
  const isReducedMotion = () => {
    if (rmMqRef) {
      cachedReducedMotion = Boolean(rmMqRef.matches);
      return cachedReducedMotion;
    }
    return cachedReducedMotion;
  };

  const getMainWorkspaceRect = () => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    // 1. 优先直接锚定稳定的对话区容器 [data-testid="conversation-view"]（分屏时取最大可见对话区）
    const views = document.querySelectorAll('[data-testid="conversation-view"]');
    let bestView = null;
    let bestViewArea = 0;
    for (let i = 0; i < views.length; i += 1) {
      const vr = views[i].getBoundingClientRect();
      const cl = Math.max(0, vr.left);
      const cr2 = Math.min(vw, vr.right);
      const ct = Math.max(0, vr.top);
      const cb = Math.min(vh, vr.bottom);
      const visW = cr2 - cl;
      const visH = cb - ct;
      if (visW >= 200 && visH >= 120) {
        const area = visW * visH;
        if (area > bestViewArea) {
          bestViewArea = area;
          bestView = { el: views[i], left: cl, right: cr2, top: ct, bottom: cb };
        }
      }
    }
    if (bestView) {
      let bottom = bestView.bottom;
      const innerBoxes = bestView.el.querySelectorAll(COMPOSER_SEL);
      for (let i = 0; i < innerBoxes.length; i += 1) {
        const br = innerBoxes[i].getBoundingClientRect();
        if (br.width >= 160 && br.height >= 24 && br.top > bestView.top + 80 && br.top < bestView.bottom) {
          bottom = Math.min(bottom, br.top - 6);
        }
      }
      const left = Math.round(bestView.left);
      const top = Math.round(bestView.top);
      const width = Math.round(bestView.right - bestView.left);
      const height = Math.round(bottom - bestView.top);
      if (width >= 200 && height >= 80) {
        return { left, top, width, height };
      }
    }

    // 2. 兜底：从主输入框向上找合理包裹容器（严格校验左右边界包含输入框，杜绝视口右边缘污染）
    const boxes = document.querySelectorAll(COMPOSER_SEL);
    let best = null;
    let bestArea = 0;
    for (let i = 0; i < boxes.length; i += 1) {
      const r = boxes[i].getBoundingClientRect();
      if (r.width >= 160 && r.height >= 24 && r.bottom > 0 && r.top > 40 && r.top < vh && r.left < vw - 120 && r.right > 120) {
        const area = r.width * r.height;
        if (area > bestArea) { bestArea = area; best = { el: boxes[i], rect: r }; }
      }
    }
    if (!best) return null;
    const cr = best.rect;
    let left = Math.max(0, cr.left - 32);
    let right = Math.min(vw, cr.right + 32);
    let top = 0;
    let cur = best.el.parentElement;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      const pr = cur.getBoundingClientRect();
      const enclosesX = pr.left <= cr.left + 8 && pr.right >= cr.right - 8;
      if (enclosesX && pr.height >= vh * 0.45 && pr.width >= cr.width && pr.left >= cr.left - 360) {
        if (cr.left > 140 && pr.left <= 4 && pr.width > vw * 0.92) break;
        const candLeft = Math.max(0, pr.left);
        const candRight = Math.min(vw, pr.right);
        if (candRight - candLeft >= cr.width) {
          left = candLeft;
          right = candRight;
          top = Math.max(0, pr.top);
        }
      }
      cur = cur.parentElement;
    }
    const bottom = Math.round(cr.top - 6);
    const width = Math.round(right - left);
    const height = Math.round(bottom - top);
    if (width < 200 || height < 60) return null;
    return { left: Math.round(left), top: Math.round(top), width, height };
  };

  const findWorkingComposers = () => {
    const found = [];
    const seen = new Set();
    // 优先检查 dom-enhancer 已标注的精确停止键，避免空闲期跑 8 路不区分大小写属性通配查询
    const fastStops = document.querySelectorAll('[data-dtk-play-btn="stop"]');
    const btns = fastStops.length > 0
      ? fastStops
      : (window.__DTK_IS_STREAMING__ ? document.querySelectorAll(STOP_BTN_SEL) : []);
    for (let i = 0; i < btns.length; i += 1) {
      const btn = btns[i];
      if (!btn || btn.closest?.('[data-dtk-owned="1"]') || btn.disabled) continue;
      const r = btn.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      const box = btn.closest?.(COMPOSER_SEL);
      if (box && !seen.has(box)) {
        const br = box.getBoundingClientRect();
        if (br.width >= 120 && br.height >= 20 && br.bottom > 0 && br.top < window.innerHeight) {
          seen.add(box);
          found.push(box);
        }
      }
    }
    if (found.length === 0) {
      const spinner = window.__DTK_IS_STREAMING__
        ? document.querySelector(COMPOSER_SEL)
        : document.querySelector('[data-chat-running]:not([data-row-key])');
      if (spinner) {
        const sr = spinner.getBoundingClientRect();
        if (sr.width > 0 && sr.height > 0) {
          const mainBox = spinner.matches?.(COMPOSER_SEL) ? spinner : document.querySelector(COMPOSER_SEL);
          if (mainBox) {
            const mr = mainBox === spinner ? sr : mainBox.getBoundingClientRect();
            if (mr.width >= 160 && mr.height >= 24 && mr.bottom > 0 && mr.top < window.innerHeight) {
              found.push(mainBox);
            }
          }
        }
      }
    }
    return found;
  };

  /**
   * 轻量 WebP Sprite Sheet / 单图图集加载器（优先 createImageBitmap 异步后台解码 + 1:1 预缩放，
   * 规避主线程解码卡顿与运行时重采样；切主题调用 release() 立即 .close() 释放显存）
   */
  const createAtlas = (opts = {}) => {
    const cols = Math.max(1, Number(opts.cols) || 1);
    const rows = Math.max(1, Number(opts.rows) || 1);
    let source = null;
    let loading = false;
    let failed = false;
    let released = false;
    let cellW = Number(opts.cellW) || 0;
    let cellH = Number(opts.cellH) || 0;

    const finalizeSource = (img) => {
      if (released) {
        if (img && typeof img.close === 'function') { try { img.close(); } catch {} }
        return;
      }
      source = img;
      loading = false;
      const nw = img.width || img.naturalWidth || 0;
      const nh = img.height || img.naturalHeight || 0;
      if (!cellW && nw > 0) cellW = nw / cols;
      if (!cellH && nh > 0) cellH = nh / rows;
    };

    const loadViaImage = (url) => {
      try {
        const im = new Image();
        im.decoding = 'async';
        im.onload = () => {
          if (im.naturalWidth > 0 && im.naturalHeight > 0) finalizeSource(im);
          else { loading = false; failed = true; }
        };
        im.onerror = () => { loading = false; failed = true; };
        im.src = url;
      } catch {
        loading = false;
        failed = true;
      }
    };

    const ensureLoaded = () => {
      if (source || loading || failed || released) return;
      const url = opts.src || opts.url;
      if (!url) { failed = true; return; }
      loading = true;
      if (typeof fetch === 'function' && typeof createImageBitmap === 'function') {
        fetch(url).then((r) => {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.blob();
        }).then((blob) => {
          const bmpOpts = {};
          if (Number(opts.resizeWidth) > 0) bmpOpts.resizeWidth = Math.round(Number(opts.resizeWidth));
          if (Number(opts.resizeHeight) > 0) bmpOpts.resizeHeight = Math.round(Number(opts.resizeHeight));
          if (bmpOpts.resizeWidth || bmpOpts.resizeHeight) bmpOpts.resizeQuality = 'high';
          return Object.keys(bmpOpts).length ? createImageBitmap(blob, bmpOpts) : createImageBitmap(blob);
        }).then(finalizeSource).catch(() => {
          if (!released) loadViaImage(url);
        });
      } else {
        loadViaImage(url);
      }
    };

    return {
      preload: ensureLoaded,
      isReady: () => {
        if (!source && !loading && !failed && !released) ensureLoaded();
        return Boolean(source);
      },
      drawCell: (ctx, col, row, dx, dy, dw, dh, flipX = false) => {
        if (!source) {
          ensureLoaded();
          return false;
        }
        const cw = cellW || ((source.width || source.naturalWidth || 0) / cols);
        const ch = cellH || ((source.height || source.naturalHeight || 0) / rows);
        if (cw <= 0 || ch <= 0) return false;
        const cIdx = ((col % cols) + cols) % cols;
        const rIdx = ((row % rows) + rows) % rows;
        const rx = Math.round(dx);
        const ry = Math.round(dy);
        const rw = Math.max(1, Math.round(dw));
        const rh = Math.max(1, Math.round(dh));
        if (flipX) {
          ctx.save();
          ctx.translate(rx + rw, ry);
          ctx.scale(-1, 1);
          ctx.drawImage(source, cIdx * cw, rIdx * ch, cw, ch, 0, 0, rw, rh);
          ctx.restore();
        } else {
          ctx.drawImage(source, cIdx * cw, rIdx * ch, cw, ch, rx, ry, rw, rh);
        }
        return true;
      },
      release: () => {
        released = true;
        if (source) {
          if (typeof source.close === 'function') { try { source.close(); } catch {} }
          else if ('src' in source) { try { source.src = ''; } catch {} }
          source = null;
        }
        loading = false;
      },
    };
  };

  let activeEngineDispose = null;
  let captureSpecTarget = null;

  const mount = (api, spec) => {
    if (captureSpecTarget) {
      captureSpecTarget.spec = spec;
      return () => {};
    }
    if (!api || !api.IS_TOP_WINDOW || !document.body) return null;
    if (typeof activeEngineDispose === 'function') {
      try { activeEngineDispose(); } catch {}
      activeEngineDispose = null;
    }
    let disposed = false;
    let rafId = 0;
    let pollTimer = 0;
    let resizeTimer = 0;
    let switchResumeTimer = 0;
    let lastTs = 0;
    let tick = 0;
    let switchPauseUntil = 0;

    const isDirectorMode = Boolean(spec.sceneDirector && Array.isArray(spec.sceneDirector.actors) && spec.sceneDirector.actors.length > 0);
    const isParadeMode = !isDirectorMode && Array.isArray(spec.parade) && spec.parade.length > 0;
    const isCssAmbientMode = Boolean(spec.cssAmbient && typeof spec.cssAmbient.buildNodes === 'function');
    const ambientCapable = isCssAmbientMode || (typeof spec.drawAmbient === 'function' && typeof spec.resetAmbient === 'function');
    const dockCapable = Boolean(
      spec && (
        (spec.sceneDirector && typeof spec.sceneDirector === 'object') ||
        (Array.isArray(spec.parade) && spec.parade.length > 0) ||
        typeof spec.drawCustomDock === 'function' ||
        typeof spec.drawEq === 'function' ||
        typeof spec.resetEq === 'function'
      )
    );
    const EQ_H = isDirectorMode ? (spec.sceneDirector.height || spec.paradeHeight || 54) : (isParadeMode ? (spec.paradeHeight || 48) : (spec.eqHeight || 62));
    const GROUND_Y = (isDirectorMode || isParadeMode) ? (EQ_H - 5) : (EQ_H - 4);
    let consecutiveFrameErrors = 0;
    let cssAmbientLayer = null;
    const EQ_GRACE_MS = 900;

    let cachedWantAmbient = true;
    let cachedEqOn = dockCapable;
    let cachedActorsOn = true;
    let cachedWeatherOn = true;
    let cachedDensity = 2.5;
    let cachedScale = 2.5;
    let cachedSpeed = 1.0;
    let cachedOpacity = 0.6;
    let cachedDark = false;
    let cachedLowSpec = false;
    let cachedHolidayYield = false;
    let windowFocused = typeof document.hasFocus === 'function' ? document.hasFocus() : true;

    // 氛围飘落层
    let ambientCanvas = null;
    let ambientCtx = null;
    let ambientAlpha = 0;
    let particles = [];
    let wsW = 480;
    let wsH = 420;
    let wsL = -1;
    let wsT = -1;
    let wsVisible = false;
    let lastAmbScale = 1;
    let lastAmbZ = '';
    let ambNeedFullClear = true;
    let ambRectSyncCount = 0;

    // 巡游小队 & 足迹离屏精灵图集缓存
    const SPR_W = 68;
    const SPR_H = 64;
    const SPR_OX = 34;
    const SPR_OY = 52;
    const FP_W = 18;
    const FP_H = 12;
    const FP_OX = 9;
    const FP_OY = 6;
    const ANIM_SLOTS = Math.max(1, Math.min(16, Number(spec.paradeSlots) || 12));
    const ANIM_PERIOD = Number(spec.paradePeriod) > 0 ? Number(spec.paradePeriod) : (Math.PI * 4);
    const paradeSpriteCache = new Map();
    const actorIsStatic = isParadeMode
      ? spec.parade.map((a) => /^\s*(?:function\s*)?\([^,)]*,\s*_/.test(String(a.draw)))
      : [];
    const smoothstep = (t) => {
      const x = Math.max(0, Math.min(1, t));
      return x * x * (3 - 2 * x);
    };

    const clearParadeSpriteCache = () => {
      for (const oldCv of paradeSpriteCache.values()) {
        try { oldCv.width = 0; oldCv.height = 0; } catch {}
      }
      paradeSpriteCache.clear();
    };

    const getParadeSprite = (idx, actor, phase, dark, dpr) => {
      const isStatic = actorIsStatic[idx];
      let slot = 0;
      if (!isStatic) {
        const norm = ((phase % ANIM_PERIOD) + ANIM_PERIOD) % ANIM_PERIOD;
        slot = Math.floor((norm / ANIM_PERIOD) * ANIM_SLOTS) % ANIM_SLOTS;
      }
      const bakeDpr = cachedLowSpec ? 1 : Math.min(2.0, Math.max(dpr, 1));
      const key = `${idx}|${dark ? 1 : 0}|${bakeDpr}|${slot}`;
      let cv = paradeSpriteCache.get(key);
      if (cv) return cv;
      cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(SPR_W * bakeDpr));
      cv.height = Math.max(1, Math.round(SPR_H * bakeDpr));
      const c2 = cv.getContext('2d');
      if (c2) {
        c2.imageSmoothingEnabled = true;
        c2.imageSmoothingQuality = 'high';
        c2.setTransform(bakeDpr, 0, 0, bakeDpr, 0, 0);
        c2.translate(SPR_OX, SPR_OY);
        const bakePhase = isStatic ? 0 : (slot / ANIM_SLOTS) * ANIM_PERIOD;
        const ready = actor.draw(c2, bakePhase, dark, rrect);
        if (ready === false) return cv;
      }
      if (paradeSpriteCache.size > 120) {
        clearParadeSpriteCache();
      }
      paradeSpriteCache.set(key, cv);
      return cv;
    };

    const getFootprintSprite = (dark, step, dpr) => {
      const parity = step & 1;
      const key = `fp|${dark ? 1 : 0}|${dpr}|${parity}`;
      let cv = paradeSpriteCache.get(key);
      if (cv) return cv;
      cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(FP_W * dpr));
      cv.height = Math.max(1, Math.round(FP_H * dpr));
      const c2 = cv.getContext('2d');
      if (c2) {
        c2.setTransform(dpr, 0, 0, dpr, 0, 0);
        c2.translate(FP_OX, FP_OY);
        spec.drawFootprint(c2, dark, parity);
      }
      paradeSpriteCache.set(key, cv);
      return cv;
    };

    // 多锚点池
    const eqPool = new Map();
    let wasStreaming = false;

    const syncAmbientRect = () => {
      if (!ambientCanvas) return;
      const wr = getMainWorkspaceRect();
      if (!wr) {
        if (wsVisible) {
          wsVisible = false;
          ambientCanvas.style.display = 'none';
        }
        return;
      }
      if (!wsVisible) {
        wsVisible = true;
        ambientCanvas.style.display = 'block';
      }
      if (wsL !== wr.left) { wsL = wr.left; ambientCanvas.style.left = `${wr.left}px`; }
      if (wsT !== wr.top) { wsT = wr.top; ambientCanvas.style.top = `${wr.top}px`; }
      const targetScale = cachedLowSpec ? 0.75 : Math.min(window.devicePixelRatio || 1, 2.0);
      if (wsW !== wr.width || wsH !== wr.height || lastAmbScale !== targetScale) {
        wsW = wr.width;
        wsH = wr.height;
        lastAmbScale = targetScale;
        ambientCanvas.style.width = `${wr.width}px`;
        ambientCanvas.style.height = `${wr.height}px`;
        const bw = Math.max(1, Math.round(wr.width * targetScale));
        const bh = Math.max(1, Math.round(wr.height * targetScale));
        if (ambientCanvas.width !== bw || ambientCanvas.height !== bh) {
          ambientCanvas.width = bw;
          ambientCanvas.height = bh;
        }
        if (ambientCtx) {
          ambientCtx.setTransform(targetScale, 0, 0, targetScale, 0, 0);
          ambientCtx.imageSmoothingEnabled = true;
          try { ambientCtx.imageSmoothingQuality = 'high'; } catch {}
        }
        ambNeedFullClear = true;
      }
    };

    const ensureCssAmbientLayer = () => {
      const wr = getMainWorkspaceRect();
      if (!wr) {
        if (cssAmbientLayer) cssAmbientLayer.style.display = 'none';
        wsVisible = false;
        return;
      }
      wsVisible = true;
      const wantZ = cachedHolidayYield ? '18' : '42';
      if (!cssAmbientLayer || !cssAmbientLayer.isConnected) {
        const staleCssLayer = document.getElementById('atk-ambient-css-layer');
        if (staleCssLayer && staleCssLayer !== cssAmbientLayer) staleCssLayer.remove();
        cssAmbientLayer = api.markNode(document.createElement('div'));
        cssAmbientLayer.id = 'atk-ambient-css-layer';
        cssAmbientLayer.setAttribute('aria-hidden', 'true');
        cssAmbientLayer.style.cssText = `position:fixed;overflow:hidden;pointer-events:none;z-index:${wantZ};contain:strict;`;
        document.body.appendChild(cssAmbientLayer);
        const baseCount = spec.baseAmbientCount || 14;
        const lowMul = cachedLowSpec ? 0.5 : 1;
        const holidayMul = cachedHolidayYield ? 0.38 : 1;
        const wantCount = Math.min(96, Math.max(3, Math.round(baseCount * cachedDensity * lowMul * holidayMul)));
        try { spec.cssAmbient.buildNodes(cssAmbientLayer, wantCount, cachedDark, cachedSpeed); } catch {}
      }
      cssAmbientLayer.style.display = 'block';
      cssAmbientLayer.style.zIndex = wantZ;
      cssAmbientLayer.style.left = `${wr.left}px`;
      cssAmbientLayer.style.top = `${wr.top}px`;
      cssAmbientLayer.style.width = `${wr.width}px`;
      cssAmbientLayer.style.height = `${wr.height}px`;
    };

    const destroyCssAmbientLayer = () => {
      if (cssAmbientLayer) { cssAmbientLayer.remove(); cssAmbientLayer = null; }
    };

    const ensureAmbientCanvas = () => {
      if (isCssAmbientMode) { ensureCssAmbientLayer(); return; }
      if (typeof spec.drawAmbient !== 'function' || typeof spec.resetAmbient !== 'function') return;
      const baseCount = spec.baseAmbientCount || 15;
      const lowMul = cachedLowSpec ? 0.5 : 1;
      const holidayMul = cachedHolidayYield ? 0.38 : 1;
      const wantCount = Math.min(160, Math.max(3, Math.round(baseCount * cachedDensity * lowMul * holidayMul)));
      const wantZ = cachedHolidayYield ? '18' : '42';
      if (!ambientCanvas || !ambientCanvas.isConnected) {
        ambientCanvas = api.markNode(document.createElement('canvas'));
        ambientCanvas.id = 'atk-ambient-canvas';
        ambientCanvas.className = 'atk-ambient-canvas';
        ambientCanvas.style.cssText = `position:fixed;display:none;pointer-events:none;z-index:${wantZ};transform:translateZ(0);will-change:transform;contain:strict;`;
        lastAmbZ = wantZ;
        wsL = -1; wsT = -1; wsW = 0; wsH = 0; wsVisible = false;
        document.body.appendChild(ambientCanvas);
        ambientCtx = ambientCanvas.getContext('2d', { alpha: true }) || ambientCanvas.getContext('2d');
        syncAmbientRect();
        particles = Array.from({ length: wantCount }, () => spec.resetAmbient({}, Math.max(wsW, 480), Math.max(wsH, 320), true));
      } else {
        if (lastAmbZ !== wantZ) { lastAmbZ = wantZ; ambientCanvas.style.zIndex = wantZ; }
        ambRectSyncCount += 1;
        if (!wsVisible || (ambRectSyncCount & 3) === 0) {
          syncAmbientRect();
        }
        if (particles.length !== wantCount) {
          if (particles.length > wantCount) { particles.length = wantCount; ambNeedFullClear = true; }
          while (particles.length < wantCount) particles.push(spec.resetAmbient({}, wsW, wsH, true));
        }
      }
    };

    const destroyAmbientCanvas = () => {
      destroyCssAmbientLayer();
      if (ambientCanvas) {
        try { ambientCanvas.width = 0; ambientCanvas.height = 0; } catch {}
        ambientCanvas.remove();
        ambientCanvas = null;
        ambientCtx = null;
      }
      particles = [];
      ambientAlpha = 0;
      wsVisible = false;
      wsL = -1; wsT = -1; lastAmbZ = '';
    };

    const positionEqEntry = (anchor, entry) => {
      if (!anchor || !anchor.isConnected) return false;
      const r = anchor.getBoundingClientRect();
      if (r.width < 120 || r.height < 20 || r.bottom <= 0 || r.top >= window.innerHeight) {
        if (entry.lastDisp !== 'none') {
          entry.lastDisp = 'none';
          entry.canvas.style.display = 'none';
        }
        return false;
      }
      const w = Math.max(120, Math.round(r.width - 20));
      const leftPx = Math.round(r.left + 10);
      const topPx = Math.max(4, Math.round(r.top - EQ_H + 3));
      const dpr = cachedLowSpec ? 1 : Math.min(window.devicePixelRatio || 1, 2.0);
      if (entry.lastDisp !== 'block') { entry.lastDisp = 'block'; entry.canvas.style.display = 'block'; }
      if (entry.lastL !== leftPx) { entry.lastL = leftPx; entry.canvas.style.left = `${leftPx}px`; }
      if (entry.lastT !== topPx) { entry.lastT = topPx; entry.canvas.style.top = `${topPx}px`; }
      if (entry.lastW !== w || entry.lastDpr !== dpr) {
        entry.lastW = w;
        entry.lastDpr = dpr;
        entry.canvas.style.width = `${w}px`;
        entry.canvas.style.height = `${EQ_H}px`;
        const pw = Math.max(1, Math.round(w * dpr));
        const ph = Math.max(1, Math.round(EQ_H * dpr));
        if (entry.canvas.width !== pw || entry.canvas.height !== ph) {
          entry.canvas.width = pw;
          entry.canvas.height = ph;
        }
        if (entry.ctx) {
          entry.ctx.imageSmoothingEnabled = true;
          entry.ctx.imageSmoothingQuality = 'medium';
          entry.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }
        entry.needFullClear = true;
      }
      entry.geomW = w;
      return true;
    };

    const ensureEqEntry = (anchor, now) => {
      let entry = eqPool.get(anchor);
      if (!entry || !entry.canvas.isConnected) {
        const cv = api.markNode(document.createElement('canvas'));
        cv.className = 'atk-eq-canvas';
        cv.setAttribute('aria-hidden', 'true');
        cv.style.cssText = 'position:fixed;display:none;pointer-events:none;z-index:45;transform:translateZ(0);will-change:transform;contain:strict;';
        document.body.appendChild(cv);
        const c2d = cv.getContext('2d', { alpha: true }) || cv.getContext('2d');
        entry = {
          canvas: cv,
          ctx: c2d,
          items: [],
          paradeX: -24,
          paradePhase: 0,
          prints: [],
          lastPrintX: -999,
          printStep: 0,
          geomW: 240,
          active: true,
          graceUntil: now + EQ_GRACE_MS,
          alpha: 0,
          dirtyBoxes: [],
          needFullClear: true,
          director: null,
        };
        eqPool.set(anchor, entry);
        positionEqEntry(anchor, entry);
        if (!isDirectorMode && !isParadeMode && typeof spec.resetEq === 'function') {
          const baseEq = spec.baseEqCount || 16;
          const wantCnt = Math.min(28, Math.max(5, Math.round(baseEq * cachedDensity)));
          entry.items = Array.from({ length: wantCnt }, () => spec.resetEq({}, entry.geomW, EQ_H, true));
        }
      } else {
        entry.active = true;
        entry.graceUntil = now + EQ_GRACE_MS;
        positionEqEntry(anchor, entry);
        if (!isDirectorMode && !isParadeMode && typeof spec.resetEq === 'function') {
          const baseEq = spec.baseEqCount || 16;
          const wantCnt = Math.min(28, Math.max(5, Math.round(baseEq * cachedDensity)));
          if (entry.items.length !== wantCnt) {
            if (entry.items.length > wantCnt) entry.items.length = wantCnt;
            while (entry.items.length < wantCnt) entry.items.push(spec.resetEq({}, entry.geomW, EQ_H, false));
          }
        }
      }
      return entry;
    };

    // 当工作态舞台自带地面/水体/草坪（drawStageBg 或 drawCustomDock）时，同步淡出底层静态 .atk-composer-top-art 避免双层重影
    const stageReplacesTopDecor = Boolean(
      (isDirectorMode && typeof spec.sceneDirector?.drawStageBg === 'function')
      || typeof spec.drawCustomDock === 'function'
    );
    const findTopArtForAnchor = (anchor) => {
      if (!anchor || !anchor.isConnected) return null;
      const direct = anchor.querySelector?.(':scope > .atk-composer-top-art');
      if (direct) return direct;
      const host = anchor.closest?.('[data-dtk-composer-host="1"]');
      if (host) return host.querySelector?.(':scope > .atk-composer-top-art') || null;
      return anchor.querySelector?.('.atk-composer-top-art') || null;
    };
    const restoreTopArtFade = (entry) => {
      if (!entry) return;
      const el = entry.topArtEl;
      if (el && el.isConnected && el.style.opacity !== '') el.style.opacity = '';
      entry.topArtEl = null;
      entry.lastTopArtOp = '';
    };
    const syncTopArtFade = (anchor, entry) => {
      if (!stageReplacesTopDecor) return;
      let el = entry.topArtEl;
      if (!el || !el.isConnected) {
        el = findTopArtForAnchor(anchor);
        entry.topArtEl = el;
        entry.lastTopArtOp = '';
      }
      if (!el) return;
      const opStr = entry.alpha <= 0.008 ? '' : Math.max(0, Math.min(1, 1 - entry.alpha)).toFixed(3);
      if (entry.lastTopArtOp !== opStr) {
        entry.lastTopArtOp = opStr;
        el.style.opacity = opStr;
      }
    };

    const removeEqEntry = (anchor, entry) => {
      restoreTopArtFade(entry);
      if (entry && entry.canvas) {
        try { entry.canvas.width = 0; entry.canvas.height = 0; } catch {}
        entry.canvas.remove();
      }
      eqPool.delete(anchor);
    };

    const clearEqPool = () => {
      for (const entry of eqPool.values()) {
        restoreTopArtFade(entry);
        if (entry.canvas) {
          try { entry.canvas.width = 0; entry.canvas.height = 0; } catch {}
          entry.canvas.remove();
        }
      }
      eqPool.clear();
      if (!window.__DTK_IS_STREAMING__ && document.documentElement) {
        document.documentElement.removeAttribute('data-dtk-streaming');
      }
    };

    const ensureLoopRunning = () => {
      if (disposed || document.hidden || rafId) return;
      if (Date.now() < switchPauseUntil) return;
      const needAmbient = !isCssAmbientMode && ((cachedWantAmbient && wsVisible) || ambientAlpha > 0.01);
      const needEq = dockCapable && eqPool.size > 0;
      if (needAmbient || needEq) {
        lastTs = 0;
        rafId = requestAnimationFrame(frame);
      }
    };

    const drawParadeSquad = (ctx, entry, w, spd) => {
      if (!cachedActorsOn) return;
      const actors = spec.parade;
      const spacing = spec.paradeSpacing || 34;
      const walkSpeed = (spec.paradeSpeed || 0.62) * spd;
      const lastActor = actors[actors.length - 1];
      const lastOffset = lastActor && lastActor.offset != null ? lastActor.offset : (actors.length - 1) * spacing;
      const squadSpan = lastOffset + 42;
      entry.paradeX += walkSpeed;
      entry.paradePhase += 0.085 * spd;
      if (entry.paradeX - squadSpan > w + 26) {
        entry.paradeX = -22;
        entry.lastPrintX = -999;
      }
      const fadeZone = 28;
      if (typeof spec.drawFootprint === 'function') {
        const tailX = entry.paradeX - lastOffset - 10;
        const stepGap = spec.footprintGap || 18;
        if (tailX > 6 && tailX < w - 6 && (entry.lastPrintX < -100 || tailX - entry.lastPrintX >= stepGap)) {
          entry.lastPrintX = tailX;
          entry.printStep = (entry.printStep || 0) + 1;
          entry.prints.push({
            x: tailX,
            y: GROUND_Y + (entry.printStep % 2 === 0 ? 1.2 : -1.2),
            life: 1.0,
            step: entry.printStep,
          });
          if (entry.prints.length > 16) entry.prints.shift();
        }
        for (let pi = entry.prints.length - 1; pi >= 0; pi -= 1) {
          const fp = entry.prints[pi];
          fp.life -= 0.011 * spd;
          if (fp.life <= 0.02) {
            entry.prints.splice(pi, 1);
            continue;
          }
          let fpEdge = 1;
          if (fp.x < fadeZone) fpEdge = smoothstep(fp.x / fadeZone);
          else if (fp.x > w - fadeZone) fpEdge = smoothstep((w - fp.x) / fadeZone);
          const fpLifeEase = fp.life * fp.life;
          const fpAlpha = fpLifeEase * 0.76 * fpEdge * entry.alpha;
          if (fpAlpha > 0.015) {
            const fpSpr = getFootprintSprite(cachedDark, fp.step, entry.lastDpr || 1);
            const fpScale = 0.82 + 0.18 * fp.life;
            const fw = FP_W * fpScale;
            const fh = FP_H * fpScale;
            const fx = Math.round(fp.x - fw * 0.5);
            const fy = Math.round(fp.y - fh * 0.5);
            ctx.globalAlpha = fpAlpha;
            ctx.drawImage(fpSpr, fx, fy, fw, fh);
            entry.dirtyBoxes.push(fx - 2, fy - 2, fw + 4, fh + 4);
          }
        }
      }
      for (let i = actors.length - 1; i >= 0; i -= 1) {
        const actor = actors[i];
        const offset = actor.offset != null ? actor.offset : (i * spacing);
        const ax = entry.paradeX - offset;
        if (ax < -28 || ax > w + 28) continue;
        let edgeAlpha = 1;
        if (ax < fadeZone) edgeAlpha = smoothstep((ax + 16) / (fadeZone + 16));
        else if (ax > w - fadeZone) edgeAlpha = smoothstep((w + 16 - ax) / (fadeZone + 16));
        const finalA = edgeAlpha * entry.alpha;
        if (finalA <= 0.015) continue;

        const phase = entry.paradePhase - i * 0.72;
        const bounceAmp = actor.bounce != null ? actor.bounce : (actor.float ? 3.2 : 2.6);
        const hopSin = Math.abs(Math.sin(phase));
        const hopY = actor.float
          ? -5 - Math.sin(phase) * bounceAmp
          : -hopSin * bounceAmp;
        const drawX = Math.round(ax);
        const drawY = Math.round(GROUND_Y + hopY);

        ctx.save();
        ctx.globalAlpha = finalA;
        ctx.translate(drawX, drawY);
        if (actor.tilt) {
          ctx.rotate(Math.sin(phase) * actor.tilt);
        }
        if (!actor.float && bounceAmp > 0.5) {
          const stretch = (hopSin - 0.45) * 0.055;
          ctx.scale(1 - stretch, 1 + stretch);
        }
        if (actor.directDraw) {
          actor.draw(ctx, phase, cachedDark, rrect);
        } else {
          const spr = getParadeSprite(i, actor, phase, cachedDark, entry.lastDpr || 1);
          ctx.drawImage(spr, -SPR_OX, -SPR_OY, SPR_W, SPR_H);
        }
        ctx.restore();
        entry.dirtyBoxes.push(drawX - SPR_OX - 6, drawY - SPR_OY - 6, SPR_W + 12, SPR_H + 12);
      }
      ctx.globalAlpha = 1;
    };

    // 多动作角色导演机（支持 1-3 角色全舞台任意位置互动、慢走/小跑/疾跑变速与丝滑加减速、双/三角色群戏剧本）
    let pendingForceScene = null;
    const pickPaceProfile = (forced) => {
      if (forced === 'dash') return { name: 'dash', mul: 1.04 + Math.random() * 0.20 };
      const r = Math.random();
      if (r < 0.45) return { name: 'stroll', mul: 0.42 + Math.random() * 0.12 };
      if (r < 0.86) return { name: 'trot', mul: 0.62 + Math.random() * 0.16 };
      return { name: 'dash', mul: 0.94 + Math.random() * 0.20 };
    };

    const spawnDirectorOuting = (st, w, forcedScene = null) => {
      const cfg = spec.sceneDirector;
      const pool = cfg.actors;
      const maxConc = Math.max(1, Math.min(3, Number(cfg.maxConcurrent) || 3, pool.length));
      const soloW = cfg.soloWeight != null ? Number(cfg.soloWeight) : 0.72;
      const duoW = cfg.duoWeight != null ? Number(cfg.duoWeight) : 0.20;

      let count = 1;
      let groupType = null;
      if (forcedScene === 'solo' || forcedScene === 'dash') {
        count = 1;
      } else if (forcedScene === 'meet' || forcedScene === 'toss') {
        count = Math.min(2, maxConc);
        groupType = forcedScene;
      } else if (forcedScene === 'party') {
        count = Math.min(3, maxConc);
        groupType = count >= 3 ? 'party' : 'meet';
      } else if (forcedScene === 'chase') {
        count = Math.min(2 + (Math.random() < 0.4 ? 1 : 0), maxConc);
        groupType = 'chase';
      } else {
        const roll = Math.random();
        if (maxConc >= 3 && roll > soloW + duoW) count = 3;
        else if (maxConc >= 2 && roll > soloW) count = 2;
      }

      const indices = pool.map((_, idx) => idx);
      if (count === 1 && pool.length > 1 && st.lastSoloIdx >= 0) {
        const filtered = indices.filter((i) => i !== st.lastSoloIdx);
        const picked = filtered[Math.floor(Math.random() * filtered.length)];
        st.lastSoloIdx = picked;
        indices.length = 0;
        indices.push(picked);
      } else {
        for (let i = indices.length - 1; i > 0; i -= 1) {
          const j = Math.floor(Math.random() * (i + 1));
          const tmp = indices[i]; indices[i] = indices[j]; indices[j] = tmp;
        }
        indices.length = count;
        if (count === 1 && indices.length > 0) st.lastSoloIdx = indices[0];
      }

      const gap = Number(cfg.spacing) || 46;
      const baseSpeed = Number(cfg.speed) || 0.96;
      const stopPool = Array.isArray(cfg.stopActions) && cfg.stopActions.length ? cfg.stopActions : ['look', 'hop', 'idle'];

      if (!groupType && count >= 2 && w > 220 && cfg.enableGroupEvents !== false) {
        if (count === 3) {
          groupType = Math.random() < 0.72 ? 'party' : 'chase';
        } else {
          const r = Math.random();
          groupType = r < 0.42 ? 'meet' : (r < 0.78 ? 'toss' : 'chase');
        }
      }

      const rawMeetX = Math.round(w * (0.14 + Math.random() * 0.72));
      const safePad = groupType === 'party' ? 76 : 56;
      const meetX = Math.max(safePad, Math.min(w - safePad, rawMeetX));
      const baseDir = (cfg.allowBidirectional !== false && Math.random() < 0.38) ? -1 : 1;
      const pace = pickPaceProfile(forcedScene === 'dash' ? 'dash' : null);

      if (groupType === 'meet' && count >= 2) {
        const approachMul = 0.78 + Math.random() * 0.30;
        st.group = { type: 'meet', phase: 'approach', timer: 0, meetX, durA: 1.7, durB: 2.0 };
        st.cast = indices.map((actorIdx, slot) => {
          const actor = pool[actorIdx];
          const dir = slot === 0 ? 1 : -1;
          const targetX = slot === 0 ? (meetX - 24) : (meetX + 24);
          const sp = (actor.speed || baseSpeed) * approachMul * (0.95 + Math.random() * 0.18);
          return {
            actor, actorIdx,
            x: dir === 1 ? -24 : (w + 24),
            dir, facing: dir,
            speed: sp, curSpeed: sp,
            state: 'enter', stateTimer: 0, phase: slot * 0.9,
            targetX, arrived: false,
            pauseX: -1e5, didPause: true, pauseAction: 'sniff', pauseDur: 0,
            burstX: -1e5, didBurst: true,
            done: false,
          };
        });
        return;
      }

      if (groupType === 'toss' && count >= 2) {
        const dir = baseDir;
        const approachMul = 0.78 + Math.random() * 0.28;
        st.group = { type: 'toss', phase: 'approach', timer: 0, meetX, dur: 3.7, dir };
        st.cast = indices.map((actorIdx, slot) => {
          const actor = pool[actorIdx];
          const targetX = slot === 0 ? (meetX + dir * 28) : (meetX - dir * 28);
          const sp = (actor.speed || baseSpeed) * approachMul * (slot === 0 ? 1.06 : 1.02);
          return {
            actor, actorIdx,
            x: dir === 1 ? (-24 - slot * (gap + 14)) : (w + 24 + slot * (gap + 14)),
            dir, facing: dir,
            speed: sp, curSpeed: sp,
            state: 'enter', stateTimer: 0, phase: slot * 0.8,
            targetX, arrived: false,
            pauseX: -1e5, didPause: true, pauseAction: 'dig', pauseDur: 0,
            burstX: -1e5, didBurst: true,
            done: false,
          };
        });
        return;
      }

      if (groupType === 'party' && count >= 3) {
        const approachMul = 0.82 + Math.random() * 0.28;
        st.group = { type: 'party', phase: 'approach', timer: 0, meetX, durA: 1.20, durB: 3.3 };
        const slotsCfg = [
          { dir: 1, startX: -24, targetX: meetX - 44, faceIn: 1 },
          { dir: -1, startX: w + 24, targetX: meetX + 44, faceIn: -1 },
          { dir: 1, startX: -76, targetX: meetX, faceIn: -1 },
        ];
        st.cast = indices.map((actorIdx, slot) => {
          const actor = pool[actorIdx];
          const sc = slotsCfg[slot] || slotsCfg[0];
          const sp = (actor.speed || baseSpeed) * approachMul * (slot === 2 ? 1.15 : 1.02);
          return {
            actor, actorIdx,
            x: sc.startX,
            dir: sc.dir, facing: sc.dir, faceIn: sc.faceIn,
            speed: sp, curSpeed: sp,
            state: 'enter', stateTimer: 0, phase: slot * 1.1,
            targetX: sc.targetX, arrived: false,
            pauseX: -1e5, didPause: true, pauseAction: 'hop', pauseDur: 0,
            burstX: -1e5, didBurst: true,
            done: false,
          };
        });
        return;
      }

      const isDashSolo = !groupType && pace.name === 'dash';
      st.group = groupType === 'chase' ? { type: 'chase', phase: 'run', timer: 0, triggerX: meetX, boosted: false } : null;
      st.cast = indices.map((actorIdx, slot) => {
        const actor = pool[actorIdx];
        const startX = baseDir === 1 ? (-24 - slot * gap) : (w + 24 + slot * gap);
        const willPause = !groupType && !isDashSolo && w > 200 && Math.random() < 0.62;
        const pauseX = willPause ? Math.max(46, Math.min(w - 46, Math.round(w * (0.12 + Math.random() * 0.76)))) : -1e5;
        const willBurst = !groupType && !isDashSolo && w > 240 && Math.random() < 0.35;
        const burstX = willBurst ? Math.round(w * (0.28 + Math.random() * 0.44)) : -1e5;
        const actorStops = Array.isArray(actor.actions) && actor.actions.length ? actor.actions : stopPool;
        const sp = (actor.speed || baseSpeed) * (groupType === 'chase' ? (0.88 + slot * 0.08) : pace.mul);
        return {
          actor, actorIdx,
          x: startX,
          dir: baseDir, facing: baseDir,
          speed: sp, curSpeed: sp,
          paceName: groupType ? 'chase' : pace.name,
          state: isDashSolo ? 'chase' : 'enter', stateTimer: 0, phase: slot * 0.85,
          pauseX, didPause: false,
          burstX, didBurst: false,
          pauseAction: actorStops[Math.floor(Math.random() * actorStops.length)],
          pauseDur: 1.7 + Math.random() * 1.4,
          done: false,
        };
      });
    };

    const drawDirectorScene = (ctx, entry, w, spd, isPrimaryDock = true) => {
      if (!entry.director) {
        entry.director = { cast: [], cooldown: 0, lastSoloIdx: -1, group: null };
        spawnDirectorOuting(entry.director, w, pendingForceScene);
        pendingForceScene = null;
      } else if (pendingForceScene) {
        spawnDirectorOuting(entry.director, w, pendingForceScene);
        pendingForceScene = null;
        entry.needFullClear = true;
      }
      const st = entry.director;
      const dtSec = spd * (16.67 / 1000);
      const stageDtSec = isPrimaryDock ? dtSec : 0;
      if (spec.sceneDirector.fullRedraw) entry.needFullClear = true;
      if (!cachedActorsOn) {
        if (st.cast.length > 0) entry.needFullClear = true;
        st.cast = [];
        st.group = null;
      }
      if (typeof spec.sceneDirector.drawStageBg === 'function' && entry.alpha > 0.02) {
        ctx.save();
        ctx.globalAlpha = entry.alpha;
        spec.sceneDirector.drawStageBg(ctx, w, EQ_H, GROUND_Y, stageDtSec, cachedDark, st.cast, st);
        ctx.restore();
      }
      if (!cachedActorsOn) {
        if (typeof spec.sceneDirector.drawStageFg === 'function' && entry.alpha > 0.02) {
          ctx.save();
          ctx.globalAlpha = entry.alpha;
          spec.sceneDirector.drawStageFg(ctx, w, EQ_H, GROUND_Y, stageDtSec, cachedDark, st.cast, st);
          ctx.restore();
        }
        ctx.globalAlpha = 1;
        return;
      }
      if (st.cast.length === 0) {
        st.cooldown -= dtSec;
        if (st.cooldown <= 0) spawnDirectorOuting(st, w);
        if (typeof spec.sceneDirector.drawStageFg === 'function' && entry.alpha > 0.02) {
          ctx.save();
          ctx.globalAlpha = entry.alpha;
          spec.sceneDirector.drawStageFg(ctx, w, EQ_H, GROUND_Y, stageDtSec, cachedDark, st.cast, st);
          ctx.restore();
        }
        return;
      }

      const g = st.group;
      if (g && (g.type === 'meet' || g.type === 'toss' || g.type === 'party')) {
        if (g.phase === 'approach') {
          let allArrived = true;
          for (let i = 0; i < st.cast.length; i += 1) {
            const c = st.cast[i];
            if (!c.arrived) {
              const dist = Math.abs(c.targetX - c.x);
              c.curSpeed = dist < 42 ? Math.max(0.35, c.speed * (dist / 42)) : c.speed;
              const reached = (c.dir === 1 && c.x >= c.targetX) || (c.dir === -1 && c.x <= c.targetX);
              if (reached) {
                c.x = c.targetX;
                c.curSpeed = 0;
                c.arrived = true;
                c.state = g.type === 'meet' ? 'sniff' : 'look';
                c.stateTimer = 0;
                if (g.type === 'toss' && i === 0) c.facing = -c.dir;
                if (g.type === 'party' && c.faceIn) c.facing = c.faceIn;
              } else {
                allArrived = false;
              }
            }
          }
          if (allArrived) {
            g.phase = 'actA';
            g.timer = 0;
            for (let i = 0; i < st.cast.length; i += 1) {
              const c = st.cast[i];
              c.stateTimer = 0;
              if (g.type === 'meet') c.state = 'sniff';
              else if (g.type === 'toss') c.state = i === 0 ? 'dig' : 'hop';
              else if (g.type === 'party') c.state = 'look';
            }
          }
        } else if (g.phase === 'actA') {
          g.timer += dtSec;
          if (g.type === 'meet' && g.timer >= g.durA) {
            g.phase = 'actB';
            g.timer = 0;
            for (const c of st.cast) { c.state = 'hop'; c.stateTimer = 0; }
          } else if (g.type === 'toss') {
            const beat = Math.floor(g.timer / 1.10) % 2;
            if (st.cast[0]) st.cast[0].state = beat === 0 ? 'dig' : 'hop';
            if (st.cast[1]) st.cast[1].state = beat === 0 ? 'hop' : 'dig';
            if (g.timer >= g.dur) {
              g.phase = 'depart';
              g.timer = 0;
              for (const c of st.cast) {
                c.dir = g.dir;
                c.facing = g.dir;
                c.state = 'chase';
                c.speed = Math.max(c.speed * 1.18, 0.98);
                c.curSpeed = 0.42;
                c.stateTimer = 0;
              }
            }
          } else if (g.type === 'party' && g.timer >= g.durA) {
            g.phase = 'actB';
            g.timer = 0;
            for (let i = 0; i < st.cast.length; i += 1) {
              st.cast[i].state = i === 1 ? 'dig' : 'hop';
              st.cast[i].stateTimer = 0;
            }
          }
        } else if (g.phase === 'actB') {
          g.timer += dtSec;
          if (g.type === 'party') {
            const beat = Math.floor(g.timer / 0.92) % 2;
            if (st.cast[0]) st.cast[0].state = beat === 0 ? 'hop' : 'dig';
            if (st.cast[1]) st.cast[1].state = beat === 0 ? 'dig' : 'hop';
            if (st.cast[2]) {
              st.cast[2].state = 'hop';
              st.cast[2].facing = beat === 0 ? 1 : -1;
            }
          }
          if (g.timer >= g.durB) {
            g.phase = 'depart';
            g.timer = 0;
            const togetherDir = Math.random() < 0.55 ? 1 : -1;
            for (let i = 0; i < st.cast.length; i += 1) {
              const c = st.cast[i];
              if (g.type === 'meet') {
                c.dir = Math.random() < 0.65 ? togetherDir : c.dir;
              } else if (g.type === 'party') {
                c.dir = i === 0 ? -1 : (i === 1 ? 1 : (Math.random() < 0.5 ? 1 : -1));
              }
              c.facing = c.dir;
              c.state = 'chase';
              c.speed = Math.max(c.speed * 1.18, 0.98);
              c.curSpeed = 0.42;
              c.stateTimer = 0;
            }
          }
        }
      } else if (g && g.type === 'chase' && !g.boosted && st.cast.length >= 2) {
        const leader = st.cast[0];
        if ((leader.dir === 1 && leader.x >= g.triggerX) || (leader.dir === -1 && leader.x <= g.triggerX)) {
          g.boosted = true;
          g.timer = 0;
          for (let i = 0; i < st.cast.length; i += 1) {
            const c = st.cast[i];
            c.state = 'chase';
            c.speed = Math.max(c.speed * (i === 0 ? 1.14 : 1.26), i === 0 ? 0.94 : 1.10);
            c.stateTimer = 0;
          }
        }
      } else if (g && g.type === 'chase' && g.boosted) {
        g.timer += dtSec;
      }

      const fadeZone = 28;
      let allDone = true;
      let minFxX = w;
      let maxFxX = 0;
      for (let i = st.cast.length - 1; i >= 0; i -= 1) {
        const c = st.cast[i];
        if (c.done) continue;
        allDone = false;
        c.stateTimer += dtSec;
        const inGroupHold = Boolean(g && (g.type === 'meet' || g.type === 'toss' || g.type === 'party') && (g.phase === 'actA' || g.phase === 'actB' || (g.phase === 'approach' && c.arrived)));
        const moving = !inGroupHold && (c.state === 'enter' || c.state === 'run' || c.state === 'chase' || c.state === 'exit');
        if (moving) {
          let targetSp = c.speed;
          if (!c.didPause && c.pauseX > 0) {
            const distP = Math.abs(c.pauseX - c.x);
            if (distP < 38) targetSp = Math.max(0.32, c.speed * (distP / 38));
          }
          c.curSpeed += (targetSp - (c.curSpeed || 0)) * Math.min(1, 0.14 * spd);
          c.x += c.dir * c.curSpeed * spd;
          c.phase += (0.030 + c.curSpeed * 0.085) * spd;

          if (c.state === 'enter' && ((c.dir === 1 && c.x > 16) || (c.dir === -1 && c.x < w - 16))) {
            c.state = (st.cast.length > 1 && i > 0) || c.paceName === 'dash' ? 'chase' : 'run';
            c.stateTimer = 0;
          }
          if (!c.didBurst && c.burstX > 0 && ((c.dir === 1 && c.x >= c.burstX) || (c.dir === -1 && c.x <= c.burstX))) {
            c.didBurst = true;
            c.speed = Math.max(c.speed * 1.26, 1.05);
            c.state = 'chase';
            c.didPause = true;
            c.stateTimer = 0;
          }
          if (c.wantShake && c.x > w * 0.14 && c.x < w * 0.86) {
            c.wantShake = false;
            c.curSpeed = 0;
            c.state = 'shake';
            c.pauseDur = 1.42;
            c.stateTimer = 0;
          } else if (!c.didPause && c.pauseX > 0 && ((c.dir === 1 && c.x >= c.pauseX) || (c.dir === -1 && c.x <= c.pauseX))) {
            c.didPause = true;
            c.curSpeed = 0;
            c.state = c.pauseAction;
            c.stateTimer = 0;
          }
          if ((c.dir === 1 && c.x > w + 34) || (c.dir === -1 && c.x < -34)) {
            c.done = true;
            continue;
          }
          if ((!g || g.phase === 'depart' || g.type === 'chase') && ((c.dir === 1 && c.x > w - 24) || (c.dir === -1 && c.x < 24))) {
            c.state = 'exit';
          }
        } else {
          c.curSpeed = 0;
          c.phase += (c.state === 'shake' ? 0.175 : (c.state === 'dig' || c.state === 'hop' ? 0.105 : 0.070)) * spd;
          if (!inGroupHold && c.stateTimer >= c.pauseDur) {
            if (Math.random() < 0.25) {
              c.speed = Math.max(c.speed * 1.20, 0.96);
              c.state = 'chase';
            } else {
              c.state = 'run';
            }
            c.curSpeed = 0.32;
            c.stateTimer = 0;
          }
        }

        if (c.x < -34 || c.x > w + 34) continue;
        if (c.x < minFxX) minFxX = c.x;
        if (c.x > maxFxX) maxFxX = c.x;
        let edgeAlpha = 1;
        if (c.x < fadeZone) edgeAlpha = smoothstep((c.x + 16) / (fadeZone + 16));
        else if (c.x > w - fadeZone) edgeAlpha = smoothstep((w + 16 - c.x) / (fadeZone + 16));
        const finalA = edgeAlpha * entry.alpha;
        if (finalA <= 0.015) continue;

        const actor = c.actor;
        const bounceAmp = moving ? (actor.bounce != null ? actor.bounce : 1.2) : (c.state === 'hop' ? 5.6 : 0);
        const hopSin = Math.abs(Math.sin(c.phase * (c.state === 'hop' ? 1.20 : 1)));
        const hopY = actor.float ? (-5 - Math.sin(c.phase) * bounceAmp) : (-hopSin * bounceAmp);
        const drawX = c.x;
        const drawY = GROUND_Y + hopY + (c.sinkY || 0);
        const faceDir = c.facing || c.dir;

        ctx.save();
        ctx.globalAlpha = finalA;
        ctx.translate(drawX, drawY);
        if (faceDir < 0 && actor.autoFlip !== false) ctx.scale(-1, 1);
        if (moving && actor.tilt) ctx.rotate(Math.sin(c.phase) * actor.tilt);
        if (typeof actor.drawAction === 'function') {
          actor.drawAction(ctx, c.state, c.phase, cachedDark, faceDir, rrect, c.stateTimer, c.curSpeed, c);
        } else if (typeof actor.draw === 'function') {
          actor.draw(ctx, c.phase, cachedDark, rrect);
        }
        ctx.restore();
        entry.dirtyBoxes.push(Math.floor(drawX) - SPR_OX - 18, Math.floor(drawY) - SPR_OY - 18, SPR_W + 36, SPR_H + 28);
      }

      if (g && typeof spec.sceneDirector.drawGroupFx === 'function' && entry.alpha > 0.02) {
        ctx.save();
        ctx.globalAlpha = entry.alpha;
        spec.sceneDirector.drawGroupFx(ctx, st.cast, g, GROUND_Y, cachedDark, rrect);
        ctx.restore();
        if (maxFxX >= minFxX) {
          entry.dirtyBoxes.push(Math.round(minFxX) - 48, 0, Math.round(maxFxX - minFxX) + 96, EQ_H);
        }
      }
      if (typeof spec.sceneDirector.drawStageFg === 'function' && entry.alpha > 0.02) {
        ctx.save();
        ctx.globalAlpha = entry.alpha;
        spec.sceneDirector.drawStageFg(ctx, w, EQ_H, GROUND_Y, stageDtSec, cachedDark, st.cast, st);
        ctx.restore();
      }

      ctx.globalAlpha = 1;
      if (allDone) {
        st.cast = [];
        st.group = null;
        const gapMin = Number(spec.sceneDirector.cooldownMin) || 0.4;
        const gapMax = Number(spec.sceneDirector.cooldownMax) || 1.2;
        st.cooldown = gapMin + Math.random() * Math.max(0, gapMax - gapMin);
      }
    };

    const frame = (ts) => {
      if (disposed || document.hidden) {
        rafId = 0;
        return;
      }
      try {
      const now = Date.now();
      if (now < switchPauseUntil) {
        rafId = 0;
        return;
      }
      const hasActiveDock = eqPool.size > 0;
      // 聚焦使用期原生匹配显示器刷新率（60/120/144/240Hz 零跳帧）；窗口失焦或低配模式自动降频至 ~32fps 省电省 CPU
      const minFrameMs = (cachedLowSpec || !windowFocused) ? 31 : (hasActiveDock ? 0 : 0);
      if (minFrameMs > 0 && lastTs && ts - lastTs < minFrameMs) {
        rafId = requestAnimationFrame(frame);
        return;
      }
      const rawGap = lastTs ? (ts - lastTs) : 16.67;
      const dt = lastTs ? Math.min(2.0, Math.max(0.06, rawGap / 16.67)) : 1;
      lastTs = ts;
      const spd = cachedSpeed * dt;
      tick += 0.02 * spd;

      // 1. 氛围飘落层缓进缓出（CSS 合成器模式下零 JS 逐帧开销）
      const targetAmb = (!isCssAmbientMode && cachedWantAmbient && wsVisible) ? 1 : 0;
      const stepAmb = dt * (targetAmb > ambientAlpha ? 0.045 : 0.055);
      if (ambientAlpha < targetAmb) ambientAlpha = Math.min(1, ambientAlpha + stepAmb);
      else if (ambientAlpha > targetAmb) ambientAlpha = Math.max(0, ambientAlpha - stepAmb);

      if (ambientAlpha > 0.008 && ambientCtx && ambientCanvas && wsVisible) {
        const w = wsW;
        const h = wsH;
        const invW = w > 0 ? (1 / w) : 0;
        const opacityScale = 0.20 + cachedOpacity * 0.80;
        const baseMul = ambientAlpha * opacityScale * (cachedDark ? 0.94 : 0.88) * (cachedHolidayYield ? 0.55 : 1);
        const hasStep = typeof spec.stepAmbient === 'function';
        const sc = lastAmbScale;
        ambientCtx.setTransform(sc, 0, 0, sc, 0, 0);
        if (ambNeedFullClear || particles.length > 56 || cachedScale > 2.0) {
          ambientCtx.clearRect(0, 0, w, h);
          ambNeedFullClear = false;
        } else {
          for (let i = 0; i < particles.length; i += 1) {
            const p = particles[i];
            if (p._pr > 0) {
              const rx = Math.max(0, p._px - p._pr);
              const ry = Math.max(0, p._py - p._pr);
              const rw = Math.min(w, p._px + p._pr) - rx;
              const rh = Math.min(h, p._py + p._pr) - ry;
              if (rw > 0 && rh > 0) ambientCtx.clearRect(rx, ry, rw, rh);
            }
          }
        }
        for (let i = 0; i < particles.length; i += 1) {
          const p = particles[i];
          if (!p._depth) {
            const tier = i % 3;
            p._depth = tier === 0 ? 0.74 : (tier === 1 ? 1.0 : 1.22);
            p._depthAlpha = tier === 0 ? 0.72 : (tier === 1 ? 1.0 : 1.12);
          }
          const dSpd = spd * (0.76 + 0.24 * p._depth);
          if (hasStep) {
            spec.stepAmbient(p, dSpd, tick, w, h);
          } else {
            p.x += (p.vx + Math.sin(tick + p.phase) * 0.28) * dSpd;
            p.y += p.vy * dSpd;
            p.rot += (p.vrot || 0) * dSpd;
          }
          const boundPad = Math.max(72, Math.ceil(32 * cachedScale));
          if (p.y > h + boundPad || p.x < -boundPad || p.x > w + boundPad) {
            spec.resetAmbient(p, w, h, false);
          }
          const nx = invW > 0 ? Math.abs(p.x * invW - 0.5) * 2 : 1;
          const edgeT = nx > 0.52 ? Math.min(1, (nx - 0.52) * 2.0833) : 0;
          const readZoneMul = 0.62 + 0.38 * edgeT * edgeT;
          const pAlpha = Math.min(1, (p.alpha || 0.36) * baseMul * readZoneMul * p._depthAlpha);
          if (pAlpha <= 0.015) { p._pr = 0; continue; }
          ambientCtx.globalAlpha = pAlpha;
          const dsc = sc * p._depth * cachedScale;
          if (p.rot) {
            const c = Math.cos(p.rot) * dsc;
            const s = Math.sin(p.rot) * dsc;
            ambientCtx.setTransform(c, s, -s, c, p.x * sc, p.y * sc);
          } else {
            ambientCtx.setTransform(dsc, 0, 0, dsc, p.x * sc, p.y * sc);
          }
          spec.drawAmbient(ambientCtx, p, cachedDark, rrect, dsc);
          p._px = Math.floor(p.x);
          p._py = Math.floor(p.y);
          p._pr = Math.ceil(((p.size > 4 ? p.size * 2.2 : (p.size || 1) * 32) * p._depth * cachedScale) + 10);
        }
        ambientCtx.setTransform(sc, 0, 0, sc, 0, 0);
        ambientCtx.globalAlpha = 1;
      } else if (!cachedWantAmbient && ambientAlpha <= 0.008 && ambientCanvas) {
        destroyAmbientCanvas();
      } else if (ambientAlpha <= 0.008 && !ambNeedFullClear && ambientCtx && ambientCanvas) {
        ambientCtx.setTransform(lastAmbScale, 0, 0, lastAmbScale, 0, 0);
        ambientCtx.clearRect(0, 0, wsW, wsH);
        ambNeedFullClear = true;
      }

      // 2. 多锚点顶边导演机 / 巡游 / 自定义草坪花海 / 跃出层
      // 固定以最宽的可见锚点为主舞台（同宽按挂载顺序），避免子 Agent 窄面板抢占主舞台坐标系
      let primaryDockEntry = null;
      let primaryDockW = -1;
      for (const [pAnchor, pEntry] of eqPool.entries()) {
        if (!pAnchor.isConnected || !pEntry.ctx || pEntry.canvas.style.display === 'none') continue;
        const pWant = cachedEqOn && (pEntry.active || now < pEntry.graceUntil);
        if (!pWant && pEntry.alpha <= 0.008) continue;
        const pw = pEntry.geomW || 0;
        if (pw > primaryDockW) {
          primaryDockW = pw;
          primaryDockEntry = pEntry;
        }
      }
      for (const [anchor, entry] of eqPool.entries()) {
        if (!anchor.isConnected) {
          removeEqEntry(anchor, entry);
          continue;
        }
        const wantThis = cachedEqOn && (entry.active || now < entry.graceUntil);
        const targetA = wantThis ? 1 : 0;
        const stepA = dt * (targetA > entry.alpha ? 0.065 : 0.045);
        if (entry.alpha < targetA) entry.alpha = Math.min(1, entry.alpha + stepA);
        else if (entry.alpha > targetA) entry.alpha = Math.max(0, entry.alpha - stepA);

        if (entry.alpha <= 0.008 && !wantThis) {
          removeEqEntry(anchor, entry);
          if (eqPool.size === 0 && !cachedEqOn && !cachedWantAmbient) syncPollTimer();
          continue;
        }
        syncTopArtFade(anchor, entry);
        entry._actorsOn = cachedActorsOn;
        entry._weatherOn = cachedWeatherOn;
        if (entry.ctx && entry.canvas.style.display !== 'none' && entry.alpha > 0.008) {
          const w = entry.geomW;
          if (isDirectorMode || isParadeMode) {
            if (entry.needFullClear) {
              entry.ctx.clearRect(0, 0, w, EQ_H);
              entry.needFullClear = false;
            } else if (entry.dirtyBoxes && entry.dirtyBoxes.length > 0) {
              const db = entry.dirtyBoxes;
              for (let bi = 0; bi < db.length; bi += 4) {
                const rx = Math.max(0, db[bi]);
                const ry = Math.max(0, db[bi + 1]);
                const rw = Math.min(w, db[bi] + db[bi + 2]) - rx;
                const rh = Math.min(EQ_H, db[bi + 1] + db[bi + 3]) - ry;
                if (rw > 0 && rh > 0) entry.ctx.clearRect(rx, ry, rw, rh);
              }
            }
            entry.dirtyBoxes.length = 0;
            const isPrimaryDock = primaryDockEntry ? (entry === primaryDockEntry) : true;
            if (isDirectorMode) drawDirectorScene(entry.ctx, entry, w, dt, isPrimaryDock);
            else drawParadeSquad(entry.ctx, entry, w, dt);
          } else if (typeof spec.drawCustomDock === 'function') {
            const isPrimaryDock = primaryDockEntry ? (entry === primaryDockEntry) : true;
            entry.ctx.clearRect(0, 0, w, EQ_H);
            spec.drawCustomDock(entry.ctx, entry, w, EQ_H, isPrimaryDock ? dt : 0, cachedDark);
          } else if (typeof spec.drawEq === 'function') {
            entry.ctx.clearRect(0, 0, w, EQ_H);
            const items = entry.items;
            const eqDt = dt * 0.55;
            for (let i = 0; i < items.length; i += 1) {
              const it = items[i];
              if (it.delay > 0) { it.delay -= eqDt; continue; }
              it.age = (it.age || 0) + eqDt;
              it.x += (it.vx + Math.sin(it.age * 0.14 + (it.phase || 0)) * 0.25 * (it.sway || 0.4)) * eqDt;
              it.y += it.vy * eqDt;
              it.vy += (it.g || 0.11) * eqDt;
              it.rot += (it.vrot || 0) * eqDt;
              const maxA = it.maxAlpha || it.alpha || 0.85;
              let pAlpha = maxA;
              if (it.age < 4.5) pAlpha = (it.age / 4.5) * maxA;
              else if (it.vy > 0 && it.y > EQ_H * 0.62) {
                pAlpha = Math.max(0, maxA * (1 - (it.y - EQ_H * 0.62) / (EQ_H * 0.38)));
              }
              if (it.y > EQ_H + 8 || it.x < -16 || it.x > w + 16) {
                spec.resetEq(it, w, EQ_H, false);
                continue;
              }
              const alpha = Math.max(0, Math.min(1, pAlpha * entry.alpha));
              if (alpha > 0.015) {
                const eqDpr = entry.lastDpr || 1;
                entry.ctx.globalAlpha = alpha;
                if (it.rot) {
                  const c = Math.cos(it.rot) * eqDpr;
                  const sn = Math.sin(it.rot) * eqDpr;
                  entry.ctx.setTransform(c, sn, -sn, c, it.x * eqDpr, it.y * eqDpr);
                } else {
                  entry.ctx.setTransform(eqDpr, 0, 0, eqDpr, it.x * eqDpr, it.y * eqDpr);
                }
                spec.drawEq(entry.ctx, it, cachedDark, rrect);
              }
            }
            const eqDprEnd = entry.lastDpr || 1;
            entry.ctx.setTransform(eqDprEnd, 0, 0, eqDprEnd, 0, 0);
            entry.ctx.globalAlpha = 1;
          }
        }
      }

      consecutiveFrameErrors = 0;
      const keepRunning = (!isCssAmbientMode && ((cachedWantAmbient && wsVisible) || ambientAlpha > 0.01)) || eqPool.size > 0;
      if (keepRunning) {
        rafId = requestAnimationFrame(frame);
      } else {
        rafId = 0;
      }
      } catch (_) {
        consecutiveFrameErrors += 1;
        if (consecutiveFrameErrors >= 5 || disposed) {
          rafId = 0;
        } else {
          rafId = requestAnimationFrame(frame);
        }
      }
    };

    const sync = () => {
      if (disposed || (typeof document !== 'undefined' && document.hidden)) return;
      const now = Date.now();
      const reduced = isReducedMotion();
      cachedLowSpec = Boolean(api.getSetting('lowSpecMode'));
      // DSH 没有官方节日全屏特效，不需要避让
      cachedHolidayYield = false;
      cachedWantAmbient = ambientCapable && api.getSetting('ambientFx') && !reduced;
      cachedEqOn = dockCapable && api.getSetting('eqDock') && !reduced;
      cachedActorsOn = api.getSetting('stageActors') !== false;
      cachedWeatherOn = api.getSetting('stageWeather') !== false;
      cachedDensity = typeof api.getAmbientDensity === 'function' ? api.getAmbientDensity() : 2.5;
      const nextScale = typeof api.getAmbientScale === 'function' ? api.getAmbientScale() : 2.5;
      if (Math.abs(nextScale - cachedScale) > 0.01) ambNeedFullClear = true;
      cachedScale = nextScale;
      cachedSpeed = typeof api.getAmbientSpeed === 'function' ? api.getAmbientSpeed() : 1.0;
      cachedOpacity = typeof api.getAmbientOpacity === 'function' ? api.getAmbientOpacity() : 0.6;
      cachedDark = document.documentElement?.getAttribute('data-dtk-mode') === 'dark';

      if (cachedWantAmbient) {
        ensureAmbientCanvas();
      } else if (ambientCanvas || cssAmbientLayer) {
        destroyAmbientCanvas();
      }

      const workingList = cachedEqOn ? findWorkingComposers() : [];
      const workingSet = new Set(workingList);
      for (const anchor of workingList) {
        ensureEqEntry(anchor, now);
      }
      for (const [anchor, entry] of eqPool.entries()) {
        if (!workingSet.has(anchor)) {
          entry.active = false;
          if (!anchor.isConnected) {
            removeEqEntry(anchor, entry);
          } else {
            positionEqEntry(anchor, entry);
          }
        }
      }

      const isStreamingNow = workingList.length > 0;
      if (cachedEqOn) {
        if (isStreamingNow && !wasStreaming) {
          if (document.documentElement && document.documentElement.getAttribute('data-dtk-streaming') !== '1') {
            document.documentElement.setAttribute('data-dtk-streaming', '1');
          }
        } else if (!isStreamingNow && wasStreaming) {
          if (!window.__DTK_IS_STREAMING__ && document.documentElement) {
            document.documentElement.removeAttribute('data-dtk-streaming');
          }
        }
        wasStreaming = isStreamingNow;
      } else {
        wasStreaming = false;
      }

      if (typeof spec.onSyncExtra === 'function') {
        try { spec.onSyncExtra(api); } catch {}
      }

      if ((isCssAmbientMode || (!(cachedWantAmbient && wsVisible) && ambientAlpha <= 0.01)) && eqPool.size === 0 && rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      bindWorkspaceResizeObserver();
      ensureLoopRunning();
      syncPollTimer();
    };

    const syncPollTimer = () => {
      const needPoll = !disposed && !document.hidden && (((cachedWantAmbient || cachedEqOn) && wsVisible) || eqPool.size > 0 || ambientAlpha > 0.01);
      if (needPoll && !pollTimer) {
        pollTimer = setInterval(sync, 2500);
      } else if (!needPoll && pollTimer) {
        clearInterval(pollTimer);
        pollTimer = 0;
      }
    };

    const onVisibility = () => {
      if (disposed) return;
      lastTs = 0;
      windowFocused = !document.hidden && (typeof document.hasFocus === 'function' ? document.hasFocus() : true);
      if (document.hidden) {
        if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
        syncPollTimer();
      } else {
        if (ambientCanvas) syncAmbientRect();
        sync();
      }
    };
    const onFocus = () => { windowFocused = true; ensureLoopRunning(); };
    const onBlur = () => { windowFocused = false; };

    const onResize = () => {
      if (disposed) return;
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        resizeTimer = 0;
        if (disposed || document.hidden) return;
        if (ambientCanvas) syncAmbientRect();
        for (const [anchor, entry] of eqPool.entries()) positionEqEntry(anchor, entry);
        if (!wsVisible && (cachedWantAmbient || cachedEqOn)) sync();
      }, 120);
    };

    let resizeObs = null;
    let observedWsEl = null;
    const bindWorkspaceResizeObserver = () => {
      if (typeof ResizeObserver !== 'function') return;
      const target = document.querySelector('[data-testid="conversation-view"]') || document.querySelector(COMPOSER_SEL);
      if (target === observedWsEl) return;
      if (resizeObs) { try { resizeObs.disconnect(); } catch {} }
      observedWsEl = target || null;
      if (observedWsEl) {
        resizeObs = new ResizeObserver(() => {
          if (!disposed && !document.hidden) onResize();
        });
        try { resizeObs.observe(observedWsEl); } catch {}
      }
    };

    window.addEventListener('resize', onResize, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);
    window.addEventListener('blur', onBlur);

    const refreshFn = (opts) => {
      if (disposed) return;
      if (opts && opts.forceScene) { pendingForceScene = opts.forceScene; }
      if (opts && opts.workspaceVisibleChanged) {
        if (ambientCanvas) syncAmbientRect();
        else if (isCssAmbientMode) ensureCssAmbientLayer();
        else wsVisible = Boolean(getMainWorkspaceRect());
      }
      if (opts && typeof spec.onRefreshOpts === 'function') { try { spec.onRefreshOpts(opts); } catch {} }
      if (opts && opts.conversationChanged) {
        clearEqPool();
        wasStreaming = false;
        ambientAlpha = 0;
        ambNeedFullClear = true; if (ambientCtx && ambientCanvas) ambientCtx.clearRect(0, 0, wsW, wsH);
        if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
        switchPauseUntil = Date.now() + 220;
        if (switchResumeTimer) clearTimeout(switchResumeTimer);
        switchResumeTimer = setTimeout(() => {
          switchResumeTimer = 0;
          if (!disposed) {
            if (ambientCanvas) {
              syncAmbientRect();
              if (wsW > 0 && wsH > 0) {
                particles = particles.map(() => spec.resetAmbient({}, wsW, wsH, true));
              }
            }
            sync();
          }
        }, 230);
        return;
      }
      if ((!opts || !opts.__fromApplyAll) && typeof api.syncFeatureSettings === 'function') {
        try { api.syncFeatureSettings(); } catch {}
      }
      sync();
    };
    const prevRefreshFn = window.__ATK_EXTRAS_REFRESH__;
    window.__ATK_EXTRAS_REFRESH__ = refreshFn;

    const onReducedMotion = (e) => {
      cachedReducedMotion = Boolean(e && e.matches);
      if (!disposed) sync();
    };
    if (rmMqRef) {
      cachedReducedMotion = Boolean(rmMqRef.matches);
      if (typeof rmMqRef.addEventListener === 'function') {
        try { rmMqRef.addEventListener('change', onReducedMotion); } catch {}
      } else if (typeof rmMqRef.addListener === 'function') {
        try { rmMqRef.addListener(onReducedMotion); } catch {}
      }
    }

    const disposeEngine = () => {
      if (disposed) return;
      disposed = true;
      if (rmMqRef) {
        if (typeof rmMqRef.removeEventListener === 'function') {
          try { rmMqRef.removeEventListener('change', onReducedMotion); } catch {}
        } else if (typeof rmMqRef.removeListener === 'function') {
          try { rmMqRef.removeListener(onReducedMotion); } catch {}
        }
      }
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      if (pollTimer) { clearInterval(pollTimer); pollTimer = 0; }
      if (switchResumeTimer) { clearTimeout(switchResumeTimer); switchResumeTimer = 0; }
      if (resizeTimer) { clearTimeout(resizeTimer); resizeTimer = 0; }
      if (resizeObs) { try { resizeObs.disconnect(); } catch {} resizeObs = null; observedWsEl = null; }
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('blur', onBlur);
      destroyAmbientCanvas();
      clearEqPool();
      clearParadeSpriteCache();
      if (typeof spec.onDisposeExtra === 'function') {
        try { spec.onDisposeExtra(); } catch {}
      }
      if (window.__ATK_EXTRAS_REFRESH__ === refreshFn) {
        if (typeof prevRefreshFn === 'function') window.__ATK_EXTRAS_REFRESH__ = prevRefreshFn;
        else delete window.__ATK_EXTRAS_REFRESH__;
      }
      if (activeEngineDispose === disposeEngine) activeEngineDispose = null;
    };

    try {
      sync();
    } catch (mountErr) {
      disposeEngine();
      throw mountErr;
    }

    activeEngineDispose = disposeEngine;
    return disposeEngine;
  };


  const mountPair = (api, ambientFactory, stageFactory) => {
    if (!api || !api.IS_TOP_WINDOW || !document.body) return null;
    if (!ambientFactory && !stageFactory) {
      if (typeof activeEngineDispose === 'function') {
        try { activeEngineDispose(); } catch {}
        activeEngineDispose = null;
      }
      return null;
    }
    if (ambientFactory && ambientFactory === stageFactory) {
      return ambientFactory(api);
    }
    const captureOne = (factory) => {
      if (typeof factory !== 'function') return null;
      const box = { spec: null };
      const prev = captureSpecTarget;
      captureSpecTarget = box;
      try {
        factory(api);
      } catch {
      } finally {
        captureSpecTarget = prev;
      }
      return box.spec;
    };
    const ambSpec = captureOne(ambientFactory);
    const stgSpec = captureOne(stageFactory);
    if (!ambSpec && !stgSpec) {
      if (typeof activeEngineDispose === 'function') {
        try { activeEngineDispose(); } catch {}
        activeEngineDispose = null;
      }
      return null;
    }
    const combined = {};
    if (ambSpec) {
      combined.kind = ambSpec.kind || 'mixed';
      if (ambSpec.baseAmbientCount !== undefined) combined.baseAmbientCount = ambSpec.baseAmbientCount;
      if (typeof ambSpec.resetAmbient === 'function') combined.resetAmbient = ambSpec.resetAmbient;
      if (typeof ambSpec.stepAmbient === 'function') combined.stepAmbient = ambSpec.stepAmbient;
      if (typeof ambSpec.drawAmbient === 'function') combined.drawAmbient = ambSpec.drawAmbient;
      if (ambSpec.cssAmbient) combined.cssAmbient = ambSpec.cssAmbient;
    }
    if (stgSpec) {
      if (!combined.kind) combined.kind = stgSpec.kind || 'mixed';
      const stageKeys = [
        'sceneDirector', 'parade', 'paradeHeight', 'paradeSlots', 'paradePeriod',
        'paradeSpacing', 'paradeSpeed', 'drawFootprint', 'footprintGap',
        'eqHeight', 'baseEqCount', 'resetEq', 'drawEq', 'drawCustomDock'
      ];
      for (let i = 0; i < stageKeys.length; i += 1) {
        const k = stageKeys[i];
        if (stgSpec[k] !== undefined) combined[k] = stgSpec[k];
      }
    }
    const hookSpecs = [];
    if (ambSpec) hookSpecs.push(ambSpec);
    if (stgSpec && stgSpec !== ambSpec) hookSpecs.push(stgSpec);
    combined.onSyncExtra = (a) => {
      for (let i = 0; i < hookSpecs.length; i += 1) {
        if (typeof hookSpecs[i].onSyncExtra === 'function') { try { hookSpecs[i].onSyncExtra(a); } catch {} }
      }
    };
    combined.onRefreshOpts = (o) => {
      for (let i = 0; i < hookSpecs.length; i += 1) {
        if (typeof hookSpecs[i].onRefreshOpts === 'function') { try { hookSpecs[i].onRefreshOpts(o); } catch {} }
      }
    };
    combined.onDisposeExtra = () => {
      for (let i = 0; i < hookSpecs.length; i += 1) {
        if (typeof hookSpecs[i].onDisposeExtra === 'function') { try { hookSpecs[i].onDisposeExtra(); } catch {} }
      }
    };
    return mount(api, combined);
  };

  /**
   * 原生蓝鲸主题专属动效（DeepSeek 蓝鲸）：
   * - 全屏氛围：清透深海微气泡缓缓上浮 + 柔蓝星芒微光，干净不遮字
   * - 输入框顶边动态舞台：蓝海潮汐波纹 + 蓝鲸悠然巡游/跃水喷泉 + 伴游小鲸鱼
   */
  const createNativeWhaleExtras = (api) => {
    // 原生深蓝仅保留纯净三层景深深海蓝气泡（无星光、无顶边舞台动效）
    return mount(api, {
      kind: 'native',
      baseAmbientCount: 28,
      resetAmbient: (n, w, h, randomY) => {
        const safeW = (w && w > 0) ? w : 1200;
        const safeH = (h && h > 0) ? h : 900;
        const layer = Math.random() < 0.34 ? 0 : (Math.random() < 0.72 ? 1 : 2);
        n._w = safeW;
        n._h = safeH;
        n.layer = layer;
        n.x = 18 + Math.random() * Math.max(60, safeW - 36);
        n.y = randomY ? Math.random() * safeH : (safeH + 14 + Math.random() * 48);
        n.vx = (Math.random() - 0.5) * 0.22;
        n.vy = -(0.38 + layer * 0.26 + Math.random() * 0.25);
        n.phase = Math.random() * Math.PI * 2;
        n.swayFreq = 0.7 + Math.random() * 0.7;
        n.rot = 0;
        n.vrot = 0;
        n.r = layer === 0 ? (2.4 + Math.random() * 1.6) : layer === 1 ? (4.0 + Math.random() * 2.4) : (6.0 + Math.random() * 3.0);
        n.size = n.r / 8;
        n.alpha = layer === 0 ? 0.34 : layer === 1 ? 0.48 : 0.62;
        return n;
      },
      stepAmbient: (p, dSpd, tick, w, h) => {
        const curW = (w && w > 0) ? w : (p._w || 1200);
        const curH = (h && h > 0) ? h : (p._h || 900);
        if (p._h && p._h > 0 && Math.abs(curH - p._h) > 2) {
          p.y = Math.max(-28, Math.min(curH + 40, (p.y / p._h) * curH));
          p._h = curH;
        } else if (!p._h) {
          p._h = curH;
        }
        if (p._w && p._w > 0 && Math.abs(curW - p._w) > 2) {
          p.x = Math.max(12, Math.min(curW - 12, (p.x / p._w) * curW));
          p._w = curW;
        } else if (!p._w) {
          p._w = curW;
        }
        p.x += (p.vx + Math.sin(tick * (p.swayFreq || 1) + p.phase) * 0.36) * dSpd;
        p.y += p.vy * dSpd;
        if (p.y < -30) {
          p.y = curH + 14 + Math.random() * 48;
          p.x = 18 + Math.random() * Math.max(60, curW - 36);
        }
      },
      drawAmbient: (ctx, p, dark) => {
        const r = p.r || 4;
        const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
        if (dark) {
          g.addColorStop(0, 'rgba(219, 234, 254, 0.48)');
          g.addColorStop(0.65, 'rgba(92, 124, 250, 0.18)');
          g.addColorStop(1, 'rgba(59, 91, 219, 0.42)');
        } else {
          g.addColorStop(0, 'rgba(255, 255, 255, 0.88)');
          g.addColorStop(0.65, 'rgba(59, 91, 219, 0.14)');
          g.addColorStop(1, 'rgba(30, 58, 138, 0.34)');
        }
        ctx.fillStyle = g;
        ctx.strokeStyle = dark ? 'rgba(145, 167, 255, 0.62)' : 'rgba(30, 58, 138, 0.48)';
        ctx.lineWidth = p.layer === 2 ? 1.05 : 0.85;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(-r * 0.34, -r * 0.34, Math.max(0.65, r * 0.24), 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
      },
      stage: null
    });
  };

  window.__ATK_AMBIENT_ENGINE__ = { mount, mountPair, createNativeWhaleExtras, rrect, createAtlas };
})();
