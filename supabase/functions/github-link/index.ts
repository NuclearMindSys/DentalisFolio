/**
 * github-link — links the doctor's own GitHub account (OAuth code exchange),
 * creates his repository (prefers `<login>.github.io`, else `DentalisFolio`),
 * pushes the DentalisFolio site shell + data/site.json, enables GitHub Pages
 * and stores the encrypted token. Runs as a Supabase Edge Function.
 *
 * Secrets: GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, GITHUB_TOKEN_ENC_KEY
 * Optional env: PLATFORM_URL (defaults to https://nuclearmindsys.github.io/DentalisFolio)
 */
import {
  adminClient,
  bytesToBase64,
  corsHeaders,
  errorMessage,
  jsonResponse,
  requireUser,
} from '../_shared/admin.ts';
import { encryptSecret } from '../_shared/crypto.ts';
import {
  chooseRepoName,
  commitFiles,
  createRepo,
  enablePages,
  getAuthenticatedLogin,
  getRepoInfo,
  type GitHubFile,
} from '../_shared/github.ts';
import { buildSiteJson } from '../_shared/siteJson.ts';

const PLATFORM_URL = (
  Deno.env.get('PLATFORM_URL') ?? 'https://nuclearmindsys.github.io/DentalisFolio'
).replace(/\/+$/, '');
const GITHUB_CLIENT_ID = Deno.env.get('GITHUB_CLIENT_ID') ?? '';
const GITHUB_CLIENT_SECRET = Deno.env.get('GITHUB_CLIENT_SECRET') ?? '';
const ENC_KEY = Deno.env.get('GITHUB_TOKEN_ENC_KEY') ?? '';

/**
 * Platform-development accounts are blocked from provisioning public doctor
 * sites (the platform repo and a doctor site must belong to separate accounts).
 * Comma-separated lists; defaults match this deployment. Override with secrets.
 */
const PLATFORM_OWNER_LOGINS = (Deno.env.get('PLATFORM_OWNER_LOGINS') ?? 'NuclearMindSys')
  .split(',')
  .map((item) => item.trim().toLowerCase())
  .filter(Boolean);
const PLATFORM_OWNER_EMAILS = (Deno.env.get('PLATFORM_OWNER_EMAILS') ?? 'mohammad.ah.ra@gmail.com')
  .split(',')
  .map((item) => item.trim().toLowerCase())
  .filter(Boolean);
const OWNER_BLOCKED_MESSAGE =
  'هذا حساب تطوير المنصة ولا يمكن إنشاء موقع طبيب عام عليه — سجّل الخروج واستخدم حساب طبيب مختلف.';

const DEPLOY_WORKFLOW = `name: Deploy DentalisFolio site

on:
  push:
    branches: ['main', 'master']
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: true

jobs:
  deploy:
    environment:
      name: github-pages
      url: \${{ steps.deployment.outputs.page_url }}
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/upload-pages-artifact@v3
        with:
          path: '.'
      - id: deployment
        uses: actions/deploy-pages@v4
`;

interface TemplateManifest {
  version: string;
  generatedAt?: string;
  files: string[];
}

interface TemplateBundle {
  manifest: TemplateManifest;
  files: GitHubFile[];
  cachedAt: number;
}

let templateCache: TemplateBundle | null = null;
const TEMPLATE_TTL_MS = 5 * 60 * 1000;

async function fetchTemplate(): Promise<TemplateBundle> {
  if (templateCache && Date.now() - templateCache.cachedAt < TEMPLATE_TTL_MS) {
    return templateCache;
  }

  const manifestRes = await fetch(`${PLATFORM_URL}/template-manifest.json`, {
    headers: { Accept: 'application/json' },
  });
  if (!manifestRes.ok) {
    throw new Error(`Template manifest not reachable (${manifestRes.status}) at ${PLATFORM_URL}`);
  }
  const manifest = (await manifestRes.json()) as TemplateManifest;
  if (!manifest || !Array.isArray(manifest.files) || manifest.files.length === 0) {
    throw new Error('Template manifest is empty.');
  }

  const files: GitHubFile[] = [];
  const queue = [...manifest.files];
  const workers = Array.from({ length: 6 }, async () => {
    while (queue.length > 0) {
      const path = queue.shift()!;
      if (!/^[A-Za-z0-9._/-]+$/.test(path) || path.includes('..')) {
        throw new Error(`Unsafe template path: ${path}`);
      }
      const res = await fetch(`${PLATFORM_URL}/${path}`);
      if (!res.ok) throw new Error(`Template file ${path} unreachable (${res.status})`);
      const buffer = new Uint8Array(await res.arrayBuffer());
      files.push({ path, contentBase64: bytesToBase64(buffer) });
    }
  });
  await Promise.all(workers);

  const bundle: TemplateBundle = { manifest, files, cachedAt: Date.now() };
  templateCache = bundle;
  return bundle;
}

