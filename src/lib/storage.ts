import { supabase } from './supabase';

/** Public bucket for listing screenshots. */
export const PRODUCT_IMAGES_BUCKET = 'product-images';
/** Private bucket for proof-of-delivery screenshots (signed URLs only). */
export const DELIVERY_EVIDENCE_BUCKET = 'delivery-evidence';

const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif'];
const MAX_IMAGE_MB = 5;
const MAX_EVIDENCE_MB = 10;

/** Returns an error message when the file is not acceptable, otherwise null. */
export function validateImage(file: File, kind: 'product' | 'evidence' = 'product'): string | null {
  const maxMb = kind === 'evidence' ? MAX_EVIDENCE_MB : MAX_IMAGE_MB;
  if (!ALLOWED_TYPES.includes(file.type)) return 'Only PNG, JPG, WEBP, GIF or AVIF images are allowed';
  if (file.size > maxMb * 1024 * 1024) return `Image must be ${maxMb} MB or smaller`;
  return null;
}

function newFileName(file: File): string {
  const ext = (file.name.split('.').pop() ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const allowed = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif'];
  const suffix = allowed.includes(ext) ? (ext === 'jpeg' ? 'jpg' : ext) : 'jpg';
  return `${crypto.randomUUID()}.${suffix}`;
}

async function upload(bucket: string, path: string, file: File): Promise<string> {
  const { error } = await supabase.storage.from(bucket).upload(path, file, {
    cacheControl: '3600',
    upsert: false,
    contentType: file.type,
  });
  if (error) throw new Error(error.message);
  return path;
}

/**
 * Upload a listing screenshot into the public bucket and return its public URL.
 * The path is namespaced by the uploader so nobody can overwrite anyone else's file.
 */
export async function uploadProductImage(userId: string, file: File): Promise<string> {
  const problem = validateImage(file, 'product');
  if (problem) throw new Error(problem);
  const path = `${userId}/${newFileName(file)}`;
  await upload(PRODUCT_IMAGES_BUCKET, path, file);
  const { data } = supabase.storage.from(PRODUCT_IMAGES_BUCKET).getPublicUrl(path);
  return data.publicUrl;
}

/**
 * Upload a proof-of-delivery screenshot into the private bucket.
 * Returns the storage path — it is saved on the order item and only parties
 * to that order (buyer, seller, admin) can resolve it to a signed URL.
 */
export async function uploadDeliveryEvidence(orderId: string, file: File): Promise<string> {
  const problem = validateImage(file, 'evidence');
  if (problem) throw new Error(problem);
  const path = `${orderId}/${newFileName(file)}`;
  return upload(DELIVERY_EVIDENCE_BUCKET, path, file);
}

/** Short-lived signed URL for a private file; null when it cannot be resolved. */
export async function signedUrl(bucket: string, path: string, expiresIn = 3600): Promise<string | null> {
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, expiresIn);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

/** Resolve many private evidence paths to signed URLs in one pass. */
export async function signedUrls(
  bucket: string,
  paths: string[],
  expiresIn = 3600,
): Promise<Record<string, string>> {
  const unique = [...new Set(paths.filter(Boolean))];
  if (!unique.length) return {};
  const { data, error } = await supabase.storage.from(bucket).createSignedUrls(unique, expiresIn);
  if (error || !data) return {};
  const out: Record<string, string> = {};
  for (const entry of data) {
    if (entry.signedUrl && entry.path) out[entry.path] = entry.signedUrl;
  }
  return out;
}
