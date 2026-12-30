/**
 * scene-world.ts — v0.5.0 星露谷级丰盈美化场景 + 农田逐行 Y-Sort
 *
 * 彻底修复「走进农田被覆盖」：
 *  - 农田翻耕泥土底床、湿润田沟、原木围框在地面层绘制（永远在角色脚下）；
 *  - 4 行作物各自作为独立 SortedItem，按种植行脚底 Y 排序入队，
 *    角色穿行田间时身后作物在后、身前作物轻拂脚踝！
 */

import {
  BENCH,
  CAMPFIRE,
  DOCK,
  FIELD,
  FIELD_ROWS,
  LAMP,
  MAILBOX,
  POND,
  PROP_POS,
  WELL,
  acc,
  hash,
  pathCenterAt,
  type Brush,
} from "./canvas-brush"
import { pulse, residents, type SpotId } from "./residents"
import { SEASON_FIREFLY, type HolidayKind, type Season } from "./season"
import { celestialAt, mix, type Palette, type WeatherKind } from "./theme"

export type SortedItem = {
  y: number
  draw: () => void
}

/* ------------------------------------------------------------------ */
/* 地面层：全幅草地 / 后景挡土石墙 / 蜿蜒小径 / 农田底床 / 宽屏翼风景    */
/* ------------------------------------------------------------------ */

export function drawGround(b: Brush, pal: Palette, t: number, season: Season, kind: WeatherKind) {
  const fullW = b.xMax - b.xMin + 4
  b.r(b.xMin - 2, 87, fullW, 88, pal.grass)
  b.r(b.xMin - 2, 87, fullW, 5.5, mix(pal.grass, pal.hill, 0.55))
  b.r(b.xMin - 2, 158, fullW, 18, mix(pal.grass, pal.grassDark, 0.4))

  // 后景青苔石砌挡土矮墙（横贯全幅，拉出星露谷纵深层次）
  const wallBase = mix(pal.stone, pal.grassDark, 0.34)
  const wallTop = mix(pal.stone, "#eae6da", 0.32)
  b.r(b.xMin - 2, 91.5, fullW, 2.2, wallBase)
  b.r(b.xMin - 2, 90.8, fullW, 0.9, wallTop)
  const stepWall = fullW > 150 ? 12 : 7
  for (let x = b.xMin; x < b.xMax; x += stepWall) {
    b.r(x, 91.8, 0.65, 1.8, mix(wallBase, "#000000", 0.25), 0.55)
    // 垂挂青苔块
    if (Math.abs(Math.round(x)) % 3 === 0) {
      b.r(x + 1.2, 91.4, 2.4, 1.0, pal.grassDark, 0.65)
      b.r(x + 1.6, 92.4, 1.5, 0.7, pal.grass, 0.55)
    }
  }
  // 通往后山的小石阶（位于农舍与谷仓之间）
  for (let i = 0; i < 3; i++) {
    b.r(35.0, 90.6 + i * 1.15, 3.6, 0.95, wallTop)
    b.r(35.0, 91.45 + i * 1.15, 3.6, 0.35, mix(wallBase, "#000000", 0.22), 0.65)
  }
  // 挡土墙沿线小灌木点缀
  for (const bx of [5.5, 57.5, 74.5]) {
    b.oval(bx, 91.2, 2.6, 1.4, pal.treeDark, 0.85, 3)
    b.oval(bx - 0.5, 90.6, 1.8, 1.0, pal.treeMid, 0.85, 2)
    if (season !== "winter") b.r(bx + 0.5, 90.4, 0.6, 0.6, acc(pal, "#f6c2d2", 0.36))
  }

  // 宽屏左右翼扩展风景（竖屏时跳过零开销）
  drawWidescreenWings(b, pal, t, season, kind)

  // 柔和草地斑驳肌理 + 阳光亮斑
  for (let i = 0; i < 22; i++) {
    const x = b.xMin + 2 + hash(i * 3.71) * (fullW - 8)
    const y = 96 + hash(i * 5.93) * 64
    if (x > FIELD.x - 2 && x < FIELD.x + FIELD.w + 2 && y > FIELD.y - 2 && y < FIELD.y + FIELD.h + 2) continue
    b.r(x, y, 4.8 + hash(i * 2.1) * 5.2, 1.35, i % 2 === 0 ? pal.grassLit : pal.grassDark, i % 3 === 0 ? 0.26 : 0.2)
  }

  // 蜿蜒青石板主小径（农舍前廊 → 篝火旁 → 画面底部）
  for (let y = 115; y < 170; y += 2) {
    const cx = pathCenterAt(y)
    const half = 2.1 + Math.min(1, (y - 115) / 55) * 2.1
    b.r(cx - half, y, half * 2, 2.1, pal.path)
  }
  // 分支小石径：从主路向右通往农田与池塘栈桥
  for (let x = 25; x < 43; x += 3) {
    b.r(x, 152.2 + Math.sin(x * 0.25) * 0.6, 3.2, 2.8, pal.path, 0.88)
  }
  for (let x = 25; x < 39; x += 3.2) {
    b.r(x, 130.5, 3.3, 2.3, pal.path, 0.8)
  }
  const stoneLit = mix(pal.stone, pal.path, 0.42)
  const stoneDark = mix(pal.stone, "#000000", 0.22)
  for (let i = 0; i < 12; i++) {
    const y = 118 + i * 4.2
    const cx = pathCenterAt(y) + (i % 2 === 0 ? -0.9 : 0.9)
    const w = 2.7 + (i % 3) * 0.55
    b.r(cx - w / 2, y, w, 1.5, stoneLit, 0.85)
    b.r(cx - w / 2, y + 1.3, w, 0.45, stoneDark, 0.5)
  }

  // 小径边缘碎石与小草簇点缀
  for (let i = 0; i < 10; i++) {
    const y = 121 + i * 4.8
    const cx = pathCenterAt(y)
    const side = i % 2 === 0 ? -1 : 1
    b.r(cx + side * 3.1, y, 0.8, 0.6, stoneLit, 0.72)
    b.r(cx - side * 3.0, y + 1.2, 0.55, 1.3, pal.grassDark, 0.75)
  }

  // 雨天小水洼
  if (kind === "rain" || kind === "storm") {
    const puddles: [number, number, number][] = [
      [19, 154, 3.0],
      [33, 159, 3.6],
      [12, 161, 2.5],
    ]
    for (let i = 0; i < puddles.length; i++) {
      const [px, py, rw] = puddles[i]
      b.oval(px, py, rw, rw * 0.34, mix(pal.water, pal.sky[3], 0.42), 0.44, 3)
      const ripple = (t * 1.4 + i * 0.37) % 1
      if (ripple < 0.5) b.r(px - ripple * 1.8, py, ripple * 3.6, 0.4, "#dceeff", 0.38 * (1 - ripple * 2))
    }
  }

  // 农田底床（绝对在地面层绘制！角色走进田里时永远踩在泥土上面）
  drawFieldBed(b, pal, season, kind)
}

function drawFieldBed(b: Brush, pal: Palette, season: Season, kind: WeatherKind) {
  const { x: FX, y: FY, w: FW, h: FH } = FIELD
  const wood = mix(pal.path, "#6a4728", 0.62)
  const woodDark = mix(wood, "#26180f", 0.46)

  // 原木田框底边
  b.r(FX - 0.8, FY - 0.7, FW + 1.6, FH + 1.4, woodDark, 0.88)
  b.r(FX - 0.5, FY - 0.4, FW + 1.0, 0.75, wood)
  b.r(FX - 0.5, FY + FH - 0.25, FW + 1.0, 0.75, wood)

  // 翻耕松土与湿润田沟
  b.r(FX, FY, FW, FH, pal.soil)
  b.r(FX, FY, FW, 0.9, mix(pal.soil, "#000000", 0.22))
  b.r(FX, FY + FH - 0.9, FW, 0.9, pal.soilDark)
  for (let i = 0; i < FIELD_ROWS.length; i++) {
    const ry = FIELD_ROWS[i]
    b.r(FX + 0.9, ry - 0.8, FW - 1.8, 1.5, pal.soilDark, 0.78)
    if (season === "winter" || kind === "snow") {
      b.r(FX + 0.9, ry - 1.6, FW - 1.8, 0.8, "#edf5fb", 0.48)
    }
  }
}

/* ------------------------------------------------------------------ */
/* 逐行 Y-Sort 农田作物                                                */
/* ------------------------------------------------------------------ */

