import { Launcher } from 'chrome-launcher';
import { execFileSync, spawnSync } from 'node:child_process';
import { appendFile, readFile } from 'node:fs/promises';

const budget = JSON.parse(await readFile(new URL('../performance-budget.json', import.meta.url), 'utf8'));
if (!process.env.GITHUB_ENV) throw new Error('GitHub environment is unavailable');
let selected;
const observed = [];
for (const executable of Launcher.getInstallations()) {
    try {
        const version = execFileSync(executable, ['--version'], { encoding: 'utf8' }).trim();
        const major = Number(version.match(/\b(\d+)\.\d+\.\d+\.\d+/)?.[1]);
        observed.push(major);
        if (budget.ciBaselines?.[major]) { selected = { executable, major }; break; }
    } catch { /* Check the remaining installed browsers before reporting unavailable evidence. */ }
}
if (!selected) {
    // Collect diagnostics before failing the unchanged browser-profile gate.
    // Reports remain isolated to the fake-ID local preview and CI artifact.
    const env = { ...process.env, NEXT_PUBLIC_GA_MEASUREMENT_ID: 'G-TEST123456', NEXT_TELEMETRY_DISABLED: '1' };
    spawnSync('npx', ['playwright', 'install', '--with-deps', 'chromium', 'firefox', 'webkit'], { env, stdio: 'inherit' });
    let build = spawnSync('npm', ['run', 'build'], { env, stdio: 'inherit' });
    if (build.status !== 0) build = spawnSync('npm', ['run', 'build'], { env, stdio: 'inherit' });
    if (build.status === 0) {
        spawnSync('npm', ['run', 'test:e2e'], { env, stdio: 'inherit' });
        spawnSync('npm', ['run', 'audit:lighthouse'], { env, stdio: 'inherit' });
    }
    throw new Error(`No reviewed CI browser found (observed: ${observed.join(', ')}); isolated evidence collected for review, not release approval.`);
}
await appendFile(process.env.GITHUB_ENV, `CHROME_PATH=${selected.executable}\n`);
console.log(`Selected recorded CI Chrome ${selected.major}; existing browser sandbox configuration retained.`);
