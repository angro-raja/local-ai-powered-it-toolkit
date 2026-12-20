const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const cmd = process.argv[2] || '';
const root = path.resolve(__dirname, '..');

function findPkgRoot() {
  if (fs.existsSync(path.join(root, 'scripts', 'uninstall-all.ps1'))) return root;
  const npmRoot = spawnSync('npm', ['root', '-g'], { encoding: 'utf8', shell: process.platform === 'win32' });
  const globalDir = (npmRoot.stdout || '').trim();
  const candidate = path.join(globalDir, 'local-ai-powered-it-toolkit');
  if (globalDir && fs.existsSync(path.join(candidate, 'scripts', 'uninstall-all.ps1'))) return candidate;
  return root;
}

function run(file, args, cwd = root) {
  const res = spawnSync(file, args, { cwd, stdio: 'inherit', shell: false });
  if (res.error) {
    console.error(`[ERROR] ${res.error.message}`);
    process.exit(1);
  }
  process.exit(res.status ?? 0);
}

const pkgRoot = findPkgRoot();

switch (cmd) {
  case 'install:all':
    run('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(pkgRoot, 'scripts', 'install-all.ps1')], pkgRoot);
    break;
  case 'install:cli':
    run('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(pkgRoot, 'scripts', 'install-no-model.ps1')], pkgRoot);
    break;
  case 'model:pull':
    run('ollama', ['pull', 'qwen3.5:9b'], pkgRoot);
    break;
  case 'model:list':
    run('ollama', ['list'], pkgRoot);
    break;
  case 'uninstall:all':
    run('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(pkgRoot, 'scripts', 'uninstall-all.ps1')], pkgRoot);
    break;
  case 'uninstall:cli':
    run('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(pkgRoot, 'scripts', 'uninstall-no-model.ps1')], pkgRoot);
    break;
  default:
    console.error('Usage: node scripts/npm-run.js <install:all|install:cli|model:pull|model:list|uninstall:all|uninstall:cli>');
    process.exit(1);
}
