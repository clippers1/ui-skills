---
name: webgl-liquid-glass
description: >-
  Implement high-craft WebGL Liquid Glass (Apple-style frosted glassmorphism with
  curved optical bezel refraction, physical-pixel Fresnel rim highlights, cursor
  liquid glow, and click ripples) for web apps. Use when the user asks for
  liquid glass, frosted glass, 毛玻璃, 液态玻璃, 玻璃拟态, or translucent card UI
  matching modern Apple / macOS glass aesthetics with a graceful CSS fallback.
---

# WebGL Liquid Glass

Build crisp, genuinely translucent Liquid Glass panels rendered via a full-viewport WebGL `<canvas id="glass-canvas">` behind the DOM, automatically falling back to CSS `backdrop-filter` when WebGL is unavailable.

## Bundled Templates

- Engine: [glass.js](./resources/glass.js) — zero-dependency ES module (`initLiquidGlass`)
- Base CSS contract: [glass-base.css](./resources/glass-base.css) — `.has-webgl` transparency, `.no-webgl` fallback, `[data-glass-hot]` hover lift, and low-opacity inner sub-tile tokens

## Why This Looks Real (Design Rules)

Never skip these optical rules when adapting the shader or CSS:

1. **Backdrop contrast is mandatory**: Glass refraction is invisible over flat white/solid backgrounds. Pair with a rich atmospheric illustration/photo or layered high-contrast mesh wallpaper. Pre-blend a 1/6 downsampled soft bloom (`0.48` alpha) on the backdrop canvas to prevent jagged edges.
2. **Invert the blur ratio (soft sheet, clear glass)**: Lightly defocus the background page sheet (`4.5px`), while keeping glass panels clearer (`2.8px`) with low tint opacity (`sheetTint` `0.24`, `panelTint` `0.29` in light mode) so underlying hues and shapes remain legible through the glass.
3. **Radial center-pull refraction along the bevel**: In the ~26px border zone, warp UVs radially toward each panel center (`cCss + (cssPos - cCss) * (1.0 - warp * prof)` with `warp ~ 0.28`). Avoid mixing unblurred raw pixels or heavy RGB splitting back into the frosted surface, which makes edges look noisy.
4. **Physical-pixel AA & rim (never scale by `dpr`)**: Compute panel anti-aliasing (`0.75`) and Fresnel rim (`smoothstep(-2.5, -0.6, sd) * smoothstep(0.75, -0.2, sd)`) in raw physical pixels so Retina displays render a hairline ~1px crystal bevel rather than a blurry white border.
5. **Keep `topBias` strictly `[0, 1]`**: Use `0.5 + 0.5 * clamp(p.y / halfSize.y, -1.0, 1.0)`. Any negative bottom term darkens the lower border into an ugly grey scratch.
6. **Use circular rotated 9-tap sampling**: Never use an axis-aligned 3×3 box tap, which leaves faint grid echoes over sharp foliage or lines.
7. **Keep nested children ultra-light**: Inside `[data-glass]` panels, sub-cards/inputs should use low-alpha CSS tints (`0.12–0.24` light, `0.04–0.12` dark) with hairline borders and no competing `backdrop-filter`, or they will wash out the WebGL transparency.
8. **Respect panel cap**: `MAX_PANELS` defaults to `12` (apply `data-glass` to top-level floating cards/pills, not dozens of tiny chips). Bump `MAX_PANELS` in `glass.js` if a layout needs more.

## Integration Steps

1. **Add assets**:
   - Copy [resources/glass.js](./resources/glass.js) into your static/public JS directory (e.g. `public/glass.js`).
   - Merge [resources/glass-base.css](./resources/glass-base.css) into your stylesheet.
   - Ensure a local wallpaper asset (e.g. `/wallpaper.jpg`) or custom canvas source is available.

2. **Wire the DOM**:
   - Add `<canvas id="glass-canvas" aria-hidden="true"></canvas>` as the first element inside `<body>`.
   - Add `data-glass` to each floating glass container (and `data-glass-hot` for interactive hover/press glow + lift).
   - Optional per-element tuning attributes: `data-glass-strength="0.85"` (useful on small header pills so refraction stays proportional).

3. **Initialize in JS**:

```js
import { initLiquidGlass } from '/glass.js';

const glass = initLiquidGlass({
  wallpaperUrl: '/wallpaper.jpg',
  getTheme: () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'),
});

// Call after layout shifts (expanding panels, tab switches, route changes):
glass.refresh();

// Call when switching light/dark theme:
glass.setTheme('dark');

// Call on SPA unmount if applicable:
// glass.destroy();
```

## Tuning Cheat Sheet (`THEME_PRESETS` & Shader)

| Visual adjustment | Where to tune | Direction |
| --- | --- | --- |
| More transparent / vivid background | `THEME_PRESETS.*.panelTint[3]`, `sheetTint[3]` | Decrease alpha (`0.29` → `0.22`) |
| Better text contrast over dark areas | `panelTint[3]` / `satBoost` | Slightly raise `panelTint[3]` (`0.29` → `0.34`) |
| Stronger curved edge lens pull | `syncPanels()` `0.28 * item.strength` or `data-glass-strength` | Increase (`0.28` → `0.34`) or lower on pills (`0.75`) |
| Softer / more frosted glass interior | Shader `sampleWall(warped + ..., 2.8)` | Raise `2.8` → `4.5` (and widen `edgeZone` if desired) |
| Brighter top specular border | `THEME_PRESETS.*.rim` | Adjust `0.44` (light) / `0.24` (dark) |

## Verification

1. Open the page in a browser with WebGL enabled (or headless Chrome with `--enable-webgl --ignore-gpu-blocklist`) and confirm:
   - `<html>` gets class `has-webgl` (not `no-webgl`).
   - `#glass-canvas` renders at `window.innerWidth * min(dpr, 2)` with zero WebGL shader compile/link errors in console.
   - Both light and dark themes show smooth curved edge refraction, clean bottom borders without dark lines, and legible foreground text.
2. Verify fallback by testing `.no-webgl` (or forcing `getContext('webgl')` null) to confirm CSS `backdrop-filter` keeps cards readable.
