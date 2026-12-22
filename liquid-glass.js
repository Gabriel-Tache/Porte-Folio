/*
================================================================================
MOTEUR OPTIQUE UNIVERSEL « LIQUID GLASS » V31 — BLINK SVG & GPU WEBGL SNELL 3D
--------------------------------------------------------------------------------
Résolution définitive sur Vrai Safari (macOS / iOS WebKit), Firefox (Gecko) et
Chromium (Chrome, Brave, Opera, Edge — Desktop & Android) :

1. Routage strict sans faux positif (`isTrueBlinkEngine()`) :
   - `BLINK_SVG` (`svg`) : activé EXCLUSIVEMENT sur Blink réel (Chrome, Brave,
     Opera, Edge Desktop & Android, 320px–4K) via `backdrop-filter: url(#...)`.
   - `WEBGL_GPU` (`webgl`) : activé PAR DÉFAUT sur 100% des navigateurs WebKit
     (Safari macOS, Safari iOS, Chrome/Brave/Firefox/Edge sur iOS) ET 100% des
     navigateurs Gecko (Firefox Desktop & Android). Contourne intégralement les
     bugs `com.apple.WebKit.GPU` (`blob:` dans `<feImage>`, `ShadowRoot`,
     `filterUnits`, `contain: strict` et fragments `#hash`).

2. Noyau GPU WebGL2 / WebGL1 « True Optical Refraction » :
   - Fragment Shader GLSL : SDF `sdRoundedBox` Inigo Quilez + profil convexe C2
     + réfraction vectorielle 3D de Snell-Descartes + dispersion chromatique
     prismatique 5 bandes spectrales + 12 micro-lentilles internes en uniforms
     GPU temps réel (`#navActivePill` à 60/120 FPS sans encodage PNG) + masque
     analytique `.profile-img` + spéculaire de Fresnel (Schlick).
   - Rasterizer Backdrop Canvas 2D Retina Taint-Free à bande glissante : peint
     la géométrie exacte du DOM visible (`TreeWalker` + `Range.getClientRects()`
     au sous-pixel près, cartes, boutons, dégradés, icônes Unicons et images
     CORS-safe) à résolution Retina `2x`, avec scroll 100% GPU par décalage d'UV.

3. Diagnostic & Comparaison à la demande :
   `?lg_engine=auto|svg|webgl|mirror&lg_debug=1`
================================================================================
*/
(() => {
  'use strict';

  const OPTICS = {
    // Pipeline A : BLINK_SVG (Chrome, Brave, Opera, Edge Desktop & Android)
    svg: {
      bezelDesktopPx: 18,
      bezelMobileRatio: 0.25,
      scaleDesktopG: 45.0,         // R=31.5, G=45.0, B=58.5
      scaleMobileG: 27.5,          // R=19.3, G=27.5, B=35.8
      dispersion: 0.30,
      ampX: 0.94,
      ampY: 0.88,
      btnScaleDesktopG: 35.1,      // R=24.6, G=35.1, B=45.6
      btnScaleMobileG: 24.0,
      btnBezelDesktopPx: 17,
      btnBezelMobilePx: 14
    },
    // Pipeline B : WEBGL_GPU (Safari macOS, Safari iOS / WKWebView & Firefox Desktop/Android)
    webgl: {
      bezelDesktopPx: 17.5,
      bezelMobileRatio: 0.25,      // ~13px sur barre mobile 52px (couloir central net 26px)
      refractionDesktopPx: 30.0,   // Hauteur optique plano-convexe H (monotone dy_s/dy >= 0.30 > 0)
      refractionMobilePx: 21.0,
      dispersion: 0.52,            // Dispersion prismatique RVB 5 bandes franche aux biseaux
      bandHeightCss: 2600,         // Fenêtre Retina glissante (scroll 100% GPU sans re-paint)
      bandMarginCss: 200
    },
    // Pipeline C : LIGHT_MIRROR (branche diagnostic ?lg_engine=mirror)
    mirror: {
      bezelDesktopPx: 17,
      bezelMobileRatio: 0.26,
      scaleDesktopG: 22.0,
      scaleMobileG: 15.5,
      dispersion: 0.18
    },
    // Micro-lentilles internes navbar
    subButtons: {
      linkBezelPx: 7.5,
      linkStrength: 0.68,
      pillBezelPx: 8.5,
      pillStrength: 0.90,
      actionBezelPx: 8.5,
      actionStrength: 0.92,
      mobileActionBezelPx: 6.5,
      mobileActionStrength: 0.76
    },
    photoFeatherPx: 22,
    photoInnerMarginPx: 4,
    lightLerp: 0.16
  };

  const XLINK_NS = 'http://www.w3.org/1999/xlink';

  // --- 1. ROUTAGE MOTEUR STRICT (ZÉRO FAUX POSITIF SAFARI / IOS / FIREFOX) ---
  function detectEngineFamily() {
    const ua = navigator.userAgent || '';
    const isIOS = /iP(hone|ad|od)/i.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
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

  let activePipeline = resolveInitialPipeline();
  document.documentElement.setAttribute('data-lg-pipeline', activePipeline);
  document.body.classList.remove('lg-safari-engine');

  // --- 2. RÉFÉRENCES DOM & ÉTAT GÉOMÉTRIQUE CACHÉ ---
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
    dpr: Math.min(3, window.devicePixelRatio || 1),
    navWidth: 0,
    navHeight: 0,
    navLeft: 0,
    navTop: 16,
    docWidth: document.documentElement.clientWidth,
    docHeight: document.documentElement.scrollHeight,
    vh: window.innerHeight,
    photoDocCx: 0,
    photoDocCy: 0,
    photoR: 0,
    wasOverlappingPhoto: false,
    staticNavNormals: null,
    composedNavNormals: null,
    mouseX: window.innerWidth * 0.5,
    mouseY: 24,
    curX: window.innerWidth * 0.5,
    curY: 24,
    lightRaf: null,
    lastBtnKey: '',
    activeBtnCount: 0,
    fps: 60
  };

  // --- 3. OUTILS SDF & GÉNÉRATEUR DE NORMAL MAPS (POUR BLINK_SVG & LIGHT_MIRROR) ---
  function smootherstep(edge0, edge1, x) {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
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

  function evalBezelNormal(x, y, cx, cy, halfW, halfH, cornerRadius, bezelPx, dirSign, ampX, ampY) {
    const r = Math.max(2, Math.min(cornerRadius, halfW - 1, halfH - 1));
    const bezel = Math.min(bezelPx, r * 0.86);
    const dist = sdRoundedBoxCentered(x, y, cx, cy, halfW, halfH, r);
    if (dist > 0.5) return null;
    const inwardDist = -dist;
    if (inwardDist >= bezel) return { nx: 0, ny: 0 };

    const curve = smootherstep(0, 1, 1 - inwardDist / bezel);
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

  function refreshLayoutMetrics() {
    state.isCompact = window.innerWidth <= 1020;
    state.dpr = Math.min(3, window.devicePixelRatio || 1);
    state.docWidth = document.documentElement.clientWidth;
    state.docHeight = Math.max(state.vh, document.documentElement.scrollHeight);
    state.vh = window.innerHeight;

    const sy = window.scrollY;
    const navRect = navbarEl.getBoundingClientRect();
    state.navWidth = Math.max(120, Math.round(navRect.width || 1060));
    state.navHeight = Math.max(44, Math.round(navRect.height || 68));
    state.navLeft = navRect.left;
    state.navTop = navRect.top;

    if (profileImgEl) {
      const pRect = profileImgEl.getBoundingClientRect();
      if (pRect.width > 10 && pRect.height > 10) {
        state.photoDocCx = pRect.left + pRect.width * 0.5;
        state.photoDocCy = pRect.top + sy + pRect.height * 0.5;
        state.photoR = Math.max(pRect.width, pRect.height) * 0.5;
      } else {
        state.photoR = 0;
      }
    }
  }

  function measureSubButtonRect(el) {
    if (!el) return null;
    const st = window.getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) {
      return null;
    }
    const r = el.getBoundingClientRect();
    if (r.width < 10 || r.height < 10) return null;
    const halfW = r.width * 0.5;
    const halfH = r.height * 0.5;
    return {
      cx: (r.left - state.navLeft) + halfW,
      cy: (r.top - state.navTop) + halfH,
      halfW,
      halfH,
      radius: Math.min(halfW, halfH)
    };
  }

  // ============================================================================
  // PIPELINE B (DÉFAUT SAFARI macOS/iOS & FIREFOX) : MOTEUR GPU WEBGL SNELL 3D
  // ============================================================================
  let glCanvas = null;
  let gl = null;
  let glProgram = null;
  let glBackdropTex = null;
  let glUniforms = null;
  let glBackdropCanvas = null;
  let glMaxTexSize = 4096;
  let glTexScale = 2.0;
  let glBandOriginY = 0;
  let glBandCssW = 1280;
  let glBandCssH = 2400;
  let glRasterTimer = null;
  let glSubRectsData = new Float32Array(12 * 4);
  let glSubParamsData = new Float32Array(12 * 2);
  let glSubCount = 0;

  const GL_VERTEX_SRC = `
    attribute vec2 aPos;
    void main() {
      gl_Position = vec4(aPos, 0.0, 1.0);
    }
  `;

  const GL_FRAGMENT_SRC = `
    precision highp float;

    uniform sampler2D uBackdrop;
    uniform vec2 uResolution;
    uniform float uDpr;
    uniform vec2 uNavOrigin;
    uniform vec2 uScrollPos;
    uniform float uBandOriginY;
    uniform vec2 uTexCssSize;
    uniform vec2 uMouseLocal;
    uniform float uHasFinePointer;
    uniform vec3 uPhotoCircle;
    uniform float uBezelPx;
    uniform float uRefractionPx;
    uniform float uDispersion;
    uniform float uDarkMode;
    uniform int uSubCount;
    uniform vec4 uSubRects[12];
    uniform vec2 uSubParams[12];

    float sdRoundedBox(vec2 p, vec2 b, float r) {
      vec2 q = abs(p) - b + vec2(r);
      return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
    }

    float lensSlope(float inwardDist, float bezel) {
      if (inwardDist >= bezel) return 0.0;
      float w = clamp(1.0 - inwardDist / bezel, 0.0, 1.0);
      float s = w * w * (3.0 - 2.0 * w);
      return pow(s, 0.85);
    }

    float capsuleDomeHeight(float inwardDist, float bezel) {
      if (inwardDist <= 0.0) return 0.0;
      if (inwardDist >= bezel) return 1.0;
      float w = clamp(1.0 - inwardDist / bezel, 0.0, 1.0);
      return pow(max(0.0, 1.0 - pow(w, 2.2)), 0.58);
    }

    vec2 evalBezelNormal(vec2 px, vec2 center, vec2 halfSize, float radius, float bezel) {
      float r = max(2.0, min(radius, min(halfSize.x, halfSize.y) - 1.0));
      float b = min(bezel, r * 0.88);
      vec2 p = px - center;
      float d = sdRoundedBox(p, halfSize, r);
      if (d > 0.5) return vec2(0.0);
      float slope = lensSlope(-d, b);
      if (slope <= 0.0001) return vec2(0.0);

      vec2 eps = vec2(1.0, 0.0);
      float dx = sdRoundedBox(p + eps.xy, halfSize, r) - sdRoundedBox(p - eps.xy, halfSize, r);
      float dy = sdRoundedBox(p + eps.yx, halfSize, r) - sdRoundedBox(p - eps.yx, halfSize, r);
      vec2 grad = normalize(vec2(dx, dy) + vec2(1e-5));
      return grad * slope;
    }

    // Loi vectorielle 3D de Snell-Descartes à travers la hauteur locale z(d) du dôme plano-convexe
    vec2 snellOffset(vec3 N, float ior, float localHeightPx) {
      if (localHeightPx <= 0.001) return vec2(0.0);
      float eta = 1.0 / ior;
      float cosI = clamp(N.z, 0.06, 1.0);
      float k = 1.0 - eta * eta * (1.0 - cosI * cosI);
      if (k <= 0.0) return -N.xy * localHeightPx;
      vec3 T = eta * vec3(0.0, 0.0, -1.0) + (eta * cosI - sqrt(k)) * N;
      return (T.xy / max(0.20, abs(T.z))) * localHeightPx;
    }

    vec3 sampleBackdrop(vec2 pagePx) {
      vec2 uv = vec2(pagePx.x / uTexCssSize.x, (pagePx.y - uBandOriginY) / uTexCssSize.y);
      uv = clamp(uv, vec2(0.001), vec2(0.999));
      return texture2D(uBackdrop, uv).rgb;
    }

    void main() {
      vec2 sizeCss = uResolution / uDpr;
      vec2 cssPx = vec2(gl_FragCoord.x, uResolution.y - gl_FragCoord.y) / uDpr;
      vec2 halfSize = sizeCss * 0.5;
      float radius = min(halfSize.x, halfSize.y);

      float dist = sdRoundedBox(cssPx - halfSize, halfSize, radius);
      if (dist > 0.75) discard;

      float capR = max(2.0, min(radius, min(halfSize.x, halfSize.y) - 1.0));
      float capBezel = min(uBezelPx, capR * 0.88);
      float domeZ = capsuleDomeHeight(-dist, capBezel);

      // 1. Biseau périphérique principal de la capsule (monotone continu C2, Delta(0)=0, Delta(B)=0)
      vec2 n2d = evalBezelNormal(cssPx, halfSize, halfSize, radius, uBezelPx) * vec2(0.92, 0.88);
      float outerMag = clamp(length(n2d) * 1.15, 0.0, 1.0);

      // 2. Micro-lentilles internes (liens desktop, #navActivePill dynamique, boutons actions)
      for (int i = 0; i < 12; i++) {
        if (i >= uSubCount) break;
        vec4 sr = uSubRects[i];
        vec2 sp = uSubParams[i];
        if (abs(cssPx.x - sr.x) <= sr.z && abs(cssPx.y - sr.y) <= sr.w) {
          float subR = min(sr.z, sr.w);
          vec2 subN = evalBezelNormal(cssPx, sr.xy, sr.zw, subR, sp.x);
          n2d += subN * (sp.y * 0.36) * (1.0 - outerMag * 0.80);
        }
      }
      n2d = clamp(n2d, vec2(-0.92), vec2(0.92));

      // 3. Masque circulaire d'atténuation portrait (.profile-img)
      if (uPhotoCircle.z > 1.0) {
        float dPhoto = length(cssPx - uPhotoCircle.xy);
        float innerR = max(0.0, uPhotoCircle.z - 4.0);
        float outerR = uPhotoCircle.z + 22.0;
        float t = clamp((dPhoto - innerR) / max(1.0, outerR - innerR), 0.0, 1.0);
        float mask = t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
        n2d *= mask;
      }

      float nz = sqrt(max(0.06, 1.0 - dot(n2d, n2d)));
      vec3 N = normalize(vec3(n2d, nz));

      // 4. Échantillonnage réfracté plano-convexe avec dispersion chromatique 5 bandes spectrales
      vec2 basePagePx = cssPx + uNavOrigin + uScrollPos;
      float localHeightPx = uRefractionPx * domeZ;

      vec2 oR = snellOffset(N, 1.52 - 0.22 * uDispersion, localHeightPx);
      vec2 oY = snellOffset(N, 1.52 - 0.11 * uDispersion, localHeightPx);
      vec2 oG = snellOffset(N, 1.52,                      localHeightPx);
      vec2 oC = snellOffset(N, 1.52 + 0.11 * uDispersion, localHeightPx);
      vec2 oB = snellOffset(N, 1.52 + 0.22 * uDispersion, localHeightPx);

      vec3 cR = sampleBackdrop(basePagePx + oR);
      vec3 cY = sampleBackdrop(basePagePx + oY);
      vec3 cG = sampleBackdrop(basePagePx + oG);
      vec3 cC = sampleBackdrop(basePagePx + oC);
      vec3 cB = sampleBackdrop(basePagePx + oB);

      vec3 refracted = vec3(
        cR.r * 0.65 + cY.r * 0.35,
        cY.g * 0.20 + cG.g * 0.60 + cC.g * 0.20,
        cC.b * 0.35 + cB.b * 0.65
      );

      // 5. Clarté cristalline centrale (0px blur) + rehaussement chromatique sur le biseau
      float edgeEnergy = clamp(length(n2d) * 1.25, 0.0, 1.0);
      float luma = dot(refracted, vec3(0.299, 0.587, 0.114));
      refracted = mix(vec3(luma), refracted, 1.0 + edgeEnergy * mix(0.22, 0.30, uDarkMode));

      vec3 tint = mix(vec3(1.0, 1.0, 1.0), vec3(0.06, 0.09, 0.18), uDarkMode);
      float tintStrength = mix(0.05, 0.14, uDarkMode);
      vec3 col = mix(refracted, tint, tintStrength);

      // 6. Réflexion de Fresnel (Schlick) + crête spéculaire + caustique saphir
      float fresnel = pow(1.0 - nz, 3.1);
      float topSpec = smoothstep(0.0, 1.0, -n2d.y) * 0.34;
      float botSpec = smoothstep(0.0, 1.0,  n2d.y) * 0.20;
      float mouseSpot = uHasFinePointer * exp(-length(cssPx - uMouseLocal) / 260.0) * edgeEnergy;

      vec3 specColor = mix(vec3(1.0), vec3(0.76, 0.84, 1.0), uDarkMode);
      vec3 botColor  = mix(vec3(0.23, 0.30, 0.84), vec3(0.38, 0.46, 1.0), uDarkMode);

      col += specColor * (fresnel * mix(0.30, 0.22, uDarkMode) + topSpec * mix(0.40, 0.20, uDarkMode) + mouseSpot * 0.28);
      col += botColor  * (botSpec * mix(0.18, 0.28, uDarkMode));

      float alpha = 1.0 - smoothstep(-0.5, 0.5, dist);
      gl_FragColor = vec4(col, alpha);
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

    const pushLens = (el, bezelPx, strength) => {
      if (count >= 12 || !el) return;
      const box = measureSubButtonRect(el);
      if (!box) return;
      const b4 = count * 4;
      const b2 = count * 2;
      glSubRectsData[b4]     = box.cx;
      glSubRectsData[b4 + 1] = box.cy;
      glSubRectsData[b4 + 2] = box.halfW;
      glSubRectsData[b4 + 3] = box.halfH;
      glSubParamsData[b2]     = Math.min(bezelPx, box.halfH * 0.44);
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

  // Rasterizer Backdrop Canvas 2D Retina 100% Taint-Free (géométrie DOM exacte au sous-pixel)
  function rasterizeWebGlBackdropBand(targetCenterScrollY) {
    if (!gl || !glBackdropTex) return;

    const isDark = document.body.classList.contains('dark');
    glTexScale = Math.min(2.0, Math.max(1.25, state.dpr));
    const maxCssDim = Math.floor(glMaxTexSize / glTexScale);
    glBandCssW = Math.min(maxCssDim, Math.max(320, state.docWidth));
    glBandCssH = Math.min(maxCssDim, OPTICS.webgl.bandHeightCss);

    // Permet un overscroll négatif iOS (-320px) tout en couvrant largement sous la navbar
    glBandOriginY = Math.round(targetCenterScrollY - 520);

    const physW = Math.max(64, Math.round(glBandCssW * glTexScale));
    const physH = Math.max(64, Math.round(glBandCssH * glTexScale));

    if (!glBackdropCanvas) glBackdropCanvas = document.createElement('canvas');
    if (glBackdropCanvas.width !== physW || glBackdropCanvas.height !== physH) {
      glBackdropCanvas.width = physW;
      glBackdropCanvas.height = physH;
    }

    const ctx = glBackdropCanvas.getContext('2d');
    ctx.setTransform(glTexScale, 0, 0, glTexScale, 0, 0);

    // 1. Fond principal + halos ambiants
    const bodyBg = window.getComputedStyle(document.body).backgroundColor;
    ctx.fillStyle = !isTransparentColor(bodyBg) ? bodyBg : (isDark ? '#0b0e14' : '#f8fafc');
    ctx.fillRect(0, 0, glBandCssW, glBandCssH);

    const ambSpots = [
      { x: glBandCssW * 0.85, y: (window.scrollY - glBandOriginY) + state.vh * 0.12, r: glBandCssW * 0.45, a: isDark ? 0.12 : 0.10 },
      { x: glBandCssW * 0.10, y: (window.scrollY - glBandOriginY) + state.vh * 0.46, r: glBandCssW * 0.42, a: isDark ? 0.08 : 0.07 }
    ];
    for (let i = 0; i < ambSpots.length; i++) {
      const sp = ambSpots[i];
      const grad = ctx.createRadialGradient(sp.x, sp.y, 8, sp.x, sp.y, sp.r);
      grad.addColorStop(0, isDark ? `rgba(97, 114, 255, ${sp.a})` : `rgba(59, 75, 195, ${sp.a})`);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, glBandCssW, glBandCssH);
    }

    const sy = window.scrollY;
    const bandTop = glBandOriginY - 48;
    const bandBottom = glBandOriginY + glBandCssH + 48;
    const roots = [mainWrapperEl, footerEl].filter(Boolean);

    // 2. Boîtes visuelles, cartes, boutons, dégradés, bordures, images & icônes
    for (let rIdx = 0; rIdx < roots.length; rIdx++) {
      const elWalker = document.createTreeWalker(roots[rIdx], NodeFilter.SHOW_ELEMENT, {
        acceptNode(node) {
          const tag = node.tagName;
          if (tag === 'TEMPLATE' || tag === 'SCRIPT' || tag === 'STYLE' || tag === 'SVG') {
            return NodeFilter.FILTER_REJECT;
          }
          if (node.classList && node.classList.contains('is-hidden')) {
            return NodeFilter.FILTER_REJECT;
          }
          const st = window.getComputedStyle(node);
          if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) {
            return NodeFilter.FILTER_REJECT;
          }
          if (node.classList && node.classList.contains('pfe-expandable') && !node.classList.contains('is-open')) {
            return NodeFilter.FILTER_REJECT;
          }
          return NodeFilter.FILTER_ACCEPT;
        }
      });

      let el = roots[rIdx];
      while (el) {
        const rect = el.getBoundingClientRect();
        const docTop = rect.top + sy;
        const docBottom = docTop + rect.height;

        if (rect.width >= 2 && rect.height >= 2 && docBottom >= bandTop && docTop <= bandBottom) {
          const x = rect.left;
          const y = docTop - glBandOriginY;
          const w = rect.width;
          const h = rect.height;
          const st = window.getComputedStyle(el);
          const rad = parseCssRadius(st.borderTopLeftRadius, w, h);
          const cls = el.classList;

          // Halo radial derrière .profile-img
          if (cls && cls.contains('image-backdrop')) {
            const cx = x + w * 0.5;
            const cy = y + h * 0.5;
            const rg = ctx.createRadialGradient(cx, cy, 4, cx, cy, w * 0.5);
            rg.addColorStop(0, isDark ? 'rgba(97, 114, 255, 0.24)' : 'rgba(59, 75, 195, 0.18)');
            rg.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = rg;
            ctx.beginPath();
            ctx.arc(cx, cy, w * 0.5, 0, Math.PI * 2);
            ctx.fill();
          } else {
            // Remplissage fond (couleur unie ou dégradés Liquid Glass / boutons primaires)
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

            // Bordures CSS & anneau spéculaire des boutons .lg-btn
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

          // Puces des listes techniques (.custom-list li)
          if (el.tagName === 'LI' && el.parentElement && el.parentElement.classList.contains('custom-list')) {
            const lh = parseFloat(st.lineHeight) || 22;
            ctx.fillStyle = st.color;
            ctx.beginPath();
            ctx.arc(x - 11, y + lh * 0.48, 2.2, 0, Math.PI * 2);
            ctx.fill();
          }

          // Images (Photo-CV1.jpg, logos Thales/ECE, mockup PFE3.png) avec respect object-fit
          if (el.tagName === 'IMG' && el.complete && el.naturalWidth > 0) {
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
              ctx.restore();
            } catch (_) {
              ctx.restore();
            }
          }

          // Glyphes vectoriels d'icônes webfont (<i class="uil ...">)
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

    // 3. Typographie exacte au sous-pixel via Range.getClientRects() (respecte <b>, kerning & retours ligne)
    const range = document.createRange();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    for (let rIdx = 0; rIdx < roots.length; rIdx++) {
      const txtWalker = document.createTreeWalker(roots[rIdx], NodeFilter.SHOW_TEXT);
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
        const pDocTop = pRect.top + sy;
        if (pRect.width < 2 || pDocTop + pRect.height < bandTop || pDocTop > bandBottom) continue;

        const st = window.getComputedStyle(parent);
        if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) continue;

        ctx.font = `${st.fontStyle} ${st.fontWeight} ${st.fontSize} ${st.fontFamily}`;
        ctx.fillStyle = st.color;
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
            ctx.fillText(clean, r0.left, (r0.top + sy) - glBandOriginY);
          }
        } else {
          // Noeud multi-lignes : découpage exact mot par mot guidé par les sauts de ligne du moteur navigateur
          const tokenRe = /\S+/g;
          let match;
          let lineWords = [];
          let lineLeft = 0;
          let lineTop = null;

          while ((match = tokenRe.exec(raw)) !== null) {
            range.setStart(tNode, match.index);
            range.setEnd(tNode, match.index + match[0].length);
            const wr = range.getClientRects()[0];
            if (!wr || wr.width === 0) continue;

            if (lineTop === null) {
              lineTop = wr.top;
              lineLeft = wr.left;
              lineWords.push(match[0]);
            } else if (Math.abs(wr.top - lineTop) > 4) {
              const lineStr = applyTextTransform(lineWords.join(' '), tt);
              ctx.fillText(lineStr, lineLeft, (lineTop + sy) - glBandOriginY);
              lineWords = [match[0]];
              lineTop = wr.top;
              lineLeft = wr.left;
            } else {
              lineWords.push(match[0]);
            }
          }
          if (lineWords.length > 0 && lineTop !== null) {
            const lineStr = applyTextTransform(lineWords.join(' '), tt);
            ctx.fillText(lineStr, lineLeft, (lineTop + sy) - glBandOriginY);
          }
        }
      }
    }

    try {
      gl.bindTexture(gl.TEXTURE_2D, glBackdropTex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, glBackdropCanvas);
      state.statusText = `OK (${physW}x${physH} GPU)`;
    } catch (err) {
      state.statusText = `ERR_TEX: ${err.message.slice(0, 32)}`;
    }
  }

  function ensureWebGlBandCoversScroll() {
    if (state.pipeline !== 'webgl' || !gl) return;
    const navPageTop = window.scrollY + state.navTop;
    const navPageBot = navPageTop + state.navHeight;
    const margin = OPTICS.webgl.bandMarginCss;
    if (navPageTop - margin < glBandOriginY || navPageBot + margin > glBandOriginY + glBandCssH) {
      rasterizeWebGlBackdropBand(window.scrollY);
    }
  }

  function scheduleWebGlBackdropRefresh(delayMs = 40) {
    if (state.pipeline !== 'webgl') return;
    if (glRasterTimer) clearTimeout(glRasterTimer);
    glRasterTimer = setTimeout(() => {
      glRasterTimer = null;
      refreshLayoutMetrics();
      updateWebGlSubButtonUniforms();
      rasterizeWebGlBackdropBand(window.scrollY);
      renderWebGlFrame();
    }, delayMs);
  }

  function renderWebGlFrame() {
    if (state.pipeline !== 'webgl' || !gl || !glProgram) return;

    ensureWebGlBandCoversScroll();

    const dpr = state.dpr;
    const pw = Math.max(64, Math.round(state.navWidth * dpr));
    const ph = Math.max(32, Math.round(state.navHeight * dpr));
    if (glCanvas.width !== pw || glCanvas.height !== ph) {
      glCanvas.width = pw;
      glCanvas.height = ph;
    }

    gl.viewport(0, 0, pw, ph);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(glProgram);

    const sy = window.scrollY;
    let pCx = -9999;
    let pCy = -9999;
    let pR = 0;

    if (state.photoR > 5 && profileImgEl) {
      if (sy < state.vh * 1.3) {
        const pr = profileImgEl.getBoundingClientRect();
        pCx = (pr.left + pr.width * 0.5) - state.navLeft;
        pCy = (pr.top + pr.height * 0.5) - state.navTop;
        pR = Math.max(pr.width, pr.height) * 0.5;
      } else {
        pCx = state.photoDocCx - state.navLeft;
        pCy = (state.photoDocCy - sy) - state.navTop;
        pR = state.photoR;
      }
    }

    const bezelPx = state.isCompact
      ? Math.round(state.navHeight * OPTICS.webgl.bezelMobileRatio)
      : OPTICS.webgl.bezelDesktopPx;
    const refractionPx = state.isCompact
      ? OPTICS.webgl.refractionMobilePx
      : OPTICS.webgl.refractionDesktopPx;
    const hasFine = (!coarsePointerQuery.matches && !reducedMotionQuery.matches) ? 1.0 : 0.0;

    gl.uniform2f(glUniforms.uResolution, pw, ph);
    gl.uniform1f(glUniforms.uDpr, dpr);
    gl.uniform2f(glUniforms.uNavOrigin, state.navLeft, state.navTop);
    gl.uniform2f(glUniforms.uScrollPos, window.scrollX, sy);
    gl.uniform1f(glUniforms.uBandOriginY, glBandOriginY);
    gl.uniform2f(glUniforms.uTexCssSize, glBandCssW, glBandCssH);
    gl.uniform2f(glUniforms.uMouseLocal, state.curX - state.navLeft, state.curY - state.navTop);
    gl.uniform1f(glUniforms.uHasFinePointer, hasFine);
    gl.uniform3f(glUniforms.uPhotoCircle, pCx, pCy, pR);
    gl.uniform1f(glUniforms.uBezelPx, bezelPx);
    gl.uniform1f(glUniforms.uRefractionPx, refractionPx);
    gl.uniform1f(glUniforms.uDispersion, OPTICS.webgl.dispersion);
    gl.uniform1f(glUniforms.uDarkMode, document.body.classList.contains('dark') ? 1.0 : 0.0);
    gl.uniform1i(glUniforms.uSubCount, glSubCount);
    gl.uniform4fv(glUniforms.uSubRects, glSubRectsData);
    gl.uniform2fv(glUniforms.uSubParams, glSubParamsData);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  function setupWebGlPipeline() {
    if (state.pipeline !== 'webgl' || glCanvas) return;

    glCanvas = document.createElement('canvas');
    glCanvas.className = 'lg-webgl-canvas';
    glCanvas.setAttribute('aria-hidden', 'true');

    const ctxAttrs = { alpha: true, premultipliedAlpha: false, antialias: true, depth: false, stencil: false };
    gl = glCanvas.getContext('webgl2', ctxAttrs) ||
         glCanvas.getContext('webgl', ctxAttrs) ||
         glCanvas.getContext('experimental-webgl', ctxAttrs);

    if (!gl) {
      state.statusText = 'ERR_NO_WEBGL';
      glCanvas = null;
      return;
    }

    glMaxTexSize = Math.min(8192, gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096);

    const vs = compileGlShader(gl, gl.VERTEX_SHADER, GL_VERTEX_SRC);
    const fs = compileGlShader(gl, gl.FRAGMENT_SHADER, GL_FRAGMENT_SRC);
    if (!vs || !fs) return;

    glProgram = gl.createProgram();
    gl.attachShader(glProgram, vs);
    gl.attachShader(glProgram, fs);
    gl.linkProgram(glProgram);
    if (!gl.getProgramParameter(glProgram, gl.LINK_STATUS)) {
      state.statusText = 'ERR_GL_LINK';
      return;
    }
    gl.useProgram(glProgram);

    const quadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(glProgram, 'aPos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    glBackdropTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, glBackdropTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    glUniforms = {
      uResolution: gl.getUniformLocation(glProgram, 'uResolution'),
      uDpr: gl.getUniformLocation(glProgram, 'uDpr'),
      uNavOrigin: gl.getUniformLocation(glProgram, 'uNavOrigin'),
      uScrollPos: gl.getUniformLocation(glProgram, 'uScrollPos'),
      uBandOriginY: gl.getUniformLocation(glProgram, 'uBandOriginY'),
      uTexCssSize: gl.getUniformLocation(glProgram, 'uTexCssSize'),
      uMouseLocal: gl.getUniformLocation(glProgram, 'uMouseLocal'),
      uHasFinePointer: gl.getUniformLocation(glProgram, 'uHasFinePointer'),
      uPhotoCircle: gl.getUniformLocation(glProgram, 'uPhotoCircle'),
      uBezelPx: gl.getUniformLocation(glProgram, 'uBezelPx'),
      uRefractionPx: gl.getUniformLocation(glProgram, 'uRefractionPx'),
      uDispersion: gl.getUniformLocation(glProgram, 'uDispersion'),
      uDarkMode: gl.getUniformLocation(glProgram, 'uDarkMode'),
      uSubCount: gl.getUniformLocation(glProgram, 'uSubCount'),
      uSubRects: gl.getUniformLocation(glProgram, 'uSubRects[0]') || gl.getUniformLocation(glProgram, 'uSubRects'),
      uSubParams: gl.getUniformLocation(glProgram, 'uSubParams[0]') || gl.getUniformLocation(glProgram, 'uSubParams')
    };

    const tint = document.createElement('div');
    tint.className = 'lg-mirror-tint';
    tint.setAttribute('aria-hidden', 'true');

    navbarEl.insertBefore(tint, navbarEl.firstChild);
    navbarEl.insertBefore(glCanvas, navbarEl.firstChild);

    // Observateurs d'invalidation événementielle intelligente (zéro coût pendant le scroll)
    const themeObs = new MutationObserver(() => {
      scheduleWebGlBackdropRefresh(20);
      setTimeout(() => scheduleWebGlBackdropRefresh(360), 360);
    });
    themeObs.observe(document.body, { attributes: true, attributeFilter: ['class'] });

    const livePfe = document.getElementById('pfe-details');
    if (livePfe) {
      const pfeObs = new MutationObserver(() => {
        scheduleWebGlBackdropRefresh(30);
        setTimeout(() => scheduleWebGlBackdropRefresh(380), 380);
      });
      pfeObs.observe(livePfe, { attributes: true, attributeFilter: ['class'] });
    }

    const projContainer = mainWrapperEl ? mainWrapperEl.querySelector('.project-container') : null;
    if (projContainer) {
      const projObs = new MutationObserver(() => scheduleWebGlBackdropRefresh(30));
      projObs.observe(projContainer, { subtree: true, attributes: true, attributeFilter: ['class'] });
    }

    const liveTyped = mainWrapperEl ? mainWrapperEl.querySelector('.typedText') : null;
    if (liveTyped) {
      let typedThrottle = null;
      const typedObs = new MutationObserver(() => {
        if (window.scrollY > 450 || typedThrottle) return;
        typedThrottle = setTimeout(() => {
          typedThrottle = null;
          if (window.scrollY <= 450) {
            rasterizeWebGlBackdropBand(window.scrollY);
            renderWebGlFrame();
          }
        }, 140);
      });
      typedObs.observe(liveTyped, { childList: true, characterData: true, subtree: true });
    }

    // Re-rasteriser dès qu'une image lazy finit de charger
    document.querySelectorAll('main img').forEach(img => {
      if (!img.complete) {
        img.addEventListener('load', () => scheduleWebGlBackdropRefresh(40), { once: true });
      }
    });

    updateWebGlSubButtonUniforms();
    rasterizeWebGlBackdropBand(window.scrollY);
    renderWebGlFrame();
  }

  // ============================================================================
  // PIPELINE A (BLINK_SVG NATIF) & PIPELINE C (LIGHT_MIRROR DIAGNOSTIC)
  // ============================================================================
  const navCanvas = document.createElement('canvas');
  const navCtx = navCanvas.getContext('2d');
  let navImgData = null;
  let navBlobUrl = null;
  let navEncoding = false;
  let navPending = false;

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
    const disp = isMir ? OPTICS.mirror.dispersion : OPTICS.svg.dispersion;

    if (navDispREl) navDispREl.setAttribute('scale', (baseG * (1 - disp)).toFixed(1));
    if (navDispGEl) navDispGEl.setAttribute('scale', baseG.toFixed(1));
    if (navDispBEl) navDispBEl.setAttribute('scale', (baseG * (1 + disp)).toFixed(1));

    if (state.pipeline === 'svg') {
      const btnG = state.isCompact ? OPTICS.svg.btnScaleMobileG : OPTICS.svg.btnScaleDesktopG;
      const bDisp = OPTICS.svg.dispersion;
      if (btnDispREl) btnDispREl.setAttribute('scale', (btnG * (1 - bDisp)).toFixed(1));
      if (btnDispGEl) btnDispGEl.setAttribute('scale', btnG.toFixed(1));
      if (btnDispBEl) btnDispBEl.setAttribute('scale', (btnG * (1 + bDisp)).toFixed(1));
    }
  }

  function buildStaticNavbarNormals() {
    if (state.pipeline === 'webgl' || !navMapEl) return;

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
      ? Math.round(h * (isMir ? OPTICS.mirror.bezelMobileRatio : OPTICS.svg.bezelMobileRatio))
      : (isMir ? OPTICS.mirror.bezelDesktopPx : OPTICS.svg.bezelDesktopPx);

    const halfW = w * 0.5;
    const halfH = h * 0.5;
    const mainRadius = Math.min(halfW, halfH);

    const subs = [];
    const pushSub = (el, bz, str) => {
      const box = measureSubButtonRect(el);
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
    if (state.isCompact || !activePillEl) return;
    const box = measureSubButtonRect(activePillEl);
    if (!box) return;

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

  function renderNavbarMapWithPhotoMask(forceRender = false) {
    if (state.pipeline === 'webgl' || !navMapEl) return;
    if (!state.composedNavNormals || !navImgData) buildStaticNavbarNormals();

    const w = state.navWidth;
    const h = state.navHeight;
    const sy = window.scrollY;
    const feather = OPTICS.photoFeatherPx;

    let hasPhotoOverlap = false;
    let photoCx = -9999;
    let photoCy = -9999;
    const photoR = state.photoR;

    if (photoR > 5 && profileImgEl) {
      if (sy < state.vh * 1.3) {
        const pr = profileImgEl.getBoundingClientRect();
        photoCx = (pr.left + pr.width * 0.5) - state.navLeft;
        photoCy = (pr.top + pr.height * 0.5) - state.navTop;
      } else {
        photoCx = state.photoDocCx - state.navLeft;
        photoCy = (state.photoDocCy - sy) - state.navTop;
      }
      const cx = Math.max(0, Math.min(w, photoCx));
      const cy = Math.max(0, Math.min(h, photoCy));
      hasPhotoOverlap = ((photoCx - cx) ** 2 + (photoCy - cy) ** 2) < (photoR + feather) ** 2;
    }

    if (!forceRender && !hasPhotoOverlap && !state.wasOverlappingPhoto) return;
    state.wasOverlappingPhoto = hasPhotoOverlap;

    const data = navImgData.data;
    const normals = state.composedNavNormals;
    const innerR = Math.max(0, photoR - OPTICS.photoInnerMarginPx);
    const outerR = photoR + feather;

    for (let y = 0; y < h; y++) {
      const py = y + 0.5;
      for (let x = 0; x < w; x++) {
        const px = x + 0.5;
        const pIdx = (y * w + x) * 4;
        const vIdx = (y * w + x) * 2;
        let nx = normals[vIdx];
        let ny = normals[vIdx + 1];

        if (nx === 0 && ny === 0) {
          data[pIdx] = 128;
          data[pIdx + 1] = 128;
          data[pIdx + 2] = 255;
          data[pIdx + 3] = 255;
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
          }
        }

        const nz = Math.sqrt(Math.max(0.04, 1 - nx * nx - ny * ny));
        data[pIdx]     = Math.max(0, Math.min(255, Math.round(128 + nx * 127)));
        data[pIdx + 1] = Math.max(0, Math.min(255, Math.round(128 + ny * 127)));
        data[pIdx + 2] = Math.max(0, Math.min(255, Math.round(128 + nz * 127)));
        data[pIdx + 3] = 255;
      }
    }

    navCtx.putImageData(navImgData, 0, 0);

    // Sur LIGHT_MIRROR (?lg_engine=mirror), utiliser data:URI pour contourner le rejet blob: de WebKit GPUProcess
    if (state.pipeline === 'mirror') {
      setFeImageHref(navMapEl, navCanvas.toDataURL('image/png'));
      state.statusText = `OK (SVG DataURI ${w}x${h})`;
      return;
    }

    // Sur BLINK_SVG, utiliser toBlob asynchrone non-bloquant
    if (navEncoding) {
      navPending = true;
      return;
    }
    navEncoding = true;
    navCanvas.toBlob((blob) => {
      navEncoding = false;
      if (blob) {
        const nextUrl = URL.createObjectURL(blob);
        const prevUrl = navBlobUrl;
        navBlobUrl = nextUrl;
        setFeImageHref(navMapEl, nextUrl);
        state.statusText = `OK (SVG Map ${w}x${h})`;
        if (prevUrl) setTimeout(() => URL.revokeObjectURL(prevUrl), 140);
      }
      if (navPending) {
        navPending = false;
        renderNavbarMapWithPhotoMask(true);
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
        const nz = Math.sqrt(Math.max(0.04, 1 - v.nx * v.nx - v.ny * v.ny));
        d[idx]     = Math.max(0, Math.min(255, Math.round(128 + v.nx * 127)));
        d[idx + 1] = Math.max(0, Math.min(255, Math.round(128 + v.ny * 127)));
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
    if (!targetLink || !activePillEl || !navLinksContainer) return;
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
          renderWebGlFrame();
        } else {
          stampActivePillNormals();
          renderNavbarMapWithPhotoMask(true);
        }
      });
      return;
    }

    const start = performance.now();
    const duration = 330;
    let lastSvgTick = 0;

    function syncPillLens(now) {
      if (state.pipeline === 'webgl') {
        // Mise à jour GPU directe en 0.005ms à 60/120 FPS (zéro PNG !)
        updateWebGlSubButtonUniforms();
        renderWebGlFrame();
      } else if (now - lastSvgTick >= 22 || now - start >= duration) {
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
          renderWebGlFrame();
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

  // --- 6. ÉCLAIRAGE SPÉCULAIRE FRESNEL À LA DEMANDE ---
  function stepSpecularLight() {
    state.curX += (state.mouseX - state.curX) * OPTICS.lightLerp;
    state.curY += (state.mouseY - state.curY) * OPTICS.lightLerp;
    navbarEl.style.setProperty('--local-x', `${(state.curX - state.navLeft).toFixed(1)}px`);
    navbarEl.style.setProperty('--local-y', `${(state.curY - state.navTop).toFixed(1)}px`);

    if (state.pipeline === 'webgl') renderWebGlFrame();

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

  // --- 7. BOUCLE SCROLL 60/120 FPS & SUIVI TRANSITION HEADER ---
  let scrollRafPending = false;
  let wasNavScrolled = headerEl ? headerEl.classList.contains('nav-scrolled') : false;
  let headerGlideRaf = null;

  function trackHeaderTopTransition() {
    if (headerGlideRaf) cancelAnimationFrame(headerGlideRaf);
    const t0 = performance.now();
    function glideStep(now) {
      state.navTop = navbarEl.getBoundingClientRect().top;
      if (state.pipeline === 'webgl') renderWebGlFrame();
      else if (state.pipeline === 'mirror') syncDiagnosticLightMirror();
      if (now - t0 < 300) {
        headerGlideRaf = requestAnimationFrame(glideStep);
      } else {
        headerGlideRaf = null;
      }
    }
    headerGlideRaf = requestAnimationFrame(glideStep);
  }

  window.addEventListener('scroll', () => {
    const isNowScrolled = window.scrollY > 25;
    if (isNowScrolled !== wasNavScrolled) {
      wasNavScrolled = isNowScrolled;
      trackHeaderTopTransition();
    }

    if (state.pipeline === 'mirror') syncDiagnosticLightMirror();

    if (!scrollRafPending) {
      scrollRafPending = true;
      requestAnimationFrame(() => {
        scrollRafPending = false;
        if (state.pipeline === 'webgl') {
          renderWebGlFrame();
        } else {
          renderNavbarMapWithPhotoMask(false);
        }
      });
    }
  }, { passive: true });

  window.addEventListener('hashchange', () => {
    if (state.pipeline === 'webgl') renderWebGlFrame();
    else if (state.pipeline === 'mirror') syncDiagnosticLightMirror();
  });

  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', () => {
      state.vh = window.innerHeight;
      if (state.pipeline === 'webgl') renderWebGlFrame();
    }, { passive: true });
  }

  // --- 8. RECONSTRUCTION COMPLÈTE & RESIZEOBSERVER ---
  function rebuildOpticalMaps() {
    refreshLayoutMetrics();

    if (state.pipeline === 'webgl') {
      setupWebGlPipeline();
      updateWebGlSubButtonUniforms();
      rasterizeWebGlBackdropBand(window.scrollY);
      renderWebGlFrame();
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

  let resizeRaf = null;
  const ro = new ResizeObserver(() => {
    refreshLayoutMetrics();
    const current = navLinksContainer ? (navLinksContainer.querySelector('a.active') || navLinks[0]) : null;
    if (current && activePillEl && !state.isCompact) {
      activePillEl.style.width = `${current.offsetWidth}px`;
      activePillEl.style.transform = `translate3d(${current.offsetLeft - 4}px, 0, 0)`;
      lastPillTarget = current;
    }
    if (resizeRaf) cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(rebuildOpticalMaps);
  });
  ro.observe(navbarEl);

  // --- 9. MODE DIAGNOSTIC EXPLICITE (?lg_debug=1 UNIQUEMENT) ---
  function setupDebugHudIfEnabled() {
    if (!debugEnabled) return;
    const hud = document.createElement('aside');
    hud.className = 'lg-debug-hud';
    hud.setAttribute('aria-label', 'Liquid Glass V31 Diagnostic HUD');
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
          `<strong>LIQUID GLASS V31</strong> &bull; engine: <code>${state.engineLabel}</code> ` +
          `(family: <code>${engineInfo.family}</code>)<br>` +
          `nav: <code>${state.navWidth}x${state.navHeight}</code> &bull; ` +
          `vp: <code>${window.innerWidth}x${window.innerHeight} @${state.dpr.toFixed(1)}x</code> &bull; ` +
          `status: <code>${state.statusText}</code> &bull; <code>${state.fps} FPS</code><br>` +
          `<span class="lg-debug-links">Switch: ` +
          ['auto', 'svg', 'webgl', 'mirror']
            .map(m => `<a href="${base}?v=31&lg_engine=${m}&lg_debug=1&scroll=${curScroll}">${m}</a>`)
            .join(' &middot; ') +
          `</span>`;
      }
      requestAnimationFrame(tickHud);
    }
    requestAnimationFrame(tickHud);
  }

  window.__LG_DIAGNOSTICS__ = () => ({
    version: 31,
    pipeline: state.pipeline,
    engineLabel: state.engineLabel,
    engineFamily: engineInfo.family,
    isTrueBlink: engineInfo.isTrueBlink,
    requestedEngine,
    statusText: state.statusText,
    isCompact: state.isCompact,
    dpr: state.dpr,
    navWidth: state.navWidth,
    navHeight: state.navHeight,
    activeBtnCount: state.activeBtnCount,
    hasWebGlCanvas: !!glCanvas,
    subLensCount: glSubCount,
    bandOriginY: glBandOriginY,
    bandCssSize: [glBandCssW, glBandCssH]
  });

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
      window.scrollTo(0, urlScrollParam);
      if (headerEl) headerEl.classList.toggle('nav-scrolled', urlScrollParam > 25);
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
    boot();
    // Second pass post-ScrollReveal / Typed.js initial paint
    setTimeout(() => scheduleWebGlBackdropRefresh(0), 250);
  });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      boot();
    });
  }
})();
