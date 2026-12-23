/*
===============================================================
Gabriel Taché — Portfolio Ingénieur Cybersécurité
Interactions UI, Navigation, Filtres, Modale & Accessibilité
(Le moteur optique universel Liquid Glass est chargé depuis liquid-glass.js)
===============================================================
*/

document.addEventListener('DOMContentLoaded', () => {
  // --- 1. GESTION DU MODE SOMBRE (LOCALSTORAGE + PRÉFÉRENCE SYSTÈME + OVERRIDE URL AUDIT) ---
  const initParams = new URLSearchParams(window.location.search);
  const urlTheme = initParams.get('theme');
  const savedTheme = localStorage.getItem('portfolio-theme');
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const toggleSwitches = document.querySelectorAll('.toggle-switch');

  const startDark = urlTheme === 'dark'
    ? true
    : (urlTheme === 'light' ? false : (savedTheme === 'dark' || (!savedTheme && prefersDark)));

  if (startDark) {
    document.body.classList.add('dark');
    updateThemeIcons(true);
  } else {
    document.body.classList.remove('dark');
    updateThemeIcons(false);
  }

  toggleSwitches.forEach(toggle => {
    toggle.addEventListener('click', (e) => {
      e.preventDefault();
      document.documentElement.classList.add('lg-theme-snap');
      document.body.classList.toggle('dark');
      const isDark = document.body.classList.contains('dark');
      localStorage.setItem('portfolio-theme', isDark ? 'dark' : 'light');
      updateThemeIcons(isDark);
      if (typeof window.notifyLiquidGlassThemeChange === 'function') {
        window.notifyLiquidGlassThemeChange(isDark);
      }
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          document.documentElement.classList.remove('lg-theme-snap');
        });
      });
    });
  });

  function updateThemeIcons(isDark) {
    toggleSwitches.forEach(sw => {
      const icon = sw.querySelector('i');
      if (icon) {
        icon.className = isDark ? 'uil uil-sun' : 'uil uil-moon';
      }
    });
  }

  // --- 2. ANIMATION DE TYPING (TYPED.JS) ---
  if (window.Typed) {
    new Typed(".typedText", {
      strings: [
        "Ingénieur Cybersécurité",
        "Architecte Systèmes & Réseaux",
        "Ingénieur DevSecOps & Audit",
        "Sécurité des Systèmes Critiques"
      ],
      loop: true,
      typeSpeed: 68,
      backSpeed: 42,
      backDelay: 2200
    });
  }

  // --- 3. FERMETURE DU MENU MOBILE AU CLIC SUR UN LIEN ---
  const navLinks = document.querySelectorAll('.nav-link:not(.toggle-switch)');
  navLinks.forEach(link => {
    link.addEventListener('click', () => {
      closeMobileMenu();
    });
  });

  // --- 4. FILTRAGE DYNAMIQUE DES PROJETS ---
  const filterBtns = document.querySelectorAll('.filter-btn');
  const projectBoxes = document.querySelectorAll('.project-box');

  filterBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const filterValue = btn.getAttribute('data-filter');

      filterBtns.forEach(b => {
        b.classList.remove('active');
        b.setAttribute('aria-selected', 'false');
      });
      btn.classList.add('active');
      btn.setAttribute('aria-selected', 'true');

      projectBoxes.forEach(box => {
        const category = box.getAttribute('data-category');
        if (filterValue === 'all' || category === filterValue) {
          box.classList.remove('is-hidden');
        } else {
          box.classList.add('is-hidden');
        }
      });

      if (typeof window.__refreshScrollSectionMetrics === 'function') {
        requestAnimationFrame(window.__refreshScrollSectionMetrics);
      }
      if (typeof window.notifyLiquidGlassLayoutChange === 'function') {
        window.notifyLiquidGlassLayoutChange(document.getElementById('projects'), false);
      }
    });
  });
});

