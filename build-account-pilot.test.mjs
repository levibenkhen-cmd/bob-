import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { buildAccountPilot } from './build-account-pilot.mjs';

test('static account build contains only public pilot files and requires explicit configuration', async () => {
  const vercel = JSON.parse(await readFile(new URL('./vercel.json', import.meta.url), 'utf8'));
  assert.ok(vercel.redirects.some(route => route.source === '/mentorize.html' && route.destination === '/'));
  const directory = await mkdtemp(join(tmpdir(), 'mentorize-build-'));
  try {
    const disabled = join(directory, 'disabled');
    await buildAccountPilot({ output: disabled, env: {} });
    assert.deepEqual(JSON.parse(await readFile(join(disabled, 'live-config.json'), 'utf8')), { enabled: false });
    assert.match(await readFile(join(disabled, 'index.html'), 'utf8'), /Turn a question into forward motion/);
    assert.match(await readFile(join(disabled, 'index.html'), 'utf8'), /href="live\.html\?from=story-reel"/);
    const livePage = await readFile(join(disabled, 'live.html'), 'utf8');
    assert.match(livePage, /class="auth-layout"/);
    assert.match(livePage, /assets\/mentorize\/student-journey\.mp4/);
    assert.match(livePage, /do not enter sensitive student information/i);
    assert.ok((await stat(join(disabled, 'node_modules', '@supabase', 'supabase-js', 'dist', 'umd', 'supabase.js'))).isFile());
    assert.ok((await stat(join(disabled, 'assets', 'mentorize', 'jets-logo.jpeg'))).isFile());
    assert.ok((await stat(join(disabled, 'assets', 'mentorize', 'student-journey.mp4'))).isFile());
    await assert.rejects(stat(join(disabled, 'assets', 'mentorize', 'students')), { code: 'ENOENT' });
    assert.ok((await stat(join(disabled, 'jets-kitchen.html'))).isFile());
    await assert.rejects(stat(join(disabled, '.env')), { code: 'ENOENT' });
    const enabled = join(directory, 'enabled');
    await buildAccountPilot({ output: enabled, env: { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test', SUPABASE_LIVE_ENABLED: 'true', OPENAI_API_KEY: 'do-not-copy' } });
    assert.deepEqual(JSON.parse(await readFile(join(enabled, 'live-config.json'), 'utf8')), { enabled: true, url: 'https://test.supabase.co', publishableKey: 'sb_publishable_test' });
    const vercelOutput = join(directory, 'vercel-output');
    await mkdir(vercelOutput);
    await buildAccountPilot({ output: vercelOutput, env: { VERCEL: '1' } });
    assert.equal(JSON.parse(await readFile(join(vercelOutput, 'live-config.json'), 'utf8')).enabled, true);
    await assert.rejects(buildAccountPilot({ output: join(directory, 'invalid'), env: { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'sb_secret_no', SUPABASE_LIVE_ENABLED: 'true' } }), /secret keys are not allowed/);
    await assert.rejects(buildAccountPilot({ output: disabled, env: {} }), { code: 'EEXIST' });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});