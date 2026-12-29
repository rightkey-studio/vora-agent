# Q 版 Vora 形象包

桌面伙伴的衣服、配饰和播放器。不知道窗口、伙伴和语音的存在，方案见[桌面伙伴](../../docs/desktop-companion/README.md)。

| 文件 | 内容 |
| --- | --- |
| `catalog.json` | 衣服和配饰的名单、名字、头顶高度、眨眼区间，大小的范围；`turns` 表示这套会转头 |
| `art/<衣服>/` | 每个动作一张图集（WebP，4×4 格），会转头的另有八个朝向；`preview.png` 用在菜单和设置页；`poster.webp` 是待机第一格的小图（约 16 KB），图集还在读的时候先画它 |
| `art/hats.json` | 每套衣服每一帧里帽子放在哪 |
| `figure.mjs` | 播放器：换装、切动作、看向一点、判断某一点有没有画着她；`onStage` 告诉页面现在画的是小图还是她本人 |
| `smooth.mjs` | 站得比较大时用的播放器：在素材的帧之间补出画面，跟着屏幕刷新率播，最高 60 帧。先读要用的动作，其余逐个补读；`prepare` 提前备好下一套衣服，`pause` 让她停住。新手引导用它，需要 WebGL2 |
| `follow.mjs` | 转头的时机和路线 |
| `import.mjs` | 从素材包生成 `art/` |

## 换素材

```bash
node packages/companion/import.mjs <素材包>/hd/assets
```

会清空并重建 `art/`，约一分半。素材包不进仓库。新增衣服或配饰时，在 `import.mjs` 的名单里加一项，再核对 `catalog.json`；节日日期在 `packages/theme/season/calendar.mjs`。
