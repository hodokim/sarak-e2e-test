import { chromium, expect } from '@playwright/test';
import { baseURL, browserChannel, memberState } from '../playwright.config.mjs';

const account = process.env.SARAK_TEST_ACCOUNT ?? 'bahakk';
const homeHost = new URL(baseURL).hostname;
const apiHost = 'sarak-api.yes24.com';
const sampleCount = 3;
const timeout = 55_000;
const round = value => value == null ? null : Math.round(value);

// Keep resource names useful for comparison without storing cookies, bodies or URL parameters.
function resourceName(address, type) {
  const url = new URL(address);
  if ([homeHost, apiHost].includes(url.hostname)) {
    const name = url.pathname.split('/').map(part => {
      if (part.toLowerCase() === account.toLowerCase() || /^\d+$/.test(part)) return '_';
      if (type === 'api' && part !== 'api24' && !/^[a-z][a-z-]{0,29}$/i.test(part) && !/^v\d+$/.test(part)) return part ? '_' : '';
      return part;
    }).join('/');
    return url.hostname === homeHost ? name : url.hostname + name;
  }
  if (type === 'js' || type === 'css') {
    const file = url.pathname.split('/').at(-1);
    if (/^[\w.-]+\.(?:js|css)$/i.test(file)) return url.hostname + '/' + file;
  }
  return url.hostname;
}

function kind(address, type) {
  const url = new URL(address);
  if (type === 'Document' && url.hostname === homeHost && url.pathname === '/') return 'html';
  if (type === 'Script' || /\.js$/i.test(url.pathname)) return 'js';
  if (type === 'Stylesheet' || /\.css$/i.test(url.pathname)) return 'css';
  if (url.hostname === apiHost && ['Fetch', 'XHR'].includes(type)) return 'api';
  return null;
}

