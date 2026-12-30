/**
 * scene-sky.ts — v2.0.0 全景天空、银河、真实月相、流星许愿、三层远山与山谷村落
 *
 * 所有横向元素统一按 [b.xMin, b.xMax] 延展，Mac 宽屏与 iPhone 竖屏都能铺满如画卷。
 */

import { HORIZON, hash, skyAt, type Brush } from "./canvas-brush"
import { SEASON_METEOR, type HolidayKind, type Season } from "./season"
import { celestialAt, mix, moonPhaseAt, rgba, type Palette, type WeatherKind } from "./theme"

export type WishMeteor = { x0: number; y0: number; t0: number; dur: number }
export type CloudPuff = { x: number; y: number; t0: number }

export type SkyState = {
  wishMeteors: WishMeteor[]
  cloudPuffs: CloudPuff[]
  startleBirdsAt: number
  lastFireworkN: number
}

export function createSkyState(): SkyState {
  return {
    wishMeteors: [],
    cloudPuffs: [],
    startleBirdsAt: -100,
    lastFireworkN: -1,
  }
}

export function spawnWishMeteor(sky: SkyState, x: number, y: number, now: number) {
  sky.wishMeteors.push({
    x0: Math.max(8, Math.min(76, x)),
    y0: Math.max(8, Math.min(48, y)),
    t0: now,
    dur: 0.78,
  })
  if (sky.wishMeteors.length > 4) sky.wishMeteors.shift()
}

export function triggerDaySkyTap(sky: SkyState, x: number, y: number, now: number) {
  sky.cloudPuffs.push({ x, y: Math.min(58, Math.max(8, y)), t0: now })
  if (sky.cloudPuffs.length > 4) sky.cloudPuffs.shift()
  sky.startleBirdsAt = now
}

export function hasActiveMeteor(sky: SkyState, t: number, now: number, pal: Palette, season: Season): boolean {
  for (const m of sky.wishMeteors) {
    if (now >= m.t0 && now <= m.t0 + m.dur) return true
  }
  if (pal.stars <= 0.5) return false
  const rate = SEASON_METEOR[season]
  const period = 11 / rate
  const k = Math.floor(t / period)
  const local = t - k * period
  return hash(k * 4.7) > 0.68 - rate * 0.22 && local < 0.6
}

export function checkFireworkBurst(sky: SkyState, t: number, pal: Palette, holiday: HolidayKind, kind: WeatherKind): boolean {
  if (holiday !== "newyear" || pal.dark < 0.58 || kind === "rain" || kind === "storm") return false
  const period = 3.6
  const n = Math.floor(t / period)
  const local = t - n * period
  if (local >= 0.05 && local <= 0.45 && n !== sky.lastFireworkN) {
    sky.lastFireworkN = n
    return true
  }
  return false
}

export function drawSky(b: Brush, pal: Palette) {
  const bands = 18
  const step = (HORIZON + 12) / bands
  const w = b.xMax - b.xMin + 4
  for (let i = 0; i < bands; i++) {
    const f = i / (bands - 1)
    b.r(b.xMin - 2, -2 + i * step, w, step + 0.5, skyAt(pal.sky, f))
  }
  // 地平线上方的柔光暖霞/微雾过渡带，让天空与远山融合得更温润
  const hazeCol = mix(pal.sky[pal.sky.length - 1], pal.sunGlow, 0.25)
  b.r(b.xMin - 2, 58, w, 10, hazeCol, 0.14)
  b.r(b.xMin - 2, 66, w, 10, hazeCol, 0.2)
}