// --- OUVERTURE / FERMETURE DU MENU MOBILE AVEC OVERLAY ---
function toggleMobileMenu() {
  const menu = document.getElementById("myNavMenu");
  const overlay = document.getElementById("nav-overlay");
  const toggleBtn = document.getElementById("menu-toggle-btn");
  if (!menu) return;

  const isOpen = menu.classList.toggle("responsive");
  if (overlay) overlay.classList.toggle("is-active", isOpen);
  if (toggleBtn) {
    toggleBtn.setAttribute("aria-expanded", String(isOpen));
    const icon = toggleBtn.querySelector("i");
    if (icon) icon.className = isOpen ? "uil uil-times" : "uil uil-bars";
  }
  document.body.style.overflow = isOpen ? "hidden" : "";
}

function closeMobileMenu() {
  const menu = document.getElementById("myNavMenu");
  const overlay = document.getElementById("nav-overlay");
  const toggleBtn = document.getElementById("menu-toggle-btn");
  if (!menu) return;

  menu.classList.remove("responsive");
  if (overlay) overlay.classList.remove("is-active");
  if (toggleBtn) {
    toggleBtn.setAttribute("aria-expanded", "false");
    const icon = toggleBtn.querySelector("i");
    if (icon) icon.className = "uil uil-bars";
  }
  if (!document.body.classList.contains("modal-open")) {
    document.body.style.overflow = "";
  }
}

// Sécurité supplémentaire : fermer le menu si la fenêtre repasse en mode desktop
window.addEventListener("resize", () => {
  if (window.innerWidth > 1020) {
    closeMobileMenu();
  }
});

// --- ACCORDÉON PFE EXTENSIBLE ---
function togglePFE() {
  const pfeDetails = document.getElementById("pfe-details");
  const pfeBtn = document.getElementById("pfe-toggle-btn");

  if (!pfeDetails || !pfeBtn) return;

  const isOpen = pfeDetails.classList.toggle("is-open");
  pfeBtn.setAttribute("aria-expanded", String(isOpen));

  const btnText = pfeBtn.querySelector("span");
  const btnIcon = pfeBtn.querySelector("i");

  if (isOpen) {
    if (btnText) btnText.textContent = "Masquer les responsabilités détaillées";
    if (btnIcon) btnIcon.className = "uil uil-angle-up";
  } else {
    if (btnText) btnText.textContent = "Afficher mes responsabilités détaillées";
    if (btnIcon) btnIcon.className = "uil uil-angle-down";
  }

  if (typeof window.notifyLiquidGlassLayoutChange === 'function') {
    window.notifyLiquidGlassLayoutChange(pfeDetails, true);
  }
  if (typeof window.__refreshScrollSectionMetrics === 'function') {
    setTimeout(window.__refreshScrollSectionMetrics, 380);
  }
}

// --- COPIE RAPIDE DE L'EMAIL AVEC NOTIFICATION TOAST ---
function copyEmail() {
  const email = "gabriel.tache.gt@gmail.com";
  const toast = document.getElementById("toast-notification");
  const copyIcon = document.getElementById("copy-icon");

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(email).then(showCopyFeedback);
  } else {
    const tempInput = document.createElement("textarea");
    tempInput.value = email;
    document.body.appendChild(tempInput);
    tempInput.select();
    document.execCommand("copy");
    document.body.removeChild(tempInput);
    showCopyFeedback();
  }

  function showCopyFeedback() {
    if (copyIcon) copyIcon.className = "uil uil-check";
    if (toast) toast.classList.add("is-visible");

    setTimeout(() => {
      if (copyIcon) copyIcon.className = "uil uil-copy";
      if (toast) toast.classList.remove("is-visible");
    }, 2600);
  }
}

// --- SCROLL : LIQUID GLASS NAV, PROGRESSION GPU, RETOUR EN HAUT & LIEN ACTIF (ZÉRO LAYOUT THRASH) ---
const navHeaderEl = document.getElementById("header");
const backToTopEl = document.getElementById("back-to-top");
const progressBarEl = document.getElementById("scroll-progress");
const sectionMetricsCache = Array.from(document.querySelectorAll('section[id]')).map(el => {
  const id = el.getAttribute('id');
  return {
    el,
    id,
    top: 0,
    bottom: 0,
    links: Array.from(document.querySelectorAll(`a.nav-link[href*="${id}"]:not(.toggle-switch)`))
  };
});

