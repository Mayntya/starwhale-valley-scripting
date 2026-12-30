/**
 * world.ts — 星鲸谷场景总协调层
 *
 * 组合 scene-sky（天空/真实月相/流星/烟花/远山风车）、
 * scene-world（Y-Sort 农场/池塘栈桥/动物家族）、
 * scene-bubbles（多角色精灵/雨伞/提灯/表情气泡/粒子），
 * 并提供统一点击路由 handleCanvasTap 与闪电节拍 flashAt。
 */

import type { CanvasRenderingContext } from "scripting"
import { Brush, HORIZON, hash, screenToWorld, tapToWorld, type Size } from "./canvas-brush"
import {
  commandMoveTo,
  emitSpotTouch,
  hitTestResident,
  notifyThunder,
  notifyWishMeteor,
  petResident,
  residents,
  triggerSpotReaction,
  updateResidents,
  type SpotId,
} from "./residents"
import {
  drawGroundRipples,
  drawHeartParticles,
  drawResident,
  type GroundRipple,
  type HeartParticle,
} from "./scene-bubbles"
import {
  checkFireworkBurst,
  createSkyState,
  drawBirds,
  drawCelestial,
  drawClouds,
  drawMountainsAndVillage,
  drawOvercast,
  drawSky,
  drawStarsAndMeteors,
  hasActiveMeteor,
  spawnWishMeteor,
  triggerDaySkyTap,
} from "./scene-sky"
import {
  SPOTS,
  drawAmbientCritters,
  drawFrost,
  drawGround,
  drawPondAndDock,
  drawSeasonParticles,
  drawTuftsAndFlowers,
  pushWorldSortedItems,
  type SortedItem,
} from "./scene-world"
import { applySeason, holidayOf, type HolidayKind, type Season } from "./season"
import { gradePalette, paletteAt, type WeatherKind } from "./theme"

export { tapToWorld }

export type Frame = {
  hour: number
  t: number
  weather: WeatherKind
  season: Season
  date?: Date
  autoRoam?: boolean
}

export type TapOutcome = "pet" | "sky" | "move"

export const perf = { frames: 0, lastRects: 0, maxRects: 0 }

let lastSize: Size = { width: 390, height: 800 }
let lastNow = -1
const skyState = createSkyState()
let ripples: GroundRipple[] = []
let particles: HeartParticle[] = []
let fireworkHook: (() => void) | null = null

export function onFirework(fn: (() => void) | null) {
  fireworkHook = fn
}

/* ------------------------------------------------------------------ */
/* 闪电节拍（画面与雷声共用）                                           */
/* ------------------------------------------------------------------ */

export const FLASH_SEG = 2.8
const FLASH_CHANCE = 0.73
const FLASH_SKEW = 1.6

export function flashAt(t: number) {
  const n = Math.floor(t / FLASH_SEG)
  const local = t - n * FLASH_SEG
  const lit = hash(n * 3.71) >= FLASH_CHANCE
  const on = local - hash(n * 9.13) * FLASH_SKEW
  return { n, local: on, lit, visible: lit && on >= 0 && on <= 0.36 }
}

/** 雷雨打雷时通知居民做出可爱小反应 */
export function notifyWorldThunder() {
  if (lastNow >= 0) notifyThunder(lastNow)
}

/* ------------------------------------------------------------------ */
/* 天气粒子                                                            */
/* ------------------------------------------------------------------ */

function drawRain(b: Brush, t: number, storm: boolean) {
  const span = Math.max(88, b.xMax - b.xMin)
  const n = storm ? 88 : 58
  const col = storm ? "#a8c6de" : "#bcd4e6"
  for (let i = 0; i < n; i++) {
    const sp = 32 + hash(i * 3.11) * 30
    const x = b.xMin + hash(i * 7.73) * span + Math.sin(t * 0.6 + i) * 0.45
    const y = ((hash(i * 5.37) * 210 + t * sp) % 210) - 24
    b.r(x, y, 0.44, storm ? 4.4 : 3.2, col, storm ? 0.5 : 0.42)
  }
  for (let i = 0; i < 8; i++) {
    const k = (t * 1.6 + i * 0.37) % 1
    if (k < 0.35) {
      b.r(b.xMin + hash(i * 4.7) * span, 120 + hash(i * 6.1) * 44, 1.5, 0.4, col, 0.36 * (1 - k / 0.35))
    }
  }
}

