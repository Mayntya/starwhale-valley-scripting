/**
 * hud.tsx — 极简治愈系控制面板
 *
 * 收起态只留一颗轻巧按钮，把整个星鲸谷留给角色与风景；
 * 展开态提供清晰的时钟/真实月相/天气卡、治愈台词气泡、清爽主条，
 * 以及可按需打开的「✦ 调校」抽屉（时段速览 / 季节 / 天气 / 陪伴设置 / 谷中居民）。
 *
 * 布局约定（Scripting 已实测）：
 *  - 圆角面板必须用 <RoundedRectangle> 塞进 background；
 *  - 靠右对齐必须用 HStack + Spacer + maxWidth: "infinity"。
 */

import { VStack, HStack, Spacer, Text, RoundedRectangle } from "scripting"
import type { ShapeStyle } from "scripting"
import { ACTIVE_CHARACTERS, UPCOMING_CHARACTERS } from "./characters"
import { SEASON_GLYPH, SEASON_ZH, SEASONS, type Season } from "./season"
import {
  WEATHER_EN,
  WEATHER_ZH,
  moonPhaseAt,
  pad2,
  phaseLabel,
  type WeatherKind,
} from "./theme"
import type { WeatherSnapshot } from "./weather"

const INK = "#f4f1e8" as const
const DIM = "rgba(244,241,232,0.62)" as const
const FAINT = "rgba(244,241,232,0.40)" as const
const GOLD = "#edd08e" as const
const PANEL_FILL = "rgba(10,14,22,0.58)" as const
const DRAWER_FILL = "rgba(10,14,22,0.72)" as const
const PANEL_EDGE = "rgba(255,255,255,0.14)" as const
const NOTE_EDGE_WARM = "rgba(237,208,142,0.52)" as const

function plate(radius: number, fill: ShapeStyle = PANEL_FILL, edge: ShapeStyle = PANEL_EDGE) {
  return (
    <RoundedRectangle
      cornerRadius={radius}
      fill={fill}
      stroke={{ shapeStyle: edge, strokeStyle: { lineWidth: 1.1 } }}
    />
  )
}

export const SPEEDS = [1, 60, 600]
export const SPEED_LABEL = ["实时", "×60", "×600"]
export const VOL_LABEL = ["◌ 静音", "♪ 轻", "♪♪ 响"]
export const MUSIC_LABEL = ["♫ 关", "♫ 轻", "♫♫ 响"]

const TIME_PRESETS: { label: string; hour: number | null }[] = [
  { label: "实时", hour: null },
  { label: "破晓", hour: 6.2 },
  { label: "清晨", hour: 8.5 },
  { label: "午后", hour: 14.5 },
  { label: "黄昏", hour: 18.8 },
  { label: "深夜", hour: 23.0 },
]

const WEATHER_OPTIONS: { label: string; value: WeatherKind | null }[] = [
  { label: "自动", value: null },
  { label: "晴", value: "clear" },
  { label: "云", value: "cloudy" },
  { label: "雨", value: "rain" },
  { label: "雷", value: "storm" },
  { label: "雪", value: "snow" },
  { label: "雾", value: "fog" },
]