function drawFieldRow(b: Brush, pal: Palette, t: number, rowIdx: number, rowY: number, kind: WeatherKind, season: Season) {
  const { x: FX } = FIELD
  const wheat = mix(pal.grassDark, "#a8681e", 0.62)
  for (let i = 0; i < 6; i++) {
    const x = FX + 2.0 + i * 3.7
    const sw = Math.sin(t * 1.5 + i * 0.9 + rowIdx * 1.7) * 0.48
    if (season === "autumn") {
      b.r(x + sw, rowY - 3.6, 0.68, 3.6, wheat)
      b.r(x - 0.65 + sw, rowY - 4.4, 1.9, 1.3, acc(pal, "#e8b948", 0.36))
    } else if (season === "summer") {
      b.r(x + sw, rowY - 2.6, 0.8, 2.7, pal.grassDark)
      b.r(x - 0.95 + sw, rowY - 2.0, 2.5, 1.25, pal.grassLit)
      b.r(x - 0.35 + sw, rowY - 3.4, 0.95, 0.95, acc(pal, "#f4d850", 0.38))
    } else if (season === "winter") {
      b.r(x + sw, rowY - 1.5, 0.7, 1.5, mix(pal.grassDark, "#c8c0a8", 0.44))
      if (i % 3 === 0) b.r(x - 0.6, rowY - 1.0, 1.8, 0.9, acc(pal, "#d8c49a", 0.4))
    } else {
      b.r(x + sw, rowY - 2.3, 0.7, 2.3, pal.grassDark)
      b.r(x - 0.9 + sw, rowY - 1.7, 2.3, 0.95, pal.grassLit)
      if ((i + rowIdx) % 3 === 0) b.r(x - 0.25 + sw, rowY - 2.9, 0.75, 0.75, acc(pal, "#fff2f6", 0.36))
    }
    if (kind === "snow") b.r(x - 1.05 + sw, rowY - 2.6, 2.5, 0.7, "#f2f8fc", 0.76)
  }

  // 秋天最前排点缀圆滚滚的小南瓜
  if (season === "autumn" && rowIdx === FIELD_ROWS.length - 1) {
    for (const px of [FX + 3.6, FX + 11.4, FX + 18.8]) {
      b.r(px - 1.5, rowY - 2.2, 3.0, 2.2, acc(pal, "#d0711e"))
      b.r(px - 1.5, rowY - 2.2, 3.0, 0.5, acc(pal, "#e8942e", 0.34))
      b.r(px - 0.2, rowY - 2.8, 0.5, 0.7, acc(pal, "#4f7a30"))
    }
  }
}

function drawFieldTools(b: Brush, pal: Palette) {
  const sx = FIELD.x - 0.6
  const sy = FIELD.y + FIELD.h
  // 小木牌
  b.r(sx - 0.3, sy - 3.6, 0.6, 3.6, mix(pal.path, "#5c422c", 0.6))
  b.r(sx - 1.5, sy - 4.4, 3.0, 1.6, mix(pal.path, "#8a623c", 0.42))
  // 蓝铁皮洒水壶
  b.r(sx + 2.4, sy - 1.5, 2.0, 1.5, acc(pal, "#5d92be", 0.38))
  b.r(sx + 4.2, sy - 2.0, 0.85, 0.55, acc(pal, "#7ab0dc", 0.38))
}

/* ------------------------------------------------------------------ */
/* 池塘 / 木栈桥 / 实时倒影 / 锦鲤 / 青蛙 / 河灯                        */
/* ------------------------------------------------------------------ */

export function drawPondAndDock(
  b: Brush,
  pal: Palette,
  t: number,
  now: number,
  hour: number,
  season: Season,
  holiday: HolidayKind,
  kind: WeatherKind,
) {
  const { x: cx, y: cy, rx, ry } = POND
  const bankDark = mix(pal.grassDark, "#000000", 0.28)
  b.oval(cx, cy + 0.5, rx + 1.5, ry + 1.4, bankDark, 0.9, 9)
  b.r(cx - 2.5, cy - ry - 0.9, 2.5, 1.2, pal.stone, 0.84)
  b.r(cx + 8.5, cy - ry + 1.4, 2.2, 1.1, mix(pal.stone, "#000000", 0.14), 0.78)
  b.r(cx + 10.2, cy + 3.0, 2.2, 1.2, pal.stone, 0.76)

  b.oval(cx, cy, rx, ry, pal.water, 1, 9)
  b.oval(cx - 2.5, cy - 2.2, rx * 0.62, ry * 0.46, mix(pal.water, pal.waterHi, 0.38), 0.42, 5)

  // 天体与暖灯倒影
  const cel = celestialAt(hour)
  if (kind === "clear" || kind === "cloudy") {
    const reflX = cx - 4 + (cel.x / 80) * 10
    const wave = Math.sin(t * 2.2) * 0.7
    b.r(reflX + wave, cy - 3.6, 4.2, 0.75, pal.sun, 0.24)
    b.r(reflX - wave * 0.6 + 0.6, cy - 2.1, 2.8, 0.65, pal.sunGlow, 0.16)
  }
  if (pal.dark > 0.28) {
    const wv = Math.sin(t * 1.8) * 0.6
    b.r(cx - 7.8 + wv, cy - 1.2, 2.4, 0.7, "#ffd284", pal.dark * 0.26)
  }

  if (season === "winter") {
    b.oval(cx, cy, rx - 0.8, ry - 0.8, "#d8ebf5", 0.34, 7)
    b.line(cx - 5, cy - 2, cx + 4, cy + 2, 0.45, "#f4fbff", 0.46)
    b.line(cx + 1, cy - 4, cx - 2, cy + 3, 0.45, "#eef7fc", 0.38)
  } else {
    for (let i = 0; i < 2; i++) {
      const a = t * (i === 0 ? 0.38 : -0.3) + i * 2.8
      const fx = cx + Math.cos(a) * (rx * 0.44 - i * 1.2)
      const fy = cy + Math.sin(a * 1.2) * (ry * 0.36)
      const fishCol = acc(pal, i === 0 ? "#ef7e44" : "#f6e7c8", 0.38)
      b.r(fx - 0.9, fy - 0.45, 1.8, 0.9, fishCol, 0.86)
      b.r(fx + (Math.sin(a) > 0 ? 1.0 : -1.4), fy - 0.35 + Math.sin(t * 6 + i) * 0.2, 0.8, 0.7, fishCol, 0.68)
    }
  }

  for (let i = 0; i < 4; i++) {
    const k = (t * 0.28 + i * 0.28) % 1
    const w = 1.6 + k * 6.5
    const yy = cy - ry * 0.65 + ((i * 3.1) % (ry * 1.4))
    b.r(cx - w / 2 + Math.sin(t * 0.8 + i) * 1.2, yy, w, 0.45, pal.waterHi, 0.48 * (1 - k * 0.65))
  }

  // 荷叶 + 荷花 + 青蛙
  const padX = cx + 5.6
  const padY = cy + 2.0
  b.oval(padX, padY, 2.5, 1.4, pal.grassDark, 0.94, 3)
  b.oval(padX - 0.3, padY - 0.3, 1.2, 0.65, pal.grassLit, 0.62, 2)
  if (season === "summer") {
    b.r(padX + 1.1, padY - 1.0, 1.6, 1.1, acc(pal, "#f8bfd0", 0.35))
    b.r(padX + 1.4, padY - 1.4, 1.0, 0.6, acc(pal, "#fff2f6", 0.4))
  }
  if ((season === "spring" || season === "summer" || kind === "rain") && season !== "winter") {
    const hop = Math.sin(t * 2.1) > 0.92 ? -0.9 : 0
    const blink = Math.sin(t * 1.7) > 0.95
    b.r(padX - 0.9, padY - 0.9 + hop, 1.5, 1.0, acc(pal, "#5c9e44", 0.3))
    b.r(padX - 0.8, padY - 1.35 + hop, 0.45, 0.45, blink ? "#4a7f36" : "#eff6d8")
    b.r(padX + 0.05, padY - 1.35 + hop, 0.45, 0.45, blink ? "#4a7f36" : "#eff6d8")
  }

  if (holiday === "midautumn" && pal.dark > 0.25) {
    const lx = cx - 1.2 + Math.sin(t * 0.55) * 1.8
    const ly = cy + 1.6 + Math.cos(t * 0.42) * 0.9
    b.glow(lx, ly - 0.4, 4.2, 2.6, "#ffcb6e", 0.28 * pal.dark)
    b.r(lx - 0.9, ly - 0.2, 1.8, 0.6, acc(pal, "#a8643a", 0.5))
    b.r(lx - 0.6, ly - 1.1, 1.2, 0.95, "#ffe49c", 0.95)
  }

  // 芦苇丛
  for (let i = 0; i < 4; i++) {
    const x = cx - rx + 1.4 + i * 1.5
    const sw = Math.sin(t * 1.1 + i) * 0.45
    b.r(x + sw, cy - ry - 3.4, 0.58, 5.2, pal.grassDark)
    b.r(x + sw - 0.2, cy - ry - 4.2, 0.98, 1.1, mix(pal.grassDark, "#000000", 0.28))
  }

  // 小木栈桥 + 柱头夜光小提灯
  const wood = mix(pal.path, "#7a5332", 0.62)
  const woodLit = mix(wood, "#c49a6c", 0.36)
  const woodDark = mix(wood, "#2a1b12", 0.48)
  b.r(DOCK.x0, DOCK.y1 + 0.2, DOCK.x1 - DOCK.x0, 1.5, woodDark, 0.72)
  b.r(DOCK.x0, DOCK.y0, DOCK.x1 - DOCK.x0, DOCK.y1 - DOCK.y0, wood)
  for (let px = DOCK.x0 + 0.2; px < DOCK.x1 - 0.4; px += 1.5) {
    b.r(px, DOCK.y0, 1.2, DOCK.y1 - DOCK.y0, woodLit, 0.75)
  }
  b.r(DOCK.x1 - 1.0, DOCK.y0 - 1.4, 1.1, 2.7, woodDark)
  b.r(DOCK.x1 - 1.0, DOCK.y1 - 0.5, 1.1, 2.1, woodDark)
  if (pal.dark > 0.28) {
    const lit = Math.min(1, (pal.dark - 0.24) * 1.4)
    b.r(DOCK.x1 - 0.9, DOCK.y0 - 2.3, 0.9, 1.0, "#ffe89e", lit)
    b.glow(DOCK.x1 - 0.45, DOCK.y0 - 1.8, 3.8, 3.2, "#ffcf78", 0.28 * lit)
  }
  if (season === "winter" || kind === "snow") {
    b.r(DOCK.x0, DOCK.y0, DOCK.x1 - DOCK.x0, 0.9, "#eaf3fa", 0.62)
  }

  // 触水双圈涟漪
  const k = Math.max(pulse("pond", now), pulse("dock", now))
  for (let ring = 0; ring < 2; ring++) {
    const kk = k - ring * 0.26
    if (kk <= 0) continue
    const rr = 1.8 + (1 - kk) * 9.5
    const col = mix(pal.waterHi, "#ffffff", 0.45)
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2
      b.r(cx + Math.cos(a) * rr - 0.5, cy + 0.3 + Math.sin(a) * rr * 0.44 - 0.3, 1.05, 0.6, col, kk * 0.88)
    }
  }
}

