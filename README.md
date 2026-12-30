# 星鲸谷物语 · Starwhale Valley

[![release](https://img.shields.io/github/v/release/Mayntya/starwhale-valley-scripting?color=7ab05c&label=release)](https://github.com/Mayntya/starwhale-valley-scripting/releases/latest)
[![license](https://img.shields.io/badge/license-MIT-7ab05c)](./LICENSE)
[![platform](https://img.shields.io/badge/platform-Scripting%20%C2%B7%20iOS%20%2F%20macOS-e8c07a)](https://www.scripting.fun)

一个住进屏幕里的治愈系像素农场活屏保：天色按真实时间流动，庄稼按季节换装，天气取自你头顶那片云。不用肝、不用点，只要静静看着小鲸鱼（DeepSeek 娘）在错落温暖的星鲸谷里优哉游哉地散步、打盹、烤火、逗猫逗鸡、撑伞听雨、抬头许愿，就能慢慢放松下来。

<p align="center">
  <img src="docs/scene-day.png" width="24%" alt="清晨的农场" />
  <img src="docs/scene-dusk.png" width="24%" alt="黄昏，小鲸鱼在跑" />
  <img src="docs/scene-night.png" width="24%" alt="夜里提着灯" />
</p>

## 安装

**一键导入**（链接永远指向最新 release，不用管版本号）：
<https://www.scripting.fun/import_scripts/?urls=%5B%22https%3A%2F%2Fgithub.com%2FMayntya%2Fstarwhale-valley-scripting%2Freleases%2Flatest%2Fdownload%2FStarwhale-Valley.scripting%22%5D>

手动：去 [最新 release](https://github.com/Mayntya/starwhale-valley-scripting/releases/latest) 下载 `Starwhale-Valley.scripting`，用 Scripting App 打开即可。

导入后有两个入口：

| 入口 | 怎么进 | 说明 |
|---|---|---|
| **全屏壁纸** | 脚本库 → 点「星鲸谷物语」 | 点右上角 `✕`，或连点画面三下退出 |
| **首页标签** | Scripting 首页 → 长按空位 → 选「星鲸谷物语」 | 常驻，切走自动暂停，没有退出键（退出会杀掉这个实例） |

想当真正的「壁纸」用就走第二个：它会一直活着，一整天自己变。

## 能干什么

| 模块 | 说明 |
|---|---|
| **天光与空气感** | 9 个时段关键帧平滑插值，真实月相与流星许愿，地平线暖霞柔光、羽状云丝、山腰薄雾、晴日阳光微尘（春天混杂蒲公英绒毛），并含节日彩蛋 |
| **四季** | 春樱花 / 夏葵花 / 秋麦穗落叶 / 冬雪人积雪，草地、山、树、水面、花棚屋顶与装饰一起换装 |
| **天气** | 真实 WeatherKit 天气，32 种气象收敛成 6 类；拿不到就自己推算，**永不白屏**。雨丝、雪片、雾、闪电雷鸣都有 |
| **农场与风景** | 逐行 Y-Sort 精耕农田、红木小花棚/谷仓（冬季覆雪、夜间微光窗、屋顶蓝雀）、柴火垛与木桶、干草卷与浆果灌木、庭院篝火与原木坐凳、复古石砌古井、岔口木头指路牌、前景青苔树桩与小蘑菇、池岸芦苇与鹅卵石、橡树知更鸟，以及 Mac 宽屏左右翼自动延展庄园风景 |
| **居民与陪伴** | 满尺寸恒定弹跳物理，小鲸鱼会自主散步、打盹、烤火、撑伞、提灯；支持轻点摸头与夜空许愿，并内置多角色居民架构（可拓展接入新居民） |
| **控制面板与调校** | 顶部时钟/真实月相/天气卡、底部主条与可展开「✦ 调校」抽屉（时段速览、季节、天气、自由散步、触感开关，偏好自动持久化） |
| **声音** | 风 / 鸟 / 虫 / 雨 / 静夜五层自动混音 + 昼夜双主题无缝循环 BGM（白昼马林巴 ↔ 静夜八音盒平滑交叉淡化）+ 材质感知脚步声与互动音效。**零音频素材，全是算出来的** |
| **不打扰** | 静止后可自动收起面板；点右下角 `▤` 或轻点画面就能叫回来 |

## 怎么玩

- **点地面** —— 小鲸鱼走过去，落点自动避开池塘水面与建筑碰撞盒
- **轻点小鲸鱼** —— 摸头互动，触发可爱弹跳、爱心粒子与专属台词
- **点夜空 / 晴空** —— 夜里可以召唤许愿流星，晴朗白天也有小彩蛋
- **走到东西旁边** —— 13 处互动点各有反应、音效和台词：
  - **农田** 按季节换词并逐行遮挡穿行、**稻草人** 被戳得点两下头
  - **池塘** 与 **栈桥** 荡开涟漪，冬天结冰、**古井** 垂听水声回响
  - **篝火** 烤火取暖、**橡树** 与 **长椅** 落花落叶掉雪、打盹小憩
  - **农舍** 与 **信箱** 暖光木响、**季节摆件** 郁金香 / 向日葵 / 南瓜堆 / 歪鼻子雪人
  - **小猫** 摸了呼噜、**小鸡** 绕圈咕咕叫
- **面板与抽屉按钮** —— `实时 / ×60 / ×600` 倍速、`⏸` 暂停、`♪` 环境音三档、`♫` 音乐三档、`✦ 调校`（时段速览 / 季节 / 天气 / 自由散步 / 触感）、`▤` 收起、`✕` 退出
- **点天气卡** —— 快速循环切换晴 / 云 / 雨 / 雷 / 雪 / 雾，方便预览不同天气
- **想看完一整天** —— 开 `×600`，一天约 2 分半

## 声音

带耳机再开一遍，农场是会响的。风鸟虫雨静夜五层按时间 / 天气 / 季节连续加权混音，每道闪电配一声雷（画面和声音共用同一张节拍表，平均 9 秒一道）。背景音乐包含白昼马林巴与静夜八音盒两套 38.4 秒无缝循环旋律，随暮色与破晓平滑过渡。走在不同地面（草地 / 石板 / 雪地 / 木栈桥）会发出不同材质的脚步声，摸头、许愿、逗猫、看井、跨年远空烟花也各有音效。

声音走 `ambient` 会话：静音键一拨就静，也不会打断你在听的东西。

## 四季与天气

<p align="center">
  <img src="docs/season-spring.png" width="23%" alt="春" />
  <img src="docs/season-summer.png" width="23%" alt="夏" />
  <img src="docs/season-autumn.png" width="23%" alt="秋" />
  <img src="docs/season-winter.png" width="23%" alt="冬" />
</p>

<p align="center">
  <img src="docs/weather-rain.png" width="31%" alt="秋日黄昏下雨" />
  <img src="docs/weather-snow.png" width="31%" alt="冬日黄昏飘雪" />
  <img src="docs/whale-closeup.png" width="31%" alt="小鲸鱼特写" />
</p>

## 更多

- 版本历史与每版改了什么：[Releases](https://github.com/Mayntya/starwhale-valley-scripting/releases)
- 实现细节、双端画布与 Y-Sort、调音参数、新角色接入指南、Roadmap：见 [docs/TECH.md](docs/TECH.md)

## 致谢

- 小鲸鱼精灵图来自 [petdex.dev](https://petdex.dev/pets/deepseek)，**版权归原作者**，本仓库仅作个人学习展示，原作者如有异议会立即替换为自制素材
- 运行环境：[Scripting](https://www.scripting.fun) —— 在 iPhone / Mac 上写 SwiftUI / Canvas 的脚本 App
- 名字向《星露谷物语》致敬，纯属玩梗

## 许可

代码以 [MIT](./LICENSE) 授权。`docs/` 里的截图与角色精灵图版权归各自原作者，不在 MIT 范围内。
