Reads text from photos and scanned PDFs, on the device. Unchanged copies, loaded only when a picture is imported:

- `tesseract.min.js`, `worker.min.js`: npm `tesseract.js` 5.1.1, [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0)
- `tesseract-core-simd-lstm.wasm.js`: npm `tesseract.js-core` 5.1.1, Apache License 2.0
- `eng.traineddata`: `4.0.0_best_int/eng.traineddata.gz` from npm `@tesseract.js-data/eng` 1.0.0, trained by the Tesseract project, Apache
  License 2.0. It is still gzipped; the name has no `.gz` because Android's build tools would unpack and rename it.
