import { DEFAULT_THEME_PRESETS, initLiquidGlass } from './glass.js';

const THEME_KEY = 'ui-skills-glass-theme';
const presets = structuredClone(DEFAULT_THEME_PRESETS);

const el = {
  toggle: document.getElementById('theme-toggle'),
  themeLabel: document.getElementById('theme-label'),
  renderMode: document.getElementById('render-mode'),
  tintRange: document.getElementById('tint-range'),
  tintVal: document.getElementById('tint-val'),
  warpRange: document.getElementById('warp-range'),
  warpVal: document.getElementById('warp-val'),
};

const currentTheme = () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

function syncUi() {
  const theme = currentTheme();
  const isDark = theme === 'dark';
  el.themeLabel.textContent = isDark ? '浅色玻璃' : '深色玻璃';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', isDark ? '#070b14' : '#dfe7f0');

  const tintAlpha = presets[theme].panelTint[3];
  el.tintRange.value = String(tintAlpha);
  el.tintVal.textContent = tintAlpha.toFixed(2);
}

const glass = initLiquidGlass({
  wallpaperUrl: './wallpaper.jpg',
  getTheme: currentTheme,
  presets,
  observeSelector: '.wrap',
});

el.renderMode.textContent = document.documentElement.classList.contains('has-webgl')
  ? 'WebGL 实时着色'
  : 'CSS backdrop-filter 降级';

syncUi();

el.toggle.addEventListener('click', () => {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {}
  syncUi();
  glass.setTheme(next);
});

el.tintRange.addEventListener('input', () => {
  const alpha = Number(el.tintRange.value);
  const theme = currentTheme();
  presets[theme].panelTint[3] = alpha;
  el.tintVal.textContent = alpha.toFixed(2);
  glass.setTheme(theme);
});

el.warpRange.addEventListener('input', () => {
  const k = Number(el.warpRange.value);
  el.warpVal.textContent = `${k.toFixed(2)}×`;
  for (const node of document.querySelectorAll('[data-glass]')) {
    const base = node.classList.contains('pill-btn') || node.classList.contains('brand-pill') ? 0.85 : 1;
    node.dataset.glassStrength = (base * k).toFixed(2);
  }
  glass.refresh();
});
