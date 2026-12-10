# Third-party notices

Vora uses the user-approved character artwork and pixel sprite atlases. Their source and SHA-256 are recorded in `assets/asset-manifest.json`.

## Project AIRI

The existing stage layout helpers were adapted from Project AIRI (MIT). The original license remains in `assets/licenses/`.

## Hugeicons

The interface uses `@hugeicons/core-free-icons` 4.2.2 and `@hugeicons/react` 1.1.9 (MIT). See [Hugeicons-LICENSE.md](Hugeicons-LICENSE.md).

## Mobile media

`@roamhq/wrtc` 0.10.0 uses BSD-2-Clause. Its package retains `LICENSE.md` and native distribution notices. Android WebRTC dependencies retain their upstream notices.

## Optional local speech runtime

The local speech preparation command copies an already verified runtime into `local-voice/runtime/`. This machine-specific directory is excluded from the repository. It contains Python, Pipecat, sherpa-onnx, ONNX Runtime, MLX, MLX-LM and their installed package metadata. Model weights and the user-selected reference voice remain separate from the plugin source license.

Final transcription uses the [sherpa-onnx SenseVoice INT8 export dated 2024-07-17](https://k2-fsa.github.io/sherpa/onnx/sense-voice/pretrained.html). Its model and token files match the existing wake-transcription resources identified by `WAKE_ASR_HASHES` in `dsh/local-assets.js`. The two files total 239,549,735 bytes. They are copied into the optional runtime and recorded in its integrity manifest. This integration does not change the upstream model license or establish permission to redistribute a complete runtime package.

VoxWeft source is pinned to `097fb20faee43cec01d300832f21abf3014f84a6`. Its Apache-2.0 LICENSE and NOTICE are preserved in the prepared runtime's `licenses/` directory. The NOTICE identifies the OpenBMB-derived model implementation. This preparation does not establish redistribution rights for the current Vivi reference recording or model weights. A distributable resource package still requires its own complete license manifest.
