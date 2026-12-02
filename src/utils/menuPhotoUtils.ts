import { QRBusinessPhoto } from '../types';

export const MAX_MENU_IMAGES = 5;

export function getMenuImagePhotoCount(img?: QRBusinessPhoto | null): number {
  if (!img) return 0;
  if (Array.isArray(img.pageUrls) && img.pageUrls.length > 0) {
    return img.pageUrls.length;
  }
  if (typeof img.pageCount === 'number' && img.pageCount > 1) {
    return img.pageCount;
  }
  if (typeof img.category === 'string') {
    const match = img.category.match(/^(\d+)-in-1/i);
    if (match) {
      const parsed = Number(match[1]);
      if (Number.isFinite(parsed) && parsed > 1) return parsed;
    }
  }
  return 1;
}

export function countMenuImagePhotos(images?: QRBusinessPhoto[] | null): number {
  if (!Array.isArray(images) || images.length === 0) return 0;
  return images.reduce((sum, img) => sum + getMenuImagePhotoCount(img), 0);
}
