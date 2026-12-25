import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
const page=await browser.newPage({viewport:{width:1366,height:768}})
page.on('console',msg=>console.log(msg.type(),msg.text().slice(0,320)))
page.on('pageerror',e=>console.log(e.message))
await page.goto(pathToFileURL('index.html').href)
await page.waitForTimeout(600)
await page.screenshot({path:'screenshots/title.png'})
for(const [action,label] of [['select','select'],['stage-0','grass'],['pause','pause'],['settings','settings']]) {
 await page.locator('[data-act="'+action+'"]').click({timeout:6000})
 await page.waitForTimeout(360)
 await page.screenshot({path:'screenshots/'+label+'.png'})
}
await browser.close()