/* ------------------------------------------------------------------ */
/* 精绘星鲸小屋（人字坡陶瓦 / 阁楼天窗 / 前廊壁灯 / 烟囱炊烟）          */
/* ------------------------------------------------------------------ */

function drawWindow(b: Brush, x: number, y: number, w: number, h: number, pal: Palette) {
  b.r(x, y, w, h, mix(pal.wallShade, "#22323e", 0.7))
  const lit = Math.max(0, Math.min(1, (pal.dark - 0.14) * 1.75))
  if (lit > 0.02) {
    b.r(x + 0.4, y + 0.4, w - 0.8, h - 0.8, pal.window, lit)
    b.r(x + 0.4, y + 0.4, 0.9, 1.9, mix(pal.wall, "#ffe8c8", 0.4), lit * 0.55)
    b.r(x + w - 1.3, y + 0.4, 0.9, 1.9, mix(pal.wall, "#ffe8c8", 0.4), lit * 0.55)
  }
  b.r(x + w / 2 - 0.25, y, 0.5, h, pal.wallShade, 0.9)
  b.r(x, y + h / 2 - 0.25, w, 0.5, pal.wallShade, 0.9)
  b.r(x - 0.55, y - 0.55, w + 1.1, 0.55, pal.wallShade)
  b.r(x - 0.55, y + h, w + 1.1, 0.55, pal.wallShade)
  if (lit > 0.02) b.r(x - 1.1, y + h, w + 2.2, 0.75, pal.window, lit * 0.34)
}

function drawHouse(b: Brush, pal: Palette, t: number, season: Season, holiday: HolidayKind, kind: WeatherKind) {
  const apexX = 21
  const apexY = 85.5
  const eaveY = 101.0
  const halfW = 16.5
  const rows = eaveY - apexY

  // 投影
  b.r(9.0, 115.4, 26.5, 2.2, mix(pal.grass, "#000000", 0.44), 0.26)

  // 人字坡陶瓦屋顶（分层瓦纹）
  for (let i = 0; i < rows; i++) {
    const hw = ((i + 1) / rows) * halfW
    b.r(apexX - hw, apexY + i, hw * 2, 1.08, pal.roof)
    b.r(apexX + hw * 0.26, apexY + i, hw * 0.74, 1.08, pal.roofShade)
    if (i % 3 === 0) b.r(apexX - hw, apexY + i, hw * 2, 0.35, mix(pal.roofShade, "#000000", 0.22))
  }
  if (season === "winter" || kind === "snow") {
    for (let i = 0; i < rows; i += 2) {
      const hw = ((i + 1) / rows) * halfW
      b.r(apexX - hw * 0.84, apexY + i, hw * 1.18, 1.1, "#eef6fc", 0.68)
    }
  } else if (season === "autumn") {
    b.r(14, 94.5, 1.4, 0.9, acc(pal, "#e8a038", 0.35))
    b.r(24.5, 92.8, 1.3, 0.85, acc(pal, "#d0702a", 0.35))
  }

  // 屋脊木饰与阁楼小圆天窗
  b.r(apexX - halfW - 1.0, eaveY, halfW * 2 + 2.0, 1.8, pal.roofShade)
  b.r(apexX - 1.4, apexY - 0.3, 2.8, 1.2, mix(pal.roof, "#ffffff", 0.28))
  b.oval(apexX, 95.0, 2.3, 2.2, pal.wallShade, 1, 5)
  b.oval(apexX, 95.0, 1.65, 1.6, pal.dark > 0.2 ? pal.window : mix(pal.sky[2], "#2a3c4a", 0.45), 1, 4)

  // 雨天屋檐滴水
  if (kind === "rain" || kind === "storm") {
    for (let i = 0; i < 3; i++) {
      const k = (t * 1.5 + i * 0.35) % 1
      b.r(8.5 + i * 12.5, eaveY + 1.8 + k * 9.5, 0.45, 1.1, "#cfe4f6", 0.72 * (1 - k))
    }
  }

  // 砖石烟囱 + 袅袅炊烟
  b.r(27.2, 83.2, 3.3, 8.6, pal.stone)
  b.r(26.8, 82.6, 4.1, 1.2, mix(pal.stone, "#000000", 0.2))
  for (let i = 0; i < 3; i++) {
    const k = (t * 0.2 + i * 0.34) % 1
    const yy = 81.2 - k * 13
    const xx = 28.8 + Math.sin(k * 5 + i) * 1.6 + k * 2.5
    b.oval(xx, yy, 0.9 + k * 1.9, 0.7 + k * 1.2, pal.cloud, 0.3 * (1 - k) * (0.4 + pal.dark * 0.6), 4)
  }

  // 墙体 + 木梁
  b.r(9, eaveY + 0.8, 24, 13.6, pal.wall)
  b.r(26.5, eaveY + 0.8, 6.5, 13.6, pal.wallShade)
  b.r(9, 113.8, 24, 1.4, mix(pal.wallShade, "#000000", 0.18))
  for (let x = 10; x < 33; x += 5.4) b.r(x, eaveY + 0.8, 0.7, 13.6, mix(pal.wallShade, "#000000", 0.14), 0.7)

  drawWindow(b, 11.4, 103.5, 5.0, 4.6, pal)
  drawWindow(b, 25.4, 103.5, 5.0, 4.6, pal)

  // 木质前廊与门
  b.r(17.4, 105.0, 7.2, 0.9, pal.wallShade)
  b.r(18.0, 105.8, 6.0, 8.2, pal.roofShade)
  b.r(20.7, 105.8, 0.65, 8.2, mix(pal.roofShade, "#000000", 0.24))
  b.r(22.6, 109.8, 0.9, 0.9, "#e8c07a")
  b.r(16.7, 103.3, 0.7, 10.9, mix(pal.roofShade, "#000000", 0.2))
  b.r(24.3, 103.3, 0.7, 10.9, mix(pal.roofShade, "#000000", 0.2))

  if (holiday === "christmas") {
    b.oval(21, 108.4, 1.4, 1.4, acc(pal, "#36783e", 0.35), 0.95, 3)
    b.r(20.5, 107.1, 1.0, 0.7, acc(pal, "#d84646", 0.45))
  }

  // 门廊温暖壁灯
  b.r(15.5, 106.2, 1.0, 1.3, "#3c322b")
  if (pal.dark > 0.22) {
    const lit = Math.min(1, (pal.dark - 0.18) * 1.4)
    b.r(15.7, 106.4, 0.65, 0.9, "#ffeaa0", lit)
    b.glow(16.0, 107.0, 5.4, 4.6, "#ffcf78", 0.34 * lit)
    b.oval(18.2, 115.0, 5.8, 1.4, "#ffcf78", 0.15 * lit, 3)
  }

  // 台阶
  b.r(8.0, 114.2, 26.0, 1.6, pal.stone)
  b.r(8.0, 115.8, 26.0, 0.7, mix(pal.stone, "#000000", 0.35))

  // 窗台花箱
  b.r(11.7, 108.3, 4.6, 0.9, pal.roofShade)
  if (season !== "winter") {
    const fl = season === "autumn" ? ["#e8983a", "#f2c868", "#d06834"] : ["#f0a8c0", "#f2e6a0", "#e88a7a"]
    for (let i = 0; i < 3; i++) b.r(12.0 + i * 1.5, 107.4, 0.9, 0.9, acc(pal, fl[i], 0.36), 0.92)
  }

  // 左墙檐角爬藤与小花
  if (season !== "winter") {
    b.r(9.2, 101.6, 1.4, 4.2, pal.treeMid, 0.9)
    b.r(9.9, 103.0, 1.2, 3.6, pal.treeLit, 0.85)
    b.r(9.4, 104.2, 0.75, 0.75, acc(pal, season === "autumn" ? "#f2b84a" : "#ffbad2", 0.38))
  }

  // 右侧墙边圆木柴火垛与小木桶
  const bark = mix(pal.soilDark, "#3c2618", 0.52)
  const logEnd = mix(pal.path, "#d4a872", 0.38)
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 3 - row; col++) {
      const lx = 33.4 + col * 1.05 + row * 0.52
      const ly = 113.8 - row * 1.05
      b.r(lx, ly, 1.0, 1.0, bark)
      b.r(lx + 0.18, ly + 0.18, 0.64, 0.64, logEnd)
    }
  }
  b.r(36.1, 111.8, 2.0, 2.9, mix(pal.path, "#6a4428", 0.62))
  b.r(36.0, 112.4, 2.2, 0.35, "#3a3a42")
  b.r(36.0, 113.8, 2.2, 0.35, "#3a3a42")
  b.r(36.2, 111.5, 1.8, 0.45, mix(pal.path, "#8a603c", 0.5))
}

/* ------------------------------------------------------------------ */
/* 后坡红木小花棚/谷仓 + 干草卷浆果灌木 + 原木凳 + 指路牌               */
/* ------------------------------------------------------------------ */

