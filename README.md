# ui-skills

跨 Agent 通用的前端 UI / 视觉效果 Skills 集合，遵循开放 Agent Skills 规范（`skills/<name>/SKILL.md`）。

## 效果预览

在线交互演示（开启 GitHub Pages 后可用）：[https://clippers1.github.io/ui-skills/](https://clippers1.github.io/ui-skills/)

> 如尚未开启 GitHub Pages，可在仓库 **Settings → Pages → Build and deployment** 中选择 **Deploy from a branch**，分支选 **`main`**、目录选 **`/docs`** 保存，约 1 分钟后即可访问。

### 浅色液态玻璃（Light Glass）

![WebGL Liquid Glass Light Preview](./assets/preview-light.jpg)

### 深色烟熏玻璃（Dark Glass）

![WebGL Liquid Glass Dark Preview](./assets/preview-dark.jpg)

---

## 包含技能

### `webgl-liquid-glass`

基于全屏 WebGL `<canvas>` 的 Apple 风格液态毛玻璃（Liquid Glass）效果实现，零第三方依赖，可无缝接入原生 HTML、Astro、React、Vue、Next.js 等任意 Web 项目：

- **背景柔焦 + 面板清澈对比**：对壁纸底图混入 1/6 降采样柔焦层并施加轻度散焦，玻璃面板内部保留更清澈的 2.8px 光学采样与低白度叠加，透出自然景深与色彩。
- **圆角边缘径向折射**：卡片边缘 ~26px 区域沿中心做径向光学回拉（`0.28`），在圆角与两侧形成流畅的曲面折射包裹感。
- **物理像素级锐利高光**：抗锯齿（`0.75px`）与顶部主导 Fresnel 边缘高光（`topBias ∈ [0, 1]`）均按物理像素计算，在 Retina 屏下呈现发丝级切面边框。
- **按需渲染与微交互**：支持 `[data-glass-hot]` 悬停抬升提亮、鼠标液态光晕、点击扩散水波纹；动效结束后自动停帧休眠（静止期 0% CPU/GPU 占用）。
- **优雅降级**：不支持 WebGL 或上下文丢失时自动切换 `.no-webgl`，回退到原生 CSS `backdrop-filter`。

---

## 安装方式（支持多 Agent）

### 方式一：使用 `npx skills` CLI 一键安装（推荐）

```bash
# 安装到当前项目
npx skills add clippers1/ui-skills

# 或全局安装（所有项目可用）
npx skills add clippers1/ui-skills --global
```

### 方式二：手动克隆并复制到对应 Agent 的 Skills 目录

```bash
git clone git@github.com:clippers1/ui-skills.git /tmp/ui-skills
```

按你使用的 Agent 复制 `skills/webgl-liquid-glass` 到对应路径：

| Agent | 项目级目录 | 全局目录 |
| --- | --- | --- |
| **Claude Code** | `.claude/skills/webgl-liquid-glass/` | `~/.claude/skills/webgl-liquid-glass/` |
| **Codex (OpenAI)** | `.agents/skills/webgl-liquid-glass/` | `~/.codex/skills/webgl-liquid-glass/`（或 `~/.agents/skills/`） |
| **Cursor** | `.agents/skills/webgl-liquid-glass/`（或 `.cursor/skills/`） | `~/.agents/skills/webgl-liquid-glass/`（或 `~/.cursor/skills/`） |
| **Antigravity (`agy`)** | `.agents/skills/webgl-liquid-glass/` | `~/.gemini/config/skills/webgl-liquid-glass/` |

> Antigravity 用户也可直接在 `.agents/skills.json`（或全局 `~/.gemini/config/skills.json`）中配置 `entries` 指向克隆目录的 `skills` 子目录，或配合根目录的 `plugin.json` 作为插件使用。
