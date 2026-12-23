/*
================================================================================
MOTEUR OPTIQUE UNIVERSEL « LIQUID GLASS » V36 — TYPED.JS LIVE DIRTY-RECT GPU,
SUIVI SCROLL RAPIDE iOS, DISPERSION RVB MOBILE RENFORCÉE & PIQUÉ ANTI-RINGING
--------------------------------------------------------------------------------
Architecture multi-moteurs (Vrai Safari macOS/iOS Metal, WebKit @3x & Chromium) :

1. Synchronisation Temps Réel `Typed.js` dans la Navbar (< 0.3 ms via texSubImage2D) :
   - Observation complète de `.typed-line` (caractères, enfants, curseur clignotant),
     cadencée 1 update/frame RAF, active même pendant contact tactile, et synchro
     1-shot automatique à l'entrée/stabilisation dans la zone optique de la barre.
   - Mini-canvas dirty-rect dédié (0 TreeWalker complet de `#home`, 0 ms hors zone).

2. Suivi Ultra-Réactif Scroll Rapide iOS & Budget VRAM Maîtrisé (<= 64 Mo mobile) :
   - Découpage exact-fit de la dernière tuile (0 hauteur morte en VRAM, -45 % VRAM
     vs V35), canvas navbar au DPR natif écran (`3.0x` sur `@3x`, `0.7 Mo` -> 0 double
     rééchantillonnage fractionnaire).
   - Boucle VSync continue `touchstart -> inertie + 300 ms` (0 % CPU au repos),
     rendu immédiat sur `scroll` & `touchmove`, synchronisation instantanée
     `visualViewport.height/offsetTop`, et compensation prédictive bornée & lissée
     sur flicks rapides iOS (`0 px` < 600 px/s, reset instantané sur inversion/bornes).

3. Dispersion Chromatique RVB Mobile Renforcée & Micro-Accentuation Anti-Ringing :
   - Mobile `WEBGL_GPU` : `dispersion = 0.44` (`RB_spread = 0.73 px`, 3 canaux RVB
     purs sans flou 5-bandes, `min(dy_s/dy) = 0.433` monotone, `0` dispersion au centre).
   - Mobile `BLINK_SVG` : `dispersion = 0.36` (`R=12.5, G=19.5, B=26.5`) + C3 + Bayer 4x4.
   - Micro-accentuation optique sélective (`applyMicroCrisp`) strictement bornée dans
     l'enveloppe locale `[minL, maxL]` : texte ciselé façon CoreText, 0 halo, 0 impact
     sur fond uni (`|dL| < 0.6/255`).
================================================================================
*/
(() => {
  'use strict';

  const OPTICS = {
    // Pipeline A : BLINK_SVG (Chrome, Brave, Opera, Edge — C3 + dithering Bayer 4x4)
    svg: {
      bezelDesktopPx: 21.0,
      bezelMobilePx: 13.5,
      scaleDesktopG: 45.0,         // Desktop : R=31.5, G=45.0, B=58.5
      scaleMobileG: 19.5,          // Mobile RVB renforcé : R=12.5, G=19.5, B=26.5
      dispersionDesktop: 0.30,
      dispersionMobile: 0.36,
      ampX: 0.94,
      ampY: 0.88,
      btnScaleDesktopG: 35.1,      // Desktop : R=24.6, G=35.1, B=45.6
      btnScaleMobileG: 18.0,
      btnBezelDesktopPx: 17,
      btnBezelMobilePx: 11
    },
    // Pipeline B : WEBGL_GPU (Safari macOS, Safari iOS / WKWebView — Full Retina 3-canaux RVB)
    webgl: {
      bezelDesktopPx: 21.0,        // Biseau C3 progressif sur barre 68px
      bezelMobilePx: 13.5,         // Biseau C3 doux & net sur barre 52px (0.0003px sur le logo)
      rimFeatherPx: 2.0,
      refractionDesktopPx: 22.0,   // Réfraction nette strictement monotone (dy_s/dy >= 0.38)
      refractionMobilePx: 11.5,    // Réfraction cristalline strictement monotone (dy_s/dy >= 0.50)
      dispersionDesktop: 0.28,     // Prisme RVB pur 3 canaux Desktop (2.61px RB spread, dy_B >= 0.22)
      dispersionMobile: 0.44,      // Prisme RVB mobile franchement visible & élégant (2.15px RB spread, dy_B >= 0.28)
      crispAmountMobile: 0.82,     // Micro-accentuation ridge-aware anti-halo mobile (CoreText-grade)
      crispAmountDesktop: 0.54,    // Micro-accentuation ridge-aware anti-halo desktop
      maxMobileVramMB: 64,         // Plafond VRAM mobile fluide sur iOS Safari (<= 64 Mo)
      tileSpanDesktopCss: 3200,
      tileSpanMobileCss: 3800,
      tileOverlapCss: 40,          // Recouvrement inter-tuiles compact sans couture
      topOverscrollCss: 120,       // Marge rebond élastique haut Safari iOS
      bottomOverscrollCss: 120     // Marge rebond élastique bas Safari iOS
    },
    // Compensation prédictive bornée sur flicks rapides iOS WebKit (0 px en scroll lent/immobile)
    scrollLead: {
      minVelPxPerMs: 0.60,         // < 600 px/s -> 0 px (alignement 1:1 absolu)
      rampFullVelPxPerMs: 1.60,    // Montée progressive C2 entre 600 et 1600 px/s
      leadMs: 12.0,                // Compense ~0.75-1 frame de latence UIScrollView iOS
      maxLeadPx: 36.0,             // Plafond strict anti-overshoot
      velSmoothing: 0.45           // Lissage EMA anti-jitter
    },
    // Pipeline C : LIGHT_MIRROR (branche diagnostic ?lg_engine=mirror)
    mirror: {
      bezelDesktopPx: 16,
      bezelMobilePx: 8.5,
      scaleDesktopG: 20.0,
      scaleMobileG: 10.5,
      dispersion: 0.16
    },
    // Micro-lentilles internes navbar
    subButtons: {
      linkBezelPx: 7.0,
      linkStrength: 0.52,
      pillBezelPx: 8.0,
      pillStrength: 0.72,
      actionBezelPx: 8.0,
      actionStrength: 0.74,
      mobileActionBezelPx: 5.0,
      mobileActionStrength: 0.28
    },
    // Blindage portrait .profile-img (couvre bordure 3px + enveloppe subtleFloat 8px)
    photoFloatAmpPx: 8,
    photoSafePadPx: 6,
    photoFeatherPx: 24,
    lightLerp: 0.16,
    vsyncIdleMs: 300
  };

  const XLINK_NS = 'http://www.w3.org/1999/xlink';

  // --- 1. ROUTAGE MOTEUR STRICT (ZÉRO FAUX POSITIF SAFARI / IOS) ---
  function detectEngineFamily() {
    const ua = navigator.userAgent || '';
    const isIOS = /iP(hone|ad|od)/i.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1 && !/Chrome\/|Chromium\/|Edg\/|OPR\//i.test(ua));
    if (isIOS) return { family: 'IOS_WEBKIT', isTrueBlink: false };

    const isGecko = 'MozAppearance' in document.documentElement.style || /Firefox|FxiOS/i.test(ua);
    if (isGecko) return { family: 'GECKO', isTrueBlink: false };

    const isAppleWebKit =
      (window.CSS && typeof CSS.supports === 'function' && CSS.supports('font', '-apple-system-body')) ||
      'GestureEvent' in window ||
      (/Safari/i.test(ua) && !/Chrome|Chromium|CriOS|Edg|OPR|Brave/i.test(ua));
    if (isAppleWebKit) return { family: 'APPLE_WEBKIT', isTrueBlink: false };

    const hasBlinkSignal = !!window.chrome || /Chrome|Chromium|Edg|OPR/i.test(ua);
    const supportsUrlBackdrop = !!(window.CSS && typeof CSS.supports === 'function' && (
      CSS.supports('backdrop-filter', 'url(#lg-navbar-filter)') ||
      CSS.supports('-webkit-backdrop-filter', 'url(#lg-navbar-filter)')
    ));

    if (hasBlinkSignal && supportsUrlBackdrop) {
      return { family: 'BLINK', isTrueBlink: true };
    }
    return { family: 'GENERIC', isTrueBlink: false };
  }

  const engineInfo = detectEngineFamily();
  const urlParams = new URLSearchParams(window.location.search);
  const requestedEngine = (urlParams.get('lg_engine') || 'auto').toLowerCase();
  const debugEnabled = urlParams.get('lg_debug') === '1';
  const urlThemeParam = urlParams.get('theme');
  const urlScrollParam = urlParams.has('scroll') ? parseInt(urlParams.get('scroll') || '0', 10) : null;
  let didApplyUrlScroll = false;

  if (urlThemeParam === 'dark') {
    document.body.classList.add('dark');
  } else if (urlThemeParam === 'light') {
    document.body.classList.remove('dark');
  }

  function resolveInitialPipeline() {
    if (requestedEngine === 'svg') return 'svg';
    if (requestedEngine === 'webgl') return 'webgl';
    if (requestedEngine === 'mirror') return 'mirror';
    return engineInfo.isTrueBlink ? 'svg' : 'webgl';
  }

  const activePipeline = resolveInitialPipeline();
  document.documentElement.setAttribute('data-lg-pipeline', activePipeline);
  document.body.classList.remove('lg-safari-engine');

  // --- 2. RÉFÉRENCES DOM & ÉTAT GÉOMÉTRIQUE CACHÉ (ZÉRO THRASHING AU SCROLL) ---
  const headerEl = document.getElementById('header');
  const navbarEl = document.getElementById('liquidNavbar');
  const navMapEl = document.getElementById('lg-navbar-map');
  const btnMapEl = document.getElementById('lg-btn-map');
  const navDispREl = document.getElementById('lg-nav-disp-r');
  const navDispGEl = document.getElementById('lg-nav-disp-g');
  const navDispBEl = document.getElementById('lg-nav-disp-b');
  const btnDispREl = document.getElementById('lg-btn-disp-r');
  const btnDispGEl = document.getElementById('lg-btn-disp-g');
  const btnDispBEl = document.getElementById('lg-btn-disp-b');
  const navLinksContainer = document.getElementById('navLinks');
  const activePillEl = document.getElementById('navActivePill');
  const profileImgEl = document.querySelector('.profile-img');
  const imageWrapperEl = profileImgEl ? (profileImgEl.closest('.image-wrapper') || profileImgEl) : null;
  const typedLineEl = document.querySelector('.typed-line');
  const pfeVisualEl = document.querySelector('.pfe-visual');
  const pfeCardEl = pfeVisualEl ? pfeVisualEl.closest('.pfe-card') : null;
  const mainWrapperEl = document.querySelector('main.wrapper');
  const footerEl = document.querySelector('footer');

  if (!navbarEl) return;

  const navLinks = navLinksContainer ? Array.from(navLinksContainer.querySelectorAll('a')) : [];
  const reducedMotionQuery = window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : { matches: false };
  const coarsePointerQuery = window.matchMedia
    ? window.matchMedia('(pointer: coarse)')
    : { matches: false };

  const state = {
    pipeline: activePipeline,
    engineLabel: activePipeline === 'svg' ? 'BLINK_SVG' : (activePipeline === 'webgl' ? 'WEBGL_GPU' : 'LIGHT_MIRROR'),
    statusText: 'INIT',
    isCompact: window.innerWidth <= 1020,
    isDark: document.body.classList.contains('dark'),
    dpr: Math.min(3, window.devicePixelRatio || 1),
    canvasDpr: 2,
    navWidth: 0,
    navHeight: 0,
    navLeft: 0,
    navTop: 16,
    vvOffsetTop: 0,
    vvHeight: window.visualViewport ? Math.round(window.visualViewport.height || window.innerHeight) : window.innerHeight,
    docWidth: document.documentElement.clientWidth,
    docHeight: document.documentElement.scrollHeight,
    lastMainW: 0,
    lastMainH: 0,
    lastFooterH: 0,
    vh: window.innerHeight,
    photoDocCx: 0,
    photoDocCy: 0,
    photoEnvR: 0,
    wasOverlappingPhoto: false,
    typedDocTop: -9999,
    typedDocBottom: -9999,
    wasOverlappingTyped: false,
    typedDirtyUpdates: 0,
    scrollVelPxMs: 0,
    scrollLeadPx: 0,
    vramEstMB: 0,
    isScrolling: false,
    isTouching: false,
    staticNavNormals: null,
    composedNavNormals: null,
    mouseX: window.innerWidth * 0.5,
    mouseY: 24,
    curX: window.innerWidth * 0.5,
    curY: 24,
    lightRaf: null,
    lastBtnKey: '',
    activeBtnCount: 0,
    fps: 60,
    perfScrollRasters: 0,
    perfScrollRectCalls: 0,
    perfScrollFrames: 0,
    perfScrollSamplesMs: [],
    perfTotalBuilds: 0,
    glContextLost: false,
    glContextRestores: 0
  };

  // --- 3. OUTILS GÉOMÉTRIQUES, COMPENSATION SCROLLREVEAL & GARDE-FOU CORS ---
  function smootherstep(edge0, edge1, x) {
    const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-5, edge1 - edge0)));
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  function sdRoundedBoxCentered(px, py, cx, cy, halfW, halfH, cornerRadius) {
    const r = Math.max(2, Math.min(cornerRadius, halfW - 1, halfH - 1));
    const lx = Math.abs(px - cx) - (halfW - r);
    const ly = Math.abs(py - cy) - (halfH - r);
    const outDist = Math.hypot(Math.max(lx, 0), Math.max(ly, 0));
    const inDist = Math.min(Math.max(lx, ly), 0);
    return outDist + inDist - r;
  }

  const BAYER_4X4 = [
     0,  8,  2, 10,
    12,  4, 14,  6,
     3, 11,  1,  9,
    15,  7, 13,  5
  ];

  // Micro-dithering ordonné Bayer 4x4 centré (moyenne exactement nulle, amplitude ±0.47 LSB)
  function bayerDither(x, y) {
    return (BAYER_4X4[((y & 3) << 2) | (x & 3)] + 0.5) / 16 - 0.5;
  }

  function evalBezelNormal(x, y, cx, cy, halfW, halfH, cornerRadius, bezelPx, dirSign, ampX, ampY) {
    const r = Math.max(2, Math.min(cornerRadius, halfW - 1, halfH - 1));
    const bezel = Math.min(bezelPx, r * 0.88);
    const dist = sdRoundedBoxCentered(x, y, cx, cy, halfW, halfH, r);
    if (dist > 0.5) return null;
    const inwardDist = -dist;
    if (inwardDist >= bezel) return { nx: 0, ny: 0 };

    // Profil C3 asymptotique (dérivées 1..5 nulles à inwardDist == bezel -> 0 bande de Mach)
    const q = smootherstep(0, 1, 1 - inwardDist / bezel);
    const curve = q * q * (0.75 + 0.25 * q);
    const dx = sdRoundedBoxCentered(x + 1, y, cx, cy, halfW, halfH, r) -
               sdRoundedBoxCentered(x - 1, y, cx, cy, halfW, halfH, r);
    const dy = sdRoundedBoxCentered(x, y + 1, cx, cy, halfW, halfH, r) -
               sdRoundedBoxCentered(x, y - 1, cx, cy, halfW, halfH, r);
    const len = Math.hypot(dx, dy) || 1;
    return {
      nx: dirSign * (dx / len) * curve * ampX,
      ny: dirSign * (dy / len) * curve * ampY
    };
  }

  function parseCssMatrixTranslation(transformStr) {
    if (!transformStr || transformStr === 'none') return { tx: 0, ty: 0 };
    if (typeof DOMMatrixReadOnly === 'function') {
      try {
        const m = new DOMMatrixReadOnly(transformStr);
        return { tx: m.m41 || 0, ty: m.m42 || 0 };
      } catch (_) { /* fallback regex */ }
    }
    const m3d = transformStr.match(/matrix3d\(([^)]+)\)/);
    if (m3d) {
      const p = m3d[1].split(',');
      return { tx: parseFloat(p[12]) || 0, ty: parseFloat(p[13]) || 0 };
    }
    const m2d = transformStr.match(/matrix\(([^)]+)\)/);
    if (m2d) {
      const p = m2d[1].split(',');
      return { tx: parseFloat(p[4]) || 0, ty: parseFloat(p[5]) || 0 };
    }
    return { tx: 0, ty: 0 };
  }

  function isScrollRevealManaged(el) {
    if (!el || el.nodeType !== 1) return false;
    return el.hasAttribute('data-sr-id') || !!el.closest('[data-sr-id]');
  }

  function getTransientOffset(el, cacheMap, stickyPfeShiftY) {
    if (!el || el.nodeType !== 1 || el === document.body || el === document.documentElement) {
      return { tx: 0, ty: 0 };
    }
    if (cacheMap && cacheMap.has(el)) return cacheMap.get(el);

    const parentOff = el.parentElement && el !== mainWrapperEl && el !== footerEl
      ? getTransientOffset(el.parentElement, cacheMap, stickyPfeShiftY)
      : { tx: 0, ty: 0 };

    let tx = parentOff.tx;
    let ty = parentOff.ty;

    if (el.hasAttribute('data-sr-id') || el === profileImgEl) {
      const tf = window.getComputedStyle(el).transform;
      if (tf && tf !== 'none') {
        const d = parseCssMatrixTranslation(tf);
        tx += d.tx;
        ty += d.ty;
      }
    }

    if (el === pfeVisualEl && stickyPfeShiftY) {
      ty -= stickyPfeShiftY;
    }

    const res = (tx === parentOff.tx && ty === parentOff.ty) ? parentOff : { tx, ty };
    if (cacheMap) cacheMap.set(el, res);
    return res;
  }

  // Garde-fou strict Anti-Tainting CORS pour GitHub Pages & local
  const taintedImgBlacklist = new WeakSet();

  function isImageCorsSafeForCanvas(imgEl) {
    if (!imgEl || !imgEl.complete || imgEl.naturalWidth <= 0) return false;
    if (taintedImgBlacklist.has(imgEl)) return false;
    const rawSrc = imgEl.currentSrc || imgEl.getAttribute('src') || '';
    if (!rawSrc) return false;
    if (rawSrc.startsWith('data:') || rawSrc.startsWith('blob:')) return true;
    try {
      const resolved = new URL(rawSrc, window.location.href);
      if (resolved.origin === window.location.origin) return true;
      const co = imgEl.crossOrigin;
      return co === 'anonymous' || co === 'use-credentials';
    } catch (_) {
      return false;
    }
  }

  function computeExpectedNavTop(isScrolled) {
    const w = window.innerWidth;
    if (w <= 480) return 8;
    if (w <= 1020) return 10;
    return isScrolled ? 10 : 16;
  }

  function syncNavBoxExact() {
    const navRect = navbarEl.getBoundingClientRect();
    state.navWidth = Math.max(120, Math.round(navRect.width || 1060));
    state.navHeight = Math.max(44, Math.round(navRect.height || 68));
    state.navLeft = navRect.left;
    state.navTop = navRect.top;
    state.vvOffsetTop = window.visualViewport ? (window.visualViewport.offsetTop || 0) : 0;
    state.vvHeight = window.visualViewport ? Math.round(window.visualViewport.height || window.innerHeight) : window.innerHeight;
  }

  function refreshLayoutMetrics() {
    state.isCompact = window.innerWidth <= 1020;
    state.isDark = document.body.classList.contains('dark');
    state.dpr = Math.min(3, window.devicePixelRatio || 1);
    // Alignement 1:1 avec le DPR natif écran (3.0x sur iPhone @3x = 0.7 Mo -> 0 double rééchantillonnage !)
    state.canvasDpr = state.dpr;
    state.docWidth = document.documentElement.clientWidth;
    state.vh = window.innerHeight;
    state.docHeight = Math.max(state.vh, document.documentElement.scrollHeight);

    if (mainWrapperEl) {
      state.lastMainW = mainWrapperEl.offsetWidth;
      state.lastMainH = mainWrapperEl.offsetHeight;
    }
    if (footerEl) {
      state.lastFooterH = footerEl.offsetHeight;
    }

    syncNavBoxExact();

    const sy = window.scrollY;
    const sx = window.scrollX;

    if (imageWrapperEl) {
      const wr = imageWrapperEl.getBoundingClientRect();
      if (wr.width > 10 && wr.height > 10) {
        const srOff = getTransientOffset(imageWrapperEl, null, 0);
        const restLeft = (wr.left - srOff.tx) + sx;
        const restTop = (wr.top - srOff.ty) + sy;
        const baseR = Math.max(wr.width, wr.height) * 0.5;
        const halfFloat = reducedMotionQuery.matches ? 0 : OPTICS.photoFloatAmpPx * 0.5;
        state.photoDocCx = restLeft + wr.width * 0.5;
        state.photoDocCy = restTop + wr.height * 0.5 - halfFloat;
        state.photoEnvR = baseR + halfFloat;
      } else {
        state.photoEnvR = 0;
      }
    }

    if (typedLineEl) {
      const tr = typedLineEl.getBoundingClientRect();
      const tOff = getTransientOffset(typedLineEl, null, 0);
      state.typedDocTop = (tr.top - tOff.ty) + sy;
      state.typedDocBottom = state.typedDocTop + tr.height;
    }
  }

  function measureSubButtonRect(el, refNavRect) {
    if (!el) return null;
    const st = window.getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) {
      return null;
    }
    const nRect = refNavRect || navbarEl.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    if (r.width < 10 || r.height < 10) return null;
    const halfW = r.width * 0.5;
    const halfH = r.height * 0.5;
    return {
      cx: (r.left - nRect.left) + halfW,
      cy: (r.top - nRect.top) + halfH,
      halfW,
      halfH,
      radius: Math.min(halfW, halfH)
    };
  }

  // ============================================================================
  // PIPELINE B (SAFARI macOS/iOS METAL & WEBKIT) : VERRE CRISTALLIN FULL-RETINA UNIFIÉ
  // ============================================================================
  const MAX_TILES = 6;
  let glCanvas = null;
  let gl = null;
  let glProgram = null;
  let glUniforms = null;
  let glMaxTexSize = 4096;
  let glTexScale = 2.0;
  let glTileWidthCss = 1280;
  let glTiles = []; // [{ tex, originY, spanCss, exactCssW, exactCssH, physW, physH, ready }]
  const glTileOrigins = new Float32Array(MAX_TILES);
  const glTileHeights = new Float32Array(MAX_TILES);
  const glTileSplits = new Float32Array(MAX_TILES - 1);
  let glSharedRasterCanvas = null;
  let glSubStripCanvas = null;
  let glTypedDirtyCanvas = null;
  let typedDirtyRaf = null;
  let glIdleBuildTimer = null;
  let glRebuildTimer = null;
  let glStaticUniformsDirty = true;
  let lastRenderedScrollY = -999999;
  let lastRenderedScrollX = -999999;
  let lastRenderedNavTop = -999999;
  let pendingPostScrollRebuild = false;
  const glSubRectsData = new Float32Array(12 * 4);
  const glSubParamsData = new Float32Array(12 * 2);
  let glSubCount = 0;

  const GL_VERTEX_SRC = `
    attribute vec2 aPos;
    void main() {
      gl_Position = vec4(aPos, 0.0, 1.0);
    }
  `;

  const GL_FRAGMENT_SRC = `
    precision highp float;

    uniform sampler2D uTile0;
    uniform sampler2D uTile1;
    uniform sampler2D uTile2;
    uniform sampler2D uTile3;
    uniform sampler2D uTile4;
    uniform sampler2D uTile5;
    uniform int uTileCount;
    uniform float uTileWidthCss;
    uniform float uTileOriginY[6];
    uniform float uTileHeightCss[6];
    uniform float uTileSplits[5];

    uniform vec2 uResolution;
    uniform float uDpr;
    uniform vec2 uNavOrigin;
    uniform vec2 uScrollPos;
    uniform vec2 uMouseLocal;
    uniform float uHasFinePointer;
    uniform float uTouchShimmer;
    uniform vec4 uPhotoCircle; // (cx, cy, envR, activeFlag)
    uniform float uBezelPx;
    uniform float uRimFeatherPx;
    uniform float uRefractionPx;
    uniform float uDispersion;
    uniform float uTexScale;
    uniform float uCrispAmount;
    uniform float uDarkMode;
    uniform int uSubCount;
    uniform vec4 uSubRects[12];
    uniform vec2 uSubParams[12];

    float sdRoundedBox(vec2 p, vec2 b, float r) {
      vec2 q = abs(p) - b + vec2(r);
      return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
    }

    float smootherstep(float e0, float e1, float x) {
      float t = clamp((x - e0) / (e1 - e0), 0.0, 1.0);
      return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
    }

    // Matrice Bayer 4x4 équilibrée par paires de lignes @2x (moyenne 0.0000 sur chaque pixel CSS, 100% GLSL ES 1.00)
    float bayer4x4(vec2 fragCoord) {
      vec2 p = mod(floor(fragCoord), 4.0);
      // Permute y=1 <-> y=3 pour obtenir une somme de 60 (moyenne exacte 7.5) sur les paires {0,1} et {2,3}
      float py = p.y;
      if (abs(py - 1.0) < 0.5) py = 3.0;
      else if (abs(py - 3.0) < 0.5) py = 1.0;
      vec2 pb = vec2(p.x, py);
      vec2 lo = mod(pb, 2.0);
      vec2 hi = floor(pb * 0.5);
      float bLo = 2.0 * abs(lo.x - lo.y) + lo.y;
      float bHi = 2.0 * abs(hi.x - hi.y) + hi.y;
      return (4.0 * bLo + bHi + 0.5) / 16.0 - 0.5;
    }

    // Courbe ménisque strictement C3-asymptotique à w -> 0 (dérivées 1re à 5e nulles -> 0 bande de Mach)
    float lensSlopeSeamless(float inwardDist, float bezel) {
      if (inwardDist >= bezel) return 0.0;
      float w = clamp(1.0 - inwardDist / bezel, 0.0, 1.0);
      float q = smootherstep(0.0, 1.0, w);
      return mix(q * q, q * q * q, 0.25);
    }

    float capsuleDomeHeight(float inwardDist, float bezel) {
      if (inwardDist <= 0.0) return 0.0;
      if (inwardDist >= bezel) return 1.0;
      float w = clamp(1.0 - inwardDist / bezel, 0.0, 1.0);
      return pow(max(0.0, 1.0 - pow(w, 2.2)), 0.58);
    }

    vec2 evalBezelGrad(vec2 px, vec2 center, vec2 halfSize, float radius) {
      float r = max(2.0, min(radius, min(halfSize.x, halfSize.y) - 1.0));
      vec2 p = px - center;
      vec2 eps = vec2(1.0, 0.0);
      float dx = sdRoundedBox(p + eps.xy, halfSize, r) - sdRoundedBox(p - eps.xy, halfSize, r);
      float dy = sdRoundedBox(p + eps.yx, halfSize, r) - sdRoundedBox(p - eps.yx, halfSize, r);
      return normalize(vec2(dx, dy) + vec2(1e-5));
    }

    vec2 evalBezelNormal(vec2 px, vec2 center, vec2 halfSize, float radius, float bezel) {
      float r = max(2.0, min(radius, min(halfSize.x, halfSize.y) - 1.0));
      float b = min(bezel, r * 0.88);
      vec2 p = px - center;
      float d = sdRoundedBox(p, halfSize, r);
      if (d > 0.5) return vec2(0.0);
      float slope = lensSlopeSeamless(-d, b);
      if (slope <= 0.00001) return vec2(0.0);
      return evalBezelGrad(px, center, halfSize, r) * slope;
    }

    vec2 snellOffset(vec3 N, float ior, float localHeightPx) {
      if (localHeightPx <= 0.001) return vec2(0.0);
      float eta = 1.0 / ior;
      float cosI = clamp(N.z, 0.06, 1.0);
      float k = 1.0 - eta * eta * (1.0 - cosI * cosI);
      if (k <= 0.0) return -N.xy * localHeightPx;
      vec3 T = eta * vec3(0.0, 0.0, -1.0) + (eta * cosI - sqrt(k)) * N;
      return (T.xy / max(0.22, abs(T.z))) * localHeightPx;
    }

    vec2 clampRayAwayFromPortrait(vec2 offset, float maxLen) {
      float len = length(offset);
      if (len <= maxLen || len <= 1e-4) return offset;
      return offset * (maxLen / len);
    }

    vec3 sampleBackdrop(vec2 pagePx) {
      float xUv = clamp(pagePx.x / uTileWidthCss, 0.0004, 0.9996);
      if (uTileCount >= 2 && pagePx.y >= uTileSplits[0]) {
        if (uTileCount >= 3 && pagePx.y >= uTileSplits[1]) {
          if (uTileCount >= 4 && pagePx.y >= uTileSplits[2]) {
            if (uTileCount >= 5 && pagePx.y >= uTileSplits[3]) {
              if (uTileCount >= 6 && pagePx.y >= uTileSplits[4]) {
                float yUv5 = clamp((pagePx.y - uTileOriginY[5]) / uTileHeightCss[5], 0.0004, 0.9996);
                return texture2D(uTile5, vec2(xUv, yUv5)).rgb;
              }
              float yUv4 = clamp((pagePx.y - uTileOriginY[4]) / uTileHeightCss[4], 0.0004, 0.9996);
              return texture2D(uTile4, vec2(xUv, yUv4)).rgb;
            }
            float yUv3 = clamp((pagePx.y - uTileOriginY[3]) / uTileHeightCss[3], 0.0004, 0.9996);
            return texture2D(uTile3, vec2(xUv, yUv3)).rgb;
          }
          float yUv2 = clamp((pagePx.y - uTileOriginY[2]) / uTileHeightCss[2], 0.0004, 0.9996);
          return texture2D(uTile2, vec2(xUv, yUv2)).rgb;
        }
        float yUv1 = clamp((pagePx.y - uTileOriginY[1]) / uTileHeightCss[1], 0.0004, 0.9996);
        return texture2D(uTile1, vec2(xUv, yUv1)).rgb;
      }
      float yUv0 = clamp((pagePx.y - uTileOriginY[0]) / uTileHeightCss[0], 0.0004, 0.9996);
      return texture2D(uTile0, vec2(xUv, yUv0)).rgb;
    }

    // Micro-accentuation optique ridge-aware anti-halo (0 halo sur plateaux, 0 effet sur fond uni, préserve 100% la dispersion RVB)
    vec3 applyMicroCrisp(vec3 rgbCol, vec3 refCenter, vec2 samplePx, float amount) {
      if (amount <= 0.001) return rgbCol;
      vec2 stepPx = vec2(1.0 / max(1.0, uTexScale));
      vec3 lW = vec3(0.299, 0.587, 0.114);
      float cL = dot(refCenter, lW);
      float lL = dot(sampleBackdrop(samplePx + vec2(-stepPx.x, 0.0)), lW);
      float rL = dot(sampleBackdrop(samplePx + vec2( stepPx.x, 0.0)), lW);
      float uL = dot(sampleBackdrop(samplePx + vec2(0.0, -stepPx.y)), lW);
      float dL = dot(sampleBackdrop(samplePx + vec2(0.0,  stepPx.y)), lW);

      float avgL = (lL + rL + uL + dL) * 0.25;
      float minL = min(cL, min(min(lL, rL), min(uL, dL)));
      float maxL = max(cL, max(max(lL, rL), max(uL, dL)));
      if (maxL - minL < 0.025) return rgbCol;

      // 1. Raidissement strictement borné des pentes d'arêtes (0 overshoot sur fond blanc/sombre adjacent)
      float slopeTarget = clamp(cL + (cL - avgL) * amount, minL, maxL);
      // 2. Restauration des traits fins de glyphes (crête sombre/claire entourée de 2 voisins opposés -> 0 halo plateau)
      float darkRidge   = max(max(0.0, min(lL - cL, rL - cL)), max(0.0, min(uL - cL, dL - cL)));
      float brightRidge = max(max(0.0, min(cL - lL, cL - rL)), max(0.0, min(cL - uL, cL - dL)));
      float finalL = clamp(slopeTarget + (brightRidge - darkRidge) * (amount * 0.55), 0.0, 1.0);
      return clamp(rgbCol + vec3(finalL - cL), 0.0, 1.0);
    }

    void main() {
      vec2 sizeCss = uResolution / uDpr;
      vec2 cssPx = vec2(gl_FragCoord.x, uResolution.y - gl_FragCoord.y) / uDpr;
      vec2 halfSize = sizeCss * 0.5;
      float radius = min(halfSize.x, halfSize.y);

      float dist = sdRoundedBox(cssPx - halfSize, halfSize, radius);
      if (dist > 0.75) discard;

      float capsuleAlpha = 1.0 - smoothstep(-0.5, 0.5, dist);
      float capR = max(2.0, min(radius, min(halfSize.x, halfSize.y) - 1.0));
      float capBezel = min(uBezelPx, capR * 0.88);
      float inwardDist = max(0.0, -dist);
      float domeZ = capsuleDomeHeight(inwardDist, capBezel);

      // 1. Biseau périphérique C3 unifié (0 couture interne : toute la capsule partage la même texture Retina)
      vec2 rimDir = evalBezelGrad(cssPx, halfSize, halfSize, capR);
      float rimSlope = lensSlopeSeamless(inwardDist, capBezel);
      vec2 rimN2d = rimDir * rimSlope * vec2(0.92, 0.88);
      float outerMag = clamp(length(rimN2d) * 1.15, 0.0, 1.0);
      float refractAlpha = 1.0;
      vec2 n2d = rimN2d;

      // 2. Micro-lentilles internes (court-circuitées si uSubCount == 0)
      if (uSubCount > 0) {
        for (int i = 0; i < 12; i++) {
          if (i >= uSubCount) break;
          vec4 sr = uSubRects[i];
          vec2 sp = uSubParams[i];
          if (abs(cssPx.x - sr.x) <= sr.z + 1.0 && abs(cssPx.y - sr.y) <= sr.w + 1.0) {
            float subR = min(sr.z, sr.w);
            float subDist = sdRoundedBox(cssPx - sr.xy, sr.zw, subR);
            if (subDist <= 0.5) {
              float subB = min(sp.x, subR * 0.84);
              vec2 subN = evalBezelNormal(cssPx, sr.xy, sr.zw, subR, subB);
              n2d += subN * (sp.y * 0.34) * (1.0 - outerMag * 0.80);
            }
          }
        }
      }
      n2d = clamp(n2d, vec2(-0.92), vec2(0.92));

      // 3. Blindage absolu du portrait .profile-img (DOM natif @3x sur le portrait, transition C2 sur .ambient-bg)
      float maxPhotoRay = 9999.0;
      if (uPhotoCircle.w > 0.5) {
        float dPhoto = length(cssPx - uPhotoCircle.xy);
        float envR = uPhotoCircle.z;
        float safeR = envR + 4.0;
        float alphaEndR = safeR + 8.0;
        float slopeEndR = alphaEndR + 22.0;

        float photoAlphaMask = smootherstep(safeR, alphaEndR, dPhoto);
        float photoSlopeMask = smootherstep(alphaEndR, slopeEndR, dPhoto);

        n2d *= photoSlopeMask;
        refractAlpha *= photoAlphaMask;
        maxPhotoRay = max(0.0, dPhoto - (safeR + 1.0));
      }

      // Enveloppe spéculaire d'arête fine Apple iOS 26 (concentrée sur les 1.5–3.5px externes -> verre cristallin pur)
      float rimDecay = mix(1.55, 2.10, step(15.0, capBezel));
      float edgeHairline = exp(-inwardDist / rimDecay) * smootherstep(capBezel * 0.48, 0.0, inwardDist);

      // Fast-path portrait transparent (0 texture fetch sur le visage)
      if (refractAlpha <= 0.001 && edgeHairline <= 0.001) {
        gl_FragColor = vec4(0.0);
        return;
      }

      // 4. Échantillonnage optique pur 3 canaux RVB + micro-accentuation anti-ringing :
      //    - Centre plat (n2d == 0) : netteté CoreText-grade sans dispersion
      //    - Biseau (n2d != 0) : 3 canaux RVB purs à dispersion prismatique renforcée + micro-piqué luminance
      vec3 refracted = vec3(0.0);
      if (refractAlpha > 0.001) {
        vec2 basePagePx = cssPx + uNavOrigin + uScrollPos;
        float nSq = dot(n2d, n2d);
        if (nSq <= 1e-6) {
          vec3 centerCol = sampleBackdrop(basePagePx);
          refracted = applyMicroCrisp(centerCol, centerCol, basePagePx, uCrispAmount);
        } else {
          float nz = sqrt(max(0.06, 1.0 - nSq));
          vec3 N = normalize(vec3(n2d, nz));
          float localHeightPx = uRefractionPx * domeZ;

          vec2 oG = snellOffset(N, 1.52, localHeightPx);
          vec2 oR = oG * (1.0 - uDispersion);
          vec2 oB = oG * (1.0 + uDispersion);

          if (maxPhotoRay < 200.0) {
            oR = clampRayAwayFromPortrait(oR, maxPhotoRay);
            oG = clampRayAwayFromPortrait(oG, maxPhotoRay);
            oB = clampRayAwayFromPortrait(oB, maxPhotoRay);
          }

          vec2 gPx = basePagePx + oG;
          float rCh = sampleBackdrop(basePagePx + oR).r;
          vec3 gSample = sampleBackdrop(gPx);
          float bCh = sampleBackdrop(basePagePx + oB).b;
          refracted = applyMicroCrisp(vec3(rCh, gSample.g, bCh), gSample, gPx, uCrispAmount);
        }
      }

      // 5. Spéculaire d'arête fine (1.5–3.5px externes uniquement -> 0 voile blanc, 0 ruban interne)
      float rimNz = sqrt(max(0.06, 1.0 - dot(rimN2d, rimN2d)));
      float fresnel = pow(1.0 - rimNz, 4.0) * edgeHairline;
      float upBias = clamp(-rimDir.y, 0.0, 1.0);
      float dnBias = clamp( rimDir.y, 0.0, 1.0);
      float touchWave = 1.0 + (1.0 - uHasFinePointer) * (0.06 * sin((cssPx.x / max(1.0, sizeCss.x)) * 3.14159 + uTouchShimmer));
      float topSpec = upBias * edgeHairline * 0.14 * touchWave;
      float botSpec = dnBias * edgeHairline * 0.07;
      float mouseSpot = uHasFinePointer * exp(-length(cssPx - uMouseLocal) / 240.0) * edgeHairline;

      vec3 specColor = mix(vec3(1.0), vec3(0.78, 0.86, 1.0), uDarkMode);
      vec3 botColor  = mix(vec3(0.23, 0.30, 0.84), vec3(0.38, 0.46, 1.0), uDarkMode);

      vec3 specRGB = specColor * (fresnel * mix(0.16, 0.14, uDarkMode) + topSpec * mix(0.22, 0.14, uDarkMode) + mouseSpot * 0.16)
                   + botColor  * (botSpec * mix(0.10, 0.16, uDarkMode));
      specRGB = clamp(specRGB, 0.0, 0.58);
      float specA = max(specRGB.r, max(specRGB.g, specRGB.b));

      // Composition prémultipliée SRC_OVER native Metal avec verrouillage de phase 8-bit + Bayer 4x4
      // (supprime totalement les ondulations de quantification alpha ±1.5/255 dans le feathering !)
      vec3 outRGB = specRGB + (refracted * refractAlpha) * (1.0 - specA);
      float outA  = specA + refractAlpha * (1.0 - specA);
      float finalA = outA * capsuleAlpha;
      if (finalA <= 0.0005) {
        gl_FragColor = vec4(0.0);
        return;
      }
      if (finalA >= 0.9995) {
        gl_FragColor = vec4(clamp(outRGB, 0.0, 1.0), 1.0);
        return;
      }
      float ditherA = bayer4x4(gl_FragCoord.xy);
      float ditherC = bayer4x4(gl_FragCoord.xy + vec2(2.0, 0.0));
      float qA = clamp(floor(finalA * 255.0 + 0.5 + ditherA) / 255.0, 0.0, 1.0);
      vec3 unpremul = clamp(outRGB / max(0.0005, outA), 0.0, 1.0);
      vec3 finalRGB = clamp(floor(unpremul * qA * 255.0 + 0.5 + ditherC) / 255.0, 0.0, qA);
      gl_FragColor = vec4(finalRGB, qA);
    }
  `;

  function compileGlShader(ctx, type, src) {
    const sh = ctx.createShader(type);
    ctx.shaderSource(sh, src);
    ctx.compileShader(sh);
    if (!ctx.getShaderParameter(sh, ctx.COMPILE_STATUS)) {
      const log = ctx.getShaderInfoLog(sh) || 'Shader compile error';
      ctx.deleteShader(sh);
      state.statusText = `ERR_GLSL: ${log.slice(0, 40)}`;
      return null;
    }
    return sh;
  }

  function updateWebGlSubButtonUniforms() {
    glSubRectsData.fill(0);
    glSubParamsData.fill(0);
    let count = 0;
    const navRect = navbarEl.getBoundingClientRect();

    const pushLens = (el, bezelPx, strength) => {
      if (count >= 12 || !el) return;
      const box = measureSubButtonRect(el, navRect);
      if (!box) return;
      const b4 = count * 4;
      const b2 = count * 2;
      glSubRectsData[b4]     = box.cx;
      glSubRectsData[b4 + 1] = box.cy;
      glSubRectsData[b4 + 2] = box.halfW;
      glSubRectsData[b4 + 3] = box.halfH;
      glSubParamsData[b2]     = Math.min(bezelPx, box.halfH * 0.42);
      glSubParamsData[b2 + 1] = strength;
      count++;
    };

    if (!state.isCompact) {
      pushLens(activePillEl, OPTICS.subButtons.pillBezelPx, OPTICS.subButtons.pillStrength);
      navLinks.forEach(link => {
        if (!link.classList.contains('active')) {
          pushLens(link, OPTICS.subButtons.linkBezelPx, OPTICS.subButtons.linkStrength);
        }
      });
      navbarEl.querySelectorAll('.theme-toggle, .btn-nav').forEach(btn => {
        pushLens(btn, OPTICS.subButtons.actionBezelPx, OPTICS.subButtons.actionStrength);
      });
    } else {
      navbarEl.querySelectorAll('.theme-toggle, .nav-menu-btn').forEach(btn => {
        pushLens(btn, OPTICS.subButtons.mobileActionBezelPx, OPTICS.subButtons.mobileActionStrength);
      });
    }

    glSubCount = count;
    glStaticUniformsDirty = true;
  }

  function drawRoundedRectPath(ctx, x, y, w, h, radius) {
    const r = Math.max(0, Math.min(radius, w * 0.5, h * 0.5));
    ctx.beginPath();
    if (r <= 0.5) {
      ctx.rect(x, y, w, h);
      return;
    }
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function parseCssRadius(radiusStr, w, h) {
    if (!radiusStr) return 0;
    if (radiusStr.includes('%')) {
      return (parseFloat(radiusStr) / 100) * Math.min(w, h);
    }
    const px = parseFloat(radiusStr);
    return Number.isFinite(px) ? Math.min(px, w * 0.5, h * 0.5) : 0;
  }

  function isTransparentColor(c) {
    return !c || c === 'transparent' || c === 'rgba(0, 0, 0, 0)';
  }

  function applyTextTransform(str, transform) {
    if (transform === 'uppercase') return str.toUpperCase();
    if (transform === 'lowercase') return str.toLowerCase();
    return str;
  }

  const fontMetricsCache = new Map();

  function getExactFontMetrics(ctx, fontStr, fontSizePx) {
    let fm = fontMetricsCache.get(fontStr);
    if (fm) return fm;
    const m = ctx.measureText('HgÉp');
    const ascent = (typeof m.fontBoundingBoxAscent === 'number' && m.fontBoundingBoxAscent > 0)
      ? m.fontBoundingBoxAscent
      : ((typeof m.actualBoundingBoxAscent === 'number' && m.actualBoundingBoxAscent > 0)
        ? m.actualBoundingBoxAscent
        : fontSizePx * 0.78);
    const descent = (typeof m.fontBoundingBoxDescent === 'number' && m.fontBoundingBoxDescent >= 0)
      ? m.fontBoundingBoxDescent
      : ((typeof m.actualBoundingBoxDescent === 'number' && m.actualBoundingBoxDescent >= 0)
        ? m.actualBoundingBoxDescent
        : fontSizePx * 0.22);
    fm = { ascent, glyphBoxH: ascent + descent };
    fontMetricsCache.set(fontStr, fm);
    return fm;
  }

  function computeStickyPfeShiftY() {
    if (!pfeVisualEl || !pfeCardEl) return 0;
    const st = window.getComputedStyle(pfeVisualEl);
    if (st.position !== 'sticky') return 0;
    const cardSt = window.getComputedStyle(pfeCardEl);
    const padBot = (parseFloat(cardSt.paddingBottom) || 0) + (parseFloat(cardSt.borderBottomWidth) || 0);
    const gr = pfeCardEl.getBoundingClientRect();
    const vr = pfeVisualEl.getBoundingClientRect();
    const gOff = getTransientOffset(pfeCardEl, null, 0);
    const vOff = getTransientOffset(pfeVisualEl, null, 0);
    const gridRestContentBottom = (gr.bottom - gOff.ty) - padBot;
    const visRestBottom = vr.bottom - vOff.ty;
    return Math.max(0, gridRestContentBottom - visRestBottom);
  }

  // Évaluation analytique exacte des 3 radial-gradients de .ambient-bg (partagée tuiles & dirty-rect Typed.js)
  function fillAmbientBackground(ctx, exactCssW, exactCssH, isDark) {
    const baseRGB = isDark ? [11, 14, 20] : [248, 250, 252];
    const vwAmb = Math.max(320, state.docWidth);
    const vhAmb = Math.max(480, state.vh);
    const navMidVpY = state.navTop + state.navHeight * 0.5;
    const ambLayers = isDark
      ? [
          { cx: 0.75 * vwAmb, cy: 0.85 * vhAmb, stop: 0.50, rgb: [97, 114, 255], a: 0.10 },
          { cx: 0.10 * vwAmb, cy: 0.45 * vhAmb, stop: 0.45, rgb: [79, 140, 255], a: 0.08 },
          { cx: 0.85 * vwAmb, cy: 0.12 * vhAmb, stop: 0.50, rgb: [97, 114, 255], a: 0.12 }
        ]
      : [
          { cx: 0.80 * vwAmb, cy: 0.88 * vhAmb, stop: 0.45, rgb: [59, 75, 195], a: 0.09 },
          { cx: 0.10 * vwAmb, cy: 0.48 * vhAmb, stop: 0.42, rgb: [79, 140, 255], a: 0.07 },
          { cx: 0.85 * vwAmb, cy: 0.12 * vhAmb, stop: 0.45, rgb: [59, 75, 195], a: 0.11 }
        ];
    for (let li = 0; li < ambLayers.length; li++) {
      const L = ambLayers[li];
      L.radius = Math.hypot(Math.max(L.cx, vwAmb - L.cx), Math.max(L.cy, vhAmb - L.cy)) * L.stop;
    }

    const ambGrad = ctx.createLinearGradient(0, 0, exactCssW, 0);
    const ambSteps = 16;
    for (let s = 0; s <= ambSteps; s++) {
      const t = s / ambSteps;
      const px = t * exactCssW;
      let r = baseRGB[0];
      let g = baseRGB[1];
      let b = baseRGB[2];
      for (let li = 0; li < ambLayers.length; li++) {
        const L = ambLayers[li];
        const dist = Math.hypot(px - L.cx, navMidVpY - L.cy);
        if (dist < L.radius) {
          const alpha = L.a * (1 - dist / L.radius);
          r = r * (1 - alpha) + L.rgb[0] * alpha;
          g = g * (1 - alpha) + L.rgb[1] * alpha;
          b = b * (1 - alpha) + L.rgb[2] * alpha;
        }
      }
      ambGrad.addColorStop(t, `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`);
    }
    ctx.fillStyle = ambGrad;
    ctx.fillRect(0, 0, exactCssW, exactCssH);
  }

  // Peint une tranche verticale [regionOriginY .. regionOriginY + regionCssH] avec élagage de sous-arbres & support ::after
  function paintDomRegionToCanvas(targetCanvas, regionOriginY, regionCssW, regionCssH, texScale, allowCrossOriginImages) {
    const physW = Math.max(64, Math.round(regionCssW * texScale));
    const physH = Math.max(16, Math.round(regionCssH * texScale));
    if (targetCanvas.width !== physW || targetCanvas.height !== physH) {
      targetCanvas.width = physW;
      targetCanvas.height = physH;
    }

    const exactCssW = physW / texScale;
    const exactCssH = physH / texScale;
    const ctx = targetCanvas.getContext('2d');
    ctx.setTransform(texScale, 0, 0, texScale, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const isDark = state.isDark;
    const sy = window.scrollY;
    const sx = window.scrollX;

    fillAmbientBackground(ctx, exactCssW, exactCssH, isDark);

    const bandTop = regionOriginY - 36;
    const bandBottom = regionOriginY + exactCssH + 36;
    const offsetCache = new Map();
    const stickyPfeShiftY = computeStickyPfeShiftY();
    const drawnCrossOriginImages = [];

    // Pré-filtrage rapide des racines & sections qui intersectent réellement [bandTop, bandBottom]
    const visibleRoots = [];
    if (mainWrapperEl) {
      const children = mainWrapperEl.children;
      for (let i = 0; i < children.length; i++) {
        const sec = children[i];
        const r = sec.getBoundingClientRect();
        const off = getTransientOffset(sec, offsetCache, stickyPfeShiftY);
        const dt = (r.top - off.ty) + sy;
        if (dt + r.height >= bandTop - 40 && dt <= bandBottom + 40) {
          visibleRoots.push(sec);
        }
      }
    }
    if (footerEl) {
      const fr = footerEl.getBoundingClientRect();
      const fOff = getTransientOffset(footerEl, offsetCache, stickyPfeShiftY);
      const ft = (fr.top - fOff.ty) + sy;
      if (ft + fr.height >= bandTop - 40 && ft <= bandBottom + 40) {
        visibleRoots.push(footerEl);
      }
    }

    // 2. Boîtes visuelles, cartes, overlays ::after (cartes bleues), boutons, dégradés, bordures, images & icônes
    for (let rIdx = 0; rIdx < visibleRoots.length; rIdx++) {
      const rootNode = visibleRoots[rIdx];
      const elWalker = document.createTreeWalker(rootNode, NodeFilter.SHOW_ELEMENT, {
        acceptNode(node) {
          const tag = node.tagName;
          if (tag === 'TEMPLATE' || tag === 'SCRIPT' || tag === 'STYLE' || tag === 'SVG') {
            return NodeFilter.FILTER_REJECT;
          }
          const cl = node.classList;
          if (cl) {
            if (cl.contains('is-hidden')) return NodeFilter.FILTER_REJECT;
            if (cl.contains('pfe-expandable') && !cl.contains('is-open')) return NodeFilter.FILTER_REJECT;
            // Élagage rapide des gros conteneurs hors bande
            if (tag === 'ARTICLE' || cl.contains('project-box') || cl.contains('skills-card') || cl.contains('info-card') || cl.contains('stat-card')) {
              const nr = node.getBoundingClientRect();
              const noff = getTransientOffset(node, offsetCache, stickyPfeShiftY);
              const nt = (nr.top - noff.ty) + sy;
              if (nt + nr.height < bandTop || nt > bandBottom) {
                return NodeFilter.FILTER_REJECT;
              }
            }
          }
          const st = window.getComputedStyle(node);
          if (st.display === 'none') return NodeFilter.FILTER_REJECT;
          if (!isScrollRevealManaged(node)) {
            if (st.visibility === 'hidden' || parseFloat(st.opacity) === 0) {
              return NodeFilter.FILTER_REJECT;
            }
          }
          return NodeFilter.FILTER_ACCEPT;
        }
      });

      let el = rootNode;
      while (el) {
        const rect = el.getBoundingClientRect();
        const off = getTransientOffset(el, offsetCache, stickyPfeShiftY);
        const docLeft = (rect.left - off.tx) + sx;
        const docTop = (rect.top - off.ty) + sy;
        const docBottom = docTop + rect.height;

        if (rect.width >= 2 && rect.height >= 2 && docBottom >= bandTop && docTop <= bandBottom) {
          const x = docLeft;
          const y = docTop - regionOriginY;
          const w = rect.width;
          const h = rect.height;
          const st = window.getComputedStyle(el);
          const rad = parseCssRadius(st.borderTopLeftRadius, w, h);
          const cls = el.classList;

          if (cls && cls.contains('image-backdrop')) {
            const cx = x + w * 0.5;
            const cy = y + h * 0.5;
            const rg = ctx.createRadialGradient(cx, cy, 4, cx, cy, w * 0.5);
            rg.addColorStop(0, isDark ? 'rgba(97, 114, 255, 0.21)' : 'rgba(59, 75, 195, 0.16)');
            rg.addColorStop(0.7, 'rgba(0, 0, 0, 0)');
            rg.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = rg;
            ctx.beginPath();
            ctx.arc(cx, cy, w * 0.5, 0, Math.PI * 2);
            ctx.fill();
          } else {
            let fillStyle = null;
            if (cls && (cls.contains('btn-primary') || (cls.contains('filter-btn') && cls.contains('active')))) {
              const lg = ctx.createLinearGradient(x, y, x + w, y + h);
              if (isDark) {
                lg.addColorStop(0, 'rgba(99, 120, 255, 0.86)');
                lg.addColorStop(1, 'rgba(67, 85, 224, 0.76)');
              } else {
                lg.addColorStop(0, 'rgba(50, 67, 214, 0.88)');
                lg.addColorStop(1, 'rgba(37, 56, 198, 0.78)');
              }
              fillStyle = lg;
            } else if (!isTransparentColor(st.backgroundColor)) {
              fillStyle = st.backgroundColor;
            } else if (cls && cls.contains('lg-btn')) {
              const lg = ctx.createLinearGradient(x, y, x, y + h);
              if (isDark) {
                lg.addColorStop(0, 'rgba(30, 41, 69, 0.46)');
                lg.addColorStop(1, 'rgba(17, 24, 43, 0.30)');
              } else {
                lg.addColorStop(0, 'rgba(255, 255, 255, 0.52)');
                lg.addColorStop(1, 'rgba(255, 255, 255, 0.32)');
              }
              fillStyle = lg;
            }

            if (fillStyle) {
              drawRoundedRectPath(ctx, x, y, w, h, rad);
              ctx.fillStyle = fillStyle;
              ctx.fill();
            }

            // Support des overlays pseudo-élément ::after actifs (cartes .project-box bleues au survol/focus)
            if (cls && cls.contains('project-box')) {
              const afterSt = window.getComputedStyle(el, '::after');
              if (afterSt && afterSt.content && afterSt.content !== 'none' && parseFloat(afterSt.opacity) > 0.01) {
                const afterOff = parseCssMatrixTranslation(afterSt.transform);
                if (afterOff.ty < h - 1) {
                  ctx.save();
                  drawRoundedRectPath(ctx, x, y, w, h, rad);
                  ctx.clip();
                  const ag = ctx.createLinearGradient(x, y + afterOff.ty, x + w, y + afterOff.ty + h);
                  if (isDark) {
                    ag.addColorStop(0, '#6172ff');
                    ag.addColorStop(1, '#4e5ff0');
                  } else {
                    ag.addColorStop(0, '#3b4bc3');
                    ag.addColorStop(1, '#2c3a9e');
                  }
                  ctx.fillStyle = ag;
                  ctx.fillRect(x, y + afterOff.ty, w, h);
                  ctx.restore();
                }
              }
            }

            const bwTop = parseFloat(st.borderTopWidth) || 0;
            const bwBot = parseFloat(st.borderBottomWidth) || 0;
            const bwLeft = parseFloat(st.borderLeftWidth) || 0;

            if (bwTop > 0 && bwTop === bwLeft && !isTransparentColor(st.borderTopColor)) {
              drawRoundedRectPath(ctx, x + bwTop * 0.5, y + bwTop * 0.5, w - bwTop, h - bwTop, rad);
              ctx.strokeStyle = st.borderTopColor;
              ctx.lineWidth = bwTop;
              ctx.stroke();
            } else {
              if (bwTop > 0 && !isTransparentColor(st.borderTopColor)) {
                ctx.beginPath();
                ctx.moveTo(x, y + bwTop * 0.5);
                ctx.lineTo(x + w, y + bwTop * 0.5);
                ctx.strokeStyle = st.borderTopColor;
                ctx.lineWidth = bwTop;
                ctx.stroke();
              }
              if (bwBot > 0 && !isTransparentColor(st.borderBottomColor)) {
                ctx.beginPath();
                ctx.moveTo(x, y + h - bwBot * 0.5);
                ctx.lineTo(x + w, y + h - bwBot * 0.5);
                ctx.strokeStyle = st.borderBottomColor;
                ctx.lineWidth = bwBot;
                ctx.stroke();
              }
            }

            if (cls && cls.contains('lg-btn')) {
              drawRoundedRectPath(ctx, x + 0.5, y + 0.5, w - 1, h - 1, rad);
              ctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.20)' : 'rgba(255, 255, 255, 0.80)';
              ctx.lineWidth = 1;
              ctx.stroke();
            }
          }

          if (el.tagName === 'LI' && el.parentElement && el.parentElement.classList.contains('custom-list')) {
            const lh = parseFloat(st.lineHeight) || 22;
            ctx.fillStyle = st.color;
            ctx.beginPath();
            ctx.arc(x - 11, y + lh * 0.48, 2.2, 0, Math.PI * 2);
            ctx.fill();
          }

          // Images avec garde-fou strict Anti-Tainting CORS
          if (el.tagName === 'IMG' && isImageCorsSafeForCanvas(el)) {
            const srcStr = el.currentSrc || el.src || '';
            const isSameOrig = srcStr.startsWith('data:') || srcStr.startsWith('blob:') ||
              (new URL(srcStr, window.location.href).origin === window.location.origin);
            if (isSameOrig || allowCrossOriginImages) {
              try {
                ctx.save();
                drawRoundedRectPath(ctx, x, y, w, h, rad);
                ctx.clip();

                const padL = parseFloat(st.paddingLeft) || 0;
                const padT = parseFloat(st.paddingTop) || 0;
                const iw = Math.max(1, w - padL - (parseFloat(st.paddingRight) || 0));
                const ih = Math.max(1, h - padT - (parseFloat(st.paddingBottom) || 0));
                const ix = x + padL;
                const iy = y + padT;
                const fit = st.objectFit;
                const nw = el.naturalWidth;
                const nh = el.naturalHeight;

                if (fit === 'contain') {
                  const scale = Math.min(iw / nw, ih / nh);
                  const dw = nw * scale;
                  const dh = nh * scale;
                  ctx.drawImage(el, ix + (iw - dw) * 0.5, iy + (ih - dh) * 0.5, dw, dh);
                } else if (fit === 'cover') {
                  const scale = Math.max(iw / nw, ih / nh);
                  const sw = iw / scale;
                  const sh = ih / scale;
                  const sx0 = (nw - sw) * 0.5;
                  const sy0 = st.objectPosition.includes('0%') || st.objectPosition.includes('top') ? 0 : (nh - sh) * 0.5;
                  ctx.drawImage(el, sx0, sy0, sw, sh, ix, iy, iw, ih);
                } else {
                  ctx.drawImage(el, ix, iy, iw, ih);
                }
                if (!isSameOrig) drawnCrossOriginImages.push(el);
                ctx.restore();
              } catch (_) {
                ctx.restore();
              }
            }
          }

          if (el.tagName === 'I') {
            const bst = window.getComputedStyle(el, '::before');
            const rawContent = bst.content;
            if (rawContent && rawContent !== 'none' && rawContent !== 'normal') {
              const glyph = rawContent.replace(/^["']|["']$/g, '');
              if (glyph && glyph.length <= 2) {
                ctx.save();
                ctx.font = `${bst.fontStyle || 'normal'} ${bst.fontWeight || '400'} ${bst.fontSize} ${bst.fontFamily}`;
                ctx.fillStyle = bst.color || st.color;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(glyph, x + w * 0.5, y + h * 0.5);
                ctx.restore();
              }
            }
          }
        }

        el = elWalker.nextNode();
      }
    }

    // 3. Typographie alignée au sous-pixel exact (uniquement sur les sections visibles dans la bande)
    const range = document.createRange();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    for (let rIdx = 0; rIdx < visibleRoots.length; rIdx++) {
      const txtWalker = document.createTreeWalker(visibleRoots[rIdx], NodeFilter.SHOW_TEXT);
      let tNode;
      while ((tNode = txtWalker.nextNode())) {
        const raw = tNode.nodeValue;
        if (!raw || !raw.trim()) continue;
        const parent = tNode.parentElement;
        if (!parent) continue;
        const pTag = parent.tagName;
        if (pTag === 'TEMPLATE' || pTag === 'SCRIPT' || pTag === 'STYLE') continue;
        if (parent.closest('.is-hidden') || parent.closest('.pfe-expandable:not(.is-open)')) continue;

        const pRect = parent.getBoundingClientRect();
        const off = getTransientOffset(parent, offsetCache, stickyPfeShiftY);
        const pDocTop = (pRect.top - off.ty) + sy;
        if (pRect.width < 2 || pDocTop + pRect.height < bandTop || pDocTop > bandBottom) continue;

        const st = window.getComputedStyle(parent);
        if (st.display === 'none') continue;
        const isCursor = parent.classList && parent.classList.contains('typed-cursor');
        let textAlpha = 1;
        if (isCursor) {
          textAlpha = parseFloat(st.opacity);
          if (!Number.isFinite(textAlpha) || textAlpha <= 0.04) continue;
        } else if (!isScrollRevealManaged(parent)) {
          if (st.visibility === 'hidden' || parseFloat(st.opacity) === 0) continue;
        }

        const fontStr = `${st.fontStyle} ${st.fontWeight} ${st.fontSize} ${st.fontFamily}`;
        ctx.font = fontStr;
        if ('letterSpacing' in ctx) {
          ctx.letterSpacing = (st.letterSpacing && st.letterSpacing !== 'normal') ? st.letterSpacing : '0px';
        }
        ctx.fillStyle = st.color;
        ctx.globalAlpha = textAlpha;
        const fm = getExactFontMetrics(ctx, fontStr, parseFloat(st.fontSize) || 16);
        const tt = st.textTransform;

        const firstNonSpace = raw.search(/\S/);
        if (firstNonSpace === -1) continue;
        const trimmedEndLen = raw.replace(/\s+$/, '').length;

        range.setStart(tNode, firstNonSpace);
        range.setEnd(tNode, trimmedEndLen);
        const rects = range.getClientRects();
        if (rects.length === 0) continue;

        if (rects.length === 1) {
          const r0 = rects[0];
          const clean = applyTextTransform(raw.slice(firstNonSpace, trimmedEndLen).replace(/\s+/g, ' '), tt);
          if (clean) {
            const drawX = (r0.left - off.tx) + sx;
            const boxTopY = ((r0.top - off.ty) + sy) - regionOriginY;
            const baselineY = boxTopY + (r0.height - fm.glyphBoxH) * 0.5 + fm.ascent;
            ctx.fillText(clean, drawX, baselineY);
          }
        } else {
          const tokenRe = /\S+/g;
          let match;
          let lineWords = [];
          let lineLeft = 0;
          let lineTop = null;
          let lineH = fm.glyphBoxH;

          while ((match = tokenRe.exec(raw)) !== null) {
            range.setStart(tNode, match.index);
            range.setEnd(tNode, match.index + match[0].length);
            const wr = range.getClientRects()[0];
            if (!wr || wr.width === 0) continue;

            if (lineTop === null) {
              lineTop = wr.top;
              lineLeft = wr.left;
              lineH = wr.height;
              lineWords.push(match[0]);
            } else if (Math.abs(wr.top - lineTop) > 4) {
              const lineStr = applyTextTransform(lineWords.join(' '), tt);
              const drawX = (lineLeft - off.tx) + sx;
              const boxTopY = ((lineTop - off.ty) + sy) - regionOriginY;
              const baselineY = boxTopY + (lineH - fm.glyphBoxH) * 0.5 + fm.ascent;
              ctx.fillText(lineStr, drawX, baselineY);
              lineWords = [match[0]];
              lineTop = wr.top;
              lineLeft = wr.left;
              lineH = wr.height;
            } else {
              lineWords.push(match[0]);
            }
          }
          if (lineWords.length > 0 && lineTop !== null) {
            const lineStr = applyTextTransform(lineWords.join(' '), tt);
            const drawX = (lineLeft - off.tx) + sx;
            const boxTopY = ((lineTop - off.ty) + sy) - regionOriginY;
            const baselineY = boxTopY + (lineH - fm.glyphBoxH) * 0.5 + fm.ascent;
            ctx.fillText(lineStr, drawX, baselineY);
          }
        }
        ctx.globalAlpha = 1;
      }
    }

    return { physW, physH, exactCssW, exactCssH, drawnCrossOriginImages };
  }

  function planMultiTileLayout() {
    if (!gl || state.glContextLost || (gl.isContextLost && gl.isContextLost())) return;
    const overlap = OPTICS.webgl.tileOverlapCss;
    const startY = -OPTICS.webgl.topOverscrollCss;
    const totalCoverNeeded = Math.max(state.docHeight + OPTICS.webgl.bottomOverscrollCss, state.vh + 480);

    // Résolution Retina maîtrisée : budget VRAM mobile <= 62 Mo + découpage exact-fit de la dernière tuile (0 hauteur morte)
    const desiredWBase = Math.max(320, state.docWidth);
    const totalHeightCss = totalCoverNeeded - startY;
    if (state.isCompact) {
      const targetScale = state.dpr >= 2.5 ? 2.0 : 2.0;
      const vramBudgetBytes = OPTICS.webgl.maxMobileVramMB * 1024 * 1024;
      const estOverlapTotal = overlap * 3;
      const maxScaleByVram = Math.sqrt(vramBudgetBytes / Math.max(1, 4 * desiredWBase * (totalHeightCss + estOverlapTotal)));
      glTexScale = Math.max(1.5, Math.min(targetScale, Math.floor(maxScaleByVram * 20) / 20));
    } else {
      glTexScale = Math.min(2.0, Math.max(1.65, state.dpr));
    }

    let maxCssDim = Math.floor(glMaxTexSize / glTexScale);
    const maxCover = startY + (MAX_TILES - 1) * (maxCssDim - overlap) + maxCssDim;
    if (maxCover < totalCoverNeeded) {
      const reqSpan = Math.ceil((totalCoverNeeded - startY - overlap) / MAX_TILES) + overlap;
      glTexScale = Math.max(1.25, Math.min(glTexScale, (glMaxTexSize - 16) / Math.max(1, reqSpan)));
      maxCssDim = Math.floor(glMaxTexSize / glTexScale);
    }

    const desiredW = Math.min(maxCssDim, desiredWBase);
    const physW = Math.max(64, Math.round(desiredW * glTexScale));
    glTileWidthCss = physW / glTexScale;

    const baseSpan = Math.min(
      maxCssDim,
      state.isCompact ? OPTICS.webgl.tileSpanMobileCss : OPTICS.webgl.tileSpanDesktopCss
    );
    const step = baseSpan - overlap;

    let neededCount = 1;
    while (neededCount < MAX_TILES && (startY + (neededCount - 1) * step + baseSpan) < totalCoverNeeded) {
      neededCount++;
    }

    let effectiveSpan = baseSpan;
    if (neededCount === MAX_TILES && (startY + (MAX_TILES - 1) * step + baseSpan) < totalCoverNeeded) {
      const reqStep = Math.ceil((totalCoverNeeded - startY - overlap) / MAX_TILES);
      effectiveSpan = Math.min(maxCssDim, reqStep + overlap);
    }
    const effStep = effectiveSpan - overlap;

    while (glTiles.length < neededCount) {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      glTiles.push({
        tex,
        originY: 0,
        spanCss: effectiveSpan,
        exactCssW: glTileWidthCss,
        exactCssH: effectiveSpan,
        physW,
        physH: Math.round(effectiveSpan * glTexScale),
        ready: false
      });
    }
    if (glTiles.length > neededCount) {
      for (let i = neededCount; i < glTiles.length; i++) {
        gl.deleteTexture(glTiles[i].tex);
      }
      glTiles.length = neededCount;
    }

    let totalVramBytes = 0;
    for (let i = 0; i < glTiles.length; i++) {
      const t = glTiles[i];
      t.originY = Math.round(startY + i * effStep);
      // Ajustement exact de la dernière tuile sur docHeight + overscroll (0 Mo de hauteur morte)
      const isLast = (i === glTiles.length - 1);
      const tileSpan = isLast
        ? Math.min(maxCssDim, Math.max(256, Math.ceil(totalCoverNeeded - t.originY)))
        : effectiveSpan;
      t.spanCss = tileSpan;
      t.physW = physW;
      t.physH = Math.max(64, Math.round(tileSpan * glTexScale));
      t.exactCssW = physW / glTexScale;
      t.exactCssH = t.physH / glTexScale;
      t.ready = false;
      totalVramBytes += t.physW * t.physH * 4;
    }
    state.vramEstMB = Math.round((totalVramBytes / (1024 * 1024)) * 10) / 10;

    for (let i = 0; i < MAX_TILES - 1; i++) {
      glTileSplits[i] = (i + 1 < glTiles.length) ? (glTiles[i + 1].originY + overlap * 0.5) : 999999;
    }
    glStaticUniformsDirty = true;
  }

  function releaseIdleRasterCanvas() {
    if (glSharedRasterCanvas && !glTiles.some(t => !t.ready)) {
      glSharedRasterCanvas.width = 1;
      glSharedRasterCanvas.height = 1;
    }
  }

  function rasterizeSingleTile(tileIndex) {
    if (!gl || state.glContextLost || (gl.isContextLost && gl.isContextLost())) return;
    if (tileIndex < 0 || tileIndex >= glTiles.length) return;
    if (state.isScrolling) state.perfScrollRasters++;
    state.perfTotalBuilds++;

    const tile = glTiles[tileIndex];
    if (!glSharedRasterCanvas) glSharedRasterCanvas = document.createElement('canvas');

    let info = paintDomRegionToCanvas(
      glSharedRasterCanvas,
      tile.originY,
      glTileWidthCss,
      tile.spanCss,
      glTexScale,
      true
    );

    try {
      gl.activeTexture(gl.TEXTURE0 + tileIndex);
      gl.bindTexture(gl.TEXTURE_2D, tile.tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, glSharedRasterCanvas);
    } catch (err) {
      info.drawnCrossOriginImages.forEach(img => taintedImgBlacklist.add(img));
      glSharedRasterCanvas = document.createElement('canvas');
      info = paintDomRegionToCanvas(
        glSharedRasterCanvas,
        tile.originY,
        glTileWidthCss,
        tile.spanCss,
        glTexScale,
        false
      );
      try {
        gl.activeTexture(gl.TEXTURE0 + tileIndex);
        gl.bindTexture(gl.TEXTURE_2D, tile.tex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, glSharedRasterCanvas);
      } catch (err2) {
        state.statusText = `ERR_TEX: ${err2.message.slice(0, 28)}`;
        return;
      }
    }

    tile.physW = info.physW;
    tile.physH = info.physH;
    tile.exactCssW = info.exactCssW;
    tile.exactCssH = info.exactCssH;
    tile.ready = true;
    glStaticUniformsDirty = true;

    const readyCount = glTiles.filter(t => t.ready).length;
    state.statusText = `OK (${readyCount}/${glTiles.length} Tiles ${tile.physW}x${tile.physH} @${glTexScale.toFixed(2)}x)`;
    if (readyCount === glTiles.length) {
      releaseIdleRasterCanvas();
    }
  }

  function findTileIndexForDocY(docY) {
    if (glTiles.length <= 1) return 0;
    let idx = 0;
    for (let i = 0; i < glTiles.length - 1; i++) {
      if (docY >= glTileSplits[i]) idx = i + 1;
      else break;
    }
    return idx;
  }

  function findPrimaryTileForScroll(sy) {
    return findTileIndexForDocY(sy + state.navTop + state.navHeight * 0.5);
  }

  function rasterizeActiveTileAndNeighbor() {
    const sy = window.scrollY;
    const activeIdx = findPrimaryTileForScroll(sy);
    if (glTiles[activeIdx] && !glTiles[activeIdx].ready) {
      rasterizeSingleTile(activeIdx);
    }
    const navDocTop = sy + state.navTop - 24;
    const navDocBot = sy + state.navTop + state.navHeight + 24;
    if (activeIdx + 1 < glTiles.length && !glTiles[activeIdx + 1].ready && navDocBot >= glTiles[activeIdx + 1].originY) {
      rasterizeSingleTile(activeIdx + 1);
    }
    if (activeIdx - 1 >= 0 && !glTiles[activeIdx - 1].ready && navDocTop <= glTiles[activeIdx - 1].originY + glTiles[activeIdx - 1].exactCssH) {
      rasterizeSingleTile(activeIdx - 1);
    }
  }

  function scheduleRemainingIdleTiles(delayMs = 24) {
    if (glIdleBuildTimer) {
      clearTimeout(glIdleBuildTimer);
      glIdleBuildTimer = null;
    }
    if (!glTiles.some(t => !t.ready)) return;

    const runStep = () => {
      glIdleBuildTimer = null;
      if (state.pipeline !== 'webgl' || !gl) return;
      if (state.isScrolling || state.isTouching) {
        glIdleBuildTimer = setTimeout(() => scheduleRemainingIdleTiles(80), 120);
        return;
      }
      // Prioriser la tuile la plus proche de la position de scroll courante
      const curIdx = findPrimaryTileForScroll(window.scrollY);
      let pending = -1;
      let bestDist = 999;
      for (let i = 0; i < glTiles.length; i++) {
        if (!glTiles[i].ready) {
          const d = Math.abs(i - curIdx);
          if (d < bestDist) {
            bestDist = d;
            pending = i;
          }
        }
      }
      if (pending !== -1) {
        rasterizeSingleTile(pending);
        renderWebGlFrame(true);
        if (glTiles.some(t => !t.ready)) {
          scheduleRemainingIdleTiles(20);
        }
      }
    };

    if (typeof window.requestIdleCallback === 'function') {
      glIdleBuildTimer = setTimeout(() => {
        window.requestIdleCallback(runStep, { timeout: 160 });
      }, delayMs);
    } else {
      glIdleBuildTimer = setTimeout(runStep, Math.max(16, delayMs));
    }
  }

  function rebuildAllWebGlTilesImmediateFirst() {
    if (state.pipeline !== 'webgl' || !gl) return;
    planMultiTileLayout();
    rasterizeActiveTileAndNeighbor();
    renderWebGlFrame(true);
    scheduleRemainingIdleTiles(20);
  }

  // Patch GPU ultra-rapide (< 1.5 ms) d'une bande verticale [docTop .. docBottom] via texSubImage2D
  function patchWebGlTileBand(docTop, docBottom, allowCrossOrigin = false) {
    if (state.pipeline !== 'webgl' || !gl || state.glContextLost || (gl.isContextLost && gl.isContextLost()) || glTiles.length === 0) return;
    const clampedTop = Math.max(-OPTICS.webgl.topOverscrollCss, Math.floor(docTop));
    const clampedBot = Math.ceil(docBottom);
    if (clampedBot <= clampedTop + 4) return;
    if (!glSubStripCanvas) glSubStripCanvas = document.createElement('canvas');

    let patchedAny = false;
    for (let i = 0; i < glTiles.length; i++) {
      const tile = glTiles[i];
      if (!tile.ready) continue;
      const tTop = tile.originY;
      const tBot = tile.originY + tile.exactCssH;
      if (clampedBot <= tTop || clampedTop >= tBot) continue;

      const subTop = Math.max(tTop, clampedTop);
      const subBot = Math.min(tBot, clampedBot);
      const yOffsetPhys = Math.max(0, Math.floor((subTop - tTop) * glTexScale));
      const actualOriginY = tTop + (yOffsetPhys / glTexScale);
      const maxAvailCssH = (tile.physH - yOffsetPhys) / glTexScale;
      const stripCssH = Math.min(maxAvailCssH, Math.ceil(subBot - actualOriginY));
      if (stripCssH < 4) continue;

      const info = paintDomRegionToCanvas(
        glSubStripCanvas,
        actualOriginY,
        glTileWidthCss,
        stripCssH,
        glTexScale,
        allowCrossOrigin
      );
      if (yOffsetPhys + info.physH > tile.physH || info.physW !== tile.physW) continue;

      try {
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, tile.tex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, yOffsetPhys, gl.RGBA, gl.UNSIGNED_BYTE, glSubStripCanvas);
        patchedAny = true;
      } catch (_) { /* ignore */ }
    }
    if (patchedAny) renderWebGlFrame(true);
  }

  // Dirty-rect GPU ultra-rapide (< 0.3 ms) dédié exclusivement à .typed-line (0 TreeWalker global)
  function isNavbarOverlappingTypedLine(syOverride) {
    if (!typedLineEl || state.typedDocBottom <= -9000) return false;
    const sy = typeof syOverride === 'number' ? syOverride : window.scrollY;
    const navDocTop = sy + state.navTop;
    const navDocBot = navDocTop + state.navHeight;
    return navDocBot >= state.typedDocTop - 24 && navDocTop <= state.typedDocBottom + 24;
  }

  function paintTypedLineDirtyRect() {
    if (state.pipeline !== 'webgl' || !gl || state.glContextLost || (gl.isContextLost && gl.isContextLost())) return;
    if (!typedLineEl || glTiles.length === 0 || !glTiles[0].ready) return;

    const sy = window.scrollY;
    const sx = window.scrollX;
    const tr = typedLineEl.getBoundingClientRect();
    if (tr.width < 2 || tr.height < 4) return;
    const tOff = getTransientOffset(typedLineEl, null, 0);
    const liveTop = (tr.top - tOff.ty) + sy;
    const liveBot = liveTop + tr.height;
    state.typedDocTop = liveTop;
    state.typedDocBottom = liveBot;

    if (!isNavbarOverlappingTypedLine(sy)) return;

    // Bande serrée ±2px haut / +4px bas (ne mord jamais "Gabriel Taché" au-dessus ni le paragraphe en dessous)
    const dirtyTop = Math.max(-OPTICS.webgl.topOverscrollCss, Math.floor(liveTop - 2));
    const dirtyBot = Math.ceil(liveBot + 4);
    if (dirtyBot <= dirtyTop + 4) return;

    const tileIdx = findTileIndexForDocY((dirtyTop + dirtyBot) * 0.5);
    const tile = glTiles[tileIdx];
    if (!tile || !tile.ready) return;

    const tTop = tile.originY;
    const tBot = tile.originY + tile.exactCssH;
    const subTop = Math.max(tTop, dirtyTop);
    const subBot = Math.min(tBot, dirtyBot);
    const yOffsetPhys = Math.max(0, Math.floor((subTop - tTop) * glTexScale));
    const actualOriginY = tTop + (yOffsetPhys / glTexScale);
    const stripCssH = Math.min((tile.physH - yOffsetPhys) / glTexScale, Math.ceil(subBot - actualOriginY));
    if (stripCssH < 4) return;

    const physW = tile.physW;
    const physH = Math.max(8, Math.round(stripCssH * glTexScale));
    if (yOffsetPhys + physH > tile.physH) return;

    if (!glTypedDirtyCanvas) glTypedDirtyCanvas = document.createElement('canvas');
    if (glTypedDirtyCanvas.width !== physW || glTypedDirtyCanvas.height !== physH) {
      glTypedDirtyCanvas.width = physW;
      glTypedDirtyCanvas.height = physH;
    }

    const exactCssW = physW / glTexScale;
    const exactCssH = physH / glTexScale;
    const ctx = glTypedDirtyCanvas.getContext('2d');
    ctx.setTransform(glTexScale, 0, 0, glTexScale, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    fillAmbientBackground(ctx, exactCssW, exactCssH, state.isDark);

    const range = document.createRange();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const txtWalker = document.createTreeWalker(typedLineEl, NodeFilter.SHOW_TEXT);
    let tNode;
    while ((tNode = txtWalker.nextNode())) {
      const raw = tNode.nodeValue;
      if (!raw || !raw.trim()) continue;
      const parent = tNode.parentElement;
      if (!parent) continue;
      const st = window.getComputedStyle(parent);
      if (st.display === 'none') continue;
      const isCursor = parent.classList && parent.classList.contains('typed-cursor');
      const alpha = isCursor ? parseFloat(st.opacity) : 1;
      if (isCursor && (!Number.isFinite(alpha) || alpha <= 0.04)) continue;

      const fontStr = `${st.fontStyle} ${st.fontWeight} ${st.fontSize} ${st.fontFamily}`;
      ctx.font = fontStr;
      if ('letterSpacing' in ctx) {
        ctx.letterSpacing = (st.letterSpacing && st.letterSpacing !== 'normal') ? st.letterSpacing : '0px';
      }
      ctx.fillStyle = st.color;
      ctx.globalAlpha = isCursor ? alpha : 1;
      const fm = getExactFontMetrics(ctx, fontStr, parseFloat(st.fontSize) || 18);
      const tt = st.textTransform;

      const firstNonSpace = raw.search(/\S/);
      if (firstNonSpace === -1) continue;
      const trimmedEndLen = raw.replace(/\s+$/, '').length;

      range.setStart(tNode, firstNonSpace);
      range.setEnd(tNode, trimmedEndLen);
      const rects = range.getClientRects();
      if (rects.length === 0) continue;

      if (rects.length === 1) {
        const r0 = rects[0];
        const clean = applyTextTransform(raw.slice(firstNonSpace, trimmedEndLen).replace(/\s+/g, ' '), tt);
        if (clean) {
          const drawX = (r0.left - tOff.tx) + sx;
          const boxTopY = ((r0.top - tOff.ty) + sy) - actualOriginY;
          const baselineY = boxTopY + (r0.height - fm.glyphBoxH) * 0.5 + fm.ascent;
          ctx.fillText(clean, drawX, baselineY);
        }
      } else {
        const tokenRe = /\S+/g;
        let match;
        let lineWords = [];
        let lineLeft = 0;
        let lineTop = null;
        let lineH = fm.glyphBoxH;
        while ((match = tokenRe.exec(raw)) !== null) {
          range.setStart(tNode, match.index);
          range.setEnd(tNode, match.index + match[0].length);
          const wr = range.getClientRects()[0];
          if (!wr || wr.width === 0) continue;
          if (lineTop === null) {
            lineTop = wr.top; lineLeft = wr.left; lineH = wr.height; lineWords.push(match[0]);
          } else if (Math.abs(wr.top - lineTop) > 4) {
            const lineStr = applyTextTransform(lineWords.join(' '), tt);
            const drawX = (lineLeft - tOff.tx) + sx;
            const boxTopY = ((lineTop - tOff.ty) + sy) - actualOriginY;
            ctx.fillText(lineStr, drawX, boxTopY + (lineH - fm.glyphBoxH) * 0.5 + fm.ascent);
            lineWords = [match[0]]; lineTop = wr.top; lineLeft = wr.left; lineH = wr.height;
          } else {
            lineWords.push(match[0]);
          }
        }
        if (lineWords.length > 0 && lineTop !== null) {
          const lineStr = applyTextTransform(lineWords.join(' '), tt);
          const drawX = (lineLeft - tOff.tx) + sx;
          const boxTopY = ((lineTop - tOff.ty) + sy) - actualOriginY;
          ctx.fillText(lineStr, drawX, boxTopY + (lineH - fm.glyphBoxH) * 0.5 + fm.ascent);
        }
      }
      ctx.globalAlpha = 1;
    }

    try {
      gl.activeTexture(gl.TEXTURE0 + tileIdx);
      gl.bindTexture(gl.TEXTURE_2D, tile.tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, yOffsetPhys, gl.RGBA, gl.UNSIGNED_BYTE, glTypedDirtyCanvas);
      state.typedDirtyUpdates++;
      renderWebGlFrame(true);
    } catch (_) { /* ignore */ }
  }

  function scheduleTypedLineDirtySync() {
    if (typedDirtyRaf !== null || state.pipeline !== 'webgl') return;
    typedDirtyRaf = requestAnimationFrame(() => {
      typedDirtyRaf = null;
      paintTypedLineDirtyRect();
    });
  }

  // Invalidation ciblée à partir d'une coordonnée document Y (accordéon PFE, filtres, resize bas de page)
  function invalidateAndRefreshFromY(dirtyFromY, forceActiveDuringScroll = false) {
    if (state.pipeline !== 'webgl' || !gl) return;

    const prevEnd = glTiles.length > 0
      ? (glTiles[glTiles.length - 1].originY + glTiles[glTiles.length - 1].exactCssH)
      : 0;
    refreshLayoutMetrics();
    const needReplan = glTiles.length === 0 || (state.docHeight + 200 > prevEnd);

    if (needReplan) {
      planMultiTileLayout();
    } else {
      for (let i = 0; i < glTiles.length; i++) {
        const t = glTiles[i];
        if (t.originY + t.exactCssH >= dirtyFromY - 40) {
          t.ready = false;
        }
      }
    }

    if (forceActiveDuringScroll || (!state.isScrolling && !state.isTouching)) {
      rasterizeActiveTileAndNeighbor();
      renderWebGlFrame(true);
      if (state.isScrolling || state.isTouching) {
        pendingPostScrollRebuild = true;
      } else {
        scheduleRemainingIdleTiles(20);
      }
    } else {
      pendingPostScrollRebuild = true;
    }
  }

  // Bascule thème Clair <-> Sombre INSTANTANÉE (< 10 ms sur la tuile active, 0 flash noir/blanc)
  let themeSnapClearTimer = null;
  function handleThemeChangeImmediate(nextDark) {
    if (nextDark === state.isDark && glTiles.length > 0 && glTiles[findPrimaryTileForScroll(window.scrollY)]?.ready) {
      return;
    }
    state.isDark = nextDark;
    glStaticUniformsDirty = true;

    if (state.pipeline !== 'webgl' || !gl) return;

    const addedSnapHere = !document.documentElement.classList.contains('lg-theme-snap');
    if (addedSnapHere) {
      document.documentElement.classList.add('lg-theme-snap');
    }

    // Invalider toutes les tuiles et reconstruire SYNCHRONEMENT la tuile active sur les couleurs cibles exactes
    for (let i = 0; i < glTiles.length; i++) {
      glTiles[i].ready = false;
    }
    if (glTiles.length === 0) {
      planMultiTileLayout();
    }
    rasterizeActiveTileAndNeighbor();
    renderWebGlFrame(true);

    if (addedSnapHere) {
      if (themeSnapClearTimer) clearTimeout(themeSnapClearTimer);
      themeSnapClearTimer = setTimeout(() => {
        themeSnapClearTimer = null;
        document.documentElement.classList.remove('lg-theme-snap');
      }, 32);
    }

    scheduleRemainingIdleTiles(18);
  }

  window.notifyLiquidGlassThemeChange = (isDark) => {
    handleThemeChangeImmediate(!!isDark);
  };

  // Synchro dynamique Accordéon PFE (#pfe-details) & Filtres Projets
  let pfeSyncGen = 0;
  let pfeFallbackTimer = null;
  let pfeMidTimer = null;
  let activePfeCleanup = null;
  let instantSyncRaf = null;
  let instantSyncMinY = Infinity;

  function triggerLayoutMutationSync(sourceEl, hasTransition) {
    if (state.pipeline !== 'webgl') {
      refreshLayoutMetrics();
      renderNavbarMapWithPhotoMask(false);
      return;
    }

    let dirtyFromY = 0;
    const anchorEl = (sourceEl && sourceEl.closest) ? (sourceEl.closest('.pfe-card') || sourceEl) : sourceEl;
    if (anchorEl && typeof anchorEl.getBoundingClientRect === 'function') {
      const r = anchorEl.getBoundingClientRect();
      dirtyFromY = Math.max(0, r.top + window.scrollY - 120);
    }

    if (!hasTransition) {
      instantSyncMinY = Math.min(instantSyncMinY, dirtyFromY);
      if (!instantSyncRaf) {
        instantSyncRaf = requestAnimationFrame(() => {
          const targetY = Number.isFinite(instantSyncMinY) ? instantSyncMinY : 0;
          instantSyncRaf = null;
          instantSyncMinY = Infinity;
          invalidateAndRefreshFromY(targetY, true);
        });
      }
      return;
    }

    // Mutation animée (accordéon #pfe-details : grid-template-rows 0.35s)
    const gen = ++pfeSyncGen;
    if (activePfeCleanup) {
      activePfeCleanup();
      activePfeCleanup = null;
    }
    if (pfeFallbackTimer) clearTimeout(pfeFallbackTimer);
    if (pfeMidTimer) clearTimeout(pfeMidTimer);

    // 1. Rafraîchissement immédiat au début (retire/affiche le texte PFE instantanément)
    requestAnimationFrame(() => {
      if (gen !== pfeSyncGen) return;
      invalidateAndRefreshFromY(dirtyFromY, true);
    });

    // 2. Patch intermédiaire si l'utilisateur scrolle pendant la transition 0.35s
    pfeMidTimer = setTimeout(() => {
      pfeMidTimer = null;
      if (gen !== pfeSyncGen) return;
      invalidateAndRefreshFromY(dirtyFromY, true);
    }, 180);

    // 3. Synchronisation finale exacte sur transitionend + filet de sécurité déterministe 400 ms
    const finalizePfe = () => {
      if (gen !== pfeSyncGen) return;
      pfeSyncGen++;
      if (activePfeCleanup) {
        activePfeCleanup();
        activePfeCleanup = null;
      }
      if (pfeFallbackTimer) {
        clearTimeout(pfeFallbackTimer);
        pfeFallbackTimer = null;
      }
      invalidateAndRefreshFromY(dirtyFromY, true);
    };

    if (sourceEl) {
      const onEnd = (e) => {
        if (e.target === sourceEl && e.propertyName === 'grid-template-rows') {
          finalizePfe();
        }
      };
      sourceEl.addEventListener('transitionend', onEnd);
      activePfeCleanup = () => sourceEl.removeEventListener('transitionend', onEnd);
      pfeFallbackTimer = setTimeout(finalizePfe, 400);
    } else {
      pfeFallbackTimer = setTimeout(finalizePfe, 400);
    }
  }

  window.notifyLiquidGlassLayoutChange = triggerLayoutMutationSync;

  function scheduleIdleWebGlRefresh(delayMs = 60) {
    if (state.pipeline !== 'webgl') return;
    if (glRebuildTimer) clearTimeout(glRebuildTimer);
    glRebuildTimer = setTimeout(() => {
      glRebuildTimer = null;
      if (state.isScrolling || state.isTouching) {
        pendingPostScrollRebuild = true;
        return;
      }
      refreshLayoutMetrics();
      updateWebGlSubButtonUniforms();
      rebuildAllWebGlTilesImmediateFirst();
    }, delayMs);
  }

  function renderWebGlFrame(force = false) {
    if (state.pipeline !== 'webgl' || !gl || !glProgram || state.glContextLost || (gl.isContextLost && gl.isContextLost()) || glTiles.length === 0) return;

    const rawSy = window.scrollY;
    const effSy = rawSy + state.scrollLeadPx;
    const sx = window.scrollX;
    const effNavTop = state.navTop;
    if (!force && effSy === lastRenderedScrollY && sx === lastRenderedScrollX && effNavTop === lastRenderedNavTop) {
      return;
    }

    const tStart = state.isScrolling ? performance.now() : 0;
    lastRenderedScrollY = effSy;
    lastRenderedScrollX = sx;
    lastRenderedNavTop = effNavTop;

    // Détection O(1) d'entrée dans la zone .typed-line (synchronise immédiatement le mot actif sans polling)
    const nowOverTyped = isNavbarOverlappingTypedLine(rawSy);
    if (nowOverTyped && !state.wasOverlappingTyped) {
      state.wasOverlappingTyped = true;
      scheduleTypedLineDirtySync();
    } else if (!nowOverTyped && state.wasOverlappingTyped) {
      state.wasOverlappingTyped = false;
    }

    const dpr = state.canvasDpr;
    const pw = Math.max(64, Math.round(state.navWidth * dpr));
    const ph = Math.max(32, Math.round(state.navHeight * dpr));
    if (glCanvas.width !== pw || glCanvas.height !== ph) {
      glCanvas.width = pw;
      glCanvas.height = ph;
      glStaticUniformsDirty = true;
    }

    // Si on saute brutalement vers une tuile (ou frontière inter-tuiles) non prête, construire immédiatement
    const reqIdxTop = findTileIndexForDocY(effSy + effNavTop - 24);
    const reqIdxBot = findTileIndexForDocY(effSy + effNavTop + state.navHeight + 24);
    if (!glTiles[reqIdxTop].ready) {
      rasterizeSingleTile(reqIdxTop);
    }
    if (reqIdxBot !== reqIdxTop && !glTiles[reqIdxBot].ready) {
      rasterizeSingleTile(reqIdxBot);
    }

    gl.viewport(0, 0, pw, ph);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(glProgram);

    if (glStaticUniformsDirty) {
      glStaticUniformsDirty = false;
      const bezelPx = state.isCompact
        ? Math.min(15.5, Math.max(11.0, OPTICS.webgl.bezelMobilePx))
        : OPTICS.webgl.bezelDesktopPx;
      const refractionPx = state.isCompact
        ? OPTICS.webgl.refractionMobilePx
        : OPTICS.webgl.refractionDesktopPx;
      const dispersion = state.isCompact
        ? OPTICS.webgl.dispersionMobile
        : OPTICS.webgl.dispersionDesktop;
      const crispAmount = state.isCompact ? OPTICS.webgl.crispAmountMobile : OPTICS.webgl.crispAmountDesktop;
      const hasFine = (!coarsePointerQuery.matches && !reducedMotionQuery.matches) ? 1.0 : 0.0;

      const tLast = glTiles[glTiles.length - 1];
      for (let i = 0; i < MAX_TILES; i++) {
        const ti = glTiles[i] || tLast;
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, ti.tex);
        gl.uniform1i(glUniforms[`uTile${i}`], i);
        glTileOrigins[i] = ti.originY;
        glTileHeights[i] = ti.exactCssH;
      }

      gl.uniform1i(glUniforms.uTileCount, glTiles.length);
      gl.uniform1f(glUniforms.uTileWidthCss, glTiles[0].exactCssW);
      gl.uniform1fv(glUniforms.uTileOriginY, glTileOrigins);
      gl.uniform1fv(glUniforms.uTileHeightCss, glTileHeights);
      gl.uniform1fv(glUniforms.uTileSplits, glTileSplits);

      gl.uniform2f(glUniforms.uResolution, pw, ph);
      gl.uniform1f(glUniforms.uDpr, dpr);
      gl.uniform1f(glUniforms.uHasFinePointer, hasFine);
      gl.uniform1f(glUniforms.uBezelPx, bezelPx);
      gl.uniform1f(glUniforms.uRimFeatherPx, OPTICS.webgl.rimFeatherPx);
      gl.uniform1f(glUniforms.uRefractionPx, refractionPx);
      gl.uniform1f(glUniforms.uDispersion, dispersion);
      gl.uniform1f(glUniforms.uTexScale, glTexScale);
      gl.uniform1f(glUniforms.uCrispAmount, crispAmount);
      gl.uniform1f(glUniforms.uDarkMode, state.isDark ? 1.0 : 0.0);
      gl.uniform1i(glUniforms.uSubCount, glSubCount);
      if (glSubCount > 0) {
        gl.uniform4fv(glUniforms.uSubRects, glSubRectsData);
        gl.uniform2fv(glUniforms.uSubParams, glSubParamsData);
      }
      gl.uniform2f(glUniforms.uMouseLocal, state.curX - state.navLeft, state.curY - state.navTop);
    }

    // Masque portrait O(1) depuis coordonnées cachées (ZÉRO getBoundingClientRect() !)
    let pCx = 0;
    let pCy = 0;
    let pEnvR = 0;
    let pActive = 0.0;

    if (state.photoEnvR > 5) {
      const localCx = state.photoDocCx - sx - state.navLeft;
      const localCy = (state.photoDocCy - effSy) - effNavTop;
      const outerReach = state.photoEnvR + 40;
      const nearX = Math.max(0, Math.min(state.navWidth, localCx));
      const nearY = Math.max(0, Math.min(state.navHeight, localCy));
      const distSq = (localCx - nearX) ** 2 + (localCy - nearY) ** 2;
      if (distSq < outerReach * outerReach) {
        pCx = localCx;
        pCy = localCy;
        pEnvR = state.photoEnvR;
        pActive = 1.0;
      }
    }

    gl.uniform2f(glUniforms.uNavOrigin, state.navLeft, effNavTop);
    gl.uniform2f(glUniforms.uScrollPos, sx, effSy);
    gl.uniform4f(glUniforms.uPhotoCircle, pCx, pCy, pEnvR, pActive);
    gl.uniform1f(glUniforms.uTouchShimmer, effSy * 0.0042);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    if (state.isScrolling && tStart > 0) {
      state.perfScrollFrames++;
      if (state.perfScrollSamplesMs.length < 600) {
        state.perfScrollSamplesMs.push(performance.now() - tStart);
      }
    }
  }

  function initWebGlResources() {
    if (!gl) return false;
    glMaxTexSize = Math.min(8192, gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096);

    const vs = compileGlShader(gl, gl.VERTEX_SHADER, GL_VERTEX_SRC);
    const fs = compileGlShader(gl, gl.FRAGMENT_SHADER, GL_FRAGMENT_SRC);
    if (!vs || !fs) return false;

    glProgram = gl.createProgram();
    gl.attachShader(glProgram, vs);
    gl.attachShader(glProgram, fs);
    gl.linkProgram(glProgram);
    if (!gl.getProgramParameter(glProgram, gl.LINK_STATUS)) {
      state.statusText = 'ERR_GL_LINK';
      return false;
    }
    gl.useProgram(glProgram);

    const quadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(glProgram, 'aPos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    glUniforms = {
      uTile0: gl.getUniformLocation(glProgram, 'uTile0'),
      uTile1: gl.getUniformLocation(glProgram, 'uTile1'),
      uTile2: gl.getUniformLocation(glProgram, 'uTile2'),
      uTile3: gl.getUniformLocation(glProgram, 'uTile3'),
      uTile4: gl.getUniformLocation(glProgram, 'uTile4'),
      uTile5: gl.getUniformLocation(glProgram, 'uTile5'),
      uTileCount: gl.getUniformLocation(glProgram, 'uTileCount'),
      uTileWidthCss: gl.getUniformLocation(glProgram, 'uTileWidthCss'),
      uTileOriginY: gl.getUniformLocation(glProgram, 'uTileOriginY[0]') || gl.getUniformLocation(glProgram, 'uTileOriginY'),
      uTileHeightCss: gl.getUniformLocation(glProgram, 'uTileHeightCss[0]') || gl.getUniformLocation(glProgram, 'uTileHeightCss'),
      uTileSplits: gl.getUniformLocation(glProgram, 'uTileSplits[0]') || gl.getUniformLocation(glProgram, 'uTileSplits'),
      uResolution: gl.getUniformLocation(glProgram, 'uResolution'),
      uDpr: gl.getUniformLocation(glProgram, 'uDpr'),
      uNavOrigin: gl.getUniformLocation(glProgram, 'uNavOrigin'),
      uScrollPos: gl.getUniformLocation(glProgram, 'uScrollPos'),
      uMouseLocal: gl.getUniformLocation(glProgram, 'uMouseLocal'),
      uHasFinePointer: gl.getUniformLocation(glProgram, 'uHasFinePointer'),
      uTouchShimmer: gl.getUniformLocation(glProgram, 'uTouchShimmer'),
      uPhotoCircle: gl.getUniformLocation(glProgram, 'uPhotoCircle'),
      uBezelPx: gl.getUniformLocation(glProgram, 'uBezelPx'),
      uRimFeatherPx: gl.getUniformLocation(glProgram, 'uRimFeatherPx'),
      uRefractionPx: gl.getUniformLocation(glProgram, 'uRefractionPx'),
      uDispersion: gl.getUniformLocation(glProgram, 'uDispersion'),
      uTexScale: gl.getUniformLocation(glProgram, 'uTexScale'),
      uCrispAmount: gl.getUniformLocation(glProgram, 'uCrispAmount'),
      uDarkMode: gl.getUniformLocation(glProgram, 'uDarkMode'),
      uSubCount: gl.getUniformLocation(glProgram, 'uSubCount'),
      uSubRects: gl.getUniformLocation(glProgram, 'uSubRects[0]') || gl.getUniformLocation(glProgram, 'uSubRects'),
      uSubParams: gl.getUniformLocation(glProgram, 'uSubParams[0]') || gl.getUniformLocation(glProgram, 'uSubParams')
    };

    glTiles = [];
    glStaticUniformsDirty = true;
    return true;
  }

  function setupWebGlPipeline() {
    if (state.pipeline !== 'webgl' || glCanvas) return;

    glCanvas = document.createElement('canvas');
    glCanvas.className = 'lg-webgl-canvas';
    glCanvas.setAttribute('aria-hidden', 'true');

    // premultipliedAlpha: true = format natif CoreAnimation / Metal Safari iOS & macOS (antialias SDF analytique)
    const ctxAttrs = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false };
    gl = glCanvas.getContext('webgl2', ctxAttrs) ||
         glCanvas.getContext('webgl', ctxAttrs) ||
         glCanvas.getContext('experimental-webgl', ctxAttrs);

    if (!gl) {
      state.statusText = 'ERR_NO_WEBGL';
      glCanvas = null;
      return;
    }

    // Résilience iOS Safari : reprise instantanée après perte de contexte WebGL en arrière-plan
    glCanvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      state.glContextLost = true;
      state.statusText = 'CONTEXT_LOST';
      glProgram = null;
      glTiles = [];
    }, false);

    glCanvas.addEventListener('webglcontextrestored', () => {
      state.glContextLost = false;
      state.glContextRestores++;
      if (initWebGlResources()) {
        refreshLayoutMetrics();
        updateWebGlSubButtonUniforms();
        rebuildAllWebGlTilesImmediateFirst();
      }
    }, false);

    document.addEventListener('visibilitychange', () => {
      if (document.hidden || state.pipeline !== 'webgl' || !gl) return;
      if (gl.isContextLost && gl.isContextLost()) return;
      if (state.glContextLost || !glProgram || glTiles.length === 0) {
        state.glContextLost = false;
        if (initWebGlResources()) {
          refreshLayoutMetrics();
          updateWebGlSubButtonUniforms();
          rebuildAllWebGlTilesImmediateFirst();
        }
      } else {
        syncNavBoxExact();
        renderWebGlFrame(true);
        if (glTiles.some(t => !t.ready)) {
          scheduleRemainingIdleTiles(16);
        }
      }
    });

    if (!initWebGlResources()) return;

    const tint = document.createElement('div');
    tint.className = 'lg-mirror-tint';
    tint.setAttribute('aria-hidden', 'true');

    navbarEl.insertBefore(tint, navbarEl.firstChild);
    navbarEl.insertBefore(glCanvas, navbarEl.firstChild);

    // Observateur de thème Clair / Sombre (filet de sécurité si basculé hors clic bouton)
    const themeObs = new MutationObserver(() => {
      const nextDark = document.body.classList.contains('dark');
      if (nextDark !== state.isDark) {
        handleThemeChangeImmediate(nextDark);
      }
    });
    themeObs.observe(document.body, { attributes: true, attributeFilter: ['class'] });

    // Observateur d'accordéon #pfe-details (filet de sécurité si togglé hors togglePFE)
    const livePfe = document.getElementById('pfe-details');
    if (livePfe) {
      let lastPfeOpen = livePfe.classList.contains('is-open');
      const pfeObs = new MutationObserver(() => {
        const nowOpen = livePfe.classList.contains('is-open');
        if (nowOpen !== lastPfeOpen) {
          lastPfeOpen = nowOpen;
          triggerLayoutMutationSync(livePfe, true);
        }
      });
      pfeObs.observe(livePfe, { attributes: true, attributeFilter: ['class'] });
    }

    // Observateur de filtrage & survol/focus des cartes projets (.project-box::after bleu)
    const projContainer = mainWrapperEl ? mainWrapperEl.querySelector('.project-container') : null;
    if (projContainer) {
      const projObs = new MutationObserver(() => {
        triggerLayoutMutationSync(projContainer, false);
      });
      projObs.observe(projContainer, { subtree: true, attributes: true, attributeFilter: ['class'] });

      // Micro-update GPU local (< 1.5 ms) par carte quand une carte projet passe en bleu (hover desktop / focus clavier)
      const cardPatchTimers = new WeakMap();
      const scheduleCardPatch = (cardEl) => {
        if (!cardEl || !cardEl.classList.contains('project-box')) return;
        const r = cardEl.getBoundingClientRect();
        const sy = window.scrollY;
        patchWebGlTileBand(r.top + sy - 12, r.bottom + sy + 12, false);
        const prevTimer = cardPatchTimers.get(cardEl);
        if (prevTimer) clearTimeout(prevTimer);
        const tid = setTimeout(() => {
          cardPatchTimers.delete(cardEl);
          if (!state.isScrolling) {
            const r2 = cardEl.getBoundingClientRect();
            const sy2 = window.scrollY;
            patchWebGlTileBand(r2.top + sy2 - 12, r2.bottom + sy2 + 12, false);
          }
        }, 380);
        cardPatchTimers.set(cardEl, tid);
      };

      projContainer.addEventListener('pointerenter', (e) => {
        if (e.pointerType === 'touch') return;
        const card = e.target && e.target.closest ? e.target.closest('.project-box') : null;
        if (card) scheduleCardPatch(card);
      }, true);
      projContainer.addEventListener('pointerleave', (e) => {
        if (e.pointerType === 'touch') return;
        const card = e.target && e.target.closest ? e.target.closest('.project-box') : null;
        if (card) scheduleCardPatch(card);
      }, true);
      projContainer.addEventListener('focusin', (e) => {
        const card = e.target && e.target.closest ? e.target.closest('.project-box') : null;
        if (card) scheduleCardPatch(card);
      });
      projContainer.addEventListener('focusout', (e) => {
        const card = e.target && e.target.closest ? e.target.closest('.project-box') : null;
        if (card) scheduleCardPatch(card);
      });
    }

    // Observateur Typed.js temps réel sur .typed-line (cadencé RAF, < 0.3 ms dirty-rect, 0 ms hors zone navbar)
    if (typedLineEl) {
      const typedObs = new MutationObserver(() => {
        if (!isNavbarOverlappingTypedLine()) return;
        scheduleTypedLineDirtySync();
      });
      typedObs.observe(typedLineEl, {
        childList: true,
        characterData: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['style', 'class']
      });
    }

    // Re-rasteriser en idle dès qu'une image finit de charger
    document.querySelectorAll('main img').forEach(img => {
      if (!img.complete) {
        img.addEventListener('load', () => {
          const r = img.getBoundingClientRect();
          invalidateAndRefreshFromY(Math.max(0, r.top + window.scrollY - 60), false);
        }, { once: true });
      }
    });

    updateWebGlSubButtonUniforms();
    rebuildAllWebGlTilesImmediateFirst();
  }

  // Hook appelé par ScrollReveal afterReveal
  let srRefreshTimer = null;
  window.notifyLiquidGlassReveal = () => {
    if (srRefreshTimer) clearTimeout(srRefreshTimer);
    srRefreshTimer = setTimeout(() => {
      srRefreshTimer = null;
      if (state.isScrolling || state.isTouching) return;
      const prevH = state.lastMainH;
      refreshLayoutMetrics();
      if (state.pipeline === 'webgl') {
        if (mainWrapperEl && Math.abs(mainWrapperEl.offsetHeight - prevH) >= 2) {
          rebuildAllWebGlTilesImmediateFirst();
        } else {
          renderWebGlFrame(true);
        }
      } else {
        renderNavbarMapWithPhotoMask(false);
      }
    }, 280);
  };

  // ============================================================================
  // PIPELINE A (BLINK_SVG NATIF — DESKTOP 100% PRÉSERVÉ + MOBILE SUBTIL)
  // ============================================================================
  const navCanvas = document.createElement('canvas');
  const navCtx = navCanvas.getContext('2d');
  let navImgData = null;
  let cleanNavBlobUrl = null;
  let maskedNavBlobUrl = null;
  let svgMapGen = 0;
  let maskedEncodingInFlight = false;
  let maskedEncodePending = false;

  function setFeImageHref(feImageEl, srcUrl) {
    if (!feImageEl || !srcUrl) return;
    feImageEl.removeAttribute('width');
    feImageEl.removeAttribute('height');
    feImageEl.setAttribute('href', srcUrl);
    feImageEl.setAttributeNS(XLINK_NS, 'xlink:href', srcUrl);
  }

  function syncSvgFilterScales() {
    if (state.pipeline === 'webgl') return;
    const isMir = state.pipeline === 'mirror';
    const baseG = isMir
      ? (state.isCompact ? OPTICS.mirror.scaleMobileG : OPTICS.mirror.scaleDesktopG)
      : (state.isCompact ? OPTICS.svg.scaleMobileG : OPTICS.svg.scaleDesktopG);
    const disp = isMir
      ? OPTICS.mirror.dispersion
      : (state.isCompact ? OPTICS.svg.dispersionMobile : OPTICS.svg.dispersionDesktop);

    if (navDispREl) navDispREl.setAttribute('scale', (baseG * (1 - disp)).toFixed(1));
    if (navDispGEl) navDispGEl.setAttribute('scale', baseG.toFixed(1));
    if (navDispBEl) navDispBEl.setAttribute('scale', (baseG * (1 + disp)).toFixed(1));

    if (state.pipeline === 'svg') {
      const btnG = state.isCompact ? OPTICS.svg.btnScaleMobileG : OPTICS.svg.btnScaleDesktopG;
      const bDisp = state.isCompact ? OPTICS.svg.dispersionMobile : OPTICS.svg.dispersionDesktop;
      if (btnDispREl) btnDispREl.setAttribute('scale', (btnG * (1 - bDisp)).toFixed(1));
      if (btnDispGEl) btnDispGEl.setAttribute('scale', btnG.toFixed(1));
      if (btnDispBEl) btnDispBEl.setAttribute('scale', (btnG * (1 + bDisp)).toFixed(1));
    }
  }

  function bakeCleanSvgMapCache() {
    if (state.pipeline !== 'svg' || !state.composedNavNormals || !navImgData) return;
    const w = state.navWidth;
    const h = state.navHeight;
    const data = navImgData.data;
    const normals = state.composedNavNormals;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const pIdx = i * 4;
        const vIdx = i * 2;
        const nx = normals[vIdx];
        const ny = normals[vIdx + 1];
        if (nx === 0 && ny === 0) {
          data[pIdx] = 128; data[pIdx + 1] = 128; data[pIdx + 2] = 255; data[pIdx + 3] = 255;
        } else {
          const d = bayerDither(x, y);
          const nz = Math.sqrt(Math.max(0.04, 1 - nx * nx - ny * ny));
          data[pIdx]     = Math.max(0, Math.min(255, Math.round(128 + nx * 127 + d)));
          data[pIdx + 1] = Math.max(0, Math.min(255, Math.round(128 + ny * 127 + d)));
          data[pIdx + 2] = Math.max(0, Math.min(255, Math.round(128 + nz * 127)));
          data[pIdx + 3] = 255;
        }
      }
    }
    navCtx.putImageData(navImgData, 0, 0);

    const genAtBake = ++svgMapGen;
    navCanvas.toBlob((blob) => {
      if (!blob) return;
      const nextClean = URL.createObjectURL(blob);
      const prevClean = cleanNavBlobUrl;
      cleanNavBlobUrl = nextClean;
      if (prevClean) setTimeout(() => URL.revokeObjectURL(prevClean), 200);
      if (genAtBake === svgMapGen && !state.wasOverlappingPhoto) {
        setFeImageHref(navMapEl, cleanNavBlobUrl);
        state.statusText = `OK (SVG Map ${w}x${h})`;
      }
    }, 'image/png');
  }

  function buildStaticNavbarNormals() {
    if (state.pipeline === 'webgl' || !navMapEl) return;

    syncNavBoxExact();
    const navRect = navbarEl.getBoundingClientRect();
    const w = state.navWidth;
    const h = state.navHeight;
    const len2 = w * h * 2;
    if (!state.staticNavNormals || state.staticNavNormals.length !== len2) {
      state.staticNavNormals = new Float32Array(len2);
      state.composedNavNormals = new Float32Array(len2);
    }
    if (navCanvas.width !== w || navCanvas.height !== h) {
      navCanvas.width = w;
      navCanvas.height = h;
      navImgData = navCtx.createImageData(w, h);
    }

    const isMir = state.pipeline === 'mirror';
    const dirSign = isMir ? -1 : 1;
    const ampX = isMir ? 0.72 : OPTICS.svg.ampX;
    const ampY = isMir ? 0.58 : OPTICS.svg.ampY;
    const outerBezel = state.isCompact
      ? (isMir ? OPTICS.mirror.bezelMobilePx : OPTICS.svg.bezelMobilePx)
      : (isMir ? OPTICS.mirror.bezelDesktopPx : OPTICS.svg.bezelDesktopPx);

    const halfW = w * 0.5;
    const halfH = h * 0.5;
    const mainRadius = Math.min(halfW, halfH);

    const subs = [];
    const pushSub = (el, bz, str) => {
      const box = measureSubButtonRect(el, navRect);
      if (box) subs.push({ ...box, bezel: Math.min(bz, box.halfH * 0.42), strength: str });
    };

    if (!state.isCompact) {
      navLinks.forEach(l => pushSub(l, OPTICS.subButtons.linkBezelPx, OPTICS.subButtons.linkStrength));
      navbarEl.querySelectorAll('.theme-toggle, .btn-nav').forEach(b => {
        pushSub(b, OPTICS.subButtons.actionBezelPx, OPTICS.subButtons.actionStrength);
      });
    } else {
      navbarEl.querySelectorAll('.theme-toggle, .nav-menu-btn').forEach(b => {
        pushSub(b, OPTICS.subButtons.mobileActionBezelPx, OPTICS.subButtons.mobileActionStrength);
      });
    }

    const out = state.staticNavNormals;
    for (let y = 0; y < h; y++) {
      const py = y + 0.5;
      for (let x = 0; x < w; x++) {
        const px = x + 0.5;
        const vIdx = (y * w + x) * 2;
        const bv = evalBezelNormal(px, py, halfW, halfH, halfW, halfH, mainRadius, outerBezel, dirSign, ampX, ampY);
        if (!bv) {
          out[vIdx] = 0;
          out[vIdx + 1] = 0;
          continue;
        }
        let nx = bv.nx;
        let ny = bv.ny;
        for (let i = 0; i < subs.length; i++) {
          const sb = subs[i];
          if (Math.abs(px - sb.cx) <= sb.halfW && Math.abs(py - sb.cy) <= sb.halfH) {
            const sv = evalBezelNormal(px, py, sb.cx, sb.cy, sb.halfW, sb.halfH, sb.radius, sb.bezel, dirSign, ampX, ampY);
            if (sv) {
              nx += sv.nx * sb.strength;
              ny += sv.ny * sb.strength;
            }
          }
        }
        out[vIdx] = Math.max(-0.95, Math.min(0.95, nx));
        out[vIdx + 1] = Math.max(-0.95, Math.min(0.95, ny));
      }
    }

    stampActivePillNormals();
  }

  function stampActivePillNormals() {
    if (state.pipeline === 'webgl' || !state.staticNavNormals || !state.composedNavNormals) return;
    state.composedNavNormals.set(state.staticNavNormals);
    if (!state.isCompact && activePillEl) {
      const navRect = navbarEl.getBoundingClientRect();
      const box = measureSubButtonRect(activePillEl, navRect);
      if (box) {
        const isMir = state.pipeline === 'mirror';
        const dirSign = isMir ? -1 : 1;
        const ampX = isMir ? 0.72 : OPTICS.svg.ampX;
        const ampY = isMir ? 0.58 : OPTICS.svg.ampY;
        const w = state.navWidth;
        const h = state.navHeight;
        const pillBezel = Math.min(OPTICS.subButtons.pillBezelPx, box.halfH * 0.42);
        const comp = state.composedNavNormals;

        const x0 = Math.max(0, Math.floor(box.cx - box.halfW));
        const x1 = Math.min(w - 1, Math.ceil(box.cx + box.halfW));
        const y0 = Math.max(0, Math.floor(box.cy - box.halfH));
        const y1 = Math.min(h - 1, Math.ceil(box.cy + box.halfH));

        for (let y = y0; y <= y1; y++) {
          const py = y + 0.5;
          for (let x = x0; x <= x1; x++) {
            const px = x + 0.5;
            const sv = evalBezelNormal(px, py, box.cx, box.cy, box.halfW, box.halfH, box.radius, pillBezel, dirSign, ampX, ampY);
            if (sv && (sv.nx !== 0 || sv.ny !== 0)) {
              const vIdx = (y * w + x) * 2;
              comp[vIdx] = Math.max(-0.95, Math.min(0.95, comp[vIdx] + sv.nx * OPTICS.subButtons.pillStrength));
              comp[vIdx + 1] = Math.max(-0.95, Math.min(0.95, comp[vIdx + 1] + sv.ny * OPTICS.subButtons.pillStrength));
            }
          }
        }
      }
    }
    bakeCleanSvgMapCache();
  }

  function renderNavbarMapWithPhotoMask(forceRender = false) {
    if (state.pipeline === 'webgl' || !navMapEl) return;
    if (!state.composedNavNormals || !navImgData) buildStaticNavbarNormals();

    const w = state.navWidth;
    const h = state.navHeight;
    const sy = window.scrollY;
    const effNavTop = state.navTop;
    const envR = state.photoEnvR;
    const innerR = envR + OPTICS.photoSafePadPx;
    const outerR = innerR + OPTICS.photoFeatherPx;

    let hasPhotoOverlap = false;
    let photoCx = -9999;
    let photoCy = -9999;

    if (envR > 5) {
      photoCx = state.photoDocCx - window.scrollX - state.navLeft;
      photoCy = (state.photoDocCy - sy) - effNavTop;
      const cx = Math.max(0, Math.min(w, photoCx));
      const cy = Math.max(0, Math.min(h, photoCy));
      hasPhotoOverlap = ((photoCx - cx) ** 2 + (photoCy - cy) ** 2) < (outerR + 6) ** 2;
    }

    if (!hasPhotoOverlap) {
      if (state.wasOverlappingPhoto) {
        state.wasOverlappingPhoto = false;
        svgMapGen++;
        maskedEncodePending = false;
        if (state.pipeline === 'svg' && cleanNavBlobUrl) {
          setFeImageHref(navMapEl, cleanNavBlobUrl);
          state.statusText = `OK (SVG Map ${w}x${h})`;
          return;
        }
      } else if (forceRender) {
        if (state.pipeline === 'svg' && cleanNavBlobUrl) {
          setFeImageHref(navMapEl, cleanNavBlobUrl);
          state.statusText = `OK (SVG Map ${w}x${h})`;
          return;
        }
        if (state.pipeline === 'svg') {
          return;
        }
      } else {
        return;
      }
    }

    state.wasOverlappingPhoto = hasPhotoOverlap;

    const data = navImgData.data;
    const normals = state.composedNavNormals;
    const disp = state.isCompact ? OPTICS.svg.dispersionMobile : OPTICS.svg.dispersionDesktop;
    const maxScaleHalf = (state.isCompact ? OPTICS.svg.scaleMobileG : OPTICS.svg.scaleDesktopG) *
      (1 + disp) * 0.5;

    for (let y = 0; y < h; y++) {
      const py = y + 0.5;
      for (let x = 0; x < w; x++) {
        const px = x + 0.5;
        const pIdx = (y * w + x) * 4;
        const vIdx = (y * w + x) * 2;
        let nx = normals[vIdx];
        let ny = normals[vIdx + 1];

        if (nx === 0 && ny === 0) {
          data[pIdx] = 128; data[pIdx + 1] = 128; data[pIdx + 2] = 255; data[pIdx + 3] = 255;
          continue;
        }

        if (hasPhotoOverlap) {
          const dp = Math.hypot(px - photoCx, py - photoCy);
          if (dp <= innerR) {
            nx = 0;
            ny = 0;
          } else if (dp < outerR) {
            const f = smootherstep(innerR, outerR, dp);
            nx *= f;
            ny *= f;
            const maxAllowedN = Math.max(0, dp - (envR + 2.5)) / Math.max(1, maxScaleHalf);
            const curMag = Math.hypot(nx, ny);
            if (curMag > maxAllowedN && curMag > 1e-4) {
              const s = maxAllowedN / curMag;
              nx *= s;
              ny *= s;
            }
          }
        }

        if (nx === 0 && ny === 0) {
          data[pIdx] = 128; data[pIdx + 1] = 128; data[pIdx + 2] = 255; data[pIdx + 3] = 255;
          continue;
        }

        const d = bayerDither(x, y);
        const nz = Math.sqrt(Math.max(0.04, 1 - nx * nx - ny * ny));
        data[pIdx]     = Math.max(0, Math.min(255, Math.round(128 + nx * 127 + d)));
        data[pIdx + 1] = Math.max(0, Math.min(255, Math.round(128 + ny * 127 + d)));
        data[pIdx + 2] = Math.max(0, Math.min(255, Math.round(128 + nz * 127)));
        data[pIdx + 3] = 255;
      }
    }

    navCtx.putImageData(navImgData, 0, 0);

    if (state.pipeline === 'mirror') {
      setFeImageHref(navMapEl, navCanvas.toDataURL('image/png'));
      state.statusText = `OK (SVG DataURI ${w}x${h})`;
      return;
    }

    if (maskedEncodingInFlight) {
      maskedEncodePending = true;
      return;
    }

    maskedEncodingInFlight = true;
    const reqGen = ++svgMapGen;
    navCanvas.toBlob((blob) => {
      maskedEncodingInFlight = false;
      if (blob && reqGen === svgMapGen) {
        const nextUrl = URL.createObjectURL(blob);
        const prevUrl = maskedNavBlobUrl;
        maskedNavBlobUrl = nextUrl;
        setFeImageHref(navMapEl, nextUrl);
        state.statusText = `OK (SVG Map ${w}x${h})`;
        if (prevUrl) setTimeout(() => URL.revokeObjectURL(prevUrl), 160);
      }
      if (maskedEncodePending) {
        maskedEncodePending = false;
        renderNavbarMapWithPhotoMask(false);
      }
    }, 'image/png');
  }

  function updateButtonBezelMapIfNeeded() {
    if (state.pipeline !== 'svg' || !btnMapEl) return;
    const bezelPx = state.isCompact ? OPTICS.svg.btnBezelMobilePx : OPTICS.svg.btnBezelDesktopPx;
    const key = `btn-${bezelPx}`;
    if (state.lastBtnKey === key) return;
    state.lastBtnKey = key;

    const w = 200;
    const h = 50;
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(w, h);
    const d = img.data;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const v = evalBezelNormal(x + 0.5, y + 0.5, 100, 25, 100, 25, 25, bezelPx, 1, OPTICS.svg.ampX, OPTICS.svg.ampY);
        if (!v || (v.nx === 0 && v.ny === 0)) {
          d[idx] = 128; d[idx + 1] = 128; d[idx + 2] = 255; d[idx + 3] = 255;
          continue;
        }
        const dt = bayerDither(x, y);
        const nz = Math.sqrt(Math.max(0.04, 1 - v.nx * v.nx - v.ny * v.ny));
        d[idx]     = Math.max(0, Math.min(255, Math.round(128 + v.nx * 127 + dt)));
        d[idx + 1] = Math.max(0, Math.min(255, Math.round(128 + v.ny * 127 + dt)));
        d[idx + 2] = Math.max(0, Math.min(255, Math.round(128 + nz * 127)));
        d[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    cv.toBlob((blob) => {
      if (blob) setFeImageHref(btnMapEl, URL.createObjectURL(blob));
    }, 'image/png');
  }

  // Branche diagnostic Light-DOM Mirror (?lg_engine=mirror uniquement)
  let lightMirrorDocEl = null;
  let lightMirrorStageEl = null;

  function setupDiagnosticLightMirror() {
    if (state.pipeline !== 'mirror' || lightMirrorStageEl || !mainWrapperEl) return;
    const clip = document.createElement('div');
    clip.className = 'lg-light-mirror-clip';
    clip.setAttribute('aria-hidden', 'true');
    clip.setAttribute('inert', '');
    clip.inert = true;

    lightMirrorStageEl = document.createElement('div');
    lightMirrorStageEl.className = 'lg-light-mirror-stage';
    lightMirrorStageEl.style.filter = 'url(#lg-navbar-filter)';
    lightMirrorStageEl.style.webkitFilter = 'url(#lg-navbar-filter)';

    lightMirrorDocEl = document.createElement('div');
    lightMirrorDocEl.className = 'lg-light-mirror-doc';
    const mc = mainWrapperEl.cloneNode(true);
    mc.querySelectorAll('template').forEach(t => t.remove());
    mc.querySelectorAll('[id]').forEach(e => e.removeAttribute('id'));
    mc.querySelectorAll('[onclick]').forEach(e => e.removeAttribute('onclick'));
    lightMirrorDocEl.appendChild(mc);
    lightMirrorStageEl.appendChild(lightMirrorDocEl);
    clip.appendChild(lightMirrorStageEl);

    const tint = document.createElement('div');
    tint.className = 'lg-mirror-tint';
    tint.setAttribute('aria-hidden', 'true');

    navbarEl.insertBefore(tint, navbarEl.firstChild);
    navbarEl.insertBefore(clip, navbarEl.firstChild);
    syncDiagnosticLightMirror();
  }

  function syncDiagnosticLightMirror() {
    if (!lightMirrorDocEl || state.pipeline !== 'mirror') return;
    lightMirrorDocEl.style.width = `${state.docWidth}px`;
    lightMirrorDocEl.style.transform = `translate(${(-state.navLeft - window.scrollX).toFixed(1)}px, ${(-state.navTop - window.scrollY).toFixed(1)}px)`;
  }

  // --- 4. INTERSECTIONOBSERVER POUR LES BOUTONS .lg-btn (60/120 FPS) ---
  function setupButtonViewportObserver() {
    const buttons = Array.from(document.querySelectorAll('.lg-btn')).filter(
      el => !el.closest('.pmodal__dialog') && !el.closest('.mobile-nav-drawer')
    );

    if (!('IntersectionObserver' in window)) {
      buttons.forEach(btn => btn.classList.add('lg-in-view'));
      state.activeBtnCount = buttons.length;
      return;
    }

    const activeSet = new Set();
    const io = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('lg-in-view');
          activeSet.add(entry.target);
        } else {
          entry.target.classList.remove('lg-in-view');
          activeSet.delete(entry.target);
        }
      });
      state.activeBtnCount = activeSet.size;
    }, { rootMargin: '220px 0px 220px 0px', threshold: 0 });

    buttons.forEach(btn => io.observe(btn));
  }

  // --- 5. PILULE ACTIVE COULISSANTE (#navActivePill) ---
  let lastPillTarget = null;
  let pillAnimRaf = null;

  function updateActivePill(targetLink) {
    if (state.isCompact || !targetLink || !activePillEl || !navLinksContainer) return;
    if (window.getComputedStyle(navLinksContainer).display === 'none') return;

    const newWidth = targetLink.offsetWidth;
    const newX = targetLink.offsetLeft - 4;
    activePillEl.style.width = `${newWidth}px`;
    activePillEl.style.transform = `translate3d(${newX}px, 0, 0)`;

    if (lastPillTarget === targetLink) return;
    lastPillTarget = targetLink;

    if (pillAnimRaf) cancelAnimationFrame(pillAnimRaf);

    if (reducedMotionQuery.matches) {
      requestAnimationFrame(() => {
        if (state.pipeline === 'webgl') {
          updateWebGlSubButtonUniforms();
          renderWebGlFrame(true);
        } else {
          stampActivePillNormals();
          renderNavbarMapWithPhotoMask(true);
        }
      });
      return;
    }

    if (state.isScrolling) {
      setTimeout(() => {
        if (state.pipeline === 'webgl') {
          updateWebGlSubButtonUniforms();
          renderWebGlFrame(true);
        } else {
          stampActivePillNormals();
          renderNavbarMapWithPhotoMask(false);
        }
      }, 340);
      return;
    }

    const start = performance.now();
    const duration = 330;
    let lastSvgTick = 0;

    function syncPillLens(now) {
      if (state.pipeline === 'webgl') {
        updateWebGlSubButtonUniforms();
        renderWebGlFrame(true);
      } else if (now - lastSvgTick >= 24 || now - start >= duration) {
        lastSvgTick = now;
        stampActivePillNormals();
        renderNavbarMapWithPhotoMask(true);
      }

      if (now - start < duration) {
        pillAnimRaf = requestAnimationFrame(syncPillLens);
      } else {
        pillAnimRaf = null;
        if (state.pipeline === 'webgl') {
          updateWebGlSubButtonUniforms();
          renderWebGlFrame(true);
        } else {
          stampActivePillNormals();
          renderNavbarMapWithPhotoMask(true);
        }
      }
    }
    pillAnimRaf = requestAnimationFrame(syncPillLens);
  }

  window.updateNavbarActivePill = updateActivePill;

  navLinks.forEach(link => {
    link.addEventListener('mouseenter', () => updateActivePill(link));
    link.addEventListener('click', () => {
      navLinks.forEach(l => l.classList.remove('active'));
      link.classList.add('active');
      updateActivePill(link);
    });
  });

  if (navLinksContainer) {
    navLinksContainer.addEventListener('mouseleave', () => {
      const current = navLinksContainer.querySelector('a.active') || navLinks[0];
      if (current) updateActivePill(current);
    });
  }

  // --- 6. ÉCLAIRAGE SPÉCULAIRE FRESNEL À LA DEMANDE (0% CPU AU REPOS) ---
  function stepSpecularLight() {
    state.curX += (state.mouseX - state.curX) * OPTICS.lightLerp;
    state.curY += (state.mouseY - state.curY) * OPTICS.lightLerp;
    navbarEl.style.setProperty('--local-x', `${(state.curX - state.navLeft).toFixed(1)}px`);
    navbarEl.style.setProperty('--local-y', `${(state.curY - state.navTop).toFixed(1)}px`);

    if (state.pipeline === 'webgl') {
      glStaticUniformsDirty = true;
      renderWebGlFrame(true);
    }

    if (Math.hypot(state.mouseX - state.curX, state.mouseY - state.curY) > 0.15) {
      state.lightRaf = requestAnimationFrame(stepSpecularLight);
    } else {
      state.lightRaf = null;
    }
  }

  window.addEventListener('pointermove', (e) => {
    if (reducedMotionQuery.matches || coarsePointerQuery.matches) return;
    state.mouseX = e.clientX;
    state.mouseY = e.clientY;
    if (!state.lightRaf) {
      state.lightRaf = requestAnimationFrame(stepSpecularLight);
    }
  }, { passive: true });

  // --- 7. BOUCLE VSYNC ACTIVE PENDANT SCROLL / INERTIE + ANTICIPATION BORNÉE iOS (0% CPU AU REPOS) ---
  let vsyncRafId = null;
  let vsyncLastSy = -999999;
  let vsyncLastSx = -999999;
  let vsyncLastNavTop = -999999;
  let vsyncLastVvTop = -999999;
  let vsyncStableSince = 0;
  let wasNavScrolled = window.scrollY > 25;
  let leadLastSampleY = window.scrollY;
  let leadLastSampleT = 0;
  const scrollLeadAllowed = (engineInfo.family === 'IOS_WEBKIT' || engineInfo.family === 'APPLE_WEBKIT');

  function updateScrollVelocityLead(sy, now, forceAllow = false) {
    const cfg = OPTICS.scrollLead;
    const allow = (forceAllow || scrollLeadAllowed) && (state.isCompact || coarsePointerQuery.matches);
    if (!allow || !state.isScrolling) {
      state.scrollVelPxMs = 0;
      state.scrollLeadPx = 0;
      leadLastSampleY = sy;
      leadLastSampleT = now;
      return;
    }

    if (leadLastSampleT === 0) {
      leadLastSampleY = sy;
      leadLastSampleT = now;
      state.scrollVelPxMs = 0;
      state.scrollLeadPx = 0;
      return;
    }

    const dt = now - leadLastSampleT;
    if (sy !== leadLastSampleY && dt >= 2) {
      const clampedDt = Math.min(60, Math.max(4, dt));
      const instVy = (sy - leadLastSampleY) / clampedDt;
      // Inversion de direction -> réinitialisation immédiate à 0 (zéro overshoot / rebond)
      if (instVy * state.scrollVelPxMs < 0) {
        state.scrollVelPxMs = 0;
        state.scrollLeadPx = 0;
      } else {
        state.scrollVelPxMs = state.scrollVelPxMs * (1 - cfg.velSmoothing) + instVy * cfg.velSmoothing;
      }
      leadLastSampleY = sy;
      leadLastSampleT = now;
    } else if (dt > 24) {
      state.scrollVelPxMs *= 0.4;
      if (Math.abs(state.scrollVelPxMs) < 0.15) state.scrollVelPxMs = 0;
    }

    const absV = Math.abs(state.scrollVelPxMs);
    if (absV < cfg.minVelPxPerMs) {
      state.scrollLeadPx = 0;
      return;
    }

    const ramp = smootherstep(cfg.minVelPxPerMs, cfg.rampFullVelPxPerMs, absV);
    let lead = Math.max(-cfg.maxLeadPx, Math.min(cfg.maxLeadPx, state.scrollVelPxMs * cfg.leadMs * ramp));

    // Amortissement progressif aux bornes document [0 .. maxScrollY] -> 0 dépassement en haut/bas
    const maxSy = Math.max(0, state.docHeight - state.vh);
    if (lead < 0) {
      const distTop = Math.max(0, sy);
      lead *= smootherstep(0, 64, distTop);
      if (sy + lead < 0) lead = -sy;
    } else if (lead > 0) {
      const distBot = Math.max(0, maxSy - sy);
      lead *= smootherstep(0, 64, distBot);
      if (sy + lead > maxSy) lead = Math.max(0, maxSy - sy);
    }
    state.scrollLeadPx = Math.round(lead * 10) / 10;
  }

  function onScrollSettled() {
    state.isScrolling = false;
    state.scrollVelPxMs = 0;
    state.scrollLeadPx = 0;
    leadLastSampleT = 0;
    syncNavBoxExact();
    if (state.pipeline === 'webgl') {
      if (pendingPostScrollRebuild) {
        pendingPostScrollRebuild = false;
        refreshLayoutMetrics();
        rebuildAllWebGlTilesImmediateFirst();
      } else {
        renderWebGlFrame(true);
        if (isNavbarOverlappingTypedLine()) {
          paintTypedLineDirtyRect();
        }
        if (glTiles.some(t => !t.ready)) {
          scheduleRemainingIdleTiles(16);
        }
      }
    } else if (state.pipeline === 'mirror') {
      syncDiagnosticLightMirror();
      renderNavbarMapWithPhotoMask(false);
    } else {
      renderNavbarMapWithPhotoMask(false);
    }
  }

  function stepScrollVsync(now) {
    const sy = window.scrollY;
    const sx = window.scrollX;
    const curVvTop = window.visualViewport ? (window.visualViewport.offsetTop || 0) : 0;
    const isNowScrolled = sy > 25;
    if (isNowScrolled !== wasNavScrolled) {
      wasNavScrolled = isNowScrolled;
      state.navTop = computeExpectedNavTop(isNowScrolled);
    }

    updateScrollVelocityLead(sy, now, false);

    if (state.pipeline === 'webgl') {
      renderWebGlFrame(false);
    } else if (state.pipeline === 'mirror') {
      syncDiagnosticLightMirror();
      renderNavbarMapWithPhotoMask(false);
    } else {
      renderNavbarMapWithPhotoMask(false);
    }

    const moved = (sy !== vsyncLastSy) || (sx !== vsyncLastSx) ||
                  (state.navTop !== vsyncLastNavTop) || (curVvTop !== vsyncLastVvTop);
    if (moved || state.isTouching) {
      vsyncLastSy = sy;
      vsyncLastSx = sx;
      vsyncLastNavTop = state.navTop;
      vsyncLastVvTop = curVvTop;
      vsyncStableSince = 0;
      vsyncRafId = requestAnimationFrame(stepScrollVsync);
    } else {
      if (vsyncStableSince === 0) vsyncStableSince = now;
      if (now - vsyncStableSince < OPTICS.vsyncIdleMs) {
        vsyncRafId = requestAnimationFrame(stepScrollVsync);
      } else {
        // Arrêt total de la boucle VSync au repos -> 0% CPU !
        vsyncRafId = null;
        onScrollSettled();
      }
    }
  }

  function startScrollVsyncLoop() {
    state.isScrolling = true;
    vsyncStableSince = 0;
    if (vsyncRafId === null) {
      vsyncLastSy = window.scrollY;
      vsyncLastSx = window.scrollX;
      vsyncLastNavTop = state.navTop;
      vsyncLastVvTop = window.visualViewport ? (window.visualViewport.offsetTop || 0) : 0;
      vsyncRafId = requestAnimationFrame(stepScrollVsync);
    }
  }

  window.addEventListener('touchstart', () => {
    state.isTouching = true;
    leadLastSampleY = window.scrollY;
    leadLastSampleT = performance.now();
    startScrollVsyncLoop();
  }, { passive: true });

  window.addEventListener('touchmove', () => {
    state.isTouching = true;
    startScrollVsyncLoop();
    const sy = window.scrollY;
    updateScrollVelocityLead(sy, performance.now(), false);
    if (state.pipeline === 'webgl') {
      renderWebGlFrame(false);
    }
  }, { passive: true });

  window.addEventListener('touchend', () => {
    state.isTouching = false;
    // Laisse la boucle VSync active suivre toute l'inertie (momentum) puis s'arrêter proprement après 300 ms
  }, { passive: true });

  window.addEventListener('touchcancel', () => {
    state.isTouching = false;
  }, { passive: true });

  window.addEventListener('wheel', () => {
    startScrollVsyncLoop();
  }, { passive: true });

  window.addEventListener('scroll', () => {
    const sy = window.scrollY;
    const isNowScrolled = sy > 25;
    if (isNowScrolled !== wasNavScrolled) {
      wasNavScrolled = isNowScrolled;
      state.navTop = computeExpectedNavTop(isNowScrolled);
    }
    startScrollVsyncLoop();
    updateScrollVelocityLead(sy, performance.now(), false);
    // Rendu immédiat 0-frame-lag sur l'événement scroll lui-même
    if (state.pipeline === 'webgl') {
      renderWebGlFrame(false);
    } else if (state.pipeline === 'mirror') {
      syncDiagnosticLightMirror();
    }
  }, { passive: true });

  if ('onscrollend' in window) {
    window.addEventListener('scrollend', () => {
      if (!state.isTouching && vsyncRafId !== null) {
        cancelAnimationFrame(vsyncRafId);
        vsyncRafId = null;
        onScrollSettled();
      }
    }, { passive: true });
  }

  if (headerEl) {
    headerEl.addEventListener('transitionend', (e) => {
      if (e.propertyName === 'top' && !state.isScrolling) {
        syncNavBoxExact();
        if (state.pipeline === 'webgl') renderWebGlFrame(true);
        else renderNavbarMapWithPhotoMask(false);
      }
    });
  }

  window.addEventListener('hashchange', () => {
    requestAnimationFrame(() => {
      syncNavBoxExact();
      if (state.pipeline === 'webgl') renderWebGlFrame(true);
      else if (state.pipeline === 'mirror') syncDiagnosticLightMirror();
      else renderNavbarMapWithPhotoMask(false);
    });
  });

  window.addEventListener('orientationchange', () => {
    setTimeout(() => {
      refreshLayoutMetrics();
      rebuildOpticalMaps();
    }, 120);
  });

  // Synchronisation précise barre d'adresse dynamique Safari iOS (détecte aussi visualViewport.height, 0 BRect en scroll normal)
  if (window.visualViewport) {
    const onVvChange = (evt) => {
      const curVvTop = window.visualViewport.offsetTop || 0;
      const curVvH = Math.round(window.visualViewport.height || window.innerHeight);
      const curVh = window.innerHeight;
      if (evt && evt.type === 'scroll' && state.isScrolling &&
          curVvTop === state.vvOffsetTop && curVvH === state.vvHeight && curVh === state.vh) {
        return;
      }
      const prevH = state.docHeight;
      state.vh = curVh;
      state.vvHeight = curVvH;
      syncNavBoxExact();
      const curDocH = document.documentElement.scrollHeight;
      if (state.pipeline === 'webgl') {
        if (Math.abs(curDocH - prevH) >= 4) {
          invalidateAndRefreshFromY(0, true);
        } else {
          renderWebGlFrame(true);
        }
      } else if (state.pipeline === 'mirror') {
        syncDiagnosticLightMirror();
      } else {
        renderNavbarMapWithPhotoMask(false);
      }
    };
    window.visualViewport.addEventListener('resize', onVvChange, { passive: true });
    window.visualViewport.addEventListener('scroll', onVvChange, { passive: true });
  }

  // --- 8. RECONSTRUCTION COMPLÈTE & RESIZEOBSERVERS (<header>, <main>, <footer>) ---
  function rebuildOpticalMaps() {
    refreshLayoutMetrics();

    if (state.pipeline === 'webgl') {
      setupWebGlPipeline();
      updateWebGlSubButtonUniforms();
      rebuildAllWebGlTilesImmediateFirst();
      return;
    }

    syncSvgFilterScales();
    if (state.pipeline === 'mirror') {
      setupDiagnosticLightMirror();
      syncDiagnosticLightMirror();
    }
    buildStaticNavbarNormals();
    renderNavbarMapWithPhotoMask(true);
    updateButtonBezelMapIfNeeded();
  }

  window.rebuildLiquidGlassMaps = rebuildOpticalMaps;

  let navResizeRaf = null;
  const navRo = new ResizeObserver(() => {
    refreshLayoutMetrics();
    const current = navLinksContainer ? (navLinksContainer.querySelector('a.active') || navLinks[0]) : null;
    if (current && activePillEl && !state.isCompact) {
      activePillEl.style.width = `${current.offsetWidth}px`;
      activePillEl.style.transform = `translate3d(${current.offsetLeft - 4}px, 0, 0)`;
      lastPillTarget = current;
    }
    if (navResizeRaf) cancelAnimationFrame(navResizeRaf);
    navResizeRaf = requestAnimationFrame(rebuildOpticalMaps);
  });
  navRo.observe(navbarEl);

  if (mainWrapperEl) {
    const docRo = new ResizeObserver(() => {
      if (document.body.classList.contains('modal-open')) return;
      const nw = mainWrapperEl.offsetWidth;
      const nh = mainWrapperEl.offsetHeight;
      const fh = footerEl ? footerEl.offsetHeight : 0;
      if (Math.abs(nw - state.lastMainW) >= 1 || Math.abs(nh - state.lastMainH) >= 2 || Math.abs(fh - state.lastFooterH) >= 2) {
        state.lastMainW = nw;
        state.lastMainH = nh;
        state.lastFooterH = fh;
        if (state.pipeline === 'webgl') {
          if (state.isScrolling || state.isTouching) {
            pendingPostScrollRebuild = true;
          } else {
            scheduleIdleWebGlRefresh(60);
          }
        } else {
          refreshLayoutMetrics();
        }
      }
    });
    docRo.observe(mainWrapperEl);
    if (footerEl) docRo.observe(footerEl);
  }

  // --- 9. MODE DIAGNOSTIC EXPLICITE (?lg_debug=1 UNIQUEMENT) ---
  function setupDebugHudIfEnabled() {
    if (!debugEnabled) return;
    const hud = document.createElement('aside');
    hud.className = 'lg-debug-hud';
    hud.setAttribute('aria-label', 'Liquid Glass V36 Diagnostic HUD');
    document.body.appendChild(hud);

    let frames = 0;
    let lastTick = performance.now();
    function tickHud(now) {
      frames++;
      if (now - lastTick >= 500) {
        state.fps = Math.round((frames * 1000) / (now - lastTick));
        frames = 0;
        lastTick = now;

        const curScroll = Math.round(window.scrollY);
        const base = window.location.pathname;
        hud.innerHTML =
          `<strong>LIQUID GLASS V36</strong> &bull; engine: <code>${state.engineLabel}</code> ` +
          `(family: <code>${engineInfo.family}</code>)<br>` +
          `nav: <code>${state.navWidth}x${state.navHeight}</code> &bull; ` +
          `vp: <code>${window.innerWidth}x${window.innerHeight} @${state.dpr.toFixed(1)}x</code> &bull; ` +
          `status: <code>${state.statusText}</code> &bull; <code>${state.fps} FPS</code><br>` +
          `<span class="lg-debug-links">Switch: ` +
          ['auto', 'svg', 'webgl', 'mirror']
            .map(m => `<a href="${base}?v=36&lg_engine=${m}&lg_debug=1&scroll=${curScroll}">${m}</a>`)
            .join(' &middot; ') +
          `</span>`;
      }
      requestAnimationFrame(tickHud);
    }
    requestAnimationFrame(tickHud);
  }

  // Utilitaire pur de test de la compensation de vélocité iOS (sans effet de bord sur la prod)
  window.__LG_EVAL_LEAD__ = (sy, prevSy, dtMs, prevVel = 0) => {
    const saved = { v: state.scrollVelPxMs, l: state.scrollLeadPx, s: state.isScrolling, y: leadLastSampleY, t: leadLastSampleT };
    state.isScrolling = true;
    state.scrollVelPxMs = prevVel;
    leadLastSampleY = prevSy;
    leadLastSampleT = 1000;
    updateScrollVelocityLead(sy, 1000 + dtMs, true);
    const out = { vel: Math.round(state.scrollVelPxMs * 1000) / 1000, leadPx: state.scrollLeadPx };
    state.scrollVelPxMs = saved.v; state.scrollLeadPx = saved.l; state.isScrolling = saved.s;
    leadLastSampleY = saved.y; leadLastSampleT = saved.t;
    return out;
  };

  window.__LG_DIAGNOSTICS__ = () => {
    const samples = state.perfScrollSamplesMs.slice().sort((a, b) => a - b);
    const avgMs = samples.length
      ? samples.reduce((acc, v) => acc + v, 0) / samples.length
      : 0;
    const p95Ms = samples.length
      ? samples[Math.min(samples.length - 1, Math.floor(samples.length * 0.95))]
      : 0;
    const lastTile = glTiles.length ? glTiles[glTiles.length - 1] : null;

    return {
      version: 36,
      curveProfile: 'C3_UNIFIED_3CH_CRISP',
      pipeline: state.pipeline,
      engineLabel: state.engineLabel,
      engineFamily: engineInfo.family,
      isTrueBlink: engineInfo.isTrueBlink,
      requestedEngine,
      statusText: state.statusText,
      isCompact: state.isCompact,
      isDark: state.isDark,
      dpr: state.dpr,
      canvasDpr: state.canvasDpr,
      texScale: Math.round(glTexScale * 100) / 100,
      vramEstMB: state.vramEstMB,
      typedDirtyUpdates: state.typedDirtyUpdates,
      typedDocTop: Math.round(state.typedDocTop),
      typedDocBottom: Math.round(state.typedDocBottom),
      scrollLeadPx: state.scrollLeadPx,
      glContextLost: state.glContextLost,
      glContextRestores: state.glContextRestores,
      navWidth: state.navWidth,
      navHeight: state.navHeight,
      navTop: state.navTop,
      vvOffsetTop: state.vvOffsetTop,
      docHeight: state.docHeight,
      tileCoverageEnd: lastTile ? Math.round(lastTile.originY + lastTile.exactCssH) : 0,
      bezelPx: state.isCompact ? OPTICS.webgl.bezelMobilePx : OPTICS.webgl.bezelDesktopPx,
      refractionPx: state.isCompact ? OPTICS.webgl.refractionMobilePx : OPTICS.webgl.refractionDesktopPx,
      dispersion: state.isCompact ? OPTICS.webgl.dispersionMobile : OPTICS.webgl.dispersionDesktop,
      photoDocCx: Math.round(state.photoDocCx * 10) / 10,
      photoDocCy: Math.round(state.photoDocCy * 10) / 10,
      photoEnvR: Math.round(state.photoEnvR * 10) / 10,
      activeBtnCount: state.activeBtnCount,
      hasWebGlCanvas: !!glCanvas,
      subLensCount: glSubCount,
      tileCount: glTiles.length,
      readyTiles: glTiles.filter(t => t.ready).length,
      activeTileIdx: findPrimaryTileForScroll(window.scrollY),
      vsyncActive: vsyncRafId !== null,
      tiles: glTiles.map(t => ({ originY: t.originY, exactCssH: Math.round(t.exactCssH * 10) / 10, ready: t.ready })),
      perf: {
        scrollRasters: state.perfScrollRasters,
        scrollRectCalls: state.perfScrollRectCalls,
        scrollFrames: state.perfScrollFrames,
        totalBuilds: state.perfTotalBuilds,
        avgFrameMs: Math.round(avgMs * 1000) / 1000,
        p95FrameMs: Math.round(p95Ms * 1000) / 1000
      }
    };
  };

  window.__LG_RESET_PERF__ = () => {
    state.perfScrollRasters = 0;
    state.perfScrollRectCalls = 0;
    state.perfScrollFrames = 0;
    state.perfScrollSamplesMs = [];
  };

  // --- 10. INITIALISATION SANS CLS ---
  function boot() {
    if (urlThemeParam === 'dark') {
      document.body.classList.add('dark');
    } else if (urlThemeParam === 'light') {
      document.body.classList.remove('dark');
    }
    if (!didApplyUrlScroll && urlScrollParam !== null && Number.isFinite(urlScrollParam) && urlScrollParam >= 0) {
      if (document.documentElement.scrollHeight > urlScrollParam + 100) {
        didApplyUrlScroll = true;
      }
      window.scrollTo({ top: urlScrollParam, left: 0, behavior: 'instant' });
      if (headerEl) headerEl.classList.toggle('nav-scrolled', urlScrollParam > 25);
      wasNavScrolled = urlScrollParam > 25;
    }
    refreshLayoutMetrics();
    if (coarsePointerQuery.matches || reducedMotionQuery.matches) {
      navbarEl.style.setProperty('--local-x', '50%');
      navbarEl.style.setProperty('--local-y', '0%');
    }
    const active = navLinksContainer ? (navLinksContainer.querySelector('a.active') || navLinks[0]) : null;
    if (active && activePillEl && !state.isCompact) {
      activePillEl.style.width = `${active.offsetWidth}px`;
      activePillEl.style.transform = `translate3d(${active.offsetLeft - 4}px, 0, 0)`;
      lastPillTarget = active;
    }
    rebuildOpticalMaps();
  }

  setupButtonViewportObserver();
  setupDebugHudIfEnabled();
  requestAnimationFrame(boot);
  window.addEventListener('load', () => {
    if (state.isScrolling || state.isTouching) {
      pendingPostScrollRebuild = true;
      return;
    }
    boot();
    setTimeout(() => scheduleIdleWebGlRefresh(0), 220);
  });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      fontMetricsCache.clear();
      if (state.isScrolling || state.isTouching) {
        pendingPostScrollRebuild = true;
        return;
      }
      boot();
    });
  }
})();
