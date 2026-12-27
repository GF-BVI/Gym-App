import { allPhotos, putPhotos } from './photos';
import { readState } from './store';
import type { State } from './types';

export const today = () => new Date().toLocaleDateString('sv');
export function download(data: Blob | string, name: string) {
  const url = URL.createObjectURL(typeof data === 'string' ? new Blob([data], { type: 'application/json' }) : data);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 20000);
}

/** Everything in one file: the training data, with the photos of every profile beside it. */
export async function fullBackup(state: State): Promise<{ file: Blob; photos: number }> {
  const photos = await allPhotos();
  return { file: new Blob([JSON.stringify({ ...state, photos })], { type: 'application/json' }), photos: photos.length };
}

/** Names the file after the people on this phone, so that backups of two phones in one folder stay apart. */
export const backupName = (state: State) => `gym-app-${state.profiles.map((p) => p.name.normalize('NFKD').replace(/[^\w]+/g, '')).filter(Boolean).slice(0, 3).join('-') || 'backup'}-${today()}`;
/** The backup as a text file, because browsers don't let apps share other data files. Null when this browser can't share files. */
export async function shareable(state: State, withPhotos: boolean): Promise<File | null> {
  const blob = withPhotos ? (await fullBackup(state)).file : new Blob([JSON.stringify(state)]);
  const file = new File([blob], `${backupName(state)}.txt`, { type: 'text/plain' });
  return canShareFiles(file) ? file : null;
}
export const canShareFiles = (file = new File(['x'], 'x.txt', { type: 'text/plain' })) => { try { return !!navigator.canShare?.({ files: [file] }); } catch { return false; } };

export interface Backup { state: State; dropped: number; photos: unknown[] }
/** Reads a backup file, with or without photos. Null when it is something else. */
export function readBackup(text: string): Backup | null {
  const read = readState(text);
  if (!read || !read.state.profiles.length) return null;
  const { photos } = JSON.parse(text) as { photos?: unknown };
  return { ...read, photos: Array.isArray(photos) ? photos : [] };
}
export const restorePhotoList = (photos: unknown[], state: State) => putPhotos(photos, new Set(state.profiles.map((p) => p.id)));
