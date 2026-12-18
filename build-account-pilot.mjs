import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { publicSupabaseConfig } from './server.mjs';

const root = dirname(fileURLToPath(import.meta.url));

export async function buildAccountPilot({ output = join(root, 'dist-account-pilot'), env = process.env } = {}) {
  let config = publicSupabaseConfig(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, env.SUPABASE_LIVE_ENABLED);
  if (env.SUPABASE_LIVE_ENABLED === 'true' && !config.enabled) throw new Error('Provide a valid Supabase URL and publishable key; secret keys are not allowed.');
  if (env.VERCEL === '1' && !config.enabled) {
    try {
      const fallback = JSON.parse(await readFile(join(root, 'live-config.json'), 'utf8'));
      config = publicSupabaseConfig(fallback.url, fallback.publishableKey, fallback.enabled);
    } catch {
      config = { enabled: false };
    }
  }
  await mkdir(output, env.VERCEL === '1' ? { recursive: true } : undefined);
  const files = ['live.html', 'live.js', 'live.css', 'business-of-you.js', 'business-of-you.css', 'story-reel.html', 'field-guide-workspace.css', 'jets-kitchen.html'];
  for (const file of files) await cp(join(root, file), join(output, file));
  await cp(join(root, 'story-reel.html'), join(output, 'index.html'));
  await writeFile(join(output, 'mentorize.html'), '<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=./"><title>The Business of You</title><script>location.replace("./")</script>');
  await mkdir(join(output, 'assets', 'mentorize'), { recursive: true });
  for (const asset of ['jets-logo.jpeg', 'jets-hero.mp4', 'student-journey.mp4', 'classroom.jpg']) await cp(join(root, 'assets', 'mentorize', asset), join(output, 'assets', 'mentorize', asset));
  const clientPath = join('node_modules', '@supabase', 'supabase-js', 'dist', 'umd');
  await mkdir(join(output, clientPath), { recursive: true });
  await cp(join(root, clientPath, 'supabase.js'), join(output, clientPath, 'supabase.js'));
  await writeFile(join(output, 'live-config.json'), `${JSON.stringify(config)}\n`);
  await writeFile(join(output, '.nojekyll'), '');
  return { output, enabled: config.enabled };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = await buildAccountPilot();
  console.log(`Account pilot built in ${result.output}. Live sign-in ${result.enabled ? 'enabled' : 'disabled'}.`);
}