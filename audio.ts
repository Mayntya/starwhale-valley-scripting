/**
 * audio.ts — 把 amb.ts / music.ts 算出来的声音放进 AVAudioEngine 里响
 *
 * v1.0.0 升级：
 *  - 昼夜双主题 BGM（白昼马林巴 ↔ 静夜八音盒），在暮色与破晓间平滑交叉淡化；
 *  - 材质感知脚步声（草地 / 石板 / 雪地 / 木栈桥）；
 *  - 新增摸头/流星许愿星星叮咚、小猫呼噜、水滴、跨年远空烟花音效。
 */
import {
  GEN,
  SFX_GEN,
  LAYERS,
  SR,
  type AmbMix,
  type AmbSeason,
  type AmbWeather,
  type LayerName,
  type SfxName,
  mixFor,
} from "./amb"
import type { TerrainKind } from "./canvas-brush"
import {
  MUSIC_BARS,
  MUSIC_LEN,
  MUSIC_SR,
  finishMusic,
  finishNightMusic,
  renderMusicBars,
  renderNightMusicBars,
} from "./music"
import { nightMusicBlend } from "./theme"

const GAIN: Record<LayerName, number> = {
  wind: 0.4,
  birds: 0.34,
  crickets: 0.24,
  rain: 0.4,
  hush: 0.28,
}

export const MASTER = [0, 0.5, 0.9]
const CACHE_KEY = "amb-v7"

export type AudioLevel = 0 | 1 | 2

type Layer = {
  player: AVAudioPlayerNode | null
  mixer: AVAudioMixerNode | null
  buffer: AVAudioPCMBuffer | null
  cur: number
  want: number
  booting: boolean
  dead: boolean
}

const layers: Record<LayerName, Layer> = {
  wind: { player: null, mixer: null, buffer: null, cur: 0, want: 0, booting: false, dead: false },
  birds: { player: null, mixer: null, buffer: null, cur: 0, want: 0, booting: false, dead: false },
  crickets: { player: null, mixer: null, buffer: null, cur: 0, want: 0, booting: false, dead: false },
  rain: { player: null, mixer: null, buffer: null, cur: 0, want: 0, booting: false, dead: false },
  hush: { player: null, mixer: null, buffer: null, cur: 0, want: 0, booting: false, dead: false },
}

let engine: AVAudioEngine | null = null
let master: AVAudioMixerNode | null = null
type SfxSlot = { player: AVAudioPlayerNode; mixer: AVAudioMixerNode }

const SFX_VOL: Record<SfxName, number> = {
  step: 0.24,
  stepGrass: 0.2,
  stepStone: 0.22,
  stepSnow: 0.24,
  stepWood: 0.26,
  splash: 0.44,
  waterPlop: 0.34,
  cluck: 0.36,
  purr: 0.34,
  knock: 0.32,
  rustle: 0.28,
  chime: 0.36,
  thunder: 0.52,
  firework: 0.26,
}

let sfxNodes: (SfxSlot | null)[] = [null, null, null, null]
let sfxBuffers: Partial<Record<SfxName, AVAudioPCMBuffer>> = {}
let sfxTurn = 0

let starting = false
let ready = false
let failed = false
let level: AudioLevel = 1

/* 昼夜两条独立音乐链 */
type MusicSlot = { player: AVAudioPlayerNode; mixer: AVAudioMixerNode }
let dayMusicSlot: MusicSlot | null = null
let dayMusicBooting = false
let dayMusicDead = false
let dayMusicCur = 0
let dayMusicWant = 0

let nightMusicSlot: MusicSlot | null = null
let nightMusicBooting = false
let nightMusicDead = false
let nightMusicCur = 0
let nightMusicWant = 0

const MUSIC_GAIN = 0.9
export const MUSIC_MASTER = [0, 0.5, 1]
let musicLevel: AudioLevel = 1

let fadeTimer: ReturnType<typeof setTimeout> | null = null
let queue: Promise<void> = Promise.resolve()

function serial(fn: () => Promise<void>): Promise<void> {
  const next = queue.then(fn, fn)
  queue = next.then(
    () => undefined,
    () => undefined,
  )
  return next
}

