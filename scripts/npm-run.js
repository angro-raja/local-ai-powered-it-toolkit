const { spawnSync } = require('child_process');
const path = require('path');

const cmd = process.argv[2] || '';
const root = path.resolve(__dirname, '..');

function run(file, args) {
  const res = spawnSync(file, args, { cwd: root, stdio: 'inherit', shell: false });
  if (res.error) {
    console.error(`[ERROR] ${res.error.message}`);
    process.exit(1);
  }
  process.exit(res.status ?? 0);
}

switch (cmd) {
  case 'install:all':
    run('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(root, 'scripts', 'install-all.ps1')]);
    break;
  case 'install:cli':
    run('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(root, 'scripts', 'install-no-model.ps1')]);
    break;
  case 'uninstall:all':
    run('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(root, 'scripts', 'uninstall-all.ps1')]);
    break;
  case 'uninstall:cli':
    run('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(root, 'scripts', 'uninstall-no-model.ps1')]);
    break;
  case 'model:pull':
    run('ollama', ['pull', 'qwen3.5:9b']);
    break;
  case 'model:list':
    run('ollama', ['list']);
    break;
  default:
    console.error('Usage: node scripts/npm-run.js <install:all|install:cli|uninstall:all|uninstall:cli|model:pull|model:list>');
    process.exit(1);
}
