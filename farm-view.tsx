/**
 * farm-view.tsx — 星鲸谷壁纸本体：一层 Canvas + 一层极简治愈面板
 *
 * 同时服务全屏入口（screen.tsx）与首页常驻标签（home_screen_default_ui.tsx）。
 */

import { TimelineCanvas, Script, ZStack, useEffect, useRef, useState } from "scripting"
import type { SfxName } from "./amb"
import {
  audioStart,
  audioStop,
  audioUpdate,
  cycleMusic,
  playSfx,
  playTerrainStep,
  playThunder,
  setAudioLevel,
  setMusicLevel,
  type AudioLevel,
} from "./audio"
import { FarmHud, SPEEDS } from "./hud"
import { loadPrefs, savePref, triggerHaptic } from "./prefs"
import {
  currentLiveNote,
  onFootstep,
  onPet,
  onSpotTouch,
  type SpotId,
} from "./residents"
import { SEASONS, seasonOf, type Season } from "./season"
import type { WeatherKind } from "./theme"
import { readWeather, type WeatherSnapshot } from "./weather"
import {
  drawFrame,
  flashAt,
  handleCanvasTap,
  notifyWorldThunder,
  onFirework,
} from "./world"

const WEATHER_CYCLE: WeatherKind[] = ["clear", "cloudy", "rain", "storm", "snow", "fog"]

const SPOT_SFX: Record<SpotId, SfxName | null> = {
  pond: "splash",
  dock: "waterPlop",
  well: "waterPlop",
  campfire: "rustle",
  tree: "rustle",
  bench: null,
  field: "rustle",
  prop: "rustle",
  cat: "purr",
  chicken: "cluck",
  house: "knock",
  mailbox: "knock",
  scarecrow: "knock",
}

function hourOf(ms: number): number {
  const d = new Date(ms)
  return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600
}

