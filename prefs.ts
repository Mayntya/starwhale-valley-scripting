/**
 * prefs.ts — 本地偏好持久化与轻触感封装
 *
 * 所有 Storage / HapticFeedback 调用均带安全兜底：
 * 在 Scripting 外（如 Node 自动化测试）会自动退化为内存默认值。
 */

export type AudioLevel = 0 | 1 | 2

export type FarmPrefs = {
  audioLevel: AudioLevel
  musicLevel: AudioLevel
  autoRoam: boolean
  haptics: boolean
}

export const DEFAULT_PREFS: FarmPrefs = {
  audioLevel: 1,
  musicLevel: 1,
  autoRoam: true,
  haptics: true,
}

const PREF_KEY = "starwhale_valley_prefs_v1"

const memoryStore: FarmPrefs = { ...DEFAULT_PREFS }

function clampLevel(v: unknown, fallback: AudioLevel): AudioLevel {
  if (v === 0 || v === 1 || v === 2) return v
  return fallback
}

function hasStorage(): boolean {
  return typeof Storage !== "undefined" && typeof Storage.get === "function" && typeof Storage.set === "function"
}

export function loadPrefs(): FarmPrefs {
  if (!hasStorage()) return { ...memoryStore }
  try {
    const raw = Storage.get<Partial<FarmPrefs>>(PREF_KEY)
    if (raw && typeof raw === "object") {
      memoryStore.audioLevel = clampLevel(raw.audioLevel, DEFAULT_PREFS.audioLevel)
      memoryStore.musicLevel = clampLevel(raw.musicLevel, DEFAULT_PREFS.musicLevel)
      memoryStore.autoRoam = typeof raw.autoRoam === "boolean" ? raw.autoRoam : DEFAULT_PREFS.autoRoam
      memoryStore.haptics = typeof raw.haptics === "boolean" ? raw.haptics : DEFAULT_PREFS.haptics
    }
  } catch {
    // 读取失败时安静回退到默认值
  }
  return { ...memoryStore }
}

export function savePref<K extends keyof FarmPrefs>(key: K, value: FarmPrefs[K]): void {
  memoryStore[key] = value
  if (!hasStorage()) return
  try {
    Storage.set(PREF_KEY, { ...memoryStore })
  } catch {
    // 写入失败不影响屏保运行
  }
}

export function triggerHaptic(kind: "light" | "soft" | "medium" = "soft"): void {
  if (!memoryStore.haptics) return
  if (typeof HapticFeedback === "undefined") return
  try {
    if (kind === "light" && typeof HapticFeedback.lightImpact === "function") {
      HapticFeedback.lightImpact()
    } else if (kind === "medium" && typeof HapticFeedback.mediumImpact === "function") {
      HapticFeedback.mediumImpact()
    } else if (typeof HapticFeedback.softImpact === "function") {
      HapticFeedback.softImpact()
    }
  } catch {
    // 非真机或无震动引擎时忽略
  }
}