function drawGardenShed(b: Brush, pal: Palette, t: number, season: Season, kind: WeatherKind) {
  const x = 41.2
  const baseY = 111.5
  const w = 10.6
  const h = 8.4
  const wall = mix(pal.wall, "#b87a50", 0.42)
  const wallShade = mix(wall, "#4d3020", 0.32)
  const roof = mix(pal.roof, "#8e3e34", 0.3)

  b.r(x - 0.3, baseY - 0.4, w + 1.0, 1.2, mix(pal.grass, "#000000", 0.42), 0.24)
  // 暖木墙体
  b.r(x, baseY - h, w, h, wall)
  b.r(x + w - 2.6, baseY - h, 2.6, h, wallShade)
  b.r(x, baseY - h, w, 0.7, wallShade)
  // 斜坡木屋顶
  for (let i = 0; i < 4; i++) {
    b.r(x - 0.9 + i * 0.65, baseY - h - 1.0 - i * 0.95, w + 1.8 - i * 1.3, 1.1, i % 2 === 0 ? roof : pal.roofShade)
  }
  if (season === "winter" || kind === "snow") {
    b.r(x - 0.5, baseY - h - 3.6, w + 1.0, 1.3, "#eef6fc", 0.78)
  }
  // 斜木门 + 白框
  b.r(x + 1.8, baseY - 5.2, 3.6, 5.2, mix(pal.roofShade, "#4a2c1e", 0.4))
  b.r(x + 1.8, baseY - 5.2, 3.6, 0.45, "#e6dac6")
  b.r(x + 2.1, baseY - 4.7, 0.4, 4.7, "#e6dac6", 0.7)
  b.r(x + 4.7, baseY - 4.7, 0.4, 4.7, "#e6dac6", 0.7)
  // 小方窗（入夜透暖光）
  b.r(x + 6.9, baseY - 5.4, 2.4, 2.2, pal.dark > 0.24 ? pal.window : "#354a5a")
  b.r(x + 6.6, baseY - 5.7, 3.0, 0.4, "#e6dac6")
  b.r(x + 6.6, baseY - 3.2, 3.0, 0.4, "#e6dac6")
  if (pal.dark > 0.24) {
    b.glow(x + 8.1, baseY - 4.3, 3.4, 2.8, pal.window, 0.22 * pal.dark)
  }
  // 屋顶停着的圆滚滚小蓝雀（偶尔歪头轻跳）
  const hop = Math.sin(t * 2.4) > 0.9 ? -0.7 : 0
  const bx = x + 3.0
  const by = baseY - h - 4.9 + hop
  b.r(bx, by, 1.6, 1.2, acc(pal, "#5ca6e6", 0.42))
  b.r(bx + 1.2, by - 0.5, 1.0, 0.9, acc(pal, "#74bdf5", 0.44))
  b.r(bx + 2.1, by - 0.2, 0.45, 0.35, "#f2b844")
}

function drawHayAndBushes(b: Brush, pal: Palette, season: Season, kind: WeatherKind) {
  // 两捆金黄干草卷
  const hay = acc(pal, season === "winter" ? "#c2b48a" : "#e2ba52", 0.34)
  const hayDark = mix(hay, "#6e5020", 0.36)
  for (const [hx, hy] of [[53.0, 111.2], [55.2, 111.8]] as [number, number][]) {
    b.oval(hx, hy, 1.7, 1.4, hayDark, 1, 3)
    b.oval(hx - 0.2, hy - 0.2, 1.4, 1.1, hay, 1, 3)
    b.r(hx - 0.6, hy - 0.2, 0.8, 0.3, hayDark, 0.7)
    if (season === "winter" || kind === "snow") b.r(hx - 1.2, hy - 1.3, 2.4, 0.55, "#eef6fc", 0.74)
  }
  // 蓬松浆果灌木丛
  const drawBush = (bx: number, by: number, s: number) => {
    b.oval(bx, by, 3.0 * s, 1.9 * s, pal.treeDark, 0.95, 4)
    b.oval(bx - 0.5 * s, by - 0.7 * s, 2.2 * s, 1.4 * s, pal.treeMid, 0.95, 3)
    if (season === "winter" || kind === "snow") {
      b.r(bx - 1.8 * s, by - 1.7 * s, 3.6 * s, 0.7, "#eef6fc", 0.78)
    } else if (season === "spring" || season === "summer") {
      const berry = acc(pal, season === "spring" ? "#ffd2e6" : "#de5468", 0.4)
      b.r(bx - 1.1 * s, by - 0.7 * s, 0.65, 0.65, berry)
      b.r(bx + 0.6 * s, by - 0.2 * s, 0.65, 0.65, berry)
      b.r(bx + 0.1 * s, by - 1.2 * s, 0.55, 0.55, "#fff4f8")
    }
  }
  drawBush(57.8, 112.4, 0.95)
  drawBush(39.4, 112.2, 0.78)
}

function drawLogSeat(b: Brush, pal: Palette, season: Season, kind: WeatherKind) {
  const x = 22.8
  const y = 146.5
  const bark = mix(pal.soilDark, "#3b2517", 0.52)
  const end = mix(pal.path, "#d6ab74", 0.4)
  b.r(x - 2.6, y - 0.1, 5.2, 0.85, mix(pal.grass, "#000000", 0.4), 0.28)
  b.r(x - 2.4, y - 1.7, 4.4, 1.75, bark)
  b.r(x - 2.2, y - 1.5, 4.0, 0.5, mix(bark, "#8c623d", 0.35))
  b.oval(x + 2.0, y - 0.85, 0.75, 0.88, end, 1, 3)
  b.r(x + 1.85, y - 0.95, 0.35, 0.35, bark, 0.7)
  if (season === "winter" || kind === "snow") {
    b.r(x - 2.1, y - 1.8, 3.8, 0.48, "#eef6fc", 0.76)
  }
}

function drawSignpost(b: Brush, pal: Palette) {
  const x = 26.2
  const y = 128.5
  const wood = mix(pal.path, "#6a4728", 0.62)
  const board = mix(pal.path, "#b48858", 0.44)
  b.r(x - 0.35, y - 5.2, 0.7, 5.4, wood)
  b.r(x - 0.4, y - 4.7, 3.2, 1.2, board)
  b.r(x + 2.7, y - 4.45, 0.55, 0.7, board)
  b.r(x - 2.6, y - 3.0, 2.8, 1.15, mix(board, "#8a6038", 0.28))
  b.r(x - 3.0, y - 2.75, 0.55, 0.65, mix(board, "#8a6038", 0.28))
}

/* ------------------------------------------------------------------ */
/* 前景左右下角电影感框景 + Mac 宽屏左右翼庄园                         */
/* ------------------------------------------------------------------ */

function drawForegroundLeft(b: Brush, pal: Palette, t: number, season: Season, kind: WeatherKind) {
  // 分层灌木簇
  b.oval(1.6, 161.8, 5.2, 3.1, pal.treeDark, 0.96, 5)
  b.oval(0.8, 160.2, 3.8, 2.2, pal.treeMid, 0.96, 4)
  b.oval(5.8, 164.0, 4.0, 2.4, pal.treeDark, 0.96, 4)
  if (season === "winter" || kind === "snow") {
    b.r(-1.2, 158.4, 5.6, 0.9, "#eef6fc", 0.8)
  }
  // 青苔旧树桩
  const bark = mix(pal.soilDark, "#3b2517", 0.52)
  const end = mix(pal.path, "#d6ab74", 0.38)
  b.r(6.6, 159.4, 3.6, 2.6, bark)
  b.oval(8.4, 159.4, 1.9, 0.85, end, 1, 3)
  b.r(6.8, 161.2, 1.5, 0.8, pal.grass, 0.75)
  // 2 颗可爱红白/暖棕像素小蘑菇
  const cap = acc(pal, season === "autumn" ? "#c87836" : "#dc5658", 0.42)
  b.r(10.6, 161.0, 0.65, 1.1, "#f2e6d2")
  b.r(9.9, 160.0, 2.1, 1.1, cap)
  b.r(10.2, 160.2, 0.45, 0.45, "#fff8f0")
  b.r(12.2, 162.0, 0.55, 0.9, "#f2e6d2")
  b.r(11.7, 161.2, 1.6, 0.9, acc(pal, "#e2a24a", 0.4))
  // 前景微晃大野花
  if (season !== "winter") {
    const sw = Math.sin(t * 1.4) * 0.35
    for (const [fx, fy, c] of [[2.8, 164.2, "#ffe680"], [4.6, 165.4, "#ffb8d0"]] as [number, number, string][]) {
      b.r(fx + sw, fy - 1.4, 0.55, 1.6, pal.grassDark)
      b.r(fx - 0.5 + sw, fy - 2.1, 1.6, 1.0, acc(pal, c, 0.38))
    }
  }
}

function drawForegroundRight(b: Brush, pal: Palette, t: number, season: Season, kind: WeatherKind) {
  b.oval(75.8, 162.6, 5.4, 3.0, pal.treeDark, 0.96, 5)
  b.oval(74.8, 161.0, 3.8, 2.1, pal.treeMid, 0.96, 4)
  if (season === "winter" || kind === "snow") {
    b.r(71.6, 159.4, 6.2, 0.9, "#eef6fc", 0.8)
  }
  // 池畔大鹅卵石
  b.oval(70.2, 163.8, 2.4, 1.2, pal.stone, 0.94, 3)
  b.r(69.2, 163.2, 1.8, 0.55, mix(pal.stone, "#ffffff", 0.25), 0.7)
  // 前景芦苇簇
  for (let i = 0; i < 4; i++) {
    const rx = 71.8 + i * 1.25
    const sw = Math.sin(t * 1.2 + i) * 0.45
    b.r(rx + sw, 156.2 + (i % 2) * 1.5, 0.55, 5.6, pal.grassDark)
    b.r(rx + sw - 0.15, 155.4 + (i % 2) * 1.5, 0.9, 1.1, mix(pal.grassDark, "#000000", 0.26))
  }
}

