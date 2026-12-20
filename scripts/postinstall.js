const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const readline = require('readline');

const root = path.resolve(__dirname, '..');
const binDir = path.join(root, 'bin');

function addToUserPathWin(dir) {
  if (process.platform !== 'win32') return;
  const ps = [
    '$bin = $args[0];',
    '$cur = [Environment]::GetEnvironmentVariable("Path", "User");',
    '$parts = @();',
    'if ($cur) { $parts = $cur.Split(";") | Where-Object { $p = $_.Trim(); $p -and ($p -notmatch "voco-it-toolbox") -and ($p -notmatch "System32\\\\local-ai-powered-it-toolkit") -and ($p.TrimEnd("\\") -ne $bin.TrimEnd("\\")) } };',
    '[Environment]::SetEnvironmentVariable("Path", ((@($bin) + $parts) -join ";"), "User");'
  ].join(' ');
  spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', ps, dir], { stdio: 'ignore' });
}

function hasOllama() {
  const r = spawnSync('ollama', ['--version'], { stdio: 'ignore', shell: false });
  return !r.error && r.status === 0;
}

function hasModel(name) {
  const r = spawnSync('ollama', ['list'], { encoding: 'utf8', shell: false });
  return !r.error && r.status === 0 && (r.stdout || '').includes(name);
}

function askYesNo(question) {
  return new Promise(resolve => {
    if (!process.stdin || !process.stdin.isTTY || process.env.CI || process.env.ITKIT_SKIP_PROMPT === '1') {
      return resolve(false);
    }
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(question, answer => {
      rl.close();
      const v = String(answer || '').trim().toLowerCase();
      resolve(v === 'y' || v === 'yes' || v === 'j' || v === 'jah');
    });
  });
}

(async () => {
  if (fs.existsSync(binDir)) {
    addToUserPathWin(binDir);
  }

  if (process.env.ITKIT_PULL_MODEL === '1') {
    if (hasOllama()) {
      spawnSync('ollama', ['pull', 'qwen3.5:9b'], { stdio: 'inherit' });
    }
    return;
  }

  if (!hasOllama()) {
    console.log('[ITKit] Ollama not found in PATH. Install Ollama, then run: ollama pull qwen3.5:9b');
    return;
  }

  if (hasModel('qwen3.5:9b')) {
    console.log('[ITKit] Model qwen3.5:9b is already installed.');
    return;
  }

  const wantModel = await askYesNo('[ITKit] Pull local AI model qwen3.5:9b now? [y/N]: ');
  if (wantModel) {
    const pull = spawnSync('ollama', ['pull', 'qwen3.5:9b'], { stdio: 'inherit' });
    if (pull.status !== 0) {
      console.log('[ITKit] Model pull exited with non-zero status. You can retry later: ollama pull qwen3.5:9b');
    }
  } else {
    console.log('[ITKit] Skipped model pull. Run later anytime: ollama pull qwen3.5:9b');
  }
})();
