/**
 * residents.ts — 多角色自主生活状态机与交互中心（v2.0.0 全新坐标）
 */

import {
  BENCH,
  CAMPFIRE,
  DOCK,
  FIELD,
  MAILBOX,
  PROP_POS,
  WELL,
  clampWalkable,
  isUnderEaves,
  terrainAt,
  type TerrainKind,
} from "./canvas-brush"
import { ACTIVE_CHARACTERS, type CharacterDef, type SpotId } from "./characters"
import type { Season } from "./season"
import type { WeatherKind } from "./theme"

export type { SpotId }

export type BubbleKind =
  | ""
  | "heart"
  | "note"
  | "star"
  | "zzz"
  | "sparkle"
  | "water"
  | "exclamation"
  | "wave"

export type ResidentAnim = "idle" | "walk" | "wave" | "jump" | "doze"

export type ResidentActivity =
  | "idle"
  | "roam"
  | "watch_water"
  | "nap"
  | "pet_cat"
  | "play_chicken"
  | "warm_fire"
  | "stroll_spot"
  | "shelter"
  | "wave_viewer"
  | "stargaze"

export type ResidentState = {
  def: CharacterDef
  x: number
  y: number
  tx: number
  ty: number
  face: 1 | -1
  moving: boolean
  step: number
  anim: ResidentAnim
  animUntil: number
  activity: ResidentActivity
  pendingSpot: SpotId | ""
  nextAiAt: number
  userHoldUntil: number
  reactKind: SpotId | ""
  reactT0: number
  reactDur: number
  cool: number
  bubble: BubbleKind
  bubbleUntil: number
  note: string
  noteUntil: number
  liveNote: string
  petStreak: number
  lastPetAt: number
  holdingUmbrella: boolean
  socialCool: number
  breathPhase: number
}

export type ResidentUpdateCtx = {
  hour: number
  season: Season
  weather: WeatherKind
  autoRoam: boolean
  hasMeteor: boolean
}

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]
}

function makeResident(def: CharacterDef): ResidentState {
  return {
    def,
    x: def.spawn.x,
    y: def.spawn.y,
    tx: def.spawn.x,
    ty: def.spawn.y,
    face: 1,
    moving: false,
    step: 0,
    anim: "idle",
    animUntil: 0,
    activity: "idle",
    pendingSpot: "",
    nextAiAt: 2.2,
    userHoldUntil: 0,
    reactKind: "",
    reactT0: 0,
    reactDur: 2.4,
    cool: 0,
    bubble: "",
    bubbleUntil: 0,
    note: "",
    noteUntil: 0,
    liveNote: "",
    petStreak: 0,
    lastPetAt: -100,
    holdingUmbrella: false,
    socialCool: 0,
    breathPhase: Math.random() * Math.PI * 2,
  }
}

export const residents: ResidentState[] = ACTIVE_CHARACTERS.map(makeResident)

export function primaryResident(): ResidentState {
  return residents[0]
}

/* ------------------------------------------------------------------ */
/* 回调钩子                                                            */
/* ------------------------------------------------------------------ */

let stepHook: ((terrain: TerrainKind) => void) | null = null
let spotHook: ((id: SpotId, r: ResidentState) => void) | null = null
let petHook: ((r: ResidentState, isStreak: boolean) => void) | null = null

export function onFootstep(fn: ((terrain: TerrainKind) => void) | null) {
  stepHook = fn
}

export function onSpotTouch(fn: ((id: SpotId, r: ResidentState) => void) | null) {
  spotHook = fn
}

export function onPet(fn: ((r: ResidentState, isStreak: boolean) => void) | null) {
  petHook = fn
}

export function emitSpotTouch(id: SpotId, r: ResidentState = primaryResident()) {
  spotHook?.(id, r)
}

/* ------------------------------------------------------------------ */
/* 说话、气泡与动作工具                                                */
/* ------------------------------------------------------------------ */

export function say(r: ResidentState, text: string, now: number, dur = 3.6) {
  r.note = text
  r.noteUntil = now + dur
  r.liveNote = text
}