export function FarmView(props: { onExit?: () => void }) {
  const { onExit } = props
  const initPrefs = useRef(loadPrefs())

  const [hud, setHud] = useState(true)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [paused, setPaused] = useState(false)
  const [active, setActive] = useState(true)
  const [speedIdx, setSpeedIdx] = useState(0)
  const [manual, setManual] = useState<WeatherKind | null>(null)
  const [seasonPick, setSeasonPick] = useState<Season | null>(null)
  const [snap, setSnap] = useState<WeatherSnapshot | null>(null)
  const [tick, setTick] = useState(0)
  const [vol, setVol] = useState<AudioLevel>(initPrefs.current.audioLevel)
  const [music, setMusic] = useState<AudioLevel>(initPrefs.current.musicLevel)
  const [autoRoam, setAutoRoam] = useState<boolean>(initPrefs.current.autoRoam)
  const [haptics, setHaptics] = useState<boolean>(initPrefs.current.haptics)

  const clockRef = useRef({ ms: Date.now(), last: 0 })
  const speedRef = useRef(1)
  const kindRef = useRef<WeatherKind>("clear")
  const seasonRef = useRef<Season>("summer")
  const autoRoamRef = useRef(initPrefs.current.autoRoam)
  const touchRef = useRef(Date.now())
  const activeRef = useRef(true)
  const pausedRef = useRef(false)
  const drawerRef = useRef(false)
  const hourRef = useRef(hourOf(Date.now()))
  const flashNRef = useRef(-1)

  // 读取真实天气，并每 15 分钟温和自动刷新一次
  useEffect(() => {
    let alive = true
    const fetchOnce = () => {
      readWeather({ timeoutMs: 5000 }).then(s => {
        if (alive) setSnap(s)
      })
    }
    fetchOnce()
    const timer = setInterval(fetchOnce, 15 * 60 * 1000)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [])

  // 音频引擎与全部音效回调（启动时恢复已保存的音量偏好）
  useEffect(() => {
    setAudioLevel(initPrefs.current.audioLevel)
    setMusicLevel(initPrefs.current.musicLevel)
    audioStart()
    onFootstep(terrain => playTerrainStep(terrain))
    onSpotTouch(id => {
      const name = SPOT_SFX[id]
      if (name) playSfx(name)
    })
    onPet(() => {
      playSfx("chime")
      triggerHaptic("soft")
    })
    onFirework(() => playSfx("firework"))
    return () => {
      onFootstep(null)
      onSpotTouch(null)
      onPet(null)
      onFirework(null)
      audioStop()
    }
  }, [])

  // 面板时钟与自动收起（打开调校抽屉时不打扰用户）
  useEffect(() => {
    let alive = true
    const loop = () => {
      if (!alive) return
      if (activeRef.current) {
        setTick(v => v + 1)
        audioUpdate(hourRef.current, kindRef.current, seasonRef.current, !pausedRef.current)
        if (currentLiveNote() !== "") {
          touchRef.current = Date.now()
          setHud(true)
        } else if (!drawerRef.current && Date.now() - touchRef.current > 7000) {
          setHud(false)
        }
      } else {
        audioUpdate(hourRef.current, kindRef.current, seasonRef.current, false)
      }
      setTimeout(loop, 500)
    }
    loop()
    return () => {
      alive = false
    }
  }, [])

  // 首页标签切换时自动暂停节省电量
  useEffect(() => {
    const off = Script.onHomeTabEvent(e => {
      const on = e !== "deselected"
      activeRef.current = on
      setActive(on)
    })
    return () => off()
  }, [])

  const touch = () => {
    touchRef.current = Date.now()
  }

  const toggleHud = () => {
    touch()
    setHud(v => {
      if (v) setDrawerOpen(false)
      return !v
    })
  }

  const kind: WeatherKind = manual ?? snap?.kind ?? "clear"
  kindRef.current = kind
  hourRef.current = hourOf(clockRef.current.ms)
  pausedRef.current = paused
  drawerRef.current = drawerOpen
  autoRoamRef.current = autoRoam
  speedRef.current = SPEEDS[speedIdx]
  const season: Season = seasonPick ?? seasonOf(new Date(clockRef.current.ms).getMonth())
  seasonRef.current = season

  const cycleWeather = () => {
    if (manual == null) {
      setManual(WEATHER_CYCLE[0])
      return
    }
    const i = WEATHER_CYCLE.indexOf(manual)
    setManual(i + 1 >= WEATHER_CYCLE.length ? null : WEATHER_CYCLE[i + 1])
  }

  const selectTimePreset = (hour: number | null) => {
    touch()
    const now = new Date()
    if (hour == null) {
      clockRef.current.ms = now.getTime()
      clockRef.current.last = Date.now()
      return
    }
    const target = new Date(clockRef.current.ms)
    const hh = Math.floor(hour)
    const mm = Math.round((hour - hh) * 60)
    target.setHours(hh, mm, 0, 0)
    clockRef.current.ms = target.getTime()
    clockRef.current.last = Date.now()
  }

  const fullscreen = onExit != null

  return (
    <ZStack
      background="#05070c"
      preferredColorScheme="dark"
      onTapGesture={onExit == null ? undefined : { count: 3, perform: onExit }}
      {...(fullscreen ? { statusBarHidden: true, persistentSystemOverlays: "hidden" as const } : {})}
    >
      <TimelineCanvas
        draw={(ctx, size, time) => {
          const real = Date.now()
          const clock = clockRef.current
          if (clock.last === 0) clock.last = real
          const dt = Math.min(3000, Math.max(0, real - clock.last))
          clock.last = real
          clock.ms += dt * speedRef.current

          const h = hourOf(clock.ms)
          drawFrame(ctx, size, {
            hour: h,
            t: time,
            weather: kindRef.current,
            season: seasonRef.current,
            date: new Date(clock.ms),
            autoRoam: autoRoamRef.current,
          })

          if (kindRef.current === "storm" && !pausedRef.current) {
            const f = flashAt(time)
            if (f.visible && f.n !== flashNRef.current) {
              flashNRef.current = f.n
              playThunder()
              notifyWorldThunder()
            }
          } else {
            flashNRef.current = -1
          }
        }}
        paused={paused || !active}
        schedule={{ minimumInterval: 1 / 24 }}
        frame={{ maxWidth: "infinity", maxHeight: "infinity" }}
        ignoresSafeArea={true}
        onTapGesture={{
          perform: pt => {
            const outcome = handleCanvasTap(
              { x: pt.x, y: pt.y },
              hourRef.current,
              seasonRef.current,
              kindRef.current,
            )
            if (outcome === "sky") {
              playSfx("chime")
              triggerHaptic("light")
            } else if (outcome === "move") {
              triggerHaptic("light")
            }
            touch()
            setHud(true)
          },
        }}
      />

      <FarmHud
        ms={clockRef.current.ms}
        kind={kind}
        snap={snap}
        manual={manual}
        season={season}
        seasonPick={seasonPick}
        speedIdx={speedIdx}
        paused={paused}
        level={vol}
        music={music}
        autoRoam={autoRoam}
        haptics={haptics}
        visible={hud}
        drawerOpen={drawerOpen}
        tick={tick}
        note={currentLiveNote()}
        onSpeed={() => {
          touch()
          setSpeedIdx(i => (i + 1) % SPEEDS.length)
        }}
        onPause={() => {
          touch()
          setPaused(p => !p)
        }}
        onWeatherCycle={() => {
          touch()
          cycleWeather()
        }}
        onSelectWeather={w => {
          touch()
          setManual(w)
        }}
        onSelectSeason={s => {
          touch()
          setSeasonPick(s)
        }}
        onSelectTimePreset={selectTimePreset}
        onToggleAutoRoam={() => {
          touch()
          setAutoRoam(v => {
            const next = !v
            savePref("autoRoam", next)
            return next
          })
        }}
        onToggleHaptics={() => {
          touch()
          setHaptics(v => {
            const next = !v
            savePref("haptics", next)
            if (next) triggerHaptic("light")
            return next
          })
        }}
        onVolume={() => {
          touch()
          const next = ((vol + 1) % 3) as AudioLevel
          setAudioLevel(next)
          savePref("audioLevel", next)
          setVol(next)
        }}
        onMusic={() => {
          touch()
          const next = cycleMusic()
          savePref("musicLevel", next)
          setMusic(next)
        }}
        onToggleDrawer={() => {
          touch()
          setDrawerOpen(v => !v)
        }}
        onToggleHud={toggleHud}
        onExit={onExit}
      />
    </ZStack>
  )
}
