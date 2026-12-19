import type { MediaItem } from '../state/types';

const photoPath = (filename: string) => `/demo/${filename}`;

export const DEFAULT_PHOTOS: MediaItem[] = [
  { id: 'demo-01', kind: 'image', name: 'demo-01.jpg', width: 1920, height: 1280, libraryPath: photoPath('demo-01.jpg') },
  { id: 'demo-02', kind: 'image', name: 'demo-02.jpg', width: 1920, height: 1280, libraryPath: photoPath('demo-02.jpg') },
  { id: 'demo-03', kind: 'image', name: 'demo-03.jpg', width: 1920, height: 1280, libraryPath: photoPath('demo-03.jpg') },
  { id: 'demo-04', kind: 'image', name: 'demo-04.jpg', width: 1920, height: 1280, libraryPath: photoPath('demo-04.jpg') },
  { id: 'demo-05', kind: 'image', name: 'demo-05.jpg', width: 1920, height: 1280, libraryPath: photoPath('demo-05.jpg') },
  { id: 'demo-06', kind: 'image', name: 'demo-06.jpg', width: 1920, height: 1280, libraryPath: photoPath('demo-06.jpg') },
  { id: 'demo-07', kind: 'image', name: 'demo-07.jpg', width: 1920, height: 1280, libraryPath: photoPath('demo-07.jpg') },
  { id: 'demo-08', kind: 'image', name: 'demo-08.jpg', width: 1920, height: 1280, libraryPath: photoPath('demo-08.jpg') },
  { id: 'demo-09', kind: 'image', name: 'demo-09.jpg', width: 1920, height: 1280, libraryPath: photoPath('demo-09.jpg') },
  { id: 'demo-10', kind: 'image', name: 'demo-10.jpg', width: 1920, height: 1280, libraryPath: photoPath('demo-10.jpg') },
];

export function getDefaultPhotoIds(): string[] {
  return DEFAULT_PHOTOS.map(p => p.id);
}