let cachedScrollSpan = 1;
let lastNavScrolledState = null;
let lastBackToTopState = null;
let lastActiveSectionId = null;
let scrollUiRafPending = false;

function refreshScrollSectionMetrics() {
  cachedScrollSpan = Math.max(1, document.documentElement.scrollHeight - document.documentElement.clientHeight);
  for (let i = 0; i < sectionMetricsCache.length; i++) {
    const item = sectionMetricsCache[i];
    item.top = item.el.offsetTop - 140;
    item.bottom = item.top + item.el.offsetHeight;
  }
}
window.__refreshScrollSectionMetrics = refreshScrollSectionMetrics;

function applyScrollUi() {
  scrollUiRafPending = false;
  const scrollY = window.scrollY;

  const isNavScrolled = scrollY > 25;
  if (navHeaderEl && isNavScrolled !== lastNavScrolledState) {
    lastNavScrolledState = isNavScrolled;
    navHeaderEl.classList.toggle("nav-scrolled", isNavScrolled);
  }

  const isBackVisible = scrollY > 450;
  if (backToTopEl && isBackVisible !== lastBackToTopState) {
    lastBackToTopState = isBackVisible;
    backToTopEl.classList.toggle("is-visible", isBackVisible);
  }

  if (progressBarEl) {
    const progress = Math.max(0, Math.min(1, scrollY / cachedScrollSpan));
    progressBarEl.style.transform = `scaleX(${progress.toFixed(4)})`;
  }

  let matchedId = null;
  for (let i = 0; i < sectionMetricsCache.length; i++) {
    const item = sectionMetricsCache[i];
    if (scrollY > item.top && scrollY <= item.bottom) {
      matchedId = item.id;
      break;
    }
  }

  if (matchedId !== lastActiveSectionId) {
    lastActiveSectionId = matchedId;
    for (let i = 0; i < sectionMetricsCache.length; i++) {
      const item = sectionMetricsCache[i];
      const isMatch = item.id === matchedId;
      for (let j = 0; j < item.links.length; j++) {
        const l = item.links[j];
        if (isMatch) {
          const wasActive = l.classList.contains('active');
          l.classList.add('active-link', 'active');
          if (!wasActive && l.parentElement && l.parentElement.id === 'navLinks' && window.updateNavbarActivePill) {
            window.updateNavbarActivePill(l);
          }
        } else {
          l.classList.remove('active-link', 'active');
        }
      }
    }
  }
}

function handleScroll() {
  if (!scrollUiRafPending) {
    scrollUiRafPending = true;
    requestAnimationFrame(applyScrollUi);
  }
}

refreshScrollSectionMetrics();
window.addEventListener('resize', refreshScrollSectionMetrics, { passive: true });
window.addEventListener('load', () => {
  refreshScrollSectionMetrics();
  applyScrollUi();
});
window.addEventListener('scroll', handleScroll, { passive: true });

// Support de position de scroll via paramètre d'URL (pour audits et tests visuels)
const urlParams = new URLSearchParams(window.location.search);
if (urlParams.has('scroll')) {
  const scrollTarget = parseInt(urlParams.get('scroll'), 10);
  if (!isNaN(scrollTarget)) {
    const applyUrlScroll = () => {
      refreshScrollSectionMetrics();
      window.scrollTo({ top: scrollTarget, left: 0, behavior: 'instant' });
      applyScrollUi();
    };
    applyUrlScroll();
    window.addEventListener('load', applyUrlScroll, { once: true });
  }
}

