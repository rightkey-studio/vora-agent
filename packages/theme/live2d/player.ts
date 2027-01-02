/**
 * Plays Vora's Live2D packs with the engine of live2d-studio (MIT, Copyright (c) 2026 LobeHub). It only draws one frame when told to;
 * what she does and when is in figure.js. `node packages/theme/live2d/build.mjs` bundles this file into player.js.
 */
import { Controller } from '../../../../live2d-studio/src/core/controller.ts';
import { attachKeyforms, parseKeyforms } from '../../../../live2d-studio/src/core/keyforms.ts';
import { PhysicsSimulator } from '../../../../live2d-studio/src/core/physics.ts';
import { buildRig } from '../../../../live2d-studio/src/core/rig.ts';
import type { RawImage } from '../../../../live2d-studio/src/core/types.ts';
import { assembleLayered, type PartManifest } from '../../../../live2d-studio/src/core/zip.ts';
import { GLRenderer } from '../../../../live2d-studio/src/render/gl.ts';

interface Options {
  /** Manifest of the pack; its files are named relative to it. */
  url: string;
  /** Height of the drawing that fills the canvas, and the point of it in the centre. */
  view: { height: number; x: number; y: number };
  /** Texture size against the drawing. A pack shown far below its drawn size needs no more than what reaches the screen. */
  detail: number;
  /** Changes the manifest and its head keyforms before anything is built from them, such as for a season. A file may then be a full address. */
  dress?: (manifest: PartManifest, keyforms: object) => void;
}

async function load(url: string): Promise<Response> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response;
}

function drawn(picture: ImageBitmap, width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d')!;
  context.imageSmoothingQuality = 'high';
  context.drawImage(picture, 0, 0, width, height);
  return canvas;
}

/** The rig leaves out the parts of a layer that are transparent, so it reads the pixels. */
function pixels(picture: ImageBitmap): RawImage {
  const { width, height } = picture;
  return { width, height, data: drawn(picture, width, height).getContext('2d')!.getImageData(0, 0, width, height).data };
}

export async function createPlayer(canvas: HTMLCanvasElement, { url, view, detail, dress }: Options) {
  const manifest = await (await load(url)).json() as PartManifest & { headKeyforms: string };
  const file = (name: string) => new URL(name, new URL(url, location.href)).href;
  const head = await (await load(file(manifest.headKeyforms))).json();
  dress?.(manifest, head);
  const keyforms = parseKeyforms(head);
  const layers = await Promise.all(manifest.parts.map(async ({ id, file: name }) => ({ id: id as string, name, picture: await createImageBitmap(await (await load(file(name))).blob()) })));
  const { parts, canvas: size, layout } = assembleLayered(layers.map(({ name, picture }) => ({ name, image: pixels(picture) })), manifest);
  const rig = buildRig(parts, layout!, size), idle = layout!.idle!;
  attachKeyforms(rig, keyforms);
  const textures = new Map(layers.map(({ id, picture }) => {
    const { width, height } = picture, texture = drawn(picture, Math.max(1, Math.round(width * detail)), Math.max(1, Math.round(height * detail)));
    picture.close();
    // The renderer divides these by the texture's size, so they follow it.
    const { mesh } = rig.parts.find(part => part.id === id)!;
    mesh.uvs = mesh.uvs.map((value, index) => index % 2 ? value * texture.height / height : value * texture.width / width);
    return [id, texture];
  }));
  const renderer = new GLRenderer(canvas);
  renderer.setRig(rig, textures);
  const controller = new Controller(), physics = new PhysicsSimulator(), hidden = new Set<string>();
  let time = 0;
  /** Moves on by `dt` seconds and draws. `gaze` shifts her eyes, in drawing pixels. */
  const draw = (dt: number, gaze?: readonly [number, number]) => {
    // The controller refuses long steps, so running ahead takes several.
    const steps = Math.max(1, Math.ceil(dt / .05));
    for (let step = 1; step < steps; step++) controller.update(dt / steps, idle);
    const values = controller.update(dt / steps, idle);
    time += dt;
    if (gaze) { values._idle_gazeX += gaze[0]; values._idle_gazeY += gaze[1]; }
    const sway = physics.step(Math.min(dt, .05), rig.physics, values, true, controller.settings);
    const ratio = devicePixelRatio || 1, width = canvas.width / ratio, height = canvas.height / ratio, scale = height / view.height;
    renderer.render(values, sway, { view: { scale, tx: width / 2 - view.x * scale, ty: height / 2 - view.y * scale }, mesh: false, shading: true, hidden });
  };
  return {
    draw,
    duration: idle.duration,
    time: () => time,
    restart: () => { controller.reset(); time = 0; },
    /** Matches the canvas to its box. Nothing changes while the box is not on screen. */
    fit: () => {
      const ratio = devicePixelRatio || 1, width = Math.round(canvas.clientWidth * ratio), height = Math.round(canvas.clientHeight * ratio);
      if (!width || !height || (canvas.width === width && canvas.height === height)) return;
      canvas.width = width;
      canvas.height = height;
      draw(0);
    },
    face: (id: string) => controller.setExpression(id as never),
    move: (id: string) => controller.triggerMotion(id as never),
    destroy: () => canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext(),
  };
}