function drawMiniTree(b: Brush, pal: Palette, x: number, baseY: number, isPine: boolean, season: Season, kind: WeatherKind) {
  const bark = mix(pal.soilDark, "#322016", 0.5)
  const snowy = season === "winter" || kind === "snow"
  b.r(x - 1.1, baseY - 12, 2.2, 12.2, bark)
  if (isPine) {
    for (let i = 0; i < 3; i++) {
      const hw = 4.6 - i * 1.15
      const ry = baseY - 10 - i * 4.2
      b.r(x - hw, ry, hw * 2, 4.4, i === 0 ? pal.treeDark : pal.treeMid)
      if (snowy && i >= 1) b.r(x - hw * 0.85, ry, hw * 1.7, 0.9, "#eef6fc", 0.76)
    }
  } else {
    b.oval(x, baseY - 14.5, 6.2, 5.0, pal.treeMid, 1, 5)
    b.oval(x - 1.4, baseY - 16.0, 4.0, 3.0, pal.treeLit, 0.72, 3)
    if (season === "spring") b.r(x - 1.5, baseY - 15.5, 1.2, 0.9, "#ffd6e6", 0.9)
    if (season === "autumn") b.r(x + 1.2, baseY - 14.5, 1.3, 0.95, "#f0b446", 0.9)
    if (snowy) b.r(x - 3.6, baseY - 18.4, 7.2, 1.1, "#eef6fc", 0.78)
  }
}

function drawWingLamp(b: Brush, pal: Palette, x: number, y: number) {
  b.r(x - 0.4, y - 6.8, 0.8, 7.0, mix(pal.path, "#4a3220", 0.6))
  b.r(x - 0.9, y - 7.3, 1.8, 0.65, "#464e5c")
  b.r(x - 0.6, y - 6.6, 1.2, 1.2, pal.dark > 0.24 ? "#ffe89e" : "#c8d6e0")
  if (pal.dark > 0.24) {
    b.glow(x, y - 6.0, 5.0, 4.2, "#ffcf78", 0.26 * Math.min(1, pal.dark * 1.3))
  }
}

function drawWidescreenWings(b: Brush, pal: Palette, _t: number, season: Season, kind: WeatherKind) {
  if (b.xMin >= -3 && b.xMax <= 83) return
  const rail = mix(pal.path, pal.soilDark, 0.48)
  const hay = acc(pal, season === "winter" ? "#c2b48a" : "#e2ba52", 0.34)
  if (b.xMin < -3) {
    b.r(b.xMin, 114, -b.xMin + 4, 0.9, rail, 0.82)
    b.r(b.xMin, 116.2, -b.xMin + 4, 0.9, mix(rail, "#000000", 0.14), 0.82)
    for (let x = b.xMin + 4; x < 3; x += 12) b.r(x, 112.8, 1.1, 4.6, mix(rail, "#000000", 0.18), 0.82)
    if (b.xMin < -14) {
      drawMiniTree(b, pal, -18, 116.5, false, season, kind)
      b.oval(-27, 134, 4.4, 2.2, pal.treeDark, 0.92, 3)
      b.oval(-14, 149, 2.2, 1.6, hay, 1, 3)
      drawWingLamp(b, pal, -10, 128)
    }
    if (b.xMin < -34) {
      drawMiniTree(b, pal, -42, 126, true, season, kind)
      b.oval(-38, 152, 5.2, 2.6, pal.treeMid, 0.9, 3)
    }
  }
  if (b.xMax > 83) {
    b.r(78, 114, b.xMax - 76, 0.9, rail, 0.82)
    b.r(78, 116.2, b.xMax - 76, 0.9, mix(rail, "#000000", 0.14), 0.82)
    for (let x = 82; x < b.xMax; x += 12) b.r(x, 112.8, 1.1, 4.6, mix(rail, "#000000", 0.18), 0.82)
    if (b.xMax > 92) {
      drawMiniTree(b, pal, 96, 116.5, true, season, kind)
      b.oval(105, 136, 4.4, 2.2, pal.treeDark, 0.92, 3)
      b.oval(92, 148, 2.2, 1.6, hay, 1, 3)
      drawWingLamp(b, pal, 88, 128)
    }
    if (b.xMax > 112) {
      drawMiniTree(b, pal, 118, 128, false, season, kind)
      b.oval(115, 152, 5.0, 2.5, pal.treeMid, 0.9, 3)
    }
  }
}

function drawMailbox(b: Brush, pal: Palette, now: number) {
  const { x, y } = MAILBOX
  const bounce = pulse("mailbox", now)
  const dy = bounce > 0 ? Math.sin((1 - bounce) * 12) * -0.8 * bounce : 0
  b.r(x - 0.35, y - 3.6, 0.7, 3.8, mix(pal.path, "#5c422c", 0.6))
  b.r(x - 1.35, y - 5.1 + dy, 2.7, 1.8, acc(pal, "#4c7ba8", 0.35))
  b.r(x - 1.15, y - 5.6 + dy, 2.3, 0.7, acc(pal, "#6498c8", 0.38))
  const flagUp = bounce > 0 || Math.floor(now / 15) % 2 === 0
  b.r(x + 1.15, y - (flagUp ? 6.0 : 4.5) + dy, 0.45, 1.4, acc(pal, "#de5648", 0.45))
}

/* ------------------------------------------------------------------ */
/* 古井 / 篝火 / 稻草人 / 大橡树 / 长椅 / 复古路灯                     */
/* ------------------------------------------------------------------ */

function drawWell(b: Brush, pal: Palette, season: Season, kind: WeatherKind, now: number) {
  const { x, y } = WELL
  const stone = pal.stone
  const dark = mix(stone, "#000000", 0.28)
  const wood = mix(pal.path, "#6a4728", 0.6)
  const bounce = pulse("well", now)

  b.oval(x, y + 0.5, 3.8, 1.4, mix(pal.grass, "#000000", 0.45), 0.25, 3)
  // 石砌井台
  b.oval(x, y - 0.4, 3.1, 1.6, dark, 1, 4)
  b.r(x - 3.0, y - 2.6, 6.0, 2.4, stone)
  b.oval(x, y - 2.6, 3.1, 1.25, mix(stone, "#ffffff", 0.2), 1, 3)
  b.oval(x, y - 2.6, 2.0, 0.8, "#223446", 0.95, 2)
  // 木架与小瓦顶
  b.r(x - 2.8, y - 8.2, 0.65, 5.8, wood)
  b.r(x + 2.15, y - 8.2, 0.65, 5.8, wood)
  b.r(x - 2.9, y - 7.1, 5.8, 0.45, mix(wood, "#2a1b12", 0.4))
  // 水桶随互动轻晃
  const bucketY = y - 5.2 + (bounce > 0 ? Math.sin((1 - bounce) * 10) * 0.9 : 0)
  b.r(x - 0.15, y - 6.9, 0.3, bucketY - (y - 6.9), "#c8b896")
  b.r(x - 0.7, bucketY, 1.4, 1.3, wood)
  // 瓦顶
  b.r(x - 3.8, y - 8.6, 7.6, 1.0, pal.roofShade)
  b.r(x - 3.0, y - 9.7, 6.0, 1.15, pal.roof)
  b.r(x - 1.8, y - 10.6, 3.6, 0.95, mix(pal.roof, "#ffffff", 0.14))
  if (season === "winter" || kind === "snow") {
    b.r(x - 2.8, y - 10.0, 5.6, 0.8, "#eef6fc", 0.78)
  }
}

function drawCampfire(b: Brush, pal: Palette, t: number, season: Season, kind: WeatherKind) {
  const { x, y } = CAMPFIRE
  const lit = (pal.dark > 0.26 || season === "winter") && kind !== "storm"
  const stone = mix(pal.stone, "#5a5652", 0.35)

  // 一圈小石块
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    b.r(x + Math.cos(a) * 2.5 - 0.65, y + Math.sin(a) * 1.15 - 0.45, 1.3, 0.95, stone)
  }
  // 交叉木柴
  b.r(x - 1.7, y - 0.6, 3.4, 0.85, "#5c3b24")
  b.r(x - 1.3, y - 1.1, 2.6, 0.8, "#744c2e")

  if (!lit) return
  const flick = Math.sin(t * 11) * 0.4
  // 橙金暖光
  b.glow(x, y - 1.2, 8.8 + flick, 5.2, "#ffae54", 0.32 + 0.06 * Math.sin(t * 7))
  // 跳动像素火苗
  b.r(x - 1.35, y - 2.2, 2.7, 1.8, "#ff6f28")
  b.r(x - 0.95 + flick * 0.25, y - 3.6, 1.9, 1.9, "#ffa838")
  b.r(x - 0.5 - flick * 0.2, y - 4.4, 1.0, 1.2, "#fff0a0")
  // 2 粒上升小火星
  for (let i = 0; i < 2; i++) {
    const p = (t * 0.8 + i * 0.5) % 1
    b.r(x + Math.sin(t * 4 + i * 2) * 1.4, y - 3.2 - p * 5.8, 0.55, 0.55, "#ffe48c", (1 - p) * 0.9)
  }
}