export function showBubble(r: ResidentState, kind: BubbleKind, now: number, dur = 2.8) {
  r.bubble = kind
  r.bubbleUntil = now + dur
}

export function setAnim(r: ResidentState, anim: ResidentAnim, now: number, dur: number) {
  r.anim = anim
  r.animUntil = now + dur
}

export function triggerSpotReaction(
  r: ResidentState,
  id: SpotId,
  now: number,
  text: string,
  dur = 2.6,
  bubble: BubbleKind = "",
): boolean {
  if (r.cool > 0) return false
  r.reactKind = id
  r.reactT0 = now
  r.reactDur = dur
  r.cool = 4.2
  if (id === "chicken" || id === "pond") setAnim(r, "jump", now, Math.min(1.4, dur))
  else if (id === "bench") setAnim(r, "doze", now, Math.max(4.5, dur))
  else setAnim(r, "wave", now, Math.min(1.8, dur))
  if (bubble) showBubble(r, bubble, now, Math.max(2.2, dur))
  say(r, text, now, 3.8)
  return true
}

export function pulse(id: SpotId, now: number): number {
  let maxK = 0
  for (const r of residents) {
    if (r.reactKind !== id) continue
    const k = (now - r.reactT0) / r.reactDur
    if (k < 1 && 1 - k > maxK) maxK = 1 - k
  }
  return maxK
}

export function currentLiveNote(): string {
  for (const r of residents) {
    if (r.liveNote !== "") return r.liveNote
  }
  return ""
}

/* ------------------------------------------------------------------ */
/* 用户直接交互                                                        */
/* ------------------------------------------------------------------ */

export function hitTestResident(wx: number, wy: number): ResidentState | null {
  for (let i = residents.length - 1; i >= 0; i--) {
    const r = residents[i]
    if (Math.abs(wx - r.x) <= 6.8 && wy >= r.y - 14.8 && wy <= r.y + 1.8) {
      return r
    }
  }
  return null
}

export function petResident(r: ResidentState, now: number): boolean {
  if (now - r.lastPetAt < 3.6) r.petStreak++
  else r.petStreak = 1
  r.lastPetAt = now
  r.tx = r.x
  r.ty = r.y
  r.moving = false
  r.pendingSpot = ""
  r.userHoldUntil = Math.max(r.userHoldUntil, now + 6.5)
  r.nextAiAt = Math.max(r.nextAiAt, now + 7.5)
  r.cool = Math.max(r.cool, 1.4)

  const isStreak = r.petStreak >= 3
  if (isStreak) {
    setAnim(r, r.petStreak % 2 === 0 ? "wave" : "jump", now, 1.65)
    showBubble(r, r.petStreak >= 5 ? "sparkle" : "exclamation", now, 2.8)
    say(r, pick(r.def.lines.petStreak), now, 3.8)
  } else {
    setAnim(r, "jump", now, 1.25)
    showBubble(r, "heart", now, 2.6)
    say(r, pick(r.def.lines.pet), now, 3.5)
  }
  petHook?.(r, isStreak)
  return isStreak
}

export function commandMoveTo(x: number, y: number, now: number, r: ResidentState = primaryResident()) {
  const dest = clampWalkable(x, y)
  r.tx = dest.x
  r.ty = dest.y
  r.activity = "idle"
  r.pendingSpot = ""
  r.userHoldUntil = now + 9.0
  r.nextAiAt = now + 10.5
  if (r.anim === "doze") {
    r.anim = "idle"
    r.animUntil = now
    if (r.bubble === "zzz") r.bubble = ""
  }
}

export function notifyThunder(now: number) {
  for (const r of residents) {
    if (r.anim === "doze") {
      r.anim = "idle"
      r.animUntil = now
    }
    if (Math.random() < 0.72) {
      showBubble(r, "exclamation", now, 1.8)
      say(r, pick(r.def.lines.storm), now, 3.0)
    }
  }
}

