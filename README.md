# 雪落之夜 · Snowfall Eve

[在线漫步](https://yanshaoqwq.github.io/snowfall-eve/) · [火盆旁的长椅](https://yanshaoqwq.github.io/snowfall-eve/?scene=1&walk=1&view=bench) · [铜铃合奏](https://yanshaoqwq.github.io/snowfall-eve/?scene=1&walk=1&view=bells) · [热可可](https://yanshaoqwq.github.io/snowfall-eve/?scene=1&walk=1&view=cocoa)

在桌面浏览器里逛雪镇、捧雪抛球，或和朋友一起敲铃、做热可可。默认场景「玻璃街区」约 412 × 394 米，六条街道串起市集、教堂、木屋和雪灯广场。

在线版可单人游玩。和朋友联机时，请按下方说明启动小镇服务器。

## 运行

建议用 Node.js 22 和支持 WebGL 的桌面浏览器。在项目根目录执行

```powershell
npm ci
npm start
```

打开[本地小镇](http://127.0.0.1:4173)，点击「开始漫步」。另开终端执行 `npm test`，可检查地图、出生点、通行路线、雪球与小游戏。

## 和朋友一起玩

进入**同一服务器的同一场景**就能互相看见。默认仅本机可访问。局域网联机时，房主可在 PowerShell 中这样启动

```powershell
$env:HOST = "0.0.0.0"
npm start
```

朋友访问房主的局域网地址，例如 `http://192.168.1.20:4173`。端口可用 `PORT` 修改。对外部署需要运行 Node.js，并让反向代理把同源的 `/visitors` WebSocket 连接转给它。GitHub Pages 只托管静态文件，无法单独承载多人服务和街区小游戏。

## 操作

| 操作 | 按键 |
| --- | --- |
| 移动、环视、跳跃 | WASD、鼠标、空格 |
| 奔跑、慢步 | 按住 Shift、按住 Ctrl（备用 C） |
| 长椅坐下、起身 | 靠近面向长椅按 F，按 F、移动键或空格起身 |
| 随手捧雪 | 按住 E 或鼠标右键 |
| 抛雪球 | 按住鼠标左键或 Q 蓄力，松开投出 |
| 玻璃街区地图、回到起点 | 按住 Tab、按 R |
| 切换场景 | [1 雾中钟塔](http://127.0.0.1:4173/?scene=0&walk=1) · [2 玻璃街区](http://127.0.0.1:4173/?scene=1&walk=1) · [3 彩灯交叉口](http://127.0.0.1:4173/?scene=2&walk=1) |
| 打开设置、继续漫步 | Esc |
| 音乐播放或暂停、下一首、音量 | M、N、− / + |

在设置里可以切换全屏、画质，调节步速、视角起伏、鼠标灵敏度、音乐和能见度，也可以返回选景。能见度默认 105 米，可调至 50–200 米，数值越小雾越浓。站定约 4 秒或坐下约 2 秒后，视角随呼吸慢慢起伏。将「视角起伏」拉到 0% 可关闭呼吸和走路晃动。

## 静态发布

执行 `npm run build` 生成 `dist/pages/`。将这个目录的内容发布到 GitHub Pages 即可体验三个场景、玩雪、长椅和单人小游戏。静态版在浏览器内运行同一套游戏规则，支持仓库子路径。多人同步使用上面的 Node.js 服务。本地参考图和可选彩蛋曲不会被复制到静态目录。

## 玻璃街区

可以到[火盆边的长椅](http://127.0.0.1:4173/?scene=1&walk=1&view=bench)坐下看雪。每张长椅可以坐两个人，坐下后可以转头看周围。

靠近以下地点按 **F** 加入，再按 **F** 离开。两种小游戏都可以独自玩，也可以中途加入朋友。

- [市集 · 铜铃合奏](http://127.0.0.1:4173/?scene=1&walk=1&view=bells)　听完示范，轮流抛雪球敲响对应的铃。三轮依次为 3、4、6 个音。轮到自己时按 G 重听，合奏完成后按 G 再来一曲。
- [电车咖啡铺 · 热可可](http://127.0.0.1:4173/?scene=1&walk=1&view=cocoa)　90 秒内并行处理三张订单。Q / E 换单，↑ / ↓ 选配料，光点进入金区时按空格加工。完成三步后再按空格交杯。合做同一单、精准把握火候和连续交付都有加分，结算后按空格重开。

想安静逛逛，可以从[火盆旁](http://127.0.0.1:4173/?scene=1&walk=1&view=fire)走向[教堂](http://127.0.0.1:4173/?scene=1&walk=1&view=church)，也可以直接去[雪灯广场](http://127.0.0.1:4173/?scene=1&walk=1&view=park)、[灯饰拱廊](http://127.0.0.1:4173/?scene=1&walk=1&view=arcade)或[木屋街](http://127.0.0.1:4173/?scene=1&walk=1&view=cottages)。

## 音乐

开始漫步时音乐淡入。通过直达链接进入时，点击画面或按移动键开始播放。Esc 设置里可以调节背景音乐的音量和空间混响，混响默认为 42%，拉到 0% 即可关闭。浏览器会记住上述设置。

**可选彩蛋「作者的礼物」**　如果服务器项目根目录存在 `SMEE,SONO MAKERS - 星座の見分け方は.mp3`，刷新后在 Esc 设置的「音乐」区会出现礼物按钮。点击后用这首歌替换普通歌单并单曲循环，再点一次恢复歌单。该 MP3 不随项目分发。放入后，连接该服务器的玩家也能播放它。

三首 MP3 随项目提供，作者均为 Kevin MacLeod（incompetech.com）。原录音按 [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/) 授权，未剪辑，播放时做音量渐变与可调混响。发布时请保留署名和许可链接。

| 原曲及出处 | 文件 |
| --- | --- |
| [Silent Night](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100075) | `music/silent.mp3` |
| [It Came Upon a Midnight Clear](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100191) | `music/midnight.mp3` |
| [Jingle Bells (Calm)](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100188) | `music/bells.mp3` |

市集铜铃的录音来源和许可见 [music/CREDITS.md](music/CREDITS.md)。