function clockText(ms: number): string {
  const d = new Date(ms)
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

function Chip(props: { label: string; active?: boolean; small?: boolean; onTap: () => void }) {
  const { label, active, small, onTap } = props
  return (
    <Text
      font={{ name: "Menlo-Bold", size: small ? 9 : 10 }}
      foregroundStyle={active ? "#1a1408" : INK}
      padding={{ horizontal: small ? 8 : 9, vertical: small ? 5 : 7 }}
      background={active ? plate(7, GOLD, GOLD) : plate(7)}
      onTapGesture={onTap}
    >
      {label}
    </Text>
  )
}

export type HudProps = {
  ms: number
  kind: WeatherKind
  snap: WeatherSnapshot | null
  manual: WeatherKind | null
  season: Season
  seasonPick: Season | null
  speedIdx: number
  paused: boolean
  level: 0 | 1 | 2
  music: 0 | 1 | 2
  autoRoam: boolean
  haptics: boolean
  visible: boolean
  drawerOpen: boolean
  tick: number
  note?: string
  onSpeed: () => void
  onPause: () => void
  onWeatherCycle: () => void
  onSelectWeather: (w: WeatherKind | null) => void
  onSelectSeason: (s: Season | null) => void
  onSelectTimePreset: (hour: number | null) => void
  onToggleAutoRoam: () => void
  onToggleHaptics: () => void
  onVolume: () => void
  onMusic: () => void
  onToggleDrawer: () => void
  onToggleHud: () => void
  onExit?: () => void
}

export function FarmHud(props: HudProps) {
  const { ms, kind, snap, manual, season, seasonPick, speedIdx, paused, visible, drawerOpen, tick } = props
  const d = new Date(ms)
  const hour = d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600
  const phase = phaseLabel(hour)
  const moon = moonPhaseAt(d)
  const pulse = tick % 2 === 0
  const temp = snap?.temperatureC != null ? `${Math.round(snap.temperatureC)}°` : "--°"
  const sourceText =
    manual != null
      ? "手动预览"
      : snap == null
        ? "读取天气…"
        : snap.source === "live"
          ? "实时天气"
          : snap.source === "cache"
            ? "缓存天气"
            : "推算天气"
  const hasNote = Boolean(props.note && props.note.length > 0)

  if (!visible) {
    return (
      <VStack
        spacing={0}
        frame={{ maxWidth: "infinity", maxHeight: "infinity" }}
        padding={{ horizontal: 14, top: 14, bottom: 24 }}
      >
        <Spacer />
        <HStack frame={{ maxWidth: "infinity" }}>
          <Spacer />
          <Text
            font={{ name: "Menlo-Bold", size: 11 }}
            foregroundStyle={DIM}
            padding={{ horizontal: 11, vertical: 7 }}
            background={plate(9)}
            onTapGesture={props.onToggleHud}
          >
            {"▤"}
          </Text>
        </HStack>
      </VStack>
    )
  }

  return (
    <VStack
      alignment="leading"
      spacing={0}
      padding={{ horizontal: 15, top: 10, bottom: 14 }}
      frame={{ maxWidth: "infinity", maxHeight: "infinity" }}
    >
      {/* 顶部时钟与天气卡 */}
      <HStack alignment="top" spacing={10}>
        <VStack
          alignment="leading"
          spacing={3}
          padding={{ horizontal: 12, vertical: 8 }}
          background={plate(10)}
        >
          <HStack spacing={7} alignment="firstTextBaseline">
            <Text font={{ name: "Menlo-Bold", size: 28 }} foregroundStyle={INK}>
              {clockText(ms)}
            </Text>
            <Text font={{ name: "Menlo-Bold", size: 9 }} foregroundStyle={pulse ? GOLD : FAINT}>
              {"●"}
            </Text>
          </HStack>
          <Text font={{ name: "Menlo", size: 9 }} foregroundStyle={DIM}>
            {`${phase.zh} · ${phase.en}`}
          </Text>
          <Text font={{ name: "Menlo", size: 8 }} foregroundStyle={FAINT}>
            {`${d.getMonth() + 1}月${d.getDate()}日 · ${SEASON_ZH[season]}季 · ${moon.labelZh}`}
          </Text>
        </VStack>

        <Spacer />

        <VStack
          alignment="trailing"
          spacing={3}
          padding={{ horizontal: 11, vertical: 8 }}
          background={plate(10)}
          onTapGesture={props.onWeatherCycle}
        >
          <Text font={{ name: "Menlo-Bold", size: 15 }} foregroundStyle={INK}>
            {`${WEATHER_ZH[kind]} ${temp}`}
          </Text>
          <Text font={{ name: "Menlo", size: 8 }} foregroundStyle={FAINT}>
            {`${WEATHER_EN[kind]} · ${sourceText}`}
          </Text>
        </VStack>
      </HStack>

      <Spacer />

      <VStack alignment="leading" spacing={8} frame={{ maxWidth: "infinity" }}>
        {/* 可展开的「✦ 调校」抽屉 */}
        {drawerOpen ? (
          <VStack
            alignment="leading"
            spacing={8}
            padding={{ horizontal: 11, vertical: 10 }}
            background={plate(11, DRAWER_FILL, PANEL_EDGE)}
            frame={{ maxWidth: "infinity" }}
          >
            <HStack spacing={5} frame={{ maxWidth: "infinity" }}>
              <Text font={{ name: "Menlo-Bold", size: 8 }} foregroundStyle={FAINT}>
                {"时段"}
              </Text>
              {TIME_PRESETS.map(p => (
                <Chip
                  key={p.label}
                  label={p.label}
                  small
                  active={false}
                  onTap={() => props.onSelectTimePreset(p.hour)}
                />
              ))}
              <Spacer />
            </HStack>

            <HStack spacing={5} frame={{ maxWidth: "infinity" }}>
              <Text font={{ name: "Menlo-Bold", size: 8 }} foregroundStyle={FAINT}>
                {"季节"}
              </Text>
              <Chip
                label="自动"
                small
                active={seasonPick == null}
                onTap={() => props.onSelectSeason(null)}
              />
              {SEASONS.map(s => (
                <Chip
                  key={s}
                  label={`${SEASON_GLYPH[s]}${SEASON_ZH[s]}`}
                  small
                  active={seasonPick === s}
                  onTap={() => props.onSelectSeason(s)}
                />
              ))}
              <Spacer />
            </HStack>

            <HStack spacing={4} frame={{ maxWidth: "infinity" }}>
              <Text font={{ name: "Menlo-Bold", size: 8 }} foregroundStyle={FAINT}>
                {"天气"}
              </Text>
              {WEATHER_OPTIONS.map(opt => (
                <Chip
                  key={opt.label}
                  label={opt.label}
                  small
                  active={manual === opt.value}
                  onTap={() => props.onSelectWeather(opt.value)}
                />
              ))}
              <Spacer />
            </HStack>

            <HStack spacing={6} frame={{ maxWidth: "infinity" }}>
              <Text font={{ name: "Menlo-Bold", size: 8 }} foregroundStyle={FAINT}>
                {"陪伴"}
              </Text>
              <Chip
                label={props.autoRoam ? "🐾 自由散步 开" : "🐾 自由散步 关"}
                small
                active={props.autoRoam}
                onTap={props.onToggleAutoRoam}
              />
              <Chip
                label={props.haptics ? "◌ 触感 开" : "◌ 触感 关"}
                small
                active={props.haptics}
                onTap={props.onToggleHaptics}
              />
              <Spacer />
            </HStack>

            <HStack spacing={6} frame={{ maxWidth: "infinity" }}>
              <Text font={{ name: "Menlo-Bold", size: 8 }} foregroundStyle={FAINT}>
                {"居民"}
              </Text>
              {ACTIVE_CHARACTERS.map(c => (
                <Text
                  key={c.id}
                  font={{ name: "Menlo", size: 8 }}
                  foregroundStyle={INK}
                  padding={{ horizontal: 7, vertical: 4 }}
                  background={plate(6, "rgba(255,255,255,0.08)")}
                >
                  {`${c.badge} ${c.name}（入住中）`}
                </Text>
              ))}
              {UPCOMING_CHARACTERS.map(c => (
                <Text
                  key={c.id}
                  font={{ name: "Menlo", size: 8 }}
                  foregroundStyle={FAINT}
                  padding={{ horizontal: 7, vertical: 4 }}
                  background={plate(6, "rgba(255,255,255,0.04)")}
                >
                  {`${c.badge} ${c.name}（即将入住）`}
                </Text>
              ))}
              <Spacer />
            </HStack>
          </VStack>
        ) : null}

        {/* 治愈台词胶囊 + 退出键 */}
        <HStack spacing={8} frame={{ maxWidth: "infinity" }}>
          <Text
            font={{ name: "Menlo", size: 10 }}
            foregroundStyle={hasNote ? INK : DIM}
            padding={{ horizontal: 10, vertical: 6 }}
            background={plate(9, PANEL_FILL, hasNote ? NOTE_EDGE_WARM : PANEL_EDGE)}
          >
            {hasNote
              ? props.note!
              : props.onExit == null
                ? "摸摸小鲸鱼 · 点夜空许愿 · 点地面散步"
                : "摸摸她 · 点夜空许愿 · 三击退出"}
          </Text>
          <Spacer />
          {props.onExit == null ? null : (
            <Text
              font={{ name: "Menlo-Bold", size: 9 }}
              foregroundStyle={GOLD}
              padding={{ horizontal: 9, vertical: 6 }}
              background={plate(7)}
              onTapGesture={props.onExit}
            >
              {"✕ 退出"}
            </Text>
          )}
        </HStack>

        {/* 清爽主控制条 */}
        <HStack spacing={6} frame={{ maxWidth: "infinity" }}>
          <Chip label={`⏱ ${SPEED_LABEL[speedIdx]}`} active={speedIdx > 0} onTap={props.onSpeed} />
          <Chip label={paused ? "▶" : "⏸"} active={paused} onTap={props.onPause} />
          <Chip label={VOL_LABEL[props.level]} active={props.level > 0} onTap={props.onVolume} />
          <Chip label={MUSIC_LABEL[props.music]} active={props.music > 0} onTap={props.onMusic} />
          <Chip label="✦ 调校" active={drawerOpen} onTap={props.onToggleDrawer} />
          <Spacer />
          <Chip label="◱ 收起" onTap={props.onToggleHud} />
        </HStack>
      </VStack>
    </VStack>
  )
}
