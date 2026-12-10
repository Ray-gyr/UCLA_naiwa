# UCLA 奶蛙

保留原奶蛙神社，新增单人生存游戏与三维模型查看器。

## 本地运行

```sh
npm install
npm run dev:survival
```

打开 http://127.0.0.1:5180/survival.html。模型查看器为 `/models.html`，原神社为 `/index.html`。可用 `SURVIVAL_PORT=5181 npm run dev:survival` 指定端口。

游戏为第一视角：WASD 移动、鼠标转向、左键抛掷（抬头扔得高、低头扔得近，抛物线只由视角高低决定）、滚轮或 1/2 键或右键切换奶蛋/奶屎、空格跳跃、E 释放主动技能，Esc 暂停。投掷物栏在屏幕底部中间。点击画面锁定鼠标后转向。手机使用左侧摇杆、右侧拖动视角和投掷/技能按钮。

## 排行榜

复制 `.env.example` 为 `.env`，填写 `UPSTASH_REDIS_REST_URL` 和 `UPSTASH_REDIS_REST_TOKEN`；也兼容原神社使用的 `KV_REST_API_URL` / `KV_REST_API_TOKEN`。部署到 Vercel 时设置同名服务端环境变量。不要给变量添加 `VITE_` 前缀，也不要提交 `.env`。

开局前必须填名字：没填就点「下水」会弹出「签个名再下水」弹窗（规则和接口一致：去掉首尾空格后 1–24 字、不含控制字符），名字存在本机 localStorage `naiwa:survival:name`，下次自动带上。`api/survival.js` 记录姓名、角色、存活秒数，按时间降序返回前 100 名。**账户 = 设备**：浏览器第一次打开时生成随机账户 id（localStorage `naiwa:survival:account`，不在排行榜接口里返回），一个账户只留最高纪录。**名字独占**：名字去掉首尾空格、全半角统一、不分大小写后比较，被别的账户占用时 `start` 返回 409，前端重新弹出名字弹窗；账户改名会释放旧名字。榜上只显示前 100 名（`TOP`，前后端各一处），自己的那行高亮；100 名以外只在榜下显示「你目前第 X 名」，结算页也会说排第几名。数据在 `naiwa:survival:v2:*`（`scores` 有序集合：账户 → 秒数；`rows` 账户 → 名字/角色/秒数；`names` 名字 → 账户；`accounts` 账户 → 名字），旧的 `v1` 数据没有动。使用独立 Redis 前缀 `naiwa:survival:v1`，不会覆盖神社统计。未配置数据库时保留本机记录。成绩接口校验签名、重复提交与服务器经过时间，但客户端游戏不具备完整防作弊能力。

## 构建与验证

```sh
npm run test:survival
npm run build
```

`npm run build:survival:3d` 另可生成可离线打开的 `previews/survival-3d.html`，离线版使用本机排行榜。

全部 16 个 GLB 位于 `public/models/`，生成记录与参考视图位于 `references/`。奶粉与普通奶蛙使用相同网格，只替换皮肤颜色。代码与素材授权范围见 `LICENSE` 和 `NOTICE.md`。

场景是"无尽泳池"式的空旷水池：浅黄绿色浓雾、清澈的绿色水面（着色器画出池底瓷砖和水纹）、带白色水沫边的大块瓷砖平台、半嵌在墙里的巨大瓷砖柱、彩色灯串；池边没有台阶，瓷砖墙直接从水面立起。场地 30×23 米，平台 1.6 米见方。灯光只有半球光和一盏无阴影平行光（加手边一盏小补光），没有阴影贴图，计算量很低。第一视角有一双跟所选角色同色的奶蛙手捧着当前投掷物（`src/survival/hands.js`）；玩家自己的角色模型看不到，西格玛仍用 3D 模型。投掷音效每次随机音调和快慢；脚步声用真实录音：`node scripts/make-survival-steps.mjs` 从 `assets/voices/` 里的两段走路录音（水里 / 平台）自动切出单步（每步 0.4 秒一格，起点对准落脚、音量统一），输出 `src/survival/media/steps-{water,slab}.wav`；脚本用本机 Chrome 解码 MP3，不需要 ffmpeg。每一步在镜头晃动的最低点（落脚）触发，左右脚轮流、略带声像，随机选一格且不连续重复；跳起落地会响一声更重的。步频在 `render3d.js` 的 `4.5+3*stride`（满速约 0.42 秒一步）。西格玛追人速度为 `src/survival/config.js` 中 `RULES.monsterSpeed`（巡逻时为它的 45%）。西格玛只能在水里走，最多走到平台边缘（身体半径 `RULES.monsterRadius`）；被平台挡住时会沿平台边绕过去，目标在平台上时就停在平台边等。被抓时视角转向西格玛、它凑到脸前，同时奶龙大笑，然后画面淡出到结算。浮板消失前 2 秒闪烁。投掷物栏图标由 `python scripts/make-survival-icons.py` 从 `references/views` 抠图生成到 `src/survival/media/`。站在水中不动每 5 秒溅水；奶猫手动跳跃高度为普通角色的 1.8 倍。
