import type { Word } from './shot';

/** Turns RGBA pixels into dark text on white, whatever the colours were. */
export function evenOut(d: Uint8ClampedArray, w: number, h: number): Uint8ClampedArray {
  const v = new Uint8Array(w * h);
  const sum = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++)
    for (let x = 0, row = 0; x < w; x++) {
      const i = y * w + x;
      row += v[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11;
      sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + row;
    }
  const r = Math.round(w / 14);
  const out = new Uint8ClampedArray(d.length).fill(255);
  for (let y = 0; y < h; y++) {
    const [y0, y1] = [Math.max(0, y - r), Math.min(h, y + r + 1)];
    for (let x = 0; x < w; x++) {
      const [x0, x1] = [Math.max(0, x - r), Math.min(w, x + r + 1)];
      const mean = (sum[y1 * (w + 1) + x1] - sum[y0 * (w + 1) + x1] - sum[y1 * (w + 1) + x0] + sum[y0 * (w + 1) + x0]) / ((y1 - y0) * (x1 - x0));
      const off = Math.abs(v[y * w + x] - mean);
      const i = (y * w + x) * 4;
      out[i] = out[i + 1] = out[i + 2] = 255 - Math.max(0, off - 18) * 3;
    }
  }
  return out;
}

/** Dark text on white for a screen in one colour scheme: only turned around when it is dark. */
function plain(d: Uint8ClampedArray): Uint8ClampedArray {
  const out = new Uint8ClampedArray(d);
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) { out[i] = out[i + 1] = out[i + 2] = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; sum += out[i]; }
  if (sum / (d.length / 4) < 110) for (let i = 0; i < d.length; i += 4) out[i] = out[i + 1] = out[i + 2] = 255 - out[i];
  return out;
}

/** Rubs out the thin ruled lines of a table, which otherwise hide single digits from the reader. Changes the pixels in place. */
export function dropLines(d: Uint8ClampedArray, w: number, h: number): void {
  const dark = new Uint8Array(w * h);
  for (let i = 0; i < dark.length; i++) dark[i] = d[i * 4] < 205 ? 1 : 0;
  const gone = new Uint8Array(w * h);
  /** Marks runs of dark pixels at least `long` long, where the dark is at most `thin` deep the other way. */
  const sweep = (rows: number, cols: number, at: (r: number, c: number) => number, long: number, thin: number) => {
    const depth = (r: number, c: number) => {
      let n = 1;
      for (let i = r - 1; i >= 0 && n <= thin && dark[at(i, c)]; i--) n++;
      for (let i = r + 1; i < rows && n <= thin && dark[at(i, c)]; i++) n++;
      return n;
    };
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        if (!dark[at(r, c)]) continue;
        const from = c;
        while (c < cols && dark[at(r, c)]) c++;
        if (c - from >= long) for (let i = from; i < c; i++) if (depth(r, i) <= thin) gone[at(r, i)] = 1;
      }
  };
  sweep(h, w, (r, c) => r * w + c, Math.round(w / 14), 6);
  sweep(w, h, (r, c) => c * w + r, Math.round(w / 38), 6);
  for (let i = 0; i < gone.length; i++) if (gone[i]) d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255;
}

/** Reads the text in a picture on the phone itself. The reader's files come from the app's own address, and the picture goes nowhere.
 *  Each picture is read twice, because coloured headers and grey cards need different preparation. Returns both readings. `page` suits pages and tables, which lose single digits otherwise. */
export async function readPicture(file: Blob, onProgress: (share: number) => void, page = false): Promise<Word[][][]> {
  const pic = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const k = Math.min(2, Math.max(1, 1080 / pic.width));
  const c = document.createElement('canvas');
  c.width = Math.round(pic.width * k);
  c.height = Math.round(pic.height * k);
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(pic, 0, 0, c.width, c.height);
  pic.close();
  const img = g.getImageData(0, 0, c.width, c.height);
  const readings = [plain(img.data), evenOut(img.data, c.width, c.height)];
  if (page) for (const pixels of readings) dropLines(pixels, c.width, c.height);

  const { createWorker, PSM } = await import('tesseract.js');
  const base = new URL('ocr', document.baseURI).href;
  let pass = 0;
  const worker = await createWorker('eng', 1, {
    workerPath: `${base}/worker.min.js`, corePath: base, langPath: base, workerBlobURL: false,
    logger: (m) => { if (m.status === 'recognizing text') onProgress((pass + m.progress) / readings.length); },
  });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: page ? PSM.AUTO : PSM.SPARSE_TEXT });
    const out: Word[][][] = [];
    for (const pixels of readings) {
      img.data.set(pixels);
      g.putImageData(img, 0, 0);
      const { data } = await worker.recognize(c, {}, { blocks: true });
      out.push((data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.map((l) => l.words.filter((w) => w.confidence > 30).map((w) => ({ text: w.text, ...w.bbox }))))));
      pass++;
    }
    return out;
  } finally { await worker.terminate(); }
}