export function notifyWishMeteor(now: number) {
  for (const r of residents) {
    if (r.moving) continue
    setAnim(r, "jump", now, 1.25)
    showBubble(r, "star", now, 3.0)
    say(r, pick(r.def.lines.meteor), now, 3.8)
    r.nextAiAt = Math.max(r.nextAiAt, now + 5.0)
  }
}

/* ------------------------------------------------------------------ */
/* 自主生活 AI（全部对齐 v2.0.0 新构图坐标）                           */
/* ------------------------------------------------------------------ */

type AiTarget = {
  activity: ResidentActivity
  x: number
  y: number
  spot: SpotId | ""
}

function chooseAiActivity(r: ResidentState, ctx: ResidentUpdateCtx): AiTarget {
  const { hour, season, weather } = ctx
  const isRainy = weather === "rain" || weather === "storm"
  const isNightSleep = hour >= 22 || hour < 5.5
  const isEvening = hour >= 18 || hour < 5.5
  const isAfternoon = hour >= 13 && hour < 16.5

  const pool: { weight: number; make: () => AiTarget }[] = [
    {
      weight: isRainy ? 3.6 : 0.9,
      make: () => ({ activity: "shelter", x: 21 + (Math.random() - 0.5) * 3, y: 117.2, spot: "house" }),
    },
    {
      weight: isNightSleep ? 3.0 : isAfternoon ? 2.4 * (0.7 + r.def.traits.dozeBias) : 1.1,
      make: () => ({ activity: "nap", x: BENCH.x + (Math.random() - 0.5) * 1.4, y: BENCH.y + 1.8, spot: "bench" }),
    },
    {
      weight: (isEvening || season === "winter") && !isRainy ? 2.8 : 1.0,
      make: () => ({ activity: "warm_fire", x: CAMPFIRE.x - 4.2, y: CAMPFIRE.y + 1.5, spot: "campfire" }),
    },
    {
      weight: isRainy ? 1.5 : 2.1,
      make: () => ({ activity: "watch_water", x: DOCK.x0 + 3.8, y: DOCK.y0 + 2.3, spot: "dock" }),
    },
    {
      weight: 1.8,
      make: () => ({ activity: "pet_cat", x: 28.2, y: 117.4, spot: "cat" }),
    },
    {
      weight: isRainy ? 0.6 : 1.7,
      make: () => ({ activity: "play_chicken", x: 38.5 + (Math.random() - 0.5) * 4, y: 147.2, spot: "chicken" }),
    },
    {
      weight: 1.4,
      make: () => ({ activity: "stroll_spot", x: MAILBOX.x - 0.8, y: MAILBOX.y + 2.2, spot: "mailbox" }),
    },
    {
      weight: 1.4,
      make: () => ({ activity: "stroll_spot", x: WELL.x + 4.8, y: WELL.y + 1.2, spot: "well" }),
    },
    {
      weight: 1.7,
      make: () => ({
        activity: "stroll_spot",
        x: FIELD.x + 4 + Math.random() * (FIELD.w - 8),
        y: FIELD.y + 4 + Math.random() * (FIELD.h - 6),
        spot: "field",
      }),
    },
    {
      weight: 1.2,
      make: () => ({ activity: "stroll_spot", x: 60.0, y: 129.0, spot: "scarecrow" }),
    },
    {
      weight: 1.5,
      make: () => ({ activity: "stroll_spot", x: PROP_POS.x + 3.5, y: PROP_POS.y + 1.2, spot: "prop" }),
    },
    {
      weight: 1.7,
      make: () => ({
        activity: "wave_viewer",
        x: 24 + (Math.random() - 0.5) * 14,
        y: 132 + (Math.random() - 0.5) * 12,
        spot: "",
      }),
    },
    {
      weight: 1.5,
      make: () => {
        const dest = clampWalkable(10 + Math.random() * 62, 118 + Math.random() * 38)
        return { activity: "roam", x: dest.x, y: dest.y, spot: "" }
      },
    },
  ]

  let total = 0
  for (const item of pool) total += item.weight
  let pickV = Math.random() * total
  for (const item of pool) {
    pickV -= item.weight
    if (pickV <= 0) return item.make()
  }
  return pool[0].make()
}

