# Third-Party Notices

`@vora/app-win-aigc` does not bundle AI models, LoRA weights, ComfyUI, Tela, FFmpeg, or Python virtual environments. The user's computer downloads selected components from the publishers in [the Windows catalog](catalog.js). Check the linked terms before downloading or using each component.

## Runtime Tooling (Downloaded on Demand)

- **uv** (`astral-sh/uv`, pinned release `0.8.13` for Windows x64 on-demand fallback with SHA-256 verification)
  - License: Dual-licensed under Apache-2.0 OR MIT
  - Upstream: https://github.com/astral-sh/uv

## Python Dependencies (`core/pyproject.toml` / `core/uv.lock`)

- **httpx** — BSD-3-Clause (https://github.com/encode/httpx)
- **websockets** — BSD-3-Clause (https://github.com/python-websockets/websockets)
- **Pillow** — MIT-CMU / Historical Permission Notice and Disclaimer (https://github.com/python-pillow/Pillow)
- **pytest** (development/testing only) — MIT (https://github.com/pytest-dev/pytest)

## External Local Engines & Models (Not Bundled)

- **ComfyUI** Windows portable 0.50.0, from the [official release](https://github.com/Comfy-Org/ComfyUI/releases/tag/v0.50.0). [GPL-3.0](https://github.com/Comfy-Org/ComfyUI/blob/v0.50.0/LICENSE). Bundled dependencies retain their own licenses.
- **[Krea-2 Turbo](https://huggingface.co/Comfy-Org/Krea-2)**. The [Krea 2 Community License](https://github.com/krea-ai/krea-2/blob/main/docs/KREA-2-COMMUNITY-LICENSE) covers Turbo. Commercial use of the model, derivatives or outputs requires consolidated worldwide revenue across affiliates below USD 1 million over the trailing 12 months, or a separate enterprise license. Section 4.2 requires content filtering measures for deployments. Use and distribution restrictions also apply.
- **[Z-Image Turbo](https://huggingface.co/Comfy-Org/Z-Image-Turbo)**. The publisher identifies these files as Apache-2.0.
- **Tela 0.6.3**. [BUSL-1.1 and production grant](https://github.com/sfumato-ai/tela/blob/v0.6.3/LICENSE). Personal use and qualifying non-commercial research and education are allowed. Commercial production requires consolidated Total Finances below USD 1 million or separate permission. The calculation uses the highest of revenue, cumulative external funding and annual operating budget across affiliates. Restrictions apply to hosting, competing services and use for third parties.
- **FFmpeg and FFprobe**. [Gyan Windows Essentials 9.1](https://github.com/GyanD/codexffmpeg/releases/tag/9.1) is a [GPLv3 build](https://www.gyan.dev/ffmpeg/builds/) from a provider [listed by FFmpeg](https://ffmpeg.org/download.html). Tela separately links to patched FFmpeg libraries under LGPL-2.1-or-later, see its [third-party notices](https://github.com/sfumato-ai/tela/blob/v0.6.3/THIRD_PARTY_NOTICES.txt).
- **MiniMax-H3 INT4**. [Sfumato's checkpoint and encoder licenses](https://huggingface.co/sfumato-ai/MiniMax-H3-INT4/blob/main/LICENSE) and [Comfy-Org's VAE and Pika FL2VA adapter](https://huggingface.co/Comfy-Org/MiniMax-H3). The [MiniMax H3 Community License and Acceptable Use Policy](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/LICENSE) exclude the European Union, United Kingdom, Republic of Korea and United States, including use of outputs there. Commercial products and services generating more than USD 20 million annually require prior written authorization. Section V requires enforceable restrictions and safeguards when providing generation to third parties. The Qwen3-VL text encoder is Apache-2.0.
- **Real-ESRGAN** (`xinntao/Real-ESRGAN`, [official model catalog](https://github.com/xinntao/Real-ESRGAN/blob/master/docs/model_zoo.md))
  - The upscale workflow refers to the user's local [RealESRGAN_x4plus.pth](https://github.com/xinntao/Real-ESRGAN/releases/download/v0.1.0/RealESRGAN_x4plus.pth) through ComfyUI. Vora neither downloads nor distributes the weights.
  - The [project license](https://github.com/xinntao/Real-ESRGAN/blob/master/LICENSE) is BSD-3-Clause. We could not verify a separate license for the weight file. Verify the applicable terms before redistributing weights.
- **User-supplied models and LoRAs**. Users obtain additional weights under the respective publishers' terms.
