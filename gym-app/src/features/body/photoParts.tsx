import { useEffect, useState } from 'react';
import { loadPhotoBytes } from '@/data/body';
import type { Photo, PhotoAngle } from '@/domain/types';
import { useBlobUrl } from '@/ui';

export const ANGLE_NAMES: Record<PhotoAngle, string> = { front: 'Front', side: 'Side', back: 'Back', other: 'Other' };

/** The small preview. Decorative: whatever wraps it says what it is. */
export function Thumb({ photo }: { photo: Photo }) {
  const url = useBlobUrl(photo.thumb, photo.mime);
  return url && <img src={url} alt="" loading="lazy" />;
}

/** The full picture, with the preview until it's loaded. */
export function usePhotoUrl(photo: Photo | undefined): string | null {
  const [full, setFull] = useState<{ id: string; bytes: ArrayBuffer } | null>(null);
  const id = photo?.id;
  useEffect(() => {
    if (!id) return;
    let on = true;
    loadPhotoBytes(id)
      .then((bytes) => {
        if (on && bytes) setFull({ id, bytes });
      })
      .catch((error) => console.error('Could not load the photo', error));
    return () => {
      on = false;
    };
  }, [id]);
  const bytes = full !== null && full.id === id ? full.bytes : photo?.thumb;
  return useBlobUrl(bytes, photo?.mime ?? 'image/jpeg');
}
