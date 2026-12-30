/**
 * canvas-brush.ts — 跨端自适应像素画笔、黄金比例世界常量与地形判定
 *
 * v2.0.0 重大升级：
 *  - Mac 宽屏与 iPhone 竖屏双端自适应：始终保证逻辑高度 VH = 170 完整可见，
 *    宽屏时向左右动态延展可见范围 [xMin, xMax]，彻底告别底部被裁切！
 *  - 地平线抬升至 HORIZON = 76（45% 梦幻天空 + 55% 错落立体星鲸谷）。
 */

import type { CanvasRenderingContext } from "scripting"
import { mix, type Palette, type WeatherKind } from "./theme"
import type { Season } from "./season"

export const VW = 80
export const VH = 170
export const HORIZON = 76

/** 农舍主体碰撞盒（门廊 y=116 可站立躲雨） */
export const HOUSE_BLOCK = { x0: 8, x1: 34, y0: 96, y1: 115.2 }

/** 后坡小谷仓/花棚碰撞盒（门口 y=113 可停留） */
export const SHED_BLOCK = { x0: 40, x1: 53, y0: 98, y1: 112 }

/** 复古石砌古井碰撞/互动位置 */
export const WELL = { x: 9.0, y: 129.0 }

/** 温馨庭院篝火 */
export const CAMPFIRE = { x: 28.5, y: 144.5 }

/** 橡树下的木长椅 */
export const BENCH = { x: 63.5, y: 120.5 }

/** 复古花园路灯 */
export const LAMP = { x: 55.5, y: 118.5 }

/** 星露谷精耕农田（底床属于地面层，4 行作物逐行 Y-Sort！） */
export const FIELD = { x: 38, y: 118, w: 23, h: 22 }
export const FIELD_ROWS = [121.6, 126.9, 132.2, 137.5]

/** 前景星光池塘 */
export const POND = { x: 58, y: 155, rx: 13.5, ry: 8.2 }

/** 池塘左侧小木栈桥（允许走上去看水发呆） */
export const DOCK = { x0: 41.5, x1: 49.5, y0: 152, y1: 156.8 }

/** 左侧四季花圃摆件锚点 */
export const PROP_POS = { x: 13.5, y: 143.5 }

/** 信箱锚点 */
export const MAILBOX = { x: 34.8, y: 116.8 }

/** 核心可行走范围（宽屏可适当多走一点） */
export const WALK_BOUNDS = { minX: -12, maxX: 92, minY: 96, maxY: 165 }

export type Size = { width: number; height: number }

export type TerrainKind = "grass" | "stone" | "soil" | "wood" | "snow"

export function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123
  return s - Math.floor(s)
}

/** 计算跨端自适应变换：始终保证高度 0..170 完整可见 */
export function computeTransform(size: Size) {
  const safeW = Math.max(1, size.width)
  const safeH = Math.max(1, size.height)
  const aspect = safeW / safeH
  // 竖屏窄于 VW/VH 时仍保证核心 80 宽尽量居中完整；宽屏时严格贴合高度并向两侧延展世界
  const s = aspect < VW / VH ? Math.max(safeW / VW, safeH / VH) : safeH / VH
  const ox = (safeW - VW * s) / 2
  const oy = aspect < VW / VH ? (safeH - VH * s) / 2 : 0
  const xMin = Math.floor(-ox / s) - 2
  const xMax = Math.ceil((safeW - ox) / s) + 2
  return { s, ox, oy, xMin, xMax }
}

/**
 * 固定点缀色随夜色沉下去，避免半夜亮得像霓虹灯。
 */
export function acc(pal: Palette, color: string, keep = 0.28): string {
  if (pal.dark < 0.04) return color
  const dark = mix(pal.grass, "#0a1016", 0.74)
  return mix(color, dark, Math.min(1, pal.dark) * (1 - keep))
}

/** 天空渐变插值 */
export function skyAt(sky: string[], f: number): string {
  const x = Math.min(0.9999, Math.max(0, f)) * (sky.length - 1)
  const i = Math.floor(x)
  const a = sky[i]
  const c = sky[i + 1] ?? a
  return mix(a, c, x - i)
}

