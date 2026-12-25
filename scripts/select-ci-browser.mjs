import { Launcher } from 'chrome-launcher';
import { execFileSync } from 'node:child_process';
import { appendFile, readFile } from 'node:fs/promises';
import {mkdtempSync,symlinkSync,mkdirSync,readdirSync,copyFileSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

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
    // One-time tooling calibration on the already approved source. This branch
    // deliberately remains a failed release until its evidence is reviewed.
    const executable=Launcher.getInstallations()[0];
    const sourceCommit='a688748a8475f6781cf9257bb27f5327680fa79f';
    const destination=mkdtempSync(path.join(tmpdir(),'finop-ci-profile-'));
    execFileSync('git',['fetch','origin',sourceCommit,'--depth=1'],{stdio:'inherit'});
    const archive=execFileSync('git',['archive',sourceCommit],{maxBuffer:100*1024*1024});
    const unpack=spawnSync('tar',['-x','-C',destination],{input:archive});
    if(unpack.status!==0)throw new Error('Could not isolate approved calibration source');
    symlinkSync(path.join(process.cwd(),'node_modules'),path.join(destination,'node_modules'),'dir');
    const env={...process.env,CHROME_PATH:executable,LOCAL_RELEASE_CHECK:'1',NEXT_PUBLIC_GA_MEASUREMENT_ID:'G-TEST123456',NEXT_TELEMETRY_DISABLED:'1'};
    for(const script of ['build','audit:lighthouse']){
        const result=spawnSync('npm',['run',script],{cwd:destination,env,stdio:'inherit'});
        if(result.status!==0)throw new Error('Isolated calibration failed '+script);
    }
    mkdirSync('.lighthouseci',{recursive:true});
    for(const file of readdirSync(path.join(destination,'.lighthouseci'))){
        if(/^lhr-.*\.(json|html)$/.test(file))copyFileSync(path.join(destination,'.lighthouseci',file),path.join('.lighthouseci',file));
    }
    writeFileSync('.lighthouseci/calibration-provenance.json',JSON.stringify({sourceCommit,observed,executable,measuredAt:new Date().toISOString(),purpose:'Tooling profile calibration only; release remains blocked'},null,2));
    // The existing artifact action excludes hidden directories. Preserve the
    // same raw reports under its existing non-hidden test-results path too.
    mkdirSync('test-results/calibration',{recursive:true});
    for(const file of readdirSync(path.join(destination,'.lighthouseci'))){
        if(/^lhr-.*\.(json|html)$/.test(file))copyFileSync(path.join(destination,'.lighthouseci',file),path.join('test-results/calibration',file));
    }
    copyFileSync('.lighthouseci/calibration-provenance.json','test-results/calibration/provenance.json');
    throw new Error(`Calibration evidence collected for unreviewed CI Chrome ${observed.join(', ')}. Review the three-run baseline before release.`);
}
await appendFile(process.env.GITHUB_ENV, `CHROME_PATH=${selected.executable}\n`);
console.log(`Selected recorded CI Chrome ${selected.major}; existing browser sandbox configuration retained.`);
