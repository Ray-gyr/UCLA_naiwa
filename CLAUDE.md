# UCLA 奶蛙抽签网站

一个尽量**抽象、无厘头**的 UCLA 奶蛙抽签网页：点按钮 → 摇签筒 → 出签，外放音效 + 对应奶蛙图，抽完可以导出签图、一键分享。

## 已确定的决策（用户已拍板，不要重新讨论）

- **技术栈**：Vite + 原生 JS（不用框架），部署到 **Vercel**（自动识别 Vite，`npm run build` → `dist/`）。
- **抽签规则**：无限抽，按稀有度**加权随机**。[src/config.js](src/config.js) 的 `TIER_ODDS` 写的是**每个等级的总概率（%）**，等级内平均分。数字故意凑 67 / 69 / 91 梗：SSR 0.91、上上签 6.7、大吉 9.1、中吉 6.9、小吉 6.7、大凶 69.69（合计 100）。改的时候保持这种梗数字风格。
- **抽象指数**：一半概率出梗数字（67、69、91、6.7、9.1、69.69…，见 `MEME_ABSURDITY`），SSR 固定爆表（`SSR_ABSURDITY`）。
- **功德里程碑**（`MERIT_MILESTONES`，每 100 一轮循环）：10「然而并没有什么用」、50「Huss Huss Huss」、67「6767676767」、91「还有暗广」、100 → **下一发必中 SSR**，且优先给没抽到过的 SSR，全抽到过就排除上一次的（`drawGuaranteedSSR`）。分享加的功德也会触发里程碑。
- **全站统计**：来过的人、抽过签的人、一共抽了多少签、SSR 出货数，四个小格子。**打开页面就要算 +1**（用户要求进来立刻看到自己），见下面「全站统计」。
- **小红书引流入口**：首页统计下面的黑色「🕯️ 奶蛙讣告 · 去小红书上香」卡片，链接在 `XHS_URL`（config.js）。微信里点不开小红书，点击改为复制 `XHS_SHARE_TEXT`（带口令）并提示去小红书 App 粘贴。
- **手机一屏原则**（用户要求）：结果弹窗必须在手机一屏内放下（iPhone Safari 可视区约 390×664，最长签文「水漫金山」也要放下）；首页在 390×664 内要看到标题、签筒、求签按钮、统计和小红书入口。改布局后用这两个尺寸 + 375×548 测。
- **分享**：
  - 系统分享面板（Web Share API，带 PNG 图片文件）；不支持时电脑端回退为「复制图片到剪贴板」，再不行就下载。
  - 平台按钮：X、微博、Facebook（这些只能带链接 + 文案，不能带图）。
  - 微信内置浏览器不支持以上方式 → 识别 `MicroMessenger` UA，提示「长按图片保存 / 右上角 ··· 分享」。
  - 不做二维码。
- **语言**：中文为主，夹英文梗（Bruin Walk、Deadline、GPA…），和签文风格一致。不做双语切换。

## 素材规则

- **授权**：代码 MIT（[LICENSE](LICENSE)）；图片 / 音效及其衍生文件**不在 MIT 范围**，见 [NOTICE.md](NOTICE.md)。新增素材也按这个规则，别在 LICENSE 里改成整个仓库都 MIT。

- `assets/` 是用户给的**原始素材，不要修改、不要删**。
- 签文唯一来源：[assets/txt/ucla_naiwa_fortunes.csv](assets/txt/ucla_naiwa_fortunes.csv)（UTF-8 带 BOM，两列：`签文标题,奶蛙神谕`）。代码用 Vite 的 `?raw` 直接导入，用户改 CSV 就能改签文，不要把签文硬编码进 JS。
  - 标题格式 `【等级 · 名字】`，解析出 tier（上上签/大吉/中吉/小吉/大凶/SSR）和 name。
  - 新增的签如果在 config 里没有图/音映射，按 tier 走默认映射，不能报错。
- **音效规则（用户指定，第二版）**：
  - `奶蛙-桌宠笑声.wav` → 所有**笑着的**奶蛙图（logo 捶肚大笑、4K 捶头大笑、4K 叉腰指点）
  - `嘎嘎滴啦虾.mp3` → 「抱头震惊」固定用；**不再只限震惊**
  - 其他图（`sfx: 'mix'`）→ 每次出签在 安迪 / 嘎嘎滴啦虾 里随机选一个（用户嫌安迪太多）
  - 敲奶蛙积功德用合成的木鱼声，只有 8% 概率冒一句安迪；里程碑放嘎嘎 / 笑声
