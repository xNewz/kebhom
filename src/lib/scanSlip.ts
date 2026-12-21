import { parseSlip } from "./slip";

export async function scanSlip(file: File, signal: AbortSignal) {
  const image = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  try {
    signal.throwIfAborted();
    const scale = Math.min(2, 1500 / image.width, 2600 / Math.max(image.width, image.height));
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = "high";
    ctx.filter = "grayscale(1) contrast(125%)";
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  } finally {
    image.close();
  }

  const { createWorker, PSM } = await import("tesseract.js");
  signal.throwIfAborted();
  const worker = await createWorker("tha+eng");
  const stop = () => { void worker.terminate(); };
  signal.addEventListener("abort", stop, { once: true });
  try {
    signal.throwIfAborted();
    const first = await worker.recognize(canvas);
    const result = parseSlip(first.data.text);
    if (result.amount && result.date && result.time) return result;
    signal.throwIfAborted();
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
    const second = await worker.recognize(canvas);
    const fullText = first.data.text + "\n\n" + second.data.text;
    const combined = parseSlip(fullText);
    if (!combined.date && combined.time) {
      signal.throwIfAborted();
      const header = document.createElement("canvas");
      header.width = Math.min(canvas.width, 1000);
      header.height = Math.round(canvas.height * header.width / canvas.width * 0.35);
      const ctx = header.getContext("2d")!;
      ctx.drawImage(canvas, 0, 0, header.width, canvas.height * header.width / canvas.width);
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
      const retry = await worker.recognize(header);
      const candidate = parseSlip(retry.data.text);
      if (candidate.time === combined.time && candidate.date) {
        // Preserve ambiguity when full-image passes already found conflicting dates.
        combined.date = parseSlip(fullText + "\n" + retry.data.text).date;
      }
    }
    return combined;
  } finally {
    signal.removeEventListener("abort", stop);
    stop();
  }
}
