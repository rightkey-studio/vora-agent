/** Copy of an open canvas. */
import * as generating from './generate/text.mjs'

const steps = {
  zh: { add: n => `添加 ${n} 个节点`, remove: n => `删除 ${n} 个节点`, move: n => `移动 ${n} 个节点`, link: n => `${n} 条连线`, edit: n => `${n} 个节点的改动`, input: n => `${n} 个节点的输入` },
  en: { add: n => `${n} nodes added`, remove: n => `${n} nodes deleted`, move: n => `${n} nodes moved`, link: n => `${n} links`, edit: n => `changes to ${n} nodes`, input: n => `input of ${n} nodes` },
}
const step = (lang, { kind, count }) => (steps[lang][kind] ?? steps[lang].edit)(count)

export const text = {
  zh: {
    ...generating.zh,
    board: '画布', loading: '正在打开画布', failed: '画布没有读到，检查网络后重试', gone: '画布已不存在，或者你没有权限查看', retry: '重试', back: '返回项目', empty: '双击空白处添加节点',
    unsaved: '未保存', retrying: '正在重试保存', saveFailed: '画布没有保存，请重试', name: '画布名称', renameFailed: '画布名称没有保存，请重试', save: '保存', cancel: '取消',
    locked: '编组正在运行，结构已锁定，改动已撤回', invalid_reference: '有文件的来源不可用，画布未保存。请移除显示“来源不可用”的节点', too_large: '画布超过大小上限，未保存。请删除部分节点或缩短过长的文字', textNotMade: '文本没有存进资产库，请重新打开画布',
    tools: '画布工具', add: '添加节点', select: '选择', hand: '拖动画布', undo: '撤销', redo: '重做', snap: '网格吸附', hideEdges: '隐藏连线', tidy: '整理画布', tidySelection: ({ count }) => `整理选中的 ${count} 个节点`, more: '更多',
    tidyKeep: '保留布局', tidyRelayout: '重新排版', tidyMarks: '按标记整理', sizing: '图片按分辨率显示', zoomOut: '缩小', zoomIn: '放大', resetZoom: '重置为 100%', fit: '适应画布',
    noUndo: '没有可撤销的操作', noRedo: '没有可重做的操作', undone: value => '已撤销：' + step('zh', value), redone: value => '已重做：' + step('zh', value),
    tidied: ({ count }) => `已整理 ${count} 个节点`, tidyAlready: '节点已经排列整齐', tidyNothing: '至少两个节点才能整理', tidyMarksNone: '还没有标记 OK 或 NG 的图片', tidyEmpty: '组里还没有节点',
    groupFew: '至少选中两个节点才能编组', groupGrouped: '选中的节点已在编组里，先解组再重新编组', selected: ({ count }) => `已选 ${count} 个节点`,
    addNodes: '节点', addTools: '工具节点', paste: '粘贴', textNode: '文本', imageNode: '图片生成', videoNode: '视频生成', upscale: '高清放大', convert: '转格式',
    rename: '重命名', copy: '复制', duplicate: '创建副本', group: '编组', ungroup: '解组', remove: '删除', editText: '编辑文本', tidyGroup: '整理组内', tidyThese: '整理', nodeTools: '节点操作',
    removeGroup: ({ name, count }) => `删除「${name}」和里面的 ${count} 个节点？`, removeGroupHint: '只想去掉这个组，可以解组，里面的节点会留在原位。', ungroupOnly: '只解组', removeAll: '全部删除',
    nodeName: '节点名称', renameHint: '双击编辑名称', newGroup: '新建组', image: '图片', video: '视频', audio: '音频', app: '应用运行', unknown: '其他节点', uploaded: '上传的图片', generated: '图片生成',
    missing: '来源不可用', deleted: '已删除', write: '双击放大编辑', mark: ({ mark }) => `已标记 ${mark}`, agentMade: '由 Agent 添加', agentEdited: '由 Agent 修改',
    portIn: ({ name }) => `${name} 输入端口`, portOut: ({ name }) => `${name} 输出端口`, cut: '删除连线', linkSelection: ({ count }) => `连接选中的 ${count} 个节点`, linkHere: ({ count }) => `连接 ${count} 个到此节点`,
    linkedSome: ({ count, skipped }) => `已连接 ${count} 个，${skipped} 个重复或会形成循环`,
    records: ({ count }) => `${count} 次生成`, setMain: '设为主图', queued: '排队中', running: '生成中', saving: '保存中', retryingRun: '上游失败，重试中（重试 1 次）', upscaling: '放大中', converting: '转换中', textFailed: '上次生成失败',
    took: ({ time }) => `耗时 ${time}`, retriedOnce: '已自动重试 1 次', refunded: '积分已退回', notCharged: '未扣积分', join: '，', minutes: (minutes, seconds) => minutes ? `${minutes}分${String(seconds).padStart(2, '0')}秒` : `${seconds}秒`,
    play: '播放', pause: '暂停', seek: '播放进度', appWeb: '在网页中查看运行过程',
    writer: ({ name }) => `编辑 ${name}`, writerTools: '文本工具', writerPlaceholder: '开始写…', copyAll: '复制全文', copied: '已复制', copyFailed: '没有复制成功，请重试', close: '关闭', length: ({ count }) => `${count} 字`,
    h1: '一级标题', h2: '二级标题', h3: '三级标题', paragraph: '正文', bold: '加粗', italic: '斜体', bullets: '无序列表', numbers: '有序列表', rule: '分隔线',
    'canvas.invalidConnection': '请选择不同节点，并避免重复或循环连接', 'canvas.mediaTakesNoInput': '文件节点不接收输入，请连到生成节点或工具节点', 'app.card.noInput': '运行卡的输入是这次运行用的文件，不能再连入',
    'canvas.referenceGif': 'GIF 不能作为生图参考', 'canvas.referenceVideo': '视频暂不能作为生图参考', 'canvas.referenceAudio': '音频不能作为生图参考', 'tool.link.one': '这个节点只接一张图片，先断开原来的连线', 'tool.link.picture': '这个节点只能接静态图片',
    'canvas.video.noGif': 'GIF 不能作为视频参考', 'canvas.video.framesImageOnly': '首尾帧只能放图片', 'canvas.video.firstFrameOnly': '这个模型只接受首帧', 'canvas.video.framesFull': '首帧和尾帧都放好了',
    'canvas.video.editSourceVideoOnly': '待编辑视频只能放视频', 'canvas.video.editSourceTaken': '已经有待编辑视频了，先移除再换', 'canvas.video.editTooLong': ({ limit }) => `待编辑视频和参考视频合计超过 ${limit} 秒，换短一些的视频`,
    'canvas.video.limitTotal': ({ count }) => count ? `参考文件最多 ${count} 个` : '这个模型不接受参考文件', 'canvas.video.limitImages': ({ count }) => `参考图最多 ${count} 张`, 'canvas.video.limitVideos': ({ count }) => `参考视频最多 ${count} 个`,
    'canvas.video.noVideos': '这个模型不接受参考视频', 'canvas.video.limitAudios': ({ count }) => `参考音频最多 ${count} 个`, 'canvas.video.noAudios': '这个模型不接受参考音频',
    'fail.upstream': '上游连接中断', 'fail.moderation': '内容未通过审核', 'fail.upstreamModeration': '模型服务方的内容审核未通过，请修改描述或参考文件后重试', 'fail.contentCheck': '内容审核暂时不可用，请稍后重试',
    'fail.promptBlocked': '输入内容未通过安全审核，请修改描述或参考文件后重试', 'fail.service': '生成服务暂不可用，请换个模型或稍后重试', 'fail.copyright': '生成结果可能涉及版权内容，请调整提示词或参考文件后重试',
    'fail.likeness': '参考文件涉及真人或公众人物，请更换后重试', 'fail.imageSize': '参考图的边长超出模型允许的范围，请换一张重试', 'fail.busy': '模型暂时无法完成这次生成，请几分钟后重试', 'fail.interrupted': '生成被中断', 'fail.reference': '参考图不可用',
    'fail.input': '生成参数无效', 'fail.rejected': '参数不被接受，请调整后重试', 'fail.noImage': '模型没有出图', 'fail.save': '结果保存失败', 'fail.model': '模型暂时不可用', 'fail.unknown': '上游生成失败', 'fail.tool': '处理失败',
  },
  en: {
    ...generating.en,
    board: 'Canvas', loading: 'Opening the canvas', failed: 'Could not read the canvas. Check the network and try again.', gone: 'This canvas no longer exists, or you cannot view it', retry: 'Retry', back: 'Back to projects', empty: 'Double-click anywhere to add a node',
    unsaved: 'Not saved', retrying: 'Saving again', saveFailed: 'The canvas was not saved. Try again', name: 'Canvas name', renameFailed: 'The canvas name was not saved. Try again', save: 'Save', cancel: 'Cancel',
    locked: 'The group is running, so its structure is locked. Your change was taken back', invalid_reference: 'A source is unavailable, so the canvas was not saved. Remove the nodes that say so', too_large: 'The canvas is over its size limit and was not saved. Remove some nodes or shorten long text', textNotMade: 'The text was not added to the library. Open the canvas again',
    tools: 'Canvas tools', add: 'Add node', select: 'Select', hand: 'Move the canvas', undo: 'Undo', redo: 'Redo', snap: 'Snap to grid', hideEdges: 'Hide connections', tidy: 'Tidy canvas', tidySelection: ({ count }) => `Tidy ${count} selected nodes`, more: 'More',
    tidyKeep: 'Keep layout', tidyRelayout: 'Lay out again', tidyMarks: 'Tidy by mark', sizing: 'Size pictures by resolution', zoomOut: 'Zoom out', zoomIn: 'Zoom in', resetZoom: 'Reset to 100%', fit: 'Fit canvas',
    noUndo: 'Nothing to undo', noRedo: 'Nothing to redo', undone: value => 'Undone: ' + step('en', value), redone: value => 'Redone: ' + step('en', value),
    tidied: ({ count }) => `Tidied ${count} nodes`, tidyAlready: 'Everything is already tidy', tidyNothing: 'Tidying takes at least two nodes', tidyMarksNone: 'No picture is marked OK or NG yet', tidyEmpty: 'This group holds no nodes yet',
    groupFew: 'Select at least two nodes to group', groupGrouped: 'Some of these are already grouped. Ungroup them first', selected: ({ count }) => `${count} nodes selected`,
    addNodes: 'Nodes', addTools: 'Tool nodes', paste: 'Paste', textNode: 'Text', imageNode: 'Image generation', videoNode: 'Video generation', upscale: 'Upscale', convert: 'Convert',
    rename: 'Rename', copy: 'Copy', duplicate: 'Duplicate', group: 'Group', ungroup: 'Ungroup', remove: 'Delete', editText: 'Edit text', tidyGroup: 'Tidy group', tidyThese: 'Tidy', nodeTools: 'Node actions',
    removeGroup: ({ name, count }) => `Delete “${name}” and the ${count} nodes in it?`, removeGroupHint: 'To remove only the group, ungroup it: the nodes stay where they are.', ungroupOnly: 'Ungroup only', removeAll: 'Delete all',
    nodeName: 'Node name', renameHint: 'Double-click to rename', newGroup: 'New group', image: 'Image', video: 'Video', audio: 'Audio', app: 'App run', unknown: 'Other node', uploaded: 'Uploaded picture', generated: 'Generated',
    missing: 'Source unavailable', deleted: 'Deleted', write: 'Double-click to write', mark: ({ mark }) => `Marked ${mark}`, agentMade: 'Added by an agent', agentEdited: 'Changed by an agent',
    portIn: ({ name }) => `${name} input port`, portOut: ({ name }) => `${name} output port`, cut: 'Delete connection', linkSelection: ({ count }) => `Connect ${count} selected nodes`, linkHere: ({ count }) => `Connect ${count} to this node`,
    linkedSome: ({ count, skipped }) => `Linked ${count}; ${skipped} skipped as duplicate or circular`,
    records: ({ count }) => `${count} generations`, setMain: 'Set as main', queued: 'Queued', running: 'Generating', saving: 'Saving', retryingRun: 'Upstream failed, retrying (1 retry)', upscaling: 'Upscaling', converting: 'Converting', textFailed: 'The last generation failed',
    took: ({ time }) => `took ${time}`, retriedOnce: 'retried once', refunded: 'credits refunded', notCharged: 'Not charged', join: ', ', minutes: (minutes, seconds) => minutes ? `${minutes}m ${String(seconds).padStart(2, '0')}s` : `${seconds}s`,
    play: 'Play', pause: 'Pause', seek: 'Progress', appWeb: 'See the run on the web',
    writer: ({ name }) => `Edit ${name}`, writerTools: 'Text tools', writerPlaceholder: 'Start writing…', copyAll: 'Copy all', copied: 'Copied', copyFailed: 'Copy failed, try again', close: 'Close', length: ({ count }) => `${count} characters`,
    h1: 'Heading 1', h2: 'Heading 2', h3: 'Heading 3', paragraph: 'Body text', bold: 'Bold', italic: 'Italic', bullets: 'Bulleted list', numbers: 'Numbered list', rule: 'Divider',
    'canvas.invalidConnection': 'Choose two different nodes that are not linked yet and do not form a loop', 'canvas.mediaTakesNoInput': 'File nodes take no input. Link into a generation or tool node instead', 'app.card.noInput': 'A run card’s inputs are the files the run used; nothing more links into it',
    'canvas.referenceGif': 'A GIF cannot be a generation reference', 'canvas.referenceVideo': 'A video cannot be a generation reference yet', 'canvas.referenceAudio': 'Audio cannot be an image generation reference', 'tool.link.one': 'This node takes one picture. Disconnect the current one first', 'tool.link.picture': 'This node takes still pictures only',
    'canvas.video.noGif': 'A GIF cannot be a video reference', 'canvas.video.framesImageOnly': 'A frame has to be a still image', 'canvas.video.firstFrameOnly': 'This model takes a first frame only', 'canvas.video.framesFull': 'Both frames are already set',
    'canvas.video.editSourceVideoOnly': 'The video to edit has to be a video', 'canvas.video.editSourceTaken': 'There is a video to edit already. Remove it first', 'canvas.video.editTooLong': ({ limit }) => `The videos run over ${limit}s together. Use shorter ones`,
    'canvas.video.limitTotal': ({ count }) => count ? `At most ${count} references` : 'This model takes no reference media', 'canvas.video.limitImages': ({ count }) => `At most ${count} reference images`, 'canvas.video.limitVideos': ({ count }) => `At most ${count} reference videos`,
    'canvas.video.noVideos': 'This model takes no reference videos', 'canvas.video.limitAudios': ({ count }) => `At most ${count} reference audio files`, 'canvas.video.noAudios': 'This model takes no reference audio',
    'fail.upstream': 'Upstream connection dropped', 'fail.moderation': 'Blocked by content moderation', 'fail.upstreamModeration': 'The model provider’s content review blocked it. Edit the prompt or reference files and try again', 'fail.contentCheck': 'Content checks are unavailable right now. Try again later',
    'fail.promptBlocked': 'The input did not pass the content check. Edit the prompt or reference files and try again', 'fail.service': 'Generation service unavailable. Try another model or try again later', 'fail.copyright': 'The result may involve copyrighted content. Edit the prompt or reference files and try again',
    'fail.likeness': 'The reference files show a real person or public figure. Replace them and try again', 'fail.imageSize': 'A reference image is outside the side lengths the model takes. Try another one', 'fail.busy': 'The model could not complete this right now. Try again in a few minutes', 'fail.interrupted': 'Generation was interrupted', 'fail.reference': 'A reference image is unavailable',
    'fail.input': 'Invalid generation settings', 'fail.rejected': 'These settings were not accepted. Adjust them and try again', 'fail.noImage': 'The model returned no image', 'fail.save': 'Could not save the result', 'fail.model': 'The model is unavailable right now', 'fail.unknown': 'Upstream generation failed', 'fail.tool': 'It failed',
  },
}

/**
 * @param {'zh' | 'en'} lang
 * @returns {(kind: string, values?: object) => string} Says a phrase by its name.
 */
export const speaker = lang => (kind, values) => typeof text[lang][kind] === 'function' ? text[lang][kind](values) : text[lang][kind]
