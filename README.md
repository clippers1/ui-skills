# ui-skills

可复用的前端 UI / 视觉效果 Agent Skills 集合。

## 包含技能

### `webgl-liquid-glass`

基于全屏 WebGL `<canvas>` 的 Apple 风格液态毛玻璃（Liquid Glass）效果实现：

- **背景柔焦 + 面板清澈对比**：对壁纸底图混入 1/6 降采样柔焦层并施加轻度散焦，玻璃面板内部保留更清澈的 2.8px 光学采样与低白度叠加，透出自然景深与色彩。
- **圆角边缘径向折射**：卡片边缘 ~26px 区域沿中心做径向光学回拉（`0.28`），在圆角与两侧形成流畅的曲面折射包裹感。
- **物理像素级锐利高光**：抗锯齿（`0.75px`）与顶部主导 Fresnel 边缘高光（`topBias ∈ [0, 1]`）均按物理像素计算，在 Retina 屏下呈现发丝级切面边框。
- **微交互与省电**：支持 `[data-glass-hot]` 悬停抬升提亮、鼠标液态光晕、点击扩散水波纹；动画结束后自动停帧零功耗。
- **优雅降级**：不支持 WebGL 或上下文丢失时自动切换 `.no-webgl`，回退到原生 CSS `backdrop-filter`。

## 安装使用

### 方式一：安装到全局 Skills 目录（推荐，所有项目可用）

```bash
git clone git@github.com:clippers1/ui-skills.git /tmp/ui-skills
mkdir -p ~/.gemini/config/skills
cp -R /tmp/ui-skills/skills/webgl-liquid-glass ~/.gemini/config/skills/
```

### 方式二：安装到当前项目（跟随仓库共享）

```bash
mkdir -p .agents/skills
cp -R /tmp/ui-skills/skills/webgl-liquid-glass .agents/skills/
```

### 方式三：作为 Antigravity 插件或通过 `skills.json` 引入

克隆后在项目 `.agents/skills.json`（或全局 `~/.gemini/config/skills.json`）中配置 `entries` 指向 `<clone-path>/skills` 即可自动发现。
