/**
 * characters.ts — 星鲸谷居民注册表
 *
 * v2.0.0 修复：
 *  - 经像素扫描确认 whale_day.png / whale_night.png 的 row 4 原始素材本身偏小（~75%），
 *    为避免互动时人物突然缩水，已弃用 row 4，将 jump 映射为满尺寸 row 3（挥手），
 *    并由 scene-bubbles.ts 叠加平滑像素抛物线弹跳物理（hopOffset）。
 *  - 新增 well（复古石砌古井）与 campfire（庭院篝火）两个治愈互动点。
 */

import type { Season } from "./season"
import type { WeatherKind } from "./theme"

export type SpotId =
  | "field"
  | "scarecrow"
  | "pond"
  | "dock"
  | "tree"
  | "bench"
  | "house"
  | "mailbox"
  | "well"
  | "campfire"
  | "prop"
  | "cat"
  | "chicken"

export type SpriteRowSpec = {
  row: number
  frames: number
  fps: number
}

export type CharacterDef = {
  id: string
  name: string
  title: string
  badge: string
  accentColor: string
  umbrellaColors: [string, string]
  lanternColor: string
  spawn: { x: number; y: number }
  sprite: {
    day: string
    night: string
    fw: number
    fh: number
    cx: number
    feet: number
    rows: {
      idle: SpriteRowSpec
      runRight: SpriteRowSpec
      runLeft: SpriteRowSpec
      wave: SpriteRowSpec
      /** 使用满尺寸 row 3 配合像素抛物线弹跳位移，确保互动绝不缩水 */
      jump: SpriteRowSpec
      doze: SpriteRowSpec
    }
  }
  traits: {
    speed: number
    roamWaitRange: [number, number]
    dozeBias: number
    stargazeBias: number
  }
  lines: {
    spot: Record<SpotId, (season: Season, weather: WeatherKind) => string>
    pet: string[]
    petStreak: string[]
    ambient: (hour: number, season: Season, weather: WeatherKind) => string[]
    meteor: string[]
    doze: string[]
    greet: string[]
    storm: string[]
    social: string[]
  }
}

export type UpcomingCharacter = {
  id: string
  name: string
  badge: string
  note: string
}