export function drawStarsAndMeteors(
  b: Brush,
  pal: Palette,
  t: number,
  now: number,
  season: Season,
  holiday: HolidayKind,
  kind: WeatherKind,
  sky: SkyState,
) {
  if (pal.stars < 0.04) return
  const span = Math.max(80, b.xMax - b.xMin)

  // 晴朗秋/冬深夜的斜向淡雅像素银河带
  if ((season === "autumn" || season === "winter") && pal.stars > 0.62 && kind === "clear") {
    for (let i = 0; i < 16; i++) {
      const k = i / 15
      const x = -12 + k * 106 + Math.sin(i * 2.1) * 4
      const y = 60 - k * 48 + (hash(i * 4.3) - 0.5) * 6
      b.r(x, y, 5.2 + hash(i * 7.1) * 5, 3.0 + hash(i * 3.9) * 3.2, "#cad8ff", pal.stars * 0.058)
    }
  }

  // 全景分布冷暖色温闪烁星
  const starColors = ["#eef4ff", "#fff4d6", "#cfe0ff"]
  const boost = season === "winter" ? 1.15 : season === "summer" ? 0.88 : 1
  const count = Math.min(72, Math.round(44 + (span - 80) * 0.14))
  for (let i = 0; i < count; i++) {
    const x = b.xMin + hash(i * 3.17) * span
    const y = 2 + hash(i * 7.71) * 58
    const fade = 1 - y / 72
    const tw = 0.45 + 0.55 * Math.abs(Math.sin(t * 1.65 + i * 1.31))
    const big = hash(i * 5.37) > 0.85
    const a = Math.min(1, pal.stars * tw * fade * boost)
    b.r(x, y, big ? 0.95 : 0.58, big ? 0.95 : 0.58, starColors[i % starColors.length], a)
  }

  // 自动流星
  const rate = SEASON_METEOR[season]
  const period = 11 / rate
  const k = Math.floor(t / period)
  const local = t - k * period
  if (pal.stars > 0.5 && hash(k * 4.7) > 0.68 - rate * 0.22 && local < 0.6) {
    const x0 = 14 + hash(k * 2.1) * 48
    const y0 = 6 + hash(k * 3.9) * 24
    const p = local / 0.6
    for (let i = 0; i < 6; i++) {
      const kk = i / 6
      b.r(x0 - p * 8 - kk * 9, y0 + p * 4.6 + kk * 5, 1.1, 0.8, "#fffdf2", (1 - kk) * (1 - p) * 0.92)
    }
  }

  // 许愿流星
  sky.wishMeteors = sky.wishMeteors.filter(m => now <= m.t0 + m.dur + 0.05)
  for (const m of sky.wishMeteors) {
    const p = Math.max(0, Math.min(1, (now - m.t0) / m.dur))
    const hx = m.x0 - p * 18
    const hy = m.y0 + p * 10.2
    b.r(hx - 0.8, hy - 0.8, 1.6, 1.6, "#fff8cf", (1 - p * 0.4) * 0.95)
    for (let i = 1; i <= 7; i++) {
      const kk = i / 7
      b.r(hx + kk * 10, hy - kk * 5.6, 1.15, 0.8, "#eef6ff", (1 - kk) * (1 - p) * 0.9)
    }
  }

  // 跨年温柔像素小烟花
  if (holiday === "newyear" && pal.dark >= 0.58 && kind !== "rain" && kind !== "storm") {
    const fPeriod = 3.6
    const fn = Math.floor(t / fPeriod)
    const fl = t - fn * fPeriod
    if (fl < 1.55) {
      const cx = 14 + hash(fn * 5.13) * 52
      const cy = 18 + hash(fn * 8.27) * 22
      const prog = fl / 1.55
      const colors = ["#ffe49a", "#ffb2cc", "#b6e6ff", "#d4b8ff"]
      const mainCol = colors[fn % colors.length]
      const rad = 2.0 + Math.sin(Math.min(1, prog * 1.15) * (Math.PI / 2)) * 9.0
      const alpha = (1 - prog) * 0.92
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2 + hash(fn) * 0.4
        const px = cx + Math.cos(ang) * rad
        const py = cy + Math.sin(ang) * rad * 0.84 + prog * prog * 2.6
        b.r(px - 0.5, py - 0.5, 1.0, 1.0, mainCol, alpha)
        if (i % 2 === 0 && prog < 0.75) {
          b.r(cx + Math.cos(ang) * rad * 0.56, cy + Math.sin(ang) * rad * 0.48, 0.65, 0.65, "#fffef0", alpha * 0.7)
        }
      }
    }
  }
}