function arriveActivity(r: ResidentState, now: number, ctx: ResidentUpdateCtx) {
  const { hour, season, weather } = ctx
  const [wMin, wMax] = r.def.traits.roamWaitRange
  const wait = wMin + Math.random() * (wMax - wMin)
  const act = r.activity
  const spot = r.pendingSpot
  r.pendingSpot = ""

  if (act === "nap") {
    const napDur = 5.5 + Math.random() * 3.5
    setAnim(r, "doze", now, napDur)
    showBubble(r, "zzz", now, napDur - 0.3)
    if (Math.random() < 0.72) say(r, pick(r.def.lines.doze), now, 3.6)
    r.nextAiAt = now + napDur + 2.5
    return
  }

  if (act === "watch_water") {
    r.face = 1
    showBubble(r, "water", now, 3.2)
    if (Math.random() < 0.65) say(r, r.def.lines.spot.dock(season, weather), now, 3.8)
    r.nextAiAt = now + wait + 2.0
    return
  }

  if (act === "warm_fire") {
    r.face = 1
    setAnim(r, "wave", now, 1.8)
    showBubble(r, "heart", now, 3.0)
    say(r, r.def.lines.spot.campfire(season, weather), now, 3.8)
    r.reactKind = "campfire"
    r.reactT0 = now
    r.reactDur = 3.0
    r.cool = 4.2
    spotHook?.("campfire", r)
    r.nextAiAt = now + wait + 2.0
    return
  }

  if (act === "pet_cat") {
    r.face = -1
    setAnim(r, "wave", now, 1.8)
    showBubble(r, "heart", now, 2.8)
    say(r, r.def.lines.spot.cat(season, weather), now, 3.6)
    r.reactKind = "cat"
    r.reactT0 = now
    r.reactDur = 2.8
    r.cool = 4.0
    spotHook?.("cat", r)
    r.nextAiAt = now + wait
    return
  }

  if (act === "play_chicken") {
    setAnim(r, "jump", now, 1.25)
    showBubble(r, "note", now, 2.8)
    say(r, r.def.lines.spot.chicken(season, weather), now, 3.6)
    r.reactKind = "chicken"
    r.reactT0 = now
    r.reactDur = 2.6
    r.cool = 4.0
    spotHook?.("chicken", r)
    r.nextAiAt = now + wait
    return
  }

  if (act === "wave_viewer") {
    setAnim(r, "wave", now, 2.2)
    showBubble(r, Math.random() < 0.55 ? "wave" : "sparkle", now, 2.8)
    const msg = Math.random() < 0.55 ? pick(r.def.lines.greet) : pick(r.def.lines.ambient(hour, season, weather))
    say(r, msg, now, 3.8)
    r.nextAiAt = now + wait
    return
  }

  if (act === "shelter") {
    showBubble(r, "water", now, 2.6)
    if (Math.random() < 0.7) say(r, r.def.lines.spot.house(season, weather), now, 3.8)
    r.nextAiAt = now + wait + 1.5
    return
  }

  if (act === "stroll_spot" && spot !== "") {
    if (r.cool <= 0) {
      const b: BubbleKind = spot === "mailbox" ? "sparkle" : spot === "well" ? "water" : spot === "field" ? "note" : "heart"
      triggerSpotReaction(r, spot, now, r.def.lines.spot[spot](season, weather), 2.5, b)
      spotHook?.(spot, r)
    }
    r.nextAiAt = now + wait
    return
  }

  if (Math.random() < 0.38) {
    showBubble(r, Math.random() < 0.5 ? "note" : "sparkle", now, 2.4)
    say(r, pick(r.def.lines.ambient(hour, season, weather)), now, 3.6)
  }
  r.nextAiAt = now + wait
}

/* ------------------------------------------------------------------ */
/* 每帧推进                                                            */
/* ------------------------------------------------------------------ */

let lastMeteorSeen = false

