# 精灵图配色与代码校正

## 生成前的配色约束

每套风格使用自己的已确认母图和配色表。配色表保存皮肤、衬衫、领带、裙子、袜子、鞋子和头发的基色、亮部与暗部。使用 sRGB 十六进制颜色，记录母图哈希及取样区域。取样避开描边、腮红、反光和半透明边缘。换装后重新确定服装配色。

同一套动作、九方向循环和过渡图共用配色表。每次生成都附上母图，并追加相同的配色段落。提示词明确所有十六格共享光源方向、白平衡、曝光、饱和度和材质颜色。角度变化允许局部阴影变化；同一材质的基色保持一致。

```text
母图 -> 材质配色表 -> 每张图的公共提示词 -> 十六格逐帧检查
                                              |
                                    调色选区 -> 代码校正 -> 播放复查
```

可复用提示词模板：

```text
Use the attached approved character as the color reference for ALL SIXTEEN cells of this 4-by-4 atlas and for every action and direction. Apply one shared material palette throughout the sheet: skin midtone {skin_base}, skin highlight {skin_light}, skin shadow {skin_shadow}; shirt {shirt}; tie {tie}; skirt {skirt}; socks {socks}; shoes {shoes}; hair {hair_base}, hair highlight {hair_light}, hair shadow {hair_shadow}. Values are sRGB color targets sampled from the reference. Keep exposure, white balance, saturation, light color and light direction constant in every cell. Preserve material base colors through turns, blinks and expressions. Keep blush localized and preserve its approved intensity. Use the same highlight and shadow color families in all sixteen cells. Keep the supplied rendering style and original transparent background.
```

使用前替换全部占位符。不要凭空编写“原图精确色值”。像素风沿用离散色阶；插画风保留渐变、笔触和抗锯齿。十六格共用色表可以减少漂移，提示词无法保证精确像素颜色。生成完成仍须比较同材质区域，并检查跨图集切换。

## 生成后的本地补救

用户授权代码调色后，直接运行本地 Pillow 程序。此步骤不调用生成模型，不消耗生图额度。

1. 保留源图和源清单，选择该风格的参考待机图。
2. 配置材质选区、取样区域、羽化半径和单通道修正上限。
3. 导出并检查选区，重点排查头发高光、眼睛、腮红和服装。
4. 执行校正，检查深浅背景、完整循环、首尾及方向过渡。

`color_correct.py` 读取 `source/actions/*.png` 与 `source/atlases/*.png`。输出目录必须全新，且与源目录互不包含。输出相同目录结构、灰度选区与 `color-report.json`。程序使用参考图十六帧的中高亮材质分位数中位数作为目标。逐帧计算有上限的 RGB 偏移，选区内部羽化；接近通道边界时衰减修正量，避免高光截断。

```sh
python3 scripts/color_correct.py SOURCE OUTPUT references/color-profile-painted.json
```

配置文件的 `frame_size` 必须匹配实际单帧。`selection.ranges` 依次约束 R、G、B、R−G、G−B、B/R。`sample_box` 使用单帧坐标。`min_component` 排除分散的小片区域。`min_samples` 不足时程序报错，需检查选区后重新执行。`target` 可提供经过核验的 RGB 目标；省略时从参考图取样。`headroom` 至少等于 `max_shift`。

[像素版参数](color-profile-pixel.json)与[插画版参数](color-profile-painted.json)只适用于本批 EVA 素材。它们校正皮肤，对其他角色、画布或服装必须重新取样。插画版保留原渐变透明度，禁止在调色时二值化 alpha 或量化调色板。

需要修正衣服时，为每种材质分别提供经检查的灰度选区和取样区域。`mask_root` 可替代自动选区：目录内按 `actions/idle/00.png` 等形式提供全部十六帧灰度蒙版。白色允许修正，黑色保护，灰色控制强度。服装选区须排除皮肤、眼白、配饰和背景。同一色系的皮肤与头发可能连通，颜色阈值无法独立证明材质身份；人工检查或外部蒙版负责该边界。

## 验收与导入

1. 比较源图与结果的尺寸、alpha、透明像素 RGB，以及选区外的完整像素。
2. 检查报告的源哈希、结果哈希、每帧偏移、改动数量和通道截断数量。
3. 逐帧查看选区，按实际时序播放，并检查快速切换和循环首尾。
4. 更新消费清单与资源清单的哈希，使用播放器验证角色切换及设置恢复。

程序通过可证明透明度、位置和受保护像素不变。肤色自然度、阴影方向与材质选区仍需视觉验收。RGB 偏移不会修复造型、肢体或阴影位置错误。局部腮红与暗部可以保留合理差异。

2026-11-03 的像素样片曾直接叠加偏移并截断越界颜色，出现高光通道截断。当前方法在通道边界衰减偏移，校验要求截断为零。像素版与插画版分别保留自身参考色，用户美术确认与程序检查分开记录。