/** 适配新地平线（y=76）的天体轨迹 + 真实月相 */
export function drawCelestial(
  b: Brush,
  pal: Palette,
  hour: number,
  date: Date,
  holiday: HolidayKind,
  hidden: boolean,
) {
  const raw = celestialAt(hour)
  // 将旧 y∈[20..96] 柔和映射到新天空 y∈[14..68]
  const cy = 14 + ((raw.y - 20) / 76) * 54
  const isMidAutumn = holiday === "midautumn" && !raw.isSun
  const r = isMidAutumn ? raw.radius + 1.1 : raw.radius
  const glowColor = isMidAutumn ? "#ffd884" : pal.sunGlow
  const bodyColor = isMidAutumn ? "#fff0be" : pal.sun

  if (hidden) {
    b.oval(raw.x, cy, r + 3, r + 2.6, glowColor, 0.06, 5)
    return
  }

  b.glow(raw.x, cy, r + 7.2, r + 6.2, glowColor, isMidAutumn ? 0.34 : 0.28)

  if (raw.isSun) {
    b.oval(raw.x, cy, r, r, bodyColor, 1, 8)
    b.oval(raw.x, cy, r * 0.55, r * 0.55, "#ffffff", 0.3, 4)
    return
  }

  const mp = isMidAutumn ? { phase: 0.5, illum: 1 } : moonPhaseAt(date)
  const cosP = Math.cos(mp.phase * Math.PI * 2)
  const waxing = mp.phase < 0.5
  const darkBase = mix(pal.sky[1], "#0a1020", 0.42)
  b.oval(raw.x, cy, r, r, darkBase, 0.55, 8)

  const rows = 8
  const rh = (r * 2) / rows
  for (let i = 0; i < rows; i++) {
    const dy = ((i + 0.5) / rows) * 2 - 1
    const edge = r * Math.sqrt(Math.max(0, 1 - dy * dy))
    if (edge <= 0.1) continue
    const term = edge * cosP
    const xL = waxing ? term : -edge
    const xR = waxing ? edge : -term
    if (xR > xL + 0.08) {
      b.r(raw.x + xL, cy - r + i * rh, xR - xL, rh + 0.08, bodyColor, 0.98)
    }
  }
  if (mp.illum > 0.45) {
    b.r(raw.x - 1.1, cy - 1.1, 1.2, 0.9, rgba("#9aa6c2", 0.38))
    b.r(raw.x + 0.6, cy + 0.6, 1.4, 1.0, rgba("#9aa6c2", 0.32))
  }
}

export function drawOvercast(b: Brush, pal: Palette, t: number, kind: WeatherKind) {
  if (kind === "clear" || kind === "cloudy") return
  const heavy = kind === "storm" ? 1 : kind === "rain" ? 0.72 : kind === "snow" ? 0.36 : 0.42
  const toward = kind === "snow" ? "#8d9aa8" : kind === "fog" ? "#a5adb1" : "#39424f"
  const base = mix(pal.cloudShade, toward, 0.4 + heavy * 0.28)
  const edge = 9 + heavy * 12
  const step = b.xMax - b.xMin > 140 ? 6 : 3
  for (let x = b.xMin - 2; x < b.xMax + 2; x += step) {
    const lift = Math.sin(x * 0.19 + t * 0.42) * 1.1 + Math.sin(x * 0.061 - t * 0.19) * 1.5
    const h = edge + lift + 3
    b.r(x, -2, step + 0.2, h, base, 0.95)
    b.r(x, h - 4, step + 0.2, 1.8, mix(base, "#000000", 0.25), 0.3)
  }
}