/** 蜿蜒小径某 y 处的中心 x 坐标 */
export function pathCenterAt(y: number): number {
  if (y <= 115) return 21
  const k = Math.min(1, Math.max(0, (y - 115) / 55))
  return 21 + Math.sin(k * Math.PI * 1.15) * 4.2 - k * 2.5
}

export function isOnDock(x: number, y: number): boolean {
  return x >= DOCK.x0 - 0.6 && x <= DOCK.x1 + 0.6 && y >= DOCK.y0 - 0.6 && y <= DOCK.y1 + 0.8
}

export function isUnderEaves(x: number, y: number): boolean {
  return x >= 10 && x <= 32 && y >= 115 && y <= 119.8
}

/** 判定脚下地面材质（给脚步声切换使用） */
export function terrainAt(x: number, y: number, season: Season, weather: WeatherKind): TerrainKind {
  if (isOnDock(x, y)) return "wood"
  if (weather === "snow") return "snow"
  if (y >= 115 && y <= 170) {
    const cx = pathCenterAt(y)
    const half = 2.1 + Math.min(1, (y - 115) / 55) * 2.2
    if (Math.abs(x - cx) <= half) return "stone"
  }
  if (x >= FIELD.x - 0.5 && x <= FIELD.x + FIELD.w + 0.5 && y >= FIELD.y - 0.5 && y <= FIELD.y + FIELD.h + 0.5) {
    return "soil"
  }
  if (season === "winter") return "snow"
  return "grass"
}

/** 限制目标点到可行走范围，避开池塘水域、农舍墙体与古井 */
export function clampWalkable(x: number, y: number): { x: number; y: number } {
  let nx = Math.min(WALK_BOUNDS.maxX, Math.max(WALK_BOUNDS.minX, x))
  let ny = Math.min(WALK_BOUNDS.maxY, Math.max(WALK_BOUNDS.minY, y))

  if (isOnDock(nx, ny)) {
    return { x: nx, y: Math.min(DOCK.y1 + 0.2, Math.max(DOCK.y0 + 0.5, ny)) }
  }

  // 避开农舍墙体内部
  if (nx >= HOUSE_BLOCK.x0 && nx <= HOUSE_BLOCK.x1 && ny >= HOUSE_BLOCK.y0 && ny <= HOUSE_BLOCK.y1) {
    ny = HOUSE_BLOCK.y1 + 1.4
  }

  // 避开后坡小谷仓/花棚墙体内部
  if (nx >= SHED_BLOCK.x0 && nx <= SHED_BLOCK.x1 && ny >= SHED_BLOCK.y0 && ny <= SHED_BLOCK.y1) {
    ny = SHED_BLOCK.y1 + 1.2
  }

  // 避开古井本体
  const wd = Math.hypot(nx - WELL.x, ny - WELL.y)
  if (wd < 4.2) {
    if (wd < 0.01) {
      nx = WELL.x + 4.4
    } else {
      nx = WELL.x + ((nx - WELL.x) / wd) * 4.4
      ny = WELL.y + ((ny - WELL.y) / wd) * 4.4
    }
  }

  // 避开篝火中心
  const fd = Math.hypot(nx - CAMPFIRE.x, ny - CAMPFIRE.y)
  if (fd < 3.6) {
    if (fd < 0.01) {
      ny = CAMPFIRE.y + 3.8
    } else {
      nx = CAMPFIRE.x + ((nx - CAMPFIRE.x) / fd) * 3.8
      ny = CAMPFIRE.y + ((ny - CAMPFIRE.y) / fd) * 3.8
    }
  }

  // 避开池塘水域
  const rx = POND.rx + 1.6
  const ry = POND.ry + 1.6
  const ex = (nx - POND.x) / rx
  const ey = (ny - POND.y) / ry
  const d = Math.hypot(ex, ey)
  if (d < 1) {
    if (d < 0.001) return { x: POND.x, y: POND.y - ry }
    nx = POND.x + (ex / d) * rx
    ny = POND.y + (ey / d) * ry
  }

  return {
    x: Math.min(WALK_BOUNDS.maxX, Math.max(WALK_BOUNDS.minX, nx)),
    y: Math.min(WALK_BOUNDS.maxY, Math.max(WALK_BOUNDS.minY, ny)),
  }
}

