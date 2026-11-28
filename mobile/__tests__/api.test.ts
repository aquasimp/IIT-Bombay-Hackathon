import {
  createCase,
  MAX_AUDIO_BYTES,
  MAX_IMAGE_BYTES,
  normalizeBaseUrl,
  uploadAttachmentWithPresign,
  validateAttachment,
} from '../src/api';

describe('mobile api & attachment validation', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('validates allowed image and audio extensions including mobile m4a', () => {
    expect(
      validateAttachment(
        {
          uri: 'file:///receipt.png',
          name: 'receipt.png',
          sizeBytes: 1024,
          mimeType: 'image/png',
          source: 'gallery',
        },
        'image'
      )
    ).toBeNull();

    expect(
      validateAttachment(
        {
          uri: 'file:///memo.m4a',
          name: 'memo.m4a',
          sizeBytes: 4096,
          mimeType: 'audio/mp4',
          source: 'recording',
        },
        'audio'
      )
    ).toBeNull();

    expect(
      validateAttachment(
        {
          uri: 'file:///payload.exe',
          name: 'payload.exe',
          sizeBytes: 100,
          mimeType: 'application/octet-stream',
          source: 'picker',
        },
        'image'
      )
    ).toMatch(/Unsupported image extension/);

    expect(
      validateAttachment(
        {
          uri: 'file:///huge.jpg',
          name: 'huge.jpg',
          sizeBytes: MAX_IMAGE_BYTES + 1,
          mimeType: 'image/jpeg',
          source: 'camera',
        },
        'image'
      )
    ).toMatch(/10 MB/);

    expect(
      validateAttachment(
        {
          uri: 'file:///huge.wav',
          name: 'huge.wav',
          sizeBytes: MAX_AUDIO_BYTES + 1,
          mimeType: 'audio/wav',
          source: 'picker',
        },
        'audio'
      )
    ).toMatch(/25 MB/);
  });

  test('uploads attachment via presigned S3 POST and creates async case', async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          key: 'user-uploads/abc/receipt.jpg',
          uploadUrl: 'https://uploads.s3.ap-south-1.amazonaws.com',
          fields: { key: 'user-uploads/abc/receipt.jpg', policy: 'p' },
          contentType: 'image/jpeg',
          maxBytes: MAX_IMAGE_BYTES,
          expiresIn: 300,
        }),
      })
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          executionId: 'gh-123-abcd',
          status: 'RUNNING',
          pollUrl: '/cases/gh-123-abcd',
        }),
      });

    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const key = await uploadAttachmentWithPresign(
      'https://api.example.com/prod/',
      {
        uri: 'file:///receipt.jpg',
        name: 'receipt.jpg',
        sizeBytes: 2048,
        mimeType: 'image/jpeg',
        source: 'camera',
      },
      'image'
    );
    expect(key).toBe('user-uploads/abc/receipt.jpg');

    const created = await createCase('https://api.example.com/prod/', {
      imageKey: key,
      language: 'hi',
    });
    expect(created.executionId).toBe('gh-123-abcd');
    expect(normalizeBaseUrl('https://api.example.com/prod///')).toBe(
      'https://api.example.com/prod'
    );
  });
});