function drawScarecrow(b: Brush, pal: Palette, t: number, now: number) {
  const x = 61.5
  const baseY = 126.5
  const top = baseY - 14.5
  const sway = Math.sin(t * 0.9) * 0.35
  const nod = pulse("scarecrow", now)
  const nodY = nod > 0 ? Math.abs(Math.sin((1 - nod) * 7)) * 0.75 : 0
  const hy = top + nodY
  const wood = mix(pal.path, "#6a4a28", 0.62)
  b.r(x - 0.42, top + 3.4, 0.85, 11.2, wood)
  b.r(x - 3.2, top + 5.2, 6.4, 0.7, wood)
  b.r(x - 4.2, top + 4.85, 1.4, 1.2, acc(pal, "#d8b45a"))
  b.r(x + 2.9, top + 4.85, 1.4, 1.2, acc(pal, "#d8b45a"))
  b.r(x - 2.0, top + 4.4, 4.0, 5.0, acc(pal, "#9a4436"))
  b.r(x - 2.0, top + 8.0, 4.0, 1.4, acc(pal, "#7d3428"))
  b.r(x - 1.35 + sway, hy + 1.8, 2.7, 2.7, acc(pal, "#e6d6a4", 0.34))
  b.r(x - 0.85 + sway, hy + 2.6, 0.5, 0.5, "#3a2a1a")
  b.r(x + 0.4 + sway, hy + 2.6, 0.5, 0.5, "#3a2a1a")
  b.r(x - 2.1 + sway, hy + 1.4, 4.2, 0.7, acc(pal, "#c8a458"))
  b.r(x - 1.0 + sway, hy + 0.45, 2.0, 1.05, acc(pal, "#dcbb6a", 0.3))
}

function drawOak(b: Brush, pal: Palette, t: number, season: Season, holiday: HolidayKind, now: number) {
  const shake = pulse("tree", now)
  const sway = Math.sin(t * 0.55) * 0.45 + (shake > 0 ? Math.sin(t * 16) * 1.4 * shake : 0)
  const cx = 68.5 + sway
  const bark = mix(pal.soilDark, "#2c1f18", 0.5)
  const barkLit = mix(pal.soilDark, "#6a5038", 0.34)

  b.oval(cx - 2, 117.6, 12.5, 3.0, mix(pal.grass, "#000000", 0.48), 0.22, 4)

  b.r(cx - 2.0, 88, 4.0, 29.2, bark)
  b.r(cx - 2.6, 106, 5.2, 11.4, bark)
  b.r(cx - 2.0, 88, 0.9, 29.2, barkLit, 0.72)
  b.r(cx - 0.5, 103.5, 1.1, 1.7, "#1f1510")
  b.r(cx - 3.8, 116.2, 3.2, 1.5, bark)
  b.r(cx + 0.6, 116.2, 3.2, 1.5, bark)

  // 饱满多团树冠
  b.oval(cx - 4, 83, 14.8, 10.0, pal.treeMid, 1, 8)
  b.oval(cx + 8, 79, 8.5, 7.2, pal.treeMid, 1, 6)
  b.oval(cx - 13.5, 81, 6.4, 5.8, pal.treeMid, 1, 5)
  b.oval(cx + 1.5, 91, 9.8, 4.8, pal.treeDark, 0.76, 4)
  b.oval(cx - 7.5, 79, 9.0, 6.2, pal.treeLit, 0.72, 5)
  b.oval(cx - 9.5, 76, 5.4, 2.8, pal.treeLit, 0.48, 3)

  // 枝头迷你木鸟屋
  b.r(cx - 8.2, 91.5, 0.3, 2.2, "#4a3220")
  b.r(cx - 9.4, 93.7, 2.6, 2.3, acc(pal, "#c89660", 0.38))
  b.r(cx - 9.8, 93.1, 3.4, 0.85, acc(pal, "#a84c3c", 0.38))
  b.r(cx - 8.4, 94.5, 0.75, 0.75, "#2b1c12")

  // 树梢栖息的小知更鸟
  const birdHop = Math.sin(t * 2.2 + 1.1) > 0.91 ? -0.75 : 0
  b.r(cx + 6.8, 72.0 + birdHop, 1.5, 1.15, acc(pal, "#5c4a3e", 0.4))
  b.r(cx + 6.8, 72.5 + birdHop, 1.0, 0.7, acc(pal, "#e26a4a", 0.44))
  b.r(cx + 8.1, 72.2 + birdHop, 0.45, 0.35, "#f2b844")

  if (season === "spring") {
    for (let i = 0; i < 16; i++) {
      const a = hash(i * 2.17) * Math.PI * 2
      const rr = 2.5 + hash(i * 5.53) * 11.5
      b.r(cx - 1 + Math.cos(a) * rr, 82 + Math.sin(a) * rr * 0.58, 0.8, 0.75, i % 2 === 0 ? "#ffd9e6" : "#fff2f7", 0.92)
    }
  } else if (season === "autumn") {
    for (let i = 0; i < 11; i++) {
      const a = hash(i * 3.71) * Math.PI * 2
      const rr = 3 + hash(i * 6.19) * 10.5
      b.r(cx - 1 + Math.cos(a) * rr, 81 + Math.sin(a) * rr * 0.58, 0.9, 0.8, i % 2 === 0 ? "#f0b848" : "#d8802a", 0.88)
    }
  } else if (season === "winter") {
    b.r(cx - 6.8, 72.5, 7.8, 1.3, acc(pal, "#e8f1f8", 0.64), 0.9)
    b.r(cx + 4.4, 70.6, 6.2, 1.2, acc(pal, "#e8f1f8", 0.64), 0.85)
    b.r(cx - 16.5, 76.4, 5.0, 1.1, acc(pal, "#e8f1f8", 0.6), 0.72)
  }

  if (pal.dark > 0.34) {
    const lamps: [number, number][] = [
      [cx - 8.5, 90.6],
      [cx - 1.5, 92.2],
      [cx + 5.5, 90.0],
    ]
    const lit = Math.min(1, (pal.dark - 0.3) * 1.4)
    for (let i = 0; i < lamps.length; i++) {
      const [lx, ly] = lamps[i]
      const pulseA = 0.85 + 0.15 * Math.sin(t * 2.2 + i * 1.8)
      b.r(lx - 0.4, ly - 0.4, 0.85, 0.85, "#ffe49e", lit * pulseA)
      b.glow(lx, ly, 3.8, 3.2, "#ffd178", 0.22 * lit * pulseA)
    }
  }

  if (holiday === "christmas") {
    const cols = ["#ff6868", "#ffe066", "#74d4ff", "#ff9be0"]
    for (let i = 0; i < 8; i++) {
      const a = hash(i * 4.1) * Math.PI * 2
      const rr = 3.5 + hash(i * 7.3) * 8.5
      const blink = 0.65 + 0.35 * Math.sin(t * 3.1 + i * 1.4)
      b.r(cx - 1 + Math.cos(a) * rr, 81 + Math.sin(a) * rr * 0.55, 0.95, 0.95, cols[i % cols.length], blink)
    }
    b.r(cx - 1.2, 69.8, 2.2, 0.7, "#ffe978", 0.98)
    b.r(cx - 0.45, 69.1, 0.7, 2.1, "#ffe978", 0.98)
  }

  if (shake > 0) {
    const leaf = season === "spring" ? "#ffd9e6" : season === "autumn" ? "#e0a03a" : season === "winter" ? "#e8f1f8" : "#8fbe62"
    for (let i = 0; i < 7; i++) {
      const pr = Math.min(1, (1 - shake) * 1.25 + i * 0.03)
      b.r(cx - 7 + hash(i * 3.31) * 14 + Math.sin(pr * 9 + i) * 2.0, 77 + pr * 28 + hash(i * 5.13) * 4, 0.95, 0.8, acc(pal, leaf, 0.3), 0.95 * (1 - pr * 0.55))
    }
  }
}

function drawBench(b: Brush, pal: Palette, season: Season, kind: WeatherKind) {
  const { x, y } = BENCH
  const wood = mix(pal.path, "#7a5332", 0.62)
  const woodDark = mix(wood, "#2a1b12", 0.45)
  b.r(x - 3.6, y - 0.3, 7.2, 0.85, woodDark, 0.32)
  b.r(x - 3.2, y - 2.6, 6.4, 0.9, wood)
  b.r(x - 3.2, y - 1.5, 6.4, 0.95, mix(wood, "#c49a6c", 0.3))
  b.r(x - 2.9, y - 0.6, 0.7, 1.3, woodDark)
  b.r(x + 2.2, y - 0.6, 0.7, 1.3, woodDark)
  if (season === "winter" || kind === "snow") {
    b.r(x - 3.1, y - 1.6, 6.2, 0.48, "#eaf3fa", 0.72)
  }
}

function drawGardenLamp(b: Brush, pal: Palette) {
  const { x, y } = LAMP
  const iron = "#343a44"
  b.r(x - 0.45, y - 7.4, 0.9, 7.6, iron)
  b.r(x - 1.2, y - 0.5, 2.4, 0.85, iron)
  b.r(x - 1.0, y - 8.4, 2.0, 1.2, "#464e5c")
  b.r(x - 0.75, y - 7.3, 1.5, 1.4, pal.dark > 0.22 ? "#ffe89e" : "#c8d6e0")
  if (pal.dark > 0.22) {
    const lit = Math.min(1, (pal.dark - 0.18) * 1.4)
    b.glow(x, y - 6.6, 6.2, 5.2, "#ffcf78", 0.3 * lit)
    b.oval(x, y + 0.4, 5.2, 1.6, "#ffcf78", 0.14 * lit, 3)
  }
}

/* ------------------------------------------------------------------ */
/* 四季花圃大摆件 / 野花草簇                                            */
/* ------------------------------------------------------------------ */

