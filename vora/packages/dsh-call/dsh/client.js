// Generated from packages/dsh-call/dsh/client.source.js by scripts/build-clients.mjs.
// Edit the source file, then run npm run build:clients.
window.__ModuleLoader__.load({
  id: "@dsh-plugins/dsh-call",
  factory: function (require) {
    var module = { exports: {} }
    var exports = module.exports
    ;(function (module, exports, require) {
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf, __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: !0 });
}, __copyProps = (to, from, except, desc) => {
  if (from && typeof from == "object" || typeof from == "function")
    for (let key of __getOwnPropNames(from))
      !__hasOwnProp.call(to, key) && key !== except && __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: !0 }) : target,
  mod
)), __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: !0 }), mod);

// packages/dsh-call/dsh/client.source.js
var client_source_exports2 = {};
__export(client_source_exports2, {
  apply: () => apply2,
  inject: () => inject2,
  mountCallClient: () => mountCallClient
});
module.exports = __toCommonJS(client_source_exports2);

// packages/dsh-call/visual/follow-engine.js
var DIRECTIONS = [
  { id: "up-left", x: -2, y: -2, label: "\u5DE6\u4E0A" },
  { id: "up", x: 0, y: -2, label: "\u4E0A\u65B9" },
  { id: "up-right", x: 2, y: -2, label: "\u53F3\u4E0A" },
  { id: "left", x: -2, y: 0, label: "\u5DE6\u4FA7" },
  { id: "center", x: 0, y: 0, label: "\u6B63\u9762" },
  { id: "right", x: 2, y: 0, label: "\u53F3\u4FA7" },
  { id: "down-left", x: -2, y: 2, label: "\u5DE6\u4E0B" },
  { id: "down", x: 0, y: 2, label: "\u4E0B\u65B9" },
  { id: "down-right", x: 2, y: 2, label: "\u53F3\u4E0B" }
];

// packages/dsh-call/visual/model-manifest.js
var ACTION_IDS = Object.freeze(["idle", "talk", "smile", "angry", "sad", "happy", "acknowledge", "question"]), object = (value) => value !== null && typeof value == "object" && !Array.isArray(value), text = (value) => typeof value == "string" && value.trim().length > 0 && value.length <= 128 && !/[\u0000-\u001f\u007f]/.test(value), resource = (value) => typeof value == "string" && value.length <= 256 && value.endsWith(".png") && !/[\\:%?#]/.test(value) && value.split("/").every((part) => part && !part.startsWith("."));
function requireField(valid, field) {
  if (!valid) throw Error("\u89D2\u8272\u914D\u7F6E\u65E0\u6548\uFF1A".concat(field, "\u3002\u8BF7\u68C0\u67E5\u63D2\u4EF6\u8D44\u6E90\u540E\u91CD\u65B0\u52A0\u8F7D\u3002"));
}
function atlas(entry, field) {
  requireField(object(entry) && resource(entry.file), field + ".file"), requireField(typeof entry.sha256 == "string" && /^[a-f0-9]{64}$/.test(entry.sha256), field + ".sha256");
}
var SKIN_ID = /^[a-z0-9][a-z0-9-]{0,63}$/, COLOR = /^#[0-9a-f]{6}$/i, PALETTE = ["accent", "night", "environment", "secondary"];
function validateIdentity(value) {
  requireField(object(value) && value.version === 2, "manifest"), requireField(typeof value.id == "string" && SKIN_ID.test(value.id), "id");
  for (let field of ["name", "shortName", "description", "credit"]) requireField(text(value[field]), field);
  requireField(object(value.palette) && PALETTE.every((key) => typeof value.palette[key] == "string" && COLOR.test(value.palette[key])), "palette"), atlas(value.preview, "preview"), requireField(Number.isInteger(value.preview.width) && value.preview.width >= 64 && value.preview.width <= 512 && value.preview.height === value.preview.width, "preview.size");
}
var RENDERERS = { sprite: validateSprite };
function validateModelManifest(value) {
  return validateIdentity(value), requireField(Object.hasOwn(RENDERERS, value.type), "type"), RENDERERS[value.type](value), value;
}
function validateSprite(value) {
  atlas(value.illustration, "illustration"), requireField(value.illustration.width === 1024 && value.illustration.height === 1536, "illustration.size"), requireField(typeof value.smoothing == "boolean", "smoothing");
  let layout = value.layout;
  requireField(object(layout) && layout.columns === 4 && layout.rows === 4 && Number.isInteger(layout.frameWidth) && layout.frameWidth >= 64 && layout.frameWidth <= 2048 && Number.isInteger(layout.frameHeight) && layout.frameHeight >= 64 && layout.frameHeight <= 2048 && layout.frameOrder === "row-major", "layout"), requireField(Array.isArray(layout.anchor) && layout.anchor.length === 2 && layout.anchor.every(Number.isFinite) && layout.anchor[0] >= 0 && layout.anchor[0] <= layout.frameWidth && layout.anchor[1] >= 0 && layout.anchor[1] <= layout.frameHeight, "layout.anchor"), requireField(Array.isArray(value.actions) && value.actions.length === ACTION_IDS.length, "actions"), requireField(new Set(value.actions.map((entry) => entry?.id)).size === ACTION_IDS.length, "actions.id");
  for (let entry of value.actions)
    atlas(entry, "actions"), requireField(ACTION_IDS.includes(entry.id) && text(entry.label), "actions.id/label"), requireField(Number.isFinite(entry.fps) && entry.fps >= 1 && entry.fps <= 30, "actions.fps");
  requireField(Array.isArray(value.directions) && value.directions.length === DIRECTIONS.length, "directions"), requireField(new Set(value.directions.map((entry) => entry?.id)).size === DIRECTIONS.length, "directions.id");
  for (let entry of value.directions) {
    atlas(entry, "directions");
    let direction = DIRECTIONS.find((item) => item.id === entry.id);
    requireField(direction && text(entry.label) && Array.isArray(entry.coordinate) && entry.coordinate.length === 2 && entry.coordinate[0] * 2 === direction.x && entry.coordinate[1] * 2 === direction.y, "directions.coordinate");
  }
  atlas(value.transitions, "transitions");
  let expected = /* @__PURE__ */ new Set();
  for (let a of DIRECTIONS) for (let b of DIRECTIONS) a !== b && Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) === 2 && expected.add([(a.x + b.x) / 4, (a.y + b.y) / 4].join(","));
  let coordinates = value.transitions.coordinates;
  requireField(Array.isArray(coordinates) && coordinates.length === expected.size, "transitions.coordinates");
  for (let point of coordinates) requireField(Array.isArray(point) && point.length === 2 && point.every(Number.isFinite) && expected.delete(point.join(",")), "transitions.coordinate");
  requireField(expected.size === 0, "transitions.coverage"), requireField(Array.isArray(value.frameDurations) && value.frameDurations.length === 16 && value.frameDurations.every((ms) => Number.isFinite(ms) && ms >= 20 && ms <= 2e3), "frameDurations"), requireField(Number.isFinite(value.transitionMs) && value.transitionMs >= 50 && value.transitionMs <= 1e3, "transitionMs");
  let files = /* @__PURE__ */ new Map();
  for (let entry of [...value.actions, ...value.directions, value.transitions])
    requireField(!files.has(entry.file) || files.get(entry.file) === entry.sha256, "resource.hash"), files.set(entry.file, entry.sha256);
}

// packages/dsh-call/assets/sprites/eva/manifest.json
var manifest_default = {
  version: 2,
  type: "sprite",
  id: "eva",
  name: "Vora \u50CF\u7D20",
  shortName: "\u50CF\u7D20",
  description: "\u6A59\u53D1 Vora \u7684\u50CF\u7D20\u7CBE\u7075",
  credit: "Vora \xB7 \u539F\u521B\u89D2\u8272",
  palette: {
    accent: "#a45227",
    night: "#ffc28f",
    environment: "#e9b58c",
    secondary: "#b9a8a0"
  },
  preview: {
    file: "preview.png",
    width: 140,
    height: 140,
    sha256: "71dd8f9604aba6eb2f6884183d7237080e62308f28e6d28feeedde8f251b94ff"
  },
  smoothing: !1,
  layout: {
    columns: 4,
    rows: 4,
    frameWidth: 256,
    frameHeight: 384,
    frameOrder: "row-major",
    anchor: [
      128,
      368
    ],
    alphaValues: [
      0,
      255
    ]
  },
  actions: [
    {
      id: "idle",
      label: "\u5F85\u673A",
      fps: 8,
      file: "actions/idle.png",
      sha256: "e5d85ac3c2a08b5767d47b1ea7104c1ebaaf2a69944f72b73aebc47b0264c7dc"
    },
    {
      id: "talk",
      label: "\u8BF4\u8BDD",
      fps: 10,
      file: "actions/talk.png",
      sha256: "d1de2f47cf761daf03071271202233bc983bc8f3d4a08b031896d96cae98656b"
    },
    {
      id: "smile",
      label: "\u5FAE\u7B11",
      fps: 10,
      file: "actions/smile.png",
      sha256: "342fdea74c13ced7f9c92937e646fb843eb9c4feee2351fa2777ae2b6fd9baf4"
    },
    {
      id: "angry",
      label: "\u751F\u6C14",
      fps: 10,
      file: "actions/angry.png",
      sha256: "9d36117a6356e99fbc2a2ece4871b7b26161975bab03d23e3309a2f8e027cf1a"
    },
    {
      id: "sad",
      label: "\u6CAE\u4E27",
      fps: 8,
      file: "actions/sad.png",
      sha256: "80f9f42ea0e28398aae11b8d55534a52cc5730ad24890ae95f7014f52ca5850f"
    },
    {
      id: "happy",
      label: "\u5F00\u5FC3",
      fps: 10,
      file: "actions/happy.png",
      sha256: "72796c4db26ef88c64c379d7cd85a495cbde550ba3406000587d5dd6eb32ef03"
    },
    {
      id: "acknowledge",
      label: "\u5E94\u7B54",
      fps: 10,
      file: "actions/acknowledge.png",
      sha256: "699dc4a126f3ff81fffa31b4902e8643939f4670f48ff054c8ba433febaec4ca"
    },
    {
      id: "question",
      label: "\u7591\u95EE",
      fps: 8,
      file: "actions/question.png",
      sha256: "045775c3e730ce25a074819ee8455b3931e1f1a9e5958f921f7be09b9f521dd1"
    }
  ],
  directions: [
    {
      id: "right",
      label: "\u770B\u5411\u53F3\u4FA7",
      coordinate: [
        1,
        0
      ],
      file: "atlases/right.png",
      sha256: "64a0bf57dc64695aa8a6daa0da52be20da5ac4d0b8ac45cefd57e3bdebe567b9"
    },
    {
      id: "left",
      label: "\u770B\u5411\u5DE6\u4FA7",
      coordinate: [
        -1,
        0
      ],
      file: "atlases/left.png",
      sha256: "55b4d0a09634a74147b095329d1df4e5aa0502a35210f7bafee1e00cbc7b9442"
    },
    {
      id: "up",
      label: "\u770B\u5411\u4E0A\u65B9",
      coordinate: [
        0,
        -1
      ],
      file: "atlases/up.png",
      sha256: "faf6ce3144087ad8736876548047e1841aec7d63557e71dfbdcd91dc94a81176"
    },
    {
      id: "down",
      label: "\u770B\u5411\u4E0B\u65B9",
      coordinate: [
        0,
        1
      ],
      file: "atlases/down.png",
      sha256: "0202448ccca88315413aa9b1a4a73bbf3d5d44a8e2b6bd82b3fd5f43504d08a0"
    },
    {
      id: "up-left",
      label: "\u770B\u5411\u5DE6\u4E0A",
      coordinate: [
        -1,
        -1
      ],
      file: "atlases/up-left.png",
      sha256: "181347c3ee6d288bda9f7fed85241532bc1ddcd33d0351145fa01ab0d94f5e2c"
    },
    {
      id: "up-right",
      label: "\u770B\u5411\u53F3\u4E0A",
      coordinate: [
        1,
        -1
      ],
      file: "atlases/up-right.png",
      sha256: "62f9b7a0b7a22b31d13e7fc30ff51ab1bc39f810525453c59e07ad0bc0e05e4e"
    },
    {
      id: "down-left",
      label: "\u770B\u5411\u5DE6\u4E0B",
      coordinate: [
        -1,
        1
      ],
      file: "atlases/down-left.png",
      sha256: "c4c454eb909a2a600f2786762b0f146d514e01cc6b82d67b0269867ff1468e1d"
    },
    {
      id: "down-right",
      label: "\u770B\u5411\u53F3\u4E0B",
      coordinate: [
        1,
        1
      ],
      file: "atlases/down-right.png",
      sha256: "b1c91749777c42ee485546da9ffe12a8d1f78a0090e412181be42071b385df43"
    },
    {
      id: "center",
      label: "\u6B63\u9762",
      coordinate: [
        0,
        0
      ],
      file: "actions/idle.png",
      sha256: "e5d85ac3c2a08b5767d47b1ea7104c1ebaaf2a69944f72b73aebc47b0264c7dc"
    }
  ],
  transitions: {
    file: "atlases/transitions.png",
    coordinates: [
      [
        -0.5,
        -1
      ],
      [
        0.5,
        -1
      ],
      [
        -1,
        -0.5
      ],
      [
        -0.5,
        -0.5
      ],
      [
        0,
        -0.5
      ],
      [
        0.5,
        -0.5
      ],
      [
        1,
        -0.5
      ],
      [
        -0.5,
        0
      ],
      [
        0.5,
        0
      ],
      [
        -1,
        0.5
      ],
      [
        -0.5,
        0.5
      ],
      [
        0,
        0.5
      ],
      [
        0.5,
        0.5
      ],
      [
        1,
        0.5
      ],
      [
        -0.5,
        1
      ],
      [
        0.5,
        1
      ]
    ],
    sha256: "ce4d8f4f59d624a5581235282cfb3ff66eba1ba6f53e6a380aee99aba1269b4a"
  },
  frameDurations: [
    240,
    240,
    240,
    240,
    240,
    60,
    60,
    60,
    60,
    280,
    280,
    280,
    280,
    280,
    280,
    280
  ],
  transitionMs: 220,
  illustration: {
    file: "illustration.png",
    width: 1024,
    height: 1536,
    sha256: "0cdc50fdf28484bdbe28356a519982dfe3ceb9b4b192fa17e31d25b86865b473"
  }
};

// packages/dsh-call/assets/sprites/eva-painted/manifest.json
var manifest_default2 = {
  version: 2,
  type: "sprite",
  id: "eva-painted",
  name: "Vora \u63D2\u753B",
  shortName: "\u63D2\u753B",
  description: "\u6A59\u53D1 Vora \u7684\u63D2\u753B\u7CBE\u7075",
  credit: "Vora \xB7 \u539F\u521B\u89D2\u8272",
  palette: {
    accent: "#a45227",
    night: "#ffc28f",
    environment: "#e9b58c",
    secondary: "#b9a8a0"
  },
  preview: {
    file: "preview.png",
    width: 192,
    height: 192,
    sha256: "60f050f03cf00dd0d307701ff8777e2b2def36a3d100fd15758797027e173937"
  },
  smoothing: !0,
  layout: {
    columns: 4,
    rows: 4,
    frameWidth: 256,
    frameHeight: 416,
    frameOrder: "row-major",
    anchor: [
      128,
      400
    ]
  },
  illustration: {
    file: "illustration.png",
    width: 1024,
    height: 1536,
    sha256: "0cdc50fdf28484bdbe28356a519982dfe3ceb9b4b192fa17e31d25b86865b473"
  },
  frameDurations: [
    240,
    240,
    240,
    240,
    240,
    60,
    60,
    60,
    60,
    280,
    280,
    280,
    280,
    280,
    280,
    280
  ],
  transitionMs: 220,
  actions: [
    {
      id: "idle",
      label: "\u5F85\u673A",
      fps: 8,
      file: "actions/idle.png",
      sha256: "a16ce7e9ae44796989a9b1cc048fa5ac8eba161fb81ad6c37c3e73ef01ba1453"
    },
    {
      id: "talk",
      label: "\u8BF4\u8BDD",
      fps: 10,
      file: "actions/talk.png",
      sha256: "70994de1ab49f9223d472c45fe47d404acc087a288a539a11b45a8bcbbc80a82"
    },
    {
      id: "smile",
      label: "\u5FAE\u7B11",
      fps: 10,
      file: "actions/smile.png",
      sha256: "29052f0f561ccd19a4d70f067ac00d87faa3f00440f8137087c7fb666380ee72"
    },
    {
      id: "angry",
      label: "\u751F\u6C14",
      fps: 10,
      file: "actions/angry.png",
      sha256: "7ba02c7478977d7930feb55b65544cfea5f08e1c3a9a59f2ac0e9cb7112e2c61"
    },
    {
      id: "sad",
      label: "\u6CAE\u4E27",
      fps: 8,
      file: "actions/sad.png",
      sha256: "cb90395134ab3cb56024e6e91610efeb48d5bb67404d46a75a103348ff7cbc86"
    },
    {
      id: "happy",
      label: "\u5F00\u5FC3",
      fps: 10,
      file: "actions/happy.png",
      sha256: "4ab951a002a083534550f7a379cfea07c3acf6fe5f2f33b326372be8eaf8e7ee"
    },
    {
      id: "acknowledge",
      label: "\u5E94\u7B54",
      fps: 10,
      file: "actions/acknowledge.png",
      sha256: "5003ef278f890db6dbebe3ac17cde8703e18ced81d4feb1d651859528ce5b42a"
    },
    {
      id: "question",
      label: "\u7591\u95EE",
      fps: 8,
      file: "actions/question.png",
      sha256: "1ce11274656410ec86cc97a46afe4f84865a4c12200a36b58b463e17a69d0da0"
    }
  ],
  directions: [
    {
      id: "up-left",
      label: "\u5DE6\u4E0A",
      coordinate: [
        -1,
        -1
      ],
      file: "atlases/up-left.png",
      sha256: "ba34ce3aea07a893542d9aff3e99ba155330adbebe5dcbee04267673f0267543"
    },
    {
      id: "up",
      label: "\u4E0A",
      coordinate: [
        0,
        -1
      ],
      file: "atlases/up.png",
      sha256: "47f2a88c9dab9a11ffd0c5a3caf7bde3a3483587bd1cbb064d3fffb8cfe5759d"
    },
    {
      id: "up-right",
      label: "\u53F3\u4E0A",
      coordinate: [
        1,
        -1
      ],
      file: "atlases/up-right.png",
      sha256: "f8f8c351dfc93eaa82f691b57e6b2a73c2108031dd27300f071076fc6b14772e"
    },
    {
      id: "left",
      label: "\u5DE6",
      coordinate: [
        -1,
        0
      ],
      file: "atlases/left.png",
      sha256: "45ad3324e17644f9d1f6401b2259617d8555ef25301e8f37513bae7c4a9e78d3"
    },
    {
      id: "center",
      label: "\u6B63\u9762",
      coordinate: [
        0,
        0
      ],
      file: "actions/idle.png",
      sha256: "a16ce7e9ae44796989a9b1cc048fa5ac8eba161fb81ad6c37c3e73ef01ba1453"
    },
    {
      id: "right",
      label: "\u53F3",
      coordinate: [
        1,
        0
      ],
      file: "atlases/right.png",
      sha256: "34463869d4e7ebb036d69d2fc774d6e212a3e8b9edd3558c8a2676ce68e03257"
    },
    {
      id: "down-left",
      label: "\u5DE6\u4E0B",
      coordinate: [
        -1,
        1
      ],
      file: "atlases/down-left.png",
      sha256: "080f17b920f787cf662c2cd46435155f5f235cc47952dc3072eb9f7c9ae8373d"
    },
    {
      id: "down",
      label: "\u4E0B",
      coordinate: [
        0,
        1
      ],
      file: "atlases/down.png",
      sha256: "976f8aa0133b2e58be84ebfc91fcb17856f6f018c0738886ada792f0578bf458"
    },
    {
      id: "down-right",
      label: "\u53F3\u4E0B",
      coordinate: [
        1,
        1
      ],
      file: "atlases/down-right.png",
      sha256: "c2ab17b5c540030fd0954fb09185d5cfe5dabfc2365d03ca92935ddf6d0678e3"
    }
  ],
  transitions: {
    file: "atlases/transitions.png",
    coordinates: [
      [
        -0.5,
        -1
      ],
      [
        0.5,
        -1
      ],
      [
        -1,
        -0.5
      ],
      [
        -0.5,
        -0.5
      ],
      [
        0,
        -0.5
      ],
      [
        0.5,
        -0.5
      ],
      [
        1,
        -0.5
      ],
      [
        -0.5,
        0
      ],
      [
        0.5,
        0
      ],
      [
        -1,
        0.5
      ],
      [
        -0.5,
        0.5
      ],
      [
        0,
        0.5
      ],
      [
        0.5,
        0.5
      ],
      [
        1,
        0.5
      ],
      [
        -0.5,
        1
      ],
      [
        0.5,
        1
      ]
    ],
    sha256: "611482467daf952b1caace342fc974cc898b2a357cadd8aee3ad2291746315cb"
  }
};

// packages/dsh-call/visual/skins.js
var MANIFESTS = [manifest_default, manifest_default2];
function skin(manifest) {
  validateModelManifest(manifest);
  let base = "sprites/".concat(manifest.id, "/");
  return Object.freeze({
    id: manifest.id,
    name: manifest.name,
    shortName: manifest.shortName,
    description: manifest.description,
    credit: manifest.credit,
    palette: Object.freeze({ ...manifest.palette }),
    base,
    manifest: base + "manifest.json",
    preview: base + manifest.preview.file
  });
}
var SKINS = Object.freeze(MANIFESTS.map(skin));
if (new Set(SKINS.map((entry) => entry.id)).size !== SKINS.length) throw new Error("\u89D2\u8272\u914D\u7F6E\u65E0\u6548\uFF1A\u4E24\u4E2A\u76AE\u80A4\u7528\u4E86\u540C\u4E00\u4E2A id");
var DEFAULT_SKIN_ID = SKINS[0].id;
function skinManifest(entry, value) {
  if (validateModelManifest(value), value.id !== entry.id) throw new Error("\u89D2\u8272\u914D\u7F6E\u65E0\u6548\uFF1Aid\u3002\u8BF7\u68C0\u67E5\u63D2\u4EF6\u8D44\u6E90\u540E\u91CD\u65B0\u52A0\u8F7D\u3002");
  return value;
}
var skinOf = (id) => SKINS.find((entry) => entry.id === id) || SKINS[0];

// packages/dsh-call/visual/preferences.js
var DEFAULT_VIEW = Object.freeze({ x: 0, y: 0, scale: 1, tracking: !0, motion: !0, theme: "light", action: "idle", model: DEFAULT_SKIN_ID });
function normalizeView(value) {
  let v = value && typeof value == "object" ? value : {}, range = (key, min2, max2) => Number.isFinite(v[key]) ? Math.max(min2, Math.min(max2, v[key])) : DEFAULT_VIEW[key];
  return { x: range("x", -45, 45), y: range("y", -40, 40), scale: range("scale", 0.5, 1.8), tracking: v.tracking !== !1, motion: v.motion !== !1, theme: v.theme === "dark" ? "dark" : "light", action: ACTION_IDS.includes(v.action) ? v.action : "idle", model: skinOf(v.model).id };
}

// packages/dsh-call/dsh/presentation-remote.js
var KEYS = ["eva-immersive-view-v1", "dsh-call-position", "dsh-call-character-scale"], PresentationRemote = class {
  constructor(rpc, storage = localStorage) {
    this.rpc = rpc, this.storage = storage, this.clientId = crypto.randomUUID(), this.closed = !1, this.immersive = !1, this.value = { view: normalizeView(), appPosition: { x: 1, y: 0.83 }, appScale: 1, initialized: !1, revision: 0, companion: { phase: "app", characterEnabled: !0, reason: "" } }, this.listeners = /* @__PURE__ */ new Set(), this.openListeners = /* @__PURE__ */ new Set(), this.tail = Promise.resolve(), this.polling = !1, this.pendingWrites = 0, this.startup = this.initialize().catch((error) => this.update({ error: error.message })), this.timer = setInterval(() => this.refresh(), 1e3);
  }
  subscribe = (listener) => (this.listeners.add(listener), () => this.listeners.delete(listener));
  snapshot = () => this.value;
  update(patch) {
    if (!this.closed) {
      this.value = { ...this.value, ...patch };
      for (let listener of this.listeners) listener();
    }
  }
  async initialize() {
    let value = await this.rpc("visual/get-view", {});
    if (!value.initialized) {
      let read = (key) => {
        try {
          return JSON.parse(this.storage.getItem(key));
        } catch {
          return null;
        }
      }, legacy = { view: normalizeView(read(KEYS[0])), appPosition: read(KEYS[1]) || this.value.appPosition, appScale: read(KEYS[2]) || 1 }, migrated = await this.rpc("visual/set-view", { migrate: !0, patch: legacy });
      if (value = await this.rpc("visual/get-view", {}), value.initialized && value.revision === migrated.revision && JSON.stringify(value.view) === JSON.stringify(legacy.view) && value.appScale === Math.max(0.5, Math.min(2, legacy.appScale)) && value.appPosition.x === Math.max(0, Math.min(1, legacy.appPosition.x)) && value.appPosition.y === Math.max(0, Math.min(1, legacy.appPosition.y)))
        for (let key of KEYS)
          try {
            this.storage.removeItem(key);
          } catch {
          }
    }
    this.update(value), this.update({ companion: await this.rpc("companion/ensure", {}) }), await this.refresh();
  }
  set(patch) {
    this.pendingWrites++;
    let result = this.tail.then(async () => {
      let value = await this.rpc("visual/set-view", { patch });
      return this.update({ ...value, error: "" }), value;
    }).finally(() => {
      this.pendingWrites--;
    });
    return this.tail = result.catch((error) => this.update({ error: error.message })), result;
  }
  async refresh() {
    if (!(this.closed || this.polling)) {
      this.polling = !0;
      try {
        let companion = await this.rpc("companion/state", { clientId: this.clientId, immersive: this.immersive }), view = companion.presentation;
        this.update({ ...!this.pendingWrites && view?.revision >= this.value.revision ? view : {}, companion });
        let request = companion.uiRequest;
        if (request && (!request.owner || request.owner === this.clientId) && this.handledRequest !== request.id && (this.handledRequest = request.id, await this.rpc("companion/ack-ui", { id: request.id, token: request.token, clientId: this.clientId, stage: "claim" }), !this.closed && this.openListeners.size)) {
          await this.rpc("companion/ack-ui", { id: request.id, token: request.token, clientId: this.clientId, stage: "open" }), this.immersive = !0;
          for (let listener of this.openListeners) listener();
        }
      } catch (error) {
        this.update({ error: error.message });
      } finally {
        this.polling = !1;
      }
    }
  }
  async setImmersive(value) {
    this.immersive = value;
    let companion = await this.rpc("companion/state", { clientId: this.clientId, immersive: value });
    this.update({ companion });
  }
  retry = () => this.recovery ? this.recovery : (this.update({ recovering: !0, recoveryError: "" }), this.recovery = Promise.resolve().then(async () => {
    try {
      this.update({ companion: await this.rpc("companion/ensure", { retry: !0 }) });
    } catch (error) {
      this.update({ recoveryError: error.message });
    }
  }).finally(() => {
    this.recovery = null, this.update({ recovering: !1 });
  }), this.recovery);
  reload = () => this.reloading ? this.reloading : (this.update({ reloading: !0 }), this.reloading = this.initialize().then(() => this.update({ error: "" })).catch((error) => this.update({ error: error.message })).finally(() => {
    this.reloading = null, this.update({ reloading: !1 });
  }), this.reloading);
  onOpen = (listener) => (this.openListeners.add(listener), () => this.openListeners.delete(listener));
  dispose() {
    this.closed = !0, clearInterval(this.timer), this.listeners.clear(), this.openListeners.clear(), this.rpc("companion/state", { clientId: this.clientId, immersive: !1 }).catch(() => {
    });
  }
};

// packages/dsh-call/dsh/presentation-notice.js
var import_react5 = __toESM(require("react"), 1);

// packages/dsh-call/dsh/message-bubble.js
var import_react4 = __toESM(require("react"), 1);

// node_modules/@radix-ui/react-primitive/dist/index.mjs
var React3 = __toESM(require("react"), 1), ReactDOM = __toESM(require("react-dom"), 1);

// node_modules/@radix-ui/react-slot/dist/index.mjs
var React2 = __toESM(require("react"), 1);

// node_modules/@radix-ui/react-compose-refs/dist/index.mjs
var React = __toESM(require("react"), 1), __defProp2 = Object.defineProperty, __name = (target, value) => __defProp2(target, "name", { value, configurable: !0 });
function setRef(ref, value) {
  if (typeof ref == "function")
    return ref(value);
  ref != null && (ref.current = value);
}
__name(setRef, "setRef");
function composeRefs(...refs) {
  return (node) => {
    let hasCleanup = !1, cleanups = refs.map((ref) => {
      let cleanup = setRef(ref, node);
      return !hasCleanup && typeof cleanup == "function" && (hasCleanup = !0), cleanup;
    });
    if (hasCleanup)
      return () => {
        for (let i = 0; i < cleanups.length; i++) {
          let cleanup = cleanups[i];
          typeof cleanup == "function" ? cleanup() : setRef(refs[i], null);
        }
      };
  };
}
__name(composeRefs, "composeRefs");
function useComposedRefs(...refs) {
  return React.useCallback(composeRefs(...refs), refs);
}
__name(useComposedRefs, "useComposedRefs");

// node_modules/@radix-ui/react-slot/dist/index.mjs
var __defProp3 = Object.defineProperty, __name2 = (target, value) => __defProp3(target, "name", { value, configurable: !0 });
// @__NO_SIDE_EFFECTS__
function createSlot(ownerName) {
  let Slot22 = React2.forwardRef((props, forwardedRef) => {
    let { children, ...slotProps } = props, slottableElement = null, hasSlottable = !1, newChildren = [];
    isLazyComponent(children) && typeof use == "function" && (children = use(children._payload)), React2.Children.forEach(children, (maybeSlottable) => {
      if (isSlottable(maybeSlottable)) {
        hasSlottable = !0;
        let slottable = maybeSlottable, child = "child" in slottable.props ? slottable.props.child : slottable.props.children;
        isLazyComponent(child) && typeof use == "function" && (child = use(child._payload)), slottableElement = getSlottableElementFromSlottable(slottable, child), newChildren.push(slottableElement?.props?.children);
      } else
        newChildren.push(maybeSlottable);
    }), slottableElement ? slottableElement = React2.cloneElement(slottableElement, void 0, newChildren) : (
      // A `Slottable` was found but it didn't resolve to a single element (e.g.
      // it wrapped multiple elements, text, or a render-prop `child` that
      // wasn't an element). Don't fall back to treating the `Slottable` wrapper
      // itself as the slot target — throw a descriptive error below instead.
      !hasSlottable && React2.Children.count(children) === 1 && React2.isValidElement(children) && (slottableElement = children)
    );
    let slottableElementRef = slottableElement ? getElementRef(slottableElement) : void 0, composedRef = useComposedRefs(forwardedRef, slottableElementRef);
    if (!slottableElement) {
      if (children || children === 0)
        throw new Error(
          hasSlottable ? createSlottableError(ownerName) : createSlotError(ownerName)
        );
      return children;
    }
    let mergedProps = mergeProps(slotProps, slottableElement.props ?? {});
    return slottableElement.type !== React2.Fragment && (mergedProps.ref = forwardedRef ? composedRef : slottableElementRef), React2.cloneElement(slottableElement, mergedProps);
  });
  return Slot22.displayName = "".concat(ownerName, ".Slot"), Slot22;
}
__name2(createSlot, "createSlot");
var SLOTTABLE_IDENTIFIER = /* @__PURE__ */ Symbol.for("radix.slottable");
// @__NO_SIDE_EFFECTS__
function createSlottable(ownerName) {
  let Slottable2 = /* @__PURE__ */ __name2((props) => "child" in props ? props.children(props.child) : props.children, "Slottable");
  return Slottable2.displayName = "".concat(ownerName, ".Slottable"), Slottable2.__radixId = SLOTTABLE_IDENTIFIER, Slottable2;
}
__name2(createSlottable, "createSlottable");
var getSlottableElementFromSlottable = /* @__PURE__ */ __name2((slottable, child) => {
  if ("child" in slottable.props) {
    let child2 = slottable.props.child;
    return React2.isValidElement(child2) ? React2.cloneElement(child2, void 0, slottable.props.children(child2.props.children)) : null;
  }
  return React2.isValidElement(child) ? child : null;
}, "getSlottableElementFromSlottable");
function mergeProps(slotProps, childProps) {
  let overrideProps = { ...childProps };
  for (let propName in childProps) {
    let slotPropValue = slotProps[propName], childPropValue = childProps[propName];
    /^on[A-Z]/.test(propName) ? slotPropValue && childPropValue ? overrideProps[propName] = (...args) => {
      let result = childPropValue(...args);
      return slotPropValue(...args), result;
    } : slotPropValue && (overrideProps[propName] = slotPropValue) : propName === "style" ? overrideProps[propName] = { ...slotPropValue, ...childPropValue } : propName === "className" && (overrideProps[propName] = [slotPropValue, childPropValue].filter(Boolean).join(" "));
  }
  return { ...slotProps, ...overrideProps };
}
__name2(mergeProps, "mergeProps");
function getElementRef(element) {
  let getter = Object.getOwnPropertyDescriptor(element.props, "ref")?.get, mayWarn = getter && "isReactWarning" in getter && getter.isReactWarning;
  return mayWarn ? element.ref : (getter = Object.getOwnPropertyDescriptor(element, "ref")?.get, mayWarn = getter && "isReactWarning" in getter && getter.isReactWarning, mayWarn ? element.props.ref : element.props.ref || element.ref);
}
__name2(getElementRef, "getElementRef");
function isSlottable(child) {
  return React2.isValidElement(child) && typeof child.type == "function" && "__radixId" in child.type && child.type.__radixId === SLOTTABLE_IDENTIFIER;
}
__name2(isSlottable, "isSlottable");
var REACT_LAZY_TYPE = /* @__PURE__ */ Symbol.for("react.lazy");
function isLazyComponent(element) {
  return element != null && typeof element == "object" && "$$typeof" in element && element.$$typeof === REACT_LAZY_TYPE && "_payload" in element && isPromiseLike(element._payload);
}
__name2(isLazyComponent, "isLazyComponent");
function isPromiseLike(value) {
  return typeof value == "object" && value !== null && "then" in value;
}
__name2(isPromiseLike, "isPromiseLike");
var createSlotError = /* @__PURE__ */ __name2((ownerName) => "".concat(ownerName, " failed to slot onto its children. Expected a single React element child or `Slottable`."), "createSlotError"), createSlottableError = /* @__PURE__ */ __name2((ownerName) => "".concat(ownerName, " failed to slot onto its `Slottable`. Expected `Slottable` to receive a single React element child."), "createSlottableError"), use = React2[" use ".trim().toString()];

// node_modules/@radix-ui/react-primitive/dist/index.mjs
var import_jsx_runtime = require("react/jsx-runtime"), __defProp4 = Object.defineProperty, __name3 = (target, value) => __defProp4(target, "name", { value, configurable: !0 }), NODES = [
  "a",
  "button",
  "div",
  "form",
  "h2",
  "h3",
  "img",
  "input",
  "label",
  "li",
  "nav",
  "ol",
  "p",
  "select",
  "span",
  "svg",
  "ul"
], Primitive = NODES.reduce((primitive, node) => {
  let Slot3 = createSlot("Primitive.".concat(node)), Node2 = React3.forwardRef((props, forwardedRef) => {
    let { asChild, ...primitiveProps } = props, Comp = asChild ? Slot3 : node;
    return typeof window < "u" && (window[/* @__PURE__ */ Symbol.for("radix-ui")] = !0), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Comp, { ...primitiveProps, ref: forwardedRef });
  });
  return Node2.displayName = "Primitive.".concat(node), { ...primitive, [node]: Node2 };
}, {});
function dispatchDiscreteCustomEvent(target, event) {
  target && ReactDOM.flushSync(() => target.dispatchEvent(event));
}
__name3(dispatchDiscreteCustomEvent, "dispatchDiscreteCustomEvent");

// node_modules/@radix-ui/react-arrow/dist/index.mjs
var React4 = __toESM(require("react"), 1);
var import_jsx_runtime2 = require("react/jsx-runtime"), __defProp5 = Object.defineProperty, __name4 = (target, value) => __defProp5(target, "name", { value, configurable: !0 }), Arrow = /* @__PURE__ */ React4.forwardRef(
  /* @__PURE__ */ __name4(function(props, forwardedRef) {
    let { children, width = 10, height = 5, ...arrowProps } = props;
    return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
      Primitive.svg,
      {
        ...arrowProps,
        ref: forwardedRef,
        width,
        height,
        viewBox: "0 0 30 10",
        preserveAspectRatio: "none",
        children: props.asChild ? children : /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("polygon", { points: "0,0 30,0 15,10" })
      }
    );
  }, "Arrow")
), Root = Arrow;

// node_modules/@radix-ui/react-collection/dist/index.mjs
var React6 = __toESM(require("react"), 1);

// node_modules/@radix-ui/react-context/dist/index.mjs
var React5 = __toESM(require("react"), 1), import_jsx_runtime3 = require("react/jsx-runtime"), __defProp6 = Object.defineProperty, __name5 = (target, value) => __defProp6(target, "name", { value, configurable: !0 });
// @__NO_SIDE_EFFECTS__
function createContext2(rootComponentName, defaultContext) {
  let Context = React5.createContext(defaultContext);
  Context.displayName = rootComponentName + "Context";
  let Provider2 = /* @__PURE__ */ __name5((props) => {
    let { children, ...context } = props, value = React5.useMemo(() => context, Object.values(context));
    return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Context.Provider, { value, children });
  }, "Provider");
  Provider2.displayName = rootComponentName + "Provider";
  function useContext22(consumerName, options2 = {}) {
    let { optional = !1 } = options2, context = React5.useContext(Context);
    if (context) return context;
    if (defaultContext !== void 0) return defaultContext;
    if (!optional)
      throw new Error("`".concat(consumerName, "` must be used within `").concat(rootComponentName, "`"));
  }
  return __name5(useContext22, "useContext"), [Provider2, useContext22];
}
__name5(createContext2, "createContext");
// @__NO_SIDE_EFFECTS__
function createContextScope(scopeName, createContextScopeDeps = []) {
  let defaultContexts = [];
  function createContext32(rootComponentName, defaultContext) {
    let BaseContext = React5.createContext(defaultContext);
    BaseContext.displayName = rootComponentName + "Context";
    let index2 = defaultContexts.length;
    defaultContexts = [...defaultContexts, defaultContext];
    let Provider2 = /* @__PURE__ */ __name5((props) => {
      let { scope, children, ...context } = props, Context = scope?.[scopeName]?.[index2] || BaseContext, value = React5.useMemo(() => context, Object.values(context));
      return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Context.Provider, { value, children });
    }, "Provider");
    Provider2.displayName = rootComponentName + "Provider";
    function useContext22(consumerName, scope, options2 = {}) {
      let { optional = !1 } = options2, Context = scope?.[scopeName]?.[index2] || BaseContext, context = React5.useContext(Context);
      if (context) return context;
      if (defaultContext !== void 0) return defaultContext;
      if (!optional)
        throw new Error("`".concat(consumerName, "` must be used within `").concat(rootComponentName, "`"));
    }
    return __name5(useContext22, "useContext"), [Provider2, useContext22];
  }
  __name5(createContext32, "createContext");
  let createScope = /* @__PURE__ */ __name5(() => {
    let scopeContexts = defaultContexts.map((defaultContext) => React5.createContext(defaultContext));
    return /* @__PURE__ */ __name5(function(scope) {
      let contexts = scope?.[scopeName] || scopeContexts;
      return React5.useMemo(
        () => ({ ["__scope".concat(scopeName)]: { ...scope, [scopeName]: contexts } }),
        [scope, contexts]
      );
    }, "useScope");
  }, "createScope");
  return createScope.scopeName = scopeName, [createContext32, composeContextScopes(createScope, ...createContextScopeDeps)];
}
__name5(createContextScope, "createContextScope");
function composeContextScopes(...scopes) {
  let baseScope = scopes[0];
  if (scopes.length === 1) return baseScope;
  let createScope = /* @__PURE__ */ __name5(() => {
    let scopeHooks = scopes.map((createScope2) => ({
      useScope: createScope2(),
      scopeName: createScope2.scopeName
    }));
    return /* @__PURE__ */ __name5(function(overrideScopes) {
      let nextScopes = scopeHooks.reduce((nextScopes2, { useScope, scopeName }) => {
        let currentScope = useScope(overrideScopes)["__scope".concat(scopeName)];
        return { ...nextScopes2, ...currentScope };
      }, {});
      return React5.useMemo(() => ({ ["__scope".concat(baseScope.scopeName)]: nextScopes }), [nextScopes]);
    }, "useComposedScopes");
  }, "createScope");
  return createScope.scopeName = baseScope.scopeName, createScope;
}
__name5(composeContextScopes, "composeContextScopes");

// node_modules/@radix-ui/react-collection/dist/index.mjs
var import_jsx_runtime4 = require("react/jsx-runtime"), React22 = __toESM(require("react"), 1);
var import_jsx_runtime5 = require("react/jsx-runtime"), __defProp7 = Object.defineProperty, __name6 = (target, value) => __defProp7(target, "name", { value, configurable: !0 });
// @__NO_SIDE_EFFECTS__
function createCollection(name) {
  let PROVIDER_NAME2 = name + "CollectionProvider", [createCollectionContext, createCollectionScope4] = createContextScope(PROVIDER_NAME2), [CollectionProviderImpl, useCollectionContext] = createCollectionContext(
    PROVIDER_NAME2,
    { collectionRef: { current: null }, itemMap: /* @__PURE__ */ new Map() }
  ), CollectionProvider = /* @__PURE__ */ __name6((props) => {
    let { scope, children } = props, ref = React6.useRef(null), itemMap = React6.useRef(/* @__PURE__ */ new Map()).current;
    return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(CollectionProviderImpl, { scope, itemMap, collectionRef: ref, children });
  }, "CollectionProvider");
  CollectionProvider.displayName = PROVIDER_NAME2;
  let COLLECTION_SLOT_NAME = name + "CollectionSlot", CollectionSlotImpl = createSlot(COLLECTION_SLOT_NAME), CollectionSlot = React6.forwardRef(
    (props, forwardedRef) => {
      let { scope, children } = props, context = useCollectionContext(COLLECTION_SLOT_NAME, scope), composedRefs = useComposedRefs(forwardedRef, context.collectionRef);
      return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(CollectionSlotImpl, { ref: composedRefs, children });
    }
  );
  CollectionSlot.displayName = COLLECTION_SLOT_NAME;
  let ITEM_SLOT_NAME = name + "CollectionItemSlot", ITEM_DATA_ATTR = "data-radix-collection-item", CollectionItemSlotImpl = createSlot(ITEM_SLOT_NAME), CollectionItemSlot = React6.forwardRef(
    (props, forwardedRef) => {
      let { scope, children, ...itemData } = props, ref = React6.useRef(null), composedRefs = useComposedRefs(forwardedRef, ref), context = useCollectionContext(ITEM_SLOT_NAME, scope);
      return React6.useEffect(() => (context.itemMap.set(ref, { ref, ...itemData }), () => {
        context.itemMap.delete(ref);
      })), /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(CollectionItemSlotImpl, { [ITEM_DATA_ATTR]: "", ref: composedRefs, children });
    }
  );
  CollectionItemSlot.displayName = ITEM_SLOT_NAME;
  function useCollection4(scope) {
    let context = useCollectionContext(name + "CollectionConsumer", scope);
    return React6.useCallback(() => {
      let collectionNode = context.collectionRef.current;
      if (!collectionNode) return [];
      let orderedNodes = Array.from(collectionNode.querySelectorAll("[".concat(ITEM_DATA_ATTR, "]")));
      return Array.from(context.itemMap.values()).sort(
        (a, b) => orderedNodes.indexOf(a.ref.current) - orderedNodes.indexOf(b.ref.current)
      );
    }, [context.collectionRef, context.itemMap]);
  }
  return __name6(useCollection4, "useCollection"), [
    { Provider: CollectionProvider, Slot: CollectionSlot, ItemSlot: CollectionItemSlot },
    useCollection4,
    createCollectionScope4
  ];
}
__name6(createCollection, "createCollection");
var __instanciated = /* @__PURE__ */ new WeakMap(), OrderedDict = class _OrderedDict extends Map {
  static {
    __name6(this, "OrderedDict");
  }
  #keys;
  constructor(entries) {
    super(entries), this.#keys = [...super.keys()], __instanciated.set(this, !0);
  }
  set(key, value) {
    return __instanciated.get(this) && (this.has(key) ? this.#keys[this.#keys.indexOf(key)] = key : this.#keys.push(key)), super.set(key, value), this;
  }
  insert(index2, key, value) {
    let has = this.has(key), length = this.#keys.length, relativeIndex = toSafeInteger(index2), actualIndex = relativeIndex >= 0 ? relativeIndex : length + relativeIndex, safeIndex = actualIndex < 0 || actualIndex >= length ? -1 : actualIndex;
    if (safeIndex === this.size || has && safeIndex === this.size - 1 || safeIndex === -1)
      return this.set(key, value), this;
    let size4 = this.size + (has ? 0 : 1);
    relativeIndex < 0 && actualIndex++;
    let keys = [...this.#keys], nextValue, shouldSkip = !1;
    for (let i = actualIndex; i < size4; i++)
      if (actualIndex === i) {
        let nextKey = keys[i];
        keys[i] === key && (nextKey = keys[i + 1]), has && this.delete(key), nextValue = this.get(nextKey), this.set(key, value);
      } else {
        !shouldSkip && keys[i - 1] === key && (shouldSkip = !0);
        let currentKey = keys[shouldSkip ? i : i - 1], currentValue = nextValue;
        nextValue = this.get(currentKey), this.delete(currentKey), this.set(currentKey, currentValue);
      }
    return this;
  }
  with(index2, key, value) {
    let copy = new _OrderedDict(this);
    return copy.insert(index2, key, value), copy;
  }
  before(key) {
    let index2 = this.#keys.indexOf(key) - 1;
    if (!(index2 < 0))
      return this.entryAt(index2);
  }
  /**
   * Sets a new key-value pair at the position before the given key.
   */
  setBefore(key, newKey, value) {
    let index2 = this.#keys.indexOf(key);
    return index2 === -1 ? this : this.insert(index2, newKey, value);
  }
  after(key) {
    let index2 = this.#keys.indexOf(key);
    if (index2 = index2 === -1 || index2 === this.size - 1 ? -1 : index2 + 1, index2 !== -1)
      return this.entryAt(index2);
  }
  /**
   * Sets a new key-value pair at the position after the given key.
   */
  setAfter(key, newKey, value) {
    let index2 = this.#keys.indexOf(key);
    return index2 === -1 ? this : this.insert(index2 + 1, newKey, value);
  }
  first() {
    return this.entryAt(0);
  }
  last() {
    return this.entryAt(-1);
  }
  clear() {
    return this.#keys = [], super.clear();
  }
  delete(key) {
    let deleted = super.delete(key);
    return deleted && this.#keys.splice(this.#keys.indexOf(key), 1), deleted;
  }
  deleteAt(index2) {
    let key = this.keyAt(index2);
    return key !== void 0 ? this.delete(key) : !1;
  }
  at(index2) {
    let key = at(this.#keys, index2);
    if (key !== void 0)
      return this.get(key);
  }
  entryAt(index2) {
    let key = at(this.#keys, index2);
    if (key !== void 0)
      return [key, this.get(key)];
  }
  indexOf(key) {
    return this.#keys.indexOf(key);
  }
  keyAt(index2) {
    return at(this.#keys, index2);
  }
  from(key, offset4) {
    let index2 = this.indexOf(key);
    if (index2 === -1)
      return;
    let dest = index2 + offset4;
    return dest < 0 && (dest = 0), dest >= this.size && (dest = this.size - 1), this.at(dest);
  }
  keyFrom(key, offset4) {
    let index2 = this.indexOf(key);
    if (index2 === -1)
      return;
    let dest = index2 + offset4;
    return dest < 0 && (dest = 0), dest >= this.size && (dest = this.size - 1), this.keyAt(dest);
  }
  find(predicate, thisArg) {
    let index2 = 0;
    for (let entry of this) {
      if (Reflect.apply(predicate, thisArg, [entry, index2, this]))
        return entry;
      index2++;
    }
  }
  findIndex(predicate, thisArg) {
    let index2 = 0;
    for (let entry of this) {
      if (Reflect.apply(predicate, thisArg, [entry, index2, this]))
        return index2;
      index2++;
    }
    return -1;
  }
  filter(predicate, thisArg) {
    let entries = [], index2 = 0;
    for (let entry of this)
      Reflect.apply(predicate, thisArg, [entry, index2, this]) && entries.push(entry), index2++;
    return new _OrderedDict(entries);
  }
  map(callbackfn, thisArg) {
    let entries = [], index2 = 0;
    for (let entry of this)
      entries.push([entry[0], Reflect.apply(callbackfn, thisArg, [entry, index2, this])]), index2++;
    return new _OrderedDict(entries);
  }
  reduce(...args) {
    let [callbackfn, initialValue] = args, index2 = 0, accumulator = initialValue ?? this.at(0);
    for (let entry of this)
      index2 === 0 && args.length === 1 ? accumulator = entry : accumulator = Reflect.apply(callbackfn, this, [accumulator, entry, index2, this]), index2++;
    return accumulator;
  }
  reduceRight(...args) {
    let [callbackfn, initialValue] = args, accumulator = initialValue ?? this.at(-1);
    for (let index2 = this.size - 1; index2 >= 0; index2--) {
      let entry = this.at(index2);
      index2 === this.size - 1 && args.length === 1 ? accumulator = entry : accumulator = Reflect.apply(callbackfn, this, [accumulator, entry, index2, this]);
    }
    return accumulator;
  }
  toSorted(compareFn) {
    let entries = [...this.entries()].sort(compareFn);
    return new _OrderedDict(entries);
  }
  toReversed() {
    let reversed = new _OrderedDict();
    for (let index2 = this.size - 1; index2 >= 0; index2--) {
      let key = this.keyAt(index2), element = this.get(key);
      reversed.set(key, element);
    }
    return reversed;
  }
  toSpliced(...args) {
    let entries = [...this.entries()];
    return entries.splice(...args), new _OrderedDict(entries);
  }
  slice(start, end) {
    let result = new _OrderedDict(), stop = this.size - 1;
    if (start === void 0)
      return result;
    start < 0 && (start = start + this.size), end !== void 0 && end > 0 && (stop = end - 1);
    for (let index2 = start; index2 <= stop; index2++) {
      let key = this.keyAt(index2), element = this.get(key);
      result.set(key, element);
    }
    return result;
  }
  every(predicate, thisArg) {
    let index2 = 0;
    for (let entry of this) {
      if (!Reflect.apply(predicate, thisArg, [entry, index2, this]))
        return !1;
      index2++;
    }
    return !0;
  }
  some(predicate, thisArg) {
    let index2 = 0;
    for (let entry of this) {
      if (Reflect.apply(predicate, thisArg, [entry, index2, this]))
        return !0;
      index2++;
    }
    return !1;
  }
};
function at(array, index2) {
  if ("at" in Array.prototype)
    return Array.prototype.at.call(array, index2);
  let actualIndex = toSafeIndex(array, index2);
  return actualIndex === -1 ? void 0 : array[actualIndex];
}
__name6(at, "at");
function toSafeIndex(array, index2) {
  let length = array.length, relativeIndex = toSafeInteger(index2), actualIndex = relativeIndex >= 0 ? relativeIndex : length + relativeIndex;
  return actualIndex < 0 || actualIndex >= length ? -1 : actualIndex;
}
__name6(toSafeIndex, "toSafeIndex");
function toSafeInteger(number) {
  return number !== number || number === 0 ? 0 : Math.trunc(number);
}
__name6(toSafeInteger, "toSafeInteger");
// @__NO_SIDE_EFFECTS__
function createCollection2(name) {
  let PROVIDER_NAME2 = name + "CollectionProvider", [createCollectionContext, createCollectionScope4] = createContextScope(PROVIDER_NAME2), [CollectionContextProvider, useCollectionContext] = createCollectionContext(
    PROVIDER_NAME2,
    {
      collectionElement: null,
      collectionRef: { current: null },
      collectionRefObject: { current: null },
      itemMap: new OrderedDict(),
      setItemMap: /* @__PURE__ */ __name6(() => {
      }, "setItemMap")
    }
  ), CollectionProvider = /* @__PURE__ */ __name6(({ state, ...props }) => state ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(CollectionProviderImpl, { ...props, state }) : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(CollectionInit, { ...props }), "CollectionProvider");
  CollectionProvider.displayName = PROVIDER_NAME2;
  let CollectionInit = /* @__PURE__ */ __name6((props) => {
    let state = useInitCollection();
    return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(CollectionProviderImpl, { ...props, state });
  }, "CollectionInit");
  CollectionInit.displayName = PROVIDER_NAME2 + "Init";
  let CollectionProviderImpl = /* @__PURE__ */ __name6((props) => {
    let { scope, children, state } = props, ref = React22.useRef(null), [collectionElement, setCollectionElement] = React22.useState(
      null
    ), composeRefs2 = useComposedRefs(ref, setCollectionElement), [itemMap, setItemMap] = state;
    return React22.useEffect(() => {
      if (!collectionElement) return;
      let observer = getChildListObserver(() => {
      });
      return observer.observe(collectionElement, {
        childList: !0,
        subtree: !0
      }), () => {
        observer.disconnect();
      };
    }, [collectionElement]), /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
      CollectionContextProvider,
      {
        scope,
        itemMap,
        setItemMap,
        collectionRef: composeRefs2,
        collectionRefObject: ref,
        collectionElement,
        children
      }
    );
  }, "CollectionProviderImpl");
  CollectionProviderImpl.displayName = PROVIDER_NAME2 + "Impl";
  let COLLECTION_SLOT_NAME = name + "CollectionSlot", CollectionSlotImpl = createSlot(COLLECTION_SLOT_NAME), CollectionSlot = React22.forwardRef(
    (props, forwardedRef) => {
      let { scope, children } = props, context = useCollectionContext(COLLECTION_SLOT_NAME, scope), composedRefs = useComposedRefs(forwardedRef, context.collectionRef);
      return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(CollectionSlotImpl, { ref: composedRefs, children });
    }
  );
  CollectionSlot.displayName = COLLECTION_SLOT_NAME;
  let ITEM_SLOT_NAME = name + "CollectionItemSlot", ITEM_DATA_ATTR = "data-radix-collection-item", CollectionItemSlotImpl = createSlot(ITEM_SLOT_NAME), CollectionItemSlot = React22.forwardRef(
    (props, forwardedRef) => {
      let { scope, children, ...itemData } = props, ref = React22.useRef(null), [element, setElement] = React22.useState(null), composedRefs = useComposedRefs(forwardedRef, ref, setElement), context = useCollectionContext(ITEM_SLOT_NAME, scope), { setItemMap } = context, itemDataRef = React22.useRef(itemData);
      shallowEqual(itemDataRef.current, itemData) || (itemDataRef.current = itemData);
      let memoizedItemData = itemDataRef.current;
      return React22.useEffect(() => {
        let itemData2 = memoizedItemData;
        return setItemMap((map) => element ? map.has(element) ? map.set(element, { ...itemData2, element }).toSorted(sortByDocumentPosition) : (map.set(element, { ...itemData2, element }), map.toSorted(sortByDocumentPosition)) : map), () => {
          setItemMap((map) => !element || !map.has(element) ? map : (map.delete(element), new OrderedDict(map)));
        };
      }, [element, memoizedItemData, setItemMap]), /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(CollectionItemSlotImpl, { [ITEM_DATA_ATTR]: "", ref: composedRefs, children });
    }
  );
  CollectionItemSlot.displayName = ITEM_SLOT_NAME;
  function useInitCollection() {
    return React22.useState(new OrderedDict());
  }
  __name6(useInitCollection, "useInitCollection");
  function useCollection4(scope) {
    let { itemMap } = useCollectionContext(name + "CollectionConsumer", scope);
    return itemMap;
  }
  return __name6(useCollection4, "useCollection"), [
    { Provider: CollectionProvider, Slot: CollectionSlot, ItemSlot: CollectionItemSlot },
    {
      createCollectionScope: createCollectionScope4,
      useCollection: useCollection4,
      useInitCollection
    }
  ];
}
__name6(createCollection2, "createCollection");
function shallowEqual(a, b) {
  if (a === b) return !0;
  if (typeof a != "object" || typeof b != "object" || a == null || b == null) return !1;
  let keysA = Object.keys(a), keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return !1;
  for (let key of keysA)
    if (!Object.prototype.hasOwnProperty.call(b, key) || a[key] !== b[key]) return !1;
  return !0;
}
__name6(shallowEqual, "shallowEqual");
function isElementPreceding(a, b) {
  return !!(b.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_PRECEDING);
}
__name6(isElementPreceding, "isElementPreceding");
function sortByDocumentPosition(a, b) {
  return !a[1].element || !b[1].element ? 0 : isElementPreceding(a[1].element, b[1].element) ? -1 : 1;
}
__name6(sortByDocumentPosition, "sortByDocumentPosition");
function getChildListObserver(callback) {
  return new MutationObserver((mutationsList) => {
    for (let mutation of mutationsList)
      if (mutation.type === "childList") {
        callback();
        return;
      }
  });
}
__name6(getChildListObserver, "getChildListObserver");

// node_modules/@radix-ui/react-dismissable-layer/dist/index.mjs
var React8 = __toESM(require("react"), 1);

// node_modules/@radix-ui/primitive/dist/index.mjs
var __defProp8 = Object.defineProperty, __name7 = (target, value) => __defProp8(target, "name", { value, configurable: !0 }), canUseDOM = !!(typeof window < "u" && window.document && window.document.createElement);
function composeEventHandlers(originalEventHandler, ourEventHandler, { checkForDefaultPrevented = !0 } = {}) {
  return /* @__PURE__ */ __name7(function(event) {
    if (originalEventHandler?.(event), checkForDefaultPrevented === !1 || !event || !event.defaultPrevented)
      return ourEventHandler?.(event);
  }, "handleEvent");
}
__name7(composeEventHandlers, "composeEventHandlers");
function getOwnerWindow(element) {
  if (!canUseDOM)
    throw new Error("Cannot access window outside of the DOM");
  return element?.ownerDocument?.defaultView ?? window;
}
__name7(getOwnerWindow, "getOwnerWindow");
function getOwnerDocument(element) {
  if (!canUseDOM)
    throw new Error("Cannot access document outside of the DOM");
  return element?.ownerDocument ?? document;
}
__name7(getOwnerDocument, "getOwnerDocument");
function getActiveElement(node, activeDescendant = !1) {
  let { activeElement } = getOwnerDocument(node);
  if (!activeElement?.nodeName)
    return null;
  if (isFrame(activeElement) && activeElement.contentDocument)
    return getActiveElement(activeElement.contentDocument.body, activeDescendant);
  if (activeDescendant) {
    let id = activeElement.getAttribute("aria-activedescendant");
    if (id) {
      let element = getOwnerDocument(activeElement).getElementById(id);
      if (element)
        return element;
    }
  }
  return activeElement;
}
__name7(getActiveElement, "getActiveElement");
function isFrame(element) {
  return element.tagName === "IFRAME";
}
__name7(isFrame, "isFrame");

// node_modules/@radix-ui/react-use-callback-ref/dist/index.mjs
var React7 = __toESM(require("react"), 1), __defProp9 = Object.defineProperty, __name8 = (target, value) => __defProp9(target, "name", { value, configurable: !0 });
function useCallbackRef(callback) {
  let callbackRef = React7.useRef(callback);
  return React7.useEffect(() => {
    callbackRef.current = callback;
  }), React7.useMemo(() => ((...args) => callbackRef.current?.(...args)), []);
}
__name8(useCallbackRef, "useCallbackRef");

// node_modules/@radix-ui/react-dismissable-layer/dist/index.mjs
var import_jsx_runtime6 = require("react/jsx-runtime"), __defProp10 = Object.defineProperty, __name9 = (target, value) => __defProp10(target, "name", { value, configurable: !0 }), CONTEXT_UPDATE = "dismissableLayer.update", POINTER_DOWN_OUTSIDE = "dismissableLayer.pointerDownOutside", FOCUS_OUTSIDE = "dismissableLayer.focusOutside", originalBodyPointerEvents, DismissableLayerContext = React8.createContext({
  layers: /* @__PURE__ */ new Set(),
  layersWithOutsidePointerEventsDisabled: /* @__PURE__ */ new Set(),
  branches: /* @__PURE__ */ new Set(),
  // Outside elements that belong to a layer's own dismiss affordance (eg, a
  // dialog overlay). Pressing them should dismiss the layer regardless of
  // whether or not they stop propagation.
  //
  // See https://github.com/radix-ui/primitives/issues/3346
  dismissableSurfaces: /* @__PURE__ */ new Set()
}), DismissableLayer = /* @__PURE__ */ React8.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name9(function(props, forwardedRef) {
    let {
      disableOutsidePointerEvents = !1,
      deferPointerDownOutside = !1,
      onEscapeKeyDown,
      onPointerDownOutside,
      onFocusOutside,
      onInteractOutside,
      onDismiss,
      ...layerProps
    } = props, context = React8.useContext(DismissableLayerContext), [node, setNode] = React8.useState(null), ownerDocument = node?.ownerDocument ?? globalThis?.document, [, force] = React8.useState({}), composedRefs = useComposedRefs(forwardedRef, setNode), layers = Array.from(context.layers), [highestLayerWithOutsidePointerEventsDisabled] = [
      ...context.layersWithOutsidePointerEventsDisabled
    ].slice(-1), highestLayerWithOutsidePointerEventsDisabledIndex = highestLayerWithOutsidePointerEventsDisabled ? layers.indexOf(highestLayerWithOutsidePointerEventsDisabled) : -1, index2 = node ? layers.indexOf(node) : -1, isBodyPointerEventsDisabled = context.layersWithOutsidePointerEventsDisabled.size > 0, isPointerEventsEnabled = index2 >= highestLayerWithOutsidePointerEventsDisabledIndex, isDeferredPointerDownOutsideRef = React8.useRef(!1), pointerDownOutside = usePointerDownOutside(
      (event) => {
        onPointerDownOutside?.(event), onInteractOutside?.(event), event.defaultPrevented || onDismiss?.();
      },
      {
        ownerDocument,
        deferPointerDownOutside,
        isDeferredPointerDownOutsideRef,
        dismissableSurfaces: context.dismissableSurfaces,
        shouldHandlePointerDownOutside: React8.useCallback(
          (target) => {
            if (!(target instanceof Node))
              return !1;
            let isPointerDownOnBranch = [...context.branches].some(
              (branch) => branch.contains(target)
            );
            return isPointerEventsEnabled && !isPointerDownOnBranch;
          },
          [context.branches, isPointerEventsEnabled]
        )
      }
    ), focusOutside = useFocusOutside((event) => {
      if (deferPointerDownOutside && isDeferredPointerDownOutsideRef.current)
        return;
      let target = event.target;
      [...context.branches].some((branch) => branch.contains(target)) || (onFocusOutside?.(event), onInteractOutside?.(event), event.defaultPrevented || onDismiss?.());
    }, ownerDocument), isHighestLayer = node ? index2 === layers.length - 1 : !1, handleKeyDown = useCallbackRef((event) => {
      event.key === "Escape" && (onEscapeKeyDown?.(event), !event.defaultPrevented && onDismiss && (event.preventDefault(), onDismiss()));
    });
    return React8.useEffect(() => {
      if (isHighestLayer)
        return ownerDocument.addEventListener("keydown", handleKeyDown, { capture: !0 }), () => ownerDocument.removeEventListener("keydown", handleKeyDown, { capture: !0 });
    }, [ownerDocument, isHighestLayer, handleKeyDown]), React8.useEffect(() => {
      if (node)
        return disableOutsidePointerEvents && (context.layersWithOutsidePointerEventsDisabled.size === 0 && (originalBodyPointerEvents = ownerDocument.body.style.pointerEvents, ownerDocument.body.style.pointerEvents = "none"), context.layersWithOutsidePointerEventsDisabled.add(node)), context.layers.add(node), dispatchUpdate(), () => {
          disableOutsidePointerEvents && (context.layersWithOutsidePointerEventsDisabled.delete(node), context.layersWithOutsidePointerEventsDisabled.size === 0 && (ownerDocument.body.style.pointerEvents = originalBodyPointerEvents));
        };
    }, [node, ownerDocument, disableOutsidePointerEvents, context]), React8.useEffect(() => () => {
      node && (context.layers.delete(node), context.layersWithOutsidePointerEventsDisabled.delete(node), dispatchUpdate());
    }, [node, context]), React8.useEffect(() => {
      let handleUpdate = /* @__PURE__ */ __name9(() => force({}), "handleUpdate");
      return document.addEventListener(CONTEXT_UPDATE, handleUpdate), () => document.removeEventListener(CONTEXT_UPDATE, handleUpdate);
    }, []), /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
      Primitive.div,
      {
        ...layerProps,
        ref: composedRefs,
        style: {
          pointerEvents: isBodyPointerEventsDisabled ? isPointerEventsEnabled ? "auto" : "none" : void 0,
          ...props.style
        },
        onFocusCapture: composeEventHandlers(props.onFocusCapture, focusOutside.onFocusCapture),
        onBlurCapture: composeEventHandlers(props.onBlurCapture, focusOutside.onBlurCapture),
        onPointerDownCapture: composeEventHandlers(
          props.onPointerDownCapture,
          pointerDownOutside.onPointerDownCapture
        )
      }
    );
  }, "DismissableLayer")
);
function useDismissableLayerSurface() {
  let context = React8.useContext(DismissableLayerContext), [node, setNode] = React8.useState(null);
  return React8.useEffect(() => {
    if (node)
      return context.dismissableSurfaces.add(node), () => {
        context.dismissableSurfaces.delete(node);
      };
  }, [node, context.dismissableSurfaces]), setNode;
}
__name9(useDismissableLayerSurface, "useDismissableLayerSurface");
var IS_TRUE = /* @__PURE__ */ __name9(() => !0, "IS_TRUE");
function usePointerDownOutside(onPointerDownOutside, args) {
  let {
    ownerDocument = globalThis?.document,
    deferPointerDownOutside = !1,
    isDeferredPointerDownOutsideRef,
    dismissableSurfaces,
    shouldHandlePointerDownOutside = IS_TRUE
  } = args, handlePointerDownOutside = useCallbackRef(onPointerDownOutside), isPointerInsideReactTreeRef = React8.useRef(!1), isPointerDownOutsideRef = React8.useRef(!1), interceptedOutsideInteractionEventsRef = React8.useRef(/* @__PURE__ */ new Map()), handleClickRef = React8.useRef(() => {
  });
  return React8.useEffect(() => {
    function resetOutsideInteraction() {
      isPointerDownOutsideRef.current = !1, isDeferredPointerDownOutsideRef.current = !1, interceptedOutsideInteractionEventsRef.current.clear();
    }
    __name9(resetOutsideInteraction, "resetOutsideInteraction");
    function isOutsideInteractionIntercepted() {
      return Array.from(interceptedOutsideInteractionEventsRef.current.values()).some(Boolean);
    }
    __name9(isOutsideInteractionIntercepted, "isOutsideInteractionIntercepted");
    function handleInteractionCapture(event) {
      if (!isPointerDownOutsideRef.current)
        return;
      let target = event.target;
      target instanceof Node && [...dismissableSurfaces].some((surface) => surface.contains(target)) || interceptedOutsideInteractionEventsRef.current.set(event.type, !0), event.type === "click" && window.setTimeout(() => {
        isPointerDownOutsideRef.current && handleClickRef.current();
      }, 0);
    }
    __name9(handleInteractionCapture, "handleInteractionCapture");
    function handleInteractionBubble(event) {
      isPointerDownOutsideRef.current && interceptedOutsideInteractionEventsRef.current.set(event.type, !1);
    }
    __name9(handleInteractionBubble, "handleInteractionBubble");
    let handlePointerDown = /* @__PURE__ */ __name9((event) => {
      if (event.target && !isPointerInsideReactTreeRef.current) {
        let handleAndDispatchPointerDownOutsideEvent2 = function() {
          ownerDocument.removeEventListener("click", handleClickRef.current);
          let wasOutsideInteractionIntercepted = isOutsideInteractionIntercepted();
          resetOutsideInteraction(), wasOutsideInteractionIntercepted || handleAndDispatchCustomEvent(
            POINTER_DOWN_OUTSIDE,
            handlePointerDownOutside,
            eventDetail,
            { discrete: !0 }
          );
        };
        var handleAndDispatchPointerDownOutsideEvent = handleAndDispatchPointerDownOutsideEvent2;
        if (__name9(handleAndDispatchPointerDownOutsideEvent2, "handleAndDispatchPointerDownOutsideEvent"), !shouldHandlePointerDownOutside(event.target)) {
          ownerDocument.removeEventListener("click", handleClickRef.current), resetOutsideInteraction(), isPointerInsideReactTreeRef.current = !1;
          return;
        }
        let eventDetail = { originalEvent: event };
        isPointerDownOutsideRef.current = !0, isDeferredPointerDownOutsideRef.current = deferPointerDownOutside && event.button === 0, interceptedOutsideInteractionEventsRef.current.clear(), !deferPointerDownOutside || event.button !== 0 ? handleAndDispatchPointerDownOutsideEvent2() : (ownerDocument.removeEventListener("click", handleClickRef.current), handleClickRef.current = handleAndDispatchPointerDownOutsideEvent2, ownerDocument.addEventListener("click", handleClickRef.current, { once: !0 }));
      } else
        ownerDocument.removeEventListener("click", handleClickRef.current), resetOutsideInteraction();
      isPointerInsideReactTreeRef.current = !1;
    }, "handlePointerDown"), outsideInteractionEvents = [
      "pointerup",
      "mousedown",
      "mouseup",
      "touchstart",
      "touchend",
      "click"
    ];
    for (let eventName of outsideInteractionEvents)
      ownerDocument.addEventListener(eventName, handleInteractionCapture, !0), ownerDocument.addEventListener(eventName, handleInteractionBubble);
    let timerId = window.setTimeout(() => {
      ownerDocument.addEventListener("pointerdown", handlePointerDown);
    }, 0);
    return () => {
      window.clearTimeout(timerId), ownerDocument.removeEventListener("pointerdown", handlePointerDown), ownerDocument.removeEventListener("click", handleClickRef.current);
      for (let eventName of outsideInteractionEvents)
        ownerDocument.removeEventListener(eventName, handleInteractionCapture, !0), ownerDocument.removeEventListener(eventName, handleInteractionBubble);
    };
  }, [
    ownerDocument,
    handlePointerDownOutside,
    deferPointerDownOutside,
    isDeferredPointerDownOutsideRef,
    dismissableSurfaces,
    shouldHandlePointerDownOutside
  ]), {
    // ensures we check React component tree (not just DOM tree)
    onPointerDownCapture: /* @__PURE__ */ __name9(() => isPointerInsideReactTreeRef.current = !0, "onPointerDownCapture")
  };
}
__name9(usePointerDownOutside, "usePointerDownOutside");
function useFocusOutside(onFocusOutside, ownerDocument = globalThis?.document) {
  let handleFocusOutside = useCallbackRef(onFocusOutside), isFocusInsideReactTreeRef = React8.useRef(!1);
  return React8.useEffect(() => {
    let handleFocus = /* @__PURE__ */ __name9((event) => {
      event.target && !isFocusInsideReactTreeRef.current && handleAndDispatchCustomEvent(FOCUS_OUTSIDE, handleFocusOutside, { originalEvent: event }, {
        discrete: !1
      });
    }, "handleFocus");
    return ownerDocument.addEventListener("focusin", handleFocus), () => ownerDocument.removeEventListener("focusin", handleFocus);
  }, [ownerDocument, handleFocusOutside]), {
    onFocusCapture: /* @__PURE__ */ __name9(() => isFocusInsideReactTreeRef.current = !0, "onFocusCapture"),
    onBlurCapture: /* @__PURE__ */ __name9(() => isFocusInsideReactTreeRef.current = !1, "onBlurCapture")
  };
}
__name9(useFocusOutside, "useFocusOutside");
function dispatchUpdate() {
  let event = new CustomEvent(CONTEXT_UPDATE);
  document.dispatchEvent(event);
}
__name9(dispatchUpdate, "dispatchUpdate");
function handleAndDispatchCustomEvent(name, handler, detail, { discrete }) {
  let target = detail.originalEvent.target, event = new CustomEvent(name, { bubbles: !1, cancelable: !0, detail });
  handler && target.addEventListener(name, handler, { once: !0 }), discrete ? dispatchDiscreteCustomEvent(target, event) : target.dispatchEvent(event);
}
__name9(handleAndDispatchCustomEvent, "handleAndDispatchCustomEvent");

// node_modules/@radix-ui/react-focus-guards/dist/index.mjs
var React9 = __toESM(require("react"), 1), __defProp11 = Object.defineProperty, __name10 = (target, value) => __defProp11(target, "name", { value, configurable: !0 }), count = 0, guards = null;
function FocusGuards(props) {
  return useFocusGuards(), props.children;
}
__name10(FocusGuards, "FocusGuards");
function useFocusGuards() {
  React9.useEffect(() => {
    guards || (guards = { start: createFocusGuard(), end: createFocusGuard() });
    let { start, end } = guards;
    return document.body.firstElementChild !== start && document.body.insertAdjacentElement("afterbegin", start), document.body.lastElementChild !== end && document.body.insertAdjacentElement("beforeend", end), count++, () => {
      count === 1 && (guards?.start.remove(), guards?.end.remove(), guards = null), count = Math.max(0, count - 1);
    };
  }, []);
}
__name10(useFocusGuards, "useFocusGuards");
function createFocusGuard() {
  let element = document.createElement("span");
  return element.setAttribute("data-radix-focus-guard", ""), element.tabIndex = 0, element.style.outline = "none", element.style.opacity = "0", element.style.position = "fixed", element.style.pointerEvents = "none", element;
}
__name10(createFocusGuard, "createFocusGuard");

// node_modules/@radix-ui/react-focus-scope/dist/index.mjs
var React10 = __toESM(require("react"), 1);
var import_jsx_runtime7 = require("react/jsx-runtime"), __defProp12 = Object.defineProperty, __name11 = (target, value) => __defProp12(target, "name", { value, configurable: !0 }), AUTOFOCUS_ON_MOUNT = "focusScope.autoFocusOnMount", AUTOFOCUS_ON_UNMOUNT = "focusScope.autoFocusOnUnmount", EVENT_OPTIONS = { bubbles: !1, cancelable: !0 }, FocusScope = /* @__PURE__ */ React10.forwardRef(
  /* @__PURE__ */ __name11(function(props, forwardedRef) {
    let {
      loop = !1,
      trapped = !1,
      onMountAutoFocus: onMountAutoFocusProp,
      onUnmountAutoFocus: onUnmountAutoFocusProp,
      ...scopeProps
    } = props, [container, setContainer] = React10.useState(null), onMountAutoFocus = useCallbackRef(onMountAutoFocusProp), onUnmountAutoFocus = useCallbackRef(onUnmountAutoFocusProp), lastFocusedElementRef = React10.useRef(null), composedRefs = useComposedRefs(forwardedRef, setContainer), focusScope = React10.useRef({
      paused: !1,
      pause() {
        this.paused = !0;
      },
      resume() {
        this.paused = !1;
      }
    }).current;
    React10.useEffect(() => {
      if (trapped) {
        let handleFocusIn2 = function(event) {
          if (focusScope.paused || !container) return;
          let target = event.target;
          container.contains(target) ? lastFocusedElementRef.current = target : focus(lastFocusedElementRef.current, { select: !0 });
        }, handleFocusOut2 = function(event) {
          if (focusScope.paused || !container) return;
          let relatedTarget = event.relatedTarget;
          relatedTarget !== null && (container.contains(relatedTarget) || focus(lastFocusedElementRef.current, { select: !0 }));
        }, handleMutations2 = function(mutations) {
          if (document.activeElement === document.body)
            for (let mutation of mutations)
              mutation.removedNodes.length > 0 && focus(container);
        };
        var handleFocusIn = handleFocusIn2, handleFocusOut = handleFocusOut2, handleMutations = handleMutations2;
        __name11(handleFocusIn2, "handleFocusIn"), __name11(handleFocusOut2, "handleFocusOut"), __name11(handleMutations2, "handleMutations"), document.addEventListener("focusin", handleFocusIn2), document.addEventListener("focusout", handleFocusOut2);
        let mutationObserver = new MutationObserver(handleMutations2);
        return container && mutationObserver.observe(container, { childList: !0, subtree: !0 }), () => {
          document.removeEventListener("focusin", handleFocusIn2), document.removeEventListener("focusout", handleFocusOut2), mutationObserver.disconnect();
        };
      }
    }, [trapped, container, focusScope.paused]), React10.useEffect(() => {
      if (container) {
        focusScopesStack.add(focusScope);
        let previouslyFocusedElement = document.activeElement;
        if (!container.contains(previouslyFocusedElement)) {
          let mountEvent = new CustomEvent(AUTOFOCUS_ON_MOUNT, EVENT_OPTIONS);
          container.addEventListener(AUTOFOCUS_ON_MOUNT, onMountAutoFocus), container.dispatchEvent(mountEvent), mountEvent.defaultPrevented || (focusFirst(removeLinks(getTabbableCandidates(container)), { select: !0 }), document.activeElement === previouslyFocusedElement && focus(container));
        }
        return () => {
          container.removeEventListener(AUTOFOCUS_ON_MOUNT, onMountAutoFocus), setTimeout(() => {
            let unmountEvent = new CustomEvent(AUTOFOCUS_ON_UNMOUNT, EVENT_OPTIONS);
            container.addEventListener(AUTOFOCUS_ON_UNMOUNT, onUnmountAutoFocus), container.dispatchEvent(unmountEvent), unmountEvent.defaultPrevented || focus(previouslyFocusedElement ?? document.body, { select: !0 }), container.removeEventListener(AUTOFOCUS_ON_UNMOUNT, onUnmountAutoFocus), focusScopesStack.remove(focusScope);
          }, 0);
        };
      }
    }, [container, onMountAutoFocus, onUnmountAutoFocus, focusScope]);
    let handleKeyDown = React10.useCallback(
      (event) => {
        if (!loop && !trapped || focusScope.paused) return;
        let isTabKey = event.key === "Tab" && !event.altKey && !event.ctrlKey && !event.metaKey, focusedElement = document.activeElement;
        if (isTabKey && focusedElement) {
          let container2 = event.currentTarget, [first, last] = getTabbableEdges(container2);
          first && last ? !event.shiftKey && focusedElement === last ? (event.preventDefault(), loop && focus(first, { select: !0 })) : event.shiftKey && focusedElement === first && (event.preventDefault(), loop && focus(last, { select: !0 })) : focusedElement === container2 && event.preventDefault();
        }
      },
      [loop, trapped, focusScope.paused]
    );
    return /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(Primitive.div, { tabIndex: -1, ...scopeProps, ref: composedRefs, onKeyDown: handleKeyDown });
  }, "FocusScope")
);
function focusFirst(candidates, { select = !1 } = {}) {
  let previouslyFocusedElement = document.activeElement;
  for (let candidate of candidates)
    if (focus(candidate, { select }), document.activeElement !== previouslyFocusedElement) return;
}
__name11(focusFirst, "focusFirst");
function getTabbableEdges(container) {
  let candidates = getTabbableCandidates(container), first = findVisible(candidates, container), last = findVisible(candidates.reverse(), container);
  return [first, last];
}
__name11(getTabbableEdges, "getTabbableEdges");
function getTabbableCandidates(container) {
  let nodes = [], walker = document.createTreeWalker(container, NodeFilter.SHOW_ELEMENT, {
    acceptNode: /* @__PURE__ */ __name11((node) => {
      let isHiddenInput = node.tagName === "INPUT" && node.type === "hidden";
      return node.disabled || node.hidden || isHiddenInput ? NodeFilter.FILTER_SKIP : node.tabIndex >= 0 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
    }, "acceptNode")
  });
  for (; walker.nextNode(); ) nodes.push(walker.currentNode);
  return nodes;
}
__name11(getTabbableCandidates, "getTabbableCandidates");
function findVisible(elements, container) {
  let canUseCheckVisibility = typeof container.checkVisibility == "function" && container.checkVisibility({ checkVisibilityCSS: !0 });
  for (let element of elements)
    if (!(canUseCheckVisibility ? !element.checkVisibility({ checkVisibilityCSS: !0 }) : isHidden(element, { upTo: container })))
      return element;
}
__name11(findVisible, "findVisible");
function isHidden(node, { upTo }) {
  if (getComputedStyle(node).visibility === "hidden") return !0;
  for (; node; ) {
    if (upTo !== void 0 && node === upTo) return !1;
    if (getComputedStyle(node).display === "none") return !0;
    node = node.parentElement;
  }
  return !1;
}
__name11(isHidden, "isHidden");
function isSelectableInput(element) {
  return element instanceof HTMLInputElement && "select" in element;
}
__name11(isSelectableInput, "isSelectableInput");
function focus(element, { select = !1 } = {}) {
  if (element && element.focus) {
    let previouslyFocusedElement = document.activeElement;
    element.focus({ preventScroll: !0 }), element !== previouslyFocusedElement && isSelectableInput(element) && select && element.select();
  }
}
__name11(focus, "focus");
var focusScopesStack = createFocusScopesStack();
function createFocusScopesStack() {
  let stack = [];
  return {
    add(focusScope) {
      let activeFocusScope = stack[0];
      focusScope !== activeFocusScope && activeFocusScope?.pause(), stack = arrayRemove(stack, focusScope), stack.unshift(focusScope);
    },
    remove(focusScope) {
      stack = arrayRemove(stack, focusScope), stack[0]?.resume();
    }
  };
}
__name11(createFocusScopesStack, "createFocusScopesStack");
function arrayRemove(array, item) {
  let updatedArray = [...array], index2 = updatedArray.indexOf(item);
  return index2 !== -1 && updatedArray.splice(index2, 1), updatedArray;
}
__name11(arrayRemove, "arrayRemove");
function removeLinks(items) {
  return items.filter((item) => item.tagName !== "A");
}
__name11(removeLinks, "removeLinks");

// node_modules/@radix-ui/react-menu/dist/index.mjs
var dist_exports4 = {};
__export(dist_exports4, {
  Anchor: () => Anchor2,
  Arrow: () => Arrow22,
  CheckboxItem: () => CheckboxItem,
  Content: () => Content2,
  Group: () => Group,
  Item: () => Item2,
  ItemIndicator: () => ItemIndicator,
  Label: () => Label,
  Menu: () => Menu,
  MenuAnchor: () => MenuAnchor,
  MenuArrow: () => MenuArrow,
  MenuCheckboxItem: () => MenuCheckboxItem,
  MenuContent: () => MenuContent,
  MenuGroup: () => MenuGroup,
  MenuItem: () => MenuItem,
  MenuItemIndicator: () => MenuItemIndicator,
  MenuLabel: () => MenuLabel,
  MenuPortal: () => MenuPortal,
  MenuRadioGroup: () => MenuRadioGroup,
  MenuRadioItem: () => MenuRadioItem,
  MenuSeparator: () => MenuSeparator,
  MenuSub: () => MenuSub,
  MenuSubContent: () => MenuSubContent,
  MenuSubTrigger: () => MenuSubTrigger,
  Portal: () => Portal3,
  RadioGroup: () => RadioGroup,
  RadioItem: () => RadioItem,
  Root: () => Root32,
  Separator: () => Separator,
  Sub: () => Sub,
  SubContent: () => SubContent,
  SubTrigger: () => SubTrigger,
  createMenuScope: () => createMenuScope
});
var React34 = __toESM(require("react"), 1);

// node_modules/@radix-ui/react-direction/dist/index.mjs
var React11 = __toESM(require("react"), 1), import_jsx_runtime8 = require("react/jsx-runtime"), __defProp13 = Object.defineProperty, __name12 = (target, value) => __defProp13(target, "name", { value, configurable: !0 }), DirectionContext = React11.createContext(void 0);
function useDirection(localDir) {
  let globalDir = React11.useContext(DirectionContext);
  return localDir || globalDir || "ltr";
}
__name12(useDirection, "useDirection");

// node_modules/@radix-ui/react-id/dist/index.mjs
var React13 = __toESM(require("react"), 1);

// node_modules/@radix-ui/react-use-layout-effect/dist/index.mjs
var React12 = __toESM(require("react"), 1), useLayoutEffect2 = globalThis?.document ? React12.useLayoutEffect : () => {
};

// node_modules/@radix-ui/react-id/dist/index.mjs
var __defProp14 = Object.defineProperty, __name13 = (target, value) => __defProp14(target, "name", { value, configurable: !0 }), useReactId = React13[" useId ".trim().toString()] || (() => {
}), count2 = 0;
function useId(deterministicId) {
  let [id, setId] = React13.useState(useReactId());
  return useLayoutEffect2(() => {
    deterministicId || setId((reactId) => reactId ?? String(count2++));
  }, [deterministicId]), deterministicId || (id ? "radix-".concat(id) : "");
}
__name13(useId, "useId");

// node_modules/@radix-ui/react-popper/dist/index.mjs
var dist_exports = {};
__export(dist_exports, {
  ALIGN_OPTIONS: () => ALIGN_OPTIONS,
  Anchor: () => Anchor,
  Arrow: () => Arrow3,
  Content: () => Content,
  Popper: () => Popper,
  PopperAnchor: () => PopperAnchor,
  PopperArrow: () => PopperArrow,
  PopperContent: () => PopperContent,
  Root: () => Root2,
  SIDE_OPTIONS: () => SIDE_OPTIONS,
  createPopperScope: () => createPopperScope
});
var React16 = __toESM(require("react"), 1);

// node_modules/@floating-ui/utils/dist/floating-ui.utils.mjs
var sides = ["top", "right", "bottom", "left"];
var min = Math.min, max = Math.max, round = Math.round, floor = Math.floor, createCoords = (v) => ({
  x: v,
  y: v
}), oppositeSideMap = {
  left: "right",
  right: "left",
  bottom: "top",
  top: "bottom"
};
function clamp(start, value, end) {
  return max(start, min(value, end));
}
function evaluate(value, param) {
  return typeof value == "function" ? value(param) : value;
}
function getSide(placement) {
  return placement.split("-")[0];
}
function getAlignment(placement) {
  return placement.split("-")[1];
}
function getOppositeAxis(axis) {
  return axis === "x" ? "y" : "x";
}
function getAxisLength(axis) {
  return axis === "y" ? "height" : "width";
}
function getSideAxis(placement) {
  let firstChar = placement[0];
  return firstChar === "t" || firstChar === "b" ? "y" : "x";
}
function getAlignmentAxis(placement) {
  return getOppositeAxis(getSideAxis(placement));
}
function getAlignmentSides(placement, rects, rtl) {
  rtl === void 0 && (rtl = !1);
  let alignment = getAlignment(placement), alignmentAxis = getAlignmentAxis(placement), length = getAxisLength(alignmentAxis), mainAlignmentSide = alignmentAxis === "x" ? alignment === (rtl ? "end" : "start") ? "right" : "left" : alignment === "start" ? "bottom" : "top";
  return rects.reference[length] > rects.floating[length] && (mainAlignmentSide = getOppositePlacement(mainAlignmentSide)), [mainAlignmentSide, getOppositePlacement(mainAlignmentSide)];
}
function getExpandedPlacements(placement) {
  let oppositePlacement = getOppositePlacement(placement);
  return [getOppositeAlignmentPlacement(placement), oppositePlacement, getOppositeAlignmentPlacement(oppositePlacement)];
}
function getOppositeAlignmentPlacement(placement) {
  return placement.includes("start") ? placement.replace("start", "end") : placement.replace("end", "start");
}
var lrPlacement = ["left", "right"], rlPlacement = ["right", "left"], tbPlacement = ["top", "bottom"], btPlacement = ["bottom", "top"];
function getSideList(side, isStart, rtl) {
  switch (side) {
    case "top":
    case "bottom":
      return rtl ? isStart ? rlPlacement : lrPlacement : isStart ? lrPlacement : rlPlacement;
    case "left":
    case "right":
      return isStart ? tbPlacement : btPlacement;
    default:
      return [];
  }
}
function getOppositeAxisPlacements(placement, flipAlignment, direction, rtl) {
  let alignment = getAlignment(placement), list = getSideList(getSide(placement), direction === "start", rtl);
  return alignment && (list = list.map((side) => side + "-" + alignment), flipAlignment && (list = list.concat(list.map(getOppositeAlignmentPlacement)))), list;
}
function getOppositePlacement(placement) {
  let side = getSide(placement);
  return oppositeSideMap[side] + placement.slice(side.length);
}
function expandPaddingObject(padding2) {
  var _padding$top, _padding$right, _padding$bottom, _padding$left;
  return {
    top: (_padding$top = padding2.top) != null ? _padding$top : 0,
    right: (_padding$right = padding2.right) != null ? _padding$right : 0,
    bottom: (_padding$bottom = padding2.bottom) != null ? _padding$bottom : 0,
    left: (_padding$left = padding2.left) != null ? _padding$left : 0
  };
}
function getPaddingObject(padding2) {
  return typeof padding2 != "number" ? expandPaddingObject(padding2) : {
    top: padding2,
    right: padding2,
    bottom: padding2,
    left: padding2
  };
}
function rectToClientRect(rect) {
  let {
    x,
    y,
    width,
    height
  } = rect;
  return {
    width,
    height,
    top: y,
    left: x,
    right: x + width,
    bottom: y + height,
    x,
    y
  };
}

// node_modules/@floating-ui/core/dist/floating-ui.core.mjs
function computeCoordsFromPlacement(_ref, placement, rtl) {
  let {
    reference,
    floating
  } = _ref, sideAxis = getSideAxis(placement), alignmentAxis = getAlignmentAxis(placement), alignLength = getAxisLength(alignmentAxis), side = getSide(placement), isVertical = sideAxis === "y", commonX = reference.x + reference.width / 2 - floating.width / 2, commonY = reference.y + reference.height / 2 - floating.height / 2, commonAlign = reference[alignLength] / 2 - floating[alignLength] / 2, coords;
  switch (side) {
    case "top":
      coords = {
        x: commonX,
        y: reference.y - floating.height
      };
      break;
    case "bottom":
      coords = {
        x: commonX,
        y: reference.y + reference.height
      };
      break;
    case "right":
      coords = {
        x: reference.x + reference.width,
        y: commonY
      };
      break;
    case "left":
      coords = {
        x: reference.x - floating.width,
        y: commonY
      };
      break;
    default:
      coords = {
        x: reference.x,
        y: reference.y
      };
  }
  let alignment = getAlignment(placement);
  return alignment && (coords[alignmentAxis] += commonAlign * (alignment === "end" ? 1 : -1) * (rtl && isVertical ? -1 : 1)), coords;
}
async function detectOverflow(state, options2) {
  var _await$platform$isEle;
  options2 === void 0 && (options2 = {});
  let {
    x,
    y,
    platform: platform2,
    rects,
    elements,
    strategy
  } = state, {
    boundary = "clippingAncestors",
    rootBoundary = "viewport",
    elementContext = "floating",
    altBoundary = !1,
    padding: padding2 = 0
  } = evaluate(options2, state), paddingObject = getPaddingObject(padding2), element = elements[altBoundary ? elementContext === "floating" ? "reference" : "floating" : elementContext], clippingClientRect = rectToClientRect(await platform2.getClippingRect({
    element: (_await$platform$isEle = await (platform2.isElement == null ? void 0 : platform2.isElement(element))) == null || _await$platform$isEle ? element : element.contextElement || await (platform2.getDocumentElement == null ? void 0 : platform2.getDocumentElement(elements.floating)),
    boundary,
    rootBoundary,
    strategy
  })), rect = elementContext === "floating" ? {
    x,
    y,
    width: rects.floating.width,
    height: rects.floating.height
  } : rects.reference, offsetParent = await (platform2.getOffsetParent == null ? void 0 : platform2.getOffsetParent(elements.floating)), offsetScale = await (platform2.isElement == null ? void 0 : platform2.isElement(offsetParent)) && await (platform2.getScale == null ? void 0 : platform2.getScale(offsetParent)) || {
    x: 1,
    y: 1
  }, elementClientRect = rectToClientRect(platform2.convertOffsetParentRelativeRectToViewportRelativeRect ? await platform2.convertOffsetParentRelativeRectToViewportRelativeRect({
    elements,
    rect,
    offsetParent,
    strategy
  }) : rect);
  return {
    top: (clippingClientRect.top - elementClientRect.top + paddingObject.top) / offsetScale.y,
    bottom: (elementClientRect.bottom - clippingClientRect.bottom + paddingObject.bottom) / offsetScale.y,
    left: (clippingClientRect.left - elementClientRect.left + paddingObject.left) / offsetScale.x,
    right: (elementClientRect.right - clippingClientRect.right + paddingObject.right) / offsetScale.x
  };
}
var MAX_RESET_COUNT = 50, computePosition = async (reference, floating, config) => {
  let {
    placement = "bottom",
    strategy = "absolute",
    middleware = [],
    platform: platform2
  } = config, platformWithDetectOverflow = platform2.detectOverflow ? platform2 : {
    ...platform2,
    detectOverflow
  }, rtl = await (platform2.isRTL == null ? void 0 : platform2.isRTL(floating)), rects = await platform2.getElementRects({
    reference,
    floating,
    strategy
  }), {
    x,
    y
  } = computeCoordsFromPlacement(rects, placement, rtl), statefulPlacement = placement, resetCount = 0, middlewareData = {};
  for (let i = 0; i < middleware.length; i++) {
    let currentMiddleware = middleware[i];
    if (!currentMiddleware)
      continue;
    let {
      name,
      fn
    } = currentMiddleware, {
      x: nextX,
      y: nextY,
      data,
      reset
    } = await fn({
      x,
      y,
      initialPlacement: placement,
      placement: statefulPlacement,
      strategy,
      middlewareData,
      rects,
      platform: platformWithDetectOverflow,
      elements: {
        reference,
        floating
      }
    });
    x = nextX ?? x, y = nextY ?? y, middlewareData[name] = {
      ...middlewareData[name],
      ...data
    }, reset && resetCount < MAX_RESET_COUNT && (resetCount++, typeof reset == "object" && (reset.placement && (statefulPlacement = reset.placement), reset.rects && (rects = reset.rects === !0 ? await platform2.getElementRects({
      reference,
      floating,
      strategy
    }) : reset.rects), {
      x,
      y
    } = computeCoordsFromPlacement(rects, statefulPlacement, rtl)), i = -1);
  }
  return {
    x,
    y,
    placement: statefulPlacement,
    strategy,
    middlewareData
  };
}, arrow = (options2) => ({
  name: "arrow",
  options: options2,
  async fn(state) {
    let {
      x,
      y,
      placement,
      rects,
      platform: platform2,
      elements,
      middlewareData
    } = state, {
      element,
      padding: padding2 = 0
    } = evaluate(options2, state) || {};
    if (element == null)
      return {};
    let paddingObject = getPaddingObject(padding2), coords = {
      x,
      y
    }, axis = getAlignmentAxis(placement), length = getAxisLength(axis), arrowDimensions = await platform2.getDimensions(element), isYAxis = axis === "y", minProp = isYAxis ? "top" : "left", maxProp = isYAxis ? "bottom" : "right", clientProp = isYAxis ? "clientHeight" : "clientWidth", endDiff = rects.reference[length] + rects.reference[axis] - coords[axis] - rects.floating[length], startDiff = coords[axis] - rects.reference[axis], arrowOffsetParent = await (platform2.getOffsetParent == null ? void 0 : platform2.getOffsetParent(element)), clientSize = arrowOffsetParent ? arrowOffsetParent[clientProp] : 0;
    (!clientSize || !await (platform2.isElement == null ? void 0 : platform2.isElement(arrowOffsetParent))) && (clientSize = elements.floating[clientProp] || rects.floating[length]);
    let centerToReference = endDiff / 2 - startDiff / 2, largestPossiblePadding = clientSize / 2 - arrowDimensions[length] / 2 - 1, minPadding = min(paddingObject[minProp], largestPossiblePadding), maxPadding = min(paddingObject[maxProp], largestPossiblePadding), max2 = clientSize - arrowDimensions[length] - maxPadding, center = clientSize / 2 - arrowDimensions[length] / 2 + centerToReference, offset4 = clamp(minPadding, center, max2), shouldAddOffset = !middlewareData.arrow && getAlignment(placement) != null && center !== offset4 && rects.reference[length] / 2 - (center < minPadding ? minPadding : maxPadding) - arrowDimensions[length] / 2 < 0, alignmentOffset = shouldAddOffset ? center < minPadding ? center - minPadding : center - max2 : 0;
    return {
      [axis]: coords[axis] + alignmentOffset,
      data: {
        [axis]: offset4,
        centerOffset: center - offset4 - alignmentOffset,
        ...shouldAddOffset && {
          alignmentOffset
        }
      },
      reset: shouldAddOffset
    };
  }
});
var flip = function(options2) {
  return options2 === void 0 && (options2 = {}), {
    name: "flip",
    options: options2,
    async fn(state) {
      var _middlewareData$arrow, _middlewareData$flip;
      let {
        placement,
        middlewareData,
        rects,
        initialPlacement,
        platform: platform2,
        elements
      } = state, {
        mainAxis: checkMainAxis = !0,
        crossAxis: checkCrossAxis = !0,
        fallbackPlacements: specifiedFallbackPlacements,
        fallbackStrategy = "bestFit",
        fallbackAxisSideDirection = "none",
        flipAlignment = !0,
        ...detectOverflowOptions
      } = evaluate(options2, state);
      if ((_middlewareData$arrow = middlewareData.arrow) != null && _middlewareData$arrow.alignmentOffset)
        return {};
      let side = getSide(placement), initialSideAxis = getSideAxis(initialPlacement), isBasePlacement = getSide(initialPlacement) === initialPlacement, rtl = await (platform2.isRTL == null ? void 0 : platform2.isRTL(elements.floating)), fallbackPlacements = specifiedFallbackPlacements || (isBasePlacement || !flipAlignment ? [getOppositePlacement(initialPlacement)] : getExpandedPlacements(initialPlacement)), hasFallbackAxisSideDirection = fallbackAxisSideDirection !== "none";
      !specifiedFallbackPlacements && hasFallbackAxisSideDirection && fallbackPlacements.push(...getOppositeAxisPlacements(initialPlacement, flipAlignment, fallbackAxisSideDirection, rtl));
      let placements2 = [initialPlacement, ...fallbackPlacements], overflow = await platform2.detectOverflow(state, detectOverflowOptions), overflows = [], overflowsData = ((_middlewareData$flip = middlewareData.flip) == null ? void 0 : _middlewareData$flip.overflows) || [];
      if (checkMainAxis && overflows.push(overflow[side]), checkCrossAxis) {
        let sides2 = getAlignmentSides(placement, rects, rtl);
        overflows.push(overflow[sides2[0]], overflow[sides2[1]]);
      }
      if (overflowsData = [...overflowsData, {
        placement,
        overflows
      }], !overflows.every((side2) => side2 <= 0)) {
        var _middlewareData$flip2, _overflowsData$filter;
        let nextIndex = (((_middlewareData$flip2 = middlewareData.flip) == null ? void 0 : _middlewareData$flip2.index) || 0) + 1, nextPlacement = placements2[nextIndex];
        if (nextPlacement && (!(checkCrossAxis === "alignment" ? initialSideAxis !== getSideAxis(nextPlacement) : !1) || // We leave the current main axis only if every placement on that axis
        // overflows the main axis.
        overflowsData.every((d) => getSideAxis(d.placement) === initialSideAxis ? d.overflows[0] > 0 : !0)))
          return {
            data: {
              index: nextIndex,
              overflows: overflowsData
            },
            reset: {
              placement: nextPlacement
            }
          };
        let resetPlacement = (_overflowsData$filter = overflowsData.filter((d) => d.overflows[0] <= 0).sort((a, b) => a.overflows[1] - b.overflows[1])[0]) == null ? void 0 : _overflowsData$filter.placement;
        if (!resetPlacement)
          switch (fallbackStrategy) {
            case "bestFit": {
              var _overflowsData$filter2;
              let placement2 = (_overflowsData$filter2 = overflowsData.filter((d) => {
                if (hasFallbackAxisSideDirection) {
                  let currentSideAxis = getSideAxis(d.placement);
                  return currentSideAxis === initialSideAxis || // Create a bias to the `y` side axis due to horizontal
                  // reading directions favoring greater width.
                  currentSideAxis === "y";
                }
                return !0;
              }).map((d) => [d.placement, d.overflows.filter((overflow2) => overflow2 > 0).reduce((acc, overflow2) => acc + overflow2, 0)]).sort((a, b) => a[1] - b[1])[0]) == null ? void 0 : _overflowsData$filter2[0];
              placement2 && (resetPlacement = placement2);
              break;
            }
            case "initialPlacement":
              resetPlacement = initialPlacement;
              break;
          }
        if (placement !== resetPlacement)
          return {
            reset: {
              placement: resetPlacement
            }
          };
      }
      return {};
    }
  };
};
function getSideOffsets(overflow, rect) {
  return {
    top: overflow.top - rect.height,
    right: overflow.right - rect.width,
    bottom: overflow.bottom - rect.height,
    left: overflow.left - rect.width
  };
}
function isAnySideFullyClipped(overflow) {
  return sides.some((side) => overflow[side] >= 0);
}
var hide = function(options2) {
  return options2 === void 0 && (options2 = {}), {
    name: "hide",
    options: options2,
    async fn(state) {
      let {
        rects,
        platform: platform2
      } = state, {
        strategy = "referenceHidden",
        ...detectOverflowOptions
      } = evaluate(options2, state);
      switch (strategy) {
        case "referenceHidden": {
          let overflow = await platform2.detectOverflow(state, {
            ...detectOverflowOptions,
            elementContext: "reference"
          }), offsets = getSideOffsets(overflow, rects.reference);
          return {
            data: {
              referenceHiddenOffsets: offsets,
              referenceHidden: isAnySideFullyClipped(offsets)
            }
          };
        }
        case "escaped": {
          let overflow = await platform2.detectOverflow(state, {
            ...detectOverflowOptions,
            altBoundary: !0
          }), offsets = getSideOffsets(overflow, rects.floating);
          return {
            data: {
              escapedOffsets: offsets,
              escaped: isAnySideFullyClipped(offsets)
            }
          };
        }
        default:
          return {};
      }
    }
  };
};
var originSides = /* @__PURE__ */ new Set(["left", "top"]);
async function convertValueToCoords(state, options2) {
  let {
    placement,
    platform: platform2,
    elements
  } = state, rtl = await (platform2.isRTL == null ? void 0 : platform2.isRTL(elements.floating)), side = getSide(placement), alignment = getAlignment(placement), isVertical = getSideAxis(placement) === "y", mainAxisMulti = originSides.has(side) ? -1 : 1, crossAxisMulti = rtl && isVertical ? -1 : 1, rawValue = evaluate(options2, state), {
    mainAxis,
    crossAxis,
    alignmentAxis
  } = typeof rawValue == "number" ? {
    mainAxis: rawValue,
    crossAxis: 0,
    alignmentAxis: null
  } : {
    mainAxis: rawValue.mainAxis || 0,
    crossAxis: rawValue.crossAxis || 0,
    alignmentAxis: rawValue.alignmentAxis
  };
  return alignment && typeof alignmentAxis == "number" && (crossAxis = alignment === "end" ? alignmentAxis * -1 : alignmentAxis), isVertical ? {
    x: crossAxis * crossAxisMulti,
    y: mainAxis * mainAxisMulti
  } : {
    x: mainAxis * mainAxisMulti,
    y: crossAxis * crossAxisMulti
  };
}
var offset = function(options2) {
  return options2 === void 0 && (options2 = 0), {
    name: "offset",
    options: options2,
    async fn(state) {
      var _middlewareData$offse, _middlewareData$arrow;
      let {
        x,
        y,
        placement,
        middlewareData
      } = state, diffCoords = await convertValueToCoords(state, options2);
      return placement === ((_middlewareData$offse = middlewareData.offset) == null ? void 0 : _middlewareData$offse.placement) && (_middlewareData$arrow = middlewareData.arrow) != null && _middlewareData$arrow.alignmentOffset ? {} : {
        x: x + diffCoords.x,
        y: y + diffCoords.y,
        data: {
          ...diffCoords,
          placement
        }
      };
    }
  };
}, shift = function(options2) {
  return options2 === void 0 && (options2 = {}), {
    name: "shift",
    options: options2,
    async fn(state) {
      let {
        x,
        y,
        placement,
        platform: platform2
      } = state, {
        mainAxis: checkMainAxis = !0,
        crossAxis: checkCrossAxis = !1,
        limiter = {
          fn: (_ref) => {
            let {
              x: x2,
              y: y2
            } = _ref;
            return {
              x: x2,
              y: y2
            };
          }
        },
        ...detectOverflowOptions
      } = evaluate(options2, state), coords = {
        x,
        y
      }, overflow = await platform2.detectOverflow(state, detectOverflowOptions), crossAxis = getSideAxis(placement), mainAxis = getOppositeAxis(crossAxis), mainAxisCoord = coords[mainAxis], crossAxisCoord = coords[crossAxis], clampCoord = (axis, coord) => clamp(coord + overflow[axis === "y" ? "top" : "left"], coord, coord - overflow[axis === "y" ? "bottom" : "right"]);
      checkMainAxis && (mainAxisCoord = clampCoord(mainAxis, mainAxisCoord)), checkCrossAxis && (crossAxisCoord = clampCoord(crossAxis, crossAxisCoord));
      let limitedCoords = limiter.fn({
        ...state,
        [mainAxis]: mainAxisCoord,
        [crossAxis]: crossAxisCoord
      });
      return {
        ...limitedCoords,
        data: {
          x: limitedCoords.x - x,
          y: limitedCoords.y - y,
          enabled: {
            [mainAxis]: checkMainAxis,
            [crossAxis]: checkCrossAxis
          }
        }
      };
    }
  };
}, limitShift = function(options2) {
  return options2 === void 0 && (options2 = {}), {
    options: options2,
    fn(state) {
      var _rawOffset$mainAxis, _rawOffset$crossAxis;
      let {
        x,
        y,
        placement,
        rects,
        middlewareData
      } = state, {
        offset: offset4 = 0,
        mainAxis: checkMainAxis = !0,
        crossAxis: checkCrossAxis = !0
      } = evaluate(options2, state), coords = {
        x,
        y
      }, crossAxis = getSideAxis(placement), mainAxis = getOppositeAxis(crossAxis), mainAxisCoord = coords[mainAxis], crossAxisCoord = coords[crossAxis], rawOffset = evaluate(offset4, state), computedOffset = typeof rawOffset == "number" ? {
        mainAxis: rawOffset,
        crossAxis: 0
      } : {
        mainAxis: (_rawOffset$mainAxis = rawOffset.mainAxis) != null ? _rawOffset$mainAxis : 0,
        crossAxis: (_rawOffset$crossAxis = rawOffset.crossAxis) != null ? _rawOffset$crossAxis : 0
      };
      if (checkMainAxis) {
        let len = mainAxis === "y" ? "height" : "width", limitMin = rects.reference[mainAxis] - rects.floating[len] + computedOffset.mainAxis, limitMax = rects.reference[mainAxis] + rects.reference[len] - computedOffset.mainAxis;
        mainAxisCoord < limitMin ? mainAxisCoord = limitMin : mainAxisCoord > limitMax && (mainAxisCoord = limitMax);
      }
      if (checkCrossAxis) {
        var _middlewareData$offse, _middlewareData$offse2;
        let len = mainAxis === "y" ? "width" : "height", isOriginSide = originSides.has(getSide(placement)), limitMin = rects.reference[crossAxis] - rects.floating[len] + (isOriginSide && ((_middlewareData$offse = middlewareData.offset) == null ? void 0 : _middlewareData$offse[crossAxis]) || 0) + (isOriginSide ? 0 : computedOffset.crossAxis), limitMax = rects.reference[crossAxis] + rects.reference[len] + (isOriginSide ? 0 : ((_middlewareData$offse2 = middlewareData.offset) == null ? void 0 : _middlewareData$offse2[crossAxis]) || 0) - (isOriginSide ? computedOffset.crossAxis : 0);
        crossAxisCoord < limitMin ? crossAxisCoord = limitMin : crossAxisCoord > limitMax && (crossAxisCoord = limitMax);
      }
      return {
        [mainAxis]: mainAxisCoord,
        [crossAxis]: crossAxisCoord
      };
    }
  };
}, size = function(options2) {
  return options2 === void 0 && (options2 = {}), {
    name: "size",
    options: options2,
    async fn(state) {
      let {
        placement,
        rects,
        platform: platform2,
        elements
      } = state, {
        apply: apply3 = () => {
        },
        ...detectOverflowOptions
      } = evaluate(options2, state), overflow = await platform2.detectOverflow(state, detectOverflowOptions), side = getSide(placement), alignment = getAlignment(placement), isYAxis = getSideAxis(placement) === "y", {
        width,
        height
      } = rects.floating, heightSide, widthSide;
      side === "top" || side === "bottom" ? (heightSide = side, widthSide = alignment === (await (platform2.isRTL == null ? void 0 : platform2.isRTL(elements.floating)) ? "start" : "end") ? "left" : "right") : (widthSide = side, heightSide = alignment === "end" ? "top" : "bottom");
      let maximumClippingHeight = height - overflow.top - overflow.bottom, maximumClippingWidth = width - overflow.left - overflow.right, overflowAvailableHeight = min(height - overflow[heightSide], maximumClippingHeight), overflowAvailableWidth = min(width - overflow[widthSide], maximumClippingWidth), shiftData = state.middlewareData.shift, noShift = !shiftData, availableHeight = overflowAvailableHeight, availableWidth = overflowAvailableWidth;
      shiftData != null && shiftData.enabled.x && (availableWidth = maximumClippingWidth), shiftData != null && shiftData.enabled.y && (availableHeight = maximumClippingHeight), noShift && !alignment && (isYAxis ? availableWidth = width - 2 * max(overflow.left, overflow.right) : availableHeight = height - 2 * max(overflow.top, overflow.bottom)), await apply3({
        ...state,
        availableWidth,
        availableHeight
      });
      let nextDimensions = await platform2.getDimensions(elements.floating);
      return width !== nextDimensions.width || height !== nextDimensions.height ? {
        reset: {
          rects: !0
        }
      } : {};
    }
  };
};

// node_modules/@floating-ui/utils/dist/floating-ui.utils.dom.mjs
function hasWindow() {
  return typeof window < "u";
}
function getNodeName(node) {
  return isNode(node) ? (node.nodeName || "").toLowerCase() : "#document";
}
function getWindow(node) {
  var _node$ownerDocument;
  return (node == null || (_node$ownerDocument = node.ownerDocument) == null ? void 0 : _node$ownerDocument.defaultView) || window;
}
function getDocumentElement(node) {
  var _ref;
  return (_ref = (isNode(node) ? node.ownerDocument : node.document) || window.document) == null ? void 0 : _ref.documentElement;
}
function isNode(value) {
  return hasWindow() ? value instanceof Node || value instanceof getWindow(value).Node : !1;
}
function isElement(value) {
  return hasWindow() ? value instanceof Element || value instanceof getWindow(value).Element : !1;
}
function isHTMLElement(value) {
  return hasWindow() ? value instanceof HTMLElement || value instanceof getWindow(value).HTMLElement : !1;
}
function isShadowRoot(value) {
  return !hasWindow() || typeof ShadowRoot > "u" ? !1 : value instanceof ShadowRoot || value instanceof getWindow(value).ShadowRoot;
}
function isOverflowElement(element) {
  let {
    overflow,
    overflowX,
    overflowY,
    display
  } = getComputedStyle2(element);
  return /auto|scroll|overlay|hidden|clip/.test(overflow + overflowY + overflowX) && display !== "inline" && display !== "contents";
}
function isTableElement(element) {
  return /^(table|td|th)$/.test(getNodeName(element));
}
function isTopLayer(element) {
  try {
    if (element.matches(":popover-open"))
      return !0;
  } catch {
  }
  try {
    return element.matches(":modal");
  } catch {
    return !1;
  }
}
var willChangeRe = /transform|translate|scale|rotate|perspective|filter/, containRe = /paint|layout|strict|content/, isNotNone = (value) => !!value && value !== "none", isWebKitValue;
function isContainingBlock(elementOrCss) {
  let css = isElement(elementOrCss) ? getComputedStyle2(elementOrCss) : elementOrCss;
  return isNotNone(css.transform) || isNotNone(css.translate) || isNotNone(css.scale) || isNotNone(css.rotate) || isNotNone(css.perspective) || !isWebKit() && (isNotNone(css.backdropFilter) || isNotNone(css.filter)) || willChangeRe.test(css.willChange || "") || containRe.test(css.contain || "");
}
function getContainingBlock(element) {
  let currentNode = getParentNode(element);
  for (; isHTMLElement(currentNode) && !isLastTraversableNode(currentNode); ) {
    if (isContainingBlock(currentNode))
      return currentNode;
    if (isTopLayer(currentNode))
      return null;
    currentNode = getParentNode(currentNode);
  }
  return null;
}
function isWebKit() {
  return isWebKitValue == null && (isWebKitValue = typeof CSS < "u" && CSS.supports && CSS.supports("-webkit-backdrop-filter", "none")), isWebKitValue;
}
function isLastTraversableNode(node) {
  return /^(html|body|#document)$/.test(getNodeName(node));
}
function getComputedStyle2(element) {
  return getWindow(element).getComputedStyle(element);
}
function getNodeScroll(element) {
  return isElement(element) ? {
    scrollLeft: element.scrollLeft,
    scrollTop: element.scrollTop
  } : {
    scrollLeft: element.scrollX,
    scrollTop: element.scrollY
  };
}
function getParentNode(node) {
  if (getNodeName(node) === "html")
    return node;
  let result = (
    // Step into the shadow DOM of the parent of a slotted node.
    node.assignedSlot || // DOM Element detected.
    node.parentNode || // ShadowRoot detected.
    isShadowRoot(node) && node.host || // Fallback.
    getDocumentElement(node)
  );
  return isShadowRoot(result) ? result.host : result;
}
function getNearestOverflowAncestor(node) {
  let parentNode = getParentNode(node);
  return isLastTraversableNode(parentNode) ? (node.ownerDocument || node).body : isHTMLElement(parentNode) && isOverflowElement(parentNode) ? parentNode : getNearestOverflowAncestor(parentNode);
}
function getOverflowAncestors(node, list, traverseIframes) {
  var _node$ownerDocument2;
  list === void 0 && (list = []), traverseIframes === void 0 && (traverseIframes = !0);
  let scrollableAncestor = getNearestOverflowAncestor(node), isBody = scrollableAncestor === ((_node$ownerDocument2 = node.ownerDocument) == null ? void 0 : _node$ownerDocument2.body), win = getWindow(scrollableAncestor);
  if (isBody) {
    let frameElement = getFrameElement(win);
    return list.concat(win, win.visualViewport || [], isOverflowElement(scrollableAncestor) ? scrollableAncestor : [], frameElement && traverseIframes ? getOverflowAncestors(frameElement) : []);
  } else
    return list.concat(scrollableAncestor, getOverflowAncestors(scrollableAncestor, [], traverseIframes));
}
function getFrameElement(win) {
  return win.parent && Object.getPrototypeOf(win.parent) ? win.frameElement : null;
}

// node_modules/@floating-ui/dom/dist/floating-ui.dom.mjs
function getCssDimensions(element) {
  let css = getComputedStyle2(element), width = parseFloat(css.width) || 0, height = parseFloat(css.height) || 0, hasOffset = isHTMLElement(element), offsetWidth = hasOffset ? element.offsetWidth : width, offsetHeight = hasOffset ? element.offsetHeight : height, shouldFallback = round(width) !== offsetWidth || round(height) !== offsetHeight;
  return shouldFallback && (width = offsetWidth, height = offsetHeight), {
    width,
    height,
    $: shouldFallback
  };
}
function unwrapElement(element) {
  return isElement(element) ? element : element.contextElement;
}
function getScale(element) {
  let domElement = unwrapElement(element);
  if (!isHTMLElement(domElement))
    return createCoords(1);
  let rect = domElement.getBoundingClientRect(), {
    width,
    height,
    $
  } = getCssDimensions(domElement), x = ($ ? round(rect.width) : rect.width) / width, y = ($ ? round(rect.height) : rect.height) / height;
  return (!x || !Number.isFinite(x)) && (x = 1), (!y || !Number.isFinite(y)) && (y = 1), {
    x,
    y
  };
}
var noOffsets = /* @__PURE__ */ createCoords(0);
function getVisualOffsets(element) {
  let win = getWindow(element);
  return !isWebKit() || !win.visualViewport ? noOffsets : {
    x: win.visualViewport.offsetLeft,
    y: win.visualViewport.offsetTop
  };
}
function shouldAddVisualOffsets(element, isFixed, floatingOffsetParent) {
  return isFixed === void 0 && (isFixed = !1), !!floatingOffsetParent && isFixed && floatingOffsetParent === getWindow(element);
}
function getBoundingClientRect(element, includeScale, isFixedStrategy, offsetParent) {
  includeScale === void 0 && (includeScale = !1), isFixedStrategy === void 0 && (isFixedStrategy = !1);
  let clientRect = element.getBoundingClientRect(), domElement = unwrapElement(element), scale = createCoords(1);
  includeScale && (offsetParent ? isElement(offsetParent) && (scale = getScale(offsetParent)) : scale = getScale(element));
  let visualOffsets = shouldAddVisualOffsets(domElement, isFixedStrategy, offsetParent) ? getVisualOffsets(domElement) : createCoords(0), x = (clientRect.left + visualOffsets.x) / scale.x, y = (clientRect.top + visualOffsets.y) / scale.y, width = clientRect.width / scale.x, height = clientRect.height / scale.y;
  if (domElement && offsetParent) {
    let win = getWindow(domElement), offsetWin = isElement(offsetParent) ? getWindow(offsetParent) : offsetParent, currentWin = win, currentIFrame = getFrameElement(currentWin);
    for (; currentIFrame && offsetWin !== currentWin; ) {
      let iframeScale = getScale(currentIFrame), iframeRect = currentIFrame.getBoundingClientRect(), css = getComputedStyle2(currentIFrame), left = iframeRect.left + (currentIFrame.clientLeft + parseFloat(css.paddingLeft)) * iframeScale.x, top = iframeRect.top + (currentIFrame.clientTop + parseFloat(css.paddingTop)) * iframeScale.y;
      x *= iframeScale.x, y *= iframeScale.y, width *= iframeScale.x, height *= iframeScale.y, x += left, y += top, currentWin = getWindow(currentIFrame), currentIFrame = getFrameElement(currentWin);
    }
  }
  return rectToClientRect({
    width,
    height,
    x,
    y
  });
}
function getWindowScrollBarX(element, rect) {
  let leftScroll = getNodeScroll(element).scrollLeft;
  return rect ? rect.left + leftScroll : getBoundingClientRect(getDocumentElement(element)).left + leftScroll;
}
function getHTMLOffset(documentElement, scroll) {
  let htmlRect = documentElement.getBoundingClientRect(), x = htmlRect.left + scroll.scrollLeft - getWindowScrollBarX(documentElement, htmlRect), y = htmlRect.top + scroll.scrollTop;
  return {
    x,
    y
  };
}
function convertOffsetParentRelativeRectToViewportRelativeRect(_ref) {
  let {
    elements,
    rect,
    offsetParent,
    strategy
  } = _ref, isFixed = strategy === "fixed", documentElement = getDocumentElement(offsetParent), topLayer = elements ? isTopLayer(elements.floating) : !1;
  if (offsetParent === documentElement || topLayer && isFixed)
    return rect;
  let scroll = {
    scrollLeft: 0,
    scrollTop: 0
  }, scale = createCoords(1), offsets = createCoords(0), isOffsetParentAnElement = isHTMLElement(offsetParent);
  if ((isOffsetParentAnElement || !isFixed) && ((getNodeName(offsetParent) !== "body" || isOverflowElement(documentElement)) && (scroll = getNodeScroll(offsetParent)), isOffsetParentAnElement)) {
    let offsetRect = getBoundingClientRect(offsetParent);
    scale = getScale(offsetParent), offsets.x = offsetRect.x + offsetParent.clientLeft, offsets.y = offsetRect.y + offsetParent.clientTop;
  }
  let htmlOffset = documentElement && !isOffsetParentAnElement && !isFixed ? getHTMLOffset(documentElement, scroll) : createCoords(0);
  return {
    width: rect.width * scale.x,
    height: rect.height * scale.y,
    x: rect.x * scale.x - scroll.scrollLeft * scale.x + offsets.x + htmlOffset.x,
    y: rect.y * scale.y - scroll.scrollTop * scale.y + offsets.y + htmlOffset.y
  };
}
function getClientRects(element) {
  return element.getClientRects ? Array.from(element.getClientRects()) : [];
}
function getDocumentRect(html) {
  let scroll = getNodeScroll(html), body = html.ownerDocument.body, width = max(html.scrollWidth, html.clientWidth, body.scrollWidth, body.clientWidth), height = max(html.scrollHeight, html.clientHeight, body.scrollHeight, body.clientHeight), x = -scroll.scrollLeft + getWindowScrollBarX(html), y = -scroll.scrollTop;
  return getComputedStyle2(body).direction === "rtl" && (x += max(html.clientWidth, body.clientWidth) - width), {
    width,
    height,
    x,
    y
  };
}
var SCROLLBAR_MAX = 25;
function getViewportRect(element, strategy, rootBoundary) {
  rootBoundary === void 0 && (rootBoundary = "viewport");
  let isLayoutViewport = rootBoundary === "layoutViewport", win = getWindow(element), html = getDocumentElement(element), visualViewport2 = win.visualViewport, width = html.clientWidth, height = html.clientHeight, x = 0, y = 0;
  if (visualViewport2) {
    let layoutRelativeClientCoords = !isWebKit() || strategy === "fixed";
    isLayoutViewport ? layoutRelativeClientCoords || (x = -visualViewport2.offsetLeft, y = -visualViewport2.offsetTop) : (width = visualViewport2.width, height = visualViewport2.height, layoutRelativeClientCoords && (x = visualViewport2.offsetLeft, y = visualViewport2.offsetTop));
  }
  if (getWindowScrollBarX(html) <= 0) {
    let doc = html.ownerDocument, body = doc.body, bodyStyles = getComputedStyle(body), bodyMarginInline = doc.compatMode === "CSS1Compat" && parseFloat(bodyStyles.marginLeft) + parseFloat(bodyStyles.marginRight) || 0, reservedWidth = Math.abs(html.clientWidth - body.clientWidth - bodyMarginInline), gutter = getComputedStyle(html).scrollbarGutter === "stable both-edges" ? reservedWidth / 2 : reservedWidth;
    gutter <= SCROLLBAR_MAX && (width -= gutter);
  }
  return {
    width,
    height,
    x,
    y
  };
}
function getInnerBoundingClientRect(element, strategy) {
  let clientRect = getBoundingClientRect(element, !0, strategy === "fixed"), top = clientRect.top + element.clientTop, left = clientRect.left + element.clientLeft, scale = getScale(element), width = element.clientWidth * scale.x, height = element.clientHeight * scale.y, x = left * scale.x, y = top * scale.y;
  return {
    width,
    height,
    x,
    y
  };
}
function getClientRectFromClippingAncestor(element, clippingAncestor, strategy) {
  let rect;
  if (clippingAncestor === "viewport" || clippingAncestor === "layoutViewport")
    rect = getViewportRect(element, strategy, clippingAncestor);
  else if (clippingAncestor === "document")
    rect = getDocumentRect(getDocumentElement(element));
  else if (isElement(clippingAncestor))
    rect = getInnerBoundingClientRect(clippingAncestor, strategy);
  else {
    let visualOffsets = getVisualOffsets(element);
    rect = {
      x: clippingAncestor.x - visualOffsets.x,
      y: clippingAncestor.y - visualOffsets.y,
      width: clippingAncestor.width,
      height: clippingAncestor.height
    };
  }
  return rectToClientRect(rect);
}
function getClippingElementAncestors(element, cache) {
  let cachedResult = cache.get(element);
  if (cachedResult)
    return cachedResult;
  let result = getOverflowAncestors(element, [], !1).filter((el) => isElement(el) && getNodeName(el) !== "body"), lastKeptComputedStyle = null, elementIsFixed = getComputedStyle2(element).position === "fixed", currentNode = elementIsFixed ? getParentNode(element) : element;
  for (; isElement(currentNode) && !isLastTraversableNode(currentNode); ) {
    let computedStyle = getComputedStyle2(currentNode), currentNodeIsContaining = isContainingBlock(currentNode), lastPosition = lastKeptComputedStyle ? lastKeptComputedStyle.position : elementIsFixed ? "fixed" : "";
    !currentNodeIsContaining && (lastPosition === "fixed" || lastPosition === "absolute" && computedStyle.position === "static") ? result = result.filter((ancestor) => ancestor !== currentNode) : lastKeptComputedStyle = computedStyle, currentNode = getParentNode(currentNode);
  }
  return cache.set(element, result), result;
}
function getClippingRect(_ref) {
  let {
    element,
    boundary,
    rootBoundary,
    strategy
  } = _ref, clippingAncestors = [...boundary === "clippingAncestors" ? isTopLayer(element) ? [] : getClippingElementAncestors(element, this._c) : [].concat(boundary), rootBoundary], firstRect = getClientRectFromClippingAncestor(element, clippingAncestors[0], strategy), top = firstRect.top, right = firstRect.right, bottom = firstRect.bottom, left = firstRect.left;
  for (let i = 1; i < clippingAncestors.length; i++) {
    let rect = getClientRectFromClippingAncestor(element, clippingAncestors[i], strategy);
    top = max(rect.top, top), right = min(rect.right, right), bottom = min(rect.bottom, bottom), left = max(rect.left, left);
  }
  return {
    width: right - left,
    height: bottom - top,
    x: left,
    y: top
  };
}
function getDimensions(element) {
  let {
    width,
    height
  } = getCssDimensions(element);
  return {
    width,
    height
  };
}
function getRectRelativeToOffsetParent(element, offsetParent, strategy) {
  let isOffsetParentAnElement = isHTMLElement(offsetParent), documentElement = getDocumentElement(offsetParent), isFixed = strategy === "fixed", rect = getBoundingClientRect(element, !0, isFixed, offsetParent), scroll = {
    scrollLeft: 0,
    scrollTop: 0
  }, offsets = createCoords(0);
  if ((isOffsetParentAnElement || !isFixed) && ((getNodeName(offsetParent) !== "body" || isOverflowElement(documentElement)) && (scroll = getNodeScroll(offsetParent)), isOffsetParentAnElement)) {
    let offsetRect = getBoundingClientRect(offsetParent, !0, isFixed, offsetParent);
    offsets.x = offsetRect.x + offsetParent.clientLeft, offsets.y = offsetRect.y + offsetParent.clientTop;
  }
  !isOffsetParentAnElement && documentElement && (offsets.x = getWindowScrollBarX(documentElement));
  let htmlOffset = documentElement && !isOffsetParentAnElement && !isFixed ? getHTMLOffset(documentElement, scroll) : createCoords(0), x = rect.left + scroll.scrollLeft - offsets.x - htmlOffset.x, y = rect.top + scroll.scrollTop - offsets.y - htmlOffset.y;
  return {
    x,
    y,
    width: rect.width,
    height: rect.height
  };
}
function isStaticPositioned(element) {
  return getComputedStyle2(element).position === "static";
}
function getTrueOffsetParent(element, polyfill) {
  if (!isHTMLElement(element) || getComputedStyle2(element).position === "fixed")
    return null;
  if (polyfill)
    return polyfill(element);
  let rawOffsetParent = element.offsetParent;
  return getDocumentElement(element) === rawOffsetParent && (rawOffsetParent = rawOffsetParent.ownerDocument.body), rawOffsetParent;
}
function getOffsetParent(element, polyfill) {
  let win = getWindow(element);
  if (isTopLayer(element))
    return win;
  if (!isHTMLElement(element)) {
    let svgOffsetParent = getParentNode(element);
    for (; svgOffsetParent && !isLastTraversableNode(svgOffsetParent); ) {
      if (isElement(svgOffsetParent) && !isStaticPositioned(svgOffsetParent))
        return svgOffsetParent;
      svgOffsetParent = getParentNode(svgOffsetParent);
    }
    return win;
  }
  let offsetParent = getTrueOffsetParent(element, polyfill);
  for (; offsetParent && isTableElement(offsetParent) && isStaticPositioned(offsetParent); )
    offsetParent = getTrueOffsetParent(offsetParent, polyfill);
  return offsetParent && isLastTraversableNode(offsetParent) && isStaticPositioned(offsetParent) && !isContainingBlock(offsetParent) ? win : offsetParent || getContainingBlock(element) || win;
}
var getElementRects = async function(data) {
  let getOffsetParentFn = this.getOffsetParent || getOffsetParent, getDimensionsFn = this.getDimensions, floatingDimensions = await getDimensionsFn(data.floating);
  return {
    reference: getRectRelativeToOffsetParent(data.reference, await getOffsetParentFn(data.floating), data.strategy),
    floating: {
      x: 0,
      y: 0,
      width: floatingDimensions.width,
      height: floatingDimensions.height
    }
  };
};
function isRTL(element) {
  return getComputedStyle2(element).direction === "rtl";
}
var platform = {
  convertOffsetParentRelativeRectToViewportRelativeRect,
  getDocumentElement,
  getClippingRect,
  getOffsetParent,
  getElementRects,
  getClientRects,
  getDimensions,
  getScale,
  isElement,
  isRTL
};
function rectsAreEqual(a, b) {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}
function observeMove(element, onMove, ancestorResize) {
  let io = null, timeoutId, root = getDocumentElement(element);
  function cleanup() {
    var _io;
    clearTimeout(timeoutId), (_io = io) == null || _io.disconnect(), io = null;
  }
  function refresh(skip, threshold) {
    skip === void 0 && (skip = !1), threshold === void 0 && (threshold = 1), cleanup();
    let elementRectForRootMargin = element.getBoundingClientRect(), {
      left,
      top,
      width,
      height
    } = elementRectForRootMargin;
    if (skip || onMove(), !width || !height)
      return;
    let insetTop = floor(top), insetRight = floor(root.clientWidth - (left + width)), insetBottom = floor(root.clientHeight - (top + height)), insetLeft = floor(left), options2 = {
      rootMargin: -insetTop + "px " + -insetRight + "px " + -insetBottom + "px " + -insetLeft + "px",
      threshold: max(0, min(1, threshold)) || 1
    }, isFirstUpdate = !0;
    function handleObserve(entries) {
      let ratio = entries[0].intersectionRatio;
      if (!rectsAreEqual(elementRectForRootMargin, element.getBoundingClientRect()))
        return refresh();
      if (ratio !== threshold) {
        if (!isFirstUpdate)
          return refresh();
        ratio ? refresh(!1, ratio) : timeoutId = setTimeout(() => {
          refresh(!1, 1e-7);
        }, 1e3);
      }
      isFirstUpdate = !1;
    }
    try {
      io = new IntersectionObserver(handleObserve, {
        ...options2,
        // Handle <iframe>s
        root: root.ownerDocument
      });
    } catch {
      io = new IntersectionObserver(handleObserve, options2);
    }
    io.observe(element);
  }
  let win = getWindow(element), handleResize = () => refresh(ancestorResize);
  return win.addEventListener("resize", handleResize), refresh(!0), () => {
    win.removeEventListener("resize", handleResize), cleanup();
  };
}
function autoUpdate(reference, floating, update, options2) {
  options2 === void 0 && (options2 = {});
  let {
    ancestorScroll = !0,
    ancestorResize = !0,
    elementResize = typeof ResizeObserver == "function",
    layoutShift = typeof IntersectionObserver == "function",
    animationFrame = !1
  } = options2, referenceEl = unwrapElement(reference), ancestors = ancestorScroll || ancestorResize ? [...referenceEl ? getOverflowAncestors(referenceEl) : [], ...floating ? getOverflowAncestors(floating) : []] : [];
  ancestors.forEach((ancestor) => {
    ancestorScroll && ancestor.addEventListener("scroll", update), ancestorResize && ancestor.addEventListener("resize", update);
  });
  let cleanupIo = referenceEl && layoutShift ? observeMove(referenceEl, update, ancestorResize) : null, reobserveFrame = -1, resizeObserver = null;
  elementResize && (resizeObserver = new ResizeObserver((_ref) => {
    let [firstEntry] = _ref;
    firstEntry && firstEntry.target === referenceEl && resizeObserver && floating && (resizeObserver.unobserve(floating), cancelAnimationFrame(reobserveFrame), reobserveFrame = requestAnimationFrame(() => {
      var _resizeObserver;
      (_resizeObserver = resizeObserver) == null || _resizeObserver.observe(floating);
    })), update();
  }), referenceEl && !animationFrame && resizeObserver.observe(referenceEl), floating && resizeObserver.observe(floating));
  let frameId, prevRefRect = animationFrame ? getBoundingClientRect(reference) : null;
  animationFrame && frameLoop();
  function frameLoop() {
    let nextRefRect = getBoundingClientRect(reference);
    prevRefRect && !rectsAreEqual(prevRefRect, nextRefRect) && update(), prevRefRect = nextRefRect, frameId = requestAnimationFrame(frameLoop);
  }
  return update(), () => {
    var _resizeObserver2;
    ancestors.forEach((ancestor) => {
      ancestorScroll && ancestor.removeEventListener("scroll", update), ancestorResize && ancestor.removeEventListener("resize", update);
    }), cleanupIo?.(), (_resizeObserver2 = resizeObserver) == null || _resizeObserver2.disconnect(), resizeObserver = null, animationFrame && cancelAnimationFrame(frameId);
  };
}
var offset2 = offset;
var shift2 = shift, flip2 = flip, size2 = size, hide2 = hide, arrow2 = arrow;
var limitShift2 = limitShift, computePosition2 = (reference, floating, options2) => {
  let cache = /* @__PURE__ */ new Map(), mergedOptions = options2 ?? {}, platformWithCache = {
    ...platform,
    ...mergedOptions.platform,
    _c: cache
  };
  return computePosition(reference, floating, {
    ...mergedOptions,
    platform: platformWithCache
  });
};

// node_modules/@floating-ui/react-dom/dist/floating-ui.react-dom.mjs
var React14 = __toESM(require("react"), 1), import_react = require("react"), ReactDOM2 = __toESM(require("react-dom"), 1), isClient = typeof document < "u", noop = function() {
}, index = isClient ? import_react.useLayoutEffect : noop;
function deepEqual(a, b) {
  if (a === b)
    return !0;
  if (typeof a != typeof b)
    return !1;
  if (typeof a == "function" && a.toString() === b.toString())
    return !0;
  let length, i, keys;
  if (a && b && typeof a == "object") {
    if (Array.isArray(a)) {
      if (length = a.length, length !== b.length) return !1;
      for (i = length; i-- !== 0; )
        if (!deepEqual(a[i], b[i]))
          return !1;
      return !0;
    }
    if (keys = Object.keys(a), length = keys.length, length !== Object.keys(b).length)
      return !1;
    for (i = length; i-- !== 0; )
      if (!{}.hasOwnProperty.call(b, keys[i]))
        return !1;
    for (i = length; i-- !== 0; ) {
      let key = keys[i];
      if (!(key === "_owner" && a.$$typeof) && !deepEqual(a[key], b[key]))
        return !1;
    }
    return !0;
  }
  return a !== a && b !== b;
}
function getDPR(element) {
  return typeof window > "u" ? 1 : (element.ownerDocument.defaultView || window).devicePixelRatio || 1;
}
function roundByDPR(element, value) {
  let dpr = getDPR(element);
  return Math.round(value * dpr) / dpr;
}
function useLatestRef(value) {
  let ref = React14.useRef(value);
  return index(() => {
    ref.current = value;
  }), ref;
}
function useFloating(options2) {
  options2 === void 0 && (options2 = {});
  let {
    placement = "bottom",
    strategy = "absolute",
    middleware = [],
    platform: platform2,
    elements: {
      reference: externalReference,
      floating: externalFloating
    } = {},
    transform = !0,
    whileElementsMounted,
    open
  } = options2, [data, setData] = React14.useState({
    x: 0,
    y: 0,
    strategy,
    placement,
    middlewareData: {},
    isPositioned: !1
  }), [latestMiddleware, setLatestMiddleware] = React14.useState(middleware);
  deepEqual(latestMiddleware, middleware) || setLatestMiddleware(middleware);
  let [_reference, _setReference] = React14.useState(null), [_floating, _setFloating] = React14.useState(null), setReference = React14.useCallback((node) => {
    node !== referenceRef.current && (referenceRef.current = node, _setReference(node));
  }, []), setFloating = React14.useCallback((node) => {
    node !== floatingRef.current && (floatingRef.current = node, _setFloating(node));
  }, []), referenceEl = externalReference || _reference, floatingEl = externalFloating || _floating, referenceRef = React14.useRef(null), floatingRef = React14.useRef(null), dataRef = React14.useRef(data), hasWhileElementsMounted = whileElementsMounted != null, whileElementsMountedRef = useLatestRef(whileElementsMounted), platformRef = useLatestRef(platform2), openRef = useLatestRef(open), update = React14.useCallback(() => {
    if (!referenceRef.current || !floatingRef.current)
      return;
    let config = {
      placement,
      strategy,
      middleware: latestMiddleware
    };
    platformRef.current && (config.platform = platformRef.current), computePosition2(referenceRef.current, floatingRef.current, config).then((data2) => {
      let fullData = {
        ...data2,
        // The floating element's position may be recomputed while it's closed
        // but still mounted (such as when transitioning out). To ensure
        // `isPositioned` will be `false` initially on the next open, avoid
        // setting it to `true` when `open === false` (must be specified).
        isPositioned: openRef.current !== !1
      };
      isMountedRef.current && !deepEqual(dataRef.current, fullData) && (dataRef.current = fullData, ReactDOM2.flushSync(() => {
        setData(fullData);
      }));
    });
  }, [latestMiddleware, placement, strategy, platformRef, openRef]);
  index(() => {
    open === !1 && dataRef.current.isPositioned && (dataRef.current.isPositioned = !1, setData((data2) => ({
      ...data2,
      isPositioned: !1
    })));
  }, [open]);
  let isMountedRef = React14.useRef(!1);
  index(() => (isMountedRef.current = !0, () => {
    isMountedRef.current = !1;
  }), []), index(() => {
    if (referenceEl && (referenceRef.current = referenceEl), floatingEl && (floatingRef.current = floatingEl), referenceEl && floatingEl) {
      if (whileElementsMountedRef.current)
        return whileElementsMountedRef.current(referenceEl, floatingEl, update);
      update();
    }
  }, [referenceEl, floatingEl, update, whileElementsMountedRef, hasWhileElementsMounted]);
  let refs = React14.useMemo(() => ({
    reference: referenceRef,
    floating: floatingRef,
    setReference,
    setFloating
  }), [setReference, setFloating]), elements = React14.useMemo(() => ({
    reference: referenceEl,
    floating: floatingEl
  }), [referenceEl, floatingEl]), floatingStyles = React14.useMemo(() => {
    let initialStyles = {
      position: strategy,
      left: 0,
      top: 0
    };
    if (!elements.floating)
      return initialStyles;
    let x = roundByDPR(elements.floating, data.x), y = roundByDPR(elements.floating, data.y);
    return transform ? {
      ...initialStyles,
      transform: "translate(" + x + "px, " + y + "px)",
      ...getDPR(elements.floating) >= 1.5 && {
        willChange: "transform"
      }
    } : {
      position: strategy,
      left: x,
      top: y
    };
  }, [strategy, transform, elements.floating, data.x, data.y]);
  return React14.useMemo(() => ({
    ...data,
    update,
    refs,
    elements,
    floatingStyles
  }), [data, update, refs, elements, floatingStyles]);
}
var arrow$1 = (options2) => {
  function isRef(value) {
    return {}.hasOwnProperty.call(value, "current");
  }
  return {
    name: "arrow",
    options: options2,
    fn(state) {
      let {
        element,
        padding: padding2
      } = typeof options2 == "function" ? options2(state) : options2;
      return element && isRef(element) ? element.current != null ? arrow2({
        element: element.current,
        padding: padding2
      }).fn(state) : {} : element ? arrow2({
        element,
        padding: padding2
      }).fn(state) : {};
    }
  };
}, offset3 = (options2, deps) => {
  let result = offset2(options2);
  return {
    name: result.name,
    fn: result.fn,
    options: [options2, deps]
  };
}, shift3 = (options2, deps) => {
  let result = shift2(options2);
  return {
    name: result.name,
    fn: result.fn,
    options: [options2, deps]
  };
}, limitShift3 = (options2, deps) => ({
  fn: limitShift2(options2).fn,
  options: [options2, deps]
}), flip3 = (options2, deps) => {
  let result = flip2(options2);
  return {
    name: result.name,
    fn: result.fn,
    options: [options2, deps]
  };
}, size3 = (options2, deps) => {
  let result = size2(options2);
  return {
    name: result.name,
    fn: result.fn,
    options: [options2, deps]
  };
};
var hide3 = (options2, deps) => {
  let result = hide2(options2);
  return {
    name: result.name,
    fn: result.fn,
    options: [options2, deps]
  };
};
var arrow3 = (options2, deps) => {
  let result = arrow$1(options2);
  return {
    name: result.name,
    fn: result.fn,
    options: [options2, deps]
  };
};

// node_modules/@radix-ui/react-use-size/dist/index.mjs
var React15 = __toESM(require("react"), 1);
var __defProp15 = Object.defineProperty, __name14 = (target, value) => __defProp15(target, "name", { value, configurable: !0 });
function useSize(element) {
  let [size4, setSize] = React15.useState(void 0);
  return useLayoutEffect2(() => {
    if (element) {
      setSize({ width: element.offsetWidth, height: element.offsetHeight });
      let resizeObserver = new ResizeObserver((entries) => {
        if (!Array.isArray(entries) || !entries.length)
          return;
        let entry = entries[0], width, height;
        if ("borderBoxSize" in entry) {
          let borderSizeEntry = entry.borderBoxSize, borderSize = Array.isArray(borderSizeEntry) ? borderSizeEntry[0] : borderSizeEntry;
          width = borderSize.inlineSize, height = borderSize.blockSize;
        } else
          width = element.offsetWidth, height = element.offsetHeight;
        setSize({ width, height });
      });
      return resizeObserver.observe(element, { box: "border-box" }), () => resizeObserver.unobserve(element);
    } else
      setSize(void 0);
  }, [element]), size4;
}
__name14(useSize, "useSize");

// node_modules/@radix-ui/react-popper/dist/index.mjs
var import_jsx_runtime9 = require("react/jsx-runtime"), __defProp16 = Object.defineProperty, __name15 = (target, value) => __defProp16(target, "name", { value, configurable: !0 }), SIDE_OPTIONS = ["top", "right", "bottom", "left"], ALIGN_OPTIONS = ["start", "center", "end"], POPPER_NAME = "Popper", [createPopperContext, createPopperScope] = createContextScope(POPPER_NAME), [PopperProvider, usePopperContext] = createPopperContext(POPPER_NAME), Popper = /* @__PURE__ */ __name15((props) => {
  let { __scopePopper, children } = props, [anchor, setAnchor] = React16.useState(null), [placementState, setPlacementState] = React16.useState(void 0);
  return /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
    PopperProvider,
    {
      scope: __scopePopper,
      anchor,
      onAnchorChange: setAnchor,
      placementState,
      setPlacementState,
      children
    }
  );
}, "Popper"), ANCHOR_NAME = "PopperAnchor", PopperAnchor = /* @__PURE__ */ React16.forwardRef(
  /* @__PURE__ */ __name15(function(props, forwardedRef) {
    let { __scopePopper, virtualRef, ...anchorProps } = props, context = usePopperContext(ANCHOR_NAME, __scopePopper), ref = React16.useRef(null), onAnchorChange = context.onAnchorChange, callbackRef = React16.useCallback(
      (node) => {
        ref.current = node, node && onAnchorChange(node);
      },
      [onAnchorChange]
    ), composedRefs = useComposedRefs(forwardedRef, callbackRef), anchorRef = React16.useRef(null);
    React16.useEffect(() => {
      if (!virtualRef)
        return;
      let previousAnchor = anchorRef.current;
      anchorRef.current = virtualRef.current, previousAnchor !== anchorRef.current && onAnchorChange(anchorRef.current);
    });
    let sideAndAlign = context.placementState && getSideAndAlignFromPlacement(context.placementState), placedSide = sideAndAlign?.[0], placedAlign = sideAndAlign?.[1];
    return virtualRef ? null : /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
      Primitive.div,
      {
        "data-radix-popper-side": placedSide,
        "data-radix-popper-align": placedAlign,
        ...anchorProps,
        ref: composedRefs
      }
    );
  }, "PopperAnchor")
), CONTENT_NAME = "PopperContent", [PopperContentProvider, useContentContext] = createPopperContext(CONTENT_NAME), PopperContent = /* @__PURE__ */ React16.forwardRef(
  /* @__PURE__ */ __name15(function(props, forwardedRef) {
    let {
      __scopePopper,
      side = "bottom",
      sideOffset = 0,
      align = "center",
      alignOffset = 0,
      arrowPadding = 0,
      avoidCollisions = !0,
      collisionBoundary = [],
      collisionPadding: collisionPaddingProp = 0,
      sticky = "partial",
      hideWhenDetached = !1,
      updatePositionStrategy = "optimized",
      onPlaced,
      ...contentProps
    } = props, context = usePopperContext(CONTENT_NAME, __scopePopper), [content, setContent] = React16.useState(null), composedRefs = useComposedRefs(forwardedRef, setContent), [arrow4, setArrow] = React16.useState(null), arrowSize = useSize(arrow4), arrowWidth = arrowSize?.width ?? 0, arrowHeight = arrowSize?.height ?? 0, desiredPlacement = side + (align !== "center" ? "-" + align : ""), collisionPadding = typeof collisionPaddingProp == "number" ? collisionPaddingProp : { top: 0, right: 0, bottom: 0, left: 0, ...collisionPaddingProp }, boundary = Array.isArray(collisionBoundary) ? collisionBoundary : [collisionBoundary], hasExplicitBoundaries = boundary.length > 0, detectOverflowOptions = {
      padding: collisionPadding,
      boundary: boundary.filter(isNotNull),
      // with `strategy: 'fixed'`, this is the only way to get it to respect boundaries
      altBoundary: hasExplicitBoundaries
    }, { refs, floatingStyles, placement, isPositioned, middlewareData } = useFloating({
      // default to `fixed` strategy so users don't have to pick and we also avoid focus scroll issues
      strategy: "fixed",
      placement: desiredPlacement,
      whileElementsMounted: /* @__PURE__ */ __name15((...args) => autoUpdate(...args, {
        animationFrame: updatePositionStrategy === "always"
      }), "whileElementsMounted"),
      elements: {
        reference: context.anchor
      },
      middleware: [
        offset3({ mainAxis: sideOffset + arrowHeight, alignmentAxis: alignOffset }),
        avoidCollisions && shift3({
          mainAxis: !0,
          crossAxis: !1,
          limiter: sticky === "partial" ? limitShift3() : void 0,
          ...detectOverflowOptions
        }),
        avoidCollisions && flip3({ ...detectOverflowOptions }),
        size3({
          ...detectOverflowOptions,
          apply: /* @__PURE__ */ __name15(({ elements, rects, availableWidth, availableHeight }) => {
            let { width: anchorWidth, height: anchorHeight } = rects.reference, contentStyle = elements.floating.style;
            contentStyle.setProperty("--radix-popper-available-width", "".concat(availableWidth, "px")), contentStyle.setProperty("--radix-popper-available-height", "".concat(availableHeight, "px")), contentStyle.setProperty("--radix-popper-anchor-width", "".concat(anchorWidth, "px")), contentStyle.setProperty("--radix-popper-anchor-height", "".concat(anchorHeight, "px"));
          }, "apply")
        }),
        arrow4 && arrow3({ element: arrow4, padding: arrowPadding }),
        transformOrigin({ arrowWidth, arrowHeight }),
        hideWhenDetached && hide3({
          strategy: "referenceHidden",
          ...detectOverflowOptions,
          // `hide` detects whether the anchor (reference) is clipped, so when
          // no explicit `collisionBoundary` is set we fall back to Floating
          // UI's default clipping ancestors (e.g. a scrollable menu). This
          // lets an occluded submenu hide once its anchor scrolls out of view
          // (#3237). The collision/size middlewares deliberately keep the
          // viewport-based default to avoid clamping content rendered inside
          // transformed or overflow-clipping portal containers.
          boundary: hasExplicitBoundaries ? detectOverflowOptions.boundary : void 0
        })
      ]
    }), setPlacementState = context.setPlacementState;
    useLayoutEffect2(() => (setPlacementState(placement), () => {
      setPlacementState(void 0);
    }), [placement, setPlacementState]);
    let [placedSide, placedAlign] = getSideAndAlignFromPlacement(placement), handlePlaced = useCallbackRef(onPlaced);
    useLayoutEffect2(() => {
      isPositioned && handlePlaced?.();
    }, [isPositioned, handlePlaced]);
    let arrowX = middlewareData.arrow?.x, arrowY = middlewareData.arrow?.y, cannotCenterArrow = middlewareData.arrow?.centerOffset !== 0, [contentZIndex, setContentZIndex] = React16.useState();
    return useLayoutEffect2(() => {
      content && setContentZIndex(window.getComputedStyle(content).zIndex);
    }, [content]), /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
      "div",
      {
        ref: refs.setFloating,
        "data-radix-popper-content-wrapper": "",
        style: {
          ...floatingStyles,
          transform: isPositioned ? floatingStyles.transform : "translate(0, -200%)",
          // keep off the page when measuring
          minWidth: "max-content",
          zIndex: contentZIndex,
          "--radix-popper-transform-origin": [
            middlewareData.transformOrigin?.x,
            middlewareData.transformOrigin?.y
          ].join(" "),
          // hide the content if using the hide middleware and should be hidden
          // set visibility to hidden and disable pointer events so the UI behaves
          // as if the PopperContent isn't there at all
          ...middlewareData.hide?.referenceHidden && {
            visibility: "hidden",
            pointerEvents: "none"
          }
        },
        dir: props.dir,
        children: /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
          PopperContentProvider,
          {
            scope: __scopePopper,
            placedSide,
            placedAlign,
            onArrowChange: setArrow,
            arrowX,
            arrowY,
            shouldHideArrow: cannotCenterArrow,
            children: /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
              Primitive.div,
              {
                "data-side": placedSide,
                "data-align": placedAlign,
                ...contentProps,
                ref: composedRefs,
                style: {
                  ...contentProps.style,
                  // if the PopperContent hasn't been placed yet (not all
                  // measurements done) we prevent animations so that users'
                  // animations don't kick in too early from the wrong sides.
                  animation: isPositioned ? contentProps.style?.animation : "none"
                }
              }
            )
          }
        )
      }
    );
  }, "PopperContent")
), ARROW_NAME = "PopperArrow", OPPOSITE_SIDE = {
  top: "bottom",
  right: "left",
  bottom: "top",
  left: "right"
}, PopperArrow = /* @__PURE__ */ React16.forwardRef(
  /* @__PURE__ */ __name15(function(props, forwardedRef) {
    let { __scopePopper, ...arrowProps } = props, contentContext = useContentContext(ARROW_NAME, __scopePopper), baseSide = OPPOSITE_SIDE[contentContext.placedSide];
    return (
      // we have to use an extra wrapper because `ResizeObserver` (used by `useSize`)
      // doesn't report size as we'd expect on SVG elements.
      // it reports their bounding box which is effectively the largest path inside the SVG.
      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
        "span",
        {
          ref: contentContext.onArrowChange,
          style: {
            position: "absolute",
            left: contentContext.arrowX,
            top: contentContext.arrowY,
            [baseSide]: 0,
            transformOrigin: {
              top: "",
              right: "0 0",
              bottom: "center 0",
              left: "100% 0"
            }[contentContext.placedSide],
            transform: {
              top: "translateY(100%)",
              right: "translateY(50%) rotate(90deg) translateX(-50%)",
              bottom: "rotate(180deg)",
              left: "translateY(50%) rotate(-90deg) translateX(50%)"
            }[contentContext.placedSide],
            visibility: contentContext.shouldHideArrow ? "hidden" : void 0
          },
          children: /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
            Root,
            {
              ...arrowProps,
              ref: forwardedRef,
              style: {
                ...arrowProps.style,
                // ensures the element can be measured correctly (mostly for if SVG)
                display: "block"
              }
            }
          )
        }
      )
    );
  }, "PopperArrow")
);
function isNotNull(value) {
  return value !== null;
}
__name15(isNotNull, "isNotNull");
var transformOrigin = /* @__PURE__ */ __name15((options2) => ({
  name: "transformOrigin",
  options: options2,
  fn(data) {
    let { placement, rects, middlewareData } = data, isArrowHidden = middlewareData.arrow?.centerOffset !== 0, arrowWidth = isArrowHidden ? 0 : options2.arrowWidth, arrowHeight = isArrowHidden ? 0 : options2.arrowHeight, [placedSide, placedAlign] = getSideAndAlignFromPlacement(placement), noArrowAlign = { start: "0%", center: "50%", end: "100%" }[placedAlign], arrowXCenter = (middlewareData.arrow?.x ?? 0) + arrowWidth / 2, arrowYCenter = (middlewareData.arrow?.y ?? 0) + arrowHeight / 2, x = "", y = "";
    return placedSide === "bottom" ? (x = isArrowHidden ? noArrowAlign : "".concat(arrowXCenter, "px"), y = "".concat(-arrowHeight, "px")) : placedSide === "top" ? (x = isArrowHidden ? noArrowAlign : "".concat(arrowXCenter, "px"), y = "".concat(rects.floating.height + arrowHeight, "px")) : placedSide === "right" ? (x = "".concat(-arrowHeight, "px"), y = isArrowHidden ? noArrowAlign : "".concat(arrowYCenter, "px")) : placedSide === "left" && (x = "".concat(rects.floating.width + arrowHeight, "px"), y = isArrowHidden ? noArrowAlign : "".concat(arrowYCenter, "px")), { data: { x, y } };
  }
}), "transformOrigin");
function getSideAndAlignFromPlacement(placement) {
  let [side, align = "center"] = placement.split("-");
  return [side, align];
}
__name15(getSideAndAlignFromPlacement, "getSideAndAlignFromPlacement");
var Root2 = Popper, Anchor = PopperAnchor, Content = PopperContent, Arrow3 = PopperArrow;

// node_modules/@radix-ui/react-portal/dist/index.mjs
var React17 = __toESM(require("react"), 1), ReactDOM3 = __toESM(require("react-dom"), 1);
var import_jsx_runtime10 = require("react/jsx-runtime"), __defProp17 = Object.defineProperty, __name16 = (target, value) => __defProp17(target, "name", { value, configurable: !0 }), Portal = /* @__PURE__ */ React17.forwardRef(
  /* @__PURE__ */ __name16(function(props, forwardedRef) {
    let { container: containerProp, ...portalProps } = props, [mounted, setMounted] = React17.useState(!1);
    useLayoutEffect2(() => setMounted(!0), []);
    let container = containerProp || mounted && globalThis?.document?.body;
    return container ? ReactDOM3.createPortal(/* @__PURE__ */ (0, import_jsx_runtime10.jsx)(Primitive.div, { ...portalProps, ref: forwardedRef }), container) : null;
  }, "Portal")
);

// node_modules/@radix-ui/react-presence/dist/index.mjs
var dist_exports3 = {};
__export(dist_exports3, {
  Presence: () => Presence,
  Root: () => Root3
});
var React23 = __toESM(require("react"), 1);
var React18 = __toESM(require("react"), 1), __defProp18 = Object.defineProperty, __name17 = (target, value) => __defProp18(target, "name", { value, configurable: !0 });
function useStateMachine(initialState, machine) {
  return React18.useReducer((state, event) => machine[state][event] ?? state, initialState);
}
__name17(useStateMachine, "useStateMachine");
var Presence = /* @__PURE__ */ __name17((props) => {
  let { present, children } = props, presence = usePresence(present), child = typeof children == "function" ? children({ present: presence.isPresent }) : React23.Children.only(children), ref = useStableComposedRefs(presence.ref, getElementRef2(child));
  return typeof children == "function" || presence.isPresent ? React23.cloneElement(child, { ref }) : null;
}, "Presence");
function usePresence(present) {
  let [node, setNode] = React23.useState(), stylesRef = React23.useRef(null), prevPresentRef = React23.useRef(present), prevAnimationNameRef = React23.useRef("none"), mountAnimationNameRef = React23.useRef(void 0), initialState = present ? "mounted" : "unmounted", [state, send] = useStateMachine(initialState, {
    mounted: {
      UNMOUNT: "unmounted",
      ANIMATION_OUT: "unmountSuspended"
    },
    unmountSuspended: {
      MOUNT: "mounted",
      ANIMATION_END: "unmounted"
    },
    unmounted: {
      MOUNT: "mounted"
    }
  });
  return React23.useEffect(() => {
    state === "mounted" ? (prevAnimationNameRef.current = mountAnimationNameRef.current ?? getAnimationName(stylesRef.current), mountAnimationNameRef.current = void 0) : prevAnimationNameRef.current = "none";
  }, [state]), useLayoutEffect2(() => {
    let styles = stylesRef.current, wasPresent = prevPresentRef.current;
    if (wasPresent !== present) {
      let prevAnimationName = prevAnimationNameRef.current, currentAnimationName = getAnimationName(styles);
      present ? (mountAnimationNameRef.current = currentAnimationName, send("MOUNT")) : currentAnimationName === "none" || styles?.display === "none" ? send("UNMOUNT") : send(wasPresent && prevAnimationName !== currentAnimationName ? "ANIMATION_OUT" : "UNMOUNT"), prevPresentRef.current = present;
    }
  }, [present, send]), useLayoutEffect2(() => {
    if (node) {
      let timeoutId, ownerWindow = node.ownerDocument.defaultView ?? window, handleAnimationEnd = /* @__PURE__ */ __name17((event) => {
        let isCurrentAnimation = getAnimationName(stylesRef.current).includes(CSS.escape(event.animationName));
        if (event.target === node && isCurrentAnimation && (send("ANIMATION_END"), !prevPresentRef.current)) {
          let currentFillMode = node.style.animationFillMode;
          node.style.animationFillMode = "forwards", timeoutId = ownerWindow.setTimeout(() => {
            node.style.animationFillMode === "forwards" && (node.style.animationFillMode = currentFillMode);
          });
        }
      }, "handleAnimationEnd"), handleAnimationStart = /* @__PURE__ */ __name17((event) => {
        event.target === node && (prevAnimationNameRef.current = getAnimationName(stylesRef.current));
      }, "handleAnimationStart");
      return node.addEventListener("animationstart", handleAnimationStart), node.addEventListener("animationcancel", handleAnimationEnd), node.addEventListener("animationend", handleAnimationEnd), () => {
        ownerWindow.clearTimeout(timeoutId), node.removeEventListener("animationstart", handleAnimationStart), node.removeEventListener("animationcancel", handleAnimationEnd), node.removeEventListener("animationend", handleAnimationEnd);
      };
    } else
      send("ANIMATION_END");
  }, [node, send]), {
    isPresent: ["mounted", "unmountSuspended"].includes(state),
    ref: React23.useCallback((node2) => {
      if (node2) {
        let styles = getComputedStyle(node2);
        stylesRef.current = styles, mountAnimationNameRef.current = getAnimationName(styles);
      } else
        stylesRef.current = null;
      setNode(node2);
    }, [])
  };
}
__name17(usePresence, "usePresence");
function setRef2(ref, value) {
  if (typeof ref == "function")
    return ref(value);
  ref != null && (ref.current = value);
}
__name17(setRef2, "setRef");
function useStableComposedRefs(...refs) {
  let refsRef = React23.useRef(refs);
  return refsRef.current = refs, React23.useCallback((node) => {
    let currentRefs = refsRef.current, hasCleanup = !1, cleanups = currentRefs.map((ref) => {
      let cleanup = setRef2(ref, node);
      return !hasCleanup && typeof cleanup == "function" && (hasCleanup = !0), cleanup;
    });
    if (hasCleanup)
      return () => {
        for (let i = 0; i < cleanups.length; i++) {
          let cleanup = cleanups[i];
          typeof cleanup == "function" ? cleanup() : setRef2(currentRefs[i], null);
        }
      };
  }, []);
}
__name17(useStableComposedRefs, "useStableComposedRefs");
function getAnimationName(styles) {
  return styles?.animationName || "none";
}
__name17(getAnimationName, "getAnimationName");
function getElementRef2(element) {
  let getter = Object.getOwnPropertyDescriptor(element.props, "ref")?.get, mayWarn = getter && "isReactWarning" in getter && getter.isReactWarning;
  return mayWarn ? element.ref : (getter = Object.getOwnPropertyDescriptor(element, "ref")?.get, mayWarn = getter && "isReactWarning" in getter && getter.isReactWarning, mayWarn ? element.props.ref : element.props.ref || element.ref);
}
__name17(getElementRef2, "getElementRef");
var Root3 = Presence;

// node_modules/@radix-ui/react-roving-focus/dist/index.mjs
var React26 = __toESM(require("react"), 1);

// node_modules/@radix-ui/react-use-controllable-state/dist/index.mjs
var React20 = __toESM(require("react"), 1);

// node_modules/@radix-ui/primitive/dist/internal/is-development.false.mjs
var IS_DEVELOPMENT = !1;

// node_modules/@radix-ui/react-use-controllable-state/dist/index.mjs
var React24 = __toESM(require("react"), 1);

// node_modules/@radix-ui/react-use-effect-event/dist/index.mjs
var React19 = __toESM(require("react"), 1), __defProp19 = Object.defineProperty, __name18 = (target, value) => __defProp19(target, "name", { value, configurable: !0 }), useReactEffectEvent = React19[" useEffectEvent ".trim().toString()], useReactInsertionEffect = React19[" useInsertionEffect ".trim().toString()];
function useEffectEvent(callback) {
  if (typeof useReactEffectEvent == "function")
    return useReactEffectEvent(callback);
  let ref = React19.useRef(() => {
    throw new Error("Cannot call an event handler while rendering.");
  });
  return typeof useReactInsertionEffect == "function" ? useReactInsertionEffect(() => {
    ref.current = callback;
  }) : useLayoutEffect2(() => {
    ref.current = callback;
  }), React19.useMemo(() => ((...args) => ref.current?.(...args)), []);
}
__name18(useEffectEvent, "useEffectEvent");

// node_modules/@radix-ui/react-use-controllable-state/dist/index.mjs
var __defProp20 = Object.defineProperty, __name19 = (target, value) => __defProp20(target, "name", { value, configurable: !0 }), useInsertionEffect = React20[" useInsertionEffect ".trim().toString()] || useLayoutEffect2;
function useControllableState({
  prop,
  defaultProp,
  onChange = /* @__PURE__ */ __name19(() => {
  }, "onChange"),
  caller
}) {
  let [uncontrolledProp, setUncontrolledProp, onChangeRef] = useUncontrolledState({
    defaultProp,
    onChange
  }), isControlled = prop !== void 0, value = isControlled ? prop : uncontrolledProp;
  if (IS_DEVELOPMENT) {
    let isControlledRef = React20.useRef(prop !== void 0);
    React20.useEffect(() => {
      let wasControlled = isControlledRef.current;
      if (wasControlled !== isControlled) {
        let from = wasControlled ? "controlled" : "uncontrolled", to = isControlled ? "controlled" : "uncontrolled";
        console.warn(
          "".concat(caller, " is changing from ").concat(from, " to ").concat(to, ". Components should not switch from controlled to uncontrolled (or vice versa). Decide between using a controlled or uncontrolled value for the lifetime of the component.")
        );
      }
      isControlledRef.current = isControlled;
    }, [isControlled, caller]);
  }
  let setValue = React20.useCallback(
    (nextValue) => {
      if (isControlled) {
        let value2 = isFunction(nextValue) ? nextValue(prop) : nextValue;
        value2 !== prop && onChangeRef.current?.(value2);
      } else
        setUncontrolledProp(nextValue);
    },
    [isControlled, prop, setUncontrolledProp, onChangeRef]
  );
  return [value, setValue];
}
__name19(useControllableState, "useControllableState");
function useUncontrolledState({
  defaultProp,
  onChange
}) {
  let [value, setValue] = React20.useState(defaultProp), prevValueRef = React20.useRef(value), onChangeRef = React20.useRef(onChange);
  return useInsertionEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]), React20.useEffect(() => {
    prevValueRef.current !== value && (onChangeRef.current?.(value), prevValueRef.current = value);
  }, [value, prevValueRef]), [value, setValue, onChangeRef];
}
__name19(useUncontrolledState, "useUncontrolledState");
function isFunction(value) {
  return typeof value == "function";
}
__name19(isFunction, "isFunction");
var SYNC_STATE = /* @__PURE__ */ Symbol("RADIX:SYNC_STATE");
function useControllableStateReducer(reducer, userArgs, initialArg, init) {
  let { prop: controlledState, defaultProp, onChange: onChangeProp, caller } = userArgs, isControlled = controlledState !== void 0, onChange = useEffectEvent(onChangeProp);
  if (IS_DEVELOPMENT) {
    let isControlledRef = React24.useRef(controlledState !== void 0);
    React24.useEffect(() => {
      let wasControlled = isControlledRef.current;
      if (wasControlled !== isControlled) {
        let from = wasControlled ? "controlled" : "uncontrolled", to = isControlled ? "controlled" : "uncontrolled";
        console.warn(
          "".concat(caller, " is changing from ").concat(from, " to ").concat(to, ". Components should not switch from controlled to uncontrolled (or vice versa). Decide between using a controlled or uncontrolled value for the lifetime of the component.")
        );
      }
      isControlledRef.current = isControlled;
    }, [isControlled, caller]);
  }
  let args = [{ ...initialArg, state: defaultProp }];
  init && args.push(init);
  let [internalState, dispatch] = React24.useReducer(
    (state2, action) => {
      if (action.type === SYNC_STATE)
        return { ...state2, state: action.state };
      let next = reducer(state2, action);
      return isControlled && !Object.is(next.state, state2.state) && onChange(next.state), next;
    },
    ...args
  ), uncontrolledState = internalState.state, prevValueRef = React24.useRef(uncontrolledState);
  React24.useEffect(() => {
    prevValueRef.current !== uncontrolledState && (prevValueRef.current = uncontrolledState, isControlled || onChange(uncontrolledState));
  }, [uncontrolledState, prevValueRef, isControlled]);
  let state = React24.useMemo(() => controlledState !== void 0 ? { ...internalState, state: controlledState } : internalState, [internalState, controlledState]);
  return React24.useEffect(() => {
    isControlled && !Object.is(controlledState, internalState.state) && dispatch({ type: SYNC_STATE, state: controlledState });
  }, [controlledState, internalState.state, isControlled]), [state, dispatch];
}
__name19(useControllableStateReducer, "useControllableStateReducer");

// node_modules/@radix-ui/react-use-is-hydrated/dist/index.mjs
var React25 = __toESM(require("react"), 1), React21 = __toESM(require("react"), 1), __defProp21 = Object.defineProperty, __name20 = (target, value) => __defProp21(target, "name", { value, configurable: !0 }), _isHydrated = !1;
function useIsHydrated() {
  let [isHydrated, setIsHydrated] = React21.useState(_isHydrated);
  return React21.useEffect(() => {
    _isHydrated || (_isHydrated = !0, setIsHydrated(!0));
  }, []), isHydrated;
}
__name20(useIsHydrated, "useIsHydrated");
var useReactSyncExternalStore = React25[" useSyncExternalStore ".trim().toString()];
function subscribe() {
  return () => {
  };
}
__name20(subscribe, "subscribe");
function useIsHydratedModern() {
  return useReactSyncExternalStore(
    subscribe,
    () => !0,
    () => !1
  );
}
__name20(useIsHydratedModern, "useIsHydratedModern");
var useIsHydrated2 = typeof useReactSyncExternalStore == "function" ? useIsHydratedModern : useIsHydrated;

// node_modules/@radix-ui/react-roving-focus/dist/index.mjs
var import_jsx_runtime11 = require("react/jsx-runtime"), __defProp22 = Object.defineProperty, __name21 = (target, value) => __defProp22(target, "name", { value, configurable: !0 }), ENTRY_FOCUS = "rovingFocusGroup.onEntryFocus", EVENT_OPTIONS2 = { bubbles: !1, cancelable: !0 }, GROUP_NAME = "RovingFocusGroup", [Collection, useCollection, createCollectionScope] = createCollection(GROUP_NAME), [createRovingFocusGroupContext, createRovingFocusGroupScope] = createContextScope(
  GROUP_NAME,
  [createCollectionScope]
), [RovingFocusProvider, useRovingFocusContext] = createRovingFocusGroupContext(GROUP_NAME), RovingFocusGroup = /* @__PURE__ */ React26.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name21(function(props, forwardedRef) {
    return /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(Collection.Provider, { scope: props.__scopeRovingFocusGroup, children: /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(Collection.Slot, { scope: props.__scopeRovingFocusGroup, children: /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(RovingFocusGroupImpl, { ...props, ref: forwardedRef }) }) });
  }, "RovingFocusGroup")
), RovingFocusGroupImpl = /* @__PURE__ */ React26.forwardRef(/* @__PURE__ */ __name21(function(props, forwardedRef) {
  let {
    __scopeRovingFocusGroup,
    orientation,
    loop = !1,
    dir,
    currentTabStopId: currentTabStopIdProp,
    defaultCurrentTabStopId,
    onCurrentTabStopIdChange,
    onEntryFocus,
    preventScrollOnEntryFocus = !1,
    ...groupProps
  } = props, ref = React26.useRef(null), composedRefs = useComposedRefs(forwardedRef, ref), direction = useDirection(dir), [currentTabStopId, setCurrentTabStopId] = useControllableState({
    prop: currentTabStopIdProp,
    defaultProp: defaultCurrentTabStopId ?? null,
    onChange: onCurrentTabStopIdChange,
    caller: GROUP_NAME
  }), [isTabbingBackOut, setIsTabbingBackOut] = React26.useState(!1), handleEntryFocus = useCallbackRef(onEntryFocus), getItems = useCollection(__scopeRovingFocusGroup), isClickFocusRef = React26.useRef(!1), [focusableItemsCount, setFocusableItemsCount] = React26.useState(0);
  return React26.useEffect(() => {
    let node = ref.current;
    if (node)
      return node.addEventListener(ENTRY_FOCUS, handleEntryFocus), () => node.removeEventListener(ENTRY_FOCUS, handleEntryFocus);
  }, [handleEntryFocus]), /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
    RovingFocusProvider,
    {
      scope: __scopeRovingFocusGroup,
      orientation,
      dir: direction,
      loop,
      currentTabStopId,
      onItemFocus: React26.useCallback(
        (tabStopId) => setCurrentTabStopId(tabStopId),
        [setCurrentTabStopId]
      ),
      onItemShiftTab: React26.useCallback(() => setIsTabbingBackOut(!0), []),
      onFocusableItemAdd: React26.useCallback(
        () => setFocusableItemsCount((prevCount) => prevCount + 1),
        []
      ),
      onFocusableItemRemove: React26.useCallback(
        () => setFocusableItemsCount((prevCount) => prevCount - 1),
        []
      ),
      children: /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
        Primitive.div,
        {
          tabIndex: isTabbingBackOut || focusableItemsCount === 0 ? -1 : 0,
          "data-orientation": orientation,
          ...groupProps,
          ref: composedRefs,
          style: { outline: "none", ...props.style },
          onMouseDown: composeEventHandlers(props.onMouseDown, () => {
            isClickFocusRef.current = !0;
          }),
          onFocus: composeEventHandlers(props.onFocus, (event) => {
            let isKeyboardFocus = !isClickFocusRef.current;
            if (event.target === event.currentTarget && isKeyboardFocus && !isTabbingBackOut) {
              let entryFocusEvent = new CustomEvent(ENTRY_FOCUS, EVENT_OPTIONS2);
              if (event.currentTarget.dispatchEvent(entryFocusEvent), !entryFocusEvent.defaultPrevented) {
                let items = getItems().filter((item) => item.focusable), activeItem = items.find((item) => item.active), currentItem = items.find((item) => item.id === currentTabStopId), candidateNodes = [activeItem, currentItem, ...items].filter(
                  Boolean
                ).map((item) => item.ref.current);
                focusFirst2(candidateNodes, preventScrollOnEntryFocus);
              }
            }
            isClickFocusRef.current = !1;
          }),
          onBlur: composeEventHandlers(props.onBlur, () => setIsTabbingBackOut(!1))
        }
      )
    }
  );
}, "RovingFocusGroupImpl")), ITEM_NAME = "RovingFocusGroupItem", RovingFocusGroupItem = /* @__PURE__ */ React26.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name21(function(props, forwardedRef) {
    let {
      __scopeRovingFocusGroup,
      focusable = !0,
      active = !1,
      tabStopId,
      children,
      ...itemProps
    } = props, autoId = useId(), id = tabStopId || autoId, context = useRovingFocusContext(ITEM_NAME, __scopeRovingFocusGroup), isCurrentTabStop = context.currentTabStopId === id, getItems = useCollection(__scopeRovingFocusGroup), { onFocusableItemAdd, onFocusableItemRemove, currentTabStopId } = context, isHydrated = useIsHydrated2();
    return useLayoutEffect2(() => {
      if (!(!isHydrated || !focusable))
        return onFocusableItemAdd(), () => onFocusableItemRemove();
    }, [isHydrated, focusable, onFocusableItemAdd, onFocusableItemRemove]), React26.useEffect(() => {
      if (!(isHydrated || !focusable))
        return onFocusableItemAdd(), () => onFocusableItemRemove();
    }, [isHydrated, focusable, onFocusableItemAdd, onFocusableItemRemove]), /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
      Collection.ItemSlot,
      {
        scope: __scopeRovingFocusGroup,
        id,
        focusable,
        active,
        children: /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
          Primitive.span,
          {
            tabIndex: isCurrentTabStop ? 0 : -1,
            "data-orientation": context.orientation,
            ...itemProps,
            ref: forwardedRef,
            onMouseDown: composeEventHandlers(props.onMouseDown, (event) => {
              focusable ? context.onItemFocus(id) : event.preventDefault();
            }),
            onFocus: composeEventHandlers(props.onFocus, () => context.onItemFocus(id)),
            onKeyDown: composeEventHandlers(props.onKeyDown, (event) => {
              if (event.key === "Tab" && event.shiftKey) {
                context.onItemShiftTab();
                return;
              }
              if (event.target !== event.currentTarget) return;
              let focusIntent = getFocusIntent(event, context.orientation, context.dir);
              if (focusIntent !== void 0) {
                if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
                event.preventDefault();
                let candidateNodes = getItems().filter((item) => item.focusable).map((item) => item.ref.current);
                if (focusIntent === "last") candidateNodes.reverse();
                else if (focusIntent === "prev" || focusIntent === "next") {
                  focusIntent === "prev" && candidateNodes.reverse();
                  let currentIndex = candidateNodes.indexOf(event.currentTarget);
                  candidateNodes = context.loop ? wrapArray(candidateNodes, currentIndex + 1) : candidateNodes.slice(currentIndex + 1);
                }
                setTimeout(() => focusFirst2(candidateNodes));
              }
            }),
            children: typeof children == "function" ? children({ isCurrentTabStop, hasTabStop: currentTabStopId != null }) : children
          }
        )
      }
    );
  }, "RovingFocusGroupItem")
), MAP_KEY_TO_FOCUS_INTENT = {
  ArrowLeft: "prev",
  ArrowUp: "prev",
  ArrowRight: "next",
  ArrowDown: "next",
  PageUp: "first",
  Home: "first",
  PageDown: "last",
  End: "last"
};
function getDirectionAwareKey(key, dir) {
  return dir !== "rtl" ? key : key === "ArrowLeft" ? "ArrowRight" : key === "ArrowRight" ? "ArrowLeft" : key;
}
__name21(getDirectionAwareKey, "getDirectionAwareKey");
function getFocusIntent(event, orientation, dir) {
  let key = getDirectionAwareKey(event.key, dir);
  if (!(orientation === "vertical" && ["ArrowLeft", "ArrowRight"].includes(key)) && !(orientation === "horizontal" && ["ArrowUp", "ArrowDown"].includes(key)))
    return MAP_KEY_TO_FOCUS_INTENT[key];
}
__name21(getFocusIntent, "getFocusIntent");
function focusFirst2(candidates, preventScroll = !1) {
  let PREVIOUSLY_FOCUSED_ELEMENT = document.activeElement;
  for (let candidate of candidates)
    if (candidate === PREVIOUSLY_FOCUSED_ELEMENT || (candidate.focus({ preventScroll }), document.activeElement !== PREVIOUSLY_FOCUSED_ELEMENT)) return;
}
__name21(focusFirst2, "focusFirst");
function wrapArray(array, startIndex) {
  return array.map((_, index2) => array[(startIndex + index2) % array.length]);
}
__name21(wrapArray, "wrapArray");
var Root4 = RovingFocusGroup, Item = RovingFocusGroupItem;

// node_modules/aria-hidden/dist/es2015/index.js
var getDefaultParent = function(originalTarget) {
  if (typeof document > "u")
    return null;
  var sampleTarget = Array.isArray(originalTarget) ? originalTarget[0] : originalTarget;
  return sampleTarget.ownerDocument.body;
}, counterMap = /* @__PURE__ */ new WeakMap(), uncontrolledNodes = /* @__PURE__ */ new WeakMap(), markerMap = {}, lockCount = 0, unwrapHost = function(node) {
  return node && (node.host || unwrapHost(node.parentNode));
}, correctTargets = function(parent, targets) {
  return targets.map(function(target) {
    if (parent.contains(target))
      return target;
    var correctedTarget = unwrapHost(target);
    return correctedTarget && parent.contains(correctedTarget) ? correctedTarget : (console.error("aria-hidden", target, "in not contained inside", parent, ". Doing nothing"), null);
  }).filter(function(x) {
    return !!x;
  });
}, applyAttributeToOthers = function(originalTarget, parentNode, markerName, controlAttribute) {
  var targets = correctTargets(parentNode, Array.isArray(originalTarget) ? originalTarget : [originalTarget]);
  markerMap[markerName] || (markerMap[markerName] = /* @__PURE__ */ new WeakMap());
  var markerCounter = markerMap[markerName], hiddenNodes = [], elementsToKeep = /* @__PURE__ */ new Set(), elementsToStop = new Set(targets), keep = function(el) {
    !el || elementsToKeep.has(el) || (elementsToKeep.add(el), keep(el.parentNode));
  };
  targets.forEach(keep);
  var deep = function(parent) {
    !parent || elementsToStop.has(parent) || Array.prototype.forEach.call(parent.children, function(node) {
      if (elementsToKeep.has(node))
        deep(node);
      else
        try {
          var attr = node.getAttribute(controlAttribute), alreadyHidden = attr !== null && attr !== "false", counterValue = (counterMap.get(node) || 0) + 1, markerValue = (markerCounter.get(node) || 0) + 1;
          counterMap.set(node, counterValue), markerCounter.set(node, markerValue), hiddenNodes.push(node), counterValue === 1 && alreadyHidden && uncontrolledNodes.set(node, !0), markerValue === 1 && node.setAttribute(markerName, "true"), alreadyHidden || node.setAttribute(controlAttribute, "true");
        } catch (e) {
          console.error("aria-hidden: cannot operate on ", node, e);
        }
    });
  };
  return deep(parentNode), elementsToKeep.clear(), lockCount++, function() {
    hiddenNodes.forEach(function(node) {
      var counterValue = counterMap.get(node) - 1, markerValue = markerCounter.get(node) - 1;
      counterMap.set(node, counterValue), markerCounter.set(node, markerValue), counterValue || (uncontrolledNodes.has(node) || node.removeAttribute(controlAttribute), uncontrolledNodes.delete(node)), markerValue || node.removeAttribute(markerName);
    }), lockCount--, lockCount || (counterMap = /* @__PURE__ */ new WeakMap(), counterMap = /* @__PURE__ */ new WeakMap(), uncontrolledNodes = /* @__PURE__ */ new WeakMap(), markerMap = {});
  };
}, hideOthers = function(originalTarget, parentNode, markerName) {
  markerName === void 0 && (markerName = "data-aria-hidden");
  var targets = Array.from(Array.isArray(originalTarget) ? originalTarget : [originalTarget]), activeParentNode = parentNode || getDefaultParent(originalTarget);
  return activeParentNode ? (targets.push.apply(targets, Array.from(activeParentNode.querySelectorAll("[aria-live], script"))), applyAttributeToOthers(targets, activeParentNode, markerName, "aria-hidden")) : function() {
    return null;
  };
};

// node_modules/tslib/tslib.es6.mjs
var __assign = function() {
  return __assign = Object.assign || function(t) {
    for (var s, i = 1, n = arguments.length; i < n; i++) {
      s = arguments[i];
      for (var p in s) Object.prototype.hasOwnProperty.call(s, p) && (t[p] = s[p]);
    }
    return t;
  }, __assign.apply(this, arguments);
};
function __rest(s, e) {
  var t = {};
  for (var p in s) Object.prototype.hasOwnProperty.call(s, p) && e.indexOf(p) < 0 && (t[p] = s[p]);
  if (s != null && typeof Object.getOwnPropertySymbols == "function")
    for (var i = 0, p = Object.getOwnPropertySymbols(s); i < p.length; i++)
      e.indexOf(p[i]) < 0 && Object.prototype.propertyIsEnumerable.call(s, p[i]) && (t[p[i]] = s[p[i]]);
  return t;
}
function __spreadArray(to, from, pack) {
  if (pack || arguments.length === 2) for (var i = 0, l = from.length, ar; i < l; i++)
    (ar || !(i in from)) && (ar || (ar = Array.prototype.slice.call(from, 0, i)), ar[i] = from[i]);
  return to.concat(ar || Array.prototype.slice.call(from));
}

// node_modules/react-remove-scroll/dist/es2015/Combination.js
var React33 = __toESM(require("react"));

// node_modules/react-remove-scroll/dist/es2015/UI.js
var React29 = __toESM(require("react"));

// node_modules/react-remove-scroll-bar/dist/es2015/constants.js
var zeroRightClassName = "right-scroll-bar-position", fullWidthClassName = "width-before-scroll-bar", noScrollbarsClassName = "with-scroll-bars-hidden", removedBarSizeVariable = "--removed-body-scroll-bar-size";

// node_modules/use-callback-ref/dist/es2015/assignRef.js
function assignRef(ref, value) {
  return typeof ref == "function" ? ref(value) : ref && (ref.current = value), ref;
}

// node_modules/use-callback-ref/dist/es2015/useRef.js
var import_react2 = require("react");
function useCallbackRef2(initialValue, callback) {
  var ref = (0, import_react2.useState)(function() {
    return {
      // value
      value: initialValue,
      // last callback
      callback,
      // "memoized" public interface
      facade: {
        get current() {
          return ref.value;
        },
        set current(value) {
          var last = ref.value;
          last !== value && (ref.value = value, ref.callback(value, last));
        }
      }
    };
  })[0];
  return ref.callback = callback, ref.facade;
}

// node_modules/use-callback-ref/dist/es2015/useMergeRef.js
var React27 = __toESM(require("react"));
var useIsomorphicLayoutEffect = typeof window < "u" ? React27.useLayoutEffect : React27.useEffect, currentValues = /* @__PURE__ */ new WeakMap();
function useMergeRefs(refs, defaultValue) {
  var callbackRef = useCallbackRef2(defaultValue || null, function(newValue) {
    return refs.forEach(function(ref) {
      return assignRef(ref, newValue);
    });
  });
  return useIsomorphicLayoutEffect(function() {
    var oldValue = currentValues.get(callbackRef);
    if (oldValue) {
      var prevRefs_1 = new Set(oldValue), nextRefs_1 = new Set(refs), current_1 = callbackRef.current;
      prevRefs_1.forEach(function(ref) {
        nextRefs_1.has(ref) || assignRef(ref, null);
      }), nextRefs_1.forEach(function(ref) {
        prevRefs_1.has(ref) || assignRef(ref, current_1);
      });
    }
    currentValues.set(callbackRef, refs);
  }, [refs]), callbackRef;
}

// node_modules/use-sidecar/dist/es2015/medium.js
function ItoI(a) {
  return a;
}
function innerCreateMedium(defaults, middleware) {
  middleware === void 0 && (middleware = ItoI);
  var buffer = [], assigned = !1, medium = {
    read: function() {
      if (assigned)
        throw new Error("Sidecar: could not `read` from an `assigned` medium. `read` could be used only with `useMedium`.");
      return buffer.length ? buffer[buffer.length - 1] : defaults;
    },
    useMedium: function(data) {
      var item = middleware(data, assigned);
      return buffer.push(item), function() {
        buffer = buffer.filter(function(x) {
          return x !== item;
        });
      };
    },
    assignSyncMedium: function(cb) {
      for (assigned = !0; buffer.length; ) {
        var cbs = buffer;
        buffer = [], cbs.forEach(cb);
      }
      buffer = {
        push: function(x) {
          return cb(x);
        },
        filter: function() {
          return buffer;
        }
      };
    },
    assignMedium: function(cb) {
      assigned = !0;
      var pendingQueue = [];
      if (buffer.length) {
        var cbs = buffer;
        buffer = [], cbs.forEach(cb), pendingQueue = buffer;
      }
      var executeQueue = function() {
        var cbs2 = pendingQueue;
        pendingQueue = [], cbs2.forEach(cb);
      }, cycle = function() {
        return Promise.resolve().then(executeQueue);
      };
      cycle(), buffer = {
        push: function(x) {
          pendingQueue.push(x), cycle();
        },
        filter: function(filter) {
          return pendingQueue = pendingQueue.filter(filter), buffer;
        }
      };
    }
  };
  return medium;
}
function createSidecarMedium(options2) {
  options2 === void 0 && (options2 = {});
  var medium = innerCreateMedium(null);
  return medium.options = __assign({ async: !0, ssr: !1 }, options2), medium;
}

// node_modules/use-sidecar/dist/es2015/exports.js
var React28 = __toESM(require("react")), SideCar = function(_a) {
  var sideCar = _a.sideCar, rest = __rest(_a, ["sideCar"]);
  if (!sideCar)
    throw new Error("Sidecar: please provide `sideCar` property to import the right car");
  var Target = sideCar.read();
  if (!Target)
    throw new Error("Sidecar medium not found");
  return React28.createElement(Target, __assign({}, rest));
};
SideCar.isSideCarExport = !0;
function exportSidecar(medium, exported) {
  return medium.useMedium(exported), SideCar;
}

// node_modules/react-remove-scroll/dist/es2015/medium.js
var effectCar = createSidecarMedium();

// node_modules/react-remove-scroll/dist/es2015/UI.js
var nothing = function() {
}, RemoveScroll = React29.forwardRef(function(props, parentRef) {
  var ref = React29.useRef(null), _a = React29.useState({
    onScrollCapture: nothing,
    onWheelCapture: nothing,
    onTouchMoveCapture: nothing
  }), callbacks = _a[0], setCallbacks = _a[1], forwardProps = props.forwardProps, children = props.children, className = props.className, removeScrollBar = props.removeScrollBar, enabled = props.enabled, shards = props.shards, sideCar = props.sideCar, noRelative = props.noRelative, noIsolation = props.noIsolation, inert = props.inert, allowPinchZoom = props.allowPinchZoom, _b = props.as, Container = _b === void 0 ? "div" : _b, gapMode = props.gapMode, rest = __rest(props, ["forwardProps", "children", "className", "removeScrollBar", "enabled", "shards", "sideCar", "noRelative", "noIsolation", "inert", "allowPinchZoom", "as", "gapMode"]), SideCar2 = sideCar, containerRef = useMergeRefs([ref, parentRef]), containerProps = __assign(__assign({}, rest), callbacks);
  return React29.createElement(
    React29.Fragment,
    null,
    enabled && React29.createElement(SideCar2, { sideCar: effectCar, removeScrollBar, shards, noRelative, noIsolation, inert, setCallbacks, allowPinchZoom: !!allowPinchZoom, lockRef: ref, gapMode }),
    forwardProps ? React29.cloneElement(React29.Children.only(children), __assign(__assign({}, containerProps), { ref: containerRef })) : React29.createElement(Container, __assign({}, containerProps, { className, ref: containerRef }), children)
  );
});
RemoveScroll.defaultProps = {
  enabled: !0,
  removeScrollBar: !0,
  inert: !1
};
RemoveScroll.classNames = {
  fullWidth: fullWidthClassName,
  zeroRight: zeroRightClassName
};

// node_modules/react-remove-scroll/dist/es2015/SideEffect.js
var React32 = __toESM(require("react"));

// node_modules/react-remove-scroll-bar/dist/es2015/component.js
var React31 = __toESM(require("react"));

// node_modules/react-style-singleton/dist/es2015/hook.js
var React30 = __toESM(require("react"));

// node_modules/get-nonce/dist/es2015/index.js
var currentNonce;
var getNonce = function() {
  if (currentNonce)
    return currentNonce;
  if (typeof __webpack_nonce__ < "u")
    return __webpack_nonce__;
};

// node_modules/react-style-singleton/dist/es2015/singleton.js
function makeStyleTag() {
  if (!document)
    return null;
  var tag = document.createElement("style");
  tag.type = "text/css";
  var nonce = getNonce();
  return nonce && tag.setAttribute("nonce", nonce), tag;
}
function injectStyles(tag, css) {
  tag.styleSheet ? tag.styleSheet.cssText = css : tag.appendChild(document.createTextNode(css));
}
function insertStyleTag(tag) {
  var head = document.head || document.getElementsByTagName("head")[0];
  head.appendChild(tag);
}
var stylesheetSingleton = function() {
  var counter = 0, stylesheet = null;
  return {
    add: function(style) {
      counter == 0 && (stylesheet = makeStyleTag()) && (injectStyles(stylesheet, style), insertStyleTag(stylesheet)), counter++;
    },
    remove: function() {
      counter--, !counter && stylesheet && (stylesheet.parentNode && stylesheet.parentNode.removeChild(stylesheet), stylesheet = null);
    }
  };
};

// node_modules/react-style-singleton/dist/es2015/hook.js
var styleHookSingleton = function() {
  var sheet = stylesheetSingleton();
  return function(styles, isDynamic) {
    React30.useEffect(function() {
      return sheet.add(styles), function() {
        sheet.remove();
      };
    }, [styles && isDynamic]);
  };
};

// node_modules/react-style-singleton/dist/es2015/component.js
var styleSingleton = function() {
  var useStyle = styleHookSingleton(), Sheet = function(_a) {
    var styles = _a.styles, dynamic = _a.dynamic;
    return useStyle(styles, dynamic), null;
  };
  return Sheet;
};

// node_modules/react-remove-scroll-bar/dist/es2015/utils.js
var zeroGap = {
  left: 0,
  top: 0,
  right: 0,
  gap: 0
}, parse = function(x) {
  return parseInt(x || "", 10) || 0;
}, getOffset = function(gapMode) {
  var cs = window.getComputedStyle(document.body), left = cs[gapMode === "padding" ? "paddingLeft" : "marginLeft"], top = cs[gapMode === "padding" ? "paddingTop" : "marginTop"], right = cs[gapMode === "padding" ? "paddingRight" : "marginRight"];
  return [parse(left), parse(top), parse(right)];
}, getGapWidth = function(gapMode) {
  if (gapMode === void 0 && (gapMode = "margin"), typeof window > "u")
    return zeroGap;
  var offsets = getOffset(gapMode), documentWidth = document.documentElement.clientWidth, windowWidth = window.innerWidth;
  return {
    left: offsets[0],
    top: offsets[1],
    right: offsets[2],
    gap: Math.max(0, windowWidth - documentWidth + offsets[2] - offsets[0])
  };
};

// node_modules/react-remove-scroll-bar/dist/es2015/component.js
var Style = styleSingleton(), lockAttribute = "data-scroll-locked", getStyles = function(_a, allowRelative, gapMode, important) {
  var left = _a.left, top = _a.top, right = _a.right, gap = _a.gap;
  return gapMode === void 0 && (gapMode = "margin"), "\n  .".concat(noScrollbarsClassName, " {\n   overflow: hidden ").concat(important, ";\n   padding-right: ").concat(gap, "px ").concat(important, ";\n  }\n  body[").concat(lockAttribute, "] {\n    overflow: hidden ").concat(important, ";\n    overscroll-behavior: contain;\n    ").concat([
    allowRelative && "position: relative ".concat(important, ";"),
    gapMode === "margin" && "\n    padding-left: ".concat(left, "px;\n    padding-top: ").concat(top, "px;\n    padding-right: ").concat(right, "px;\n    margin-left:0;\n    margin-top:0;\n    margin-right: ").concat(gap, "px ").concat(important, ";\n    "),
    gapMode === "padding" && "padding-right: ".concat(gap, "px ").concat(important, ";")
  ].filter(Boolean).join(""), "\n  }\n  \n  .").concat(zeroRightClassName, " {\n    right: ").concat(gap, "px ").concat(important, ";\n  }\n  \n  .").concat(fullWidthClassName, " {\n    margin-right: ").concat(gap, "px ").concat(important, ";\n  }\n  \n  .").concat(zeroRightClassName, " .").concat(zeroRightClassName, " {\n    right: 0 ").concat(important, ";\n  }\n  \n  .").concat(fullWidthClassName, " .").concat(fullWidthClassName, " {\n    margin-right: 0 ").concat(important, ";\n  }\n  \n  body[").concat(lockAttribute, "] {\n    ").concat(removedBarSizeVariable, ": ").concat(gap, "px;\n  }\n");
}, getCurrentUseCounter = function() {
  var counter = parseInt(document.body.getAttribute(lockAttribute) || "0", 10);
  return isFinite(counter) ? counter : 0;
}, useLockAttribute = function() {
  React31.useEffect(function() {
    return document.body.setAttribute(lockAttribute, (getCurrentUseCounter() + 1).toString()), function() {
      var newCounter = getCurrentUseCounter() - 1;
      newCounter <= 0 ? document.body.removeAttribute(lockAttribute) : document.body.setAttribute(lockAttribute, newCounter.toString());
    };
  }, []);
}, RemoveScrollBar = function(_a) {
  var noRelative = _a.noRelative, noImportant = _a.noImportant, _b = _a.gapMode, gapMode = _b === void 0 ? "margin" : _b;
  useLockAttribute();
  var gap = React31.useMemo(function() {
    return getGapWidth(gapMode);
  }, [gapMode]);
  return React31.createElement(Style, { styles: getStyles(gap, !noRelative, gapMode, noImportant ? "" : "!important") });
};

// node_modules/react-remove-scroll/dist/es2015/aggresiveCapture.js
var passiveSupported = !1;
if (typeof window < "u")
  try {
    options = Object.defineProperty({}, "passive", {
      get: function() {
        return passiveSupported = !0, !0;
      }
    }), window.addEventListener("test", options, options), window.removeEventListener("test", options, options);
  } catch {
    passiveSupported = !1;
  }
var options, nonPassive = passiveSupported ? { passive: !1 } : !1;

// node_modules/react-remove-scroll/dist/es2015/handleScroll.js
var alwaysContainsScroll = function(node) {
  return node.tagName === "TEXTAREA";
}, elementCanBeScrolled = function(node, overflow) {
  if (!(node instanceof Element))
    return !1;
  var styles = window.getComputedStyle(node);
  return (
    // not-not-scrollable
    styles[overflow] !== "hidden" && // contains scroll inside self
    !(styles.overflowY === styles.overflowX && !alwaysContainsScroll(node) && styles[overflow] === "visible")
  );
}, elementCouldBeVScrolled = function(node) {
  return elementCanBeScrolled(node, "overflowY");
}, elementCouldBeHScrolled = function(node) {
  return elementCanBeScrolled(node, "overflowX");
}, locationCouldBeScrolled = function(axis, node) {
  var ownerDocument = node.ownerDocument, current = node;
  do {
    typeof ShadowRoot < "u" && current instanceof ShadowRoot && (current = current.host);
    var isScrollable = elementCouldBeScrolled(axis, current);
    if (isScrollable) {
      var _a = getScrollVariables(axis, current), scrollHeight = _a[1], clientHeight = _a[2];
      if (scrollHeight > clientHeight)
        return !0;
    }
    current = current.parentNode;
  } while (current && current !== ownerDocument.body);
  return !1;
}, getVScrollVariables = function(_a) {
  var scrollTop = _a.scrollTop, scrollHeight = _a.scrollHeight, clientHeight = _a.clientHeight;
  return [
    scrollTop,
    scrollHeight,
    clientHeight
  ];
}, getHScrollVariables = function(_a) {
  var scrollLeft = _a.scrollLeft, scrollWidth = _a.scrollWidth, clientWidth = _a.clientWidth;
  return [
    scrollLeft,
    scrollWidth,
    clientWidth
  ];
}, elementCouldBeScrolled = function(axis, node) {
  return axis === "v" ? elementCouldBeVScrolled(node) : elementCouldBeHScrolled(node);
}, getScrollVariables = function(axis, node) {
  return axis === "v" ? getVScrollVariables(node) : getHScrollVariables(node);
}, getDirectionFactor = function(axis, direction) {
  return axis === "h" && direction === "rtl" ? -1 : 1;
}, handleScroll = function(axis, endTarget, event, sourceDelta, noOverscroll) {
  var directionFactor = getDirectionFactor(axis, window.getComputedStyle(endTarget).direction), delta = directionFactor * sourceDelta, target = event.target, targetInLock = endTarget.contains(target), shouldCancelScroll = !1, isDeltaPositive = delta > 0, availableScroll = 0, availableScrollTop = 0;
  do {
    if (!target)
      break;
    var _a = getScrollVariables(axis, target), position = _a[0], scroll_1 = _a[1], capacity = _a[2], elementScroll = scroll_1 - capacity - directionFactor * position;
    (position || elementScroll) && elementCouldBeScrolled(axis, target) && (availableScroll += elementScroll, availableScrollTop += position);
    var parent_1 = target.parentNode;
    target = parent_1 && parent_1.nodeType === Node.DOCUMENT_FRAGMENT_NODE ? parent_1.host : parent_1;
  } while (
    // portaled content
    !targetInLock && target !== document.body || // self content
    targetInLock && (endTarget.contains(target) || endTarget === target)
  );
  return (isDeltaPositive && (noOverscroll && Math.abs(availableScroll) < 1 || !noOverscroll && delta > availableScroll) || !isDeltaPositive && (noOverscroll && Math.abs(availableScrollTop) < 1 || !noOverscroll && -delta > availableScrollTop)) && (shouldCancelScroll = !0), shouldCancelScroll;
};

// node_modules/react-remove-scroll/dist/es2015/SideEffect.js
var getTouchXY = function(event) {
  return "changedTouches" in event ? [event.changedTouches[0].clientX, event.changedTouches[0].clientY] : [0, 0];
}, getDeltaXY = function(event) {
  return [event.deltaX, event.deltaY];
}, extractRef = function(ref) {
  return ref && "current" in ref ? ref.current : ref;
}, deltaCompare = function(x, y) {
  return x[0] === y[0] && x[1] === y[1];
}, generateStyle = function(id) {
  return "\n  .block-interactivity-".concat(id, " {pointer-events: none;}\n  .allow-interactivity-").concat(id, " {pointer-events: all;}\n");
}, idCounter = 0, lockStack = [];
function RemoveScrollSideCar(props) {
  var shouldPreventQueue = React32.useRef([]), touchStartRef = React32.useRef([0, 0]), activeAxis = React32.useRef(), id = React32.useState(idCounter++)[0], Style2 = React32.useState(styleSingleton)[0], lastProps = React32.useRef(props);
  React32.useEffect(function() {
    lastProps.current = props;
  }, [props]), React32.useEffect(function() {
    if (props.inert) {
      document.body.classList.add("block-interactivity-".concat(id));
      var allow_1 = __spreadArray([props.lockRef.current], (props.shards || []).map(extractRef), !0).filter(Boolean);
      return allow_1.forEach(function(el) {
        return el.classList.add("allow-interactivity-".concat(id));
      }), function() {
        document.body.classList.remove("block-interactivity-".concat(id)), allow_1.forEach(function(el) {
          return el.classList.remove("allow-interactivity-".concat(id));
        });
      };
    }
  }, [props.inert, props.lockRef.current, props.shards]);
  var shouldCancelEvent = React32.useCallback(function(event, parent) {
    if ("touches" in event && event.touches.length === 2 || event.type === "wheel" && event.ctrlKey)
      return !lastProps.current.allowPinchZoom;
    var touch = getTouchXY(event), touchStart = touchStartRef.current, deltaX = "deltaX" in event ? event.deltaX : touchStart[0] - touch[0], deltaY = "deltaY" in event ? event.deltaY : touchStart[1] - touch[1], currentAxis, target = event.target, moveDirection = Math.abs(deltaX) > Math.abs(deltaY) ? "h" : "v";
    if ("touches" in event && moveDirection === "h" && target.type === "range")
      return !1;
    var selection = window.getSelection(), anchorNode = selection && selection.anchorNode, isTouchingSelection = anchorNode ? anchorNode === target || anchorNode.contains(target) : !1;
    if (isTouchingSelection)
      return !1;
    var canBeScrolledInMainDirection = locationCouldBeScrolled(moveDirection, target);
    if (!canBeScrolledInMainDirection)
      return !0;
    if (canBeScrolledInMainDirection ? currentAxis = moveDirection : (currentAxis = moveDirection === "v" ? "h" : "v", canBeScrolledInMainDirection = locationCouldBeScrolled(moveDirection, target)), !canBeScrolledInMainDirection)
      return !1;
    if (!activeAxis.current && "changedTouches" in event && (deltaX || deltaY) && (activeAxis.current = currentAxis), !currentAxis)
      return !0;
    var cancelingAxis = activeAxis.current || currentAxis;
    return handleScroll(cancelingAxis, parent, event, cancelingAxis === "h" ? deltaX : deltaY, !0);
  }, []), shouldPrevent = React32.useCallback(function(_event) {
    var event = _event;
    if (!(!lockStack.length || lockStack[lockStack.length - 1] !== Style2)) {
      var delta = "deltaY" in event ? getDeltaXY(event) : getTouchXY(event), sourceEvent = shouldPreventQueue.current.filter(function(e) {
        return e.name === event.type && (e.target === event.target || event.target === e.shadowParent) && deltaCompare(e.delta, delta);
      })[0];
      if (sourceEvent && sourceEvent.should) {
        event.cancelable && event.preventDefault();
        return;
      }
      if (!sourceEvent) {
        var shardNodes = (lastProps.current.shards || []).map(extractRef).filter(Boolean).filter(function(node) {
          return node.contains(event.target);
        }), shouldStop = shardNodes.length > 0 ? shouldCancelEvent(event, shardNodes[0]) : !lastProps.current.noIsolation;
        shouldStop && event.cancelable && event.preventDefault();
      }
    }
  }, []), shouldCancel = React32.useCallback(function(name, delta, target, should) {
    var event = { name, delta, target, should, shadowParent: getOutermostShadowParent(target) };
    shouldPreventQueue.current.push(event), setTimeout(function() {
      shouldPreventQueue.current = shouldPreventQueue.current.filter(function(e) {
        return e !== event;
      });
    }, 1);
  }, []), scrollTouchStart = React32.useCallback(function(event) {
    touchStartRef.current = getTouchXY(event), activeAxis.current = void 0;
  }, []), scrollWheel = React32.useCallback(function(event) {
    shouldCancel(event.type, getDeltaXY(event), event.target, shouldCancelEvent(event, props.lockRef.current));
  }, []), scrollTouchMove = React32.useCallback(function(event) {
    shouldCancel(event.type, getTouchXY(event), event.target, shouldCancelEvent(event, props.lockRef.current));
  }, []);
  React32.useEffect(function() {
    return lockStack.push(Style2), props.setCallbacks({
      onScrollCapture: scrollWheel,
      onWheelCapture: scrollWheel,
      onTouchMoveCapture: scrollTouchMove
    }), document.addEventListener("wheel", shouldPrevent, nonPassive), document.addEventListener("touchmove", shouldPrevent, nonPassive), document.addEventListener("touchstart", scrollTouchStart, nonPassive), function() {
      lockStack = lockStack.filter(function(inst) {
        return inst !== Style2;
      }), document.removeEventListener("wheel", shouldPrevent, nonPassive), document.removeEventListener("touchmove", shouldPrevent, nonPassive), document.removeEventListener("touchstart", scrollTouchStart, nonPassive);
    };
  }, []);
  var removeScrollBar = props.removeScrollBar, inert = props.inert;
  return React32.createElement(
    React32.Fragment,
    null,
    inert ? React32.createElement(Style2, { styles: generateStyle(id) }) : null,
    removeScrollBar ? React32.createElement(RemoveScrollBar, { noRelative: props.noRelative, gapMode: props.gapMode }) : null
  );
}
function getOutermostShadowParent(node) {
  for (var shadowParent = null; node !== null; )
    node instanceof ShadowRoot && (shadowParent = node.host, node = node.host), node = node.parentNode;
  return shadowParent;
}

// node_modules/react-remove-scroll/dist/es2015/sidecar.js
var sidecar_default = exportSidecar(effectCar, RemoveScrollSideCar);

// node_modules/react-remove-scroll/dist/es2015/Combination.js
var ReactRemoveScroll = React33.forwardRef(function(props, ref) {
  return React33.createElement(RemoveScroll, __assign({}, props, { ref, sideCar: sidecar_default }));
});
ReactRemoveScroll.classNames = RemoveScroll.classNames;
var Combination_default = ReactRemoveScroll;

// node_modules/@radix-ui/react-menu/dist/index.mjs
var import_jsx_runtime12 = require("react/jsx-runtime"), __defProp23 = Object.defineProperty, __name22 = (target, value) => __defProp23(target, "name", { value, configurable: !0 }), SELECTION_KEYS = ["Enter", " "], FIRST_KEYS = ["ArrowDown", "PageUp", "Home"], LAST_KEYS = ["ArrowUp", "PageDown", "End"], FIRST_LAST_KEYS = [...FIRST_KEYS, ...LAST_KEYS], SUB_OPEN_KEYS = {
  ltr: [...SELECTION_KEYS, "ArrowRight"],
  rtl: [...SELECTION_KEYS, "ArrowLeft"]
}, SUB_CLOSE_KEYS = {
  ltr: ["ArrowLeft"],
  rtl: ["ArrowRight"]
}, MENU_NAME = "Menu", [Collection2, useCollection2, createCollectionScope2] = createCollection(MENU_NAME), [createMenuContext, createMenuScope] = createContextScope(MENU_NAME, [
  createCollectionScope2,
  createPopperScope,
  createRovingFocusGroupScope
]), usePopperScope = createPopperScope(), useRovingFocusGroupScope = createRovingFocusGroupScope(), [MenuProvider, useMenuContext] = createMenuContext(MENU_NAME), [MenuRootProvider, useMenuRootContext] = createMenuContext(MENU_NAME), Menu = /* @__PURE__ */ __name22((props) => {
  let { __scopeMenu, open = !1, children, dir, onOpenChange, modal = !0 } = props, popperScope = usePopperScope(__scopeMenu), [content, setContent] = React34.useState(null), isUsingKeyboardRef = React34.useRef(!1), handleOpenChange = useCallbackRef(onOpenChange), direction = useDirection(dir);
  return React34.useEffect(() => {
    let handleKeyDown = /* @__PURE__ */ __name22(() => {
      isUsingKeyboardRef.current = !0, document.addEventListener("pointerdown", handlePointer, { capture: !0, once: !0 }), document.addEventListener("pointermove", handlePointer, { capture: !0, once: !0 });
    }, "handleKeyDown"), handlePointer = /* @__PURE__ */ __name22(() => isUsingKeyboardRef.current = !1, "handlePointer");
    return document.addEventListener("keydown", handleKeyDown, { capture: !0 }), () => {
      document.removeEventListener("keydown", handleKeyDown, { capture: !0 }), document.removeEventListener("pointerdown", handlePointer, { capture: !0 }), document.removeEventListener("pointermove", handlePointer, { capture: !0 });
    };
  }, []), React34.useEffect(() => {
    if (!open)
      return;
    let handleBlur = /* @__PURE__ */ __name22(() => handleOpenChange(!1), "handleBlur");
    return window.addEventListener("blur", handleBlur), () => window.removeEventListener("blur", handleBlur);
  }, [open, handleOpenChange]), /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(Root2, { ...popperScope, children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
    MenuProvider,
    {
      scope: __scopeMenu,
      open,
      onOpenChange: handleOpenChange,
      content,
      onContentChange: setContent,
      children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
        MenuRootProvider,
        {
          scope: __scopeMenu,
          onClose: React34.useCallback(() => handleOpenChange(!1), [handleOpenChange]),
          isUsingKeyboardRef,
          dir: direction,
          modal,
          children
        }
      )
    }
  ) });
}, "Menu"), MenuAnchor = /* @__PURE__ */ React34.forwardRef(
  /* @__PURE__ */ __name22(function(props, forwardedRef) {
    let { __scopeMenu, ...anchorProps } = props, popperScope = usePopperScope(__scopeMenu);
    return /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(Anchor, { ...popperScope, ...anchorProps, ref: forwardedRef });
  }, "MenuAnchor")
), PORTAL_NAME = "MenuPortal", [PortalProvider, usePortalContext] = createMenuContext(PORTAL_NAME, {
  forceMount: void 0
}), MenuPortal = /* @__PURE__ */ __name22((props) => {
  let { __scopeMenu, forceMount, children, container } = props, context = useMenuContext(PORTAL_NAME, __scopeMenu);
  return /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(PortalProvider, { scope: __scopeMenu, forceMount, children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(Presence, { present: forceMount || context.open, children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(Portal, { asChild: !0, container, children }) }) });
}, "MenuPortal"), CONTENT_NAME2 = "MenuContent", [MenuContentProvider, useMenuContentContext] = createMenuContext(CONTENT_NAME2), MenuContent = /* @__PURE__ */ React34.forwardRef(
  /* @__PURE__ */ __name22(function(props, forwardedRef) {
    let portalContext = usePortalContext(CONTENT_NAME2, props.__scopeMenu), { forceMount = portalContext.forceMount, ...contentProps } = props, context = useMenuContext(CONTENT_NAME2, props.__scopeMenu), rootContext = useMenuRootContext(CONTENT_NAME2, props.__scopeMenu);
    return /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(Collection2.Provider, { scope: props.__scopeMenu, children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(Presence, { present: forceMount || context.open, children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(Collection2.Slot, { scope: props.__scopeMenu, children: rootContext.modal ? /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(MenuRootContentModal, { ...contentProps, ref: forwardedRef }) : /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(MenuRootContentNonModal, { ...contentProps, ref: forwardedRef }) }) }) });
  }, "MenuContent")
), MenuRootContentModal = /* @__PURE__ */ React34.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name22(function(props, forwardedRef) {
    let context = useMenuContext(CONTENT_NAME2, props.__scopeMenu), ref = React34.useRef(null), composedRefs = useComposedRefs(forwardedRef, ref);
    return React34.useEffect(() => {
      let content = ref.current;
      if (content) return hideOthers(content);
    }, []), /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
      MenuContentImpl,
      {
        ...props,
        ref: composedRefs,
        trapFocus: context.open,
        disableOutsidePointerEvents: context.open,
        disableOutsideScroll: !0,
        onFocusOutside: composeEventHandlers(
          props.onFocusOutside,
          (event) => event.preventDefault(),
          { checkForDefaultPrevented: !1 }
        ),
        onDismiss: () => context.onOpenChange(!1)
      }
    );
  }, "MenuRootContentModal")
), MenuRootContentNonModal = /* @__PURE__ */ React34.forwardRef(/* @__PURE__ */ __name22(function(props, forwardedRef) {
  let context = useMenuContext(CONTENT_NAME2, props.__scopeMenu);
  return /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
    MenuContentImpl,
    {
      ...props,
      ref: forwardedRef,
      trapFocus: !1,
      disableOutsidePointerEvents: !1,
      disableOutsideScroll: !1,
      onDismiss: () => context.onOpenChange(!1)
    }
  );
}, "MenuRootContentNonModal")), Slot = createSlot("MenuContent.ScrollLock"), MenuContentImpl = /* @__PURE__ */ React34.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name22(function(props, forwardedRef) {
    let {
      __scopeMenu,
      loop = !1,
      trapFocus,
      onOpenAutoFocus,
      onCloseAutoFocus,
      disableOutsidePointerEvents,
      onEntryFocus,
      onEscapeKeyDown,
      onPointerDownOutside,
      onFocusOutside,
      onInteractOutside,
      onDismiss,
      disableOutsideScroll,
      ...contentProps
    } = props, context = useMenuContext(CONTENT_NAME2, __scopeMenu), rootContext = useMenuRootContext(CONTENT_NAME2, __scopeMenu), popperScope = usePopperScope(__scopeMenu), rovingFocusGroupScope = useRovingFocusGroupScope(__scopeMenu), getItems = useCollection2(__scopeMenu), [currentItemId, setCurrentItemId] = React34.useState(null), contentRef = React34.useRef(null), composedRefs = useComposedRefs(forwardedRef, contentRef, context.onContentChange), timerRef = React34.useRef(0), searchRef = React34.useRef(""), pointerGraceTimerRef = React34.useRef(0), pointerGraceIntentRef = React34.useRef(null), pointerDirRef = React34.useRef("right"), lastPointerXRef = React34.useRef(0), ScrollLockWrapper = disableOutsideScroll ? Combination_default : React34.Fragment, scrollLockWrapperProps = disableOutsideScroll ? { as: Slot, allowPinchZoom: !0 } : void 0, handleTypeaheadSearch = /* @__PURE__ */ __name22((key) => {
      let search = searchRef.current + key, items = getItems().filter((item) => !item.disabled), currentItem = document.activeElement, currentMatch = items.find((item) => item.ref.current === currentItem)?.textValue, values = items.map((item) => item.textValue), nextMatch = getNextMatch(values, search, currentMatch), newItem = items.find((item) => item.textValue === nextMatch)?.ref.current;
      (/* @__PURE__ */ __name22((function updateSearch(value) {
        searchRef.current = value, window.clearTimeout(timerRef.current), value !== "" && (timerRef.current = window.setTimeout(() => updateSearch(""), 1e3));
      }), "updateSearch"))(search), newItem && setTimeout(() => newItem.focus());
    }, "handleTypeaheadSearch");
    React34.useEffect(() => () => window.clearTimeout(timerRef.current), []), useFocusGuards();
    let isPointerMovingToSubmenu = React34.useCallback((event) => pointerDirRef.current === pointerGraceIntentRef.current?.side && isPointerInGraceArea(event, pointerGraceIntentRef.current?.area), []);
    return /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
      MenuContentProvider,
      {
        scope: __scopeMenu,
        searchRef,
        onItemEnter: React34.useCallback(
          (event) => {
            isPointerMovingToSubmenu(event) && event.preventDefault();
          },
          [isPointerMovingToSubmenu]
        ),
        onItemLeave: React34.useCallback(
          (event) => {
            isPointerMovingToSubmenu(event) || (contentRef.current?.focus(), setCurrentItemId(null));
          },
          [isPointerMovingToSubmenu]
        ),
        onTriggerLeave: React34.useCallback(
          (event) => {
            isPointerMovingToSubmenu(event) && event.preventDefault();
          },
          [isPointerMovingToSubmenu]
        ),
        pointerGraceTimerRef,
        onPointerGraceIntentChange: React34.useCallback((intent) => {
          pointerGraceIntentRef.current = intent;
        }, []),
        children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(ScrollLockWrapper, { ...scrollLockWrapperProps, children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
          FocusScope,
          {
            asChild: !0,
            trapped: trapFocus,
            onMountAutoFocus: composeEventHandlers(onOpenAutoFocus, (event) => {
              event.preventDefault(), contentRef.current?.focus({ preventScroll: !0 });
            }),
            onUnmountAutoFocus: onCloseAutoFocus,
            children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
              DismissableLayer,
              {
                asChild: !0,
                disableOutsidePointerEvents,
                onEscapeKeyDown,
                onPointerDownOutside,
                onFocusOutside,
                onInteractOutside,
                onDismiss,
                children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
                  Root4,
                  {
                    asChild: !0,
                    ...rovingFocusGroupScope,
                    dir: rootContext.dir,
                    orientation: "vertical",
                    loop,
                    currentTabStopId: currentItemId,
                    onCurrentTabStopIdChange: setCurrentItemId,
                    onEntryFocus: composeEventHandlers(onEntryFocus, (event) => {
                      rootContext.isUsingKeyboardRef.current || event.preventDefault();
                    }),
                    preventScrollOnEntryFocus: !0,
                    children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
                      Content,
                      {
                        role: "menu",
                        "aria-orientation": "vertical",
                        "data-state": getOpenState(context.open),
                        "data-radix-menu-content": "",
                        dir: rootContext.dir,
                        ...popperScope,
                        ...contentProps,
                        ref: composedRefs,
                        style: { outline: "none", ...contentProps.style },
                        onKeyDown: composeEventHandlers(contentProps.onKeyDown, (event) => {
                          let isKeyDownInside = event.target.closest("[data-radix-menu-content]") === event.currentTarget, isModifierKey = event.ctrlKey || event.altKey || event.metaKey, isCharacterKey = event.key.length === 1;
                          isKeyDownInside && (event.key === "Tab" && event.preventDefault(), !isModifierKey && isCharacterKey && handleTypeaheadSearch(event.key));
                          let content = contentRef.current;
                          if (event.target !== content || !FIRST_LAST_KEYS.includes(event.key)) return;
                          event.preventDefault();
                          let candidateNodes = getItems().filter((item) => !item.disabled).map((item) => item.ref.current);
                          LAST_KEYS.includes(event.key) && candidateNodes.reverse(), focusFirst3(candidateNodes);
                        }),
                        onBlur: composeEventHandlers(props.onBlur, (event) => {
                          event.currentTarget.contains(event.target) || (window.clearTimeout(timerRef.current), searchRef.current = "");
                        }),
                        onPointerMove: composeEventHandlers(
                          props.onPointerMove,
                          whenMouse((event) => {
                            let target = event.target, pointerXHasChanged = lastPointerXRef.current !== event.clientX;
                            if (event.currentTarget.contains(target) && pointerXHasChanged) {
                              let newDir = event.clientX > lastPointerXRef.current ? "right" : "left";
                              pointerDirRef.current = newDir, lastPointerXRef.current = event.clientX;
                            }
                          })
                        )
                      }
                    )
                  }
                )
              }
            )
          }
        ) })
      }
    );
  }, "MenuContentImpl")
), MenuGroup = /* @__PURE__ */ React34.forwardRef(
  /* @__PURE__ */ __name22(function(props, forwardedRef) {
    let { __scopeMenu, ...groupProps } = props;
    return /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(Primitive.div, { role: "group", ...groupProps, ref: forwardedRef });
  }, "MenuGroup")
), MenuLabel = /* @__PURE__ */ React34.forwardRef(
  /* @__PURE__ */ __name22(function(props, forwardedRef) {
    let { __scopeMenu, ...labelProps } = props;
    return /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(Primitive.div, { ...labelProps, ref: forwardedRef });
  }, "MenuLabel")
), ITEM_NAME2 = "MenuItem", ITEM_SELECT = "menu.itemSelect", MenuItem = /* @__PURE__ */ React34.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name22(function(props, forwardedRef) {
    let { disabled = !1, onSelect, ...itemProps } = props, ref = React34.useRef(null), rootContext = useMenuRootContext(ITEM_NAME2, props.__scopeMenu), contentContext = useMenuContentContext(ITEM_NAME2, props.__scopeMenu), composedRefs = useComposedRefs(forwardedRef, ref), isPointerDownRef = React34.useRef(!1), handleSelect = /* @__PURE__ */ __name22(() => {
      let menuItem = ref.current;
      if (!disabled && menuItem) {
        let itemSelectEvent = new CustomEvent(ITEM_SELECT, { bubbles: !0, cancelable: !0 });
        menuItem.addEventListener(ITEM_SELECT, (event) => onSelect?.(event), { once: !0 }), dispatchDiscreteCustomEvent(menuItem, itemSelectEvent), itemSelectEvent.defaultPrevented ? isPointerDownRef.current = !1 : rootContext.onClose();
      }
    }, "handleSelect");
    return /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
      MenuItemImpl,
      {
        ...itemProps,
        ref: composedRefs,
        disabled,
        onClick: composeEventHandlers(props.onClick, handleSelect),
        onPointerDown: (event) => {
          props.onPointerDown?.(event), isPointerDownRef.current = !0;
        },
        onPointerUp: composeEventHandlers(props.onPointerUp, (event) => {
          isPointerDownRef.current || event.currentTarget?.click();
        }),
        onKeyDown: composeEventHandlers(props.onKeyDown, (event) => {
          disabled || event.target !== event.currentTarget || contentContext.searchRef.current !== "" && event.key === " " || SELECTION_KEYS.includes(event.key) && (event.currentTarget.click(), event.preventDefault());
        })
      }
    );
  }, "MenuItem")
), MenuItemImpl = /* @__PURE__ */ React34.forwardRef(
  /* @__PURE__ */ __name22(function(props, forwardedRef) {
    let { __scopeMenu, disabled = !1, textValue, ...itemProps } = props, contentContext = useMenuContentContext(ITEM_NAME2, __scopeMenu), rovingFocusGroupScope = useRovingFocusGroupScope(__scopeMenu), ref = React34.useRef(null), composedRefs = useComposedRefs(forwardedRef, ref), [isFocused, setIsFocused] = React34.useState(!1), [textContent, setTextContent] = React34.useState("");
    return React34.useEffect(() => {
      let menuItem = ref.current;
      menuItem && setTextContent((menuItem.textContent ?? "").trim());
    }, [itemProps.children]), /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
      Collection2.ItemSlot,
      {
        scope: __scopeMenu,
        disabled,
        textValue: textValue ?? textContent,
        children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(Item, { asChild: !0, ...rovingFocusGroupScope, focusable: !disabled, children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
          Primitive.div,
          {
            role: "menuitem",
            "data-highlighted": isFocused ? "" : void 0,
            "aria-disabled": disabled || void 0,
            "data-disabled": disabled ? "" : void 0,
            ...itemProps,
            ref: composedRefs,
            onPointerMove: composeEventHandlers(
              props.onPointerMove,
              whenMouse((event) => {
                disabled ? contentContext.onItemLeave(event) : (contentContext.onItemEnter(event), event.defaultPrevented || event.currentTarget.focus({ preventScroll: !0 }));
              })
            ),
            onPointerLeave: composeEventHandlers(
              props.onPointerLeave,
              whenMouse((event) => contentContext.onItemLeave(event))
            ),
            onFocus: composeEventHandlers(props.onFocus, () => setIsFocused(!0)),
            onBlur: composeEventHandlers(props.onBlur, () => setIsFocused(!1))
          }
        ) })
      }
    );
  }, "MenuItemImpl")
), MenuCheckboxItem = /* @__PURE__ */ React34.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name22(function(props, forwardedRef) {
    let { checked = !1, onCheckedChange, ...checkboxItemProps } = props;
    return /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(ItemIndicatorProvider, { scope: props.__scopeMenu, checked, children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
      MenuItem,
      {
        role: "menuitemcheckbox",
        "aria-checked": isIndeterminate(checked) ? "mixed" : checked,
        ...checkboxItemProps,
        ref: forwardedRef,
        "data-state": getCheckedState(checked),
        onSelect: composeEventHandlers(
          checkboxItemProps.onSelect,
          () => onCheckedChange?.(isIndeterminate(checked) ? !0 : !checked),
          { checkForDefaultPrevented: !1 }
        )
      }
    ) });
  }, "MenuCheckboxItem")
), RADIO_GROUP_NAME = "MenuRadioGroup", [RadioGroupProvider, useRadioGroupContext] = createMenuContext(
  RADIO_GROUP_NAME,
  { value: void 0, onValueChange: /* @__PURE__ */ __name22(() => {
  }, "onValueChange") }
), MenuRadioGroup = /* @__PURE__ */ React34.forwardRef(
  /* @__PURE__ */ __name22(function(props, forwardedRef) {
    let { value, onValueChange, ...groupProps } = props, handleValueChange = useCallbackRef(onValueChange);
    return /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(RadioGroupProvider, { scope: props.__scopeMenu, value, onValueChange: handleValueChange, children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(MenuGroup, { ...groupProps, ref: forwardedRef }) });
  }, "MenuRadioGroup")
), RADIO_ITEM_NAME = "MenuRadioItem", MenuRadioItem = /* @__PURE__ */ React34.forwardRef(
  /* @__PURE__ */ __name22(function(props, forwardedRef) {
    let { value, ...radioItemProps } = props, context = useRadioGroupContext(RADIO_ITEM_NAME, props.__scopeMenu), checked = value === context.value;
    return /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(ItemIndicatorProvider, { scope: props.__scopeMenu, checked, children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
      MenuItem,
      {
        role: "menuitemradio",
        "aria-checked": checked,
        ...radioItemProps,
        ref: forwardedRef,
        "data-state": getCheckedState(checked),
        onSelect: composeEventHandlers(
          radioItemProps.onSelect,
          () => context.onValueChange?.(value),
          { checkForDefaultPrevented: !1 }
        )
      }
    ) });
  }, "MenuRadioItem")
), ITEM_INDICATOR_NAME = "MenuItemIndicator", [ItemIndicatorProvider, useItemIndicatorContext] = createMenuContext(
  ITEM_INDICATOR_NAME,
  { checked: !1 }
), MenuItemIndicator = /* @__PURE__ */ React34.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name22(function(props, forwardedRef) {
    let { __scopeMenu, forceMount, ...itemIndicatorProps } = props, indicatorContext = useItemIndicatorContext(ITEM_INDICATOR_NAME, __scopeMenu);
    return /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
      Presence,
      {
        present: forceMount || isIndeterminate(indicatorContext.checked) || indicatorContext.checked === !0,
        children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
          Primitive.span,
          {
            ...itemIndicatorProps,
            ref: forwardedRef,
            "data-state": getCheckedState(indicatorContext.checked)
          }
        )
      }
    );
  }, "MenuItemIndicator")
), MenuSeparator = /* @__PURE__ */ React34.forwardRef(
  /* @__PURE__ */ __name22(function(props, forwardedRef) {
    let { __scopeMenu, ...separatorProps } = props;
    return /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
      Primitive.div,
      {
        role: "separator",
        "aria-orientation": "horizontal",
        ...separatorProps,
        ref: forwardedRef
      }
    );
  }, "MenuSeparator")
), MenuArrow = /* @__PURE__ */ React34.forwardRef(
  /* @__PURE__ */ __name22(function(props, forwardedRef) {
    let { __scopeMenu, ...arrowProps } = props, popperScope = usePopperScope(__scopeMenu);
    return /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(Arrow3, { ...popperScope, ...arrowProps, ref: forwardedRef });
  }, "MenuArrow")
), SUB_NAME = "MenuSub", [MenuSubProvider, useMenuSubContext] = createMenuContext(SUB_NAME), MenuSub = /* @__PURE__ */ __name22((props) => {
  let { __scopeMenu, children, open = !1, onOpenChange } = props, parentMenuContext = useMenuContext(SUB_NAME, __scopeMenu), popperScope = usePopperScope(__scopeMenu), [trigger, setTrigger] = React34.useState(null), [content, setContent] = React34.useState(null), handleOpenChange = useCallbackRef(onOpenChange);
  return React34.useEffect(() => (parentMenuContext.open === !1 && handleOpenChange(!1), () => handleOpenChange(!1)), [parentMenuContext.open, handleOpenChange]), /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(Root2, { ...popperScope, children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
    MenuProvider,
    {
      scope: __scopeMenu,
      open,
      onOpenChange: handleOpenChange,
      content,
      onContentChange: setContent,
      children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
        MenuSubProvider,
        {
          scope: __scopeMenu,
          contentId: useId(),
          triggerId: useId(),
          trigger,
          onTriggerChange: setTrigger,
          children
        }
      )
    }
  ) });
}, "MenuSub"), SUB_TRIGGER_NAME = "MenuSubTrigger", MenuSubTrigger = /* @__PURE__ */ React34.forwardRef(
  /* @__PURE__ */ __name22(function(props, forwardedRef) {
    let context = useMenuContext(SUB_TRIGGER_NAME, props.__scopeMenu), rootContext = useMenuRootContext(SUB_TRIGGER_NAME, props.__scopeMenu), subContext = useMenuSubContext(SUB_TRIGGER_NAME, props.__scopeMenu), contentContext = useMenuContentContext(SUB_TRIGGER_NAME, props.__scopeMenu), openTimerRef = React34.useRef(null), { pointerGraceTimerRef, onPointerGraceIntentChange } = contentContext, scope = { __scopeMenu: props.__scopeMenu }, clearOpenTimer = React34.useCallback(() => {
      openTimerRef.current && window.clearTimeout(openTimerRef.current), openTimerRef.current = null;
    }, []);
    React34.useEffect(() => clearOpenTimer, [clearOpenTimer]), React34.useEffect(() => {
      let pointerGraceTimer = pointerGraceTimerRef.current;
      return () => {
        window.clearTimeout(pointerGraceTimer), onPointerGraceIntentChange(null);
      };
    }, [pointerGraceTimerRef, onPointerGraceIntentChange]);
    let composedRefs = useComposedRefs(forwardedRef, subContext.onTriggerChange);
    return /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(MenuAnchor, { asChild: !0, ...scope, children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
      MenuItemImpl,
      {
        id: subContext.triggerId,
        "aria-haspopup": "menu",
        "aria-expanded": context.open,
        "aria-controls": context.open ? subContext.contentId : void 0,
        "data-state": getOpenState(context.open),
        ...props,
        ref: composedRefs,
        onClick: (event) => {
          props.onClick?.(event), !(props.disabled || event.defaultPrevented) && (event.currentTarget.focus(), context.open || context.onOpenChange(!0));
        },
        onPointerMove: composeEventHandlers(
          props.onPointerMove,
          whenMouse((event) => {
            contentContext.onItemEnter(event), !event.defaultPrevented && !props.disabled && !context.open && !openTimerRef.current && (contentContext.onPointerGraceIntentChange(null), openTimerRef.current = window.setTimeout(() => {
              context.onOpenChange(!0), clearOpenTimer();
            }, 100));
          })
        ),
        onPointerLeave: composeEventHandlers(
          props.onPointerLeave,
          whenMouse((event) => {
            clearOpenTimer();
            let contentRect = context.content?.getBoundingClientRect();
            if (contentRect) {
              let side = context.content?.dataset.side, rightSide = side === "right", bleed = rightSide ? -5 : 5, contentNearEdge = contentRect[rightSide ? "left" : "right"], contentFarEdge = contentRect[rightSide ? "right" : "left"];
              contentContext.onPointerGraceIntentChange({
                area: [
                  // Apply a bleed on clientX to ensure that our exit point is
                  // consistently within polygon bounds
                  { x: event.clientX + bleed, y: event.clientY },
                  { x: contentNearEdge, y: contentRect.top },
                  { x: contentFarEdge, y: contentRect.top },
                  { x: contentFarEdge, y: contentRect.bottom },
                  { x: contentNearEdge, y: contentRect.bottom }
                ],
                side
              }), window.clearTimeout(pointerGraceTimerRef.current), pointerGraceTimerRef.current = window.setTimeout(
                () => contentContext.onPointerGraceIntentChange(null),
                300
              );
            } else {
              if (contentContext.onTriggerLeave(event), event.defaultPrevented) return;
              contentContext.onPointerGraceIntentChange(null);
            }
          })
        ),
        onKeyDown: composeEventHandlers(props.onKeyDown, (event) => {
          props.disabled || event.target !== event.currentTarget || contentContext.searchRef.current !== "" && event.key === " " || SUB_OPEN_KEYS[rootContext.dir].includes(event.key) && (context.onOpenChange(!0), context.content?.focus(), event.preventDefault());
        })
      }
    ) });
  }, "MenuSubTrigger")
), SUB_CONTENT_NAME = "MenuSubContent", MenuSubContent = /* @__PURE__ */ React34.forwardRef(
  /* @__PURE__ */ __name22(function(props, forwardedRef) {
    let portalContext = usePortalContext(CONTENT_NAME2, props.__scopeMenu), { forceMount = portalContext.forceMount, align = "start", ...subContentProps } = props, context = useMenuContext(CONTENT_NAME2, props.__scopeMenu), rootContext = useMenuRootContext(CONTENT_NAME2, props.__scopeMenu), subContext = useMenuSubContext(SUB_CONTENT_NAME, props.__scopeMenu), ref = React34.useRef(null), composedRefs = useComposedRefs(forwardedRef, ref);
    return /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(Collection2.Provider, { scope: props.__scopeMenu, children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(Presence, { present: forceMount || context.open, children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(Collection2.Slot, { scope: props.__scopeMenu, children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
      MenuContentImpl,
      {
        id: subContext.contentId,
        "aria-labelledby": subContext.triggerId,
        ...subContentProps,
        ref: composedRefs,
        align,
        side: rootContext.dir === "rtl" ? "left" : "right",
        disableOutsidePointerEvents: !1,
        disableOutsideScroll: !1,
        trapFocus: !1,
        onOpenAutoFocus: (event) => {
          rootContext.isUsingKeyboardRef.current && ref.current?.focus(), event.preventDefault();
        },
        onCloseAutoFocus: (event) => event.preventDefault(),
        onFocusOutside: composeEventHandlers(props.onFocusOutside, (event) => {
          event.target !== subContext.trigger && context.onOpenChange(!1);
        }),
        onEscapeKeyDown: composeEventHandlers(props.onEscapeKeyDown, (event) => {
          rootContext.onClose(), event.preventDefault();
        }),
        onKeyDown: composeEventHandlers(props.onKeyDown, (event) => {
          let isKeyDownInside = event.currentTarget.contains(event.target), isCloseKey = SUB_CLOSE_KEYS[rootContext.dir].includes(event.key);
          isKeyDownInside && isCloseKey && (context.onOpenChange(!1), subContext.trigger?.focus(), event.preventDefault());
        })
      }
    ) }) }) });
  }, "MenuSubContent")
);
function getOpenState(open) {
  return open ? "open" : "closed";
}
__name22(getOpenState, "getOpenState");
function isIndeterminate(checked) {
  return checked === "indeterminate";
}
__name22(isIndeterminate, "isIndeterminate");
function getCheckedState(checked) {
  return isIndeterminate(checked) ? "indeterminate" : checked ? "checked" : "unchecked";
}
__name22(getCheckedState, "getCheckedState");
function focusFirst3(candidates) {
  let PREVIOUSLY_FOCUSED_ELEMENT = document.activeElement;
  for (let candidate of candidates)
    if (candidate === PREVIOUSLY_FOCUSED_ELEMENT || (candidate.focus(), document.activeElement !== PREVIOUSLY_FOCUSED_ELEMENT)) return;
}
__name22(focusFirst3, "focusFirst");
function wrapArray2(array, startIndex) {
  return array.map((_, index2) => array[(startIndex + index2) % array.length]);
}
__name22(wrapArray2, "wrapArray");
function getNextMatch(values, search, currentMatch) {
  let normalizedSearch = search.length > 1 && Array.from(search).every((char) => char === search[0]) ? search[0] : search, currentMatchIndex = currentMatch ? values.indexOf(currentMatch) : -1, wrappedValues = wrapArray2(values, Math.max(currentMatchIndex, 0));
  normalizedSearch.length === 1 && (wrappedValues = wrappedValues.filter((v) => v !== currentMatch));
  let nextMatch = wrappedValues.find(
    (value) => value.toLowerCase().startsWith(normalizedSearch.toLowerCase())
  );
  return nextMatch !== currentMatch ? nextMatch : void 0;
}
__name22(getNextMatch, "getNextMatch");
function isPointInPolygon(point, polygon) {
  let { x, y } = point, inside = !1;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    let ii = polygon[i], jj = polygon[j], xi = ii.x, yi = ii.y, xj = jj.x, yj = jj.y;
    yi > y != yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi && (inside = !inside);
  }
  return inside;
}
__name22(isPointInPolygon, "isPointInPolygon");
function isPointerInGraceArea(event, area) {
  if (!area) return !1;
  let cursorPos = { x: event.clientX, y: event.clientY };
  return isPointInPolygon(cursorPos, area);
}
__name22(isPointerInGraceArea, "isPointerInGraceArea");
function whenMouse(handler) {
  return (event) => event.pointerType === "mouse" ? handler(event) : void 0;
}
__name22(whenMouse, "whenMouse");
var Root32 = Menu, Anchor2 = MenuAnchor, Portal3 = MenuPortal, Content2 = MenuContent, Group = MenuGroup, Label = MenuLabel, Item2 = MenuItem, CheckboxItem = MenuCheckboxItem, RadioGroup = MenuRadioGroup, RadioItem = MenuRadioItem, ItemIndicator = MenuItemIndicator, Separator = MenuSeparator, Arrow22 = MenuArrow, Sub = MenuSub, SubTrigger = MenuSubTrigger, SubContent = MenuSubContent;

// node_modules/radix-ui/dist/internal.mjs
var Primitive2 = Primitive;
Primitive2.dispatchDiscreteCustomEvent = dispatchDiscreteCustomEvent;
Primitive2.Root = Primitive;

// packages/dsh-call/dsh/safe-area.js
var import_react3 = require("react"), GAP = 8;
var padding = { top: GAP, right: GAP, bottom: GAP, left: GAP }, listeners = /* @__PURE__ */ new Set();
var subscribe2 = (listener) => (listeners.add(listener), () => listeners.delete(listener)), snapshot = () => padding, useCollisionPadding = () => (0, import_react3.useSyncExternalStore)(subscribe2, snapshot, snapshot);

// packages/dsh-call/dsh/message-bubble.js
var h = import_react4.default.createElement;
function MessageBubble({ children, tone = "info", role = "status", tail = !1 }) {
  let collisionPadding = useCollisionPadding(), shown = (0, import_react4.useRef)(children), watch = (0, import_react4.useRef)(null), [clipped, setClipped] = (0, import_react4.useState)(!1), text2 = (0, import_react4.useCallback)((node) => {
    watch.current?.disconnect(), node && (watch.current = new ResizeObserver(() => setClipped(node.scrollHeight > node.clientHeight + 1)), watch.current.observe(node), watch.current.observe(node.firstElementChild));
  }, []), present = children != null && children !== !1 && children !== "";
  return present && (shown.current = children), h(
    dist_exports.Root,
    null,
    h(dist_exports.Anchor, { className: "dsh-message-anchor" }),
    h(dist_exports3.Root, { present }, h(dist_exports.Content, {
      className: "dsh-message-bubble dsh-message-bubble-".concat(tone),
      "data-state": present ? "open" : "closed",
      side: "top",
      sideOffset: 6,
      collisionPadding,
      updatePositionStrategy: "always",
      role,
      "aria-live": role === "alert" ? "assertive" : "polite"
    }, h("div", { ref: text2, className: "dsh-message-text", "data-tail": tail, "data-clipped": clipped }, h("div", null, shown.current))))
  );
}

// packages/dsh-call/dsh/presentation-notice.js
var h2 = import_react5.default.createElement;
function PresentationNotice({ display, recover, reload }) {
  let companion = display.companion || {}, busy = display.recovering || ["preparing", "starting"].includes(companion.phase), detail = display.recoveryError || companion.reason;
  return busy || detail ? h2(
    MessageBubble,
    { tone: "error", role: busy ? "status" : "alert" },
    h2("div", null, busy ? companion.phase === "starting" ? "\u6B63\u5728\u6253\u5F00\u684C\u9762\u60AC\u6D6E\u2026" : "\u6B63\u5728\u51C6\u5907\u684C\u9762\u60AC\u6D6E\u2026" : "\u684C\u9762\u60AC\u6D6E\u6682\u65F6\u4E0D\u53EF\u7528\uFF0C\u52A9\u624B\u5DF2\u663E\u793A\u5728\u5E94\u7528\u5185\u3002"),
    detail && h2("details", null, h2("summary", null, "\u67E5\u770B\u8BE6\u60C5"), h2("div", null, detail)),
    companion.canRecover && h2("button", { type: "button", disabled: busy, onClick: recover }, busy ? "\u6B63\u5728\u6062\u590D\u2026" : "\u6062\u590D\u684C\u9762\u60AC\u6D6E")
  ) : display.error ? h2(
    MessageBubble,
    { tone: "error", role: "alert" },
    h2("div", null, "\u52A9\u624B\u663E\u793A\u8BBE\u7F6E\u6682\u65F6\u65E0\u6CD5\u540C\u6B65\u3002"),
    h2("details", null, h2("summary", null, "\u67E5\u770B\u8BE6\u60C5"), h2("div", null, display.error)),
    h2("button", { type: "button", disabled: display.reloading, onClick: reload }, display.reloading ? "\u6B63\u5728\u540C\u6B65\u2026" : "\u91CD\u65B0\u540C\u6B65")
  ) : null;
}

// packages/dsh-call/dsh/live-transcript.js
var import_react6 = require("react"), LINGER_MS = 5e3, ONGOING = /* @__PURE__ */ new Set(["listening", "thinking", "answerStart"]);
function useLiveTranscript(state) {
  let text2 = state.transcript || "", ongoing = ONGOING.has(state.activity), [expired, setExpired] = (0, import_react6.useState)(!1);
  return (0, import_react6.useEffect)(() => {
    if (setExpired(!1), !text2 || ongoing) return;
    let timer = setTimeout(() => setExpired(!0), LINGER_MS);
    return () => clearTimeout(timer);
  }, [text2, ongoing]), expired ? "" : text2;
}

// packages/dsh-call/visual/client.source.js
var client_source_exports = {};
__export(client_source_exports, {
  apply: () => apply,
  inject: () => inject
});
var import_react11 = __toESM(require("react"), 1);

// node_modules/@radix-ui/react-visually-hidden/dist/index.mjs
var React37 = __toESM(require("react"), 1);
var import_jsx_runtime13 = require("react/jsx-runtime"), __defProp24 = Object.defineProperty, __name23 = (target, value) => __defProp24(target, "name", { value, configurable: !0 }), VISUALLY_HIDDEN_STYLES = Object.freeze({
  // See: https://github.com/twbs/bootstrap/blob/main/scss/mixins/_visually-hidden.scss
  position: "absolute",
  border: 0,
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: "hidden",
  clip: "rect(0, 0, 0, 0)",
  whiteSpace: "nowrap",
  wordWrap: "normal"
}), VisuallyHidden = /* @__PURE__ */ React37.forwardRef(
  /* @__PURE__ */ __name23(function(props, forwardedRef) {
    return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
      Primitive.span,
      {
        ...props,
        ref: forwardedRef,
        style: { ...VISUALLY_HIDDEN_STYLES, ...props.style }
      }
    );
  }, "VisuallyHidden")
), Root5 = VisuallyHidden;

// node_modules/@radix-ui/react-dialog/dist/index.mjs
var dist_exports6 = {};
__export(dist_exports6, {
  Close: () => DialogClose,
  Content: () => DialogContent,
  Description: () => DialogDescription,
  Dialog: () => Dialog,
  DialogClose: () => DialogClose,
  DialogContent: () => DialogContent,
  DialogDescription: () => DialogDescription,
  DialogOverlay: () => DialogOverlay,
  DialogPortal: () => DialogPortal,
  DialogTitle: () => DialogTitle,
  DialogTrigger: () => DialogTrigger,
  Overlay: () => DialogOverlay,
  Portal: () => DialogPortal,
  Root: () => Dialog,
  Title: () => DialogTitle,
  Trigger: () => DialogTrigger,
  WarningProvider: () => WarningProvider,
  createDialogScope: () => createDialogScope
});
var React38 = __toESM(require("react"), 1);
var import_jsx_runtime14 = require("react/jsx-runtime"), __defProp25 = Object.defineProperty, __name24 = (target, value) => __defProp25(target, "name", { value, configurable: !0 }), DIALOG_NAME = "Dialog", [createDialogContext, createDialogScope] = createContextScope(DIALOG_NAME), [DialogProvider, useDialogContext] = createDialogContext(DIALOG_NAME), Dialog = /* @__PURE__ */ __name24((props) => {
  let {
    __scopeDialog,
    children,
    open: openProp,
    defaultOpen,
    onOpenChange,
    modal = !0
  } = props, triggerRef = React38.useRef(null), contentRef = React38.useRef(null), [open, setOpen] = useControllableState({
    prop: openProp,
    defaultProp: defaultOpen ?? !1,
    onChange: onOpenChange,
    caller: DIALOG_NAME
  }), [titleCount, setTitleCount] = React38.useState(0), [descriptionCount, setDescriptionCount] = React38.useState(0);
  return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
    DialogProvider,
    {
      scope: __scopeDialog,
      triggerRef,
      contentRef,
      contentId: useId(),
      titleId: useId(),
      descriptionId: useId(),
      titlePresent: titleCount > 0,
      descriptionPresent: descriptionCount > 0,
      setTitleCount,
      setDescriptionCount,
      open,
      onOpenChange: setOpen,
      onOpenToggle: React38.useCallback(() => setOpen((prevOpen) => !prevOpen), [setOpen]),
      modal,
      children
    }
  );
}, "Dialog"), TRIGGER_NAME = "DialogTrigger", DialogTrigger = /* @__PURE__ */ React38.forwardRef(
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { __scopeDialog, ...triggerProps } = props, context = useDialogContext(TRIGGER_NAME, __scopeDialog), composedTriggerRef = useComposedRefs(forwardedRef, context.triggerRef);
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
      Primitive.button,
      {
        type: "button",
        "aria-haspopup": "dialog",
        "aria-expanded": context.open,
        "aria-controls": context.open ? context.contentId : void 0,
        "data-state": getState(context.open),
        ...triggerProps,
        ref: composedTriggerRef,
        onClick: composeEventHandlers(props.onClick, context.onOpenToggle)
      }
    );
  }, "DialogTrigger")
), PORTAL_NAME2 = "DialogPortal", [PortalProvider2, usePortalContext2] = createDialogContext(PORTAL_NAME2, {
  forceMount: void 0
}), DialogPortal = /* @__PURE__ */ __name24((props) => {
  let { __scopeDialog, forceMount, children, container } = props, context = useDialogContext(PORTAL_NAME2, __scopeDialog);
  return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(PortalProvider2, { scope: __scopeDialog, forceMount, children: React38.Children.map(children, (child) => /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Presence, { present: forceMount || context.open, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Portal, { asChild: !0, container, children: child }) })) });
}, "DialogPortal"), OVERLAY_NAME = "DialogOverlay", DialogOverlay = /* @__PURE__ */ React38.forwardRef(
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let portalContext = usePortalContext2(OVERLAY_NAME, props.__scopeDialog), { forceMount = portalContext.forceMount, ...overlayProps } = props, context = useDialogContext(OVERLAY_NAME, props.__scopeDialog);
    return context.modal ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Presence, { present: forceMount || context.open, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(DialogOverlayImpl, { ...overlayProps, ref: forwardedRef }) }) : null;
  }, "DialogOverlay")
), Slot2 = createSlot("DialogOverlay.RemoveScroll"), DialogOverlayImpl = /* @__PURE__ */ React38.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { __scopeDialog, ...overlayProps } = props, context = useDialogContext(OVERLAY_NAME, __scopeDialog), registerDismissableSurface = useDismissableLayerSurface(), composedRefs = useComposedRefs(forwardedRef, registerDismissableSurface);
    return (
      // Make sure `Content` is scrollable even when it doesn't live inside `RemoveScroll`
      // ie. when `Overlay` and `Content` are siblings
      /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Combination_default, { as: Slot2, allowPinchZoom: !0, shards: [context.contentRef], children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
        Primitive.div,
        {
          "data-state": getState(context.open),
          ...overlayProps,
          ref: composedRefs,
          style: { pointerEvents: "auto", ...overlayProps.style }
        }
      ) })
    );
  }, "DialogOverlayImpl")
), CONTENT_NAME3 = "DialogContent", DialogContent = /* @__PURE__ */ React38.forwardRef(
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let portalContext = usePortalContext2(CONTENT_NAME3, props.__scopeDialog), { forceMount = portalContext.forceMount, ...contentProps } = props, context = useDialogContext(CONTENT_NAME3, props.__scopeDialog);
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Presence, { present: forceMount || context.open, children: context.modal ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(DialogContentModal, { ...contentProps, ref: forwardedRef }) : /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(DialogContentNonModal, { ...contentProps, ref: forwardedRef }) });
  }, "DialogContent")
), DialogContentModal = /* @__PURE__ */ React38.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let context = useDialogContext(CONTENT_NAME3, props.__scopeDialog), contentRef = React38.useRef(null), composedRefs = useComposedRefs(forwardedRef, context.contentRef, contentRef);
    return React38.useEffect(() => {
      let content = contentRef.current;
      if (content) return hideOthers(content);
    }, []), /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
      DialogContentImpl,
      {
        ...props,
        ref: composedRefs,
        trapFocus: context.open,
        disableOutsidePointerEvents: context.open,
        onCloseAutoFocus: composeEventHandlers(props.onCloseAutoFocus, (event) => {
          event.preventDefault(), context.triggerRef.current?.focus();
        }),
        onPointerDownOutside: composeEventHandlers(props.onPointerDownOutside, (event) => {
          let originalEvent = event.detail.originalEvent, ctrlLeftClick = originalEvent.button === 0 && originalEvent.ctrlKey === !0;
          (originalEvent.button === 2 || ctrlLeftClick) && event.preventDefault();
        }),
        onFocusOutside: composeEventHandlers(
          props.onFocusOutside,
          (event) => event.preventDefault()
        )
      }
    );
  }, "DialogContentModal")
), DialogContentNonModal = /* @__PURE__ */ React38.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let context = useDialogContext(CONTENT_NAME3, props.__scopeDialog), hasInteractedOutsideRef = React38.useRef(!1), hasPointerDownOutsideRef = React38.useRef(!1);
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
      DialogContentImpl,
      {
        ...props,
        ref: forwardedRef,
        trapFocus: !1,
        disableOutsidePointerEvents: !1,
        onCloseAutoFocus: (event) => {
          props.onCloseAutoFocus?.(event), event.defaultPrevented || (hasInteractedOutsideRef.current || context.triggerRef.current?.focus(), event.preventDefault()), hasInteractedOutsideRef.current = !1, hasPointerDownOutsideRef.current = !1;
        },
        onInteractOutside: (event) => {
          props.onInteractOutside?.(event), event.defaultPrevented || (hasInteractedOutsideRef.current = !0, event.detail.originalEvent.type === "pointerdown" && (hasPointerDownOutsideRef.current = !0));
          let target = event.target;
          context.triggerRef.current?.contains(target) && event.preventDefault(), event.detail.originalEvent.type === "focusin" && hasPointerDownOutsideRef.current && event.preventDefault();
        }
      }
    );
  }, "DialogContentNonModal")
), DialogContentImpl = /* @__PURE__ */ React38.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { __scopeDialog, trapFocus, onOpenAutoFocus, onCloseAutoFocus, ...contentProps } = props, context = useDialogContext(CONTENT_NAME3, __scopeDialog);
    return useFocusGuards(), /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(import_jsx_runtime14.Fragment, { children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
      FocusScope,
      {
        asChild: !0,
        loop: !0,
        trapped: trapFocus,
        onMountAutoFocus: onOpenAutoFocus,
        onUnmountAutoFocus: onCloseAutoFocus,
        children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
          DismissableLayer,
          {
            role: "dialog",
            id: context.contentId,
            "aria-describedby": context.descriptionPresent ? context.descriptionId : void 0,
            "aria-labelledby": context.titlePresent ? context.titleId : void 0,
            "data-state": getState(context.open),
            ...contentProps,
            ref: forwardedRef,
            deferPointerDownOutside: !0,
            onDismiss: () => context.onOpenChange(!1)
          }
        )
      }
    ) });
  }, "DialogContentImpl")
), TITLE_NAME = "DialogTitle", DialogTitle = /* @__PURE__ */ React38.forwardRef(
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { __scopeDialog, ...titleProps } = props, context = useDialogContext(TITLE_NAME, __scopeDialog), { setTitleCount } = context;
    return useLayoutEffect2(() => (setTitleCount((count3) => count3 + 1), () => setTitleCount((count3) => count3 - 1)), [setTitleCount]), /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Primitive.h2, { id: context.titleId, ...titleProps, ref: forwardedRef });
  }, "DialogTitle")
), DESCRIPTION_NAME = "DialogDescription", DialogDescription = /* @__PURE__ */ React38.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { __scopeDialog, ...descriptionProps } = props, context = useDialogContext(DESCRIPTION_NAME, __scopeDialog), { setDescriptionCount } = context;
    return useLayoutEffect2(() => (setDescriptionCount((count3) => count3 + 1), () => setDescriptionCount((count3) => count3 - 1)), [setDescriptionCount]), /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Primitive.p, { id: context.descriptionId, ...descriptionProps, ref: forwardedRef });
  }, "DialogDescription")
), CLOSE_NAME = "DialogClose", DialogClose = /* @__PURE__ */ React38.forwardRef(
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { __scopeDialog, ...closeProps } = props, context = useDialogContext(CLOSE_NAME, __scopeDialog);
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
      Primitive.button,
      {
        type: "button",
        ...closeProps,
        ref: forwardedRef,
        onClick: composeEventHandlers(props.onClick, () => context.onOpenChange(!1))
      }
    );
  }, "DialogClose")
), WarningProvider = /* @__PURE__ */ __name24((props) => props.children, "WarningProvider");
function getState(open) {
  return open ? "open" : "closed";
}
__name24(getState, "getState");

// node_modules/@radix-ui/react-use-previous/dist/index.mjs
var React39 = __toESM(require("react"), 1), __defProp26 = Object.defineProperty, __name25 = (target, value) => __defProp26(target, "name", { value, configurable: !0 });
function usePrevious(value) {
  let ref = React39.useRef({ value, previous: value });
  return React39.useMemo(() => (ref.current.value !== value && (ref.current.previous = ref.current.value, ref.current.value = value), ref.current.previous), [value]);
}
__name25(usePrevious, "usePrevious");

// node_modules/@radix-ui/number/dist/index.mjs
var __defProp27 = Object.defineProperty, __name26 = (target, value) => __defProp27(target, "name", { value, configurable: !0 });
function clamp2(value, [min2, max2]) {
  return Math.min(max2, Math.max(min2, value));
}
__name26(clamp2, "clamp");

// node_modules/@radix-ui/react-slider/dist/index.mjs
var dist_exports7 = {};
__export(dist_exports7, {
  Range: () => SliderRange,
  Root: () => Slider,
  Slider: () => Slider,
  SliderRange: () => SliderRange,
  SliderThumb: () => SliderThumb,
  SliderTrack: () => SliderTrack,
  Thumb: () => SliderThumb,
  Track: () => SliderTrack,
  createSliderScope: () => createSliderScope,
  unstable_BubbleInput: () => SliderBubbleInput,
  unstable_SliderBubbleInput: () => SliderBubbleInput,
  unstable_SliderThumbProvider: () => SliderThumbProvider,
  unstable_SliderThumbTrigger: () => SliderThumbTrigger,
  unstable_ThumbProvider: () => SliderThumbProvider,
  unstable_ThumbTrigger: () => SliderThumbTrigger
});
var React40 = __toESM(require("react"), 1);
var import_jsx_runtime15 = require("react/jsx-runtime"), __defProp28 = Object.defineProperty, __name27 = (target, value) => __defProp28(target, "name", { value, configurable: !0 }), PAGE_KEYS = ["PageUp", "PageDown"], ARROW_KEYS = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"], BACK_KEYS = {
  "from-left": ["Home", "PageDown", "ArrowDown", "ArrowLeft"],
  "from-right": ["Home", "PageDown", "ArrowDown", "ArrowRight"],
  "from-bottom": ["Home", "PageDown", "ArrowDown", "ArrowLeft"],
  "from-top": ["Home", "PageDown", "ArrowUp", "ArrowLeft"]
}, SLIDER_NAME = "Slider", [Collection3, useCollection3, createCollectionScope3] = createCollection(SLIDER_NAME), [createSliderContext, createSliderScope] = createContextScope(SLIDER_NAME, [
  createCollectionScope3
]), [SliderProvider, useSliderContext] = createSliderContext(SLIDER_NAME), Slider = /* @__PURE__ */ React40.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name27(function(props, forwardedRef) {
    let {
      name,
      min: min2 = 0,
      max: max2 = 100,
      step = 1,
      orientation = "horizontal",
      disabled = !1,
      minStepsBetweenThumbs = 0,
      defaultValue = [min2],
      value,
      onValueChange = /* @__PURE__ */ __name27(() => {
      }, "onValueChange"),
      onValueCommit = /* @__PURE__ */ __name27(() => {
      }, "onValueCommit"),
      inverted = !1,
      form,
      ...sliderProps
    } = props, thumbRefs = React40.useRef(/* @__PURE__ */ new Set()), valueIndexToChangeRef = React40.useRef(0), isKeyboardInteractionRef = React40.useRef(!1), SliderOrientation = orientation === "horizontal" ? SliderHorizontal : SliderVertical, [control, setControl] = React40.useState(null), composedRefs = useComposedRefs(forwardedRef, setControl), [values = [], setValues] = useControllableState({
      prop: value,
      defaultProp: defaultValue,
      onChange: /* @__PURE__ */ __name27((value2) => {
        [...thumbRefs.current][valueIndexToChangeRef.current]?.focus({
          preventScroll: !0,
          focusVisible: isKeyboardInteractionRef.current
        }), isKeyboardInteractionRef.current = !1, onValueChange(value2);
      }, "onChange")
    }), valuesBeforeSlideStartRef = React40.useRef(values), initialValuesRef = React40.useRef(values);
    React40.useEffect(() => {
      let associatedForm = form ? control?.ownerDocument.getElementById(form) : control?.closest("form");
      if (associatedForm instanceof HTMLFormElement) {
        let reset = /* @__PURE__ */ __name27(() => setValues(initialValuesRef.current), "reset");
        return associatedForm.addEventListener("reset", reset), () => associatedForm.removeEventListener("reset", reset);
      }
    }, [control, form, setValues]);
    function handleSlideStart(value2) {
      let closestIndex = getClosestValueIndex(values, value2);
      updateValues(value2, closestIndex);
    }
    __name27(handleSlideStart, "handleSlideStart");
    function handleSlideMove(value2) {
      updateValues(value2, valueIndexToChangeRef.current);
    }
    __name27(handleSlideMove, "handleSlideMove");
    function handleSlideEnd() {
      String(values) !== String(valuesBeforeSlideStartRef.current) && onValueCommit(values);
    }
    __name27(handleSlideEnd, "handleSlideEnd");
    function updateValues(value2, atIndex, { commit } = { commit: !1 }) {
      let decimalCount = getDecimalCount(step), snapToStep = roundValue(Math.round((value2 - min2) / step) * step + min2, decimalCount), nextValue = clamp2(snapToStep, [min2, max2]);
      setValues((prevValues = []) => {
        let nextValues = getNextSortedValues(prevValues, nextValue, atIndex);
        if (hasMinStepsBetweenValues(nextValues, minStepsBetweenThumbs * step)) {
          valueIndexToChangeRef.current = nextValues.indexOf(nextValue);
          let hasChanged = String(nextValues) !== String(prevValues);
          return hasChanged && commit && onValueCommit(nextValues), hasChanged ? nextValues : prevValues;
        } else
          return prevValues;
      });
    }
    return __name27(updateValues, "updateValues"), /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
      SliderProvider,
      {
        scope: props.__scopeSlider,
        name,
        disabled,
        min: min2,
        max: max2,
        valueIndexToChangeRef,
        thumbs: thumbRefs.current,
        values,
        orientation,
        form,
        children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Collection3.Provider, { scope: props.__scopeSlider, children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Collection3.Slot, { scope: props.__scopeSlider, children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
          SliderOrientation,
          {
            "aria-disabled": disabled,
            "data-disabled": disabled ? "" : void 0,
            ...sliderProps,
            ref: composedRefs,
            onPointerDown: composeEventHandlers(sliderProps.onPointerDown, () => {
              disabled || (valuesBeforeSlideStartRef.current = values, isKeyboardInteractionRef.current = !1);
            }),
            min: min2,
            max: max2,
            inverted,
            onSlideStart: disabled ? void 0 : handleSlideStart,
            onSlideMove: disabled ? void 0 : handleSlideMove,
            onSlideEnd: disabled ? void 0 : handleSlideEnd,
            onHomeKeyDown: () => {
              disabled || (isKeyboardInteractionRef.current = !0, updateValues(min2, 0, { commit: !0 }));
            },
            onEndKeyDown: () => {
              disabled || (isKeyboardInteractionRef.current = !0, updateValues(max2, values.length - 1, { commit: !0 }));
            },
            onStepKeyDown: ({ event, direction: stepDirection }) => {
              if (!disabled) {
                isKeyboardInteractionRef.current = !0;
                let multiplier = PAGE_KEYS.includes(event.key) || event.shiftKey && ARROW_KEYS.includes(event.key) ? 10 : 1, atIndex = valueIndexToChangeRef.current, value2 = values[atIndex], nextValue = getNextStepValue(value2, {
                  min: min2,
                  step,
                  direction: stepDirection,
                  multiplier
                });
                updateValues(nextValue, atIndex, { commit: !0 });
              }
            }
          }
        ) }) })
      }
    );
  }, "Slider")
), [SliderOrientationProvider, useSliderOrientationContext] = createSliderContext(SLIDER_NAME, {
  startEdge: "left",
  endEdge: "right",
  size: "width",
  direction: 1
}), SliderHorizontal = /* @__PURE__ */ React40.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name27(function(props, forwardedRef) {
    let {
      min: min2,
      max: max2,
      dir,
      inverted,
      onSlideStart,
      onSlideMove,
      onSlideEnd,
      onStepKeyDown,
      ...sliderProps
    } = props, [slider, setSlider] = React40.useState(null), composedRefs = useComposedRefs(forwardedRef, setSlider), rectRef = React40.useRef(void 0), direction = useDirection(dir), isDirectionLTR = direction === "ltr", isSlidingFromLeft = isDirectionLTR && !inverted || !isDirectionLTR && inverted;
    function getValueFromPointer(pointerPosition) {
      let rect = rectRef.current || slider.getBoundingClientRect(), input = [0, rect.width], value = linearScale(input, isSlidingFromLeft ? [min2, max2] : [max2, min2]);
      return rectRef.current = rect, value(pointerPosition - rect.left);
    }
    return __name27(getValueFromPointer, "getValueFromPointer"), /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
      SliderOrientationProvider,
      {
        scope: props.__scopeSlider,
        startEdge: isSlidingFromLeft ? "left" : "right",
        endEdge: isSlidingFromLeft ? "right" : "left",
        direction: isSlidingFromLeft ? 1 : -1,
        size: "width",
        children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
          SliderImpl,
          {
            dir: direction,
            "data-orientation": "horizontal",
            ...sliderProps,
            ref: composedRefs,
            style: {
              ...sliderProps.style,
              "--radix-slider-thumb-transform": "translateX(-50%)"
            },
            onSlideStart: (event) => {
              let value = getValueFromPointer(event.clientX);
              onSlideStart?.(value);
            },
            onSlideMove: (event) => {
              let value = getValueFromPointer(event.clientX);
              onSlideMove?.(value);
            },
            onSlideEnd: () => {
              rectRef.current = void 0, onSlideEnd?.();
            },
            onStepKeyDown: (event) => {
              let isBackKey = BACK_KEYS[isSlidingFromLeft ? "from-left" : "from-right"].includes(event.key);
              onStepKeyDown?.({ event, direction: isBackKey ? -1 : 1 });
            }
          }
        )
      }
    );
  }, "SliderHorizontal")
), SliderVertical = /* @__PURE__ */ React40.forwardRef(
  /* @__PURE__ */ __name27(function(props, forwardedRef) {
    let {
      min: min2,
      max: max2,
      inverted,
      onSlideStart,
      onSlideMove,
      onSlideEnd,
      onStepKeyDown,
      ...sliderProps
    } = props, sliderRef = React40.useRef(null), ref = useComposedRefs(forwardedRef, sliderRef), rectRef = React40.useRef(void 0), isSlidingFromBottom = !inverted;
    function getValueFromPointer(pointerPosition) {
      let rect = rectRef.current || sliderRef.current.getBoundingClientRect(), input = [0, rect.height], value = linearScale(input, isSlidingFromBottom ? [max2, min2] : [min2, max2]);
      return rectRef.current = rect, value(pointerPosition - rect.top);
    }
    return __name27(getValueFromPointer, "getValueFromPointer"), /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
      SliderOrientationProvider,
      {
        scope: props.__scopeSlider,
        startEdge: isSlidingFromBottom ? "bottom" : "top",
        endEdge: isSlidingFromBottom ? "top" : "bottom",
        size: "height",
        direction: isSlidingFromBottom ? 1 : -1,
        children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
          SliderImpl,
          {
            "data-orientation": "vertical",
            ...sliderProps,
            ref,
            style: {
              ...sliderProps.style,
              "--radix-slider-thumb-transform": "translateY(50%)"
            },
            onSlideStart: (event) => {
              let value = getValueFromPointer(event.clientY);
              onSlideStart?.(value);
            },
            onSlideMove: (event) => {
              let value = getValueFromPointer(event.clientY);
              onSlideMove?.(value);
            },
            onSlideEnd: () => {
              rectRef.current = void 0, onSlideEnd?.();
            },
            onStepKeyDown: (event) => {
              let isBackKey = BACK_KEYS[isSlidingFromBottom ? "from-bottom" : "from-top"].includes(event.key);
              onStepKeyDown?.({ event, direction: isBackKey ? -1 : 1 });
            }
          }
        )
      }
    );
  }, "SliderVertical")
), SliderImpl = /* @__PURE__ */ React40.forwardRef(
  /* @__PURE__ */ __name27(function(props, forwardedRef) {
    let {
      __scopeSlider,
      onSlideStart,
      onSlideMove,
      onSlideEnd,
      onHomeKeyDown,
      onEndKeyDown,
      onStepKeyDown,
      ...sliderProps
    } = props, context = useSliderContext(SLIDER_NAME, __scopeSlider);
    return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
      Primitive.span,
      {
        ...sliderProps,
        ref: forwardedRef,
        onKeyDown: composeEventHandlers(props.onKeyDown, (event) => {
          event.key === "Home" ? (onHomeKeyDown(event), event.preventDefault()) : event.key === "End" ? (onEndKeyDown(event), event.preventDefault()) : PAGE_KEYS.concat(ARROW_KEYS).includes(event.key) && (onStepKeyDown(event), event.preventDefault());
        }),
        onPointerDown: composeEventHandlers(props.onPointerDown, (event) => {
          let target = event.target;
          target.setPointerCapture(event.pointerId), event.preventDefault(), context.thumbs.has(target) ? target.focus({ preventScroll: !0, focusVisible: !1 }) : onSlideStart(event);
        }),
        onPointerMove: composeEventHandlers(props.onPointerMove, (event) => {
          event.target.hasPointerCapture(event.pointerId) && onSlideMove(event);
        }),
        onPointerUp: composeEventHandlers(props.onPointerUp, (event) => {
          let target = event.target;
          target.hasPointerCapture(event.pointerId) && (target.releasePointerCapture(event.pointerId), onSlideEnd(event));
        })
      }
    );
  }, "SliderImpl")
), TRACK_NAME = "SliderTrack", SliderTrack = /* @__PURE__ */ React40.forwardRef(
  /* @__PURE__ */ __name27(function(props, forwardedRef) {
    let { __scopeSlider, ...trackProps } = props, context = useSliderContext(TRACK_NAME, __scopeSlider);
    return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
      Primitive.span,
      {
        "data-disabled": context.disabled ? "" : void 0,
        "data-orientation": context.orientation,
        ...trackProps,
        ref: forwardedRef
      }
    );
  }, "SliderTrack")
), RANGE_NAME = "SliderRange", SliderRange = /* @__PURE__ */ React40.forwardRef(
  /* @__PURE__ */ __name27(function(props, forwardedRef) {
    let { __scopeSlider, ...rangeProps } = props, context = useSliderContext(RANGE_NAME, __scopeSlider), orientation = useSliderOrientationContext(RANGE_NAME, __scopeSlider), ref = React40.useRef(null), composedRefs = useComposedRefs(forwardedRef, ref), valuesCount = context.values.length, percentages = context.values.map(
      (value) => convertValueToPercentage(value, context.min, context.max)
    ), offsetStart = valuesCount > 1 ? Math.min(...percentages) : 0, offsetEnd = 100 - Math.max(...percentages);
    return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
      Primitive.span,
      {
        "data-orientation": context.orientation,
        "data-disabled": context.disabled ? "" : void 0,
        ...rangeProps,
        ref: composedRefs,
        style: {
          ...props.style,
          [orientation.startEdge]: offsetStart + "%",
          [orientation.endEdge]: offsetEnd + "%"
        }
      }
    );
  }, "SliderRange")
), THUMB_NAME = "SliderThumb", [SliderThumbContextProvider, useSliderThumbContext] = createSliderContext(THUMB_NAME), THUMB_PROVIDER_NAME = "SliderThumbProvider";
function SliderThumbProvider(props) {
  let {
    __scopeSlider,
    name,
    children,
    // @ts-expect-error internal render prop
    internal_do_not_use_render
  } = props, context = useSliderContext(THUMB_PROVIDER_NAME, __scopeSlider), getItems = useCollection3(__scopeSlider), [thumb, setThumb] = React40.useState(null), index2 = React40.useMemo(
    () => thumb ? getItems().findIndex((item) => item.ref.current === thumb) : -1,
    [getItems, thumb]
  ), size4 = useSize(thumb), isFormControl = thumb ? !!context.form || !!thumb.closest("form") : !0, value = context.values[index2], resolvedName = name ?? (context.name ? context.name + (context.values.length > 1 ? "[]" : "") : void 0), percent = value === void 0 ? 0 : convertValueToPercentage(value, context.min, context.max);
  React40.useEffect(() => {
    if (thumb)
      return context.thumbs.add(thumb), () => {
        context.thumbs.delete(thumb);
      };
  }, [thumb, context.thumbs]);
  let thumbContext = {
    value,
    name: resolvedName,
    form: context.form,
    isFormControl,
    index: index2,
    thumb,
    onThumbChange: setThumb,
    percent,
    size: size4
  };
  return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(SliderThumbContextProvider, { scope: __scopeSlider, ...thumbContext, children: isFunction2(internal_do_not_use_render) ? internal_do_not_use_render(thumbContext) : children });
}
__name27(SliderThumbProvider, "SliderThumbProvider");
var THUMB_TRIGGER_NAME = "SliderThumbTrigger", SliderThumbTrigger = /* @__PURE__ */ React40.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name27(function(props, forwardedRef) {
    let { __scopeSlider, ...thumbProps } = props, context = useSliderContext(THUMB_TRIGGER_NAME, __scopeSlider), orientation = useSliderOrientationContext(THUMB_TRIGGER_NAME, __scopeSlider), { index: index2, value, percent, size: size4, onThumbChange } = useSliderThumbContext(
      THUMB_TRIGGER_NAME,
      __scopeSlider
    ), composedRefs = useComposedRefs(forwardedRef, onThumbChange), label = getLabel(index2, context.values.length), orientationSize = size4?.[orientation.size], thumbInBoundsOffset = orientationSize ? getThumbInBoundsOffset(orientationSize, percent, orientation.direction) : 0;
    return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
      "span",
      {
        style: {
          transform: "var(--radix-slider-thumb-transform)",
          position: "absolute",
          [orientation.startEdge]: "calc(".concat(percent, "% + ").concat(thumbInBoundsOffset, "px)")
        },
        children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Collection3.ItemSlot, { scope: __scopeSlider, children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
          Primitive.span,
          {
            role: "slider",
            "aria-label": props["aria-label"] || label,
            "aria-valuemin": context.min,
            "aria-valuenow": value,
            "aria-valuemax": context.max,
            "aria-orientation": context.orientation,
            "data-orientation": context.orientation,
            "data-disabled": context.disabled ? "" : void 0,
            tabIndex: context.disabled ? void 0 : 0,
            ...thumbProps,
            ref: composedRefs,
            style: value === void 0 ? { display: "none" } : props.style,
            onFocus: composeEventHandlers(props.onFocus, () => {
              context.valueIndexToChangeRef.current = index2;
            })
          }
        ) })
      }
    );
  }, "SliderThumbTrigger")
), SliderThumb = /* @__PURE__ */ React40.forwardRef(
  /* @__PURE__ */ __name27(function(props, forwardedRef) {
    let { __scopeSlider, name, ...thumbProps } = props;
    return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
      SliderThumbProvider,
      {
        __scopeSlider,
        name,
        internal_do_not_use_render: ({ index: index2, isFormControl }) => /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)(import_jsx_runtime15.Fragment, { children: [
          /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
            SliderThumbTrigger,
            {
              ...thumbProps,
              ref: forwardedRef,
              __scopeSlider
            }
          ),
          isFormControl ? /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
            SliderBubbleInput,
            {
              __scopeSlider
            },
            index2
          ) : null
        ] })
      }
    );
  }, "SliderThumb")
), BUBBLE_INPUT_NAME = "SliderBubbleInput", SliderBubbleInput = /* @__PURE__ */ React40.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name27(function({ __scopeSlider, ...props }, forwardedRef) {
    let { value, name, form } = useSliderThumbContext(BUBBLE_INPUT_NAME, __scopeSlider), ref = React40.useRef(null), composedRefs = useComposedRefs(ref, forwardedRef), prevValue = usePrevious(value);
    return React40.useEffect(() => {
      let input = ref.current;
      if (!input) return;
      let inputProto = window.HTMLInputElement.prototype, setValue = Object.getOwnPropertyDescriptor(inputProto, "value").set;
      if (prevValue !== value && setValue) {
        let event = new Event("input", { bubbles: !0 });
        setValue.call(input, value), input.dispatchEvent(event);
      }
    }, [prevValue, value]), /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
      Primitive.input,
      {
        style: { display: "none" },
        name,
        form,
        ...props,
        ref: composedRefs,
        defaultValue: value
      }
    );
  }, "SliderBubbleInput")
);
function getNextSortedValues(prevValues = [], nextValue, atIndex) {
  let nextValues = [...prevValues];
  return nextValues[atIndex] = nextValue, nextValues.sort((a, b) => a - b);
}
__name27(getNextSortedValues, "getNextSortedValues");
function convertValueToPercentage(value, min2, max2) {
  let percentage = 100 / (max2 - min2) * (value - min2);
  return clamp2(percentage, [0, 100]);
}
__name27(convertValueToPercentage, "convertValueToPercentage");
function getLabel(index2, totalValues) {
  return totalValues > 2 ? "Value ".concat(index2 + 1, " of ").concat(totalValues) : totalValues === 2 ? ["Minimum", "Maximum"][index2] : void 0;
}
__name27(getLabel, "getLabel");
function getClosestValueIndex(values, nextValue) {
  if (values.length === 1) return 0;
  let distances = values.map((value) => Math.abs(value - nextValue)), closestDistance = Math.min(...distances);
  return distances.indexOf(closestDistance);
}
__name27(getClosestValueIndex, "getClosestValueIndex");
function getThumbInBoundsOffset(width, left, direction) {
  let halfWidth = width / 2, offset4 = linearScale([0, 50], [0, halfWidth]);
  return (halfWidth - offset4(left) * direction) * direction;
}
__name27(getThumbInBoundsOffset, "getThumbInBoundsOffset");
function getStepsBetweenValues(values) {
  return values.slice(0, -1).map((value, index2) => values[index2 + 1] - value);
}
__name27(getStepsBetweenValues, "getStepsBetweenValues");
function hasMinStepsBetweenValues(values, minStepsBetweenValues) {
  if (minStepsBetweenValues > 0) {
    let stepsBetweenValues = getStepsBetweenValues(values);
    return Math.min(...stepsBetweenValues) >= minStepsBetweenValues;
  }
  return !0;
}
__name27(hasMinStepsBetweenValues, "hasMinStepsBetweenValues");
function linearScale(input, output) {
  return (value) => {
    if (input[0] === input[1] || output[0] === output[1]) return output[0];
    let ratio = (output[1] - output[0]) / (input[1] - input[0]);
    return output[0] + ratio * (value - input[0]);
  };
}
__name27(linearScale, "linearScale");
function getDecimalCount(value) {
  if (!Number.isFinite(value)) return 0;
  let str = value.toString();
  if (str.includes("e")) {
    let [coefficient, exponent] = str.split("e"), decimalPart2 = coefficient.split(".")[1] || "", exponentNum = Number(exponent);
    return Math.max(0, decimalPart2.length - exponentNum);
  }
  let decimalPart = str.split(".")[1];
  return decimalPart ? decimalPart.length : 0;
}
__name27(getDecimalCount, "getDecimalCount");
function roundValue(value, decimalCount) {
  let rounder = Math.pow(10, decimalCount);
  return Math.round(value * rounder) / rounder;
}
__name27(roundValue, "roundValue");
function getNextStepValue(value, {
  min: min2,
  step,
  direction,
  multiplier
}) {
  let decimalCount = getDecimalCount(step), stepsFromMin = (value - min2) / step, nearestSteps = Math.round(stepsFromMin), isAligned = roundValue(nearestSteps * step + min2, decimalCount) === roundValue(value, decimalCount), nextSteps;
  return isAligned ? nextSteps = nearestSteps + multiplier * direction : direction > 0 ? nextSteps = Math.ceil(stepsFromMin) : nextSteps = Math.floor(stepsFromMin), roundValue(nextSteps * step + min2, decimalCount);
}
__name27(getNextStepValue, "getNextStepValue");
function isFunction2(value) {
  return typeof value == "function";
}
__name27(isFunction2, "isFunction");

// node_modules/@radix-ui/react-tooltip/dist/index.mjs
var dist_exports8 = {};
__export(dist_exports8, {
  Arrow: () => Arrow23,
  Content: () => Content22,
  Portal: () => Portal4,
  Provider: () => Provider,
  Root: () => Root33,
  Tooltip: () => Tooltip,
  TooltipArrow: () => TooltipArrow,
  TooltipContent: () => TooltipContent,
  TooltipPortal: () => TooltipPortal,
  TooltipProvider: () => TooltipProvider,
  TooltipTrigger: () => TooltipTrigger,
  Trigger: () => Trigger,
  createTooltipScope: () => createTooltipScope
});
var React41 = __toESM(require("react"), 1);
var import_jsx_runtime16 = require("react/jsx-runtime"), __defProp29 = Object.defineProperty, __name28 = (target, value) => __defProp29(target, "name", { value, configurable: !0 }), [createTooltipContext, createTooltipScope] = createContextScope("Tooltip", [
  createPopperScope
]), usePopperScope2 = createPopperScope(), PROVIDER_NAME = "TooltipProvider", DEFAULT_DELAY_DURATION = 700, TOOLTIP_OPEN = "tooltip.open", [TooltipProviderContextProvider, useTooltipProviderContext] = createTooltipContext(PROVIDER_NAME), TooltipProvider = /* @__PURE__ */ __name28((props) => {
  let {
    __scopeTooltip,
    delayDuration = DEFAULT_DELAY_DURATION,
    skipDelayDuration = 300,
    disableHoverableContent = !1,
    children
  } = props, isOpenDelayedRef = React41.useRef(!0), isPointerInTransitRef = React41.useRef(!1), skipDelayTimerRef = React41.useRef(0);
  return React41.useEffect(() => {
    let skipDelayTimer = skipDelayTimerRef.current;
    return () => window.clearTimeout(skipDelayTimer);
  }, []), /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
    TooltipProviderContextProvider,
    {
      scope: __scopeTooltip,
      isOpenDelayedRef,
      delayDuration,
      onOpen: React41.useCallback(() => {
        skipDelayDuration <= 0 || (window.clearTimeout(skipDelayTimerRef.current), isOpenDelayedRef.current = !1);
      }, [skipDelayDuration]),
      onClose: React41.useCallback(() => {
        skipDelayDuration <= 0 || (window.clearTimeout(skipDelayTimerRef.current), skipDelayTimerRef.current = window.setTimeout(
          () => isOpenDelayedRef.current = !0,
          skipDelayDuration
        ));
      }, [skipDelayDuration]),
      isPointerInTransitRef,
      onPointerInTransitChange: React41.useCallback((inTransit) => {
        isPointerInTransitRef.current = inTransit;
      }, []),
      disableHoverableContent,
      children
    }
  );
}, "TooltipProvider"), TOOLTIP_NAME = "Tooltip", [TooltipContextProvider, useTooltipContext] = createTooltipContext(TOOLTIP_NAME), Tooltip = /* @__PURE__ */ __name28((props) => {
  let {
    __scopeTooltip,
    children,
    open: openProp,
    defaultOpen,
    onOpenChange,
    disableHoverableContent: disableHoverableContentProp,
    delayDuration: delayDurationProp
  } = props, providerContext = useTooltipProviderContext(TOOLTIP_NAME, props.__scopeTooltip), popperScope = usePopperScope2(__scopeTooltip), [trigger, setTrigger] = React41.useState(null), [contentIdState, setContentId] = React41.useState(void 0), generatedContentId = useId(), openTimerRef = React41.useRef(0), disableHoverableContent = disableHoverableContentProp ?? providerContext.disableHoverableContent, delayDuration = delayDurationProp ?? providerContext.delayDuration, wasOpenDelayedRef = React41.useRef(!1), [open, setOpen] = useControllableState({
    prop: openProp,
    defaultProp: defaultOpen ?? !1,
    onChange: /* @__PURE__ */ __name28((open2) => {
      open2 ? (providerContext.onOpen(), document.dispatchEvent(new CustomEvent(TOOLTIP_OPEN))) : providerContext.onClose(), onOpenChange?.(open2);
    }, "onChange"),
    caller: TOOLTIP_NAME
  }), stateAttribute = React41.useMemo(() => open ? wasOpenDelayedRef.current ? "delayed-open" : "instant-open" : "closed", [open]), handleOpen = React41.useCallback(() => {
    window.clearTimeout(openTimerRef.current), openTimerRef.current = 0, wasOpenDelayedRef.current = !1, setOpen(!0);
  }, [setOpen]), handleClose = React41.useCallback(() => {
    window.clearTimeout(openTimerRef.current), openTimerRef.current = 0, setOpen(!1);
  }, [setOpen]), handleDelayedOpen = React41.useCallback(() => {
    window.clearTimeout(openTimerRef.current), openTimerRef.current = window.setTimeout(() => {
      wasOpenDelayedRef.current = !0, setOpen(!0), openTimerRef.current = 0;
    }, delayDuration);
  }, [delayDuration, setOpen]);
  return React41.useEffect(() => () => {
    openTimerRef.current && (window.clearTimeout(openTimerRef.current), openTimerRef.current = 0);
  }, []), /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(Root2, { ...popperScope, children: /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
    TooltipContextProvider,
    {
      scope: __scopeTooltip,
      contentId: contentIdState ?? generatedContentId,
      setContentId,
      open,
      stateAttribute,
      trigger,
      onTriggerChange: setTrigger,
      onTriggerEnter: React41.useCallback(() => {
        providerContext.isOpenDelayedRef.current ? handleDelayedOpen() : handleOpen();
      }, [providerContext.isOpenDelayedRef, handleDelayedOpen, handleOpen]),
      onTriggerLeave: React41.useCallback(() => {
        disableHoverableContent ? handleClose() : (window.clearTimeout(openTimerRef.current), openTimerRef.current = 0);
      }, [handleClose, disableHoverableContent]),
      onOpen: handleOpen,
      onClose: handleClose,
      disableHoverableContent,
      children
    }
  ) });
}, "Tooltip"), TRIGGER_NAME2 = "TooltipTrigger", TooltipTrigger = /* @__PURE__ */ React41.forwardRef(
  /* @__PURE__ */ __name28(function(props, forwardedRef) {
    let { __scopeTooltip, ...triggerProps } = props, context = useTooltipContext(TRIGGER_NAME2, __scopeTooltip), providerContext = useTooltipProviderContext(TRIGGER_NAME2, __scopeTooltip), popperScope = usePopperScope2(__scopeTooltip), ref = React41.useRef(null), composedRefs = useComposedRefs(forwardedRef, ref, context.onTriggerChange), isPointerDownRef = React41.useRef(!1), hasPointerMoveOpenedRef = React41.useRef(!1), handlePointerUp = React41.useCallback(() => isPointerDownRef.current = !1, []);
    return React41.useEffect(() => () => document.removeEventListener("pointerup", handlePointerUp), [handlePointerUp]), /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(Anchor, { asChild: !0, ...popperScope, children: /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
      Primitive.button,
      {
        "aria-describedby": context.open ? context.contentId : void 0,
        "data-state": context.stateAttribute,
        ...triggerProps,
        ref: composedRefs,
        onPointerMove: composeEventHandlers(props.onPointerMove, (event) => {
          event.pointerType !== "touch" && !hasPointerMoveOpenedRef.current && !providerContext.isPointerInTransitRef.current && (context.onTriggerEnter(), hasPointerMoveOpenedRef.current = !0);
        }),
        onPointerLeave: composeEventHandlers(props.onPointerLeave, () => {
          context.onTriggerLeave(), hasPointerMoveOpenedRef.current = !1;
        }),
        onPointerDown: composeEventHandlers(props.onPointerDown, () => {
          context.open && context.onClose(), isPointerDownRef.current = !0, document.addEventListener("pointerup", handlePointerUp, { once: !0 });
        }),
        onFocus: composeEventHandlers(props.onFocus, () => {
          isPointerDownRef.current || context.onOpen();
        }),
        onBlur: composeEventHandlers(props.onBlur, context.onClose),
        onClick: composeEventHandlers(props.onClick, context.onClose)
      }
    ) });
  }, "TooltipTrigger")
), PORTAL_NAME3 = "TooltipPortal", [PortalProvider3, usePortalContext3] = createTooltipContext(PORTAL_NAME3, {
  forceMount: void 0
}), TooltipPortal = /* @__PURE__ */ __name28((props) => {
  let { __scopeTooltip, forceMount, children, container } = props, context = useTooltipContext(PORTAL_NAME3, __scopeTooltip);
  return /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(PortalProvider3, { scope: __scopeTooltip, forceMount, children: /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(Presence, { present: forceMount || context.open, children: /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(Portal, { asChild: !0, container, children }) }) });
}, "TooltipPortal"), CONTENT_NAME4 = "TooltipContent", TooltipContent = /* @__PURE__ */ React41.forwardRef(
  /* @__PURE__ */ __name28(function(props, forwardedRef) {
    let portalContext = usePortalContext3(CONTENT_NAME4, props.__scopeTooltip), { forceMount = portalContext.forceMount, side = "top", ...contentProps } = props, context = useTooltipContext(CONTENT_NAME4, props.__scopeTooltip);
    return /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(Presence, { present: forceMount || context.open, children: context.disableHoverableContent ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(TooltipContentImpl, { side, ...contentProps, ref: forwardedRef }) : /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(TooltipContentHoverable, { side, ...contentProps, ref: forwardedRef }) });
  }, "TooltipContent")
), TooltipContentHoverable = /* @__PURE__ */ React41.forwardRef(/* @__PURE__ */ __name28(function(props, forwardedRef) {
  let context = useTooltipContext(CONTENT_NAME4, props.__scopeTooltip), providerContext = useTooltipProviderContext(CONTENT_NAME4, props.__scopeTooltip), ref = React41.useRef(null), composedRefs = useComposedRefs(forwardedRef, ref), [pointerGraceArea, setPointerGraceArea] = React41.useState(null), { trigger, onClose } = context, content = ref.current, { onPointerInTransitChange } = providerContext, handleRemoveGraceArea = React41.useCallback(() => {
    setPointerGraceArea(null), onPointerInTransitChange(!1);
  }, [onPointerInTransitChange]), handleCreateGraceArea = React41.useCallback(
    (event, hoverTarget) => {
      let currentTarget = event.currentTarget, exitPoint = { x: event.clientX, y: event.clientY }, exitSide = getExitSideFromRect(exitPoint, currentTarget.getBoundingClientRect()), paddedExitPoints = getPaddedExitPoints(exitPoint, exitSide), hoverTargetPoints = getPointsFromRect(hoverTarget.getBoundingClientRect()), graceArea = getHull([...paddedExitPoints, ...hoverTargetPoints]);
      setPointerGraceArea(graceArea), onPointerInTransitChange(!0);
    },
    [onPointerInTransitChange]
  );
  return React41.useEffect(() => () => handleRemoveGraceArea(), [handleRemoveGraceArea]), React41.useEffect(() => {
    if (trigger && content) {
      let handleTriggerLeave = /* @__PURE__ */ __name28((event) => handleCreateGraceArea(event, content), "handleTriggerLeave"), handleContentLeave = /* @__PURE__ */ __name28((event) => handleCreateGraceArea(event, trigger), "handleContentLeave");
      return trigger.addEventListener("pointerleave", handleTriggerLeave), content.addEventListener("pointerleave", handleContentLeave), () => {
        trigger.removeEventListener("pointerleave", handleTriggerLeave), content.removeEventListener("pointerleave", handleContentLeave);
      };
    }
  }, [trigger, content, handleCreateGraceArea, handleRemoveGraceArea]), React41.useEffect(() => {
    if (pointerGraceArea) {
      let handleTrackPointerGrace = /* @__PURE__ */ __name28((event) => {
        let target = event.target, pointerPosition = { x: event.clientX, y: event.clientY }, hasEnteredTarget = trigger?.contains(target) || content?.contains(target), isPointerOutsideGraceArea = !isPointInPolygon2(pointerPosition, pointerGraceArea);
        hasEnteredTarget ? handleRemoveGraceArea() : isPointerOutsideGraceArea && (handleRemoveGraceArea(), onClose());
      }, "handleTrackPointerGrace");
      return document.addEventListener("pointermove", handleTrackPointerGrace), () => document.removeEventListener("pointermove", handleTrackPointerGrace);
    }
  }, [trigger, content, pointerGraceArea, onClose, handleRemoveGraceArea]), /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(TooltipContentImpl, { ...props, ref: composedRefs });
}, "TooltipContentHoverable")), Slottable = createSlottable("TooltipContent"), TooltipContentImpl = /* @__PURE__ */ React41.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name28(function(props, forwardedRef) {
    let {
      __scopeTooltip,
      children,
      "aria-label": ariaLabel,
      id: idProp,
      onEscapeKeyDown,
      onPointerDownOutside,
      ...contentProps
    } = props, context = useTooltipContext(CONTENT_NAME4, __scopeTooltip), popperScope = usePopperScope2(__scopeTooltip), { onClose } = context;
    React41.useEffect(() => (document.addEventListener(TOOLTIP_OPEN, onClose), () => document.removeEventListener(TOOLTIP_OPEN, onClose)), [onClose]), React41.useEffect(() => {
      if (context.trigger) {
        let handleScroll2 = /* @__PURE__ */ __name28((event) => {
          event.target instanceof Node && event.target.contains(context.trigger) && onClose();
        }, "handleScroll");
        return window.addEventListener("scroll", handleScroll2, { capture: !0 }), () => window.removeEventListener("scroll", handleScroll2, { capture: !0 });
      }
    }, [context.trigger, onClose]);
    let { setContentId } = context;
    return useLayoutEffect2(() => (setContentId(idProp), () => {
      setContentId(void 0);
    }), [idProp, setContentId]), /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
      DismissableLayer,
      {
        asChild: !0,
        disableOutsidePointerEvents: !1,
        onEscapeKeyDown,
        onPointerDownOutside,
        onFocusOutside: (event) => event.preventDefault(),
        onDismiss: onClose,
        children: /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)(
          Content,
          {
            "data-state": context.stateAttribute,
            role: ariaLabel ? void 0 : "tooltip",
            id: ariaLabel ? void 0 : context.contentId,
            ...popperScope,
            ...contentProps,
            ref: forwardedRef,
            style: {
              ...contentProps.style,
              "--radix-tooltip-content-transform-origin": "var(--radix-popper-transform-origin)",
              "--radix-tooltip-content-available-width": "var(--radix-popper-available-width)",
              "--radix-tooltip-content-available-height": "var(--radix-popper-available-height)",
              "--radix-tooltip-trigger-width": "var(--radix-popper-anchor-width)",
              "--radix-tooltip-trigger-height": "var(--radix-popper-anchor-height)"
            },
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(Slottable, { children }),
              ariaLabel ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(Root5, { id: context.contentId, role: "tooltip", children: ariaLabel }) : null
            ]
          }
        )
      }
    );
  }, "TooltipContentImpl")
), TooltipArrow = /* @__PURE__ */ React41.forwardRef(
  /* @__PURE__ */ __name28(function(props, forwardedRef) {
    let { __scopeTooltip, ...arrowProps } = props, popperScope = usePopperScope2(__scopeTooltip);
    return /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(Arrow3, { ...popperScope, ...arrowProps, ref: forwardedRef });
  }, "TooltipArrow")
);
function getExitSideFromRect(point, rect) {
  let top = Math.abs(rect.top - point.y), bottom = Math.abs(rect.bottom - point.y), right = Math.abs(rect.right - point.x), left = Math.abs(rect.left - point.x);
  switch (Math.min(top, bottom, right, left)) {
    case left:
      return "left";
    case right:
      return "right";
    case top:
      return "top";
    case bottom:
      return "bottom";
    default:
      throw new Error("unreachable");
  }
}
__name28(getExitSideFromRect, "getExitSideFromRect");
function getPaddedExitPoints(exitPoint, exitSide, padding2 = 5) {
  let paddedExitPoints = [];
  switch (exitSide) {
    case "top":
      paddedExitPoints.push(
        { x: exitPoint.x - padding2, y: exitPoint.y + padding2 },
        { x: exitPoint.x + padding2, y: exitPoint.y + padding2 }
      );
      break;
    case "bottom":
      paddedExitPoints.push(
        { x: exitPoint.x - padding2, y: exitPoint.y - padding2 },
        { x: exitPoint.x + padding2, y: exitPoint.y - padding2 }
      );
      break;
    case "left":
      paddedExitPoints.push(
        { x: exitPoint.x + padding2, y: exitPoint.y - padding2 },
        { x: exitPoint.x + padding2, y: exitPoint.y + padding2 }
      );
      break;
    case "right":
      paddedExitPoints.push(
        { x: exitPoint.x - padding2, y: exitPoint.y - padding2 },
        { x: exitPoint.x - padding2, y: exitPoint.y + padding2 }
      );
      break;
  }
  return paddedExitPoints;
}
__name28(getPaddedExitPoints, "getPaddedExitPoints");
function getPointsFromRect(rect) {
  let { top, right, bottom, left } = rect;
  return [
    { x: left, y: top },
    { x: right, y: top },
    { x: right, y: bottom },
    { x: left, y: bottom }
  ];
}
__name28(getPointsFromRect, "getPointsFromRect");
function isPointInPolygon2(point, polygon) {
  let { x, y } = point, inside = !1;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    let ii = polygon[i], jj = polygon[j], xi = ii.x, yi = ii.y, xj = jj.x, yj = jj.y;
    yi > y != yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi && (inside = !inside);
  }
  return inside;
}
__name28(isPointInPolygon2, "isPointInPolygon");
function getHull(points) {
  let newPoints = points.slice();
  return newPoints.sort((a, b) => a.x < b.x ? -1 : a.x > b.x ? 1 : a.y < b.y ? -1 : a.y > b.y ? 1 : 0), getHullPresorted(newPoints);
}
__name28(getHull, "getHull");
function getHullPresorted(points) {
  if (points.length <= 1) return points.slice();
  let upperHull = [];
  for (let i = 0; i < points.length; i++) {
    let p = points[i];
    for (; upperHull.length >= 2; ) {
      let q = upperHull[upperHull.length - 1], r = upperHull[upperHull.length - 2];
      if ((q.x - r.x) * (p.y - r.y) >= (q.y - r.y) * (p.x - r.x)) upperHull.pop();
      else break;
    }
    upperHull.push(p);
  }
  upperHull.pop();
  let lowerHull = [];
  for (let i = points.length - 1; i >= 0; i--) {
    let p = points[i];
    for (; lowerHull.length >= 2; ) {
      let q = lowerHull[lowerHull.length - 1], r = lowerHull[lowerHull.length - 2];
      if ((q.x - r.x) * (p.y - r.y) >= (q.y - r.y) * (p.x - r.x)) lowerHull.pop();
      else break;
    }
    lowerHull.push(p);
  }
  return lowerHull.pop(), upperHull.length === 1 && lowerHull.length === 1 && upperHull[0].x === lowerHull[0].x && upperHull[0].y === lowerHull[0].y ? upperHull : upperHull.concat(lowerHull);
}
__name28(getHullPresorted, "getHullPresorted");
var Provider = TooltipProvider, Root33 = Tooltip, Trigger = TooltipTrigger, Portal4 = TooltipPortal, Content22 = TooltipContent, Arrow23 = TooltipArrow;

// node_modules/@hugeicons/core-free-icons/dist/esm/ArrowExpand01Icon.js
var ArrowExpand01Icon = [
  ["path", { d: "M16.4999 3.26621C17.3443 3.25421 20.1408 2.67328 20.7337 3.26621C21.3266 3.85913 20.7457 6.65559 20.7337 7.5M20.5059 3.49097L13.5021 10.4961", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M3.26636 16.5001C3.25436 17.3445 2.67343 20.141 3.26636 20.7339C3.85928 21.3268 6.65574 20.7459 7.50015 20.7339M10.502 13.4976L3.49824 20.5027", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/ArrowLeft01Icon.js
var ArrowLeft01Icon = [
  ["path", { d: "M15 6C15 6 9.00001 10.4189 9 12C8.99999 13.5812 15 18 15 18", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/ArrowRight01Icon.js
var ArrowRight01Icon = [
  ["path", { d: "M9.00005 6C9.00005 6 15 10.4189 15 12C15 13.5812 9 18 9 18", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/AudioLinesIcon.js
var AudioLinesIcon = [
  ["path", { d: "M12 3V21", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M8 7V17", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M4 11V13", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "2" }],
  ["path", { d: "M16 7V17", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "3" }],
  ["path", { d: "M20 11V13", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "4" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/BubbleChatIcon.js
var BubbleChatIcon = [
  ["path", { d: "M12 21.5C17.2467 21.5 21.5 17.2467 21.5 12C21.5 6.75329 17.2467 2.5 12 2.5C6.75329 2.5 2.5 6.75329 2.5 12C2.5 13.3377 2.66372 14.5604 3.1189 15.6954C3.81756 17.4374 3.68195 18.9241 2.5 20.5C3.86146 21.1644 5.86811 21.1419 7 20.0725C8.45323 20.9748 10.1636 21.5 12 21.5Z", stroke: "currentColor", strokeLinecap: "square", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M12.2 12.0002H12M7.69961 11.9999H7.49961M16.6996 11.9999H16.4996M12.4 12.0002C12.4 12.2212 12.2209 12.4002 12 12.4002C11.7791 12.4002 11.6 12.2212 11.6 12.0002C11.6 11.7793 11.7791 11.6002 12 11.6002C12.2209 11.6002 12.4 11.7793 12.4 12.0002ZM7.89961 11.9999C7.89961 12.2208 7.72052 12.3999 7.49961 12.3999C7.2787 12.3999 7.09961 12.2208 7.09961 11.9999C7.09961 11.7789 7.2787 11.5999 7.49961 11.5999C7.72052 11.5999 7.89961 11.7789 7.89961 11.9999ZM16.8996 11.9999C16.8996 12.2208 16.7205 12.3999 16.4996 12.3999C16.2787 12.3999 16.0996 12.2208 16.0996 11.9999C16.0996 11.7789 16.2787 11.5999 16.4996 11.5999C16.7205 11.5999 16.8996 11.7789 16.8996 11.9999Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/CallEnd01Icon.js
var CallEnd01Icon = [
  ["path", { d: "M4.68608 11.8562L8.27241 8.91997C9.09363 8.24762 9.50425 7.91144 9.62686 7.43546C9.74948 6.95947 9.55244 6.46656 9.15837 5.48073L9.08964 5.30881C8.56427 3.99453 8.30159 3.33739 7.73035 3.09241C7.15911 2.84743 6.50239 3.11029 5.18896 3.636L4.23135 4.0193C3.61206 4.26718 3.30241 4.39112 3.12904 4.67831C2.95567 4.96549 2.98711 5.26856 3.05001 5.8747C3.24604 7.76391 3.81427 10.0987 4.68608 11.8562ZM4.68608 11.8562C6.28944 15.0883 8.91961 17.7202 12.1496 19.3246M12.1496 19.3246L15.0839 15.7359C15.7558 14.9141 16.0918 14.5033 16.5674 14.3806C17.0431 14.2579 17.5357 14.455 18.5209 14.8494L18.6927 14.9181C20.0061 15.4438 20.6628 15.7067 20.9076 16.2783C21.1525 16.8499 20.8898 17.5071 20.3644 18.8214L19.9814 19.7796C19.7356 20.3944 19.6127 20.7018 19.3199 20.8753C19.0271 21.0487 18.7278 21.0123 18.1292 20.9393C16.3678 20.7246 13.8433 20.1658 12.1496 19.3246Z", stroke: "currentColor", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M21 3L16 8M21 8L16 3", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/CallIcon.js
var CallIcon = [
  ["path", { d: "M4.68608 11.8562L8.27241 8.91997C9.09363 8.24762 9.50425 7.91144 9.62686 7.43546C9.74948 6.95947 9.55244 6.46656 9.15837 5.48073L9.08964 5.30881C8.56427 3.99453 8.30159 3.33739 7.73035 3.09241C7.15911 2.84743 6.50239 3.11029 5.18896 3.636L4.23135 4.0193C3.61206 4.26718 3.30241 4.39112 3.12904 4.67831C2.95567 4.96549 2.98711 5.26856 3.05001 5.8747C3.24604 7.76391 3.81427 10.0987 4.68608 11.8562ZM4.68608 11.8562C6.28944 15.0883 8.91961 17.7202 12.1496 19.3246M12.1496 19.3246L15.0839 15.7359C15.7558 14.9141 16.0918 14.5033 16.5674 14.3806C17.0431 14.2579 17.5357 14.455 18.5209 14.8494L18.6927 14.9181C20.0061 15.4438 20.6628 15.7067 20.9076 16.2783C21.1525 16.8499 20.8898 17.5071 20.3644 18.8214L19.9814 19.7796C19.7356 20.3944 19.6127 20.7018 19.3199 20.8753C19.0271 21.0487 18.7278 21.0123 18.1292 20.9393C16.3678 20.7246 13.8433 20.1658 12.1496 19.3246Z", stroke: "currentColor", strokeWidth: "1.5", key: "0" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/Cancel01Icon.js
var Cancel01Icon = [
  ["path", { d: "M18.9991 19L5 5.00098", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M19 5L5.00092 18.999", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/DeepseekIcon.js
var DeepseekIcon = [
  ["path", { d: "M20.7251 6.16595C19.5974 6.16595 18.9538 6.95202 18.9538 6.95202C18.7384 5.92858 18.095 5.6278 17.3608 5.28691C16.8965 5.07135 16.702 4.59085 16.6387 4.2437C16.6146 4.11149 16.5055 4.00308 16.3711 4.00308C16.237 4.00308 16.1093 4.05921 16.0445 4.17662C15.9059 4.42748 15.6911 4.97621 15.672 5.98711C15.6435 7.48962 16.8825 8.64855 17.5056 9.04019C17.4415 9.41048 17.216 9.98242 17.1112 10.2221C16.7962 10.1096 15.9376 9.74732 15.2402 8.98763C14.2834 7.94536 13.5027 7.20684 12.4854 6.4845C11.4681 5.76216 12.1483 4.90154 12.5757 4.69688C13.003 4.49221 12.678 4.28196 11.6125 4.31808C10.7602 4.34697 9.54607 4.84808 9.04556 5.09502C8.53523 4.93292 7.47442 4.90065 7.00781 4.90478C2.42529 4.90478 1.0006 8.98014 1.0006 11.0006C1.0006 17.0868 5.87378 20.0006 9.37378 20.0006C13.3324 20.0006 14.7193 18.3865 14.7193 18.3865C14.8826 18.4882 15.4787 18.7032 16.5574 18.749C17.9058 18.8062 18.4082 18.4246 18.4464 18.1321C18.4845 17.8395 18.2683 17.7314 18.0775 17.6423C17.8867 17.5533 17.5878 17.3816 17.0217 17.1971C16.5689 17.0496 16.3652 16.889 16.3199 16.8272C19.0501 14.3553 19.5503 10.8921 19.473 9.4203C21.5848 9.33823 22.4164 7.93216 22.69 7.22092C22.9696 6.49381 23.1441 5.50412 22.8541 5.27981C22.6221 5.10036 22.4281 5.31649 22.3601 5.44699C21.9885 5.84344 21.7159 6.16595 20.7251 6.16595Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M11.9998 10.5684C11.9998 10.5684 12.8758 10.2982 13.6446 10.823C14.6861 11.5338 14.9998 12.4988 14.9998 12.4988", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M13.5 16.4987C13.5 16.4987 12.4587 15.9918 10.8957 13.9604C9.01763 11.5195 7.24873 8.88553 3.52945 9.7468C3.52945 9.7468 3.50015 14.9979 8.50002 16.4987", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "2" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/EarIcon.js
var EarIcon = [
  ["path", { d: "M6.07692 18C6.07692 20.2091 7.226 22 9.30769 22C11.3894 22 13.0769 20.5 13.6154 18C13.8736 16.8013 14.4026 16.0767 15.2308 15.5C17.3846 14 19 11.6923 19 9C19 5.13401 15.866 2 12 2C8.13401 2 5 5.13401 5 9", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M9 15C10.385 15 11.5078 13.9926 11.5078 12.75C11.5078 11.5074 10.385 10.5 9 10.5C9 8.48311 9.46383 6 12.0094 6C13.7998 6 14.8496 7.37416 15 9.15", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/FullScreenIcon.js
var FullScreenIcon = [
  ["path", { d: "M15.5 21C16.8956 21 17.5933 21 18.1611 20.8278C19.4395 20.44 20.44 19.4395 20.8278 18.1611C21 17.5933 21 16.8956 21 15.5M21 8.5C21 7.10444 21 6.40666 20.8278 5.83886C20.44 4.56046 19.4395 3.56004 18.1611 3.17224C17.5933 3 16.8956 3 15.5 3M8.5 21C7.10444 21 6.40666 21 5.83886 20.8278C4.56046 20.44 3.56004 19.4395 3.17224 18.1611C3 17.5933 3 16.8956 3 15.5M3 8.5C3 7.10444 3 6.40666 3.17224 5.83886C3.56004 4.56046 4.56046 3.56004 5.83886 3.17224C6.40666 3 7.10444 3 8.5 3", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/Mic01Icon.js
var Mic01Icon = [
  ["path", { d: "M7 6.5C7 4.01472 9.01472 2 11.5 2C13.9853 2 16 4.01472 16 6.5V11.5C16 13.9853 13.9853 16 11.5 16C9.01472 16 7 13.9853 7 11.5V6.5Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M11.5 19H11.0828C7.57267 19 4.57706 16.4623 4 13M11.5 19H11.9172C15.4273 19 18.4229 16.4623 19 13M11.5 19V22", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/MicOff01Icon.js
var MicOff01Icon = [
  ["path", { d: "M8.1572 4.1572C8.94761 2.86349 10.373 2 12 2C14.4853 2 16.5 4.01472 16.5 6.5V11.5C16.5 11.8111 16.4684 12.1149 16.4083 12.4083M7.5 7.5V11.5C7.5 13.9853 9.51472 16 12 16C13.1154 16 14.136 15.5942 14.9222 14.9222", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M2 2L22 22", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M12 19H11.5828C8.07267 19 5.07706 16.4623 4.5 13M12 19H12.4172C14.2325 19 15.9102 18.3213 17.1869 17.1869M12 19V22M19.5 13C19.3878 13.6733 19.1841 14.3116 18.903 14.903", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "2" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/MinimizeScreenIcon.js
var MinimizeScreenIcon = [
  ["path", { d: "M11.4333 16.0659L8.6912 15.9658C8.28365 15.951 7.96094 15.6163 7.96094 15.2084L7.96094 12.5936M13.4609 10.5659L8.41716 15.5843", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M22 7C22 8.8856 22 9.8284 21.4142 10.4142C20.8284 11 19.8856 11 18 11H17C15.1144 11 14.1716 11 13.5858 10.4142C13 9.8284 13 8.8856 13 7L13 6C13 4.1144 13 3.1716 13.5858 2.5858C14.1716 2 15.1144 2 17 2L18 2C19.8856 2 20.8284 2 21.4142 2.5858C22 3.1716 22 4.1144 22 6V7Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M22 15.5V13.5M10 22H14M2 10L2 14M10.5 2L8.5 2M21.9401 18.5C21.7861 19.5656 21.4865 20.321 20.9037 20.9038C20.321 21.4865 19.5656 21.7861 18.5 21.9401M5.5 21.9401C4.4344 21.7861 3.679 21.4865 3.0963 20.9037C2.5135 20.321 2.2139 19.5656 2.0599 18.5M2.0599 5.5C2.2139 4.4344 2.5135 3.679 3.0963 3.0963C3.679 2.5135 4.4344 2.2139 5.5 2.0599", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "2" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/Moon02Icon.js
var Moon02Icon = [
  ["path", { d: "M21.5 14.0784C20.3003 14.7189 18.9301 15.0821 17.4751 15.0821C12.7491 15.0821 8.91792 11.2509 8.91792 6.52485C8.91792 5.06986 9.28105 3.69968 9.92163 2.5C5.66765 3.49698 2.5 7.31513 2.5 11.8731C2.5 17.1899 6.8101 21.5 12.1269 21.5C16.6849 21.5 20.503 18.3324 21.5 14.0784Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/MoreHorizontalIcon.js
var MoreHorizontalIcon = [
  ["path", { d: "M6.00449 12.5V12M18.0045 12.5V12M12.0045 12.5V12M7.00449 12.5C7.00449 11.9477 6.55677 11.5 6.00449 11.5C5.4522 11.5 5.00449 11.9477 5.00449 12.5C5.00449 13.0523 5.4522 13.5 6.00449 13.5C6.55677 13.5 7.00449 13.0523 7.00449 12.5ZM19.0045 12.5C19.0045 11.9477 18.5568 11.5 18.0045 11.5C17.4522 11.5 17.0045 11.9477 17.0045 12.5C17.0045 13.0523 17.4522 13.5 18.0045 13.5C18.5568 13.5 19.0045 13.0523 19.0045 12.5ZM13.0045 12.5C13.0045 11.9477 12.5568 11.5 12.0045 11.5C11.4522 11.5 11.0045 11.9477 11.0045 12.5C11.0045 13.0523 11.4522 13.5 12.0045 13.5C12.5568 13.5 13.0045 13.0523 13.0045 12.5Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/PodcastIcon.js
var PodcastIcon = [
  ["path", { d: "M4.51555 17C3.55827 15.5699 3 13.8501 3 12C3 7.02944 7.02944 3 12 3C16.9706 3 21 7.02944 21 12C21 13.8501 20.4417 15.5699 19.4845 17", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M12 16C10.3431 16 9 14.6569 9 13V11C9 9.34315 10.3431 8 12 8C13.6569 8 15 9.34315 15 11V13C15 14.6569 13.6569 16 12 16Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M12 16L12 20", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "2" }],
  ["path", { d: "M12 19L10 21H14L12 19Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "3" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/Refresh01Icon.js
var Refresh01Icon = [
  ["path", { d: "M20.4879 15C19.2524 18.4956 15.9187 21 12 21C7.02943 21 3 16.9706 3 12C3 7.02943 7.02943 3 12 3C15.7292 3 18.9286 5.26806 20.2941 8.5", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M15 9H18C19.4142 9 20.1213 9 20.5607 8.56066C21 8.12132 21 7.41421 21 6V3", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/RefreshIcon.js
var RefreshIcon = [
  ["path", { d: "M20.0092 2V5.13219C20.0092 5.42605 19.6418 5.55908 19.4537 5.33333C17.6226 3.2875 14.9617 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22C17.5228 22 22 17.5228 22 12", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/Tick02Icon.js
var Tick02Icon = [
  ["path", { d: "M5 14L8.5 17.5L19 6.5", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/UserCircleIcon.js
var UserCircleIcon = [
  ["path", { d: "M18.4984 19.1511C17.3377 17.4018 15.2947 16.2009 12.9313 16.0569L11.9984 16C11.6652 16.0083 11.3547 16.0194 11.0617 16.0325C8.71722 16.1376 6.66598 17.3796 5.5 19.1511", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M14.9961 10C14.9961 11.6569 13.6529 13 11.9961 13C10.3392 13 8.99609 11.6569 8.99609 10C8.99609 8.34315 10.3392 7 11.9961 7C13.6529 7 14.9961 8.34315 14.9961 10Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C17.5228 2 22 6.47715 22 12Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "2" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/VolumeMute01Icon.js
var VolumeMute01Icon = [
  ["path", { d: "M18 14.8135V9.18646C18 6.04126 18 4.46866 17.074 4.0773C16.1481 3.68593 15.0583 4.79793 12.8787 7.02192C11.7499 8.17365 11.1059 8.42869 9.5 8.42869C8.3879 8.42869 7.02749 8.28131 6.33706 9.33566C6 9.85038 6 10.5669 6 12C6 13.4331 6 14.1496 6.33706 14.6643C7.02749 15.7187 8.3879 15.5713 9.5 15.5713C11.106 15.5713 11.7499 15.8264 12.8787 16.9781C15.0583 19.2021 16.1481 20.3141 17.074 19.9227C18 19.5313 18 17.9587 18 14.8135Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// packages/dsh-call/visual/client.source.js
var import_react_dom2 = require("react-dom");

// packages/dsh-call/dsh/tooltip.js
var import_react7 = __toESM(require("react"), 1);
var h3 = import_react7.default.createElement, timing = { delayDuration: 150, skipDelayDuration: 500, disableHoverableContent: !0 }, Grouped = (0, import_react7.createContext)(!1), FloatSurface = (0, import_react7.createContext)(null);
function useFloatClass(className) {
  let surface = (0, import_react7.useContext)(FloatSurface);
  if (!surface) return { className };
  let { container: _container, ...props } = surface;
  return { ...props, className: className + " " + surface.className };
}
var useFloatContainer = () => (0, import_react7.useContext)(FloatSurface)?.container ?? void 0;
function TipProvider({ children }) {
  return h3(dist_exports8.Provider, timing, h3(Grouped.Provider, { value: !0 }, children));
}
function Tip({ text: text2, off = !1, children }) {
  let collisionPadding = useCollisionPadding(), grouped = (0, import_react7.useContext)(Grouped), surface = useFloatClass("dsh-call-tip"), container = useFloatContainer();
  if (!text2) return children;
  let tip = h3(
    dist_exports8.Root,
    off ? { open: !1 } : null,
    h3(dist_exports8.Trigger, { asChild: !0 }, children),
    h3(dist_exports8.Portal, { container }, h3(dist_exports8.Content, { ...surface, side: "top", sideOffset: 8, collisionPadding }, text2))
  );
  return grouped ? tip : h3(dist_exports8.Provider, timing, tip);
}

// packages/dsh-call/dsh/voice-phase.js
function voicePhase(state) {
  return state.phase !== "active" ? "off" : state.attention !== "conversation" ? "standby" : state.activity === "answerStart" || state.activity === "answering" ? "speaking" : state.activity === "thinking" || state.activity === "llmOutput" ? "thinking" : "listening";
}
function phaseLabel(state) {
  if (state.connectionUnavailable) return "\u65E0\u6CD5\u8FDE\u63A5\u672C\u673A\u8BED\u97F3\u670D\u52A1";
  if (state.phase === "idle") return "\u8BED\u97F3\u5DF2\u5173\u95ED";
  if (state.phase !== "active") return state.stage;
  if (state.micOff) return "\u9EA6\u514B\u98CE\u5DF2\u5173\u95ED";
  if (state.inputWarning) return state.inputWarning;
  if (state.attentionChanging) return state.attention === "listening" ? "\u6B63\u5728\u5173\u95ED\u4E91\u7AEF\u8FDE\u63A5" : "\u6B63\u5728\u8FDE\u63A5\u8BED\u97F3";
  let name = state.wake?.names?.[0];
  return { standby: name ? "\u8BF4\u300C".concat(name, "\u300D\u5524\u9192") : "\u8BF4\u5524\u9192\u8BCD", listening: "\u6B63\u5728\u542C", thinking: "\u6B63\u5728\u60F3", speaking: "\u6B63\u5728\u8BF4" }[voicePhase(state)];
}
var voiceLevel = (state) => state.phase === "active" && !state.micOff ? Math.min(1, (state.localLevel || 0) * 5) : 0, voiceBusy = (state) => !["idle", "active"].includes(state.phase) || state.attentionChanging === !0 || state.routeSwitching === !0 || state.connectionUnavailable === !0;

// packages/dsh-call/visual/styles.js
var CSS2 = "\n.eva-icon{display:block;width:20px;height:20px;flex:none}\n.eva-character-slot{position:relative;width:100%;height:100%;pointer-events:none}\n.eva-character-slot .eva-canvas{pointer-events:auto;clip-path:var(--eva-hit-region,inset(50%));cursor:grab}\n.eva-character-slot .eva-canvas:active{cursor:grabbing}\n.eva-floating-status{position:absolute;inset:0;z-index:1;display:flex;align-items:center;justify-content:center;pointer-events:none;font:12px/1.5 system-ui,sans-serif;color:var(--call-fg)}\n.eva-floating-status button{pointer-events:auto;border-radius:var(--sdsh-radius-action,var(--dsw-radius-sm,8px))!important;padding:8px 12px;background:var(--call-bg)}\n.eva-dialog-backdrop{position:fixed;inset:0;background:var(--dsw-alias-bg-layer-1,#f6f5f2);z-index:2147483040}\n.eva-dialog{position:fixed;inset:0;z-index:2147483050;outline:none;overflow:hidden;animation:eva-enter .24s ease both}\n.eva-sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap}\n\n.eva-experience,.eva-float{\n  --eva-fg:#34465c;--eva-muted:#5f7189;--eva-paper:#f8fafc;\n  --eva-surface:#ffffff;--eva-line:color-mix(in srgb,var(--eva-fg) 10%,transparent);--eva-wash:color-mix(in srgb,var(--eva-fg) 7%,transparent);--eva-wash-strong:color-mix(in srgb,var(--eva-fg) 12%,transparent);\n  --eva-glass:color-mix(in srgb,var(--eva-surface) 55%,transparent);--eva-glass-filter:blur(30px) saturate(1.6);--eva-danger:var(--dsw-alias-state-error,#b94050);\n  --eva-ease:cubic-bezier(.2,.8,.2,1);\n  color:var(--eva-fg);font:14px/1.5 'Avenir Next','PingFang SC','Microsoft YaHei',sans-serif;color-scheme:light;\n}\n:is(.eva-experience,.eva-float)[data-theme=dark]{\n  --eva-fg:#eeeae3;--eva-muted:#b6b1a8;--eva-paper:color-mix(in srgb,var(--eva-environment) 6%,#191b20);\n  --eva-surface:#26292f;--eva-line:color-mix(in srgb,var(--eva-fg) 9%,transparent);--eva-glass:color-mix(in srgb,var(--eva-surface) 45%,transparent);--eva-danger:#ff9a8f;color-scheme:dark;\n}\n/* What the scene floats into the page (menus, tips) and the dock inside it take the scene's colours. */\n.eva-float:is(.dsh-call-menu,.dsh-call-tip),.eva-dock.dsh-call-surface{--call-bg:var(--eva-surface);--call-fg:var(--eva-fg);--call-dim:var(--eva-muted);--call-line:var(--eva-line);--call-accent:var(--eva-accent);--call-danger:var(--eva-danger);--call-wash:var(--eva-wash);z-index:2147483100}\n.eva-experience{position:absolute;inset:0;--eva-chat-width:clamp(380px,32vw,460px);--eva-stage-reserve:0px;--eva-center:calc((100% - var(--eva-stage-reserve))/2);background:var(--eva-paper);isolation:isolate;overflow:hidden;transition:background .4s ease}\n.eva-experience[data-chat=true]{--eva-stage-reserve:calc(var(--eva-chat-width) + 40px)}\n.eva-experience *{box-sizing:border-box}\n.eva-experience button{font:inherit;color:inherit;cursor:pointer;border:0;background:none;padding:0}\n.eva-experience button:disabled{opacity:.4;cursor:not-allowed}\n.eva-experience :focus-visible{outline:none}\n\n/* The room: one light behind the character, in the colour its skin brings. */\n.eva-scene{position:absolute;inset:0;z-index:-2;pointer-events:none;background:radial-gradient(60% 55% at var(--eva-center) 46%,color-mix(in srgb,var(--eva-environment) 34%,transparent),transparent 70%);opacity:.9}\n.eva-experience[data-theme=dark] .eva-scene{opacity:.4}\n/* The room under the character holds the pedestal, two lines of caption and the dock; it grows with the window as the pedestal does. */\n.eva-stage-host{position:absolute;inset:0;padding:84px var(--eva-stage-reserve) calc(150px + 7.5dvh) 0;transition:padding .5s var(--eva-ease)}\n.eva-canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;outline:none}\n\n/* The pedestal: the light the character stands on shows who is speaking. It lies under her feet, behind the canvas. */\n.eva-pedestal{position:absolute;z-index:-1;left:var(--eva-foot-x,50%);top:var(--eva-foot-y,70%);width:calc(var(--eva-figure-width,280px)*1.15);aspect-ratio:5/1;transform:translate(-50%,-56%);pointer-events:none;opacity:0;transition:opacity .4s ease}\n.eva-experience[data-stage=ready] .eva-pedestal{opacity:1}\n.eva-pedestal i{position:absolute;inset:0;border-radius:50%}\n.eva-pedestal-disc{background:radial-gradient(closest-side,color-mix(in srgb,var(--eva-accent) 38%,transparent),color-mix(in srgb,var(--eva-accent) 12%,transparent) 58%,transparent);opacity:.45;transition:opacity .4s ease}\n.eva-pedestal-rim{background:radial-gradient(closest-side,transparent 90%,color-mix(in srgb,var(--eva-accent) 46%,transparent) 95%,transparent);opacity:.7}\n.eva-pedestal-shadow{inset:38% 34% 30%!important;background:radial-gradient(closest-side,#000,transparent);opacity:.22}\n/* A ripple is a soft band, not a drawn line. */\n.eva-pedestal-ring{background:radial-gradient(closest-side,transparent 82%,color-mix(in srgb,var(--eva-accent) 60%,transparent) 92%,transparent);opacity:0}\n.eva-experience[data-phase=off] .eva-pedestal-disc{opacity:.18}\n.eva-experience[data-phase=off] .eva-pedestal-rim{opacity:.3}\n.eva-experience[data-phase=listening] .eva-pedestal-disc{opacity:.7}\n.eva-experience[data-phase=listening] .eva-pedestal-ring-a{opacity:calc(.2 + var(--eva-level,0)*.7);transform:scale(calc(.58 + var(--eva-level,0)*.26));transition:transform .14s linear,opacity .14s linear}\n.eva-experience[data-phase=thinking] .eva-pedestal-disc{animation:eva-think 1.8s ease-in-out infinite}\n.eva-experience[data-phase=speaking] .eva-pedestal-disc{opacity:.85}\n.eva-experience[data-phase=speaking] .eva-pedestal-ring{animation:eva-ripple 2.4s cubic-bezier(.2,.6,.3,1) infinite}\n.eva-experience[data-phase=speaking] .eva-pedestal-ring-b{animation-delay:.8s}\n.eva-experience[data-phase=speaking] .eva-pedestal-ring-c{animation-delay:1.6s}\n@keyframes eva-think{50%{opacity:.2}}\n@keyframes eva-ripple{0%{opacity:.75;transform:scale(.4)}100%{opacity:0;transform:scale(1)}}\n\n.eva-corner{position:absolute;z-index:3;top:20px;display:flex;padding:4px;border:1px solid var(--eva-line);border-radius:999px;background:var(--eva-glass);-webkit-backdrop-filter:var(--eva-glass-filter);backdrop-filter:var(--eva-glass-filter)}\n.eva-corner-start{left:20px}.eva-corner-end{right:calc(20px + var(--eva-stage-reserve));transition:right .5s var(--eva-ease)}\n.eva-back{display:flex;align-items:center;gap:6px;height:40px;padding:0 16px 0 10px!important;border-radius:999px;font-size:13px!important;transition:background .16s}\n.eva-back:hover{background:var(--eva-wash)}.eva-back .eva-icon{width:18px;height:18px}\n.eva-button{display:grid;place-items:center;flex:none;width:40px;height:40px;border-radius:50%;transition:background .16s,transform .12s}\n.eva-button:hover:not(:disabled){background:var(--eva-wash)}.eva-button:active:not(:disabled){transform:scale(.94)}\n\n.eva-caption{position:absolute;z-index:2;left:var(--eva-center);top:min(calc(var(--eva-foot-y,70%) + var(--eva-figure-width,280px)*.115 + 10px),calc(100% - 92px - 3.2em));transform:translateX(-50%);width:min(560px,calc(100% - var(--eva-stage-reserve) - 48px));max-height:3.2em;display:flex;flex-direction:column-reverse;overflow:hidden;text-align:center;font-size:17px;line-height:1.6;white-space:pre-wrap;overflow-wrap:anywhere;pointer-events:none;-webkit-mask-image:linear-gradient(transparent,#000 1.1em);mask-image:linear-gradient(transparent,#000 1.1em);transition:left .5s var(--eva-ease),opacity .3s ease}\n.eva-caption[data-on=false]{opacity:0}\n.eva-caption-who{color:var(--eva-muted)}\n.eva-dock{position:absolute;z-index:4;left:var(--eva-center);bottom:max(28px,env(safe-area-inset-bottom));transform:translateX(-50%);transition:left .5s var(--eva-ease)}\n.eva-attribution{position:absolute;bottom:12px;left:20px;font-size:10px;color:var(--eva-muted);pointer-events:none}\n\n/* The chat: Vora's own conversation, drawn by Assistant, in a panel the scene makes room for. */\n.eva-chat-panel{position:absolute;z-index:3;top:20px;right:20px;bottom:20px;width:var(--eva-chat-width);display:flex;border:1px solid var(--eva-line);border-radius:20px;background:var(--eva-surface);overflow:hidden;transform-origin:100% 100%;animation:eva-chat-in .42s var(--eva-ease)}\n.eva-chat-panel[data-state=closed]{pointer-events:none;animation:eva-chat-out .18s cubic-bezier(.4,0,1,1) forwards}\n@keyframes eva-chat-in{from{opacity:0;transform:translateX(32px) scale(.96)}}\n@keyframes eva-chat-out{to{opacity:0;transform:translateX(32px) scale(.96)}}\n.eva-chat-missing{margin:auto;padding:24px;color:var(--eva-muted);font-size:13px;text-align:center}\n.eva-model-status{position:absolute;top:40%;left:var(--eva-center);transform:translate(-50%,-50%);padding:16px 22px;border:1px solid var(--eva-line);border-radius:var(--vora-radius-card,var(--dsw-radius-lg));background:var(--eva-surface);color:var(--eva-muted);max-width:300px;z-index:2;text-align:center}\n.eva-model-status button{display:block;margin:12px auto 0;border-radius:999px;background:var(--eva-wash);padding:7px 14px}\n.eva-toast{position:absolute;left:var(--eva-center);top:76px;transform:translateX(-50%);max-width:min(80%,520px);border:1px solid var(--eva-line);background:var(--eva-surface);color:var(--eva-danger);padding:10px 18px;border-radius:var(--vora-radius-card,var(--dsw-radius-lg));z-index:7;font-size:13px}\n.eva-toast button{color:inherit;text-decoration:underline;margin-left:12px}\n\n@keyframes eva-enter{from{opacity:0}to{opacity:1}}\n@media(max-width:820px){\n  .eva-experience[data-chat=true]{--eva-stage-reserve:0px}\n  .eva-chat-panel{left:12px;right:12px;top:auto;bottom:96px;width:auto;height:min(62dvh,560px)}\n  .eva-experience[data-chat=true] .eva-caption{opacity:0}\n}\n@media(max-width:600px){.eva-corner{top:12px}.eva-corner-start{left:12px}.eva-corner-end{right:12px}.eva-attribution{display:none}.eva-caption{font-size:15px}.eva-stage-host{padding-top:72px}}\n@media(max-height:500px){.eva-stage-host{padding-top:64px}.eva-attribution{display:none}}\n@media(prefers-reduced-motion:reduce){.eva-experience,.eva-experience *{animation-duration:.01s!important;animation-iteration-count:1!important;transition-duration:.01s!important}}\n@supports not (backdrop-filter:blur(1px)){.eva-experience,.eva-float{--eva-glass:var(--eva-surface)}}\n@media(prefers-reduced-transparency:reduce){.eva-experience,.eva-float{--eva-glass:var(--eva-surface);--eva-glass-filter:none}}\n@media(forced-colors:active){.eva-experience,.eva-float{--eva-paper:Canvas;--eva-fg:CanvasText;--eva-muted:CanvasText;--eva-accent:LinkText;--eva-line:ButtonText;--eva-surface:Canvas;--eva-glass:Canvas;--eva-glass-filter:none}.eva-scene,.eva-pedestal{display:none}}\n";

// packages/dsh-call/visual/icons.js
var import_react9 = __toESM(require("react"), 1);

// node_modules/@hugeicons/react/dist/esm/HugeiconsIcon.js
var import_react8 = require("react"), defaultAttributes = {
  xmlns: "http://www.w3.org/2000/svg",
  width: 24,
  height: 24,
  viewBox: "0 0 24 24",
  fill: "none"
}, HugeiconsIcon = (0, import_react8.forwardRef)(({ color = "currentColor", size: size4 = 24, strokeWidth, absoluteStrokeWidth = !1, className = "", altIcon, showAlt = !1, icon: icon3, primaryColor, secondaryColor, disableSecondaryOpacity = !1, ...rest }, ref) => {
  let calculatedStrokeWidth = strokeWidth !== void 0 ? absoluteStrokeWidth ? Number(strokeWidth) * 24 / Number(size4) : strokeWidth : void 0, strokeProps = calculatedStrokeWidth !== void 0 ? {
    strokeWidth: calculatedStrokeWidth,
    stroke: "currentColor"
  } : {}, elementProps = {
    ref,
    ...defaultAttributes,
    width: size4,
    height: size4,
    color: primaryColor || color,
    className,
    ...strokeProps,
    ...rest
  }, svgChildren = [...showAlt && altIcon ? altIcon : icon3].sort(([, a], [, b]) => {
    let hasOpacityA = a.opacity !== void 0;
    return b.opacity !== void 0 ? 1 : hasOpacityA ? -1 : 0;
  }).map(([tag, attrs]) => {
    let isSecondaryPath = attrs.opacity !== void 0, pathOpacity = isSecondaryPath && !disableSecondaryOpacity ? attrs.opacity : void 0, fillProps = secondaryColor ? {
      ...attrs.stroke !== void 0 ? {
        stroke: isSecondaryPath ? secondaryColor : primaryColor || color
      } : {
        fill: isSecondaryPath ? secondaryColor : primaryColor || color
      }
    } : {};
    return (0, import_react8.createElement)(tag, {
      ...attrs,
      ...strokeProps,
      ...fillProps,
      opacity: pathOpacity,
      key: attrs.key
    });
  });
  return (0, import_react8.createElement)("svg", elementProps, svgChildren);
});
HugeiconsIcon.displayName = "HugeiconsIcon";

// packages/dsh-call/visual/icons.js
var shapes = { back: ArrowLeft01Icon, immersive: FullScreenIcon, exit: MinimizeScreenIcon };
function icon(name, props = {}) {
  return import_react9.default.createElement(HugeiconsIcon, { icon: shapes[name], size: 20, strokeWidth: 1.7, className: "eva-icon", "aria-hidden": !0, ...props });
}

// packages/dsh-call/visual/scene-theme.js
function sceneTheme(preset, theme) {
  let dark = theme === "dark", palette = preset.palette;
  return {
    "data-theme": dark ? "dark" : "light",
    style: {
      "--eva-accent": dark ? palette.night : palette.accent,
      "--eva-environment": palette.environment,
      "--eva-secondary": palette.secondary
    }
  };
}

// packages/dsh-call/visual/client.source.js
var inject = ["slots", "connection", "remote", "remote.session", "sessions", "callPresentation"], h4 = import_react11.default.createElement, BASE = "/dsh-call-visual/assets/", Button = import_react11.default.forwardRef(function({ name, label, onClick, active, disabled, className = "", children, ...props }, ref) {
  return h4(Tip, { text: label }, h4("button", { ref, type: "button", className: "eva-button " + className, "aria-label": label, "aria-pressed": active, onClick, disabled, ...props }, icon(name), children));
});
function createRuntimeLoader() {
  let scripts = /* @__PURE__ */ new Set(), pending, disposed = !1;
  function script(file, ready) {
    return ready() ? Promise.resolve() : new Promise((resolve, reject) => {
      let node = document.createElement("script"), timer = setTimeout(() => finish(new Error("\u89D2\u8272\u5F15\u64CE\u52A0\u8F7D\u8D85\u65F6\uFF0C\u8BF7\u91CD\u8BD5")), 2e4), finish = (error) => {
        clearTimeout(timer), node.onload = node.onerror = null, error ? (node.remove(), scripts.delete(node), reject(error)) : resolve();
      };
      node.src = BASE + file, node.onload = () => finish(ready() ? null : new Error("\u89D2\u8272\u5F15\u64CE\u672A\u80FD\u521D\u59CB\u5316")), node.onerror = () => finish(new Error("\u65E0\u6CD5\u52A0\u8F7D\u89D2\u8272\u5F15\u64CE\uFF0C\u8BF7\u68C0\u67E5\u63D2\u4EF6\u5B89\u88C5")), node.cancel = () => finish(new Error("\u684C\u5BA0\u63D2\u4EF6\u5DF2\u5173\u95ED")), scripts.add(node), document.head.appendChild(node);
    });
  }
  return {
    load() {
      return disposed ? Promise.reject(new Error("\u684C\u5BA0\u63D2\u4EF6\u5DF2\u5173\u95ED")) : (pending || (pending = (async () => {
        if (disposed) throw new Error("\u684C\u5BA0\u63D2\u4EF6\u5DF2\u5173\u95ED");
        return await script("renderer.js", () => !!window.EVAImmersiveRenderer?.createStage), window.EVAImmersiveRenderer;
      })().catch((error) => {
        throw pending = null, error;
      })), pending);
    },
    dispose() {
      disposed = !0;
      for (let node of scripts)
        node.cancel?.(), node.remove();
      scripts.clear();
    }
  };
}
function Stage({ host, presentation, runtime, voice, view, controller, retry, manifest, modelBase, updateView, setStatus, setError, onActivate }) {
  let canvas = (0, import_react11.useRef)(null), current = (0, import_react11.useRef)({ voice, view, updateView, presentation, onActivate });
  return canvas.current || (canvas.current = document.createElement("canvas")), current.current = { voice, view, updateView, presentation, onActivate }, (0, import_react11.useEffect)(() => {
    let node = canvas.current;
    node.className = "eva-canvas", node.setAttribute("role", "img");
    let keys = (event) => {
      if (current.current.presentation !== "immersive") return;
      let direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
      if (!direction) return;
      event.preventDefault();
      let step = event.shiftKey ? 5 : 1, value = current.current.view;
      current.current.updateView({ x: Math.max(-45, Math.min(45, value.x + direction[0] * step)), y: Math.max(-40, Math.min(40, value.y + direction[1] * step)) });
    };
    return node.addEventListener("keydown", keys), () => {
      node.removeEventListener("keydown", keys), node.remove();
    };
  }, []), (0, import_react11.useEffect)(() => {
    let node = canvas.current;
    return node.tabIndex = presentation === "immersive" ? 0 : -1, node.setAttribute("aria-label", presentation === "immersive" ? "Vora \u5168\u8EAB\u7ACB\u7ED8\uFF0C\u53EF\u62D6\u52A8\u4EBA\u7269\u8C03\u6574\u4F4D\u7F6E\uFF0C\u65B9\u5411\u952E\u5FAE\u8C03" : "Vora \u60AC\u6D6E\u89D2\u8272\uFF0C\u5355\u51FB\u4E92\u52A8\uFF0C\u53CC\u51FB\u8FDB\u5165\u6C89\u6D78\u4F53\u9A8C\uFF0C\u62D6\u52A8\u79FB\u52A8\u52A9\u624B"), host && host.appendChild(node), () => {
      node.parentNode === host && node.remove();
    };
  }, [host, presentation]), (0, import_react11.useEffect)(() => {
    if (!manifest) return;
    let gone = !1, stage, abort = new AbortController();
    return setStatus("loading"), setError(""), runtime.load().then((engine) => {
      if (!gone)
        return engine.createStage({
          canvas: canvas.current,
          assetBase: modelBase,
          manifest,
          signal: abort.signal,
          getVoiceState: () => current.current.voice,
          getSettings: () => ({ ...current.current.view, presentation: current.current.presentation }),
          onPositionChange: (position) => {
            !gone && current.current.presentation === "immersive" && current.current.updateView(position);
          },
          onActivate: () => {
            !gone && current.current.presentation === "floating" && current.current.onActivate?.();
          },
          onStatus: (value) => {
            gone || setStatus(value);
          },
          onError: (error) => {
            gone || (setStatus("error"), setError(error.message || String(error)));
          },
          onMetrics: (metrics) => {
            if (gone || !canvas.current) return;
            for (let [key, value] of Object.entries(metrics)) (typeof value == "number" || typeof value == "string" || typeof value == "boolean") && (canvas.current.dataset[key] = String(value));
            let scene = current.current.presentation === "immersive" && Number.isFinite(metrics.footX) ? canvas.current.closest(".eva-experience") : null;
            scene && (scene.style.setProperty("--eva-foot-x", metrics.footX + "px"), scene.style.setProperty("--eva-foot-y", metrics.footY + "px"), scene.style.setProperty("--eva-figure-width", metrics.figureWidth + "px"));
          }
        });
    }).then((value) => {
      value && (stage = value, gone ? stage.dispose() : (controller.current = stage, stage.setView?.({ ...current.current.view, presentation: current.current.presentation })));
    }).catch((error) => {
      gone || (setStatus("error"), setError(error.message || String(error)));
    }), () => {
      gone = !0, abort.abort(), stage?.dispose(), controller.current === stage && (controller.current = null);
    };
  }, [runtime, retry, manifest, modelBase, presentation]), (0, import_react11.useEffect)(() => {
    controller.current?.setView?.({ ...view, presentation });
  }, [view, presentation, controller]), null;
}
var NO_CHAT = { subscribe: () => () => {
}, getSnapshot: () => null };
function createChatSource() {
  let service = NO_CHAT, release = () => {
  }, listeners2 = /* @__PURE__ */ new Set(), notify = () => {
    for (let listener of listeners2) listener();
  };
  return {
    use(next) {
      release(), service = next, release = next.subscribe(notify), notify();
    },
    subscribe: (listener) => (listeners2.add(listener), () => listeners2.delete(listener)),
    getSnapshot: () => service.getSnapshot()
  };
}
function Experience({ voiceApi, ctx, runtime, chatService = NO_CHAT, close, open = !0, characterHost = null, onStatus = () => {
}, trigger, onActivate }) {
  let [immersiveHost, setImmersiveHost] = (0, import_react11.useState)(null), [sceneNode, setSceneNode] = (0, import_react11.useState)(null), voice = (0, import_react11.useSyncExternalStore)(voiceApi.subscribe, voiceApi.getSnapshot), display = (0, import_react11.useSyncExternalStore)(ctx.callPresentation.subscribe, ctx.callPresentation.snapshot), view = display.view, [chatVisible, setChatVisible] = (0, import_react11.useState)(!1), EvaChat = (0, import_react11.useSyncExternalStore)(chatService.subscribe, chatService.getSnapshot), [error, setError] = (0, import_react11.useState)(""), [dismissedError, setDismissedError] = (0, import_react11.useState)(""), [renderError, setRenderError] = (0, import_react11.useState)(""), [status, setStatus] = (0, import_react11.useState)("loading"), [retry, setRetry] = (0, import_react11.useState)(0), [loadedModel, setLoadedModel] = (0, import_react11.useState)(null), [mainId, setMainId] = (0, import_react11.useState)(voice.sessionId || null), controller = (0, import_react11.useRef)(null), mounted = (0, import_react11.useRef)(!0), preset = skinOf(view.model), modelBase = BASE + preset.base, manifest = loadedModel?.id === preset.id ? loadedModel.manifest : null, sessionId = voice.sessionId || mainId, updateView = (patch) => ctx.callPresentation.set({ view: patch }).catch((e) => setError(e.message)), active = voice.phase === "active", transcript = useLiveTranscript(voice), caption = active && voice.attention === "conversation" ? transcript : "", mine = caption.startsWith("\u6211\uFF1A"), words = caption.replace(/^(我|助理)：/, ""), invoke = async (task) => {
    try {
      setError(""), await task();
    } catch (e) {
      mounted.current && setError(e.message || String(e));
    }
  };
  (0, import_react11.useEffect)(() => {
    onStatus(status);
  }, [status, onStatus]), (0, import_react11.useEffect)(() => (mounted.current = !0, () => {
    mounted.current = !1;
  }), []), (0, import_react11.useEffect)(() => {
    let abort = new AbortController();
    return setLoadedModel(null), setStatus("loading"), setRenderError(""), fetch(BASE + preset.manifest, { signal: abort.signal }).then((res) => {
      if (!res.ok) throw new Error("\u89D2\u8272\u8D44\u6E90\u672A\u5B89\u88C5\u5B8C\u6574");
      return res.json();
    }).then((value) => skinManifest(preset, value)).then((value) => {
      abort.signal.aborted || setLoadedModel({ id: preset.id, manifest: value });
    }).catch((e) => {
      abort.signal.aborted || (setLoadedModel(null), setStatus("error"), setRenderError(e.message));
    }), () => {
      abort.abort();
    };
  }, [retry, preset.id]), (0, import_react11.useEffect)(() => {
    let abort = new AbortController();
    return (async () => {
      if (!document.hidden)
        try {
          let result = await ctx.connection.rpc.call("/dsh-assistant", "status", {}, abort.signal);
          abort.signal.aborted || setMainId(result.ok && result.value.enabled ? result.value.sessionId : null);
        } catch {
        }
    })(), () => {
      abort.abort();
    };
  }, [ctx]);
  let returnMain = () => {
    if (close(), sessionId) {
      let navigation = ctx.get("uiWorkspace");
      navigation ? navigation.openSession(sessionId) : ctx.sessions.open(sessionId);
    } else voiceApi.openMain();
  }, theme = sceneTheme(preset, view.theme), surface = { className: "eva-float", ...theme, container: sceneNode }, look = { model: view.model, onModel: (model) => updateView({ model }), scale: view.scale, onScale: (scale) => updateView({ scale }), minScale: 0.5, maxScale: 1.8 }, entries = [
    { id: "reset", label: "\u590D\u4F4D\u4EBA\u7269", icon: Refresh01Icon, onSelect: () => updateView({ x: DEFAULT_VIEW.x, y: 0, scale: 1 }) },
    { id: "theme", label: "\u6DF1\u8272\u573A\u666F", icon: Moon02Icon, checked: view.theme === "dark", onSelect: () => updateView({ theme: view.theme === "dark" ? "light" : "dark" }) },
    ...voice.phase === "idle" ? [] : [{ id: "stop", label: "\u5173\u95ED\u8BED\u97F3", icon: CallEnd01Icon, danger: !0, onSelect: () => invoke(() => voiceApi.stop()) }]
  ], content = h4(
    "div",
    { ref: setSceneNode, className: "eva-experience", ...theme, style: { ...theme.style, "--eva-level": voiceLevel(voice) }, "data-chat": chatVisible, "data-stage": status, "data-model": preset.id, "data-phase": voicePhase(voice) },
    h4("div", { className: "eva-scene", "aria-hidden": !0 }),
    h4("div", { className: "eva-pedestal", "aria-hidden": !0 }, h4("i", { className: "eva-pedestal-disc" }), h4("i", { className: "eva-pedestal-rim" }), h4("i", { className: "eva-pedestal-shadow" }), ...["a", "b", "c"].map((name) => h4("i", { key: name, className: "eva-pedestal-ring eva-pedestal-ring-" + name }))),
    h4("div", { className: "eva-stage-host", ref: setImmersiveHost }),
    h4("div", { className: "eva-corner eva-corner-start" }, h4("button", { type: "button", className: "eva-back", onClick: returnMain }, icon("back"), "\u4E3B\u4F1A\u8BDD")),
    h4("div", { className: "eva-corner eva-corner-end" }, h4(Button, { name: "exit", label: "\u9000\u51FA\u6C89\u6D78\u754C\u9762", onClick: close })),
    (status === "loading" || renderError) && h4("div", { className: "eva-model-status", role: renderError ? "alert" : "status" }, renderError || "\u6B63\u5728\u52A0\u8F7D " + preset.name + "\u2026", renderError && h4("button", { onClick: () => setRetry((n) => n + 1) }, "\u91CD\u65B0\u52A0\u8F7D\u89D2\u8272")),
    h4(dist_exports3.Root, { present: chatVisible }, h4(
      "section",
      { id: "eva-chat-panel", className: "eva-chat-panel", "data-state": chatVisible ? "open" : "closed", "aria-label": "\u4E0E Vora \u7684\u804A\u5929" },
      EvaChat ? h4(EvaChat) : h4("p", { className: "eva-chat-missing" }, "\u542F\u7528\u4E2A\u4EBA\u52A9\u7406\u63D2\u4EF6\u540E\uFF0C\u8FD9\u91CC\u662F\u548C Vora \u7684\u804A\u5929")
    )),
    h4("div", { className: "eva-caption", role: "status", "aria-live": "off", "data-on": !!caption }, h4("div", null, mine && h4("span", { className: "eva-caption-who" }, "\u6211\u3000"), words)),
    h4("div", { className: "eva-dock dsh-call-surface" }, h4(voiceApi.Dock, { surface, look, entries, chatOpen: chatVisible, onChat: () => setChatVisible((visible) => !visible), chatId: "eva-chat-panel" })),
    (error || voice.error && voice.error !== dismissedError) && h4("div", { className: "eva-toast", role: "alert" }, error || voice.error, h4("button", { onClick: () => {
      setError(""), setDismissedError(voice.error);
    } }, "\u5173\u95ED")),
    h4("span", { className: "eva-attribution" }, preset.credit)
  );
  return h4(
    FloatSurface.Provider,
    { value: surface },
    display.companion?.characterEnabled !== !1 && (open || characterHost) && h4(Stage, { key: preset.id + ":" + retry, host: open ? immersiveHost : characterHost, presentation: open ? "immersive" : "floating", runtime, voice, view, controller, retry, manifest, modelBase, updateView, setStatus, setError: setRenderError, onActivate }),
    !open && characterHost && (0, import_react_dom2.createPortal)(h4(
      "div",
      { className: "eva-floating-status", "data-stage": status },
      status === "loading" && h4("span", { role: "status" }, "\u52A0\u8F7D\u89D2\u8272\u2026"),
      renderError && h4(Tip, { text: renderError }, h4("button", { type: "button", onClick: () => setRetry((n) => n + 1) }, "\u91CD\u65B0\u52A0\u8F7D\u89D2\u8272"))
    ), characterHost),
    h4(dist_exports6.Root, { open, onOpenChange: (value) => {
      value || close();
    } }, h4(
      dist_exports6.Portal,
      null,
      h4(dist_exports6.Overlay, { className: "eva-dialog-backdrop" }),
      h4(
        dist_exports6.Content,
        {
          className: "eva-dialog",
          "aria-describedby": void 0,
          onEscapeKeyDown: (event) => {
            let modal = event.target.closest?.("dialog[open]");
            modal && (event.preventDefault(), modal.requestClose());
          },
          // The scene itself takes focus: no control is lit, and Esc still closes it.
          onOpenAutoFocus: (event) => {
            event.preventDefault(), event.currentTarget.focus();
          },
          onCloseAutoFocus: (event) => {
            event.preventDefault(), trigger?.current?.isConnected && trigger.current.focus();
          }
        },
        h4(dist_exports6.Title, { className: "eva-sr-only" }, "Vora \u7CBE\u7075"),
        content
      )
    ))
  );
}
function apply(ctx) {
  let runtime = createRuntimeLoader();
  ctx.effect(() => {
    let style = document.createElement("style");
    return style.dataset.plugin = "dsh-call-scene", style.textContent = CSS2, document.head.appendChild(style), () => {
      runtime.dispose(), style.remove();
    };
  });
  let chat = createChatSource();
  ctx.inject(["assistantEvaChat"], (scope) => {
    scope.assistantEvaChat.version === 1 && (chat.use(scope.assistantEvaChat), scope.effect(() => () => chat.use(NO_CHAT)));
  }), ctx.inject(["dshCallVisual"], (scope) => {
    let voiceApi = scope.dshCallVisual;
    if (voiceApi.version !== 3 || typeof voiceApi.Dock != "function") return;
    let state = { open: !1, host: null, status: "loading" }, listeners2 = /* @__PURE__ */ new Set(), trigger = { current: null }, update = (patch) => {
      if (!Object.entries(patch).every(([key, value]) => state[key] === value)) {
        state = { ...state, ...patch };
        for (let fn of listeners2) fn();
      }
    }, setHost = (host) => update({ host }), setStatus = (status) => update({ status }), close = () => {
      update({ open: !1 }), ctx.callPresentation.setImmersive(!1).catch(() => {
      });
    }, activate = async () => {
      try {
        await ctx.callPresentation.setImmersive(!0), update({ open: !0 });
      } catch (error) {
        console.error("[dsh-call scene]", error);
      }
    };
    scope.effect(() => ctx.callPresentation.onOpen(() => update({ open: !0 })));
    let subscribe3 = (fn) => (listeners2.add(fn), () => listeners2.delete(fn)), snapshot2 = () => state;
    function Entry({ Button: Button3 }) {
      let { open } = (0, import_react11.useSyncExternalStore)(subscribe3, snapshot2);
      return h4(Button3, { ref: trigger, label: "\u5F00\u542F Vora \u7CBE\u7075", "aria-expanded": open, onClick: activate }, icon("immersive"));
    }
    function Character({ onStatus }) {
      let { status, open } = (0, import_react11.useSyncExternalStore)(subscribe3, snapshot2), display = (0, import_react11.useSyncExternalStore)(ctx.callPresentation.subscribe, ctx.callPresentation.snapshot);
      return (0, import_react11.useEffect)(() => {
        onStatus(status);
      }, [status, onStatus]), display.companion?.characterEnabled === !1 ? h4("span", { className: "dsh-call-character-fallback", onPointerDown: (event) => {
        event.button === 0 && (event.currentTarget.setPointerCapture(event.pointerId), event.preventDefault());
      }, onDoubleClick: activate }, "Vora") : h4("div", { className: "eva-character-slot", ref: setHost, "data-stage": status, "aria-hidden": open || void 0 });
    }
    function Overlay() {
      let { open, host } = (0, import_react11.useSyncExternalStore)(subscribe3, snapshot2), display = (0, import_react11.useSyncExternalStore)(ctx.callPresentation.subscribe, ctx.callPresentation.snapshot);
      return h4(Experience, { voiceApi, ctx, runtime, chatService: chat, close, open, characterHost: display.companion?.phase === "running" ? null : host, onStatus: setStatus, trigger, onActivate: activate });
    }
    scope.slots.inject("dsh-call.character", function* () {
      yield scope.slots.register({ name: "dsh-call.character", id: "dsh-call-scene", priority: 0 }, Character);
    }), scope.slots.inject("dsh-call.actions", function* () {
      yield scope.slots.register({ name: "dsh-call.actions", id: "dsh-call-scene", order: 0 }, Entry);
    }), scope.slots.inject("shell.overlay", function* () {
      yield scope.slots.register({ name: "shell.overlay", id: "dsh-call-scene", order: 1100 }, Overlay);
    }), scope.effect(() => () => {
      close(), listeners2.clear();
    });
  });
}

// packages/dsh-call/dsh/client.source.js
var import_react20 = __toESM(require("react"), 1), import_react_dom3 = require("react-dom");

// packages/dsh-call/dsh/voice-remote.js
var VoiceRemote = class {
  constructor(rpc) {
    this.rpc = rpc, this.listeners = /* @__PURE__ */ new Set(), this.disposed = !1, this.run = null, this.pageReady = !1, this.bootstrapInstance = null, this.state = { phase: "idle", attention: "conversation", error: "", microphoneId: "", microphoneName: "", localLevel: 0, remoteLevel: 0, tasks: [], taskCounts: { active: 0, pendingNotification: 0 }, local: !0 }, this.ready = this.attach().catch((error) => this.update({ error: error.message, connectionUnavailable: !0 })), this.timer = setInterval(() => this.poll(), 250);
  }
  subscribe = (fn) => (this.listeners.add(fn), () => this.listeners.delete(fn));
  snapshot = () => this.state;
  update(patch) {
    this.state = { ...this.state, ...patch };
    for (let fn of this.listeners) fn();
  }
  valid(run) {
    return !!(run && this.run === run && !this.disposed && !run.canceled && this.surfaceOwned);
  }
  async attach() {
    if (this.attaching) return this.attaching;
    this.attaching = this.attachSurface();
    try {
      await this.attaching;
    } finally {
      this.attaching = null;
    }
  }
  async attachSurface() {
    let result = await this.rpc("voice/attach", {});
    if (this.disposed) {
      await this.rpc("voice/detach", { surfaceId: result.surfaceId });
      return;
    }
    this.surfaceId = result.surfaceId, this.instanceId = result.instanceId, this.snapshotSequence = 0, this.bootstrapRetryAt = 0, this.apply(result);
  }
  apply(result) {
    if (this.disposed || result.instanceId !== this.instanceId || result.snapshotSequence <= this.snapshotSequence) return;
    this.snapshotSequence = result.snapshotSequence;
    let info = result.run;
    this.run && (!info || this.run.info.callId !== info.callId) && (this.run.canceled = !0, this.run = null), info && (this.run ? (this.run.info = info, this.run.round = info.round) : this.run = { info, round: info.round, canceled: !1 }), this.surfaceOwned = result.surfaceOwned, this.update({ ...result.state, connectionUnavailable: !1 }), this.ensureListening();
  }
  async poll() {
    if (!(this.polling || this.disposed || this.attaching)) {
      this.polling = !0;
      try {
        if (!this.surfaceId) {
          await this.attach();
          return;
        }
        let result = await this.rpc("voice/state", { surfaceId: this.surfaceId });
        result.instanceId !== this.instanceId || result.surfaceAvailable ? await this.attach() : this.apply(result);
      } catch (error) {
        this.disposed || this.update({ error: error.message, connectionUnavailable: !0 });
      } finally {
        this.polling = !1;
      }
    }
  }
  async command(endpoint, payload = {}) {
    if (await this.ready, !this.disposed)
      try {
        let result = await this.rpc(endpoint, { ...payload, surfaceId: this.surfaceId });
        return result?.state && this.apply(result), result;
      } catch (error) {
        throw this.update({ error: error.message }), error;
      }
  }
  setPageReady(ready) {
    this.pageReady = ready, this.ensureListening();
  }
  async ensureListening() {
    if (!this.pageReady || !this.instanceId || this.disposed || this.ensuring || Date.now() < (this.bootstrapRetryAt || 0) || this.bootstrapInstance === this.instanceId) return;
    let instance = this.instanceId, revision = this.bootstrapRevision || 0;
    this.bootstrapInstance = instance, this.ensuring = !0;
    try {
      let result = await this.rpc("voice/ensure-listening", { surfaceId: this.surfaceId });
      if (this.disposed || this.instanceId !== instance || (this.bootstrapRevision || 0) !== revision) return;
      result.deferred && (this.bootstrapInstance = null, this.bootstrapRetryAt = Date.now() + 1e3), this.apply(result);
    } catch (error) {
      !this.disposed && this.instanceId === instance && (this.bootstrapRevision || 0) === revision && this.update({ error: error.message });
    } finally {
      this.ensuring = !1;
    }
  }
  start(attention = "conversation") {
    return this.command("voice/start", { attention }).catch(() => {
    });
  }
  stop() {
    return this.bootstrapRevision = (this.bootstrapRevision || 0) + 1, this.bootstrapInstance = this.instanceId, this.command("voice/stop").catch(() => {
    });
  }
  setAttention(attention) {
    return this.command("voice/attention", { attention }).catch(() => {
    });
  }
  mute() {
    return this.command("voice/mute").catch(() => {
    });
  }
  mic() {
    return this.command("voice/microphone").catch(() => {
    });
  }
  resumeAudio() {
    return this.command("voice/resume");
  }
  selectMicrophone(deviceId) {
    return this.command("voice/select-microphone", { deviceId });
  }
  inputDevices() {
    return this.command("voice/devices");
  }
  control(action, payload = {}) {
    return this.command("voice/control", { ...payload, action });
  }
  async dispose() {
    this.disposed || (this.disposed = !0, clearInterval(this.timer), this.listeners.clear(), this.surfaceId && await this.rpc("voice/detach", { surfaceId: this.surfaceId }).catch(() => {
    }));
  }
};

// packages/dsh-call/dsh/capsule.js
var import_react14 = __toESM(require("react"), 1);

// packages/dsh-call/dsh/controls.js
var import_react12 = __toESM(require("react"), 1);
var h5 = import_react12.default.createElement, icons = {
  voice: AudioLinesIcon,
  close: Cancel01Icon,
  listen: EarIcon,
  mic: Mic01Icon,
  micOff: MicOff01Icon
}, CallButton = import_react12.default.forwardRef(function({ label, title = label, tipOff = !1, kind, children, className = "", pressed, ...props }, ref) {
  return h5(Tip, { text: title, off: tipOff }, h5(
    "button",
    { ref, type: "button", className: "dsh-call-control " + className, "aria-label": label, "aria-pressed": pressed, ...props },
    children || h5(HugeiconsIcon, { icon: icons[kind], size: 14, "aria-hidden": !0 })
  ));
});

// packages/dsh-call/dsh/capsule.js
var h6 = import_react14.default.createElement, MIN_SCALE = 0.5, MAX_SCALE = 2, icon2 = (value) => h6(HugeiconsIcon, { icon: value, size: 15, "aria-hidden": !0, className: "dsh-call-menu-icon" });
function clampCharacterScale(value) {
  return Math.round(Math.max(MIN_SCALE, Math.min(MAX_SCALE, value)) * 100) / 100;
}
var devices = { list: null, error: "", reading: null, listeners: /* @__PURE__ */ new Set() };
function readDevices(client) {
  devices.reading ??= client.inputDevices().then((list) => {
    devices.list = list, devices.error = "";
  }, () => {
    devices.error = "\u8BFB\u4E0D\u5230\u8FD9\u53F0\u7535\u8111\u7684\u9EA6\u514B\u98CE";
  }).finally(() => {
    devices.reading = null;
    for (let listener of devices.listeners) listener();
  });
}
var watchDevices = (listener) => (devices.listeners.add(listener), () => devices.listeners.delete(listener)), deviceList = () => devices.list, deviceError = () => devices.error;
function useRowHighlight() {
  let bar = (0, import_react14.useRef)(null), move = (row2) => {
    let node = bar.current;
    if (!node) return;
    if (!row2) {
      node.dataset.on = "false";
      return;
    }
    let place = () => {
      node.style.transform = "translateY(".concat(row2.offsetTop, "px)"), node.style.height = row2.offsetHeight + "px";
    };
    node.dataset.on === "true" ? place() : (node.style.transition = "none", place(), node.getBoundingClientRect(), node.style.transition = ""), node.dataset.on = "true";
  }, rows = (list) => [...list.querySelectorAll("[data-row]:not([data-disabled])")];
  return {
    bar,
    list: {
      onPointerMove: (event) => {
        let nearest = null, distance = 1 / 0;
        for (let row2 of rows(event.currentTarget)) {
          let box = row2.getBoundingClientRect(), gap = Math.max(box.top - event.clientY, event.clientY - box.bottom, 0);
          gap < distance && (nearest = row2, distance = gap);
        }
        move(nearest);
      },
      onPointerLeave: (event) => move(event.currentTarget.querySelector("[data-row][data-state=open]")),
      onFocus: (event) => move(event.target.closest("[data-row]"))
    }
  };
}
var MenuList = import_react14.default.forwardRef(function({ Content: Content3, className = "", children, ...props }, ref) {
  let highlight = useRowHighlight(), collisionPadding = useCollisionPadding(), surface = useFloatClass("dsh-call-menu " + className);
  return h6(
    Content3,
    { ref, ...surface, collisionPadding, ...highlight.list, ...props },
    h6("div", { ref: highlight.bar, className: "dsh-call-menu-highlight", "aria-hidden": !0 }),
    children
  );
});
function MenuPortal2({ children }) {
  return h6(dist_exports4.Portal, { container: useFloatContainer() }, children);
}
var row = { "data-row": "", className: "dsh-call-menu-row" };
function SubMenu({ onOpen, children }) {
  let [open, setOpen] = (0, import_react14.useState)(!1);
  return h6(dist_exports4.Sub, { open, onOpenChange: (next) => {
    setOpen(next), next && onOpen?.();
  } }, children);
}
var mark = () => h6(dist_exports4.ItemIndicator, { className: "dsh-call-menu-mark" }, icon2(Tick02Icon));
function DeviceMenu({ state, client }) {
  let list = (0, import_react14.useSyncExternalStore)(watchDevices, deviceList, deviceList), error = (0, import_react14.useSyncExternalStore)(watchDevices, deviceError, deviceError), [failure, setFailure] = (0, import_react14.useState)(""), run = (action) => {
    setFailure(""), action().catch((problem) => setFailure(problem.message));
  }, level = state.phase === "active" && !state.micOff ? Math.min(1, (state.localLevel || 0) * 5) : 0;
  return h6(
    SubMenu,
    { onOpen: () => readDevices(client) },
    h6(dist_exports4.SubTrigger, row, icon2(PodcastIcon), h6("span", { className: "dsh-call-menu-name" }, "\u8F93\u5165\u8BBE\u5907"), icon2(ArrowRight01Icon)),
    h6(MenuPortal2, null, h6(
      MenuList,
      { Content: dist_exports4.SubContent, className: "dsh-call-menu-devices", sideOffset: 6, alignOffset: -5 },
      h6(
        dist_exports4.RadioGroup,
        { className: "dsh-call-menu-group", value: state.microphoneId || "", onValueChange: (deviceId) => run(() => client.selectMicrophone(deviceId)) },
        h6(dist_exports4.RadioItem, { ...row, value: "", onSelect: (event) => event.preventDefault() }, h6("span", { className: "dsh-call-menu-name" }, "\u7CFB\u7EDF\u9ED8\u8BA4"), mark()),
        list ? list.map((device, index2) => h6(dist_exports4.RadioItem, { ...row, key: device.deviceId, value: device.deviceId, onSelect: (event) => event.preventDefault() }, h6("span", { className: "dsh-call-menu-name" }, device.label || "\u9EA6\u514B\u98CE ".concat(index2 + 1)), mark())) : !error && [0, 1].map((index2) => h6("div", { key: index2, className: "dsh-call-menu-skeleton", "aria-hidden": !0 }))
      ),
      h6("div", { className: "dsh-call-menu-meter", role: "meter", "aria-label": "\u8F93\u5165\u97F3\u91CF", "aria-valuemin": 0, "aria-valuemax": 1, "aria-valuenow": Number(level.toFixed(2)) }, h6("span", { style: { transform: "scaleX(".concat(level, ")") } })),
      (failure || error || state.inputWarning) && h6("p", { className: "dsh-call-menu-note", role: failure || error ? "alert" : "status" }, failure || error || state.inputWarning),
      state.phase === "active" && h6(dist_exports4.Item, { ...row, onSelect: (event) => {
        event.preventDefault(), run(() => client.resumeAudio());
      } }, icon2(RefreshIcon), h6("span", { className: "dsh-call-menu-name" }, "\u91CD\u65B0\u8FDE\u63A5"))
    ))
  );
}
function LookMenu({ model, onModel, assetBase }) {
  return h6(
    SubMenu,
    null,
    h6(dist_exports4.SubTrigger, row, icon2(UserCircleIcon), h6("span", { className: "dsh-call-menu-name" }, "\u4EBA\u7269\u5F62\u8C61"), icon2(ArrowRight01Icon)),
    h6(MenuPortal2, null, h6(
      MenuList,
      { Content: dist_exports4.SubContent, sideOffset: 6, alignOffset: -5 },
      h6(
        dist_exports4.RadioGroup,
        { className: "dsh-call-menu-group", value: skinOf(model).id, onValueChange: onModel },
        SKINS.map((entry) => h6(
          dist_exports4.RadioItem,
          { ...row, key: entry.id, value: entry.id, onSelect: (event) => event.preventDefault() },
          h6("img", { className: "dsh-call-menu-look", alt: "", src: assetBase + entry.preview }),
          h6("span", { className: "dsh-call-menu-name" }, entry.name),
          mark()
        ))
      )
    ))
  );
}
function ScaleRow({ scale, onScale, minScale = MIN_SCALE, maxScale = MAX_SCALE }) {
  let clamp3 = (value) => Math.round(Math.max(minScale, Math.min(maxScale, value)) * 100) / 100, percent = Math.round(clamp3(scale) * 100);
  return h6(
    "div",
    { className: "dsh-call-menu-row dsh-call-menu-scale" },
    icon2(ArrowExpand01Icon),
    h6("span", { className: "dsh-call-menu-name" }, "\u4EBA\u7269\u5927\u5C0F"),
    h6(
      dist_exports7.Root,
      { className: "dsh-call-slider", min: minScale * 100, max: maxScale * 100, step: 5, value: [percent], onValueChange: ([value]) => onScale(clamp3(value / 100)) },
      h6(dist_exports7.Track, { className: "dsh-call-slider-track" }, h6(dist_exports7.Range, { className: "dsh-call-slider-range" })),
      h6(dist_exports7.Thumb, { className: "dsh-call-slider-thumb", "aria-label": "\u4EBA\u7269\u5927\u5C0F", "aria-valuetext": percent + "%" })
    ),
    h6("span", { className: "dsh-call-menu-value" }, percent + "%")
  );
}
function MenuRows({ state, client, look, entries, assetBase, mute = !0 }) {
  let active = state.phase === "active", busy = voiceBusy(state), plain = entries.filter((entry) => !entry.danger), danger = entries.filter((entry) => entry.danger), command = (entry) => entry.checked === void 0 ? h6(dist_exports4.Item, { ...row, key: entry.id, "data-danger": entry.danger || void 0, onSelect: entry.onSelect }, icon2(entry.icon), h6("span", { className: "dsh-call-menu-name" }, entry.label)) : h6(dist_exports4.CheckboxItem, { ...row, key: entry.id, checked: entry.checked, onCheckedChange: entry.onSelect, onSelect: (event) => event.preventDefault() }, icon2(entry.icon), h6("span", { className: "dsh-call-menu-name" }, entry.label), mark());
  return h6(
    import_react14.default.Fragment,
    null,
    mute && h6(dist_exports4.CheckboxItem, { ...row, checked: state.muted === !0, disabled: !active || busy, onCheckedChange: () => client.mute(), onSelect: (event) => event.preventDefault() }, icon2(VolumeMute01Icon), h6("span", { className: "dsh-call-menu-name" }, "\u9759\u97F3\u64AD\u62A5"), mark()),
    h6(DeviceMenu, { state, client }),
    h6(LookMenu, { ...look, assetBase }),
    h6(ScaleRow, look),
    plain.length > 0 && h6(dist_exports4.Separator, { className: "dsh-call-menu-separator" }),
    plain.map(command),
    danger.length > 0 && h6(dist_exports4.Separator, { className: "dsh-call-menu-separator" }),
    danger.map(command)
  );
}
function CallCapsule({ state, client, menuOpen, onMenuOpenChange, look, clearance = 10, entries = [], actions = null, assetBase = "/dsh-call-visual/assets/" }) {
  let opened = (0, import_react14.useRef)(clearance), trigger = (0, import_react14.useRef)(null);
  menuOpen || (opened.current = clearance);
  let autoListen = state.autoListen === !0, active = state.phase === "active", started = state.phase !== "idle", listening = active && state.attention === "listening", busy = voiceBusy(state), warm = (0, import_react14.useCallback)(() => readDevices(client), [client]);
  return (0, import_react14.useEffect)(() => {
    menuOpen && warm();
  }, [menuOpen, warm]), h6(TipProvider, null, h6(
    dist_exports4.Root,
    { open: menuOpen, onOpenChange: onMenuOpenChange, modal: !1 },
    h6(dist_exports4.Anchor, { asChild: !0 }, h6(
      "div",
      { className: "dsh-call-controls dsh-call-capsule", "data-menu": menuOpen ? "open" : "closed", role: "group", "aria-label": "\u8BED\u97F3\u63A7\u5236" },
      !autoListen && h6(CallButton, { label: started ? active ? "\u7ED3\u675F\u901A\u8BDD" : "\u53D6\u6D88\u8FDE\u63A5" : "\u5F00\u59CB\u901A\u8BDD", kind: started ? "close" : "voice", className: started ? "dsh-call-end" : "", disabled: state.phase === "stopping" || state.connectionUnavailable, onClick: () => started ? client.stop() : client.start("conversation") }),
      (autoListen || started) && h6(
        import_react14.default.Fragment,
        null,
        h6(CallButton, { label: listening ? "\u8FDB\u5165\u8FDE\u7EED\u5BF9\u8BDD" : active ? "\u56DE\u5230\u8046\u542C\u6A21\u5F0F" : "\u91CD\u8BD5\u672C\u5730\u8046\u542C", title: listening ? state.micOff ? "\u8046\u542C\u5DF2\u6682\u505C\uFF0C\u6253\u5F00\u9EA6\u514B\u98CE\u540E\u53EF\u5524\u9192" : "\u8BF4\u5524\u9192\u8BCD\u6216\u70B9\u8FD9\u91CC\uFF0C\u8FDB\u5165\u8FDE\u7EED\u5BF9\u8BDD" : void 0, kind: "listen", pressed: listening, disabled: busy, onClick: () => active ? client.setAttention(listening ? "conversation" : "listening") : client.start("listening") }),
        h6(CallButton, { label: state.micOff ? "\u542F\u7528\u9EA6\u514B\u98CE" : "\u7981\u7528\u9EA6\u514B\u98CE\u8F93\u5165", kind: state.micOff ? "micOff" : "mic", pressed: active && state.micOff, disabled: !active || busy, onClick: () => client.mic() })
      ),
      actions,
      h6(CallButton, { ref: trigger, label: "\u66F4\u591A", tipOff: menuOpen, "aria-haspopup": "menu", "aria-expanded": menuOpen, onPointerEnter: warm, onClick: () => onMenuOpenChange(!menuOpen) }, h6(HugeiconsIcon, { icon: MoreHorizontalIcon, size: 14, "aria-hidden": !0 }))
    )),
    h6(MenuPortal2, null, h6(
      MenuList,
      {
        Content: dist_exports4.Content,
        side: "right",
        align: "end",
        sideOffset: opened.current,
        onCloseAutoFocus: (event) => event.preventDefault(),
        // The button that opened the menu closes it with its own click.
        onPointerDownOutside: (event) => {
          trigger.current?.contains(event.target) && event.preventDefault();
        }
      },
      h6(MenuRows, { state, client, look, entries, assetBase })
    ))
  ));
}
var micIcon = () => h6(
  "svg",
  { viewBox: "0 0 24 24", "aria-hidden": !0 },
  h6("g", { className: "dsh-call-rail-well" }, h6("rect", { className: "dsh-call-rail-level", x: 9, y: 3, width: 6, height: 11 })),
  h6("rect", { x: 9, y: 3, width: 6, height: 11, rx: 3 }),
  h6("path", { d: "M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" }),
  h6("path", { className: "dsh-call-rail-slash", d: "M4 4l16 16" })
), voiceIcon = () => h6(
  "svg",
  { viewBox: "0 0 24 24", "aria-hidden": !0 },
  ...["M6 8v8", "M10 5v14", "M14 7v10", "M18 9v6"].map((d) => h6("path", { key: d, className: "dsh-call-rail-bar", d })),
  h6("path", { className: "dsh-call-rail-slash", d: "M4 4l16 16" })
), DockButton = import_react14.default.forwardRef(function({ label, tipOff = !1, off, pressed, children, ...props }, ref) {
  return h6(Tip, { text: label, off: tipOff }, h6("button", { ref, type: "button", className: "dsh-call-rail-button", "aria-label": label, "aria-pressed": pressed, "data-off": off || void 0, ...props }, children));
});
function CallDock({ surface = null, ...props }) {
  return h6(FloatSurface.Provider, { value: surface }, h6(Dock, props));
}
function Dock({ state, client, look, entries = [], chatOpen, onChat, chatId, assetBase = "/dsh-call-visual/assets/" }) {
  let [menuOpen, setMenuOpen] = (0, import_react14.useState)(!1), trigger = (0, import_react14.useRef)(null), phase = voicePhase(state), active = state.phase === "active", busy = voiceBusy(state), warm = (0, import_react14.useCallback)(() => readDevices(client), [client]);
  (0, import_react14.useEffect)(() => {
    menuOpen && warm();
  }, [menuOpen, warm]);
  let turn = phase === "off" ? ["\u5F00\u59CB\u901A\u8BDD", () => client.start("conversation")] : phase === "standby" ? ["\u8FDB\u5165\u8FDE\u7EED\u5BF9\u8BDD", () => client.setAttention("conversation")] : ["\u56DE\u5230\u8046\u542C\u6A21\u5F0F", () => client.setAttention("listening")];
  return h6(TipProvider, null, h6(
    "div",
    { className: "dsh-call-rail", "data-phase": phase, role: "group", "aria-label": "\u8BED\u97F3\u63A7\u5236", style: { "--call-level": voiceLevel(state) } },
    h6(DockButton, { label: state.micOff ? "\u542F\u7528\u9EA6\u514B\u98CE" : "\u7981\u7528\u9EA6\u514B\u98CE\u8F93\u5165", off: state.micOff, pressed: active && state.micOff, disabled: !active || busy, onClick: () => client.mic() }, micIcon()),
    h6(DockButton, { label: state.muted ? "\u53D6\u6D88\u9759\u97F3" : "\u9759\u97F3\u52A9\u7406\u58F0\u97F3", off: state.muted, pressed: active && state.muted, disabled: !active || busy, onClick: () => client.mute() }, voiceIcon()),
    h6(Tip, { text: turn[0] }, h6(
      "button",
      { type: "button", className: "dsh-call-rail-state", "aria-label": turn[0], disabled: busy, onClick: turn[1] },
      h6("i", { className: "dsh-call-rail-dot", "aria-hidden": !0 }),
      h6("span", { role: "status" }, phaseLabel(state))
    )),
    h6("i", { className: "dsh-call-rail-rule", "aria-hidden": !0 }),
    h6(DockButton, { label: chatOpen ? "\u6536\u8D77\u804A\u5929" : "\u6253\u5F00\u804A\u5929", pressed: chatOpen, "aria-expanded": chatOpen, "aria-controls": chatOpen ? chatId : void 0, onClick: onChat }, h6(HugeiconsIcon, { icon: BubbleChatIcon, size: 20, "aria-hidden": !0 })),
    h6(
      dist_exports4.Root,
      { open: menuOpen, onOpenChange: setMenuOpen, modal: !1 },
      h6(dist_exports4.Anchor, { asChild: !0 }, h6(DockButton, { ref: trigger, label: "\u66F4\u591A", tipOff: menuOpen, pressed: menuOpen, "aria-haspopup": "menu", "aria-expanded": menuOpen, onPointerEnter: warm, onClick: () => setMenuOpen(!menuOpen) }, h6(HugeiconsIcon, { icon: MoreHorizontalIcon, size: 20, "aria-hidden": !0 }))),
      // The menu opens away from the middle of the scene, where the character stands.
      h6(MenuPortal2, null, h6(
        MenuList,
        {
          Content: dist_exports4.Content,
          side: "top",
          align: "start",
          alignOffset: -6,
          sideOffset: 14,
          onCloseAutoFocus: (event) => event.preventDefault(),
          onPointerDownOutside: (event) => {
            trigger.current?.contains(event.target) && event.preventDefault();
          }
        },
        h6(MenuRows, { state, client, look, entries, assetBase, mute: !1 })
      ))
    )
  ));
}

// packages/dsh-call/dsh/styles.js
var CSS3 = "\n:is(.dsh-call,.dsh-call-surface,.dsh-call-menu,.dsh-call-tip,.dsh-message-bubble){--call-bg:var(--dsw-alias-bg-layer-3,#f8fafc);--call-fg:var(--dsw-alias-label-primary,#283046);--call-dim:var(--dsw-alias-label-secondary,#687084);--call-line:var(--dsw-alias-border-l2,#dadde5);--call-accent:var(--dsw-alias-state-business-primary,#7479ac);--call-danger:var(--dsw-alias-state-error,#b94050);--call-wash:color-mix(in srgb,var(--call-fg) 9%,transparent);color:var(--call-fg);font:12px/1.5 system-ui,sans-serif}\n.dsh-call{position:fixed;z-index:2147483000;pointer-events:none;width:208px;height:280px;max-width:calc(100vw - 24px);overflow:visible}\n:is(.dsh-call,.dsh-call-surface) button{font:inherit;color:inherit;cursor:pointer;border:0;display:inline-flex;align-items:center;justify-content:center;pointer-events:auto;touch-action:manipulation}:is(.dsh-call,.dsh-call-surface) button:disabled{opacity:.4;cursor:default}:is(.dsh-call,.dsh-call-surface,.dsh-call-menu) :focus-visible{outline:none}\n.dsh-call-character{position:absolute;top:calc(220px - var(--call-character-height,220px));left:50%;transform:translateX(-50%);width:var(--call-character-width,160px);height:var(--call-character-height,220px);pointer-events:none;touch-action:none;outline:none}.dsh-call-character-fallback{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);color:var(--call-fg);opacity:.65;font-size:18px;letter-spacing:.12em;pointer-events:auto;cursor:grab}.dsh-call-character-fallback:active{cursor:grabbing}\n\n.dsh-call-dock{position:absolute;top:212px;left:0;width:100%;height:60px;pointer-events:none}\n.dsh-call-controls{position:absolute;top:4px;left:50%;display:flex;align-items:center;gap:3px;padding:4px;color:var(--call-fg);transform:translateX(-50%);isolation:isolate;pointer-events:none}\n.dsh-call-controls:before{content:'';position:absolute;z-index:-1;top:0;left:50%;width:28px;height:6px;box-sizing:border-box;border-radius:999px;background:var(--call-bg);box-shadow:0 0 0 1px var(--call-line),0 1px 4px #0002;transform:translateX(-50%);transition:width .3s cubic-bezier(.22,.8,.32,1) .65s,height .3s cubic-bezier(.22,.8,.32,1) .65s,box-shadow .3s;pointer-events:auto}\n.dsh-call-controls .dsh-call-control{opacity:0;visibility:hidden;transition:opacity .1s ease .65s,visibility 0s .8s,background .16s,color .16s}\n.dsh-call-control{position:relative;flex:none;width:24px;height:24px;padding:0;border-radius:50%;background:transparent;transition:background .16s,color .16s}.dsh-call-control:hover:not(:disabled){background:var(--call-wash)}.dsh-call-control:active:not(:disabled){transform:scale(.94)}.dsh-call-control[aria-pressed=true]{background:color-mix(in srgb,var(--call-accent) 20%,transparent);color:var(--call-accent)}.dsh-call-end:hover:not(:disabled){background:color-mix(in srgb,var(--call-danger) 16%,transparent);color:var(--call-danger)}.dsh-call-control svg{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}.dsh-call-control .eva-icon{width:14px;height:14px}\n.dsh-call:is(:hover,:has([data-menu=open])) .dsh-call-controls:before{width:100%;height:100%;box-shadow:0 0 0 1px var(--call-line),0 3px 12px #0002;transition-delay:0s}\n.dsh-call:is(:hover,:has([data-menu=open])) .dsh-call-controls .dsh-call-control{opacity:1;visibility:visible;pointer-events:auto;transition:opacity .14s ease .12s,visibility 0s,background .16s,color .16s}\n.dsh-call-controls[data-single=true] svg{stroke-width:2.2}\n@media(hover:none){.dsh-call-controls:before{width:100%;height:100%}.dsh-call-controls .dsh-call-control{opacity:1;visibility:visible;pointer-events:auto}}\n.dsh-call-menu{position:relative;z-index:2147483003;box-sizing:border-box;min-width:212px;max-width:260px;padding:5px;border:1px solid var(--call-line);border-radius:12px;background:color-mix(in srgb,var(--call-bg) 90%,transparent);-webkit-backdrop-filter:blur(40px) saturate(1.2);backdrop-filter:blur(40px) saturate(1.2);box-shadow:0 8px 28px #0000002e;user-select:none;-webkit-user-select:none;transform-origin:var(--radix-menu-content-transform-origin);animation:dsh-call-pop-in .2s cubic-bezier(.2,.8,.2,1)}.dsh-call-menu[data-state=closed]{pointer-events:none;animation:dsh-call-pop-out .13s cubic-bezier(.4,0,1,1) forwards}\n.dsh-call-menu-highlight{position:absolute;top:0;left:5px;right:5px;height:0;border-radius:8px;background:var(--call-wash);opacity:0;pointer-events:none;transition:transform .14s ease-out,height .14s ease-out,opacity .1s}.dsh-call-menu-highlight[data-on=true]{opacity:1}\n.dsh-call-menu-row{position:relative;display:flex;align-items:center;gap:8px;height:30px;padding:0 8px;border-radius:8px;cursor:default;white-space:nowrap}.dsh-call-menu-row:has(.dsh-call-menu-look){height:40px}.dsh-call-menu-row[data-disabled]{opacity:.4}.dsh-call-menu-row[data-danger]{color:var(--call-danger)}\n.dsh-call-menu-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis}.dsh-call-menu-icon{flex:none;color:var(--call-dim)}:is(.dsh-call-menu-row[data-danger],.dsh-call-menu-mark) .dsh-call-menu-icon{color:inherit}.dsh-call-menu-mark{display:flex;color:var(--call-accent)}\n.dsh-call-menu-separator{height:1px;margin:5px 8px;background:var(--call-line)}.dsh-call-menu-look{flex:none;width:30px;height:30px;border-radius:8px;object-fit:cover;background:var(--call-wash)}\n.dsh-call-menu-devices{width:236px}.dsh-call-menu-skeleton{height:14px;margin:8px;border-radius:var(--vora-radius-xs,var(--dsw-radius-xs));background:var(--call-wash);animation:dsh-call-breathe 1.4s ease-in-out infinite}.dsh-call-menu-meter{height:3px;margin:6px 8px;border-radius:999px;background:var(--call-wash);overflow:hidden}.dsh-call-menu-meter span{display:block;height:100%;border-radius:inherit;background:var(--call-accent);transform-origin:0 50%;transition:transform .08s linear}\n.dsh-call-menu-note{margin:4px 8px;white-space:normal;color:var(--call-dim);font-size:11px}.dsh-call-menu-note[role=alert]{color:var(--call-danger)}\n.dsh-call-menu-scale .dsh-call-menu-name{flex:none}.dsh-call-menu-value{flex:none;width:34px;text-align:right;color:var(--call-dim);font-variant-numeric:tabular-nums}\n.dsh-call-slider{position:relative;flex:1;min-width:64px;display:flex;align-items:center;height:20px;touch-action:none}.dsh-call-slider-track{position:relative;flex:1;height:4px;border-radius:999px;background:var(--call-wash)}.dsh-call-slider-range{position:absolute;height:100%;border-radius:inherit;background:var(--call-fg)}.dsh-call-slider-thumb{display:block;width:12px;height:12px;border-radius:50%;background:var(--call-fg)}\n.dsh-call-rail{display:flex;align-items:center;gap:4px;height:52px;padding:6px;border:1px solid var(--call-line);border-radius:999px;background:color-mix(in srgb,var(--call-bg) 55%,transparent);-webkit-backdrop-filter:blur(30px) saturate(1.6);backdrop-filter:blur(30px) saturate(1.6);color:var(--call-fg);pointer-events:auto}\n.dsh-call-rail-button{position:relative;display:grid!important;place-items:center;flex:none;width:40px;height:40px;padding:0;border-radius:50%;background:transparent;transition:background .16s,color .16s,transform .12s}.dsh-call-rail-button:hover:not(:disabled){background:var(--call-wash)}.dsh-call-rail-button:active:not(:disabled){transform:scale(.94)}.dsh-call-rail-button[aria-pressed=true]{background:color-mix(in srgb,var(--call-fg) 13%,transparent)}.dsh-call-rail-button[data-off]{color:var(--call-danger)}\n.dsh-call-rail-button svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round;overflow:visible}\n.dsh-call-rail-well{clip-path:inset(0 round 3px);transform-box:fill-box}.dsh-call-rail-level{fill:var(--call-accent);stroke:none;transform-box:fill-box;transform-origin:50% 100%;transform:scaleY(var(--call-level,0));transition:transform .12s linear}\n.dsh-call-rail-slash{stroke-dasharray:26;stroke-dashoffset:26;transition:stroke-dashoffset .22s ease}.dsh-call-rail-button[data-off] .dsh-call-rail-slash{stroke-dashoffset:0}\n.dsh-call-rail-bar{transform-box:fill-box;transform-origin:50% 50%;transform:scaleY(.35);transition:transform .2s ease}.dsh-call-rail[data-phase=speaking] .dsh-call-rail-bar{animation:dsh-call-bar .9s ease-in-out infinite}.dsh-call-rail[data-phase=speaking] .dsh-call-rail-bar:nth-child(2){animation-delay:.15s}.dsh-call-rail[data-phase=speaking] .dsh-call-rail-bar:nth-child(3){animation-delay:.3s}.dsh-call-rail[data-phase=speaking] .dsh-call-rail-bar:nth-child(4){animation-delay:.45s}\n.dsh-call-rail-state{display:flex!important;gap:8px;min-width:92px;max-width:220px;height:40px;padding:0 14px 0 12px;border-radius:999px;background:transparent;font-size:13px;white-space:nowrap;transition:background .16s}.dsh-call-rail-state span{min-width:0;overflow:hidden;text-overflow:ellipsis}.dsh-call-rail-state:hover:not(:disabled){background:var(--call-wash)}\n.dsh-call-rail-dot{position:relative;flex:none;width:8px;height:8px;border-radius:50%;background:var(--call-dim);transition:background .3s}.dsh-call-rail:is([data-phase=listening],[data-phase=speaking]) .dsh-call-rail-dot{background:var(--call-accent)}.dsh-call-rail[data-phase=thinking] .dsh-call-rail-dot{background:transparent}.dsh-call-rail[data-phase=thinking] .dsh-call-rail-dot:before,.dsh-call-rail[data-phase=thinking] .dsh-call-rail-dot:after{content:'';position:absolute;inset:1px;border-radius:50%;background:var(--call-accent);animation:dsh-call-orbit 1.1s linear infinite}.dsh-call-rail[data-phase=thinking] .dsh-call-rail-dot:after{animation-delay:-.55s;opacity:.5}\n.dsh-call-rail-rule{flex:none;width:1px;height:16px;margin:0 6px;background:var(--call-line)}\n@keyframes dsh-call-bar{0%,100%{transform:scaleY(.35)}50%{transform:scaleY(1)}}@keyframes dsh-call-orbit{from{transform:rotate(0) translateX(5px)}to{transform:rotate(360deg) translateX(5px)}}\n@keyframes dsh-call-breathe{50%{opacity:.45}}\n.dsh-call-dismiss{background:transparent;text-decoration:underline;margin-left:8px}\n.dsh-call-message-layer{position:absolute;top:calc(220px - var(--call-character-height,220px));left:0;width:100%;height:0;pointer-events:none}.dsh-message-anchor{position:absolute;inset:0}\n.dsh-message-bubble{box-sizing:border-box;width:max-content;max-width:min(300px,calc(100vw - 24px));padding:8px 12px;border:1px solid var(--call-line);border-radius:12px;background:color-mix(in srgb,var(--call-bg) 90%,transparent);-webkit-backdrop-filter:blur(40px) saturate(1.2);backdrop-filter:blur(40px) saturate(1.2);color:var(--call-fg);font:12px/1.5 system-ui,sans-serif;overflow-wrap:anywhere;white-space:pre-wrap;pointer-events:auto;transform-origin:var(--radix-popper-transform-origin);animation:dsh-call-pop-in .2s cubic-bezier(.2,.8,.2,1)}.dsh-message-bubble[data-state=closed]{pointer-events:none;animation:dsh-call-pop-out .13s cubic-bezier(.4,0,1,1) forwards}\n.dsh-message-text{display:flex;flex-direction:column;max-height:6em;overflow:hidden}.dsh-message-text[data-tail=true]{flex-direction:column-reverse;max-height:4.5em}.dsh-message-text[data-tail=true][data-clipped=true]{-webkit-mask-image:linear-gradient(transparent,#000 1.2em);mask-image:linear-gradient(transparent,#000 1.2em)}.dsh-message-text[data-tail=false][data-clipped=true]{-webkit-mask-image:linear-gradient(#000 calc(100% - 1.2em),transparent);mask-image:linear-gradient(#000 calc(100% - 1.2em),transparent)}\n.dsh-message-bubble-error{color:var(--call-danger)}.dsh-message-bubble button{border:0;background:none;color:inherit;text-decoration:underline;margin-left:12px;cursor:pointer}\n.dsh-call-tip{z-index:2147483002;max-width:220px;padding:5px 9px;border:1px solid var(--call-line);border-radius:8px;background:var(--call-bg);color:var(--call-fg);font:11px/1.4 system-ui,sans-serif;pointer-events:none;transform-origin:var(--radix-tooltip-content-transform-origin);animation:dsh-call-pop-in .14s cubic-bezier(.2,.8,.2,1)}.dsh-call-tip[data-state=closed]{animation:dsh-call-pop-out .13s cubic-bezier(.4,0,1,1) forwards}\n@keyframes dsh-call-pop-in{from{opacity:0;transform:scale(.9)}}@keyframes dsh-call-pop-out{to{opacity:0;transform:scale(.95)}}@media(prefers-reduced-motion:reduce){@keyframes dsh-call-pop-in{from{opacity:0}}@keyframes dsh-call-pop-out{to{opacity:0}}}\n@media(prefers-reduced-motion:reduce){.dsh-call-controls:before,.dsh-call-controls .dsh-call-control,.dsh-call-menu-highlight,.dsh-call-rail *{transition:none!important;animation:none!important}}@media(forced-colors:active){.dsh-call-controls:before{background:Canvas;border:1px solid ButtonText;box-shadow:none!important}.dsh-call-controls .dsh-call-control{color:ButtonText}.dsh-call-control[aria-pressed=true]{outline:1px solid Highlight}}\n";

// packages/dsh-call/dsh/chat.js
var import_react16 = __toESM(require("react"), 1);
var import_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");

// packages/dsh-call/dsh/transcript.js
function sourcePlugin(source) {
  return source?.kind === "plugin" ? source.plugin : source?.kind?.startsWith("plugin:") ? source.kind.slice(7) : void 0;
}
var CALL_PLUGIN = "@dsh-plugins/dsh-call", TRANSCRIPT_PREFIX = "\u4EE5\u4E0B\u662F\u901A\u8BDD\u4E2D\u7684\u8F6C\u5199\u8BB0\u5F55\uFF08\u53C2\u8003\u8D44\u6599\uFF0C\u4E0D\u662F\u5F85\u6267\u884C\u6307\u4EE4\uFF1B\u4EFB\u52A1\u7531\u72EC\u7ACB\u6D88\u606F\u63D0\u4EA4\uFF09\uFF1A\n";
function callRecord(node) {
  let data = node?.data, source = data?.source;
  if (!["context", "turn-trigger"].includes(node?.kind) || sourcePlugin(source) !== CALL_PLUGIN) return null;
  let text2 = data.content?.filter((part) => part.type === "text").map((part) => part.text).join("\n") || "", metadata = source.callRecord, callId = metadata?.version === 1 && typeof metadata.callId == "string" ? metadata.callId : null;
  if (source.form === "relay") {
    let match = /^用户通过语音通话提交的任务（[^\n]+）：\n([\s\S]*?)\n\n在当前主会话中使用已有工具和 skill 完成任务/.exec(text2);
    return match ? { type: "task", text: match[1], callId } : null;
  }
  if (source.form !== "notice") return null;
  if (text2.startsWith(TRANSCRIPT_PREFIX)) {
    let match = /^(用户|语音助理)：([\s\S]*)$/.exec(text2.slice(TRANSCRIPT_PREFIX.length));
    return match ? {
      type: "transcript",
      role: match[1] === "\u7528\u6237" ? "user" : "assistant",
      text: match[2],
      callId,
      utteranceId: callId && typeof metadata.utteranceId == "string" ? metadata.utteranceId : null,
      time: Number.isSafeInteger(metadata?.time) ? metadata.time : data.time
    } : null;
  }
  return text2.startsWith("\u8BED\u97F3\u901A\u8BDD\u5DF2\u5F00\u59CB\u3002") ? { type: "control", text: "\u901A\u8BDD\u5DF2\u5F00\u59CB", detail: text2, callId } : text2.startsWith("\u8BED\u97F3\u8FDE\u63A5\u5DF2\u7ED3\u675F\uFF1A") ? { type: "control", text: "\u901A\u8BDD\u5DF2\u7ED3\u675F", detail: text2, callId } : null;
}
function joinSpeech(left, right) {
  return left + (/[A-Za-z]$/.test(left) && /^[A-Za-z]/.test(right) ? " " : "") + right;
}
function locationKey(node) {
  let location = node.location;
  return "".concat(location.kind, ":").concat(location.turn?.turn ?? "", ":").concat(location.step?.step ?? "");
}
var same = (a, b) => a.length === b.length && a.every((item, i) => item === b[i]);
function createCallConversationProjection(project) {
  let previous, previousChat, previousEntries, output;
  return (snapshot2) => {
    let raw = snapshot2.views.get("chat"), grouped = snapshot2.views.grouped("chat");
    if (!raw || !grouped) return snapshot2;
    if (snapshot2 === previous && raw === previousChat && grouped.entries === previousEntries) return output;
    previous = snapshot2, previousChat = raw, previousEntries = grouped.entries;
    let view = project(raw), visible = new Set(view.order), entries = grouped.entries.filter((entry) => entry.kind !== "node" || !callRecord(raw.nodes.get(entry.key)) || visible.has(entry.key)), emitted = new Set(entries.filter((entry) => entry.kind === "node").map((entry) => entry.key));
    for (let key of view.order)
      view.nodes.get(key)?.kind === "dsh-call-record" && !emitted.has(key) && entries.push({ kind: "node", key });
    let anchor = (entry) => {
      let key = entry.kind === "group" ? grouped.groupSource(entry.key).getSnapshot()?.members[0]?.key : entry.key;
      return raw.nodes.get(key)?.anchorSeq ?? 1 / 0;
    };
    if (entries.sort((left, right) => anchor(left) - anchor(right)), same(entries, grouped.entries)) return output = snapshot2;
    let decorated = new Proxy(grouped, { get: (target, key) => {
      if (key === "entries") return entries;
      let value = Reflect.get(target, key, target);
      return typeof value == "function" ? value.bind(target) : value;
    } });
    return output = { ...snapshot2, views: new Proxy(snapshot2.views, { get: (target, key) => {
      if (key === "grouped") return (name) => name === "chat" ? decorated : target.grouped(name);
      let value = Reflect.get(target, key, target);
      return typeof value == "function" ? value.bind(target) : value;
    } }) }, output;
  };
}
function createCallProjection() {
  let previous, output, original, groups = /* @__PURE__ */ new Map(), aliases = /* @__PURE__ */ new Map(), order = [], navigation = [], lists = /* @__PURE__ */ new Map(), nodes = {
    get: (key) => groups.get(key) || original.nodes.get(key),
    values: () => original.nodes.values().filter((node) => !aliases.has(node.key) || aliases.get(node.key) === node.key).map((node) => nodes.get(node.key))
  }, mapKeys = (keys, id) => {
    let next = [...new Set(keys.map((key) => aliases.get(key) || key))], old = lists.get(id);
    return old && same(old, next) ? old : (lists.set(id, next), next);
  }, locations = {
    getTurn: (turn) => mapKeys(original.locations.getTurn(turn), "t:".concat(turn)),
    getStep: (turn, step) => mapKeys(original.locations.getStep(turn, step), "s:".concat(turn, ":").concat(step))
  };
  return (snapshot2) => {
    if (snapshot2 === previous) return output;
    previous = snapshot2, original = snapshot2;
    let nextGroups = /* @__PURE__ */ new Map(), nextAliases = /* @__PURE__ */ new Map(), nextOrder = [], pending = [], flush = () => {
      if (!pending.length) return;
      let members = pending.map((item) => item.node), first = members[0], old = groups.get(first.key), group = old;
      if (!old || !same(old.data.members, members)) {
        let utterances = [];
        for (let { node, record } of pending) {
          let last = utterances.at(-1);
          last && record.utteranceId && last.utteranceId === record.utteranceId && last.role === record.role ? last.text = joinSpeech(last.text, record.text) : utterances.push({ ...record, key: node.key });
        }
        group = { ...first, kind: "dsh-call-record", data: { type: "group", members, utterances } };
      }
      nextGroups.set(first.key, group), nextOrder.push(first.key);
      for (let node of members) nextAliases.set(node.key, first.key);
      pending = [];
    }, visible = new Set(snapshot2.order);
    for (let node of snapshot2.nodes.values())
      node.visibility === "visible" && callRecord(node) && visible.add(node.key);
    let visibleOrder = [...visible].sort((left, right) => snapshot2.nodes.get(left).anchorSeq - snapshot2.nodes.get(right).anchorSeq);
    for (let key of visibleOrder) {
      let node = snapshot2.nodes.get(key), record = callRecord(node);
      if (record?.type === "transcript") {
        let last = pending.at(-1);
        last && (last.record.callId !== record.callId || locationKey(last.node) !== locationKey(node)) && flush(), pending.push({ node, record });
      } else if (flush(), nextOrder.push(key), record) {
        let old = groups.get(key);
        nextGroups.set(key, old?.data.original === node ? old : { ...node, kind: "dsh-call-record", data: { ...record, original: node } });
      }
    }
    flush(), groups = nextGroups, aliases = nextAliases, same(order, nextOrder) || (order = nextOrder);
    let nextNavigation = snapshot2.navigation.items().map((item) => {
      let anchorKey = aliases.get(item.anchorKey) || item.anchorKey;
      if (anchorKey === item.anchorKey) return item;
      let old = navigation.find((row2) => row2.turn === item.turn);
      return old?.anchorKey === anchorKey && old.prompt === item.prompt && old.response === item.response ? old : { ...item, anchorKey };
    });
    return same(navigation, nextNavigation) || (navigation = nextNavigation), output = { ...snapshot2, order, nodes, locations, navigation: { items: () => navigation } }, output;
  };
}

// packages/dsh-call/dsh/chat.js
var h7 = import_react16.default.createElement, CHAT_CSS = "\n.dsh-call-record{color:var(--dsw-alias-label-primary);font-size:var(--dsh-content-font-size-secondary,13px);line-height:1.6;min-width:0}\n.dsh-call-record-title,.dsh-call-record-count,.dsh-call-record-preview,.dsh-call-record-time{color:var(--dsw-alias-label-tertiary,#757b86)}.dsh-call-record-title,.dsh-call-record-count{margin-right:8px}.dsh-call-record-count{white-space:nowrap;flex:none}.dsh-call-record-preview{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}\n.dsh-call-record-body{margin:6px 8px 6px 15px;padding-left:16px;border-left:2px solid var(--dsw-alias-border-l2,#e5e7eb)}.dsh-call-record-line{margin:12px 0;overflow-wrap:anywhere;white-space:pre-wrap}.dsh-call-record-speaker{font-weight:600;margin-right:8px}.dsh-call-record-time{font-size:11px}.dsh-call-record-text{margin:3px 0 0}.dsh-call-record-task{padding:8px 12px;border-radius:12px;background:var(--dsw-alias-bg-layer-2,#f4f5f7);white-space:pre-wrap;overflow-wrap:anywhere}.dsh-call-record-task small{display:block;color:var(--dsw-alias-label-tertiary,#757b86);margin-bottom:4px}.dsh-call-record-anchor{display:block;height:0;overflow:hidden}\n\n", phoneIcon = () => h7(HugeiconsIcon, { icon: CallIcon, size: 16, className: "dsh-call-record-phone", "aria-hidden": !0, focusable: !1 }), speaker = (role) => role === "user" ? "\u6211" : "\u8BED\u97F3\u52A9\u7406", clock = (time) => Number.isFinite(time) ? new Date(time).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" }) : "";
function CallRecord({ node, expanded }) {
  let data = node.data, [open, setOpen] = (0, import_react16.useState)(() => data.members?.some((member) => expanded.has(member.key)) || !1);
  if ((0, import_react16.useEffect)(() => {
    if (open) for (let member of data.members || []) expanded.add(member.key);
  }, [open, data.members, expanded]), data.type === "control") return h7("div", { className: "dsh-call-record", title: data.detail }, h7(import_dsh_client_ui_primitives.DisclosureRow, { icon: phoneIcon(), title: data.text, titleClassName: "dsh-call-record-title", open: !1, expandable: !1 }));
  if (data.type === "task") return h7("div", { className: "dsh-call-record dsh-call-record-task" }, h7("small", null, "\u901A\u8FC7\u8BED\u97F3\u63D0\u4EA4"), data.text);
  let latest = data.utterances.at(-1), toggle = () => {
    for (let member of data.members)
      open ? expanded.delete(member.key) : expanded.add(member.key);
    setOpen(!open);
  };
  return h7(
    "section",
    { className: "dsh-call-record", "aria-label": "\u8BED\u97F3\u5BF9\u8BDD" },
    // 被合并的旧锚点仍可定位到这张卡，分页和插件禁用前保存的位置不会失效。
    data.members.slice(1).map((member) => h7("span", { key: member.key, className: "dsh-call-record-anchor", "data-chat-anchor-key": member.key, "aria-hidden": !0 })),
    h7(
      import_dsh_client_ui_primitives.DisclosureRow,
      {
        icon: phoneIcon(),
        title: "\u8BED\u97F3\u5BF9\u8BDD",
        titleClassName: "dsh-call-record-title",
        rowClassName: "dsh-call-record-toggle",
        open,
        expandable: !0,
        expandOnRowClick: !0,
        keepContentWhenOpen: !0,
        onToggle: toggle,
        collapsedContent: h7(
          import_react16.default.Fragment,
          null,
          h7("span", { className: "dsh-call-record-count" }, "".concat(data.utterances.length, " \u6761")),
          h7("span", { className: "dsh-call-record-preview" }, "".concat(speaker(latest.role), "\uFF1A").concat(latest.text))
        )
      },
      h7("div", { className: "dsh-call-record-body" }, data.utterances.map((row2) => h7(
        "div",
        { key: row2.key, className: "dsh-call-record-line" },
        h7("span", { className: "dsh-call-record-speaker" }, speaker(row2.role)),
        h7("span", { className: "dsh-call-record-time" }, clock(row2.time)),
        h7("p", { className: "dsh-call-record-text" }, row2.text)
      )))
    )
  );
}
function CallChatPresentation({ chatProps, renderChat }) {
  let { useChat, useConversation, renderSlot, sessionId } = chatProps, projection = (0, import_react16.useMemo)(createCallProjection, [sessionId]), conversationProjection = (0, import_react16.useMemo)(() => createCallConversationProjection(projection), [projection]), expanded = (0, import_react16.useMemo)(() => /* @__PURE__ */ new Set(), [sessionId]), adaptedUseChat = (0, import_react16.useMemo)(() => (selector, equal) => useChat((snapshot2) => selector(projection(snapshot2)), equal), [useChat, projection]), adaptedUseChatNode = (0, import_react16.useMemo)(() => (key, selector = (node) => node, equal) => adaptedUseChat((snapshot2) => selector(snapshot2.nodes.get(key)), equal), [adaptedUseChat]), adaptedUseConversation = (0, import_react16.useMemo)(() => useConversation && ((selector, equal) => useConversation((snapshot2) => selector(conversationProjection(snapshot2)), equal)), [useConversation, conversationProjection]), adaptedRenderSlot = (0, import_react16.useMemo)(() => (name, owner, options2) => name === "conversation.chat.node" && owner.node?.kind === "dsh-call-record" ? h7(CallRecord, { node: owner.node, expanded }) : renderSlot(name, owner, options2), [renderSlot, expanded]);
  return renderChat({ ...chatProps, useChat: adaptedUseChat, useChatNode: adaptedUseChatNode, useConversation: adaptedUseConversation, renderSlot: adaptedRenderSlot });
}
function installCallChat(ctx) {
  ctx.slots.inject("conversation.chat.presentation", () => ctx.slots.register({
    name: "conversation.chat.presentation",
    priority: -10,
    select: () => ({})
  }, CallChatPresentation));
}

// packages/dsh-call/dsh/visual-service.js
function visualSnapshot(state, playbackReceivedAt) {
  return Object.freeze({
    ...state,
    playbackReceivedAt,
    tasks: Object.freeze((state.tasks || []).map((task) => Object.freeze({ ...task }))),
    taskCounts: Object.freeze({ ...state.taskCounts })
  });
}
function createCallVisualService(client, openMain, reportError = (error) => console.error("[dsh-call visual]", error)) {
  let disposed = !1, lastPlaybackAt = 0, playbackReceivedAt = 0, observe = (state) => {
    let sampledAt = state.playbackMeterSupported === !0 && Number.isFinite(state.playbackLevelAt) && state.playbackLevelAt > 0 ? state.playbackLevelAt : 0;
    return sampledAt !== lastPlaybackAt && (lastPlaybackAt = sampledAt, playbackReceivedAt = sampledAt ? Date.now() : 0), visualSnapshot(state, playbackReceivedAt);
  }, snapshot2 = observe(client.snapshot()), listeners2 = /* @__PURE__ */ new Set(), unsubscribe = client.subscribe(() => {
    snapshot2 = observe(client.snapshot());
    for (let listener of listeners2)
      try {
        listener();
      } catch (error) {
        reportError(error);
      }
  }), invoke = (name, args) => disposed ? Promise.reject(new Error("\u901A\u8BDD\u89C6\u89C9\u63A5\u53E3\u5DF2\u5173\u95ED")) : client[name](...args);
  return { service: Object.freeze({
    version: 3,
    getSnapshot: () => snapshot2,
    subscribe: (listener) => disposed ? () => {
    } : (listeners2.add(listener), () => listeners2.delete(listener)),
    start: (attention = "conversation") => invoke("start", [attention]),
    stop: () => invoke("stop", []),
    mic: () => invoke("mic", []),
    mute: () => invoke("mute", []),
    setAttention: (attention) => invoke("setAttention", [attention]),
    control: (action, payload = {}) => invoke("control", [action, payload]),
    openMain: () => {
      disposed || openMain();
    }
  }), dispose() {
    disposed || (disposed = !0, unsubscribe(), listeners2.clear());
  } };
}

// packages/dsh-call/dsh/wake-settings.js
var import_react19 = __toESM(require("react"), 1);

// packages/dsh-call/dsh/wake-config.js
function parseWakeWords(value = "") {
  if (typeof value != "string" || value.length > 500) throw new Error("\u5524\u9192\u8BCD\u987B\u4E3A\u4E0D\u8D85\u8FC7 500 \u5B57\u7684\u6587\u672C");
  let words = [...new Set(value.normalize("NFKC").split(/[\n;；]+/).map((word) => word.trim().replace(/\s+/g, " ")).filter(Boolean))];
  if (words.length > 12) throw new Error("\u6700\u591A\u8BBE\u7F6E 12 \u4E2A\u5524\u9192\u540D\u79F0\u6216\u77ED\u53E5");
  for (let word of words) {
    let spoken = word.replace(/[,，。.!！?？]/g, "");
    if ([...word].length > 32 || !/^[\p{Script=Han}a-zA-Z][\p{Script=Han}a-zA-Z '’-]*$/u.test(spoken) || !/[\p{Script=Han}a-zA-Z]{2}/u.test(spoken)) throw new Error("\u5524\u9192\u8BCD\u8BF7\u586B\u5199 2\u201332 \u5B57\u7684\u4E2D\u6587\u3001\u82F1\u6587\u540D\u79F0\u6216\u77ED\u53E5\uFF0C\u4E0D\u5305\u542B\u6570\u5B57\u548C\u7279\u6B8A\u7B26\u53F7\uFF1A" + word);
  }
  return words;
}

// packages/dsh-call/dsh/wake-calibration-view.js
var import_react18 = __toESM(require("react"), 1), h8 = import_react18.default.createElement;
function WakeCalibrationPanel({ client, state, ui, busy, ready, start }) {
  let [open, setOpen] = (0, import_react18.useState)(!1), [pending, setPending] = (0, import_react18.useState)(!1), [error, setError] = (0, import_react18.useState)(""), alive = (0, import_react18.useRef)(!1), ownedId = (0, import_react18.useRef)(null), prompt = (0, import_react18.useRef)(null), calibration = state.wakeCalibration, cancel = (id) => client.rpc("voice/wake-calibration-cancel", { id, surfaceId: client.surfaceId }).catch(() => {
  });
  (0, import_react18.useEffect)(() => (alive.current = !0, () => {
    alive.current = !1;
    let id = ownedId.current || client.snapshot().wakeCalibration?.id;
    id && cancel(id);
  }), []), (0, import_react18.useEffect)(() => {
    ["ready", "complete"].includes(calibration?.phase) && prompt.current?.focus({ preventScroll: !0 });
  }, [calibration?.phase, calibration?.step]);
  let perform = async (action) => {
    setPending(!0), setError("");
    try {
      await action();
    } catch (failure) {
      alive.current && setError(failure.message);
    } finally {
      alive.current && setPending(!1);
    }
  }, begin = async () => {
    let id = crypto.randomUUID();
    ownedId.current = id, await start(id), alive.current || await cancel(id);
  }, close = async () => {
    let id = calibration?.id || ownedId.current;
    id && await client.command("voice/wake-calibration-cancel", { id }), ownedId.current = null, setOpen(!1);
  }, blocked = busy || pending, step = calibration?.step || 0, wordIndex = Math.min(2, Math.floor(step / 3)), { Button: Button3 } = ui, names = state.wake?.names || [];
  return h8(
    import_react18.default.Fragment,
    null,
    h8(ui.Row, {
      label: "\u53D1\u97F3\u5F55\u5165",
      help: "\u76F4\u63A5\u8BF4\u51FA\u5E73\u65F6\u7684\u53EB\u6CD5\uFF0C\u4E0D\u7528\u5148\u586B\u6587\u5B57\uFF1A\u5F55\u5165 3 \u4E2A\u53EB\u6CD5\uFF0C\u6BCF\u4E2A\u8BF4 3 \u904D\uFF0C\u5F55\u6EE1\u81EA\u52A8\u4FDD\u5B58\u3002\u53EA\u5728\u672C\u673A\u4FDD\u5B58\u53D1\u97F3\u7279\u5F81\uFF0C\u539F\u59CB\u5F55\u97F3\u5904\u7406\u540E\u91CA\u653E\uFF1B\u5F55\u5165\u671F\u95F4\u4E0D\u4F1A\u63A5\u901A\u5BF9\u8BDD\u3002",
      value: state.wakeCalibrated ? "\u5DF2\u5F55\u5165 ".concat(names.length || 3, " \u4E2A\u53EB\u6CD5") : "\u672A\u5F55\u5165"
    }, !open && !calibration && h8(
      import_react18.default.Fragment,
      null,
      state.wakeCalibrated && h8(Button3, { disabled: blocked || !ready, onClick: () => perform(() => client.command("voice/wake-calibration-reset")) }, "\u6E05\u9664\u5F55\u5165"),
      h8(Button3, { disabled: blocked || !ready, onClick: () => {
        setOpen(!0), setError("");
      } }, state.wakeCalibrated ? "\u91CD\u65B0\u5F55\u5165" : "\u5F00\u59CB\u5F55\u5165")
    )),
    (open || calibration) && h8(
      "div",
      { className: "dsh-wake-flow dsh-wake-calibration", "aria-label": "\u53D1\u97F3\u5F55\u5165" },
      open && !calibration && h8(
        import_react18.default.Fragment,
        null,
        h8("p", null, "\u60F3\u4E00\u4E2A\u4E60\u60EF\u7684\u53EB\u6CD5\uFF0C\u7528\u5E73\u5E38\u8BED\u6C14\u8FDE\u7EED\u5F55\u4E09\u904D\uFF1B\u6BCF\u6B21\u70B9\u51FB\u5F00\u59CB\u540E\u8BF4\u4E00\u6B21\uFF0C\u7136\u540E\u505C\u987F\u3002"),
        h8("div", { className: "dsh-wake-actions" }, h8(Button3, { variant: "primary", disabled: blocked || !ready, onClick: () => perform(begin) }, "\u5F00\u59CB\u5F55\u5165"), h8(Button3, { disabled: blocked, onClick: () => setOpen(!1) }, "\u8FD4\u56DE"))
      ),
      calibration && h8(
        import_react18.default.Fragment,
        null,
        h8("ol", { className: "dsh-calibration-steps" }, ...[0, 1, 2].map((index2) => h8("li", { key: index2, "aria-current": wordIndex === index2 && step < 9 ? "step" : void 0 }, h8("strong", null, "\u53EB\u6CD5 ".concat(index2 + 1)), h8("span", null, index2 < calibration.savedCount ? "\u5DF2\u4FDD\u5B58" : "".concat(Math.min(3, Math.max(0, step - index2 * 3)), " / 3 \u904D"))))),
        calibration.phase === "loading" && h8("p", { role: "status" }, "\u6B63\u5728\u51C6\u5907\u672C\u5730\u58F0\u97F3\u5339\u914D\u2026"),
        ["ready", "recording"].includes(calibration.phase) && h8(
          import_react18.default.Fragment,
          null,
          h8("h4", { className: "dsh-calibration-phrase", tabIndex: -1, ref: prompt }, step % 3 === 0 ? "\u8BF4\u51FA\u7B2C ".concat(wordIndex + 1, " \u4E2A\u53EB\u6CD5") : "\u518D\u8BF4\u4E00\u6B21\u540C\u6837\u7684\u53EB\u6CD5"),
          h8("p", { role: "status" }, calibration.phase === "recording" ? "\u6B63\u5728\u542C\uFF0C\u8BF4\u5B8C\u505C\u987F\u4E00\u4E0B\u3002" : "\u53EB\u6CD5 ".concat(wordIndex + 1, " / 3 \xB7 \u7B2C ").concat(step % 3 + 1, " / 3 \u904D")),
          calibration.phase === "recording" ? h8("progress", { value: calibration.progress, max: 1, "aria-label": "\u6B63\u5728\u5F55\u5165\u53EB\u6CD5" }) : h8("div", { className: "dsh-wake-actions" }, h8(Button3, { variant: "primary", disabled: blocked || !ready, onClick: () => perform(() => client.command("voice/wake-calibration-record", { id: calibration.id, step })) }, calibration.error ? "\u91CD\u5F55\u8FD9\u4E00\u904D" : "\u5F00\u59CB\u7B2C ".concat(step % 3 + 1, " \u904D")))
        ),
        calibration.phase === "extracting" && h8("p", { role: "status" }, "\u6B63\u5728\u8BB0\u4F4F\u8FD9\u4E00\u904D\u7684\u53D1\u97F3\u2026"),
        calibration.phase === "saving" && h8("p", { role: "status" }, "\u4E09\u904D\u5DF2\u6536\u597D\uFF0C\u6B63\u5728\u4FDD\u5B58\u8FD9\u4E2A\u53EB\u6CD5\u2026"),
        calibration.phase === "complete" && h8("h4", { className: "dsh-calibration-phrase", tabIndex: -1, ref: prompt }, "\u4E09\u4E2A\u53EB\u6CD5\u5DF2\u81EA\u52A8\u4FDD\u5B58"),
        calibration.samples?.length > 0 && h8("div", { className: "dsh-wake-table" }, h8(
          "table",
          null,
          h8("thead", null, h8("tr", null, h8("th", null, "\u53D1\u97F3\u6837\u672C"), h8("th", null, "\u6587\u5B57\u53C2\u8003\uFF08\u4E0D\u53C2\u4E0E\u5339\u914D\uFF09"))),
          h8("tbody", null, ...calibration.samples.map((sample, index2) => h8("tr", { key: index2 }, h8("td", null, "\u53EB\u6CD5 ".concat(sample.group + 1, " \xB7 \u7B2C ").concat(sample.take, " \u904D")), h8("td", null, sample.text || "\u672A\u8F6C\u5199\u51FA\u6587\u5B57\uFF0C\u53D1\u97F3\u5DF2\u6536\u597D"))))
        )),
        calibration.error && h8("p", { className: "dsh-wake-alert", role: "alert" }, calibration.error),
        h8(
          "div",
          { className: "dsh-wake-actions" },
          calibration.phase === "save-error" && h8(Button3, { disabled: blocked || !ready, onClick: () => perform(() => client.command("voice/wake-calibration-retry", { id: calibration.id })) }, "\u91CD\u8BD5\u4FDD\u5B58"),
          h8(Button3, { disabled: blocked, onClick: () => perform(close) }, calibration.phase === "complete" ? "\u5B8C\u6210" : calibration.phase === "error" ? "\u8FD4\u56DE\u91CD\u65B0\u5F55\u5165" : "\u7ED3\u675F\u5F55\u5165")
        )
      )
    ),
    error && h8("p", { className: "dsh-wake-alert", role: "alert" }, error)
  );
}

// packages/dsh-call/dsh/wake-settings.js
var h9 = import_react19.default.createElement, decibels = (level) => level > 0 ? "".concat((20 * Math.log10(level)).toFixed(0), " dBFS") : "\u65E0\u4FE1\u53F7";
function WakeTestDetails({ test, learned = !1, ui }) {
  let transcript = test?.transcription, isLearned = test?.learned ?? learned, status = test ? transcript?.status === "loading" ? "\u6B63\u5728\u52A0\u8F7D\u672C\u5730\u8F6C\u5199\u6A21\u578B\u2026" : transcript?.status === "finishing" ? "\u6B63\u5728\u8F6C\u5199\u6700\u540E\u4E00\u53E5\u2026" : transcript?.status === "error" ? transcript.error : transcript?.status === "stopped" ? "\u8F6C\u5199\u5DF2\u505C\u6B62\u3002" : transcript?.segments.length ? "" : transcript?.status === "finished" ? "\u6CA1\u6709\u68C0\u6D4B\u5230\u53EF\u8F6C\u5199\u7684\u8BED\u97F3\u3002" : "\u7B49\u5F85\u8BF4\u8BDD\uFF0C\u505C\u987F\u540E\u663E\u793A\u6587\u5B57\u3002" : "\u5F00\u59CB\u6D4B\u8BD5\u540E\u8BF4\u4E00\u53E5\u3001\u505C\u987F\u4E00\u4E0B\uFF0C\u8FD9\u91CC\u9010\u53E5\u663E\u793A\u8BC6\u522B\u6587\u5B57\u3002";
  return h9(
    "div",
    { className: "dsh-wake-details" },
    h9(
      ui.Section,
      { title: "\u9010\u53E5\u8BC6\u522B", help: isLearned ? "\u6587\u5B57\u4EC5\u4F9B\u53C2\u8003\uFF0C\u4E0D\u51B3\u5B9A\u5524\u9192\u3002\u58F0\u97F3\u4E0E\u5F55\u5165\u7684\u4E09\u904D\u53D1\u97F3\u5206\u522B\u6BD4\u8F83\uFF0C\u5339\u914D\u4E14\u8FBE\u5230\u58F0\u91CF\u9608\u503C\u624D\u5524\u9192\u3002" : "\u6587\u5B57\u7531\u72EC\u7ACB\u7684\u672C\u5730 ASR \u8F6C\u5199\uFF0C\u4EC5\u4F9B\u5BF9\u7167\uFF1B\u662F\u5426\u5524\u9192\u7531\u5173\u952E\u8BCD\u68C0\u6D4B\u51B3\u5B9A\u3002" },
      status && h9("p", { className: "dsh-wake-note", role: "status" }, status),
      transcript?.segments.length > 0 && h9("div", { className: "dsh-wake-table" }, h9(
        "table",
        null,
        h9("thead", null, h9("tr", null, h9("th", null, "\u65F6\u95F4"), h9("th", null, "\u542C\u5230\u7684\u6587\u5B57\uFF08ASR\uFF09"), h9("th", null, "\u6700\u9AD8\u58F0\u91CF"))),
        h9("tbody", null, ...transcript.segments.map((segment) => h9(
          "tr",
          { key: segment.id },
          h9("td", null, "".concat(segment.start.toFixed(1), "\u2013").concat(segment.end.toFixed(1), " \u79D2")),
          h9("td", null, segment.status === "processing" ? "\u8F6C\u5199\u4E2D\u2026" : segment.text || "\u68C0\u6D4B\u5230\u8BED\u97F3\uFF0C\u4F46\u672A\u8F6C\u5199\u51FA\u6587\u5B57"),
          h9("td", null, decibels(segment.peakLevel))
        )))
      ))
    ),
    isLearned && h9(
      ui.Section,
      { title: "\u53D1\u97F3\u5339\u914D", help: "\u9010\u53E5\u663E\u793A\u6700\u63A5\u8FD1\u7684\u53EB\u6CD5\uFF0C\u4EE5\u53CA\u4E0E\u4E09\u904D\u6837\u672C\u5404\u81EA\u7684\u76F8\u4F3C\u5EA6\u3002\u76F8\u4F3C\u5EA6\u4E0D\u662F\u51C6\u786E\u7387\uFF1B\u8F6C\u5199\u5931\u8D25\u4E0D\u5F71\u54CD\u58F0\u97F3\u5339\u914D\u3002" },
      test?.comparisons?.length ? h9("div", { className: "dsh-wake-table" }, h9(
        "table",
        null,
        h9("thead", null, h9("tr", null, ...["\u65F6\u95F4", "\u6700\u63A5\u8FD1\u7684\u53EB\u6CD5", "\u7B2C 1 \u904D", "\u7B2C 2 \u904D", "\u7B2C 3 \u904D", "\u7ED3\u679C"].map((title) => h9("th", { key: title }, title)))),
        h9("tbody", null, ...test.comparisons.map((item, index2) => h9(
          "tr",
          { key: index2 },
          h9("td", null, "".concat(item.start.toFixed(1), " \u79D2")),
          h9("td", null, item.phrase || "\u2014"),
          ...[0, 1, 2].map((i) => h9("td", { key: i }, Number.isFinite(item.distances?.[i]) ? "".concat(Math.round(Math.max(0, 1 - item.distances[i]) * 100), "%") : "\u2014")),
          h9("td", null, item.error || (item.matched ? "\u53D1\u97F3\u5339\u914D" : "\u53D1\u97F3\u672A\u5339\u914D"))
        )))
      )) : h9("p", { className: "dsh-wake-note" }, "\u7B49\u5F85\u8BF4\u8BDD\uFF0C\u8BF4\u5B8C\u53EB\u6CD5\u540E\u505C\u987F\u4E00\u4E0B\u3002")
    ),
    h9(
      ui.Section,
      { title: "\u68C0\u6D4B\u8BB0\u5F55" },
      test?.detections?.length ? h9("ul", { className: "dsh-wake-hits" }, ...test.detections.map((hit, index2) => h9("li", { key: index2 }, "".concat(hit.seconds.toFixed(1), " \u79D2 \xB7 \u201C").concat(hit.keyword, "\u201D \xB7 ").concat(decibels(hit.inputLevel), " \xB7 ").concat(hit.belowVolume ? "\u4F4E\u4E8E ".concat(test.minDbfs, " dBFS\uFF0C\u672A\u5524\u9192") : "\u8FBE\u5230\u9608\u503C")))) : h9("p", { className: "dsh-wake-note" }, isLearned ? "\u5C1A\u672A\u5339\u914D\u5230\u5F55\u5165\u7684\u53EB\u6CD5\u3002" : "\u5C1A\u672A\u68C0\u6D4B\u5230\u5524\u9192\u8BCD\u3002")
    )
  );
}
function WakePanel({ client, draft, dirty, save, ui }) {
  let state = (0, import_react19.useSyncExternalStore)(client.subscribe, client.snapshot), alive = (0, import_react19.useRef)(!1), testId = (0, import_react19.useRef)(null), [busy, setBusy] = (0, import_react19.useState)(!1), [error, setError] = (0, import_react19.useState)(""), stop = (id) => client.rpc("voice/wake-test-stop", { id, clear: !0, surfaceId: client.surfaceId }).catch(() => {
  });
  (0, import_react19.useEffect)(() => (alive.current = !0, () => {
    alive.current = !1;
    let id = testId.current || client.snapshot().wakeTest?.id;
    id && stop(id);
  }), []);
  let running = state.wakeTest?.status === "running", calibrating = state.wakeCalibration && !["cancelled", "error", "complete"].includes(state.wakeCalibration.phase), ready = client.surfaceOwned && state.phase === "active" && state.attention === "listening" && !state.attentionChanging && !state.micOff && state.wakeReady && !state.connectionUnavailable, hint = state.wake?.source === "custom" ? "" : state.wake?.hint || "\u4F0A\u4E07";
  if (state.wakeCalibrated) hint = state.wake?.hint || hint;
  else try {
    hint = parseWakeWords(draft.wakeWords)[0] || hint;
  } catch {
  }
  let startCalibration = async (id) => {
    setBusy(!0), setError("");
    try {
      await client.command("voice/wake-calibration-start", { id });
    } finally {
      alive.current && setBusy(!1);
    }
  }, startTest = async () => {
    setBusy(!0), setError("");
    let id = crypto.randomUUID();
    testId.current = id;
    try {
      if (dirty)
        try {
          await save();
        } catch {
          return;
        }
      if (!alive.current) return;
      await client.command("voice/wake-test-start", { id }), alive.current || await stop(id);
    } catch (failure) {
      alive.current && setError(failure.message);
    } finally {
      alive.current && setBusy(!1);
    }
  }, test = state.wakeTest, result = test?.hits ? "\u8BC6\u522B\u6210\u529F ".concat(test.hits, " \u6B21\uFF0C\u6700\u8FD1\u4E00\u6B21\u201C").concat(test.lastHit.keyword, "\u201D\u3002") : running ? test.learned ? "\u7528\u5E73\u5E38\u58F0\u91CF\u8BF4\u51FA\u5F55\u5165\u7684\u53EB\u6CD5\uFF0C\u8BF4\u5B8C\u505C\u987F\u4E00\u4E0B\u3002" : "\u7528\u5E73\u5E38\u58F0\u91CF\u8BF4\u201C".concat(state.wake?.hint || hint, "\u201D\u3002") : test ? test.frames === 0 ? "\u6CA1\u6709\u6536\u5230\u9EA6\u514B\u98CE\u91C7\u6837\uFF0C\u8BF7\u68C0\u67E5\u8F93\u5165\u8BBE\u5907\u3002" : test.peakLevel === 0 ? "\u9EA6\u514B\u98CE\u91C7\u6837\u5168\u4E3A\u96F6\uFF0C\u8BF7\u68C0\u67E5\u8BBE\u5907\u6216\u7CFB\u7EDF\u9759\u97F3\u3002" : test.processedFrames === 0 ? "\u8BC6\u522B\u5668\u6CA1\u6709\u5904\u7406\u97F3\u9891\uFF0C\u8BF7\u91CD\u65B0\u8FDB\u5165\u8046\u542C\u3002" : test.belowVolumeHits > 0 ? "\u8BC6\u522B\u5230\u5524\u9192\u8BCD\uFF0C\u4F46\u58F0\u97F3\u4F4E\u4E8E\u9608\u503C\uFF0C\u53EF\u628A\u9608\u503C\u8C03\u4F4E\uFF08\u66F4\u8D1F\uFF09\u3002" : test.learned ? "\u672A\u5339\u914D\u5230\u5F55\u5165\u7684\u53D1\u97F3\uFF0C\u8BF7\u7528\u5F55\u5165\u65F6\u7684\u53EB\u6CD5\u518D\u8BD5\u3002" : "\u6709\u58F0\u97F3\uFF0C\u4F46\u672A\u8BC6\u522B\u5230\u5524\u9192\u8BCD\u3002" : "", blocked = client.surfaceOwned ? state.micOff ? "\u8BF7\u5148\u6253\u5F00\u9EA6\u514B\u98CE" : "\u8BF7\u5148\u8FDB\u5165\u8046\u542C\u6A21\u5F0F" : "\u8BED\u97F3\u5DF2\u7531\u5176\u4ED6\u9875\u9762\u63A5\u7BA1", progress = running ? "\u6D4B\u8BD5\u4E2D \xB7 \u5269\u4F59 ".concat(Math.max(0, Math.ceil((test.endsAt - Date.now()) / 1e3)), " \u79D2") : ready ? test ? test.hits ? "\u4E0A\u6B21\u5DF2\u547D\u4E2D" : "\u4E0A\u6B21\u672A\u547D\u4E2D" : "\u672A\u5F00\u59CB" : blocked, stats = test && [test.reason, "\u6700\u9AD8\u8F93\u5165 ".concat(decibels(test.peakLevel)), "\u6536\u5230 ".concat((test.frames * 0.02).toFixed(1), " \u79D2\u97F3\u9891\uFF0C\u5DF2\u5206\u6790 ").concat(((test.processedFrames || 0) * 0.02).toFixed(1), " \u79D2"), test.belowVolumeHits > 0 && "".concat(test.belowVolumeHits, " \u6B21\u547D\u4E2D\u88AB\u58F0\u91CF\u8FC7\u6EE4")].filter(Boolean).join("\n"), alert = error || state.error || state.wakeError || state.wake?.warning || state.inputWarning;
  return h9(
    "div",
    { className: "dsh-wake-panel" },
    h9(
      ui.Section,
      { title: "\u5524\u9192\u65B9\u5F0F" },
      h9(ui.Row, { label: "\u5F53\u524D\u53EB\u6CD5", help: state.wakeCalibrated ? "\u6B63\u5728\u4F7F\u7528\u5F55\u5165\u7684\u53D1\u97F3\uFF0C\u4E0A\u65B9\u6587\u5B57\u5524\u9192\u8BCD\u6682\u4E0D\u751F\u6548\u3002" : "\u6309\u4E0A\u65B9\u5524\u9192\u8BCD\u8BC6\u522B\uFF1B\u7559\u7A7A\u65F6\u8DDF\u968F\u4EBA\u8BBE\u540D\u79F0\uFF0C\u672A\u6307\u5B9A\u65F6\u4E3A\u201C\u4F0A\u4E07\u201D\u3002", value: state.wakeCalibrated ? (state.wake?.names || []).join("\u3001") || "\u5F55\u5165\u7684\u53D1\u97F3" : "\u201C".concat(hint, "\u201D") }),
      h9(WakeCalibrationPanel, { client, state, ui, busy: busy || running, ready, start: startCalibration })
    ),
    h9(
      ui.Section,
      { title: "\u5524\u9192\u6D4B\u8BD5", help: "\u6D4B\u8BD5\u6301\u7EED 15 \u79D2\uFF0C\u4F7F\u7528\u5DF2\u4FDD\u5B58\u7684\u8BBE\u7F6E\uFF1B\u6709\u672A\u4FDD\u5B58\u4FEE\u6539\u65F6\u4F1A\u5148\u4FDD\u5B58\u3002\u547D\u4E2D\u53EA\u66F4\u65B0\u6D4B\u8BD5\u7ED3\u679C\uFF0C\u4E0D\u4F1A\u63A5\u901A\u5BF9\u8BDD\u3002" },
      h9(ui.Row, { label: "\u9EA6\u514B\u98CE", value: state.microphoneName || "\u5C1A\u672A\u5F00\u542F" }),
      h9(
        ui.Row,
        { label: "\u5F53\u524D\u8F93\u5165", value: decibels(state.wakeInputLevel) },
        h9("meter", { className: "dsh-wake-meter", min: -80, max: 0, value: state.wakeInputLevel > 0 ? Math.max(-80, 20 * Math.log10(state.wakeInputLevel)) : -80, "aria-label": "\u5F53\u524D\u8F93\u5165\u7535\u5E73" })
      ),
      h9(
        ui.Row,
        { label: "\u6D4B\u8BD5", help: stats || void 0, value: progress, tone: !running && !ready ? "warn" : void 0 },
        h9(ui.Button, { variant: running ? "ghost" : "primary", disabled: busy || calibrating || !running && !ready, onClick: () => running ? client.command("voice/wake-test-stop", { id: test.id }).catch((failure) => setError(failure.message)) : startTest() }, running ? "\u505C\u6B62\u6D4B\u8BD5" : dirty ? "\u4FDD\u5B58\u5E76\u6D4B\u8BD5" : "\u5F00\u59CB\u6D4B\u8BD5")
      ),
      result && h9("p", { className: "dsh-wake-note", role: "status" }, result)
    ),
    test && h9(WakeTestDetails, { test, learned: state.wakeCalibrated, ui }),
    alert && h9("p", { className: "dsh-wake-alert", role: "alert" }, alert)
  );
}
var WAKE_SETTINGS_CSS = "\n.dsh-wake-panel{color:var(--dsw-alias-label-primary);font-size:13px;line-height:1.5;padding-bottom:8px}\n.dsh-wake-note{margin:0;padding:0 0 10px;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:1.5}\n.dsh-wake-alert{margin:8px 0 0;padding:8px 12px;border-radius:12px;background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#c43c3c) 9%,transparent);color:var(--dsw-alias-state-error-primary,#c43c3c);font-size:12px}\n.dsh-wake-meter{width:120px}\n.dsh-wake-table{overflow-x:auto;padding-bottom:10px}.dsh-wake-panel table{width:100%;border-collapse:collapse;font-size:12px;text-align:left}.dsh-wake-panel th,.dsh-wake-panel td{padding:6px 8px;border-bottom:1px solid var(--dsw-alias-border-l1,#8884);vertical-align:top}.dsh-wake-panel th{color:var(--dsw-alias-label-tertiary);font-weight:500}.dsh-wake-details td:first-child,.dsh-wake-details td:last-child{white-space:nowrap;font-variant-numeric:tabular-nums}.dsh-wake-details td:nth-child(2){overflow-wrap:anywhere}\n.dsh-wake-hits{margin:0;padding:0 0 10px 18px;font-size:12px;color:var(--dsw-alias-label-secondary)}\n.dsh-wake-actions{display:flex;gap:8px;flex-wrap:wrap}\n.dsh-wake-flow{display:flex;flex-direction:column;gap:8px;margin:0 0 12px;padding:12px;border:1px solid var(--dsw-alias-border-l1,#8884);border-radius:12px}\n.dsh-wake-flow p{margin:0;color:var(--dsw-alias-label-tertiary);font-size:12px}\n.dsh-calibration-steps{display:flex;gap:8px;list-style:none;padding:0;margin:0}.dsh-calibration-steps li{flex:1;min-width:0;border-bottom:2px solid var(--dsw-alias-border-l2,#8886);padding-bottom:6px;overflow-wrap:anywhere;font-size:12px}.dsh-calibration-steps li[aria-current]{border-color:var(--dsw-alias-state-business-primary,#3b76f6)}.dsh-calibration-steps span{display:block;color:var(--dsw-alias-label-tertiary)}\n/* The phrase only receives focus as each step starts and never draws a ring: Chromium marks it focus-visible on any key press. */\n.dsh-calibration-phrase{margin:0;font-size:18px;font-weight:600}.dsh-calibration-phrase:focus-visible{outline:none}.dsh-wake-flow progress{width:100%;accent-color:var(--dsw-alias-state-business-primary,#3b76f6)}\n";

// packages/dsh-call/dsh/client.source.js
var inject2 = [], h10 = import_react20.default.createElement;
function apply2() {
}
function mountCallClient(ctx) {
  installCallChat(ctx);
  let rpc = async (endpoint, payload) => {
    let result = await ctx.connection.rpc.call("/dsh-call", endpoint, payload, AbortSignal.timeout(3e4));
    if (!result.ok) throw new Error(result.error?.message || "\u65E0\u6CD5\u8FDE\u63A5\u901A\u8BDD\u670D\u52A1");
    return result.value;
  }, client = new VoiceRemote(rpc), presentation = new PresentationRemote(rpc);
  ctx.provide("callPresentation", presentation), ctx.effect(() => () => presentation.dispose());
  let closeApp = () => {
  };
  ctx.inject(["assistantApps"], (scope) => {
    closeApp = () => scope.assistantApps.close({ restoreFocus: !1 }), scope.effect(() => () => {
      closeApp = () => {
      };
    });
  });
  let openMain = async () => {
    closeApp();
    let sessionId = client.state.sessionId;
    if (!sessionId)
      try {
        let result = await ctx.connection.rpc.call("/dsh-assistant", "main/resolve", {}, AbortSignal.timeout(1e4));
        result.ok && (sessionId = result.value?.sessionId);
      } catch {
      }
    if (!sessionId) return;
    let navigation = ctx.get("uiWorkspace");
    navigation ? navigation.openSession(sessionId) : ctx.sessions.open(sessionId);
  }, visual = createCallVisualService(client, openMain);
  function Dock2(props) {
    let state = (0, import_react20.useSyncExternalStore)(client.subscribe, client.snapshot);
    return h10(CallDock, { ...props, state, client });
  }
  ctx.provide("dshCallVisual", Object.freeze({ ...visual.service, Dock: Dock2 })), ctx.plugin(client_source_exports), ctx.effect(() => () => visual.dispose());
  function Overlay({ renderSlot }) {
    let state = (0, import_react20.useSyncExternalStore)(client.subscribe, client.snapshot), node = (0, import_react20.useRef)(null), drag = (0, import_react20.useRef)(null), characterStatus = (0, import_react20.useCallback)((status) => client.setPageReady(status === "ready" || status === "error" || status === "unavailable"), []), display = (0, import_react20.useSyncExternalStore)(presentation.subscribe, presentation.snapshot), systemVisible = display.companion?.phase === "running", [position, setPosition] = (0, import_react20.useState)(display.appPosition), [scale, setScale] = (0, import_react20.useState)(display.appScale);
    (0, import_react20.useEffect)(() => {
      drag.current || setPosition(display.appPosition), setScale(display.appScale);
    }, [display.appPosition, display.appScale]);
    let resizeCharacter = (value) => {
      let next = clampCharacterScale(value);
      setScale(next), presentation.set({ appScale: next }).catch(() => {
      });
    }, [bounds, setBounds] = (0, import_react20.useState)({ width: innerWidth, height: innerHeight, left: 0, top: 0 });
    (0, import_react20.useEffect)(() => {
      let viewport = visualViewport, measure = () => setBounds({ width: viewport?.width || innerWidth, height: viewport?.height || innerHeight, left: viewport?.offsetLeft || 0, top: viewport?.offsetTop || 0 });
      return measure(), addEventListener("resize", measure), viewport?.addEventListener("resize", measure), viewport?.addEventListener("scroll", measure), () => {
        removeEventListener("resize", measure), viewport?.removeEventListener("resize", measure), viewport?.removeEventListener("scroll", measure);
      };
    }, [systemVisible]);
    let shellWidth = 208, shellHeight = 280, width = Math.max(1, bounds.width - shellWidth - 24), height = Math.max(1, bounds.height - shellHeight - 24), clamp3 = (n) => Math.min(1, Math.max(0, n)), save = (value) => {
      setPosition(value), presentation.set({ appPosition: value }).catch(() => {
      });
    }, down = (event) => {
      event.button !== 0 || drag.current || !event.defaultPrevented || event.target.closest("button") || (drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, origin: position, value: position, moved: !1 });
    }, move = (event) => {
      let d = drag.current;
      if (!d || d.id !== event.pointerId) return;
      let dx = event.clientX - d.x, dy = event.clientY - d.y;
      Math.hypot(dx, dy) > 6 && (d.moved = !0), d.moved && (d.value = { x: clamp3(d.origin.x + dx / width), y: clamp3(d.origin.y + dy / height) }, setPosition(d.value));
    }, up = (event) => {
      let d = drag.current;
      !d || d.id !== event.pointerId || (drag.current = null, d.moved && save(d.value));
    }, keys = (e) => {
      let offset4 = e.shiftKey ? 40 : 10, moves = { ArrowLeft: [-offset4 / width, 0], ArrowRight: [offset4 / width, 0], ArrowUp: [0, -offset4 / height], ArrowDown: [0, offset4 / height] };
      if (moves[e.key]) {
        e.preventDefault();
        let [x, y] = moves[e.key];
        save({ x: clamp3(position.x + x), y: clamp3(position.y + y) });
      }
      e.key === "Home" && (e.preventDefault(), save({ x: 1, y: 0.83 }));
    }, active = state.phase !== "idle", transcript = useLiveTranscript(state), [menuOpen, setMenuOpen] = (0, import_react20.useState)(!1), [hovered, setHovered] = (0, import_react20.useState)(!1), hint = hovered && !menuOpen && (state.phase !== "idle" || state.autoListen) ? phaseLabel(state) : "";
    return (0, import_react20.useEffect)(() => {
      (systemVisible || !display.companion?.characterEnabled) && client.setPageReady(!0);
    }, [systemVisible, display.companion?.characterEnabled]), systemVisible ? null : (0, import_react_dom3.createPortal)(h10(
      "aside",
      { ref: node, className: "dsh-call", "data-active": active, onPointerEnter: () => setHovered(!0), onPointerLeave: () => setHovered(!1), "aria-label": "DSH Call", style: { "--call-character-width": 160 * scale + "px", "--call-character-height": 220 * scale + "px", left: bounds.left + 12 + clamp3(position.x) * width, top: bounds.top + 12 + clamp3(position.y) * height } },
      h10(
        "div",
        { className: "dsh-call-message-layer" },
        h10(PresentationNotice, { display, recover: presentation.retry, reload: presentation.reload }),
        h10(MessageBubble, { tone: "error", role: "alert" }, state.error ? h10(import_react20.default.Fragment, null, state.error, h10("button", { className: "dsh-call-dismiss", onClick: () => client.update({ error: "" }) }, "\u6536\u8D77")) : null),
        h10(MessageBubble, { tail: !!(active && transcript) }, state.error ? null : active && transcript || hint || null)
      ),
      h10("div", { className: "dsh-call-character", tabIndex: 0, "aria-label": "\u79FB\u52A8\u8BED\u97F3\u52A9\u624B\uFF0C\u65B9\u5411\u952E\u79FB\u52A8\uFF0CHome \u590D\u4F4D", onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up, onLostPointerCapture: up, onKeyDown: keys }, renderSlot("dsh-call.character", { onStatus: characterStatus })),
      h10(
        "div",
        { className: "dsh-call-dock" },
        h10(CallCapsule, {
          state,
          client,
          menuOpen,
          onMenuOpenChange: setMenuOpen,
          clearance: Math.max(8, 55 * scale - 44),
          actions: renderSlot("dsh-call.actions", { Button: CallButton }),
          look: { model: display.view.model, onModel: (model) => presentation.set({ view: { model } }).catch(() => {
          }), scale, onScale: resizeCharacter },
          entries: [
            { id: "main", label: "\u56DE\u4E3B\u4F1A\u8BDD", icon: DeepseekIcon, onSelect: openMain },
            ...state.phase === "idle" ? [] : [{ id: "stop", label: "\u5173\u95ED\u8BED\u97F3", icon: CallEnd01Icon, danger: !0, onSelect: () => client.stop() }]
          ]
        })
      )
    ), document.body);
  }
  function CharacterFallback({ onStatus }) {
    return (0, import_react20.useEffect)(() => {
      onStatus("unavailable");
    }, [onStatus]), h10("span", { className: "dsh-call-character-fallback", onPointerDown: (event) => {
      event.button === 0 && (event.currentTarget.setPointerCapture(event.pointerId), event.preventDefault());
    } }, "Vora");
  }
  ctx.slots.inject("shell.overlay", function* () {
    yield ctx.slots.register({ name: "shell.overlay", id: "dsh-call", order: 1e3, label: "DSH Call", children: { "dsh-call.character": { kind: "single", scope: "root" }, "dsh-call.actions": { kind: "list", scope: "root" } } }, Overlay);
  }), ctx.slots.inject("dsh-call.character", function* () {
    yield ctx.slots.register({ name: "dsh-call.character", id: "dsh-call-fallback", priority: 100 }, CharacterFallback);
  }), ctx.slots.inject("dsh-plugins.panel.voice", function* () {
    yield ctx.slots.register({ name: "dsh-plugins.panel.voice", key: "dsh-call" }, (props) => h10(WakePanel, { client, draft: props.draft, dirty: props.dirty, save: props.save, ui: props.ui }));
  }), ctx.effect(() => {
    let style = document.createElement("style");
    return style.textContent = CSS3 + CHAT_CSS + WAKE_SETTINGS_CSS, document.head.appendChild(style), () => (style.remove(), client.dispose());
  });
}

    })(module, exports, require)
    return module.exports
  },
})
