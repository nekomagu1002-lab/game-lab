// Smoke test a deployed folder in a fresh, network-off browser context.
import {chromium} from 'playwright-core'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

const url=pathToFileURL(resolve(process.argv[2]||'.','index.html')).href
for (const channel of ['chrome','msedge']) {
  const browser=await chromium.launch({channel,headless:true})
  try {
    const context=await browser.newContext({offline:true})
    const page=await context.newPage()
    const errors=[], external=[]
    page.on('pageerror',error=>errors.push(error.message))
    page.on('request',req=>{if(/^https?:/.test(req.url()))external.push(req.url())})
    page.setDefaultTimeout(15000)
    await page.goto(url)
    assert.equal(await page.evaluate(()=>navigator.onLine),false)
    const start=page.locator('[data-act="start"]')
    await start.click()
    await page.locator('#time').waitFor()
    await page.keyboard.down('w')
    await page.waitForFunction(()=>document.querySelector('#time')?.textContent.startsWith('00:01.'))
    await page.keyboard.up('w')
    await page.keyboard.press('Escape')
    await page.locator('[data-act="resume"]').waitFor()
    await page.reload()
    await start.waitFor()
    assert.deepEqual(errors,[])
    assert.deepEqual(external,[])
    console.log(channel,browser.version(),'offline file launch, play, pause, reload OK. No HTTP(S) requests.')
  } finally {await browser.close()}
}
