# 节日

一个节日是 `packs/` 下的一个文件夹。应用的代码里不写节日的名字，加一个节日只加文件夹。

```text
packs/spring/
  season.json              日期、飘什么、桌面伙伴戴什么、问候
  desk/                    新对话页：<动作>.json 是和平时版的差别，加上用到的图；night.webp、day.webp 是首帧
  companion/               桌面伙伴：每件配饰一张图，places.json 是每套衣服每一帧放在哪
```

| 字段 | 内容 |
| --- | --- |
| `shown` | 出现的日期，首尾都算。每年一样写 `["12-15", "01-01"]`，每年不同写 `["2027-01-30", "2027-02-20"]`，可以写几段 |
| `fall` | 页面上飘什么，现在只有 `snow` |
| `companion` | 配饰的名字、戴上后的头顶高度 `headTop`、从下往上的几件 `wears` |
| `greeting` | 欢迎语换成什么、哪几天。不受「季节性点缀」开关影响 |

除了 `season.json`，都可以没有。几个节日重叠时，用天数少的那个。

## 加一个节日

1. 在 live2d-studio 里画好、拆好图层，运行 `node scripts/studio/season.mjs <节日> --to <本仓库>`，它会写好 `desk/` 和 `companion/`。做法见那边的 `live2d-split` 技能。
2. 写 `season.json`，运行 `node packages/theme/season/register.mjs`。缺图、缺某套衣服的位置、日期写错，这里都会报出来。
3. 随下一版应用发出去。

农历节日每年在 `shown` 和 `greeting.on` 里加一段新日期。去掉一个节日，删掉文件夹再运行一次 `register.mjs`。

| 文件 | 内容 |
| --- | --- |
| `packs.mjs` | `register.mjs` 生成的名单，应用读它，不手改 |
| `calendar.mjs` | 今天是哪个节日、到哪天、问候什么 |
| `dress.mjs` | 把节日的差别合进平时版的动作 |
| `scene.js` | 飘落的雪 |
