/**
 * amb.ts — 环境音合成（纯函数，不碰 AVAudio）
 *
 * 这个项目连声音都不带素材：全部当场算出来。
 * 五个能无缝循环的「层」+ 六个一次性音效，全是 Float32Array，
 * 采样率 22050、单声道 —— 配像素画够了，内存也省。
 *
 * 无缝循环的三条规矩（踩过坑）：
 *  1. 噪声类不能直接截断，得上交叉淡化，否则每圈「啪」一下；
 *  2. 滤波器要先跑一段「热身」再取数，否则开头从 0 爬上来，像漏气；
 *  3. 所有 LFO 频率必须是循环周期的整数倍，尾巴和头才对得上。
 */

export const SR = 22050

const TAU = Math.PI * 2

/** xorshift32：要确定性，每次生成的雨都得是同一场雨 */
function rng(seed: number): () => number {
  let s = seed >>> 0 || 1
  return () => {
    s ^= s << 13
    s >>>= 0
    s ^= s >> 17
    s ^= s << 5
    s >>>= 0
    return s / 4294967296
  }
}

function rmsOf(x: Float32Array): number {
  let sum = 0
  for (let i = 0; i < x.length; i++) sum += x[i] * x[i]
  return Math.sqrt(sum / x.length)
}

/** 按 RMS 归一：五层的响度基准一致，混音就只剩「谁该响一点」这条线 */
function normalize(x: Float32Array, target: number): Float32Array {
  const r = rmsOf(x)
  if (r > 1e-6) {
    const k = target / r
    for (let i = 0; i < x.length; i++) x[i] *= k
  }
  return clip(x, 0.98)
}

/** 一次性音效按峰值归一，免得雷鸣被 RMS 算成蚊子叫 */
function normalizePeak(x: Float32Array, peak: number): Float32Array {
  let m = 0
  for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i]))
  if (m > 1e-6) {
    const k = peak / m
    for (let i = 0; i < x.length; i++) x[i] *= k
  }
  return edgeFade(clip(x, 0.99), 0.0015, 0.006)
}

/** 两头各抹掉几毫秒：一次性音效要“从无到无”，不然起停那一下是咔嗒声 */
function edgeFade(x: Float32Array, inSec: number, outSec: number): Float32Array {
  const a = Math.max(1, Math.round(inSec * SR))
  const b = Math.max(1, Math.round(outSec * SR))
  const n = x.length
  for (let i = 0; i < Math.min(a, n); i++) x[i] *= i / a
  for (let i = 0; i < Math.min(b, n); i++) x[n - 1 - i] *= i / b
  return x
}

function clip(x: Float32Array, limit: number): Float32Array {
  let touched = false
  for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > limit) touched = true
  if (!touched) return x
  for (let i = 0; i < x.length; i++) {
    const v = x[i] / limit
    x[i] = limit * (v / (1 + Math.abs(v) * 0.35))
  }
  return x
}

/**
 * 把「多算了 fade 个样本」的长条交叉淡化成正好 n 个样本的循环。
 * src[n..] 是 src[0..] 的自然延续，所以淡完接缝处几乎等于什么都没发生。
 */
function loopMix(src: Float32Array, n: number, fade: number): Float32Array {
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) out[i] = src[i]
  for (let i = 0; i < fade; i++) {
    const a = i / fade // 头：由 0 爬到 1
    out[i] = src[i] * a + src[n + i] * (1 - a)
  }
  return out
}

/* ------------------------------------------------------------------ */
/* 五层环境音                                                          */
/* ------------------------------------------------------------------ */

/** 风：棕色噪声 → 三级低通 → 两个正弦阵风。晴天很轻，雷雨会重 */
export function wind(): Float32Array {
  const n = Math.round(8 * SR)
  const fade = Math.round(0.5 * SR)
  const warm = SR * 2 // 热身，不进结果
  const r = rng(0x51ed)
  const raw = new Float32Array(n + fade)
  let b = 0
  let l1 = 0
  let l2 = 0
  let l3 = 0
  for (let i = -warm; i < n + fade; i++) {
    const w = r() * 2 - 1
    b = (b + 0.018 * w) / 1.018
    l1 += 0.09 * (b - l1)
    l2 += 0.035 * (l1 - l2)
    l3 += 0.012 * (l2 - l3)
    if (i < 0) continue
    const u = (i % n) / n
    const gust = 0.5 + 0.5 * Math.sin(TAU * 2 * u + 0.4) * (0.65 + 0.35 * Math.sin(TAU * 5 * u))
    raw[i] = l3 * gust
  }
  return normalize(loopMix(raw, n, fade), 0.085)
}

