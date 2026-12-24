# 雪落之夜 · Snowfall Eve

[在线漫步](https://yanshaoqwq.github.io/snowfall-eve/) · [火盆旁的长椅](https://yanshaoqwq.github.io/snowfall-eve/?walk=1&view=bench) · [铜铃合奏](https://yanshaoqwq.github.io/snowfall-eve/?walk=1&view=bells) · [热可可](https://yanshaoqwq.github.io/snowfall-eve/?walk=1&view=cocoa)

在电脑或手机浏览器里逛雪镇、捧雪抛球，或和朋友一起敲铃、做热可可。整座小镇共用一张地图，约 412 × 464 米，六条街道串起市集、教堂、木屋和雪灯广场。

GitHub Pages 点击「开始漫步」即加入同一个公共街区，最多同时 40 人，无需房号。位置、外观、昵称和约见地点对其他玩家可见。满员或断网时仍可单人漫步，浏览器会自动重试。

[港湾圣诞树](https://yanshaoqwq.github.io/snowfall-eve/?walk=1&view=harbour) · [雪中教堂](https://yanshaoqwq.github.io/snowfall-eve/?walk=1&view=chapel) · [市集摊位](https://yanshaoqwq.github.io/snowfall-eve/?walk=1&view=stalls)

## 附近语音

进入街区后，电脑按住 V 或在手机上按住「说话」，首次使用需要允许麦克风。松开就关麦。设置里的「附近语音」可改为按一次持续开麦，再按一次关闭。打开聊天、设置，切出窗口或断开连接都会关麦。刷新后不会自动开麦。

声音通过街区服务器实时转发，同房间 12 米内的人可以听到，随距离衰减并有左右方向。游戏服务器不保存录音。可在设置里单独静音附近的人，或把接收音量调到零。接收语音无需授权麦克风。发送语音需要 HTTPS 或本机回环地址。

## 进屋取暖

[高层公寓](https://yanshaoqwq.github.io/snowfall-eve/?walk=1&view=apartment) · [街角咖啡馆](https://yanshaoqwq.github.io/snowfall-eve/?walk=1&view=lounge) · [教堂](https://yanshaoqwq.github.io/snowfall-eve/?walk=1&view=nave)

[北星书店](https://yanshaoqwq.github.io/snowfall-eve/?walk=1&view=books) · [冬青花店](https://yanshaoqwq.github.io/snowfall-eve/?walk=1&view=flowers) · [冬日面包房](https://yanshaoqwq.github.io/snowfall-eve/?walk=1&view=bakery)

走近门灯，按 F 或点「开门」，门扇打开后直接走过门槛。站在门边也能关门。走近座位按 F 坐下，按 Z 或点「躺下」休息。也可以对着空椅直接按 Z。长椅、长沙发和教堂长凳能横躺，横躺会占用两个座位。单人椅、短沙发或旁边有人时会向后靠。空地可以仰躺看雪，旅馆客房床边可按 F 躺下。移动、按空格、F 或点「起身」站起来。

地图上 119 栋建筑各有一处入口，其中 112 栋是店铺。同类店铺共用部分陈设。玻璃门沿原立面开合，门洞只保留原门扇和门框。玻璃采用轻微菲涅耳反射与折射，能从街上看到暖屋内饰。教堂和钟塔礼堂的木质双门向内开启。根据距离和朝向，桌面端在 28 米内、触控端在 19 米内按需预览一间室内，保留上一间以便回头。支持后台建模的设备分帧上传家具，离开街段后释放。旅馆前台后方的走廊通向两间客房。室内按左右外墙和后窗的位置铺设地板，宽店铺设有侧厅和靠窗座位。门的开关由每位玩家自己控制，玩家位置和座位使用街区坐标。

## 星灯接力

从出生点附近的光环出发，沿钟塔、东街、港湾三条路线，独自探索或和同街区的玩家分头跑。按住 Tab 查看当前目标。每条路线共五站，第 2、5 站用雪球击中亮星，其他站穿过光环即可。最后在教堂广场依次击中三颗亮星，共 18 站。亮灯后有 30 秒烟花，随后新一轮自动开始。开启系统减少动态效果时不显示烟花。

在设置中可以关闭接力显示和互动。公共街区的进度保留到房间清空或服务重启，断网时可以单人继续，重连后以公共进度为准。

[星桥广场](https://yanshaoqwq.github.io/snowfall-eve/?walk=1&view=north) · [北街漫步](https://yanshaoqwq.github.io/snowfall-eve/?walk=1&view=promenade)

## 运行

建议用 Node.js 22 和支持 WebGL 的浏览器。在项目根目录执行

```powershell
npm ci
npm start
```

打开[本地小镇](http://127.0.0.1:4173)，点击「开始漫步」。另开终端执行 `npm test`，可检查地图、出生点、通行路线、雪球与小游戏。

## 和朋友一起玩

在设置底部点击「QQ 群」可复制群号 1132513497。

在「设置 → 我的角色」填写昵称，选择玻璃街区的约见地点。按 H 或点「招手」挥手。按 Enter 或点「聊天」发消息，Esc 收起。消息同房可见，可屏蔽，服务器不保存历史，页面保留最近 30 条。按住 Tab 或地图按钮，可看到朋友的昵称和指向约见点的虚线。

在线版在「设置 → 我的角色」显示公共街区人数。本地 Node 版在「设置 → 我的角色 → 公共房间」查看人数、切换或新开房间。把带有 `?room=2` 的地址分享给朋友即可指定房间。房间是公开的，首次进入遇到满员会分到其他房间。房主可在启动前设置 `$env:ROOM_SIZE = "12"`，每间支持 2 至 40 人，默认 24 人，服务器共 40 个连接。进出建筑保留房号。

进入**同一服务器、同一房间的同一区域**就能互相看见。默认仅本机可访问。局域网联机时，房主可在 PowerShell 中这样启动

```powershell
$env:HOST = "0.0.0.0"
npm start
```

朋友访问房主的局域网地址，例如 `http://192.168.1.20:4173`。端口可用 `PORT` 修改。本地联机使用同源的 /visitors WebSocket。

## 操作

**手机和平板**　左手推摇杆走路，轻推慢走，点「奔跑」切换速度。右手滑动画面环视。按住「捧雪」揉好雪球，再按住「抛雪」蓄力，滑动瞄准，松手投出。靠近长椅或小游戏时，互动键会变成「坐下」或「加入」。按住左上角的地图查看街区，右上角打开设置。支持横竖屏。

**我的角色**　在设置中选择发型与瞳色、冬装，拖动角色转身，切换近景和全身预览。四组发型与瞳色可搭配四套剪裁不同的冬装。低头可见自己的大衣、手套和靴子。角色带有微笑，会眨眼，呼吸时肩膀和头部轻轻起伏。浏览器会记住你的选择，橱窗倒影、第一人称手套和联机外观会一起更新。

**键盘和鼠标**

| 操作 | 按键 |
| --- | --- |
| 移动、环视、跳跃 | WASD、鼠标、空格 |
| 奔跑、慢步 | 按住 Shift、按住 C（备用 Ctrl） |
| 长椅坐下、起身 | 靠近面向长椅按 F，按 F、移动键或空格起身 |
| 躺下、起身 | 对着座位、坐着或在空地按 Z，客房床边也可按 F，移动或空格起身 |
| 随手捧雪 | 按住 E 或鼠标右键 |
| 抛雪球 | 按住鼠标左键或 Q 蓄力，松开投出 |
| 玻璃街区地图、回到起点 | 按住 Tab、按 R |
| 打开设置、继续漫步 | Esc 或 P |
| 音乐播放或暂停、下一首、音量 | M、N、− / + |

在设置里可以切换全屏、画质，调节步速、视角起伏、环视灵敏度、音乐和能见度，也可以返回首页。能见度默认 105 米，可调至 50–200 米，数值越小雾越浓。站定约 4 秒或坐下约 2 秒后，视角随呼吸慢慢起伏。默认起伏 20%，环视灵敏度 0.80×，保留以前手动保存的数值。将「视角起伏」拉到 0% 或启用系统的减少动态效果，可关闭步行、呼吸和捧雪时的视角起伏。

通过游戏设置进入全屏并允许键盘锁定后，短按 Esc 收起聊天或切换设置。可以在设置中退出全屏。Alt+Tab 仍用于切换应用。游戏接收右键拖动，在右键按住及松开后的短时间内请求浏览器确认离开。浏览器自行处理的手势和系统快捷键仍可能生效。

## 静态发布

执行 `npm run build` 生成 `dist/pages/`。线上站点连接 Cloudflare Worker，所有玩家由同一个 Durable Object 同步。运行 `npx wrangler deploy` 可更新服务，若更换域名需同步更新 company.js 的地址和 worker.mjs 允许的来源。其他静态预览保留单人小游戏。

## 玻璃街区

沿起点的东西向大街向西，在西街右转向北走到尽头就是[雾中钟塔](https://yanshaoqwq.github.io/snowfall-eve/?view=clock&walk=1)。从起点向东直行可到[彩灯交叉口](https://yanshaoqwq.github.io/snowfall-eve/?view=crossing&walk=1)。按住 Tab 查看地图。

可以到[火盆边的长椅](http://127.0.0.1:4173/?walk=1&view=bench)坐下看雪。每张长椅可以坐两个人，坐下后可以向两侧各转约 85°，起身后可自由转向。鼠标和触屏的环视都有缓动和转速限制。

从起点向前走，在圣诞树和咖啡电车前可以找到两位雪人。试试瞄准鼻尖、树枝手臂或帽沿。雪球能从空隙飞过，打中物体时会溅出雪粉，雪印沿表面附着后慢慢消散。

靠近以下地点按 **F** 加入，再按 **F** 离开。两种小游戏都可以独自玩，也可以中途加入朋友。

- [市集 · 铜铃合奏](http://127.0.0.1:4173/?walk=1&view=bells)　听完示范，轮流抛雪球敲响对应的铃。七只铃从左到右为 Do、Re、Mi、Fa、Sol、La、Si，不加入也能自由敲。按 M 暂停背景音乐后仍可敲铃。在设置的「音乐与音效」里单独调节市集铜铃，拉到 0 即可静音。三轮依次为 3、5、7 个音。轮到自己时按 G 重听，合奏完成后按 G 再来一曲。
- [电车咖啡铺 · 热可可](http://127.0.0.1:4173/?walk=1&view=cocoa)　90 秒内并行处理三张订单。Q / E 换单，↑ / ↓ 选配料，光点进入金区时按空格加工。完成三步后再按空格交杯。合做同一单、精准把握火候和连续交付都有加分，结算后按空格重开。

想安静逛逛，可以从[火盆旁](http://127.0.0.1:4173/?walk=1&view=fire)走向[教堂](http://127.0.0.1:4173/?walk=1&view=church)，也可以直接去[雪灯广场](http://127.0.0.1:4173/?walk=1&view=park)、[灯饰拱廊](http://127.0.0.1:4173/?walk=1&view=arcade)或[木屋街](http://127.0.0.1:4173/?walk=1&view=cottages)。

## 音乐

开始漫步时音乐淡入。通过直达链接进入时，点击画面或按移动键开始播放。Esc 设置里可以调节背景音乐的音量和空间混响，混响默认为 42%，拉到 0% 即可关闭。浏览器会记住上述设置。环境音独立控制风声、火炉和脚步，拉到 0 可静音。风由浏览器合成，雪地、湿路、木地板和壁炉采用实录。素材来源见 [许可清单](music/CREDITS.md)。

**可选彩蛋「作者的礼物」**　如果服务器项目根目录存在 `SMEE,SONO MAKERS - 星座の見分け方は.mp3`，刷新后在 Esc 设置的「音乐与音效」区会出现礼物按钮。点击后用这首歌替换普通歌单并单曲循环，再点一次恢复歌单。构建静态站点时，若根目录有此文件，会作为 music/gift.mp3 一起发布。移走原文件后重新构建会移除输出目录内的礼物曲。

三首 MP3 随项目提供，作者均为 Kevin MacLeod（incompetech.com）。原录音按 [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/) 授权，未剪辑，播放时做音量渐变与可调混响。发布时请保留署名和许可链接。

| 原曲及出处 | 文件 |
| --- | --- |
| [Silent Night](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100075) | `music/silent.mp3` |
| [It Came Upon a Midnight Clear](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100191) | `music/midnight.mp3` |
| [Jingle Bells (Calm)](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100188) | `music/bells.mp3` |

市集铜铃录音及角色模型来源与许可见 [music/CREDITS.md](music/CREDITS.md)。