// --- ANIMATIONS D'APPARITION (SCROLLREVEAL — ZERO DÉCALAGE VERTICAL SUR MOBILE) ---
const prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isMobileOrCoarse = window.innerWidth <= 1020 ||
  (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

if (window.ScrollReveal && !prefersReducedMotion) {
  const sr = ScrollReveal({
    origin: 'bottom',
    distance: isMobileOrCoarse ? '0px' : '16px',
    duration: isMobileOrCoarse ? 360 : 560,
    reset: false,
    viewFactor: isMobileOrCoarse ? 0.04 : 0.12,
    afterReveal() {
      if (typeof window.notifyLiquidGlassReveal === 'function') {
        window.notifyLiquidGlassReveal();
      }
    }
  });

  sr.reveal('.badge-status', { origin: 'top', distance: isMobileOrCoarse ? '0px' : '12px' });
  sr.reveal('.featured-name', { delay: isMobileOrCoarse ? 30 : 60 });
  sr.reveal('.featured-text-info', { delay: isMobileOrCoarse ? 50 : 100 });
  sr.reveal('.featured-text-btn', { delay: isMobileOrCoarse ? 70 : 130 });
  sr.reveal('.social_icons', { delay: isMobileOrCoarse ? 90 : 160 });
  sr.reveal('.featured-image', { delay: isMobileOrCoarse ? 40 : 120, origin: isMobileOrCoarse ? 'bottom' : 'right' });
  sr.reveal('.stat-card', { interval: isMobileOrCoarse ? 35 : 65 });
  sr.reveal('.top-header', {});
  sr.reveal('.info-card', { interval: isMobileOrCoarse ? 40 : 85 });
  sr.reveal('.pfe-card', { delay: isMobileOrCoarse ? 30 : 60 });
  sr.reveal('.skills-card', { interval: isMobileOrCoarse ? 35 : 75 });
  sr.reveal('.project-filters', { delay: isMobileOrCoarse ? 20 : 50 });
  sr.reveal('.project-box', { interval: isMobileOrCoarse ? 35 : 70 });
  sr.reveal('.contact-card', {});
}

// --- MODAL PROJET (CLIC, TACTILE SANS STICKY-FOCUS & ACCESSIBILITÉ CLAVIER) ---
(function() {
  const modal = document.getElementById('project-modal');
  if (!modal) return;

  const titleEl = document.getElementById('pmodal-title');
  const bodyEl = document.getElementById('pmodal-body');
  const closeBtn = modal.querySelector('.pmodal__close');
  let lastFocusedElement = null;
  let openedByKeyboard = false;

  function openModal({ title, bodyNode, viaKeyboard }) {
    openedByKeyboard = !!viaKeyboard;
    lastFocusedElement = document.activeElement;
    titleEl.textContent = title || 'Détails du projet';
    bodyEl.innerHTML = '';
    if (bodyNode) bodyEl.appendChild(bodyNode);

    modal.classList.add('is-open');
    document.body.classList.add('modal-open');
    modal.setAttribute('aria-hidden', 'false');
    if (openedByKeyboard && closeBtn) {
      closeBtn.focus({ preventScroll: true });
    }
  }

  function closeModal() {
    modal.classList.remove('is-open');
    document.body.classList.remove('modal-open');
    modal.setAttribute('aria-hidden', 'true');
    if (openedByKeyboard && lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
      lastFocusedElement.focus({ preventScroll: true });
    } else if (lastFocusedElement && typeof lastFocusedElement.blur === 'function') {
      lastFocusedElement.blur();
    }
    openedByKeyboard = false;
  }

  document.querySelectorAll('.project-box').forEach(box => {
    const triggerProjectModal = (viaKeyboard) => {
      const title = box.dataset.title || box.querySelector('h3')?.textContent || 'Projet';
      const tpl = box.querySelector('template.project-body');
      const bodyNode = tpl ? tpl.content.cloneNode(true) : document.createTextNode('');
      openModal({ title, bodyNode, viaKeyboard });
    };

    box.addEventListener('click', () => triggerProjectModal(false));
    box.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        triggerProjectModal(true);
      }
    });
  });

  closeBtn.addEventListener('click', closeModal);

  modal.addEventListener('click', (e) => {
    const dialog = modal.querySelector('.pmodal__dialog');
    if (dialog && !dialog.contains(e.target)) closeModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (modal.classList.contains('is-open')) closeModal();
      closeMobileMenu();
    }
  });
})();