/**
 * 雨：要的是「有条不紊的喔啦啦」，不是电视噪点。
 *  - 主体：白噪声走**三级**低通（每级 ~770Hz），3k 以上几乎没东西，没有嘶噪；
 *  - 体感：极慢一阶低通叠出雨的「厚」，像远处一片雨幕；
 *  - 雨点：极稀疏、极轻的「噗」（低通噪声慢起包），不是密集高频嗒声；
 *  - 眉檐滴水：偶尔一颗下滑的水珠，给安静里添一点生气。
 * 起伏只有一个 ±17% 的慢涌，不做快调制 —— 快调制就是噪点的来源。
 */
export function rain(): Float32Array {
  const n = Math.round(8 * SR)
  const fade = Math.round(0.6 * SR)
  const warm = SR * 2
  const r = rng(0x7a13)
  const raw = new Float32Array(n + fade)
  let lo1 = 0
  let lo2 = 0
  let hi1 = 0
  let hi2 = 0
  let hp = 0
  for (let i = -warm; i < n + fade; i++) {
    const w = r() * 2 - 1
    // 雨底：两极点低通到约 650Hz —— 远景里「正在下雨」的那一片
    lo1 += 0.19 * (w - lo1)
    lo2 += 0.19 * (lo1 - lo2)
    // 湿润的中频带：300Hz 到 1kHz 之间那片「喔啦啦」，不往高频爬
    // （高频一片密集小瞬态 = 下油锅；雨的听感重心在中频）
    hp += 0.085 * (w - hp)
    const band = w - hp
    hi1 += 0.30 * (band - hi1)
    hi2 += 0.30 * (hi1 - hi2)
    if (i < 0) continue
    const u = (i % n) / n
    // 极浅的呼吸（±7%）：再深就变成风的涌了
    const swell = 1 + 0.05 * Math.sin(TAU * u + 0.7) + 0.025 * Math.sin(TAU * 3 * u + 2.1)
    raw[i] = (lo2 * 1.2 + hi2 * 0.55) * swell
  }

  // 雨点两群（关键在「不要炸」）：
  //   瓦面闷点 —— 每秒 16 粒，700–1600Hz，30–50ms 就衰，慢得能彼此叠起来成一层「哗」
  //   近处跳点 —— 每秒 5 粒，响度差很大，落在耳边
  // 颗数一多、频率一高、尾巴一短，就会变成油锅。宁可偏闷。
  const grain = (fc: number, q: number, len: number, atk: number) => {
    const buf = new Float32Array(Math.round(len * SR))
    const f = 2 * Math.sin((Math.PI * fc) / SR)
    let low = 0
    let bd = 0
    for (let j = 0; j < buf.length; j++) {
      const x = r() * 2 - 1
      const high = x - low - (1 / q) * bd
      bd += f * high
      low += f * bd
      buf[j] = bd * Math.min(1, j / (SR * atk)) * Math.exp(-j / (buf.length * 0.3))
    }
    return buf
  }
  const sprinkle = (pats: Float32Array[], count: number, lo: number, hi: number) => {
    for (let k = 0; k < count; k++) {
      const at = Math.floor(r() * n)
      const pt = pats[(r() * pats.length) | 0]
      const amp = lo + r() * (hi - lo)
      for (let j = 0; j < pt.length; j++) {
        // 越过 n 的部分落在交叉淡化区里，等于自然绕回开头，接缝不会断
        if (at + j < raw.length) raw[at + j] += pt[j] * amp
      }
    }
  }
  const drum = [grain(700, 5, 0.05, 0.006), grain(1100, 5, 0.042, 0.005), grain(1600, 4.5, 0.034, 0.005)]
  sprinkle(drum, 8 * 16, 0.07, 0.2)
  const near = [grain(900, 6, 0.075, 0.006), grain(1300, 6, 0.065, 0.006), grain(1800, 5, 0.055, 0.005)]
  sprinkle(near, 8 * 5, 0.3, 1)

  // 屋檐滴水：几颗下滑水珠，比任何噪声都更像「雨打屋檐」
  for (let k = 0; k < 8; k++) {
    const at = Math.floor(r() * (n - SR * 0.4))
    const f0 = 1050 + r() * 600
    const len = Math.round(SR * 0.16)
    let ph = 0
    for (let j = 0; j < len; j++) {
      const t = j / len
      const f = f0 * (1 - 0.42 * t)
      ph += (TAU * f) / SR
      const e = Math.min(1, j / (SR * 0.003)) * Math.exp(-4.2 * t) * 0.06
      raw[at + j] += Math.sin(ph) * e
    }
  }

  return normalize(loopMix(raw, n, fade), 0.1)
}

