/** Public notices for the installer and the offline viewer. Sources point to project pages, never download endpoints. */
export const licenses = {
  krea2_turbo: {
    name: 'Krea-2 Turbo',
    license: 'Krea 2 社区许可要求部署时采取适当的内容过滤措施。本人或企业与关联方近 12 个月总收入达到 100 万美元时，商用模型、衍生模型或生成内容须先获企业授权。',
    terms: 'https://github.com/krea-ai/krea-2/blob/main/docs/KREA-2-COMMUNITY-LICENSE',
    sources: { 'Comfy-Org': 'https://huggingface.co/Comfy-Org/Krea-2' },
  },
  z_image_turbo: {
    name: 'Z-Image Turbo',
    license: '发布方标注为 Apache-2.0。再分发时须附许可，按要求保留声明并标明修改。',
    terms: 'https://www.apache.org/licenses/LICENSE-2.0',
    sources: { 'Comfy-Org': 'https://huggingface.co/Comfy-Org/Z-Image-Turbo' },
  },
  upscale: {
    name: 'Real-ESRGAN',
    license: '项目代码采用 BSD-3-Clause。放大模型 RealESRGAN_x4plus.pth 的权重许可尚未核实，请核实后再手动放入、使用或分发。',
    terms: 'https://github.com/xinntao/Real-ESRGAN/blob/master/LICENSE',
    sources: { xinntao: 'https://github.com/xinntao/Real-ESRGAN/blob/master/docs/model_zoo.md' },
  },
  minimax_h3: {
    name: 'MiniMax-H3 INT4',
    license: 'MiniMax H3 社区许可不允许在欧盟、英国、韩国、美国使用模型或生成内容。须遵守可接受使用政策。商用产品与服务年收入超过 2000 万美元须先获书面授权。对外提供服务须落实使用限制和安全防护。',
    terms: 'https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/LICENSE',
    sources: {
      'sfumato-ai': 'https://huggingface.co/sfumato-ai/MiniMax-H3-INT4',
      'Comfy-Org': 'https://huggingface.co/Comfy-Org/MiniMax-H3',
    },
  },
  comfy: {
    name: 'ComfyUI',
    license: '程序采用 GPL-3.0，所含依赖各有许可。',
    terms: 'https://github.com/Comfy-Org/ComfyUI/blob/v0.50.0/LICENSE',
    sources: { 'Comfy-Org': 'https://github.com/Comfy-Org/ComfyUI/releases/tag/v0.50.0' },
  },
  tela: {
    name: 'Tela',
    license: 'BUSL-1.1 允许个人使用和符合条件的非商用研究、教学。商用须满足含关联方的综合财务规模低于 100 万美元等条件，或另获授权。代第三方运行和竞争性托管受限。另配 FFmpeg 与 FFprobe 9.1（GPLv3）。',
    terms: 'https://github.com/sfumato-ai/tela/blob/v0.6.3/LICENSE',
    sources: {
      'sfumato-ai': 'https://github.com/sfumato-ai/tela/releases/tag/v0.6.3',
      GyanD: 'https://github.com/GyanD/codexffmpeg/releases/tag/9.1',
    },
  },
}

/** Licenses and project pages for the runtime and helper programs. */
export const runtimeNotices = {
  'FFmpeg 与 FFprobe（GPLv3）': 'https://www.gyan.dev/ffmpeg/builds/',
  'uv（Apache-2.0 或 MIT）': 'https://github.com/astral-sh/uv',
  'httpx（BSD-3-Clause）': 'https://github.com/encode/httpx',
  'websockets（BSD-3-Clause）': 'https://github.com/python-websockets/websockets',
  'Pillow（MIT-CMU）': 'https://github.com/python-pillow/Pillow',
}
