// Generated from packages/dsh-remote/dsh/client.source.js by scripts/build-clients.mjs.
// Edit the source file, then run npm run build:clients.
window.__ModuleLoader__.load({
  id: "@dsh-plugins/dsh-remote",
  factory: function (require) {
    var module = { exports: {} }
    var exports = module.exports
    ;(function (module, exports, require) {
var __create = Object.create, __freeze = Object.freeze, __defProp = Object.defineProperty;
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
var __template = (cooked, raw) => __freeze(__defProp(cooked, "raw", { value: __freeze(raw || cooked.slice()) }));

// packages/dsh-remote/dsh/client.source.js
var client_source_exports = {};
__export(client_source_exports, {
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(client_source_exports);

// node_modules/qrcode.react/lib/esm/index.js
var import_react = __toESM(require("react"), 1), __defProp2 = Object.defineProperty, __getOwnPropSymbols = Object.getOwnPropertySymbols, __hasOwnProp2 = Object.prototype.hasOwnProperty, __propIsEnum = Object.prototype.propertyIsEnumerable, __defNormalProp = (obj, key, value) => key in obj ? __defProp2(obj, key, { enumerable: !0, configurable: !0, writable: !0, value }) : obj[key] = value, __spreadValues = (a, b) => {
  for (var prop in b || (b = {}))
    __hasOwnProp2.call(b, prop) && __defNormalProp(a, prop, b[prop]);
  if (__getOwnPropSymbols)
    for (var prop of __getOwnPropSymbols(b))
      __propIsEnum.call(b, prop) && __defNormalProp(a, prop, b[prop]);
  return a;
}, __objRest = (source, exclude) => {
  var target = {};
  for (var prop in source)
    __hasOwnProp2.call(source, prop) && exclude.indexOf(prop) < 0 && (target[prop] = source[prop]);
  if (source != null && __getOwnPropSymbols)
    for (var prop of __getOwnPropSymbols(source))
      exclude.indexOf(prop) < 0 && __propIsEnum.call(source, prop) && (target[prop] = source[prop]);
  return target;
};
var qrcodegen;
((qrcodegen2) => {
  let _QrCode = class _QrCode2 {
    /*-- Constructor (low level) and fields --*/
    // Creates a new QR Code with the given version number,
    // error correction level, data codeword bytes, and mask number.
    // This is a low-level API that most users should not use directly.
    // A mid-level API is the encodeSegments() function.
    constructor(version, errorCorrectionLevel, dataCodewords, msk) {
      if (this.version = version, this.errorCorrectionLevel = errorCorrectionLevel, this.modules = [], this.isFunction = [], version < _QrCode2.MIN_VERSION || version > _QrCode2.MAX_VERSION)
        throw new RangeError("Version value out of range");
      if (msk < -1 || msk > 7)
        throw new RangeError("Mask value out of range");
      this.size = version * 4 + 17;
      let row = [];
      for (let i = 0; i < this.size; i++)
        row.push(!1);
      for (let i = 0; i < this.size; i++)
        this.modules.push(row.slice()), this.isFunction.push(row.slice());
      this.drawFunctionPatterns();
      let allCodewords = this.addEccAndInterleave(dataCodewords);
      if (this.drawCodewords(allCodewords), msk == -1) {
        let minPenalty = 1e9;
        for (let i = 0; i < 8; i++) {
          this.applyMask(i), this.drawFormatBits(i);
          let penalty = this.getPenaltyScore();
          penalty < minPenalty && (msk = i, minPenalty = penalty), this.applyMask(i);
        }
      }
      assert(0 <= msk && msk <= 7), this.mask = msk, this.applyMask(msk), this.drawFormatBits(msk), this.isFunction = [];
    }
    /*-- Static factory functions (high level) --*/
    // Returns a QR Code representing the given Unicode text string at the given error correction level.
    // As a conservative upper bound, this function is guaranteed to succeed for strings that have 738 or fewer
    // Unicode code points (not UTF-16 code units) if the low error correction level is used. The smallest possible
    // QR Code version is automatically chosen for the output. The ECC level of the result may be higher than the
    // ecl argument if it can be done without increasing the version.
    static encodeText(text, ecl) {
      let segs = qrcodegen2.QrSegment.makeSegments(text);
      return _QrCode2.encodeSegments(segs, ecl);
    }
    // Returns a QR Code representing the given binary data at the given error correction level.
    // This function always encodes using the binary segment mode, not any text mode. The maximum number of
    // bytes allowed is 2953. The smallest possible QR Code version is automatically chosen for the output.
    // The ECC level of the result may be higher than the ecl argument if it can be done without increasing the version.
    static encodeBinary(data, ecl) {
      let seg = qrcodegen2.QrSegment.makeBytes(data);
      return _QrCode2.encodeSegments([seg], ecl);
    }
    /*-- Static factory functions (mid level) --*/
    // Returns a QR Code representing the given segments with the given encoding parameters.
    // The smallest possible QR Code version within the given range is automatically
    // chosen for the output. Iff boostEcl is true, then the ECC level of the result
    // may be higher than the ecl argument if it can be done without increasing the
    // version. The mask number is either between 0 to 7 (inclusive) to force that
    // mask, or -1 to automatically choose an appropriate mask (which may be slow).
    // This function allows the user to create a custom sequence of segments that switches
    // between modes (such as alphanumeric and byte) to encode text in less space.
    // This is a mid-level API; the high-level API is encodeText() and encodeBinary().
    static encodeSegments(segs, ecl, minVersion = 1, maxVersion = 40, mask = -1, boostEcl = !0) {
      if (!(_QrCode2.MIN_VERSION <= minVersion && minVersion <= maxVersion && maxVersion <= _QrCode2.MAX_VERSION) || mask < -1 || mask > 7)
        throw new RangeError("Invalid value");
      let version, dataUsedBits;
      for (version = minVersion; ; version++) {
        let dataCapacityBits2 = _QrCode2.getNumDataCodewords(version, ecl) * 8, usedBits = QrSegment.getTotalBits(segs, version);
        if (usedBits <= dataCapacityBits2) {
          dataUsedBits = usedBits;
          break;
        }
        if (version >= maxVersion)
          throw new RangeError("Data too long");
      }
      for (let newEcl of [_QrCode2.Ecc.MEDIUM, _QrCode2.Ecc.QUARTILE, _QrCode2.Ecc.HIGH])
        boostEcl && dataUsedBits <= _QrCode2.getNumDataCodewords(version, newEcl) * 8 && (ecl = newEcl);
      let bb = [];
      for (let seg of segs) {
        appendBits(seg.mode.modeBits, 4, bb), appendBits(seg.numChars, seg.mode.numCharCountBits(version), bb);
        for (let b of seg.getData())
          bb.push(b);
      }
      assert(bb.length == dataUsedBits);
      let dataCapacityBits = _QrCode2.getNumDataCodewords(version, ecl) * 8;
      assert(bb.length <= dataCapacityBits), appendBits(0, Math.min(4, dataCapacityBits - bb.length), bb), appendBits(0, (8 - bb.length % 8) % 8, bb), assert(bb.length % 8 == 0);
      for (let padByte = 236; bb.length < dataCapacityBits; padByte ^= 253)
        appendBits(padByte, 8, bb);
      let dataCodewords = [];
      for (; dataCodewords.length * 8 < bb.length; )
        dataCodewords.push(0);
      return bb.forEach((b, i) => dataCodewords[i >>> 3] |= b << 7 - (i & 7)), new _QrCode2(version, ecl, dataCodewords, mask);
    }
    /*-- Accessor methods --*/
    // Returns the color of the module (pixel) at the given coordinates, which is false
    // for light or true for dark. The top left corner has the coordinates (x=0, y=0).
    // If the given coordinates are out of bounds, then false (light) is returned.
    getModule(x, y) {
      return 0 <= x && x < this.size && 0 <= y && y < this.size && this.modules[y][x];
    }
    // Modified to expose modules for easy access
    getModules() {
      return this.modules;
    }
    /*-- Private helper methods for constructor: Drawing function modules --*/
    // Reads this object's version field, and draws and marks all function modules.
    drawFunctionPatterns() {
      for (let i = 0; i < this.size; i++)
        this.setFunctionModule(6, i, i % 2 == 0), this.setFunctionModule(i, 6, i % 2 == 0);
      this.drawFinderPattern(3, 3), this.drawFinderPattern(this.size - 4, 3), this.drawFinderPattern(3, this.size - 4);
      let alignPatPos = this.getAlignmentPatternPositions(), numAlign = alignPatPos.length;
      for (let i = 0; i < numAlign; i++)
        for (let j = 0; j < numAlign; j++)
          i == 0 && j == 0 || i == 0 && j == numAlign - 1 || i == numAlign - 1 && j == 0 || this.drawAlignmentPattern(alignPatPos[i], alignPatPos[j]);
      this.drawFormatBits(0), this.drawVersion();
    }
    // Draws two copies of the format bits (with its own error correction code)
    // based on the given mask and this object's error correction level field.
    drawFormatBits(mask) {
      let data = this.errorCorrectionLevel.formatBits << 3 | mask, rem = data;
      for (let i = 0; i < 10; i++)
        rem = rem << 1 ^ (rem >>> 9) * 1335;
      let bits = (data << 10 | rem) ^ 21522;
      assert(bits >>> 15 == 0);
      for (let i = 0; i <= 5; i++)
        this.setFunctionModule(8, i, getBit(bits, i));
      this.setFunctionModule(8, 7, getBit(bits, 6)), this.setFunctionModule(8, 8, getBit(bits, 7)), this.setFunctionModule(7, 8, getBit(bits, 8));
      for (let i = 9; i < 15; i++)
        this.setFunctionModule(14 - i, 8, getBit(bits, i));
      for (let i = 0; i < 8; i++)
        this.setFunctionModule(this.size - 1 - i, 8, getBit(bits, i));
      for (let i = 8; i < 15; i++)
        this.setFunctionModule(8, this.size - 15 + i, getBit(bits, i));
      this.setFunctionModule(8, this.size - 8, !0);
    }
    // Draws two copies of the version bits (with its own error correction code),
    // based on this object's version field, iff 7 <= version <= 40.
    drawVersion() {
      if (this.version < 7)
        return;
      let rem = this.version;
      for (let i = 0; i < 12; i++)
        rem = rem << 1 ^ (rem >>> 11) * 7973;
      let bits = this.version << 12 | rem;
      assert(bits >>> 18 == 0);
      for (let i = 0; i < 18; i++) {
        let color = getBit(bits, i), a = this.size - 11 + i % 3, b = Math.floor(i / 3);
        this.setFunctionModule(a, b, color), this.setFunctionModule(b, a, color);
      }
    }
    // Draws a 9*9 finder pattern including the border separator,
    // with the center module at (x, y). Modules can be out of bounds.
    drawFinderPattern(x, y) {
      for (let dy = -4; dy <= 4; dy++)
        for (let dx = -4; dx <= 4; dx++) {
          let dist = Math.max(Math.abs(dx), Math.abs(dy)), xx = x + dx, yy = y + dy;
          0 <= xx && xx < this.size && 0 <= yy && yy < this.size && this.setFunctionModule(xx, yy, dist != 2 && dist != 4);
        }
    }
    // Draws a 5*5 alignment pattern, with the center module
    // at (x, y). All modules must be in bounds.
    drawAlignmentPattern(x, y) {
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++)
          this.setFunctionModule(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) != 1);
    }
    // Sets the color of a module and marks it as a function module.
    // Only used by the constructor. Coordinates must be in bounds.
    setFunctionModule(x, y, isDark) {
      this.modules[y][x] = isDark, this.isFunction[y][x] = !0;
    }
    /*-- Private helper methods for constructor: Codewords and masking --*/
    // Returns a new byte string representing the given data with the appropriate error correction
    // codewords appended to it, based on this object's version and error correction level.
    addEccAndInterleave(data) {
      let ver = this.version, ecl = this.errorCorrectionLevel;
      if (data.length != _QrCode2.getNumDataCodewords(ver, ecl))
        throw new RangeError("Invalid argument");
      let numBlocks = _QrCode2.NUM_ERROR_CORRECTION_BLOCKS[ecl.ordinal][ver], blockEccLen = _QrCode2.ECC_CODEWORDS_PER_BLOCK[ecl.ordinal][ver], rawCodewords = Math.floor(_QrCode2.getNumRawDataModules(ver) / 8), numShortBlocks = numBlocks - rawCodewords % numBlocks, shortBlockLen = Math.floor(rawCodewords / numBlocks), blocks = [], rsDiv = _QrCode2.reedSolomonComputeDivisor(blockEccLen);
      for (let i = 0, k = 0; i < numBlocks; i++) {
        let dat = data.slice(k, k + shortBlockLen - blockEccLen + (i < numShortBlocks ? 0 : 1));
        k += dat.length;
        let ecc = _QrCode2.reedSolomonComputeRemainder(dat, rsDiv);
        i < numShortBlocks && dat.push(0), blocks.push(dat.concat(ecc));
      }
      let result = [];
      for (let i = 0; i < blocks[0].length; i++)
        blocks.forEach((block, j) => {
          (i != shortBlockLen - blockEccLen || j >= numShortBlocks) && result.push(block[i]);
        });
      return assert(result.length == rawCodewords), result;
    }
    // Draws the given sequence of 8-bit codewords (data and error correction) onto the entire
    // data area of this QR Code. Function modules need to be marked off before this is called.
    drawCodewords(data) {
      if (data.length != Math.floor(_QrCode2.getNumRawDataModules(this.version) / 8))
        throw new RangeError("Invalid argument");
      let i = 0;
      for (let right = this.size - 1; right >= 1; right -= 2) {
        right == 6 && (right = 5);
        for (let vert = 0; vert < this.size; vert++)
          for (let j = 0; j < 2; j++) {
            let x = right - j, y = (right + 1 & 2) == 0 ? this.size - 1 - vert : vert;
            !this.isFunction[y][x] && i < data.length * 8 && (this.modules[y][x] = getBit(data[i >>> 3], 7 - (i & 7)), i++);
          }
      }
      assert(i == data.length * 8);
    }
    // XORs the codeword modules in this QR Code with the given mask pattern.
    // The function modules must be marked and the codeword bits must be drawn
    // before masking. Due to the arithmetic of XOR, calling applyMask() with
    // the same mask value a second time will undo the mask. A final well-formed
    // QR Code needs exactly one (not zero, two, etc.) mask applied.
    applyMask(mask) {
      if (mask < 0 || mask > 7)
        throw new RangeError("Mask value out of range");
      for (let y = 0; y < this.size; y++)
        for (let x = 0; x < this.size; x++) {
          let invert;
          switch (mask) {
            case 0:
              invert = (x + y) % 2 == 0;
              break;
            case 1:
              invert = y % 2 == 0;
              break;
            case 2:
              invert = x % 3 == 0;
              break;
            case 3:
              invert = (x + y) % 3 == 0;
              break;
            case 4:
              invert = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 == 0;
              break;
            case 5:
              invert = x * y % 2 + x * y % 3 == 0;
              break;
            case 6:
              invert = (x * y % 2 + x * y % 3) % 2 == 0;
              break;
            case 7:
              invert = ((x + y) % 2 + x * y % 3) % 2 == 0;
              break;
            default:
              throw new Error("Unreachable");
          }
          !this.isFunction[y][x] && invert && (this.modules[y][x] = !this.modules[y][x]);
        }
    }
    // Calculates and returns the penalty score based on state of this QR Code's current modules.
    // This is used by the automatic mask choice algorithm to find the mask pattern that yields the lowest score.
    getPenaltyScore() {
      let result = 0;
      for (let y = 0; y < this.size; y++) {
        let runColor = !1, runX = 0, runHistory = [0, 0, 0, 0, 0, 0, 0];
        for (let x = 0; x < this.size; x++)
          this.modules[y][x] == runColor ? (runX++, runX == 5 ? result += _QrCode2.PENALTY_N1 : runX > 5 && result++) : (this.finderPenaltyAddHistory(runX, runHistory), runColor || (result += this.finderPenaltyCountPatterns(runHistory) * _QrCode2.PENALTY_N3), runColor = this.modules[y][x], runX = 1);
        result += this.finderPenaltyTerminateAndCount(runColor, runX, runHistory) * _QrCode2.PENALTY_N3;
      }
      for (let x = 0; x < this.size; x++) {
        let runColor = !1, runY = 0, runHistory = [0, 0, 0, 0, 0, 0, 0];
        for (let y = 0; y < this.size; y++)
          this.modules[y][x] == runColor ? (runY++, runY == 5 ? result += _QrCode2.PENALTY_N1 : runY > 5 && result++) : (this.finderPenaltyAddHistory(runY, runHistory), runColor || (result += this.finderPenaltyCountPatterns(runHistory) * _QrCode2.PENALTY_N3), runColor = this.modules[y][x], runY = 1);
        result += this.finderPenaltyTerminateAndCount(runColor, runY, runHistory) * _QrCode2.PENALTY_N3;
      }
      for (let y = 0; y < this.size - 1; y++)
        for (let x = 0; x < this.size - 1; x++) {
          let color = this.modules[y][x];
          color == this.modules[y][x + 1] && color == this.modules[y + 1][x] && color == this.modules[y + 1][x + 1] && (result += _QrCode2.PENALTY_N2);
        }
      let dark = 0;
      for (let row of this.modules)
        dark = row.reduce((sum, color) => sum + (color ? 1 : 0), dark);
      let total = this.size * this.size, k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1;
      return assert(0 <= k && k <= 9), result += k * _QrCode2.PENALTY_N4, assert(0 <= result && result <= 2568888), result;
    }
    /*-- Private helper functions --*/
    // Returns an ascending list of positions of alignment patterns for this version number.
    // Each position is in the range [0,177), and are used on both the x and y axes.
    // This could be implemented as lookup table of 40 variable-length lists of integers.
    getAlignmentPatternPositions() {
      if (this.version == 1)
        return [];
      {
        let numAlign = Math.floor(this.version / 7) + 2, step = this.version == 32 ? 26 : Math.ceil((this.version * 4 + 4) / (numAlign * 2 - 2)) * 2, result = [6];
        for (let pos = this.size - 7; result.length < numAlign; pos -= step)
          result.splice(1, 0, pos);
        return result;
      }
    }
    // Returns the number of data bits that can be stored in a QR Code of the given version number, after
    // all function modules are excluded. This includes remainder bits, so it might not be a multiple of 8.
    // The result is in the range [208, 29648]. This could be implemented as a 40-entry lookup table.
    static getNumRawDataModules(ver) {
      if (ver < _QrCode2.MIN_VERSION || ver > _QrCode2.MAX_VERSION)
        throw new RangeError("Version number out of range");
      let result = (16 * ver + 128) * ver + 64;
      if (ver >= 2) {
        let numAlign = Math.floor(ver / 7) + 2;
        result -= (25 * numAlign - 10) * numAlign - 55, ver >= 7 && (result -= 36);
      }
      return assert(208 <= result && result <= 29648), result;
    }
    // Returns the number of 8-bit data (i.e. not error correction) codewords contained in any
    // QR Code of the given version number and error correction level, with remainder bits discarded.
    // This stateless pure function could be implemented as a (40*4)-cell lookup table.
    static getNumDataCodewords(ver, ecl) {
      return Math.floor(_QrCode2.getNumRawDataModules(ver) / 8) - _QrCode2.ECC_CODEWORDS_PER_BLOCK[ecl.ordinal][ver] * _QrCode2.NUM_ERROR_CORRECTION_BLOCKS[ecl.ordinal][ver];
    }
    // Returns a Reed-Solomon ECC generator polynomial for the given degree. This could be
    // implemented as a lookup table over all possible parameter values, instead of as an algorithm.
    static reedSolomonComputeDivisor(degree) {
      if (degree < 1 || degree > 255)
        throw new RangeError("Degree out of range");
      let result = [];
      for (let i = 0; i < degree - 1; i++)
        result.push(0);
      result.push(1);
      let root = 1;
      for (let i = 0; i < degree; i++) {
        for (let j = 0; j < result.length; j++)
          result[j] = _QrCode2.reedSolomonMultiply(result[j], root), j + 1 < result.length && (result[j] ^= result[j + 1]);
        root = _QrCode2.reedSolomonMultiply(root, 2);
      }
      return result;
    }
    // Returns the Reed-Solomon error correction codeword for the given data and divisor polynomials.
    static reedSolomonComputeRemainder(data, divisor) {
      let result = divisor.map((_) => 0);
      for (let b of data) {
        let factor = b ^ result.shift();
        result.push(0), divisor.forEach((coef, i) => result[i] ^= _QrCode2.reedSolomonMultiply(coef, factor));
      }
      return result;
    }
    // Returns the product of the two given field elements modulo GF(2^8/0x11D). The arguments and result
    // are unsigned 8-bit integers. This could be implemented as a lookup table of 256*256 entries of uint8.
    static reedSolomonMultiply(x, y) {
      if (x >>> 8 || y >>> 8)
        throw new RangeError("Byte out of range");
      let z = 0;
      for (let i = 7; i >= 0; i--)
        z = z << 1 ^ (z >>> 7) * 285, z ^= (y >>> i & 1) * x;
      return assert(z >>> 8 == 0), z;
    }
    // Can only be called immediately after a light run is added, and
    // returns either 0, 1, or 2. A helper function for getPenaltyScore().
    finderPenaltyCountPatterns(runHistory) {
      let n = runHistory[1];
      assert(n <= this.size * 3);
      let core = n > 0 && runHistory[2] == n && runHistory[3] == n * 3 && runHistory[4] == n && runHistory[5] == n;
      return (core && runHistory[0] >= n * 4 && runHistory[6] >= n ? 1 : 0) + (core && runHistory[6] >= n * 4 && runHistory[0] >= n ? 1 : 0);
    }
    // Must be called at the end of a line (row or column) of modules. A helper function for getPenaltyScore().
    finderPenaltyTerminateAndCount(currentRunColor, currentRunLength, runHistory) {
      return currentRunColor && (this.finderPenaltyAddHistory(currentRunLength, runHistory), currentRunLength = 0), currentRunLength += this.size, this.finderPenaltyAddHistory(currentRunLength, runHistory), this.finderPenaltyCountPatterns(runHistory);
    }
    // Pushes the given value to the front and drops the last value. A helper function for getPenaltyScore().
    finderPenaltyAddHistory(currentRunLength, runHistory) {
      runHistory[0] == 0 && (currentRunLength += this.size), runHistory.pop(), runHistory.unshift(currentRunLength);
    }
  };
  _QrCode.MIN_VERSION = 1, _QrCode.MAX_VERSION = 40, _QrCode.PENALTY_N1 = 3, _QrCode.PENALTY_N2 = 3, _QrCode.PENALTY_N3 = 40, _QrCode.PENALTY_N4 = 10, _QrCode.ECC_CODEWORDS_PER_BLOCK = [
    // Version: (note that index 0 is for padding, and is set to an illegal value)
    //0,  1,  2,  3,  4,  5,  6,  7,  8,  9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40    Error correction level
    [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    // Low
    [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
    // Medium
    [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    // Quartile
    [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30]
    // High
  ], _QrCode.NUM_ERROR_CORRECTION_BLOCKS = [
    // Version: (note that index 0 is for padding, and is set to an illegal value)
    //0, 1, 2, 3, 4, 5, 6, 7, 8, 9,10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40    Error correction level
    [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
    // Low
    [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
    // Medium
    [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
    // Quartile
    [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81]
    // High
  ];
  let QrCode = _QrCode;
  qrcodegen2.QrCode = _QrCode;
  function appendBits(val, len, bb) {
    if (len < 0 || len > 31 || val >>> len)
      throw new RangeError("Value out of range");
    for (let i = len - 1; i >= 0; i--)
      bb.push(val >>> i & 1);
  }
  function getBit(x, i) {
    return (x >>> i & 1) != 0;
  }
  function assert(cond) {
    if (!cond)
      throw new Error("Assertion error");
  }
  let _QrSegment = class _QrSegment2 {
    /*-- Constructor (low level) and fields --*/
    // Creates a new QR Code segment with the given attributes and data.
    // The character count (numChars) must agree with the mode and the bit buffer length,
    // but the constraint isn't checked. The given bit buffer is cloned and stored.
    constructor(mode, numChars, bitData) {
      if (this.mode = mode, this.numChars = numChars, this.bitData = bitData, numChars < 0)
        throw new RangeError("Invalid argument");
      this.bitData = bitData.slice();
    }
    /*-- Static factory functions (mid level) --*/
    // Returns a segment representing the given binary data encoded in
    // byte mode. All input byte arrays are acceptable. Any text string
    // can be converted to UTF-8 bytes and encoded as a byte mode segment.
    static makeBytes(data) {
      let bb = [];
      for (let b of data)
        appendBits(b, 8, bb);
      return new _QrSegment2(_QrSegment2.Mode.BYTE, data.length, bb);
    }
    // Returns a segment representing the given string of decimal digits encoded in numeric mode.
    static makeNumeric(digits) {
      if (!_QrSegment2.isNumeric(digits))
        throw new RangeError("String contains non-numeric characters");
      let bb = [];
      for (let i = 0; i < digits.length; ) {
        let n = Math.min(digits.length - i, 3);
        appendBits(parseInt(digits.substring(i, i + n), 10), n * 3 + 1, bb), i += n;
      }
      return new _QrSegment2(_QrSegment2.Mode.NUMERIC, digits.length, bb);
    }
    // Returns a segment representing the given text string encoded in alphanumeric mode.
    // The characters allowed are: 0 to 9, A to Z (uppercase only), space,
    // dollar, percent, asterisk, plus, hyphen, period, slash, colon.
    static makeAlphanumeric(text) {
      if (!_QrSegment2.isAlphanumeric(text))
        throw new RangeError("String contains unencodable characters in alphanumeric mode");
      let bb = [], i;
      for (i = 0; i + 2 <= text.length; i += 2) {
        let temp = _QrSegment2.ALPHANUMERIC_CHARSET.indexOf(text.charAt(i)) * 45;
        temp += _QrSegment2.ALPHANUMERIC_CHARSET.indexOf(text.charAt(i + 1)), appendBits(temp, 11, bb);
      }
      return i < text.length && appendBits(_QrSegment2.ALPHANUMERIC_CHARSET.indexOf(text.charAt(i)), 6, bb), new _QrSegment2(_QrSegment2.Mode.ALPHANUMERIC, text.length, bb);
    }
    // Returns a new mutable list of zero or more segments to represent the given Unicode text string.
    // The result may use various segment modes and switch modes to optimize the length of the bit stream.
    static makeSegments(text) {
      return text == "" ? [] : _QrSegment2.isNumeric(text) ? [_QrSegment2.makeNumeric(text)] : _QrSegment2.isAlphanumeric(text) ? [_QrSegment2.makeAlphanumeric(text)] : [_QrSegment2.makeBytes(_QrSegment2.toUtf8ByteArray(text))];
    }
    // Returns a segment representing an Extended Channel Interpretation
    // (ECI) designator with the given assignment value.
    static makeEci(assignVal) {
      let bb = [];
      if (assignVal < 0)
        throw new RangeError("ECI assignment value out of range");
      if (assignVal < 128)
        appendBits(assignVal, 8, bb);
      else if (assignVal < 16384)
        appendBits(2, 2, bb), appendBits(assignVal, 14, bb);
      else if (assignVal < 1e6)
        appendBits(6, 3, bb), appendBits(assignVal, 21, bb);
      else
        throw new RangeError("ECI assignment value out of range");
      return new _QrSegment2(_QrSegment2.Mode.ECI, 0, bb);
    }
    // Tests whether the given string can be encoded as a segment in numeric mode.
    // A string is encodable iff each character is in the range 0 to 9.
    static isNumeric(text) {
      return _QrSegment2.NUMERIC_REGEX.test(text);
    }
    // Tests whether the given string can be encoded as a segment in alphanumeric mode.
    // A string is encodable iff each character is in the following set: 0 to 9, A to Z
    // (uppercase only), space, dollar, percent, asterisk, plus, hyphen, period, slash, colon.
    static isAlphanumeric(text) {
      return _QrSegment2.ALPHANUMERIC_REGEX.test(text);
    }
    /*-- Methods --*/
    // Returns a new copy of the data bits of this segment.
    getData() {
      return this.bitData.slice();
    }
    // (Package-private) Calculates and returns the number of bits needed to encode the given segments at
    // the given version. The result is infinity if a segment has too many characters to fit its length field.
    static getTotalBits(segs, version) {
      let result = 0;
      for (let seg of segs) {
        let ccbits = seg.mode.numCharCountBits(version);
        if (seg.numChars >= 1 << ccbits)
          return 1 / 0;
        result += 4 + ccbits + seg.bitData.length;
      }
      return result;
    }
    // Returns a new array of bytes representing the given string encoded in UTF-8.
    static toUtf8ByteArray(str) {
      str = encodeURI(str);
      let result = [];
      for (let i = 0; i < str.length; i++)
        str.charAt(i) != "%" ? result.push(str.charCodeAt(i)) : (result.push(parseInt(str.substring(i + 1, i + 3), 16)), i += 2);
      return result;
    }
  };
  _QrSegment.NUMERIC_REGEX = /^[0-9]*$/, _QrSegment.ALPHANUMERIC_REGEX = /^[A-Z0-9 $%*+.\/:-]*$/, _QrSegment.ALPHANUMERIC_CHARSET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:";
  let QrSegment = _QrSegment;
  qrcodegen2.QrSegment = _QrSegment;
})(qrcodegen || (qrcodegen = {}));
((qrcodegen2) => {
  let QrCode;
  ((QrCode2) => {
    let _Ecc = class {
      // The QR Code can tolerate about 30% erroneous codewords
      /*-- Constructor and fields --*/
      constructor(ordinal, formatBits) {
        this.ordinal = ordinal, this.formatBits = formatBits;
      }
    };
    _Ecc.LOW = new _Ecc(0, 1), _Ecc.MEDIUM = new _Ecc(1, 0), _Ecc.QUARTILE = new _Ecc(2, 3), _Ecc.HIGH = new _Ecc(3, 2);
    let Ecc = _Ecc;
    QrCode2.Ecc = _Ecc;
  })(QrCode = qrcodegen2.QrCode || (qrcodegen2.QrCode = {}));
})(qrcodegen || (qrcodegen = {}));
((qrcodegen2) => {
  let QrSegment;
  ((QrSegment2) => {
    let _Mode = class {
      /*-- Constructor and fields --*/
      constructor(modeBits, numBitsCharCount) {
        this.modeBits = modeBits, this.numBitsCharCount = numBitsCharCount;
      }
      /*-- Method --*/
      // (Package-private) Returns the bit width of the character count field for a segment in
      // this mode in a QR Code at the given version number. The result is in the range [0, 16].
      numCharCountBits(ver) {
        return this.numBitsCharCount[Math.floor((ver + 7) / 17)];
      }
    };
    _Mode.NUMERIC = new _Mode(1, [10, 12, 14]), _Mode.ALPHANUMERIC = new _Mode(2, [9, 11, 13]), _Mode.BYTE = new _Mode(4, [8, 16, 16]), _Mode.KANJI = new _Mode(8, [8, 10, 12]), _Mode.ECI = new _Mode(7, [0, 0, 0]);
    let Mode = _Mode;
    QrSegment2.Mode = _Mode;
  })(QrSegment = qrcodegen2.QrSegment || (qrcodegen2.QrSegment = {}));
})(qrcodegen || (qrcodegen = {}));
var qrcodegen_default = qrcodegen;
var ERROR_LEVEL_MAP = {
  L: qrcodegen_default.QrCode.Ecc.LOW,
  M: qrcodegen_default.QrCode.Ecc.MEDIUM,
  Q: qrcodegen_default.QrCode.Ecc.QUARTILE,
  H: qrcodegen_default.QrCode.Ecc.HIGH
}, DEFAULT_SIZE = 128, DEFAULT_LEVEL = "L", DEFAULT_BGCOLOR = "#FFFFFF", DEFAULT_FGCOLOR = "#000000", DEFAULT_INCLUDEMARGIN = !1, DEFAULT_MINVERSION = 1, SPEC_MARGIN_SIZE = 4, DEFAULT_MARGIN_SIZE = 0, DEFAULT_IMG_SCALE = 0.1;
function generatePath(modules, margin = 0) {
  let ops = [];
  return modules.forEach(function(row, y) {
    let start = null;
    row.forEach(function(cell, x) {
      if (!cell && start !== null) {
        ops.push(
          "M".concat(start + margin, " ").concat(y + margin, "h").concat(x - start, "v1H").concat(start + margin, "z")
        ), start = null;
        return;
      }
      if (x === row.length - 1) {
        if (!cell)
          return;
        start === null ? ops.push("M".concat(x + margin, ",").concat(y + margin, " h1v1H").concat(x + margin, "z")) : ops.push(
          "M".concat(start + margin, ",").concat(y + margin, " h").concat(x + 1 - start, "v1H").concat(start + margin, "z")
        );
        return;
      }
      cell && start === null && (start = x);
    });
  }), ops.join("");
}
function excavateModules(modules, excavation) {
  return modules.slice().map((row, y) => y < excavation.y || y >= excavation.y + excavation.h ? row : row.map((cell, x) => x < excavation.x || x >= excavation.x + excavation.w ? cell : !1));
}
function getImageSettings(cells, size, margin, imageSettings) {
  if (imageSettings == null)
    return null;
  let numCells = cells.length + margin * 2, defaultSize = Math.floor(size * DEFAULT_IMG_SCALE), scale = numCells / size, w = (imageSettings.width || defaultSize) * scale, h2 = (imageSettings.height || defaultSize) * scale, x = imageSettings.x == null ? cells.length / 2 - w / 2 : imageSettings.x * scale, y = imageSettings.y == null ? cells.length / 2 - h2 / 2 : imageSettings.y * scale, opacity = imageSettings.opacity == null ? 1 : imageSettings.opacity, excavation = null;
  if (imageSettings.excavate) {
    let floorX = Math.floor(x), floorY = Math.floor(y), ceilW = Math.ceil(w + x - floorX), ceilH = Math.ceil(h2 + y - floorY);
    excavation = { x: floorX, y: floorY, w: ceilW, h: ceilH };
  }
  let crossOrigin = imageSettings.crossOrigin;
  return { x, y, h: h2, w, excavation, opacity, crossOrigin };
}
function getMarginSize(includeMargin, marginSize) {
  return marginSize != null ? Math.max(Math.floor(marginSize), 0) : includeMargin ? SPEC_MARGIN_SIZE : DEFAULT_MARGIN_SIZE;
}
function useQRCode({
  value,
  level,
  minVersion,
  includeMargin,
  marginSize,
  imageSettings,
  size,
  boostLevel
}) {
  let qrcode = import_react.default.useMemo(() => {
    let segments = (Array.isArray(value) ? value : [value]).reduce((accum, v) => (accum.push(...qrcodegen_default.QrSegment.makeSegments(v)), accum), []);
    return qrcodegen_default.QrCode.encodeSegments(
      segments,
      ERROR_LEVEL_MAP[level],
      minVersion,
      void 0,
      void 0,
      boostLevel
    );
  }, [value, level, minVersion, boostLevel]), { cells, margin, numCells, calculatedImageSettings } = import_react.default.useMemo(() => {
    let cells2 = qrcode.getModules(), margin2 = getMarginSize(includeMargin, marginSize), numCells2 = cells2.length + margin2 * 2, calculatedImageSettings2 = getImageSettings(
      cells2,
      size,
      margin2,
      imageSettings
    );
    return {
      cells: cells2,
      margin: margin2,
      numCells: numCells2,
      calculatedImageSettings: calculatedImageSettings2
    };
  }, [qrcode, size, imageSettings, includeMargin, marginSize]);
  return {
    qrcode,
    margin,
    cells,
    numCells,
    calculatedImageSettings
  };
}
var SUPPORTS_PATH2D = (function() {
  try {
    new Path2D().addPath(new Path2D());
  } catch {
    return !1;
  }
  return !0;
})(), QRCodeCanvas = import_react.default.forwardRef(
  function(props, forwardedRef) {
    let _a2 = props, {
      value,
      size = DEFAULT_SIZE,
      level = DEFAULT_LEVEL,
      bgColor = DEFAULT_BGCOLOR,
      fgColor = DEFAULT_FGCOLOR,
      includeMargin = DEFAULT_INCLUDEMARGIN,
      minVersion = DEFAULT_MINVERSION,
      boostLevel,
      marginSize,
      imageSettings
    } = _a2, _b = __objRest(_a2, [
      "value",
      "size",
      "level",
      "bgColor",
      "fgColor",
      "includeMargin",
      "minVersion",
      "boostLevel",
      "marginSize",
      "imageSettings"
    ]), { style } = _b, otherProps = __objRest(_b, ["style"]), imgSrc = imageSettings?.src, _canvas = import_react.default.useRef(null), _image = import_react.default.useRef(null), setCanvasRef = import_react.default.useCallback(
      (node) => {
        _canvas.current = node, typeof forwardedRef == "function" ? forwardedRef(node) : forwardedRef && (forwardedRef.current = node);
      },
      [forwardedRef]
    ), [isImgLoaded, setIsImageLoaded] = import_react.default.useState(!1), { margin, cells, numCells, calculatedImageSettings } = useQRCode({
      value,
      level,
      minVersion,
      boostLevel,
      includeMargin,
      marginSize,
      imageSettings,
      size
    });
    import_react.default.useEffect(() => {
      if (_canvas.current != null) {
        let canvas = _canvas.current, ctx = canvas.getContext("2d");
        if (!ctx)
          return;
        let cellsToDraw = cells, image = _image.current, haveImageToRender = calculatedImageSettings != null && image !== null && image.complete && image.naturalHeight !== 0 && image.naturalWidth !== 0;
        haveImageToRender && calculatedImageSettings.excavation != null && (cellsToDraw = excavateModules(
          cells,
          calculatedImageSettings.excavation
        ));
        let pixelRatio = window.devicePixelRatio || 1;
        canvas.height = canvas.width = size * pixelRatio;
        let scale = size / numCells * pixelRatio;
        ctx.scale(scale, scale), ctx.fillStyle = bgColor, ctx.fillRect(0, 0, numCells, numCells), ctx.fillStyle = fgColor, SUPPORTS_PATH2D ? ctx.fill(new Path2D(generatePath(cellsToDraw, margin))) : cells.forEach(function(row, rdx) {
          row.forEach(function(cell, cdx) {
            cell && ctx.fillRect(cdx + margin, rdx + margin, 1, 1);
          });
        }), calculatedImageSettings && (ctx.globalAlpha = calculatedImageSettings.opacity), haveImageToRender && ctx.drawImage(
          image,
          calculatedImageSettings.x + margin,
          calculatedImageSettings.y + margin,
          calculatedImageSettings.w,
          calculatedImageSettings.h
        );
      }
    }), import_react.default.useEffect(() => {
      setIsImageLoaded(!1);
    }, [imgSrc]);
    let canvasStyle = __spreadValues({ height: size, width: size }, style), img = null;
    return imgSrc != null && (img = /* @__PURE__ */ import_react.default.createElement(
      "img",
      {
        src: imgSrc,
        key: imgSrc,
        style: { display: "none" },
        onLoad: () => {
          setIsImageLoaded(!0);
        },
        ref: _image,
        crossOrigin: calculatedImageSettings?.crossOrigin
      }
    )), /* @__PURE__ */ import_react.default.createElement(import_react.default.Fragment, null, /* @__PURE__ */ import_react.default.createElement(
      "canvas",
      __spreadValues({
        style: canvasStyle,
        height: size,
        width: size,
        ref: setCanvasRef,
        role: "img"
      }, otherProps)
    ), img);
  }
);
QRCodeCanvas.displayName = "QRCodeCanvas";
var QRCodeSVG = import_react.default.forwardRef(
  function(props, forwardedRef) {
    let _a2 = props, {
      value,
      size = DEFAULT_SIZE,
      level = DEFAULT_LEVEL,
      bgColor = DEFAULT_BGCOLOR,
      fgColor = DEFAULT_FGCOLOR,
      includeMargin = DEFAULT_INCLUDEMARGIN,
      minVersion = DEFAULT_MINVERSION,
      boostLevel,
      title,
      marginSize,
      imageSettings
    } = _a2, otherProps = __objRest(_a2, [
      "value",
      "size",
      "level",
      "bgColor",
      "fgColor",
      "includeMargin",
      "minVersion",
      "boostLevel",
      "title",
      "marginSize",
      "imageSettings"
    ]), { margin, cells, numCells, calculatedImageSettings } = useQRCode({
      value,
      level,
      minVersion,
      boostLevel,
      includeMargin,
      marginSize,
      imageSettings,
      size
    }), cellsToDraw = cells, image = null;
    imageSettings != null && calculatedImageSettings != null && (calculatedImageSettings.excavation != null && (cellsToDraw = excavateModules(
      cells,
      calculatedImageSettings.excavation
    )), image = /* @__PURE__ */ import_react.default.createElement(
      "image",
      {
        href: imageSettings.src,
        height: calculatedImageSettings.h,
        width: calculatedImageSettings.w,
        x: calculatedImageSettings.x + margin,
        y: calculatedImageSettings.y + margin,
        preserveAspectRatio: "none",
        opacity: calculatedImageSettings.opacity,
        crossOrigin: calculatedImageSettings.crossOrigin
      }
    ));
    let fgPath = generatePath(cellsToDraw, margin);
    return /* @__PURE__ */ import_react.default.createElement(
      "svg",
      __spreadValues({
        height: size,
        width: size,
        viewBox: "0 0 ".concat(numCells, " ").concat(numCells),
        ref: forwardedRef,
        role: "img"
      }, otherProps),
      !!title && /* @__PURE__ */ import_react.default.createElement("title", null, title),
      /* @__PURE__ */ import_react.default.createElement(
        "path",
        {
          fill: bgColor,
          d: "M0,0 h".concat(numCells, "v").concat(numCells, "H0z"),
          shapeRendering: "crispEdges"
        }
      ),
      /* @__PURE__ */ import_react.default.createElement("path", { fill: fgColor, d: fgPath, shapeRendering: "crispEdges" }),
      image
    );
  }
);
QRCodeSVG.displayName = "QRCodeSVG";

// node_modules/@radix-ui/react-primitive/dist/index.mjs
var React4 = __toESM(require("react"), 1), ReactDOM = __toESM(require("react-dom"), 1);

// node_modules/@radix-ui/react-slot/dist/index.mjs
var React3 = __toESM(require("react"), 1);

// node_modules/@radix-ui/react-compose-refs/dist/index.mjs
var React2 = __toESM(require("react"), 1), __defProp3 = Object.defineProperty, __name = (target, value) => __defProp3(target, "name", { value, configurable: !0 });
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
  return React2.useCallback(composeRefs(...refs), refs);
}
__name(useComposedRefs, "useComposedRefs");

// node_modules/@radix-ui/react-slot/dist/index.mjs
var __defProp4 = Object.defineProperty, __name2 = (target, value) => __defProp4(target, "name", { value, configurable: !0 });
// @__NO_SIDE_EFFECTS__
function createSlot(ownerName) {
  let Slot2 = React3.forwardRef((props, forwardedRef) => {
    let { children, ...slotProps } = props, slottableElement = null, hasSlottable = !1, newChildren = [];
    isLazyComponent(children) && typeof use == "function" && (children = use(children._payload)), React3.Children.forEach(children, (maybeSlottable) => {
      if (isSlottable(maybeSlottable)) {
        hasSlottable = !0;
        let slottable = maybeSlottable, child = "child" in slottable.props ? slottable.props.child : slottable.props.children;
        isLazyComponent(child) && typeof use == "function" && (child = use(child._payload)), slottableElement = getSlottableElementFromSlottable(slottable, child), newChildren.push(slottableElement?.props?.children);
      } else
        newChildren.push(maybeSlottable);
    }), slottableElement ? slottableElement = React3.cloneElement(slottableElement, void 0, newChildren) : (
      // A `Slottable` was found but it didn't resolve to a single element (e.g.
      // it wrapped multiple elements, text, or a render-prop `child` that
      // wasn't an element). Don't fall back to treating the `Slottable` wrapper
      // itself as the slot target — throw a descriptive error below instead.
      !hasSlottable && React3.Children.count(children) === 1 && React3.isValidElement(children) && (slottableElement = children)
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
    return slottableElement.type !== React3.Fragment && (mergedProps.ref = forwardedRef ? composedRef : slottableElementRef), React3.cloneElement(slottableElement, mergedProps);
  });
  return Slot2.displayName = "".concat(ownerName, ".Slot"), Slot2;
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
    return React3.isValidElement(child2) ? React3.cloneElement(child2, void 0, slottable.props.children(child2.props.children)) : null;
  }
  return React3.isValidElement(child) ? child : null;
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
  return React3.isValidElement(child) && typeof child.type == "function" && "__radixId" in child.type && child.type.__radixId === SLOTTABLE_IDENTIFIER;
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
var createSlotError = /* @__PURE__ */ __name2((ownerName) => "".concat(ownerName, " failed to slot onto its children. Expected a single React element child or `Slottable`."), "createSlotError"), createSlottableError = /* @__PURE__ */ __name2((ownerName) => "".concat(ownerName, " failed to slot onto its `Slottable`. Expected `Slottable` to receive a single React element child."), "createSlottableError"), use = React3[" use ".trim().toString()];

// node_modules/@radix-ui/react-primitive/dist/index.mjs
var import_jsx_runtime = require("react/jsx-runtime"), __defProp5 = Object.defineProperty, __name3 = (target, value) => __defProp5(target, "name", { value, configurable: !0 }), NODES = [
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
  let Slot2 = createSlot("Primitive.".concat(node)), Node2 = React4.forwardRef((props, forwardedRef) => {
    let { asChild, ...primitiveProps } = props, Comp = asChild ? Slot2 : node;
    return typeof window < "u" && (window[/* @__PURE__ */ Symbol.for("radix-ui")] = !0), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Comp, { ...primitiveProps, ref: forwardedRef });
  });
  return Node2.displayName = "Primitive.".concat(node), { ...primitive, [node]: Node2 };
}, {});
function dispatchDiscreteCustomEvent(target, event) {
  target && ReactDOM.flushSync(() => target.dispatchEvent(event));
}
__name3(dispatchDiscreteCustomEvent, "dispatchDiscreteCustomEvent");

// node_modules/@radix-ui/react-context/dist/index.mjs
var React5 = __toESM(require("react"), 1), import_jsx_runtime2 = require("react/jsx-runtime"), __defProp6 = Object.defineProperty, __name4 = (target, value) => __defProp6(target, "name", { value, configurable: !0 });
// @__NO_SIDE_EFFECTS__
function createContext2(rootComponentName, defaultContext) {
  let Context = React5.createContext(defaultContext);
  Context.displayName = rootComponentName + "Context";
  let Provider = /* @__PURE__ */ __name4((props) => {
    let { children, ...context } = props, value = React5.useMemo(() => context, Object.values(context));
    return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(Context.Provider, { value, children });
  }, "Provider");
  Provider.displayName = rootComponentName + "Provider";
  function useContext22(consumerName, options2 = {}) {
    let { optional = !1 } = options2, context = React5.useContext(Context);
    if (context) return context;
    if (defaultContext !== void 0) return defaultContext;
    if (!optional)
      throw new Error("`".concat(consumerName, "` must be used within `").concat(rootComponentName, "`"));
  }
  return __name4(useContext22, "useContext"), [Provider, useContext22];
}
__name4(createContext2, "createContext");
// @__NO_SIDE_EFFECTS__
function createContextScope(scopeName, createContextScopeDeps = []) {
  let defaultContexts = [];
  function createContext32(rootComponentName, defaultContext) {
    let BaseContext = React5.createContext(defaultContext);
    BaseContext.displayName = rootComponentName + "Context";
    let index = defaultContexts.length;
    defaultContexts = [...defaultContexts, defaultContext];
    let Provider = /* @__PURE__ */ __name4((props) => {
      let { scope, children, ...context } = props, Context = scope?.[scopeName]?.[index] || BaseContext, value = React5.useMemo(() => context, Object.values(context));
      return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(Context.Provider, { value, children });
    }, "Provider");
    Provider.displayName = rootComponentName + "Provider";
    function useContext22(consumerName, scope, options2 = {}) {
      let { optional = !1 } = options2, Context = scope?.[scopeName]?.[index] || BaseContext, context = React5.useContext(Context);
      if (context) return context;
      if (defaultContext !== void 0) return defaultContext;
      if (!optional)
        throw new Error("`".concat(consumerName, "` must be used within `").concat(rootComponentName, "`"));
    }
    return __name4(useContext22, "useContext"), [Provider, useContext22];
  }
  __name4(createContext32, "createContext");
  let createScope = /* @__PURE__ */ __name4(() => {
    let scopeContexts = defaultContexts.map((defaultContext) => React5.createContext(defaultContext));
    return /* @__PURE__ */ __name4(function(scope) {
      let contexts = scope?.[scopeName] || scopeContexts;
      return React5.useMemo(
        () => ({ ["__scope".concat(scopeName)]: { ...scope, [scopeName]: contexts } }),
        [scope, contexts]
      );
    }, "useScope");
  }, "createScope");
  return createScope.scopeName = scopeName, [createContext32, composeContextScopes(createScope, ...createContextScopeDeps)];
}
__name4(createContextScope, "createContextScope");
function composeContextScopes(...scopes) {
  let baseScope = scopes[0];
  if (scopes.length === 1) return baseScope;
  let createScope = /* @__PURE__ */ __name4(() => {
    let scopeHooks = scopes.map((createScope2) => ({
      useScope: createScope2(),
      scopeName: createScope2.scopeName
    }));
    return /* @__PURE__ */ __name4(function(overrideScopes) {
      let nextScopes = scopeHooks.reduce((nextScopes2, { useScope, scopeName }) => {
        let currentScope = useScope(overrideScopes)["__scope".concat(scopeName)];
        return { ...nextScopes2, ...currentScope };
      }, {});
      return React5.useMemo(() => ({ ["__scope".concat(baseScope.scopeName)]: nextScopes }), [nextScopes]);
    }, "useComposedScopes");
  }, "createScope");
  return createScope.scopeName = baseScope.scopeName, createScope;
}
__name4(composeContextScopes, "composeContextScopes");

// node_modules/@radix-ui/primitive/dist/index.mjs
var __defProp7 = Object.defineProperty, __name5 = (target, value) => __defProp7(target, "name", { value, configurable: !0 }), canUseDOM = !!(typeof window < "u" && window.document && window.document.createElement);
function composeEventHandlers(originalEventHandler, ourEventHandler, { checkForDefaultPrevented = !0 } = {}) {
  return /* @__PURE__ */ __name5(function(event) {
    if (originalEventHandler?.(event), checkForDefaultPrevented === !1 || !event || !event.defaultPrevented)
      return ourEventHandler?.(event);
  }, "handleEvent");
}
__name5(composeEventHandlers, "composeEventHandlers");
function getOwnerWindow(element) {
  if (!canUseDOM)
    throw new Error("Cannot access window outside of the DOM");
  return element?.ownerDocument?.defaultView ?? window;
}
__name5(getOwnerWindow, "getOwnerWindow");
function getOwnerDocument(element) {
  if (!canUseDOM)
    throw new Error("Cannot access document outside of the DOM");
  return element?.ownerDocument ?? document;
}
__name5(getOwnerDocument, "getOwnerDocument");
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
__name5(getActiveElement, "getActiveElement");
function isFrame(element) {
  return element.tagName === "IFRAME";
}
__name5(isFrame, "isFrame");

// node_modules/@radix-ui/react-use-controllable-state/dist/index.mjs
var React8 = __toESM(require("react"), 1);

// node_modules/@radix-ui/primitive/dist/internal/is-development.false.mjs
var IS_DEVELOPMENT = !1;

// node_modules/@radix-ui/react-use-layout-effect/dist/index.mjs
var React6 = __toESM(require("react"), 1), useLayoutEffect2 = globalThis?.document ? React6.useLayoutEffect : () => {
};

// node_modules/@radix-ui/react-use-controllable-state/dist/index.mjs
var React22 = __toESM(require("react"), 1);

// node_modules/@radix-ui/react-use-effect-event/dist/index.mjs
var React7 = __toESM(require("react"), 1), __defProp8 = Object.defineProperty, __name6 = (target, value) => __defProp8(target, "name", { value, configurable: !0 }), useReactEffectEvent = React7[" useEffectEvent ".trim().toString()], useReactInsertionEffect = React7[" useInsertionEffect ".trim().toString()];
function useEffectEvent(callback) {
  if (typeof useReactEffectEvent == "function")
    return useReactEffectEvent(callback);
  let ref = React7.useRef(() => {
    throw new Error("Cannot call an event handler while rendering.");
  });
  return typeof useReactInsertionEffect == "function" ? useReactInsertionEffect(() => {
    ref.current = callback;
  }) : useLayoutEffect2(() => {
    ref.current = callback;
  }), React7.useMemo(() => ((...args) => ref.current?.(...args)), []);
}
__name6(useEffectEvent, "useEffectEvent");

// node_modules/@radix-ui/react-use-controllable-state/dist/index.mjs
var __defProp9 = Object.defineProperty, __name7 = (target, value) => __defProp9(target, "name", { value, configurable: !0 }), useInsertionEffect = React8[" useInsertionEffect ".trim().toString()] || useLayoutEffect2;
function useControllableState({
  prop,
  defaultProp,
  onChange = /* @__PURE__ */ __name7(() => {
  }, "onChange"),
  caller
}) {
  let [uncontrolledProp, setUncontrolledProp, onChangeRef] = useUncontrolledState({
    defaultProp,
    onChange
  }), isControlled = prop !== void 0, value = isControlled ? prop : uncontrolledProp;
  if (IS_DEVELOPMENT) {
    let isControlledRef = React8.useRef(prop !== void 0);
    React8.useEffect(() => {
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
  let setValue = React8.useCallback(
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
__name7(useControllableState, "useControllableState");
function useUncontrolledState({
  defaultProp,
  onChange
}) {
  let [value, setValue] = React8.useState(defaultProp), prevValueRef = React8.useRef(value), onChangeRef = React8.useRef(onChange);
  return useInsertionEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]), React8.useEffect(() => {
    prevValueRef.current !== value && (onChangeRef.current?.(value), prevValueRef.current = value);
  }, [value, prevValueRef]), [value, setValue, onChangeRef];
}
__name7(useUncontrolledState, "useUncontrolledState");
function isFunction(value) {
  return typeof value == "function";
}
__name7(isFunction, "isFunction");
var SYNC_STATE = /* @__PURE__ */ Symbol("RADIX:SYNC_STATE");
function useControllableStateReducer(reducer, userArgs, initialArg, init) {
  let { prop: controlledState, defaultProp, onChange: onChangeProp, caller } = userArgs, isControlled = controlledState !== void 0, onChange = useEffectEvent(onChangeProp);
  if (IS_DEVELOPMENT) {
    let isControlledRef = React22.useRef(controlledState !== void 0);
    React22.useEffect(() => {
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
  let [internalState, dispatch] = React22.useReducer(
    (state2, action) => {
      if (action.type === SYNC_STATE)
        return { ...state2, state: action.state };
      let next = reducer(state2, action);
      return isControlled && !Object.is(next.state, state2.state) && onChange(next.state), next;
    },
    ...args
  ), uncontrolledState = internalState.state, prevValueRef = React22.useRef(uncontrolledState);
  React22.useEffect(() => {
    prevValueRef.current !== uncontrolledState && (prevValueRef.current = uncontrolledState, isControlled || onChange(uncontrolledState));
  }, [uncontrolledState, prevValueRef, isControlled]);
  let state = React22.useMemo(() => controlledState !== void 0 ? { ...internalState, state: controlledState } : internalState, [internalState, controlledState]);
  return React22.useEffect(() => {
    isControlled && !Object.is(controlledState, internalState.state) && dispatch({ type: SYNC_STATE, state: controlledState });
  }, [controlledState, internalState.state, isControlled]), [state, dispatch];
}
__name7(useControllableStateReducer, "useControllableStateReducer");

// node_modules/@radix-ui/react-presence/dist/index.mjs
var React23 = __toESM(require("react"), 1);
var React9 = __toESM(require("react"), 1), __defProp10 = Object.defineProperty, __name8 = (target, value) => __defProp10(target, "name", { value, configurable: !0 });
function useStateMachine(initialState, machine) {
  return React9.useReducer((state, event) => machine[state][event] ?? state, initialState);
}
__name8(useStateMachine, "useStateMachine");
var Presence = /* @__PURE__ */ __name8((props) => {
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
      let timeoutId, ownerWindow = node.ownerDocument.defaultView ?? window, handleAnimationEnd = /* @__PURE__ */ __name8((event) => {
        let isCurrentAnimation = getAnimationName(stylesRef.current).includes(CSS.escape(event.animationName));
        if (event.target === node && isCurrentAnimation && (send("ANIMATION_END"), !prevPresentRef.current)) {
          let currentFillMode = node.style.animationFillMode;
          node.style.animationFillMode = "forwards", timeoutId = ownerWindow.setTimeout(() => {
            node.style.animationFillMode === "forwards" && (node.style.animationFillMode = currentFillMode);
          });
        }
      }, "handleAnimationEnd"), handleAnimationStart = /* @__PURE__ */ __name8((event) => {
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
__name8(usePresence, "usePresence");
function setRef2(ref, value) {
  if (typeof ref == "function")
    return ref(value);
  ref != null && (ref.current = value);
}
__name8(setRef2, "setRef");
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
__name8(useStableComposedRefs, "useStableComposedRefs");
function getAnimationName(styles) {
  return styles?.animationName || "none";
}
__name8(getAnimationName, "getAnimationName");
function getElementRef2(element) {
  let getter = Object.getOwnPropertyDescriptor(element.props, "ref")?.get, mayWarn = getter && "isReactWarning" in getter && getter.isReactWarning;
  return mayWarn ? element.ref : (getter = Object.getOwnPropertyDescriptor(element, "ref")?.get, mayWarn = getter && "isReactWarning" in getter && getter.isReactWarning, mayWarn ? element.props.ref : element.props.ref || element.ref);
}
__name8(getElementRef2, "getElementRef");

// node_modules/@radix-ui/react-id/dist/index.mjs
var React10 = __toESM(require("react"), 1);
var __defProp11 = Object.defineProperty, __name9 = (target, value) => __defProp11(target, "name", { value, configurable: !0 }), useReactId = React10[" useId ".trim().toString()] || (() => {
}), count = 0;
function useId(deterministicId) {
  let [id, setId] = React10.useState(useReactId());
  return useLayoutEffect2(() => {
    deterministicId || setId((reactId) => reactId ?? String(count++));
  }, [deterministicId]), deterministicId || (id ? "radix-".concat(id) : "");
}
__name9(useId, "useId");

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
var React25 = __toESM(require("react"), 1);

// node_modules/@radix-ui/react-dismissable-layer/dist/index.mjs
var React12 = __toESM(require("react"), 1);

// node_modules/@radix-ui/react-use-callback-ref/dist/index.mjs
var React11 = __toESM(require("react"), 1), __defProp12 = Object.defineProperty, __name10 = (target, value) => __defProp12(target, "name", { value, configurable: !0 });
function useCallbackRef(callback) {
  let callbackRef = React11.useRef(callback);
  return React11.useEffect(() => {
    callbackRef.current = callback;
  }), React11.useMemo(() => ((...args) => callbackRef.current?.(...args)), []);
}
__name10(useCallbackRef, "useCallbackRef");

// node_modules/@radix-ui/react-dismissable-layer/dist/index.mjs
var import_jsx_runtime3 = require("react/jsx-runtime"), __defProp13 = Object.defineProperty, __name11 = (target, value) => __defProp13(target, "name", { value, configurable: !0 }), CONTEXT_UPDATE = "dismissableLayer.update", POINTER_DOWN_OUTSIDE = "dismissableLayer.pointerDownOutside", FOCUS_OUTSIDE = "dismissableLayer.focusOutside", originalBodyPointerEvents, DismissableLayerContext = React12.createContext({
  layers: /* @__PURE__ */ new Set(),
  layersWithOutsidePointerEventsDisabled: /* @__PURE__ */ new Set(),
  branches: /* @__PURE__ */ new Set(),
  // Outside elements that belong to a layer's own dismiss affordance (eg, a
  // dialog overlay). Pressing them should dismiss the layer regardless of
  // whether or not they stop propagation.
  //
  // See https://github.com/radix-ui/primitives/issues/3346
  dismissableSurfaces: /* @__PURE__ */ new Set()
}), DismissableLayer = /* @__PURE__ */ React12.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name11(function(props, forwardedRef) {
    let {
      disableOutsidePointerEvents = !1,
      deferPointerDownOutside = !1,
      onEscapeKeyDown,
      onPointerDownOutside,
      onFocusOutside,
      onInteractOutside,
      onDismiss,
      ...layerProps
    } = props, context = React12.useContext(DismissableLayerContext), [node, setNode] = React12.useState(null), ownerDocument = node?.ownerDocument ?? globalThis?.document, [, force] = React12.useState({}), composedRefs = useComposedRefs(forwardedRef, setNode), layers = Array.from(context.layers), [highestLayerWithOutsidePointerEventsDisabled] = [
      ...context.layersWithOutsidePointerEventsDisabled
    ].slice(-1), highestLayerWithOutsidePointerEventsDisabledIndex = highestLayerWithOutsidePointerEventsDisabled ? layers.indexOf(highestLayerWithOutsidePointerEventsDisabled) : -1, index = node ? layers.indexOf(node) : -1, isBodyPointerEventsDisabled = context.layersWithOutsidePointerEventsDisabled.size > 0, isPointerEventsEnabled = index >= highestLayerWithOutsidePointerEventsDisabledIndex, isDeferredPointerDownOutsideRef = React12.useRef(!1), pointerDownOutside = usePointerDownOutside(
      (event) => {
        onPointerDownOutside?.(event), onInteractOutside?.(event), event.defaultPrevented || onDismiss?.();
      },
      {
        ownerDocument,
        deferPointerDownOutside,
        isDeferredPointerDownOutsideRef,
        dismissableSurfaces: context.dismissableSurfaces,
        shouldHandlePointerDownOutside: React12.useCallback(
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
    }, ownerDocument), isHighestLayer = node ? index === layers.length - 1 : !1, handleKeyDown = useCallbackRef((event) => {
      event.key === "Escape" && (onEscapeKeyDown?.(event), !event.defaultPrevented && onDismiss && (event.preventDefault(), onDismiss()));
    });
    return React12.useEffect(() => {
      if (isHighestLayer)
        return ownerDocument.addEventListener("keydown", handleKeyDown, { capture: !0 }), () => ownerDocument.removeEventListener("keydown", handleKeyDown, { capture: !0 });
    }, [ownerDocument, isHighestLayer, handleKeyDown]), React12.useEffect(() => {
      if (node)
        return disableOutsidePointerEvents && (context.layersWithOutsidePointerEventsDisabled.size === 0 && (originalBodyPointerEvents = ownerDocument.body.style.pointerEvents, ownerDocument.body.style.pointerEvents = "none"), context.layersWithOutsidePointerEventsDisabled.add(node)), context.layers.add(node), dispatchUpdate(), () => {
          disableOutsidePointerEvents && (context.layersWithOutsidePointerEventsDisabled.delete(node), context.layersWithOutsidePointerEventsDisabled.size === 0 && (ownerDocument.body.style.pointerEvents = originalBodyPointerEvents));
        };
    }, [node, ownerDocument, disableOutsidePointerEvents, context]), React12.useEffect(() => () => {
      node && (context.layers.delete(node), context.layersWithOutsidePointerEventsDisabled.delete(node), dispatchUpdate());
    }, [node, context]), React12.useEffect(() => {
      let handleUpdate = /* @__PURE__ */ __name11(() => force({}), "handleUpdate");
      return document.addEventListener(CONTEXT_UPDATE, handleUpdate), () => document.removeEventListener(CONTEXT_UPDATE, handleUpdate);
    }, []), /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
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
  let context = React12.useContext(DismissableLayerContext), [node, setNode] = React12.useState(null);
  return React12.useEffect(() => {
    if (node)
      return context.dismissableSurfaces.add(node), () => {
        context.dismissableSurfaces.delete(node);
      };
  }, [node, context.dismissableSurfaces]), setNode;
}
__name11(useDismissableLayerSurface, "useDismissableLayerSurface");
var IS_TRUE = /* @__PURE__ */ __name11(() => !0, "IS_TRUE");
function usePointerDownOutside(onPointerDownOutside, args) {
  let {
    ownerDocument = globalThis?.document,
    deferPointerDownOutside = !1,
    isDeferredPointerDownOutsideRef,
    dismissableSurfaces,
    shouldHandlePointerDownOutside = IS_TRUE
  } = args, handlePointerDownOutside = useCallbackRef(onPointerDownOutside), isPointerInsideReactTreeRef = React12.useRef(!1), isPointerDownOutsideRef = React12.useRef(!1), interceptedOutsideInteractionEventsRef = React12.useRef(/* @__PURE__ */ new Map()), handleClickRef = React12.useRef(() => {
  });
  return React12.useEffect(() => {
    function resetOutsideInteraction() {
      isPointerDownOutsideRef.current = !1, isDeferredPointerDownOutsideRef.current = !1, interceptedOutsideInteractionEventsRef.current.clear();
    }
    __name11(resetOutsideInteraction, "resetOutsideInteraction");
    function isOutsideInteractionIntercepted() {
      return Array.from(interceptedOutsideInteractionEventsRef.current.values()).some(Boolean);
    }
    __name11(isOutsideInteractionIntercepted, "isOutsideInteractionIntercepted");
    function handleInteractionCapture(event) {
      if (!isPointerDownOutsideRef.current)
        return;
      let target = event.target;
      target instanceof Node && [...dismissableSurfaces].some((surface) => surface.contains(target)) || interceptedOutsideInteractionEventsRef.current.set(event.type, !0), event.type === "click" && window.setTimeout(() => {
        isPointerDownOutsideRef.current && handleClickRef.current();
      }, 0);
    }
    __name11(handleInteractionCapture, "handleInteractionCapture");
    function handleInteractionBubble(event) {
      isPointerDownOutsideRef.current && interceptedOutsideInteractionEventsRef.current.set(event.type, !1);
    }
    __name11(handleInteractionBubble, "handleInteractionBubble");
    let handlePointerDown = /* @__PURE__ */ __name11((event) => {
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
        if (__name11(handleAndDispatchPointerDownOutsideEvent2, "handleAndDispatchPointerDownOutsideEvent"), !shouldHandlePointerDownOutside(event.target)) {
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
    onPointerDownCapture: /* @__PURE__ */ __name11(() => isPointerInsideReactTreeRef.current = !0, "onPointerDownCapture")
  };
}
__name11(usePointerDownOutside, "usePointerDownOutside");
function useFocusOutside(onFocusOutside, ownerDocument = globalThis?.document) {
  let handleFocusOutside = useCallbackRef(onFocusOutside), isFocusInsideReactTreeRef = React12.useRef(!1);
  return React12.useEffect(() => {
    let handleFocus = /* @__PURE__ */ __name11((event) => {
      event.target && !isFocusInsideReactTreeRef.current && handleAndDispatchCustomEvent(FOCUS_OUTSIDE, handleFocusOutside, { originalEvent: event }, {
        discrete: !1
      });
    }, "handleFocus");
    return ownerDocument.addEventListener("focusin", handleFocus), () => ownerDocument.removeEventListener("focusin", handleFocus);
  }, [ownerDocument, handleFocusOutside]), {
    onFocusCapture: /* @__PURE__ */ __name11(() => isFocusInsideReactTreeRef.current = !0, "onFocusCapture"),
    onBlurCapture: /* @__PURE__ */ __name11(() => isFocusInsideReactTreeRef.current = !1, "onBlurCapture")
  };
}
__name11(useFocusOutside, "useFocusOutside");
function dispatchUpdate() {
  let event = new CustomEvent(CONTEXT_UPDATE);
  document.dispatchEvent(event);
}
__name11(dispatchUpdate, "dispatchUpdate");
function handleAndDispatchCustomEvent(name, handler, detail, { discrete }) {
  let target = detail.originalEvent.target, event = new CustomEvent(name, { bubbles: !1, cancelable: !0, detail });
  handler && target.addEventListener(name, handler, { once: !0 }), discrete ? dispatchDiscreteCustomEvent(target, event) : target.dispatchEvent(event);
}
__name11(handleAndDispatchCustomEvent, "handleAndDispatchCustomEvent");

// node_modules/@radix-ui/react-focus-scope/dist/index.mjs
var React13 = __toESM(require("react"), 1);
var import_jsx_runtime4 = require("react/jsx-runtime"), __defProp14 = Object.defineProperty, __name12 = (target, value) => __defProp14(target, "name", { value, configurable: !0 }), AUTOFOCUS_ON_MOUNT = "focusScope.autoFocusOnMount", AUTOFOCUS_ON_UNMOUNT = "focusScope.autoFocusOnUnmount", EVENT_OPTIONS = { bubbles: !1, cancelable: !0 }, FocusScope = /* @__PURE__ */ React13.forwardRef(
  /* @__PURE__ */ __name12(function(props, forwardedRef) {
    let {
      loop = !1,
      trapped = !1,
      onMountAutoFocus: onMountAutoFocusProp,
      onUnmountAutoFocus: onUnmountAutoFocusProp,
      ...scopeProps
    } = props, [container, setContainer] = React13.useState(null), onMountAutoFocus = useCallbackRef(onMountAutoFocusProp), onUnmountAutoFocus = useCallbackRef(onUnmountAutoFocusProp), lastFocusedElementRef = React13.useRef(null), composedRefs = useComposedRefs(forwardedRef, setContainer), focusScope = React13.useRef({
      paused: !1,
      pause() {
        this.paused = !0;
      },
      resume() {
        this.paused = !1;
      }
    }).current;
    React13.useEffect(() => {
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
        __name12(handleFocusIn2, "handleFocusIn"), __name12(handleFocusOut2, "handleFocusOut"), __name12(handleMutations2, "handleMutations"), document.addEventListener("focusin", handleFocusIn2), document.addEventListener("focusout", handleFocusOut2);
        let mutationObserver = new MutationObserver(handleMutations2);
        return container && mutationObserver.observe(container, { childList: !0, subtree: !0 }), () => {
          document.removeEventListener("focusin", handleFocusIn2), document.removeEventListener("focusout", handleFocusOut2), mutationObserver.disconnect();
        };
      }
    }, [trapped, container, focusScope.paused]), React13.useEffect(() => {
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
    let handleKeyDown = React13.useCallback(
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
    return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(Primitive.div, { tabIndex: -1, ...scopeProps, ref: composedRefs, onKeyDown: handleKeyDown });
  }, "FocusScope")
);
function focusFirst(candidates, { select = !1 } = {}) {
  let previouslyFocusedElement = document.activeElement;
  for (let candidate of candidates)
    if (focus(candidate, { select }), document.activeElement !== previouslyFocusedElement) return;
}
__name12(focusFirst, "focusFirst");
function getTabbableEdges(container) {
  let candidates = getTabbableCandidates(container), first = findVisible(candidates, container), last = findVisible(candidates.reverse(), container);
  return [first, last];
}
__name12(getTabbableEdges, "getTabbableEdges");
function getTabbableCandidates(container) {
  let nodes = [], walker = document.createTreeWalker(container, NodeFilter.SHOW_ELEMENT, {
    acceptNode: /* @__PURE__ */ __name12((node) => {
      let isHiddenInput = node.tagName === "INPUT" && node.type === "hidden";
      return node.disabled || node.hidden || isHiddenInput ? NodeFilter.FILTER_SKIP : node.tabIndex >= 0 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
    }, "acceptNode")
  });
  for (; walker.nextNode(); ) nodes.push(walker.currentNode);
  return nodes;
}
__name12(getTabbableCandidates, "getTabbableCandidates");
function findVisible(elements, container) {
  let canUseCheckVisibility = typeof container.checkVisibility == "function" && container.checkVisibility({ checkVisibilityCSS: !0 });
  for (let element of elements)
    if (!(canUseCheckVisibility ? !element.checkVisibility({ checkVisibilityCSS: !0 }) : isHidden(element, { upTo: container })))
      return element;
}
__name12(findVisible, "findVisible");
function isHidden(node, { upTo }) {
  if (getComputedStyle(node).visibility === "hidden") return !0;
  for (; node; ) {
    if (upTo !== void 0 && node === upTo) return !1;
    if (getComputedStyle(node).display === "none") return !0;
    node = node.parentElement;
  }
  return !1;
}
__name12(isHidden, "isHidden");
function isSelectableInput(element) {
  return element instanceof HTMLInputElement && "select" in element;
}
__name12(isSelectableInput, "isSelectableInput");
function focus(element, { select = !1 } = {}) {
  if (element && element.focus) {
    let previouslyFocusedElement = document.activeElement;
    element.focus({ preventScroll: !0 }), element !== previouslyFocusedElement && isSelectableInput(element) && select && element.select();
  }
}
__name12(focus, "focus");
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
__name12(createFocusScopesStack, "createFocusScopesStack");
function arrayRemove(array, item) {
  let updatedArray = [...array], index = updatedArray.indexOf(item);
  return index !== -1 && updatedArray.splice(index, 1), updatedArray;
}
__name12(arrayRemove, "arrayRemove");
function removeLinks(items) {
  return items.filter((item) => item.tagName !== "A");
}
__name12(removeLinks, "removeLinks");

// node_modules/@radix-ui/react-portal/dist/index.mjs
var React14 = __toESM(require("react"), 1), ReactDOM2 = __toESM(require("react-dom"), 1);
var import_jsx_runtime5 = require("react/jsx-runtime"), __defProp15 = Object.defineProperty, __name13 = (target, value) => __defProp15(target, "name", { value, configurable: !0 }), Portal = /* @__PURE__ */ React14.forwardRef(
  /* @__PURE__ */ __name13(function(props, forwardedRef) {
    let { container: containerProp, ...portalProps } = props, [mounted, setMounted] = React14.useState(!1);
    useLayoutEffect2(() => setMounted(!0), []);
    let container = containerProp || mounted && globalThis?.document?.body;
    return container ? ReactDOM2.createPortal(/* @__PURE__ */ (0, import_jsx_runtime5.jsx)(Primitive.div, { ...portalProps, ref: forwardedRef }), container) : null;
  }, "Portal")
);

// node_modules/@radix-ui/react-focus-guards/dist/index.mjs
var React15 = __toESM(require("react"), 1), __defProp16 = Object.defineProperty, __name14 = (target, value) => __defProp16(target, "name", { value, configurable: !0 }), count2 = 0, guards = null;
function FocusGuards(props) {
  return useFocusGuards(), props.children;
}
__name14(FocusGuards, "FocusGuards");
function useFocusGuards() {
  React15.useEffect(() => {
    guards || (guards = { start: createFocusGuard(), end: createFocusGuard() });
    let { start, end } = guards;
    return document.body.firstElementChild !== start && document.body.insertAdjacentElement("afterbegin", start), document.body.lastElementChild !== end && document.body.insertAdjacentElement("beforeend", end), count2++, () => {
      count2 === 1 && (guards?.start.remove(), guards?.end.remove(), guards = null), count2 = Math.max(0, count2 - 1);
    };
  }, []);
}
__name14(useFocusGuards, "useFocusGuards");
function createFocusGuard() {
  let element = document.createElement("span");
  return element.setAttribute("data-radix-focus-guard", ""), element.tabIndex = 0, element.style.outline = "none", element.style.opacity = "0", element.style.position = "fixed", element.style.pointerEvents = "none", element;
}
__name14(createFocusGuard, "createFocusGuard");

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
var React24 = __toESM(require("react"));

// node_modules/react-remove-scroll/dist/es2015/UI.js
var React18 = __toESM(require("react"));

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
var React16 = __toESM(require("react"));
var useIsomorphicLayoutEffect = typeof window < "u" ? React16.useLayoutEffect : React16.useEffect, currentValues = /* @__PURE__ */ new WeakMap();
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
var React17 = __toESM(require("react")), SideCar = function(_a2) {
  var sideCar = _a2.sideCar, rest = __rest(_a2, ["sideCar"]);
  if (!sideCar)
    throw new Error("Sidecar: please provide `sideCar` property to import the right car");
  var Target = sideCar.read();
  if (!Target)
    throw new Error("Sidecar medium not found");
  return React17.createElement(Target, __assign({}, rest));
};
SideCar.isSideCarExport = !0;
function exportSidecar(medium, exported) {
  return medium.useMedium(exported), SideCar;
}

// node_modules/react-remove-scroll/dist/es2015/medium.js
var effectCar = createSidecarMedium();

// node_modules/react-remove-scroll/dist/es2015/UI.js
var nothing = function() {
}, RemoveScroll = React18.forwardRef(function(props, parentRef) {
  var ref = React18.useRef(null), _a2 = React18.useState({
    onScrollCapture: nothing,
    onWheelCapture: nothing,
    onTouchMoveCapture: nothing
  }), callbacks = _a2[0], setCallbacks = _a2[1], forwardProps = props.forwardProps, children = props.children, className = props.className, removeScrollBar = props.removeScrollBar, enabled = props.enabled, shards = props.shards, sideCar = props.sideCar, noRelative = props.noRelative, noIsolation = props.noIsolation, inert = props.inert, allowPinchZoom = props.allowPinchZoom, _b = props.as, Container = _b === void 0 ? "div" : _b, gapMode = props.gapMode, rest = __rest(props, ["forwardProps", "children", "className", "removeScrollBar", "enabled", "shards", "sideCar", "noRelative", "noIsolation", "inert", "allowPinchZoom", "as", "gapMode"]), SideCar2 = sideCar, containerRef = useMergeRefs([ref, parentRef]), containerProps = __assign(__assign({}, rest), callbacks);
  return React18.createElement(
    React18.Fragment,
    null,
    enabled && React18.createElement(SideCar2, { sideCar: effectCar, removeScrollBar, shards, noRelative, noIsolation, inert, setCallbacks, allowPinchZoom: !!allowPinchZoom, lockRef: ref, gapMode }),
    forwardProps ? React18.cloneElement(React18.Children.only(children), __assign(__assign({}, containerProps), { ref: containerRef })) : React18.createElement(Container, __assign({}, containerProps, { className, ref: containerRef }), children)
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
var React21 = __toESM(require("react"));

// node_modules/react-remove-scroll-bar/dist/es2015/component.js
var React20 = __toESM(require("react"));

// node_modules/react-style-singleton/dist/es2015/hook.js
var React19 = __toESM(require("react"));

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
function injectStyles(tag, css2) {
  tag.styleSheet ? tag.styleSheet.cssText = css2 : tag.appendChild(document.createTextNode(css2));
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
    React19.useEffect(function() {
      return sheet.add(styles), function() {
        sheet.remove();
      };
    }, [styles && isDynamic]);
  };
};

// node_modules/react-style-singleton/dist/es2015/component.js
var styleSingleton = function() {
  var useStyle = styleHookSingleton(), Sheet = function(_a2) {
    var styles = _a2.styles, dynamic = _a2.dynamic;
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
var Style = styleSingleton(), lockAttribute = "data-scroll-locked", getStyles = function(_a2, allowRelative, gapMode, important) {
  var left = _a2.left, top = _a2.top, right = _a2.right, gap = _a2.gap;
  return gapMode === void 0 && (gapMode = "margin"), "\n  .".concat(noScrollbarsClassName, " {\n   overflow: hidden ").concat(important, ";\n   padding-right: ").concat(gap, "px ").concat(important, ";\n  }\n  body[").concat(lockAttribute, "] {\n    overflow: hidden ").concat(important, ";\n    overscroll-behavior: contain;\n    ").concat([
    allowRelative && "position: relative ".concat(important, ";"),
    gapMode === "margin" && "\n    padding-left: ".concat(left, "px;\n    padding-top: ").concat(top, "px;\n    padding-right: ").concat(right, "px;\n    margin-left:0;\n    margin-top:0;\n    margin-right: ").concat(gap, "px ").concat(important, ";\n    "),
    gapMode === "padding" && "padding-right: ".concat(gap, "px ").concat(important, ";")
  ].filter(Boolean).join(""), "\n  }\n  \n  .").concat(zeroRightClassName, " {\n    right: ").concat(gap, "px ").concat(important, ";\n  }\n  \n  .").concat(fullWidthClassName, " {\n    margin-right: ").concat(gap, "px ").concat(important, ";\n  }\n  \n  .").concat(zeroRightClassName, " .").concat(zeroRightClassName, " {\n    right: 0 ").concat(important, ";\n  }\n  \n  .").concat(fullWidthClassName, " .").concat(fullWidthClassName, " {\n    margin-right: 0 ").concat(important, ";\n  }\n  \n  body[").concat(lockAttribute, "] {\n    ").concat(removedBarSizeVariable, ": ").concat(gap, "px;\n  }\n");
}, getCurrentUseCounter = function() {
  var counter = parseInt(document.body.getAttribute(lockAttribute) || "0", 10);
  return isFinite(counter) ? counter : 0;
}, useLockAttribute = function() {
  React20.useEffect(function() {
    return document.body.setAttribute(lockAttribute, (getCurrentUseCounter() + 1).toString()), function() {
      var newCounter = getCurrentUseCounter() - 1;
      newCounter <= 0 ? document.body.removeAttribute(lockAttribute) : document.body.setAttribute(lockAttribute, newCounter.toString());
    };
  }, []);
}, RemoveScrollBar = function(_a2) {
  var noRelative = _a2.noRelative, noImportant = _a2.noImportant, _b = _a2.gapMode, gapMode = _b === void 0 ? "margin" : _b;
  useLockAttribute();
  var gap = React20.useMemo(function() {
    return getGapWidth(gapMode);
  }, [gapMode]);
  return React20.createElement(Style, { styles: getStyles(gap, !noRelative, gapMode, noImportant ? "" : "!important") });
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
      var _a2 = getScrollVariables(axis, current), scrollHeight = _a2[1], clientHeight = _a2[2];
      if (scrollHeight > clientHeight)
        return !0;
    }
    current = current.parentNode;
  } while (current && current !== ownerDocument.body);
  return !1;
}, getVScrollVariables = function(_a2) {
  var scrollTop = _a2.scrollTop, scrollHeight = _a2.scrollHeight, clientHeight = _a2.clientHeight;
  return [
    scrollTop,
    scrollHeight,
    clientHeight
  ];
}, getHScrollVariables = function(_a2) {
  var scrollLeft = _a2.scrollLeft, scrollWidth = _a2.scrollWidth, clientWidth = _a2.clientWidth;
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
    var _a2 = getScrollVariables(axis, target), position = _a2[0], scroll_1 = _a2[1], capacity = _a2[2], elementScroll = scroll_1 - capacity - directionFactor * position;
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
  var shouldPreventQueue = React21.useRef([]), touchStartRef = React21.useRef([0, 0]), activeAxis = React21.useRef(), id = React21.useState(idCounter++)[0], Style2 = React21.useState(styleSingleton)[0], lastProps = React21.useRef(props);
  React21.useEffect(function() {
    lastProps.current = props;
  }, [props]), React21.useEffect(function() {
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
  var shouldCancelEvent = React21.useCallback(function(event, parent) {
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
  }, []), shouldPrevent = React21.useCallback(function(_event) {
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
  }, []), shouldCancel = React21.useCallback(function(name, delta, target, should) {
    var event = { name, delta, target, should, shadowParent: getOutermostShadowParent(target) };
    shouldPreventQueue.current.push(event), setTimeout(function() {
      shouldPreventQueue.current = shouldPreventQueue.current.filter(function(e) {
        return e !== event;
      });
    }, 1);
  }, []), scrollTouchStart = React21.useCallback(function(event) {
    touchStartRef.current = getTouchXY(event), activeAxis.current = void 0;
  }, []), scrollWheel = React21.useCallback(function(event) {
    shouldCancel(event.type, getDeltaXY(event), event.target, shouldCancelEvent(event, props.lockRef.current));
  }, []), scrollTouchMove = React21.useCallback(function(event) {
    shouldCancel(event.type, getTouchXY(event), event.target, shouldCancelEvent(event, props.lockRef.current));
  }, []);
  React21.useEffect(function() {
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
  return React21.createElement(
    React21.Fragment,
    null,
    inert ? React21.createElement(Style2, { styles: generateStyle(id) }) : null,
    removeScrollBar ? React21.createElement(RemoveScrollBar, { noRelative: props.noRelative, gapMode: props.gapMode }) : null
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
var ReactRemoveScroll = React24.forwardRef(function(props, ref) {
  return React24.createElement(RemoveScroll, __assign({}, props, { ref, sideCar: sidecar_default }));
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
var import_jsx_runtime6 = require("react/jsx-runtime"), __defProp17 = Object.defineProperty, __name15 = (target, value) => __defProp17(target, "name", { value, configurable: !0 }), DIALOG_NAME = "Dialog", [createDialogContext, createDialogScope] = createContextScope(DIALOG_NAME), [DialogProvider, useDialogContext] = createDialogContext(DIALOG_NAME), Dialog = /* @__PURE__ */ __name15((props) => {
  let {
    __scopeDialog,
    children,
    open: openProp,
    defaultOpen,
    onOpenChange,
    modal = !0
  } = props, triggerRef = React25.useRef(null), contentRef = React25.useRef(null), [open, setOpen] = useControllableState({
    prop: openProp,
    defaultProp: defaultOpen ?? !1,
    onChange: onOpenChange,
    caller: DIALOG_NAME
  }), [titleCount, setTitleCount] = React25.useState(0), [descriptionCount, setDescriptionCount] = React25.useState(0);
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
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
      onOpenToggle: React25.useCallback(() => setOpen((prevOpen) => !prevOpen), [setOpen]),
      modal,
      children
    }
  );
}, "Dialog"), TRIGGER_NAME = "DialogTrigger", DialogTrigger = /* @__PURE__ */ React25.forwardRef(
  /* @__PURE__ */ __name15(function(props, forwardedRef) {
    let { __scopeDialog, ...triggerProps } = props, context = useDialogContext(TRIGGER_NAME, __scopeDialog), composedTriggerRef = useComposedRefs(forwardedRef, context.triggerRef);
    return /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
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
}), DialogPortal = /* @__PURE__ */ __name15((props) => {
  let { __scopeDialog, forceMount, children, container } = props, context = useDialogContext(PORTAL_NAME, __scopeDialog);
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(PortalProvider, { scope: __scopeDialog, forceMount, children: React25.Children.map(children, (child) => /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Presence, { present: forceMount || context.open, children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Portal, { asChild: !0, container, children: child }) })) });
}, "DialogPortal"), OVERLAY_NAME = "DialogOverlay", DialogOverlay = /* @__PURE__ */ React25.forwardRef(
  /* @__PURE__ */ __name15(function(props, forwardedRef) {
    let portalContext = usePortalContext(OVERLAY_NAME, props.__scopeDialog), { forceMount = portalContext.forceMount, ...overlayProps } = props, context = useDialogContext(OVERLAY_NAME, props.__scopeDialog);
    return context.modal ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Presence, { present: forceMount || context.open, children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(DialogOverlayImpl, { ...overlayProps, ref: forwardedRef }) }) : null;
  }, "DialogOverlay")
), Slot = createSlot("DialogOverlay.RemoveScroll"), DialogOverlayImpl = /* @__PURE__ */ React25.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name15(function(props, forwardedRef) {
    let { __scopeDialog, ...overlayProps } = props, context = useDialogContext(OVERLAY_NAME, __scopeDialog), registerDismissableSurface = useDismissableLayerSurface(), composedRefs = useComposedRefs(forwardedRef, registerDismissableSurface);
    return (
      // Make sure `Content` is scrollable even when it doesn't live inside `RemoveScroll`
      // ie. when `Overlay` and `Content` are siblings
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Combination_default, { as: Slot, allowPinchZoom: !0, shards: [context.contentRef], children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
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
), CONTENT_NAME = "DialogContent", DialogContent = /* @__PURE__ */ React25.forwardRef(
  /* @__PURE__ */ __name15(function(props, forwardedRef) {
    let portalContext = usePortalContext(CONTENT_NAME, props.__scopeDialog), { forceMount = portalContext.forceMount, ...contentProps } = props, context = useDialogContext(CONTENT_NAME, props.__scopeDialog);
    return /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Presence, { present: forceMount || context.open, children: context.modal ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(DialogContentModal, { ...contentProps, ref: forwardedRef }) : /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(DialogContentNonModal, { ...contentProps, ref: forwardedRef }) });
  }, "DialogContent")
), DialogContentModal = /* @__PURE__ */ React25.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name15(function(props, forwardedRef) {
    let context = useDialogContext(CONTENT_NAME, props.__scopeDialog), contentRef = React25.useRef(null), composedRefs = useComposedRefs(forwardedRef, context.contentRef, contentRef);
    return React25.useEffect(() => {
      let content = contentRef.current;
      if (content) return hideOthers(content);
    }, []), /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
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
), DialogContentNonModal = /* @__PURE__ */ React25.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name15(function(props, forwardedRef) {
    let context = useDialogContext(CONTENT_NAME, props.__scopeDialog), hasInteractedOutsideRef = React25.useRef(!1), hasPointerDownOutsideRef = React25.useRef(!1);
    return /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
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
), DialogContentImpl = /* @__PURE__ */ React25.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name15(function(props, forwardedRef) {
    let { __scopeDialog, trapFocus, onOpenAutoFocus, onCloseAutoFocus, ...contentProps } = props, context = useDialogContext(CONTENT_NAME, __scopeDialog);
    return useFocusGuards(), /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(import_jsx_runtime6.Fragment, { children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
      FocusScope,
      {
        asChild: !0,
        loop: !0,
        trapped: trapFocus,
        onMountAutoFocus: onOpenAutoFocus,
        onUnmountAutoFocus: onCloseAutoFocus,
        children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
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
), TITLE_NAME = "DialogTitle", DialogTitle = /* @__PURE__ */ React25.forwardRef(
  /* @__PURE__ */ __name15(function(props, forwardedRef) {
    let { __scopeDialog, ...titleProps } = props, context = useDialogContext(TITLE_NAME, __scopeDialog), { setTitleCount } = context;
    return useLayoutEffect2(() => (setTitleCount((count3) => count3 + 1), () => setTitleCount((count3) => count3 - 1)), [setTitleCount]), /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Primitive.h2, { id: context.titleId, ...titleProps, ref: forwardedRef });
  }, "DialogTitle")
), DESCRIPTION_NAME = "DialogDescription", DialogDescription = /* @__PURE__ */ React25.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name15(function(props, forwardedRef) {
    let { __scopeDialog, ...descriptionProps } = props, context = useDialogContext(DESCRIPTION_NAME, __scopeDialog), { setDescriptionCount } = context;
    return useLayoutEffect2(() => (setDescriptionCount((count3) => count3 + 1), () => setDescriptionCount((count3) => count3 - 1)), [setDescriptionCount]), /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Primitive.p, { id: context.descriptionId, ...descriptionProps, ref: forwardedRef });
  }, "DialogDescription")
), CLOSE_NAME = "DialogClose", DialogClose = /* @__PURE__ */ React25.forwardRef(
  /* @__PURE__ */ __name15(function(props, forwardedRef) {
    let { __scopeDialog, ...closeProps } = props, context = useDialogContext(CLOSE_NAME, __scopeDialog);
    return /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
      Primitive.button,
      {
        type: "button",
        ...closeProps,
        ref: forwardedRef,
        onClick: composeEventHandlers(props.onClick, () => context.onOpenChange(!1))
      }
    );
  }, "DialogClose")
), WarningProvider = /* @__PURE__ */ __name15((props) => props.children, "WarningProvider");
function getState(open) {
  return open ? "open" : "closed";
}
__name15(getState, "getState");

// packages/dsh-remote/dsh/client.source.js
var import_react3 = __toESM(require("react"), 1);
var h = import_react3.default.createElement, errors = {
  SERVICE_NOT_CONFIGURED: "\u8BF7\u5728\u8BBE\u7F6E\u4E2D\u586B\u5199\u5B98\u65B9\u8FDE\u63A5\u670D\u52A1\u5730\u5740\u3002",
  SERVICE_UNAVAILABLE: "\u6682\u65F6\u65E0\u6CD5\u8FDE\u63A5\u670D\u52A1\uFF0C\u6B63\u5728\u91CD\u8BD5\u3002",
  SERVICE_KEY_CHANGED: "\u670D\u52A1\u8EAB\u4EFD\u53D1\u751F\u53D8\u5316\uFF0C\u5DF2\u505C\u6B62\u8FDE\u63A5\u3002",
  SERVICE_CHANGED: "\u670D\u52A1\u8EAB\u4EFD\u4E0E\u5DF2\u4FDD\u5B58\u7684\u8BB0\u5F55\u4E0D\u540C\uFF0C\u5DF2\u505C\u6B62\u8FDE\u63A5\u3002",
  WRONG_TARGET: "\u8FDE\u63A5\u670D\u52A1\u5730\u5740\u4E0D\u4E00\u81F4\uFF0C\u8BF7\u68C0\u67E5\u914D\u7F6E\u3002",
  CONFIGURATION_ERROR: "\u8FDE\u63A5\u670D\u52A1\u914D\u7F6E\u6709\u8BEF\uFF0C\u8BF7\u68C0\u67E5\u670D\u52A1\u5730\u5740\u3002",
  DEVICE_LIMIT: "\u5DF2\u8FBE\u5230\u56DB\u53F0\u8BBE\u5907\u4E0A\u9650\uFF0C\u8BF7\u5148\u53D6\u6D88\u4E00\u53F0\u8BBE\u5907\u7684\u914D\u5BF9\u3002",
  INVITATION_CANCELED: "\u4E8C\u7EF4\u7801\u5DF2\u53D6\u6D88\uFF0C\u8BF7\u91CD\u65B0\u8FDE\u63A5\u624B\u673A\u3002",
  INVITATION_EXPIRED: "\u4E8C\u7EF4\u7801\u5DF2\u8FC7\u671F\uFF0C\u8BF7\u91CD\u65B0\u751F\u6210\u3002",
  REVOCATION_PENDING: "\u672C\u673A\u5DF2\u64A4\u9500\u6388\u6743\uFF0C\u6B63\u5728\u7B49\u5F85\u4E91\u7AEF\u540C\u6B65\u3002",
  HOST_STATE_ROLLBACK: "\u68C0\u6D4B\u5230\u8F83\u65E7\u7684\u7535\u8111\u6388\u6743\u8BB0\u5F55\uFF0C\u5DF2\u505C\u6B62\u8FDC\u7A0B\u8FDE\u63A5\u3002",
  PAIRING_INVALID: "\u914D\u5BF9\u7801\u65E0\u6548\u6216\u5DF2\u8FC7\u671F\uFF0C\u8BF7\u68C0\u67E5\u677F\u5B50\u4E0A\u7684\u914D\u5BF9\u7801\u3002",
  PAIRING_UNAVAILABLE: "\u8FDE\u63A5\u670D\u52A1\u5C1A\u672A\u542F\u7528\u677F\u5B50\u914D\u5BF9\u3002",
  RATE_LIMITED: "\u5C1D\u8BD5\u6B21\u6570\u8FC7\u591A\uFF0C\u8BF7\u7A0D\u540E\u518D\u8BD5\u3002",
  REMOTE_DISABLED: "\u624B\u673A\u8FDE\u63A5\u63D2\u4EF6\u5DF2\u505C\u7528\u3002",
  DEVICE_REVOKED: "\u8FD9\u53F0\u8BBE\u5907\u5DF2\u88AB\u64A4\u9500\u6388\u6743\u3002"
};
function errorText(code) {
  return code ? errors[code] ? errors[code] : /timeout|abort/i.test(code) ? "\u8BF7\u6C42\u8D85\u65F6\uFF0C\u8BF7\u91CD\u8BD5\u3002" : "\u8FDE\u63A5\u672A\u5B8C\u6210\uFF0C\u8BF7\u91CD\u8BD5\u3002" : "";
}
function formatClock(ms) {
  let total = Math.max(0, Math.ceil(ms / 1e3));
  return String(Math.floor(total / 60)).padStart(2, "0") + ":" + String(total % 60).padStart(2, "0");
}
function formatCheck(value) {
  return value ? value.length > 4 ? value.slice(0, 4) + "-" + value.slice(4) : value : "";
}
function statusInfo(state, error) {
  return state ? state.configured ? error === "SERVICE_UNAVAILABLE" ? { tone: "warn", label: errorText(error) } : error ? { tone: "danger", label: errorText(error) } : state.state === "online" ? { tone: "ok", label: "\u670D\u52A1\u5DF2\u8FDE\u63A5" } : state.state === "connecting" ? { tone: "warn", label: "\u6B63\u5728\u8FDE\u63A5\u670D\u52A1\u2026" } : state.state === "disabled" ? { tone: "muted", label: "\u8FDE\u63A5\u5DF2\u505C\u7528" } : { tone: "warn", label: "\u670D\u52A1\u79BB\u7EBF\uFF0C\u6B63\u5728\u91CD\u8BD5" } : { tone: "muted", label: "\u8FDE\u63A5\u670D\u52A1\u672A\u914D\u7F6E" } : { tone: "muted", label: "\u6B63\u5728\u8BFB\u53D6\u8FDE\u63A5\u72B6\u6001\u2026" };
}
function dotTone(state, error) {
  return error === "SERVICE_UNAVAILABLE" ? "warn" : error ? "danger" : state?.configured ? state.error && state.error !== "REVOCATION_PENDING" ? "danger" : state.invitation?.state === "pending" ? "warn" : state.state === "online" ? "ok" : state.state === "connecting" ? "warn" : "muted" : "muted";
}
function Svg({ size = 16, children, ...rest }) {
  return h("svg", {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": "true",
    focusable: "false",
    ...rest
  }, children);
}
function PhoneIcon({ size = 16 }) {
  return h(Svg, { size }, h("path", {
    d: "M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"
  }));
}
function PhoneDeviceIcon({ size = 15 }) {
  return h(
    Svg,
    { size },
    h("rect", { x: 7, y: 2, width: 10, height: 20, rx: 2.5 }),
    h("path", { d: "M11 18h2" })
  );
}
function ChipIcon({ size = 15 }) {
  return h(
    Svg,
    { size },
    h("rect", { x: 4, y: 4, width: 16, height: 16, rx: 2 }),
    h("rect", { x: 9, y: 9, width: 6, height: 6, rx: 1 }),
    h("path", { d: "M9 1v3M15 1v3M9 20v3M15 20v3M1 9h3M1 15h3M20 9h3M20 15h3" })
  );
}
function CloseIcon({ size = 16 }) {
  return h(Svg, { size }, h("path", { d: "M18 6 6 18M6 6l12 12" }));
}
function ChevronIcon({ size = 14, className }) {
  return h(Svg, { size, className }, h("path", { d: "m9 18 6-6-6-6" }));
}
function LockIcon({ size = 11 }) {
  return h(
    Svg,
    { size },
    h("rect", { x: 3, y: 11, width: 18, height: 10, rx: 2 }),
    h("path", { d: "M7 11V7a5 5 0 0 1 10 0v4" })
  );
}
function CheckIcon({ size = 15 }) {
  return h(Svg, { size }, h("path", { d: "M20 6 9 17l-5-5" }));
}
function AlertIcon({ size = 13 }) {
  return h(
    Svg,
    { size },
    h("circle", { cx: 12, cy: 12, r: 9 }),
    h("path", { d: "M12 8v4M12 16h.01" })
  );
}
function LinkIcon({ size = 20 }) {
  return h(
    Svg,
    { size },
    h("path", { d: "M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" }),
    h("path", { d: "M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" })
  );
}
function useRemoteStatus(rpc, active) {
  let [state, setState] = (0, import_react3.useState)(null), [error, setError] = (0, import_react3.useState)(""), [freshFor, setFreshFor] = (0, import_react3.useState)(!1), alive = (0, import_react3.useRef)(!0), activeRef = (0, import_react3.useRef)(active), epoch = (0, import_react3.useRef)(0), refreshSeq = (0, import_react3.useRef)(0);
  activeRef.current !== active && (activeRef.current = active, epoch.current += 1);
  let refresh = (0, import_react3.useCallback)(async () => {
    let seq = ++refreshSeq.current, currentEpoch = epoch.current;
    try {
      let value = await rpc("status", {});
      alive.current && seq === refreshSeq.current && currentEpoch === epoch.current && (setState(value), setError(""), setFreshFor(activeRef.current));
    } catch (e) {
      alive.current && seq === refreshSeq.current && currentEpoch === epoch.current && setError(e.message);
    }
  }, [rpc]);
  return (0, import_react3.useEffect)(() => {
    alive.current = !0, refresh();
    let timer = setInterval(() => {
      document.visibilityState !== "hidden" && refresh();
    }, active ? 1e3 : 15e3);
    return () => {
      alive.current = !1, clearInterval(timer);
    };
  }, [active, refresh]), { state, error, refresh, fresh: freshFor === active };
}
function createStore(initial) {
  let value = initial, listeners = /* @__PURE__ */ new Set();
  return {
    get: () => value,
    set(next) {
      next !== value && (value = next, listeners.forEach((listener) => listener()));
    },
    subscribe(listener) {
      return listeners.add(listener), () => listeners.delete(listener);
    }
  };
}
var dialogOpen = createStore(!1), entryTone = createStore("muted");
function NavIcon() {
  let tone = import_react3.default.useSyncExternalStore(entryTone.subscribe, entryTone.get, entryTone.get);
  return h(
    "span",
    { className: "dshr-nav-icon" },
    h(PhoneIcon, { size: 16 }),
    h("span", { className: "dshr-entry-dot dshr-dot-" + tone, "aria-hidden": "true" })
  );
}
function RemoteDialog({ rpc }) {
  let open = import_react3.default.useSyncExternalStore(dialogOpen.subscribe, dialogOpen.get, dialogOpen.get), { state, error, refresh, fresh } = useRemoteStatus(rpc, open), tone = dotTone(state, error);
  return (0, import_react3.useEffect)(() => {
    entryTone.set(tone);
  }, [tone]), (0, import_react3.useEffect)(() => () => dialogOpen.set(!1), []), h(
    dist_exports.Root,
    { open, onOpenChange: dialogOpen.set },
    h(
      dist_exports.Portal,
      null,
      h(dist_exports.Overlay, { className: "dshr-overlay" }),
      h(dist_exports.Content, {
        className: "dshr-dialog",
        onPointerDownOutside: (event) => event.preventDefault(),
        // The panel takes focus itself, which never draws a ring; Radix would focus its first control. The menu row
        // that opened it is gone by the time it closes, so focus is left where the close put it.
        onOpenAutoFocus: (event) => {
          event.preventDefault(), event.currentTarget.focus();
        },
        onCloseAutoFocus: (event) => event.preventDefault()
      }, h(RemotePanel, { rpc, state, statusError: error, refresh, fresh }))
    )
  );
}
function StatusRow({ status }) {
  return h(
    "div",
    { className: "dshr-status dshr-status-" + status.tone, role: "status", "aria-live": "polite" },
    h("span", { className: "dshr-status-dot dshr-dot-" + status.tone }),
    h("span", { className: "dshr-status-label" }, status.label),
    h("span", { className: "dshr-status-right" }, "\u6700\u591A 4 \u53F0\u8BBE\u5907")
  );
}
function LoadingBlock() {
  return h(
    "div",
    { className: "dshr-loading" },
    h("span", { className: "dshr-spinner" }),
    h("p", null, "\u6B63\u5728\u8BFB\u53D6\u8FDE\u63A5\u72B6\u6001\u2026")
  );
}
function ErrorBlock({ message, onRetry }) {
  return h(
    "div",
    { className: "dshr-setup" },
    h("div", { className: "dshr-setup-icon" }, h(AlertIcon, { size: 20 })),
    h("h3", null, "\u65E0\u6CD5\u8BFB\u53D6\u8FDE\u63A5\u72B6\u6001"),
    h("p", null, message || "\u8FDE\u63A5\u670D\u52A1\u6682\u65F6\u4E0D\u53EF\u7528\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002"),
    h("button", { type: "button", className: "dshr-secondary", onClick: onRetry }, "\u91CD\u8BD5")
  );
}
function SetupBlock({ onRefresh }) {
  return h(
    "div",
    { className: "dshr-setup" },
    h("div", { className: "dshr-setup-icon" }, h(LinkIcon, { size: 20 })),
    h("h3", null, "\u8FD8\u6CA1\u6709\u914D\u7F6E\u8FDE\u63A5\u670D\u52A1"),
    h("p", null, "\u5728\u300C\u8BBE\u7F6E \u2192 \u63D2\u4EF6 \u2192 \u63D2\u4EF6\u914D\u7F6E\u300D\u4E2D\u586B\u5199\u5B98\u65B9\u8FDE\u63A5\u670D\u52A1\u5730\u5740\uFF0C\u4FDD\u5B58\u540E\u4F1A\u81EA\u52A8\u751F\u6548\u3002"),
    h("button", { type: "button", className: "dshr-secondary", onClick: onRefresh }, "\u91CD\u65B0\u68C0\u6D4B")
  );
}
function QrSection({ invitation, busy, paired, full, blocked, pending, online, onIssue, onRefresh, expired, remaining, progress }) {
  let head = h(
    "div",
    { className: "dshr-section-head" },
    h("h3", { className: "dshr-section-title" }, "\u626B\u7801\u8FDE\u63A5"),
    h("span", { className: "dshr-section-hint" }, "\u4EC5\u5141\u8BB8\u81EA\u5DF1\u7684\u624B\u673A\u626B\u63CF")
  );
  if (paired?.kind === "phone")
    return h(
      "section",
      { className: "dshr-section" },
      head,
      h(
        "div",
        { className: "dshr-paired", role: "status" },
        h("div", { className: "dshr-paired-icon" }, h(CheckIcon, { size: 20 })),
        h("h4", null, "\u624B\u673A\u5DF2\u8FDE\u63A5"),
        h("p", null, "\u8BBE\u5907\u5DF2\u52A0\u5165\u4E0B\u65B9\u5217\u8868\uFF0C\u73B0\u5728\u53EF\u4EE5\u4F7F\u7528\u8FD9\u53F0\u7535\u8111\u7684\u52A9\u624B\u80FD\u529B\u3002"),
        h("button", {
          type: "button",
          className: "dshr-secondary",
          disabled: full || !!busy,
          onClick: onIssue
        }, full ? "\u5DF2\u8FBE\u5230 4 \u53F0\u8BBE\u5907\u4E0A\u9650" : "\u7EE7\u7EED\u8FDE\u63A5\u5176\u4ED6\u8BBE\u5907")
      )
    );
  let content;
  if ((pending || busy === "invite") && !invitation)
    content = h(
      "div",
      { className: "dshr-qr-card dshr-qr-loading" },
      h("span", { className: "dshr-spinner" }),
      h("p", null, pending ? "\u6B63\u5728\u8BFB\u53D6\u8FDE\u63A5\u72B6\u6001\u2026" : "\u6B63\u5728\u751F\u6210\u4E8C\u7EF4\u7801\u2026")
    );
  else if (blocked)
    content = h(
      "div",
      { className: "dshr-qr-card dshr-qr-notice" },
      h("p", null, "\u8FDE\u63A5\u670D\u52A1\u5DF2\u505C\u6B62\uFF0C\u4E8C\u7EF4\u7801\u4E0D\u53EF\u7528\u3002"),
      h("p", { className: "dshr-muted" }, "\u8BF7\u5728\u8BBE\u7F6E\u4E2D\u68C0\u67E5\u5B98\u65B9\u8FDE\u63A5\u670D\u52A1\u5730\u5740\u540E\u91CD\u8BD5\u3002"),
      h("button", { type: "button", className: "dshr-secondary", onClick: onRefresh }, "\u91CD\u65B0\u68C0\u6D4B")
    );
  else if (full)
    content = h(
      "div",
      { className: "dshr-qr-card dshr-qr-notice" },
      h("p", null, "\u5DF2\u8FBE\u5230 4 \u53F0\u8BBE\u5907\u4E0A\u9650\u3002"),
      h("p", { className: "dshr-muted" }, "\u5148\u5728\u4E0B\u65B9\u53D6\u6D88\u4E00\u53F0\u8BBE\u5907\uFF0C\u518D\u8FDE\u63A5\u65B0\u624B\u673A\u3002")
    );
  else if (invitation) {
    let qr = h(
      "div",
      { className: "dshr-qr-wrap" + (expired ? " dshr-qr-wrap-expired" : "") },
      h(
        "div",
        { className: "dshr-qr-frame", role: "img", "aria-label": "\u8FDE\u63A5\u624B\u673A\u7684\u4E8C\u7EF4\u7801" },
        h(QRCodeSVG, { value: invitation.url, size: 176, level: "M", marginSize: 4, bgColor: "#ffffff", fgColor: "#0f1115" })
      ),
      expired && h("span", { className: "dshr-qr-expired" }, "\u4E8C\u7EF4\u7801\u5DF2\u8FC7\u671F")
    );
    content = h(
      "div",
      { className: "dshr-qr-card" },
      qr,
      expired ? h(
        "div",
        { className: "dshr-qr-action" },
        h("button", { type: "button", className: "dshr-primary", disabled: !!busy, onClick: onIssue }, "\u91CD\u65B0\u751F\u6210\u4E8C\u7EF4\u7801")
      ) : h(
        "div",
        { className: "dshr-qr-meta" },
        h("span", { className: "dshr-qr-time" }, formatClock(remaining)),
        h("span", null, "\u540E\u8FC7\u671F"),
        h("div", { className: "dshr-progress" }, h("i", { style: { width: Math.round(progress * 100) + "%" } })),
        h("button", { type: "button", className: "dshr-link-btn", disabled: !!busy, onClick: onIssue }, "\u91CD\u65B0\u751F\u6210")
      )
    );
  } else
    content = h(
      "div",
      { className: "dshr-qr-card dshr-qr-empty" },
      h("p", null, online ? "\u4E8C\u7EF4\u7801\u5C1A\u672A\u751F\u6210\u3002" : "\u7B49\u5F85\u670D\u52A1\u8FDE\u63A5\u540E\u751F\u6210\u4E8C\u7EF4\u7801\u3002"),
      h("button", { type: "button", className: "dshr-secondary", disabled: !!busy, onClick: onIssue }, busy === "invite" ? "\u6B63\u5728\u751F\u6210\u2026" : "\u91CD\u65B0\u751F\u6210")
    );
  return h(
    "section",
    { className: "dshr-section" },
    head,
    content,
    invitation && !expired && !full && !blocked && h(
      "div",
      { className: "dshr-steps" },
      h("span", null, h("b", null, "1"), "\u6253\u5F00 Eva App"),
      h("span", { className: "dshr-step-sep" }),
      h("span", null, h("b", null, "2"), "\u626B\u63CF\u4E8C\u7EF4\u7801"),
      h("span", { className: "dshr-step-sep" }),
      h("span", null, h("b", null, "3"), "\u5728\u624B\u673A\u4E0A\u786E\u8BA4")
    )
  );
}
function DeviceSection({ devices, busy, confirmRevoke, onAskRevoke, onCancelRevoke, onRevoke }) {
  return h(
    "section",
    { className: "dshr-section" },
    h(
      "div",
      { className: "dshr-section-head" },
      h("h3", { className: "dshr-section-title" }, "\u5DF2\u8FDE\u63A5\u8BBE\u5907"),
      h("span", { className: "dshr-section-hint" }, devices.length + " \u53F0")
    ),
    devices.length === 0 ? h(
      "div",
      { className: "dshr-device-empty" },
      h(PhoneDeviceIcon, { size: 20 }),
      h("p", null, "\u8FD8\u6CA1\u6709\u5DF2\u8FDE\u63A5\u8BBE\u5907\u3002\u626B\u7801\u6210\u529F\u540E\uFF0C\u624B\u673A\u4F1A\u663E\u793A\u5728\u8FD9\u91CC\u3002")
    ) : h(
      "div",
      { className: "dshr-devices" },
      devices.map((device) => {
        let name = device.deviceType === "ai-passport" ? "AI Passport" : "\u624B\u673A", id = String(device.id).slice(0, 6).toUpperCase();
        return h(
          "div",
          { className: "dshr-device-group", key: device.id },
          h(
            "div",
            { className: "dshr-device" },
            h(
              "div",
              { className: "dshr-device-icon" },
              device.deviceType === "ai-passport" ? h(ChipIcon, { size: 15 }) : h(PhoneDeviceIcon, { size: 15 })
            ),
            h(
              "div",
              { className: "dshr-device-copy" },
              h(
                "div",
                { className: "dshr-device-name" },
                name,
                h(
                  "span",
                  { className: "dshr-pill dshr-pill-" + (device.online ? "online" : "offline") },
                  device.online ? "\u5728\u7EBF" : "\u79BB\u7EBF"
                )
              ),
              h("div", { className: "dshr-device-id" }, id)
            ),
            h("button", {
              type: "button",
              className: "dshr-link-btn dshr-link-danger",
              disabled: !!busy,
              "aria-label": "\u53D6\u6D88\u4E0E " + name + " " + id + " \u7684\u914D\u5BF9",
              onClick: () => onAskRevoke(device.id)
            }, "\u53D6\u6D88\u914D\u5BF9")
          ),
          confirmRevoke === device.id && h(
            "div",
            { className: "dshr-device-confirm", role: "group", "aria-label": "\u786E\u8BA4\u53D6\u6D88\u914D\u5BF9" },
            h("span", null, "\u53D6\u6D88\u540E\u9700\u8981\u91CD\u65B0\u626B\u7801\u3002"),
            h("button", { type: "button", className: "dshr-link-btn", disabled: !!busy, onClick: onCancelRevoke }, "\u4FDD\u7559"),
            h("button", {
              type: "button",
              className: "dshr-link-btn dshr-link-danger",
              disabled: !!busy,
              "aria-label": "\u786E\u8BA4\u53D6\u6D88\u4E0E " + name + " " + id + " \u7684\u914D\u5BF9",
              onClick: () => onRevoke(device.id)
            }, busy === "revoke:" + device.id ? "\u6B63\u5728\u53D6\u6D88\u2026" : "\u786E\u8BA4\u53D6\u6D88")
          )
        );
      })
    )
  );
}
function CheckCard({ board, expired, remaining, boardState, onReset }) {
  let ref = (0, import_react3.useRef)(null);
  return (0, import_react3.useEffect)(() => {
    ref.current?.scrollIntoView?.({ block: "nearest" });
  }, [boardState, expired]), boardState === "canceled" || boardState === "revoked" || expired ? h(
    "div",
    { className: "dshr-check-warn", role: "status", ref },
    boardState === "canceled" || boardState === "revoked" ? "\u914D\u5BF9\u5DF2\u53D6\u6D88\uFF0C\u8BF7\u5728\u677F\u5B50\u4E0A\u91CD\u65B0\u5F00\u59CB\u3002" : "\u914D\u5BF9\u5DF2\u8FC7\u671F\uFF0C\u8BF7\u5728\u677F\u5B50\u4E0A\u91CD\u65B0\u5F00\u59CB\u3002",
    h("button", { type: "button", className: "dshr-link-btn", onClick: onReset }, "\u91CD\u65B0\u8F93\u5165")
  ) : h(
    "div",
    { className: "dshr-check-card", ref, role: "status" },
    h("div", { className: "dshr-check-label" }, "\u6838\u5BF9\u6821\u9A8C\u7801"),
    h("div", { className: "dshr-check-code" }, formatCheck(board.check)),
    h("div", { className: "dshr-check-host" }, "\u7535\u8111\u540D\u79F0\uFF1A" + (board.hostName || "\u8FD9\u53F0\u7535\u8111")),
    h("p", { className: "dshr-check-note" }, "\u4E0E\u677F\u5B50\u663E\u793A\u4E00\u81F4\u540E\uFF0C\u5728\u677F\u5B50\u4E0A\u6309 OK \u786E\u8BA4\u3002"),
    h("div", { className: "dshr-check-time" }, formatClock(remaining) + " \u540E\u8FC7\u671F")
  );
}
function PassportSection({ open, onToggle, code, onCode, codeValid, busy, pairedBoard, boardExpired, boardRemaining, boardState, paired, onSubmit, onReset }) {
  let panelRef = (0, import_react3.useRef)(null);
  return (0, import_react3.useEffect)(() => {
    open && panelRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [open]), h(
    "section",
    { className: "dshr-section dshr-passport-section" },
    h(
      "button",
      {
        type: "button",
        className: "dshr-accordion",
        "aria-label": "\u8FDE\u63A5 AI Passport",
        "aria-expanded": open,
        onClick: onToggle
      },
      h(ChipIcon, { size: 15 }),
      h("span", null, "\u8FDE\u63A5 AI Passport"),
      h("span", { className: "dshr-accordion-sub" }, "\u914D\u5BF9\u7801"),
      h(ChevronIcon, { className: "dshr-chevron" + (open ? " dshr-chevron-open" : "") })
    ),
    open && h(
      "div",
      { className: "dshr-passport", ref: panelRef },
      paired?.kind === "passport" ? h(
        "div",
        { className: "dshr-paired dshr-paired-compact", role: "status" },
        h("div", { className: "dshr-paired-icon" }, h(CheckIcon, { size: 18 })),
        h("h4", null, "AI Passport \u5DF2\u8FDE\u63A5"),
        h("p", null, "\u677F\u5B50\u5DF2\u7ECF\u52A0\u5165\u4E0A\u65B9\u8BBE\u5907\u5217\u8868\u3002"),
        h("button", { type: "button", className: "dshr-link-btn", onClick: onReset }, "\u7EE7\u7EED\u914D\u5BF9")
      ) : h(
        import_react3.default.Fragment,
        null,
        h("p", { className: "dshr-help" }, "\u5728\u677F\u5B50\u4E0A\u9009\u62E9\u300C\u8FDE\u63A5\u7535\u8111\u300D\uFF0C\u8F93\u5165\u5C4F\u5E55\u4E0A\u7684 8 \u4F4D\u914D\u5BF9\u7801\u3002"),
        h(
          "form",
          { className: "dshr-code-form", onSubmit },
          h("label", { className: "dshr-code-label", htmlFor: "dshr-code" }, "\u914D\u5BF9\u7801"),
          h("input", {
            id: "dshr-code",
            className: "dshr-code",
            value: code,
            onChange: (event) => onCode(event.target.value),
            placeholder: "ABCD-2345",
            maxLength: 9,
            autoComplete: "off",
            autoCapitalize: "characters",
            spellCheck: !1,
            disabled: busy === "pair"
          }),
          h(
            "button",
            { type: "submit", className: "dshr-secondary dshr-full", disabled: !codeValid || !!busy },
            busy === "pair" ? "\u6B63\u5728\u8FDE\u63A5\u2026" : "\u8FDE\u63A5\u677F\u5B50"
          )
        ),
        pairedBoard && h(CheckCard, {
          board: pairedBoard,
          expired: boardExpired,
          remaining: boardRemaining,
          boardState,
          onReset
        })
      )
    )
  );
}
function RemotePanel({ rpc, state, statusError, refresh, fresh }) {
  let [invitation, setInvitation] = (0, import_react3.useState)(null), [pairedBoard, setPairedBoard] = (0, import_react3.useState)(null), [paired, setPaired] = (0, import_react3.useState)(null), [busy, setBusy] = (0, import_react3.useState)(""), [error, setError] = (0, import_react3.useState)(""), [code, setCode] = (0, import_react3.useState)(""), [passportOpen, setPassportOpen] = (0, import_react3.useState)(!1), [confirmRevoke, setConfirmRevoke] = (0, import_react3.useState)(""), [now, setNow] = (0, import_react3.useState)(() => Date.now()), alive = (0, import_react3.useRef)(!0), issued = (0, import_react3.useRef)(!1), pendingIssue = (0, import_react3.useRef)(!1), pendingPair = (0, import_react3.useRef)(!1), invitationRef = (0, import_react3.useRef)(null), boardRef = (0, import_react3.useRef)(null);
  (0, import_react3.useEffect)(() => () => {
    alive.current = !1, (invitationRef.current || boardRef.current || pendingIssue.current || pendingPair.current) && rpc("cancel", {}).catch(() => {
    });
  }, [rpc]), (0, import_react3.useEffect)(() => {
    let timer = setInterval(() => setNow(Date.now()), 1e3);
    return () => clearInterval(timer);
  }, []), (0, import_react3.useEffect)(() => {
    invitationRef.current = invitation;
  }, [invitation]), (0, import_react3.useEffect)(() => {
    boardRef.current = pairedBoard;
  }, [pairedBoard]);
  let activeDevices = (state?.devices ?? []).filter((device) => device.state !== "revoked"), full = activeDevices.length >= 4, connectionError = statusError || (state?.error && state.error !== "REVOCATION_PENDING" ? state.error : ""), blocked = state?.state === "disabled" || ["SERVICE_KEY_CHANGED", "SERVICE_CHANGED", "HOST_STATE_ROLLBACK", "CONFIGURATION_ERROR", "WRONG_TARGET", "REMOTE_DISABLED"].includes(connectionError), actionError = error && !(blocked && error === connectionError) ? error : "", status = statusInfo(state, connectionError), remaining = invitation ? Math.max(0, invitation.expiresAt - now) : 0, expired = !!invitation && remaining <= 0, total = invitation ? Math.max(1, invitation.expiresAt - invitation.issuedAt) : 3e5, progress = invitation ? Math.max(0, Math.min(1, remaining / total)) : 0, boardRemaining = pairedBoard ? Math.max(0, pairedBoard.expiresAt - now) : 0, boardExpired = !!pairedBoard && boardRemaining <= 0, boardState = pairedBoard && state?.invitation?.id === pairedBoard.invitationId ? state.invitation.state : null, rawCode = code.replace(/-/g, ""), codeValid = /^[0-9A-HJKMNP-TV-Z]{8}$/.test(rawCode), issue = (0, import_react3.useCallback)(async () => {
    issued.current = !0, pendingIssue.current = !0, setBusy("invite"), setError(""), setInvitation(null), setPairedBoard(null), setPaired(null), setConfirmRevoke("");
    try {
      let value = await rpc("invite", {});
      if (alive.current) {
        let at = Date.now();
        setNow(at), setInvitation({ ...value, issuedAt: at });
      }
    } catch (e) {
      alive.current && setError(e.message);
    } finally {
      pendingIssue.current = !1, alive.current && setBusy("");
    }
  }, [rpc]), revoke = (0, import_react3.useCallback)(async (grantId) => {
    setBusy("revoke:" + grantId), setError("");
    try {
      await rpc("revoke", { grantId }), alive.current && (setConfirmRevoke(""), await refresh());
    } catch (e) {
      alive.current && setError(e.message);
    } finally {
      alive.current && setBusy("");
    }
  }, [refresh, rpc]), pairBoard = (0, import_react3.useCallback)(async (event) => {
    if (event.preventDefault(), !(!codeValid || busy)) {
      pendingPair.current = !0, setBusy("pair"), setError(""), setPairedBoard(null), setPaired(null), setInvitation(null);
      try {
        let value = await rpc("pair-code", { code: rawCode });
        if (alive.current) {
          let at = Date.now();
          setNow(at), setPairedBoard({ ...value, issuedAt: at }), setPassportOpen(!0);
        }
      } catch (e) {
        alive.current && setError(e.message);
      } finally {
        pendingPair.current = !1, alive.current && setBusy("");
      }
    }
  }, [busy, codeValid, rawCode, rpc]), updateCode = (value) => {
    let raw = value.toUpperCase().replace(/[^0-9A-HJKMNP-TV-Z]/g, "").slice(0, 8);
    setCode(raw.length > 4 ? raw.slice(0, 4) + "-" + raw.slice(4) : raw), error && setError("");
  }, resetPassport = () => {
    setPairedBoard(null), setPaired(null), setCode(""), setError(""), setPassportOpen(!0);
  };
  (0, import_react3.useEffect)(() => {
    !fresh || !state?.configured || issued.current || paired || full || (issued.current = !0, issue());
  }, [fresh, full, issue, paired, state?.configured]), (0, import_react3.useEffect)(() => {
    let current = state?.invitation;
    current && (invitation && current.id === invitation.invitationId && (current.state === "completed" ? (setInvitation(null), setPaired({ kind: "phone" }), setConfirmRevoke("")) : (current.state === "canceled" || current.state === "revoked") && invitation.expiresAt > Date.now() && (setInvitation(null), setError("INVITATION_CANCELED"))), pairedBoard && current.id === pairedBoard.invitationId && current.state === "completed" && (setPairedBoard(null), setPaired({ kind: "passport" }), setPassportOpen(!0)));
  }, [invitation, pairedBoard, state?.invitation]);
  let body;
  return state ? state.configured ? body = h(
    import_react3.default.Fragment,
    null,
    h(StatusRow, { status }),
    state.pendingRevocations > 0 && h(
      "div",
      { className: "dshr-notice", role: "status" },
      h(AlertIcon, { size: 12 }),
      h("span", null, "\u672C\u673A\u5DF2\u505C\u6B62\u8BBF\u95EE\uFF0C\u4E91\u7AEF\u64A4\u9500\u7B49\u5F85\u540C\u6B65\u3002")
    ),
    actionError && h(
      "div",
      { className: "dshr-alert", role: "alert" },
      h(AlertIcon, { size: 13 }),
      h("span", null, errorText(actionError))
    ),
    h(QrSection, {
      invitation,
      busy,
      paired,
      full,
      blocked,
      pending: !fresh,
      online: state.state === "online",
      onIssue: issue,
      onRefresh: refresh,
      expired,
      remaining,
      progress
    }),
    h(DeviceSection, {
      devices: activeDevices,
      busy,
      confirmRevoke,
      onAskRevoke: setConfirmRevoke,
      onCancelRevoke: () => setConfirmRevoke(""),
      onRevoke: revoke
    }),
    h(PassportSection, {
      open: passportOpen,
      onToggle: () => setPassportOpen((value) => !value),
      code,
      onCode: updateCode,
      codeValid,
      busy,
      pairedBoard,
      boardExpired,
      boardRemaining,
      boardState,
      paired,
      onSubmit: pairBoard,
      onReset: resetPassport
    })
  ) : body = h(
    import_react3.default.Fragment,
    null,
    h(StatusRow, { status }),
    h(SetupBlock, { onRefresh: refresh })
  ) : body = h(
    import_react3.default.Fragment,
    null,
    h(StatusRow, { status }),
    actionError && h("div", { className: "dshr-alert", role: "alert" }, h(AlertIcon, { size: 13 }), h("span", null, errorText(actionError))),
    statusError ? h(ErrorBlock, { message: errorText(statusError), onRetry: refresh }) : h(LoadingBlock)
  ), h(
    "div",
    { className: "dshr-content" },
    h(
      "header",
      { className: "dshr-head" },
      h("div", { className: "dshr-head-icon" }, h(PhoneIcon, { size: 18 })),
      h(
        "div",
        { className: "dshr-head-copy" },
        h(dist_exports.Title, { className: "dshr-title" }, "\u8FDE\u63A5\u624B\u673A"),
        h(dist_exports.Description, { className: "dshr-subtitle" }, "\u7528 Eva App \u626B\u7801\uFF0C\u628A\u8FD9\u53F0\u7535\u8111\u8FDE\u63A5\u5230\u624B\u673A")
      ),
      h(
        dist_exports.Close,
        { asChild: !0 },
        h("button", { type: "button", className: "dshr-close", "aria-label": "\u5173\u95ED" }, h(CloseIcon, { size: 16 }))
      )
    ),
    h("div", { className: "dshr-body" }, body),
    h(
      "footer",
      { className: "dshr-foot" },
      h("span", { className: "dshr-privacy" }, h(LockIcon, { size: 11 }), "\u914D\u5BF9\u540E\u53EF\u968F\u65F6\u53D6\u6D88"),
      h(
        dist_exports.Close,
        { asChild: !0 },
        h("button", { type: "button", className: "dshr-primary" }, "\u5B8C\u6210")
      )
    )
  );
}
var _a, css = String.raw(_a || (_a = __template(['.dshr-dialog,.dshr-dialog *{box-sizing:border-box}.dshr-nav-icon{position:relative;display:inline-flex;width:16px;height:16px}.dshr-entry-dot{position:absolute;top:-2px;right:-2px;width:6px;height:6px;border-radius:50%;corner-shape:round}.dshr-dot-ok{background:var(--dsw-alias-state-success-primary)}.dshr-dot-warn{background:var(--dsw-alias-state-warn-primary)}.dshr-dot-danger{background:var(--dsw-alias-state-error-primary)}.dshr-dot-muted{background:var(--dsw-alias-label-tertiary)}.dshr-overlay{position:fixed;inset:0;z-index:1100;background:var(--sdsh-scrim,var(--dsw-alias-bg-mask-1,rgba(0,0,0,.4)));-webkit-backdrop-filter:var(--sdsh-scrim-filter,var(--dsw-mask-blur,none));backdrop-filter:var(--sdsh-scrim-filter,var(--dsw-mask-blur,none));animation:dshr-fade 250ms cubic-bezier(.16,1,.3,1)}.dshr-dialog{position:fixed;left:50%;top:50%;z-index:1101;transform:translate(-50%,-50%);display:flex;flex-direction:column;width:min(468px,calc(100vw - 32px));max-height:min(88vh,760px);border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);box-shadow:var(--sdsh-float-shadow,var(--dsw-elevation-prominent,0 12px 32px rgba(0,0,0,.18)));overflow:hidden;animation:dshr-pop 250ms cubic-bezier(.16,1,.3,1);--dshr-surface-2:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,var(--dsw-alias-bg-layer-1))}.dshr-content{display:flex;flex-direction:column;flex:1;min-height:0}.dshr-head{display:flex;align-items:flex-start;gap:12px;flex:none;padding:20px 20px 14px}.dshr-head-icon{display:grid;place-items:center;width:38px;height:38px;flex:none;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dshr-surface-2);color:var(--dsw-alias-label-primary)}.dshr-head-copy{flex:1;min-width:0;padding-top:1px}.dshr-title{margin:0;font-size:16px;font-weight:600;line-height:1.35;letter-spacing:-.012em}.dshr-subtitle{margin:3px 0 0;color:var(--dsw-alias-label-secondary);font-size:12.5px;line-height:1.5}.dshr-close{display:grid;place-items:center;width:30px;height:30px;margin:-2px -4px 0 0;flex:none;padding:0;border:0;border-radius:var(--sdsh-radius-action,var(--dsw-radius-sm,8px));background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}.dshr-close:hover{background:var(--dsw-alias-interactive-bg-hover)}.dshr-body{flex:1;min-height:0;overflow:auto;padding:0 20px 18px;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:var(--dsh-scrollbar-thumb,var(--dsw-alias-scrollbar-bg-l2,#00000033)) transparent}.dshr-status{display:flex;align-items:center;gap:8px;min-height:34px;margin-bottom:16px;padding:7px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dshr-surface-2);font-size:12px;color:var(--dsw-alias-label-secondary)}.dshr-status-dot{width:7px;height:7px;flex:none;border-radius:50%}.dshr-status-label{flex:1;min-width:0;line-height:1.45;color:var(--dsw-alias-label-primary);font-weight:500}.dshr-status-danger .dshr-status-label{color:var(--dsw-alias-state-error-primary)}.dshr-status-warn .dshr-status-label{color:var(--dsw-alias-state-warn-label,var(--dsw-alias-label-primary))}.dshr-status-right{flex:none;color:var(--dsw-alias-label-tertiary);font-size:11px;white-space:nowrap}.dshr-notice{display:flex;align-items:flex-start;gap:6px;margin:-6px 0 14px;color:var(--dsw-alias-state-warn-label,var(--dsw-alias-label-secondary));font-size:10.5px;line-height:1.5}.dshr-notice svg{flex:none;margin-top:1px}.dshr-alert{display:flex;align-items:flex-start;gap:7px;margin-bottom:14px;padding:9px 10px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary) 22%,transparent);border-radius:12px;background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 6%,transparent);color:var(--dsw-alias-state-error-primary);font-size:11px;line-height:1.5}.dshr-alert svg{flex:none;margin-top:1px}.dshr-section{margin-top:20px}.dshr-body>section:first-of-type{margin-top:0}.dshr-section-head{display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin:0 0 9px}.dshr-section-title{margin:0;font-size:12px;font-weight:600;letter-spacing:.01em}.dshr-section-hint{color:var(--dsw-alias-label-tertiary);font-size:10.5px}.dshr-setup{padding:28px 16px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dshr-surface-2);text-align:center}.dshr-setup-icon{display:grid;place-items:center;width:44px;height:44px;margin:0 auto 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary)}.dshr-setup h3{margin:0 0 6px;font-size:13.5px;font-weight:600}.dshr-setup p{max-width:300px;margin:0 auto 14px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.6}.dshr-loading{display:grid;place-items:center;gap:10px;padding:40px 0;color:var(--dsw-alias-label-secondary);font-size:12px}.dshr-loading p{margin:0}.dshr-spinner{display:inline-block;width:16px;height:16px;border:2px solid color-mix(in srgb,var(--dsw-alias-label-primary) 18%,transparent);border-top-color:var(--dsw-alias-label-primary);border-radius:50%;animation:dshr-spin .8s linear infinite}.dshr-qr-card{padding:16px 16px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dshr-surface-2);text-align:center}.dshr-qr-loading,.dshr-qr-empty{display:grid;place-items:center;gap:10px;min-height:196px}.dshr-qr-empty p{margin:0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.6}.dshr-qr-empty .dshr-muted{color:var(--dsw-alias-label-tertiary);font-size:11px}.dshr-qr-wrap{position:relative;display:inline-grid;place-items:center}.dshr-qr-frame{display:grid;place-items:center;width:196px;height:196px;padding:10px;border-radius:8px;background:#fff;box-shadow:0 0 0 1px #0f11150e}.dshr-qr-frame svg{display:block;width:176px;height:176px}.dshr-qr-wrap-expired .dshr-qr-frame{opacity:.16;filter:grayscale(1)}.dshr-qr-expired{position:absolute;padding:5px 9px;border:1px solid #0f11150f;border-radius:var(--sdsh-radius-action,var(--dsw-radius-sm,8px));background:#fff;color:#18202b;font-size:11px;font-weight:500;white-space:nowrap;box-shadow:0 1px 4px #0000001f}.dshr-qr-meta{display:flex;align-items:center;justify-content:center;gap:8px;margin-top:11px;color:var(--dsw-alias-label-secondary);font-size:11px}.dshr-qr-time{color:var(--dsw-alias-label-primary);font-variant-numeric:tabular-nums;font-weight:500}.dshr-progress{width:120px;height:2px;overflow:hidden;border-radius:99px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent)}.dshr-progress i{display:block;height:100%;border-radius:inherit;background:var(--dsw-alias-label-primary);opacity:.72;transition:width .35s linear}.dshr-qr-action{display:flex;justify-content:center;margin-top:12px}.dshr-qr-notice{display:grid;place-items:center;gap:8px;min-height:0;padding:24px 16px}.dshr-qr-notice p{margin:0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.6}.dshr-qr-notice .dshr-muted{color:var(--dsw-alias-label-tertiary);font-size:11px}.dshr-qr-notice .dshr-secondary{margin-top:2px}.dshr-link-btn{padding:3px 4px;border:0;border-radius:var(--sdsh-radius-action,var(--dsw-radius-sm,8px));background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:11px;font-weight:500;white-space:nowrap;text-decoration:underline;text-underline-offset:3px;text-decoration-color:color-mix(in srgb,var(--dsw-alias-label-primary) 28%,transparent);cursor:pointer}.dshr-link-btn:hover{background:var(--dsw-alias-interactive-bg-hover)}.dshr-link-btn:disabled{opacity:.45;cursor:default}.dshr-link-danger{color:var(--dsw-alias-label-secondary);font-weight:500;text-decoration:none}.dshr-link-danger:hover{background:var(--dsw-alias-interactive-bg-hover-danger);color:var(--dsw-alias-state-error-primary)}.dshr-steps{display:flex;align-items:center;justify-content:center;gap:7px;margin-top:11px;color:var(--dsw-alias-label-secondary);font-size:10.5px;line-height:1.5;flex-wrap:wrap}.dshr-steps>span{display:inline-flex;align-items:center;white-space:nowrap}.dshr-steps b{display:inline-grid;place-items:center;width:15px;height:15px;margin-right:4px;border-radius:50%;background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);color:var(--dsw-alias-label-secondary);font-size:9px;font-weight:600}.dshr-step-sep{width:3px;height:3px;border-radius:50%;background:color-mix(in srgb,var(--dsw-alias-label-primary) 22%,transparent)}.dshr-paired{padding:22px 16px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dshr-surface-2);text-align:center}.dshr-paired-compact{padding:16px;text-align:left}.dshr-paired-icon{display:grid;place-items:center;width:44px;height:44px;margin:0 auto 10px;border-radius:50%;background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 14%,transparent);color:var(--dsw-alias-state-success-secondary,var(--dsw-alias-state-success-primary))}.dshr-paired-compact .dshr-paired-icon{margin:0 0 8px}.dshr-paired h4{margin:0 0 4px;font-size:14px;font-weight:600}.dshr-paired p{margin:0 0 14px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.6}.dshr-paired-compact p{margin-bottom:10px}.dshr-devices{border:1px solid var(--dsw-alias-border-l1);border-radius:12px;overflow:hidden;background:var(--dsw-alias-bg-layer-1)}.dshr-device-group+.dshr-device-group{border-top:1px solid var(--dsw-alias-border-l1)}.dshr-device{display:flex;align-items:center;gap:10px;min-height:54px;padding:9px 12px}.dshr-device-icon{display:grid;place-items:center;width:30px;height:30px;flex:none;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dshr-surface-2);color:var(--dsw-alias-label-secondary)}.dshr-device-copy{flex:1;min-width:0}.dshr-device-name{display:flex;align-items:center;gap:6px;color:var(--dsw-alias-label-primary);font-size:12.5px;font-weight:500;line-height:1.4}.dshr-device-id{margin-top:1px;color:var(--dsw-alias-label-tertiary);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:10px;letter-spacing:.02em}.dshr-pill{display:inline-flex;align-items:center;gap:4px;padding:2px 6px;border-radius:999px;font-size:9.5px;font-weight:500;line-height:1.4}.dshr-pill::before{content:"";width:4px;height:4px;border-radius:50%;background:currentColor}.dshr-pill-online{background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 12%,transparent);color:var(--dsw-alias-state-success-secondary,var(--dsw-alias-state-success-primary))}.dshr-pill-offline{background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);color:var(--dsw-alias-label-secondary)}.dshr-device-confirm{display:flex;align-items:center;gap:8px;padding:0 12px 10px;color:var(--dsw-alias-label-secondary);font-size:10.5px;line-height:1.5;flex-wrap:wrap}.dshr-device-confirm span{flex:1;min-width:100px}.dshr-device-empty{padding:20px 16px;border:1px dashed var(--dsw-alias-border-l2);border-radius:12px;color:var(--dsw-alias-label-tertiary);font-size:11.5px;line-height:1.6;text-align:center}.dshr-device-empty svg{margin-bottom:6px;opacity:.7}.dshr-device-empty p{margin:0}.dshr-passport-section{margin-top:14px}.dshr-accordion{display:flex;align-items:center;gap:9px;width:100%;min-height:44px;margin-top:14px;padding:0 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;font-weight:500;text-align:left;cursor:pointer}.dshr-accordion:hover{background:var(--dsw-alias-interactive-bg-hover)}.dshr-accordion-sub{color:var(--dsw-alias-label-tertiary);font-size:10.5px;font-weight:400}.dshr-chevron{margin-left:auto;color:var(--dsw-alias-label-tertiary);transition:transform .15s ease}.dshr-chevron-open{transform:rotate(90deg)}.dshr-passport{display:flex;flex-direction:column;gap:10px;padding-top:10px;scroll-margin-block:8px}.dshr-help{margin:0;color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:1.6}.dshr-code-form{display:flex;flex-direction:column;gap:8px}.dshr-code-label{color:var(--dsw-alias-label-secondary);font-size:11px;font-weight:500}.dshr-code{box-sizing:border-box;appearance:none;width:100%;height:44px;padding:0 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--sdsh-radius-action,var(--dsw-radius-sm,8px));background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:19px;letter-spacing:.16em;text-align:center}.dshr-code::placeholder{color:var(--dsw-alias-label-tertiary);letter-spacing:.08em}.dshr-code:disabled{opacity:.55}.dshr-code[aria-invalid=true]{border-color:var(--dsw-alias-state-error-primary)}.dshr-primary{display:inline-flex;align-items:center;justify-content:center;height:32px;padding:0 24px;border:0;border-radius:var(--sdsh-radius-action,var(--dsw-radius-sm,8px));background:var(--sdsh-primary-fill,var(--dsw-alias-button-primary-fill));color:var(--sdsh-on-primary,var(--dsw-alias-label-primary-inverted));font:inherit;font-size:12px;font-weight:500;cursor:pointer}.dshr-primary:hover{background:var(--sdsh-primary-hover,var(--dsw-alias-button-primary-hover))}.dshr-primary,.dshr-secondary{font-size:13px;transition:background-color 150ms,box-shadow 80ms cubic-bezier(.16,1,.3,1)}.dshr-primary:active:not(:disabled){background:var(--sdsh-primary-pressed,var(--dsw-alias-button-primary-hover));box-shadow:inset 0 0 0 1px var(--dsw-alias-bg-layer-1)}.dshr-secondary:active:not(:disabled){background:var(--dsw-alias-interactive-bg-active,var(--dsw-alias-interactive-bg-hover))}.dshr-primary:disabled{opacity:.45;cursor:default}.dshr-secondary{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:32px;padding:0 24px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--sdsh-radius-action,var(--dsw-radius-sm,8px));background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;font-weight:500;cursor:pointer}.dshr-secondary:hover{background:var(--dsw-alias-interactive-bg-hover)}.dshr-secondary:disabled{opacity:.45;cursor:default}.dshr-full{width:100%}.dshr-check-card{margin-top:2px;padding:14px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dshr-surface-2);text-align:center;scroll-margin-block:6px}.dshr-check-label{color:var(--dsw-alias-label-secondary);font-size:10.5px}.dshr-check-code{margin:6px 0;color:var(--dsw-alias-label-primary);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:24px;font-weight:600;letter-spacing:.12em}.dshr-check-host{color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:1.5;word-break:break-all}.dshr-check-note{margin:8px 0 0;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.55}.dshr-check-time{margin-top:6px;color:var(--dsw-alias-label-tertiary);font-size:10.5px}.dshr-check-warn{padding:10px;border-radius:12px;background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 9%,transparent);color:var(--dsw-alias-state-warn-label,var(--dsw-alias-label-secondary));font-size:11px;line-height:1.55;scroll-margin-block:6px}.dshr-check-warn .dshr-link-btn{margin-left:6px;color:inherit}.dshr-foot{display:flex;align-items:center;gap:12px;flex:none;padding:12px 20px;border-top:1px solid var(--dsw-alias-border-l1);background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 92%,transparent)}.dshr-privacy{display:flex;align-items:center;gap:5px;color:var(--dsw-alias-label-tertiary);font-size:10.5px}.dshr-foot .dshr-primary{margin-left:auto}.dshr-close:focus-visible,.dshr-primary:focus-visible,.dshr-secondary:focus-visible,.dshr-link-btn:focus-visible,.dshr-accordion:focus-visible,.dshr-code:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}.dshr-code:focus-visible{outline-offset:1px}.dshr-dialog:focus-visible{outline:none}@keyframes dshr-fade{from{opacity:0}}@keyframes dshr-pop{from{opacity:0;transform:translate(-50%,-50%) translateY(8px) scale(.96)}}@keyframes dshr-spin{to{transform:rotate(360deg)}}@media (prefers-reduced-motion:reduce){.dshr-overlay,.dshr-dialog,.dshr-spinner{animation:none}}@media (max-width:420px){.dshr-head{padding:16px 16px 12px}.dshr-body{padding:0 16px 16px}.dshr-foot{padding:10px 16px}.dshr-qr-frame{width:180px;height:180px}.dshr-qr-frame svg{width:160px;height:160px}.dshr-steps{font-size:10px;gap:5px}}@media (max-width:380px){.dshr-status-right{display:none}}']))), inject = ["slots", "connection"];
function apply(ctx) {
  let rpc = async (endpoint, payload) => {
    let result = await ctx.connection.rpc.call("/dsh-remote", endpoint, payload, AbortSignal.timeout(3e4));
    if (!result.ok) throw Error(result.error?.code ?? "SERVICE_UNAVAILABLE");
    return result.value;
  };
  ctx.effect(() => {
    let style = document.createElement("style");
    return style.dataset.plugin = "dsh-remote", style.textContent = css, document.head.append(style), () => style.remove();
  }), ctx.slots.inject("shell.overlay", () => ctx.slots.register(
    { name: "shell.overlay", id: "dsh-remote", order: 900, label: "\u8FDE\u63A5\u624B\u673A" },
    () => h(RemoteDialog, { rpc })
  )), ctx.inject(["assistantApps"], (scope) => {
    scope.effect(() => scope.assistantApps.register({ id: "dsh-remote", label: "\u8FDE\u63A5\u624B\u673A", order: 90, icon: (create) => create(NavIcon), select: () => dialogOpen.set(!0) }));
  });
}

    })(module, exports, require)
    return module.exports
  },
})
