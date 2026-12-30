/**
 * scene-bubbles.ts — 居民角色本体（满尺寸恒定）、抛物线弹跳物理、撑伞/提灯/哈气与表情气泡
 *
 * v2.0.0 修复：
 *  - 彻底弃用缩水的 row 4 精灵帧，互动弹跳（anim === "jump"）使用满尺寸 row 3
 *    叠加平滑抛物线垂直位移 hopOffset，脚底阴影随离地高度轻柔缩小；
 *  - 显式设置 ctx.imageSmoothingEnabled = false，确保硬边像素永不发糊。
 */

import { Script } from "scripting"
import { acc, type Brush } from "./canvas-brush"
import type { BubbleKind, ResidentState } from "./residents"
import type { Season } from "./season"
import { mix, type Palette, type WeatherKind } from "./theme"

export type GroundRipple = { x: number; y: number; t0: number }

export type HeartParticle = {
  x: number
  y: number
  vx: number
  vy: number
  t0: number
  kind: "heart" | "star"
  color: string
}

let spriteDir: string | null = null
function spritePath(name: string): string {
  if (spriteDir === null) {
    try {
      spriteDir = Script.directory
    } catch {
      spriteDir = "."
    }
  }
  return spriteDir + "/" + name
}

function drawSpriteFrame(
  b: Brush,
  file: string,
  fw: number,
  fh: number,
  col: number,
  row: number,
  sx: number,
  sy: number,
  k: number,
  alpha: number,
) {
  const ctx = b.ctx
  if ("imageSmoothingEnabled" in ctx) {
    ctx.imageSmoothingEnabled = false
  }
  const prev = ctx.globalAlpha
  if (alpha < 1) ctx.globalAlpha = prev * alpha
  ctx.drawImage(
    { filePath: spritePath(file) },
    col * fw,
    row * fh,
    fw,
    fh,
    sx,
    sy,
    fw * k,
    fh * k,
  )
  ctx.globalAlpha = prev
}

function drawBubble(b: Brush, x: number, y: number, kind: BubbleKind, t: number) {
  if (kind === "") return
  const by = y + Math.sin(t * 3.4) * 0.45
  const bg = "#fffaf0"
  const edge = "#3a2f2a"

  b.r(x - 3.6, by - 2.6, 7.2, 5.2, edge, 0.85)
  b.r(x - 3.1, by - 2.1, 6.2, 4.2, bg, 0.96)
  b.r(x - 0.8, by + 2.1, 1.6, 1.0, edge, 0.85)
  b.r(x - 0.45, by + 2.0, 0.9, 0.8, bg, 0.96)

  if (kind === "heart") {
    b.r(x - 1.7, by - 1.0, 1.4, 1.3, "#ff688a")
    b.r(x + 0.3, by - 1.0, 1.4, 1.3, "#ff688a")
    b.r(x - 1.2, by + 0.1, 2.4, 0.9, "#ff688a")
    b.r(x - 0.5, by + 0.9, 1.0, 0.6, "#ff688a")
  } else if (kind === "note") {
    b.r(x - 1.3, by + 0.3, 1.2, 0.95, "#e69a28")
    b.r(x - 0.3, by - 1.4, 0.55, 2.1, "#e69a28")
    b.r(x - 0.3, by - 1.4, 1.8, 0.65, "#e69a28")
    b.r(x + 1.0, by - 1.2, 0.55, 1.9, "#e69a28")
    b.r(x + 0.2, by + 0.4, 1.15, 0.9, "#e69a28")
  } else if (kind === "star" || kind === "sparkle") {
    const c = kind === "star" ? "#f2be32" : "#70b8ff"
    b.r(x - 0.45, by - 1.5, 0.9, 3.0, c)
    b.r(x - 1.5, by - 0.45, 3.0, 0.9, c)
    b.r(x - 0.4, by - 0.4, 0.8, 0.8, "#ffffff")
  } else if (kind === "zzz") {
    const drift = (t * 0.8) % 1
    b.r(x - 1.8, by - 0.6 - drift * 0.6, 1.5, 0.45, "#6a90d8")
    b.r(x - 1.3, by - 0.1 - drift * 0.6, 0.8, 0.5, "#6a90d8")
    b.r(x - 1.8, by + 0.4 - drift * 0.6, 1.5, 0.45, "#6a90d8")
    b.r(x + 0.4, by - 1.3 - drift * 0.8, 1.2, 0.4, "#90b4f0")
    b.r(x + 0.4, by - 0.6 - drift * 0.8, 1.2, 0.4, "#90b4f0")
  } else if (kind === "water") {
    b.r(x - 1.6, by - 0.6, 1.5, 0.55, "#5ca8e0")
    b.r(x - 0.1, by - 0.1, 1.5, 0.55, "#5ca8e0")
    b.r(x - 1.2, by + 0.6, 2.2, 0.5, "#8cc8f4")
  } else if (kind === "exclamation") {
    b.r(x - 0.45, by - 1.5, 0.9, 1.85, "#e86448")
    b.r(x - 0.45, by + 0.75, 0.9, 0.75, "#e86448")
  } else if (kind === "wave") {
    b.r(x - 1.2, by - 0.6, 2.2, 1.7, "#ffbe8c")
    b.r(x - 1.5, by - 1.1, 0.55, 1.0, "#ffbe8c")
    b.r(x + 0.9, by - 1.0, 0.55, 0.9, "#ffd9a8")
  }
}

