// Receipt and vehicle photos live in the private Supabase Storage bucket "photos",
// under <user id>/<uuid>.<ext>. Database columns store that storage path, so the photo
// shows on every device. If an upload fails (offline), the column keeps the local file
// URI and uploadPendingPhotos() retries later from the device that has the file.
import { Platform } from 'react-native';
import { useEffect, useState } from 'react';
import 'react-native-get-random-values';
import { v4 as uuidv4 } from 'uuid';
import { supabase } from './supabase';

const BUCKET = 'photos';
const SIGNED_URL_TTL_S = 60 * 60;

const isLocalUri = (v: string) => /^(file|content|blob|data|ph|assets-library):/i.test(v);
const isRemoteUrl = (v: string) => /^https?:/i.test(v);
/** A value that refers to an object in the photos bucket. */
export const isStoragePath = (v?: string | null): v is string => !!v && !isLocalUri(v) && !isRemoteUrl(v);

const guessExtension = (uri: string, contentType?: string) => {
  const fromType = contentType?.split('/')[1]?.replace('jpeg', 'jpg');
  if (fromType && /^[a-z0-9]+$/.test(fromType)) return fromType;
  const m = uri.split('?')[0].match(/\.([a-z0-9]{2,5})$/i);
  return m ? m[1].toLowerCase() : 'jpg';
};

const readBytes = async (uri: string): Promise<{ body: ArrayBuffer; contentType: string }> => {
  if (Platform.OS === 'web') {
    const res = await fetch(uri);
    const blob = await res.blob();
    return { body: await blob.arrayBuffer(), contentType: blob.type || 'image/jpeg' };
  }
  const { File } = await import('expo-file-system');
  const file = new File(uri);
  if (!file.exists) throw new Error('Local photo file no longer exists');
  const ext = guessExtension(uri);
  return { body: await file.arrayBuffer(), contentType: ext === 'png' ? 'image/png' : 'image/jpeg' };
};

/** Uploads a local photo and returns its storage path. Throws when offline or signed out. */
export const uploadPhoto = async (localUri: string): Promise<string> => {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Not signed in');
  const { body, contentType } = await readBytes(localUri);
  const path = `${session.user.id}/${uuidv4()}.${guessExtension(localUri, contentType)}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, body, { contentType, upsert: false });
  if (error) throw error;
  return path;
};

/**
 * Value to save for a photo field: unchanged if already uploaded/empty, otherwise
 * the uploaded storage path, falling back to the local URI so nothing is lost offline.
 */
export const preparePhotoForSave = async (value: string): Promise<string> => {
  if (!value || !isLocalUri(value)) return value;
  try {
    return await uploadPhoto(value);
  } catch (e: any) {
    console.warn('Photo upload deferred:', e?.message ?? e);
    // blob:/data: URIs on web don't survive a reload, so there is nothing to retry later.
    return Platform.OS === 'web' ? '' : value;
  }
};

const PHOTO_COLUMNS: { table: string; column: string }[] = [
  { table: 'vehicles', column: 'profile_photo_uri' },
  { table: 'refueling_events', column: 'receipt_image_uri' },
  { table: 'maintenance_events', column: 'receipt_image_uri' },
  { table: 'accessories', column: 'receipt_image_uri' },
  { table: 'expenses', column: 'receipt_image_uri' },
];

/** Uploads photos that were saved while offline, if this device still has the file. */
export const uploadPendingPhotos = async (db: { getAll: <T>(sql: string, params?: any[]) => Promise<T[]>; execute: (sql: string, params?: any[]) => Promise<unknown> }) => {
  if (Platform.OS === 'web') return;
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return;
  const { File } = await import('expo-file-system');

  for (const { table, column } of PHOTO_COLUMNS) {
    const rows = await db.getAll<{ id: string; uri: string }>(
      `SELECT id, ${column} AS uri FROM ${table} WHERE ${column} LIKE 'file:%' OR ${column} LIKE 'content:%'`
    );
    for (const row of rows) {
      if (!new File(row.uri).exists) continue; // taken on another device, or cache was cleared
      try {
        const path = await uploadPhoto(row.uri);
        // Only replace if nobody changed the photo meanwhile.
        await db.execute(`UPDATE ${table} SET ${column} = ? WHERE id = ? AND ${column} = ?`, [path, row.id, row.uri]);
      } catch (e: any) {
        console.warn('Pending photo upload failed:', e?.message ?? e);
        return; // likely offline; try again next launch
      }
    }
  }
};

const urlCache = new Map<string, { url: string; expires: number }>();

/** Resolves a stored photo value to something <Image> can display (or null). */
export const resolvePhotoUrl = async (value?: string | null): Promise<string | null> => {
  if (!value) return null;
  if (!isStoragePath(value)) return value;
  const cached = urlCache.get(value);
  if (cached && cached.expires > Date.now()) return cached.url;
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(value, SIGNED_URL_TTL_S);
  if (error || !data?.signedUrl) return null;
  urlCache.set(value, { url: data.signedUrl, expires: Date.now() + (SIGNED_URL_TTL_S - 60) * 1000 });
  return data.signedUrl;
};

export function usePhotoUrl(value?: string | null): string | null {
  const [url, setUrl] = useState<string | null>(() => (value && !isStoragePath(value) ? value : urlCache.get(value ?? '')?.url ?? null));
  useEffect(() => {
    let alive = true;
    resolvePhotoUrl(value).then(u => { if (alive) setUrl(u); });
    return () => { alive = false; };
  }, [value]);
  return url;
}
