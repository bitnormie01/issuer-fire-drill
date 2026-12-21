import assert from 'node:assert/strict';
import { recordDemo } from './capture.mjs';
import { showCard } from './cards.mjs';
import { start } from './serve.mjs';

const server = await start();
try {
  await recordDemo(async ({ page, context, plan, scene }) => {
    const base = new URL(plan.baseUrl);
    assert.equal(base.origin, 'http://127.0.0.1:4173');
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      return url.origin === base.origin ? route.continue() : route.abort('blockedbyclient');
    });
    const viewportSafe = async () => {
      const bounds = await page.evaluate(() => {
        const measured = document.querySelector('section:not([hidden])');
        return measured ? Math.max(measured.getBoundingClientRect().bottom, document.querySelector('body').scrollHeight) <= innerHeight + 4 : true;
      });
      assert.ok(bounds,'source excerpt overflows the approved capture view');
    };
    const open = async (route, marker) => {
      const res = await page.goto(new URL(route,base).href);
      assert.equal(res?.status(), 200);
      assert.ok((await page.locator('body').innerText()).includes(marker),'scene source lost');
      await viewportSafe();
      // Move the pointer clear of the main excerpts. No outside links or clicks.
      await page.mouse.move(1330,733);
    };
    const reveal = async (n, marker) => {
      await page.evaluate(n => {
        for (const section of document.querySelectorAll('[data-beat]')) section.hidden = section.dataset.beat !== String(n);
      },n);
      assert.ok((await page.locator('section:not([hidden])').innerText()).includes(marker),'scene beat lost');
      await viewportSafe();
    };
    // Prime each view before the kept interval, so a new scene never opens on the prior label.
    const run = async (id, prime, action) => {
      await prime();
      await page.waitForTimeout(350);
      await scene(id,action,{reset:prime});
    };
    await run('s0',()=>showCard(page,'title',{project:'Issuer Fire Drill',claim:'Stellar Hacks: Full Orbit'}),async()=>{
      assert.equal(await page.locator('h1').innerText(),'Issuer Fire Drill');
    });
    await run('s1',()=>open('/workflow','What it does'),async()=>{
      await page.waitForTimeout(18_000);
      await reveal(1,'npm run demo:sim');
    });
    await run('s2',()=>open('/offline','OFFLINE / SIMULATED'),async()=>{
      await page.waitForTimeout(4_500);
      await reveal(1,'3/3 playbooks PASS');
    });
    await run('s3',()=>open('/testnet/stolen-tokens','RECORDED TESTNET EVIDENCE'),async()=>{
      await page.waitForTimeout(9_100);
      await reveal(1,'6353682 (+2)');
      await page.waitForTimeout(16_500);
      await reveal(2,'AddressFrozen');
    });
    await run('s4',()=>open('/playbook','The Wizard supplies the controls'),async()=>{
      await page.waitForTimeout(15_000);
      await reveal(1,'Confirmed ledger');
    });
    await run('s5',()=>open('/testnet/summary','Three rehearsals · all PASS'),async()=>{
      assert.equal(await page.locator('td').filter({hasText:'2 ledgers / 10 seconds'}).count(),3);
    });
    await run('s6',()=>open('/engineering','One runner, two chain modes'),async()=>{
      await page.waitForTimeout(14_000);
      await reveal(1,"expect(result.verdict).toBe('FAIL')");
    });
    // Same kit card renderer, deliberately no URL or QR on the outro.
    await run('s7',()=>showCard(page,'title',{project:'Run the offline drill',claim:'npm run demo:sim · README → How to run'}),async()=>{
      assert.match(await page.locator('body').innerText(),/npm run demo:sim/);
      assert.equal(await page.locator('svg').count(),0);
    });
  });
} finally { await new Promise(resolve=>server.close(resolve)); }
