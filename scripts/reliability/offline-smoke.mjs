import {chromium} from '@playwright/test';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const browser=await chromium.launch(process.env.PW_SYSTEM_CHROMIUM ? {executablePath:process.env.PW_SYSTEM_CHROMIUM} : {channel:'chrome'});
try {
 const context=await browser.newContext({offline:true});
 const page=await context.newPage();
 await page.goto(pathToFileURL(resolve('dist/index.html')).href);
 await page.waitForFunction(()=>document.documentElement.dataset.running==='false',null,{timeout:120000});
 await page.click('#tab-integrity');await page.click('#reliability-study summary');await page.click('#btn-reliability');
 await page.getByRole('button',{name:'Export reliability JSON'}).click({timeout:100000});
 const result=JSON.parse(await page.locator('#export-text').inputValue());
 if(result.appVersion!=='0.3.4'||result.schema!=='artifact-breeder/reliability/1')throw Error('Unexpected report');
 console.log('Offline file URL: initial evolution evaluation and reliability JSON verified.');
} finally {await browser.close();}