/** 雪/雾：更低更闷的一层底噪，两拍一次的缓慢起伏。它不是「声音」，是「安静的形状」 */
export function hush(): Float32Array {
  const n = Math.round(8 * SR)
  const fade = Math.round(0.6 * SR)
  const warm = SR * 3
  const r = rng(0x2b71)
  const raw = new Float32Array(n + fade)
  let l1 = 0
  let l2 = 0
  let l3 = 0
  for (let i = -warm; i < n + fade; i++) {
    const w = r() * 2 - 1
    // 三级一阶低通：截止约 400 / 130 / 50Hz，-18dB/oct 把「嘶」压掉，只留一口气
    l1 += 0.055 * (w - l1)
    l2 += 0.018 * (l1 - l2)
    l3 += 0.007 * (l2 - l3)
    if (i < 0) continue
    const u = (i % n) / n
    const swell = 0.34 + 0.66 * (0.5 + 0.5 * Math.sin(TAU * 2 * u - 1.1))
    raw[i] = (l2 * 0.9 + l3 * 2.2) * swell
  }
  return normalize(loopMix(raw, n, fade), 0.06)
}

/** 鸟：一簇一簇的短促滑音，带一点泛音和更远的一声回声 */
export function birds(): Float32Array {
  const dur = 12
  const out = new Float32Array(Math.round(dur * SR))
  const r = rng(0x9c35)
  const N = out.length

  const chirp = (t0: number, f0: number, f1: number, len: number, amp: number, harm: number) => {
    const start = Math.floor(t0 * SR)
    const count = Math.floor(len * SR)
    let ph = 0
    let ph2 = 0
    for (let j = 0; j < count; j++) {
      const u = j / count
      const f = f0 + (f1 - f0) * u
      ph += (TAU * f) / SR
      ph2 += (TAU * f * 1.87) / SR
      const e = Math.min(1, j / (SR * 0.006)) * Math.exp(-3.1 * u) * amp
      const i = start + j
      if (i >= 0 && i < N) out[i] += (Math.sin(ph) + harm * Math.sin(ph2)) * e
    }
  }

  // 12 秒里疏疏落落几声，每簇 1-2 声；头尾留白，循环处本来就是静的
  let t = 0.6
  while (t < dur - 2.2) {
    const bunch = 1 + Math.floor(r() * 2)
    const base = 2150 + r() * 950
    const down = r() < 0.3
    for (let b = 0; b < bunch; b++) {
      const f1 = down ? base - 850 : base + 1150
      chirp(t + b * (0.13 + r() * 0.07), base, f1, 0.065 + r() * 0.06, 0.55, 0.32)
    }
    // 回声：稍晚、更轻、低一点，像山谷里那一面墙
    chirp(t + 0.17 + r() * 0.08, base * 0.97, base * 1.08, 0.085, 0.11, 0.25)
    t += 2.8 + r() * 2.8
  }
  return normalize(out, 0.046)
}

