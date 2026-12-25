import { newId } from '@/domain/ids';
import type { DayKey, Photo, PhotoAngle } from '@/domain/types';

/**
 * Turns whatever the camera or library gives (often HEIC, often 12 megapixels)
 * into a reasonably sized JPEG and a small preview. Drawing it again also
 * removes the hidden details, such as where the picture was taken.
 */

const FULL = 1600;
const THUMB = 400;

type Drawable = { source: CanvasImageSource; width: number; height: number; done: () => void };

async function decode(file: Blob): Promise<Drawable> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    return { source: bitmap, width: bitmap.width, height: bitmap.height, done: () => bitmap.close() };
  } catch {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch {
      URL.revokeObjectURL(url);
      throw new Error('This picture can’t be read. Try a screenshot of it, or another one.');
    }
    return { source: image, width: image.naturalWidth, height: image.naturalHeight, done: () => URL.revokeObjectURL(url) };
  }
}

async function draw(image: Drawable, longest: number, quality: number): Promise<{ bytes: ArrayBuffer; width: number; height: number }> {
  const scale = Math.min(1, longest / Math.max(image.width, image.height));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('The phone is out of memory. Close other apps and try again.');
  context.drawImage(image.source, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
  // iPhones keep the memory of a canvas for a while unless it's emptied.
  canvas.width = 0;
  canvas.height = 0;
  if (!blob) throw new Error('The phone is out of memory. Close other apps and try again.');
  return { bytes: await blob.arrayBuffer(), width, height };
}

export async function preparePhoto(file: Blob, day: DayKey, angle: PhotoAngle): Promise<{ photo: Photo; bytes: ArrayBuffer }> {
  const image = await decode(file);
  try {
    if (image.width === 0 || image.height === 0) throw new Error('This picture is empty.');
    const full = await draw(image, FULL, 0.85);
    const thumb = await draw(image, THUMB, 0.8);
    return {
      photo: {
        id: newId(), day, angle, note: '', bringUp: [], width: full.width, height: full.height,
        mime: 'image/jpeg', thumb: thumb.bytes, createdAt: Date.now(),
      },
      bytes: full.bytes,
    };
  } finally {
    image.done();
  }
}
