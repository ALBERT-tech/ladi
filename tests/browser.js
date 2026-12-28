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

export function sound() {
  const hz = 16000,
    length = hz * 8,
    buf = Buffer.alloc(44 + length * 2);
  buf.write('RIFF');
  buf.writeUInt32LE(36 + length * 2, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(hz, 24);
  buf.writeUInt32LE(2 * hz, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(length * 2, 40);
  for (let i = 0; i < length; i++)
    buf.writeInt16LE(700 * Math.sin((i * 2 * Math.PI * 220) / hz), 44 + 2 * i);
  return buf;
}