/** 虫：两条蟋蟀错拍，几乎纯音的三连脉冲。夏天夜里最响，冬天一只都没有 */
export function crickets(): Float32Array {
  const out = new Float32Array(Math.round(6 * SR))
  const r = rng(0x4d21)
  const N = out.length

  const burst = (t0: number, f: number, amp: number) => {
    for (let p = 0; p < 3; p++) {
      const s = Math.floor((t0 + p * 0.055) * SR)
      const count = Math.floor(0.026 * SR)
      for (let j = 0; j < count; j++) {
        const e = Math.min(1, j / (SR * 0.002)) * Math.exp(-j / (count * 0.42))
        const i = s + j
        if (i >= 0 && i < N) out[i] += Math.sin((TAU * f * j) / SR) * amp * e
      }
    }
  }

  // 6 秒六叫，间隔拉长到一秒以上 —— 像远处那两只，不是耳边那两只
  for (let k = 0; k < 6; k++) {
    const t0 = k * 1 + r() * 0.12
    burst(t0, 4390 + r() * 110, 0.42)
    burst(t0 + 0.21, 3940 + r() * 90, 0.26)
  }
  return normalize(out, 0.04)
}

/* ------------------------------------------------------------------ */
/* 一次性音效                                                          */
/* ------------------------------------------------------------------ */

/** 脚步：一个 95Hz 的低频顿 + 一小撮摩擦，踩在土地上就是这种闷响 */
export function step(): Float32Array {
  const out = new Float32Array(Math.round(0.13 * SR))
  const r = rng(0x31a7)
  const N = out.length
  let lp = 0
  for (let i = 0; i < N; i++) {
    const t = i / SR
    const w = r() * 2 - 1
    lp += 0.25 * (w - lp)
    const thump = Math.sin(TAU * 95 * t) * Math.exp(-t * 36)
    const grit = lp * Math.exp(-t * 62)
    out[i] = thump * 0.5 + grit * 1.15
  }
  return normalizePeak(out, 0.42)
}

/** 涟漪：一捧水声 + 三个气泡，气泡音高往上走，像水面张力崩掉那一下 */
export function splash(): Float32Array {
  const out = new Float32Array(Math.round(0.5 * SR))
  const r = rng(0x7b31)
  const N = out.length
  let lp = 0
  for (let i = 0; i < N; i++) {
    const t = i / SR
    const w = r() * 2 - 1
    lp += 0.6 * (w - lp)
    out[i] = (w - lp) * Math.exp(-t * 22) * 1.1
  }
  const bubbles: [number, number, number][] = [
    [0.055, 780, 0.5],
    [0.145, 1120, 0.36],
    [0.255, 900, 0.24],
  ]
  for (const [at, f0, amp] of bubbles) {
    const s = Math.floor(at * SR)
    const count = Math.floor(0.05 * SR)
    let ph = 0
    for (let j = 0; j < count; j++) {
      const u = j / count
      ph += (TAU * (f0 * (1 + 0.6 * u))) / SR
      const e = Math.min(1, j / (SR * 0.003)) * Math.exp(-3 * u) * amp
      if (s + j < N) out[s + j] += Math.sin(ph) * e
    }
  }
  return normalizePeak(out, 0.45)
}

/** 鸡叫：两短声，带二三次谐波的「咯咯」，最后咽回去 */
export function cluck(): Float32Array {
  const out = new Float32Array(Math.round(0.42 * SR))
  const N = out.length
  const voice = (t0: number, f0: number, f1: number, amp: number) => {
    const s = Math.floor(t0 * SR)
    const count = Math.floor(0.095 * SR)
    let ph = 0
    for (let j = 0; j < count; j++) {
      const u = j / count
      ph += (TAU * (f0 + (f1 - f0) * u)) / SR
      const e = Math.min(1, j / (SR * 0.004)) * Math.exp(-3.4 * u) * amp
      if (s + j < N) {
        out[s + j] += (Math.sin(ph) + 0.42 * Math.sin(2 * ph) + 0.18 * Math.sin(3 * ph)) * e
      }
    }
  }
  voice(0.012, 730, 520, 0.6)
  voice(0.165, 650, 455, 0.4)
  return normalizePeak(out, 0.4)
}

/** 敲门/木响：给农舍和稻草人用，一把干木头 */
export function knock(): Float32Array {
  const out = new Float32Array(Math.round(0.22 * SR))
  const r = rng(0x5c11)
  const N = out.length
  let lp = 0
  for (let i = 0; i < N; i++) {
    const t = i / SR
    const w = r() * 2 - 1
    lp += 0.35 * (w - lp)
    const body = Math.sin(TAU * 220 * t) * Math.exp(-t * 42)
    const crack = lp * Math.exp(-t * 120)
    out[i] = body * 0.6 + crack * 0.9
  }
  return normalizePeak(out, 0.38)
}