function encodeWav16(x: Float32Array, sr: number): Uint8Array {
  const n = x.length
  const buf = new ArrayBuffer(44 + n * 2)
  const v = new DataView(buf)
  const tag = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i))
  }
  tag(0, "RIFF")
  v.setUint32(4, 36 + n * 2, true)
  tag(8, "WAVE")
  tag(12, "fmt ")
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, 1, true)
  v.setUint32(24, sr, true)
  v.setUint32(28, sr * 2, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  tag(36, "data")
  v.setUint32(40, n * 2, true)
  for (let i = 0; i < n; i++) {
    const s = Math.max(-1, Math.min(1, x[i]))
    v.setInt16(44 + i * 2, Math.round(s * 32767), true)
  }
  return new Uint8Array(buf)
}

function cacheDir(): string {
  const dir = FileManager.appGroupDocumentsDirectory + "/" + CACHE_KEY
  if (!FileManager.existsSync(dir)) FileManager.createDirectorySync(dir, true)
  return dir
}

async function loadBuffer(id: string, gen: () => Float32Array): Promise<AVAudioPCMBuffer> {
  const path = cacheDir() + "/" + id + ".wav"
  if (!FileManager.existsSync(path)) {
    FileManager.writeAsBytesSync(path, encodeWav16(gen(), SR))
  }
  const file = await AVAudioFile.openForReading(path, { sampleType: "float32" })
  try {
    const st = await file.getState()
    const buf = await file.read(st.length)
    if (buf.frameLength === 0) throw new Error("empty buffer: " + id)
    return buf
  } finally {
    await file.close()
  }
}

export function audioStart(): void {
  if (ready || starting || failed) return
  starting = true
  void serial(async () => {
    try {
      await SharedAudioSession.configure({ category: "ambient" })
      await SharedAudioSession.setActive(true)
      const eng = await AVAudioEngine.create()
      const mix = await eng.getMainMixerNode()
      await eng.prepare()
      await eng.start()
      engine = eng
      master = mix
      await mix.setOutputVolume(MASTER[level])
      ready = true
    } catch (e) {
      failed = true
      console.log("[audio] 引擎没起来：", String(e))
    } finally {
      starting = false
    }
  })
}

export function audioStop(): void {
  stopFadeTimer()
  for (const name of LAYERS) {
    const l = layers[name]
    l.want = 0
    l.cur = 0
  }
  if (!ready || !engine) return
  void serial(async () => {
    try {
      for (const slot of sfxNodes) if (slot) await slot.player.stop()
      if (dayMusicSlot) await dayMusicSlot.player.stop()
      if (nightMusicSlot) await nightMusicSlot.player.stop()
      for (const name of LAYERS) {
        const l = layers[name]
        if (l.player) await l.player.stop()
      }
      await engine!.stop()
      await SharedAudioSession.setActive(false, ["notifyOthersOnDeactivation"])
    } catch (e) {
      console.log("[audio] 收摊出错：", String(e))
    } finally {
      ready = false
      engine = null
      master = null
      sfxNodes = [null, null, null, null]
      dayMusicSlot = null
      dayMusicCur = 0
      dayMusicWant = 0
      nightMusicSlot = null
      nightMusicCur = 0
      nightMusicWant = 0
      for (const name of LAYERS) {
        const l = layers[name]
        l.player = null
        l.mixer = null
        l.buffer = null
      }
      starting = false
    }
  })
}

export function audioIsReady(): boolean {
  return ready
}

export function getAudioLevel(): AudioLevel {
  return level
}

export function setAudioLevel(v: AudioLevel): void {
  level = v
  if (!ready || !master) return
  void serial(async () => {
    try {
      await master!.setOutputVolume(MASTER[level])
    } catch (e) {
      console.log("[audio] 主音量没设上：", String(e))
    }
  })
}

export function getMusicLevel(): AudioLevel {
  return musicLevel
}

export function setMusicLevel(v: AudioLevel): void {
  musicLevel = v
}