export function drawResident(
  b: Brush,
  r: ResidentState,
  pal: Palette,
  t: number,
  season: Season,
  weather: WeatherKind,
) {
  const spr = r.def.sprite
  const k = Math.max(1, Math.round(b.s / 5))

  // 平滑抛物线弹跳物理：仅在 anim === "jump" 时离地跃起，体型 100% 恒定不缩水！
  let hopOffset = 0
  if (r.anim === "jump") {
    const hopPhase = (t * 2.6) % 1
    hopOffset = Math.sin(hopPhase * Math.PI) * 3.2
  }

  const sx = Math.round(b.ox + r.x * b.s) - spr.cx * k
  const sy = Math.round(b.oy + (r.y - hopOffset) * b.s) - spr.feet * k

  // 脚底阴影随离地高度柔和缩小
  const shadowScale = Math.max(0.62, 1 - hopOffset * 0.08)
  const sh = mix(pal.grass, "#000000", 0.55)
  b.r(r.x - 2.8 * shadowScale, r.y + 0.1, 5.6 * shadowScale, 0.45, sh, 0.22 * shadowScale)
  b.r(r.x - 3.4 * shadowScale, r.y + 0.48, 6.8 * shadowScale, 0.4, sh, 0.24 * shadowScale)

  let spec = spr.rows.idle
  if (r.anim === "doze") spec = spr.rows.doze
  else if (r.anim === "jump") spec = spr.rows.jump
  else if (r.anim === "wave") spec = spr.rows.wave
  else if (r.moving || r.anim === "walk") spec = r.face > 0 ? spr.rows.runRight : spr.rows.runLeft

  const col = Math.floor(t * spec.fps) % spec.frames

  drawSpriteFrame(b, spr.day, spr.fw, spr.fh, col, spec.row, sx, sy, k, 1)
  const dark = Math.min(1, Math.max(0, pal.dark))
  if (dark > 0.02) {
    drawSpriteFrame(b, spr.night, spr.fw, spr.fh, col, spec.row, sx, sy, k, dark)
  }

  const drawY = r.y - hopOffset

  // 入夜提灯
  if (pal.dark > 0.32 && r.anim !== "doze") {
    const swing = r.moving ? Math.sin(r.step) * 0.55 : Math.sin(t * 1.8) * 0.2
    const lx = r.x + r.face * 5.6 + swing
    const ly = drawY - 6.8
    b.oval(r.x, r.y, 5.6, 1.8, r.def.lanternColor, 0.06 * pal.dark, 3)
    b.glow(lx, ly, 4.8, 4.2, r.def.lanternColor, 0.3 * pal.dark)
    b.r(lx - 0.55, ly - 0.8, 1.1, 1.55, acc(pal, "#e8a848", 0.85))
    b.r(lx - 0.3, ly - 0.45, 0.6, 0.9, "#fff0bc")
    b.r(lx - 0.18, ly - 1.3, 0.36, 0.5, acc(pal, "#8a6a3a", 0.7))
  }

  // 雨/雷雨天像素小伞（带伞沿滴水）
  if (r.holdingUmbrella) {
    const [topCol, stripeCol] = r.def.umbrellaColors
    const ux = r.x + r.face * 0.4
    const uy = drawY - 14.2 + (r.moving ? Math.sin(r.step * 2) * 0.35 : 0)
    b.r(ux - 0.22, uy + 1.0, 0.44, 6.2, acc(pal, "#6e4d32", 0.5))
    b.r(ux - 5.2, uy, 10.4, 1.5, acc(pal, topCol, 0.45))
    b.r(ux - 4.0, uy - 1.4, 8.0, 1.5, acc(pal, topCol, 0.48))
    b.r(ux - 2.2, uy - 2.4, 4.4, 1.1, acc(pal, stripeCol, 0.52))
    b.r(ux - 0.3, uy - 3.0, 0.6, 0.7, acc(pal, "#4a3220", 0.5))
    b.r(ux - 3.2, uy, 1.6, 1.4, acc(pal, stripeCol, 0.44))
    b.r(ux + 1.6, uy, 1.6, 1.4, acc(pal, stripeCol, 0.44))
    // 伞沿轻滴水珠
    for (let i = 0; i < 2; i++) {
      const dp = (t * 1.4 + i * 0.5) % 1
      b.r(ux + (i === 0 ? -4.8 : 4.5), uy + 1.4 + dp * 5.2, 0.4, 0.8, "#d4ecff", 0.7 * (1 - dp))
    }
  }

  // 冬日白色小哈气
  if ((season === "winter" || weather === "snow") && r.anim !== "doze") {
    const cyc = (t * 0.32 + r.breathPhase) % 1
    if (cyc < 0.48) {
      const p = cyc / 0.48
      const bx = r.x + r.face * (1.8 + p * 2.8)
      const by = drawY - 8.2 - p * 2.2
      b.r(bx, by, 1.0 + p * 0.7, 0.8 + p * 0.4, "#f4faff", (1 - p) * 0.62)
    }
  }

  if (r.bubble !== "") {
    const bubbleY = r.holdingUmbrella ? drawY - 21.4 : drawY - 18.2
    drawBubble(b, r.x, bubbleY, r.bubble, t)
  }
}

