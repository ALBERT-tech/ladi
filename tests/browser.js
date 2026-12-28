import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
mkdirSync('qa-output', { recursive: true });
export const launch = () =>
  chromium.launch({
    executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
  });
export const url = 'http://127.0.0.1:4180/';
export async function inspect(page) {
  page.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) console.log(m.text().slice(0, 200));
  });
  page.on('pageerror', (e) => console.log(e));
  await page.goto(url);
  await page.waitForSelector('#sheet .chord', { timeout: 5000 });
  await page.evaluate(() => document.fonts.ready);
}
