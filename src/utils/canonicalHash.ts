/**
 * Deterministic canonical JSON serializer (recursively sorts object keys)
 * so cryptographic SHA-256 fingerprints are identical across browser and server.
 */
export function canonicalizeValue(value: unknown): unknown {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(canonicalizeValue);
  }
  const sortedObj: Record<string, unknown> = {};
  const keys = Object.keys(value as Record<string, unknown>).sort();
  for (const key of keys) {
    const val = (value as Record<string, unknown>)[key];
    if (val !== undefined) {
      sortedObj[key] = canonicalizeValue(val);
    }
  }
  return sortedObj;
}

export function canonicalStringify(value: unknown, pretty = false): string {
  const canonical = canonicalizeValue(value);
  return pretty ? JSON.stringify(canonical, null, 2) : JSON.stringify(canonical);
}

/**
 * Computes real SHA-256 hex digest with 0x prefix using Web Crypto API.
 */
export async function computeSha256Hex(input: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hex = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  return `0x${hex}`;
}

export async function hashCanonicalObject(obj: unknown): Promise<string> {
  return computeSha256Hex(canonicalStringify(obj, false));
}

export async function hashFileMetadata(file: File): Promise<string> {
  const sampleSlice = file.slice(0, Math.min(file.size, 65536));
  const buffer = await sampleSlice.arrayBuffer();
  const headerBytes = new Uint8Array(buffer);
  const meta = new TextEncoder().encode(`${file.name}:${file.size}:${file.lastModified}:`);
  const combined = new Uint8Array(meta.length + headerBytes.length);
  combined.set(meta, 0);
  combined.set(headerBytes, meta.length);
  const hashBuffer = await crypto.subtle.digest('SHA-256', combined);
  const hex = Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `0x${hex}`;
}

export function formatShortHash(hash: string, prefix = 10, suffix = 8): string {
  if (!hash || hash.length <= prefix + suffix + 3) return hash;
  return `${hash.slice(0, prefix)}...${hash.slice(-suffix)}`;
}

export function formatVideoTime(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.floor(totalSeconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