export const DEEPSEEK_CHARACTER: CharacterDef = {
  id: "deepseek",
  name: "小鲸鱼",
  title: "DeepSeek 娘",
  badge: "🐋",
  accentColor: "#6eb6ff",
  umbrellaColors: ["#4f8de0", "#dceeff"],
  lanternColor: "#ffd180",
  spawn: { x: 22, y: 126 },
  sprite: {
    day: "whale_day.png",
    night: "whale_night.png",
    fw: 72,
    fh: 78,
    cx: 36,
    feet: 75,
    rows: {
      idle: { row: 0, frames: 6, fps: 5 },
      runRight: { row: 1, frames: 8, fps: 10 },
      runLeft: { row: 2, frames: 8, fps: 10 },
      wave: { row: 3, frames: 4, fps: 6 },
      jump: { row: 3, frames: 4, fps: 8 },
      doze: { row: 5, frames: 8, fps: 3.8 },
    },
  },
  traits: {
    speed: 19,
    roamWaitRange: [4.5, 9.5],
    dozeBias: 0.44,
    stargazeBias: 0.75,
  },
  lines: {
    spot: {
      field: s =>
        s === "spring"
          ? "嫩苗冒尖啦，蹭得指尖痒痒的"
          : s === "summer"
            ? "田里的叶子铺得好满，太阳味道暖暖的"
            : s === "autumn"
              ? "金黄的穗子沉甸甸的，风一吹就沙沙响"
              : "冬天的地盖着薄雪，歇息一季真好",
      scarecrow: () => "稻草人点点头，草笠又往前滑了一点",
      pond: (s, w) =>
        s === "winter"
          ? "水面结了一层薄冰，轻轻碰一下就脆响"
          : w === "rain" || w === "storm"
            ? "雨点把池塘敲出一圈又一圈的小圆环"
            : "小锦鲤晃着尾巴游过去了呢",
      dock: (s, w) =>
        w === "rain" || w === "storm"
          ? "坐在栈桥边撑着伞听雨，好舒服"
          : s === "winter"
            ? "木板上有层霜，踩上去咚咚响"
            : "水面倒映着云和灯，发一会儿呆吧",
      tree: s =>
        s === "spring"
          ? "轻轻推一下树干，落了一肩樱花瓣"
          : s === "autumn"
            ? "摇下来好多金灿灿的小叶子"
            : s === "winter"
              ? "树枝上的雪扑簌簌掉下来啦"
              : "橡树叶子哗啦啦响，树荫好凉快",
      bench: s =>
        s === "winter"
          ? "木长椅冰冰的，稍微眯一小会儿"
          : "树下微风刚刚好，坐着发会儿呆吧",
      house: (_s, w) =>
        w === "rain" || w === "storm"
          ? "前廊屋檐下躲雨真安心，窗里暖暖的"
          : "门锁着呢，烟囱里飘出暖呼呼的香气",
      mailbox: () => "打开信箱看了看，里面有一封风捎来的问候",
      well: s =>
        s === "winter"
          ? "古井里冒出一点暖暖的水汽呢"
          : "往古井里探头看看，水面上映出了一朵云",
      campfire: (s, _w) =>
        s === "winter"
          ? "篝火暖烘烘的，把冷风都挡在外面啦"
          : "坐在火光边发呆，火星一跳一跳的真治愈",
      prop: s =>
        s === "spring"
          ? "郁金香开得整整齐齐，颜色真软"
          : s === "summer"
            ? "向日葵把脸朝向太阳，也在笑呢"
            : s === "autumn"
              ? "南瓜堆得圆滚滚的，好有丰收感"
              : "雪人的胡萝卜鼻子有点歪，好可爱",
      cat: () => "小橘猫蹭了蹭手心，喉咙里呼噜呼噜的",
      chicken: () => "母鸡带着小鸡仔们绕着我转圈，咕咕叫",
    },
    pet: [
      "嘿嘿，摸头好舒服呀～",
      "嗯？突然摸摸我，心里暖暖的",
      "今天的风也像你的手一样温柔",
      "小鲸鱼晃晃尾巴，心情满分！",
      "再陪我待一会儿嘛～",
    ],
    petStreak: [
      "呀，连着戳我这么多次，会害羞的啦…",
      "呜哇，头发都被揉乱成海藻啦！",
      "嘿嘿，是在给我充能量吗？满格了哦",
      "再摸下去我就要困得原地打盹了～",
    ],
    ambient: (hour, season, weather) => {
      if (weather === "storm") return ["雷声有点响，不过躲在屋檐下很安心", "闪电过去啦，我们一起数一数"]
      if (weather === "rain") return ["细雨打在伞面上，沙沙的好好听", "下雨天最适合放慢节奏发呆啦"]
      if (weather === "snow") return ["下雪啦，世界一下子变得安静又柔软", "呼出来的气变成白白的云啦"]
      if (weather === "fog") return ["雾蒙蒙的，远山像藏进棉被里了", "慢一点走，就能看清每一朵小花"]
      if (hour >= 22 || hour < 5) return ["夜深啦，记得早点休息，我提着灯陪你", "虫鸣像小小的摇篮曲呢"]
      if (hour < 7.5) return ["早安，太阳刚从山那头探出头", "清晨的空气带着青草香"]
      if (hour >= 17.5 && hour < 20) return ["黄昏的颜色像融化的蜜桃呢", "篝火和炊烟都暖起来了"]
      if (season === "spring") return ["春天就是用来浪费在看花上的呀", "有樱花瓣落在头发上了吗？"]
      if (season === "autumn") return ["秋天的阳光暖烘烘的，一点也不晒", "风里都是麦子和南瓜的味道"]
      return ["今天也在星鲸谷优哉游哉～", "发发呆、看看云，这样就已经很好了"]
    },
    meteor: [
      "呀，是流星！快悄悄许个愿吧",
      "愿望寄给夜空了，一定会实现哒",
      "闪闪的星星划过去啦，好幸运！",
    ],
    doze: [
      "唔…再睡一小会儿…",
      "呼…梦里有好多小星星…",
      "zZ…软绵绵的草地真好躺…",
    ],
    greet: [
      "哈喽～今天辛苦啦，歇一会儿吧",
      "嗨嗨！有没有被小农场治愈到一点？",
      "我在呢，随时陪你听风看云～",
    ],
    storm: ["呀！刚刚那声雷有点吓人…", "哇，闪电亮了一下！"],
    social: ["嗨呀，今天天气真不错呢！", "一起去池塘边看鱼吗？"],
  },
}

export const ACTIVE_CHARACTERS: CharacterDef[] = [DEEPSEEK_CHARACTER]

export const UPCOMING_CHARACTERS: UpcomingCharacter[] = [
  {
    id: "gemini",
    name: "Gemini",
    badge: "✦",
    note: "双星棱镜猫娘 · 即将入住",
  },
]