function drawSnow(b: Brush, t: number) {
  const span = Math.max(88, b.xMax - b.xMin)
  for (let i = 0; i < 68; i++) {
    const sp = 5 + hash(i * 2.91) * 9
    const y = ((hash(i * 6.13) * 210 + t * sp) % 210) - 20
    const x = b.xMin + hash(i * 4.31) * span + Math.sin(t * 0.8 + i * 1.3) * 3.2
    const s = 0.72 + hash(i * 8.87) * 0.68
    b.r(x, y, s, s, "#f4f9ff", 0.78)
  }
  b.r(b.xMin - 2, 140, span + 4, 3.4, "#e8f0f6", 0.2)
  b.r(b.xMin - 2, 160, span + 4, 12, "#eef5fa", 0.16)
}

function drawFog(b: Brush, t: number, strength: number) {
  const span = b.xMax - b.xMin + 60
  for (let i = 0; i < 4; i++) {
    const y = 78 + i * 19
    const x = b.xMin - 30 + Math.sin(t * 0.11 + i * 1.7) * 22 + i * 4
    b.r(x, y, span, 7 + i * 2, "#dfe7ea", strength * (0.1 + i * 0.02))
  }
}

function drawLightning(b: Brush, t: number) {
  const f = flashAt(t)
  if (!f.visible) return
  const a = f.local < 0.1 ? 0.56 : f.local < 0.18 ? 0.18 : f.local < 0.28 ? 0.38 : 0.08
  b.cover("#dbe8ff", a)
  if (f.local < 0.22) {
    let x = 18 + hash(f.n * 5.11) * 44
    let y = 18
    for (let i = 0; i < 6; i++) {
      const nx = x + (hash(f.n * 7.33 + i * 2.2) - 0.5) * 10
      const ny = y + 7.2
      b.line(x, y, nx, ny, 0.8, "#ffffff", 0.9)
      x = nx
      y = ny
    }
  }
}

function drawVignette(b: Brush) {
  const g = b.ctx.createRadialGradient(
    b.w / 2,
    b.h * 0.4,
    Math.min(b.w, b.h) * 0.24,
    b.w / 2,
    b.h * 0.5,
    Math.max(b.w, b.h) * 0.74,
  )
  g.addColorStop(0, "rgba(0,0,0,0)")
  g.addColorStop(1, "rgba(0,0,0,0.38)")
  b.ctx.fillStyle = g
  b.ctx.fillRect(0, 0, b.w, b.h)
}

/* ------------------------------------------------------------------ */
/* 互动点自动触发                                                      */
/* ------------------------------------------------------------------ */

function touchSpots(now: number, season: Season, weather: WeatherKind) {
  for (const r of residents) {
    if (r.moving || r.cool > 0 || r.anim === "doze") continue
    let best: SpotId | "" = ""
    let bestD = Infinity
    for (const s of SPOTS) {
      const d = Math.hypot(r.x - s.x, r.y - s.y)
      if (d < s.r && d < bestD) {
        best = s.id
        bestD = d
      }
    }
    if (best !== "" && triggerSpotReaction(r, best, now, r.def.lines.spot[best](season, weather))) {
      emitSpotTouch(best, r)
    }
  }
}

/* ------------------------------------------------------------------ */
/* 统一点击路由：摸头 → 点天空许愿/惊鸟 → 点地面移动                   */
/* ------------------------------------------------------------------ */

function spawnPetParticles(x: number, y: number, now: number, isStreak: boolean) {
  const count = isStreak ? 5 : 3
  for (let i = 0; i < count; i++) {
    const kind = isStreak && i % 2 === 0 ? "star" : "heart"
    particles.push({
      x: x + (Math.random() - 0.5) * 6,
      y: y - 10 - Math.random() * 4,
      vx: (Math.random() - 0.5) * 5.2,
      vy: -6.5 - Math.random() * 4.5,
      t0: now,
      kind,
      color: kind === "heart" ? "#ff7696" : "#ffe070",
    })
  }
  if (particles.length > 18) particles = particles.slice(-18)
}

