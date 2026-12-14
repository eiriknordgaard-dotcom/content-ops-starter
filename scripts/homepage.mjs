import { build } from 'esbuild';
import { readFileSync, writeFileSync, copyFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const read = name => readFileSync(name, 'utf8');
const source = 'design/website-v2-review';
const previous = read('out/index.html');
const mobile = read(source + '/mobile-short.html');
const layout = mobile.slice(mobile.indexOf('const style=doc.createElement'),mobile.indexOf("if (['#approach'"));
assert(layout.startsWith('const style') && layout.includes('syncLayout();') && layout.includes('rememberSection();'));
const metadata = previous.match(/<title[^>]*>.*?<\/title>|<meta (?:name="(?:description|twitter:[^"]+|google-site-verification)"|property="og:[^"]+")[^>]*>|<link rel="(?:canonical|icon)"[^>]*>|<script type="application\/ld\+json"[^>]*>.*?<\/script>/gs).join('\n');
for (const key of ['<title','canonical','description','application/ld+json','og:image','google-site-verification']) assert(metadata.includes(key),key);

const folder = 'out/finop';
mkdirSync(folder,{recursive:true});
for (const asset of ['contours.svg','fonts/geist-mono.woff2','fonts/OFL.txt','../website-v2-dark/assets/google-sheets-2026.svg','../website-v2-dark/assets/quickbooks-official.svg']) {
    copyFileSync(source+'/'+asset,folder+'/'+asset.split('/').pop());
}
const html = read(source+'/index.html');
const font = html.match(/url\(data:font\/woff2;base64,([A-Za-z0-9+/=]+)\)/);
assert(font);
writeFileSync(folder+'/kalam.woff2',Buffer.from(font[1],'base64'));
const production = process.env.CONTEXT === 'production' || (!process.env.NETLIFY && process.env.LOCAL_RELEASE_CHECK === '1');
const id = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
if (production && (!id || !/^G-[A-Z0-9]+$/.test(id))) throw new Error('Production analytics configuration missing');

await build({
    entryPoints:['scripts/homepage-client.jsx'],bundle:true, minify:true, platform:'browser',
    outfile:folder+'/homepage.js', jsx:'automatic',loader:{'.module.css':'local-css'},
    define:{'process.env.NODE_ENV':'"production"','process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID':JSON.stringify(id || '')},
    // This static document has no Next client-side router.
    alias:{'next/router':resolve('scripts/static-router.mjs')}
});
const page = html
    .replace(/<meta\s+http-equiv="Content-Security-Policy"[^>]*>/,'<meta http-equiv="Content-Security-Policy" content="form-action \'none\'">')
    .replace('<meta name="robots" content="noindex,nofollow" />',production?'':'<meta name="robots" content="noindex,nofollow" />')
    .replace(/<title>.*?<\/title>/,()=>metadata+'\n<link rel="stylesheet" href="/finop/homepage.css">')
    .replace('aria-label="Preview navigation"', 'aria-label="Main navigation"')
    .replaceAll('https://eiriknordgaard.com/privacy/','/privacy/')
    .replaceAll('../website-v2-dark/assets/','/finop/').replaceAll('../../public/images/','/images/')
    .replace('./fonts/geist-mono.woff2','/finop/geist-mono.woff2').replace("url('contours.svg')","url('/finop/contours.svg')")
    .replace(font[0],'url(/finop/kalam.woff2)')
    .replace(/const studyURL =[\s\S]*?const accentBlue =/,'const accentBlue =')
    .replace('const response = await fetch(\'/api/contact-submit\'',`data.set('form-name','contact-form');
                    await window.prepareInquiry?.(data);
                    const response = await fetch('/api/contact-submit'`)
    .replace('if (!ok) {',`window.inquiryOutcome?.(ok, data.get('service_interest'));
                if (!ok) {`)
    .replace('</body>',()=>`<script>(()=>{const doc=document, q=s=>doc.querySelector(s);
${layout}
})();</script>
<div id="booking-root"></div>
<script src="/finop/homepage.js"></script></body>`);
for (const key of ['prepareInquiry','inquiryOutcome','syncLayout();','id="inquiry"','form-name']) assert(page.includes(key),key);
assert(!page.includes('const studyURL'));
writeFileSync('out/index.html',page);
