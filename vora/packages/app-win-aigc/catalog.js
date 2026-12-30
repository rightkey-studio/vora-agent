/** Windows x64 releases and workflow inputs. Only the installer reads download URLs. */
const krea = '588feaf955b08b9ac4723eeb751752ab045dba71'
const zImage = '6fc90a3b1b653e935a0d175e260736de25b84df5'
const int4 = '8d84e5ea06fcb341efb78478c2f5a947452f34d9'
const h3 = '7361244d1a5a44bb6d1b3e72b9b2fe3d7bba968e'

function weight(repo, version, file, bytes, sha256, target = file) {
  return { url: 'https://huggingface.co/' + repo + '/resolve/' + version + '/' + file, target, bytes, sha256 }
}
const image = (file, bytes, sha) => weight('Comfy-Org/Krea-2', krea, file, bytes, sha, 'models/' + file)
const z = (file, bytes, sha) => weight('Comfy-Org/Z-Image-Turbo', zImage, 'split_files/' + file, bytes, sha, 'models/' + file)
const video = (file, bytes, sha) => weight('Comfy-Org/MiniMax-H3', h3, file, bytes, sha)

/** Order also determines installation order. Sizes are bytes from release and archive metadata. */
export const catalog = {
  comfy: {
    name: 'ComfyUI', version: '0.50.0', source: 'GitHub · Comfy-Org', license: 'GPL-3.0',
    terms: 'https://github.com/Comfy-Org/ComfyUI/blob/v0.50.0/LICENSE',
    executable: 'ComfyUI_windows_portable/python_embeded/python.exe',
    files: [{
      url: 'https://github.com/Comfy-Org/ComfyUI/releases/download/v0.50.0/ComfyUI_windows_portable_nvidia.7z',
      bytes: 1970315900, expanded: 4535225384, sha256: 'ee186ed7678eba4ce4afde6c1d4c0ff8eff708043fa7bf926c2bdb28e7b59f1d',
    }],
  },
  krea2_turbo: {
    name: 'Krea-2 Turbo', engine: 'comfy', version: krea, source: 'Hugging Face · Comfy-Org',
    license: 'Krea 2 社区许可。商用需含关联方近 12 个月总收入低于 100 万美元，否则须另获企业授权。',
    terms: 'https://github.com/krea-ai/krea-2/blob/main/docs/KREA-2-COMMUNITY-LICENSE',
    files: [
      image('diffusion_models/krea2_turbo_fp8_scaled.safetensors', 13141730784, 'eb4dd8c612cfd10f64f25b057e6e6bbcb5737c94a7372177e456dbf7579502f1'),
      image('text_encoders/qwen3vl_4b_fp8_scaled.safetensors', 5242467968, '54bd5144df0bbc25dd6ccadfcb826b521445a1b06ae5a42570bdd2974ca87094'),
      image('vae/qwen_image_vae.safetensors', 253806246, 'a70580f0213e67967ee9c95f05bb400e8fb08307e017a924bf3441223e023d1f'),
    ],
  },
  z_image_turbo: {
    name: 'Z-Image Turbo', engine: 'comfy', version: zImage, source: 'Hugging Face · Comfy-Org', license: 'Apache-2.0',
    terms: 'https://huggingface.co/Comfy-Org/Z-Image-Turbo',
    files: [
      z('diffusion_models/z_image_turbo_bf16.safetensors', 12309866400, '2407613050b809ffdff18a4ac99af83ea6b95443ecebdf80e064a79c825574a6'),
      z('text_encoders/qwen_3_4b.safetensors', 8044982048, '6c671498573ac2f7a5501502ccce8d2b08ea6ca2f661c458e708f36b36edfc5a'),
      z('vae/ae.safetensors', 335304388, 'afc8e28272cd15db3919bacdb6918ce9c1ed22e96cb12c4d5ed0fba823529e38'),
    ],
  },
  upscale: {
    name: 'Real-ESRGAN', engine: 'comfy', version: '0.1.0', source: 'GitHub · xinntao',
    manual: true, license: '权重许可尚未核实，请自行确认后放入文件夹。',
    terms: 'https://github.com/xinntao/Real-ESRGAN/blob/master/docs/model_zoo.md',
    files: [{ target: 'models/upscale_models/RealESRGAN_x4plus.pth', bytes: 67040989 }],
  },
  tela: {
    name: 'Tela', version: '0.6.3', source: 'GitHub · sfumato-ai、GyanD',
    license: 'BUSL-1.1。个人及非商用研究、教学免费，商用须综合财务规模低于 100 万美元，禁止竞争性托管服务。含 FFmpeg 9.1（GPLv3）。',
    terms: 'https://github.com/sfumato-ai/tela/blob/v0.6.3/LICENSE',
    executable: 'bin/tela.exe',
    files: [{
      url: 'https://github.com/sfumato-ai/tela/releases/download/v0.6.3/tela-windows-x86_64.zip',
      bytes: 612056240, expanded: 1029930123, sha256: '5b15704864bd5cca3443791d7c19a467caf5f11565f57cdd2bdcff25afde68ae',
    }, {
      url: 'https://github.com/GyanD/codexffmpeg/releases/download/9.1/ffmpeg-9.1-essentials_build.zip',
      bytes: 119467219, expanded: 345175907, sha256: 'b9bbbb3acece000cbeec994f856649354e52c773807841e78908374b24d658fd',
    }],
  },
  minimax_h3: {
    name: 'MiniMax-H3 INT4', engine: 'tela', version: int4, source: 'Hugging Face · sfumato-ai、Comfy-Org',
    license: 'MiniMax H3 社区许可不含欧盟、英国、韩国、美国。遵守可接受使用政策，商用产品与服务年收入超 2000 万美元须另获书面授权。',
    terms: 'https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/LICENSE',
    files: [
      {
        ...weight('sfumato-ai/MiniMax-H3-INT4', int4, 'dit/minimax-h3-fl2va-int4.safetensors', 11773627872, '6ec95525090051baf6f2611c8ded5829141aea41534d50f51641f0c3ec36646c', 'diffusion_models/minimax-h3-fl2va-int4.safetensors'),
        // Existing Tela 0.5.21 checkpoint. The safetensors header includes the eight-byte length.
        localVariant: { bytes: 11776375210, headerBytes: 140618, headerSha256: '6575d7679d5f2f3a4e38999b4d73e39a98b6e228687ffd4f1b5c39388c948799' },
      },
      weight('sfumato-ai/MiniMax-H3-INT4', int4, 'text_encoders/qwen3vl_32b_minimax_h3_int4.safetensors', 14725124160, '55aa13b2a012ca32f09f1c898e93f66344f3b897559068d11733dabff6ac0a6b'),
      video('vae/minimax_h3_video_vae_int8_convrot.safetensors', 2811065184, '52a2c8c73583c86e4f41cdcce3a6ad0ea562987bc0bf3d60a0cef5f5c8e60c0e'),
      video('vae/minimax_h3_audio_vae_fp32.safetensors', 605254808, '8e505d95dd1561d47abd43d4238fd40d9bb1ae9e147ed0a4cba778d76ae4db48'),
      video('loras/pika_h3_flex_fl2va_v1_bf16.safetensors', 1956172304, 'cc5453aeecd6189468409003fe4cf1b57e52ff3a830a0a154b87decbe07358b7'),
    ],
  },
}
