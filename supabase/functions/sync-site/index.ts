/**
 * sync-site — pushes the doctor's changes (profile, cases, images) from the
 * platform dashboard into his own GitHub repository. Each call creates one
 * commit; GitHub Actions then redeploys his Pages site automatically.
 *
 * Actions:
 *   save-profile  → rebuild data/site.json using sites.profile + current cases
 *   save-cases    → validate cases, rebuild data/site.json
 *   upload-image  → commit one JPEG (profile.jpg or cases/<id>-<slot>.jpg)
 *
 * Secrets: GITHUB_TOKEN_ENC_KEY
 */
import {
  adminClient,
  corsHeaders,
  errorMessage,
  jsonResponse,
  requireUser,
} from '../_shared/admin.ts';
import { decryptSecret } from '../_shared/crypto.ts';
import {
  commitFiles,
  GitHubError,
  getRepoTextFile,
  type GitHubFile,
} from '../_shared/github.ts';
import {
  buildSiteJson,
  decodedBase64Size,
  isJpegBase64,
  isValidImagePath,
  MAX_CASES,
  MAX_IMAGE_BYTES,
  validateCaseForPublish,
} from '../_shared/siteJson.ts';

const ENC_KEY = Deno.env.get('GITHUB_TOKEN_ENC_KEY') ?? '';

interface SiteContext {
  admin: ReturnType<typeof adminClient>;
  site: Record<string, unknown>;
  token: string;
  owner: string;
  repo: string;
  branch: string;
  siteKey: string;
  profile: unknown;
  pagesUrl: string;
}

async function loadContext(userId: string): Promise<{ error: Response } | { ctx: SiteContext }> {
  const admin = adminClient();
  const { data: site, error } = await admin
    .from('sites')
    .select('*')
    .eq('owner_id', userId)
    .maybeSingle();
  if (error) throw error;
  if (!site) return { error: jsonResponse({ error: 'No site found for this account.' }, 404) };
  if (!site.github_owner || !site.github_repo || !site.pages_url) {
    return {
      error: jsonResponse(
        { error: 'GitHub is not linked yet. Link your GitHub account first.' },
        409
      ),
    };
  }
  const { data: cred } = await admin
    .from('github_credentials')
    .select('token_enc')
    .eq('site_id', site.id)
    .maybeSingle();
  if (!cred?.token_enc) {
    return {
      error: jsonResponse({ error: 'GitHub credentials are missing. Link GitHub again.' }, 409),
    };
  }
  if (!ENC_KEY) throw new Error('GITHUB_TOKEN_ENC_KEY is missing on the server.');
  const token = await decryptSecret(cred.token_enc as string, ENC_KEY);
  return {
    ctx: {
      admin,
      site,
      token,
      owner: site.github_owner as string,
      repo: site.github_repo as string,
      branch: (site.github_branch as string) || 'main',
      siteKey: site.site_key as string,
      profile: site.profile,
      pagesUrl: site.pages_url as string,
    },
  };
}

async function readCurrentCases(ctx: SiteContext): Promise<Record<string, unknown>[]> {
  const text = await getRepoTextFile(ctx.token, ctx.owner, ctx.repo, 'data/site.json', ctx.branch);
  if (!text) return [];
  try {
    const parsed = JSON.parse(text) as { cases?: unknown };
    return Array.isArray(parsed.cases)
      ? parsed.cases.filter(
          (item): item is Record<string, unknown> =>
            Boolean(item) && typeof item === 'object' && !Array.isArray(item)
        )
      : [];
  } catch {
    return [];
  }
}

function siteJsonFile(ctx: SiteContext, cases: Record<string, unknown>[]): GitHubFile {
  const json = buildSiteJson({
    siteKey: ctx.siteKey,
    profile: ctx.profile,
    cases,
    supabaseUrl: Deno.env.get('SUPABASE_URL'),
    supabaseAnonKey: Deno.env.get('SUPABASE_ANON_KEY'),
  });
  return { path: 'data/site.json', content: `${JSON.stringify(json, null, 2)}\n` };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed.' }, 405);

  try {
    const user = await requireUser(req);
    if (!user) return jsonResponse({ error: 'Unauthorized.' }, 401);

    const body = (await req.json().catch(() => ({}))) as {
      action?: string;
      cases?: unknown;
      path?: string;
      base64?: string;
    };
    const action = typeof body.action === 'string' ? body.action : '';

    const loaded = await loadContext(user.id);
    if ('error' in loaded) return loaded.error;
    const ctx = loaded.ctx;

    const commitAndRespond = async (files: GitHubFile[], message: string, extra: Record<string, unknown> = {}) => {
      const version = await commitFiles(ctx.token, ctx.owner, ctx.repo, ctx.branch, files, message);
      return jsonResponse({
        ok: true,
        action,
        version,
        pagesUrl: ctx.pagesUrl,
        ...extra,
      });
    };

    if (action === 'save-profile') {
      const currentCases = await readCurrentCases(ctx);
      return await commitAndRespond([siteJsonFile(ctx, currentCases)], 'Update public profile');
    }

    if (action === 'save-cases') {
      if (!Array.isArray(body.cases)) {
        return jsonResponse({ error: 'cases must be an array.' }, 400);
      }
      if (body.cases.length > MAX_CASES) {
        return jsonResponse({ error: `Too many cases (max ${MAX_CASES}).` }, 400);
      }
      const sanitized: Record<string, unknown>[] = [];
      const seen = new Set<string>();
      for (const item of body.cases) {
        const result = validateCaseForPublish(item);
        if (!result.ok) return jsonResponse({ error: `Invalid case: ${result.error}` }, 400);
        const id = result.value.id as string;
        if (seen.has(id)) return jsonResponse({ error: `Duplicate case id: ${id}` }, 400);
        seen.add(id);
        sanitized.push(result.value);
      }
      return await commitAndRespond([siteJsonFile(ctx, sanitized)], 'Update clinical cases', {
        count: sanitized.length,
      });
    }

    if (action === 'upload-image') {
      const path = typeof body.path === 'string' ? body.path.trim() : '';
      if (!isValidImagePath(path)) {
        return jsonResponse(
          { error: 'Invalid image path. Use profile.jpg or cases/<id>-before|after|stage-N.jpg.' },
          400
        );
      }
      let base64 = typeof body.base64 === 'string' ? body.base64.trim() : '';
      if (base64.startsWith('data:')) {
        const comma = base64.indexOf(',');
        base64 = comma >= 0 ? base64.slice(comma + 1) : '';
      }
      if (!base64) return jsonResponse({ error: 'Missing image data.' }, 400);
      if (!isJpegBase64(base64)) {
        return jsonResponse({ error: 'Only JPEG images are accepted.' }, 400);
      }
      if (decodedBase64Size(base64) > MAX_IMAGE_BYTES) {
        return jsonResponse({ error: 'Image is too large (max ~1.5 MB after compression).' }, 413);
      }
      return await commitAndRespond(
        [{ path, contentBase64: base64 }],
        `Upload ${path}`,
        { path, url: `./${path}` }
      );
    }

    return jsonResponse({ error: 'Unknown action.' }, 400);
  } catch (err) {
    if (err instanceof GitHubError) {
      return jsonResponse({ error: errorMessage(err, 'GitHub request failed.') }, 502);
    }
    return jsonResponse({ error: errorMessage(err, 'Unexpected error.') }, 500);
  }
});
