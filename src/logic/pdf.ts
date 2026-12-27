import { bestText, rowsOf } from './importer';
import { readPicture } from './ocr';

/** Reads the text of a PDF on the phone itself. A page that is only a picture goes to the picture reader. The reader's files come from the app's own address. */
export async function readPdf(file: Blob, onProgress: (share: number) => void): Promise<string> {
  const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  GlobalWorkerOptions.workerSrc = new URL('pdf/pdf.worker.min.mjs', document.baseURI).href;
  const base = new URL('pdf', document.baseURI).href;
  const task = getDocument({ data: await file.arrayBuffer(), enableXfa: false, standardFontDataUrl: `${base}/standard_fonts/`, wasmUrl: `${base}/wasm/`, useWorkerFetch: false });
  try {
    const doc = await task.promise;
    const count = Math.min(12, doc.numPages);
    const pages: string[] = [];
    for (let n = 1; n <= count; n++) {
      const page = await doc.getPage(n);
      const { items } = await page.getTextContent();
      const words = items.flatMap((i) => ('str' in i && i.str.trim() ? [{ text: i.str, x0: i.transform[4], x1: i.transform[4] + i.width, y0: -i.transform[5] - (i.height || 10), y1: -i.transform[5] }] : []));
      if (words.length > 8) pages.push(rowsOf([words]));
      else {
        const view = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: Math.min(3, 1700 / view.width) });
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        await page.render({ canvas, viewport }).promise;
        const picture = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
        if (picture) pages.push(bestText(await readPicture(picture, (x) => onProgress((n - 1 + x) / count), true)));
      }
      onProgress(n / count);
    }
    return pages.join('\n');
  } finally { await task.destroy(); }
}