/** 树摇/草叶：四下断续的沙沙，像有东西从枝叶里被抖出去 */
export function rustle(): Float32Array {
  const out = new Float32Array(Math.round(0.65 * SR))
  const r = rng(0x2f9b)
  const N = out.length
  let lp = 0
  let lp2 = 0
  for (let i = 0; i < N; i++) {
    const t = i / SR
    const w = r() * 2 - 1
    lp += 0.45 * (w - lp)
    lp2 += 0.12 * (w - lp2)
    const band = lp - lp2
    const env =
      Math.exp(-Math.pow((t - 0.03) * 22, 2)) +
      0.7 * Math.exp(-Math.pow((t - 0.17) * 26, 2)) +
      0.45 * Math.exp(-Math.pow((t - 0.33) * 30, 2)) +
      0.25 * Math.exp(-Math.pow((t - 0.47) * 34, 2))
    out[i] = band * env * 2.4
  }
  return normalizePeak(out, 0.34)
}

/** 雷：远雷，不是炸雷。一个鼓包 + 一条单调长衰减，不做「回声」 */
export function thunder(): Float32Array {
  // 「厚」不是低频堆出来的，是「慢起音 + 长尾巴 + 中低频实心」。
  // 快起音 = 脆，高频瞬态 = 脆；所以主击改成 50ms 慢起音，裂声只留一丝。
  // 体 = 180Hz 两极点（胸腔感）；厚 = 150–500Hz + 700Hz（小喇叭真正推得动的段）；裂 = 1kHz 高通（只占一丝）
  // 一次雷只能有【一个】鼓包：以前在 1.0 / 2.5 / 4.0 秒各放一个，听感就是「回声」重复三遍。
  const DUR = 4.0
  const out = new Float32Array(Math.round(DUR * SR))
  const r = rng(0x11e7)
  const N = out.length
  let b1 = 0
  let b2 = 0
  let m1 = 0
  let m1b = 0
  let m2 = 0
  let lhp = 0
  let hp = 0
  for (let i = 0; i < N; i++) {
    const t = i / SR
    const w = r() * 2 - 1
    b1 += 0.05 * (w - b1)
    b2 += 0.05 * (b1 - b2)
    m1 += 0.19 * (w - m1)
    m1b += 0.19 * (m1 - m1b)
    // 「胸口的重量」：150–500Hz 带通。小喇叭推得动，而且人耳把这一段读成「厚」
    lhp += 0.043 * (w - lhp)
    m2 += 0.14 * (w - lhp - m2)
    hp += 0.3 * (w - hp)
    const crack = w - hp

    // 主击：50ms 慢起音 + 单调长衰减（时间常数 1.05s）
    const atk = Math.min(1, t / 0.05)
    // 极浅的单向慢起伏：让尾巴有点「滚」的质感，但不成脉冲
    const swell = 0.9 + 0.1 * Math.sin(TAU * 0.8 * t + 0.6)
    const env = atk * Math.exp(-t * 0.95) * swell
    const edge = 0.16 * Math.exp(-t * 18) * atk
    out[i] = b2 * env * 1.9 + m1b * env * 2.6 + m2 * env * 3.4 + crack * edge * 0.25
  }

  // 尾巴 0.6s 收干净：闪电密的时候雷会连着来，硬切在最后一个样本上会“咕”一声
  const fadeLen = Math.round(0.6 * SR)
  for (let i = N - fadeLen; i < N; i++) {
    const q = (N - i) / fadeLen
    out[i] *= q * q
  }

  // 归一化看「中频能量」而不是峰：低频在手机外放上根本推不出声，
  // 按峰值归一就会得到“看着 0.6、听着没有”的雷
  let lp = 0
  let e = 0
  let peak = 0
  for (let i = 0; i < N; i++) {
    lp += 0.06 * (out[i] - lp)
    const h = out[i] - lp
    e += h * h
    const a = Math.abs(out[i])
    if (a > peak) peak = a
  }
  const midRms = Math.sqrt(e / N) || 1e-9
  let k = 0.095 / midRms
  if (peak * k > 0.78) k = 0.78 / peak
  for (let i = 0; i < N; i++) out[i] *= k
  return out
}

/* ------------------------------------------------------------------ */
/* 混音表：什么时刻、什么天气，哪一层该响                              */
/* ------------------------------------------------------------------ */