export function cycleMusic(): AudioLevel {
  musicLevel = ((musicLevel + 1) % 3) as AudioLevel
  return musicLevel
}

async function bootMusicTrack(isNight: boolean): Promise<void> {
  if (!engine || !master) return
  if (isNight) {
    if (nightMusicDead || nightMusicSlot) return
    nightMusicBooting = true
  } else {
    if (dayMusicDead || dayMusicSlot) return
    dayMusicBooting = true
  }

  try {
    const path = cacheDir() + (isNight ? "/music-night.wav" : "/music.wav")
    if (!FileManager.existsSync(path)) {
      const out = new Float32Array(MUSIC_LEN)
      for (let bar = 0; bar < MUSIC_BARS; bar += 4) {
        if (isNight) renderNightMusicBars(out, bar, Math.min(bar + 4, MUSIC_BARS))
        else renderMusicBars(out, bar, Math.min(bar + 4, MUSIC_BARS))
        await new Promise<void>(r => setTimeout(r, 16))
      }
      const finalPcm = isNight ? finishNightMusic(out) : finishMusic(out)
      FileManager.writeAsBytesSync(path, encodeWav16(finalPcm, MUSIC_SR))
    }
    const file = await AVAudioFile.openForReading(path, { sampleType: "float32" })
    let buffer: AVAudioPCMBuffer
    try {
      const st = await file.getState()
      buffer = await file.read(st.length)
    } finally {
      await file.close()
    }
    if (buffer.frameLength === 0) throw new Error("empty music buffer")

    const player = await AVAudioPlayerNode.create()
    const mixer = await AVAudioMixerNode.create()
    await engine.attach(player)
    await engine.attach(mixer)
    await engine.connect(player, mixer, { toBus: 0, format: buffer.format })
    const bus = await master.getNextAvailableInputBus()
    await engine.connect(mixer, master, { toBus: bus })
    await mixer.setOutputVolume(0)
    await player.scheduleBuffer(buffer, { loops: true })
    await player.play()
    const slot = { player, mixer }
    if (isNight) nightMusicSlot = slot
    else dayMusicSlot = slot
  } catch (e) {
    if (isNight) nightMusicDead = true
    else dayMusicDead = true
    console.log("[audio] 音乐没建起来：", isNight ? "night" : "day", String(e))
  } finally {
    if (isNight) nightMusicBooting = false
    else dayMusicBooting = false
  }
}

async function bootLayer(name: LayerName): Promise<void> {
  const l = layers[name]
  if (l.dead || l.player || !engine || !master) return
  l.booting = true
  try {
    const buffer = await loadBuffer(name, GEN[name])
    const player = await AVAudioPlayerNode.create()
    const mixer = await AVAudioMixerNode.create()
    await engine.attach(player)
    await engine.attach(mixer)
    await engine.connect(player, mixer, { toBus: 0, format: buffer.format })
    const bus = await master.getNextAvailableInputBus()
    await engine.connect(mixer, master, { toBus: bus })
    await mixer.setOutputVolume(0)
    await player.scheduleBuffer(buffer, { loops: true })
    await player.play()
    l.buffer = buffer
    l.player = player
    l.mixer = mixer
  } catch (e) {
    l.dead = true
    console.log("[audio] 图层 " + name + " 没建起来：", String(e))
  } finally {
    l.booting = false
  }
}

function applyLevels(): void {
  for (const name of LAYERS) {
    const l = layers[name]
    if (!l.mixer) continue
    const v = Math.max(0, Math.min(1, l.cur)) * GAIN[name]
    void l.mixer.setOutputVolume(v).catch(() => undefined)
  }
  if (dayMusicSlot) void dayMusicSlot.mixer.setOutputVolume(Math.max(0, Math.min(1, dayMusicCur))).catch(() => undefined)
  if (nightMusicSlot) void nightMusicSlot.mixer.setOutputVolume(Math.max(0, Math.min(1, nightMusicCur))).catch(() => undefined)
}