- **图片规则（用户指定）**：「托腮思索」和「大笑」是奶蛙最出名的图，没有更合适的对应图时用它们兜底。
- 素材注意点：
  - `奶蛙-忧郁雨夜.jpg` 实际是 **GIF 动图**（16 帧），扩展名是错的。网页里按动图显示；导出 canvas 时只会画第一帧，这是预期行为。
  - `奶蛙-打盹.png` 是透明背景，适合做漂浮贴纸。
  - 3 张 4K 图（3840px）太大，网页用的是压缩版。

### 压缩后的素材

`scripts/optimize_assets.py`（Python + Pillow）把 `assets/` 处理成网页用的 ASCII 文件名版本，输出到 `src/media/`（**生成结果要提交**，Vercel 构建时不跑 Python）：

```
python scripts/optimize_assets.py
```

换了原图之后要重新跑一次。

## 签 ↔ 图 ↔ 音 映射

在 [src/config.js](src/config.js) 的 `SIGN_MEDIA`（按签名 name 索引）和 `TIER_DEFAULT_MEDIA`（兜底）。音效由图片决定（`IMAGES[x].sfx`，`'mix'` 由 `pickSfx()` 每次随机），不要在签上单独指定音效，保证上面的音效规则不被破坏。

## 目录结构

```
api/stats.js       Vercel Function：全站统计（Upstash Redis）
assets/            原始素材（只读）
scripts/           素材压缩脚本
src/
  main.js          入口：页面交互、抽签流程、彩蛋
  fortunes.js      解析 CSV、加权抽签
  config.js        稀有度权重、签→图映射、图→音映射、无厘头文案池
  audio.js         Web Audio 播放（iOS 需要在点击时解锁 AudioContext）
  card.js          canvas 绘制导出用签图（1080×1440，3:4 适配小红书）
  share.js         系统分享 / 剪贴板 / 下载 / 平台链接 / 微信识别
  style.css
  media/           压缩后的图片和音效（脚本生成，提交到 git）
public/            og 图、favicon（脚本生成）
index.html
vite.config.js     把 __SITE_URL__ 替换成绝对域名（og:image 需要）；本地 dev 时模拟 /api/stats
```

## 功能 & 彩蛋清单（改动时别弄丢）

- 抽签流程：签筒摇晃 + 合成咔哒声 + 假加载文案轮播 → 签飞出 → 结果弹窗（旋转光芒背景、拍立得图、神谕、宜/忌/幸运地点/抽象指数）
- 按等级的特效：SSR = 全屏彩虹 + "SSR!!!" + 爆炸彩纸；吉 = emoji 彩纸；大凶 = 屏幕震动 + 「寄」印章 + 💀 雨
- 10% 概率出现「签掉地上了」之类的额外文案
- 敲托腮奶蛙 = 电子木鱼「功德 +1」+ 木鱼声；功德里程碑见上面
- 奶蛙头上的气泡待机时每 2.2s 在「奶蛙正在思考你的命运」/「👆 点我攒功德」之间循环（用户要求，让人知道能点）；提示那句气泡变粉 + 奶蛙点头。敲的时候换吐槽，停手 3.5s 后回到循环（`setBubble` / `IDLE_BUBBLES`）
- DVD 屏保式乱飞的打盹奶蛙（撞角有奖、点它会加速）；求签按钮 z-index 比它高，别让它挡点击
- 7 连击标题 → 页面倒转「倒反天罡」
- 电脑上鼠标拖尾 🐸；切走标签页标题变「奶蛙想你了」
- 本地统计（localStorage `naiwa:stats`）：抽签次数、功德、SSR 出货数、必中标记、抽到过的 SSR、匿名访客 id
- 全站统计一行（接口不可用时自动隐藏）
- 「概率公示」从 CSV + `TIER_ODDS` 自动计算，最多两位小数、去掉末尾 0
- 页面顶部跑马灯 90s 一圈、标题彩虹 8s 一圈（用户嫌快，别再调快）

## 全站统计

