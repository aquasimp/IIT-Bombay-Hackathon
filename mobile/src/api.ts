import Constants from 'expo-constants';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import type { CaseResponse, LocalAttachment } from './types';

export const ALLOWED_IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg']);
export const ALLOWED_AUDIO_EXTS = new Set(['mp3', 'wav', 'm4a']);
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_AUDIO_BYTES = 25 * 1024 * 1024;

export function getDefaultApiBaseUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_BASE_URL || '';
  const extraUrl =
    (Constants.expoConfig?.extra as { apiBaseUrl?: string } | undefined)?.apiBaseUrl || '';
  return (envUrl || extraUrl).trim().replace(/\/+$/, '');
}

export function normalizeBaseUrl(raw: string): string {
  return (raw || '').trim().replace(/\/+$/, '');
}

export function validateAttachment(
  attachment: LocalAttachment,
  kind: 'image' | 'audio'
): string | null {
  const ext = (attachment.name.split('.').pop() || '').toLowerCase();
  if (kind === 'image') {
    if (!ALLOWED_IMAGE_EXTS.has(ext)) {
      return `Unsupported image extension '.${ext || 'unknown'}'. Use .png or .jpg.`;
    }
    if (attachment.sizeBytes > MAX_IMAGE_BYTES) {
      return 'Screenshot exceeds 10 MB limit.';
    }
  } else {
    if (!ALLOWED_AUDIO_EXTS.has(ext)) {
      return `Unsupported audio extension '.${ext || 'unknown'}'. Use .mp3, .wav, or .m4a.`;
    }
    if (attachment.sizeBytes > MAX_AUDIO_BYTES) {
      return 'Audio file exceeds 25 MB limit.';
    }
  }
  return null;
}

interface PresignResponse {
  key: string;
  uploadUrl: string;
  fields: Record<string, string>;
  contentType: string;
  maxBytes: number;
  expiresIn: number;
}

async function apiJson<T>(
  baseUrl: string,
  path: string,
  init?: RequestInit
): Promise<T> {
  const normalized = normalizeBaseUrl(baseUrl);
  if (!normalized) {
    throw new Error('API Base URL is not configured.');
  }
  const resp = await fetch(`${normalized}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const err = new Error((data as { error?: string }).error || `API Error ${resp.status}`);
    (err as Error & { status?: number }).status = resp.status;
    throw err;
  }
  return data as T;
}

export async function testApiConnection(baseUrl: string): Promise<{ ok: boolean; detail: string }> {
  const normalized = normalizeBaseUrl(baseUrl);
  if (!/^https?:\/\/[^/\s]+/i.test(normalized)) {
    return { ok: false, detail: 'URL must start with https:// or http://' };
  }
  try {
    const resp = await fetch(`${normalized}/cases/gh-ping-check`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (resp.status === 404 || resp.status === 400 || resp.ok) {
      return { ok: true, detail: `Reachable (HTTP ${resp.status} from API Gateway)` };
    }
    return { ok: false, detail: `Unexpected HTTP ${resp.status}` };
  } catch (err) {
    return { ok: false, detail: (err as Error).message || 'Network unreachable' };
  }
}

export async function uploadAttachmentWithPresign(
  baseUrl: string,
  file: LocalAttachment,
  kind: 'image' | 'audio'
): Promise<string> {
  const validationErr = validateAttachment(file, kind);
  if (validationErr) {
    throw new Error(validationErr);
  }

  const presign = await apiJson<PresignResponse>(baseUrl, '/uploads/presign', {
    method: 'POST',
    body: JSON.stringify({
      filename: file.name,
      kind,
      sizeBytes: Math.max(1, file.sizeBytes || 1024),
      contentType: file.mimeType,
    }),
  });

  const form = new FormData();
  for (const [k, v] of Object.entries(presign.fields)) {
    form.append(k, v);
  }

  if (Platform.OS === 'web') {
    const blobResp = await fetch(file.uri);
    const blob = await blobResp.blob();
    form.append('file', blob, file.name);
  } else {
    form.append('file', {
      uri: file.uri,
      name: file.name,
      type: presign.contentType || file.mimeType,
    } as unknown as Blob);
  }

  const uploadResp = await fetch(presign.uploadUrl, {
    method: 'POST',
    body: form,
  });
  if (!uploadResp.ok) {
    throw new Error(`S3 presigned upload failed (${uploadResp.status})`);
  }
  return presign.key;
}

export async function createCase(
  baseUrl: string,
  payload: {
    imageKey?: string;
    audioKey?: string;
    language: string;
    guardianEmail?: string;
    scenarioId?: string;
  }
): Promise<{ executionId: string; status: string; pollUrl: string }> {
  return apiJson(baseUrl, '/cases', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function getCase(baseUrl: string, executionId: string): Promise<CaseResponse> {
  return apiJson(baseUrl, `/cases/${encodeURIComponent(executionId)}`);
}

export async function downloadAndShareVaultFile(options: {
  url: string;
  filename: string;
  mimeType: string;
  uti: string;
  dialogTitle: string;
}): Promise<string> {
  const target = new File(Paths.cache, options.filename);
  const downloaded = await File.downloadFileAsync(options.url, target, { idempotent: true });
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(
      downloaded.uri,
      Platform.OS === 'ios'
        ? { UTI: options.uti, dialogTitle: options.dialogTitle }
        : { mimeType: options.mimeType, dialogTitle: options.dialogTitle }
    );
  }
  return downloaded.uri;
}