function drawCloud(b: Brush, x: number, y: number, k: number, pal: Palette, alpha: number, rimColor: string | null) {
  b.r(x, y, 11 * k, 2.2 * k, pal.cloud, alpha)
  b.r(x + 2.0 * k, y - 1.9 * k, 5.2 * k, 2.2 * k, pal.cloud, alpha)
  b.r(x + 6.2 * k, y - 1.1 * k, 3.2 * k, 1.4 * k, pal.cloud, alpha)
  b.r(x + 4.1 * k, y - 3.0 * k, 1.9 * k, 1.2 * k, pal.cloud, alpha)
  b.r(x + 1.0 * k, y + 1.7 * k, 9.2 * k, 1.0 * k, rimColor ?? pal.cloudShade, alpha * 0.85)
}

export function drawClouds(b: Brush, pal: Palette, t: number, now: number, kind: WeatherKind, hour: number, sky: SkyState) {
  const span = Math.max(100, b.xMax - b.xMin + 28)
  const count = kind === "clear" ? Math.min(7, Math.round(span / 36)) : Math.min(10, Math.round(span / 24))
  const raw = celestialAt(hour)
  const cy = 14 + ((raw.y - 20) / 76) * 54
  const isGolden = (hour >= 5.5 && hour <= 7.8) || (hour >= 17.2 && hour <= 19.8)
  const tint =
    kind === "rain" || kind === "storm"
      ? "#6b7683"
      : kind === "snow"
        ? "#cfd9e2"
        : kind === "fog"
          ? "#c2cacd"
          : null
  const cp = tint
    ? { ...pal, cloud: mix(pal.cloud, tint, 0.62), cloudShade: mix(pal.cloudShade, tint, 0.5) }
    : pal
  const rim = isGolden && (kind === "clear" || kind === "cloudy") ? mix(pal.cloudShade, "#ffba7a", 0.45) : null

  // 高空轻薄羽状云丝，晴朗白天不再单调
  if (kind === "clear" || kind === "cloudy") {
    const wispCol = mix(pal.cloud, pal.sky[3], 0.35)
    for (let i = 0; i < 3; i++) {
      const wy = 16 + i * 11
      const wx = b.xMin - 22 + ((hash(i * 5.1) * span + t * (0.28 + i * 0.08)) % span)
      b.r(wx, wy, 18 + i * 4, 0.85, wispCol, 0.26)
      b.r(wx + 4, wy - 0.8, 10 + i * 2, 0.75, wispCol, 0.18)
    }
  }

  for (let i = 0; i < count; i++) {
    const sp = 0.45 + hash(i * 2.21) * 1.1
    const k = 0.68 + hash(i * 4.43) * 0.78
    const y = 8 + hash(i * 9.13) * 34
    const x = b.xMin - 18 + ((hash(i * 6.77) * span + t * sp) % span)
    if (Math.hypot(x + 5.5 * k - raw.x, y + 1 - cy) < 13) continue
    drawCloud(b, x, y, k, cp, kind === "clear" ? 0.9 : 0.95, rim)
  }

  sky.cloudPuffs = sky.cloudPuffs.filter(p => now <= p.t0 + 1.4)
  for (const p of sky.cloudPuffs) {
    const prog = Math.max(0, (now - p.t0) / 1.4)
    const a = (1 - prog) * 0.65
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + prog * 1.2
      b.r(p.x + Math.cos(ang) * prog * 6 - 0.8, p.y + Math.sin(ang) * prog * 2.6 - 0.5, 1.8, 1.1, cp.cloud, a)
    }
  }
}