export function drawGroundRipples(b: Brush, ripples: GroundRipple[], pal: Palette, now: number) {
  const c = mix(pal.grassLit, "#fff2c2", 0.65)
  for (const rp of ripples) {
    const p = (now - rp.t0) / 0.72
    if (p < 0 || p > 1) continue
    const rr = 1.2 + p * 4.4
    const a = (1 - p) * 0.85
    b.r(rp.x - rr, rp.y - 0.3, 1.0, 0.6, c, a)
    b.r(rp.x + rr - 1.0, rp.y - 0.3, 1.0, 0.6, c, a)
    b.r(rp.x - 0.5, rp.y - rr * 0.45, 1.0, 0.55, c, a)
    b.r(rp.x - 0.5, rp.y + rr * 0.45 - 0.5, 1.0, 0.55, c, a)
  }
}

export function drawHeartParticles(b: Brush, particles: HeartParticle[], now: number) {
  for (const pt of particles) {
    const age = now - pt.t0
    if (age < 0 || age > 1.35) continue
    const p = age / 1.35
    const x = pt.x + pt.vx * age + Math.sin(age * 6) * 0.5
    const y = pt.y + pt.vy * age
    const a = (1 - p) * 0.96
    if (pt.kind === "heart") {
      b.r(x - 0.9, y - 0.4, 0.8, 0.75, pt.color, a)
      b.r(x + 0.1, y - 0.4, 0.8, 0.75, pt.color, a)
      b.r(x - 0.45, y + 0.25, 0.9, 0.65, pt.color, a)
    } else {
      b.r(x - 0.3, y - 0.9, 0.6, 1.8, pt.color, a)
      b.r(x - 0.9, y - 0.3, 1.8, 0.6, pt.color, a)
    }
  }
}
