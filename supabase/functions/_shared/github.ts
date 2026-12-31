/**
 * Minimal GitHub REST helpers used by the Edge Functions (provisioning a
 * doctor's own repository + committing content via the Git Data API).
 * They rely only on the global `fetch`, so they are unit-testable with Vitest.
 */

export interface GitHubFile {
  path: string;
  /** base64 content (for binary files such as JPEG images). */
  contentBase64?: string;
  /** UTF-8 text content. */
  content?: string;
}

export interface GitHubRepoInfo {
  name: string;
  full_name: string;
  default_branch: string;
  owner: { login: string };
}

export class GitHubError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'GitHubError';
    this.status = status;
  }
}

const API_ROOT = 'https://api.github.com';

function ghHeaders(token: string, hasBody: boolean): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'DentalisFolio',
  };
  if (hasBody) headers['Content-Type'] = 'application/json';
  return headers;
}

async function ghFetch(
  token: string,
  path: string,
  init: { method?: string; body?: unknown } = {}
): Promise<Response> {
  const hasBody = init.body !== undefined;
  return fetch(`${API_ROOT}${path}`, {
    method: init.method ?? 'GET',
    headers: ghHeaders(token, hasBody),
    body: hasBody ? JSON.stringify(init.body) : undefined,
  });
}

async function ghJson<T>(
  token: string,
  path: string,
  init: { method?: string; body?: unknown } = {}
): Promise<T> {
  const res = await ghFetch(token, path, init);
  if (!res.ok) {
    let detail = '';
    try {
      detail = (await res.text()).slice(0, 300);
    } catch {
      // ignore
    }
    throw new GitHubError(`GitHub API error (${res.status}): ${detail}`, res.status);
  }
  return (await res.json()) as T;
}

function utf8FromBase64(base64: string): string {
  const binary = atob(base64.replace(/\s+/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/** Logged-in GitHub username for the token. */
export async function getAuthenticatedLogin(token: string): Promise<string> {
  const user = await ghJson<{ login: string }>(token, '/user');
  return user.login;
}

export async function repoExists(token: string, owner: string, repo: string): Promise<boolean> {
  const res = await ghFetch(token, `/repos/${owner}/${repo}`);
  if (res.status === 404) return false;
  if (!res.ok) {
    throw new GitHubError(`GitHub repo lookup failed (${res.status})`, res.status);
  }
  return true;
}

/**
 * Picks the doctor's repository name: prefers the short user site
 * (`<login>.github.io`) when free, otherwise `DentalisFolio`, then
 * `DentalisFolio-Site`. Never touches an existing repository.
 */
export async function chooseRepoName(token: string, login: string): Promise<string> {
  const candidates = [`${login}.github.io`, 'DentalisFolio', 'DentalisFolio-Site'];
  for (const candidate of candidates) {
    if (!(await repoExists(token, login, candidate))) return candidate;
  }
  throw new GitHubError(
    'No free repository name on this GitHub account (tried <login>.github.io, DentalisFolio, DentalisFolio-Site).',
    422
  );
}

export async function getRepoInfo(
  token: string,
  owner: string,
  repo: string
): Promise<GitHubRepoInfo> {
  return ghJson<GitHubRepoInfo>(token, `/repos/${owner}/${repo}`);
}

export async function createRepo(token: string, name: string): Promise<GitHubRepoInfo> {
  return ghJson<GitHubRepoInfo>(token, '/user/repos', {
    method: 'POST',
    body: {
      name,
      description: 'DentalisFolio — personal dental portfolio & clinical cases',
      private: false,
      auto_init: true,
      has_issues: false,
      has_wiki: false,
      has_projects: false,
    },
  });
}

/** Enables GitHub Pages with the GitHub Actions build type (idempotent). */
export async function enablePages(token: string, owner: string, repo: string): Promise<void> {
  const res = await ghFetch(token, `/repos/${owner}/${repo}/pages`, {
    method: 'POST',
    body: { build_type: 'workflow' },
  });
  if (res.ok || res.status === 409 || res.status === 422) return;
  throw new GitHubError(`Could not enable GitHub Pages (${res.status})`, res.status);
}

/**
 * Creates one commit containing all given files on top of the branch head
 * (Git Data API: blobs → tree → commit → update ref). Returns the commit sha.
 */
export async function commitFiles(
  token: string,
  owner: string,
  repo: string,
  branch: string,
  files: GitHubFile[],
  message: string
): Promise<string> {
  if (files.length === 0) throw new GitHubError('No files to commit.', 400);

  const ref = await ghJson<{ object: { sha: string } }>(
    token,
    `/repos/${owner}/${repo}/git/ref/heads/${encodeURIComponent(branch)}`
  );
  const parentSha = ref.object.sha;
  const parent = await ghJson<{ tree: { sha: string } }>(
    token,
    `/repos/${owner}/${repo}/git/commits/${parentSha}`
  );

  const treeEntries: Array<{ path: string; mode: string; type: string; sha: string }> = [];
  for (const file of files) {
    const body =
      file.contentBase64 !== undefined
        ? { content: file.contentBase64, encoding: 'base64' }
        : { content: file.content ?? '', encoding: 'utf-8' };
    const blob = await ghJson<{ sha: string }>(token, `/repos/${owner}/${repo}/git/blobs`, {
      method: 'POST',
      body,
    });
    treeEntries.push({ path: file.path, mode: '100644', type: 'blob', sha: blob.sha });
  }

  const tree = await ghJson<{ sha: string }>(token, `/repos/${owner}/${repo}/git/trees`, {
    method: 'POST',
    body: { base_tree: parent.tree.sha, tree: treeEntries },
  });

  const commit = await ghJson<{ sha: string }>(token, `/repos/${owner}/${repo}/git/commits`, {
    method: 'POST',
    body: { message, tree: tree.sha, parents: [parentSha] },
  });

  await ghJson(token, `/repos/${owner}/${repo}/git/refs/heads/${encodeURIComponent(branch)}`, {
    method: 'PATCH',
    body: { sha: commit.sha, force: false },
  });

  return commit.sha;
}

/** Reads a UTF-8 text file from a repo (null when it does not exist). */
export async function getRepoTextFile(
  token: string,
  owner: string,
  repo: string,
  path: string,
  branch: string
): Promise<string | null> {
  const res = await ghFetch(
    token,
    `/repos/${owner}/${repo}/contents/${path}?ref=${encodeURIComponent(branch)}`
  );
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new GitHubError(`Could not read ${path} (${res.status})`, res.status);
  }
  const data = (await res.json()) as { content?: string; encoding?: string };
  if (!data.content) return null;
  if (data.encoding === 'base64') return utf8FromBase64(data.content);
  return data.content;
}
