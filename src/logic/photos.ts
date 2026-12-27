/** Progress photos. They live in this browser's own database, never in the backup text and never online. */
export type Pose = 'front' | 'side' | 'back';
export interface Photo { id: string; profileId: string; at: string; pose: Pose; blob: Blob }

function open(): Promise<IDBDatabase> {
  return new Promise((done, fail) => {
    const r = indexedDB.open('gym-app-photos', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('photos', { keyPath: 'id' });
    r.onsuccess = () => done(r.result);
    r.onerror = () => fail(r.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((done, fail) => {
      const tx = db.transaction('photos', mode);
      const r = fn(tx.objectStore('photos'));
      tx.oncomplete = () => done(r.result);
      tx.onerror = tx.onabort = () => fail(tx.error);
    });
  } finally { db.close(); }
}

export const photosOf = async (profileId: string) =>
  (await run<Photo[]>('readonly', (s) => s.getAll())).filter((p) => p.profileId === profileId).sort((a, b) => b.at.localeCompare(a.at));
export const savePhoto = (p: Photo) => run('readwrite', (s) => s.put(p));
export const deletePhoto = (id: string) => run('readwrite', (s) => s.delete(id));
export async function deletePhotosOf(profileId: string) {
  for (const p of await photosOf(profileId)) await deletePhoto(p.id);
}

/** Makes the picture smaller. Drawing it again also drops hidden details such as where it was taken. */
export async function shrink(file: Blob, most = 1400): Promise<Blob> {
  const pic = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const k = Math.min(1, most / Math.max(pic.width, pic.height));
  const c = document.createElement('canvas');
  c.width = Math.round(pic.width * k);
  c.height = Math.round(pic.height * k);
  c.getContext('2d')!.drawImage(pic, 0, 0, c.width, c.height);
  pic.close();
  return new Promise((done, fail) => c.toBlob((b) => (b ? done(b) : fail(new Error('no picture'))), 'image/jpeg', 0.85));
}

const asText = (b: Blob) => new Promise<string>((done, fail) => { const r = new FileReader(); r.onload = () => done(r.result as string); r.onerror = () => fail(r.error); r.readAsDataURL(b); });

interface Packed { id: string; profileId: string; at: string; pose: Pose; data: string }
/** Photos of every profile as text, for the full backup file. */
export async function allPhotos(): Promise<Packed[]> {
  if (typeof indexedDB === 'undefined') return [];
  const list = await run<Photo[]>('readonly', (s) => s.getAll());
  return Promise.all(list.map(async ({ blob, ...p }) => ({ ...p, data: await asText(blob) })));
}
/** Puts photos from a full backup back under their own profiles. Returns how many. */
export async function putPhotos(list: unknown[], profiles: Set<string>): Promise<number> {
  let n = 0;
  for (const x of list as Packed[]) {
    const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(x?.data);
    if (!m || typeof x.id !== 'string' || !profiles.has(x.profileId) || !['front', 'side', 'back'].includes(x.pose) || Number.isNaN(Date.parse(x.at))) continue;
    await savePhoto({ id: x.id, profileId: x.profileId, at: x.at, pose: x.pose, blob: new Blob([Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0))], { type: 'image/jpeg' }) });
    n++;
  }
  return n;
}

export async function photoBackup(profileId: string): Promise<Blob> {
  const photos = await Promise.all((await photosOf(profileId)).map(async ({ blob, ...p }) => ({ ...p, data: await asText(blob) })));
  return new Blob([JSON.stringify({ gymAppPhotos: 1, photos })], { type: 'application/json' });
}

/** Adds the photos from a backup file to a profile. Returns how many, or null when the file is something else. */
export async function restorePhotos(text: string, profileId: string): Promise<number | null> {
  let raw: { gymAppPhotos?: number; photos?: { id: string; at: string; pose: Pose; data: string }[] };
  try { raw = JSON.parse(text); } catch { return null; }
  if (raw?.gymAppPhotos !== 1 || !Array.isArray(raw.photos)) return null;
  let n = 0;
  for (const { data, id, at, pose } of raw.photos) {
    const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(data);
    if (!m || typeof id !== 'string' || !['front', 'side', 'back'].includes(pose) || Number.isNaN(Date.parse(at))) continue;
    const bytes = Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0));
    await savePhoto({ id: `${profileId}-${id}`.slice(-60), profileId, at, pose, blob: new Blob([bytes], { type: 'image/jpeg' }) });
    n++;
  }
  return n;
}