- 线上：[api/stats.js](api/stats.js)。`GET` 读；`POST {vid, event:'visit'}` 页面加载时调（登记来过的人，返回值已含自己）；`POST {vid, event:'draw', tier}` 每次抽签调。人数用 Redis HyperLogLog（`naiwa:visitors` 来过 / `naiwa:users` 抽过签，`PFADD`/`PFCOUNT`）按匿名 vid 去重，抽签数和 SSR 数用 `INCR`。直接调 Upstash REST API，没有 npm 依赖。
- 本地 `.env` 里有 `UPSTASH_REDIS_REST_URL/TOKEN`（已 gitignore，别提交）。只读验证可以：`node --env-file=.env -e "import('./api/stats.js').then(async m=>console.log(await (await m.GET()).text()))"`。**不要用 POST 测线上库**，会污染真实数据。
- 需要在 Vercel 项目里 Storage → Marketplace 接入 **Upstash Redis**（免费档够用），它会注入 `KV_REST_API_URL` / `KV_REST_API_TOKEN`（或 `UPSTASH_REDIS_REST_*`）。没接入时接口返回 `{enabled:false}`，前端隐藏全站统计，不报错。
- 本地 `npm run dev` 由 vite.config.js 里的 mock 提供假数据（内存里，重启清零），只是为了能看 UI。
- 访客 id 不用 `crypto.randomUUID`（局域网 http 不是安全上下文，没有这个 API）。

## 部署

GitHub 仓库：`https://github.com/Ray-gyr/UCLA_naiwa`（分支 `main`）。Vercel 导入仓库即可，零配置。`og:image` 的域名从 Vercel 的 `VERCEL_PROJECT_PRODUCTION_URL` 自动取；绑了自定义域名就在 Vercel 环境变量里设 `SITE_URL=https://你的域名`。

## 常用命令

```
npm install
npm run dev        # 本地开发
npm run dev:lan    # 局域网模式（--host，端口 5179），手机连同一个 Wi-Fi 访问
npm run build      # 产出 dist/
npm run preview    # 预览构建结果
```

## 开发注意

- **音频**：浏览器禁止无手势自动播放。出签音效在点击后延迟播放，所以用 Web Audio，并在用户第一次点击时 `resume()` AudioContext；不要换回 `new Audio().play()` 延迟调用（iOS 会静音失败）。iPhone 静音键打开时网页没声音，这是系统行为。
- **导出图**：用 canvas 手绘，不用 html2canvas。画字前必须 `await document.fonts.load(...)`，否则导出图会是系统默认字体。图片要同源（Vite 导入的本地资源即可）避免 canvas 被污染导致 `toBlob` 失败。
- **抽象风格**是需求本身：抖动、彩虹字、乱飞的奶蛙、假加载文案、电子木鱼式「功德 +1」都是故意的。但要尊重 `prefers-reduced-motion`（关掉大幅动画，保留功能）。
- 网址用 `location.origin` 运行时获取，不硬编码域名。分享链接带 `?sign=<签名>`，打开后显示「你朋友抽到了 XX」。
- 手机优先：主要用户是在手机上从微信/小红书/IG 点进来的 UCLA 学生。
- **字体**：ZCOOL KuaiLe（@fontsource，按 unicode-range 分片，只下载用到的字）。字体 CSS 有 140KB，在 main.js 里动态 `import()` 异步加载，不要改回同步 import。这个字体的数字 `0` 像缺字方块，页面上的统计数字用系统字体。
- **分享时序**：签图在出签时就开始预渲染（`current.blobPromise`），点分享时尽量不再 await 长任务，否则 Safari 会因为丢失用户手势拒绝 `navigator.share`。
- **给用户审核用局域网模式**：跑 `npm run dev:lan`，把电脑的局域网 IP 地址（http://<IP>:5179）给用户在手机上看。注意局域网 http 不是安全上下文：系统分享面板、剪贴板 API 不可用，分享会退回「复制链接」，这些要部署到 Vercel（https）后真机测。
- **短文字别换行剩一个字**（用户在意）：浮层不要用 `left:50%` + `translateX(-50%)` 居中（宽度上限会变成半屏）；用 `left/right` + `margin:auto` + `width:fit-content`。气泡、toast 都加了 `text-wrap: balance`。新增文案后在 375 / 390 宽度下确认是一行。
- **测试**：无头 Chrome 里 `navigator.share` 会一直挂起，测不了系统分享面板，要在真机上测。剪贴板回退和微信分支可以在无头浏览器里删掉 `navigator.share` / 改 UA 测。