export function drawTuftsAndFlowers(b: Brush, pal: Palette, t: number, season: Season) {
  const fullW = b.xMax - b.xMin
  const count = Math.min(34, Math.round(18 + Math.max(0, fullW - 80) * 0.12))
  for (let i = 0; i < count; i++) {
    const x = b.xMin + 2 + hash(i * 3.3) * (fullW - 4)
    const y = 114 + hash(i * 7.1) * 52
    if (x > 37 && x < 63 && y > 116 && y < 141) continue
    if (x > 42 && x < 74 && y > 146) continue
    const sw = Math.sin(t * 1.3 + i * 0.8) * 0.45
    b.r(x, y, 0.55, 2.3, pal.grassDark)
    b.r(x + 0.7 + sw, y + 0.45, 0.55, 1.8, pal.grassDark)
    if (i % 4 === 0) b.r(x - 0.65, y + 0.9, 0.6, 1.1, pal.grassLit, 0.7)
  }
  const petals =
    season === "spring"
      ? ["#ffd0e2", "#fff2a8", "#e8c4ff", "#fff6fa"]
      : season === "autumn"
        ? ["#f2b84a", "#e48842", "#f6d88a", "#e6dac4"]
        : ["#f2e6a0", "#f0a8c0", "#b8e0ff", "#d8b0f0"]
  const bloom = season === "winter" ? 0 : season === "autumn" ? 9 : 15
  for (let i = 0; i < bloom; i++) {
    const x = b.xMin + 4 + hash(i * 5.7) * (fullW - 8)
    const y = 116 + hash(i * 9.3) * 50
    if (x > 37 && x < 63 && y > 116 && y < 141) continue
    if (x > 42 && x < 74 && y > 146) continue
    const sw = Math.sin(t * 1.1 + i) * 0.35
    b.r(x + sw, y, 0.5, 2.0, pal.grassDark)
    b.r(x - 0.6 + sw, y - 0.65, 1.65, 1.0, acc(pal, petals[i % petals.length], 0.34), 0.95)
  }
}

function drawSeasonProp(b: Brush, pal: Palette, t: number, season: Season) {
  const { x: px, y: py } = PROP_POS
  // 花圃低矮木围边
  const rail = mix(pal.path, pal.soilDark, 0.5)
  b.r(px - 6.0, py - 0.4, 12.0, 0.7, rail, 0.75)

  if (season === "spring") {
    const colors = ["#f07a9a", "#f2c24e", "#e8688a", "#f4e6a8"]
    for (let i = 0; i < 4; i++) {
      const x = px - 3.8 + i * 2.5
      const y = py - 4.2 + (i % 2) * 1.2
      const sw = Math.sin(t * 1.2 + i) * 0.32
      b.r(x + sw, y + 1.4, 0.55, 3.6, pal.grassDark)
      const c = acc(pal, colors[i], 0.34)
      b.r(x - 0.85 + sw, y - 0.5, 2.0, 2.0, c)
      b.r(x - 0.85 + sw, y - 0.9, 0.8, 0.8, mix(c, "#ffffff", 0.35))
    }
    return
  }
  if (season === "summer") {
    const heads: [number, number, number][] = [
      [px - 2.2, py - 10.2, 1],
      [px + 2.6, py - 8.2, 0.82],
    ]
    for (const [x, hy, s] of heads) {
      const sw = Math.sin(t * 1.1 + x) * 0.35
      b.r(x - 0.38 + sw, hy + 1.4 * s, 0.78, py - hy - 1.0, mix(pal.grassDark, "#4a7a2e", 0.55))
      b.r(x - 2.2 + sw, hy + 4.8, 2.2, 1.1, mix(pal.grass, "#3f6e28", 0.3))
      b.r(x + 0.9 + sw, hy + 6.8, 2.2, 1.1, mix(pal.grass, "#3f6e28", 0.3))
      const r = 2.4 * s
      b.oval(x + sw * 0.5, hy, r + 0.4, r + 0.4, acc(pal, "#f2c630", 0.32), 1, 5)
      b.r(x - 1.0 * s + sw * 0.3, hy - 1.0 * s, 2.0 * s, 2.0 * s, acc(pal, "#6a4a1e"))
    }
    return
  }
  if (season === "autumn") {
    const spots: [number, number, number][] = [
      [px - 2.6, py - 2.8, 1.15],
      [px + 1.6, py - 1.8, 0.95],
      [px - 0.2, py - 4.8, 0.8],
    ]
    for (const [x, y, s] of spots) {
      const w = 3.4 * s
      const h = 2.6 * s
      b.r(x - w / 2, y, w, h, acc(pal, "#d0711e"))
      b.r(x - w / 2, y, w, 0.6 * s, acc(pal, "#e8942e", 0.32))
      b.r(x - 0.2 * s, y - 0.7 * s, 0.55 * s, 0.8 * s, acc(pal, "#4f7a30"))
    }
    return
  }
  // 胖雪人
  b.oval(px, py - 1.4, 2.7, 2.2, "#eef5fa", 1, 5)
  b.oval(px, py - 5.2, 2.0, 1.8, "#f2f8fc", 1, 4)
  b.oval(px, py - 8.4, 1.45, 1.4, "#fbfdff", 1, 4)
  b.r(px - 0.75, py - 8.7, 0.45, 0.45, "#2a2a32")
  b.r(px + 0.35, py - 8.7, 0.45, 0.45, "#2a2a32")
  b.r(px - 0.1, py - 8.1, 1.0, 0.4, "#e8873a")
  b.r(px - 1.5, py - 7.1, 3.1, 0.8, "#c84a4a")
  b.r(px + 1.0, py - 6.6, 0.8, 1.6, "#b03c3c")
  b.r(px - 1.7, py - 9.9, 3.5, 0.5, "#3a3a48")
  b.r(px - 1.05, py - 11.8, 2.1, 1.9, "#3a3a48")
}

/* ------------------------------------------------------------------ */
/* 小动物家族：农舍小橘猫 + 母鸡与 2 只黄小鸡仔 + 蝴蝶/萤火虫           */
/* ------------------------------------------------------------------ */

function drawCat(b: Brush, pal: Palette, t: number, now: number) {
  const happy = pulse("cat", now) > 0
  const sleeping = pal.dark > 0.72 && !happy
  const fur = pal.dark > 0.7 ? "#9e6b44" : "#d88d48"
  const furLit = mix(fur, "#f8e2c4", 0.38)
  const x = 27.6
  const y = 114.2

  if (sleeping) {
    b.oval(x, y + 0.2, 2.3, 1.25, fur, 1, 3)
    b.r(x - 1.8, y - 0.6, 1.2, 0.9, furLit)
    b.r(x - 1.8, y - 1.1, 0.5, 0.5, fur)
    b.r(x - 1.1, y - 1.1, 0.5, 0.5, fur)
    if (Math.sin(t * 2) > 0) b.r(x + 0.2, y - 2.0, 0.6, 0.5, "#cfe2ff", 0.7)
    return
  }

  const blink = Math.sin(t * 1.45) > 0.93
  b.r(x - 1.4, y - 0.5, 3.5, 1.8, fur)
  b.r(x - 1.1, y - 0.2, 2.0, 1.0, furLit, 0.7)
  b.r(x - 2.5, y - 1.7, 1.7, 1.7, fur)
  b.r(x - 2.5, y - 2.4, 0.6, 0.8, fur)
  b.r(x - 1.4, y - 2.4, 0.6, 0.8, fur)
  if (!blink) {
    b.r(x - 2.2, y - 1.1, 0.45, 0.45, "#2b2218")
    b.r(x - 1.45, y - 1.1, 0.45, 0.45, "#2b2218")
  } else {
    b.r(x - 2.2, y - 1.0, 1.1, 0.25, "#2b2218")
  }
  const wag = Math.sin(t * (happy ? 5.5 : 1.5)) * (happy ? 0.9 : 0.45)
  b.r(x + 2.0, y + 0.1, 1.5, 0.5, fur)
  b.r(x + 3.3, y - 0.5 + wag * 0.4, 0.55, 1.4, fur)
  if (happy) {
    const hy = y - 4.4 - (1 - pulse("cat", now)) * 1.4
    b.r(x - 2.2, hy, 1.3, 0.9, "#ff6e8e", 0.95)
    b.r(x - 1.9, hy + 0.8, 0.7, 0.5, "#ff6e8e", 0.95)
  }
}

function drawChickenFamily(b: Brush, pal: Palette, t: number) {
  const focus = residents[0]
  const homeX = 38.5 + Math.sin(t * 0.13) * 4.5
  const homeY = 146.2
  const d = focus ? Math.hypot(focus.x - homeX, focus.y - homeY) : 99
  const orbit = Math.max(0, Math.min(1, (10 - d) / 4.2))
  const peck = orbit > 0.06 ? 0 : Math.sin(t * 2.5) > 0.82 ? 0.55 : 0
  const ox = focus ? focus.x + Math.cos(t * 1.7) * 4.8 : homeX
  const oy = focus ? focus.y + 1.2 + Math.sin(t * 1.7) * 1.5 : homeY
  const x = homeX + (ox - homeX) * orbit
  const y = homeY + (oy - 2 - homeY) * orbit + peck
  const white = acc(pal, "#f4f0e6", 0.32)

  // 圆滚滚母鸡
  b.r(x, y, 2.8, 2.0, white)
  b.r(x - 0.7, y + 0.3, 0.9, 1.3, mix(white, "#b0b4c0", 0.3))
  b.r(x + 2.1, y - 1.3, 1.6, 1.6, white)
  b.r(x + 2.4, y - 2.0, 1.0, 0.85, "#e05a4a")
  b.r(x + 3.7, y - 0.8 + peck * 0.4, 0.95, 0.45, "#e8a83a")
  b.r(x + 0.6, y + 2.0, 0.4, 1.0, "#e8a83a")
  b.r(x + 1.9, y + 2.0, 0.4, 1.0, "#e8a83a")

  // 两只跟屁虫小黄鸡仔
  for (let i = 0; i < 2; i++) {
    const cx = x - 2.9 - i * 2.5 + Math.sin(t * 2.1 + i * 1.5) * 0.45
    const cy = y + 1.0 + i * 0.5 + (Math.sin(t * 5.2 + i * 2.1) > 0.78 ? -0.45 : 0)
    b.r(cx, cy, 1.6, 1.3, acc(pal, "#ffe066", 0.38))
    b.r(cx + 1.4, cy + 0.3, 0.55, 0.35, "#e89a30")
    b.r(cx + 0.4, cy + 1.3, 0.3, 0.55, "#e89a30")
    b.r(cx + 1.0, cy + 1.3, 0.3, 0.55, "#e89a30")
  }
}

