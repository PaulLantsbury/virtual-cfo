// Disposable real-format financial fixtures; all external requests mocked/blocked.
import test from 'node:test';import assert from 'node:assert/strict';import {fixture,origin} from './cfo-comparison-browser-fixture.mjs';
test('all five opening paragraphs name matched history or distinct future Plan dates',()=>fixture({},async page=>{
 await page.goto(origin+'/dashboard');await page.getByRole('button',{name:'Custom',exact:true}).click();await page.getByLabel('Custom start date').fill('2025-03-01');await page.getByLabel('Custom end date').fill('2025-03-31');await page.getByRole('button',{name:'Apply dates',exact:true}).click();
 for(const path of ['/dashboard','/profit-engine','/new-marketing','/new-cash-control']){await page.goto(origin+path);await page.locator('.owner-briefing').first().filter({hasText:'March 2025'}).waitFor();const text=await page.locator('.owner-briefing').first().innerText();assert.doesNotMatch(text,/selected period|whole selected period/);}
 await page.goto(origin+'/plan');await page.locator('.owner-briefing').first().filter({hasText:'This what-if plan covers'}).waitFor();const plan=await page.locator('.owner-briefing').first().innerText();assert.match(plan,/starting records cover January to March 2025/);assert.match(plan,/plan covers December 2026 to February 2027/);assert.doesNotMatch(plan,/plan covers January to March 2025|March 2027/);
}));