function pagesUrlFor(owner: string, repo: string): string {
  const cleanOwner = owner.toLowerCase();
  if (repo.toLowerCase() === `${cleanOwner}.github.io`) return `https://${cleanOwner}.github.io/`;
  return `https://${cleanOwner}.github.io/${repo}/`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed.' }, 405);

  try {
    const user = await requireUser(req);
    if (!user) return jsonResponse({ error: 'Unauthorized.' }, 401);
    if (user.email && PLATFORM_OWNER_EMAILS.includes(user.email.trim().toLowerCase())) {
      return jsonResponse({ error: OWNER_BLOCKED_MESSAGE }, 403);
    }
    if (!GITHUB_CLIENT_ID || !GITHUB_CLIENT_SECRET || !ENC_KEY) {
      return jsonResponse({ error: 'Server secrets for GitHub OAuth are missing.' }, 500);
    }

    const body = (await req.json().catch(() => ({}))) as { code?: string };
    const code = typeof body.code === 'string' ? body.code.trim() : '';
    if (!code) return jsonResponse({ error: 'Missing GitHub authorization code.' }, 400);

    const admin = adminClient();
    const { data: site, error: siteError } = await admin
      .from('sites')
      .select('*')
      .eq('owner_id', user.id)
      .maybeSingle();
    if (siteError) throw siteError;
    if (!site) {
      return jsonResponse({ error: 'No site found for this account. Finish onboarding first.' }, 404);
    }

    // Exchange the OAuth code for a GitHub token (client secret stays server-side).
    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: GITHUB_CLIENT_ID,
        client_secret: GITHUB_CLIENT_SECRET,
        code,
      }),
    });
    const tokenData = (await tokenRes.json().catch(() => ({}))) as {
      access_token?: string;
      error?: string;
      error_description?: string;
    };
    const token = typeof tokenData.access_token === 'string' ? tokenData.access_token : '';
    if (!tokenRes.ok || !token) {
      return jsonResponse(
        { error: tokenData.error_description || tokenData.error || 'GitHub authorization failed.' },
        400
      );
    }

    try {
      const login = await getAuthenticatedLogin(token);
      if (PLATFORM_OWNER_LOGINS.includes(login.toLowerCase())) {
        const message = `هذا حساب GitHub الخاص بتطوير المنصة (${login}) ولا يمكن إنشاء موقع طبيب عام عليه — اربط حساب GitHub طبيبًا آخر.`;
        await admin
          .from('sites')
          .update({ status: 'error', error_message: message })
          .eq('id', site.id);
        return jsonResponse({ error: message }, 403);
      }
      const owner = login; // the repository always lives in the doctor's own account
      const existingOwner = typeof site.github_owner === 'string' ? site.github_owner : '';
      const existingRepo = typeof site.github_repo === 'string' ? site.github_repo : '';
      const sameAccount =
        Boolean(existingRepo) && existingOwner.toLowerCase() === login.toLowerCase();

      let repo: string;
      let branch: string;
      let provisioned = false;

      if (sameAccount) {
        repo = existingRepo;
        const info = await getRepoInfo(token, owner, repo);
        branch = info.default_branch || 'main';
      } else {
        repo = await chooseRepoName(token, login);
        const created = await createRepo(token, repo);
        branch = created.default_branch || 'main';
        provisioned = true;
      }

      const pagesUrl = pagesUrlFor(owner, repo);
      const encrypted = await encryptSecret(token, ENC_KEY);

      // Persist the linked repository + encrypted token BEFORE pushing files:
      // if a later step fails (e.g. a missing OAuth scope), retrying reuses this
      // repository instead of trying to allocate a new name (which would fail
      // because all candidate names already exist).
      const { error: credError } = await admin.from('github_credentials').upsert({
        site_id: site.id,
        token_enc: encrypted,
        github_login: login,
        scopes: 'public_repo workflow',
        updated_at: new Date().toISOString(),
      });
      if (credError) throw credError;

      const { error: linkError } = await admin
        .from('sites')
        .update({
          github_owner: owner,
          github_repo: repo,
          github_branch: branch,
          pages_url: pagesUrl,
          status: 'provisioning',
          error_message: null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', site.id);
      if (linkError) throw linkError;

      await enablePages(token, owner, repo);

      const template = await fetchTemplate();
      const siteJson = buildSiteJson({
        siteKey: site.site_key,
        profile: site.profile,
        cases: [],
        supabaseUrl: Deno.env.get('SUPABASE_URL'),
        supabaseAnonKey: Deno.env.get('SUPABASE_ANON_KEY'),
      });

      const files: GitHubFile[] = [
        ...template.files,
        { path: '.nojekyll', content: '' },
        { path: '.github/workflows/deploy.yml', content: DEPLOY_WORKFLOW },
        { path: 'data/site.json', content: `${JSON.stringify(siteJson, null, 2)}\n` },
      ];

      const version = await commitFiles(
        token,
        owner,
        repo,
        branch,
        files,
        provisioned ? 'Initial DentalisFolio site' : 'Refresh DentalisFolio site shell'
      );

      const { error: updateError } = await admin
        .from('sites')
        .update({
          status: 'live',
          error_message: null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', site.id);
      if (updateError) throw updateError;

      return jsonResponse({
        ok: true,
        owner,
        repo,
        branch,
        pagesUrl,
        version,
        provisioned,
        templateVersion: template.manifest.version,
      });
    } catch (provisionError) {
      const raw = errorMessage(provisionError, 'GitHub provisioning failed.');
      const friendly =
        /workflow/i.test(raw) && /scope|refus|denied|permission/i.test(raw)
          ? "GitHub OAuth token is missing the 'workflow' scope required to add the Pages deploy workflow. Click 'Link GitHub' again and approve the new permission."
          : raw;
      await admin
        .from('sites')
        .update({ status: 'error', error_message: friendly })
        .eq('id', site.id);
      throw new Error(friendly);
    }
  } catch (err) {
    return jsonResponse({ error: errorMessage(err, 'Unexpected error.') }, 500);
  }
});
