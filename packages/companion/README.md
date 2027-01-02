# Q 版 Vora 形象包

桌面伙伴的衣服和播放器。节日配饰在[节日包](../theme/season/README.md)里。不知道窗口、伙伴和语音的存在，方案见[桌面伙伴](../../docs/desktop-companion/README.md)。

| 文件 | 内容 |
| --- | --- |
| `catalog.json` | 衣服的名单、名字、头顶高度、眨眼区间，大小的范围；`turns` 表示这套会转头 |
| `art/<衣服>/` | 每个动作一张图集（WebP，4×4 格），会转头的另有八个朝向；`preview.png` 用在菜单和设置页；`poster.webp` 是待机第一格的小图（约 16 KB），图集还在读的时候先画它 |
| `art/hats.json` | 每套衣服每一帧里帽子放在哪，也就是头在哪；没有自己位置表的配饰按它放，`smooth.mjs` 补帧也靠它 |
| `wear.mjs` | 读当季的配饰：图和每一帧的位置 |
| `figure.mjs` | 播放器：换装、切动作、看向一点、判断某一点有没有画着她；`onStage` 告诉页面现在画的是小图还是她本人 |
| `smooth.mjs` | 站得比较大时用的播放器：在素材的帧之间补出画面，按屏幕刷新节奏播放。新手引导用它，需要 WebGL2。说话和微笑留在当前衣服里，其他表情用到才读，过渡完成后释放。`prepare` 只预读下一套的一个动作。她出现后，所有图集合计每个刷新周期最多上传 4 MiB |
| `follow.mjs` | 转头的时机和路线 |
| `import.mjs` | 从素材包生成 `art/` |

## 换素材

```bash
node packages/companion/import.mjs <素材包>/hd/assets
```

会清空并重建 `art/`，约一分半。素材包不进仓库。新增衣服时，在 `import.mjs` 的名单里加一项，再核对 `catalog.json`；已有的节日配饰要给新衣服补上位置，缺了 `register.mjs` 会报错。
