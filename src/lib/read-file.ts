import { scanWindow } from "./document-file";
import { readEvidence } from "./evidence";

function asJpeg(canvas: HTMLCanvasElement) {
  // oxlint-disable-next-line promise/avoid-new -- Canvas only exposes a callback encoder.
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(
            new Error("Unable to prepare the photo. Choose another image.")
          );
        }
      },
      "image/jpeg",
      0.9
    );
  });
}

async function preparePhoto(file: File, turn: number) {
  let source: Blob = file;
  if (file.type === "image/heic") {
    const { heicTo } = await import("heic-to/csp");
    source = await heicTo({ blob: file, type: "image/jpeg", quality: 0.94 });
  }
  const bitmap = await createImageBitmap(source, {
    imageOrientation: "from-image",
  });
  try {
    const scale = Math.min(1, 2700 / Math.max(bitmap.width, bitmap.height));
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = turn % 2 ? height : width;
    canvas.height = turn % 2 ? width : height;
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) {
      throw new Error("Unable to prepare the photo. Try another browser.");
    }
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.translate(canvas.width / 2, canvas.height / 2);
    context.rotate((turn * Math.PI) / 2);
    context.drawImage(bitmap, -width / 2, -height / 2, width, height);
    return canvas;
  } finally {
    bitmap.close();
  }
}

async function startOcr() {
  const { createWorker } = await import("tesseract.js");
  return await createWorker("eng", 1, {
    workerPath: "/ocr/worker.min.js",
    corePath: "/ocr/core",
    langPath: "/ocr/lang",
  });
}

type PageWindow = { first: number; last: number; total: number };
export type SupplierScan = { text: string; photo?: Blob; pages?: PageWindow };

async function readPdf(
  file: File,
  firstPage: number,
  report: (status: string) => void
): Promise<SupplierScan> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = "/ocr/pdf.worker.min.mjs";
  const task = pdfjs.getDocument({
    data: await file.arrayBuffer(),
    standardFontDataUrl: "/ocr/pdf-fonts/",
    cMapUrl: "/ocr/pdf-cmaps/",
    cMapPacked: true,
    wasmUrl: "/ocr/pdf-wasm/",
  });
  let worker: Awaited<ReturnType<typeof startOcr>> | undefined;
  try {
    const pdf = await task.promise;
    const first = Math.min(pdf.numPages, Math.max(1, firstPage));
    const last = Math.min(first + scanWindow - 1, pdf.numPages);
    const results = [];
    for (let number = first; number <= last; number += 1) {
      report(`Reading page ${number} of ${last}…`);
      const page = await pdf.getPage(number);
      try {
        const content = await page.getTextContent();
        const text = content.items
          .map((item) =>
            "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : ""
          )
          .join("")
          .trim();
        const fields = readEvidence(text);
        if (
          fields.ingredients ||
          fields.ambiguousIngredients ||
          (fields.reference && (fields.validFrom || fields.expires))
        ) {
          results.push(text);
          continue;
        }
        if (text.replaceAll(/[^\p{L}]/gu, "").length >= 65) {
          const operators = await page.getOperatorList();
          const imageOps = new Set<number>([
            pdfjs.OPS.paintImageXObject,
            pdfjs.OPS.paintInlineImageXObject,
          ]);
          if (
            !operators.fnArray.some((op) => imageOps.has(op)) &&
            !/\b(?:ingredients?|certificate)\b/iu.test(text)
          ) {
            results.push(text);
            continue;
          }
        }
        report(`Scanning page ${number} of ${last}…`);
        worker ??= await startOcr();
        const bounds = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({
          scale: Math.min(3, 2100 / Math.max(bounds.width, bounds.height)),
        });
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        try {
          await page.render({
            canvas,
            viewport,
            annotationMode: pdfjs.AnnotationMode.DISABLE,
          }).promise;
          const result = await worker.recognize(canvas);
          results.push(result.data.text.trim());
        } finally {
          canvas.width = 0;
        }
      } finally {
        page.cleanup();
      }
    }
    return {
      text: results.join("\n\f\n"),
      pages: { first, last, total: pdf.numPages },
    };
  } finally {
    await Promise.all([worker?.terminate(), task.destroy()]);
  }
}

export async function readSupplierFile(
  file: File,
  report: (status: string) => void,
  firstPage = 1,
  turn = 0
): Promise<SupplierScan> {
  if (file.type === "application/pdf") {
    return await readPdf(file, firstPage, report);
  }
  report("Preparing photo…");
  const canvas = await preparePhoto(file, turn);
  try {
    report("Reading text in the photo…");
    const worker = await startOcr();
    try {
      const result = await worker.recognize(canvas);
      return { text: result.data.text.trim(), photo: await asJpeg(canvas) };
    } finally {
      await worker.terminate();
    }
  } finally {
    canvas.width = 0;
  }
}
