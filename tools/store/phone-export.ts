// Для снимков берём веб-рендерер и права обычного игрока. Сборка сайта остаётся закрытой.
// Временная копия нужна, чтобы Metro выбрал штатный closedWeb.ts как на Android.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readdirSync, readFileSync, realpathSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';

export function exportPhone(root: string, dir: string, basePack: string): string {
  const closed = join(root, 'src', 'closedWeb.web.ts');
  const files = [
    'src', 'assets', 'plugins', 'App.tsx', 'index.ts', 'index.web.ts', 'app.json', 'app.config.js',
    'metro.config.js', 'tsconfig.json', 'package.json', 'package-lock.json',
  ];
  for (const f of files) {
    cpSync(join(root, f), join(dir, f), { recursive: true, filter: (path) => path !== closed });
  }
  symlinkSync(realpathSync(join(root, 'node_modules')), join(dir, 'node_modules'), 'junction');
  mkdirSync(join(dir, 'public'), { recursive: true });
  execFileSync('npm', ['run', 'export:web', '--', '--max-workers', '1'], {
    cwd: dir, stdio: 'inherit', env: { ...process.env, UZORY_WEB_BASE: '' },
  });
  const dist = join(dir, 'dist-web');
  const js = join(dist, '_expo', 'static', 'js', 'web');
  if (!readdirSync(js).some((f) => f.endsWith('.js') && readFileSync(join(js, f), 'utf8').includes(basePack))) {
    throw new Error('В веб-сборке другой набор картинок');
  }
  return dist;
}
