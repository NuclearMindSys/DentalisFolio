/**
 * publish-case — integration endpoint for external apps (e.g. Dentalis Art).
 * A doctor authenticated with Google (Supabase JWT) publishes/updates a case
 * (with optional JPEG images) directly into HIS OWN GitHub repository, which
 * redeploys his DentalisFolio site automatically.
 *
 * Request body:
 *   { case: <payload per docs/case.schema.json>,
 *     images?: [{ slot: 'before' | 'after' | 'stage-N', base64: '<JPEG base64>' }],
 *     siteKey?: '<optional guard: must equal the caller's sites.site_key>' }
 *
 * Response:
 *   { ok, caseId, caseUrl, pagesUrl, version }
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
  imagePathForCase,
  isJpegBase64,
  MAX_IMAGE_BYTES,
  upsertCase,
  validateCaseForPublish,
} from '../_shared/siteJson.ts';

const ENC_KEY = Deno.env.get('GITHUB_TOKEN_ENC_KEY') ?? '';
const SLOT_PATTERN = /^(before|after|stage-[1-9]\d?)$/;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed.' }, 405);

  try {
    const user = await requireUser(req);
    if (!user) return jsonResponse({ error: 'Unauthorized.' }, 401);

    const body = (await req.json().catch(() => ({}))) as {
      case?: unknown;
      images?: unknown;
      siteKey?: string;
    };

    const validated = validateCaseForPublish(body.case);
    if (!validated.ok) return jsonResponse({ error: validated.error }, 400);
    const caseValue = validated.value;
    const caseId = caseValue.id as string;

    const admin = adminClient();
    const { data: site, error: siteError } = await admin
      .from('sites')
      .select('*')
      .eq('owner_id', user.id)
      .maybeSingle();
    if (siteError) throw siteError;
    if (!site) return jsonResponse({ error: 'No site found for this account.' }, 404);

    if (body.siteKey && String(body.siteKey).trim() !== site.site_key) {
      return jsonResponse({ error: 'siteKey does not match your site.' }, 403);
    }
    if (!site.github_owner || !site.github_repo || !site.pages_url) {
      return jsonResponse({ error: 'GitHub is not linked yet. Link GitHub on the platform first.' }, 409);
    }
    if (!ENC_KEY) throw new Error('GITHUB_TOKEN_ENC_KEY is missing on the server.');

    const { data: cred } = await admin
      .from('github_credentials')
      .select('token_enc')
      .eq('site_id', site.id)
      .maybeSingle();
    if (!cred?.token_enc) {
      return jsonResponse({ error: 'GitHub credentials are missing. Link GitHub again.' }, 409);
    }
    const token = await decryptSecret(cred.token_enc as string, ENC_KEY);
    const owner = site.github_owner as string;
    const repo = site.github_repo as string;
    const branch = (site.github_branch as string) || 'main';
    const pagesUrl = site.pages_url as string;

    // Current cases from the doctor's repo
    let cases: Record<string, unknown>[] = [];
    const currentText = await getRepoTextFile(token, owner, repo, 'data/site.json', branch);
    if (currentText) {
      try {
        const parsed = JSON.parse(currentText) as { cases?: unknown };
        if (Array.isArray(parsed.cases)) {
          cases = parsed.cases.filter(
            (item): item is Record<string, unknown> =>
              Boolean(item) && typeof item === 'object' && !Array.isArray(item)
          );
        }
      } catch {
        cases = [];
      }
    }

    // Optional images (JPEG only, bounded size)
    const files: GitHubFile[] = [];
    const images = Array.isArray(body.images) ? body.images.slice(0, 12) : [];
    for (const raw of images) {
      if (!raw || typeof raw !== 'object') {
        return jsonResponse({ error: 'Each image must be { slot, base64 }.' }, 400);
      }
      const image = raw as { slot?: unknown; base64?: unknown };
      const slot = typeof image.slot === 'string' ? image.slot.trim() : '';
      if (!SLOT_PATTERN.test(slot)) {
        return jsonResponse({ error: 'Image slot must be before, after or stage-N.' }, 400);
      }
      let base64 = typeof image.base64 === 'string' ? image.base64.trim() : '';
      if (base64.startsWith('data:')) {
        const comma = base64.indexOf(',');
        base64 = comma >= 0 ? base64.slice(comma + 1) : '';
      }
      if (!base64 || !isJpegBase64(base64)) {
        return jsonResponse({ error: `Image "${slot}" must be a JPEG (base64).` }, 400);
      }
      if (decodedBase64Size(base64) > MAX_IMAGE_BYTES) {
        return jsonResponse({ error: `Image "${slot}" is too large (max ~1.5 MB).` }, 413);
      }
      const path = imagePathForCase(caseId, slot);
      files.push({ path, contentBase64: base64 });
      const ref = `./${path}`;
      if (slot === 'before' && !caseValue.beforeImage) caseValue.beforeImage = ref;
      if (slot === 'after' && !caseValue.afterImage) caseValue.afterImage = ref;
      if (slot.startsWith('stage-')) {
        const gallery = Array.isArray(caseValue.gallery)
          ? [...(caseValue.gallery as Array<Record<string, unknown>>)]
          : [];
        if (!gallery.some((entry) => entry && entry.image === ref)) {
          gallery.push({ image: ref, caption: { ar: '', en: '' } });
        }
        caseValue.gallery = gallery;
      }
    }

    const nextCases = upsertCase(cases, caseValue);

    const siteJson = buildSiteJson({
      siteKey: site.site_key,
      profile: site.profile,
      cases: nextCases,
      supabaseUrl: Deno.env.get('SUPABASE_URL'),
      supabaseAnonKey: Deno.env.get('SUPABASE_ANON_KEY'),
    });
    files.push({ path: 'data/site.json', content: `${JSON.stringify(siteJson, null, 2)}\n` });

    const version = await commitFiles(token, owner, repo, branch, files, `Publish case ${caseId}`);
    const caseUrl = `${pagesUrl}?src=${encodeURIComponent(`qr-case-${caseId}`)}#/c/${encodeURIComponent(caseId)}`;

    return jsonResponse({ ok: true, caseId, caseUrl, pagesUrl, version });
  } catch (err) {
    if (err instanceof GitHubError) {
      return jsonResponse({ error: errorMessage(err, 'GitHub request failed.') }, 502);
    }
    return jsonResponse({ error: errorMessage(err, 'Unexpected error.') }, 500);
  }
});
