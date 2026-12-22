import {test,expect} from '@playwright/test';
test('offline diagnostic worker compares and exports the selected organism',async({page})=>{
 await page.goto('/');
 await page.waitForFunction(()=>document.documentElement.dataset.running==='false');
 await page.click('#tab-integrity');
 await page.click('#reliability-study summary');
 await page.getByLabel('Reliability comparison').selectOption('time');
 await page.click('#btn-reliability');
 await page.getByRole('button',{name:'Export reliability JSON'}).click({timeout:100000});
 const report=JSON.parse(await page.locator('#export-text').inputValue());
 expect(report.appVersion).toBe('0.3.4');
 expect(report.budget.worlds).toBe(2);
 expect(report.runs[0].settings.dt).toBe(2*report.runs[1].settings.dt);
 expect(report.runs[0].options.controllerHz).toBe(report.runs[1].options.controllerHz);
});
test('cancel releases the diagnostic worker and discards its output',async({page})=>{
 await page.goto('/');
 await page.waitForFunction(()=>document.documentElement.dataset.running==='false');
 await page.click('#tab-integrity');await page.click('#reliability-study summary');
 await page.locator('#btn-reliability').evaluate((node:HTMLButtonElement)=>{node.click();node.click();});
 await expect(page.locator('#reliability-output')).toContainText('cancelled');
 await expect(page.getByLabel('Reliability comparison')).toBeEnabled();
 await expect(page.getByRole('button',{name:'Export reliability JSON'})).toBeHidden();
});
