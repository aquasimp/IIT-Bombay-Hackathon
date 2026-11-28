import type { CaseResponse } from './types'

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '')

interface PresignResponse {
  key: string
  uploadUrl: string
  fields: Record<string, string>
  contentType: string
  maxBytes: number
  expiresIn: number
}

async function apiJson<T>(path: string, init?: RequestInit): Promise<T> {
  if (!API_BASE_URL) {
    throw new Error('VITE_API_BASE_URL is not configured')
  }
  const resp = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  })
  const data = await resp.json().catch(() => ({}))
  if (!resp.ok) {
    const err = new Error((data as { error?: string }).error || `API Error ${resp.status}`)
    ;(err as Error & { status?: number }).status = resp.status
    throw err
  }
  return data as T
}

export async function uploadFileWithPresign(
  file: File,
  kind: 'image' | 'audio'
): Promise<string> {
  const presign = await apiJson<PresignResponse>('/uploads/presign', {
    method: 'POST',
    body: JSON.stringify({
      filename: file.name,
      kind,
      sizeBytes: file.size,
      contentType: file.type,
    }),
  })

  const form = new FormData()
  for (const [k, v] of Object.entries(presign.fields)) {
    form.append(k, v)
  }
  form.append('file', file)

  const uploadResp = await fetch(presign.uploadUrl, {
    method: 'POST',
    body: form,
  })
  if (!uploadResp.ok) {
    throw new Error(`S3 upload failed (${uploadResp.status})`)
  }
  return presign.key
}

export async function createCase(payload: {
  imageKey?: string
  audioKey?: string
  language: string
  guardianEmail?: string
  scenarioId?: string
}): Promise<{ executionId: string; status: string; pollUrl: string }> {
  return apiJson('/cases', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function getCase(executionId: string): Promise<CaseResponse> {
  return apiJson(`/cases/${encodeURIComponent(executionId)}`)
}