export function updateResidents(dt: number, now: number, ctx: ResidentUpdateCtx) {
  const isRainy = ctx.weather === "rain" || ctx.weather === "storm"

  const meteorRising = ctx.hasMeteor && !lastMeteorSeen
  lastMeteorSeen = ctx.hasMeteor
  if (meteorRising) {
    for (const r of residents) {
      if (!r.moving && r.anim !== "doze" && Math.random() < r.def.traits.stargazeBias) {
        setAnim(r, "jump", now, 1.25)
        showBubble(r, "star", now, 3.0)
        say(r, pick(r.def.lines.meteor), now, 3.6)
        r.nextAiAt = Math.max(r.nextAiAt, now + 4.5)
      }
    }
  }

  for (const r of residents) {
    r.holdingUmbrella = isRainy && !isUnderEaves(r.x, r.y) && r.anim !== "doze"

    const dx = r.tx - r.x
    const dy = r.ty - r.y
    const d = Math.hypot(dx, dy)

    if (d > 0.45) {
      const speed = r.def.traits.speed * (r.holdingUmbrella ? 0.86 : 1)
      const moveDist = Math.min(d, speed * dt)
      r.x += (dx / d) * moveDist
      r.y += (dy / d) * moveDist
      const wasIdle = !r.moving
      r.moving = true
      if (wasIdle && r.anim !== "jump") r.anim = "walk"
      if (r.anim === "doze") {
        r.anim = "walk"
        if (r.bubble === "zzz") r.bubble = ""
      }
      const before = Math.floor(r.step / Math.PI)
      r.step += dt * 7.6
      if (stepHook && Math.floor(r.step / Math.PI) !== before) {
        stepHook(terrainAt(r.x, r.y, ctx.season, ctx.weather))
      }
      if (Math.abs(dx) > 0.25) r.face = dx > 0 ? 1 : -1
    } else {
      const justArrived = r.moving
      r.moving = false
      r.step += dt * 1.4
      if (justArrived) {
        if (r.anim === "walk") r.anim = "idle"
        if (r.activity !== "idle" && now >= r.userHoldUntil) {
          arriveActivity(r, now, ctx)
        }
      }
    }

    if (r.anim !== "idle" && r.anim !== "walk" && now >= r.animUntil) {
      r.anim = r.moving ? "walk" : "idle"
    }

    if (r.bubble !== "" && now >= r.bubbleUntil) r.bubble = ""
    if (r.cool > 0) r.cool = Math.max(0, r.cool - dt)
    if (r.socialCool > 0) r.socialCool = Math.max(0, r.socialCool - dt)
    if (r.reactKind !== "" && now - r.reactT0 > r.reactDur) r.reactKind = ""

    if (ctx.autoRoam && !r.moving && r.anim === "idle" && now >= r.userHoldUntil && now >= r.nextAiAt) {
      const next = chooseAiActivity(r, ctx)
      const dest = clampWalkable(next.x, next.y)
      r.activity = next.activity
      r.pendingSpot = next.spot
      r.tx = dest.x
      r.ty = dest.y
      r.nextAiAt = now + 8.0
    }

    r.liveNote = now < r.noteUntil ? r.note : ""
  }

  // 多角色相遇社交钩子
  if (residents.length >= 2) {
    for (let i = 0; i < residents.length; i++) {
      for (let j = i + 1; j < residents.length; j++) {
        const a = residents[i]
        const b = residents[j]
        if (a.socialCool > 0 || b.socialCool > 0) continue
        if (a.anim === "doze" || b.anim === "doze") continue
        if (Math.hypot(a.x - b.x, a.y - b.y) < 11) {
          a.face = b.x >= a.x ? 1 : -1
          b.face = a.x >= b.x ? 1 : -1
          setAnim(a, "wave", now, 1.8)
          setAnim(b, "jump", now, 1.25)
          showBubble(a, "heart", now, 2.6)
          showBubble(b, "note", now, 2.6)
          say(a, pick(a.def.lines.social), now, 3.4)
          a.socialCool = 26
          b.socialCool = 26
        }
      }
    }
  }
}

export function resetResidents() {
  for (let i = 0; i < residents.length; i++) {
    const fresh = makeResident(ACTIVE_CHARACTERS[i])
    Object.assign(residents[i], fresh)
  }
}
