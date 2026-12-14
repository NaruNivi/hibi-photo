// 日々 / HIBI — アップロード前に写真・動画から位置情報などの個人情報を取り除く
//
// スマートフォンで撮った写真や動画には、撮影した場所の GPS 座標（自宅の位置など）、
// カメラのシリアル番号、所有者名などが埋め込まれていることがあります。
// 写真はストレージに公開状態で保存されるため、アップロードする前にこの端末の中で取り除きます。
//
// - JPEG: 画質を落とさずに、GPS・シリアル番号・所有者名・コメント・サムネイル・XMP・IPTC を削除
//         （カメラ名・焦点距離・絞り・ISO・撮影日時・画像の向きは残す）
// - PNG / WebP: 画質を落とさずに、EXIF・XMP・テキスト情報を削除
// - MP4 / MOV: 動画は再圧縮せずに、撮影場所の座標の記録だけを消す
// - それ以外の画像（HEIC など）: ブラウザで読み込めれば JPEG に変換して情報を落とす。読み込めなければアップロードしない
(function (root) {
  "use strict";

  const TYPE_SIZES = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 13: 4 };

  // 値を消す（0で上書きする）タグ
  const IFD0_PERSONAL_TAGS = new Set([
    0x013b, // Artist（撮影者名）
    0x013c, // HostComputer（パソコン名）
    0x9c9b, 0x9c9c, 0x9c9d, 0x9c9e, 0x9c9f // Windows のタイトル・コメント・作成者・キーワード・件名
  ]);
  const EXIF_PERSONAL_TAGS = new Set([
    0x927c, // MakerNote（メーカー独自情報。シリアル番号などを含むことがある）
    0x9286, // UserComment
    0xa420, // ImageUniqueID
    0xa430, // CameraOwnerName（所有者名）
    0xa431, // BodySerialNumber（本体シリアル番号）
    0xa435 // LensSerialNumber（レンズシリアル番号）
  ]);
  const TAG_EXIF_IFD = 0x8769;
  const TAG_GPS_IFD = 0x8825;

  function sanitizeTiff(bytes, tiffStart, tiffEnd) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const order = view.getUint16(tiffStart);
    if (order !== 0x4949 && order !== 0x4d4d) return;
    const little = order === 0x4949;
    const u16 = off => view.getUint16(off, little);
    const u32 = off => view.getUint32(off, little);
    const inRange = (off, len) => off >= tiffStart && len >= 0 && off + len <= tiffEnd;
    const zero = (off, len) => {
      if (inRange(off, len)) bytes.fill(0, off, off + len);
    };

    // IFD の 1 項目の値を 0 で上書きする（4バイトを超える値は別の場所にあるので、そちらも消す）
    function zeroEntryValue(entryOff) {
      const type = u16(entryOff + 2);
      const count = u32(entryOff + 4);
      const size = (TYPE_SIZES[type] || 1) * count;
      if (size > 4) {
        zero(tiffStart + u32(entryOff + 8), size);
      }
      zero(entryOff + 8, 4);
      // 外部の値を指していた位置も 0 にして、値の長さを 0 にする
      if (inRange(entryOff + 4, 4)) view.setUint32(entryOff + 4, 0, little);
    }

    function readIfd(ifdOff) {
      if (!inRange(ifdOff, 2)) return null;
      const count = u16(ifdOff);
      if (!inRange(ifdOff + 2, count * 12 + 4)) return null;
      const entries = [];
      for (let i = 0; i < count; i++) {
        const entryOff = ifdOff + 2 + i * 12;
        entries.push({ tag: u16(entryOff), off: entryOff });
      }
      return { count, entries, nextOff: ifdOff + 2 + count * 12 };
    }

    // GPS の IFD をまるごと消して、「項目が0個の IFD」にする
    function wipeGpsIfd(ifdOff) {
      const ifd = readIfd(ifdOff);
      if (!ifd) return;
      ifd.entries.forEach(entry => zeroEntryValue(entry.off));
      zero(ifdOff, 2 + ifd.count * 12 + 4);
    }

    const ifd0Off = tiffStart + u32(tiffStart + 4);
    const ifd0 = readIfd(ifd0Off);
    if (!ifd0) return;

    ifd0.entries.forEach(entry => {
      if (entry.tag === TAG_GPS_IFD) {
        wipeGpsIfd(tiffStart + u32(entry.off + 8));
      } else if (IFD0_PERSONAL_TAGS.has(entry.tag)) {
        zeroEntryValue(entry.off);
      } else if (entry.tag === TAG_EXIF_IFD) {
        const exifIfd = readIfd(tiffStart + u32(entry.off + 8));
        if (exifIfd) {
          exifIfd.entries.forEach(sub => {
            if (EXIF_PERSONAL_TAGS.has(sub.tag)) zeroEntryValue(sub.off);
            if (sub.tag === TAG_GPS_IFD) wipeGpsIfd(tiffStart + u32(sub.off + 8));
          });
        }
      }
    });

    // IFD1（サムネイル画像）を消す。編集前の写真が小さく残っていることがあるため
    const ifd1Rel = u32(ifd0.nextOff);
    if (ifd1Rel) {
      const ifd1Off = tiffStart + ifd1Rel;
      const ifd1 = readIfd(ifd1Off);
      if (ifd1) {
        let thumbOff = 0;
        let thumbLen = 0;
        ifd1.entries.forEach(entry => {
          if (entry.tag === 0x0201) thumbOff = u32(entry.off + 8);
          if (entry.tag === 0x0202) thumbLen = u32(entry.off + 8);
        });
        if (thumbOff && thumbLen) zero(tiffStart + thumbOff, thumbLen);
        ifd1.entries.forEach(entry => zeroEntryValue(entry.off));
        zero(ifd1Off, 2 + ifd1.count * 12 + 4);
      }
      view.setUint32(ifd0.nextOff, 0, little);
    }
  }

  function startsWithAscii(bytes, offset, text) {
    for (let i = 0; i < text.length; i++) {
      if (bytes[offset + i] !== text.charCodeAt(i)) return false;
    }
    return true;
  }

  // JPEG: 画質を変えずにメタデータの区画だけを整理する
  function stripJpeg(input) {
    const bytes = new Uint8Array(input);
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new Error("not a jpeg");
    const parts = [bytes.subarray(0, 2)];
    let pos = 2;
    while (pos + 4 <= bytes.length) {
      if (bytes[pos] !== 0xff) throw new Error("broken jpeg");
      const marker = bytes[pos + 1];
      if (marker === 0xff) {
        pos += 1;
        continue;
      }
      if (marker === 0xda) {
        // 画像データ本体（SOS）以降。最初の EOI で切り、後ろに付いた別画像（追加データ）は含めない
        let end = bytes.length;
        for (let i = pos + 2; i + 1 < bytes.length; i++) {
          if (bytes[i] === 0xff && bytes[i + 1] === 0xd9) {
            end = i + 2;
            break;
          }
        }
        parts.push(bytes.subarray(pos, end));
        break;
      }
      const length = (bytes[pos + 2] << 8) | bytes[pos + 3];
      const segEnd = pos + 2 + length;
      if (length < 2 || segEnd > bytes.length) throw new Error("broken jpeg");
      const dataStart = pos + 4;
      let keep = true;
      if (marker === 0xe1) {
        if (startsWithAscii(bytes, dataStart, "Exif\0\0")) {
          const segment = bytes.slice(pos, segEnd);
          sanitizeTiff(segment, 10, segment.length);
          parts.push(segment);
          pos = segEnd;
          continue;
        }
        keep = false; // XMP（撮影場所や編集履歴を含むことがある）など、Exif 以外の APP1 は消す
      } else if (marker === 0xe2) {
        // ICC プロファイル（色の情報）だけ残す。MPF（追加画像の目録）は消す
        keep = startsWithAscii(bytes, dataStart, "ICC_PROFILE\0");
      } else if (marker === 0xfe) {
        keep = false; // コメント
      } else if (marker >= 0xe3 && marker <= 0xef && marker !== 0xee) {
        keep = false; // APP3〜APP13・APP15（IPTC など）。APP14（Adobe 色情報）は残す
      }
      if (keep) parts.push(bytes.subarray(pos, segEnd));
      pos = segEnd;
    }
    return parts;
  }

  // PNG: EXIF とテキスト情報のチャンクを外す
  function stripPng(input) {
    const bytes = new Uint8Array(input);
    const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    if (!signature.every((value, i) => bytes[i] === value)) throw new Error("not a png");
    const drop = new Set(["eXIf", "tEXt", "iTXt", "zTXt", "tIME"]);
    const parts = [bytes.subarray(0, 8)];
    let pos = 8;
    while (pos + 12 <= bytes.length) {
      const length = ((bytes[pos] << 24) >>> 0) + (bytes[pos + 1] << 16) + (bytes[pos + 2] << 8) + bytes[pos + 3];
      const type = String.fromCharCode(bytes[pos + 4], bytes[pos + 5], bytes[pos + 6], bytes[pos + 7]);
      const end = pos + 12 + length;
      if (end > bytes.length) throw new Error("broken png");
      if (!drop.has(type)) parts.push(bytes.subarray(pos, end));
      pos = end;
      if (type === "IEND") break;
    }
    return parts;
  }

  // WebP: EXIF・XMP チャンクを外して、ヘッダーの「EXIFあり・XMPあり」の印も消す
  function stripWebp(input) {
    const bytes = new Uint8Array(input);
    if (!startsWithAscii(bytes, 0, "RIFF") || !startsWithAscii(bytes, 8, "WEBP")) throw new Error("not a webp");
    const chunks = [];
    let pos = 12;
    while (pos + 8 <= bytes.length) {
      const type = String.fromCharCode(bytes[pos], bytes[pos + 1], bytes[pos + 2], bytes[pos + 3]);
      const size = bytes[pos + 4] | (bytes[pos + 5] << 8) | (bytes[pos + 6] << 16) | ((bytes[pos + 7] << 24) >>> 0);
      const end = pos + 8 + size + (size % 2);
      if (pos + 8 + size > bytes.length) throw new Error("broken webp");
      if (type !== "EXIF" && type !== "XMP ") {
        const chunk = bytes.slice(pos, Math.min(end, bytes.length));
        if (type === "VP8X") chunk[8] &= ~(0x08 | 0x04);
        chunks.push(chunk);
      }
      pos = end;
    }
    const bodySize = 4 + chunks.reduce((sum, chunk) => sum + chunk.length, 0);
    const header = new Uint8Array(12);
    header.set(bytes.subarray(0, 12));
    new DataView(header.buffer).setUint32(4, bodySize, true);
    return [header, ...chunks];
  }

  // MP4 / MOV: 「moov」区画の中にある撮影場所の記録を消す（映像・音声には手を加えない）
  async function stripVideoLocation(file) {
    const readBytes = async (start, end) => new Uint8Array(await file.slice(start, end).arrayBuffer());
    let pos = 0;
    let moovStart = -1;
    let moovEnd = -1;
    while (pos + 8 <= file.size) {
      const head = await readBytes(pos, Math.min(pos + 16, file.size));
      const view = new DataView(head.buffer);
      let size = view.getUint32(0);
      const type = String.fromCharCode(head[4], head[5], head[6], head[7]);
      if (size === 1 && head.length >= 16) size = Number(view.getBigUint64(8));
      else if (size === 0) size = file.size - pos;
      if (size < 8) break;
      if (type === "moov") {
        moovStart = pos;
        moovEnd = Math.min(pos + size, file.size);
        break;
      }
      pos += size;
    }
    if (moovStart < 0) return { blob: file, changed: false };

    const moov = await readBytes(moovStart, moovEnd);
    let changed = false;
    const view = new DataView(moov.buffer);

    // ©xyz（座標）と loci（3GPP の位置情報）の箱を「free（空き領域）」に変えて中身を消す
    const targets = [[0xa9, 0x78, 0x79, 0x7a], [0x6c, 0x6f, 0x63, 0x69]];
    for (let i = 4; i + 4 <= moov.length; i++) {
      const hit = targets.some(t => moov[i] === t[0] && moov[i + 1] === t[1] && moov[i + 2] === t[2] && moov[i + 3] === t[3]);
      if (!hit) continue;
      const boxSize = view.getUint32(i - 4);
      if (boxSize < 8 || boxSize > 4096 || i - 4 + boxSize > moov.length) continue;
      moov.set([0x66, 0x72, 0x65, 0x65], i);
      moov.fill(0, i + 4, i - 4 + boxSize);
      changed = true;
    }

    // iPhone などが書く「+35.6895+139.6917+040.000/」形式（ISO 6709）の座標文字列を 0 に置き換える
    let text = "";
    for (let i = 0; i < moov.length; i++) text += String.fromCharCode(moov[i]);
    const iso6709 = /[+-]\d{1,2}(?:\.\d+)?[+-]\d{1,3}(?:\.\d+)?(?:[+-]\d+(?:\.\d+)?)?(?:CRS[\w:]*)?\//g;
    let match;
    while ((match = iso6709.exec(text))) {
      for (let i = 0; i < match[0].length; i++) {
        const code = match[0].charCodeAt(i);
        if (code >= 0x30 && code <= 0x39) moov[match.index + i] = 0x30;
      }
      changed = true;
    }

    if (!changed) return { blob: file, changed: false };
    return {
      blob: new Blob([file.slice(0, moovStart), moov, file.slice(moovEnd)], { type: file.type }),
      changed: true
    };
  }

  // HEIC など、上の方法で扱えない画像はブラウザで描き直して JPEG にする（このとき情報はすべて落ちる）
  async function reencodeToJpeg(file) {
    if (typeof createImageBitmap !== "function" || typeof document === "undefined") throw new Error("cannot re-encode");
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext("2d").drawImage(bitmap, 0, 0);
    if (bitmap.close) bitmap.close();
    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.95));
    if (!blob) throw new Error("cannot re-encode");
    return blob;
  }

  function fileKind(file) {
    const type = (file.type || "").toLowerCase();
    const ext = ((file.name || "").split(".").pop() || "").toLowerCase();
    if (type === "image/jpeg" || ext === "jpg" || ext === "jpeg") return "jpeg";
    if (type === "image/png" || ext === "png") return "png";
    if (type === "image/webp" || ext === "webp") return "webp";
    if (type === "image/gif" || ext === "gif") return "gif";
    if (type === "video/mp4" || type === "video/quicktime" || ext === "mp4" || ext === "mov" || ext === "m4v") return "mp4";
    if (type === "video/webm" || ext === "webm") return "webm";
    if (type.startsWith("image/")) return "other-image";
    if (type.startsWith("video/")) return "other-video";
    return "unknown";
  }

  function renameExt(name, ext) {
    const base = (name || "photo").replace(/\.[^.]+$/, "");
    return `${base}.${ext}`;
  }

  function toFile(blob, name, type) {
    if (typeof File === "function") return new File([blob], name, { type });
    blob.name = name;
    return blob;
  }

  // 公開してよい形に整えたファイルを返す。安全にできない形式はエラーにしてアップロードさせない
  async function sanitizeMediaFile(file) {
    const kind = fileKind(file);
    if (kind === "jpeg" || kind === "png" || kind === "webp") {
      const buffer = await file.arrayBuffer();
      try {
        const parts = kind === "jpeg" ? stripJpeg(buffer) : kind === "png" ? stripPng(buffer) : stripWebp(buffer);
        const type = kind === "jpeg" ? "image/jpeg" : kind === "png" ? "image/png" : "image/webp";
        return toFile(new Blob(parts, { type }), renameExt(file.name, kind === "jpeg" ? "jpg" : kind), type);
      } catch (_err) {
        const blob = await reencodeToJpeg(file);
        return toFile(blob, renameExt(file.name, "jpg"), "image/jpeg");
      }
    }
    if (kind === "gif" || kind === "webm") return file; // 位置情報を記録する仕組みが一般的でない形式
    if (kind === "mp4") {
      const { blob } = await stripVideoLocation(file);
      const type = file.type || "video/mp4";
      return blob === file ? file : toFile(blob, file.name, type);
    }
    if (kind === "other-image") {
      const blob = await reencodeToJpeg(file);
      return toFile(blob, renameExt(file.name, "jpg"), "image/jpeg");
    }
    throw new Error("unsupported media type");
  }

  const api = { sanitizeMediaFile, stripJpeg, stripPng, stripWebp, stripVideoLocation };
  if (typeof module === "object" && module.exports) module.exports = api;
  root.HibiMediaPrivacy = api;
})(typeof window !== "undefined" ? window : globalThis);
