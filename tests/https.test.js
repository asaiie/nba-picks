import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker.js';
import {readFileSync} from 'node:fs';
test('HTTP API requests redirect before database access',async()=>{
 for (const [path,method] of [['/api/login','POST'],['/api/accounts?test=1','GET']]) {
  const response=await worker.fetch(new Request('http://nba.amitsai.com'+path,{method}),{});
  assert.equal(response.status,308);
  assert.equal(response.headers.get('Location'),'https://nba.amitsai.com'+path);
 }
});
test('HTTPS assets include HSTS and retain their existing headers',async()=>{
 const response=await worker.fetch(new Request('https://nba.amitsai.com/'),{ASSETS:{fetch:async()=>new Response('page',{headers:{'Content-Type':'text/html'}})}});
 assert.equal(await response.text(),'page');assert.equal(response.headers.get('Content-Type'),'text/html');assert.equal(response.headers.get('Strict-Transport-Security'),'max-age=31536000');
});
test('local HTTP preview stays usable',async()=>{
 const response=await worker.fetch(new Request('http://localhost:8788/'),{ASSETS:{fetch:async()=>new Response('local')}});
 assert.equal(response.status,200);assert.equal(await response.text(),'local');
});
test('only the API runs the Worker; static assets are served directly with HSTS',()=>{
 // Static files are free and do not count toward the Workers daily request limit.
 // HTTP->HTTPS for them is Cloudflare's "Always Use HTTPS" zone setting.
 const config=JSON.parse(readFileSync(new URL('../wrangler.jsonc',import.meta.url),'utf8'));
 assert.deepEqual(config.assets.run_worker_first,['/api/*']);
 assert.match(readFileSync(new URL('../_headers',import.meta.url),'utf8'),/^\/\*\n(  .+\n)*  Strict-Transport-Security: max-age=31536000\n/m);
});
