import type { ImageAttachment } from '../types/edvanta';

export const MAX_IMAGE_ATTACHMENTS = 4;
export const MAX_RAW_IMAGE_BYTES = 12 * 1024 * 1024; // 12 MB raw camera photo before resize
export const MAX_DIMENSION_PX = 1600;

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

function loadImageElement(file: File): Promise<{ img: HTMLImageElement; revoke: () => void }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, revoke: () => URL.revokeObjectURL(objectUrl) });
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`Unable to read "${file.name}". Please choose a valid JPG, PNG, or WebP photo.`));
    };
    img.src = objectUrl;
  });
}

export function computeScaledDimensions(
  width: number,
  height: number,
  maxDimension = MAX_DIMENSION_PX
): { width: number; height: number } {
  if (width <= 0 || height <= 0) {
    return { width: 800, height: 600 };
  }
  const largest = Math.max(width, height);
  if (largest <= maxDimension) {
    return { width: Math.round(width), height: Math.round(height) };
  }
  const ratio = maxDimension / largest;
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
  };
}

export async function compressImageFile(file: File): Promise<ImageAttachment> {
  if (!file.type.startsWith('image/')) {
    throw new Error(`"${file.name}" is not an image file. Upload JPG, PNG, or WebP photos.`);
  }
  if (file.size > MAX_RAW_IMAGE_BYTES) {
    throw new Error(`"${file.name}" exceeds 12 MB. Please select a smaller photo.`);
  }

  const { img, revoke } = await loadImageElement(file);
  try {
    const naturalW = img.naturalWidth || img.width;
    const naturalH = img.naturalHeight || img.height;
    const target = computeScaledDimensions(naturalW, naturalH, MAX_DIMENSION_PX);

    const canvas = document.createElement('canvas');
    canvas.width = target.width;
    canvas.height = target.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser image processing is unavailable right now.');
    }

    // Fill white background cleanly for transparent PNG screenshots before JPEG compression
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, target.width, target.height);
    ctx.drawImage(img, 0, 0, target.width, target.height);

    let quality = 0.84;
    let dataUrl = canvas.toDataURL('image/jpeg', quality);
    let base64Data = dataUrl.split(',')[1] || '';

    // If compressed photo is still over ~1.4 MB, compress one step tighter
    if (base64Data.length * 0.75 > 1.4 * 1024 * 1024) {
      quality = 0.68;
      dataUrl = canvas.toDataURL('image/jpeg', quality);
      base64Data = dataUrl.split(',')[1] || '';
    }

    const sizeBytes = Math.round(base64Data.length * 0.75);
    return {
      id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: file.name || 'camera-photo.jpg',
      mimeType: 'image/jpeg',
      base64Data,
      previewUrl: dataUrl,
      width: target.width,
      height: target.height,
      sizeBytes,
    };
  } finally {
    revoke();
  }
}
