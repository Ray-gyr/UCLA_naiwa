# UCLA 奶蛙

保留原奶蛙神社，新增单人生存游戏与三维模型查看器。

## 本地运行

```sh
npm install
npm run dev:survival
```

打开 http://127.0.0.1:5180/survival.html。模型查看器为 `/models.html`，原神社为 `/index.html`。可用 `SURVIVAL_PORT=5181 npm run dev:survival` 指定端口。

游戏为第一视角：WASD 移动、鼠标转向、左键抛掷、滚轮调节抛物线高低、右键切换奶蛋/奶屎、空格跳跃、E 释放主动技能，Esc 暂停。点击画面锁定鼠标后转向。手机使用左侧摇杆、右侧拖动视角和投掷/技能按钮。

## 排行榜

复制 `.env.example` 为 `.env`，填写 `UPSTASH_REDIS_REST_URL` 和 `UPSTASH_REDIS_REST_TOKEN`；也兼容原神社使用的 `KV_REST_API_URL` / `KV_REST_API_TOKEN`。部署到 Vercel 时设置同名服务端环境变量。不要给变量添加 `VITE_` 前缀，也不要提交 `.env`。

`api/survival.js` 记录姓名、角色、存活秒数，按时间降序返回前 20 名。使用独立 Redis 前缀 `naiwa:survival:v1`，不会覆盖神社统计。未配置数据库时保留本机记录。成绩接口校验签名、重复提交与服务器经过时间，但客户端游戏不具备完整防作弊能力。

## 构建与验证

```sh
npm run test:survival
npm run build
```

`npm run build:survival:3d` 另可生成可离线打开的 `previews/survival-3d.html`，离线版使用本机排行榜。

全部 16 个 GLB 位于 `public/models/`，生成记录与参考视图位于 `references/`。奶粉与普通奶蛙使用相同网格，只替换皮肤颜色。代码与素材授权范围见 `LICENSE` 和 `NOTICE.md`。

场景参考 BV1GA1QzwELm 的明亮池核泳池：米白小方砖、挑高立柱、蓝绿波纹水面、彩旗和瓷砖浮台。浮板消失前 2 秒闪烁。站在水中不动每 5 秒溅水；奶猫手动跳跃高度为普通角色的 1.8 倍。
