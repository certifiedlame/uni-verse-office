// Publishes the online version (no jukebox music) to the gh-pages branch -> GitHub Pages.
// Usage: npm run deploy
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const run = (cmd, cwd) => execSync(cmd, { cwd, stdio: 'inherit' });
run('node build.mjs --web');
const remote = execSync('git -c safe.directory=* remote get-url origin').toString().trim();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'uv-pages-'));
fs.copyFileSync('site/index.html', path.join(tmp, 'index.html'));
fs.writeFileSync(path.join(tmp, '.nojekyll'), '');
run('git init -q -b gh-pages', tmp);
run('git add -A', tmp);
run(`git -c user.name="Uni_Verse Office" -c user.email="noreply@users.noreply.github.com" commit -q -m "Deploy ${new Date().toISOString()}"`, tmp);
run(`git -c credential.helper= -c "credential.helper=!gh auth git-credential" push -q -f ${remote} gh-pages`, tmp);
fs.rmSync(tmp, { recursive: true, force: true });
console.log('[deploy] pushed to gh-pages');