/** 三层全景远山（雪峰 → 青黛山脉 → 起伏绿丘），自适应步长保证宽屏流畅 */
function drawRidge(
  b: Brush,
  baseY: number,
  height: number,
  seed: number,
  color: string,
  snowCap: boolean,
  snowCol: string,
) {
  const step = b.xMax - b.xMin > 140 ? 5 : 3
  for (let x = b.xMin - 2; x < b.xMax + 2; x += step) {
    const n =
      Math.sin((x + seed) * 0.088) * 0.52 +
      Math.sin((x + seed * 2.7) * 0.045) * 0.32 +
      Math.sin((x + seed * 5.3) * 0.21) * 0.16
    const peak = n * 0.5 + 0.5
    const hh = height * (0.36 + 0.64 * peak)
    b.r(x, baseY - hh, step + 0.22, hh + 14, color)
    if (snowCap && peak > 0.68) {
      const capH = Math.min(4.8, (peak - 0.62) * height * 0.42)
      b.r(x, baseY - hh, step + 0.22, capH, snowCol, 0.72)
    }
  }
}

function drawWindmill(b: Brush, pal: Palette, t: number) {
  const x = 14.5
  const baseY = 79.5
  const wall = mix(pal.wall, pal.nearRidge, 0.35)
  const roof = mix(pal.roofShade, pal.nearRidge, 0.3)
  const blade = mix(pal.cloud, pal.wall, 0.22)

  b.r(x - 1.8, baseY - 7.8, 3.6, 7.8, wall)
  b.r(x - 2.1, baseY - 9.4, 4.2, 1.7, roof)
  b.r(x - 0.7, baseY - 10.2, 1.4, 0.9, roof)
  const hubY = baseY - 7.4
  const ang = t * 0.52
  for (let i = 0; i < 4; i++) {
    const a = ang + (i * Math.PI) / 2
    for (let s = 1; s <= 4; s++) {
      const r = s * 1.3
      b.r(x + Math.cos(a) * r - 0.48, hubY + Math.sin(a) * r - 0.48, s >= 2 ? 1.0 : 0.7, s >= 2 ? 1.0 : 0.7, blade, 0.9)
    }
  }
  b.r(x - 0.55, hubY - 0.55, 1.1, 1.1, roof)
  if (pal.dark > 0.35) {
    b.r(x - 0.45, baseY - 4.4, 0.9, 1.0, pal.window, Math.min(0.88, pal.dark))
  }
}

function drawDistantCottages(b: Brush, pal: Palette) {
  const spots: [number, number][] = [
    [39, 82.6],
    [45.5, 83.4],
    [52, 82.2],
  ]
  const wall = mix(pal.wallShade, pal.nearRidge, 0.44)
  const roof = mix(pal.roofShade, pal.nearRidge, 0.38)
  const lit = Math.max(0, Math.min(1, (pal.dark - 0.2) * 1.55))
  for (const [x, y] of spots) {
    b.r(x - 2.0, y - 2.3, 4.0, 2.4, wall)
    b.r(x - 2.5, y - 3.6, 5.0, 1.4, roof)
    b.r(x - 1.4, y - 4.4, 2.8, 0.9, roof)
    if (lit > 0.05) {
      b.r(x - 0.5, y - 1.5, 1.0, 1.0, pal.window, lit * 0.92)
      b.r(x - 1.4, y - 2.2, 2.8, 2.2, pal.window, lit * 0.16)
    }
  }
}

function drawDistantStream(b: Brush, pal: Palette, t: number) {
  const col = mix(pal.water, pal.sky[3], 0.38)
  const hi = pal.waterHi
  for (let i = 0; i < 6; i++) {
    const k = i / 5
    const y = 74 + k * 14
    const x = 67 + Math.sin(k * 3.8 + 0.6) * 3.2
    b.r(x, y, 1.4 + k * 1.1, 2.6, col, 0.72)
    if ((i + Math.floor(t * 2)) % 3 === 0) b.r(x + 0.3, y + 0.5, 0.8, 0.55, hi, 0.6)
  }
}