export function drawAmbientCritters(b: Brush, pal: Palette, t: number, season: Season, kind: WeatherKind) {
  // 白天晴/多云时的轻柔金色阳光微尘（春季混杂白色蒲公英绒毛）
  if (pal.dark < 0.38 && (kind === "clear" || kind === "cloudy")) {
    for (let i = 0; i < 7; i++) {
      const mx = 6 + hash(i * 3.9) * 68 + Math.sin(t * 0.4 + i * 1.7) * 3.5
      const my = 86 + ((hash(i * 7.1) * 70 + t * (1.2 + (i % 3) * 0.4)) % 70)
      const isFluff = season === "spring" && i < 3
      const a = 0.28 + 0.2 * Math.sin(t * 1.8 + i)
      b.r(mx, my, isFluff ? 0.95 : 0.65, isFluff ? 0.95 : 0.65, isFluff ? "#fffaf4" : "#fff2b6", a)
    }
  }

  if ((season === "spring" || season === "summer") && pal.dark < 0.45 && (kind === "clear" || kind === "cloudy")) {
    const cols = ["#ffd2e6", "#fff09e", "#c4eeff"]
    for (let i = 0; i < 3; i++) {
      const bx = 22 + hash(i * 4.3) * 38 + Math.sin(t * 0.85 + i * 2.1) * 7
      const by = 128 + hash(i * 6.7) * 20 + Math.cos(t * 1.15 + i * 1.9) * 4
      const flap = Math.sin(t * 9.5 + i * 2.4) > 0 ? 1.1 : 0.45
      b.r(bx - 0.5, by, flap, 0.6, cols[i], 0.9)
      b.r(bx + 0.3, by - 0.25, flap * 0.8, 0.55, cols[i], 0.85)
    }
  }

  const lvl = pal.fireflies * SEASON_FIREFLY[season]
  if (lvl < 0.05) return
  const n = Math.max(2, Math.round(9 * SEASON_FIREFLY[season]))
  for (let i = 0; i < n; i++) {
    const bx = -4 + hash(i * 2.71) * 88
    const by = 104 + hash(i * 5.93) * 56
    if (bx > 42 && bx < 74 && by > 146) continue
    const x = bx + Math.sin(t * 0.45 + i * 1.7) * 3.0
    const y = by + Math.cos(t * 0.33 + i * 2.3) * 2.4
    const a = lvl * (0.3 + 0.7 * Math.abs(Math.sin(t * 2.1 + i * 1.1)))
    b.r(x - 1.0, y - 0.9, 2.0, 1.8, "#c8f07a", a * 0.18)
    b.r(x - 0.4, y - 0.4, 0.85, 0.85, "#eaffa0", a)
  }

  const lead = residents[0]
  if (lead && lvl > 0.15) {
    for (let i = 0; i < 3; i++) {
      const a = t * 0.62 + i * 2.1
      const rr = 3.2 + i * 1.2 + Math.sin(t * 0.7 + i) * 0.65
      const x = lead.x + Math.cos(a) * rr
      const y = lead.y - 5.5 + Math.sin(a * 0.82) * rr * 0.6
      const al = lvl * (0.35 + 0.65 * Math.abs(Math.sin(t * 2.3 + i * 1.9)))
      b.r(x - 1.0, y - 0.9, 2.0, 1.8, "#c8f07a", al * 0.18)
      b.r(x - 0.4, y - 0.4, 0.85, 0.85, "#eaffa0", al)
    }
  }
}

export function drawSeasonParticles(b: Brush, pal: Palette, t: number, season: Season, kind: WeatherKind) {
  if (season !== "spring" && season !== "autumn") return
  if (kind === "storm") return
  const span = Math.max(88, b.xMax - b.xMin)
  const n = season === "spring" ? 18 : 14
  const fade = kind === "rain" || kind === "snow" ? 0.55 : 1
  for (let i = 0; i < n; i++) {
    const sp = (season === "spring" ? 6 : 9) + hash(i * 2.3) * 6.5
    const y = ((hash(i * 4.9) * 124 + t * sp) % 124) + 52
    const x = b.xMin + hash(i * 6.1) * span + Math.sin(t * 0.9 + i * 1.3) * (season === "spring" ? 3 : 4.2)
    const c =
      season === "spring"
        ? i % 3 === 0 ? "#ffd6e4" : i % 3 === 1 ? "#f7bdd2" : "#fff0f6"
        : ["#e8a840", "#c9762e", "#f0c860", "#a85a24"][i % 4]
    b.r(x, y, season === "spring" ? 0.95 : 1.15, 0.78, acc(pal, c, 0.22), 0.9 * fade)
  }
}

export function drawFrost(b: Brush, t: number) {
  const fullW = b.xMax - b.xMin + 4
  b.r(b.xMin - 2, 87, fullW, 88, "#dfeaf0", 0.08)
  for (let i = 0; i < 10; i++) {
    const x = b.xMin + 4 + hash(i * 3.7) * (fullW - 8)
    const y = 104 + hash(i * 7.9) * 60
    if (x > 36 && x < 62 && y > 116 && y < 142) continue
    b.r(x, y, 4.8 + hash(i * 2.1) * 8, 1.1, "#eef6fb", 0.15 + 0.05 * Math.sin(t * 0.4 + i))
  }
}

/* ------------------------------------------------------------------ */
/* Y-Sort 中景注册入口（农田 4 行作物逐行独立入队！）                   */
/* ------------------------------------------------------------------ */

export function pushWorldSortedItems(
  queue: SortedItem[],
  b: Brush,
  pal: Palette,
  t: number,
  now: number,
  season: Season,
  holiday: HolidayKind,
  kind: WeatherKind,
) {
  queue.push({ y: 111.5, draw: () => drawGardenShed(b, pal, t, season, kind) })
  queue.push({ y: 113.0, draw: () => drawHayAndBushes(b, pal, season, kind) })
  queue.push({ y: 115.5, draw: () => drawHouse(b, pal, t, season, holiday, kind) })
  queue.push({ y: 115.2, draw: () => drawCat(b, pal, t, now) })
  queue.push({ y: MAILBOX.y, draw: () => drawMailbox(b, pal, now) })
  queue.push({ y: 117.5, draw: () => drawOak(b, pal, t, season, holiday, now) })
  queue.push({ y: LAMP.y, draw: () => drawGardenLamp(b, pal) })
  queue.push({ y: BENCH.y, draw: () => drawBench(b, pal, season, kind) })

  // 农田 4 行作物逐行 Y-Sort：身后的作物画在角色前，身前的作物画在角色后！
  for (let i = 0; i < FIELD_ROWS.length; i++) {
    const rowY = FIELD_ROWS[i]
    queue.push({
      y: rowY,
      draw: () => drawFieldRow(b, pal, t, i, rowY, kind, season),
    })
  }
  queue.push({ y: FIELD.y + FIELD.h, draw: () => drawFieldTools(b, pal) })
  queue.push({ y: 126.5, draw: () => drawScarecrow(b, pal, t, now) })

  queue.push({ y: 128.8, draw: () => drawSignpost(b, pal) })
  queue.push({ y: WELL.y, draw: () => drawWell(b, pal, season, kind, now) })
  queue.push({ y: PROP_POS.y, draw: () => drawSeasonProp(b, pal, t, season) })
  queue.push({ y: CAMPFIRE.y, draw: () => drawCampfire(b, pal, t, season, kind) })
  queue.push({ y: 146.8, draw: () => drawLogSeat(b, pal, season, kind) })
  queue.push({ y: 147.2, draw: () => drawChickenFamily(b, pal, t) })
  queue.push({ y: 164.0, draw: () => drawForegroundLeft(b, pal, t, season, kind) })
  queue.push({ y: 164.5, draw: () => drawForegroundRight(b, pal, t, season, kind) })
}

/* ------------------------------------------------------------------ */
/* 互动点定义（全部对齐 v2.0.0 新坐标）                                 */
/* ------------------------------------------------------------------ */

export type SpotDef = { id: SpotId; x: number; y: number; r: number }

export const SPOTS: SpotDef[] = [
  { id: "house", x: 21.0, y: 116.8, r: 6.2 },
  { id: "cat", x: 27.8, y: 116.8, r: 4.5 },
  { id: "mailbox", x: MAILBOX.x, y: MAILBOX.y + 1.2, r: 4.2 },
  { id: "tree", x: 68.5, y: 118.2, r: 7.2 },
  { id: "bench", x: BENCH.x, y: BENCH.y + 1.2, r: 5.0 },
  { id: "field", x: 49.5, y: 129.0, r: 10.5 },
  { id: "scarecrow", x: 61.5, y: 128.0, r: 6.0 },
  { id: "well", x: WELL.x + 3.2, y: WELL.y + 0.8, r: 4.8 },
  { id: "prop", x: PROP_POS.x, y: PROP_POS.y + 0.8, r: 5.2 },
  { id: "campfire", x: CAMPFIRE.x, y: CAMPFIRE.y, r: 6.5 },
  { id: "chicken", x: 38.5, y: 146.5, r: 5.8 },
  { id: "dock", x: 45.5, y: 154.5, r: 4.8 },
  { id: "pond", x: 58.0, y: 155.0, r: 14.5 },
]
