# 雪落之夜 · 店内陈设参考

实景照片来自 Wikimedia Commons 与 Unsplash，仅供观察构造和陈设。游戏不会请求这些照片，静态构建也不包含本地审查页和高模。

## 从公寓到教堂

最新的[室内对照](../.art-review/atelier/rooms-review.html)包含四家旅馆的平面和各类内景实拍。旅馆前厅设接待台和等候区。走廊两侧各两间客房，衣柜挡住从门口看向床头的视线，挂衣钩下放行李架。卫浴沿走廊侧集中布置。茶室的收银台朝向客人，身后是备茶通道。

运行 `node tools/check-rooms.mjs`，按当前街道重新生成所有房间，以移门打开时的可行走区域检查座椅、床和物件。楼梯、移门动画与关门时的阻挡另见 `interiors.test.mjs`。

### 早期对照

在项目目录双击 [.art-review/rooms27/index.html](../.art-review/rooms27/index.html)。选择楼层后，用左右键换机位。「改动前」与「改动后」使用相同的视角，「竖屏」显示 390 × 844 流畅画质的实拍。次卧和物件互动只有新画面，入户全景只有横屏。展开页底的「实景参考」可以看 18 张本地缩略图，点击后打开来源页。

### 从街上看楼上的灯

从[4 号咖啡馆](https://yanshaoqwq.github.io/snowfall-eve/?walk=1&view=lanterns)横走几步，观察工位、百叶窗和会议桌如何彼此遮挡。隔街的[阳台住宅](https://yanshaoqwq.github.io/snowfall-eve/?walk=1&view=balconies)有实体栏杆，沿街走到[南边路口](https://yanshaoqwq.github.io/snowfall-eve/?walk=1&view=lofts)还能从侧面看进高楼。越靠近楼下，视线越容易先碰到顶棚，可以辨认木梁、顶灯和木格。

这些楼层只供街外观看。`geometry.js` 的 `upperRoom` 让相邻两到三扇窗共用房间坐标，按立面和楼层固定陈设与亮灯状态。北墙反转窗序，仍以室外观察者的左右为准。3 号公寓正面十格和转角四格真窗不使用这套材质。

`textures.js` 的 `upperAtlas` 在本机绘制一张 1024 × 1024 图集。每种后墙、家具和窗边装饰各有八种画法，另外八格留给顶棚、侧壁和地板。`renderer.js` 的 `windowRoom` 沿视线求出最近的墙面，再依次叠入位于玻璃后约 1.24 米的家具和 0.27 米的窗边装饰。侧墙和楼板会挡住更深处的物体。倒影使用镜像视点重新投影。远处先淡出窗边物件，再淡出家具，保留室内明暗。没有新增逐窗绘制或逐层下载。

本地[街景与菜单对照](../.art-review/atelier/living-review.html)收录住宅窗景、标题与室内灯光变化。

### 楼梯口往左走

| 楼层 | 住宅 | 从客厅到书房 |
| --- | --- | --- |
| 2、6、10 | 藏书 | 冬景组画下摆书，沙发与两把扶手椅围桌。由单门进入两侧都有书架的独立书房。 |
| 3、7 | 唱片 | 沙发朝窗，唱机和唱片靠墙。长条灯下的书房从侧面也能通往厨房。 |
| 4、8 | 花房 | 两层花架面对沙发，矮柜和高窗围出开放书房。主卧、次卧有木架床和束帘。 |
| 5、9 | 船模 | 木格栅分开阅读角与工作区。工作台连通厨房，卧室矮柜上也能看到帆船。 |

窗边保留两张椅子，窗帘和侧墙颜色逐层变化。厨房、卫浴、洗衣间和折返楼梯上下对齐。每层仍有两张床，座位数按 16、15 交替。大堂和四套布置各用一列光照贴图。楼板上下表面、家具、灯和蒸汽跟随同一套楼层索引。详细房间在内存中复用厨房、卫浴和通道。

从[公寓对街](https://yanshaoqwq.github.io/snowfall-eve/?walk=1&view=windows)或 18 号礼品店望向公寓，再绕行到广场一侧。每层面向主街的十格窗和转角客厅的四格窗对应同一个房间。靠近楼下仰视能看见顶棚木条、窗帘、窗台上的盆栽和阅读灯。站远一些能看到靠窗座椅、吊灯和客厅。卧室床头仍是实墙。

街道预览沿用楼板、楼梯、窗台、四套客厅布局和光照，省去背墙后的卧室与厨卫细节。模型上传完成后，渲染器按两面玻璃的位置和视野决定哪些楼层开窗。外墙开口、玻璃、灯和家具共用此次结果。有人时只给对应楼层换上精细家具，空置楼层继续共用预览。室内仍按玩家高度绘制当前及相邻楼层。

楼板绕楼梯井连续铺设，首层天花和二楼地面是同一块楼板的两面。墙顶收进天花，地毯的镶边与底色拼在同一平面。移门两侧的门套分成内外两条，拉手总厚 11.5 厘米，收进宽 13.2 厘米的夹墙。走廊经过、接近门口、有人停在门中间三种情况沿用原来的开门条件。

### 桌上的物件

站在桌边，稍微低头对准物件，出现提示后按 **F** 或点触屏按钮。可以喝咖啡、品茶、续茶、尝点心、翻书、看烛台和看唱片。再按一次会看到第二条文字。唱片只展示纸标和封套上的字。离开室内后清空本次阅读进度，重新进门从第一条开始。

互动位置来自详细房间里实际建出的杯口、桌面、书页和烛身。收纳杯、空杯、登记簿、吊灯上的蜡烛没有提示。检测距离为 1.84 米以内，需看向物件，隔墙、闭合的移门和不同楼层会阻挡互动。提示沿用原有按钮和文字条，站立时优先查看对准的物件。坐下或躺下后按 F 起身。开启「减少动态效果」或把「视角起伏」调为 0 仍可读到全部内容。

### 教堂

正门和圣坛上方的八瓣玫瑰窗共用一圈有进深的窗框，外侧用石材，内侧用木色和黄铜。钟楼拱洞补上内壁，钟口向内翻边，钟锤从下方可见。圆顶灯窗保留原来的十字窗梃，增加侧壁和覆雪窗台。中殿纵拱落在相邻柱头上，侧窗拱线延伸到两边。短悬臂梁、斜撑和垂直木杆支承拱顶，环形烛灯多了一道下圈和独立的承蜡盘。四组灯下的暖光按实际灯环的位置计算。审查页的圆顶和钟楼用了架高机位。

### 实景来源与取舍

- [起居室](https://images.unsplash.com/photo-1513694203232-719a280e022f?w=900)与[开放客厅](https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?w=900)用于比较面对面围坐和面向窗户的布置。保留沙发背后的行走空间，用地毯划出小客厅。
- [双人床](https://commons.wikimedia.org/wiki/File:Bedroom_king_size.jpg)与[木床](<https://commons.wikimedia.org/wiki/File:Bedroom_with_wooden_bed_(1133).jpg>)用于安排床头灯、成对枕头、木框和床尾的留空。
- [厨房](https://images.unsplash.com/photo-1556912172-45b7abe8b7e1?w=900)用于安排连续台面、吊柜与挂杆。[酒店浴室](https://commons.wikimedia.org/wiki/File:A_modern_styled_hotel_bathroom.jpg)和[浴室陈设](https://commons.wikimedia.org/wiki/File:Badezimmer_02.JPG)用于安排镜前灯、挂巾和浴缸边的瓶子。
- [冬季圣彼得教堂](<https://commons.wikimedia.org/wiki/File:St_Peter's_Church,_St_Alban's_in_winter_-_geograph.org.uk_-_661884.jpg>)与[雪中的圣米迦勒教堂](<https://commons.wikimedia.org/wiki/File:St_Michael's_Church,_Sittingbourne,_Winter_2009_-_geograph.org.uk_-_1628273.jpg>)用于区分积雪的水平窗台与较暗的窗洞。
- [乌尔姆教堂钟组](<https://commons.wikimedia.org/wiki/File:Church_bells_of_Ulm_Minster_(2019).jpg>)与[雷克雅未克钟楼](<https://commons.wikimedia.org/wiki/File:Big_bells_of_Hallgrímskirkja,_Reykjavík.jpg>)用于检查钟口外扩的轮廓、悬挂位置和下垂的钟锤。
- [芬兰普尔基拉教堂内殿](https://commons.wikimedia.org/wiki/File:Pulkkila_Church_Interior_20090627.JPG)、[悉尼圣安德烈教堂木桁架](https://commons.wikimedia.org/wiki/File:St_Andrews_Sydney_08_hammer_beam_roof.jpg)、[查尔斯顿教堂内殿](<https://commons.wikimedia.org/wiki/File:Interior,_St._Michael's_Episcopal_Church,_French_Quarter,_Charleston,_SC_(49451719703).jpg>)与[枝形灯](https://commons.wikimedia.org/wiki/File:Candelabro_al_interior_de_la_Compañía_de_Jesús.jpg)用于检查木拱跨度、梁下斜撑、吊灯的悬挂点和承盘。
- [咖啡馆](https://images.unsplash.com/photo-1554118811-1e0d58224f24?w=900)、[慈光院](https://commons.wikimedia.org/wiki/File:Jikouin.jpg)和[有马温泉](https://commons.wikimedia.org/wiki/File:Arima_Grand_Hotel13n3200.jpg)用于对照吧台和低桌。热饮按不同杯口高度设定互动点，茶壶和茶杯可以分别选中。

### 复查方法

运行 `npm.cmd test` 检查十层往返、每层的床脚和座位、楼板面积、移门行程、物件遮挡以及教堂的三条通道。浏览器实拍需在本地用 `$env:PORT='4327'` 启动 `node serve.mjs`，在另一个终端运行 `node .art-review/rooms27/check.mjs`。设置 `$env:PHONE='1'` 可测竖屏和减少动态效果，设置 `$env:ONLY='actions'` 可复测物件互动。审查脚本使用本机 Edge 与本地的 Playwright，未纳入发布依赖。

转角复查覆盖二楼卧室外、五楼浴室门前和十楼长走廊。相机每次横移 3 厘米，共走 12 厘米，再回到中点，比较同机位亮度。这个检查能发现明显的局部跳变，仍需在实际手机上确认不同深度缓冲精度下的表现。

## 热茶与烛光

双击本地的 `.art-review/warm26/index.html`，可以看六段同机位游戏实拍。选择「对照」后左右拖动分界线，左侧是改前的静帧，右侧是改后的动图。「定格」显示动图首帧。页面和动图只保存在本地。

- 街角咖啡馆的热气从拉花表面升起。机器下的空杯、保温架和后墙上倒扣的杯子保持静止。茶房的杯口较低，蒸汽起点跟随茶水高度。
- 坐到面包房的圆桌旁，可以看到两杯热饮和一支蜡烛。火苗从固定的烛芯向上弯曲。靠近时亮斑收窄，能看清焰心。公寓壁炉旁的几支蜡烛各自摆动。
- 游戏只在室内显示这两种新动效。把「视角起伏」调到 0 或在系统中开启「减少动态效果」，蒸汽和烛焰摆动都会关闭。俯视杯中拉花时，蒸汽也会淡出。

### 实现和检查

`interiors.js` 的 `hotDrink` 给每杯饮品生成两条带状网格。每个顶点保存杯中液面中心、边缘编号和相对高度。条带之间重复首尾顶点，避免相邻茶杯被三角形连起来。`room-worker.js` 随房间传输这块缓冲区。公寓的公共家具和四套楼层布置各有自己的顶点范围。

`renderer.js` 在家具和灯光之后绘制半透明蒸汽，保留深度测试，关闭深度写入。每杯占 1,440 字节，公寓大堂、公共部分和四套布置合计 33 杯，共 47,520 字节。普通房间合并为一次绘制，公寓上层只绘制公共部分和当前布置。蒸汽在 1.85 至 3.6 米之间淡出。退出房间后随原有房间缓存一起管理。

详细模型中，`candle` 把摆动相位和烛芯以上的负高度写入发光面的空闲纹理坐标。`meshVertex` 用它们计算弯曲幅度。`candlePower` 是烛芯小光点的亮度标记，近看时收窄亮斑，外围光晕保持不变。街景预览沿用静态火焰。

## 近看小物件的表面

本机双击 `.art-review/baked26/index.html` 查看 30 组同机位对照。拖动分界线，或按左右键换机位。「查看烘焙细节」可以移动光源，单独检查颜色、法线和光泽。

另一个本地页面 `.art-review/baked26/sculpts.html` 可以旋转查看 22 块高模表面。选「素模」能看清茶壶的凸点和铜铃的凹刻。器壁沿上下沿敞开，叶片、酥皮、缝线等局部按纹理坐标展开。游戏里的器底、壶嘴、提梁和握把由房间网格提供。

- 咖啡馆看冬青瓷杯、碟心和拉花。空杯和倒扣杯沿用同一釉面。法压壶的泡沫层、钢箍和木钮分别接光。两种朝向的咖啡罐都把纸封朝向过道。
- 茶房看铸铁壶上的交错凸点、黄铜腰线、弯木提梁和梅枝茶盏。面包房看可颂卷层、肉桂螺旋、草莓籽和蛋糕切面。
- 旅馆看黄铜铃罩的刻花、皮箱的粒面和带边缝线。花店和公寓看带浅刻纹的陶盆、折起的叶片和青釉花瓶。

### 重新烘焙

使用 Node 22.14 或更新的兼容版本，安装项目的开发依赖后在根目录运行。常规构建直接复制已生成的图集。更改纹样或图集布局后才需要重新烘焙。

```powershell
npm.cmd run bake:props
npm.cmd test
npm.cmd run build
```

加上 `npm.cmd run bake:props -- --models` 可同时导出带顶点色的二进制 PLY 到 `.art-review/baked26/sculpts/`。坐标以米为单位，Y 轴向上。本地对照页记录本次验收的画面，不随重烘焙刷新。烘焙图集保持 2 倍纹素采样，高模审查网格默认使用 `1.25` 倍图集岛屿尺寸。这样保留近看的轮廓和浮雕，同时把 22 块表面从 7,087,966 个三角形降到 2,760,550 个，生成的审查页从约 15 MB 降到约 6.7 MB。需要极近距离检查时可使用 `--model-scale 2`，只会增加 PLY 和审查页，不会改变游戏里的图集。

高模 PLY 的网格尺寸写在文件头的 `comment grid` 中，`high.mjs` 会按这个尺寸重建索引，并检查每个网格的顶点数、面数和范围。`verify-high.mjs` 还会在 22 个表面上检查原色、素模、法线、旋转和 320 像素窄屏。高模是离线检查资产，游戏仍使用低开销房间网格加烘焙法线，避免把 PLY 载入运行时。

1. `tools/prop-sculpts.mjs` 定义截面、毫米级位移、底色、光泽和原创矢量图案。`tools/bake-props.mjs` 在每个纹素上取 2 × 2 个网格样本，计算切线空间法线和局部环境遮蔽。22 块表面合计 7,087,966 个三角形。
2. `decor/props.webp` 宽 1024、高 2048。上半区为含遮蔽的颜色，下半区的红、绿通道存法线偏移，蓝通道存光泽。各区留 8 像素边距。结果量化后使用无损 WebP 编码。图集约 1.01 MiB，按 RGBA8 计入多级纹理后约占 10.67 MiB 显存。
3. `interiors.js` 中的 `propTiles` 与烘焙工具共用。旋转体按截面弧长分配纹理，盘碟和液面用平面投影。标记 `-8` 使用图集原色，`-7.75` 再乘顶点颜色。不要使用比 `-8` 更小的标记，以免打包到有符号短整型时溢出。
4. `renderer.js` 仅在首次准备带有这些物件的详细房间时请求图集，室内绘制期间借用脚印纹理单元。无导数扩展时保留颜色、几何法线和光泽，图集尚未就绪或解码失败时沿用顶点颜色。

## 近看陈列

本地双击 `.art-review/counter26/index.html` 查看烛台、收银机和托盘的 12 组同机位对照。拖动分界线比较细节，按左右方向键切换视角。

- 书店橱窗和面包房餐桌在街景预览中保留烛身和火焰。靠近后能看到接蜡盘、下凹的蜡面、烛芯和蜡滴。
- 两家面包房的收银机朝向相反。顾客和店员都能正向读到可颂的价钱，柜后能看到斜面按键、抽屉和卷起的小票。咖啡馆显示热可可的价格。
- 面包夹的弯簧与两侧夹头贴住盘底，木握把略微抬起。叠放的木盘由下层盘沿承托，茶房换成深红金边漆盘。

在本地双击 `.art-review/models26/index.html`，拖动分界线对照同一角度的改前和改后画面。左右方向键切换机位，「实坐视角」打开这家店里实际入座的截图。对照页、截图和检查脚本只保存在本地工作区。

- 咖啡馆沿柜台走到另一侧，可以看见三组压力表和冲煮头。甜点柜按菜单摆草莓夹心、巧克力方糕和柑橘芝士蛋糕。
- 面包房的柜台和货架各有一套品种。柜台摆可颂、肉桂卷和小面包，柜后摆纸封吐司、圆面包和果酱餐包。镜像店面的价签随柜台转向。
- 茶房的提梁壶有内收的壶嘴，杯边摆梅花和叶形茶点。屏风上格两面都有菱形木条。
- 书店的五张原创封面复用店牌下方的图集空位。两本书背靠背立在橱窗里，店内和街上各看见一幅。阅读桌的字行随纸页起伏。
- 玩具铺的木帆船用横梁悬挂，展台模型另有托架。另一家分店可近看双翼机起落架和环线列车。街景预览保留弯轨与车轮。

## 冬青花店

高花桶在中层，矮盆栽沿两边展开。工作台留出剪裁区，窗边用一束主花和两束配花。另一家分店用浅釉碗栽白水仙，展台上方悬一层木板，两盆花分放两端。

[横滨 · 青山花市](<https://commons.wikimedia.org/wiki/File:Aoyama_Flower_Market_(Yokohama_JOINUS).JPG>) · [埼玉 · 大宫站花店](<https://commons.wikimedia.org/wiki/File:2015-06-26_Flower_shop_in_%C5%8Cmiya_Station_(Saitama).jpg>)

## 玩具铺

双翼机悬在展台正上方，轨道绕着小镇一圈。积木留在靠近座位的矮桌上。另一家分店把展台做成小港口，木帆船停在短栈桥旁，船头和船尾各有一根吊线。

[布达佩斯 · 兴趣商店内景](<https://commons.wikimedia.org/wiki/File:A_De%C3%A1k_Ferenc_t%C3%A9ri_Hobby_bolt_bel%C3%BCl._Fortepan_14651.jpg>) · [玩具商店 · Exit Through the Toy Shop](<https://commons.wikimedia.org/wiki/File:Exit_Through_the_Toy_Shop_(8512678343).jpg>)

## 圣诞礼品店

木台上分层摆盒子，丝带和包装纸靠近收银机。另一家分店以墨绿色木柜衬托黄铜圆环里的玻璃球，展台上方错落悬挂星星和红球。

[台北 · 礼品店](<https://commons.wikimedia.org/wiki/File:A_gift_shop_in_Taipei_(1052106113).jpg>) · [世博会 · 纪念品店](<https://commons.wikimedia.org/wiki/File:Expo_2012_Official_Gift_Shop2.JPG>)

## 街角咖啡馆

点单和取餐沿长吧台展开。长桌与圆桌各有自己的灯，走道留在两排灯之间。

[Clayworks Café](<https://commons.wikimedia.org/wiki/File:Clayworks_Cafe.jpg>) · [Happy Goat Coffee](<https://commons.wikimedia.org/wiki/File:Happy_Goat_Coffee_(35006899851).jpg>)

## 冬日面包房

沿面包柜分段吊灯，入口用小份糕点。靠墙的陈列架从前侧打光，餐区另设低灯。

[巴黎 · 面包房销售柜台](<https://commons.wikimedia.org/wiki/File:Bakery_sales_counter_in_Paris.jpg>) · [杯子蛋糕陈列](<https://commons.wikimedia.org/wiki/File:Crumbs-Bake-Shop-Cupcake-Display.jpg>)

## 北星书店

低台保持视线开阔，书墙在两侧。后墙用分格书架围合阅读区，书桌避开主要通道。

[卢米埃尔兄弟摄影中心 · 书店](<https://commons.wikimedia.org/wiki/File:Bookshop_at_The_Lumiere_Brothers_Center_for_Photography.jpg>) · [先锋书店 · 书籍陈列](<https://commons.wikimedia.org/wiki/File:Books_in_Libraire_Avant-Garde.jpg>)

