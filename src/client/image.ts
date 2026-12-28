// Reduce la foto antes de enviarla: menos datos moviles, menos tokens y suficiente resolucion para leer el ticket.

export interface PreparedImage {
  data: string; // base64 sin prefijo
  mediaType: "image/jpeg";
  thumb: string; // data URL pequeno para la tarjeta
}

async function loadBitmap(file: File): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

function draw(source: ImageBitmap | HTMLImageElement, maxEdge: number, quality: number): Promise<Blob> {
  const w = source.width;
  const h = source.height;
  const scale = Math.min(1, maxEdge / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No se pudo procesar la imagen.");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("No se pudo codificar la imagen."))), "image/jpeg", quality);
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function prepareImage(file: File): Promise<PreparedImage> {
  const source = await loadBitmap(file);
  // 1280 px basta para leer la comanda y cuesta menos tokens que 1800 px.
  const [full, thumb] = await Promise.all([draw(source, 1280, 0.8), draw(source, 200, 0.7)]);
  if ("close" in source) source.close();
  const fullUrl = await blobToDataUrl(full);
  return {
    data: fullUrl.slice(fullUrl.indexOf(",") + 1),
    mediaType: "image/jpeg",
    thumb: await blobToDataUrl(thumb),
  };
}