export type AmbMix = {
  wind: number
  birds: number
  crickets: number
  rain: number
  hush: number
}

export type AmbWeather = "clear" | "cloudy" | "rain" | "storm" | "snow" | "fog"
export type AmbSeason = "spring" | "summer" | "autumn" | "winter"

/** 白天程度：6 点醒、18 点困，两头各留两小时过渡 */
function daylight(hour: number): number {
  if (hour < 4 || hour > 21) return 0
  if (hour < 7) return (hour - 4) / 3
  if (hour > 18) return (21 - hour) / 3
  return 1
}

const BIRD_SEASON: Record<AmbSeason, number> = { spring: 1, summer: 0.85, autumn: 0.5, winter: 0.18 }
const CRICKET_SEASON: Record<AmbSeason, number> = { spring: 0.55, summer: 1, autumn: 0.8, winter: 0 }

/**
 * 输出的是「层权重」，不是最终音量 —— 真实音量 = 权重 × 层增益 × 主音量。
 * 想整体调小就动 audio.ts 里的 GAIN，想改口味就动这里。
 */
export function mixFor(hour: number, weather: AmbWeather, season: AmbSeason): AmbMix {
  const day = daylight(hour)
  const night = 1 - day

  // 天气会压掉「能听见小鸟」这件事：下雨天鸟是不叫的
  const openAir = weather === "clear" ? 1 : weather === "cloudy" ? 0.75 : weather === "fog" ? 0.5 : 0.12
  const wet = weather === "rain" ? 0.85 : weather === "storm" ? 1 : 0
  const still = weather === "snow" ? 0.5 : weather === "fog" ? 0.32 : 0

  const windPush =
    (weather === "storm" ? 0.42 : weather === "cloudy" ? 0.14 : weather === "snow" ? 0.16 : weather === "rain" ? 0.1 : 0) +
    (season === "winter" ? 0.14 : 0)

  return {
    wind: 0.34 + windPush,
    birds: day * openAir * (0.55 + 0.45 * BIRD_SEASON[season]),
    crickets: night * (weather === "clear" || weather === "fog" ? 1 : 0.45) * (0.35 + 0.65 * CRICKET_SEASON[season]),
    rain: wet,
    hush: still,
  }
}

/** 五层的名字和生成器，顺序即创建顺序 */
export const LAYERS = ["wind", "birds", "crickets", "rain", "hush"] as const
export type LayerName = (typeof LAYERS)[number]

export const GEN: Record<LayerName, () => Float32Array> = {
  wind,
  birds,
  crickets,
  rain,
  hush,
}

/** 一次性音效：扩展材质脚步声、小猫呼噜、星星叮咚、水滴与烟花 */
export function stepGrass(): Float32Array {
  const out = new Float32Array(Math.round(0.14 * SR))
  const r = rng(0x41b2)
  let lp = 0
  let lp2 = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / SR
    const w = r() * 2 - 1
    lp += 0.36 * (w - lp)
    lp2 += 0.08 * (w - lp2)
    out[i] = (lp - lp2) * Math.exp(-t * 42) * 1.4 + Math.sin(TAU * 75 * t) * Math.exp(-t * 48) * 0.28
  }
  return normalizePeak(out, 0.32)
}

export function stepStone(): Float32Array {
  const out = new Float32Array(Math.round(0.09 * SR))
  const r = rng(0x62c4)
  let lp = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / SR
    const w = r() * 2 - 1
    lp += 0.55 * (w - lp)
    out[i] = Math.sin(TAU * 340 * t) * Math.exp(-t * 85) * 0.55 + lp * Math.exp(-t * 140) * 0.8
  }
  return normalizePeak(out, 0.34)
}

export function stepSnow(): Float32Array {
  const out = new Float32Array(Math.round(0.18 * SR))
  const r = rng(0x73d6)
  let lp = 0
  let hp = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / SR
    const w = r() * 2 - 1
    lp += 0.48 * (w - lp)
    hp += 0.14 * (lp - hp)
    const crunch = (lp - hp) * (0.7 + 0.3 * Math.sin(TAU * 28 * t))
    const env = Math.min(1, t / 0.025) * Math.exp(-t * 22)
    out[i] = crunch * env * 1.9
  }
  return normalizePeak(out, 0.34)
}

