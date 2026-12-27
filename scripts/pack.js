const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const repoRoot = path.resolve(__dirname, '..');
const pluginFolderName = 'com.orifer.t3streamdeck.sdPlugin';
const pluginSrc = path.join(repoRoot, pluginFolderName);
const distDir = path.join(repoRoot, 'dist');
const stageDir = path.join(distDir, 'stage');
const stagePluginDir = path.join(stageDir, pluginFolderName);
const outZip = path.join(distDir, 'com.orifer.t3streamdeck.streamDeckPlugin.zip');
const outBundle = path.join(distDir, 'com.orifer.t3streamdeck.streamDeckPlugin');

const pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(pluginSrc, 'manifest.json'), 'utf8'));

if (pkg.version !== manifest.Version) {
  throw new Error(`Version mismatch: package.json (${pkg.version}) != manifest.json (${manifest.Version})`);
}

fs.rmSync(stageDir, { recursive: true, force: true });
fs.rmSync(outZip, { force: true });
fs.rmSync(outBundle, { force: true });
fs.mkdirSync(stagePluginDir, { recursive: true });

// Copy plugin files (excluding local user config like projects.json)
fs.cpSync(pluginSrc, stagePluginDir, {
  recursive: true,
  filter: (src) => path.basename(src).toLowerCase() !== 'projects.json',
});

// Copy production runtime dependencies only
const prodDeps = Object.keys(pkg.dependencies || {});
const stageNodeModules = path.join(stagePluginDir, 'node_modules');
fs.mkdirSync(stageNodeModules, { recursive: true });

for (const dep of prodDeps) {
  const depSrc = path.join(repoRoot, 'node_modules', dep);
  if (!fs.existsSync(depSrc)) {
    throw new Error(`Missing production dependency "${dep}" in node_modules. Run npm install first.`);
  }
  fs.cpSync(depSrc, path.join(stageNodeModules, dep), { recursive: true });
}

if (process.platform === 'win32') {
  execFileSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-ExecutionPolicy',
      'Bypass',
      '-Command',
      `Compress-Archive -Path '${stagePluginDir.replace(/'/g, "''")}' -DestinationPath '${outZip.replace(/'/g, "''")}' -Force`,
    ],
    { stdio: 'inherit' }
  );
  fs.renameSync(outZip, outBundle);
} else {
  execFileSync('zip', ['-r', '-q', outBundle, pluginFolderName], {
    cwd: stageDir,
    stdio: 'inherit',
  });
}

fs.rmSync(stageDir, { recursive: true, force: true });

const stats = fs.statSync(outBundle);
if (stats.size === 0) {
  throw new Error('Generated .streamDeckPlugin archive is empty');
}

console.log(`Built ${outBundle} (${(stats.size / 1024).toFixed(1)} KB, v${manifest.Version})`);
