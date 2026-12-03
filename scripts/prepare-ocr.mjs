import { cp, mkdir, readdir } from "node:fs/promises";

const out = "public/ocr";
await Promise.all([
  mkdir(`${out}/core`, { recursive: true }),
  mkdir(`${out}/lang`, { recursive: true }),
]);

const core = "node_modules/tesseract.js-core";
const pdf = "node_modules/pdfjs-dist";
const coreFiles = await readdir(core);
const variants = coreFiles.filter((file) => file.includes("-lstm.wasm"));
await Promise.all([
  cp("node_modules/tesseract.js/dist/worker.min.js", `${out}/worker.min.js`),
  cp(
    "node_modules/tesseract.js/dist/worker.min.js.LICENSE.txt",
    `${out}/worker.min.js.LICENSE.txt`
  ),
  cp(
    "node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
    `${out}/lang/eng.traineddata.gz`
  ),
  cp(`${core}/LICENSE`, `${out}/core/LICENSE`),
  ...variants.map((file) => cp(`${core}/${file}`, `${out}/core/${file}`)),
  cp(`${pdf}/LICENSE`, `${out}/pdf-license.txt`),
  cp(`${pdf}/legacy/build/pdf.worker.min.mjs`, `${out}/pdf.worker.min.mjs`),
  cp(`${pdf}/standard_fonts`, `${out}/pdf-fonts`, { recursive: true }),
  cp(`${pdf}/cmaps`, `${out}/pdf-cmaps`, { recursive: true }),
  cp(`${pdf}/wasm`, `${out}/pdf-wasm`, { recursive: true }),
]);