function startFadeTimer(): void {
  if (fadeTimer !== null) return
  const step = () => {
    let moving = false
    for (const name of LAYERS) {
      const l = layers[name]
      const d = l.want - l.cur
      if (Math.abs(d) < 0.004) {
        l.cur = l.want
        continue
      }
      l.cur += d * 0.18
      moving = true
    }

    const dd = dayMusicWant - dayMusicCur
    if (Math.abs(dd) < 0.004) dayMusicCur = dayMusicWant
    else {
      dayMusicCur += dd * 0.045
      moving = true
    }

    const dn = nightMusicWant - nightMusicCur
    if (Math.abs(dn) < 0.004) nightMusicCur = nightMusicWant
    else {
      nightMusicCur += dn * 0.045
      moving = true
    }

    applyLevels()
    if (moving) fadeTimer = setTimeout(step, 80)
    else fadeTimer = null
  }
  fadeTimer = setTimeout(step, 80)
}

function stopFadeTimer(): void {
  if (fadeTimer !== null) {
    clearTimeout(fadeTimer)
    fadeTimer = null
  }
}

export function audioUpdate(hour: number, weather: AmbWeather, season: AmbSeason, enabled: boolean): void {
  if (!ready || failed) return
  const mix: AmbMix =
    enabled && level > 0 ? mixFor(hour, weather, season) : { wind: 0, birds: 0, crickets: 0, rain: 0, hush: 0 }

  let booted = false
  for (const name of LAYERS) {
    const l = layers[name]
    l.want = mix[name]
    if (!booted && !l.player && !l.booting && !l.dead && l.want > 0.02) {
      booted = true
      void serial(() => bootLayer(name))
    }
  }

  const baseMusic = enabled && level > 0 ? MUSIC_GAIN * MUSIC_MASTER[musicLevel] : 0
  const nightW = nightMusicBlend(hour)
  dayMusicWant = baseMusic * (1 - nightW)
  nightMusicWant = baseMusic * nightW * (hour >= 22 || hour < 5.5 ? 0.84 : 1)

  const pending = LAYERS.some(n => {
    const l = layers[n]
    return l.want > 0.02 && !l.player && !l.dead
  })
  if (!pending) {
    if (dayMusicWant > 0.02 && !dayMusicSlot && !dayMusicBooting && !dayMusicDead) {
      void serial(() => bootMusicTrack(false))
    } else if (nightMusicWant > 0.02 && !nightMusicSlot && !nightMusicBooting && !nightMusicDead) {
      void serial(() => bootMusicTrack(true))
    }
  }

  startFadeTimer()
}

export function playSfx(name: SfxName): void {
  if (!ready || failed || level === 0 || !engine || !master) return
  const idx = sfxTurn++ % sfxNodes.length
  void serial(async () => {
    try {
      let buf = sfxBuffers[name]
      if (!buf) {
        buf = await loadBuffer("sfx-" + name, SFX_GEN[name])
        sfxBuffers[name] = buf
      }
      let slot = sfxNodes[idx]
      if (!slot) {
        const player = await AVAudioPlayerNode.create()
        const mixer = await AVAudioMixerNode.create()
        await engine!.attach(player)
        await engine!.attach(mixer)
        await engine!.connect(player, mixer, { toBus: 0, format: buf.format })
        const bus = await master!.getNextAvailableInputBus()
        await engine!.connect(mixer, master!, { toBus: bus })
        await mixer.setOutputVolume(1)
        slot = { player, mixer }
        sfxNodes[idx] = slot
      }
      await slot.mixer.setOutputVolume(SFX_VOL[name])
      await slot.player.scheduleBuffer(buf, { interrupts: true })
      await slot.player.play()
    } catch (e) {
      console.log("[audio] 音效 " + name + " 没响：", String(e))
    }
  })
}

export function playTerrainStep(terrain: TerrainKind): void {
  if (terrain === "wood") playSfx("stepWood")
  else if (terrain === "stone") playSfx("stepStone")
  else if (terrain === "snow") playSfx("stepSnow")
  else if (terrain === "grass") playSfx("stepGrass")
  else playSfx("step")
}

export function playThunder(): void {
  playSfx("thunder")
}

export function audioCachePath(): string {
  return cacheDir()
}
