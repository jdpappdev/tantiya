let workerUrl;

const assetFolders = { cMapUrl: 'cmaps', standardFontDataUrl: 'standard_fonts', wasmUrl: 'wasm' };
class BundledPdfAssets {
  async fetch({ kind, filename }) {
    const data = __PDF_ASSETS__[assetFolders[kind] + '/' + filename];
    if (!data) throw new Error('This PDF uses a resource unavailable in the offline viewer.');
    return Uint8Array.from(atob(data), character => character.charCodeAt(0));
  }
}

export async function openPlanPdf(file) {
  if (!file.size || !/\.pdf$/i.test(file.name)) throw new Error('Choose a PDF plan.');
  if (file.size > 50 * 1024 * 1024) throw new Error('Choose a PDF no larger than 50 MB.');
  const [{ getDocument, PDFWorker }, data] = await Promise.all([
    import('pdfjs-dist/build/pdf.mjs'), file.arrayBuffer(),
  ]);
  workerUrl ??= URL.createObjectURL(new Blob([__PDF_WORKER_SOURCE__], { type: 'text/javascript' }));
  const port = new Worker(workerUrl);
  const worker = new PDFWorker({ port });
  let task;
  const failed = new Promise((_, reject) => {
    port.addEventListener('error', () => reject(new Error('The offline PDF reader could not start.')), { once: true });
  });
  try {
    task = getDocument({
      data, worker, BinaryDataFactory: BundledPdfAssets, useWorkerFetch: false, wasmUrl: './',
      cMapUrl: './', standardFontDataUrl: './', useSystemFonts: false, disableWorkerRendering: true, stopAtErrors: true,
      canvasMaxAreaInBytes: 32 * 1024 * 1024,
    });
    const pdf = await Promise.race([task.promise, failed]);
    return {
      pdf,
      async close() {
        try { await task.destroy(); } finally { worker.destroy(); port.terminate(); }
      },
    };
  } catch (error) {
    worker.destroy();
    port.terminate();
    if (error.name === 'PasswordException') throw new Error('Open an unlocked copy of this PDF.');
    throw error;
  }
}
