# Third-Party Notices

`@vora/app-win-aigc` does not bundle any AI models, LoRA weights, ComfyUI, Tela, FFmpeg, or Python virtual environments. Users install local inference engines and model weights separately and are responsible for complying with their respective licenses.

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

The plugin integrates with the following user-installed software and models over local HTTP, WebSocket, or CLI connections:

- **ComfyUI** (`comfyanonymous/ComfyUI`)
  - License: GNU General Public License v3.0 (GPL-3.0)
  - Upstream: https://github.com/comfyanonymous/ComfyUI
- **Tela** (`sfumato-ai/tela`)
  - License: Business Source License 1.1 (BUSL-1.1). Free for personal, educational, and non-commercial research use, and free for commercial production use only for entities with consolidated Total Finances strictly below USD 1,000,000 (and subject to non-competing hosted-service restrictions).
  - Upstream: https://github.com/sfumato-ai/tela
- **MiniMax-H3** (`MiniMaxAI/MiniMax-H3`)
  - License: MiniMax H3 Community License Agreement. Subject to the model's Acceptable Use Policy and territorial restrictions (open-weight license excludes the European Union, United Kingdom, Republic of Korea, and United States).
  - Upstream: https://huggingface.co/MiniMaxAI/MiniMax-H3
- **Real-ESRGAN** (`xinntao/Real-ESRGAN`, [official model catalog](https://github.com/xinntao/Real-ESRGAN/blob/master/docs/model_zoo.md))
  - The upscale workflow refers to the user's local [RealESRGAN_x4plus.pth](https://github.com/xinntao/Real-ESRGAN/releases/download/v0.1.0/RealESRGAN_x4plus.pth) through ComfyUI. Vora neither downloads nor distributes the weights.
  - The [project license](https://github.com/xinntao/Real-ESRGAN/blob/master/LICENSE) is BSD-3-Clause. We could not verify a separate license for the weight file. Verify the applicable terms before redistributing weights.
- **Image workflow checkpoints / diffusion models / LoRAs**
  - Referenced strictly by filename in workflow templates (`core/win_aigc/workflows/*.spec.json`); users obtain weights directly from official upstream sources under each model's own license.