export function stepWood(): Float32Array {
  const out = new Float32Array(Math.round(0.12 * SR))
  for (let i = 0; i < out.length; i++) {
    const t = i / SR
    out[i] =
      Math.sin(TAU * 155 * t) * Math.exp(-t * 38) * 0.72 +
      Math.sin(TAU * 295 * t) * Math.exp(-t * 58) * 0.32
  }
  return normalizePeak(out, 0.4)
}

/** 小猫满足的软糯轻呼噜 / 小喵 */
export function purr(): Float32Array {
  const out = new Float32Array(Math.round(0.62 * SR))
  let ph = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / SR
    const f = 26 + 3 * Math.sin(TAU * 2.2 * t)
    ph += (TAU * f) / SR
    const rumble = (Math.sin(ph) + 0.45 * Math.sin(ph * 2)) * (0.6 + 0.4 * Math.sin(TAU * 1.6 * t))
    const env = Math.min(1, t / 0.08) * Math.exp(-t * 2.4)
    let meow = 0
    if (t > 0.06 && t < 0.34) {
      const u = (t - 0.06) / 0.28
      const mf = 520 + 210 * Math.sin(Math.PI * u)
      const me = Math.sin(Math.PI * u) * 0.48
      meow = (Math.sin(TAU * mf * (t - 0.06)) + 0.25 * Math.sin(TAU * mf * 2 * (t - 0.06))) * me
    }
    out[i] = rumble * env * 0.52 + meow
  }
  return normalizePeak(out, 0.36)
}

/** 摸头 / 许愿流星时的温柔星光叮咚三音和弦 */
export function chime(): Float32Array {
  const out = new Float32Array(Math.round(0.95 * SR))
  const notes: [number, number, number][] = [
    [0.0, 1046.5, 0.45], // C6
    [0.085, 1318.5, 0.42], // E6
    [0.175, 1568.0, 0.5], // G6
  ]
  for (const [at, f, amp] of notes) {
    const s = Math.floor(at * SR)
    const len = Math.min(out.length - s, Math.round(0.75 * SR))
    for (let j = 0; j < len; j++) {
      const t = j / SR
      const e = Math.min(1, t / 0.004) * Math.exp(-t * 4.8) * amp
      out[s + j] += (Math.sin(TAU * f * t) + 0.24 * Math.sin(TAU * f * 2.756 * t) * Math.exp(-t * 9)) * e
    }
  }
  return normalizePeak(out, 0.34)
}

/** 清脆小水滴声 */
export function waterPlop(): Float32Array {
  const out = new Float32Array(Math.round(0.24 * SR))
  let ph = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / SR
    const u = t / 0.24
    const f = 520 + 680 * u * u
    ph += (TAU * f) / SR
    out[i] = Math.sin(ph) * Math.min(1, t / 0.004) * Math.exp(-t * 18)
  }
  return normalizePeak(out, 0.34)
}

/** 跨年远空柔和像素烟花绽放声 */
export function firework(): Float32Array {
  const out = new Float32Array(Math.round(0.9 * SR))
  const r = rng(0x9a4f)
  let lp = 0
  let lp2 = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / SR
    const w = r() * 2 - 1
    lp += 0.26 * (w - lp)
    lp2 += 0.06 * (w - lp2)
    const pop = Math.sin(TAU * 125 * t) * Math.exp(-t * 18) * 0.48
    const sparkle = (lp - lp2) * Math.exp(-t * 4.6) * 0.9
    out[i] = (pop + sparkle) * Math.min(1, t / 0.008)
  }
  return normalizePeak(out, 0.3)
}

export const SFX = [
  "step",
  "stepGrass",
  "stepStone",
  "stepSnow",
  "stepWood",
  "splash",
  "waterPlop",
  "cluck",
  "purr",
  "knock",
  "rustle",
  "chime",
  "thunder",
  "firework",
] as const
export type SfxName = (typeof SFX)[number]

export const SFX_GEN: Record<SfxName, () => Float32Array> = {
  step,
  stepGrass,
  stepStone,
  stepSnow,
  stepWood,
  splash,
  waterPlop,
  cluck,
  purr,
  knock,
  rustle,
  chime,
  thunder,
  firework,
}
