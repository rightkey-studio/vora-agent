// Generated from packages/dsh-content/dsh/client.source.js by scripts/build-clients.mjs.
// Edit the source file, then run npm run build:clients.
window.__ModuleLoader__.load({
  id: "@dsh-plugins/dsh-content",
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

// packages/dsh-content/dsh/client.source.js
var client_source_exports = {};
__export(client_source_exports, {
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(client_source_exports);
var React45 = __toESM(require("react"), 1);

// node_modules/@hugeicons/react/dist/esm/HugeiconsIcon.js
var import_react = require("react"), defaultAttributes = {
  xmlns: "http://www.w3.org/2000/svg",
  width: 24,
  height: 24,
  viewBox: "0 0 24 24",
  fill: "none"
}, HugeiconsIcon = (0, import_react.forwardRef)(({ color = "currentColor", size: size4 = 24, strokeWidth, absoluteStrokeWidth = !1, className = "", altIcon, showAlt = !1, icon: icon6, primaryColor, secondaryColor, disableSecondaryOpacity = !1, ...rest }, ref) => {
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
  }, svgChildren = [...showAlt && altIcon ? altIcon : icon6].sort(([, a], [, b]) => {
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
    return (0, import_react.createElement)(tag, {
      ...attrs,
      ...strokeProps,
      ...fillProps,
      opacity: pathOpacity,
      key: attrs.key
    });
  });
  return (0, import_react.createElement)("svg", elementProps, svgChildren);
});
HugeiconsIcon.displayName = "HugeiconsIcon";

// node_modules/@hugeicons/core-free-icons/dist/esm/Album02Icon.js
var Album02Icon = [
  ["path", { d: "M6 17.9745C6.1287 19.2829 6.41956 20.1636 7.07691 20.8209C8.25596 22 10.1536 22 13.9489 22C17.7442 22 19.6419 22 20.8209 20.8209C22 19.6419 22 17.7442 22 13.9489C22 10.1536 22 8.25596 20.8209 7.07691C20.1636 6.41956 19.2829 6.1287 17.9745 6", stroke: "currentColor", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M2 10C2 6.22876 2 4.34315 3.17157 3.17157C4.34315 2 6.22876 2 10 2C13.7712 2 15.6569 2 16.8284 3.17157C18 4.34315 18 6.22876 18 10C18 13.7712 18 15.6569 16.8284 16.8284C15.6569 18 13.7712 18 10 18C6.22876 18 4.34315 18 3.17157 16.8284C2 15.6569 2 13.7712 2 10Z", stroke: "currentColor", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M2 11.1185C2.61902 11.0398 3.24484 11.001 3.87171 11.0023C6.52365 10.9533 9.11064 11.6763 11.1711 13.0424C13.082 14.3094 14.4247 16.053 15 18", stroke: "currentColor", strokeLinejoin: "round", strokeWidth: "1.5", key: "2" }],
  ["path", { d: "M13.125 7H13M13.25 7C13.25 7.13807 13.1381 7.25 13 7.25C12.8619 7.25 12.75 7.13807 12.75 7C12.75 6.86193 12.8619 6.75 13 6.75C13.1381 6.75 13.25 6.86193 13.25 7Z", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "3" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/Alert02Icon.js
var Alert02Icon = [
  ["path", { d: "M13.9248 21H10.0752C5.44476 21 3.12955 21 2.27636 19.4939C1.42317 17.9879 2.60736 15.9914 4.97574 11.9985L6.90057 8.75333C9.17559 4.91778 10.3131 3 12 3C13.6869 3 14.8244 4.91777 17.0994 8.75332L19.0243 11.9985C21.3926 15.9914 22.5768 17.9879 21.7236 19.4939C20.8704 21 18.5552 21 13.9248 21Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M12 9V13", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M12.125 16.75H12M12.25 16.75C12.25 16.8881 12.1381 17 12 17C11.8619 17 11.75 16.8881 11.75 16.75C11.75 16.6119 11.8619 16.5 12 16.5C12.1381 16.5 12.25 16.6119 12.25 16.75Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "2" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/ArrowDown01Icon.js
var ArrowDown01Icon = [
  ["path", { d: "M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/ArrowLeft01Icon.js
var ArrowLeft01Icon = [
  ["path", { d: "M15 6C15 6 9.00001 10.4189 9 12C8.99999 13.5812 15 18 15 18", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/ArrowRight01Icon.js
var ArrowRight01Icon = [
  ["path", { d: "M9.00005 6C9.00005 6 15 10.4189 15 12C15 13.5812 9 18 9 18", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/ArrowUp01Icon.js
var ArrowUp01Icon = [
  ["path", { d: "M17.9998 15C17.9998 15 13.5809 9.00001 11.9998 9C10.4187 8.99999 5.99985 15 5.99985 15", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/Bookmark02Icon.js
var Bookmark02Icon = [
  ["path", { d: "M4 17.9808V9.70753C4 6.07416 4 4.25748 5.17157 3.12874C6.34315 2 8.22876 2 12 2C15.7712 2 17.6569 2 18.8284 3.12874C20 4.25748 20 6.07416 20 9.70753V17.9808C20 20.2867 20 21.4396 19.2272 21.8523C17.7305 22.6514 14.9232 19.9852 13.59 19.1824C12.8168 18.7168 12.4302 18.484 12 18.484C11.5698 18.484 11.1832 18.7168 10.41 19.1824C9.0768 19.9852 6.26947 22.6514 4.77285 21.8523C4 21.4396 4 20.2867 4 17.9808Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/Cancel01Icon.js
var Cancel01Icon = [
  ["path", { d: "M18 6L6.00081 17.9992M17.9992 18L6 6.00085", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/CheckListIcon.js
var CheckListIcon = [
  ["path", { d: "M11 6L21 6", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M11 12L21 12", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M11 18L21 18", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "2" }],
  ["path", { d: "M3 7.39286C3 7.39286 4 8.04466 4.5 9C4.5 9 6 5.25 8 4", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "3" }],
  ["path", { d: "M3 18.3929C3 18.3929 4 19.0447 4.5 20C4.5 20 6 16.25 8 15", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "4" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/Copy01Icon.js
var Copy01Icon = [
  ["path", { d: "M9 15C9 12.1716 9 10.7574 9.87868 9.87868C10.7574 9 12.1716 9 15 9L16 9C18.8284 9 20.2426 9 21.1213 9.87868C22 10.7574 22 12.1716 22 15V16C22 18.8284 22 20.2426 21.1213 21.1213C20.2426 22 18.8284 22 16 22H15C12.1716 22 10.7574 22 9.87868 21.1213C9 20.2426 9 18.8284 9 16L9 15Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M16.9999 9C16.9975 6.04291 16.9528 4.51121 16.092 3.46243C15.9258 3.25989 15.7401 3.07418 15.5376 2.90796C14.4312 2 12.7875 2 9.5 2C6.21252 2 4.56878 2 3.46243 2.90796C3.25989 3.07417 3.07418 3.25989 2.90796 3.46243C2 4.56878 2 6.21252 2 9.5C2 12.7875 2 14.4312 2.90796 15.5376C3.07417 15.7401 3.25989 15.9258 3.46243 16.092C4.51121 16.9528 6.04291 16.9975 9 16.9999", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/Delete02Icon.js
var Delete02Icon = [
  ["path", { d: "M19.5 5.5L18.8803 15.5251C18.7219 18.0864 18.6428 19.3671 18.0008 20.2879C17.6833 20.7431 17.2747 21.1273 16.8007 21.416C15.8421 22 14.559 22 11.9927 22C9.42312 22 8.1383 22 7.17905 21.4149C6.7048 21.1257 6.296 20.7408 5.97868 20.2848C5.33688 19.3626 5.25945 18.0801 5.10461 15.5152L4.5 5.5", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M3 5.5H21M16.0557 5.5L15.3731 4.09173C14.9196 3.15626 14.6928 2.68852 14.3017 2.39681C14.215 2.3321 14.1231 2.27454 14.027 2.2247C13.5939 2 13.0741 2 12.0345 2C10.9688 2 10.436 2 9.99568 2.23412C9.8981 2.28601 9.80498 2.3459 9.71729 2.41317C9.32164 2.7167 9.10063 3.20155 8.65861 4.17126L8.05292 5.5", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M9.5 16.5L9.5 10.5", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "2" }],
  ["path", { d: "M14.5 16.5L14.5 10.5", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "3" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/Download04Icon.js
var Download04Icon = [
  ["path", { d: "M16.9504 12.1817C17.1981 12.814 16.5076 13.5726 15.1267 15.0899C13.6702 16.6902 12.9201 17.4904 12 17.5C11.0799 17.4904 10.3298 16.6902 8.87331 15.0899C7.49239 13.5726 6.80193 12.814 7.04964 12.1817C7.05868 12.1586 7.06851 12.1359 7.0791 12.1135C7.34928 11.542 8.24477 11.5029 10 11.5002V4.99998C10 4.53501 10 4.30253 10.0511 4.11179C10.1898 3.59414 10.5941 3.1898 11.1118 3.05111C11.3025 3 11.535 3 12 3C12.4649 3 12.6974 3 12.8882 3.05111C13.4058 3.1898 13.8102 3.59414 13.9489 4.11179C14 4.30253 14 4.53501 14 4.99998V11.5002C15.7552 11.5029 16.6507 11.542 16.9209 12.1135C16.9315 12.1359 16.9413 12.1586 16.9504 12.1817Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M5.00006 21H19.0001", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/FavouriteIcon.js
var FavouriteIcon = [
  ["path", { d: "M10.4107 19.9677C7.58942 17.858 2 13.0348 2 8.69444C2 5.82563 4.10526 3.5 7 3.5C8.5 3.5 10 4 12 6C14 4 15.5 3.5 17 3.5C19.8947 3.5 22 5.82563 22 8.69444C22 13.0348 16.4106 17.858 13.5893 19.9677C12.6399 20.6776 11.3601 20.6776 10.4107 19.9677Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/FilterHorizontalIcon.js
var FilterHorizontalIcon = [
  ["path", { d: "M3 7H6", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M3 17H9", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M18 17L21 17", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "2" }],
  ["path", { d: "M15 7L21 7", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "3" }],
  ["path", { d: "M6 7C6 6.06812 6 5.60218 6.15224 5.23463C6.35523 4.74458 6.74458 4.35523 7.23463 4.15224C7.60218 4 8.06812 4 9 4C9.93188 4 10.3978 4 10.7654 4.15224C11.2554 4.35523 11.6448 4.74458 11.8478 5.23463C12 5.60218 12 6.06812 12 7C12 7.93188 12 8.39782 11.8478 8.76537C11.6448 9.25542 11.2554 9.64477 10.7654 9.84776C10.3978 10 9.93188 10 9 10C8.06812 10 7.60218 10 7.23463 9.84776C6.74458 9.64477 6.35523 9.25542 6.15224 8.76537C6 8.39782 6 7.93188 6 7Z", stroke: "currentColor", strokeWidth: "1.5", key: "4" }],
  ["path", { d: "M12 17C12 16.0681 12 15.6022 12.1522 15.2346C12.3552 14.7446 12.7446 14.3552 13.2346 14.1522C13.6022 14 14.0681 14 15 14C15.9319 14 16.3978 14 16.7654 14.1522C17.2554 14.3552 17.6448 14.7446 17.8478 15.2346C18 15.6022 18 16.0681 18 17C18 17.9319 18 18.3978 17.8478 18.7654C17.6448 19.2554 17.2554 19.6448 16.7654 19.8478C16.3978 20 15.9319 20 15 20C14.0681 20 13.6022 20 13.2346 19.8478C12.7446 19.6448 12.3552 19.2554 12.1522 18.7654C12 18.3978 12 17.9319 12 17Z", stroke: "currentColor", strokeWidth: "1.5", key: "5" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/FolderOpenIcon.js
var FolderOpenIcon = [
  ["path", { d: "M2.5 20V8.87695C2.5 7.58945 2.5 6.9457 2.78533 6.47048C2.9541 6.18939 3.18939 5.9541 3.47048 5.78533C3.9457 5.5 4.59449 5.5 5.89206 5.5C6.52339 5.5 6.83906 5.5 7.12612 5.58819C7.31759 5.64702 7.49914 5.73428 7.66469 5.84705C7.91289 6.01611 8.10859 6.26074 8.5 6.75C8.89141 7.23926 9.08711 7.48389 9.33531 7.65295C9.50086 7.76572 9.68241 7.85298 9.87388 7.91181C10.1609 8 10.4742 8 11.1008 8H15C16.4045 8 17.1067 8 17.6111 8.33706C17.8295 8.48298 18.017 8.67048 18.1629 8.88886C18.5 9.39331 18.5 10.0955 18.5 11.5", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M4.42028 14.0144L3.63368 16.0144C2.65618 18.4998 2.16743 19.7425 2.7524 20.6213C3.33737 21.5 4.65337 21.5 7.28537 21.5H15.1903C16.4249 21.5 17.0422 21.5 17.5295 21.1795C18.0169 20.859 18.2702 20.2865 18.7769 19.1415L19.6618 17.1415C20.7866 14.5992 21.349 13.3281 20.7679 12.4141C20.1868 11.5 18.8163 11.5 16.0752 11.5H8.07196C6.78232 11.5 6.1375 11.5 5.63811 11.8439C5.13872 12.1877 4.89924 12.7966 4.42028 14.0144Z", stroke: "currentColor", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M11.5 4.51456C12.4151 3.28409 13.6662 2.55594 15.5125 2.50161C16.1155 2.48386 16.7152 2.61395 17.2682 2.85544C18.5748 3.42601 19.4185 4.15644 20 5.5L21.5 3", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "2" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/Image01Icon.js
var Image01Icon = [
  ["circle", { cx: "7.5", cy: "7.5", r: "1.5", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M2.5 12C2.5 7.52166 2.5 5.28249 3.89124 3.89124C5.28249 2.5 7.52166 2.5 12 2.5C16.4783 2.5 18.7175 2.5 20.1088 3.89124C21.5 5.28249 21.5 7.52166 21.5 12C21.5 16.4783 21.5 18.7175 20.1088 20.1088C18.7175 21.5 16.4783 21.5 12 21.5C7.52166 21.5 5.28249 21.5 3.89124 20.1088C2.5 18.7175 2.5 16.4783 2.5 12Z", stroke: "currentColor", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M5 21C9.37246 15.775 14.2741 8.88406 21.4975 13.5424", stroke: "currentColor", strokeWidth: "1.5", key: "2" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/LinkSquare01Icon.js
var LinkSquare01Icon = [
  ["path", { d: "M11.1004 3.00208C7.4515 3.00864 5.54073 3.09822 4.31962 4.31931C3.00183 5.63706 3.00183 7.75796 3.00183 11.9997C3.00183 16.2415 3.00183 18.3624 4.31962 19.6801C5.6374 20.9979 7.75836 20.9979 12.0003 20.9979C16.2421 20.9979 18.3631 20.9979 19.6809 19.6801C20.902 18.4591 20.9916 16.5484 20.9982 12.8996", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M20.4803 3.51751L14.931 9.0515M20.4803 3.51751C19.9863 3.023 16.6587 3.0691 15.9552 3.0791M20.4803 3.51751C20.9742 4.01202 20.9282 7.34329 20.9182 8.04754", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/MoreHorizontalIcon.js
var MoreHorizontalIcon = [
  ["path", { d: "M6.00449 12.5V12M18.0045 12.5V12M12.0045 12.5V12M7.00449 12.5C7.00449 11.9477 6.55677 11.5 6.00449 11.5C5.4522 11.5 5.00449 11.9477 5.00449 12.5C5.00449 13.0523 5.4522 13.5 6.00449 13.5C6.55677 13.5 7.00449 13.0523 7.00449 12.5ZM19.0045 12.5C19.0045 11.9477 18.5568 11.5 18.0045 11.5C17.4522 11.5 17.0045 11.9477 17.0045 12.5C17.0045 13.0523 17.4522 13.5 18.0045 13.5C18.5568 13.5 19.0045 13.0523 19.0045 12.5ZM13.0045 12.5C13.0045 11.9477 12.5568 11.5 12.0045 11.5C11.4522 11.5 11.0045 11.9477 11.0045 12.5C11.0045 13.0523 11.4522 13.5 12.0045 13.5C12.5568 13.5 13.0045 13.0523 13.0045 12.5Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/PauseIcon.js
var PauseIcon = [
  ["path", { d: "M4 7C4 5.58579 4 4.87868 4.43934 4.43934C4.87868 4 5.58579 4 7 4C8.41421 4 9.12132 4 9.56066 4.43934C10 4.87868 10 5.58579 10 7V17C10 18.4142 10 19.1213 9.56066 19.5607C9.12132 20 8.41421 20 7 20C5.58579 20 4.87868 20 4.43934 19.5607C4 19.1213 4 18.4142 4 17V7Z", stroke: "currentColor", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M14 7C14 5.58579 14 4.87868 14.4393 4.43934C14.8787 4 15.5858 4 17 4C18.4142 4 19.1213 4 19.5607 4.43934C20 4.87868 20 5.58579 20 7V17C20 18.4142 20 19.1213 19.5607 19.5607C19.1213 20 18.4142 20 17 20C15.5858 20 14.8787 20 14.4393 19.5607C14 19.1213 14 18.4142 14 17V7Z", stroke: "currentColor", strokeWidth: "1.5", key: "1" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/PlayIcon.js
var PlayIcon = [
  ["path", { d: "M18.8906 12.846C18.5371 14.189 16.8667 15.138 13.5257 17.0361C10.296 18.8709 8.6812 19.7884 7.37983 19.4196C6.8418 19.2671 6.35159 18.9776 5.95624 18.5787C5 17.6139 5 15.7426 5 12C5 8.2574 5 6.3861 5.95624 5.42132C6.35159 5.02245 6.8418 4.73288 7.37983 4.58042C8.6812 4.21165 10.296 5.12907 13.5257 6.96393C16.8667 8.86197 18.5371 9.811 18.8906 11.154C19.0365 11.7084 19.0365 12.2916 18.8906 12.846Z", stroke: "currentColor", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/RefreshIcon.js
var RefreshIcon = [
  ["path", { d: "M20.0092 2V5.13219C20.0092 5.42605 19.6418 5.55908 19.4537 5.33333C17.6226 3.2875 14.9617 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22C17.5228 22 22 17.5228 22 12", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/Search01Icon.js
var Search01Icon = [
  ["path", { d: "M17 17L21 21", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M19 11C19 6.58172 15.4183 3 11 3C6.58172 3 3 6.58172 3 11C3 15.4183 6.58172 19 11 19C15.4183 19 19 15.4183 19 11Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/Settings01Icon.js
var Settings01Icon = [
  ["path", { d: "M21.3175 7.14139L20.8239 6.28479C20.4506 5.63696 20.264 5.31305 19.9464 5.18388C19.6288 5.05472 19.2696 5.15664 18.5513 5.36048L17.3311 5.70418C16.8725 5.80994 16.3913 5.74994 15.9726 5.53479L15.6357 5.34042C15.2766 5.11043 15.0004 4.77133 14.8475 4.37274L14.5136 3.37536C14.294 2.71534 14.1842 2.38533 13.9228 2.19657C13.6615 2.00781 13.3143 2.00781 12.6199 2.00781H11.5051C10.8108 2.00781 10.4636 2.00781 10.2022 2.19657C9.94085 2.38533 9.83106 2.71534 9.61149 3.37536L9.27753 4.37274C9.12465 4.77133 8.84845 5.11043 8.48937 5.34042L8.15249 5.53479C7.73374 5.74994 7.25259 5.80994 6.79398 5.70418L5.57375 5.36048C4.85541 5.15664 4.49625 5.05472 4.17867 5.18388C3.86109 5.31305 3.67445 5.63696 3.30115 6.28479L2.80757 7.14139C2.45766 7.74864 2.2827 8.05227 2.31666 8.37549C2.35061 8.69871 2.58483 8.95918 3.05326 9.48012L4.0843 10.6328C4.3363 10.9518 4.51521 11.5078 4.51521 12.0077C4.51521 12.5078 4.33636 13.0636 4.08433 13.3827L3.05326 14.5354C2.58483 15.0564 2.35062 15.3168 2.31666 15.6401C2.2827 15.9633 2.45766 16.2669 2.80757 16.8741L3.30114 17.7307C3.67443 18.3785 3.86109 18.7025 4.17867 18.8316C4.49625 18.9608 4.85542 18.8589 5.57377 18.655L6.79394 18.3113C7.25263 18.2055 7.73387 18.2656 8.15267 18.4808L8.4895 18.6752C8.84851 18.9052 9.12464 19.2442 9.2775 19.6428L9.61149 20.6403C9.83106 21.3003 9.94085 21.6303 10.2022 21.8191C10.4636 22.0078 10.8108 22.0078 11.5051 22.0078H12.6199C13.3143 22.0078 13.6615 22.0078 13.9228 21.8191C14.1842 21.6303 14.294 21.3003 14.5136 20.6403L14.8476 19.6428C15.0004 19.2442 15.2765 18.9052 15.6356 18.6752L15.9724 18.4808C16.3912 18.2656 16.8724 18.2055 17.3311 18.3113L18.5513 18.655C19.2696 18.8589 19.6288 18.9608 19.9464 18.8316C20.264 18.7025 20.4506 18.3785 20.8239 17.7307L21.3175 16.8741C21.6674 16.2669 21.8423 15.9633 21.8084 15.6401C21.7744 15.3168 21.5402 15.0564 21.0718 14.5354L20.0407 13.3827C19.7887 13.0636 19.6098 12.5078 19.6098 12.0077C19.6098 11.5078 19.7888 10.9518 20.0407 10.6328L21.0718 9.48012C21.5402 8.95918 21.7744 8.69871 21.8084 8.37549C21.8423 8.05227 21.6674 7.74864 21.3175 7.14139Z", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M15.5195 12C15.5195 13.933 13.9525 15.5 12.0195 15.5C10.0865 15.5 8.51953 13.933 8.51953 12C8.51953 10.067 10.0865 8.5 12.0195 8.5C13.9525 8.5 15.5195 10.067 15.5195 12Z", stroke: "currentColor", strokeWidth: "1.5", key: "1" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/StarIcon.js
var StarIcon = [
  ["path", { d: "M13.7276 3.44418L15.4874 6.99288C15.7274 7.48687 16.3673 7.9607 16.9073 8.05143L20.0969 8.58575C22.1367 8.92853 22.6167 10.4206 21.1468 11.8925L18.6671 14.3927C18.2471 14.8161 18.0172 15.6327 18.1471 16.2175L18.8571 19.3125C19.417 21.7623 18.1271 22.71 15.9774 21.4296L12.9877 19.6452C12.4478 19.3226 11.5579 19.3226 11.0079 19.6452L8.01827 21.4296C5.8785 22.71 4.57865 21.7522 5.13859 19.3125L5.84851 16.2175C5.97849 15.6327 5.74852 14.8161 5.32856 14.3927L2.84884 11.8925C1.389 10.4206 1.85895 8.92853 3.89872 8.58575L7.08837 8.05143C7.61831 7.9607 8.25824 7.48687 8.49821 6.99288L10.258 3.44418C11.2179 1.51861 12.7777 1.51861 13.7276 3.44418Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/StopIcon.js
var StopIcon = [
  ["path", { d: "M4 12C4 8.72077 4 7.08116 4.81382 5.91891C5.1149 5.48891 5.48891 5.1149 5.91891 4.81382C7.08116 4 8.72077 4 12 4C15.2792 4 16.9188 4 18.0811 4.81382C18.5111 5.1149 18.8851 5.48891 19.1862 5.91891C20 7.08116 20 8.72077 20 12C20 15.2792 20 16.9188 19.1862 18.0811C18.8851 18.5111 18.5111 18.8851 18.0811 19.1862C16.9188 20 15.2792 20 12 20C8.72077 20 7.08116 20 5.91891 19.1862C5.48891 18.8851 5.1149 18.5111 4.81382 18.0811C4 16.9188 4 15.2792 4 12Z", stroke: "currentColor", strokeWidth: "1.5", key: "0" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/Tick02Icon.js
var Tick02Icon = [
  ["path", { d: "M5 14L8.5 17.5L19 6.5", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/Video01Icon.js
var Video01Icon = [
  ["path", { d: "M2 11C2 7.70017 2 6.05025 3.02513 5.02513C4.05025 4 5.70017 4 9 4H10C13.2998 4 14.9497 4 15.9749 5.02513C17 6.05025 17 7.70017 17 11V13C17 16.2998 17 17.9497 15.9749 18.9749C14.9497 20 13.2998 20 10 20H9C5.70017 20 4.05025 20 3.02513 18.9749C2 17.9497 2 16.2998 2 13V11Z", stroke: "currentColor", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M17 8.90585L17.1259 8.80196C19.2417 7.05623 20.2996 6.18336 21.1498 6.60482C22 7.02628 22 8.42355 22 11.2181V12.7819C22 15.5765 22 16.9737 21.1498 17.3952C20.2996 17.8166 19.2417 16.9438 17.1259 15.198L17 15.0941", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "1" }],
  ["circle", { cx: "11.5", cy: "9.5", r: "1.5", stroke: "currentColor", strokeWidth: "1.5", key: "2" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/VolumeHighIcon.js
var VolumeHighIcon = [
  ["path", { d: "M14 14.8135V9.18646C14 6.04126 14 4.46866 13.0747 4.0773C12.1494 3.68593 11.0603 4.79793 8.88232 7.02192C7.75439 8.17365 7.11085 8.42869 5.50604 8.42869C4.10257 8.42869 3.40084 8.42869 2.89675 8.77262C1.85035 9.48655 2.00852 10.882 2.00852 12C2.00852 13.118 1.85035 14.5134 2.89675 15.2274C3.40084 15.5713 4.10257 15.5713 5.50604 15.5713C7.11085 15.5713 7.75439 15.8264 8.88232 16.9781C11.0603 19.2021 12.1494 20.3141 13.0747 19.9227C14 19.5313 14 17.9587 14 14.8135Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M17 9C17.6254 9.81968 18 10.8634 18 12C18 13.1366 17.6254 14.1803 17 15", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M20 7C21.2508 8.36613 22 10.1057 22 12C22 13.8943 21.2508 15.6339 20 17", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "2" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/VolumeMute02Icon.js
var VolumeMute02Icon = [
  ["path", { d: "M14 14.8135V9.18646C14 6.04126 14 4.46866 13.0747 4.0773C12.1494 3.68593 11.0603 4.79793 8.88232 7.02192C7.75439 8.17365 7.11085 8.42869 5.50604 8.42869C4.10257 8.42869 3.40084 8.42869 2.89675 8.77262C1.85035 9.48655 2.00852 10.882 2.00852 12C2.00852 13.118 1.85035 14.5134 2.89675 15.2274C3.40084 15.5713 4.10257 15.5713 5.50604 15.5713C7.11085 15.5713 7.75439 15.8264 8.88232 16.9781C11.0603 19.2021 12.1494 20.3141 13.0747 19.9227C14 19.5313 14 17.9587 14 14.8135Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M18 10L22 14M18 14L22 10", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "1" }]
];

// packages/dsh-content/dsh/social-client.js
var React44 = __toESM(require("react"), 1);

// node_modules/@radix-ui/react-visually-hidden/dist/index.mjs
var React4 = __toESM(require("react"), 1);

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

// node_modules/@radix-ui/react-visually-hidden/dist/index.mjs
var import_jsx_runtime2 = require("react/jsx-runtime"), __defProp5 = Object.defineProperty, __name4 = (target, value) => __defProp5(target, "name", { value, configurable: !0 }), VISUALLY_HIDDEN_STYLES = Object.freeze({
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
}), VisuallyHidden = /* @__PURE__ */ React4.forwardRef(
  /* @__PURE__ */ __name4(function(props, forwardedRef) {
    return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
      Primitive.span,
      {
        ...props,
        ref: forwardedRef,
        style: { ...VISUALLY_HIDDEN_STYLES, ...props.style }
      }
    );
  }, "VisuallyHidden")
), Root = VisuallyHidden;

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
var React6 = __toESM(require("react"), 1);
var import_jsx_runtime4 = require("react/jsx-runtime"), React22 = __toESM(require("react"), 1);
var import_jsx_runtime5 = require("react/jsx-runtime"), __defProp7 = Object.defineProperty, __name6 = (target, value) => __defProp7(target, "name", { value, configurable: !0 });
// @__NO_SIDE_EFFECTS__
function createCollection(name) {
  let PROVIDER_NAME2 = name + "CollectionProvider", [createCollectionContext, createCollectionScope3] = createContextScope(PROVIDER_NAME2), [CollectionProviderImpl, useCollectionContext] = createCollectionContext(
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
  function useCollection3(scope) {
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
  return __name6(useCollection3, "useCollection"), [
    { Provider: CollectionProvider, Slot: CollectionSlot, ItemSlot: CollectionItemSlot },
    useCollection3,
    createCollectionScope3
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
    let copy2 = new _OrderedDict(this);
    return copy2.insert(index2, key, value), copy2;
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
  let PROVIDER_NAME2 = name + "CollectionProvider", [createCollectionContext, createCollectionScope3] = createContextScope(PROVIDER_NAME2), [CollectionContextProvider, useCollectionContext] = createCollectionContext(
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
  function useCollection3(scope) {
    let { itemMap } = useCollectionContext(name + "CollectionConsumer", scope);
    return itemMap;
  }
  return __name6(useCollection3, "useCollection"), [
    { Provider: CollectionProvider, Slot: CollectionSlot, ItemSlot: CollectionItemSlot },
    {
      createCollectionScope: createCollectionScope3,
      useCollection: useCollection3,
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

// node_modules/@radix-ui/react-use-controllable-state/dist/index.mjs
var React9 = __toESM(require("react"), 1);

// node_modules/@radix-ui/primitive/dist/internal/is-development.false.mjs
var IS_DEVELOPMENT = !1;

// node_modules/@radix-ui/react-use-layout-effect/dist/index.mjs
var React7 = __toESM(require("react"), 1), useLayoutEffect2 = globalThis?.document ? React7.useLayoutEffect : () => {
};

// node_modules/@radix-ui/react-use-controllable-state/dist/index.mjs
var React23 = __toESM(require("react"), 1);

// node_modules/@radix-ui/react-use-effect-event/dist/index.mjs
var React8 = __toESM(require("react"), 1), __defProp9 = Object.defineProperty, __name8 = (target, value) => __defProp9(target, "name", { value, configurable: !0 }), useReactEffectEvent = React8[" useEffectEvent ".trim().toString()], useReactInsertionEffect = React8[" useInsertionEffect ".trim().toString()];
function useEffectEvent(callback) {
  if (typeof useReactEffectEvent == "function")
    return useReactEffectEvent(callback);
  let ref = React8.useRef(() => {
    throw new Error("Cannot call an event handler while rendering.");
  });
  return typeof useReactInsertionEffect == "function" ? useReactInsertionEffect(() => {
    ref.current = callback;
  }) : useLayoutEffect2(() => {
    ref.current = callback;
  }), React8.useMemo(() => ((...args) => ref.current?.(...args)), []);
}
__name8(useEffectEvent, "useEffectEvent");

// node_modules/@radix-ui/react-use-controllable-state/dist/index.mjs
var __defProp10 = Object.defineProperty, __name9 = (target, value) => __defProp10(target, "name", { value, configurable: !0 }), useInsertionEffect = React9[" useInsertionEffect ".trim().toString()] || useLayoutEffect2;
function useControllableState({
  prop,
  defaultProp,
  onChange = /* @__PURE__ */ __name9(() => {
  }, "onChange"),
  caller
}) {
  let [uncontrolledProp, setUncontrolledProp, onChangeRef] = useUncontrolledState({
    defaultProp,
    onChange
  }), isControlled = prop !== void 0, value = isControlled ? prop : uncontrolledProp;
  if (IS_DEVELOPMENT) {
    let isControlledRef = React9.useRef(prop !== void 0);
    React9.useEffect(() => {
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
  let setValue = React9.useCallback(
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
__name9(useControllableState, "useControllableState");
function useUncontrolledState({
  defaultProp,
  onChange
}) {
  let [value, setValue] = React9.useState(defaultProp), prevValueRef = React9.useRef(value), onChangeRef = React9.useRef(onChange);
  return useInsertionEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]), React9.useEffect(() => {
    prevValueRef.current !== value && (onChangeRef.current?.(value), prevValueRef.current = value);
  }, [value, prevValueRef]), [value, setValue, onChangeRef];
}
__name9(useUncontrolledState, "useUncontrolledState");
function isFunction(value) {
  return typeof value == "function";
}
__name9(isFunction, "isFunction");
var SYNC_STATE = /* @__PURE__ */ Symbol("RADIX:SYNC_STATE");
function useControllableStateReducer(reducer, userArgs, initialArg, init) {
  let { prop: controlledState, defaultProp, onChange: onChangeProp, caller } = userArgs, isControlled = controlledState !== void 0, onChange = useEffectEvent(onChangeProp);
  if (IS_DEVELOPMENT) {
    let isControlledRef = React23.useRef(controlledState !== void 0);
    React23.useEffect(() => {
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
  let [internalState, dispatch] = React23.useReducer(
    (state2, action) => {
      if (action.type === SYNC_STATE)
        return { ...state2, state: action.state };
      let next = reducer(state2, action);
      return isControlled && !Object.is(next.state, state2.state) && onChange(next.state), next;
    },
    ...args
  ), uncontrolledState = internalState.state, prevValueRef = React23.useRef(uncontrolledState);
  React23.useEffect(() => {
    prevValueRef.current !== uncontrolledState && (prevValueRef.current = uncontrolledState, isControlled || onChange(uncontrolledState));
  }, [uncontrolledState, prevValueRef, isControlled]);
  let state = React23.useMemo(() => controlledState !== void 0 ? { ...internalState, state: controlledState } : internalState, [internalState, controlledState]);
  return React23.useEffect(() => {
    isControlled && !Object.is(controlledState, internalState.state) && dispatch({ type: SYNC_STATE, state: controlledState });
  }, [controlledState, internalState.state, isControlled]), [state, dispatch];
}
__name9(useControllableStateReducer, "useControllableStateReducer");

// node_modules/@radix-ui/react-presence/dist/index.mjs
var React24 = __toESM(require("react"), 1);
var React10 = __toESM(require("react"), 1), __defProp11 = Object.defineProperty, __name10 = (target, value) => __defProp11(target, "name", { value, configurable: !0 });
function useStateMachine(initialState, machine) {
  return React10.useReducer((state, event) => machine[state][event] ?? state, initialState);
}
__name10(useStateMachine, "useStateMachine");
var Presence = /* @__PURE__ */ __name10((props) => {
  let { present, children } = props, presence = usePresence(present), child = typeof children == "function" ? children({ present: presence.isPresent }) : React24.Children.only(children), ref = useStableComposedRefs(presence.ref, getElementRef2(child));
  return typeof children == "function" || presence.isPresent ? React24.cloneElement(child, { ref }) : null;
}, "Presence");
function usePresence(present) {
  let [node, setNode] = React24.useState(), stylesRef = React24.useRef(null), prevPresentRef = React24.useRef(present), prevAnimationNameRef = React24.useRef("none"), mountAnimationNameRef = React24.useRef(void 0), initialState = present ? "mounted" : "unmounted", [state, send] = useStateMachine(initialState, {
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
  return React24.useEffect(() => {
    state === "mounted" ? (prevAnimationNameRef.current = mountAnimationNameRef.current ?? getAnimationName(stylesRef.current), mountAnimationNameRef.current = void 0) : prevAnimationNameRef.current = "none";
  }, [state]), useLayoutEffect2(() => {
    let styles = stylesRef.current, wasPresent = prevPresentRef.current;
    if (wasPresent !== present) {
      let prevAnimationName = prevAnimationNameRef.current, currentAnimationName = getAnimationName(styles);
      present ? (mountAnimationNameRef.current = currentAnimationName, send("MOUNT")) : currentAnimationName === "none" || styles?.display === "none" ? send("UNMOUNT") : send(wasPresent && prevAnimationName !== currentAnimationName ? "ANIMATION_OUT" : "UNMOUNT"), prevPresentRef.current = present;
    }
  }, [present, send]), useLayoutEffect2(() => {
    if (node) {
      let timeoutId, ownerWindow = node.ownerDocument.defaultView ?? window, handleAnimationEnd = /* @__PURE__ */ __name10((event) => {
        let isCurrentAnimation = getAnimationName(stylesRef.current).includes(CSS.escape(event.animationName));
        if (event.target === node && isCurrentAnimation && (send("ANIMATION_END"), !prevPresentRef.current)) {
          let currentFillMode = node.style.animationFillMode;
          node.style.animationFillMode = "forwards", timeoutId = ownerWindow.setTimeout(() => {
            node.style.animationFillMode === "forwards" && (node.style.animationFillMode = currentFillMode);
          });
        }
      }, "handleAnimationEnd"), handleAnimationStart = /* @__PURE__ */ __name10((event) => {
        event.target === node && (prevAnimationNameRef.current = getAnimationName(stylesRef.current));
      }, "handleAnimationStart");
      return node.addEventListener("animationstart", handleAnimationStart), node.addEventListener("animationcancel", handleAnimationEnd), node.addEventListener("animationend", handleAnimationEnd), () => {
        ownerWindow.clearTimeout(timeoutId), node.removeEventListener("animationstart", handleAnimationStart), node.removeEventListener("animationcancel", handleAnimationEnd), node.removeEventListener("animationend", handleAnimationEnd);
      };
    } else
      send("ANIMATION_END");
  }, [node, send]), {
    isPresent: ["mounted", "unmountSuspended"].includes(state),
    ref: React24.useCallback((node2) => {
      if (node2) {
        let styles = getComputedStyle(node2);
        stylesRef.current = styles, mountAnimationNameRef.current = getAnimationName(styles);
      } else
        stylesRef.current = null;
      setNode(node2);
    }, [])
  };
}
__name10(usePresence, "usePresence");
function setRef2(ref, value) {
  if (typeof ref == "function")
    return ref(value);
  ref != null && (ref.current = value);
}
__name10(setRef2, "setRef");
function useStableComposedRefs(...refs) {
  let refsRef = React24.useRef(refs);
  return refsRef.current = refs, React24.useCallback((node) => {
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
__name10(useStableComposedRefs, "useStableComposedRefs");
function getAnimationName(styles) {
  return styles?.animationName || "none";
}
__name10(getAnimationName, "getAnimationName");
function getElementRef2(element) {
  let getter = Object.getOwnPropertyDescriptor(element.props, "ref")?.get, mayWarn = getter && "isReactWarning" in getter && getter.isReactWarning;
  return mayWarn ? element.ref : (getter = Object.getOwnPropertyDescriptor(element, "ref")?.get, mayWarn = getter && "isReactWarning" in getter && getter.isReactWarning, mayWarn ? element.props.ref : element.props.ref || element.ref);
}
__name10(getElementRef2, "getElementRef");

// node_modules/@radix-ui/react-id/dist/index.mjs
var React11 = __toESM(require("react"), 1);
var __defProp12 = Object.defineProperty, __name11 = (target, value) => __defProp12(target, "name", { value, configurable: !0 }), useReactId = React11[" useId ".trim().toString()] || (() => {
}), count = 0;
function useId(deterministicId) {
  let [id, setId] = React11.useState(useReactId());
  return useLayoutEffect2(() => {
    deterministicId || setId((reactId) => reactId ?? String(count++));
  }, [deterministicId]), deterministicId || (id ? "radix-".concat(id) : "");
}
__name11(useId, "useId");

// node_modules/@radix-ui/react-direction/dist/index.mjs
var React12 = __toESM(require("react"), 1), import_jsx_runtime6 = require("react/jsx-runtime"), __defProp13 = Object.defineProperty, __name12 = (target, value) => __defProp13(target, "name", { value, configurable: !0 }), DirectionContext = React12.createContext(void 0);
function useDirection(localDir) {
  let globalDir = React12.useContext(DirectionContext);
  return localDir || globalDir || "ltr";
}
__name12(useDirection, "useDirection");

// node_modules/@radix-ui/react-dialog/dist/index.mjs
var dist_exports = {};
__export(dist_exports, {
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
var React28 = __toESM(require("react"), 1);

// node_modules/@radix-ui/react-dismissable-layer/dist/index.mjs
var React14 = __toESM(require("react"), 1);

// node_modules/@radix-ui/react-use-callback-ref/dist/index.mjs
var React13 = __toESM(require("react"), 1), __defProp14 = Object.defineProperty, __name13 = (target, value) => __defProp14(target, "name", { value, configurable: !0 });
function useCallbackRef(callback) {
  let callbackRef = React13.useRef(callback);
  return React13.useEffect(() => {
    callbackRef.current = callback;
  }), React13.useMemo(() => ((...args) => callbackRef.current?.(...args)), []);
}
__name13(useCallbackRef, "useCallbackRef");

// node_modules/@radix-ui/react-dismissable-layer/dist/index.mjs
var import_jsx_runtime7 = require("react/jsx-runtime"), __defProp15 = Object.defineProperty, __name14 = (target, value) => __defProp15(target, "name", { value, configurable: !0 }), CONTEXT_UPDATE = "dismissableLayer.update", POINTER_DOWN_OUTSIDE = "dismissableLayer.pointerDownOutside", FOCUS_OUTSIDE = "dismissableLayer.focusOutside", originalBodyPointerEvents, DismissableLayerContext = React14.createContext({
  layers: /* @__PURE__ */ new Set(),
  layersWithOutsidePointerEventsDisabled: /* @__PURE__ */ new Set(),
  branches: /* @__PURE__ */ new Set(),
  // Outside elements that belong to a layer's own dismiss affordance (eg, a
  // dialog overlay). Pressing them should dismiss the layer regardless of
  // whether or not they stop propagation.
  //
  // See https://github.com/radix-ui/primitives/issues/3346
  dismissableSurfaces: /* @__PURE__ */ new Set()
}), DismissableLayer = /* @__PURE__ */ React14.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name14(function(props, forwardedRef) {
    let {
      disableOutsidePointerEvents = !1,
      deferPointerDownOutside = !1,
      onEscapeKeyDown,
      onPointerDownOutside,
      onFocusOutside,
      onInteractOutside,
      onDismiss,
      ...layerProps
    } = props, context = React14.useContext(DismissableLayerContext), [node, setNode] = React14.useState(null), ownerDocument = node?.ownerDocument ?? globalThis?.document, [, force] = React14.useState({}), composedRefs = useComposedRefs(forwardedRef, setNode), layers = Array.from(context.layers), [highestLayerWithOutsidePointerEventsDisabled] = [
      ...context.layersWithOutsidePointerEventsDisabled
    ].slice(-1), highestLayerWithOutsidePointerEventsDisabledIndex = highestLayerWithOutsidePointerEventsDisabled ? layers.indexOf(highestLayerWithOutsidePointerEventsDisabled) : -1, index2 = node ? layers.indexOf(node) : -1, isBodyPointerEventsDisabled = context.layersWithOutsidePointerEventsDisabled.size > 0, isPointerEventsEnabled = index2 >= highestLayerWithOutsidePointerEventsDisabledIndex, isDeferredPointerDownOutsideRef = React14.useRef(!1), pointerDownOutside = usePointerDownOutside(
      (event) => {
        onPointerDownOutside?.(event), onInteractOutside?.(event), event.defaultPrevented || onDismiss?.();
      },
      {
        ownerDocument,
        deferPointerDownOutside,
        isDeferredPointerDownOutsideRef,
        dismissableSurfaces: context.dismissableSurfaces,
        shouldHandlePointerDownOutside: React14.useCallback(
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
    return React14.useEffect(() => {
      if (isHighestLayer)
        return ownerDocument.addEventListener("keydown", handleKeyDown, { capture: !0 }), () => ownerDocument.removeEventListener("keydown", handleKeyDown, { capture: !0 });
    }, [ownerDocument, isHighestLayer, handleKeyDown]), React14.useEffect(() => {
      if (node)
        return disableOutsidePointerEvents && (context.layersWithOutsidePointerEventsDisabled.size === 0 && (originalBodyPointerEvents = ownerDocument.body.style.pointerEvents, ownerDocument.body.style.pointerEvents = "none"), context.layersWithOutsidePointerEventsDisabled.add(node)), context.layers.add(node), dispatchUpdate(), () => {
          disableOutsidePointerEvents && (context.layersWithOutsidePointerEventsDisabled.delete(node), context.layersWithOutsidePointerEventsDisabled.size === 0 && (ownerDocument.body.style.pointerEvents = originalBodyPointerEvents));
        };
    }, [node, ownerDocument, disableOutsidePointerEvents, context]), React14.useEffect(() => () => {
      node && (context.layers.delete(node), context.layersWithOutsidePointerEventsDisabled.delete(node), dispatchUpdate());
    }, [node, context]), React14.useEffect(() => {
      let handleUpdate = /* @__PURE__ */ __name14(() => force({}), "handleUpdate");
      return document.addEventListener(CONTEXT_UPDATE, handleUpdate), () => document.removeEventListener(CONTEXT_UPDATE, handleUpdate);
    }, []), /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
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
  let context = React14.useContext(DismissableLayerContext), [node, setNode] = React14.useState(null);
  return React14.useEffect(() => {
    if (node)
      return context.dismissableSurfaces.add(node), () => {
        context.dismissableSurfaces.delete(node);
      };
  }, [node, context.dismissableSurfaces]), setNode;
}
__name14(useDismissableLayerSurface, "useDismissableLayerSurface");
var IS_TRUE = /* @__PURE__ */ __name14(() => !0, "IS_TRUE");
function usePointerDownOutside(onPointerDownOutside, args) {
  let {
    ownerDocument = globalThis?.document,
    deferPointerDownOutside = !1,
    isDeferredPointerDownOutsideRef,
    dismissableSurfaces,
    shouldHandlePointerDownOutside = IS_TRUE
  } = args, handlePointerDownOutside = useCallbackRef(onPointerDownOutside), isPointerInsideReactTreeRef = React14.useRef(!1), isPointerDownOutsideRef = React14.useRef(!1), interceptedOutsideInteractionEventsRef = React14.useRef(/* @__PURE__ */ new Map()), handleClickRef = React14.useRef(() => {
  });
  return React14.useEffect(() => {
    function resetOutsideInteraction() {
      isPointerDownOutsideRef.current = !1, isDeferredPointerDownOutsideRef.current = !1, interceptedOutsideInteractionEventsRef.current.clear();
    }
    __name14(resetOutsideInteraction, "resetOutsideInteraction");
    function isOutsideInteractionIntercepted() {
      return Array.from(interceptedOutsideInteractionEventsRef.current.values()).some(Boolean);
    }
    __name14(isOutsideInteractionIntercepted, "isOutsideInteractionIntercepted");
    function handleInteractionCapture(event) {
      if (!isPointerDownOutsideRef.current)
        return;
      let target = event.target;
      target instanceof Node && [...dismissableSurfaces].some((surface) => surface.contains(target)) || interceptedOutsideInteractionEventsRef.current.set(event.type, !0), event.type === "click" && window.setTimeout(() => {
        isPointerDownOutsideRef.current && handleClickRef.current();
      }, 0);
    }
    __name14(handleInteractionCapture, "handleInteractionCapture");
    function handleInteractionBubble(event) {
      isPointerDownOutsideRef.current && interceptedOutsideInteractionEventsRef.current.set(event.type, !1);
    }
    __name14(handleInteractionBubble, "handleInteractionBubble");
    let handlePointerDown = /* @__PURE__ */ __name14((event) => {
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
        if (__name14(handleAndDispatchPointerDownOutsideEvent2, "handleAndDispatchPointerDownOutsideEvent"), !shouldHandlePointerDownOutside(event.target)) {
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
    onPointerDownCapture: /* @__PURE__ */ __name14(() => isPointerInsideReactTreeRef.current = !0, "onPointerDownCapture")
  };
}
__name14(usePointerDownOutside, "usePointerDownOutside");
function useFocusOutside(onFocusOutside, ownerDocument = globalThis?.document) {
  let handleFocusOutside = useCallbackRef(onFocusOutside), isFocusInsideReactTreeRef = React14.useRef(!1);
  return React14.useEffect(() => {
    let handleFocus = /* @__PURE__ */ __name14((event) => {
      event.target && !isFocusInsideReactTreeRef.current && handleAndDispatchCustomEvent(FOCUS_OUTSIDE, handleFocusOutside, { originalEvent: event }, {
        discrete: !1
      });
    }, "handleFocus");
    return ownerDocument.addEventListener("focusin", handleFocus), () => ownerDocument.removeEventListener("focusin", handleFocus);
  }, [ownerDocument, handleFocusOutside]), {
    onFocusCapture: /* @__PURE__ */ __name14(() => isFocusInsideReactTreeRef.current = !0, "onFocusCapture"),
    onBlurCapture: /* @__PURE__ */ __name14(() => isFocusInsideReactTreeRef.current = !1, "onBlurCapture")
  };
}
__name14(useFocusOutside, "useFocusOutside");
function dispatchUpdate() {
  let event = new CustomEvent(CONTEXT_UPDATE);
  document.dispatchEvent(event);
}
__name14(dispatchUpdate, "dispatchUpdate");
function handleAndDispatchCustomEvent(name, handler, detail, { discrete }) {
  let target = detail.originalEvent.target, event = new CustomEvent(name, { bubbles: !1, cancelable: !0, detail });
  handler && target.addEventListener(name, handler, { once: !0 }), discrete ? dispatchDiscreteCustomEvent(target, event) : target.dispatchEvent(event);
}
__name14(handleAndDispatchCustomEvent, "handleAndDispatchCustomEvent");

// node_modules/@radix-ui/react-focus-scope/dist/index.mjs
var React15 = __toESM(require("react"), 1);
var import_jsx_runtime8 = require("react/jsx-runtime"), __defProp16 = Object.defineProperty, __name15 = (target, value) => __defProp16(target, "name", { value, configurable: !0 }), AUTOFOCUS_ON_MOUNT = "focusScope.autoFocusOnMount", AUTOFOCUS_ON_UNMOUNT = "focusScope.autoFocusOnUnmount", EVENT_OPTIONS = { bubbles: !1, cancelable: !0 }, FocusScope = /* @__PURE__ */ React15.forwardRef(
  /* @__PURE__ */ __name15(function(props, forwardedRef) {
    let {
      loop = !1,
      trapped = !1,
      onMountAutoFocus: onMountAutoFocusProp,
      onUnmountAutoFocus: onUnmountAutoFocusProp,
      ...scopeProps
    } = props, [container, setContainer] = React15.useState(null), onMountAutoFocus = useCallbackRef(onMountAutoFocusProp), onUnmountAutoFocus = useCallbackRef(onUnmountAutoFocusProp), lastFocusedElementRef = React15.useRef(null), composedRefs = useComposedRefs(forwardedRef, setContainer), focusScope = React15.useRef({
      paused: !1,
      pause() {
        this.paused = !0;
      },
      resume() {
        this.paused = !1;
      }
    }).current;
    React15.useEffect(() => {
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
        __name15(handleFocusIn2, "handleFocusIn"), __name15(handleFocusOut2, "handleFocusOut"), __name15(handleMutations2, "handleMutations"), document.addEventListener("focusin", handleFocusIn2), document.addEventListener("focusout", handleFocusOut2);
        let mutationObserver = new MutationObserver(handleMutations2);
        return container && mutationObserver.observe(container, { childList: !0, subtree: !0 }), () => {
          document.removeEventListener("focusin", handleFocusIn2), document.removeEventListener("focusout", handleFocusOut2), mutationObserver.disconnect();
        };
      }
    }, [trapped, container, focusScope.paused]), React15.useEffect(() => {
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
    let handleKeyDown = React15.useCallback(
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
    return /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(Primitive.div, { tabIndex: -1, ...scopeProps, ref: composedRefs, onKeyDown: handleKeyDown });
  }, "FocusScope")
);
function focusFirst(candidates, { select = !1 } = {}) {
  let previouslyFocusedElement = document.activeElement;
  for (let candidate of candidates)
    if (focus(candidate, { select }), document.activeElement !== previouslyFocusedElement) return;
}
__name15(focusFirst, "focusFirst");
function getTabbableEdges(container) {
  let candidates = getTabbableCandidates(container), first = findVisible(candidates, container), last = findVisible(candidates.reverse(), container);
  return [first, last];
}
__name15(getTabbableEdges, "getTabbableEdges");
function getTabbableCandidates(container) {
  let nodes = [], walker = document.createTreeWalker(container, NodeFilter.SHOW_ELEMENT, {
    acceptNode: /* @__PURE__ */ __name15((node) => {
      let isHiddenInput = node.tagName === "INPUT" && node.type === "hidden";
      return node.disabled || node.hidden || isHiddenInput ? NodeFilter.FILTER_SKIP : node.tabIndex >= 0 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
    }, "acceptNode")
  });
  for (; walker.nextNode(); ) nodes.push(walker.currentNode);
  return nodes;
}
__name15(getTabbableCandidates, "getTabbableCandidates");
function findVisible(elements, container) {
  let canUseCheckVisibility = typeof container.checkVisibility == "function" && container.checkVisibility({ checkVisibilityCSS: !0 });
  for (let element of elements)
    if (!(canUseCheckVisibility ? !element.checkVisibility({ checkVisibilityCSS: !0 }) : isHidden(element, { upTo: container })))
      return element;
}
__name15(findVisible, "findVisible");
function isHidden(node, { upTo }) {
  if (getComputedStyle(node).visibility === "hidden") return !0;
  for (; node; ) {
    if (upTo !== void 0 && node === upTo) return !1;
    if (getComputedStyle(node).display === "none") return !0;
    node = node.parentElement;
  }
  return !1;
}
__name15(isHidden, "isHidden");
function isSelectableInput(element) {
  return element instanceof HTMLInputElement && "select" in element;
}
__name15(isSelectableInput, "isSelectableInput");
function focus(element, { select = !1 } = {}) {
  if (element && element.focus) {
    let previouslyFocusedElement = document.activeElement;
    element.focus({ preventScroll: !0 }), element !== previouslyFocusedElement && isSelectableInput(element) && select && element.select();
  }
}
__name15(focus, "focus");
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
__name15(createFocusScopesStack, "createFocusScopesStack");
function arrayRemove(array, item) {
  let updatedArray = [...array], index2 = updatedArray.indexOf(item);
  return index2 !== -1 && updatedArray.splice(index2, 1), updatedArray;
}
__name15(arrayRemove, "arrayRemove");
function removeLinks(items) {
  return items.filter((item) => item.tagName !== "A");
}
__name15(removeLinks, "removeLinks");

// node_modules/@radix-ui/react-portal/dist/index.mjs
var React16 = __toESM(require("react"), 1), ReactDOM2 = __toESM(require("react-dom"), 1);
var import_jsx_runtime9 = require("react/jsx-runtime"), __defProp17 = Object.defineProperty, __name16 = (target, value) => __defProp17(target, "name", { value, configurable: !0 }), Portal = /* @__PURE__ */ React16.forwardRef(
  /* @__PURE__ */ __name16(function(props, forwardedRef) {
    let { container: containerProp, ...portalProps } = props, [mounted, setMounted] = React16.useState(!1);
    useLayoutEffect2(() => setMounted(!0), []);
    let container = containerProp || mounted && globalThis?.document?.body;
    return container ? ReactDOM2.createPortal(/* @__PURE__ */ (0, import_jsx_runtime9.jsx)(Primitive.div, { ...portalProps, ref: forwardedRef }), container) : null;
  }, "Portal")
);

// node_modules/@radix-ui/react-focus-guards/dist/index.mjs
var React17 = __toESM(require("react"), 1), __defProp18 = Object.defineProperty, __name17 = (target, value) => __defProp18(target, "name", { value, configurable: !0 }), count2 = 0, guards = null;
function FocusGuards(props) {
  return useFocusGuards(), props.children;
}
__name17(FocusGuards, "FocusGuards");
function useFocusGuards() {
  React17.useEffect(() => {
    guards || (guards = { start: createFocusGuard(), end: createFocusGuard() });
    let { start, end } = guards;
    return document.body.firstElementChild !== start && document.body.insertAdjacentElement("afterbegin", start), document.body.lastElementChild !== end && document.body.insertAdjacentElement("beforeend", end), count2++, () => {
      count2 === 1 && (guards?.start.remove(), guards?.end.remove(), guards = null), count2 = Math.max(0, count2 - 1);
    };
  }, []);
}
__name17(useFocusGuards, "useFocusGuards");
function createFocusGuard() {
  let element = document.createElement("span");
  return element.setAttribute("data-radix-focus-guard", ""), element.tabIndex = 0, element.style.outline = "none", element.style.opacity = "0", element.style.position = "fixed", element.style.pointerEvents = "none", element;
}
__name17(createFocusGuard, "createFocusGuard");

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
var React27 = __toESM(require("react"));

// node_modules/react-remove-scroll/dist/es2015/UI.js
var React20 = __toESM(require("react"));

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
var React18 = __toESM(require("react"));
var useIsomorphicLayoutEffect = typeof window < "u" ? React18.useLayoutEffect : React18.useEffect, currentValues = /* @__PURE__ */ new WeakMap();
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
var React19 = __toESM(require("react")), SideCar = function(_a) {
  var sideCar = _a.sideCar, rest = __rest(_a, ["sideCar"]);
  if (!sideCar)
    throw new Error("Sidecar: please provide `sideCar` property to import the right car");
  var Target = sideCar.read();
  if (!Target)
    throw new Error("Sidecar medium not found");
  return React19.createElement(Target, __assign({}, rest));
};
SideCar.isSideCarExport = !0;
function exportSidecar(medium, exported) {
  return medium.useMedium(exported), SideCar;
}

// node_modules/react-remove-scroll/dist/es2015/medium.js
var effectCar = createSidecarMedium();

// node_modules/react-remove-scroll/dist/es2015/UI.js
var nothing = function() {
}, RemoveScroll = React20.forwardRef(function(props, parentRef) {
  var ref = React20.useRef(null), _a = React20.useState({
    onScrollCapture: nothing,
    onWheelCapture: nothing,
    onTouchMoveCapture: nothing
  }), callbacks = _a[0], setCallbacks = _a[1], forwardProps = props.forwardProps, children = props.children, className = props.className, removeScrollBar = props.removeScrollBar, enabled = props.enabled, shards = props.shards, sideCar = props.sideCar, noRelative = props.noRelative, noIsolation = props.noIsolation, inert = props.inert, allowPinchZoom = props.allowPinchZoom, _b = props.as, Container = _b === void 0 ? "div" : _b, gapMode = props.gapMode, rest = __rest(props, ["forwardProps", "children", "className", "removeScrollBar", "enabled", "shards", "sideCar", "noRelative", "noIsolation", "inert", "allowPinchZoom", "as", "gapMode"]), SideCar2 = sideCar, containerRef = useMergeRefs([ref, parentRef]), containerProps = __assign(__assign({}, rest), callbacks);
  return React20.createElement(
    React20.Fragment,
    null,
    enabled && React20.createElement(SideCar2, { sideCar: effectCar, removeScrollBar, shards, noRelative, noIsolation, inert, setCallbacks, allowPinchZoom: !!allowPinchZoom, lockRef: ref, gapMode }),
    forwardProps ? React20.cloneElement(React20.Children.only(children), __assign(__assign({}, containerProps), { ref: containerRef })) : React20.createElement(Container, __assign({}, containerProps, { className, ref: containerRef }), children)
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
var React26 = __toESM(require("react"));

// node_modules/react-remove-scroll-bar/dist/es2015/component.js
var React25 = __toESM(require("react"));

// node_modules/react-style-singleton/dist/es2015/hook.js
var React21 = __toESM(require("react"));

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
    React21.useEffect(function() {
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
  React25.useEffect(function() {
    return document.body.setAttribute(lockAttribute, (getCurrentUseCounter() + 1).toString()), function() {
      var newCounter = getCurrentUseCounter() - 1;
      newCounter <= 0 ? document.body.removeAttribute(lockAttribute) : document.body.setAttribute(lockAttribute, newCounter.toString());
    };
  }, []);
}, RemoveScrollBar = function(_a) {
  var noRelative = _a.noRelative, noImportant = _a.noImportant, _b = _a.gapMode, gapMode = _b === void 0 ? "margin" : _b;
  useLockAttribute();
  var gap = React25.useMemo(function() {
    return getGapWidth(gapMode);
  }, [gapMode]);
  return React25.createElement(Style, { styles: getStyles(gap, !noRelative, gapMode, noImportant ? "" : "!important") });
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
}, getDirectionFactor = function(axis, direction2) {
  return axis === "h" && direction2 === "rtl" ? -1 : 1;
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
  var shouldPreventQueue = React26.useRef([]), touchStartRef = React26.useRef([0, 0]), activeAxis = React26.useRef(), id = React26.useState(idCounter++)[0], Style2 = React26.useState(styleSingleton)[0], lastProps = React26.useRef(props);
  React26.useEffect(function() {
    lastProps.current = props;
  }, [props]), React26.useEffect(function() {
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
  var shouldCancelEvent = React26.useCallback(function(event, parent) {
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
  }, []), shouldPrevent = React26.useCallback(function(_event) {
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
  }, []), shouldCancel = React26.useCallback(function(name, delta, target, should) {
    var event = { name, delta, target, should, shadowParent: getOutermostShadowParent(target) };
    shouldPreventQueue.current.push(event), setTimeout(function() {
      shouldPreventQueue.current = shouldPreventQueue.current.filter(function(e) {
        return e !== event;
      });
    }, 1);
  }, []), scrollTouchStart = React26.useCallback(function(event) {
    touchStartRef.current = getTouchXY(event), activeAxis.current = void 0;
  }, []), scrollWheel = React26.useCallback(function(event) {
    shouldCancel(event.type, getDeltaXY(event), event.target, shouldCancelEvent(event, props.lockRef.current));
  }, []), scrollTouchMove = React26.useCallback(function(event) {
    shouldCancel(event.type, getTouchXY(event), event.target, shouldCancelEvent(event, props.lockRef.current));
  }, []);
  React26.useEffect(function() {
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
  return React26.createElement(
    React26.Fragment,
    null,
    inert ? React26.createElement(Style2, { styles: generateStyle(id) }) : null,
    removeScrollBar ? React26.createElement(RemoveScrollBar, { noRelative: props.noRelative, gapMode: props.gapMode }) : null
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
var ReactRemoveScroll = React27.forwardRef(function(props, ref) {
  return React27.createElement(RemoveScroll, __assign({}, props, { ref, sideCar: sidecar_default }));
});
ReactRemoveScroll.classNames = RemoveScroll.classNames;
var Combination_default = ReactRemoveScroll;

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

// node_modules/@radix-ui/react-dialog/dist/index.mjs
var import_jsx_runtime10 = require("react/jsx-runtime"), __defProp19 = Object.defineProperty, __name18 = (target, value) => __defProp19(target, "name", { value, configurable: !0 }), DIALOG_NAME = "Dialog", [createDialogContext, createDialogScope] = createContextScope(DIALOG_NAME), [DialogProvider, useDialogContext] = createDialogContext(DIALOG_NAME), Dialog = /* @__PURE__ */ __name18((props) => {
  let {
    __scopeDialog,
    children,
    open: openProp,
    defaultOpen,
    onOpenChange,
    modal = !0
  } = props, triggerRef = React28.useRef(null), contentRef = React28.useRef(null), [open, setOpen] = useControllableState({
    prop: openProp,
    defaultProp: defaultOpen ?? !1,
    onChange: onOpenChange,
    caller: DIALOG_NAME
  }), [titleCount, setTitleCount] = React28.useState(0), [descriptionCount, setDescriptionCount] = React28.useState(0);
  return /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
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
      onOpenToggle: React28.useCallback(() => setOpen((prevOpen) => !prevOpen), [setOpen]),
      modal,
      children
    }
  );
}, "Dialog"), TRIGGER_NAME = "DialogTrigger", DialogTrigger = /* @__PURE__ */ React28.forwardRef(
  /* @__PURE__ */ __name18(function(props, forwardedRef) {
    let { __scopeDialog, ...triggerProps } = props, context = useDialogContext(TRIGGER_NAME, __scopeDialog), composedTriggerRef = useComposedRefs(forwardedRef, context.triggerRef);
    return /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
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
), PORTAL_NAME = "DialogPortal", [PortalProvider, usePortalContext] = createDialogContext(PORTAL_NAME, {
  forceMount: void 0
}), DialogPortal = /* @__PURE__ */ __name18((props) => {
  let { __scopeDialog, forceMount, children, container } = props, context = useDialogContext(PORTAL_NAME, __scopeDialog);
  return /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(PortalProvider, { scope: __scopeDialog, forceMount, children: React28.Children.map(children, (child) => /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(Presence, { present: forceMount || context.open, children: /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(Portal, { asChild: !0, container, children: child }) })) });
}, "DialogPortal"), OVERLAY_NAME = "DialogOverlay", DialogOverlay = /* @__PURE__ */ React28.forwardRef(
  /* @__PURE__ */ __name18(function(props, forwardedRef) {
    let portalContext = usePortalContext(OVERLAY_NAME, props.__scopeDialog), { forceMount = portalContext.forceMount, ...overlayProps } = props, context = useDialogContext(OVERLAY_NAME, props.__scopeDialog);
    return context.modal ? /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(Presence, { present: forceMount || context.open, children: /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(DialogOverlayImpl, { ...overlayProps, ref: forwardedRef }) }) : null;
  }, "DialogOverlay")
), Slot = createSlot("DialogOverlay.RemoveScroll"), DialogOverlayImpl = /* @__PURE__ */ React28.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name18(function(props, forwardedRef) {
    let { __scopeDialog, ...overlayProps } = props, context = useDialogContext(OVERLAY_NAME, __scopeDialog), registerDismissableSurface = useDismissableLayerSurface(), composedRefs = useComposedRefs(forwardedRef, registerDismissableSurface);
    return (
      // Make sure `Content` is scrollable even when it doesn't live inside `RemoveScroll`
      // ie. when `Overlay` and `Content` are siblings
      /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(Combination_default, { as: Slot, allowPinchZoom: !0, shards: [context.contentRef], children: /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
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
), CONTENT_NAME = "DialogContent", DialogContent = /* @__PURE__ */ React28.forwardRef(
  /* @__PURE__ */ __name18(function(props, forwardedRef) {
    let portalContext = usePortalContext(CONTENT_NAME, props.__scopeDialog), { forceMount = portalContext.forceMount, ...contentProps } = props, context = useDialogContext(CONTENT_NAME, props.__scopeDialog);
    return /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(Presence, { present: forceMount || context.open, children: context.modal ? /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(DialogContentModal, { ...contentProps, ref: forwardedRef }) : /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(DialogContentNonModal, { ...contentProps, ref: forwardedRef }) });
  }, "DialogContent")
), DialogContentModal = /* @__PURE__ */ React28.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name18(function(props, forwardedRef) {
    let context = useDialogContext(CONTENT_NAME, props.__scopeDialog), contentRef = React28.useRef(null), composedRefs = useComposedRefs(forwardedRef, context.contentRef, contentRef);
    return React28.useEffect(() => {
      let content = contentRef.current;
      if (content) return hideOthers(content);
    }, []), /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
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
), DialogContentNonModal = /* @__PURE__ */ React28.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name18(function(props, forwardedRef) {
    let context = useDialogContext(CONTENT_NAME, props.__scopeDialog), hasInteractedOutsideRef = React28.useRef(!1), hasPointerDownOutsideRef = React28.useRef(!1);
    return /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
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
), DialogContentImpl = /* @__PURE__ */ React28.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name18(function(props, forwardedRef) {
    let { __scopeDialog, trapFocus, onOpenAutoFocus, onCloseAutoFocus, ...contentProps } = props, context = useDialogContext(CONTENT_NAME, __scopeDialog);
    return useFocusGuards(), /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(import_jsx_runtime10.Fragment, { children: /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
      FocusScope,
      {
        asChild: !0,
        loop: !0,
        trapped: trapFocus,
        onMountAutoFocus: onOpenAutoFocus,
        onUnmountAutoFocus: onCloseAutoFocus,
        children: /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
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
), TITLE_NAME = "DialogTitle", DialogTitle = /* @__PURE__ */ React28.forwardRef(
  /* @__PURE__ */ __name18(function(props, forwardedRef) {
    let { __scopeDialog, ...titleProps } = props, context = useDialogContext(TITLE_NAME, __scopeDialog), { setTitleCount } = context;
    return useLayoutEffect2(() => (setTitleCount((count3) => count3 + 1), () => setTitleCount((count3) => count3 - 1)), [setTitleCount]), /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(Primitive.h2, { id: context.titleId, ...titleProps, ref: forwardedRef });
  }, "DialogTitle")
), DESCRIPTION_NAME = "DialogDescription", DialogDescription = /* @__PURE__ */ React28.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name18(function(props, forwardedRef) {
    let { __scopeDialog, ...descriptionProps } = props, context = useDialogContext(DESCRIPTION_NAME, __scopeDialog), { setDescriptionCount } = context;
    return useLayoutEffect2(() => (setDescriptionCount((count3) => count3 + 1), () => setDescriptionCount((count3) => count3 - 1)), [setDescriptionCount]), /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(Primitive.p, { id: context.descriptionId, ...descriptionProps, ref: forwardedRef });
  }, "DialogDescription")
), CLOSE_NAME = "DialogClose", DialogClose = /* @__PURE__ */ React28.forwardRef(
  /* @__PURE__ */ __name18(function(props, forwardedRef) {
    let { __scopeDialog, ...closeProps } = props, context = useDialogContext(CLOSE_NAME, __scopeDialog);
    return /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
      Primitive.button,
      {
        type: "button",
        ...closeProps,
        ref: forwardedRef,
        onClick: composeEventHandlers(props.onClick, () => context.onOpenChange(!1))
      }
    );
  }, "DialogClose")
), WarningProvider = /* @__PURE__ */ __name18((props) => props.children, "WarningProvider");
function getState(open) {
  return open ? "open" : "closed";
}
__name18(getState, "getState");

// node_modules/@radix-ui/react-use-size/dist/index.mjs
var React29 = __toESM(require("react"), 1);
var __defProp20 = Object.defineProperty, __name19 = (target, value) => __defProp20(target, "name", { value, configurable: !0 });
function useSize(element) {
  let [size4, setSize] = React29.useState(void 0);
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
__name19(useSize, "useSize");

// node_modules/@radix-ui/react-menu/dist/index.mjs
var React35 = __toESM(require("react"), 1);

// node_modules/@radix-ui/react-popper/dist/index.mjs
var React32 = __toESM(require("react"), 1);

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
function getOppositeAxisPlacements(placement, flipAlignment, direction2, rtl) {
  let alignment = getAlignment(placement), list = getSideList(getSide(placement), direction2 === "start", rtl);
  return alignment && (list = list.map((side) => side + "-" + alignment), flipAlignment && (list = list.concat(list.map(getOppositeAlignmentPlacement)))), list;
}
function getOppositePlacement(placement) {
  let side = getSide(placement);
  return oppositeSideMap[side] + placement.slice(side.length);
}
function expandPaddingObject(padding) {
  var _padding$top, _padding$right, _padding$bottom, _padding$left;
  return {
    top: (_padding$top = padding.top) != null ? _padding$top : 0,
    right: (_padding$right = padding.right) != null ? _padding$right : 0,
    bottom: (_padding$bottom = padding.bottom) != null ? _padding$bottom : 0,
    left: (_padding$left = padding.left) != null ? _padding$left : 0
  };
}
function getPaddingObject(padding) {
  return typeof padding != "number" ? expandPaddingObject(padding) : {
    top: padding,
    right: padding,
    bottom: padding,
    left: padding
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
    padding = 0
  } = evaluate(options2, state), paddingObject = getPaddingObject(padding), element = elements[altBoundary ? elementContext === "floating" ? "reference" : "floating" : elementContext], clippingClientRect = rectToClientRect(await platform2.getClippingRect({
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
      padding = 0
    } = evaluate(options2, state) || {};
    if (element == null)
      return {};
    let paddingObject = getPaddingObject(padding), coords = {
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
        apply: apply2 = () => {
        },
        ...detectOverflowOptions
      } = evaluate(options2, state), overflow = await platform2.detectOverflow(state, detectOverflowOptions), side = getSide(placement), alignment = getAlignment(placement), isYAxis = getSideAxis(placement) === "y", {
        width,
        height
      } = rects.floating, heightSide, widthSide;
      side === "top" || side === "bottom" ? (heightSide = side, widthSide = alignment === (await (platform2.isRTL == null ? void 0 : platform2.isRTL(elements.floating)) ? "start" : "end") ? "left" : "right") : (widthSide = side, heightSide = alignment === "end" ? "top" : "bottom");
      let maximumClippingHeight = height - overflow.top - overflow.bottom, maximumClippingWidth = width - overflow.left - overflow.right, overflowAvailableHeight = min(height - overflow[heightSide], maximumClippingHeight), overflowAvailableWidth = min(width - overflow[widthSide], maximumClippingWidth), shiftData = state.middlewareData.shift, noShift = !shiftData, availableHeight = overflowAvailableHeight, availableWidth = overflowAvailableWidth;
      shiftData != null && shiftData.enabled.x && (availableWidth = maximumClippingWidth), shiftData != null && shiftData.enabled.y && (availableHeight = maximumClippingHeight), noShift && !alignment && (isYAxis ? availableWidth = width - 2 * max(overflow.left, overflow.right) : availableHeight = height - 2 * max(overflow.top, overflow.bottom)), await apply2({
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
  let isLayoutViewport = rootBoundary === "layoutViewport", win = getWindow(element), html = getDocumentElement(element), visualViewport = win.visualViewport, width = html.clientWidth, height = html.clientHeight, x = 0, y = 0;
  if (visualViewport) {
    let layoutRelativeClientCoords = !isWebKit() || strategy === "fixed";
    isLayoutViewport ? layoutRelativeClientCoords || (x = -visualViewport.offsetLeft, y = -visualViewport.offsetTop) : (width = visualViewport.width, height = visualViewport.height, layoutRelativeClientCoords && (x = visualViewport.offsetLeft, y = visualViewport.offsetTop));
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
var React30 = __toESM(require("react"), 1), import_react3 = require("react"), ReactDOM3 = __toESM(require("react-dom"), 1), isClient = typeof document < "u", noop = function() {
}, index = isClient ? import_react3.useLayoutEffect : noop;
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
  let ref = React30.useRef(value);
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
  } = options2, [data, setData] = React30.useState({
    x: 0,
    y: 0,
    strategy,
    placement,
    middlewareData: {},
    isPositioned: !1
  }), [latestMiddleware, setLatestMiddleware] = React30.useState(middleware);
  deepEqual(latestMiddleware, middleware) || setLatestMiddleware(middleware);
  let [_reference, _setReference] = React30.useState(null), [_floating, _setFloating] = React30.useState(null), setReference = React30.useCallback((node) => {
    node !== referenceRef.current && (referenceRef.current = node, _setReference(node));
  }, []), setFloating = React30.useCallback((node) => {
    node !== floatingRef.current && (floatingRef.current = node, _setFloating(node));
  }, []), referenceEl = externalReference || _reference, floatingEl = externalFloating || _floating, referenceRef = React30.useRef(null), floatingRef = React30.useRef(null), dataRef = React30.useRef(data), hasWhileElementsMounted = whileElementsMounted != null, whileElementsMountedRef = useLatestRef(whileElementsMounted), platformRef = useLatestRef(platform2), openRef = useLatestRef(open), update = React30.useCallback(() => {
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
      isMountedRef.current && !deepEqual(dataRef.current, fullData) && (dataRef.current = fullData, ReactDOM3.flushSync(() => {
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
  let isMountedRef = React30.useRef(!1);
  index(() => (isMountedRef.current = !0, () => {
    isMountedRef.current = !1;
  }), []), index(() => {
    if (referenceEl && (referenceRef.current = referenceEl), floatingEl && (floatingRef.current = floatingEl), referenceEl && floatingEl) {
      if (whileElementsMountedRef.current)
        return whileElementsMountedRef.current(referenceEl, floatingEl, update);
      update();
    }
  }, [referenceEl, floatingEl, update, whileElementsMountedRef, hasWhileElementsMounted]);
  let refs = React30.useMemo(() => ({
    reference: referenceRef,
    floating: floatingRef,
    setReference,
    setFloating
  }), [setReference, setFloating]), elements = React30.useMemo(() => ({
    reference: referenceEl,
    floating: floatingEl
  }), [referenceEl, floatingEl]), floatingStyles = React30.useMemo(() => {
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
  return React30.useMemo(() => ({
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
        padding
      } = typeof options2 == "function" ? options2(state) : options2;
      return element && isRef(element) ? element.current != null ? arrow2({
        element: element.current,
        padding
      }).fn(state) : {} : element ? arrow2({
        element,
        padding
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

// node_modules/@radix-ui/react-arrow/dist/index.mjs
var React31 = __toESM(require("react"), 1);
var import_jsx_runtime11 = require("react/jsx-runtime"), __defProp21 = Object.defineProperty, __name20 = (target, value) => __defProp21(target, "name", { value, configurable: !0 }), Arrow = /* @__PURE__ */ React31.forwardRef(
  /* @__PURE__ */ __name20(function(props, forwardedRef) {
    let { children, width = 10, height = 5, ...arrowProps } = props;
    return /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
      Primitive.svg,
      {
        ...arrowProps,
        ref: forwardedRef,
        width,
        height,
        viewBox: "0 0 30 10",
        preserveAspectRatio: "none",
        children: props.asChild ? children : /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("polygon", { points: "0,0 30,0 15,10" })
      }
    );
  }, "Arrow")
), Root2 = Arrow;

// node_modules/@radix-ui/react-popper/dist/index.mjs
var import_jsx_runtime12 = require("react/jsx-runtime"), __defProp22 = Object.defineProperty, __name21 = (target, value) => __defProp22(target, "name", { value, configurable: !0 });
var POPPER_NAME = "Popper", [createPopperContext, createPopperScope] = createContextScope(POPPER_NAME), [PopperProvider, usePopperContext] = createPopperContext(POPPER_NAME), Popper = /* @__PURE__ */ __name21((props) => {
  let { __scopePopper, children } = props, [anchor, setAnchor] = React32.useState(null), [placementState, setPlacementState] = React32.useState(void 0);
  return /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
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
}, "Popper"), ANCHOR_NAME = "PopperAnchor", PopperAnchor = /* @__PURE__ */ React32.forwardRef(
  /* @__PURE__ */ __name21(function(props, forwardedRef) {
    let { __scopePopper, virtualRef, ...anchorProps } = props, context = usePopperContext(ANCHOR_NAME, __scopePopper), ref = React32.useRef(null), onAnchorChange = context.onAnchorChange, callbackRef = React32.useCallback(
      (node) => {
        ref.current = node, node && onAnchorChange(node);
      },
      [onAnchorChange]
    ), composedRefs = useComposedRefs(forwardedRef, callbackRef), anchorRef = React32.useRef(null);
    React32.useEffect(() => {
      if (!virtualRef)
        return;
      let previousAnchor = anchorRef.current;
      anchorRef.current = virtualRef.current, previousAnchor !== anchorRef.current && onAnchorChange(anchorRef.current);
    });
    let sideAndAlign = context.placementState && getSideAndAlignFromPlacement(context.placementState), placedSide = sideAndAlign?.[0], placedAlign = sideAndAlign?.[1];
    return virtualRef ? null : /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
      Primitive.div,
      {
        "data-radix-popper-side": placedSide,
        "data-radix-popper-align": placedAlign,
        ...anchorProps,
        ref: composedRefs
      }
    );
  }, "PopperAnchor")
), CONTENT_NAME2 = "PopperContent", [PopperContentProvider, useContentContext] = createPopperContext(CONTENT_NAME2), PopperContent = /* @__PURE__ */ React32.forwardRef(
  /* @__PURE__ */ __name21(function(props, forwardedRef) {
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
    } = props, context = usePopperContext(CONTENT_NAME2, __scopePopper), [content, setContent] = React32.useState(null), composedRefs = useComposedRefs(forwardedRef, setContent), [arrow4, setArrow] = React32.useState(null), arrowSize = useSize(arrow4), arrowWidth = arrowSize?.width ?? 0, arrowHeight = arrowSize?.height ?? 0, desiredPlacement = side + (align !== "center" ? "-" + align : ""), collisionPadding = typeof collisionPaddingProp == "number" ? collisionPaddingProp : { top: 0, right: 0, bottom: 0, left: 0, ...collisionPaddingProp }, boundary = Array.isArray(collisionBoundary) ? collisionBoundary : [collisionBoundary], hasExplicitBoundaries = boundary.length > 0, detectOverflowOptions = {
      padding: collisionPadding,
      boundary: boundary.filter(isNotNull),
      // with `strategy: 'fixed'`, this is the only way to get it to respect boundaries
      altBoundary: hasExplicitBoundaries
    }, { refs, floatingStyles, placement, isPositioned, middlewareData } = useFloating({
      // default to `fixed` strategy so users don't have to pick and we also avoid focus scroll issues
      strategy: "fixed",
      placement: desiredPlacement,
      whileElementsMounted: /* @__PURE__ */ __name21((...args) => autoUpdate(...args, {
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
          apply: /* @__PURE__ */ __name21(({ elements, rects, availableWidth, availableHeight }) => {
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
    let arrowX = middlewareData.arrow?.x, arrowY = middlewareData.arrow?.y, cannotCenterArrow = middlewareData.arrow?.centerOffset !== 0, [contentZIndex, setContentZIndex] = React32.useState();
    return useLayoutEffect2(() => {
      content && setContentZIndex(window.getComputedStyle(content).zIndex);
    }, [content]), /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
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
        children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
          PopperContentProvider,
          {
            scope: __scopePopper,
            placedSide,
            placedAlign,
            onArrowChange: setArrow,
            arrowX,
            arrowY,
            shouldHideArrow: cannotCenterArrow,
            children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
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
}, PopperArrow = /* @__PURE__ */ React32.forwardRef(
  /* @__PURE__ */ __name21(function(props, forwardedRef) {
    let { __scopePopper, ...arrowProps } = props, contentContext = useContentContext(ARROW_NAME, __scopePopper), baseSide = OPPOSITE_SIDE[contentContext.placedSide];
    return (
      // we have to use an extra wrapper because `ResizeObserver` (used by `useSize`)
      // doesn't report size as we'd expect on SVG elements.
      // it reports their bounding box which is effectively the largest path inside the SVG.
      /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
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
          children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
            Root2,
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
__name21(isNotNull, "isNotNull");
var transformOrigin = /* @__PURE__ */ __name21((options2) => ({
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
__name21(getSideAndAlignFromPlacement, "getSideAndAlignFromPlacement");
var Root22 = Popper, Anchor = PopperAnchor, Content = PopperContent, Arrow3 = PopperArrow;

// node_modules/@radix-ui/react-roving-focus/dist/index.mjs
var React34 = __toESM(require("react"), 1);

// node_modules/@radix-ui/react-use-is-hydrated/dist/index.mjs
var React210 = __toESM(require("react"), 1), React33 = __toESM(require("react"), 1), __defProp23 = Object.defineProperty, __name22 = (target, value) => __defProp23(target, "name", { value, configurable: !0 }), _isHydrated = !1;
function useIsHydrated() {
  let [isHydrated, setIsHydrated] = React33.useState(_isHydrated);
  return React33.useEffect(() => {
    _isHydrated || (_isHydrated = !0, setIsHydrated(!0));
  }, []), isHydrated;
}
__name22(useIsHydrated, "useIsHydrated");
var useReactSyncExternalStore = React210[" useSyncExternalStore ".trim().toString()];
function subscribe() {
  return () => {
  };
}
__name22(subscribe, "subscribe");
function useIsHydratedModern() {
  return useReactSyncExternalStore(
    subscribe,
    () => !0,
    () => !1
  );
}
__name22(useIsHydratedModern, "useIsHydratedModern");
var useIsHydrated2 = typeof useReactSyncExternalStore == "function" ? useIsHydratedModern : useIsHydrated;

// node_modules/@radix-ui/react-roving-focus/dist/index.mjs
var import_jsx_runtime13 = require("react/jsx-runtime"), __defProp24 = Object.defineProperty, __name23 = (target, value) => __defProp24(target, "name", { value, configurable: !0 }), ENTRY_FOCUS = "rovingFocusGroup.onEntryFocus", EVENT_OPTIONS2 = { bubbles: !1, cancelable: !0 }, GROUP_NAME = "RovingFocusGroup", [Collection, useCollection, createCollectionScope] = createCollection(GROUP_NAME), [createRovingFocusGroupContext, createRovingFocusGroupScope] = createContextScope(
  GROUP_NAME,
  [createCollectionScope]
), [RovingFocusProvider, useRovingFocusContext] = createRovingFocusGroupContext(GROUP_NAME), RovingFocusGroup = /* @__PURE__ */ React34.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name23(function(props, forwardedRef) {
    return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Collection.Provider, { scope: props.__scopeRovingFocusGroup, children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Collection.Slot, { scope: props.__scopeRovingFocusGroup, children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(RovingFocusGroupImpl, { ...props, ref: forwardedRef }) }) });
  }, "RovingFocusGroup")
), RovingFocusGroupImpl = /* @__PURE__ */ React34.forwardRef(/* @__PURE__ */ __name23(function(props, forwardedRef) {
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
  } = props, ref = React34.useRef(null), composedRefs = useComposedRefs(forwardedRef, ref), direction2 = useDirection(dir), [currentTabStopId, setCurrentTabStopId] = useControllableState({
    prop: currentTabStopIdProp,
    defaultProp: defaultCurrentTabStopId ?? null,
    onChange: onCurrentTabStopIdChange,
    caller: GROUP_NAME
  }), [isTabbingBackOut, setIsTabbingBackOut] = React34.useState(!1), handleEntryFocus = useCallbackRef(onEntryFocus), getItems = useCollection(__scopeRovingFocusGroup), isClickFocusRef = React34.useRef(!1), [focusableItemsCount, setFocusableItemsCount] = React34.useState(0);
  return React34.useEffect(() => {
    let node = ref.current;
    if (node)
      return node.addEventListener(ENTRY_FOCUS, handleEntryFocus), () => node.removeEventListener(ENTRY_FOCUS, handleEntryFocus);
  }, [handleEntryFocus]), /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
    RovingFocusProvider,
    {
      scope: __scopeRovingFocusGroup,
      orientation,
      dir: direction2,
      loop,
      currentTabStopId,
      onItemFocus: React34.useCallback(
        (tabStopId) => setCurrentTabStopId(tabStopId),
        [setCurrentTabStopId]
      ),
      onItemShiftTab: React34.useCallback(() => setIsTabbingBackOut(!0), []),
      onFocusableItemAdd: React34.useCallback(
        () => setFocusableItemsCount((prevCount) => prevCount + 1),
        []
      ),
      onFocusableItemRemove: React34.useCallback(
        () => setFocusableItemsCount((prevCount) => prevCount - 1),
        []
      ),
      children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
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
}, "RovingFocusGroupImpl")), ITEM_NAME = "RovingFocusGroupItem", RovingFocusGroupItem = /* @__PURE__ */ React34.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name23(function(props, forwardedRef) {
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
    }, [isHydrated, focusable, onFocusableItemAdd, onFocusableItemRemove]), React34.useEffect(() => {
      if (!(isHydrated || !focusable))
        return onFocusableItemAdd(), () => onFocusableItemRemove();
    }, [isHydrated, focusable, onFocusableItemAdd, onFocusableItemRemove]), /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
      Collection.ItemSlot,
      {
        scope: __scopeRovingFocusGroup,
        id,
        focusable,
        active,
        children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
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
__name23(getDirectionAwareKey, "getDirectionAwareKey");
function getFocusIntent(event, orientation, dir) {
  let key = getDirectionAwareKey(event.key, dir);
  if (!(orientation === "vertical" && ["ArrowLeft", "ArrowRight"].includes(key)) && !(orientation === "horizontal" && ["ArrowUp", "ArrowDown"].includes(key)))
    return MAP_KEY_TO_FOCUS_INTENT[key];
}
__name23(getFocusIntent, "getFocusIntent");
function focusFirst2(candidates, preventScroll = !1) {
  let PREVIOUSLY_FOCUSED_ELEMENT = document.activeElement;
  for (let candidate of candidates)
    if (candidate === PREVIOUSLY_FOCUSED_ELEMENT || (candidate.focus({ preventScroll }), document.activeElement !== PREVIOUSLY_FOCUSED_ELEMENT)) return;
}
__name23(focusFirst2, "focusFirst");
function wrapArray(array, startIndex) {
  return array.map((_, index2) => array[(startIndex + index2) % array.length]);
}
__name23(wrapArray, "wrapArray");
var Root3 = RovingFocusGroup, Item = RovingFocusGroupItem;

// node_modules/@radix-ui/react-menu/dist/index.mjs
var import_jsx_runtime14 = require("react/jsx-runtime"), __defProp25 = Object.defineProperty, __name24 = (target, value) => __defProp25(target, "name", { value, configurable: !0 }), SELECTION_KEYS = ["Enter", " "], FIRST_KEYS = ["ArrowDown", "PageUp", "Home"], LAST_KEYS = ["ArrowUp", "PageDown", "End"], FIRST_LAST_KEYS = [...FIRST_KEYS, ...LAST_KEYS], SUB_OPEN_KEYS = {
  ltr: [...SELECTION_KEYS, "ArrowRight"],
  rtl: [...SELECTION_KEYS, "ArrowLeft"]
}, SUB_CLOSE_KEYS = {
  ltr: ["ArrowLeft"],
  rtl: ["ArrowRight"]
}, MENU_NAME = "Menu", [Collection2, useCollection2, createCollectionScope2] = createCollection(MENU_NAME), [createMenuContext, createMenuScope] = createContextScope(MENU_NAME, [
  createCollectionScope2,
  createPopperScope,
  createRovingFocusGroupScope
]), usePopperScope = createPopperScope(), useRovingFocusGroupScope = createRovingFocusGroupScope(), [MenuProvider, useMenuContext] = createMenuContext(MENU_NAME), [MenuRootProvider, useMenuRootContext] = createMenuContext(MENU_NAME), Menu = /* @__PURE__ */ __name24((props) => {
  let { __scopeMenu, open = !1, children, dir, onOpenChange, modal = !0 } = props, popperScope = usePopperScope(__scopeMenu), [content, setContent] = React35.useState(null), isUsingKeyboardRef = React35.useRef(!1), handleOpenChange = useCallbackRef(onOpenChange), direction2 = useDirection(dir);
  return React35.useEffect(() => {
    let handleKeyDown = /* @__PURE__ */ __name24(() => {
      isUsingKeyboardRef.current = !0, document.addEventListener("pointerdown", handlePointer, { capture: !0, once: !0 }), document.addEventListener("pointermove", handlePointer, { capture: !0, once: !0 });
    }, "handleKeyDown"), handlePointer = /* @__PURE__ */ __name24(() => isUsingKeyboardRef.current = !1, "handlePointer");
    return document.addEventListener("keydown", handleKeyDown, { capture: !0 }), () => {
      document.removeEventListener("keydown", handleKeyDown, { capture: !0 }), document.removeEventListener("pointerdown", handlePointer, { capture: !0 }), document.removeEventListener("pointermove", handlePointer, { capture: !0 });
    };
  }, []), React35.useEffect(() => {
    if (!open)
      return;
    let handleBlur = /* @__PURE__ */ __name24(() => handleOpenChange(!1), "handleBlur");
    return window.addEventListener("blur", handleBlur), () => window.removeEventListener("blur", handleBlur);
  }, [open, handleOpenChange]), /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Root22, { ...popperScope, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
    MenuProvider,
    {
      scope: __scopeMenu,
      open,
      onOpenChange: handleOpenChange,
      content,
      onContentChange: setContent,
      children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
        MenuRootProvider,
        {
          scope: __scopeMenu,
          onClose: React35.useCallback(() => handleOpenChange(!1), [handleOpenChange]),
          isUsingKeyboardRef,
          dir: direction2,
          modal,
          children
        }
      )
    }
  ) });
}, "Menu"), MenuAnchor = /* @__PURE__ */ React35.forwardRef(
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { __scopeMenu, ...anchorProps } = props, popperScope = usePopperScope(__scopeMenu);
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Anchor, { ...popperScope, ...anchorProps, ref: forwardedRef });
  }, "MenuAnchor")
), PORTAL_NAME2 = "MenuPortal", [PortalProvider2, usePortalContext2] = createMenuContext(PORTAL_NAME2, {
  forceMount: void 0
}), MenuPortal = /* @__PURE__ */ __name24((props) => {
  let { __scopeMenu, forceMount, children, container } = props, context = useMenuContext(PORTAL_NAME2, __scopeMenu);
  return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(PortalProvider2, { scope: __scopeMenu, forceMount, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Presence, { present: forceMount || context.open, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Portal, { asChild: !0, container, children }) }) });
}, "MenuPortal"), CONTENT_NAME3 = "MenuContent", [MenuContentProvider, useMenuContentContext] = createMenuContext(CONTENT_NAME3), MenuContent = /* @__PURE__ */ React35.forwardRef(
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let portalContext = usePortalContext2(CONTENT_NAME3, props.__scopeMenu), { forceMount = portalContext.forceMount, ...contentProps } = props, context = useMenuContext(CONTENT_NAME3, props.__scopeMenu), rootContext = useMenuRootContext(CONTENT_NAME3, props.__scopeMenu);
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Collection2.Provider, { scope: props.__scopeMenu, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Presence, { present: forceMount || context.open, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Collection2.Slot, { scope: props.__scopeMenu, children: rootContext.modal ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(MenuRootContentModal, { ...contentProps, ref: forwardedRef }) : /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(MenuRootContentNonModal, { ...contentProps, ref: forwardedRef }) }) }) });
  }, "MenuContent")
), MenuRootContentModal = /* @__PURE__ */ React35.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let context = useMenuContext(CONTENT_NAME3, props.__scopeMenu), ref = React35.useRef(null), composedRefs = useComposedRefs(forwardedRef, ref);
    return React35.useEffect(() => {
      let content = ref.current;
      if (content) return hideOthers(content);
    }, []), /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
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
), MenuRootContentNonModal = /* @__PURE__ */ React35.forwardRef(/* @__PURE__ */ __name24(function(props, forwardedRef) {
  let context = useMenuContext(CONTENT_NAME3, props.__scopeMenu);
  return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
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
}, "MenuRootContentNonModal")), Slot2 = createSlot("MenuContent.ScrollLock"), MenuContentImpl = /* @__PURE__ */ React35.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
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
    } = props, context = useMenuContext(CONTENT_NAME3, __scopeMenu), rootContext = useMenuRootContext(CONTENT_NAME3, __scopeMenu), popperScope = usePopperScope(__scopeMenu), rovingFocusGroupScope = useRovingFocusGroupScope(__scopeMenu), getItems = useCollection2(__scopeMenu), [currentItemId, setCurrentItemId] = React35.useState(null), contentRef = React35.useRef(null), composedRefs = useComposedRefs(forwardedRef, contentRef, context.onContentChange), timerRef = React35.useRef(0), searchRef = React35.useRef(""), pointerGraceTimerRef = React35.useRef(0), pointerGraceIntentRef = React35.useRef(null), pointerDirRef = React35.useRef("right"), lastPointerXRef = React35.useRef(0), ScrollLockWrapper = disableOutsideScroll ? Combination_default : React35.Fragment, scrollLockWrapperProps = disableOutsideScroll ? { as: Slot2, allowPinchZoom: !0 } : void 0, handleTypeaheadSearch = /* @__PURE__ */ __name24((key) => {
      let search = searchRef.current + key, items = getItems().filter((item) => !item.disabled), currentItem = document.activeElement, currentMatch = items.find((item) => item.ref.current === currentItem)?.textValue, values = items.map((item) => item.textValue), nextMatch = getNextMatch(values, search, currentMatch), newItem = items.find((item) => item.textValue === nextMatch)?.ref.current;
      (/* @__PURE__ */ __name24((function updateSearch(value) {
        searchRef.current = value, window.clearTimeout(timerRef.current), value !== "" && (timerRef.current = window.setTimeout(() => updateSearch(""), 1e3));
      }), "updateSearch"))(search), newItem && setTimeout(() => newItem.focus());
    }, "handleTypeaheadSearch");
    React35.useEffect(() => () => window.clearTimeout(timerRef.current), []), useFocusGuards();
    let isPointerMovingToSubmenu = React35.useCallback((event) => pointerDirRef.current === pointerGraceIntentRef.current?.side && isPointerInGraceArea(event, pointerGraceIntentRef.current?.area), []);
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
      MenuContentProvider,
      {
        scope: __scopeMenu,
        searchRef,
        onItemEnter: React35.useCallback(
          (event) => {
            isPointerMovingToSubmenu(event) && event.preventDefault();
          },
          [isPointerMovingToSubmenu]
        ),
        onItemLeave: React35.useCallback(
          (event) => {
            isPointerMovingToSubmenu(event) || (contentRef.current?.focus(), setCurrentItemId(null));
          },
          [isPointerMovingToSubmenu]
        ),
        onTriggerLeave: React35.useCallback(
          (event) => {
            isPointerMovingToSubmenu(event) && event.preventDefault();
          },
          [isPointerMovingToSubmenu]
        ),
        pointerGraceTimerRef,
        onPointerGraceIntentChange: React35.useCallback((intent) => {
          pointerGraceIntentRef.current = intent;
        }, []),
        children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(ScrollLockWrapper, { ...scrollLockWrapperProps, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
          FocusScope,
          {
            asChild: !0,
            trapped: trapFocus,
            onMountAutoFocus: composeEventHandlers(onOpenAutoFocus, (event) => {
              event.preventDefault(), contentRef.current?.focus({ preventScroll: !0 });
            }),
            onUnmountAutoFocus: onCloseAutoFocus,
            children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
              DismissableLayer,
              {
                asChild: !0,
                disableOutsidePointerEvents,
                onEscapeKeyDown,
                onPointerDownOutside,
                onFocusOutside,
                onInteractOutside,
                onDismiss,
                children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
                  Root3,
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
                    children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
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
), MenuGroup = /* @__PURE__ */ React35.forwardRef(
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { __scopeMenu, ...groupProps } = props;
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Primitive.div, { role: "group", ...groupProps, ref: forwardedRef });
  }, "MenuGroup")
), MenuLabel = /* @__PURE__ */ React35.forwardRef(
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { __scopeMenu, ...labelProps } = props;
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Primitive.div, { ...labelProps, ref: forwardedRef });
  }, "MenuLabel")
), ITEM_NAME2 = "MenuItem", ITEM_SELECT = "menu.itemSelect", MenuItem = /* @__PURE__ */ React35.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { disabled = !1, onSelect, ...itemProps } = props, ref = React35.useRef(null), rootContext = useMenuRootContext(ITEM_NAME2, props.__scopeMenu), contentContext = useMenuContentContext(ITEM_NAME2, props.__scopeMenu), composedRefs = useComposedRefs(forwardedRef, ref), isPointerDownRef = React35.useRef(!1), handleSelect = /* @__PURE__ */ __name24(() => {
      let menuItem = ref.current;
      if (!disabled && menuItem) {
        let itemSelectEvent = new CustomEvent(ITEM_SELECT, { bubbles: !0, cancelable: !0 });
        menuItem.addEventListener(ITEM_SELECT, (event) => onSelect?.(event), { once: !0 }), dispatchDiscreteCustomEvent(menuItem, itemSelectEvent), itemSelectEvent.defaultPrevented ? isPointerDownRef.current = !1 : rootContext.onClose();
      }
    }, "handleSelect");
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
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
), MenuItemImpl = /* @__PURE__ */ React35.forwardRef(
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { __scopeMenu, disabled = !1, textValue, ...itemProps } = props, contentContext = useMenuContentContext(ITEM_NAME2, __scopeMenu), rovingFocusGroupScope = useRovingFocusGroupScope(__scopeMenu), ref = React35.useRef(null), composedRefs = useComposedRefs(forwardedRef, ref), [isFocused, setIsFocused] = React35.useState(!1), [textContent, setTextContent] = React35.useState("");
    return React35.useEffect(() => {
      let menuItem = ref.current;
      menuItem && setTextContent((menuItem.textContent ?? "").trim());
    }, [itemProps.children]), /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
      Collection2.ItemSlot,
      {
        scope: __scopeMenu,
        disabled,
        textValue: textValue ?? textContent,
        children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Item, { asChild: !0, ...rovingFocusGroupScope, focusable: !disabled, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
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
), MenuCheckboxItem = /* @__PURE__ */ React35.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { checked = !1, onCheckedChange, ...checkboxItemProps } = props;
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(ItemIndicatorProvider, { scope: props.__scopeMenu, checked, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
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
  { value: void 0, onValueChange: /* @__PURE__ */ __name24(() => {
  }, "onValueChange") }
), MenuRadioGroup = /* @__PURE__ */ React35.forwardRef(
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { value, onValueChange, ...groupProps } = props, handleValueChange = useCallbackRef(onValueChange);
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(RadioGroupProvider, { scope: props.__scopeMenu, value, onValueChange: handleValueChange, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(MenuGroup, { ...groupProps, ref: forwardedRef }) });
  }, "MenuRadioGroup")
), RADIO_ITEM_NAME = "MenuRadioItem", MenuRadioItem = /* @__PURE__ */ React35.forwardRef(
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { value, ...radioItemProps } = props, context = useRadioGroupContext(RADIO_ITEM_NAME, props.__scopeMenu), checked = value === context.value;
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(ItemIndicatorProvider, { scope: props.__scopeMenu, checked, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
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
), MenuItemIndicator = /* @__PURE__ */ React35.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { __scopeMenu, forceMount, ...itemIndicatorProps } = props, indicatorContext = useItemIndicatorContext(ITEM_INDICATOR_NAME, __scopeMenu);
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
      Presence,
      {
        present: forceMount || isIndeterminate(indicatorContext.checked) || indicatorContext.checked === !0,
        children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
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
), MenuSeparator = /* @__PURE__ */ React35.forwardRef(
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { __scopeMenu, ...separatorProps } = props;
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
      Primitive.div,
      {
        role: "separator",
        "aria-orientation": "horizontal",
        ...separatorProps,
        ref: forwardedRef
      }
    );
  }, "MenuSeparator")
), MenuArrow = /* @__PURE__ */ React35.forwardRef(
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { __scopeMenu, ...arrowProps } = props, popperScope = usePopperScope(__scopeMenu);
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Arrow3, { ...popperScope, ...arrowProps, ref: forwardedRef });
  }, "MenuArrow")
), SUB_NAME = "MenuSub", [MenuSubProvider, useMenuSubContext] = createMenuContext(SUB_NAME), MenuSub = /* @__PURE__ */ __name24((props) => {
  let { __scopeMenu, children, open = !1, onOpenChange } = props, parentMenuContext = useMenuContext(SUB_NAME, __scopeMenu), popperScope = usePopperScope(__scopeMenu), [trigger, setTrigger] = React35.useState(null), [content, setContent] = React35.useState(null), handleOpenChange = useCallbackRef(onOpenChange);
  return React35.useEffect(() => (parentMenuContext.open === !1 && handleOpenChange(!1), () => handleOpenChange(!1)), [parentMenuContext.open, handleOpenChange]), /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Root22, { ...popperScope, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
    MenuProvider,
    {
      scope: __scopeMenu,
      open,
      onOpenChange: handleOpenChange,
      content,
      onContentChange: setContent,
      children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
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
}, "MenuSub"), SUB_TRIGGER_NAME = "MenuSubTrigger", MenuSubTrigger = /* @__PURE__ */ React35.forwardRef(
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let context = useMenuContext(SUB_TRIGGER_NAME, props.__scopeMenu), rootContext = useMenuRootContext(SUB_TRIGGER_NAME, props.__scopeMenu), subContext = useMenuSubContext(SUB_TRIGGER_NAME, props.__scopeMenu), contentContext = useMenuContentContext(SUB_TRIGGER_NAME, props.__scopeMenu), openTimerRef = React35.useRef(null), { pointerGraceTimerRef, onPointerGraceIntentChange } = contentContext, scope = { __scopeMenu: props.__scopeMenu }, clearOpenTimer = React35.useCallback(() => {
      openTimerRef.current && window.clearTimeout(openTimerRef.current), openTimerRef.current = null;
    }, []);
    React35.useEffect(() => clearOpenTimer, [clearOpenTimer]), React35.useEffect(() => {
      let pointerGraceTimer = pointerGraceTimerRef.current;
      return () => {
        window.clearTimeout(pointerGraceTimer), onPointerGraceIntentChange(null);
      };
    }, [pointerGraceTimerRef, onPointerGraceIntentChange]);
    let composedRefs = useComposedRefs(forwardedRef, subContext.onTriggerChange);
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(MenuAnchor, { asChild: !0, ...scope, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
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
), SUB_CONTENT_NAME = "MenuSubContent", MenuSubContent = /* @__PURE__ */ React35.forwardRef(
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let portalContext = usePortalContext2(CONTENT_NAME3, props.__scopeMenu), { forceMount = portalContext.forceMount, align = "start", ...subContentProps } = props, context = useMenuContext(CONTENT_NAME3, props.__scopeMenu), rootContext = useMenuRootContext(CONTENT_NAME3, props.__scopeMenu), subContext = useMenuSubContext(SUB_CONTENT_NAME, props.__scopeMenu), ref = React35.useRef(null), composedRefs = useComposedRefs(forwardedRef, ref);
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Collection2.Provider, { scope: props.__scopeMenu, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Presence, { present: forceMount || context.open, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Collection2.Slot, { scope: props.__scopeMenu, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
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
__name24(getOpenState, "getOpenState");
function isIndeterminate(checked) {
  return checked === "indeterminate";
}
__name24(isIndeterminate, "isIndeterminate");
function getCheckedState(checked) {
  return isIndeterminate(checked) ? "indeterminate" : checked ? "checked" : "unchecked";
}
__name24(getCheckedState, "getCheckedState");
function focusFirst3(candidates) {
  let PREVIOUSLY_FOCUSED_ELEMENT = document.activeElement;
  for (let candidate of candidates)
    if (candidate === PREVIOUSLY_FOCUSED_ELEMENT || (candidate.focus(), document.activeElement !== PREVIOUSLY_FOCUSED_ELEMENT)) return;
}
__name24(focusFirst3, "focusFirst");
function wrapArray2(array, startIndex) {
  return array.map((_, index2) => array[(startIndex + index2) % array.length]);
}
__name24(wrapArray2, "wrapArray");
function getNextMatch(values, search, currentMatch) {
  let normalizedSearch = search.length > 1 && Array.from(search).every((char) => char === search[0]) ? search[0] : search, currentMatchIndex = currentMatch ? values.indexOf(currentMatch) : -1, wrappedValues = wrapArray2(values, Math.max(currentMatchIndex, 0));
  normalizedSearch.length === 1 && (wrappedValues = wrappedValues.filter((v) => v !== currentMatch));
  let nextMatch = wrappedValues.find(
    (value) => value.toLowerCase().startsWith(normalizedSearch.toLowerCase())
  );
  return nextMatch !== currentMatch ? nextMatch : void 0;
}
__name24(getNextMatch, "getNextMatch");
function isPointInPolygon(point, polygon) {
  let { x, y } = point, inside = !1;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    let ii = polygon[i], jj = polygon[j], xi = ii.x, yi = ii.y, xj = jj.x, yj = jj.y;
    yi > y != yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi && (inside = !inside);
  }
  return inside;
}
__name24(isPointInPolygon, "isPointInPolygon");
function isPointerInGraceArea(event, area) {
  if (!area) return !1;
  let cursorPos = { x: event.clientX, y: event.clientY };
  return isPointInPolygon(cursorPos, area);
}
__name24(isPointerInGraceArea, "isPointerInGraceArea");
function whenMouse(handler) {
  return (event) => event.pointerType === "mouse" ? handler(event) : void 0;
}
__name24(whenMouse, "whenMouse");
var Root32 = Menu, Anchor2 = MenuAnchor, Portal3 = MenuPortal, Content2 = MenuContent, Group = MenuGroup, Label = MenuLabel, Item2 = MenuItem, CheckboxItem = MenuCheckboxItem, RadioGroup = MenuRadioGroup, RadioItem = MenuRadioItem, ItemIndicator = MenuItemIndicator, Separator = MenuSeparator, Arrow22 = MenuArrow, Sub = MenuSub, SubTrigger = MenuSubTrigger, SubContent = MenuSubContent;

// node_modules/@radix-ui/react-dropdown-menu/dist/index.mjs
var dist_exports5 = {};
__export(dist_exports5, {
  Arrow: () => Arrow23,
  CheckboxItem: () => CheckboxItem2,
  Content: () => Content22,
  DropdownMenu: () => DropdownMenu,
  DropdownMenuArrow: () => DropdownMenuArrow,
  DropdownMenuCheckboxItem: () => DropdownMenuCheckboxItem,
  DropdownMenuContent: () => DropdownMenuContent,
  DropdownMenuGroup: () => DropdownMenuGroup,
  DropdownMenuItem: () => DropdownMenuItem,
  DropdownMenuItemIndicator: () => DropdownMenuItemIndicator,
  DropdownMenuLabel: () => DropdownMenuLabel,
  DropdownMenuPortal: () => DropdownMenuPortal,
  DropdownMenuRadioGroup: () => DropdownMenuRadioGroup,
  DropdownMenuRadioItem: () => DropdownMenuRadioItem,
  DropdownMenuSeparator: () => DropdownMenuSeparator,
  DropdownMenuSub: () => DropdownMenuSub,
  DropdownMenuSubContent: () => DropdownMenuSubContent,
  DropdownMenuSubTrigger: () => DropdownMenuSubTrigger,
  DropdownMenuTrigger: () => DropdownMenuTrigger,
  Group: () => Group2,
  Item: () => Item22,
  ItemIndicator: () => ItemIndicator2,
  Label: () => Label2,
  Portal: () => Portal22,
  RadioGroup: () => RadioGroup2,
  RadioItem: () => RadioItem2,
  Root: () => Root23,
  Separator: () => Separator2,
  Sub: () => Sub2,
  SubContent: () => SubContent2,
  SubTrigger: () => SubTrigger2,
  Trigger: () => Trigger,
  createDropdownMenuScope: () => createDropdownMenuScope
});
var React36 = __toESM(require("react"), 1);
var import_jsx_runtime15 = require("react/jsx-runtime"), __defProp26 = Object.defineProperty, __name25 = (target, value) => __defProp26(target, "name", { value, configurable: !0 }), DROPDOWN_MENU_NAME = "DropdownMenu", [createDropdownMenuContext, createDropdownMenuScope] = createContextScope(
  DROPDOWN_MENU_NAME,
  [createMenuScope]
), useMenuScope = createMenuScope(), [DropdownMenuProvider, useDropdownMenuContext] = createDropdownMenuContext(DROPDOWN_MENU_NAME), DropdownMenu = /* @__PURE__ */ __name25((props) => {
  let {
    __scopeDropdownMenu,
    children,
    dir,
    open: openProp,
    defaultOpen,
    onOpenChange,
    modal = !0
  } = props, menuScope = useMenuScope(__scopeDropdownMenu), triggerRef = React36.useRef(null), [open, setOpen] = useControllableState({
    prop: openProp,
    defaultProp: defaultOpen ?? !1,
    onChange: onOpenChange,
    caller: DROPDOWN_MENU_NAME
  });
  return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
    DropdownMenuProvider,
    {
      scope: __scopeDropdownMenu,
      triggerId: useId(),
      triggerRef,
      contentId: useId(),
      open,
      onOpenChange: setOpen,
      onOpenToggle: React36.useCallback(() => setOpen((prevOpen) => !prevOpen), [setOpen]),
      modal,
      children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Root32, { ...menuScope, open, onOpenChange: setOpen, dir, modal, children })
    }
  );
}, "DropdownMenu"), TRIGGER_NAME2 = "DropdownMenuTrigger", DropdownMenuTrigger = /* @__PURE__ */ React36.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name25(function(props, forwardedRef) {
    let { __scopeDropdownMenu, disabled = !1, ...triggerProps } = props, context = useDropdownMenuContext(TRIGGER_NAME2, __scopeDropdownMenu), menuScope = useMenuScope(__scopeDropdownMenu), composedRefs = useComposedRefs(forwardedRef, context.triggerRef);
    return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Anchor2, { asChild: !0, ...menuScope, children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
      Primitive.button,
      {
        type: "button",
        id: context.triggerId,
        "aria-haspopup": "menu",
        "aria-expanded": context.open,
        "aria-controls": context.open ? context.contentId : void 0,
        "data-state": context.open ? "open" : "closed",
        "data-disabled": disabled ? "" : void 0,
        disabled,
        ...triggerProps,
        ref: composedRefs,
        onPointerDown: composeEventHandlers(props.onPointerDown, (event) => {
          !disabled && event.button === 0 && event.ctrlKey === !1 && (context.onOpenToggle(), context.open || event.preventDefault());
        }),
        onKeyDown: composeEventHandlers(props.onKeyDown, (event) => {
          disabled || (["Enter", " "].includes(event.key) && context.onOpenToggle(), event.key === "ArrowDown" && context.onOpenChange(!0), ["Enter", " ", "ArrowDown"].includes(event.key) && event.preventDefault());
        })
      }
    ) });
  }, "DropdownMenuTrigger")
), DropdownMenuPortal = /* @__PURE__ */ __name25((props) => {
  let { __scopeDropdownMenu, ...portalProps } = props, menuScope = useMenuScope(__scopeDropdownMenu);
  return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Portal3, { ...menuScope, ...portalProps });
}, "DropdownMenuPortal"), CONTENT_NAME4 = "DropdownMenuContent", DropdownMenuContent = /* @__PURE__ */ React36.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name25(function(props, forwardedRef) {
    let { __scopeDropdownMenu, ...contentProps } = props, context = useDropdownMenuContext(CONTENT_NAME4, __scopeDropdownMenu), menuScope = useMenuScope(__scopeDropdownMenu), hasInteractedOutsideRef = React36.useRef(!1);
    return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
      Content2,
      {
        id: context.contentId,
        "aria-labelledby": context.triggerId,
        ...menuScope,
        ...contentProps,
        ref: forwardedRef,
        onCloseAutoFocus: composeEventHandlers(props.onCloseAutoFocus, (event) => {
          hasInteractedOutsideRef.current || context.triggerRef.current?.focus(), hasInteractedOutsideRef.current = !1, event.preventDefault();
        }),
        onInteractOutside: composeEventHandlers(props.onInteractOutside, (event) => {
          let originalEvent = event.detail.originalEvent, ctrlLeftClick = originalEvent.button === 0 && originalEvent.ctrlKey === !0, isRightClick = originalEvent.button === 2 || ctrlLeftClick;
          (!context.modal || isRightClick) && (hasInteractedOutsideRef.current = !0);
        }),
        style: {
          ...props.style,
          "--radix-dropdown-menu-content-transform-origin": "var(--radix-popper-transform-origin)",
          "--radix-dropdown-menu-content-available-width": "var(--radix-popper-available-width)",
          "--radix-dropdown-menu-content-available-height": "var(--radix-popper-available-height)",
          "--radix-dropdown-menu-trigger-width": "var(--radix-popper-anchor-width)",
          "--radix-dropdown-menu-trigger-height": "var(--radix-popper-anchor-height)"
        }
      }
    );
  }, "DropdownMenuContent")
), DropdownMenuGroup = /* @__PURE__ */ React36.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name25(function(props, forwardedRef) {
    let { __scopeDropdownMenu, ...groupProps } = props, menuScope = useMenuScope(__scopeDropdownMenu);
    return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Group, { ...menuScope, ...groupProps, ref: forwardedRef });
  }, "DropdownMenuGroup")
), DropdownMenuLabel = /* @__PURE__ */ React36.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name25(function(props, forwardedRef) {
    let { __scopeDropdownMenu, ...labelProps } = props, menuScope = useMenuScope(__scopeDropdownMenu);
    return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Label, { ...menuScope, ...labelProps, ref: forwardedRef });
  }, "DropdownMenuLabel")
), DropdownMenuItem = /* @__PURE__ */ React36.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name25(function(props, forwardedRef) {
    let { __scopeDropdownMenu, ...itemProps } = props, menuScope = useMenuScope(__scopeDropdownMenu);
    return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Item2, { ...menuScope, ...itemProps, ref: forwardedRef });
  }, "DropdownMenuItem")
), DropdownMenuCheckboxItem = /* @__PURE__ */ React36.forwardRef(/* @__PURE__ */ __name25(function(props, forwardedRef) {
  let { __scopeDropdownMenu, ...checkboxItemProps } = props, menuScope = useMenuScope(__scopeDropdownMenu);
  return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(CheckboxItem, { ...menuScope, ...checkboxItemProps, ref: forwardedRef });
}, "DropdownMenuCheckboxItem")), DropdownMenuRadioGroup = /* @__PURE__ */ React36.forwardRef(/* @__PURE__ */ __name25(function(props, forwardedRef) {
  let { __scopeDropdownMenu, ...radioGroupProps } = props, menuScope = useMenuScope(__scopeDropdownMenu);
  return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(RadioGroup, { ...menuScope, ...radioGroupProps, ref: forwardedRef });
}, "DropdownMenuRadioGroup")), DropdownMenuRadioItem = /* @__PURE__ */ React36.forwardRef(/* @__PURE__ */ __name25(function(props, forwardedRef) {
  let { __scopeDropdownMenu, ...radioItemProps } = props, menuScope = useMenuScope(__scopeDropdownMenu);
  return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(RadioItem, { ...menuScope, ...radioItemProps, ref: forwardedRef });
}, "DropdownMenuRadioItem")), DropdownMenuItemIndicator = /* @__PURE__ */ React36.forwardRef(/* @__PURE__ */ __name25(function(props, forwardedRef) {
  let { __scopeDropdownMenu, ...itemIndicatorProps } = props, menuScope = useMenuScope(__scopeDropdownMenu);
  return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(ItemIndicator, { ...menuScope, ...itemIndicatorProps, ref: forwardedRef });
}, "DropdownMenuItemIndicator")), DropdownMenuSeparator = /* @__PURE__ */ React36.forwardRef(/* @__PURE__ */ __name25(function(props, forwardedRef) {
  let { __scopeDropdownMenu, ...separatorProps } = props, menuScope = useMenuScope(__scopeDropdownMenu);
  return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Separator, { ...menuScope, ...separatorProps, ref: forwardedRef });
}, "DropdownMenuSeparator")), DropdownMenuArrow = /* @__PURE__ */ React36.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name25(function(props, forwardedRef) {
    let { __scopeDropdownMenu, ...arrowProps } = props, menuScope = useMenuScope(__scopeDropdownMenu);
    return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Arrow22, { ...menuScope, ...arrowProps, ref: forwardedRef });
  }, "DropdownMenuArrow")
), DropdownMenuSub = /* @__PURE__ */ __name25((props) => {
  let { __scopeDropdownMenu, children, open: openProp, onOpenChange, defaultOpen } = props, menuScope = useMenuScope(__scopeDropdownMenu), [open, setOpen] = useControllableState({
    prop: openProp,
    defaultProp: defaultOpen ?? !1,
    onChange: onOpenChange,
    caller: "DropdownMenuSub"
  });
  return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Sub, { ...menuScope, open, onOpenChange: setOpen, children });
}, "DropdownMenuSub"), DropdownMenuSubTrigger = /* @__PURE__ */ React36.forwardRef(/* @__PURE__ */ __name25(function(props, forwardedRef) {
  let { __scopeDropdownMenu, ...subTriggerProps } = props, menuScope = useMenuScope(__scopeDropdownMenu);
  return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(SubTrigger, { ...menuScope, ...subTriggerProps, ref: forwardedRef });
}, "DropdownMenuSubTrigger")), DropdownMenuSubContent = /* @__PURE__ */ React36.forwardRef(/* @__PURE__ */ __name25(function(props, forwardedRef) {
  let { __scopeDropdownMenu, ...subContentProps } = props, menuScope = useMenuScope(__scopeDropdownMenu);
  return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
    SubContent,
    {
      ...menuScope,
      ...subContentProps,
      ref: forwardedRef,
      style: {
        ...props.style,
        "--radix-dropdown-menu-content-transform-origin": "var(--radix-popper-transform-origin)",
        "--radix-dropdown-menu-content-available-width": "var(--radix-popper-available-width)",
        "--radix-dropdown-menu-content-available-height": "var(--radix-popper-available-height)",
        "--radix-dropdown-menu-trigger-width": "var(--radix-popper-anchor-width)",
        "--radix-dropdown-menu-trigger-height": "var(--radix-popper-anchor-height)"
      }
    }
  );
}, "DropdownMenuSubContent")), Root23 = DropdownMenu, Trigger = DropdownMenuTrigger, Portal22 = DropdownMenuPortal, Content22 = DropdownMenuContent, Group2 = DropdownMenuGroup, Label2 = DropdownMenuLabel, Item22 = DropdownMenuItem, CheckboxItem2 = DropdownMenuCheckboxItem, RadioGroup2 = DropdownMenuRadioGroup, RadioItem2 = DropdownMenuRadioItem, ItemIndicator2 = DropdownMenuItemIndicator, Separator2 = DropdownMenuSeparator, Arrow23 = DropdownMenuArrow, Sub2 = DropdownMenuSub, SubTrigger2 = DropdownMenuSubTrigger, SubContent2 = DropdownMenuSubContent;

// node_modules/@radix-ui/react-radio-group/dist/index.mjs
var dist_exports7 = {};
__export(dist_exports7, {
  Indicator: () => RadioGroupIndicator,
  Item: () => RadioGroupItem,
  RadioGroup: () => RadioGroup3,
  RadioGroupIndicator: () => RadioGroupIndicator,
  RadioGroupItem: () => RadioGroupItem,
  Root: () => RadioGroup3,
  createRadioGroupScope: () => createRadioGroupScope,
  unstable_ItemBubbleInput: () => RadioGroupItemBubbleInput,
  unstable_ItemProvider: () => RadioGroupItemProvider,
  unstable_ItemTrigger: () => RadioGroupItemTrigger,
  unstable_RadioGroupItemBubbleInput: () => RadioGroupItemBubbleInput,
  unstable_RadioGroupItemProvider: () => RadioGroupItemProvider,
  unstable_RadioGroupItemTrigger: () => RadioGroupItemTrigger
});
var React211 = __toESM(require("react"), 1);
var React37 = __toESM(require("react"), 1);
var import_jsx_runtime16 = require("react/jsx-runtime"), import_jsx_runtime17 = require("react/jsx-runtime"), __defProp27 = Object.defineProperty, __name26 = (target, value) => __defProp27(target, "name", { value, configurable: !0 }), RADIO_NAME = "Radio", [createRadioContext, createRadioScope] = createContextScope(RADIO_NAME), [RadioProviderImpl, useRadioContext] = createRadioContext(RADIO_NAME);
function RadioProvider(props) {
  let {
    __scopeRadio,
    checked = !1,
    children,
    disabled,
    form,
    name,
    onCheck,
    required,
    value = "on",
    // @ts-expect-error
    internal_do_not_use_render
  } = props, [control, setControl] = React37.useState(null), [bubbleInput, setBubbleInput] = React37.useState(null), hasConsumerStoppedPropagationRef = React37.useRef(!1), [userInteractionCount, onUserInteraction] = React37.useReducer(
    (count3) => count3 + 1,
    0
  ), isFormControl = control ? !!form || !!control.closest("form") : (
    // We set this to true by default so that events bubble to forms without JS (SSR)
    !0
  ), context = {
    checked,
    disabled,
    required,
    name,
    form,
    value,
    control,
    setControl,
    hasConsumerStoppedPropagationRef,
    userInteractionCount,
    onUserInteraction,
    isFormControl,
    bubbleInput,
    setBubbleInput,
    onCheck: /* @__PURE__ */ __name26(() => onCheck?.(), "onCheck")
  };
  return /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(RadioProviderImpl, { scope: __scopeRadio, ...context, children: isFunction2(internal_do_not_use_render) ? internal_do_not_use_render(context) : children });
}
__name26(RadioProvider, "RadioProvider");
var TRIGGER_NAME3 = "RadioTrigger", RadioTrigger = /* @__PURE__ */ React37.forwardRef(
  /* @__PURE__ */ __name26(function({ __scopeRadio, onClick, ...radioProps }, forwardedRef) {
    let {
      checked,
      disabled,
      value,
      setControl,
      onCheck,
      hasConsumerStoppedPropagationRef,
      onUserInteraction,
      isFormControl,
      bubbleInput
    } = useRadioContext(TRIGGER_NAME3, __scopeRadio), composedRefs = useComposedRefs(forwardedRef, setControl);
    return /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
      Primitive.button,
      {
        type: "button",
        role: "radio",
        "aria-checked": checked,
        "data-state": getState2(checked),
        "data-disabled": disabled ? "" : void 0,
        disabled,
        value,
        ...radioProps,
        ref: composedRefs,
        onClick: composeEventHandlers(onClick, (event) => {
          checked || (onUserInteraction(), onCheck()), bubbleInput && isFormControl && (hasConsumerStoppedPropagationRef.current = event.isPropagationStopped(), hasConsumerStoppedPropagationRef.current || event.stopPropagation());
        })
      }
    );
  }, "RadioTrigger")
), INDICATOR_NAME = "RadioIndicator", RadioIndicator = /* @__PURE__ */ React37.forwardRef(
  /* @__PURE__ */ __name26(function(props, forwardedRef) {
    let { __scopeRadio, forceMount, ...indicatorProps } = props, context = useRadioContext(INDICATOR_NAME, __scopeRadio);
    return /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(Presence, { present: forceMount || context.checked, children: /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
      Primitive.span,
      {
        "data-state": getState2(context.checked),
        "data-disabled": context.disabled ? "" : void 0,
        ...indicatorProps,
        ref: forwardedRef
      }
    ) });
  }, "RadioIndicator")
), BUBBLE_INPUT_NAME = "RadioBubbleInput", RadioBubbleInput = /* @__PURE__ */ React37.forwardRef(
  /* @__PURE__ */ __name26(function({ __scopeRadio, onClick, ...props }, forwardedRef) {
    let {
      control,
      checked,
      required,
      disabled,
      name,
      value,
      form,
      bubbleInput,
      setBubbleInput,
      hasConsumerStoppedPropagationRef,
      userInteractionCount
    } = useRadioContext(BUBBLE_INPUT_NAME, __scopeRadio), composedRefs = useComposedRefs(forwardedRef, setBubbleInput), controlSize = useSize(control), shouldStopClickPropagationRef = React37.useRef(!1), prevCheckedRef = React37.useRef(checked), prevUserInteractionCountRef = React37.useRef(userInteractionCount);
    React37.useEffect(() => {
      let input = bubbleInput;
      if (!input) return;
      let inputProto = window.HTMLInputElement.prototype, setChecked = Object.getOwnPropertyDescriptor(
        inputProto,
        "checked"
      ).set, isUserInteraction = userInteractionCount !== prevUserInteractionCountRef.current;
      prevUserInteractionCountRef.current = userInteractionCount;
      let checkedChanged = prevCheckedRef.current !== checked;
      prevCheckedRef.current = checked;
      let bubbles = !(isUserInteraction && hasConsumerStoppedPropagationRef.current);
      if (checkedChanged && setChecked) {
        shouldStopClickPropagationRef.current = !isUserInteraction;
        let event = new Event("click", { bubbles });
        setChecked.call(input, checked), input.dispatchEvent(event), shouldStopClickPropagationRef.current = !1;
      }
    }, [bubbleInput, checked, hasConsumerStoppedPropagationRef, userInteractionCount]);
    let defaultCheckedRef = React37.useRef(checked);
    return /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
      Primitive.input,
      {
        type: "radio",
        "aria-hidden": !0,
        defaultChecked: defaultCheckedRef.current,
        required,
        disabled,
        name,
        value,
        form,
        ...props,
        tabIndex: -1,
        ref: composedRefs,
        onClick: composeEventHandlers(onClick, (event) => {
          shouldStopClickPropagationRef.current && event.stopPropagation();
        }),
        style: {
          ...props.style,
          ...controlSize,
          position: "absolute",
          pointerEvents: "none",
          opacity: 0,
          margin: 0,
          // We transform because the input is absolutely positioned but we have
          // rendered it **after** the button. This pulls it back to sit on top
          // of the button.
          transform: "translateX(-100%)"
        }
      }
    );
  }, "RadioBubbleInput")
);
function isFunction2(value) {
  return typeof value == "function";
}
__name26(isFunction2, "isFunction");
function getState2(checked) {
  return checked ? "checked" : "unchecked";
}
__name26(getState2, "getState");
var ARROW_KEYS = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"], RADIO_GROUP_NAME2 = "RadioGroup", [createRadioGroupContext, createRadioGroupScope] = createContextScope(RADIO_GROUP_NAME2, [
  createRovingFocusGroupScope,
  createRadioScope
]), useRovingFocusGroupScope2 = createRovingFocusGroupScope(), useRadioScope = createRadioScope(), [RadioGroupProvider2, useRadioGroupContext2] = createRadioGroupContext(RADIO_GROUP_NAME2), RadioGroup3 = /* @__PURE__ */ React211.forwardRef(
  /* @__PURE__ */ __name26(function(props, forwardedRef) {
    let {
      __scopeRadioGroup,
      name,
      form,
      defaultValue,
      value: valueProp,
      required = !1,
      disabled = !1,
      orientation,
      dir,
      loop = !0,
      onValueChange,
      ...groupProps
    } = props, rovingFocusGroupScope = useRovingFocusGroupScope2(__scopeRadioGroup), direction2 = useDirection(dir), [value, setValue] = useControllableState({
      prop: valueProp,
      defaultProp: defaultValue ?? null,
      onChange: onValueChange,
      caller: RADIO_GROUP_NAME2
    }), [control, setControl] = React211.useState(null), composedRefs = useComposedRefs(forwardedRef, setControl), initialValueRef = React211.useRef(value);
    return React211.useEffect(() => {
      let associatedForm = form ? control?.ownerDocument.getElementById(form) : control?.closest("form");
      if (associatedForm instanceof HTMLFormElement) {
        let reset = /* @__PURE__ */ __name26(() => setValue(initialValueRef.current), "reset");
        return associatedForm.addEventListener("reset", reset), () => associatedForm.removeEventListener("reset", reset);
      }
    }, [control, form, setValue]), /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
      RadioGroupProvider2,
      {
        scope: __scopeRadioGroup,
        name,
        form,
        required,
        disabled,
        value,
        onValueChange: setValue,
        children: /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
          Root3,
          {
            asChild: !0,
            ...rovingFocusGroupScope,
            orientation,
            dir: direction2,
            loop,
            children: /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
              Primitive.div,
              {
                role: "radiogroup",
                "aria-required": required,
                "aria-orientation": orientation,
                "data-disabled": disabled ? "" : void 0,
                dir: direction2,
                ...groupProps,
                ref: composedRefs
              }
            )
          }
        )
      }
    );
  }, "RadioGroup")
), ITEM_PROVIDER_NAME = "RadioGroupItemProvider", ITEM_TRIGGER_NAME = "RadioGroupItemTrigger";
function RadioGroupItemProvider(props) {
  let {
    __scopeRadioGroup,
    value,
    disabled,
    children,
    // @ts-expect-error
    internal_do_not_use_render
  } = props, context = useRadioGroupContext2(ITEM_PROVIDER_NAME, __scopeRadioGroup), radioScope = useRadioScope(__scopeRadioGroup), isDisabled = context.disabled || disabled;
  return /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
    RadioProvider,
    {
      ...radioScope,
      checked: context.value === value,
      disabled: isDisabled,
      required: context.required,
      name: context.name,
      form: context.form,
      value,
      onCheck: () => context.onValueChange(value),
      internal_do_not_use_render,
      children
    }
  );
}
__name26(RadioGroupItemProvider, "RadioGroupItemProvider");
var RadioGroupItemTrigger = /* @__PURE__ */ React211.forwardRef(/* @__PURE__ */ __name26(function(props, forwardedRef) {
  let { __scopeRadioGroup, ...triggerProps } = props, rovingFocusGroupScope = useRovingFocusGroupScope2(__scopeRadioGroup), radioScope = useRadioScope(__scopeRadioGroup), { checked, disabled } = useRadioContext(ITEM_TRIGGER_NAME, radioScope.__scopeRadio), ref = React211.useRef(null), composedRefs = useComposedRefs(forwardedRef, ref), isArrowKeyPressedRef = React211.useRef(!1);
  return React211.useEffect(() => {
    let handleKeyDown = /* @__PURE__ */ __name26((event) => {
      ARROW_KEYS.includes(event.key) && (isArrowKeyPressedRef.current = !0);
    }, "handleKeyDown"), handleKeyUp = /* @__PURE__ */ __name26(() => isArrowKeyPressedRef.current = !1, "handleKeyUp");
    return document.addEventListener("keydown", handleKeyDown), document.addEventListener("keyup", handleKeyUp), () => {
      document.removeEventListener("keydown", handleKeyDown), document.removeEventListener("keyup", handleKeyUp);
    };
  }, []), /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
    Item,
    {
      asChild: !0,
      ...rovingFocusGroupScope,
      focusable: !disabled,
      active: checked,
      children: /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
        RadioTrigger,
        {
          ...radioScope,
          ...triggerProps,
          ref: composedRefs,
          onKeyDown: composeEventHandlers(triggerProps.onKeyDown, (event) => {
            event.key === "Enter" && event.preventDefault();
          }),
          onFocus: composeEventHandlers(triggerProps.onFocus, () => {
            isArrowKeyPressedRef.current && ref.current?.click();
          })
        }
      )
    }
  );
}, "RadioGroupItemTrigger")), RadioGroupItem = /* @__PURE__ */ React211.forwardRef(
  /* @__PURE__ */ __name26(function(props, forwardedRef) {
    let { __scopeRadioGroup, value, disabled, ...itemProps } = props;
    return /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
      RadioGroupItemProvider,
      {
        __scopeRadioGroup,
        value,
        disabled,
        internal_do_not_use_render: ({ isFormControl }) => /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)(import_jsx_runtime17.Fragment, { children: [
          /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
            RadioGroupItemTrigger,
            {
              ...itemProps,
              ref: forwardedRef,
              __scopeRadioGroup
            }
          ),
          isFormControl && /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
            RadioGroupItemBubbleInput,
            {
              __scopeRadioGroup
            }
          )
        ] })
      }
    );
  }, "RadioGroupItem")
), RadioGroupItemBubbleInput = /* @__PURE__ */ React211.forwardRef(/* @__PURE__ */ __name26(function(props, forwardedRef) {
  let { __scopeRadioGroup, ...bubbleProps } = props, radioScope = useRadioScope(__scopeRadioGroup);
  return /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(RadioBubbleInput, { ...radioScope, ...bubbleProps, ref: forwardedRef });
}, "RadioGroupItemBubbleInput")), RadioGroupIndicator = /* @__PURE__ */ React211.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name26(function(props, forwardedRef) {
    let { __scopeRadioGroup, ...indicatorProps } = props, radioScope = useRadioScope(__scopeRadioGroup);
    return /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(RadioIndicator, { ...radioScope, ...indicatorProps, ref: forwardedRef });
  }, "RadioGroupIndicator")
);

// node_modules/@radix-ui/react-tabs/dist/index.mjs
var dist_exports8 = {};
__export(dist_exports8, {
  Content: () => Content3,
  List: () => List,
  Root: () => Root24,
  Tabs: () => Tabs,
  TabsContent: () => TabsContent,
  TabsList: () => TabsList,
  TabsTrigger: () => TabsTrigger,
  Trigger: () => Trigger2,
  createTabsScope: () => createTabsScope
});
var React38 = __toESM(require("react"), 1);
var import_jsx_runtime18 = require("react/jsx-runtime"), __defProp28 = Object.defineProperty, __name27 = (target, value) => __defProp28(target, "name", { value, configurable: !0 }), TABS_NAME = "Tabs", [createTabsContext, createTabsScope] = createContextScope(TABS_NAME, [
  createRovingFocusGroupScope
]), useRovingFocusGroupScope3 = createRovingFocusGroupScope(), [TabsProvider, useTabsContext] = createTabsContext(TABS_NAME), Tabs = /* @__PURE__ */ React38.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name27(function(props, forwardedRef) {
    let {
      __scopeTabs,
      value: valueProp,
      onValueChange,
      defaultValue,
      orientation = "horizontal",
      dir,
      activationMode = "automatic",
      ...tabsProps
    } = props, direction2 = useDirection(dir), [value, setValue] = useControllableState({
      prop: valueProp,
      onChange: onValueChange,
      defaultProp: defaultValue ?? "",
      caller: TABS_NAME
    });
    return /* @__PURE__ */ (0, import_jsx_runtime18.jsx)(
      TabsProvider,
      {
        scope: __scopeTabs,
        baseId: useId(),
        value,
        onValueChange: setValue,
        orientation,
        dir: direction2,
        activationMode,
        children: /* @__PURE__ */ (0, import_jsx_runtime18.jsx)(
          Primitive.div,
          {
            dir: direction2,
            "data-orientation": orientation,
            ...tabsProps,
            ref: forwardedRef
          }
        )
      }
    );
  }, "Tabs")
), TAB_LIST_NAME = "TabsList", TabsList = /* @__PURE__ */ React38.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name27(function(props, forwardedRef) {
    let { __scopeTabs, loop = !0, ...listProps } = props, context = useTabsContext(TAB_LIST_NAME, __scopeTabs), rovingFocusGroupScope = useRovingFocusGroupScope3(__scopeTabs);
    return /* @__PURE__ */ (0, import_jsx_runtime18.jsx)(
      Root3,
      {
        asChild: !0,
        ...rovingFocusGroupScope,
        orientation: context.orientation,
        dir: context.dir,
        loop,
        children: /* @__PURE__ */ (0, import_jsx_runtime18.jsx)(
          Primitive.div,
          {
            role: "tablist",
            "aria-orientation": context.orientation,
            ...listProps,
            ref: forwardedRef
          }
        )
      }
    );
  }, "TabsList")
), TRIGGER_NAME4 = "TabsTrigger", TabsTrigger = /* @__PURE__ */ React38.forwardRef(
  /* @__PURE__ */ __name27(function(props, forwardedRef) {
    let { __scopeTabs, value, disabled = !1, ...triggerProps } = props, context = useTabsContext(TRIGGER_NAME4, __scopeTabs), rovingFocusGroupScope = useRovingFocusGroupScope3(__scopeTabs), triggerId = makeTriggerId(context.baseId, value), contentId = makeContentId(context.baseId, value), isSelected = value === context.value;
    return /* @__PURE__ */ (0, import_jsx_runtime18.jsx)(
      Item,
      {
        asChild: !0,
        ...rovingFocusGroupScope,
        focusable: !disabled,
        active: isSelected,
        children: /* @__PURE__ */ (0, import_jsx_runtime18.jsx)(
          Primitive.button,
          {
            type: "button",
            role: "tab",
            "aria-selected": isSelected,
            "aria-controls": contentId,
            "data-state": isSelected ? "active" : "inactive",
            "data-disabled": disabled ? "" : void 0,
            disabled,
            id: triggerId,
            ...triggerProps,
            ref: forwardedRef,
            onMouseDown: composeEventHandlers(props.onMouseDown, (event) => {
              !disabled && event.button === 0 && event.ctrlKey === !1 ? context.onValueChange(value) : event.preventDefault();
            }),
            onKeyDown: composeEventHandlers(props.onKeyDown, (event) => {
              disabled || event.target !== event.currentTarget || [" ", "Enter"].includes(event.key) && context.onValueChange(value);
            }),
            onFocus: composeEventHandlers(props.onFocus, () => {
              let isAutomaticActivation = context.activationMode !== "manual";
              !isSelected && !disabled && isAutomaticActivation && context.onValueChange(value);
            })
          }
        )
      }
    );
  }, "TabsTrigger")
), CONTENT_NAME5 = "TabsContent", TabsContent = /* @__PURE__ */ React38.forwardRef(
  /* @__PURE__ */ __name27(function(props, forwardedRef) {
    let { __scopeTabs, value, forceMount, children, ...contentProps } = props, context = useTabsContext(CONTENT_NAME5, __scopeTabs), triggerId = makeTriggerId(context.baseId, value), contentId = makeContentId(context.baseId, value), isSelected = value === context.value, isMountAnimationPreventedRef = React38.useRef(isSelected);
    return React38.useEffect(() => {
      let rAF = requestAnimationFrame(() => isMountAnimationPreventedRef.current = !1);
      return () => cancelAnimationFrame(rAF);
    }, []), /* @__PURE__ */ (0, import_jsx_runtime18.jsx)(Presence, { present: forceMount || isSelected, children: ({ present }) => /* @__PURE__ */ (0, import_jsx_runtime18.jsx)(
      Primitive.div,
      {
        "data-state": isSelected ? "active" : "inactive",
        "data-orientation": context.orientation,
        role: "tabpanel",
        "aria-labelledby": triggerId,
        hidden: !present,
        id: contentId,
        tabIndex: 0,
        ...contentProps,
        ref: forwardedRef,
        style: {
          ...props.style,
          animationDuration: isMountAnimationPreventedRef.current ? "0s" : void 0
        },
        children: present && children
      }
    ) });
  }, "TabsContent")
);
function makeTriggerId(baseId, value) {
  return "".concat(baseId, "-trigger-").concat(value);
}
__name27(makeTriggerId, "makeTriggerId");
function makeContentId(baseId, value) {
  return "".concat(baseId, "-content-").concat(value);
}
__name27(makeContentId, "makeContentId");
var Root24 = Tabs, List = TabsList, Trigger2 = TabsTrigger, Content3 = TabsContent;

// node_modules/@radix-ui/react-tooltip/dist/index.mjs
var dist_exports9 = {};
__export(dist_exports9, {
  Arrow: () => Arrow24,
  Content: () => Content23,
  Portal: () => Portal4,
  Provider: () => Provider,
  Root: () => Root33,
  Tooltip: () => Tooltip,
  TooltipArrow: () => TooltipArrow,
  TooltipContent: () => TooltipContent,
  TooltipPortal: () => TooltipPortal,
  TooltipProvider: () => TooltipProvider,
  TooltipTrigger: () => TooltipTrigger,
  Trigger: () => Trigger3,
  createTooltipScope: () => createTooltipScope
});
var React39 = __toESM(require("react"), 1);
var import_jsx_runtime19 = require("react/jsx-runtime"), __defProp29 = Object.defineProperty, __name28 = (target, value) => __defProp29(target, "name", { value, configurable: !0 }), [createTooltipContext, createTooltipScope] = createContextScope("Tooltip", [
  createPopperScope
]), usePopperScope2 = createPopperScope(), PROVIDER_NAME = "TooltipProvider", DEFAULT_DELAY_DURATION = 700, TOOLTIP_OPEN = "tooltip.open", [TooltipProviderContextProvider, useTooltipProviderContext] = createTooltipContext(PROVIDER_NAME), TooltipProvider = /* @__PURE__ */ __name28((props) => {
  let {
    __scopeTooltip,
    delayDuration = DEFAULT_DELAY_DURATION,
    skipDelayDuration = 300,
    disableHoverableContent = !1,
    children
  } = props, isOpenDelayedRef = React39.useRef(!0), isPointerInTransitRef = React39.useRef(!1), skipDelayTimerRef = React39.useRef(0);
  return React39.useEffect(() => {
    let skipDelayTimer = skipDelayTimerRef.current;
    return () => window.clearTimeout(skipDelayTimer);
  }, []), /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
    TooltipProviderContextProvider,
    {
      scope: __scopeTooltip,
      isOpenDelayedRef,
      delayDuration,
      onOpen: React39.useCallback(() => {
        skipDelayDuration <= 0 || (window.clearTimeout(skipDelayTimerRef.current), isOpenDelayedRef.current = !1);
      }, [skipDelayDuration]),
      onClose: React39.useCallback(() => {
        skipDelayDuration <= 0 || (window.clearTimeout(skipDelayTimerRef.current), skipDelayTimerRef.current = window.setTimeout(
          () => isOpenDelayedRef.current = !0,
          skipDelayDuration
        ));
      }, [skipDelayDuration]),
      isPointerInTransitRef,
      onPointerInTransitChange: React39.useCallback((inTransit) => {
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
  } = props, providerContext = useTooltipProviderContext(TOOLTIP_NAME, props.__scopeTooltip), popperScope = usePopperScope2(__scopeTooltip), [trigger, setTrigger] = React39.useState(null), [contentIdState, setContentId] = React39.useState(void 0), generatedContentId = useId(), openTimerRef = React39.useRef(0), disableHoverableContent = disableHoverableContentProp ?? providerContext.disableHoverableContent, delayDuration = delayDurationProp ?? providerContext.delayDuration, wasOpenDelayedRef = React39.useRef(!1), [open, setOpen] = useControllableState({
    prop: openProp,
    defaultProp: defaultOpen ?? !1,
    onChange: /* @__PURE__ */ __name28((open2) => {
      open2 ? (providerContext.onOpen(), document.dispatchEvent(new CustomEvent(TOOLTIP_OPEN))) : providerContext.onClose(), onOpenChange?.(open2);
    }, "onChange"),
    caller: TOOLTIP_NAME
  }), stateAttribute = React39.useMemo(() => open ? wasOpenDelayedRef.current ? "delayed-open" : "instant-open" : "closed", [open]), handleOpen = React39.useCallback(() => {
    window.clearTimeout(openTimerRef.current), openTimerRef.current = 0, wasOpenDelayedRef.current = !1, setOpen(!0);
  }, [setOpen]), handleClose = React39.useCallback(() => {
    window.clearTimeout(openTimerRef.current), openTimerRef.current = 0, setOpen(!1);
  }, [setOpen]), handleDelayedOpen = React39.useCallback(() => {
    window.clearTimeout(openTimerRef.current), openTimerRef.current = window.setTimeout(() => {
      wasOpenDelayedRef.current = !0, setOpen(!0), openTimerRef.current = 0;
    }, delayDuration);
  }, [delayDuration, setOpen]);
  return React39.useEffect(() => () => {
    openTimerRef.current && (window.clearTimeout(openTimerRef.current), openTimerRef.current = 0);
  }, []), /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(Root22, { ...popperScope, children: /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
    TooltipContextProvider,
    {
      scope: __scopeTooltip,
      contentId: contentIdState ?? generatedContentId,
      setContentId,
      open,
      stateAttribute,
      trigger,
      onTriggerChange: setTrigger,
      onTriggerEnter: React39.useCallback(() => {
        providerContext.isOpenDelayedRef.current ? handleDelayedOpen() : handleOpen();
      }, [providerContext.isOpenDelayedRef, handleDelayedOpen, handleOpen]),
      onTriggerLeave: React39.useCallback(() => {
        disableHoverableContent ? handleClose() : (window.clearTimeout(openTimerRef.current), openTimerRef.current = 0);
      }, [handleClose, disableHoverableContent]),
      onOpen: handleOpen,
      onClose: handleClose,
      disableHoverableContent,
      children
    }
  ) });
}, "Tooltip"), TRIGGER_NAME5 = "TooltipTrigger", TooltipTrigger = /* @__PURE__ */ React39.forwardRef(
  /* @__PURE__ */ __name28(function(props, forwardedRef) {
    let { __scopeTooltip, ...triggerProps } = props, context = useTooltipContext(TRIGGER_NAME5, __scopeTooltip), providerContext = useTooltipProviderContext(TRIGGER_NAME5, __scopeTooltip), popperScope = usePopperScope2(__scopeTooltip), ref = React39.useRef(null), composedRefs = useComposedRefs(forwardedRef, ref, context.onTriggerChange), isPointerDownRef = React39.useRef(!1), hasPointerMoveOpenedRef = React39.useRef(!1), handlePointerUp = React39.useCallback(() => isPointerDownRef.current = !1, []);
    return React39.useEffect(() => () => document.removeEventListener("pointerup", handlePointerUp), [handlePointerUp]), /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(Anchor, { asChild: !0, ...popperScope, children: /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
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
  return /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(PortalProvider3, { scope: __scopeTooltip, forceMount, children: /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(Presence, { present: forceMount || context.open, children: /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(Portal, { asChild: !0, container, children }) }) });
}, "TooltipPortal"), CONTENT_NAME6 = "TooltipContent", TooltipContent = /* @__PURE__ */ React39.forwardRef(
  /* @__PURE__ */ __name28(function(props, forwardedRef) {
    let portalContext = usePortalContext3(CONTENT_NAME6, props.__scopeTooltip), { forceMount = portalContext.forceMount, side = "top", ...contentProps } = props, context = useTooltipContext(CONTENT_NAME6, props.__scopeTooltip);
    return /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(Presence, { present: forceMount || context.open, children: context.disableHoverableContent ? /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(TooltipContentImpl, { side, ...contentProps, ref: forwardedRef }) : /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(TooltipContentHoverable, { side, ...contentProps, ref: forwardedRef }) });
  }, "TooltipContent")
), TooltipContentHoverable = /* @__PURE__ */ React39.forwardRef(/* @__PURE__ */ __name28(function(props, forwardedRef) {
  let context = useTooltipContext(CONTENT_NAME6, props.__scopeTooltip), providerContext = useTooltipProviderContext(CONTENT_NAME6, props.__scopeTooltip), ref = React39.useRef(null), composedRefs = useComposedRefs(forwardedRef, ref), [pointerGraceArea, setPointerGraceArea] = React39.useState(null), { trigger, onClose } = context, content = ref.current, { onPointerInTransitChange } = providerContext, handleRemoveGraceArea = React39.useCallback(() => {
    setPointerGraceArea(null), onPointerInTransitChange(!1);
  }, [onPointerInTransitChange]), handleCreateGraceArea = React39.useCallback(
    (event, hoverTarget) => {
      let currentTarget = event.currentTarget, exitPoint = { x: event.clientX, y: event.clientY }, exitSide = getExitSideFromRect(exitPoint, currentTarget.getBoundingClientRect()), paddedExitPoints = getPaddedExitPoints(exitPoint, exitSide), hoverTargetPoints = getPointsFromRect(hoverTarget.getBoundingClientRect()), graceArea = getHull([...paddedExitPoints, ...hoverTargetPoints]);
      setPointerGraceArea(graceArea), onPointerInTransitChange(!0);
    },
    [onPointerInTransitChange]
  );
  return React39.useEffect(() => () => handleRemoveGraceArea(), [handleRemoveGraceArea]), React39.useEffect(() => {
    if (trigger && content) {
      let handleTriggerLeave = /* @__PURE__ */ __name28((event) => handleCreateGraceArea(event, content), "handleTriggerLeave"), handleContentLeave = /* @__PURE__ */ __name28((event) => handleCreateGraceArea(event, trigger), "handleContentLeave");
      return trigger.addEventListener("pointerleave", handleTriggerLeave), content.addEventListener("pointerleave", handleContentLeave), () => {
        trigger.removeEventListener("pointerleave", handleTriggerLeave), content.removeEventListener("pointerleave", handleContentLeave);
      };
    }
  }, [trigger, content, handleCreateGraceArea, handleRemoveGraceArea]), React39.useEffect(() => {
    if (pointerGraceArea) {
      let handleTrackPointerGrace = /* @__PURE__ */ __name28((event) => {
        let target = event.target, pointerPosition = { x: event.clientX, y: event.clientY }, hasEnteredTarget = trigger?.contains(target) || content?.contains(target), isPointerOutsideGraceArea = !isPointInPolygon2(pointerPosition, pointerGraceArea);
        hasEnteredTarget ? handleRemoveGraceArea() : isPointerOutsideGraceArea && (handleRemoveGraceArea(), onClose());
      }, "handleTrackPointerGrace");
      return document.addEventListener("pointermove", handleTrackPointerGrace), () => document.removeEventListener("pointermove", handleTrackPointerGrace);
    }
  }, [trigger, content, pointerGraceArea, onClose, handleRemoveGraceArea]), /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(TooltipContentImpl, { ...props, ref: composedRefs });
}, "TooltipContentHoverable")), Slottable = createSlottable("TooltipContent"), TooltipContentImpl = /* @__PURE__ */ React39.forwardRef(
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
    } = props, context = useTooltipContext(CONTENT_NAME6, __scopeTooltip), popperScope = usePopperScope2(__scopeTooltip), { onClose } = context;
    React39.useEffect(() => (document.addEventListener(TOOLTIP_OPEN, onClose), () => document.removeEventListener(TOOLTIP_OPEN, onClose)), [onClose]), React39.useEffect(() => {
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
    }), [idProp, setContentId]), /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(
      DismissableLayer,
      {
        asChild: !0,
        disableOutsidePointerEvents: !1,
        onEscapeKeyDown,
        onPointerDownOutside,
        onFocusOutside: (event) => event.preventDefault(),
        onDismiss: onClose,
        children: /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)(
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
              /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(Slottable, { children }),
              ariaLabel ? /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(Root, { id: context.contentId, role: "tooltip", children: ariaLabel }) : null
            ]
          }
        )
      }
    );
  }, "TooltipContentImpl")
), TooltipArrow = /* @__PURE__ */ React39.forwardRef(
  /* @__PURE__ */ __name28(function(props, forwardedRef) {
    let { __scopeTooltip, ...arrowProps } = props, popperScope = usePopperScope2(__scopeTooltip);
    return /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(Arrow3, { ...popperScope, ...arrowProps, ref: forwardedRef });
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
function getPaddedExitPoints(exitPoint, exitSide, padding = 5) {
  let paddedExitPoints = [];
  switch (exitSide) {
    case "top":
      paddedExitPoints.push(
        { x: exitPoint.x - padding, y: exitPoint.y + padding },
        { x: exitPoint.x + padding, y: exitPoint.y + padding }
      );
      break;
    case "bottom":
      paddedExitPoints.push(
        { x: exitPoint.x - padding, y: exitPoint.y - padding },
        { x: exitPoint.x + padding, y: exitPoint.y - padding }
      );
      break;
    case "left":
      paddedExitPoints.push(
        { x: exitPoint.x + padding, y: exitPoint.y - padding },
        { x: exitPoint.x + padding, y: exitPoint.y + padding }
      );
      break;
    case "right":
      paddedExitPoints.push(
        { x: exitPoint.x - padding, y: exitPoint.y - padding },
        { x: exitPoint.x - padding, y: exitPoint.y + padding }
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
var Provider = TooltipProvider, Root33 = Tooltip, Trigger3 = TooltipTrigger, Portal4 = TooltipPortal, Content23 = TooltipContent, Arrow24 = TooltipArrow;

// packages/dsh-content/dsh/social-catalog.js
var PLATFORM_CATALOG = Object.freeze({
  douyin: Object.freeze({ name: "\u6296\u97F3", open: !0 }),
  xiaohongshu: Object.freeze({ name: "\u5C0F\u7EA2\u4E66", open: !1 })
}), isPlatformOpen = (platform2) => PLATFORM_CATALOG[platform2]?.open === !0, closedMessage = (platform2) => PLATFORM_CATALOG[platform2].name + "\u6682\u672A\u5F00\u653E";

// packages/dsh-content/dsh/social-state.js
var queryKey = (scope, folderId = "") => scope + ":" + (scope === "folder" ? folderId : ""), newQuery = (scope = "favorites", folderId = "") => ({ scope, folderId, items: [], cursor: null, loaded: !1, loading: !1, error: "", moreError: "", scrollTop: 0 }), newSource = (platform2) => ({ platform: platform2, status: { platform: platform2, state: "disconnected" }, accountId: null, epoch: 0, authVersion: 0, queries: /* @__PURE__ */ new Map(), selection: queryKey("favorites"), favourite: queryKey("favorites"), folders: [], folderCursor: null, foldersLoaded: !1, folderError: "", folderLoading: !1, notice: "", qrOpen: !1, authError: "", busy: "", selected: null }), SocialBrowserState = class {
  constructor(call, changed) {
    this.call = call, this.changed = changed, this.platform = "douyin", this.sources = new Map(Object.keys(PLATFORM_CATALOG).map((platform2) => [platform2, newSource(platform2)])), this.controllers = /* @__PURE__ */ new Map(), this.disposed = !1;
  }
  get source() {
    return this.sources.get(this.platform);
  }
  query(source = this.source) {
    if (!source.queries.has(source.selection)) {
      let separator = source.selection.indexOf(":");
      source.queries.set(source.selection, newQuery(source.selection.slice(0, separator), source.selection.slice(separator + 1)));
    }
    return source.queries.get(source.selection);
  }
  notify() {
    this.disposed || this.changed();
  }
  cancelReads() {
    for (let job of this.controllers.values()) job.abort();
    this.controllers.clear();
    for (let source of this.sources.values()) {
      for (let query of source.queries.values()) query.requestSignal?.aborted && (query.loading = !1);
      source.folderSignal?.aborted && (source.folderLoading = !1);
    }
  }
  reset(source) {
    for (let [key, controller] of this.controllers) key.startsWith(source.platform + ":") && (controller.abort(), this.controllers.delete(key));
    source.epoch++, source.queries.clear(), source.selection = source.favourite = queryKey("favorites"), source.folders = [], source.folderCursor = null, source.foldersLoaded = !1, source.folderError = "", source.selected = null, source.folderLoading = !1, source.folderRetryCursor = void 0;
  }
  consume(status) {
    if (!status || !this.sources.has(status.platform)) return;
    let source = this.sources.get(status.platform), id = status.account?.id || null;
    id && source.accountId && source.accountId !== id && this.reset(source), id && (source.accountId = id), source.status = status;
  }
  async request(method, source, payload = {}, signal) {
    let epoch = source.epoch, authVersion = source.authVersion;
    try {
      return await this.call("social/" + method, { platform: source.platform, ...payload }, signal);
    } catch (error) {
      throw !signal?.aborted && !this.disposed && source.epoch === epoch && source.authVersion === authVersion && (this.consume(error.details?.status), this.notify()), error;
    }
  }
  async job(channel, source, operation) {
    let key = source.platform + ":" + channel;
    if (this.controllers.has(key)) return;
    let controller = new AbortController();
    this.controllers.set(key, controller);
    let epoch = source.epoch, current = () => !this.disposed && !controller.signal.aborted && this.sources.get(source.platform) === source && source.epoch === epoch;
    try {
      await operation(controller.signal, current);
    } finally {
      this.controllers.get(key) === controller && this.controllers.delete(key), this.notify();
    }
  }
  async initialize() {
    let source = this.source;
    isPlatformOpen(source.platform) && await this.job("status", source, async (signal, current) => {
      try {
        let statuses = await this.call("social/status", {}, signal);
        if (!current()) return;
        for (let status of statuses) this.consume(status);
        this.notify(), source.status.state === "authorizing" ? (source.qrOpen = !0, this.notify()) : source.status.hasSavedSession && !["paused", "login-required", "unavailable"].includes(source.status.state) && !this.query(source).loaded && await this.refresh(source);
      } catch (error) {
        signal.aborted || (source.notice = error.message, this.notify());
      }
    });
  }
  switchPlatform(platform2) {
    if (platform2 === this.platform) return;
    let old = this.source;
    old.qrOpen && this.closeAuth(old), old.selected = null, this.cancelReads(), this.platform = platform2, this.notify();
  }
  async select(scope, folderId = "") {
    let source = this.source;
    if (source.status.state !== "connected") return;
    if (scope === "favorites") {
      let previous = source.queries.get(source.favourite);
      previous && (scope = previous.scope, folderId = previous.folderId);
    }
    let key = queryKey(scope, folderId);
    key !== source.selection && (this.controllers.get(source.platform + ":works")?.abort(), this.controllers.delete(source.platform + ":works"), this.query(source).loading = !1, source.selection = key, scope !== "likes" && (source.favourite = key), source.selected = null, source.notice = "", this.notify(), this.query(source).loaded || await this.loadWorks(!1));
  }
  async refresh(source = this.source) {
    if (this.query(source).loading) return;
    source.folderLoading && (this.controllers.get(source.platform + ":folders")?.abort(), this.controllers.delete(source.platform + ":folders"), source.folderLoading = !1);
    let foldersFollow = !1;
    await this.job("works", source, async (signal, current) => {
      let query = this.query(source);
      query.requestSignal = signal, query.action = "refresh", query.loading = !0, query.error = "", source.notice = "", this.notify();
      try {
        let result = await this.request("refresh", source, { scope: query.scope, ...query.scope === "folder" ? { folderId: query.folderId } : {} }, signal);
        if (!current() || (this.consume(result.status), source.accountId !== result.status.account?.id)) return;
        let key = queryKey(result.scope, result.folderId);
        key !== source.selection && (source.selection = key, source.favourite = key, source.notice = "\u8BE5\u6536\u85CF\u5939\u5DF2\u4E0D\u53EF\u7528\uFF0C\u5DF2\u663E\u793A\u5168\u90E8\u6536\u85CF");
        let target = this.query(source);
        result.folders === null ? (foldersFollow = !0, source.folderCursor = null, source.folderRetryCursor = void 0) : result.folders.error ? (source.folderError = result.folders.error.message, source.folderRetryCursor = null) : (source.folders = result.folders.items, source.folderCursor = result.folders.cursor, source.foldersLoaded = !0, source.folderError = "", source.folderRetryCursor = void 0), result.works.error ? target.error = result.works.error.message : (target.items = this.unique(result.works.items), target.cursor = result.works.cursor, target.loaded = !0, target.scrollTop = 0, target.moreError = "", target.error = "");
      } catch (error) {
        current() && (query.error = error.message);
      } finally {
        query.requestSignal === signal && (query.loading = !1);
      }
    }), foldersFollow && this.source === source && await this.loadFolders();
  }
  unique(items) {
    return [...new Map(items.map((work) => [work.id, work])).values()];
  }
  async loadWorks(append = !0) {
    let source = this.source, query = this.query(source);
    query.loading || source.status.state !== "connected" || append && (!query.cursor || query.moreError) || await this.job("works", source, async (signal, current) => {
      let requestedCursor = append ? query.cursor : null, key = source.selection;
      query.requestSignal = signal, query.action = append ? "append" : "load", query.loading = !0, append || (query.error = ""), this.notify();
      try {
        let result = await this.request("works", source, { scope: query.scope, ...query.scope === "folder" ? { folderId: query.folderId } : {}, ...requestedCursor ? { cursor: requestedCursor } : {} }, signal);
        if (!current() || source.selection !== key) return;
        let items = this.unique(append ? query.items.concat(result.items) : result.items);
        if (append && result.cursor && (result.cursor === requestedCursor || items.length === query.items.length)) {
          query.moreError = "\u8BFB\u53D6\u672A\u53D6\u5F97\u65B0\u5185\u5BB9\uFF0C\u8BF7\u4E3B\u52A8\u91CD\u8BD5";
          return;
        }
        query.items = items, query.cursor = result.cursor, query.loaded = !0, query.moreError = "", query.error = "";
      } catch (error) {
        current() && (query[append ? "moreError" : "error"] = error.message);
      } finally {
        query.requestSignal === signal && (query.loading = !1);
      }
    });
  }
  async retryWorks() {
    this.query().moreError = "", await this.loadWorks(!0);
  }
  async loadFolders() {
    let source = this.source;
    source.platform !== "douyin" || source.folderLoading || source.status.state !== "connected" || await this.job("folders", source, async (signal, current) => {
      let cursor = source.folderRetryCursor !== void 0 ? source.folderRetryCursor : source.folderCursor;
      source.folderSignal = signal, source.folderLoading = !0, source.folderError = "", this.notify();
      try {
        let result = await this.request("folders", source, { ...cursor ? { cursor } : {} }, signal);
        if (!current()) return;
        let rows = [...new Map((cursor ? source.folders.concat(result.items) : result.items).map((folder) => [folder.id, folder])).values()];
        if (cursor && result.cursor && (result.cursor === cursor || rows.length === source.folders.length)) {
          source.folderError = "\u6536\u85CF\u5939\u8BFB\u53D6\u672A\u53D6\u5F97\u65B0\u5185\u5BB9\uFF0C\u8BF7\u91CD\u8BD5", source.folderRetryCursor = cursor;
          return;
        }
        source.folders = rows, source.folderCursor = result.cursor, source.foldersLoaded = !0, source.folderRetryCursor = void 0, !result.cursor && this.query(source).scope === "folder" && !rows.some((folder) => folder.id === this.query(source).folderId) && (source.favourite = queryKey("favorites"), await this.select("favorites"), source.notice = "\u8BE5\u6536\u85CF\u5939\u5DF2\u4E0D\u53EF\u7528\uFF0C\u5DF2\u663E\u793A\u5168\u90E8\u6536\u85CF");
      } catch (error) {
        current() && (source.folderError = error.message, source.folderRetryCursor = cursor);
      } finally {
        source.folderSignal === signal && (source.folderLoading = !1);
      }
    });
  }
  async control(command, source = this.source) {
    if (source.busy) return;
    let authVersion = ["connect", "disconnect"].includes(command) ? ++source.authVersion : source.authVersion;
    source.busy = command, source.authError = "", source.notice = "", command === "connect" && (source.qrOpen = !0), this.notify();
    try {
      let statuses = await this.request(command, source);
      if (this.disposed || source.authVersion !== authVersion) return;
      for (let status of statuses) this.consume(status);
      command === "disconnect" && (this.reset(source), source.accountId = null), source.status.state === "connected" && ["verify", "connect"].includes(command) && (source.qrOpen = !1, await this.refresh(source));
    } catch (error) {
      !this.disposed && source.authVersion === authVersion && (source.qrOpen ? source.authError = error.message : source.notice = error.message);
    } finally {
      source.authVersion === authVersion && (source.busy = ""), this.notify();
    }
  }
  async closeAuth(source = this.source) {
    let authVersion = ++source.authVersion;
    source.qrOpen = !1, source.authError = "", source.busy = "cancel-auth", this.notify();
    try {
      let statuses = await this.request("cancel-auth", source);
      if (!this.disposed && source.authVersion === authVersion)
        for (let status of statuses) this.consume(status);
    } catch (error) {
      !this.disposed && source.authVersion === authVersion && (source.notice = error.message);
    } finally {
      source.authVersion === authVersion && (source.busy = "");
    }
    this.notify();
  }
  async pollAuth(signal) {
    let source = this.source, statuses = await this.call("social/status", {}, signal);
    if (!(signal.aborted || this.disposed || source !== this.source || !source.qrOpen)) {
      for (let status of statuses) this.consume(status);
      this.notify(), source.status.state === "connected" && (source.qrOpen = !1, this.notify(), await this.refresh(source));
    }
  }
  suspend() {
    this.cancelReads(), this.source.qrOpen && this.closeAuth();
  }
  dispose() {
    this.suspend(), this.disposed = !0;
  }
};

// packages/dsh-content/dsh/parse-state.js
var PARSE_MEDIA_PATH = "/dsh-content/parse-media", WORKING = /* @__PURE__ */ new Set(["parsing", "saving"]), UNDO_MS = 5e3, mediaUrl = (record, media, variant = record.media[media]?.default ?? 0) => "".concat(PARSE_MEDIA_PATH, "/").concat(record.id, "/").concat(media, "/").concat(variant);
function mediaOf(record) {
  let media = record.media || [], motion = new Map(media.map((item, index2) => [item, index2]).filter(([item]) => item.role === "live-motion" && item.pair).map(([item, index2]) => [item.pair, index2])), views = [];
  media.forEach((item, index2) => {
    item.role === "live-motion" || item.role === "cover" && record.content?.kind === "video" || views.push({ index: index2, type: item.type, live: item.role === "live-still" && item.pair ? motion.get(item.pair) : void 0 });
  });
  let cover = media.findIndex((item) => item.role === "cover"), firstImage = media.findIndex((item) => item.type === "image");
  return { views, cover: cover >= 0 ? cover : firstImage, poster: cover >= 0 ? cover : void 0 };
}
function countsOf(record) {
  let media = record.media || [];
  return {
    images: media.filter((item) => item.type === "image" && item.role !== "cover").length,
    videos: media.filter((item) => item.type === "video" && item.role !== "live-motion").length,
    live: media.filter((item) => item.role === "live-still").length
  };
}
var ParseStore = class {
  constructor(call, notify) {
    this.call = call, this.notify = notify, this.records = [], this.loaded = !1, this.error = "", this.active = !1, this.hidden = /* @__PURE__ */ new Set(), this.undo = null, this.focus = null, this.timer = null, this.reading = null;
  }
  get visible() {
    return this.records.filter((record) => !this.hidden.has(record.id));
  }
  get working() {
    return this.records.some((record) => WORKING.has(record.state));
  }
  record(id) {
    return this.records.find((record) => record.id === id);
  }
  // Records a material card points at: the same work on the same platform, or the very link it was pasted from.
  forWork(platform2, contentId, url) {
    return this.visible.find((record) => record.platform === platform2 && (contentId && record.content?.id === contentId || url && record.input === url));
  }
  setActive(active) {
    this.active = active, active ? this.refresh() : clearTimeout(this.timer);
  }
  async refresh() {
    return this.reading ? this.reading : (clearTimeout(this.timer), this.reading = (async () => {
      try {
        let value = await this.call("parse/records", {});
        if (!Array.isArray(value?.records)) throw new Error("\u5185\u5BB9\u89E3\u6790\u8FD4\u56DE\u7684\u8BB0\u5F55\u65E0\u6CD5\u8BFB\u53D6");
        this.records = value.records, this.moved = value.moved || {}, this.loaded = !0, this.error = "", this.focus && this.moved[this.focus] && (this.focus = this.moved[this.focus]);
      } catch (error) {
        this.error = error.message;
      } finally {
        this.reading = null, this.notify(), this.active && (this.working || this.error) && (this.timer = setTimeout(() => {
          this.refresh();
        }, this.error ? 4e3 : 1e3));
      }
    })(), this.reading);
  }
  async submit(text) {
    let value = await this.call("parse/submit", { text });
    return await this.refresh(), value;
  }
  async act(command, id) {
    await this.call("parse/" + command, { id }), await this.refresh();
  }
  // Deleting hides the records at once and gives the person a few seconds to take it back.
  remove(ids) {
    this.commitUndo();
    for (let id of ids) this.hidden.add(id);
    let undo = { ids, timer: setTimeout(() => this.commitUndo(), UNDO_MS) };
    this.undo = undo, this.notify();
  }
  restore() {
    let undo = this.undo;
    if (undo) {
      clearTimeout(undo.timer), this.undo = null;
      for (let id of undo.ids) this.hidden.delete(id);
      this.notify();
    }
  }
  commitUndo() {
    let undo = this.undo;
    undo && (clearTimeout(undo.timer), this.undo = null, this.notify(), this.call("parse/delete", { ids: undo.ids }).then(() => this.refresh(), (error) => {
      for (let id of undo.ids) this.hidden.delete(id);
      this.error = error.message, this.notify();
    }).finally(() => {
      for (let id of undo.ids) this.record(id) || this.hidden.delete(id);
    }));
  }
  // TikTok sign-in runs in a browser window the service opens; its result re-reads the records that needed it.
  async loginTikTok() {
    if (!this.tiktok?.running) {
      for (this.tiktok = await this.call("parse/tiktok-login", {}), this.notify(); this.tiktok.running; )
        await new Promise((resolve) => setTimeout(resolve, 2e3)), this.tiktok = await this.call("parse/tiktok-status", {}), this.notify();
      if (this.tiktok.problem) throw new Error(this.tiktok.problem.message);
      await this.refresh();
    }
  }
  // A download is remembered on its record, so the list reads the records again to show where the files went.
  async download(files) {
    let value = await this.call("parse/export", { files });
    return await this.refresh(), value;
  }
  async reveal(path) {
    return this.call("parse/reveal", { path });
  }
  dispose() {
    clearTimeout(this.timer), this.active = !1, this.commitUndo();
  }
};

// packages/dsh-content/dsh/parse-links.js
var LINKS = [
  ["tiktok", /https?:\/\/(?:[\w-]+\.)*tiktok\.com\/[^\s，。]*/giu],
  ["douyin", /https?:\/\/(?:[\w-]+\.)*(?:douyin\.com|iesdouyin\.com)\/[^\s，。]*/giu],
  ["xiaohongshu", /https?:\/\/(?:[\w-]+\.)*(?:xiaohongshu\.com|xhslink\.com)\/[^\s，。]*/giu],
  ["bilibili", /https?:\/\/(?:[\w-]+\.)*(?:bilibili\.com|b23\.tv|bili2233\.cn)\/[^\s，。]*/giu]
];
function detectLinks(text) {
  let found = [];
  for (let [platform2, pattern] of LINKS) for (let match of text.matchAll(pattern)) found.push({ platform: platform2, at: match.index, url: match[0] });
  return found.sort((a, b) => a.at - b.at);
}

// packages/dsh-content/dsh/parse-client.js
var React42 = __toESM(require("react"), 1);

// packages/dsh-content/dsh/parse-brands.js
var PLATFORM_MARKS = {
  douyin: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAABGdBTUEAALGOfPtRkwAAAERlWElmTU0AKgAAAAgAAYdpAAQAAAABAAAAGgAAAAAAA6ABAAMAAAABAAEAAKACAAQAAAABAAAAQKADAAQAAAABAAAAQAAAAABGUUKwAAASB0lEQVR4AbVbC7BdVXn+9nndZ5Kb5HITEiIJNAoIJEgShIu8ptopUBsQi0MHRhINFSi0Sh07VozQUp0y2uoIdkDsNIC2M0JQo1UYKCKjY7QDVAJJQNC8hSuQx73nnsfe/f79n/+utfbZ5z7QrnvPXuv//n/9j7XWXnuttc+J0DlFA31DpxaS4pooSj5EsdX8RFFLPoL8acrmgjrMSqGsUpNfE4+dwKcwQRnq8lRSyK1IorsLUfOnvznym2dIm4in1fkZgAM9R18aFZIbWefMAgplqyuhWDgWfog5NcYXxOoYN0sbns2zHhvtN4bDtLbQjh8hRlIn9uMojv5lZGzfA1kbgS8DTKh3f5Hglcbwcykr7cLL8p2EmjK+Gc7ShuflFpzxjLbcQjU6zLUZFIta3Z9saparN7zOZDon/NHgux5gaOcLUxj2cbSKZ3Hlu0YxeT/PloXWpDq1LO4KrW5bQMoz1OWCi4z1uMkrprWEZ7joJvUoG+F91ghFFUPUXZxzF0P4UxGRUCxIl+dhotL+XIMVqNTV82VM1s99WcFDeaVURnw1vVKWJLTJaCkF0ovxfJwWlkVx8Zix+pHNE/jArKG1UVx40ADfiJbNsVSv54TiVi/MffOunpamf3W9Zz2viOGS+2UbD1ncxsEEXihcMnJo7+YS6xejJLpJ3XUt7Oj84C10J2e94feHj+UEHcdArZ42qAXhpIgUi4jK5YkAlWcW22s4fh4vHf6pSOp70ryJxLejuX0LTmHh5wTLotrUa9kF73ALXWUdLrpDniJydXqV4jWmk4PzEK1awU7LcbhYQLJ7H/D0NiQsS/KlpKy09a3SJqP8dp4hbPp6CcnpJUSFs6IEDN6qWmAu+NQ6L4Jowyjiyu24qyMl5RuWIvUacPLbgG9+FXGjgZpnP5UrdwMPbUFy2XoUil0ot3Q4L9VPmbE0OY6UFJWrhmxSwhGkwA5vRtFZpShJ1htTcv24gBzPYWLQlzW6PXeBmx4nQ4SjoFmrYagZ4x1FuRu91GwAi44BZh2DPY0xPB0fEadT903KBSphhjyTUU/zGoESjF2srhJhF5BQSmtJyhqIyRhfUVfXcK2R1WHaHC5O1+n6yYUivtzV5wSsdOJJwHHDeOSXz2JdbSc4I5AjH0mux5WWq/AU9xvHcKuhGlJqVYFEurw1tRasqTPa+IorKlj4Udweg05HnpxiIsP7MT/193ABvhyDjQhdaf+7OuZBaF/48ufLadkwyTWlkpHOLh4kRV/YVcjHnexUhtU1vTpdLdOds8vPw7GVPgxG+jRw9lSHXA0zJb6NPMzJcy4wwq9kmDPhHM6TUxd8GSurtF/HRodh5mDH/F2nYu573onTamU00jvddPu5emB+ax5iql84LolEMAIcS0qhAq2aVaBSatB3SHEL1vI8udBmDiWPwFvW4dJjT0Ch1ki9ytMj3hpuWnzMeD4mct4IyAYQ0hpSiJkyUeQMqKTQknzcNYS2vLqscpNe/2ARzrv7Fpw9uBjj1WorVKfb6po/ZlNxtWJYNhefmAT2UzudrWjGpJbjacnReTznkG9xqnLpnBX41EP3YOjkE9E4MooCH53mg9lTX5x+Hw/1C0dTzghoV2CKLPcbzLCsMyGuOt0IEA2KmSPTyZevXoHPP/ogZt/81xhfcBSisTFE1XFEjSa4nkk7wtcT+uB3hivTJxGbLLXznWKnyDSEPA0yxFydds2mpXM+PG8e7vnMJ3HiE5tx+M7PonHJHwPLlnA725VGorbyGjdrTemcERA6qAp9rD0o4WblfEzCCflOvnOonTkryfqPJUvxtxvW4+hv3InRxx/A6A++gcbihUi4glRbzkZo2/clQmb9KaJ+mooW2XZDWUylDFX95qRSM7/2s8q1/Px5oQePD1bw2Kw5+EXfHBxI9mJsQp1YsfWfgFk6cQ2gDqnI9MtTBy+6LHQtp0DabD6t6Myvc7iOfW9UwnuLPaj2noDdfSVcXd+JPfF4a+2Yr1OXynwaWbDtYm/GvckbRGyYPdPu90+7DzNBEnRzYbu00M1ls7+3zddh9r1bwCCt4Duq5WxwWToMLp2VZc/PQ4+IeUrzcANc2EhN05/vXgv9n51As8n9wAmTivlMWS1q76o/etVm1qtY1pLU8xogDMBXOr0yFcvBhpzwiNO9PUgWDgJ8XMVz56SnO6VtO1HY/0q6/LJGmFT3jt3AX90B3Hgp8OGLeIAye1Jxx5Qg21MWlWZIG0AYWWZY3XFNNsilh8f5PO7vQ3zWKjT+6Fw0z3gHEj6e4jmz0KyU0ezqRc9Hb0bPF+5Gqa93eiOgTPeqdfz8trsQf/1bWH0lG2LtMLB8UeieUOnNrLD51i4UIiJXkkt7+IqmrBY3VOrxuRDBrH40r3wfmus+gHjFiYi7ulDjKU/CBUo/R8XiZoKF3PQOlfpRLs/H9qiJV3kG1G7XLHo5zwpeLse4ZccTuOrm53Hll5djaA1P8YbfDqw8HnjLEDDAZ4Js6uWW85J5GaKeAIvBLeCzLGBT4vPSsgx3Bp9cMIz6rR9HsmYlYg79cd4Cc0fHcEGxjAtK3TiNJz1LODn1SZ/38ISn7yT8U7QH948d4gHH9FKZ83mdc8dXoxF899WDuHjLi7jwv36It3XPAjjqMLsXqFDb/t+iUGLOPvGTzjg6NyguUWmztBpACBeqK/lqvHLCia3eRPzRa9DkshQ9XahyWTqfjn6o3IXLS104jj3XnsSOGhYbU9rxFMgyWg5FXuWm+F/xCu6LR3DSeB9W1Wfh5Dd62cgVDNCuWcjTbZh6oMpbDWCsaTjF2lG9geanP4b4E9cj5plenff/hcUKPl7pwfG5gXuRsCjWnMWQNxUlx2I9HO5ylLa1eQg/bhzk7R+hm3hvVEwPT0eSRnp85gfq6xXbxut4C/gV/HLE7Wh83dUM/jrEDFxm/k+Ue/ARBj+ToKb1FPAM+40mzkv9CvMygxdaHn+vJ/X0eE2HvFd5kmLQAFMFEPH+TlbxXt/4Mb5zpUneCn/P46orOOzfTJrKXiedUs960GQkaNttCi/LNznLTYfUmX4q8GXFJ/+Ss+5sjHPTcQN7fkbBywT1/5amCjnfcDACREXHXhnnq4t3rUHyh+ekpzJn82sD11X48qJTevZl4LGngBf2Uim1LjkKeH4XnztsBK6TJL05lzvVsz5V3SGlmH8120ED+AJtZS5pk8suRtLDtTYfczd19aQTTpvcEe7FbtkE3P8ocHCUCxTp9VazVmiOa4TiqL6daas7CSAO20fFLASr5OhQzvj5easBpErLyTw53usy7HH2GahxHng3n+2nZ9/kSD3ycP2X+LrrCT7veabPz9OcqX/UeB17uTtLuPZZ1OjGizGPtGjPuZxndObYdAP37bYawAVvTIfQEa7ocCwXMW/hEpT3/lpOfLnp3keABxh8fy9n5AY+N/Yyvl8fQY0NqFsgrVXhLSGzt6wFf5dkAVs+la48uY4jIGgI2dywAWKu4edz9l/dqfc3PcznUhmjvMn/ZnQHnmDPy7NZtqn22LOGzXOmUwAmm807yWdxq+dwQTQVXNEgyR2aVuYaOxkaRJPv65cymCF+2tLuV4CX9rMBSrhvfB8ebwWfDdg0a25UmzYPSD3wPBJWtp6jVdrNF8pxfE9xWkxHgLHN2axQqo6936TAsQw+J3zgjSNcg9fT3t9cfwUVyple0eemPWfF57fbbEdEfqqP1pqeZpFq3QL51Zyr5JOQCgu4FshNshPj/65kPD2OkrlfktQJkyDaHEmqK7ASinosqaUff1Mj4lkLWdqpdDpcLS+abEU1lFaS5/jrB5EwSD18dkonSvImlzuyQ5z8ZJ2uxlSnli0AeRtMhC82mkdzKzvZ4kgmXybT5Yee1TkdesJXr5DOAVJ50iQrwF1c0NT5mOuUli4Ejl+MJmXsdbdz3IJwecw2bZx/ZqotGIa+/n2/TY/UBDIfw0AN9Stly1kZpU3PxAgwIDeXXnrxZUQjr+GQd/ISmOried81F6OfnVakklCP9J2NCtbihqrBtzyNCy/ghqqGxXmTqih//tfpSU81aWb0CVMs5NnxMWcz9Cetml4mGsBBfkmNyEFmsmcfoqeexS4+CTqmPzsPy669HEuqHCxcL2SNpo3Ac4PmwiFUv/BpxLP7UeIa4RwenrSlMe40n3ohfaoc4ArKdKlcXmCKtekJgFY8Exi/H2CKNc9TLC3KSYvP/+Lm7+EFDvBROQ3KSxwdvbdtwAc/vxG1gTlI+BIz4bIZ/CSyROYxWfO8M1F98G7EPEGqcjs9zD3FcCnnJti6naOOt10xwo4m3wHylhGrMn+EPoeOOF67nOOJLuXTssDedNuJ7qog+vbD2PXcDjx70inpV8dD0y2KjfD+G9fhuYvOwT0Pfgfdv9qDIuti3gBifiVODk2T7grGxqrpqdGtPCyVb4C1pXu5qOIkeJD307bmkdYBh/iqHlswSrcHmwoGF60bQCSio/oWJv4qTVzpSHP4jq+7Ahvu+mdsnOJET8z9Gz938oBuj+wlJMmszkmyl8xzOez/jocoS/NOkH7G3l/7qXTX+EhjBNdyVWkHH6KmU/DKa28M622rp7nKdWiA/EaQ05+En8H77sCWS9bypHfqtJ/BP9qoYzdzGeiDHMsrCyWcmrecFnVV7hAu28gvuPMLkhw5G0afw2ON13j6o9OVBaGDONsYipqMy6XkZP0GiQbTEZAfsI4G4dmHJd7H8m5+w3fux2dOkS+Z/p7TzV8DvsSv9fPFyo/qr2H96PaJlaeG4YIUyw5zuGAO1542zA9esEmeAtmKagCcsCp7D2DTBz6MH257Xnz4/aUvMvA7HgL4rv9QXMfnqr/mWZ/ePhqAuu+C00AdzwUuTmWDVTl113R4T4H2gH11VlmkIg7N2o4XcdOfXIGdDz/5uzcAnzC4dRMPUv6dj70if+kS4R+qv8IzzcOcIAutmV9ddn5Y8K5RQl7neFST1i/2Vvo3uiEusQjlJ6WzaJEj4TX+8OLJb27BcL0H80/jtzplMTTT9L8vATfwEOU+niXI04KLotsZ/Nfq+9NttKgzh61stIZoDeEMa5OE9YSSeuGHnTmvb6GsSuUx27rX5RmgKYvl4bW4iUW1CLedfj7e85GrgIvOAI4aaGnokMk64hcvadD/+d/cZxzmsO9Od5K38RBlU20/urzVoThtycoWpOCCZXFHa+gmY7nWSxJpgJ8yMPlFWKsBJNdGsAZQnsOysrLmK/JN0friEK4/biXmvZNfgT99OfcGRwPzeZQmuz45Lts7Ashh6U+2Ac/8EjjEM0Pe78Lf2ngD/8ie39o4NNHzYkeSBaNlpcJATMb1stVTubCO1aX01mhu/9A1UVL8imxQwx52ATvcYWLANZBKVPmoeyv3i1dF83FRcR4WlfnOTr4TIGz5cYTc67JtlpUf9xf1KMZTvM+/XjuALTw6G+PdLq+/JKnLWlLPNLiU2eKbjOYzCV5qMOIIf5H7g4m8gLOYOCKYw6UcpW9oGhziCwoVvhjt59fg+7GM39qYz6+xlDmsR9lI++IatvHr7z/jgen25iiqlO/iTSgHZ5L8UC3IlJHytGS4yLqyazjBjKNl5Rkm3SE/mBCLxbn9Cx7nz2aGRbUF5QLL63XFTN5yraM8WbPLuYB0OJfzXAQZzgUeAxanZHVnuOgQLJt8LCwrJVfDXVn1Z3ELPh1RUfzkq4cPnCuLs2YSJbdzPKQN4DsgAWklC82MmeoQF1RuJUnC4e6Bs6vKpCAvYrDkYSJt2kzGz32elv2r1jUZ40juY0obV3gsR8XbKdZM97bV2pHt3ZW+4+nuqb7xsBwG4ngWsgbtcL/kGspHp1O2QFpuT1QxXHItW/8qHfIdT71M7h05vP+zomxic9/dV34McWkNXV3mhypln85SokSTawgzbhzLQ1y0CuJrN1olQ3kLNC8P5YWyuhK6lcUWKf5wcvyDVSbxa6IBBOjuK32LjbCY+IqsWyIsSe9kLWevWsevmZWYGe0cdwGJBsX9q2ImL7mFrZgELn6lP5292n41KrpyvZ3pj6d9RaZQc/8qUh0MKiu4WjAG+nQYnEpo0FY26Rn+eNqMtfLg5/NUuZrhTExfYaBuZGRx02m4owURR9tzC9BkJbeQ/LJhmrtapAWa1s/n/w+JI6vTCjMa6QAAAABJRU5ErkJggg==",
  xiaohongshu: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%3E%3Crect%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22%23FF2442%22%2F%3E%3Cpath%20transform%3D%22translate(4.2%204.2)%20scale(.65)%22%20fill%3D%22%23fff%22%20d%3D%22M22.405%209.879c.002.016.01.02.07.019h.725a.797.797%200%200%200%20.78-.972.794.794%200%200%200-.884-.618.795.795%200%200%200-.692.794c0%20.101-.002.666.001.777zm-11.509%204.808c-.203.001-1.353.004-1.685.003a2.528%202.528%200%200%201-.766-.126.025.025%200%200%200-.03.014L7.7%2016.127a.025.025%200%200%200%20.01.032c.111.06.336.124.495.124.66.01%201.32.002%201.981%200%20.01%200%20.02-.006.023-.015l.712-1.545a.025.025%200%200%200-.024-.036zM.477%209.91c-.071%200-.076.002-.076.01a.834.834%200%200%200-.01.08c-.027.397-.038.495-.234%203.06-.012.24-.034.389-.135.607-.026.057-.033.042.003.112.046.092.681%201.523.787%201.74.008.015.011.02.017.02.008%200%20.033-.026.047-.044.147-.187.268-.391.371-.606.306-.635.44-1.325.486-1.706.014-.11.021-.22.03-.33l.204-2.616.022-.293c.003-.029%200-.033-.03-.034zm7.203%203.757a1.427%201.427%200%200%201-.135-.607c-.004-.084-.031-.39-.235-3.06a.443.443%200%200%200-.01-.082c-.004-.011-.052-.008-.076-.008h-1.48c-.03.001-.034.005-.03.034l.021.293c.076.982.153%201.964.233%202.946.05.4.186%201.085.487%201.706.103.215.223.419.37.606.015.018.037.051.048.049.02-.003.742-1.642.804-1.765.036-.07.03-.055.003-.112zm3.861-.913h-.872a.126.126%200%200%201-.116-.178l1.178-2.625a.025.025%200%200%200-.023-.035l-1.318-.003a.148.148%200%200%201-.135-.21l.876-1.954a.025.025%200%200%200-.023-.035h-1.56c-.01%200-.02.006-.024.015l-.926%202.068c-.085.169-.314.634-.399.938a.534.534%200%200%200-.02.191.46.46%200%200%200%20.23.378.981.981%200%200%200%20.46.119h.59c.041%200-.688%201.482-.834%201.972a.53.53%200%200%200-.023.172.465.465%200%200%200%20.23.398c.15.092.342.12.475.12l1.66-.001c.01%200%20.02-.006.023-.015l.575-1.28a.025.025%200%200%200-.024-.035zm-6.93-4.937H3.1a.032.032%200%200%200-.034.033c0%201.048-.01%202.795-.01%206.829%200%20.288-.269.262-.28.262h-.74c-.04.001-.044.004-.04.047.001.037.465%201.064.555%201.263.01.02.03.033.051.033.157.003.767.009.938-.014.153-.02.3-.06.438-.132.3-.156.49-.419.595-.765.052-.172.075-.353.075-.533.002-2.33%200-4.66-.007-6.991a.032.032%200%200%200-.032-.032zm11.784%206.896c0-.014-.01-.021-.024-.022h-1.465c-.048-.001-.049-.002-.05-.049v-4.66c0-.072-.005-.07.07-.07h.863c.08%200%20.075.004.075-.074V8.393c0-.082.006-.076-.08-.076h-3.5c-.064%200-.075-.006-.075.073v1.445c0%20.083-.006.077.08.077h.854c.075%200%20.07-.004.07.07v4.624c0%20.095.008.084-.085.084-.37%200-1.11-.002-1.304%200-.048.001-.06.03-.06.03l-.697%201.519s-.014.025-.008.036c.006.01.013.008.058.008%201.748.003%203.495.002%205.243.002.03-.001.034-.006.035-.033v-1.539zm4.177-3.43c0%20.013-.007.023-.02.024-.346.006-.692.004-1.037.004-.014-.002-.022-.01-.022-.024-.005-.434-.007-.869-.01-1.303%200-.072-.006-.071.07-.07l.733-.003c.041%200%20.081.002.12.015.093.025.16.107.165.204.006.431.002%201.153.001%201.153zm2.67.244a1.953%201.953%200%200%200-.883-.222h-.18c-.04-.001-.04-.003-.042-.04V10.21c0-.132-.007-.263-.025-.394a1.823%201.823%200%200%200-.153-.53%201.533%201.533%200%200%200-.677-.71%202.167%202.167%200%200%200-1-.258c-.153-.003-.567%200-.72%200-.07%200-.068.004-.068-.065V7.76c0-.031-.01-.041-.046-.039H17.93s-.016%200-.023.007c-.006.006-.008.012-.008.023v.546c-.008.036-.057.015-.082.022h-.95c-.022.002-.028.008-.03.032v1.481c0%20.09-.004.082.082.082h.913c.082%200%20.072.128.072.128V11.19s.003.117-.06.117h-1.482c-.068%200-.06.082-.06.082v1.445s-.01.068.064.068h1.457c.082%200%20.076-.006.076.079v3.225c0%20.088-.007.081.082.081h1.43c.09%200%20.082.007.082-.08v-3.27c0-.029.006-.035.033-.035l2.323-.003c.098%200%20.191.02.28.061a.46.46%200%200%201%20.274.407c.008.395.003.79.003%201.185%200%20.259-.107.367-.33.367h-1.218c-.023.002-.029.008-.028.033.184.437.374.871.57%201.303a.045.045%200%200%200%20.04.026c.17.005.34.002.51.003.15-.002.517.004.666-.01a2.03%202.03%200%200%200%20.408-.075c.59-.18.975-.698.976-1.313v-1.981c0-.128-.01-.254-.034-.38%200%20.078-.029-.641-.724-.998z%22%2F%3E%3C%2Fsvg%3E",
  bilibili: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%3E%3Crect%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22%2300A1D6%22%2F%3E%3Cpath%20transform%3D%22translate(4.2%204.2)%20scale(.65)%22%20fill%3D%22%23fff%22%20d%3D%22M17.813%204.653h.854c1.51.054%202.769.578%203.773%201.574%201.004.995%201.524%202.249%201.56%203.76v7.36c-.036%201.51-.556%202.769-1.56%203.773s-2.262%201.524-3.773%201.56H5.333c-1.51-.036-2.769-.556-3.773-1.56S.036%2018.858%200%2017.347v-7.36c.036-1.511.556-2.765%201.56-3.76%201.004-.996%202.262-1.52%203.773-1.574h.774l-1.174-1.12a1.234%201.234%200%200%201-.373-.906c0-.356.124-.658.373-.907l.027-.027c.267-.249.573-.373.92-.373.347%200%20.653.124.92.373L9.653%204.44c.071.071.134.142.187.213h4.267a.836.836%200%200%201%20.16-.213l2.853-2.747c.267-.249.573-.373.92-.373.347%200%20.662.151.929.4.267.249.391.551.391.907%200%20.355-.124.657-.373.906zM5.333%207.24c-.746.018-1.373.276-1.88.773-.506.498-.769%201.13-.786%201.894v7.52c.017.764.28%201.395.786%201.893.507.498%201.134.756%201.88.773h13.334c.746-.017%201.373-.275%201.88-.773.506-.498.769-1.129.786-1.893v-7.52c-.017-.765-.28-1.396-.786-1.894-.507-.497-1.134-.755-1.88-.773zM8%2011.107c.373%200%20.684.124.933.373.25.249.383.569.4.96v1.173c-.017.391-.15.711-.4.96-.249.25-.56.374-.933.374s-.684-.125-.933-.374c-.25-.249-.383-.569-.4-.96V12.44c0-.373.129-.689.386-.947.258-.257.574-.386.947-.386zm8%200c.373%200%20.684.124.933.373.25.249.383.569.4.96v1.173c-.017.391-.15.711-.4.96-.249.25-.56.374-.933.374s-.684-.125-.933-.374c-.25-.249-.383-.569-.4-.96V12.44c.017-.391.15-.711.4-.96.249-.249.56-.373.933-.373Z%22%2F%3E%3C%2Fsvg%3E",
  tiktok: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%3E%3Crect%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22%23000000%22%2F%3E%3Cpath%20transform%3D%22translate(4.2%204.2)%20scale(.65)%22%20fill%3D%22%23fff%22%20d%3D%22M12.525.02c1.31-.02%202.61-.01%203.91-.02.08%201.53.63%203.09%201.75%204.17%201.12%201.11%202.7%201.62%204.24%201.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01%202.92.01%205.84-.02%208.75-.08%201.4-.54%202.79-1.35%203.94-1.31%201.92-3.58%203.17-5.91%203.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9%201.12-3.72%202.58-4.96%201.66-1.44%203.98-2.13%206.15-1.72.02%201.48-.04%202.96-.04%204.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11%201.04-1.36%201.75-.21.51-.15%201.07-.14%201.61.24%201.64%201.82%203.02%203.5%202.87%201.12-.01%202.19-.66%202.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z%22%2F%3E%3C%2Fsvg%3E"
};

// packages/dsh-content/dsh/video-stage.js
var React40 = __toESM(require("react"), 1);
var h = React40.createElement, { useEffect: useEffect23, useRef: useRef22, useState: useState21 } = React40, icon = (value, size4 = 18) => h(HugeiconsIcon, { icon: value, size: size4, strokeWidth: 1.5, "aria-hidden": !0 }), clock = (seconds) => {
  let whole = Math.max(0, Math.floor(seconds || 0));
  return Math.floor(whole / 60) + ":" + String(whole % 60).padStart(2, "0");
}, muted = !1, VideoStage = React40.forwardRef(function({ src, poster, title, onRatio, onError, autoPlay = !0 }, forwarded) {
  let video = useRef22(null), track = useRef22(null), idle = useRef22(null), [playing, setPlaying] = useState21(!1), [time, setTime] = useState21(0), [duration, setDuration] = useState21(0), [quiet, setQuiet] = useState21(muted), [still, setStill] = useState21(!1);
  React40.useImperativeHandle(forwarded, () => video.current), useEffect23(() => () => clearTimeout(idle.current), []);
  let wake = () => {
    setStill(!1), clearTimeout(idle.current), idle.current = setTimeout(() => setStill(!0), 2e3);
  }, toggle = () => {
    let node = video.current;
    node && (node.paused ? node.play().catch(() => {
    }) : node.pause());
  }, seek = (event) => {
    let node = video.current, bar = track.current?.getBoundingClientRect();
    !node || !bar?.width || !Number.isFinite(node.duration) || (node.currentTime = Math.min(1, Math.max(0, (event.clientX - bar.left) / bar.width)) * node.duration, setTime(node.currentTime));
  }, progress = duration ? Math.min(1, time / duration) : 0;
  return h(
    "div",
    {
      className: "org-video",
      "data-playing": playing || void 0,
      "data-still": playing && still || void 0,
      onPointerMove: wake,
      onPointerLeave: () => setStill(!0),
      onKeyDown: (event) => {
        event.key === " " && !event.target.closest("input, textarea") && (event.preventDefault(), toggle());
      }
    },
    h("video", {
      ref: video,
      src,
      poster,
      playsInline: !0,
      preload: "metadata",
      autoPlay,
      muted: quiet,
      "aria-label": title,
      onClick: toggle,
      onPlay: () => {
        setPlaying(!0), wake();
      },
      onPause: () => setPlaying(!1),
      onTimeUpdate: (event) => setTime(event.currentTarget.currentTime),
      onLoadedMetadata: (event) => {
        let node = event.currentTarget;
        setDuration(node.duration), node.videoWidth && node.videoHeight && onRatio?.(node.videoWidth / node.videoHeight);
      },
      onError
    }),
    playing ? null : h("button", { type: "button", className: "org-video-big", "aria-label": "\u64AD\u653E", onClick: toggle }, icon(PlayIcon, 22)),
    h(
      "div",
      { className: "org-video-bar" },
      h("button", { type: "button", className: "org-video-button", "aria-label": playing ? "\u6682\u505C" : "\u64AD\u653E", onClick: toggle }, icon(playing ? PauseIcon : PlayIcon)),
      h("span", { className: "org-video-time" }, clock(time) + " / " + clock(duration)),
      h(
        "div",
        {
          ref: track,
          className: "org-video-track",
          role: "slider",
          "aria-label": "\u64AD\u653E\u8FDB\u5EA6",
          "aria-valuemin": 0,
          "aria-valuemax": Math.round(duration),
          "aria-valuenow": Math.round(time),
          "aria-valuetext": clock(time),
          onPointerDown: (event) => {
            event.currentTarget.setPointerCapture?.(event.pointerId), seek(event);
          },
          onPointerMove: (event) => {
            event.currentTarget.hasPointerCapture?.(event.pointerId) && seek(event);
          }
        },
        h("i", { style: { transform: "scaleX(".concat(progress, ")") } })
      ),
      h("button", { type: "button", className: "org-video-button", "aria-label": quiet ? "\u6253\u5F00\u58F0\u97F3" : "\u9759\u97F3", onClick: () => {
        muted = !quiet, setQuiet(!quiet);
      } }, icon(quiet ? VolumeMute02Icon : VolumeHighIcon))
    )
  );
}), VIDEO_CSS = "\n.org-video{position:relative;width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:var(--org-media-bg);color:var(--org-media-text)}\n.org-video video{display:block;width:100%;height:100%;object-fit:contain;cursor:pointer}\n.org-video-big{position:absolute;left:50%;top:50%;width:56px;height:56px;min-height:0;margin:-28px 0 0 -28px;padding:0;border:0;border-radius:50%;display:grid;place-items:center;background:var(--org-media-overlay);color:var(--org-media-text)!important;-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);transition:background-color var(--org-fast)}\n.org-video-big:hover{background:rgb(0 0 0 / 65%)}\n.org-video-bar{position:absolute;left:12px;right:12px;bottom:12px;display:flex;align-items:center;gap:8px;height:36px;padding:0 6px;border-radius:999px;background:var(--org-media-overlay);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);transition:opacity var(--org-base) var(--org-ease-out)}\n.org-video[data-still] .org-video-bar{opacity:0}\n.org-video[data-still]{cursor:none}\n.org-video-button{flex:none;width:28px;height:28px;min-height:0;padding:0;border:0;border-radius:50%;display:grid;place-items:center;background:transparent;color:var(--org-media-text)!important}\n.org-video-button:hover{background:rgb(255 255 255 / 16%)}\n.org-video-time{flex:none;font-size:12px;font-variant-numeric:tabular-nums;opacity:.85}\n.org-video-track{position:relative;flex:1;height:20px;cursor:pointer;touch-action:none}\n.org-video-track::before,.org-video-track i{content:'';position:absolute;left:0;right:0;top:50%;height:3px;margin-top:-1.5px;border-radius:2px}\n.org-video-track::before{background:rgb(255 255 255 / 25%)}\n.org-video-track i{display:block;background:var(--org-media-text);transform-origin:left}\n@media(prefers-reduced-motion:reduce){.org-video-bar{transition:none}}\n";

// packages/dsh-content/dsh/tip.js
var React41 = __toESM(require("react"), 1);
var h2 = React41.createElement, TIP_TIMING = { delayDuration: 150, skipDelayDuration: 500 };
function Hint({ label, keys, side = "top", children }) {
  return label ? h2(
    dist_exports9.Root,
    null,
    h2(dist_exports9.Trigger, { asChild: !0 }, children),
    h2(dist_exports9.Portal, null, h2(
      dist_exports9.Content,
      { className: "org-social-tooltip", side, sideOffset: 6, collisionPadding: 8 },
      label,
      keys ? h2("kbd", null, keys) : null,
      h2(dist_exports9.Arrow, { className: "org-social-tooltip-arrow", width: 10, height: 5 })
    ))
  ) : children;
}

// packages/dsh-content/dsh/parse-client.js
var h3 = React42.createElement, { useEffect: useEffect24, useLayoutEffect: useLayoutEffect5, useRef: useRef23, useState: useState22 } = React42, icon2 = (value, size4 = 16) => h3(HugeiconsIcon, { icon: value, size: size4, strokeWidth: 1.5, "aria-hidden": !0 }), PARSE_PLATFORMS = { douyin: "\u6296\u97F3", xiaohongshu: "\u5C0F\u7EA2\u4E66", bilibili: "\u54D4\u54E9\u54D4\u54E9", tiktok: "TikTok" }, KINDS = { video: "\u89C6\u9891", images: "\u56FE\u6587", live: "\u542B\u5B9E\u51B5" }, APPLE = /mac|iphone|ipad/i.test(window.navigator?.userAgentData?.platform || window.navigator?.platform || ""), REVEAL = APPLE ? "\u5728\u8BBF\u8FBE\u4E2D\u663E\u793A" : "\u5728\u6587\u4EF6\u5939\u4E2D\u663E\u793A", compact = (value) => new Intl.NumberFormat("zh-CN", { notation: "compact", maximumFractionDigits: 1 }).format(value), reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === !0, editable = (target) => target?.closest?.('input, textarea, [contenteditable="true"], [role="menu"], [role="dialog"]'), direction = (event) => event.metaKey || event.ctrlKey || event.altKey || event.shiftKey ? null : { ArrowLeft: -1, ArrowUp: -1, KeyA: -1, KeyW: -1, ArrowRight: 1, ArrowDown: 1, KeyD: 1, KeyS: 1 }[event.key.startsWith("Arrow") ? event.key : event.code] ?? null;
function PlatformMark({ platform: platform2, size: size4 = 16 }) {
  return PLATFORM_MARKS[platform2] ? h3("img", { className: "org-parse-mark", src: PLATFORM_MARKS[platform2], alt: "", width: size4, height: size4, draggable: !1 }) : null;
}
var IconButton = React42.forwardRef(function({ label, keys, side, className = "", children, ...props }, ref) {
  return h3(Hint, { label, keys, side }, h3("button", { ref, type: "button", className: ("org-social-icon " + className).trim(), "aria-label": label, ...props }, children));
}), recordTitle = (record) => record.content?.title || record.content?.text?.split("\n")[0] || (record.state === "failed" ? "\u6CA1\u80FD\u89E3\u6790" : "\u6B63\u5728\u89E3\u6790") + PARSE_PLATFORMS[record.platform] + "\u94FE\u63A5", clock2 = (iso) => {
  let date = new Date(iso);
  return String(date.getHours()).padStart(2, "0") + ":" + String(date.getMinutes()).padStart(2, "0");
};
function dayOf(iso) {
  let date = new Date(iso), today = /* @__PURE__ */ new Date();
  today.setHours(0, 0, 0, 0);
  let day = new Date(date);
  day.setHours(0, 0, 0, 0);
  let diff = Math.round((today - day) / 864e5);
  return diff === 0 ? "\u4ECA\u5929" : diff === 1 ? "\u6628\u5929" : (date.getFullYear() === today.getFullYear() ? "" : date.getFullYear() + "\u5E74") + (date.getMonth() + 1) + "\u6708" + date.getDate() + "\u65E5";
}
function matches(record, needle) {
  return [record.content?.title, record.content?.text, record.content?.author, record.input].some((text) => typeof text == "string" && text.toLowerCase().includes(needle));
}
var kindsOf = (record) => [record.content?.kind === "video" ? "video" : record.content ? "images" : null, record.content?.hasLive ? "live" : null].filter(Boolean);
function filesOf(record, views) {
  let files = [];
  for (let view of views) for (let index2 of [view.index, view.live].filter((value) => value !== void 0)) {
    let media = record.media[index2];
    files.push({ id: record.id, media: index2, variant: media.default, name: media.variants[media.default]?.filename || "" });
  }
  return files;
}
function parseUi(store) {
  return store.ui ??= { search: "", searchOpen: !1, platforms: /* @__PURE__ */ new Set(), kinds: /* @__PURE__ */ new Set(), selecting: !1, chosen: /* @__PURE__ */ new Set(), open: null, pick: null, viewer: null, toast: null, draft: "", fieldError: "" }, store.ui;
}
function reveal(store, id) {
  let ui = parseUi(store);
  store.focus = id, ui.search = "", ui.searchOpen = !1, ui.platforms.clear(), ui.kinds.clear(), store.notify();
}
function toast(store, text, action) {
  let ui = parseUi(store);
  clearTimeout(ui.toastTimer), ui.toast = { text, action, key: Date.now() }, ui.toastTimer = setTimeout(() => {
    ui.toast?.text === text && (ui.toast = null, store.notify());
  }, 5e3), store.notify();
}
async function copy(store, text, what) {
  try {
    await navigator.clipboard.writeText(text), toast(store, "\u5DF2\u590D\u5236" + what);
  } catch {
    toast(store, "\u6CA1\u80FD\u5199\u5165\u526A\u8D34\u677F");
  }
}
async function showDownload(store, path) {
  try {
    await store.reveal(path);
  } catch (error) {
    toast(store, error.message), await store.refresh().catch(() => {
    });
  }
}
async function download(store, files) {
  if (files.length) {
    toast(store, "\u6B63\u5728\u4E0B\u8F7D " + files.length + " \u4E2A\u6587\u4EF6\u2026");
    try {
      let { saved, failed } = await store.download(files);
      toast(store, "\u5DF2\u4E0B\u8F7D " + saved.length + " \u4E2A\u6587\u4EF6" + (failed ? "\uFF0C" + failed + " \u4E2A\u6CA1\u4E0B\u8F7D\u4E0B\u6765" : ""), { label: REVEAL, run: () => {
        showDownload(store, saved[0]);
      } });
    } catch (error) {
      toast(store, error.message);
    }
  }
}
function visibleRecords(store) {
  let ui = parseUi(store), needle = ui.search.trim().toLowerCase();
  return store.visible.filter((record) => (!needle || matches(record, needle)) && (!ui.platforms.size || ui.platforms.has(record.platform)) && (!ui.kinds.size || kindsOf(record).some((kind) => ui.kinds.has(kind))));
}
function FilterMenu({ store }) {
  let ui = parseUi(store), needle = ui.search.trim().toLowerCase(), base = store.visible.filter((record) => !needle || matches(record, needle)), platformCount = (id) => base.filter((record) => record.platform === id && (!ui.kinds.size || kindsOf(record).some((kind) => ui.kinds.has(kind)))).length, kindCount = (id) => base.filter((record) => kindsOf(record).includes(id) && (!ui.platforms.size || ui.platforms.has(record.platform))).length, active = ui.platforms.size + ui.kinds.size, toggle = (set, id) => {
    set.has(id) ? set.delete(id) : set.add(id), store.notify();
  }, item = (set, id, label, count3, mark) => count3 || set.has(id) ? h3(
    dist_exports5.CheckboxItem,
    { key: id, className: "org-social-menu-item", checked: set.has(id), onSelect: (event) => event.preventDefault(), onCheckedChange: () => toggle(set, id) },
    mark,
    h3("span", { className: "org-social-menu-label" }, label),
    h3("span", { className: "org-social-menu-note" }, count3),
    h3("span", { className: "org-parse-check" }, h3(dist_exports5.ItemIndicator, null, icon2(Tick02Icon, 14)))
  ) : null;
  return h3(
    dist_exports5.Root,
    { modal: !1 },
    h3(dist_exports5.Trigger, { asChild: !0 }, h3(IconButton, { label: active ? "\u7B5B\u9009\uFF0C\u5DF2\u9009 " + active + " \u9879" : "\u7B5B\u9009" }, icon2(FilterHorizontalIcon, 18), active ? h3("span", { className: "org-parse-badge", "aria-hidden": !0 }, active) : null)),
    h3(dist_exports5.Portal, null, h3(
      dist_exports5.Content,
      { className: "org-social-menu org-parse-menu", align: "end", sideOffset: 6, collisionPadding: 12, onCloseAutoFocus: (event) => event.preventDefault() },
      h3(dist_exports5.Label, { className: "org-parse-menu-head" }, "\u5E73\u53F0"),
      Object.entries(PARSE_PLATFORMS).map(([id, label]) => item(ui.platforms, id, label, platformCount(id), h3(PlatformMark, { platform: id }))),
      h3(dist_exports5.Separator, { className: "org-social-menu-separator" }),
      h3(dist_exports5.Label, { className: "org-parse-menu-head" }, "\u7C7B\u578B"),
      Object.entries(KINDS).map(([id, label]) => item(ui.kinds, id, label, kindCount(id), icon2(id === "video" ? Video01Icon : Image01Icon, 16))),
      active ? h3(dist_exports5.Separator, { className: "org-social-menu-separator" }) : null,
      active ? h3(dist_exports5.Item, { className: "org-social-menu-item", onSelect: () => {
        ui.platforms.clear(), ui.kinds.clear(), store.notify();
      } }, "\u6E05\u9664\u7B5B\u9009") : null
    ))
  );
}
function ParseTools({ store, SearchBox: SearchBox3, searchRef }) {
  let ui = parseUi(store);
  return store.visible.length ? h3(
    React42.Fragment,
    null,
    h3(SearchBox3, {
      ref: searchRef,
      label: "\u641C\u7D22\u89E3\u6790\u8BB0\u5F55",
      placeholder: "\u641C\u7D22\u6807\u9898\u3001\u4F5C\u8005\u3001\u6B63\u6587\u6216\u94FE\u63A5",
      value: ui.search,
      open: ui.searchOpen,
      onChange: (value) => {
        ui.search = value, store.notify();
      },
      onOpenChange: (next) => {
        ui.searchOpen = next, next || (ui.search = ""), store.notify();
      }
    }),
    h3(FilterMenu, { store }),
    h3(IconButton, { label: ui.selecting ? "\u9000\u51FA\u591A\u9009" : "\u591A\u9009", "aria-pressed": ui.selecting, onClick: () => {
      ui.selecting = !ui.selecting, ui.chosen.clear(), ui.pick = null, store.notify();
    } }, icon2(CheckListIcon, 18))
  ) : null;
}
function PasteBox({ store, big, inputRef }) {
  let ui = parseUi(store), [busy, setBusy] = useState22(!1), links = detectLinks(ui.draft);
  useLayoutEffect5(() => {
    let node = inputRef.current;
    node && (node.style.height = "0px", node.style.height = Math.min(120, node.scrollHeight) + "px");
  }, [ui.draft]);
  async function submit() {
    if (!(busy || !ui.draft.trim())) {
      setBusy(!0);
      try {
        let { created, existing } = await store.submit(ui.draft);
        ui.draft = "", ui.fieldError = "";
        let first = created[0]?.id || existing[0]?.id;
        first && reveal(store, first), existing.length && !created.length && (ui.open = first, toast(store, existing.length > 1 ? "\u8FD9\u4E9B\u94FE\u63A5\u89E3\u6790\u8FC7\u4E86" : "\u8FD9\u6761\u94FE\u63A5\u89E3\u6790\u8FC7\u4E86"));
      } catch (error) {
        ui.fieldError = error.message;
      } finally {
        setBusy(!1), store.notify();
      }
    }
  }
  let counts = links.reduce((all, link) => ({ ...all, [link.platform]: (all[link.platform] || 0) + 1 }), {});
  return h3(
    "div",
    { className: "org-parse-paste", "data-big": big || void 0, "data-invalid": ui.fieldError ? !0 : void 0 },
    h3("textarea", {
      ref: inputRef,
      rows: 1,
      value: ui.draft,
      "aria-label": "\u5206\u4EAB\u94FE\u63A5",
      "aria-invalid": ui.fieldError ? !0 : void 0,
      placeholder: big ? "\u7C98\u8D34\u6296\u97F3\u3001\u5C0F\u7EA2\u4E66\u3001\u54D4\u54E9\u54D4\u54E9\u6216 TikTok \u7684\u5206\u4EAB\u94FE\u63A5" : "\u7C98\u8D34\u5206\u4EAB\u94FE\u63A5\uFF0C\u53EF\u4EE5\u4E00\u6B21\u7C98\u8D34\u591A\u6761",
      onChange: (event) => {
        ui.draft = event.target.value, ui.fieldError = "", store.notify();
      },
      onKeyDown: (event) => {
        event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && (event.preventDefault(), submit());
      }
    }),
    links.length ? h3("div", { className: "org-parse-chips", "aria-label": "\u8BC6\u522B\u5230\u7684\u94FE\u63A5" }, Object.entries(counts).map(([platform2, count3]) => h3("span", { key: platform2, className: "org-parse-chip" }, h3(PlatformMark, { platform: platform2 }), PARSE_PLATFORMS[platform2], count3 > 1 ? " \xD7" + count3 : ""))) : null,
    h3(
      "button",
      { type: "button", className: "org-social-button org-social-primary org-parse-go", "aria-disabled": busy || !ui.draft.trim() || void 0, onClick: () => {
        submit();
      } },
      busy ? "\u63D0\u4EA4\u4E2D\u2026" : links.length > 1 ? "\u89E3\u6790 " + links.length + " \u4E2A" : "\u89E3\u6790",
      h3("kbd", { "aria-hidden": !0 }, "\u21B5")
    ),
    ui.fieldError ? h3("div", { className: "org-parse-field-error", role: "alert" }, ui.fieldError) : null
  );
}
function Orbit() {
  let ref = useRef23(null), [box, setBox] = useState22(null);
  useLayoutEffect5(() => {
    let node = ref.current?.parentElement;
    if (!node) return;
    let measure = () => setBox({ width: node.offsetWidth, height: node.offsetHeight });
    measure();
    let observer = new ResizeObserver(measure);
    return observer.observe(node), () => observer.disconnect();
  }, []);
  let radius = 12, inset = 0.75, width = box ? box.width - 2 * inset : 0, height = box ? box.height - 2 * inset : 0, perimeter = 2 * (width + height - 4 * radius) + 2 * Math.PI * radius;
  return h3(
    "svg",
    { ref, className: "org-parse-orbit", "aria-hidden": !0, style: { "--perimeter": perimeter } },
    box ? [[0.18, 120, 24], [0.45, 72, 0], [1, 36, -18]].map(([alpha, dash, lead], layer) => h3("rect", {
      key: layer,
      x: inset,
      y: inset,
      width,
      height,
      rx: radius,
      pathLength: perimeter,
      style: { opacity: alpha, strokeDasharray: "".concat(dash, " ").concat(perimeter - dash), "--lead": lead }
    })) : null
  );
}
function Stages({ state }) {
  let stages = ["\u8BC6\u522B\u94FE\u63A5", "\u8BFB\u53D6\u4F5C\u54C1", "\u4FDD\u5B58\u5A92\u4F53"], current = state === "parsing" ? 1 : 2;
  return h3(
    "div",
    { className: "org-parse-stages", role: "progressbar", "aria-label": stages[current], "aria-valuemin": 0, "aria-valuemax": 3, "aria-valuenow": current },
    stages.map((label, index2) => h3("div", { key: label, "data-step": index2 < current ? "done" : index2 === current ? "current" : void 0 }, h3("i"), h3("span", null, label)))
  );
}
function Thumb({ record, media, className = "", children, onError }) {
  let [shown, setShown] = useState22(!1), [failed, setFailed] = useState22(!1), src = media >= 0 && record.media[media]?.type === "image" ? mediaUrl(record, media) : "";
  return useEffect24(() => {
    setShown(!1), setFailed(!1);
  }, [src]), h3(
    "span",
    { className: "org-parse-thumb " + className, "data-loading": src && !shown && !failed ? !0 : void 0 },
    src && !failed ? h3("img", { src, alt: "", draggable: !1, decoding: "async", "data-shown": shown || void 0, onLoad: () => setShown(!0), onError: () => {
      setFailed(!0), onError?.();
    } }) : null,
    children
  );
}
function RowMenu({ store, record }) {
  let ui = parseUi(store);
  return h3(
    dist_exports5.Root,
    { modal: !1 },
    h3(dist_exports5.Trigger, { asChild: !0 }, h3(IconButton, { label: "\u66F4\u591A", className: "org-parse-more", onClick: (event) => event.stopPropagation() }, icon2(MoreHorizontalIcon, 18))),
    h3(dist_exports5.Portal, null, h3(
      dist_exports5.Content,
      { className: "org-social-menu org-parse-menu", align: "end", sideOffset: 6, collisionPadding: 12, onCloseAutoFocus: (event) => event.preventDefault() },
      h3(dist_exports5.Item, { className: "org-social-menu-item", onSelect: () => {
        copy(store, record.content?.url || record.input, "\u94FE\u63A5");
      } }, icon2(LinkSquare01Icon), "\u590D\u5236\u94FE\u63A5"),
      record.content?.text ? h3(dist_exports5.Item, { className: "org-social-menu-item", onSelect: () => {
        copy(store, record.content.text, "\u539F\u6587");
      } }, icon2(Copy01Icon), "\u590D\u5236\u539F\u6587") : null,
      record.downloads?.length ? h3(dist_exports5.Item, { className: "org-social-menu-item", onSelect: () => {
        showDownload(store, record.downloads.at(-1));
      } }, icon2(FolderOpenIcon), REVEAL) : null,
      h3(dist_exports5.Item, { className: "org-social-menu-item", disabled: ["parsing", "saving"].includes(record.state), onSelect: () => {
        store.act("reread", record.id).catch((error) => toast(store, error.message));
      } }, icon2(RefreshIcon), "\u91CD\u65B0\u89E3\u6790"),
      h3(dist_exports5.Separator, { className: "org-social-menu-separator" }),
      h3(dist_exports5.Item, { className: "org-social-menu-item org-social-menu-danger", onSelect: () => {
        ui.open === record.id && (ui.open = null), removeWithUndo(store, [record.id]);
      } }, icon2(Delete02Icon), "\u5220\u9664\u8BB0\u5F55")
    ))
  );
}
function removeWithUndo(store, ids) {
  store.remove(ids), toast(store, "\u5DF2\u5220\u9664 " + ids.length + " \u6761\u8BB0\u5F55", { label: "\u64A4\u9500", run: () => store.restore() });
}
function Problem({ store, record }) {
  let ui = parseUi(store), problem = record.problem;
  if (!problem || ["parsing", "saving"].includes(record.state)) return null;
  let partial = record.state === "partial", login = problem.code === "tiktok-login", act = (command) => (event) => {
    event.stopPropagation(), store.act(command, record.id).catch((error) => toast(store, error.message));
  };
  return h3(
    "div",
    { className: "org-parse-problem", "data-tone": partial ? "warning" : "error", role: "alert", onClick: (event) => event.stopPropagation() },
    h3("p", null, problem.message),
    login ? h3("button", { type: "button", className: "org-social-quiet", onClick: (event) => {
      event.stopPropagation(), store.loginTikTok().catch((error) => toast(store, error.message));
    }, "aria-disabled": store.tiktok?.running || void 0 }, store.tiktok?.running ? "\u7B49\u5F85\u767B\u5F55\u2026" : "\u767B\u5F55 TikTok") : h3("button", { type: "button", className: "org-social-quiet", onClick: act("reread") }, partial ? "\u91CD\u65B0\u4FDD\u5B58" : "\u91CD\u8BD5"),
    partial ? null : h3("button", { type: "button", className: "org-social-quiet", onClick: (event) => {
      event.stopPropagation(), ui.open === record.id && (ui.open = null), removeWithUndo(store, [record.id]);
    } }, "\u79FB\u9664")
  );
}
function Row({ store, record, onOpenView }) {
  let ui = parseUi(store), working = ["parsing", "saving"].includes(record.state), counts = countsOf(record), { cover } = mediaOf(record), open = ui.open === record.id, chosen = ui.chosen.has(record.id), click = () => {
    if (ui.selecting) {
      chosen ? ui.chosen.delete(record.id) : ui.chosen.add(record.id), store.notify();
      return;
    }
    record.content && (ui.open = open ? null : record.id, ui.pick = null, store.notify());
  };
  return h3(
    React42.Fragment,
    null,
    h3(
      "div",
      {
        className: "org-parse-row",
        "data-row": record.id,
        "data-state": record.state,
        "aria-expanded": record.content && !ui.selecting ? open : void 0,
        "aria-checked": ui.selecting ? chosen : void 0,
        role: ui.selecting ? "checkbox" : record.content ? "button" : void 0,
        tabIndex: -1,
        onClick: click
      },
      ui.selecting ? h3("span", { className: "org-parse-rowcheck", "aria-hidden": !0 }, icon2(Tick02Icon, 12)) : null,
      h3(Thumb, { record, media: cover }, record.content ? h3("span", { className: "org-parse-kind", "aria-hidden": !0 }, icon2(record.content.kind === "video" ? Video01Icon : Image01Icon, 11)) : null),
      h3(
        "div",
        { className: "org-parse-text" },
        h3("div", { className: "org-parse-title" }, recordTitle(record)),
        h3(
          "div",
          { className: "org-parse-meta" },
          h3(PlatformMark, { platform: record.platform, size: 14 }),
          h3("span", null, PARSE_PLATFORMS[record.platform]),
          record.content?.author ? h3("span", { className: "org-parse-author" }, record.content.author) : null
        ),
        working ? h3(Stages, { state: record.state }) : null
      ),
      h3(
        "div",
        { className: "org-parse-end" },
        working ? h3("button", { type: "button", className: "org-social-quiet", onClick: (event) => {
          event.stopPropagation(), store.act("stop", record.id).catch((error) => toast(store, error.message));
        } }, icon2(StopIcon, 14), "\u505C\u6B62") : h3(
          React42.Fragment,
          null,
          record.state === "partial" ? h3("span", { className: "org-parse-flag", "data-tone": "warning" }, icon2(Alert02Icon, 14), "\u90E8\u5206\u672A\u4FDD\u5B58") : null,
          record.state === "failed" ? h3("span", { className: "org-parse-flag", "data-tone": "error" }, icon2(Alert02Icon, 14), "\u5931\u8D25") : null,
          counts.videos ? h3("span", { className: "org-parse-count" }, icon2(Video01Icon, 13), counts.videos) : null,
          counts.images ? h3("span", { className: "org-parse-count" }, icon2(Image01Icon, 13), counts.images) : null,
          counts.live ? h3("span", { className: "org-parse-count" }, "\u5B9E\u51B5 " + counts.live) : null
        ),
        h3("time", { dateTime: record.createdAt }, clock2(record.createdAt)),
        ui.selecting ? null : h3(RowMenu, { store, record })
      ),
      working ? h3(Orbit) : null,
      ui.selecting ? null : h3(Problem, { store, record })
    ),
    open && !ui.selecting ? h3(Detail, { store, record, onOpenView }) : null
  );
}
function cellRatio(record, views) {
  let first = views[0] && record.media[views[0].index], ratio = first?.width && first?.height ? first.width / first.height : 3 / 4;
  return String(Math.min(16 / 9, Math.max(3 / 4, ratio)));
}
function Detail({ store, record, onOpenView }) {
  let ui = parseUi(store), content = record.content, { views, poster } = mediaOf(record), [full, setFull] = useState22(!1), [long, setLong] = useState22(!1), body = useRef23(null), picking = ui.pick?.id === record.id, working = ["parsing", "saving"].includes(record.state);
  useLayoutEffect5(() => {
    let node = body.current;
    node && setLong(node.scrollHeight > node.clientHeight + 1);
  }, [content.text]);
  let facts = [
    ["\u53D1\u5E03", content.publishedAt ? new Date(content.publishedAt * 1e3).toLocaleDateString("zh-CN") : null],
    ["\u64AD\u653E", content.views ?? null],
    ["\u70B9\u8D5E", content.likes ?? null],
    ["\u6536\u85CF", content.collects ?? null],
    ["\u8BC4\u8BBA", content.comments ?? null]
  ].filter(([, value]) => value !== null).map(([label, value]) => [label, typeof value == "number" ? compact(value) : value]), link = "";
  try {
    let url = new URL(content.url);
    url.protocol === "https:" && (link = url.href);
  } catch {
  }
  let startDownload = () => {
    if (views.length === 1) return void download(store, filesOf(record, views));
    ui.pick = { id: record.id, chosen: new Set(views.map((_, index2) => index2)) }, store.notify();
  }, lastDownload = record.downloads?.at(-1);
  return h3(
    "section",
    { className: "org-parse-detail", "aria-label": recordTitle(record) },
    content.text ? h3(
      "div",
      { className: "org-parse-prose" },
      h3("p", { ref: body, className: "org-parse-body", "data-clamp": full ? void 0 : !0 }, content.text),
      h3(IconButton, { label: "\u590D\u5236\u539F\u6587", className: "org-parse-square", onClick: () => {
        copy(store, content.text, "\u539F\u6587");
      } }, icon2(Copy01Icon, 15)),
      long || full ? h3("button", { type: "button", className: "org-social-quiet org-parse-expand", onClick: () => setFull(!full) }, full ? "\u6536\u8D77" : "\u663E\u793A\u5168\u90E8") : null
    ) : null,
    content.topics?.length ? h3("div", { className: "org-parse-tags" }, content.topics.map((topic) => h3("span", { key: topic, className: "org-parse-tag" }, "#" + topic))) : null,
    facts.length ? h3("dl", { className: "org-parse-facts" }, facts.map(([label, value]) => h3("div", { key: label }, h3("dt", null, label), h3("dd", null, value)))) : null,
    h3(
      "div",
      { className: "org-parse-grid", "data-picking": picking || void 0, style: { "--org-cell-ratio": cellRatio(record, views) } },
      views.map((view, at2) => {
        let media = record.media[view.index], checked = picking && ui.pick.chosen.has(at2), image = view.type === "image" ? view.index : poster ?? -1;
        return h3(
          "button",
          {
            key: view.index,
            type: "button",
            className: "org-parse-cell",
            "aria-label": (view.type === "video" ? "\u89C6\u9891" : "\u56FE\u7247") + " " + (at2 + 1),
            "aria-checked": picking ? checked : void 0,
            role: picking ? "checkbox" : void 0,
            onClick: (event) => {
              if (picking) {
                checked ? ui.pick.chosen.delete(at2) : ui.pick.chosen.add(at2), store.notify();
                return;
              }
              onOpenView(record, at2, event.currentTarget);
            }
          },
          h3(
            Thumb,
            { record, media: image },
            h3(
              "span",
              { className: "org-parse-corner" },
              view.type === "video" ? h3("span", { className: "org-parse-pill" }, icon2(Video01Icon, 11), media.durationMs ? clock(media.durationMs / 1e3) : "\u89C6\u9891") : null,
              view.live !== void 0 ? h3("span", { className: "org-parse-pill" }, "\u5B9E\u51B5") : null
            ),
            media.saved || working ? null : h3("span", { className: "org-parse-unsaved", "aria-label": "\u8FD9\u4E2A\u6587\u4EF6\u6CA1\u4FDD\u5B58\u4E0B\u6765" }, "!"),
            picking ? h3("span", { className: "org-parse-cellcheck", "aria-hidden": !0 }, icon2(Tick02Icon, 12)) : null
          )
        );
      })
    ),
    h3(
      "div",
      { className: "org-parse-actions" },
      h3("button", { type: "button", className: "org-social-button", onClick: startDownload, "aria-disabled": picking || void 0 }, icon2(Download04Icon), "\u4E0B\u8F7D"),
      lastDownload ? h3("button", { type: "button", className: "org-social-button", onClick: () => {
        showDownload(store, lastDownload);
      } }, icon2(FolderOpenIcon), REVEAL) : null,
      link ? h3(Hint, { label: "\u5728" + PARSE_PLATFORMS[record.platform] + "\u6253\u5F00" }, h3("a", { className: "org-social-icon", href: link, target: "_blank", rel: "noopener noreferrer", "aria-label": "\u5728" + PARSE_PLATFORMS[record.platform] + "\u6253\u5F00" }, icon2(LinkSquare01Icon, 18))) : null
    )
  );
}
function ModeBar({ store }) {
  let ui = parseUi(store);
  if (ui.pick) {
    let record = store.record(ui.pick.id);
    if (!record) return null;
    let { views } = mediaOf(record), count3 = ui.pick.chosen.size, go = () => {
      let chosen2 = views.filter((_, at2) => ui.pick.chosen.has(at2));
      ui.pick = null, store.notify(), download(store, filesOf(record, chosen2));
    };
    return h3(
      "div",
      { className: "org-parse-modebar", role: "toolbar", "aria-label": "\u9009\u62E9\u8981\u4E0B\u8F7D\u7684\u6587\u4EF6" },
      h3("b", null, "\u9009\u62E9\u8981\u4E0B\u8F7D\u7684\u6587\u4EF6"),
      h3("span", null, "\u5DF2\u9009 " + count3),
      h3("button", { type: "button", onClick: () => {
        ui.pick.chosen = new Set(views.map((_, at2) => at2)), store.notify();
      } }, "\u5168\u9009"),
      h3("button", { type: "button", onClick: () => {
        ui.pick = null, store.notify();
      } }, "\u53D6\u6D88", h3("kbd", null, "Esc")),
      h3("button", { type: "button", className: "org-parse-modego", "aria-disabled": !count3 || void 0, onClick: () => {
        count3 && go();
      } }, "\u4E0B\u8F7D " + count3 + " \u4E2A", h3("kbd", null, "\u21B5"))
    );
  }
  if (!ui.selecting) return null;
  let shown = visibleRecords(store), chosen = [...ui.chosen].filter((id) => store.record(id)), done = chosen.map((id) => store.record(id)).filter((record) => record.content && !["parsing", "saving"].includes(record.state));
  return h3(
    "div",
    { className: "org-parse-modebar", role: "toolbar", "aria-label": "\u9009\u62E9\u8BB0\u5F55" },
    h3("b", null, "\u9009\u62E9\u8BB0\u5F55"),
    h3("span", null, "\u5DF2\u9009 " + chosen.length),
    h3("button", { type: "button", onClick: () => {
      ui.chosen = new Set(shown.map((record) => record.id)), store.notify();
    } }, "\u5168\u9009"),
    h3("button", { type: "button", onClick: () => {
      ui.selecting = !1, ui.chosen.clear(), store.notify();
    } }, "\u53D6\u6D88", h3("kbd", null, "Esc")),
    h3("button", { type: "button", className: "org-parse-modedanger", "aria-disabled": !chosen.length || void 0, onClick: () => {
      chosen.length && (ui.selecting = !1, ui.chosen.clear(), removeWithUndo(store, chosen));
    } }, "\u5220\u9664"),
    h3("button", { type: "button", className: "org-parse-modego", "aria-disabled": !done.length || void 0, onClick: () => {
      done.length && (ui.selecting = !1, ui.chosen.clear(), store.notify(), download(store, done.flatMap((record) => filesOf(record, mediaOf(record).views))));
    } }, "\u4E0B\u8F7D " + done.length + " \u6761")
  );
}
function useRowSlider(list) {
  useEffect24(() => {
    let node = list.current;
    if (!node) return;
    let slider = node.querySelector(".org-parse-hl"), move = (event) => {
      let row = event.target.closest?.(".org-parse-row");
      if (!row || !node.contains(row)) {
        slider.style.opacity = "0";
        return;
      }
      let first = slider.style.opacity !== "1";
      first && (slider.style.transition = "opacity 120ms"), slider.style.transform = "translateY(".concat(row.offsetTop, "px)"), slider.style.height = row.offsetHeight + "px", slider.style.opacity = "1", first && requestAnimationFrame(() => {
        slider.style.transition = "";
      });
    }, leave = () => {
      slider.style.opacity = "0";
    };
    return node.addEventListener("pointerover", move), node.addEventListener("pointerleave", leave), () => {
      node.removeEventListener("pointerover", move), node.removeEventListener("pointerleave", leave);
    };
  });
}
function ParseReader({ store, viewer, onClose }) {
  let record = store.record(viewer.id), { views, poster } = record ? mediaOf(record) : { views: [] }, [at2, setAt] = useState22(viewer.at), [variants, setVariants] = useState22({}), [ratio, setRatio] = useState22(null), [live, setLive] = useState22(!1), panel = useRef23(null);
  if (useEffect24(() => {
    (!record || !views.length) && onClose();
  }, [record, views.length]), useEffect24(() => setLive(!1), [at2]), useLayoutEffect5(() => {
    let node = panel.current, from = viewer.trigger?.getBoundingClientRect?.();
    if (!node || !from?.width || reducedMotion()) return;
    let to = node.getBoundingClientRect();
    node.style.transition = "none", node.style.translate = "".concat(from.left + from.width / 2 - (to.left + to.width / 2), "px ").concat(from.top + from.height / 2 - (to.top + to.height / 2), "px"), node.style.scale = String(Math.max(from.width / to.width, 0.1)), node.style.opacity = "0.4", node.getBoundingClientRect(), requestAnimationFrame(() => {
      node.style.transition = "", node.style.translate = "", node.style.scale = "", node.style.opacity = "";
    });
  }, []), !record || !views.length) return null;
  let index2 = Math.min(at2, views.length - 1), view = views[index2], media = record.media[view.index], content = record.content, variant = variants[view.index] ?? media.default, step = (delta) => {
    let next = index2 + delta;
    next >= 0 && next < views.length && setAt(next);
  }, measure = (value) => setRatio((current) => current ?? value), facts = [
    ["\u5E73\u53F0", PARSE_PLATFORMS[record.platform]],
    ["\u53D1\u5E03", content.publishedAt ? new Date(content.publishedAt * 1e3).toLocaleDateString("zh-CN") : null],
    ["\u5C3A\u5BF8", media.variants[variant]?.width ? media.variants[variant].width + " \xD7 " + media.variants[variant].height : media.width ? media.width + " \xD7 " + media.height : null]
  ].filter(([, value]) => value), stage = view.type === "video" ? h3(VideoStage, { key: view.index + ":" + variant, src: mediaUrl(record, view.index, variant), poster: poster !== void 0 ? mediaUrl(record, poster) : void 0, title: recordTitle(record), onRatio: measure }) : live && view.live !== void 0 ? h3(VideoStage, { key: "live" + view.index, src: mediaUrl(record, view.live), title: "\u5B9E\u51B5", onRatio: measure }) : h3("img", { key: view.index + ":" + variant, className: "org-parse-stage-image", src: mediaUrl(record, view.index, variant), alt: recordTitle(record) + "\uFF0C\u7B2C " + (index2 + 1) + " \u4E2A", draggable: !1, onLoad: (event) => measure(event.currentTarget.naturalWidth / event.currentTarget.naturalHeight) });
  return h3(
    dist_exports.Portal,
    null,
    h3(dist_exports.Overlay, { className: "org-social-overlay" }),
    h3(
      dist_exports.Content,
      {
        ref: panel,
        className: "org-social-dialog org-social-reader",
        style: { "--reader-media-ratio": ratio || 0.8 },
        "aria-describedby": void 0,
        onOpenAutoFocus: (event) => {
          event.preventDefault(), panel.current?.focus({ preventScroll: !0 });
        },
        onCloseAutoFocus: (event) => {
          event.preventDefault(), viewer.trigger?.focus?.({ preventScroll: !0, focusVisible: !1 });
        },
        onKeyDown: (event) => {
          if (event.defaultPrevented || event.target.closest?.('input, textarea, [role="menu"]')) return;
          let delta = direction(event);
          delta !== null && (event.preventDefault(), step(delta));
        }
      },
      h3(dist_exports.Title, { className: "org-social-sr-only" }, recordTitle(record)),
      h3(
        "div",
        { className: "org-social-detail" },
        h3(
          "div",
          { className: "org-social-detail-stage org-parse-stage" },
          stage,
          views.length > 1 ? h3(
            React42.Fragment,
            null,
            h3("button", { type: "button", className: "org-social-gallery-arrow", "data-side": "previous", disabled: index2 === 0, onClick: () => step(-1), "aria-label": "\u4E0A\u4E00\u4E2A \u2190 / A" }, icon2(ArrowLeft01Icon)),
            h3("button", { type: "button", className: "org-social-gallery-arrow", "data-side": "next", disabled: index2 === views.length - 1, onClick: () => step(1), "aria-label": "\u4E0B\u4E00\u4E2A \u2192 / D" }, icon2(ArrowRight01Icon)),
            h3("span", { className: "org-parse-position" }, index2 + 1 + " / " + views.length)
          ) : null,
          view.live !== void 0 ? h3("button", { type: "button", className: "org-parse-live", "aria-pressed": live, onClick: () => setLive(!live) }, live ? "\u770B\u7167\u7247" : "\u64AD\u653E\u5B9E\u51B5") : null
        ),
        h3(
          "aside",
          { className: "org-social-detail-side" },
          h3(
            "header",
            { className: "org-social-detail-head" },
            h3(PlatformMark, { platform: record.platform, size: 28 }),
            h3("span", { className: "org-social-detail-author" }, content.author || PARSE_PLATFORMS[record.platform]),
            h3(IconButton, { label: "\u5173\u95ED", side: "bottom", onClick: onClose }, icon2(Cancel01Icon, 18))
          ),
          h3(
            "div",
            { className: "org-social-detail-scroll" },
            content.title && content.title !== content.text ? h3("h2", { className: "org-social-detail-title" }, content.title) : null,
            h3(
              "dl",
              { className: "org-social-meta" },
              facts.map(([label, value]) => h3("div", { key: label, className: "org-social-meta-row" }, h3("dt", null, label), h3("span", { className: "org-social-meta-leader", "aria-hidden": !0 }), h3("dd", null, value))),
              media.variants.length > 1 ? h3(
                "div",
                { className: "org-social-meta-row" },
                h3("dt", null, "\u7248\u672C"),
                h3("span", { className: "org-social-meta-leader", "aria-hidden": !0 }),
                h3("dd", null, h3(VariantMenu, { media, value: variant, onChange: (value) => setVariants({ ...variants, [view.index]: value }) }))
              ) : null
            ),
            content.text ? h3("p", { className: "org-social-description" }, content.text) : null
          ),
          h3(
            "footer",
            { className: "org-parse-readerfoot" },
            h3("button", { type: "button", className: "org-social-button", onClick: () => {
              download(store, [{ id: record.id, media: view.index, variant, name: media.variants[variant]?.filename || "" }, ...view.live !== void 0 ? filesOf(record, [{ index: view.live }]) : []]);
            } }, icon2(Download04Icon), "\u4E0B\u8F7D\u8FD9\u4E2A")
          )
        )
      )
    )
  );
}
function variantName(variant, index2) {
  return [variant.quality || (variant.width ? variant.width + "p" : "\u7248\u672C " + (index2 + 1)), variant.watermarked ? "\u5E26\u6C34\u5370" : variant.watermarked === !1 ? "\u65E0\u6C34\u5370" : ""].filter(Boolean).join(" \xB7 ");
}
function VariantMenu({ media, value, onChange }) {
  return h3(
    dist_exports5.Root,
    { modal: !1 },
    h3(dist_exports5.Trigger, { className: "org-parse-variant" }, variantName(media.variants[value], value), icon2(ArrowDown01Icon, 14)),
    h3(dist_exports5.Portal, null, h3(
      dist_exports5.Content,
      { className: "org-social-menu org-parse-menu", align: "end", sideOffset: 6, collisionPadding: 12, onCloseAutoFocus: (event) => event.preventDefault() },
      h3(
        dist_exports5.RadioGroup,
        { value: String(value), onValueChange: (next) => onChange(Number(next)) },
        media.variants.map((variant, index2) => h3(
          dist_exports5.RadioItem,
          { key: index2, value: String(index2), className: "org-social-menu-item" },
          h3("span", { className: "org-social-menu-label" }, variantName(variant, index2)),
          variant.size ? h3("span", { className: "org-social-menu-note" }, (variant.size / 1048576).toFixed(1) + " MB") : null,
          h3("span", { className: "org-parse-check" }, h3(dist_exports5.ItemIndicator, null, icon2(Tick02Icon, 14)))
        ))
      )
    ))
  );
}
function ParseToast({ store }) {
  let ui = parseUi(store);
  return ui.toast ? h3(
    "div",
    { key: ui.toast.key, className: "org-parse-toast", role: "status" },
    h3("span", null, ui.toast.text),
    ui.toast.action ? h3("button", { type: "button", className: "org-social-quiet", onClick: () => {
      let action = ui.toast.action;
      ui.toast = null, store.notify(), action.run();
    } }, ui.toast.action.label) : null
  ) : null;
}
function ParseView({ store, active }) {
  let ui = parseUi(store), list = useRef23(null), input = useRef23(null), records = visibleRecords(store);
  useRowSlider(list), useEffect24(() => {
    if (!active) return;
    let onPaste = (event) => {
      if (editable(event.target)) return;
      let text = event.clipboardData?.getData("text") || "";
      text.trim() && (event.preventDefault(), ui.draft = ui.draft.trim() ? ui.draft.trimEnd() + "\n" + text : text, ui.fieldError = "", store.notify(), requestAnimationFrame(() => input.current?.focus()));
    }, onKey = (event) => {
      event.defaultPrevented || event.target.closest?.('[role="dialog"], [role="menu"]') || (event.key === "Escape" && (ui.pick || ui.selecting) && (event.preventDefault(), ui.pick = null, ui.selecting = !1, ui.chosen.clear(), store.notify()), event.key === "Enter" && ui.pick && !editable(event.target) && (event.preventDefault(), document.querySelector(".org-parse-modego")?.click()));
    };
    return window.addEventListener("paste", onPaste), window.addEventListener("keydown", onKey, !0), () => {
      window.removeEventListener("paste", onPaste), window.removeEventListener("keydown", onKey, !0);
    };
  }, [active]), useLayoutEffect5(() => {
    if (!active || !store.focus) return;
    let row = list.current?.querySelector('[data-row="'.concat(store.focus, '"]'));
    if (!row) return;
    let record = store.record(store.focus);
    store.focus = null, record?.content && !["parsing", "saving"].includes(record.state) && (ui.open = record.id), row.scrollIntoView({ block: "center", behavior: reducedMotion() ? "auto" : "smooth" }), store.notify();
  });
  let openView = (record, at2, trigger) => {
    ui.viewer = { id: record.id, at: at2, trigger }, store.notify();
  }, body;
  if (!store.loaded) body = store.error ? h3("div", { className: "org-social-whole" }, h3("div", { className: "org-social-whole-inner" }, h3("h2", null, "\u5185\u5BB9\u89E3\u6790\u6CA1\u80FD\u542F\u52A8"), h3("p", null, store.error), h3("button", { type: "button", className: "org-social-button", onClick: () => {
    store.refresh();
  } }, "\u91CD\u8BD5"))) : null;
  else if (!store.visible.length)
    body = h3("div", { className: "org-parse-hero" }, h3(
      "div",
      { className: "org-parse-hero-inner" },
      h3("h2", null, "\u7C98\u8D34\u5206\u4EAB\u94FE\u63A5"),
      h3(PasteBox, { store, big: !0, inputRef: input }),
      h3("div", { className: "org-parse-platforms" }, Object.entries(PARSE_PLATFORMS).map(([id, label]) => h3("span", { key: id }, h3(PlatformMark, { platform: id }), label)))
    ));
  else {
    let groups = [];
    for (let record of records) {
      let day = dayOf(record.createdAt);
      groups.at(-1)?.day !== day && groups.push({ day, records: [] }), groups.at(-1).records.push(record);
    }
    body = h3(
      "div",
      { className: "org-parse-col" },
      ui.pick || ui.selecting ? h3("div", { className: "org-parse-modeslot" }, h3(ModeBar, { store })) : h3(PasteBox, { store, inputRef: input }),
      store.error ? h3("div", { className: "org-social-feedback", role: "alert" }, h3("p", null, store.error), h3("button", { type: "button", className: "org-social-quiet", onClick: () => {
        store.refresh();
      } }, "\u91CD\u8BD5")) : null,
      h3(
        "div",
        { className: "org-parse-list", ref: list, "data-selecting": ui.selecting || void 0 },
        h3("div", { className: "org-parse-hl", "aria-hidden": !0 }),
        records.length ? groups.map((group) => h3(React42.Fragment, { key: group.day }, h3("h3", { className: "org-parse-day" }, group.day), group.records.map((record) => h3(Row, { key: record.id, store, record, onOpenView: openView })))) : h3("p", { className: "org-social-list-empty" }, ui.search.trim() ? "\u6CA1\u6709\u627E\u5230\u300C" + ui.search.trim() + "\u300D\u76F8\u5173\u7684\u8BB0\u5F55" : "\u6CA1\u6709\u7B26\u5408\u7B5B\u9009\u7684\u8BB0\u5F55")
      )
    );
  }
  return h3(
    React42.Fragment,
    null,
    h3("main", { className: "org-social-main org-parse", "aria-busy": !store.loaded || void 0 }, body),
    ui.viewer ? h3(
      dist_exports.Root,
      { open: !0, onOpenChange: (next) => {
        next || (ui.viewer = null, store.notify());
      } },
      h3(ParseReader, { key: ui.viewer.id, store, viewer: ui.viewer, onClose: () => {
        ui.viewer = null, store.notify();
      } })
    ) : null
  );
}

// packages/dsh-content/dsh/parse-dock.js
var React43 = __toESM(require("react"), 1), import_react_dom2 = require("react-dom");
var h4 = React43.createElement, { useEffect: useEffect25, useImperativeHandle: useImperativeHandle2, useRef: useRef24, useState: useState23 } = React43, icon3 = (value, size4 = 16) => h4(HugeiconsIcon, { icon: value, size: size4, strokeWidth: 1.5, "aria-hidden": !0 }), WORKING2 = /* @__PURE__ */ new Set(["parsing", "saving"]), STAGES = ["\u8BC6\u522B\u94FE\u63A5", "\u8BFB\u53D6\u4F5C\u54C1", "\u4FDD\u5B58\u5A92\u4F53"], stageOf = (state) => state === "parsing" ? 1 : state === "saving" ? 2 : 0, OPEN_DELAY = 120, CLOSE_DELAY = 180, NOTICE_MS = 5e3, reducedMotion2 = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === !0, clock3 = (iso) => {
  let date = new Date(iso);
  return String(date.getHours()).padStart(2, "0") + ":" + String(date.getMinutes()).padStart(2, "0");
};
function whenOf(iso) {
  let date = new Date(iso), today = /* @__PURE__ */ new Date();
  today.setHours(0, 0, 0, 0);
  let day = new Date(date);
  day.setHours(0, 0, 0, 0);
  let diff = Math.round((today - day) / 864e5);
  return diff === 0 ? clock3(iso) : diff === 1 ? "\u6628\u5929" : date.getMonth() + 1 + "\u6708" + date.getDate() + "\u65E5";
}
var ARC = { size: 32, r: 14, gap: 14 };
function arcPath(index2) {
  let c = ARC.size / 2, start = -90 + index2 * 120 + ARC.gap / 2, end = start + 120 - ARC.gap, point = (deg) => [c + ARC.r * Math.cos(deg * Math.PI / 180), c + ARC.r * Math.sin(deg * Math.PI / 180)].map((n) => n.toFixed(3)).join(" ");
  return "M ".concat(point(start), " A ").concat(ARC.r, " ").concat(ARC.r, " 0 0 1 ").concat(point(end));
}
function Ring({ stage }) {
  return h4(
    "svg",
    { className: "org-dock-ring", viewBox: "0 0 ".concat(ARC.size, " ").concat(ARC.size), "aria-hidden": !0 },
    [0, 1, 2].map((index2) => h4(
      React43.Fragment,
      { key: index2 },
      h4("path", { className: "org-dock-track", d: arcPath(index2) }),
      h4("path", { key: stage + ":" + index2, className: "org-dock-arc", d: arcPath(index2), pathLength: 1, "data-step": index2 < stage ? "done" : index2 === stage ? "current" : void 0 })
    ))
  );
}
function Bar({ stage }) {
  return h4(
    "span",
    { className: "org-dock-bar", role: "progressbar", "aria-label": STAGES[stage], "aria-valuemin": 0, "aria-valuemax": 3, "aria-valuenow": stage },
    [0, 1, 2].map((index2) => h4("i", { key: index2, "data-step": index2 < stage ? "done" : index2 === stage ? "current" : void 0 }))
  );
}
function PendingRow({ item }) {
  return h4(
    "div",
    { className: "org-dock-row", "data-state": "working" },
    h4("span", { className: "org-parse-thumb org-dock-thumb" }, item.cover ? h4("img", { src: item.cover, alt: "", draggable: !1, decoding: "async", onLoad: (event) => {
      event.currentTarget.dataset.shown = "";
    } }) : null),
    h4(
      "span",
      { className: "org-dock-text" },
      h4("span", { className: "org-dock-title" }, item.title),
      h4("span", { className: "org-dock-sub" }, h4(PlatformMark, { platform: item.platform, size: 12 }), STAGES[0])
    ),
    h4("span", { className: "org-dock-end" }, h4(Bar, { stage: 0 }))
  );
}
function RecordRow({ store, record, onOpenRecord }) {
  let { cover } = mediaOf(record), working = WORKING2.has(record.state), failed = record.state === "failed", act = (command) => () => {
    store.act(command, record.id).catch((error) => toast(store, error.message));
  }, sub = failed ? h4("span", { className: "org-dock-reason" }, record.problem?.message || "\u6CA1\u80FD\u89E3\u6790") : h4(
    React43.Fragment,
    null,
    h4(PlatformMark, { platform: record.platform, size: 12 }),
    working ? STAGES[stageOf(record.state)] : h4(React43.Fragment, null, PARSE_PLATFORMS[record.platform], record.content?.author ? h4("span", null, record.content.author) : null)
  ), end = working ? h4(React43.Fragment, null, h4(Bar, { stage: stageOf(record.state) }), h4(Hint, { label: "\u505C\u6B62" }, h4("button", { type: "button", className: "org-dock-stop", "aria-label": "\u505C\u6B62\u89E3\u6790", onClick: act("stop") }, icon3(StopIcon, 14)))) : h4(
    React43.Fragment,
    null,
    h4("time", { dateTime: record.createdAt }, whenOf(record.createdAt)),
    failed && record.problem?.code !== "tiktok-login" ? h4("button", { type: "button", className: "org-dock-act", "data-tone": "error", onClick: act("reread") }, "\u91CD\u8BD5") : h4("button", { type: "button", className: "org-dock-act", onClick: () => onOpenRecord(record.id) }, failed ? "\u53BB\u5904\u7406" : "\u53BB\u4E0B\u8F7D")
  );
  return h4(
    "div",
    { className: "org-dock-row", "data-state": working ? "working" : record.state },
    h4(Thumb, { record, media: cover, className: "org-dock-thumb" }),
    h4("span", { className: "org-dock-text" }, h4("span", { className: "org-dock-title" }, recordTitle(record)), h4("span", { className: "org-dock-sub" }, sub)),
    h4("span", { className: "org-dock-end" }, end)
  );
}
function useSlider(list, open) {
  useEffect25(() => {
    let node = list.current;
    if (!node) return;
    let slider = node.querySelector(".org-dock-hl"), move = (event) => {
      let row = event.target.closest?.(".org-dock-row");
      if (!row || !node.contains(row)) {
        slider.style.opacity = "0";
        return;
      }
      let first = slider.style.opacity !== "1";
      first && (slider.style.transition = "opacity 120ms"), slider.style.transform = "translateY(".concat(row.offsetTop, "px)"), slider.style.height = row.offsetHeight + "px", slider.style.opacity = "1", first && requestAnimationFrame(() => {
        slider.style.transition = "";
      });
    }, leave = () => {
      slider.style.opacity = "0";
    };
    return node.addEventListener("pointerover", move), node.addEventListener("pointerleave", leave), () => {
      node.removeEventListener("pointerover", move), node.removeEventListener("pointerleave", leave);
    };
  }, [open]);
}
function useFinished(store, onFinish) {
  let seen = useRef24(null);
  useEffect25(() => {
    if (!store.loaded) return;
    let states = new Map(store.visible.map((record) => [record.id, record.state])), before = seen.current;
    if (seen.current = states, !before) return;
    let finished = store.visible.filter((record) => WORKING2.has(before.get(record.id)) && !WORKING2.has(record.state));
    finished.length && onFinish(finished);
  });
}
var ParseDock = React43.forwardRef(function({ store, slot, pending, onOpenRecord, onOpenAll }, ref) {
  let [open, setOpen] = useState23(!1), [notice, setNotice] = useState23(null), [unseen, setUnseen] = useState23(null), [landing, setLanding] = useState23(0), ball = useRef24(null), list = useRef24(null), timer = useRef24(null), noticeTimer = useRef24(null), noticeHeld = useRef24(!1), records = store.visible, working = records.filter((record) => WORKING2.has(record.state)), rest = records.filter((record) => !WORKING2.has(record.state)), active = pending.length + working.length, lead = pending.length ? 0 : working.length ? stageOf(working[working.length - 1].state) : null;
  useFinished(store, (finished) => {
    let done = finished.filter((record) => record.state !== "failed");
    setUnseen(finished.some((record) => record.state === "failed") ? "failed" : "done"), !(!done.length || open) && (setNotice({ record: done[0], more: done.length - 1 }), clearTimeout(noticeTimer.current), noticeHeld.current || (noticeTimer.current = setTimeout(() => setNotice(null), NOTICE_MS)));
  }), useEffect25(() => () => {
    clearTimeout(timer.current), clearTimeout(noticeTimer.current);
  }, []), useSlider(list, open), useImperativeHandle2(ref, () => ({
    receive(from) {
      let target = ball.current?.getBoundingClientRect();
      if (!target || !from || reducedMotion2()) {
        setLanding((value) => value + 1);
        return;
      }
      let x0 = from.left + from.width / 2, y0 = from.top + from.height / 2, x1 = target.left + target.width / 2, y1 = target.top + target.height / 2, dot = document.createElement("span");
      dot.className = "org-dock-fly", dot.style.offsetPath = 'path("M '.concat(x0, " ").concat(y0, " Q ").concat((x0 + x1) / 2, " ").concat(Math.min(y0, y1) - 120, " ").concat(x1, " ").concat(y1, '")'), (ball.current.closest(".dshp-content") || document.body).appendChild(dot), dot.addEventListener("animationend", () => {
        dot.remove(), setLanding((value) => value + 1);
      }, { once: !0 });
    }
  }), []);
  let show = () => {
    clearTimeout(timer.current), open || (timer.current = setTimeout(() => {
      setOpen(!0), setUnseen(null), setNotice(null);
    }, OPEN_DELAY));
  }, hide4 = () => {
    clearTimeout(timer.current), timer.current = setTimeout(() => setOpen(!1), CLOSE_DELAY);
  };
  useEffect25(() => {
    if (!open) return;
    let onKey = (event) => {
      event.key === "Escape" && (event.preventDefault(), event.stopPropagation(), setOpen(!1));
    };
    return window.addEventListener("keydown", onKey, !0), () => window.removeEventListener("keydown", onKey, !0);
  }, [open]);
  let go = (id) => {
    setOpen(!1), setNotice(null), setUnseen(null), onOpenRecord(id);
  };
  if (!slot || !records.length && !pending.length) return null;
  let center = active > 1 ? h4("span", { className: "org-dock-count" }, active) : icon3(notice && !active ? Tick02Icon : Download04Icon, 16), capsule = notice ? h4(
    "div",
    {
      className: "org-dock-float org-dock-notice",
      role: "status",
      key: notice.record.id,
      onPointerEnter: () => {
        noticeHeld.current = !0, clearTimeout(noticeTimer.current);
      },
      onPointerLeave: () => {
        noticeHeld.current = !1, noticeTimer.current = setTimeout(() => setNotice(null), NOTICE_MS);
      }
    },
    h4(Thumb, { record: notice.record, media: mediaOf(notice.record).cover, className: "org-dock-notice-thumb" }),
    h4("span", { className: "org-dock-notice-text" }, "\u5DF2\u89E3\u6790 ", h4("b", null, recordTitle(notice.record)), notice.more ? " \u7B49 " + (notice.more + 1) + " \u6761" : null),
    h4("button", { type: "button", className: "org-dock-go", onClick: () => go(notice.record.id) }, "\u53BB\u4E0B\u8F7D")
  ) : null, panel = h4(
    "section",
    { className: "org-dock-window", "aria-label": "\u89E3\u6790\u8BB0\u5F55", "data-open": open || void 0, inert: open ? void 0 : "", onPointerEnter: show, onPointerLeave: hide4 },
    h4("div", { className: "org-dock-head" }, h4("b", null, "\u89E3\u6790\u8BB0\u5F55"), h4("button", { type: "button", className: "org-dock-all", onClick: () => {
      setOpen(!1), onOpenAll();
    } }, "\u6253\u5F00\u89E3\u6790")),
    h4(
      "div",
      { className: "org-dock-rows", ref: list },
      h4("span", { className: "org-dock-hl", "aria-hidden": !0 }),
      active ? h4("div", { className: "org-dock-group" }, "\u8FDB\u884C\u4E2D " + active) : null,
      pending.map((item) => h4(PendingRow, { key: "pending:" + item.key, item })),
      working.map((record) => h4(RecordRow, { key: record.id, store, record, onOpenRecord: go })),
      rest.length ? h4("div", { className: "org-dock-group" }, "\u6700\u8FD1") : null,
      rest.map((record) => h4(RecordRow, { key: record.id, store, record, onOpenRecord: go }))
    )
  );
  return (0, import_react_dom2.createPortal)(h4(
    "div",
    { className: "dshp-content org-dock" },
    capsule,
    h4(
      "button",
      {
        ref: ball,
        type: "button",
        className: "org-dock-float org-dock-ball",
        key: "ball:" + landing,
        "data-landed": landing ? !0 : void 0,
        "aria-label": active ? "\u89E3\u6790\u8FDB\u5EA6\uFF0C" + active + " \u6761\u8FDB\u884C\u4E2D" : "\u89E3\u6790\u8BB0\u5F55",
        "aria-expanded": open,
        onPointerEnter: show,
        onPointerLeave: hide4,
        onClick: () => {
          clearTimeout(timer.current), setOpen((value) => !value), setUnseen(null), setNotice(null);
        }
      },
      lead !== null ? h4(Ring, { stage: lead }) : null,
      center,
      unseen ? h4("span", { className: "org-dock-dot", "data-tone": unseen, "aria-hidden": !0 }) : null
    ),
    panel
  ), slot);
});

// packages/dsh-content/dsh/social-styles.js
var SOCIAL_CSS = "\n.org-social{position:relative;height:100%;min-height:0;min-width:0;display:flex;flex-direction:column;outline:none;container-type:inline-size;container-name:page}\n.org-social button,.org-social-dialog button,.org-social-menu button{font:inherit;color:inherit;cursor:pointer}\n/* No focus rings (U-034): only the search field marks focus, by turning its own border muted. */\n.org-social:focus,.org-social :focus,.org-social:focus-visible,.org-social :focus-visible,.org-social-dialog:focus,.org-social-dialog :focus,.org-social-dialog:focus-visible,.org-social-dialog :focus-visible,.org-social-menu :focus,.org-social-menu :focus-visible{outline:none}\n\n.org-social-top{--org-top-gutter:20px;gap:12px;padding-inline:max(var(--org-top-gutter),var(--dsh-frame-leading-clearance,0px)) var(--org-top-gutter);container-type:inline-size;container-name:bar;position:relative;z-index:2}\n.org-social-top :is(.org-social-crumb,.org-social-search,.org-social-segment){height:var(--vora-band-control,28px)}\n.org-social-top .org-social-icon{width:var(--vora-band-control,28px);height:var(--vora-band-control,28px)}\n.org-social-top .org-social-search>.org-social-icon{width:calc(var(--vora-band-control,28px) - 2px);height:calc(var(--vora-band-control,28px) - 2px)}\n.org-social-views{margin-inline-start:8px}\n.org-social-top .org-social-views>[data-pending]:not([data-state=checked]){color:var(--org-text-tertiary)}\n.org-social-panel{flex:1;display:flex;flex-direction:column;min-height:0;min-width:0}\n.org-social-crumbs{display:flex;align-items:center;gap:4px;min-width:0;overflow-x:auto;scrollbar-width:none;padding:4px;margin:-4px}\n.org-social-crumbs::-webkit-scrollbar{display:none}\n/* When the bar is too narrow, only the crumbs give way: they scroll sideways, never wrap or run under the tools, and\n   the side that is cut off fades. */\n.org-social-crumbs[data-clip=end]{-webkit-mask-image:linear-gradient(to right,#000 calc(100% - 32px),transparent);mask-image:linear-gradient(to right,#000 calc(100% - 32px),transparent)}\n.org-social-crumbs[data-clip=start]{-webkit-mask-image:linear-gradient(to right,transparent,#000 32px);mask-image:linear-gradient(to right,transparent,#000 32px)}\n.org-social-crumbs[data-clip=both]{-webkit-mask-image:linear-gradient(to right,transparent,#000 32px,#000 calc(100% - 32px),transparent);mask-image:linear-gradient(to right,transparent,#000 32px,#000 calc(100% - 32px),transparent)}\n.org-social-slash{font-size:18px;color:var(--org-border-control);padding:0 2px;flex:none}\n.org-social-crumb{position:relative;display:inline-flex;align-items:center;gap:6px;min-width:0;height:32px;padding:0 8px 0 12px;border:1px solid transparent;border-radius:var(--org-radius-pill);background:transparent;white-space:nowrap;transition:background-color var(--org-instant),border-color var(--org-instant)}\n.org-social-crumb:hover,.org-social-crumb[data-state=open]{background:var(--org-hover);border-color:var(--org-border-control)}\n.org-social-crumb[aria-disabled=true]{cursor:default;background:transparent;border-color:transparent}\n.org-social-crumb svg{flex:none;color:var(--org-text-secondary);transition:transform var(--org-base) var(--org-ease-move)}\n.org-social-crumb[data-state=open] svg{transform:rotate(180deg)}\n.org-social-crumb-name{min-width:0;max-width:240px;overflow:hidden;text-overflow:ellipsis;font-size:14px;font-weight:600}\n.org-social-grow{flex:1;min-width:0}\n.org-social-icon{position:relative;flex:none;display:inline-grid;place-items:center;width:32px;height:32px;padding:0;border:0;border-radius:50%;background:transparent;color:var(--org-text-secondary);transition:background-color var(--org-instant),color var(--org-instant)}\n.org-social-icon:hover,.org-social-icon[data-state=open]{background:var(--org-hover);color:var(--org-text)}\n.org-social-icon[aria-disabled=true]{opacity:.4;cursor:default}\n.org-social-dot{position:absolute;right:5px;top:5px;width:8px;height:8px;border-radius:50%;background:var(--org-danger);box-shadow:0 0 0 2px var(--vora-canvas,var(--org-panel))}\n.org-social-tooltip{z-index:var(--org-layer-float);display:flex;align-items:center;gap:6px;max-width:320px;padding:6px 10px;border-radius:var(--org-radius-sm);background:var(--org-tooltip);color:var(--org-on-tooltip);font-size:12px;font-weight:500;line-height:18px;box-shadow:0 6px 16px -4px rgb(0 0 0 / 35%),0 1px 3px rgb(0 0 0 / 20%);transform-origin:var(--radix-tooltip-content-transform-origin);animation:org-tip-in 150ms var(--org-ease-out)}\n.org-social-tooltip kbd{display:inline-grid;place-items:center;min-width:18px;height:18px;padding:0 4px;border-radius:4px;background:rgb(128 128 128 / 30%);font:500 11px/1 inherit}\n.org-social-tooltip-arrow{fill:var(--org-tooltip)}\n@keyframes org-tip-in{from{opacity:0;transform:scale(.9);filter:blur(4px)}}\n\n.org-social-search{flex:none;display:inline-flex;align-items:center;height:32px;min-width:0;border:1px solid transparent;border-radius:var(--org-radius-pill);transition:border-color var(--org-fast),background-color var(--org-fast)}\n.org-social-search[data-open=true]{border-color:var(--org-border-control);background:var(--org-panel)}\n.org-social-search>.org-social-icon{width:30px;height:30px}\n.org-social-search input{width:0;min-width:0;padding:0;border:0;outline:0;background:transparent;color:inherit;font:inherit;opacity:0;transition:width var(--org-base) var(--org-ease-move),opacity var(--org-fast)}\n.org-social-search[data-open=true] input{width:200px;opacity:1}\n.org-social-search[data-open=false] .org-social-search-trigger{display:inline-flex;align-items:center;width:auto;gap:6px;padding:0 4px 0 6px;border-radius:var(--org-radius-pill)}\n.org-social-search-trigger .org-social-search-key{margin:0}\n.org-social-search input::placeholder{color:var(--org-text-tertiary)}\n.org-social-search[data-open=true]:focus-within{border-color:var(--org-text-secondary)}\n.org-social-search input::-webkit-search-cancel-button{display:none}\n.org-social-search .org-social-search-clear{width:24px;height:24px;margin-right:3px}\n.org-social-search-key{flex:none;display:inline-grid;place-items:center;height:20px;min-width:20px;margin-right:6px;padding:0 6px;border:1px solid var(--org-border-control);border-radius:var(--org-radius-pill);color:var(--org-text-tertiary);font:500 11px/1 var(--dsw-font-family,-apple-system,BlinkMacSystemFont,'PingFang SC',sans-serif);white-space:nowrap}\n\n/* Segmented control (DESIGN.md \xA76.4): ink 6% track, the selected block another ink 10% with no edge or shadow. */\n.org-social-segment{position:relative;display:flex;height:32px;padding:2px;border-radius:var(--org-radius-control);background:var(--org-segment-track)}\n.org-social-segment[data-size=sm]{height:28px}\n.org-social-segment-thumb{position:absolute;top:2px;bottom:2px;left:2px;width:calc((100% - 4px) / var(--segment-count));border-radius:var(--org-radius-sm);background:color-mix(in srgb,var(--org-text) 10%,transparent);transform:translateX(calc(var(--segment-index) * 100%));transition:transform var(--org-base) var(--org-ease-move)}\n.org-social-segment-item{position:relative;z-index:1;flex:1;min-width:0;display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:0 12px;border:0;border-radius:var(--org-radius-sm);background:transparent;color:var(--org-text-secondary)!important;font-size:13px;font-weight:500;white-space:nowrap}\n.org-social-segment[data-size=sm] .org-social-segment-item{font-size:12px;padding:0 8px}\n.org-social-segment-item[data-state=checked]{color:var(--org-text)!important}\n.org-social-segment-item[data-disabled]{cursor:default;opacity:.4}\n.org-social-segment-item[data-pending]:not([data-state=checked]){color:var(--org-text-tertiary)}\n.org-social-crumbs .org-social-segment{margin-left:8px;flex:none}\n\n.org-social-strip{flex:none;display:flex;align-items:center;gap:8px;height:52px;padding:0 20px;overflow-x:auto;scrollbar-width:none;border-bottom:1px solid var(--org-border);-webkit-mask-image:linear-gradient(to right,transparent,#000 20px,#000 calc(100% - 48px),transparent);mask-image:linear-gradient(to right,transparent,#000 20px,#000 calc(100% - 48px),transparent)}\n.org-social-strip::-webkit-scrollbar{display:none}\n.org-social-chip{position:relative;flex:none;display:inline-flex;align-items:center;gap:6px;max-width:220px;height:32px;padding:0 12px;border:1px solid var(--org-border-control);border-radius:var(--org-radius-pill);background:transparent;white-space:nowrap;font-size:13px;font-weight:500;transition:background-color var(--org-instant),border-color var(--org-instant)}\n.org-social-chip:hover:not([data-disabled]){background:var(--org-hover)}\n.org-social-chip[data-disabled]{cursor:default;opacity:.4}\n.org-social-chip[data-state=active]{background:var(--org-selected);color:var(--org-text);font-weight:500}\n.org-social-chip-name{min-width:0;overflow:hidden;text-overflow:ellipsis}\n.org-social-chip-count{font-size:11px;font-weight:400;color:var(--org-text-tertiary);font-variant-numeric:tabular-nums}\n.org-social-chip-error{color:var(--org-danger)}\n\n.org-social-main{flex:1;min-height:0;min-width:0;overflow:auto;overflow-anchor:auto;scrollbar-gutter:stable;padding:20px 24px 40px}\n.org-social-grid{display:grid;grid-template-columns:repeat(var(--org-columns,2),minmax(0,1fr));gap:20px 16px;align-items:start}\n.org-social-card{min-width:0}\n.org-social-card-open{display:block;width:100%;padding:0;border:0;border-radius:var(--org-radius-surface);background:transparent;text-align:left}\n.org-social-cover{position:relative;display:flex;align-items:center;justify-content:center;aspect-ratio:3 / 4;overflow:hidden;border-radius:var(--org-radius-surface);background:var(--org-panel-soft);transition:transform var(--org-base) var(--org-ease-move),box-shadow var(--org-base) var(--org-ease-move)}\n.org-social-cover img{display:block;width:100%;height:100%;object-fit:cover}\n.org-social-cover-missing{font-size:12px;color:var(--org-text-tertiary)}\n.org-social-kind{position:absolute;top:8px;right:8px;display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 8px;border-radius:var(--org-radius-pill);background:var(--org-media-overlay);color:var(--org-media-text);font-size:11px;font-weight:500;font-variant-numeric:tabular-nums}\n.org-social-hover-author{position:absolute;left:8px;bottom:8px;max-width:calc(100% - 16px);display:flex;align-items:center;gap:6px;height:24px;padding:0 10px 0 2px;border-radius:var(--org-radius-pill);background:var(--org-media-overlay);color:var(--org-media-text);font-size:12px;opacity:0;transform:translateY(4px);transition:opacity var(--org-fast),transform var(--org-base) var(--org-ease-out)}\n.org-social-hover-author>span:last-child{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.org-social-hover-author img,.org-social-avatar{width:20px;height:20px;flex:none;border-radius:50%;object-fit:cover}\n.org-social-avatar{display:grid;place-items:center;background:rgb(255 255 255 / 22%);font-size:11px;font-weight:600}\n.org-social-card-open:hover .org-social-cover{transform:translateY(-2px);box-shadow:0 6px 18px rgb(0 0 0 / 18%)}\n.org-social-card-open:hover .org-social-hover-author{opacity:1;transform:none}\n.org-social-card-open[aria-current=true] .org-social-cover{box-shadow:0 0 0 2px var(--org-border-control)}\n.org-social-card-title{display:block;margin:8px 2px 0;font-size:14px;font-weight:500;line-height:1.5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.org-social-skeleton{display:flex;flex-direction:column;gap:8px}\n.org-social-skeleton::before{content:'';aspect-ratio:3 / 4;border-radius:var(--org-radius-surface);background:var(--org-skeleton)}\n/* The title line keeps the card's own height (8px gap + 21px line), so the loaded grid lands where the skeleton was. */\n.org-social-skeleton::after{content:'';width:70%;height:14px;margin:4px 2px 3px;border-radius:4px;background:var(--org-skeleton)}\n\n.org-social-whole{min-height:100%;display:grid;place-items:center;padding:24px}\n.org-social-whole-inner{max-width:480px;display:flex;flex-direction:column;align-items:center;gap:12px;text-align:center}\n.org-social-whole h2{margin:0;font-size:16px;font-weight:600;line-height:1.35}\n.org-social-whole p{margin:0;color:var(--org-text-secondary);overflow-wrap:anywhere}\n.org-social-whole .org-social-button{margin-top:4px}\n.org-social-button{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:var(--org-button-height);padding:0 24px;border:1px solid var(--org-border-control);border-radius:var(--org-radius-pill);background:transparent;font-size:13px;font-weight:500;white-space:nowrap;transition:background-color var(--org-instant)}\n.org-social-button:hover:not([aria-disabled=true]){background:var(--org-hover)}\n.org-social-button:active:not([aria-disabled=true]){background:var(--org-active)}\n.org-social-button[aria-disabled=true]{opacity:.4;cursor:default}\n.org-social-primary{border-color:transparent;background:var(--org-primary-fill);color:var(--org-on-primary)!important}\n.org-social-primary:hover:not([aria-disabled=true]){background:var(--org-primary-hover)}\n.org-social-primary:active:not([aria-disabled=true]){background:var(--org-primary-pressed)}\n.org-social-danger{color:var(--org-danger)!important}\n.org-social-quiet{height:28px;padding:0 10px;border:0;border-radius:var(--org-radius-pill);background:transparent;color:var(--org-text-secondary)!important;font-size:13px;font-weight:500;white-space:nowrap}\n.org-social-quiet:hover:not([aria-disabled=true]){background:var(--org-hover);color:var(--org-text)!important}\n.org-social-quiet[aria-disabled=true]{opacity:.4;cursor:default}\n.org-social-feedback{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 16px;padding:8px 8px 8px 16px;border:1px solid var(--org-border);border-radius:var(--org-radius-surface);background:var(--org-panel)}\n.org-social-feedback p{flex:1;min-width:0;margin:0;color:var(--org-danger);font-size:13px;overflow-wrap:anywhere}\n.org-social-banner{display:flex;align-items:center;gap:8px;margin:0 0 16px;padding:8px 8px 8px 16px;border:1px solid var(--org-border);border-radius:var(--org-radius-surface);background:var(--org-panel)}\n.org-social-banner p{flex:1;margin:0;color:var(--org-text)}\n.org-social-notice{margin:0 0 16px;color:var(--org-text-tertiary);font-size:13px}\n.org-social-results{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:-4px 0 16px;color:var(--org-text-secondary)}\n.org-social-results-more{color:var(--org-text-tertiary)}\n.org-social-list-empty{margin:0;padding:16px 0;color:var(--org-text-tertiary)}\n.org-social-more{padding:16px 0;text-align:center;color:var(--org-text-tertiary);font-size:13px}\n.org-social-more .org-social-feedback{margin:0;text-align:left}\n\n.org-social-menu{z-index:var(--org-layer-float);min-width:max(8em,var(--radix-dropdown-menu-trigger-width,0px));max-width:min(320px,calc(100vw - 24px));max-height:var(--radix-dropdown-menu-content-available-height,420px);overflow:auto;padding:6px;border:0;border-radius:var(--org-radius-surface);background:var(--org-float-surface);-webkit-backdrop-filter:var(--org-float-filter);backdrop-filter:var(--org-float-filter);box-shadow:var(--org-shadow-menu);color:var(--org-text);font-size:13px;animation:org-menu-in var(--org-fast) var(--org-ease-out)}\n.org-social-menu[data-state=closed]{animation:org-fade-out var(--org-instant) var(--org-ease-in) forwards}\n.org-social-menu-item{position:relative;display:flex;align-items:center;gap:10px;min-height:34px;padding:0 10px;border-radius:var(--org-radius-control);outline:none;cursor:pointer;user-select:none}\n.org-social-menu-item[data-highlighted]{background:var(--org-hover)}\n.org-social-menu-item[data-disabled]{opacity:.45;cursor:default}\n.org-social-menu-label{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.org-social-menu-note{font-size:12px;color:var(--org-text-tertiary);font-variant-numeric:tabular-nums}\n.org-social-menu-check{display:inline-grid;color:var(--org-text)}\n.org-social-menu-separator{height:1px;margin:4px 0;background:var(--org-border)}\n.org-social-menu-danger{color:var(--org-danger)}\n\n.org-social-overlay{position:fixed;inset:0;z-index:var(--org-layer-scrim);background:var(--org-scrim);-webkit-backdrop-filter:var(--org-scrim-filter);backdrop-filter:var(--org-scrim-filter);animation:org-fade-in var(--org-enter) var(--org-ease-out)}\n.org-social-overlay[data-state=closed]{animation:org-fade-out var(--org-fast) var(--org-ease-in) forwards}\n.org-social-reader-overlay[data-leaving]{opacity:0;transition:opacity var(--org-base) var(--org-ease-in)}\n.org-social-dialog{box-sizing:border-box;position:fixed;z-index:var(--org-layer-modal);left:50%;top:50%;transform:translate(-50%,-50%);max-height:calc(100dvh - 32px);overflow:auto;border:1px solid var(--vora-edge-float,var(--org-border));border-radius:var(--org-radius-surface);background:var(--org-panel);color:var(--org-text);box-shadow:var(--org-shadow-menu);font-size:13px;animation:org-dialog-in var(--org-enter) var(--org-ease-out)}\n.org-social-dialog[data-state=closed]{animation:org-fade-out var(--org-fast) var(--org-ease-in) forwards}\n.org-social-dialog *{box-sizing:border-box}\n.org-social-auth{width:min(400px,calc(100vw - 32px));padding:20px}\n.org-social-auth h2{margin:0 0 8px;font-size:16px;font-weight:600}\n.org-social-auth p{margin:10px 0;line-height:1.6;color:var(--org-text-secondary)}\n.org-social-qr{width:min(240px,100%);aspect-ratio:1;margin:20px auto;padding:12px;display:grid;place-items:center;background:white;color:#13100f}\n.org-social-qr img{display:block;width:100%;height:100%;object-fit:contain}\n.org-social-auth-actions{display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-top:20px}\n.org-social-auth .org-social-feedback{margin:12px 0 0}\n\n.org-social-reader{--reader-copy-width:380px;--reader-height:min(680px,calc(100dvh - 48px));width:min(1040px,calc(100vw - 48px),calc(max(320px,var(--reader-height) * var(--reader-media-ratio,.8)) + var(--reader-copy-width)));height:var(--reader-height);max-height:none;overflow:hidden;padding:0;animation:none;transition:translate var(--org-enter) var(--org-ease-out),scale var(--org-enter) var(--org-ease-out),opacity var(--org-fast)}\n.org-social-reader[data-leaving]{opacity:0;transition:translate var(--org-base) var(--org-ease-in),scale var(--org-base) var(--org-ease-in),opacity var(--org-base) var(--org-ease-in)}\n.org-social-detail{height:100%;min-height:0;display:flex}\n.org-social-detail-stage{position:relative;flex:1 1 0;min-width:0;min-height:0;display:flex;align-items:center;justify-content:center;background:var(--org-media-bg)}\n.org-social-detail-stage>.org-social-media{width:100%;height:100%;border-radius:0}\n.org-social-steps{position:absolute;top:16px;right:16px;display:flex;flex-direction:column;gap:8px}\n.org-social-step{width:36px;height:36px;background:var(--org-media-overlay);color:var(--org-media-text)}\n.org-social-step:hover{background:rgb(0 0 0 / 65%);color:var(--org-media-text)}\n.org-social-step[aria-disabled=true]{opacity:.35}\n.org-social-detail-side{width:var(--reader-copy-width);flex:none;display:flex;flex-direction:column;min-height:0;border-left:1px solid var(--org-border)}\n.org-social-detail-head{flex:none;display:flex;align-items:center;gap:10px;height:56px;padding:0 12px 0 20px;border-bottom:1px solid var(--org-border)}\n.org-social-detail-avatar{width:32px;height:32px;flex:none;display:grid;place-items:center;border-radius:50%;object-fit:cover;background:var(--org-panel-soft);font-size:13px;font-weight:600}\n.org-social-detail-author{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px;font-weight:500}\n.org-social-detail-scroll{flex:1;min-height:0;overflow:auto;padding:20px;display:flex;flex-direction:column;align-items:flex-start;gap:12px;overflow-wrap:anywhere}\n.org-social-detail-scroll .org-social-feedback{align-self:stretch;margin:0}\n.org-social-detail-title{margin:0;font-size:16px;font-weight:600;line-height:1.35}\n.org-social-text{align-self:stretch;display:flex;flex-direction:column}\n.org-social-disclosure{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;min-height:44px;padding:0;border:0;border-bottom:1px solid var(--org-border);background:transparent;color:var(--org-text)!important;font-size:14px;font-weight:500;text-align:left}\n.org-social-disclosure svg{flex:none;color:var(--org-text-secondary);transition:transform var(--org-base) var(--org-ease-move)}\n.org-social-disclosure[aria-expanded=true] svg{transform:rotate(180deg)}\n.org-social-disclosure:hover svg{color:var(--org-text)}\n.org-social-text-body{display:flex;flex-direction:column;gap:12px;padding-top:16px;transform-origin:top;clip-path:inset(0 0 0 0);transition:opacity var(--org-base) var(--org-ease-out),transform var(--org-base) var(--org-ease-out),clip-path var(--org-base) var(--org-ease-out)}\n.org-social-text-body[data-state=closed]{opacity:0;transform:translateY(-8px);clip-path:inset(0 0 100% 0);transition-timing-function:var(--org-ease-in)}\n.org-social-description{margin:0;white-space:pre-wrap;font-size:14px;line-height:1.7;color:var(--org-text)}\n.org-social-meta{align-self:stretch;display:flex;flex-direction:column;gap:14px;margin:0 0 8px}\n.org-social-meta-row{display:flex;align-items:baseline;gap:12px;min-width:0}\n.org-social-meta dt{flex:none;color:var(--org-text-tertiary);font-size:13px;font-weight:600;letter-spacing:.12em}\n.org-social-meta-leader{flex:1;min-width:24px;border-bottom:2px dotted color-mix(in srgb,var(--org-text-tertiary) 45%,transparent);transform:translateY(-4px)}\n.org-social-meta dd{flex:none;margin:0;color:var(--org-text);font-family:var(--dsw-font-mono,ui-monospace,'SF Mono',Menlo,monospace);font-size:13px;font-variant-numeric:tabular-nums;letter-spacing:.02em}\n.org-social-media{position:relative;min-height:120px;display:flex;align-items:center;justify-content:center;background:var(--org-media-bg);color:var(--org-media-text);overflow:hidden}\n.org-social-preview-poster{display:block;width:100%;height:100%;object-fit:contain}\n.org-social-media video{display:block;width:100%;height:100%;object-fit:contain}\n.org-social-image-open,.org-social-gallery-viewport{position:absolute;inset:0;display:block;width:100%;height:100%;padding:0;border:0;background:transparent;overflow:hidden}\n.org-social-image-open{cursor:zoom-in!important}\n.org-social-gallery-track{position:absolute;inset:0}\n.org-social-gallery-track[data-animate]{transition:transform 250ms var(--org-ease-out)}\n.org-social-gallery-slide{position:absolute;inset:0;display:flex;align-items:center;justify-content:center}\n.org-social-gallery{touch-action:pan-y;user-select:none}\n.org-social-gallery img{display:block;max-width:100%;max-height:100%;width:auto;height:auto;object-fit:contain}\n.org-social-gallery[data-dragging] .org-social-image-open{cursor:grabbing!important}\n.org-social-media-error{padding:24px;display:flex;flex-direction:column;gap:12px;align-items:center}\n.org-social-media-error p{margin:0}\n.org-social-gallery>.org-social-media-error{position:absolute;inset:0;justify-content:center}\n.org-social-media-error .org-social-button{color:var(--org-media-text)!important;border-color:rgb(255 255 255 / 24%)}\n.org-social-gallery-controls{position:absolute;inset:0;pointer-events:none;opacity:0;visibility:hidden;transition:opacity var(--org-fast) var(--org-ease-out),visibility var(--org-fast)}\n.org-social-gallery:hover .org-social-gallery-controls{opacity:1;visibility:visible}\n.org-social-gallery-arrow{position:absolute;top:50%;margin-top:-16px;display:flex;align-items:center;justify-content:center;width:32px;height:32px;padding:0;border:0;border-radius:50%;background:var(--org-media-overlay);color:var(--org-media-text)!important;pointer-events:auto}\n.org-social-gallery-arrow[data-side=previous]{left:12px}\n.org-social-gallery-arrow[data-side=next]{right:12px}\n.org-social-gallery-arrow:disabled{opacity:.35;cursor:default}\n.org-social-gallery-dots{position:absolute;left:50%;bottom:12px;transform:translateX(-50%);max-width:calc(100% - 96px);display:flex;flex-wrap:nowrap;justify-content:center;gap:0;overflow:hidden;pointer-events:auto}\n.org-social-gallery-dot{position:relative;width:12px;height:12px;padding:0;border:0;border-radius:50%;background:transparent}\n.org-social-gallery-dot{flex:none}\n.org-social-gallery-dot::before{content:'';position:absolute;inset:3px;border-radius:50%;background:var(--org-media-text);box-shadow:0 0 2px rgb(0 0 0 / 60%);opacity:.45;transition:opacity var(--org-fast),transform var(--org-fast) var(--org-ease-out)}\n.org-social-gallery-dot[aria-current=true]::before{opacity:1;transform:scale(1.2)}\n.org-social-image-overlay{z-index:calc(var(--org-layer-scrim) + 2)}\n.org-social-dialog.org-social-image-viewer{inset:12px;left:12px;top:12px;width:calc(100vw - 24px);height:calc(100dvh - 24px);max-height:none;transform:none;z-index:calc(var(--org-layer-modal) + 2);padding:48px 12px 12px;background:var(--org-media-bg);color:var(--org-media-text);border:0;overflow:hidden}\n.org-social-image-viewer .org-social-gallery{width:100%;height:100%}\n.org-social-image-close{position:absolute;right:12px;top:8px;bottom:auto;margin-top:0;width:36px;height:36px;z-index:1}\n.org-social-sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0}\n\n@container page (min-width:600px){.org-social-grid{--org-columns:3}}\n@container page (min-width:840px){.org-social-grid{--org-columns:4}}\n@container page (min-width:1100px){.org-social-grid{--org-columns:5}}\n@container page (min-width:1500px){.org-social-grid{--org-columns:6}}\n@container page (max-width:640px){.org-social-top{--org-top-gutter:16px;gap:6px}.org-social-main{padding:12px 12px 32px}.org-social-grid{column-gap:10px}.org-social-strip{padding:0 16px}.org-social-crumb-name{max-width:120px}.org-social-search[data-open=true]{flex:1}.org-social-search[data-open=true] input{flex:1;width:auto}.org-social[data-searching] .org-social-crumbs{display:none}}\n/* Leave room for the Windows caption alongside the library filters and search controls. */\n@container bar (max-width: 520px) {\n  :root[data-windows-titlebar] body .org-social-search-key { display: none }\n  :root[data-windows-titlebar] body .org-social-crumbs button { padding-inline: 6px }\n}\n@container bar (max-width: 360px) {\n  :root[data-windows-titlebar] body .org-social-crumbs button { padding-inline: 4px }\n  :root[data-windows-titlebar] body .org-social-segment-item svg { display: none }\n}\n@container page (width < 660px) {\n  :root[data-windows-titlebar] body .org-social-top { padding-inline: 10px; gap: 4px }\n}\n@container page (width < 360px) {\n  :root[data-windows-titlebar] body [data-vora-stage-frame] .org-social-top:has(.org-social-search[data-open=false]) {\n    flex-wrap: wrap;\n    height: auto;\n    padding-block: 6px;\n  }\n  :root[data-windows-titlebar] body .org-social-top:has(.org-social-search[data-open=false]) .org-social-crumbs { flex-basis: 100% }\n}\n:root[data-windows-titlebar] body .org-social-crumbs[data-clip] { -webkit-app-region: no-drag }\n@container bar (max-width:520px){.org-social-crumbs h1,.org-social-crumbs .org-social-slash,.org-social-platform-crumb{display:none}.org-social-crumbs .org-social-segment{margin-left:0}}\n@media(max-width:767px){.org-social-reader{inset:0;transform:none;translate:none;width:100%;height:100dvh;border-radius:0;border:0}.org-social-reader .org-social-detail{flex-direction:column}.org-social-reader .org-social-detail-stage{flex:0 0 min(46dvh,calc(100vw / var(--reader-media-ratio,.8)))}.org-social-reader .org-social-detail-side{width:auto;flex:1;border-left:0;border-top:1px solid var(--org-border)}}\n@media(hover:none),(pointer:coarse){.org-social-gallery-controls{opacity:1;visibility:visible}.org-social-icon::after,.org-social-crumb::after,.org-social-chip::after{content:'';position:absolute;inset:-6px}}\n@keyframes org-menu-in{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}\n@keyframes org-dialog-in{from{opacity:0;transform:translate(-50%,-50%) translateY(8px) scale(.96)}}\n@keyframes org-fade-in{from{opacity:0}to{opacity:1}}\n@keyframes org-fade-out{from{opacity:1}to{opacity:0}}\n@media(prefers-reduced-motion:reduce){.org-social *,.org-social-dialog,.org-social-dialog *,.org-social-overlay,.org-social-menu,.org-social-tooltip{animation:none!important;transition:none!important}}\n";

// packages/dsh-content/dsh/social-client.js
var h5 = React44.createElement, { useState: useState24, useEffect: useEffect26, useLayoutEffect: useLayoutEffect6, useRef: useRef25, useReducer: useReducer4 } = React44, LABELS = Object.fromEntries(Object.entries(PLATFORM_CATALOG).map(([id, entry]) => [id, entry.name])), ALL_FAVORITES = "favorites:", icon4 = (value, size4 = 16) => h5(HugeiconsIcon, { icon: value, size: size4, strokeWidth: 1.5, "aria-hidden": !0 }), solid = (value) => h5(HugeiconsIcon, { icon: value, size: 14, strokeWidth: 1.5, fill: "currentColor", "aria-hidden": !0 }), titleOf = (work) => work.title || "\u65E0\u6807\u9898\u4F5C\u54C1", nameOf = (work) => {
  let line = titleOf(work).split("\n")[0].trim() || "\u65E0\u6807\u9898\u4F5C\u54C1";
  return line.length > 60 ? line.slice(0, 60) + "\u2026" : line;
}, compact2 = (value) => new Intl.NumberFormat("zh-CN", { notation: "compact", maximumFractionDigits: 1 }).format(value), dateOf = (ms) => {
  let date = new Date(ms);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}, reducedMotion3 = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === !0, matches2 = (work, needle) => [work.title, work.author, work.description].some((text) => typeof text == "string" && text.toLowerCase().includes(needle)), IconButton3 = React44.forwardRef(function({ label, hint = label, side, children, className = "", ...props }, ref) {
  return h5(Hint, { label: hint, side }, h5("button", { ref, type: "button", className: ("org-social-icon " + className).trim(), "aria-label": label, ...props }, children));
});
function Segment({ label, value, options: options2, onChange, size: size4, disabled = !1, band = !1 }) {
  let index2 = Math.max(0, options2.findIndex((option) => option.value === value));
  return h5(
    dist_exports7.Root,
    { className: band ? "org-social-views" : "org-social-segment", "data-size": size4, "data-vora-band-tabs": band || void 0, "aria-label": label, value, onValueChange: onChange, disabled, orientation: "horizontal", loop: !0, style: band ? void 0 : { "--segment-count": options2.length, "--segment-index": index2 } },
    band ? null : h5("span", { className: "org-social-segment-thumb", "aria-hidden": !0 }),
    options2.map((option) => h5(
      dist_exports7.Item,
      { key: option.value, value: option.value, className: band ? void 0 : "org-social-segment-item", "data-pending": option.pending || void 0 },
      option.label,
      option.pending ? h5("span", { className: "org-social-sr-only" }, "\uFF0C\u6682\u672A\u5F00\u653E") : null
    ))
  );
}
function Feedback({ message, retry, label = "\u91CD\u8BD5\u8BFB\u53D6" }) {
  return message ? h5("div", { className: "org-social-feedback", role: "alert" }, h5("p", null, message), retry ? h5("button", { type: "button", className: "org-social-quiet", onClick: retry }, label) : null) : null;
}
function WholeState({ title, text, action, onAction, primary = !1, busy = !1 }) {
  return h5(
    "section",
    { className: "org-social-whole", "aria-live": "polite" },
    h5(
      "div",
      { className: "org-social-whole-inner" },
      h5("h2", null, title),
      text ? h5("p", null, text) : null,
      action ? h5("button", { type: "button", className: "org-social-button" + (primary ? " org-social-primary" : ""), onClick: busy ? void 0 : onAction, "aria-disabled": busy || void 0 }, action) : null
    )
  );
}
function WorkCard({ work, selected, onOpen, parse: parse2 }) {
  let [broken, setBroken] = useState24(!1);
  useEffect26(() => setBroken(!1), [work.cover]);
  let images = work.type === "images" && work.images?.length > 1 ? work.images.length : 0, record = parse2?.recordOf(work), stage = parse2?.sending(work) ? "recognizing" : record && ["parsing", "saving"].includes(record.state) ? record.state : null, working = stage !== null, parsed = record && ["done", "partial"].includes(record.state);
  return h5(
    "article",
    { className: "org-social-card", "data-work-id": work.id },
    h5(
      "button",
      { type: "button", className: "org-social-card-open", onClick: (event) => onOpen(work, event), "aria-label": "\u9884\u89C8 " + nameOf(work), "aria-current": selected ? "true" : void 0 },
      h5(
        "span",
        { className: "org-social-cover", "data-parsing": working || void 0 },
        work.cover && !broken ? h5("img", { src: work.cover, alt: "", loading: "lazy", onError: () => setBroken(!0) }) : h5("span", { className: "org-social-cover-missing" }, "\u5C01\u9762\u4E0D\u53EF\u7528"),
        h5("span", { className: "org-social-kind", "aria-label": work.type === "video" ? "\u89C6\u9891" : images ? "\u56FE\u6587\uFF0C" + images + " \u5F20" : "\u56FE\u6587" }, icon4(work.type === "video" ? PlayIcon : Album02Icon, 12), images || null),
        work.author ? h5(
          "span",
          { className: "org-social-hover-author", "aria-hidden": !0 },
          work.authorAvatar ? h5("img", { src: work.authorAvatar, alt: "" }) : h5("span", { className: "org-social-avatar" }, work.author.slice(0, 1)),
          h5("span", null, work.author)
        ) : null,
        parsed ? h5("span", { className: "org-social-parsed" }, "\u5DF2\u89E3\u6790") : null,
        working ? h5("span", { className: "org-social-parsing", role: "status" }, STAGES[stage === "recognizing" ? 0 : stage === "parsing" ? 1 : 2], h5("i", { "data-state": stage })) : null
      ),
      h5("span", { className: "org-social-card-title" }, titleOf(work))
    ),
    // Beside the card's button, never inside it: one button cannot hold another.
    parse2 && !working ? h5(
      Hint,
      { label: record ? "\u5728\u89E3\u6790\u91CC\u67E5\u770B\u548C\u4E0B\u8F7D" : "\u5C06\u5C1D\u8BD5\u65E0\u6C34\u5370\u89E3\u6790\u540E\u4E0B\u8F7D\u539F\u7D20\u6750" },
      h5("button", { type: "button", className: "org-social-parse-act", onClick: (event) => parse2.download(work, event.currentTarget.getBoundingClientRect()) }, "\u4E0B\u8F7D")
    ) : null
  );
}
function WorkGrid({ items, selected, onOpen, parse: parse2 }) {
  return h5("div", { className: "org-social-grid" }, ...items.map((work) => h5(WorkCard, { key: work.id, work, selected: selected?.work.id === work.id, onOpen, parse: parse2 })));
}
var APPLE2 = /mac|iphone|ipad/i.test(window.navigator?.userAgentData?.platform || window.navigator?.platform || ""), SEARCH_KEYS = APPLE2 ? { label: "\u2318K", aria: "Meta+K" } : { label: "Ctrl K", aria: "Control+K" }, isSearchShortcut = (event) => event.key?.toLowerCase() === "k" && !event.altKey && !event.shiftKey && (APPLE2 ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey), SearchBox = React44.forwardRef(function({ value, open, onChange, onOpenChange, label = "\u641C\u7D22\u4F5C\u54C1", placeholder = "\u641C\u7D22\u6807\u9898\u3001\u4F5C\u8005\u6216\u6B63\u6587" }, ref) {
  let input = useRef25(null), focus2 = () => input.current?.focus();
  return React44.useImperativeHandle(ref, () => ({ open: () => {
    onOpenChange(!0), input.current?.focus(), input.current?.select();
  } })), h5(
    "div",
    { className: "org-social-search", "data-open": open, role: "search" },
    // Collapsed, the keycap rides inside the button, so the whole "search + shortcut" is one control.
    h5(IconButton3, { label, hint: label + " " + SEARCH_KEYS.label, className: "org-social-search-trigger", "aria-keyshortcuts": SEARCH_KEYS.aria, "aria-expanded": open, onClick: () => {
      open && !value ? onOpenChange(!1) : (onOpenChange(!0), focus2());
    } }, icon4(Search01Icon, 18), open ? null : h5("kbd", { className: "org-social-search-key", "aria-hidden": !0 }, SEARCH_KEYS.label)),
    h5("input", {
      ref: input,
      type: "search",
      value,
      placeholder,
      "aria-label": label,
      "aria-keyshortcuts": SEARCH_KEYS.aria,
      tabIndex: open ? 0 : -1,
      "aria-hidden": open ? void 0 : !0,
      onChange: (event) => onChange(event.target.value),
      onKeyDown: (event) => {
        event.key === "Escape" && (event.preventDefault(), event.stopPropagation(), value ? onChange("") : onOpenChange(!1));
      }
    }),
    open && value ? h5(IconButton3, { label: "\u6E05\u9664\u641C\u7D22", className: "org-social-search-clear", onClick: () => {
      onChange(""), focus2();
    } }, icon4(Cancel01Icon, 14)) : open ? h5("kbd", { className: "org-social-search-key", "aria-hidden": !0 }, SEARCH_KEYS.label) : null
  );
});
function useClippedEdges(ref) {
  useLayoutEffect6(() => {
    let node = ref.current;
    if (!node) return;
    let update = () => {
      let start = node.scrollLeft > 1, end = node.scrollWidth - node.clientWidth - node.scrollLeft > 1;
      start || end ? node.dataset.clip = start && end ? "both" : start ? "start" : "end" : delete node.dataset.clip;
    };
    update();
    let observer = typeof ResizeObserver == "function" ? new ResizeObserver(update) : null;
    return observer?.observe(node), node.addEventListener("scroll", update, { passive: !0 }), () => {
      observer?.disconnect(), node.removeEventListener("scroll", update);
    };
  });
}
function useMenuFocus() {
  let trigger = useRef25(null), keyboard = useRef25(!1);
  return {
    trigger: { ref: trigger, onPointerDown: () => {
      keyboard.current = !1;
    }, onKeyDown: () => {
      keyboard.current = !0;
    } },
    content: { onCloseAutoFocus: (event) => {
      event.preventDefault(), trigger.current?.focus({ preventScroll: !0, focusVisible: keyboard.current });
    } }
  };
}
function PlatformMenu({ browser }) {
  let menuFocus = useMenuFocus();
  return h5(
    dist_exports5.Root,
    { modal: !1 },
    h5(dist_exports5.Trigger, { ...menuFocus.trigger, className: "org-social-crumb org-social-platform-crumb", "aria-label": "\u5E73\u53F0\uFF1A" + LABELS[browser.platform] }, h5("span", { className: "org-social-crumb-name" }, LABELS[browser.platform]), icon4(ArrowDown01Icon, 14)),
    h5(dist_exports5.Portal, null, h5(
      dist_exports5.Content,
      { ...menuFocus.content, className: "org-social-menu", align: "start", sideOffset: 6, collisionPadding: 12 },
      h5(
        dist_exports5.RadioGroup,
        { value: browser.platform, onValueChange: (value) => browser.switchPlatform(value) },
        Object.keys(LABELS).map((id) => h5(
          dist_exports5.RadioItem,
          { key: id, value: id, className: "org-social-menu-item" },
          h5("span", { className: "org-social-menu-label" }, LABELS[id]),
          isPlatformOpen(id) ? null : h5("span", { className: "org-social-menu-note" }, "\u6682\u672A\u5F00\u653E"),
          h5(dist_exports5.ItemIndicator, { className: "org-social-menu-check" }, icon4(Tick02Icon, 14))
        ))
      )
    ))
  );
}
function FolderStrip({ browser, disabled }) {
  let source = browser.source, query = browser.query(), list = useRef25(null), value = query.scope === "folder" ? query.folderId : "__all";
  useEffect26(() => {
    list.current?.querySelector("[data-state=active]")?.scrollIntoView?.({ block: "nearest", inline: "nearest", behavior: reducedMotion3() ? "auto" : "smooth" });
  }, [value]);
  let nearEnd = () => {
    let node = list.current;
    node && source.folderCursor && !source.folderLoading && !source.folderError && node.scrollWidth - node.scrollLeft - node.clientWidth < 80 && browser.loadFolders();
  };
  return useEffect26(nearEnd, [source.folders.length, source.folderCursor, source.folderLoading]), h5(
    dist_exports8.Root,
    { value, onValueChange: (next) => {
      next === "__all" ? (source.favourite = ALL_FAVORITES, browser.select("favorites")) : browser.select("folder", next);
    } },
    h5(
      dist_exports8.List,
      { className: "org-social-strip", ref: list, "aria-label": LABELS[source.platform] + "\u6536\u85CF\u5939", "aria-keyshortcuts": "[ ]", onScroll: nearEnd },
      h5(dist_exports8.Trigger, { className: "org-social-chip", value: "__all", disabled }, "\u5168\u90E8\u6536\u85CF"),
      ...source.folders.map((folder) => h5(
        dist_exports8.Trigger,
        { key: folder.id, className: "org-social-chip", value: folder.id, disabled, "aria-label": folder.name },
        h5("span", { className: "org-social-chip-name" }, folder.name),
        folder.count !== null && folder.count !== void 0 ? h5("span", { className: "org-social-chip-count" }, folder.count) : null
      )),
      source.folderError ? h5("button", { type: "button", className: "org-social-chip org-social-chip-error", onClick: () => {
        browser.loadFolders();
      } }, "\u6536\u85CF\u5939\u8BFB\u53D6\u5931\u8D25\uFF0C\u91CD\u8BD5") : null
    )
  );
}
function SocialLibraryView({ call, active = !0, floatSlot = null }) {
  let [, render] = useReducer4((value) => value + 1, 0), settingsFocus = useMenuFocus(), [browser] = useState24(() => new SocialBrowserState(call, render)), [parse2] = useState24(() => new ParseStore(call, render)), parseSearchRef = useRef25(null), [now, setNow] = useState24(Date.now()), [confirmOpen, setConfirmOpen] = useState24(!1), [search, setSearch] = useState24(""), [searchOpen, setSearchOpen] = useState24(!1), [view, setView] = useState24("material"), parsing = view === "parse", searchRef = useRef25(null), searchAvailable = useRef25(!1), crumbsRef = useRef25(null);
  useClippedEdges(crumbsRef), useEffect26(() => {
    if (!active) return;
    let onKey = (event) => {
      isSearchShortcut(event) && (event.preventDefault(), event.stopImmediatePropagation(), searchAvailable.current && (searchAvailable.current === "parse" ? parseSearchRef : searchRef).current?.open());
    };
    return window.addEventListener("keydown", onKey, !0), () => window.removeEventListener("keydown", onKey, !0);
  }, [active]);
  let rootRef = useRef25(null), listRef = useRef25(null), closeTimerRef = useRef25(null), dockRef = useRef25(null), [sending, setSending] = useState24([]), [showSkeleton, setShowSkeleton] = useState24(!1), source = browser.source, query = browser.query(), status = source.status, connected = status.state === "connected", open = isPlatformOpen(source.platform), selected = source.selected, needle = search.trim().toLowerCase(), items = needle ? query.items.filter((work) => matches2(work, needle)) : query.items, retrySeconds = Math.max(0, Math.ceil(((status.retryAt || 0) - now) / 1e3)), readError = query.error || query.moreError || source.folderError || (["unavailable", "paused"].includes(status.state) ? status.message : "");
  useEffect26(() => (browser.disposed = !1, () => {
    clearTimeout(closeTimerRef.current), browser.dispose();
  }), [browser]), useEffect26(() => (parse2.setActive(active), () => parse2.setActive(!1)), [parse2, active]), useEffect26(() => () => parse2.dispose(), [parse2]), useEffect26(() => {
    if (!active) {
      browser.suspend();
      return;
    }
    browser.initialize();
  }, [browser, browser.platform, active]), useEffect26(() => {
    if (!source.qrOpen || !active || status.state !== "authorizing") return;
    let controller = new AbortController(), timer, poll = async () => {
      try {
        await browser.pollAuth(controller.signal);
      } catch (error) {
        controller.signal.aborted || (source.authError = error.message, browser.notify());
      }
      controller.signal.aborted || (timer = setTimeout(poll, 1e3));
    };
    return timer = setTimeout(poll, 1e3), () => {
      controller.abort(), clearTimeout(timer);
    };
  }, [browser, source, source.qrOpen, status.state, active]), useEffect26(() => {
    if (!status.retryAt) return;
    let timer = setInterval(() => setNow(Date.now()), 1e3);
    return () => clearInterval(timer);
  }, [status.retryAt]), useEffect26(() => {
    if (setShowSkeleton(!1), !query.loading || query.loaded) return;
    let timer = setTimeout(() => setShowSkeleton(!0), 150);
    return () => clearTimeout(timer);
  }, [query, query.loading, query.loaded]), useLayoutEffect6(() => {
    listRef.current && (listRef.current.scrollTop = query.scrollTop);
  }, [query, parsing]), useEffect26(() => {
    active && connected && needle && query.loaded && query.cursor && !query.loading && !query.moreError && !query.error && browser.loadWorks();
  }, [active, connected, needle, query, query.loaded, query.cursor, query.loading, query.moreError, query.error, query.items.length]);
  let maybeLoad = () => {
    let node = listRef.current;
    active && connected && !needle && query.loaded && !query.loading && !query.moreError && !query.error && query.cursor && node && node.scrollHeight - node.scrollTop - node.clientHeight <= 600 && browser.loadWorks();
  };
  useEffect26(maybeLoad, [active, connected, query.items.length, query.cursor, query.loading, query.moreError, query.error]);
  function pickSource(value) {
    value === "likes" ? browser.select("likes") : browser.select("favorites");
  }
  function stepFolder(delta) {
    if (!connected || query.scope === "likes") return;
    let keys = [ALL_FAVORITES, ...source.folders.map((folder) => "folder:" + folder.id)], next = keys[keys.indexOf(source.selection) + delta];
    next && (next === ALL_FAVORITES ? (source.favourite = ALL_FAVORITES, browser.select("favorites")) : browser.select("folder", next.slice(7)));
  }
  function onKeyDown(event) {
    event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.target.closest?.('input, textarea, [contenteditable="true"], [role="menu"], [role="dialog"]') || !parsing && (event.key === "[" || event.key === "]") && (event.preventDefault(), stepFolder(event.key === "[" ? -1 : 1));
  }
  function openDetail(work, event) {
    clearTimeout(closeTimerRef.current), source.selected = { work, trigger: event.currentTarget, keyboard: event.detail === 0, index: 0, scrollTop: 0, detail: null, error: "" }, browser.notify();
  }
  function stepDetail(delta) {
    let index2 = items.findIndex((work2) => work2.id === selected?.work.id) + delta, work = items[index2];
    if (!work) return;
    let trigger = rootRef.current?.querySelector('[data-work-id="'.concat(work.id, '"] .org-social-card-open')) || selected.trigger;
    source.selected = { work, trigger, keyboard: selected.keyboard, index: 0, scrollTop: 0, detail: null, error: "", entered: !0 }, browser.notify();
  }
  function closeDetail() {
    !selected || selected.closing || (selected.closing = !0, browser.notify(), closeTimerRef.current = setTimeout(() => {
      source.selected === selected && (source.selected = null, browser.notify());
    }, reducedMotion3() ? 0 : 200));
  }
  let settings = h5(
    dist_exports5.Root,
    { modal: !1 },
    h5(dist_exports5.Trigger, { ...settingsFocus.trigger, asChild: !0 }, h5(IconButton3, { label: "\u8FDE\u63A5\u8BBE\u7F6E" }, icon4(Settings01Icon, 18))),
    h5(dist_exports5.Portal, null, h5(
      dist_exports5.Content,
      { ...settingsFocus.content, className: "org-social-menu", sideOffset: 6, align: "end", collisionPadding: 12 },
      open ? h5(dist_exports5.Item, { className: "org-social-menu-item", disabled: !!source.busy, onSelect: () => {
        browser.control("open-window");
      } }, "\u6253\u5F00\u767B\u5F55\u7A97\u53E3") : null,
      open ? h5(dist_exports5.Item, { className: "org-social-menu-item", disabled: !!source.busy || status.state === "paused", onSelect: () => {
        browser.control("connect");
      } }, "\u626B\u7801\u767B\u5F55") : null,
      open && status.state === "paused" ? h5(dist_exports5.Item, { className: "org-social-menu-item", disabled: retrySeconds > 0 || !!source.busy, onSelect: () => {
        browser.control("verify");
      } }, "\u7EE7\u7EED\u8BFB\u53D6") : null,
      open ? h5(dist_exports5.Separator, { className: "org-social-menu-separator" }) : null,
      h5(dist_exports5.Item, { className: "org-social-menu-item org-social-menu-danger", disabled: !status.hasSavedSession || !!source.busy, onSelect: () => setConfirmOpen(!0) }, "\u6E05\u9664\u767B\u5F55\u8D44\u6599")
    ))
  ), confirmDialog = h5(dist_exports.Root, { open: confirmOpen, onOpenChange: setConfirmOpen }, h5(dist_exports.Portal, null, h5(dist_exports.Overlay, { className: "org-social-overlay" }), h5(
    dist_exports.Content,
    { className: "org-social-dialog org-social-auth", "aria-describedby": void 0, onPointerDownOutside: (event) => event.preventDefault() },
    h5(dist_exports.Title, null, "\u6E05\u9664" + LABELS[source.platform] + "\u767B\u5F55\u8D44\u6599"),
    h5(Feedback, { message: source.notice }),
    h5(
      "div",
      { className: "org-social-auth-actions" },
      h5(dist_exports.Close, { asChild: !0 }, h5("button", { type: "button", className: "org-social-button" }, "\u53D6\u6D88")),
      h5("button", { type: "button", className: "org-social-button org-social-danger", "aria-disabled": !!source.busy || void 0, onClick: async () => {
        source.busy || (await browser.control("disconnect"), browser.source.status.state === "disconnected" && setConfirmOpen(!1));
      } }, "\u9000\u51FA\u5E76\u6E05\u9664\u767B\u5F55")
    )
  ))), login = ["disconnected", "login-required", "authorizing"].includes(status.state) || !status.hasSavedSession && !connected, material = view === "material", showBrowse = open && !login && material, parseUiState = parseUi(parse2);
  searchAvailable.current = parsing ? parse2.visible.length && !parseUiState.viewer ? "parse" : !1 : showBrowse && query.loaded && !selected && !source.qrOpen && !confirmOpen;
  function pickView(next) {
    setView(next), setSearchOpen(!1), setSearch("");
  }
  let openRecord = (id) => {
    pickView("parse"), reveal(parse2, id);
  }, cardParse = Object.hasOwn(PARSE_PLATFORMS, source.platform) ? {
    recordOf: (work) => parse2.forWork(source.platform, work.id, work.sourceUrl),
    sending: (work) => sending.some((item) => item.key === work.id),
    download: (work, from) => {
      let record = parse2.forWork(source.platform, work.id, work.sourceUrl);
      if (record) return openRecord(record.id);
      sending.some((item) => item.key === work.id) || (setSending((list) => [{ key: work.id, title: nameOf(work), cover: work.cover, platform: source.platform }, ...list]), requestAnimationFrame(() => dockRef.current?.receive(from)), parse2.submit(work.sourceUrl).catch((error) => toast(parse2, error.message)).finally(() => setSending((list) => list.filter((item) => item.key !== work.id))));
    }
  } : null, downloadDetail = cardParse && selected ? () => {
    let work = selected.work;
    closeDetail();
    let card = [...rootRef.current?.querySelectorAll("[data-work-id]") || []].find((node) => node.dataset.workId === String(work.id));
    cardParse.download(work, card?.querySelector(".org-social-cover")?.getBoundingClientRect());
  } : null, refreshHint = readError ? "\u5237\u65B0\uFF0C\u4E0A\u6B21\u8BFB\u53D6\u5931\u8D25\uFF1A" + readError : "\u5237\u65B0", bar = h5(
    "header",
    { className: "org-social-top", "data-window-drag": !0, "data-vora-band": !0 },
    h5(
      "nav",
      { className: "org-social-crumbs", ref: crumbsRef, "aria-label": "\u4F4D\u7F6E" },
      h5("h1", { "data-vora-band-title": !0 }, "\u5185\u5BB9\u8FD0\u8425"),
      h5(Segment, { band: !0, label: "\u89C6\u56FE", value: view, onChange: pickView, options: [{ value: "material", label: "\u7D20\u6750" }, { value: "parse", label: "\u89E3\u6790" }, { value: "bench", label: "\u5BF9\u6807", pending: !0 }] }),
      parsing ? null : h5("span", { className: "org-social-slash", "aria-hidden": !0 }, "/"),
      parsing ? null : h5(PlatformMenu, { browser }),
      showBrowse && (connected || query.loaded) ? h5(Segment, {
        label: "\u6765\u6E90",
        value: query.scope === "likes" ? "likes" : "favorites",
        onChange: pickSource,
        disabled: !connected,
        options: [{ value: "favorites", label: h5(React44.Fragment, null, solid(StarIcon), "\u6536\u85CF") }, { value: "likes", label: h5(React44.Fragment, null, solid(FavouriteIcon), "\u559C\u6B22") }]
      }) : null
    ),
    h5("span", { className: "org-social-grow" }),
    parsing ? h5(ParseTools, { store: parse2, SearchBox, searchRef: parseSearchRef }) : null,
    showBrowse && query.loaded ? h5(SearchBox, { ref: searchRef, value: search, open: searchOpen, onChange: setSearch, onOpenChange: (next) => {
      setSearchOpen(next), next || setSearch("");
    } }) : null,
    showBrowse ? h5(
      IconButton3,
      { label: readError ? "\u5237\u65B0\uFF0C\u4E0A\u6B21\u8BFB\u53D6\u5931\u8D25" : "\u5237\u65B0", hint: refreshHint, className: "org-social-refresh", "aria-busy": query.loading || void 0, onClick: () => {
        query.loading || browser.refresh();
      } },
      icon4(RefreshIcon, 18),
      readError ? h5("span", { className: "org-social-dot", "aria-hidden": !0 }) : null
    ) : null,
    parsing ? null : settings
  ), content;
  return material ? open ? login ? content = h5(WholeState, { title: "\u767B\u5F55" + LABELS[source.platform], text: status.message || "\u626B\u7801\u540E\u8BFB\u53D6\u4F60\u7684\u6536\u85CF\u548C\u559C\u6B22", action: "\u626B\u7801\u767B\u5F55", primary: !0, busy: !!source.busy, onAction: () => {
    browser.control("connect");
  } }) : !query.loaded && query.loading ? content = showSkeleton ? h5("div", { className: "org-social-grid", "aria-hidden": !0 }, ...Array.from({ length: 10 }, (_, i) => h5("div", { key: i, className: "org-social-skeleton" }))) : null : !query.items.length && (query.error || status.state === "unavailable" || status.state === "paused" && !query.loaded) ? content = status.state === "paused" ? h5(WholeState, { title: "\u8BFB\u53D6\u5DF2\u6682\u505C", text: status.message, action: retrySeconds ? retrySeconds + " \u79D2\u540E\u53EF\u7EE7\u7EED" : "\u7EE7\u7EED\u8BFB\u53D6", busy: retrySeconds > 0 || !!source.busy, onAction: () => {
    browser.control("verify");
  } }) : h5(WholeState, { title: "\u6CA1\u80FD\u8BFB\u5230" + (query.scope === "likes" ? "\u559C\u6B22" : "\u6536\u85CF"), text: query.error || status.message, action: "\u91CD\u8BD5", busy: query.loading, onAction: () => {
    browser.refresh();
  } }) : !query.loaded && !connected ? content = h5(WholeState, { title: "\u6B63\u5728\u6062\u590D\u8FDE\u63A5", text: "" }) : content = h5(
    React44.Fragment,
    null,
    status.state === "paused" ? h5(
      "div",
      { className: "org-social-banner", role: "alert" },
      h5("p", null, status.message),
      h5("button", { type: "button", className: "org-social-quiet", "aria-disabled": retrySeconds > 0 || !!source.busy || void 0, onClick: () => {
        !retrySeconds && !source.busy && browser.control("verify");
      } }, retrySeconds ? retrySeconds + " \u79D2\u540E\u53EF\u7EE7\u7EED" : "\u7EE7\u7EED\u8BFB\u53D6")
    ) : null,
    source.notice ? h5("p", { className: "org-social-notice", role: "status" }, source.notice) : null,
    needle ? h5(
      "div",
      { className: "org-social-results", role: "status" },
      h5("span", null, items.length ? "\u627E\u5230 " + items.length + " \u4E2A\u4F5C\u54C1" : "\u6CA1\u6709\u627E\u5230\u300C" + search.trim() + "\u300D\u76F8\u5173\u7684\u4F5C\u54C1"),
      query.cursor && !query.moreError ? h5("span", { className: "org-social-results-more" }, "\u6B63\u5728\u8BFB\u53D6\u66F4\u591A\u6536\u85CF\u2026") : null,
      query.scope === "folder" ? h5("button", { type: "button", className: "org-social-quiet", onClick: () => {
        source.favourite = ALL_FAVORITES, browser.select("favorites");
      } }, "\u5728\u5168\u90E8\u6536\u85CF\u4E2D\u641C\u7D22") : null
    ) : null,
    h5(Feedback, { message: query.error, retry: () => {
      browser.refresh();
    } }),
    items.length ? h5(WorkGrid, { items, selected, onOpen: openDetail, parse: cardParse }) : !needle && query.loaded ? h5("p", { className: "org-social-list-empty" }, query.scope === "folder" ? "\u8FD9\u4E2A\u6536\u85CF\u5939\u8FD8\u6CA1\u6709\u4F5C\u54C1" : query.scope === "likes" ? "\u8FD8\u6CA1\u6709\u559C\u6B22\u7684\u4F5C\u54C1" : "\u8FD8\u6CA1\u6709\u6536\u85CF\u7684\u4F5C\u54C1") : null,
    query.loaded && (query.loading || query.moreError) ? h5("div", { className: "org-social-more", role: "status" }, query.moreError ? h5(Feedback, { message: query.moreError, retry: () => {
      browser.retryWorks();
    } }) : "\u6B63\u5728\u8BFB\u53D6\u66F4\u591A\u2026") : null
  ) : content = h5(WholeState, { title: closedMessage(source.platform), text: status.hasSavedSession ? "\u6B64\u524D\u4FDD\u5B58\u7684\u767B\u5F55\u8D44\u6599\u53EF\u4EE5\u5728\u8FDE\u63A5\u8BBE\u7F6E\u91CC\u6E05\u9664" : "" }) : content = h5(WholeState, { title: "\u5BF9\u6807\u8D26\u53F7\u6682\u672A\u5F00\u653E", text: "" }), h5(dist_exports9.Provider, TIP_TIMING, h5(
    "section",
    { className: "org-social", ref: rootRef, tabIndex: -1, "aria-label": "\u5185\u5BB9\u8FD0\u8425", "data-searching": (parsing ? parseUiState.searchOpen : searchOpen) || void 0, onKeyDown },
    bar,
    h5(
      "div",
      { className: "org-social-panel", "data-vora-stage-panel": !0 },
      parsing ? h5(ParseView, { store: parse2, active }) : h5(
        React44.Fragment,
        null,
        showBrowse && (connected || query.loaded) && query.scope !== "likes" ? h5(FolderStrip, { browser, disabled: !connected }) : null,
        h5("main", { className: "org-social-main", ref: listRef, "aria-busy": query.loading || void 0, onScroll: () => {
          query.scrollTop = listRef.current.scrollTop, maybeLoad();
        } }, content)
      ),
      h5(ParseToast, { store: parse2 })
    ),
    material ? h5(ParseDock, { ref: dockRef, store: parse2, slot: floatSlot, pending: sending, onOpenRecord: openRecord, onOpenAll: () => pickView("parse") }) : null,
    selected ? h5(
      dist_exports.Root,
      { open: !0, onOpenChange: (next) => {
        next || closeDetail();
      } },
      h5(WorkReader, { selection: selected, source, call: browser.request.bind(browser), active: active && !selected.closing, blocked: !connected, items, onStep: stepDetail, onClose: closeDetail, onDownload: downloadDetail, fallbackFocus: rootRef })
    ) : null,
    h5(dist_exports.Root, { open: source.qrOpen, onOpenChange: (next) => {
      next || browser.closeAuth();
    } }, h5(
      dist_exports.Portal,
      null,
      h5(dist_exports.Overlay, { className: "org-social-overlay" }),
      h5(
        dist_exports.Content,
        { className: "org-social-dialog org-social-auth", "aria-describedby": void 0, onPointerDownOutside: (event) => event.preventDefault() },
        h5(dist_exports.Title, null, LABELS[source.platform] + "\u626B\u7801\u767B\u5F55"),
        h5("div", { className: "org-social-qr" }, status.auth?.imageUrl ? h5("img", { src: status.auth.imageUrl, alt: LABELS[source.platform] + "\u5B98\u7F51\u767B\u5F55\u4E8C\u7EF4\u7801", onError: () => {
          source.authError = "\u4E8C\u7EF4\u7801\u56FE\u7247\u52A0\u8F7D\u5931\u8D25\uFF0C\u8BF7\u91CD\u65B0\u751F\u6210", browser.notify();
        } }) : h5("span", null, source.busy === "connect" || status.state === "authorizing" ? "\u6B63\u5728\u8BFB\u53D6\u5B98\u7F51\u4E8C\u7EF4\u7801\u2026" : "\u4E8C\u7EF4\u7801\u6682\u4E0D\u53EF\u7528")),
        h5("p", { role: "status" }, status.auth?.imageUrl ? "\u7B49\u5F85\u626B\u7801\u2026" : status.message || "\u8BF7\u5728\u624B\u673A\u7AEF\u786E\u8BA4"),
        h5(Feedback, { message: source.authError || (status.state !== "authorizing" && !connected ? status.message : ""), retry: source.busy ? null : () => {
          browser.control("connect");
        }, label: "\u91CD\u65B0\u751F\u6210\u4E8C\u7EF4\u7801" }),
        h5("div", { className: "org-social-auth-actions" }, h5("button", { type: "button", className: "org-social-button", onClick: () => {
          browser.closeAuth();
        }, "aria-label": "\u53D6\u6D88\u626B\u7801\u767B\u5F55" }, "\u53D6\u6D88"), h5("button", { type: "button", className: "org-social-button", "aria-disabled": !!source.busy || void 0, onClick: () => {
          source.busy || browser.control("open-window");
        } }, "\u6253\u5F00\u767B\u5F55\u7A97\u53E3"))
      )
    )),
    confirmDialog
  ));
}
var ImageGallery = React44.forwardRef(function({ images, index: index2, onChange, title, onExpand, onRatio, fullscreen = !1 }, ref) {
  let [failed, setFailed] = useState24(!1), [retry, setRetry] = useState24(0), [offset4, setOffset] = useState24(0), [moving, setMoving] = useState24(0), [animate, setAnimate] = useState24(!1), drag = useRef25(null), dragged = useRef25(!1), timer = useRef25(null), preloaded = useRef25(/* @__PURE__ */ new Map()), container = useRef25(null), many = images.length > 1;
  useLayoutEffect6(() => {
    let image = container.current?.querySelector("img[data-current]");
    image?.complete && image.naturalWidth && image.naturalHeight && onRatio?.(image.naturalWidth / image.naturalHeight);
  }, [index2]), useEffect26(() => {
    setFailed(!1), setRetry(0);
  }, [images[index2]]), useEffect26(() => () => {
    clearTimeout(timer.current), preloaded.current.clear();
  }, []), useEffect26(() => {
    for (let url of [images[index2 - 2], images[index2 + 2]]) {
      if (!url || preloaded.current.has(url) || typeof Image != "function") continue;
      let loader = new Image();
      loader.decoding = "async", loader.src = url, loader.decode?.().catch(() => {
      }), preloaded.current.set(url, loader);
    }
  }, [images, index2]);
  function go(target) {
    if (!(target < 0 || target >= images.length || target === index2 || moving)) {
      if (clearTimeout(timer.current), Math.abs(target - index2) > 1 || reducedMotion3()) {
        setAnimate(!1), setOffset(0), onChange(target);
        return;
      }
      setAnimate(!0), setOffset(0), setMoving(target > index2 ? 1 : -1), timer.current = setTimeout(() => {
        setAnimate(!1), setMoving(0), onChange(target);
      }, 250);
    }
  }
  React44.useImperativeHandle(ref, () => ({ step: (delta) => go(index2 + delta) }));
  let end = (event) => {
    let start = drag.current;
    if (!start || start.id !== event.pointerId) return;
    drag.current = null;
    let dx = event.clientX - start.x, distance = Math.min(80, event.currentTarget.clientWidth * 0.15);
    dragged.current = start.moved, setTimeout(() => {
      dragged.current = !1;
    });
    let target = index2 + (dx < 0 ? 1 : -1);
    start.moved && Math.abs(dx) > distance && target >= 0 && target < images.length ? go(target) : (setAnimate(!0), setOffset(0));
  }, slides = [-1, 0, 1].map((step) => index2 + step).filter((position) => position >= 0 && position < images.length).map((position) => {
    let current = position === index2;
    return h5(
      "div",
      { key: position, className: "org-social-gallery-slide", style: { transform: "translateX(" + (position - index2) * 100 + "%)" }, "aria-hidden": current ? void 0 : !0 },
      current && failed ? null : h5("img", {
        key: current && retry ? "retry-" + retry : "image",
        src: images[position],
        alt: current ? title + "\uFF0C\u7B2C" + (index2 + 1) + "\u5F20" : "",
        draggable: !1,
        "data-current": current || void 0,
        onLoad: (event) => {
          let image = event.currentTarget;
          image.hasAttribute("data-current") && image.naturalWidth && image.naturalHeight && onRatio?.(image.naturalWidth / image.naturalHeight);
        },
        onError: current ? () => setFailed(!0) : void 0
      })
    );
  }), track = h5("div", { className: "org-social-gallery-track", "data-animate": animate || void 0, style: { transform: "translateX(calc(" + -moving * 100 + "% + " + offset4 + "px))" } }, slides);
  return h5(
    "div",
    {
      ref: container,
      className: "org-social-media org-social-gallery",
      "data-fullscreen": fullscreen,
      "data-dragging": offset4 && !animate ? !0 : void 0,
      "aria-label": "\u4F5C\u54C1\u56FE\u7247",
      onKeyDown: (event) => {
        ["ArrowLeft", "ArrowRight"].includes(event.key) && (event.preventDefault(), event.stopPropagation(), go(index2 + (event.key === "ArrowLeft" ? -1 : 1)));
      },
      onPointerDown: (event) => {
        !many || moving || event.button !== 0 || event.target.closest(".org-social-gallery-controls, .org-social-gallery-dots, .org-social-media-error") || (drag.current = { id: event.pointerId, x: event.clientX, moved: !1 });
      },
      onPointerMove: (event) => {
        let start = drag.current;
        if (!start || start.id !== event.pointerId) return;
        let dx = event.clientX - start.x;
        !start.moved && Math.abs(dx) > 4 && (start.moved = !0, setAnimate(!1), event.currentTarget.setPointerCapture?.(event.pointerId)), (dx > 0 && index2 === 0 || dx < 0 && index2 === images.length - 1) && (dx /= 3), start.moved && setOffset(dx);
      },
      onPointerUp: end,
      onPointerCancel: end,
      // A drag ends with a click on the image; it turned the page, so it must not also open the full-screen view.
      onClickCapture: (event) => {
        dragged.current && (event.preventDefault(), event.stopPropagation());
      }
    },
    fullscreen ? h5("div", { className: "org-social-gallery-viewport" }, track) : h5("button", { type: "button", className: "org-social-image-open", onClick: onExpand, "aria-label": "\u5168\u5C4F\u67E5\u770B\u56FE\u7247" }, track),
    // The retry sits over the stage beside the full-screen button, never inside it: a button cannot hold another.
    failed ? h5("div", { className: "org-social-media-error" }, h5("p", { role: "alert" }, "\u56FE\u7247\u52A0\u8F7D\u5931\u8D25"), h5("button", { type: "button", className: "org-social-button", onClick: () => {
      setFailed(!1), setRetry((value) => value + 1);
    } }, "\u91CD\u8BD5\u8BFB\u53D6\u5A92\u4F53")) : null,
    many ? h5(
      "div",
      { className: "org-social-gallery-controls" },
      h5("button", { type: "button", className: "org-social-gallery-arrow", "data-side": "previous", onClick: () => go(index2 - 1), disabled: index2 === 0, "aria-label": "\u4E0A\u4E00\u5F20\u56FE\u7247" }, icon4(ArrowLeft01Icon)),
      h5("button", { type: "button", className: "org-social-gallery-arrow", "data-side": "next", onClick: () => go(index2 + 1), disabled: index2 === images.length - 1, "aria-label": "\u4E0B\u4E00\u5F20\u56FE\u7247" }, icon4(ArrowRight01Icon))
    ) : null,
    // Progress stays visible; only the arrows wait for hover or focus.
    many ? h5(
      "div",
      { className: "org-social-gallery-dots", role: "group", "aria-label": "\u7B2C " + (index2 + 1) + " \u5F20\uFF0C\u5171 " + images.length + " \u5F20" },
      images.map((_, dot) => h5("button", { key: dot, type: "button", className: "org-social-gallery-dot", "aria-label": "\u7B2C " + (dot + 1) + " \u5F20", "aria-current": dot === index2 || void 0, onClick: () => go(dot) }))
    ) : null
  );
});
function useCardMorph(node, selection) {
  useLayoutEffect6(() => {
    let panel = node.current, cover = selection.trigger?.querySelector?.(".org-social-cover");
    if (!panel || selection.entered || reducedMotion3() || (selection.entered = !0, !cover?.isConnected)) return;
    let from = cover.getBoundingClientRect(), to = panel.getBoundingClientRect();
    !from.width || !to.width || (panel.style.transition = "none", panel.style.translate = "".concat(from.left + from.width / 2 - (to.left + to.width / 2), "px ").concat(from.top + from.height / 2 - (to.top + to.height / 2), "px"), panel.style.scale = String(Math.max(from.width / to.width, 0.1)), panel.style.opacity = "0.4", panel.getBoundingClientRect(), requestAnimationFrame(() => {
      panel.style.transition = "", panel.style.translate = "", panel.style.scale = "", panel.style.opacity = "";
    }));
  }, [selection]), useLayoutEffect6(() => {
    let panel = node.current, cover = selection.trigger?.querySelector?.(".org-social-cover");
    if (!panel || !selection.closing || reducedMotion3() || (panel.setAttribute("data-leaving", ""), !cover?.isConnected)) return;
    let from = panel.getBoundingClientRect(), to = cover.getBoundingClientRect();
    !from.width || !to.width || (panel.style.translate = "".concat(to.left + to.width / 2 - (from.left + from.width / 2), "px ").concat(to.top + to.height / 2 - (from.top + from.height / 2), "px"), panel.style.scale = String(Math.max(to.width / from.width, 0.1)));
  }, [selection, selection.closing]);
}
function WorkReader({ selection, source, call, onClose, onStep, onDownload, items, active, blocked, fallbackFocus }) {
  let [, render] = useReducer4((value) => value + 1, 0), [loading, setLoading] = useState24(!1), [mediaError, setMediaError] = useState24(!1), [detailRetry, setDetailRetry] = useState24(0), [mediaRetry, setMediaRetry] = useState24(0), panelRef = useRef25(null), closeRef = useRef25(null), scrollRef = useRef25(null), videoRef = useRef25(null), imageTriggerRef = useRef25(null), imageKeyboard = useRef25(!1), galleryRef = useRef25(null), fullGalleryRef = useRef25(null), [expanded, setExpanded] = useState24(!1), [textOpen, setTextOpen] = useState24(!0), [textShown, setTextShown] = useState24(!0), textId = React44.useId(), textTimer = useRef25(null), textBody = useRef25(null), textOpening = useRef25(!1);
  function toggleText() {
    clearTimeout(textTimer.current), textOpen ? (setTextOpen(!1), textTimer.current = setTimeout(() => setTextShown(!1), reducedMotion3() ? 0 : 200)) : (textOpening.current = !0, setTextShown(!0));
  }
  useLayoutEffect6(() => {
    !textOpening.current || !textShown || (textOpening.current = !1, textBody.current && getComputedStyle(textBody.current).opacity, setTextOpen(!0));
  }, [textShown]), useEffect26(() => () => clearTimeout(textTimer.current), []);
  let [ratio, setRatio] = useState24(selection.work.coverWidth > 0 && selection.work.coverHeight > 0 ? selection.work.coverWidth / selection.work.coverHeight : 4 / 5), measured = useRef25(!1);
  function measure(value) {
    measured.current || (measured.current = !0, setRatio(value));
  }
  let detail = selection.detail, work = detail || selection.work, images = work.type === "video" ? [] : work.images?.length ? work.images : work.cover ? [work.cover] : [], index2 = Math.min(selection.index, Math.max(0, images.length - 1)), position = items.findIndex((row) => row.id === selection.work.id), body = work.description || titleOf(work), heading = work.title && work.title !== body ? work.title : "", facts = [
    ["\u53D1\u5E03", work.publishedAt ? dateOf(work.publishedAt) : null],
    ["\u70B9\u8D5E", work.likeCount !== void 0 ? compact2(work.likeCount) : null],
    ["\u6536\u85CF", work.collectCount !== void 0 ? compact2(work.collectCount) : null],
    ["\u8BC4\u8BBA", work.commentCount !== void 0 ? compact2(work.commentCount) : null]
  ].filter(([, value]) => value !== null);
  useCardMorph(panelRef, selection), useEffect26(() => {
    let controller = new AbortController();
    return !active || blocked || selection.detail && !selection.error ? () => controller.abort() : (setLoading(!0), selection.error = "", call("detail", source, { id: selection.work.id }, controller.signal).then((result) => {
      !controller.signal.aborted && source.selected === selection && (selection.detail = result, render());
    }).catch((error) => {
      controller.signal.aborted || (selection.error = error.message, render());
    }).finally(() => {
      controller.signal.aborted || setLoading(!1);
    }), () => controller.abort());
  }, [selection, detailRetry, active, blocked]), useLayoutEffect6(() => (scrollRef.current && (scrollRef.current.scrollTop = selection.scrollTop), () => {
    scrollRef.current && (selection.scrollTop = scrollRef.current.scrollTop);
    let video = videoRef.current;
    video && (video.pause(), video.removeAttribute("src"), video.load());
  }), [selection]), useEffect26(() => {
    (!active || blocked) && videoRef.current?.pause();
  }, [active, blocked]), useEffect26(() => {
    active || setExpanded(!1);
  }, [active]), useEffect26(() => setMediaError(!1), [selection, index2, mediaRetry]);
  function change(next) {
    next >= 0 && next < images.length && (selection.index = next, render());
  }
  let link = "";
  try {
    let url = new URL(work.sourceUrl);
    url.protocol === "https:" && !url.username && !url.password && ["www.douyin.com", "www.xiaohongshu.com"].includes(url.hostname) && (link = url.href);
  } catch {
  }
  let stage = work.type !== "video" && images.length ? h5(ImageGallery, { ref: galleryRef, images, index: index2, onChange: change, title: titleOf(work), onRatio: measure, onExpand: (event) => {
    imageTriggerRef.current = event.currentTarget, imageKeyboard.current = event.detail === 0, setExpanded(!0);
  } }) : h5(
    "div",
    { className: "org-social-media", "aria-label": "\u4F5C\u54C1\u5A92\u4F53" },
    mediaError ? h5("div", { className: "org-social-media-error" }, h5("p", { role: "alert" }, "\u89C6\u9891\u52A0\u8F7D\u5931\u8D25"), h5("button", { type: "button", className: "org-social-button", onClick: () => {
      setMediaError(!1), setMediaRetry((value) => value + 1);
    } }, "\u91CD\u8BD5\u8BFB\u53D6\u5A92\u4F53")) : work.type === "video" && work.video ? h5(VideoStage, { key: work.video + mediaRetry, ref: videoRef, src: work.video, poster: work.cover || void 0, title: titleOf(work), autoPlay: !1, onRatio: measure, onError: () => setMediaError(!0) }) : work.cover ? h5("img", { className: "org-social-preview-poster", src: work.cover, alt: titleOf(work) }) : h5("p", { role: "status" }, loading ? "\u6B63\u5728\u52A0\u8F7D\u9884\u89C8\u2026" : detail ? "\u5E73\u53F0\u672A\u63D0\u4F9B\u53EF\u9884\u89C8\u5A92\u4F53" : "\u5A92\u4F53\u7B49\u5F85\u52A0\u8F7D")
  );
  return h5(
    dist_exports.Portal,
    null,
    h5(dist_exports.Overlay, { className: "org-social-overlay org-social-reader-overlay", "data-leaving": selection.closing || void 0 }),
    h5(
      dist_exports.Content,
      {
        ref: panelRef,
        className: "org-social-dialog org-social-reader",
        style: { "--reader-media-ratio": ratio },
        "aria-describedby": void 0,
        // Focus goes to the panel, not its first control, so a pointer open shows no stray tooltip; a keyboard open
        // lands on 关闭 so Enter or Escape leaves at once. Focus the reader moves itself carries a ring only when the
        // reader was opened from the keyboard: after a pointer open, Escape or the arrow keys must not light up the card.
        onOpenAutoFocus: (event) => {
          event.preventDefault(), (selection.keyboard ? closeRef.current : panelRef.current)?.focus({ preventScroll: !0 });
        },
        onEscapeKeyDown: (event) => {
          document.querySelector("[data-image-viewer]") && event.preventDefault();
        },
        onKeyDown: (event) => {
          if (!(event.defaultPrevented || event.target.closest?.("input, textarea, video, [data-image-viewer]")))
            if (event.key === "ArrowUp" || event.key === "ArrowDown") {
              let delta = event.key === "ArrowUp" ? -1 : 1;
              event.preventDefault(), items[position + delta] && onStep(delta);
            } else (event.key === "ArrowLeft" || event.key === "ArrowRight") && images.length > 1 && (event.preventDefault(), galleryRef.current?.step(event.key === "ArrowLeft" ? -1 : 1));
        },
        // Focus returns to the card of the work last shown, which may differ from the one first opened.
        onCloseAutoFocus: (event) => {
          event.preventDefault(), (selection.trigger?.isConnected ? selection.trigger : fallbackFocus.current)?.focus({ preventScroll: !0, focusVisible: selection.keyboard });
        }
      },
      h5(dist_exports.Title, { className: "org-social-sr-only" }, nameOf(work)),
      h5(
        "div",
        { className: "org-social-detail" },
        h5(
          "div",
          { className: "org-social-detail-stage" },
          stage,
          items.length > 1 ? h5(
            "div",
            { className: "org-social-steps" },
            h5(IconButton3, { label: "\u4E0A\u4E00\u4E2A\u4F5C\u54C1", side: "left", className: "org-social-step", "aria-keyshortcuts": "ArrowUp", "aria-disabled": position <= 0 || void 0, onClick: () => {
              position > 0 && onStep(-1);
            } }, icon4(ArrowUp01Icon, 18)),
            h5(IconButton3, { label: "\u4E0B\u4E00\u4E2A\u4F5C\u54C1", side: "left", className: "org-social-step", "aria-keyshortcuts": "ArrowDown", "aria-disabled": position >= items.length - 1 || void 0, onClick: () => {
              position < items.length - 1 && onStep(1);
            } }, icon4(ArrowDown01Icon, 18))
          ) : null
        ),
        h5(
          "aside",
          { className: "org-social-detail-side" },
          h5(
            "header",
            { className: "org-social-detail-head" },
            work.authorAvatar ? h5("img", { className: "org-social-detail-avatar", src: work.authorAvatar, alt: "" }) : h5("span", { className: "org-social-detail-avatar", "aria-hidden": !0 }, (work.author || "?").slice(0, 1)),
            h5("span", { className: "org-social-detail-author" }, work.author || "\u672A\u77E5\u4F5C\u8005"),
            onDownload ? h5(IconButton3, { label: "\u4E0B\u8F7D", onClick: onDownload }, icon4(Download04Icon, 18)) : null,
            link ? h5(
              dist_exports9.Root,
              null,
              h5(dist_exports9.Trigger, { asChild: !0 }, h5("a", { className: "org-social-icon", href: link, target: "_blank", rel: "noopener noreferrer", "aria-label": "\u5728" + LABELS[source.platform] + "\u6253\u5F00" }, icon4(LinkSquare01Icon, 18))),
              h5(dist_exports9.Portal, null, h5(dist_exports9.Content, { className: "org-social-tooltip", side: "bottom", sideOffset: 6, collisionPadding: 8 }, "\u5728" + LABELS[source.platform] + "\u6253\u5F00"))
            ) : null,
            h5(IconButton3, { label: "\u5173\u95ED\u9884\u89C8", ref: closeRef, onClick: onClose }, icon4(Cancel01Icon, 18))
          ),
          h5(
            "div",
            { className: "org-social-detail-scroll", ref: scrollRef, onScroll: () => {
              selection.scrollTop = scrollRef.current.scrollTop;
            } },
            h5(Feedback, { message: selection.error || (blocked ? source.status.message || "\u8FDE\u63A5\u6062\u590D\u540E\u53EF\u4EE5\u8BFB\u53D6\u8BE6\u60C5" : ""), retry: blocked ? null : () => setDetailRetry((value) => value + 1), label: "\u91CD\u8BD5\u8BFB\u53D6\u8BE6\u60C5" }),
            facts.length ? h5("dl", { className: "org-social-meta" }, facts.map(([label, value]) => h5(
              "div",
              { key: label, className: "org-social-meta-row" },
              h5("dt", null, label),
              h5("span", { className: "org-social-meta-leader", "aria-hidden": !0 }),
              h5("dd", null, value)
            ))) : null,
            h5(
              "section",
              { className: "org-social-text" },
              h5(
                "button",
                { type: "button", className: "org-social-disclosure", "aria-expanded": textOpen, "aria-controls": textId, onClick: toggleText },
                h5("span", null, textOpen ? "\u6536\u8D77\u6B63\u6587" : "\u663E\u793A\u6B63\u6587"),
                icon4(ArrowDown01Icon, 16)
              ),
              textShown ? h5(
                "div",
                { id: textId, ref: textBody, className: "org-social-text-body", "data-state": textOpen ? "open" : "closed" },
                heading ? h5("h2", { className: "org-social-detail-title" }, heading) : null,
                h5("p", { className: "org-social-description" }, body)
              ) : null
            )
          )
        )
      ),
      h5(dist_exports.Root, { open: expanded, onOpenChange: setExpanded }, h5(
        dist_exports.Portal,
        null,
        h5(dist_exports.Overlay, { className: "org-social-overlay org-social-image-overlay" }),
        h5(
          dist_exports.Content,
          {
            className: "org-social-dialog org-social-image-viewer",
            "data-image-viewer": !0,
            "aria-describedby": void 0,
            onKeyDown: (event) => {
              event.key === "Escape" && (event.stopPropagation(), setExpanded(!1)), ["ArrowLeft", "ArrowRight"].includes(event.key) && (event.preventDefault(), event.stopPropagation(), fullGalleryRef.current?.step(event.key === "ArrowLeft" ? -1 : 1));
            },
            onCloseAutoFocus: (event) => {
              event.preventDefault(), imageTriggerRef.current?.focus({ preventScroll: !0, focusVisible: imageKeyboard.current });
            }
          },
          h5(dist_exports.Title, { className: "org-social-sr-only" }, "\u5168\u5C4F\u56FE\u7247\u9884\u89C8"),
          h5(dist_exports.Close, { asChild: !0 }, h5("button", { type: "button", className: "org-social-gallery-arrow org-social-image-close", "aria-label": "\u5173\u95ED\u5168\u5C4F\u56FE\u7247" }, icon4(Cancel01Icon))),
          h5(ImageGallery, { ref: fullGalleryRef, images, index: index2, onChange: change, title: titleOf(work), fullscreen: !0 })
        )
      ))
    )
  );
}

// packages/dsh-content/dsh/styles.js
var CSS2 = "\n.dshp-content,.org-social-dialog,.org-social-menu,.org-social-overlay,.org-social-tooltip{\n /* Vora contract from dsh-theme (--vora-*) with the official DSH look as fallback (DESIGN.md \xA70, \xA72). */\n --org-text:var(--vora-ink,var(--dsw-alias-label-primary,light-dark(#13100f,#fdf9f6)));\n --org-text-secondary:var(--vora-muted,var(--dsw-alias-label-secondary,light-dark(#686563,#d5d2cf)));\n --org-text-tertiary:var(--vora-faint,var(--dsw-alias-label-tertiary,light-dark(#888481,#b4b1ae)));\n --org-border:var(--vora-line,var(--dsw-alias-border-l1,light-dark(rgb(0 0 0 / 4%),rgb(255 255 255 / 6%))));\n --org-border-control:var(--vora-line-strong,var(--dsw-alias-border-l2,light-dark(rgb(0 0 0 / 10%),rgb(255 255 255 / 12%))));\n --org-panel:var(--vora-elevate,var(--dsw-alias-bg-layer-1,light-dark(#fff,#252321)));\n --org-panel-soft:var(--vora-control,var(--dsw-alias-bg-layer-2,light-dark(#fff,#2e2c2a)));\n --org-skeleton:var(--dsw-alias-bg-skeleton,light-dark(rgb(0 0 0 / 4%),rgb(255 255 255 / 8%)));\n --org-hover:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover,light-dark(rgb(43 33 24 / 6%),rgb(255 255 255 / 8%))));\n --org-active:var(--dsw-alias-interactive-bg-active,light-dark(rgb(43 33 24 / 10%),rgb(255 255 255 / 14%)));\n --org-accent:var(--vora-accent,var(--dsw-alias-state-business-primary,light-dark(#e76312,#fd8449)));\n --org-on-accent:var(--vora-on-accent,#fff);\n --org-selected:var(--vora-selected,var(--dsw-alias-interactive-bg-active,rgba(127,127,127,.16)));\n --org-link:var(--vora-accent-text,var(--dsw-alias-link,light-dark(#b74d0d,#fd8449)));\n --org-danger:var(--vora-error,var(--dsw-alias-state-error-primary,light-dark(#ec1313,#f25a5a)));\n --org-tooltip:var(--vora-ink,var(--dsw-alias-tooltip-bg,light-dark(#2e2c2a,#474442)));--org-on-tooltip:var(--vora-canvas,#fff);\n --org-media-bg:var(--vora-frame,#0b0a09);--org-media-text:var(--vora-on-media,#f5f3f1);--org-media-overlay:rgb(0 0 0 / 45%);\n --org-radius-pill:var(--vora-radius-button,var(--dsw-radius-sm,8px));--org-radius-control:var(--vora-radius-input,8px);--org-radius-sm:var(--vora-radius-sm,8px);--org-radius-surface:var(--vora-radius-card,12px);--org-button-height:32px;\n --org-primary-fill:var(--vora-primary,var(--dsw-alias-button-primary-fill,light-dark(#13100f,#fdf9f6)));--org-on-primary:var(--vora-on-primary,var(--dsw-alias-label-primary-inverted,light-dark(#fff,#383533)));--org-primary-hover:var(--vora-primary-hover,var(--dsw-alias-button-primary-hover,light-dark(#474442,#f1edea)));--org-primary-pressed:var(--vora-primary-hover,var(--dsw-alias-button-primary-hover,light-dark(#474442,#f1edea)));\n --org-segment-track:color-mix(in srgb,var(--org-text) 6%,transparent);\n --org-float-surface:var(--vora-glass-panel,var(--dsw-specific-menu,var(--org-panel)));--org-float-filter:var(--vora-glass-panel-filter,var(--dsw-menu-backdrop-filter,none));--org-shadow-menu:var(--vora-glass-shadow,var(--dsw-elevation-panel,0 12px 32px rgb(0 0 0 / 18%)));\n --org-scrim:var(--vora-scrim,var(--dsw-alias-bg-mask-1,rgb(0 0 0 / 40%)));--org-scrim-filter:var(--vora-scrim-filter,var(--dsw-mask-blur,none));\n --org-instant:80ms;--org-fast:150ms;--org-base:200ms;--org-enter:250ms;\n --org-ease-out:cubic-bezier(0.16,1,0.3,1);--org-ease-in:cubic-bezier(0.4,0,1,1);--org-ease-move:cubic-bezier(0.4,0,0.2,1);\n /* Portals go to body (a glass ancestor would contain fixed layers), so the layers sit above the host page. */\n --org-layer-scrim:1000;--org-layer-modal:1001;--org-layer-float:1002;\n color:var(--org-text);font-family:var(--dsw-font-family,-apple-system,BlinkMacSystemFont,'PingFang SC',sans-serif);font-size:13px;line-height:1.5\n}\n/* On the page, panels are surface; portaled dialogs and menus keep the elevated layer above. */\n.dshp-content{--org-panel:var(--vora-surface,var(--dsw-alias-bg-layer-1,light-dark(#fff,#252321)));width:100%;height:100%;min-height:0;min-width:0;container-type:inline-size;box-sizing:border-box}\n.dshp-content *{box-sizing:border-box}\n.dshp-content button{font:inherit;color:inherit}\n@media(forced-colors:active){.dshp-content,.org-social-dialog,.org-social-menu{--org-text:CanvasText;--org-text-secondary:CanvasText;--org-text-tertiary:CanvasText;--org-panel:Canvas;--org-panel-soft:Canvas;--org-border:CanvasText;--org-border-control:CanvasText;--org-accent:Highlight;--org-media-bg:Canvas;--org-media-text:CanvasText}}\n";

// packages/dsh-content/dsh/parse-styles.js
var PARSE_CSS = "\n.dshp-content,.org-social-menu,.org-social-tooltip{--org-warning:var(--vora-warning,light-dark(#ab6400,#ffca16));--org-warning-soft:var(--vora-warning-soft,light-dark(#fff7c2,#302008));--org-danger-soft:var(--vora-error-soft,light-dark(#feebec,#3b1219));--org-glow:var(--vora-glow,light-dark(#5d76ad,#c9d5f4));--org-pop-in:var(--vora-pop-in,200ms cubic-bezier(0.25,1,0.5,1));--org-pop-out:var(--vora-pop-out,130ms cubic-bezier(0.4,0,1,1))}\n.org-social-panel{position:relative}\n.org-parse-mark{flex:none;display:block;border-radius:4px;object-fit:cover}\n.org-parse-badge{position:absolute;top:1px;right:1px;min-width:14px;height:14px;padding:0 3px;border-radius:999px;background:var(--org-text);color:var(--vora-canvas,var(--org-panel));font-size:10px;font-weight:600;line-height:14px;text-align:center}\n.org-social-icon[aria-pressed=true]{background:var(--org-selected);color:var(--org-text)}\n.org-parse-menu-head{padding:6px 10px 2px;color:var(--org-text-tertiary);font-size:12px}\n.org-parse-check{display:inline-grid;width:14px;color:var(--org-text)}\n.org-parse-menu .org-social-menu-item>svg{flex:none;color:var(--org-text-secondary)}\n\n/* \u7C98\u8D34\u6846: one bordered field with the found platforms and the parse button inside it. */\n.org-parse{position:relative}\n.org-parse-col{width:min(880px,100%);margin:0 auto;padding:8px 0 96px}\n.org-parse-paste{position:relative;display:flex;align-items:center;gap:8px;min-height:48px;padding:6px 6px 6px 14px;border:1px solid var(--org-border-control);border-radius:var(--vora-radius-composer,16px);background:var(--org-panel);transition:border-color var(--org-fast)}\n.org-parse-paste:focus-within{border-color:var(--org-text-secondary)}\n.org-parse-paste[data-invalid]{border-color:var(--org-danger)}\n.org-parse-paste[data-big]{min-height:56px}\n.org-parse-paste textarea{flex:1;min-width:0;height:22px;max-height:120px;padding:0;border:0;outline:0;resize:none;background:transparent;color:inherit;font:inherit;font-size:14px;line-height:22px}\n.org-parse-paste textarea::placeholder{color:var(--org-text-tertiary)}\n.org-parse-chips{flex:none;display:flex;gap:4px}\n.org-parse-chip{display:inline-flex;align-items:center;gap:5px;height:26px;padding:0 9px 0 5px;border-radius:999px;background:var(--org-panel-soft);font-size:12px;font-weight:500;white-space:nowrap;animation:org-parse-chip var(--org-pop-in) both}\n@keyframes org-parse-chip{from{opacity:0;transform:scale(.9)}}\n.org-parse-go{flex:none;height:36px;padding:0 14px 0 16px}\n.org-parse-go kbd,.org-parse-modebar kbd{display:inline-grid;place-items:center;min-width:18px;height:18px;padding:0 4px;border-radius:4px;background:rgb(128 128 128 / 22%);font:500 11px/1 inherit}\n/* A field-level problem is a bubble off the field's top-right edge (U-108): the field keeps its size. */\n.org-parse-field-error{position:absolute;right:12px;bottom:calc(100% + 8px);z-index:3;max-width:min(420px,90%);padding:6px 10px;border-radius:var(--org-radius-sm);background:var(--org-tooltip);color:var(--org-on-tooltip);font-size:12px;font-weight:500;transform-origin:bottom right;animation:org-parse-chip var(--org-pop-in) both}\n.org-parse-field-error::after{content:'';position:absolute;right:24px;bottom:-4px;width:8px;height:8px;background:inherit;transform:rotate(45deg)}\n.org-parse-hero{min-height:100%;display:grid;place-items:center;padding:24px}\n.org-parse-hero-inner{width:min(640px,100%);display:grid;gap:14px;transform:translateY(-24px)}\n.org-parse-hero h2{margin:0 0 4px;font-size:20px;font-weight:600}\n.org-parse-platforms{display:flex;flex-wrap:wrap;gap:6px 14px;color:var(--org-text-secondary);font-size:12px}\n.org-parse-platforms span{display:inline-flex;align-items:center;gap:6px}\n\n/* \u8BB0\u5F55\u5217\u8868 */\n.org-parse-day{margin:0;padding:24px 12px 6px;color:var(--org-text-secondary);font-size:12px;font-weight:500}\n.org-parse-list{position:relative;display:flex;flex-direction:column;gap:4px}\n.org-parse-hl{position:absolute;left:0;right:0;top:0;border-radius:12px;background:var(--org-hover);opacity:0;pointer-events:none;transition:transform var(--vora-motion-highlight,180ms cubic-bezier(0.16,1,0.3,1)),height var(--vora-motion-highlight,180ms cubic-bezier(0.16,1,0.3,1)),opacity 120ms}\n.org-parse-row{position:relative;z-index:1;display:grid;grid-template-columns:56px minmax(0,1fr) auto;align-items:center;gap:4px 14px;min-height:72px;padding:8px 12px;border-radius:12px;outline:none;cursor:default}\n.org-parse-row[aria-expanded]{cursor:pointer}\n.org-parse-row[aria-expanded=true]{background:var(--org-selected)}\n.org-parse-row[data-state=parsing],.org-parse-row[data-state=saving]{box-shadow:inset 0 0 0 1px var(--vora-edge-float,var(--org-border-control))}\n.org-parse-thumb{position:relative;display:block;width:56px;height:56px;overflow:hidden;border-radius:8px;background:var(--org-panel-soft)}\n.org-parse-thumb img{display:block;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity var(--org-fast)}\n.org-parse-thumb img[data-shown]{opacity:1}\n.org-parse-thumb[data-loading]{animation:org-parse-breathe 1.4s ease-in-out infinite}\n@keyframes org-parse-breathe{50%{opacity:.55}}\n.org-parse-kind{position:absolute;right:3px;bottom:3px;width:18px;height:18px;display:grid;place-items:center;border-radius:50%;background:var(--org-media-overlay);color:var(--org-media-text)}\n.org-parse-text{min-width:0}\n.org-parse-title{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px;font-weight:500}\n.org-parse-meta{display:flex;align-items:center;gap:6px;min-width:0;margin-top:3px;color:var(--org-text-secondary);font-size:12px;white-space:nowrap}\n.org-parse-author{min-width:0;overflow:hidden;text-overflow:ellipsis}\n.org-parse-end{display:flex;align-items:center;gap:12px;color:var(--org-text-secondary);font-size:12px;white-space:nowrap}\n.org-parse-end time{min-width:36px;text-align:right;font-variant-numeric:tabular-nums}\n.org-parse-count,.org-parse-flag{display:inline-flex;align-items:center;gap:4px;font-variant-numeric:tabular-nums}\n.org-parse-flag[data-tone=error]{color:var(--org-danger)}\n.org-parse-flag[data-tone=warning]{color:var(--org-warning)}\n.org-parse-end .org-social-quiet{display:inline-flex;align-items:center;gap:4px;height:28px}\n.org-parse-more{width:28px;height:28px;min-height:0;opacity:0;transition:opacity var(--org-fast)}\n.org-parse-row:hover .org-parse-more,.org-parse-row[aria-expanded=true] .org-parse-more,.org-parse-more[data-state=open]{opacity:1}\n.org-parse-problem{grid-column:2 / -1;display:flex;align-items:center;flex-wrap:wrap;gap:4px 8px;padding:6px 6px 6px 12px;border-radius:10px;background:var(--org-danger-soft);cursor:default}\n.org-parse-problem[data-tone=warning]{background:var(--org-warning-soft)}\n.org-parse-problem p{flex:1;min-width:200px;margin:0;font-size:12.5px;line-height:1.5}\n.org-parse-stages{display:flex;gap:6px;max-width:360px;margin-top:7px}\n.org-parse-stages div{flex:1}\n.org-parse-stages i{position:relative;display:block;height:3px;overflow:hidden;border-radius:2px;background:var(--org-border-control)}\n.org-parse-stages i::after{content:'';position:absolute;inset:0;background:var(--org-glow);transform:scaleX(0);transform-origin:left;transition:transform 600ms var(--org-ease-out)}\n.org-parse-stages [data-step=done] i::after{transform:scaleX(1)}\n.org-parse-stages [data-step=current] i::after{transform:scaleX(.9);transition-duration:2400ms;transition-timing-function:cubic-bezier(.1,.6,.3,1)}\n.org-parse-stages span{display:block;margin-top:3px;color:var(--org-text-tertiary);font-size:11px}\n.org-parse-stages [data-step=current] span{color:var(--org-text);font-weight:500}\n.org-parse-stages [data-step=done] span{color:var(--org-text-secondary)}\n/* The working row's light runs at an even pace along its edge; reduced motion leaves a still, faint edge. */\n.org-parse-orbit{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}\n.org-parse-orbit rect{fill:none;stroke:var(--org-glow);stroke-width:1.5;stroke-linecap:butt;animation:org-parse-orbit 2.6s linear infinite}\n/* Offsets are lengths: a unitless calc() of custom properties does not interpolate, and the light would stand still. */\n@keyframes org-parse-orbit{from{stroke-dashoffset:calc(var(--lead) * 1px)}to{stroke-dashoffset:calc((var(--lead) - var(--perimeter)) * 1px)}}\n.org-parse-list[data-selecting] .org-parse-row{cursor:pointer;padding-left:40px;grid-template-columns:56px minmax(0,1fr) auto}\n.org-parse-rowcheck{position:absolute;left:12px;top:50%;width:18px;height:18px;margin-top:-9px;display:grid;place-items:center;border:1.5px solid var(--org-border-control);border-radius:4px;color:transparent}\n.org-parse-row[aria-checked=true] .org-parse-rowcheck{border-color:var(--org-text);background:var(--org-text);color:var(--vora-canvas,var(--org-panel))}\n\n/* \u539F\u4F4D\u5C55\u5F00 */\n.org-parse-detail{position:relative;margin:2px 0 8px 82px;padding:16px 18px;border:1px solid var(--org-border-control);border-radius:16px;animation:org-parse-open 260ms var(--org-ease-out) both}\n@keyframes org-parse-open{from{opacity:0;transform:translateY(-6px)}}\n.org-parse-body{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;font-size:14px;line-height:1.6}\n.org-parse-body[data-clamp]{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}\n/* The copy button sits beside the text, centred on its first line (22.4px line, 28px button), never on a row of its own. */\n.org-parse-prose{display:grid;grid-template-columns:minmax(0,1fr) auto;column-gap:8px;align-items:start}\n.org-parse-prose .org-parse-square{margin-top:-3px}\n.org-parse-expand{grid-column:1;justify-self:start;margin-top:4px}\n.org-parse-square{width:28px;height:28px;min-height:0;border-radius:var(--org-radius-sm)}\n.org-parse-detail>:first-child{margin-top:0}\n.org-parse-tags{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}\n.org-parse-tag{display:inline-flex;align-items:center;height:22px;padding:0 9px;border:1px solid var(--org-border-control);border-radius:999px;color:var(--org-text-secondary);font-size:12px;font-weight:500}\n.org-parse-facts{display:flex;flex-wrap:wrap;gap:4px 20px;margin:12px 0 0;color:var(--org-text-tertiary);font-size:12px}\n.org-parse-facts div{display:flex;gap:6px}\n.org-parse-facts dd{margin:0;color:var(--org-text-secondary);font-weight:500;font-variant-numeric:tabular-nums}\n.org-parse-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(calc(160px * min(var(--org-cell-ratio,0.75),1.2)),1fr));gap:8px;margin-top:14px}\n.org-parse-cell{position:relative;display:block;padding:0;border:0;border-radius:10px;background:transparent;cursor:zoom-in!important}\n.org-parse-grid[data-picking] .org-parse-cell{cursor:pointer!important}\n.org-parse-cell .org-parse-thumb{width:100%;height:auto;aspect-ratio:var(--org-cell-ratio,0.75);border-radius:10px}\n.org-parse-cell .org-parse-thumb img{transition:opacity var(--org-fast),transform 400ms var(--org-ease-out)}\n.org-parse-cell:hover .org-parse-thumb img{transform:scale(1.03)}\n.org-parse-corner{position:absolute;top:6px;left:6px;right:6px;display:flex;gap:4px;justify-content:flex-end}\n.org-parse-pill{display:inline-flex;align-items:center;gap:4px;height:20px;padding:0 7px;border-radius:999px;background:var(--org-media-overlay);color:var(--org-media-text);font-size:11px;font-weight:500}\n.org-parse-unsaved{position:absolute;inset:0;display:grid;place-items:center;background:rgb(0 0 0 / 35%);color:transparent}\n.org-parse-unsaved::after{content:'!';width:22px;height:22px;display:grid;place-items:center;border-radius:50%;background:var(--org-warning);color:#111;font-size:12px;font-weight:700}\n.org-parse-cellcheck{position:absolute;top:6px;left:6px;width:20px;height:20px;display:grid;place-items:center;border:1.5px solid rgb(255 255 255 / 85%);border-radius:50%;background:rgb(0 0 0 / 25%);color:transparent}\n.org-parse-cell[aria-checked=true] .org-parse-cellcheck{border-color:#fff;background:#fff;color:#111}\n.org-parse-cell[aria-checked=true] .org-parse-thumb{box-shadow:inset 0 0 0 2px var(--org-text)}\n.org-parse-actions{display:flex;align-items:center;gap:8px;margin-top:14px}\n\n/* \u9875\u9762\u7EA7\u6A21\u5F0F\u6761 (U-053): top centre, solid inverted fill. */\n.org-parse-modeslot{display:flex;align-items:center;justify-content:center;min-height:50px}\n.org-parse-modebar{display:flex;align-items:center;gap:8px;height:40px;padding:0 6px 0 16px;border-radius:999px;background:var(--org-primary-fill);color:var(--org-on-primary);box-shadow:var(--org-shadow-menu);white-space:nowrap;transform-origin:center;animation:org-parse-modebar var(--org-pop-in) both}\n@keyframes org-parse-modebar{from{opacity:0;transform:scale(.9)}}\n.org-parse-modebar b{font-size:13px;font-weight:600}\n.org-parse-modebar>span{font-size:12px;opacity:.7;font-variant-numeric:tabular-nums}\n.org-parse-modebar button{display:inline-flex;align-items:center;gap:6px;height:28px;min-height:0;padding:0 10px;border:0;border-radius:999px;background:transparent;color:inherit!important;font-size:12px;font-weight:500}\n.org-parse-modebar button:hover{background:rgb(128 128 128 / 18%)}\n.org-parse-modebar button[aria-disabled=true]{opacity:.45;cursor:default}\n.org-parse-modebar .org-parse-modedanger{color:var(--vora-error,#e5484d)!important}\n.org-parse-modebar .org-parse-modego{background:var(--org-on-primary);color:var(--org-primary-fill)!important}\n.org-parse-modebar .org-parse-modego:hover{background:var(--org-on-primary);opacity:.9}\n.org-parse-toast{position:absolute;left:50%;bottom:18px;z-index:5;display:flex;align-items:center;gap:12px;max-width:calc(100% - 32px);height:40px;padding:0 6px 0 16px;border-radius:16px;background:var(--org-float-surface);-webkit-backdrop-filter:var(--org-float-filter);backdrop-filter:var(--org-float-filter);box-shadow:var(--org-shadow-menu);font-size:13px;white-space:nowrap;transform:translateX(-50%);transform-origin:bottom center;animation:org-parse-toast var(--org-pop-in) both}\n.org-parse-toast span{overflow:hidden;text-overflow:ellipsis}\n@keyframes org-parse-toast{from{opacity:0;transform:translateX(-50%) scale(.9)}}\n\n/* \u67E5\u770B\u5668 (the material reader's frame) */\n.org-parse-stage{background:var(--org-media-bg)}\n.org-parse-stage-image{display:block;max-width:100%;max-height:100%;object-fit:contain}\n.org-parse-stage .org-social-gallery-arrow{opacity:0;transition:opacity var(--org-fast)}\n.org-parse-stage:hover .org-social-gallery-arrow{opacity:1}\n.org-parse-position{position:absolute;left:50%;top:12px;padding:2px 8px;border-radius:999px;background:var(--org-media-overlay);color:var(--org-media-text);font-size:12px;font-variant-numeric:tabular-nums;transform:translateX(-50%)}\n.org-parse-live{position:absolute;left:12px;top:12px;height:28px;min-height:0;padding:0 12px;border:0;border-radius:999px;background:var(--org-media-overlay);color:var(--org-media-text)!important;font-size:12px;font-weight:500;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}\n.org-parse-live:hover{background:rgb(0 0 0 / 65%)}\n.org-parse-variant{display:inline-flex;align-items:center;gap:4px;height:28px;margin-right:-8px;padding:0 8px;border:0;border-radius:var(--org-radius-sm);background:transparent;font:inherit;font-size:13px}\n.org-parse-variant:hover,.org-parse-variant[data-state=open]{background:var(--org-hover)}\n.org-parse-readerfoot{flex:none;display:flex;gap:8px;padding:12px 20px 16px;border-top:1px solid var(--org-border)}\n\n/* \u7D20\u6750\u5361\u7247\u8054\u52A8: the act sits on the cover's bottom-right corner, outside the card's own button. Overlays repeated on every\n   card or row stay unblurred: each backdrop-filter is a compositor layer reading back the wallpaper, and dozens of them\n   make the whole window drop tiles and flicker. */\n.org-social-card{position:relative;anchor-scope:--org-cover}\n.org-social-cover{anchor-name:--org-cover}\n.org-social-parse-act{position:absolute;position-anchor:--org-cover;right:calc(anchor(right) + 8px);bottom:calc(anchor(bottom) + 8px);height:26px;min-height:0;padding:0 10px;border:0;border-radius:999px;background:var(--org-media-overlay);color:var(--org-media-text)!important;font-size:12px;font-weight:500;opacity:0;transform:scale(.9);transform-origin:bottom right;transition:opacity var(--org-fast),transform var(--org-base) var(--org-ease-out)}\n.org-social-parse-act:hover{background:rgb(0 0 0 / 65%)}\n.org-social-card:hover .org-social-parse-act,.org-social-parse-act:focus-visible{opacity:1;transform:none}\n.org-social-parsed{position:absolute;left:8px;top:8px;display:inline-flex;align-items:center;height:22px;padding:0 8px;border-radius:999px;background:var(--org-media-overlay);color:var(--org-media-text);font-size:11px;font-weight:500}\n/* While the card is being parsed its progress owns the cover's foot, where the hover author would sit. */\n.org-social-cover[data-parsing] .org-social-hover-author{visibility:hidden}\n.org-social-parsing{position:absolute;left:0;right:0;bottom:0;padding:18px 10px 8px;background:linear-gradient(transparent,rgb(0 0 0 / 55%));color:var(--org-media-text);font-size:11px;font-weight:500;text-align:left}\n.org-social-parsing i{position:relative;display:block;height:3px;margin-top:4px;overflow:hidden;border-radius:2px;background:rgb(255 255 255 / 25%)}\n.org-social-parsing i::after{content:'';position:absolute;inset:0;background:var(--org-media-text);transform:scaleX(.35);transform-origin:left;transition:transform 2400ms cubic-bezier(.1,.6,.3,1)}\n.org-social-parsing i[data-state=recognizing]::after{transform:scaleX(.12)}\n.org-social-parsing i[data-state=saving]::after{transform:scaleX(.9)}\n\n/* \u7D20\u6750's parse ball, portalled into the host's floating corner beside \u5BF9\u8BDD (floatSlot): same height, bottom edge and\n   material as the launcher, read from the rail's --dshp-float-* (assistant.md). The ball's three arcs are the parse's\n   three stages, the same language as the rows' three-part bar. */\n.dshp-content.org-dock{position:relative;display:flex;align-items:center;gap:8px;width:auto;height:auto;min-width:0;container-type:normal;--org-dock-h:var(--dshp-float-height,36px);--org-dock-surface:var(--dshp-float-surface,var(--org-panel));--org-dock-filter:var(--dshp-float-filter,none);--org-dock-line:var(--dshp-float-line,var(--org-border));--org-dock-shadow:var(--dshp-float-shadow,var(--org-shadow-menu))}\n.org-dock-float{height:var(--org-dock-h);min-height:0;border:1px solid var(--org-dock-line);border-radius:999px;background:var(--org-dock-surface);-webkit-backdrop-filter:var(--org-dock-filter);backdrop-filter:var(--org-dock-filter);box-shadow:var(--org-dock-shadow);color:var(--org-text)}\n.org-dock-ball{position:relative;display:grid;place-items:center;width:var(--org-dock-h);padding:0;cursor:pointer;transition:background var(--org-fast)}\n.org-dock-ball:hover,.org-dock-ball[aria-expanded=true]{background:color-mix(in srgb,var(--org-text) 6%,var(--org-dock-surface))}\n.org-dock-ball[data-landed]{animation:org-dock-land 420ms var(--org-ease-out)}\n@keyframes org-dock-land{40%{transform:scale(1.12)}}\n.org-dock-ring{position:absolute;inset:1px;width:calc(100% - 2px);height:calc(100% - 2px);pointer-events:none}\n.org-dock-track{fill:none;stroke:var(--org-border-control);stroke-width:2.5}\n.org-dock-arc{fill:none;stroke:var(--org-glow);stroke-width:2.5;stroke-dasharray:1 1;stroke-dashoffset:1}\n.org-dock-arc[data-step=done]{stroke-dashoffset:0}\n.org-dock-arc[data-step=current]{animation:org-dock-arc 2400ms cubic-bezier(.1,.6,.3,1) forwards}\n@keyframes org-dock-arc{to{stroke-dashoffset:.1}}\n.org-dock-count{font-size:12px;font-weight:600;font-variant-numeric:tabular-nums}\n.org-dock-dot{position:absolute;top:0;right:0;width:8px;height:8px;border-radius:50%;background:var(--vora-success,light-dark(#218358,#3dd68c));box-shadow:0 0 0 2px var(--org-dock-surface);animation:org-parse-chip var(--org-fast) var(--org-ease-out)}\n.org-dock-dot[data-tone=failed]{background:var(--org-danger)}\n.org-dock-fly{position:fixed;left:0;top:0;z-index:var(--org-layer-float);width:10px;height:10px;margin:-5px 0 0 -5px;border-radius:50%;background:var(--org-glow);pointer-events:none;offset-rotate:0deg;animation:org-dock-fly 560ms cubic-bezier(.5,0,.3,1) forwards}\n@keyframes org-dock-fly{to{offset-distance:100%;transform:scale(.6)}}\n.org-dock-notice{display:flex;align-items:center;gap:8px;max-width:360px;padding:0 3px;white-space:nowrap;transform-origin:right center;animation:org-dock-pop var(--org-pop-in)}\n.org-dock-notice .org-parse-thumb.org-dock-notice-thumb{flex:none;width:calc(var(--org-dock-h) - 10px);height:calc(var(--org-dock-h) - 10px);border-radius:50%}\n.org-dock-notice-text{min-width:0;overflow:hidden;text-overflow:ellipsis;color:var(--org-text-secondary);font-size:12px}\n.org-dock-notice-text b{color:var(--org-text);font-weight:500}\n.org-dock-go{flex:none;height:calc(var(--org-dock-h) - 10px);min-height:0;padding:0 12px;border:0;border-radius:999px;background:var(--org-primary-fill);color:var(--org-on-primary)!important;font-size:12px;font-weight:500;cursor:pointer}\n.org-dock-go:hover{background:var(--org-primary-hover)}\n@keyframes org-dock-pop{from{opacity:0;transform:scale(.9)}}\n.org-dock-window{position:absolute;right:0;bottom:calc(100% + 8px);width:380px;max-width:calc(100vw - 32px);padding:6px;border:1px solid var(--org-dock-line);border-radius:var(--org-radius-surface);background:var(--org-dock-surface);-webkit-backdrop-filter:var(--org-dock-filter);backdrop-filter:var(--org-dock-filter);box-shadow:var(--org-dock-shadow);color:var(--org-text);transform-origin:right bottom;opacity:0;transform:scale(.95);pointer-events:none;transition:opacity 130ms var(--org-ease-in),transform 130ms var(--org-ease-in)}\n.org-dock-window[data-open]{opacity:1;transform:none;pointer-events:auto;transition:opacity 200ms var(--org-ease-out),transform var(--org-pop-in)}\n.org-dock-window::after{content:'';position:absolute;left:0;right:0;top:100%;height:8px}\n.org-dock-head{display:flex;align-items:center;justify-content:space-between;height:36px;padding:0 4px 0 10px}\n.org-dock-head b{font-size:13px;font-weight:600}\n.org-dock-all{height:28px;min-height:0;padding:0 8px;border:0;border-radius:var(--org-radius-sm);background:transparent;color:var(--org-text-secondary)!important;font-size:12px;font-weight:500;cursor:pointer}\n.org-dock-all:hover{background:var(--org-hover);color:var(--org-text)!important}\n.org-dock-rows{position:relative;display:flex;flex-direction:column;gap:4px;max-height:min(360px,60vh);overflow:auto;scrollbar-width:none}\n.org-dock-hl{position:absolute;left:0;right:0;top:0;border-radius:10px;background:var(--org-hover);opacity:0;pointer-events:none;transition:transform 160ms var(--org-ease-out),height 160ms var(--org-ease-out),opacity 120ms}\n.org-dock-group{padding:8px 10px 2px;color:var(--org-text-secondary);font-size:12px}\n.org-dock-row{position:relative;display:grid;grid-template-columns:36px minmax(0,1fr) auto;align-items:center;gap:10px;min-height:52px;padding:0 8px;border-radius:10px}\n.org-dock-row .org-parse-thumb.org-dock-thumb{width:36px;height:36px;border-radius:8px}\n.org-dock-thumb img{display:block;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity var(--org-fast)}\n.org-dock-thumb img[data-shown]{opacity:1}\n.org-dock-text{display:flex;flex-direction:column;gap:2px;min-width:0}\n.org-dock-title{overflow:hidden;font-size:13px;font-weight:500;white-space:nowrap;text-overflow:ellipsis}\n.org-dock-sub{display:flex;align-items:center;gap:6px;min-width:0;overflow:hidden;color:var(--org-text-secondary);font-size:12px;white-space:nowrap}\n.org-dock-sub span{overflow:hidden;text-overflow:ellipsis}\n.org-dock-reason{color:var(--org-danger)}\n.org-dock-end{display:flex;align-items:center;gap:8px;color:var(--org-text-secondary);font-size:12px;font-variant-numeric:tabular-nums}\n.org-dock-act{height:28px;min-height:0;padding:0 10px;border:0;border-radius:var(--org-radius-sm);background:color-mix(in srgb,var(--org-text) 8%,transparent);color:var(--org-text)!important;font-size:12px;font-weight:500;cursor:pointer}\n.org-dock-act:hover{background:color-mix(in srgb,var(--org-text) 14%,transparent)}\n.org-dock-act[data-tone=error]{background:transparent;color:var(--org-danger)!important}\n.org-dock-act[data-tone=error]:hover{background:var(--org-danger-soft)}\n.org-dock-stop{display:grid;place-items:center;width:28px;height:28px;min-height:0;padding:0;border:0;border-radius:var(--org-radius-sm);background:transparent;color:var(--org-text-secondary)!important;cursor:pointer}\n.org-dock-stop:hover{background:var(--org-hover);color:var(--org-text)!important}\n.org-dock-bar{display:flex;gap:3px;width:72px}\n.org-dock-bar i{position:relative;flex:1;height:3px;overflow:hidden;border-radius:2px;background:var(--org-border-control)}\n.org-dock-bar i::after{content:'';position:absolute;inset:0;background:var(--org-glow);transform:scaleX(0);transform-origin:left}\n.org-dock-bar [data-step=done]::after{transform:scaleX(1)}\n.org-dock-bar [data-step=current]::after{animation:org-dock-bar 2400ms cubic-bezier(.1,.6,.3,1) forwards}\n@keyframes org-dock-bar{to{transform:scaleX(.9)}}\n@media(prefers-reduced-motion:reduce){.org-dock-notice,.org-dock-ball,.org-dock-arc,.org-dock-bar i::after,.org-dock-dot{animation:none!important}.org-dock-window,.org-dock-window[data-open]{transform:none;transition:opacity 120ms}.org-dock-arc[data-step=current]{stroke-dashoffset:.5}.org-dock-bar [data-step=current]::after{transform:scaleX(.5)}}\n\n@container page (max-width:640px){.org-parse-col{padding-top:4px}.org-parse-count{display:none}.org-parse-detail{margin-left:0}.org-parse-chips{display:none}}\n@media(prefers-reduced-motion:reduce){.org-parse-orbit rect{animation:none;stroke-dasharray:none!important;opacity:.4!important}.org-parse-thumb[data-loading]{animation:none}}\n";

// packages/dsh-content/dsh/client.source.js
var h6 = React45.createElement, CSS_ID = "@dsh-plugins/dsh-content/client.css", inject = [];
function icon5(createElement13) {
  return createElement13(HugeiconsIcon, { icon: Bookmark02Icon, size: 16, "aria-hidden": !0 });
}
function apply(ctx) {
  ctx.inject(["assistantApps", "connection"], (scope) => {
    let call = async (endpoint, payload, signal) => {
      let result = await scope.connection.rpc.call("/dsh-content", endpoint, payload, signal);
      if (result?.ok === !0) return result.value;
      let error = new Error(result?.error?.message || "\u5185\u5BB9\u8FD0\u8425\u8BF7\u6C42\u5931\u8D25");
      throw error.code = result?.error?.details?.domainCode || result?.error?.code, error.details = result?.error?.details || {}, error;
    };
    function ContentApp({ active, floatSlot }) {
      return h6(
        "main",
        { className: "dshp-content", "data-dshp-content": !0, "data-dshp-ui-effect": "glass", "aria-label": "\u5185\u5BB9\u8FD0\u8425" },
        h6(SocialLibraryView, { call, active, floatSlot })
      );
    }
    scope.effect(() => {
      let style = document.createElement("style");
      return style.dataset.pluginCss = CSS_ID, style.textContent = CSS2 + SOCIAL_CSS + VIDEO_CSS + PARSE_CSS, document.head.appendChild(style), () => style.remove();
    }), scope.effect(() => scope.assistantApps.register({ id: "dsh-content", label: "\u5185\u5BB9\u8FD0\u8425", order: 20, icon: icon5, component: ContentApp, companionConversation: !0 }));
  });
}

    })(module, exports, require)
    return module.exports
  },
})
