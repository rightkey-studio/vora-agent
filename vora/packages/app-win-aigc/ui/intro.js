// Introduction shown where the generation core cannot run (macOS): what 本地生成 is, what it needs, and what it does.
import * as React from 'react'
import {
  AgentIcon,
  DoctorIcon,
  ImageToVideoIcon,
  InfoIcon,
  InstallIcon,
  LibraryIcon,
  ModelDownloadIcon,
  RemoteIcon,
  TextToImageIcon,
  VramIcon,
} from './icons.js'

const h = React.createElement

const REQUIREMENTS = [
  { name: '系统', value: 'Windows' },
  { name: '显卡', value: 'NVIDIA 12 GB+' },
  { name: '图片引擎', value: 'ComfyUI' },
  { name: '视频引擎', value: 'Tela' },
]

const FEATURES = [
  { Icon: DoctorIcon, title: '环境检测', text: '检查显卡、引擎、工作流节点和模型，缺少的文件逐项列出应放入的目录。' },
  { Icon: TextToImageIcon, title: '文生图', text: 'Z-Image Turbo 与 Krea-2 Turbo 工作流，单次最多 8 张，支持 LoRA 与采样参数。' },
  { Icon: ImageToVideoIcon, title: '图生视频', text: '以成品为首帧，由 MiniMax-H3 生成视频，可同步生成音频。' },
  { Icon: VramIcon, title: '显存与队列', text: '单卡排队，切换图片与视频引擎时自动释放显存；应用重启后任务继续，不重复生成。' },
  { Icon: LibraryIcon, title: '成品库', text: '按类型和提示词检索，查看生成参数，一键再来一次，误删可从回收站恢复。' },
  { Icon: AgentIcon, title: 'Agent 协作', text: '向 Vora Agent 描述画面即可生成，也可让它查询进度、查找成品。' },
]

const UPCOMING = [
  { Icon: InstallIcon, title: '一键安装', text: '自动部署 ComfyUI、Tela 及运行环境。' },
  { Icon: ModelDownloadIcon, title: '模型下载', text: '按工作流一键下载所需模型。' },
  { Icon: RemoteIcon, title: '远程控制', text: '在 Mac 上调用 Windows 电脑的显卡生成。' },
]

function Feature({ Icon, title, text }) {
  return h('li', { className: 'wa-intro-card' },
    h('span', { className: 'wa-intro-card-icon', 'aria-hidden': true }, h(Icon)),
    h('h3', { className: 'wa-intro-card-title' }, title),
    h('p', { className: 'wa-intro-card-text' }, text))
}

export function PlatformIntroView() {
  return h('div', { className: 'wa-center-view' },
    h('article', { className: 'wa-intro', 'aria-labelledby': 'wa-intro-title' },
      h('header', { className: 'wa-intro-head' },
        h('span', { className: 'wa-intro-eyebrow' }, 'Windows 本地 AIGC 工作流'),
        h('h2', { id: 'wa-intro-title', className: 'wa-intro-title' }, '本地 AI 创作'),
        h('p', { className: 'wa-intro-lede' },
          '在 Windows 电脑上驱动本机的 ComfyUI 与 Tela，用 NVIDIA 显卡生成图片和视频。模型、任务和成品都留在本机。')),

      h('div', { className: 'wa-intro-notice', role: 'note' },
        h('span', { className: 'wa-intro-notice-icon', 'aria-hidden': true }, h(InfoIcon)),
        h('p', null, 'macOS 暂不支持本地运行。后续版本将支持在 Mac 上远程控制 Windows 电脑生成。')),

      h('section', { className: 'wa-intro-section', 'aria-labelledby': 'wa-intro-req' },
        h('h3', { id: 'wa-intro-req', className: 'wa-intro-section-title' }, '运行要求'),
        h('dl', { className: 'wa-intro-reqs' },
          REQUIREMENTS.map(({ name, value }) => h('div', { key: name, className: 'wa-intro-req' },
            h('dt', null, name),
            h('dd', null, value))))),

      h('section', { className: 'wa-intro-section', 'aria-labelledby': 'wa-intro-features' },
        h('h3', { id: 'wa-intro-features', className: 'wa-intro-section-title' }, '功能'),
        h('ul', { className: 'wa-intro-grid' }, FEATURES.map((item) => h(Feature, { key: item.title, ...item })))),

      h('section', { className: 'wa-intro-section', 'aria-labelledby': 'wa-intro-upcoming' },
        h('h3', { id: 'wa-intro-upcoming', className: 'wa-intro-section-title' }, '即将推出'),
        h('ul', { className: 'wa-intro-grid', 'data-columns': 3 }, UPCOMING.map((item) => h(Feature, { key: item.title, ...item }))))))
}
