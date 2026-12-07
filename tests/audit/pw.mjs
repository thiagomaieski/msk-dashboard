// Driver da auditoria: run(async ({ page, shot, log, store }) => { ... })
// PLAYWRIGHT_CORE aponta para um playwright-core instalado; usa o Chrome do sistema.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
export const OUT = process.env.AUDIT_OUT || join(process.cwd(), 'audit-shots');
mkdirSync(OUT, { recursive: true });

export async function run(scenario, { reset = false, viewport = { width: 1440, height: 900 }, light = false } = {}) {
  const profile = process.env.AUDIT_PROFILE || join(OUT, '.profile');
  const ctx = await chromium.launchPersistentContext(profile, {
    channel: 'chrome', headless: true, viewport, timezoneId: 'America/Sao_Paulo', locale: 'pt-BR',
    colorScheme: light ? 'light' : 'dark',
  });
  const issues = [];
  await ctx.route('**/*', r => {
    const url = new URL(r.request().url());
    if (url.hostname === '127.0.0.1') return r.continue();
    return r.abort();
  });
  const page = ctx.pages()[0] || await ctx.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', e => issues.push('PAGEERROR ' + e.message));
  page.on('console', m => {
    if (m.type() === 'error' && !/ERR_FAILED|ipapi|Failed to load resource|net::/.test(m.text())) issues.push('CONSOLE ' + m.text().slice(0, 300));
  });
  const shot = async (name, opts = {}) => { const p = join(OUT, name + '.png'); await page.screenshot({ path: p, ...opts }); return p; };
  const log = (...a) => console.log('•', ...a);
  const toasts = async () => page.locator('.toast, [role=status].toast, .toast-item').allInnerTexts().catch(() => []);
  const go = async (page_) => { await page.evaluate(p => window.__store?.getState().goTo(p), page_); await page.waitForTimeout(600); };
  try {
    await page.goto('http://127.0.0.1:5299/' + (reset ? '?reset' : ''));
    await page.waitForFunction(() => document.querySelector('.sidebar, nav') && !document.querySelector('.loading-screen'), null, { timeout: 20000 });
    await page.waitForTimeout(800);
    await scenario({ page, shot, log, toasts, go, issues });
  } catch (e) {
    console.log('✖ ERRO NO CENÁRIO:', e.message.split('\n')[0]);
    await shot('_erro').catch(() => {});
  } finally {
    if (issues.length) console.log('Problemas capturados:\n' + [...new Set(issues)].map(x => '  ' + x).join('\n'));
    await ctx.close();
  }
}