async function measure(browser) {
  const context = await browser.newContext({
    baseURL, storageState: memberState, locale: 'ko-KR', viewport: { width: 447, height: 861 },
  });
  try {
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    const requests = new Map();
    let origin;
    await cdp.send('Network.enable');
    await cdp.send('Performance.enable');
    await page.addInitScript(() => {
      const tasks = [];
      new PerformanceObserver(list => tasks.push(...list.getEntries().map(entry =>
        ({ start: entry.startTime, duration: entry.duration }))))
        .observe({ type: 'longtask', buffered: true });
      window.sarakHomeTimingTasks = tasks;
    });
    cdp.on('Network.requestWillBeSent', ({ requestId, request, type, timestamp, initiator }) => {
      if (!/^https?:/.test(request.url)) return;
      const category = kind(request.url, type);
      if (category === 'html') origin ??= timestamp;
      if (!category || origin == null) return;
      requests.set(requestId, {
        address: request.url,
        name: resourceName(request.url, category),
        category,
        initiator: initiator.type,
        start: (timestamp - origin) * 1000,
      });
    });
    cdp.on('Network.responseReceived', ({ requestId, timestamp, response }) => {
      const entry = requests.get(requestId);
      if (!entry) return;
      entry.headers = (timestamp - origin) * 1000;
      entry.status = response.status;
      const timing = response.timing;
      if (timing && timing.receiveHeadersStart >= 0 && timing.sendEnd >= 0) {
        entry.waitAfterSend = timing.receiveHeadersStart - timing.sendEnd;
      }
    });
    cdp.on('Network.loadingFinished', ({ requestId, timestamp, encodedDataLength }) => {
      const entry = requests.get(requestId);
      if (!entry) return;
      entry.end = (timestamp - origin) * 1000;
      entry.kib = encodedDataLength / 1024;
    });
    cdp.on('Network.loadingFailed', ({ requestId, canceled }) => {
      const entry = requests.get(requestId);
      if (entry) entry.failure = canceled ? 'canceled' : 'failed';
    });

    const intro = page.getByRole('button', { name: '시작하기', exact: true });
    const badge = page.locator('#popBadgeIntro');
    await page.addLocatorHandler(intro, () => intro.click(), { times: 3 });
    await page.addLocatorHandler(badge, () => badge.getByRole('button', { name: '닫기', exact: true }).click());
    const document = await page.goto('/', { waitUntil: 'domcontentloaded', timeout });
    expect(document?.ok()).toBe(true);
    await expect(page.getByRole('navigation').getByRole('link', { name: '독서노트', exact: true }))
      .toHaveAttribute('href', '/reading-note/' + account, { timeout });
    const menu = await page.evaluate(() => performance.now());
    const raw = await page.evaluate(async () => {
      // Observe requests already initiated around the time the home menu becomes available.
      await new Promise(resolve => setTimeout(resolve, 1_000));
      const navigation = performance.getEntriesByType('navigation')[0];
      const blocking = performance.getEntriesByType('resource')
        .filter(entry => entry.renderBlockingStatus === 'blocking').map(entry => entry.name);
      return {
        html: {
          request: navigation.requestStart,
          firstByte: navigation.responseStart,
          end: navigation.responseEnd,
          status: navigation.responseStatus,
        },
        milestones: {
          interactive: navigation.domInteractive,
          dcl: navigation.domContentLoadedEventEnd,
          firstContentfulPaint: performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
        },
        longTasks: window.sarakHomeTimingTasks.filter(task => task.start < navigation.domContentLoadedEventEnd),
        blocking,
      };
    });
    const { html, milestones, longTasks } = raw;
    const { metrics } = await cdp.send('Performance.getMetrics');
    const navigationStart = metrics.find(metric => metric.name === 'NavigationStart')?.value;
    if (origin == null || !navigationStart) throw new Error('No navigation clock');
    const offset = (origin - navigationStart) * 1000;
    for (const entry of requests.values()) {
      for (const time of ['start', 'headers', 'end']) {
        if (entry[time] != null) entry[time] += offset;
      }
    }
    const blocking = new Set(raw.blocking);
    const initial = [...requests.values()].filter(entry => entry.start <= menu + 1000);
    const group = category => {
      const rows = initial.filter(entry => entry.category === category);
      const finished = rows.filter(entry => entry.end != null);
      const interesting = [...new Set([
        ...finished.filter(entry => entry.end <= milestones.dcl).sort((a, b) => b.end - a.end).slice(0, 3),
        ...finished.sort((a, b) => (b.end - b.start) - (a.end - a.start)).slice(0, 3),
        ...(category === 'api' ? rows : rows.filter(entry => blocking.has(entry.address) || entry.failure)),
      ])];
      return {
        count: rows.length,
        startedBeforeDcl: rows.filter(entry => entry.start <= milestones.dcl).length,
        lastEndBeforeDcl: round(Math.max(-1, ...finished.filter(entry => entry.end <= milestones.dcl).map(entry => entry.end))),
        pending: rows.length - finished.length - rows.filter(entry => entry.failure).length,
        resources: interesting.map(entry => ({
          name: entry.name, start: round(entry.start), headers: round(entry.headers),
          end: round(entry.end), waitAfterSend: round(entry.waitAfterSend), kib: round(entry.kib),
          status: entry.status, failure: entry.failure, initiator: entry.initiator,
          blocking: blocking.has(entry.address),
        })),
      };
    };
    return {
      html: Object.fromEntries(Object.entries(html).map(([key, value]) => [key, round(value)])),
      milestones: Object.fromEntries(Object.entries({ ...milestones, menu }).map(([key, value]) => [key, round(value)])),
      longTasks: { count: longTasks.length, ms: round(longTasks.reduce((sum, task) => sum + task.duration, 0)) },
      js: group('js'), css: group('css'), api: group('api'),
    };
  } finally {
    await context.close();
  }
}

const browser = await chromium.launch({ channel: browserChannel });
let failures = 0;
try {
  console.log('SARAK_HOME_ENV ' + JSON.stringify({ os: process.platform, chrome: browser.version(), headless: true, sampleCount }));
  for (let sample = 1; sample <= sampleCount; sample++) {
    try {
      console.log('SARAK_HOME ' + JSON.stringify({ sample, ...await measure(browser) }));
    } catch (error) {
      failures++;
      console.log('SARAK_HOME_ERROR ' + JSON.stringify({ sample, type: error.name }));
    }
  }
  if (failures) process.exitCode = 1;
} finally {
  await browser.close();
}