function pine(b: Brush, x: number, baseY: number, h: number, color: string, snow: boolean) {
  const rows = 4
  for (let i = 0; i < rows; i++) {
    const k = (i + 1) / rows
    const half = h * 0.36 * k
    const ry = baseY - h + i * (h / rows)
    b.r(x - half, ry, Math.max(1.0, half * 2), h / rows + 0.2, color)
    if (snow && i <= 1) b.r(x - half * 0.85, ry, Math.max(0.8, half * 1.7), 0.75, "#eaf3fa", 0.75)
  }
}

export function drawMountainsAndVillage(b: Brush, pal: Palette, t: number, season: Season, kind: WeatherKind) {
  const snowCol = mix("#f2f7fc", pal.sky[4], 0.22)
  // 第 1 层：远方雪峰
  const farPeakCol = mix(pal.farRidge, pal.sky[2], 0.26)
  drawRidge(b, 77, 29, 7, farPeakCol, season === "winter" || kind === "snow" || season === "autumn", snowCol)
  // 第 2 层：中层青黛山脉
  drawRidge(b, 82, 20, 29, pal.farRidge, season === "winter" || kind === "snow", snowCol)
  drawWindmill(b, pal, t)
  drawDistantStream(b, pal, t)

  // 山腰缓缓漂动的低透明薄雾丝带，瞬间拉开远近空气层次
  const mistCol = mix(pal.sky[pal.sky.length - 1], pal.cloud, 0.45)
  const fullW = b.xMax - b.xMin + 8
  for (let i = 0; i < 3; i++) {
    const mx = b.xMin - 10 + Math.sin(t * (0.08 + i * 0.03) + i * 2.1) * 14
    const my = 75 + i * 2.6
    b.r(mx, my, fullW * (0.68 + (i % 2) * 0.22), 1.6, mistCol, 0.16 - i * 0.02)
  }

  // 第 3 层：近景绿丘
  drawRidge(b, 87, 11, 53, pal.nearRidge, false, snowCol)
  drawDistantCottages(b, pal)

  // 连绵全幅松林
  const treeCol = mix(pal.treeDark, pal.nearRidge, 0.38)
  const snowy = season === "winter" || kind === "snow"
  const step = b.xMax - b.xMin > 140 ? 11 : 7.8
  for (let x = b.xMin - 4; x < b.xMax + 4; x += step) {
    const idx = Math.round(x * 0.5)
    pine(b, x + hash(idx * 3.71) * 2.5, 89.2, 6 + hash(idx * 8.31) * 6.5, treeCol, snowy)
  }
}

export function drawBirds(b: Brush, pal: Palette, t: number, now: number, sky: SkyState) {
  if (pal.dark > 0.52) return
  const c = mix("#ffffff", pal.treeDark, 0.45)
  const span = Math.max(120, b.xMax - b.xMin + 40)
  for (let i = 0; i < 3; i++) {
    const x = b.xMin - 20 + ((t * (2.5 + i * 0.65) + i * 46) % span)
    const y = 30 + i * 8 + Math.sin(t * 0.5 + i * 1.7) * 3.0
    const flap = Math.sin(t * 5.2 + i * 2.1) > 0 ? 0.7 : -0.7
    b.r(x, y, 1.5, 0.5, c, 0.84)
    b.r(x + 1.4, y - flap, 1.3, 0.5, c, 0.84)
  }

  const since = now - sky.startleBirdsAt
  if (since >= 0 && since < 2.2) {
    for (let i = 0; i < 2; i++) {
      const p = since / 2.2
      const x = 36 + i * 6 + p * 34 * (i === 0 ? 1 : -1)
      const y = 44 - p * 18 - i * 3 + Math.sin(since * 8 + i) * 1.4
      const flap = Math.sin(since * 11 + i) > 0 ? 0.75 : -0.75
      b.r(x, y, 1.4, 0.5, c, (1 - p) * 0.9)
      b.r(x + 1.3, y - flap, 1.2, 0.5, c, (1 - p) * 0.9)
    }
  }
}