export function screenToWorld(pt: { x: number; y: number }, size: Size): { x: number; y: number } {
  const tr = computeTransform(size)
  return { x: (pt.x - tr.ox) / tr.s, y: (pt.y - tr.oy) / tr.s }
}

export function tapToWorld(pt: { x: number; y: number }, size: Size): { x: number; y: number } {
  const w = screenToWorld(pt, size)
  return clampWalkable(w.x, w.y)
}

/* ------------------------------------------------------------------ */
/* 纯 fillRect 像素画笔                                                */
/* ------------------------------------------------------------------ */

export class Brush {
  ctx: CanvasRenderingContext
  w: number
  h: number
  s: number
  ox: number
  oy: number
  xMin: number
  xMax: number
  rects = 0

  constructor(ctx: CanvasRenderingContext, size: Size) {
    const tr = computeTransform(size)
    this.ctx = ctx
    this.w = size.width
    this.h = size.height
    this.s = tr.s
    this.ox = tr.ox
    this.oy = tr.oy
    this.xMin = tr.xMin
    this.xMax = tr.xMax
  }

  r(x: number, y: number, w: number, h: number, color: string, alpha = 1) {
    const x0 = Math.round(this.ox + x * this.s)
    const y0 = Math.round(this.oy + y * this.s)
    const x1 = Math.round(this.ox + (x + w) * this.s)
    const y1 = Math.round(this.oy + (y + h) * this.s)
    if (x1 <= x0 || y1 <= y0 || alpha <= 0) return
    if (alpha < 1) {
      this.ctx.globalAlpha = alpha
      this.ctx.fillStyle = color
      this.ctx.fillRect(x0, y0, x1 - x0, y1 - y0)
      this.ctx.globalAlpha = 1
    } else {
      this.ctx.fillStyle = color
      this.ctx.fillRect(x0, y0, x1 - x0, y1 - y0)
    }
    this.rects++
  }

  cover(color: string, alpha = 1) {
    if (alpha <= 0) return
    if (alpha < 1) this.ctx.globalAlpha = alpha
    this.ctx.fillStyle = color
    this.ctx.fillRect(0, 0, this.w, this.h)
    if (alpha < 1) this.ctx.globalAlpha = 1
    this.rects++
  }

  oval(cx: number, cy: number, rx: number, ry: number, color: string, alpha = 1, maxRows = 12) {
    if (alpha <= 0 || rx <= 0 || ry <= 0) return
    const rows = Math.min(maxRows, Math.max(2, Math.round(ry * 1.4)))
    const rh = (ry * 2) / rows
    for (let i = 0; i < rows; i++) {
      const dy = ((i + 0.5) / rows) * 2 - 1
      const half = rx * Math.sqrt(Math.max(0, 1 - dy * dy))
      if (half <= 0.08) continue
      this.r(cx - half, cy - ry + i * rh, half * 2, rh + 0.08, color, alpha)
    }
  }

  glow(cx: number, cy: number, rx: number, ry: number, color: string, peakAlpha: number) {
    if (peakAlpha <= 0.005) return
    this.oval(cx, cy, rx, ry, color, peakAlpha * 0.24, 4)
    this.oval(cx, cy, rx * 0.64, ry * 0.64, color, peakAlpha * 0.38, 3)
    this.oval(cx, cy, rx * 0.34, ry * 0.34, color, peakAlpha * 0.58, 2)
  }

  line(x1: number, y1: number, x2: number, y2: number, thick: number, color: string, alpha = 1) {
    const steps = Math.max(1, Math.min(18, Math.round(Math.hypot(x2 - x1, y2 - y1) * 1.3)))
    for (let i = 0; i < steps; i++) {
      const k = i / steps
      this.r(x1 + (x2 - x1) * k, y1 + (y2 - y1) * k, thick, thick, color, alpha)
    }
  }
}
