import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  chooseRepoName,
  commitFiles,
  createRepo,
  enablePages,
  getAuthenticatedLogin,
  getRepoTextFile,
  GitHubError,
} from '../github';

interface RecordedCall {
  url: string;
  method: string;
  body?: Record<string, unknown>;
  headers: Record<string, string>;
}

const calls: RecordedCall[] = [];

function stubGitHub(handler: (url: string, init: RequestInit) => Response | Promise<Response>) {
  const mock = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = String(input);
    const headers = (init.headers ?? {}) as Record<string, string>;
    calls.push({
      url,
      method: init.method ?? 'GET',
      body: typeof init.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : undefined,
      headers,
    });
    return handler(url, init);
  });
  vi.stubGlobal('fetch', mock);
  return mock;
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status });
}

afterEach(() => {
  vi.unstubAllGlobals();
  calls.length = 0;
});

describe('chooseRepoName', () => {
  it('prefers the short user site when <login>.github.io is free', async () => {
    stubGitHub((url) => {
      if (url.endsWith('/repos/dr-salma/dr-salma.github.io')) return json({ message: 'Not Found' }, 404);
      return json({ name: 'something' }, 200);
    });
    expect(await chooseRepoName('tok', 'dr-salma')).toBe('dr-salma.github.io');
    expect(calls[0].headers.Authorization).toBe('Bearer tok');
    expect(calls[0].headers['User-Agent']).toBe('DentalisFolio');
  });

  it('falls back to DentalisFolio then DentalisFolio-Site, and fails when all exist', async () => {
    stubGitHub((url) => {
      if (url.endsWith('/repos/dr-salma/DentalisFolio')) return json({ message: 'Not Found' }, 404);
      return json({ name: 'exists' }, 200);
    });
    expect(await chooseRepoName('tok', 'dr-salma')).toBe('DentalisFolio');

    stubGitHub(() => json({ name: 'exists' }, 200));
    await expect(chooseRepoName('tok', 'dr-salma')).rejects.toMatchObject({
      name: 'GitHubError',
      status: 422,
    });
  });
});

describe('createRepo / enablePages / getAuthenticatedLogin', () => {
  it('creates a public auto-initialised repository in the doctor account', async () => {
    stubGitHub(() => json({ name: 'DentalisFolio', full_name: 'dr-salma/DentalisFolio', default_branch: 'main', owner: { login: 'dr-salma' } }, 201));
    const info = await createRepo('tok', 'DentalisFolio');
    expect(info.default_branch).toBe('main');
    expect(calls[0].url).toBe('https://api.github.com/user/repos');
    expect(calls[0].method).toBe('POST');
    expect(calls[0].body).toMatchObject({ name: 'DentalisFolio', private: false, auto_init: true });
  });

  it('enables Pages with the workflow build type (idempotent on 409/422)', async () => {
    stubGitHub(() => json({ message: 'Pages already enabled' }, 409));
    await expect(enablePages('tok', 'dr-salma', 'DentalisFolio')).resolves.toBeUndefined();
    expect(calls[0].url).toBe('https://api.github.com/repos/dr-salma/DentalisFolio/pages');
    expect(calls[0].body).toEqual({ build_type: 'workflow' });

    stubGitHub(() => json({ message: 'boom' }, 500));
    await expect(enablePages('tok', 'dr-salma', 'DentalisFolio')).rejects.toBeInstanceOf(GitHubError);
  });

  it('reads the authenticated login', async () => {
    stubGitHub(() => json({ login: 'dr-salma' }));
    expect(await getAuthenticatedLogin('tok')).toBe('dr-salma');
  });
});

describe('commitFiles', () => {
  it('creates blobs, a tree, a commit and updates the branch ref in order', async () => {
    let blobCount = 0;
    stubGitHub((url, init) => {
      if (url.endsWith('/git/ref/heads/main') || url.endsWith('/git/refs/heads/main')) {
        if ((init.method ?? 'GET') === 'PATCH') return json({ object: { sha: 'commit-1' } });
        return json({ object: { sha: 'parent-1' } });
      }
      if (url.endsWith('/git/commits/parent-1')) return json({ tree: { sha: 'tree-0' } });
      if (url.endsWith('/git/blobs')) {
        blobCount += 1;
        return json({ sha: `blob-${blobCount}` }, 201);
      }
      if (url.endsWith('/git/trees')) return json({ sha: 'tree-1' }, 201);
      if (url.endsWith('/git/commits')) return json({ sha: 'commit-1' }, 201);
      return json({ message: 'unexpected' }, 500);
    });

    const sha = await commitFiles(
      'tok',
      'dr-salma',
      'DentalisFolio',
      'main',
      [
        { path: 'data/site.json', content: '{"cases":[]}' },
        { path: 'cases/001-before.jpg', contentBase64: '/9j/AAAA' },
      ],
      'Publish case 001'
    );

    expect(sha).toBe('commit-1');
    expect(calls.map((call) => `${call.method} ${new URL(call.url).pathname}`)).toEqual([
      'GET /repos/dr-salma/DentalisFolio/git/ref/heads/main',
      'GET /repos/dr-salma/DentalisFolio/git/commits/parent-1',
      'POST /repos/dr-salma/DentalisFolio/git/blobs',
      'POST /repos/dr-salma/DentalisFolio/git/blobs',
      'POST /repos/dr-salma/DentalisFolio/git/trees',
      'POST /repos/dr-salma/DentalisFolio/git/commits',
      'PATCH /repos/dr-salma/DentalisFolio/git/refs/heads/main',
    ]);

    expect(calls[2].body).toEqual({ content: '{"cases":[]}', encoding: 'utf-8' });
    expect(calls[3].body).toEqual({ content: '/9j/AAAA', encoding: 'base64' });

    expect(calls[4].body).toEqual({
      base_tree: 'tree-0',
      tree: [
        { path: 'data/site.json', mode: '100644', type: 'blob', sha: 'blob-1' },
        { path: 'cases/001-before.jpg', mode: '100644', type: 'blob', sha: 'blob-2' },
      ],
    });
    expect(calls[5].body).toEqual({
      message: 'Publish case 001',
      tree: 'tree-1',
      parents: ['parent-1'],
    });
    expect(calls[6].body).toEqual({ sha: 'commit-1', force: false });
  });

  it('rejects an empty file list', async () => {
    await expect(commitFiles('tok', 'o', 'r', 'main', [], 'msg')).rejects.toBeInstanceOf(GitHubError);
  });
});

describe('getRepoTextFile', () => {
  it('decodes UTF-8 content from base64 and returns null on 404', async () => {
    const jsonText = '{"schemaVersion":3,"siteKey":"dr-salma"}';
    stubGitHub(() => json({ content: btoa(jsonText), encoding: 'base64' }));
    expect(await getRepoTextFile('tok', 'o', 'r', 'data/site.json', 'main')).toBe(jsonText);

    stubGitHub(() => json({ message: 'Not Found' }, 404));
    expect(await getRepoTextFile('tok', 'o', 'r', 'data/site.json', 'main')).toBeNull();
  });
});