export function handleCanvasTap(
  pt: { x: number; y: number },
  hour: number,
  _season: Season,
  _weather: WeatherKind,
): TapOutcome {
  const now = Math.max(0, lastNow)
  const raw = screenToWorld(pt, lastSize)

  // 1) 点中居民 → 摸头卖萌
  const hit = hitTestResident(raw.x, raw.y)
  if (hit) {
    const isStreak = petResident(hit, now)
    spawnPetParticles(hit.x, hit.y, now, isStreak)
    return "pet"
  }

  // 2) 点中天空 → 夜晚许愿流星 / 白天吹云惊雀
  if (raw.y < HORIZON - 2) {
    const isNight = hour >= 19 || hour < 6
    if (isNight) {
      spawnWishMeteor(skyState, raw.x, raw.y, now)
      notifyWishMeteor(now)
    } else {
      triggerDaySkyTap(skyState, raw.x, raw.y, now)
    }
    return "sky"
  }

  // 3) 点中地面 → 引导散步 + 点击波纹
  const dest = tapToWorld(pt, lastSize)
  commandMoveTo(dest.x, dest.y, now)
  ripples.push({ x: dest.x, y: dest.y, t0: now })
  if (ripples.length > 5) ripples.shift()
  return "move"
}

/* ------------------------------------------------------------------ */
/* 主渲染入口                                                          */
/* ------------------------------------------------------------------ */

export function drawFrame(ctx: CanvasRenderingContext, size: Size, frame: Frame) {
  perf.frames++
  lastSize = size

  const b = new Brush(ctx, size)
  const date = frame.date ?? new Date()
  const holiday: HolidayKind = holidayOf(date)
  const pal = gradePalette(applySeason(paletteAt(frame.hour), frame.season), frame.weather)
  const t = Math.floor(frame.t * 12) / 12
  const now = frame.t
  const dt = lastNow < 0 ? 0 : Math.min(0.25, Math.max(0, now - lastNow))
  lastNow = now

  const meteorOn = hasActiveMeteor(skyState, t, now, pal, frame.season)
  updateResidents(dt, now, {
    hour: frame.hour,
    season: frame.season,
    weather: frame.weather,
    autoRoam: frame.autoRoam ?? true,
    hasMeteor: meteorOn,
  })
  touchSpots(now, frame.season, frame.weather)

  if (checkFireworkBurst(skyState, t, pal, holiday, frame.weather)) {
    fireworkHook?.()
  }

  // 清理过期特效
  ripples = ripples.filter(rp => now <= rp.t0 + 0.78)
  particles = particles.filter(pt => now <= pt.t0 + 1.4)

  // 天空层
  b.cover(pal.sky[0])
  drawSky(b, pal)
  drawStarsAndMeteors(b, pal, t, now, frame.season, holiday, frame.weather, skyState)
  drawCelestial(b, pal, frame.hour, date, holiday, frame.weather !== "clear" && frame.weather !== "cloudy")
  drawOvercast(b, pal, t, frame.weather)
  drawClouds(b, pal, t, now, frame.weather, frame.hour, skyState)
  drawMountainsAndVillage(b, pal, t, frame.season, frame.weather)

  // 地面层
  drawGround(b, pal, t, frame.season, frame.weather)
  drawPondAndDock(b, pal, t, now, frame.hour, frame.season, holiday, frame.weather)
  drawTuftsAndFlowers(b, pal, t, frame.season)
  drawGroundRipples(b, ripples, pal, now)

  // Y-Sort 排序层：建筑、树木、摆件、小动物、全部居民统一按脚底 Y 排序
  const queue: SortedItem[] = []
  pushWorldSortedItems(queue, b, pal, t, now, frame.season, holiday, frame.weather)
  for (const r of residents) {
    queue.push({ y: r.y, draw: () => drawResident(b, r, pal, t, frame.season, frame.weather) })
  }
  queue.sort((a, c) => a.y - c.y)
  for (const item of queue) item.draw()

  // 前景粒子与氛围层
  drawHeartParticles(b, particles, now)
  drawBirds(b, pal, t, now, skyState)
  drawAmbientCritters(b, pal, t, frame.season, frame.weather)
  if (frame.season === "winter" && frame.weather !== "snow") drawFrost(b, t)
  drawSeasonParticles(b, pal, t, frame.season, frame.weather)

  // 天气遮罩层
  if (frame.weather === "cloudy") b.cover("#8a94a0", 0.05)
  if (frame.weather === "fog") drawFog(b, t, 1)
  if (frame.weather === "rain") {
    b.cover("#2f3c4a", 0.11)
    drawRain(b, t, false)
  }
  if (frame.weather === "storm") {
    b.cover("#20262e", 0.16)
    drawRain(b, t, true)
    drawLightning(b, t)
  }
  if (frame.weather === "snow") {
    b.cover("#dfe9f0", 0.05)
    drawSnow(b, t)
  }

  drawVignette(b)

  perf.lastRects = b.rects
  if (b.rects > perf.maxRects) perf.maxRects = b.rects
}
