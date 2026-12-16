import { describe, expect, it, vi } from 'vitest';
import {
  deserializeStateFromGist,
  findExistingCalculatorGist,
  GIST_STATE_FILENAME,
  GIST_THUMBS_FILENAME,
  pullStateFromGist,
  pushStateToGist,
  serializeStateForGist,
} from '../gistSync';
import { getDefaultState } from '../defaults';
import type { AppState } from '../../types';

describe('gistSync', () => {
  it('splits state and thumbnails cleanly and rehydrates them losslessly', () => {
    const base = getDefaultState();
    const stateWithThumb: AppState = {
      ...base,
      projects: base.projects.map((p, idx) =>
        idx === 0 ? { ...p, thumbnailDataUrl: 'data:image/webp;base64,AAAA1234' } : p
      ),
    };

    const files = serializeStateForGist(stateWithThumb, '2026-12-16T15:00:00.000Z');
    const stateJson = files[GIST_STATE_FILENAME].content;
    const thumbsJson = files[GIST_THUMBS_FILENAME].content;

    // jimmys3d-state.json não deve conter a string base64 da miniatura
    expect(stateJson).not.toContain('data:image/webp;base64,AAAA1234');
    expect(thumbsJson).toContain('data:image/webp;base64,AAAA1234');

    const { state: restored, updatedAt } = deserializeStateFromGist(stateJson, thumbsJson);
    expect(updatedAt).toBe('2026-12-16T15:00:00.000Z');
    expect(restored.projects[0].thumbnailDataUrl).toBe('data:image/webp;base64,AAAA1234');
    expect(restored.projects[1].thumbnailDataUrl).toBeUndefined();
    expect(restored.financialEntries).toHaveLength(base.financialEntries.length);
  });

  it('creates a private (secret) Gist on first push when gistId is empty', async () => {
    const state = getDefaultState();
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({
        id: 'gist_abc123',
        html_url: 'https://gist.github.com/user/gist_abc123',
        updated_at: '2026-12-16T16:00:00Z',
        files: {},
      }),
    });

    const res = await pushStateToGist(
      { token: 'ghp_test', gistId: '', autoSync: false },
      state,
      { fetchFn: mockFetch as unknown as typeof fetch }
    );

    expect(res.status).toBe('synced');
    if (res.status === 'synced') {
      expect(res.created).toBe(true);
      expect(res.gistId).toBe('gist_abc123');
    }

    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe('https://api.github.com/gists');
    expect(init.method).toBe('POST');
    const body = JSON.parse(init.body);
    expect(body.public).toBe(false);
    expect(body.files[GIST_STATE_FILENAME]).toBeDefined();
    expect(body.files[GIST_THUMBS_FILENAME]).toBeDefined();
  });

  it('detects remote conflict when remote updatedAt is newer than lastRemoteUpdatedAt', async () => {
    const state = getDefaultState();
    const remoteFiles = serializeStateForGist(state, '2026-12-16T18:00:00.000Z');
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        id: 'gist_existing',
        html_url: 'https://gist.github.com/user/gist_existing',
        updated_at: '2026-12-16T18:00:00.000Z',
        files: {
          [GIST_STATE_FILENAME]: {
            content: remoteFiles[GIST_STATE_FILENAME].content,
            truncated: false,
          },
          [GIST_THUMBS_FILENAME]: {
            content: remoteFiles[GIST_THUMBS_FILENAME].content,
            truncated: false,
          },
        },
      }),
    });

    const res = await pushStateToGist(
      {
        token: 'ghp_test',
        gistId: 'gist_existing',
        autoSync: false,
        lastRemoteUpdatedAt: '2026-12-16T12:00:00.000Z',
      },
      state,
      { fetchFn: mockFetch as unknown as typeof fetch }
    );

    expect(res.status).toBe('conflict');
    if (res.status === 'conflict') {
      expect(res.remoteUpdatedAt).toBe('2026-12-16T18:00:00.000Z');
    }
  });

  it('fetches raw_url fallback when a Gist file is truncated (>1MB)', async () => {
    const state = getDefaultState();
    const serialized = serializeStateForGist(state, '2026-12-16T19:00:00.000Z');

    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          id: 'gist_big',
          html_url: 'https://gist.github.com/user/gist_big',
          updated_at: '2026-12-16T19:00:00.000Z',
          files: {
            [GIST_STATE_FILENAME]: {
              content: serialized[GIST_STATE_FILENAME].content,
              truncated: false,
            },
            [GIST_THUMBS_FILENAME]: {
              content: '',
              truncated: true,
              raw_url: 'https://gist.githubusercontent.com/raw/thumbs.json',
            },
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({ [state.projects[0].id]: 'data:image/webp;base64,TRUNCATED_OK' }),
      });

    const pulled = await pullStateFromGist(
      { token: 'ghp_test', gistId: 'gist_big' },
      mockFetch as unknown as typeof fetch
    );

    expect(pulled.state.projects[0].thumbnailDataUrl).toBe(
      'data:image/webp;base64,TRUNCATED_OK'
    );
  });

  it('auto-discovers an existing calculator Gist by filename', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => [
        { id: 'other_1', html_url: 'https://gist.github.com/u/other_1', updated_at: '2026-01-01', files: { 'notes.md': {} } },
        { id: 'calc_99', html_url: 'https://gist.github.com/u/calc_99', updated_at: '2026-12-16', files: { [GIST_STATE_FILENAME]: {} } },
      ],
    });

    const found = await findExistingCalculatorGist(
      'ghp_test',
      mockFetch as unknown as typeof fetch
    );
    expect(found?.gistId).toBe('calc_99');
  });
});
