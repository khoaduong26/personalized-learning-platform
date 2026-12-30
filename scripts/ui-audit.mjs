import { spawn } from 'node:child_process'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

// Runs in an isolated headless Chrome profile. Only visits pages and signs in.
const chrome = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const origin = process.env.EDULEARN_URL || 'http://localhost:5173'
const widths = (process.env.UI_WIDTHS || '375,768,1024,1440').split(',').map(Number)
const profile = await mkdtemp(path.join(os.tmpdir(), 'edulearn-ui-audit-'))
const browser = spawn(chrome, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] })
let browserError = ''
browser.stderr.on('data', chunk => { browserError = (browserError + chunk).slice(-2000) })
browser.on('error', error => { browserError = error.message })
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
let socket
try {
  let port
  for (let i = 0; i < 100 && !port; i++) {
    try { port = (await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0] } catch { await sleep(100) }
  }
  if (!port) throw new Error(`Chrome did not expose its debugging port. ${browserError}`)
  const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
  socket = new WebSocket(pages.find(page => page.type === 'page').webSocketDebuggerUrl)
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject })
  let id = 0
  const pending = new Map()
  let exceptions = []
  socket.onmessage = event => {
    const message = JSON.parse(event.data)
    if (message.id) {
      const job = pending.get(message.id)
      if (!job) return
      pending.delete(message.id)
      if (message.error) job.reject(new Error(message.error.message)); else job.resolve(message.result)
    } else if (message.method === 'Runtime.exceptionThrown') {
      exceptions.push(message.params.exceptionDetails.text + ': ' + (message.params.exceptionDetails.exception?.description || '').slice(0, 200))
    }
  }
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const requestId = ++id
    pending.set(requestId, { resolve, reject })
    socket.send(JSON.stringify({ id: requestId, method, params }))
  })
  const evaluate = async expression => {
    const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text)
    return result.result.value
  }
  const visit = async url => {
    await send('Page.navigate', { url: new URL(url, origin).href })
    for (let i = 0; i < 40; i++) {
      await sleep(100)
      try {
        const ready = await evaluate(`document.readyState === 'complete' && !!document.querySelector('#root')?.textContent.trim() && !/^(Đang mở|Đang tải|Đang kiểm tra)/.test(document.querySelector('#root')?.textContent.trim() || '')`)
        if (ready) break
      } catch { /* navigation replaced the execution context */ }
    }
    await sleep(250)
  }
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable')
  const groups = {
    public: ['/', '/login', '/register', '/register/complete', '/forgot-password', '/missing-audit'],
    STUDENT: ['/student-dashboard', '/curriculum', '/my-learning-path', '/assessments', '/profile/student', ...(process.env.UI_STUDENT_LESSONS || '').split(',').filter(Boolean).map(id => `/curriculum/lessons/${id}`)],
    TEACHER: ['/teacher-dashboard', '/classrooms', '/academic', '/assessments', '/assessments/new', '/learning-paths', '/exercises/review', '/profile/teacher'],
    ADMIN: ['/admin', '/admin/accounts', '/academic', '/profile'],
  }
  const emails = { STUDENT: 'student.an@example.test', TEACHER: 'teacher.demo@example.test', ADMIN: 'admin.demo@example.test' }
  const report = []
  for (const [role, routes] of Object.entries(groups)) {
    if (role === 'public') {
      await visit('/login')
      const status = await evaluate(`fetch('/api/auth/me').then(r => r.status)`)
      if (status !== 401) throw new Error(`Unauthenticated /api/auth/me returned ${status}`)
    }
    if (role !== 'public') {
      await send('Network.clearBrowserCookies')
      await visit('/login')
      const login = await evaluate(`(async () => {
        const csrf = await (await fetch('/api/auth/csrf')).json();
        const response = await fetch('/api/auth/login', {method:'POST', headers:{'Content-Type':'application/json', [csrf.headerName]:csrf.token}, body:JSON.stringify({email:${JSON.stringify(emails[role])}, password:'Demo123!', rememberMe:false})});
        return {status:response.status, role:(await response.json()).role};
      })()`)
      if (login.status !== 200 || login.role !== role) throw new Error(`Login failed for ${role}: ${JSON.stringify(login)}`)
      const status = await evaluate(`fetch('/api/users').then(r => r.status)`)
      if (status !== (role === 'ADMIN' ? 200 : 403)) throw new Error(`${role} /api/users returned ${status}`)
    }
    const seenRoutes = new Set(routes)
    for (const width of widths) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 850, deviceScaleFactor: 1, mobile: false })
      for (const route of routes) {
        exceptions = []
        await visit(route)
        const result = await evaluate(`(() => {
          const root = document.documentElement;
          const visible = el => { const r=el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden' };
          const controls = [...document.querySelectorAll('button, a[href], input, select, textarea')].filter(visible);
          return { path: location.pathname, title: document.title, heading: document.querySelector('h1')?.textContent?.trim().slice(0,80) || '',
            overflow: Math.max(0, root.scrollWidth - innerWidth), controls: controls.length,
            unnamed: controls.filter(el => !((el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent || '').trim()) && !['INPUT','SELECT','TEXTAREA'].includes(el.tagName)).length,
            alerts: [...document.querySelectorAll('[role=alert]')].filter(visible).map(el=>el.textContent.trim().slice(0,100)),
            links: [...document.querySelectorAll('a[href]')].map(el => { try { const u = new URL(el.href); return u.origin === location.origin ? u.pathname + u.search : '' } catch { return '' } })
              .filter(p => /^\\/(academic\\/lessons|curriculum\\/lessons|assessments|exercises\\/steps)\\/[1-9]\\d*(\\?|$)/.test(p)).slice(0, 12) };
        })()`)
        for (const link of result.links) {
          if (!seenRoutes.has(link) && seenRoutes.size < 30) { seenRoutes.add(link); routes.push(link) }
        }
        delete result.links
        if (width === widths[0]) {
          result.toggleChecks = await evaluate(`(async () => {
            const checks = [];
            const controls = [...document.querySelectorAll('button[aria-expanded="false"], details > summary, [role=tab][aria-selected="false"]')].filter(el => !el.disabled && el.getBoundingClientRect().width && el.getBoundingClientRect().height).slice(0, 10);
            for (const el of controls) {
              const label = el.getAttribute('aria-label') || el.textContent.trim().slice(0, 60) || el.tagName;
              const details = el.closest('details');
              const wasOpen = details?.open;
              const tab = el.getAttribute('role') === 'tab';
              el.click(); await new Promise(resolve => setTimeout(resolve, 50));
              const opened = details ? details.open !== wasOpen : el.getAttribute(tab ? 'aria-selected' : 'aria-expanded') === 'true';
              checks.push({ label, opened });
              if (!tab && opened) { el.click(); await new Promise(resolve => setTimeout(resolve, 50)); }
            }
            return checks;
          })()`)
        }
        if (process.env.UI_SCREENSHOTS && ['/', '/login', '/student-dashboard', '/curriculum', '/assessments/new', '/academic', '/admin/accounts'].includes(route)
          && [widths[0], widths.at(-1)].includes(width)) {
          const directory = path.resolve(process.env.UI_SCREENSHOTS)
          await mkdir(directory, { recursive: true })
          const shot = await send('Page.captureScreenshot', { format: 'png' })
          await writeFile(path.join(directory, `${role}-${width}-${route.replaceAll('/', '_') || 'home'}.png`), Buffer.from(shot.data, 'base64'))
        }
        if (role === 'STUDENT' && width === widths[0] && route === '/curriculum') {
          result.fixtureChecks = await evaluate(`import('/tests/fixtures/lessonActivitiesBrowser.jsx').then(module => module.runActivityChecks())`)
          await send('Network.setBlockedURLs', { urls: ['*/api/subjects/student/classrooms*'] })
          await visit('/curriculum')
          const failed = await evaluate(`document.body.textContent.includes('Chưa mở được chương trình học')`)
          await send('Network.setBlockedURLs', { urls: [] })
          const recovered = await evaluate(`(async () => {
            const button = [...document.querySelectorAll('button')].find(b => b.textContent.includes('Thử'));
            if (!button) return false;
            button.click();
            for (let i=0; i<40; i++) { await new Promise(r=>setTimeout(r,100)); if (document.querySelector('h1')?.textContent.includes('Học lại chương trình')) return true; }
            return false;
          })()`)
          result.retryCheck = { failed, recovered }
        }
        if (role === 'TEACHER' && width === widths[0] && route === '/assessments/new') {
          result.builderCheck = await evaluate(`(async () => {
            const click = text => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === text)?.click();
            click('Xem lại đề'); await new Promise(r=>setTimeout(r,50));
            const validation = !!document.querySelector('[role=alert], .assessment-builder-alert');
            for (let i=0; i<50 && document.querySelector('.builder-bank [role=status]'); i++) await new Promise(r=>setTimeout(r,100));
            const bank = document.querySelector('.builder-bank-item button:not([disabled])');
            if (!bank) return { validation, bankAvailable: false };
            bank.click(); await new Promise(r=>setTimeout(r,50));
            const selected = document.body.textContent.includes('Đã thêm');
            click('+ Thêm câu'); await new Promise(r=>setTimeout(r,50));
            return { validation, bankAvailable: true, selected, added: document.body.textContent.includes('Câu 2 / 2') };
          })()`)
        }
        if (width === widths[0] && route.startsWith('/curriculum/lessons/')) {
          result.activityChecks = await evaluate(`(async () => {
            const checks = [];
            for (const form of document.querySelectorAll('form[data-activity-type]')) {
              const radio = form.querySelector('input[type=radio]');
              if (radio) radio.click();
              const input = form.querySelector('input:not([type=radio]):not([type=range])');
              if (input) { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '1'); input.dispatchEvent(new Event('input', {bubbles:true})); }
              for (const select of form.querySelectorAll('select')) { select.value = select.options[1]?.value || ''; select.dispatchEvent(new Event('change', {bubbles:true})); }
              form.querySelector('button[type=button]:not([disabled])')?.click();
              await new Promise(resolve => setTimeout(resolve, 50));
              const button = form.querySelector('button[type=submit]');
              const enabled = !!button && !button.disabled;
              if (enabled) button.click();
              await new Promise(resolve => setTimeout(resolve, 50));
              checks.push({ type: form.dataset.activityType, enabledAfterInput: enabled, feedback: form.querySelector('[role=status]')?.textContent.trim() || '' });
            }
            return checks;
          })()`)
        }
        report.push({ role, width, route, ...result, exceptions: [...exceptions] })
      }
    }
  }
  const issues = report.filter(r => r.overflow || r.unnamed || r.exceptions.length || r.alerts.length || !r.heading || r.toggleChecks?.some(c => !c.opened) ||
    r.retryCheck && (!r.retryCheck.failed || !r.retryCheck.recovered) ||
    r.builderCheck && (!r.builderCheck.validation || r.builderCheck.bankAvailable && (!r.builderCheck.selected || !r.builderCheck.added)) ||
    r.fixtureChecks && (r.fixtureChecks.length !== 5 || r.fixtureChecks.some(c => !c.enabled || !c.wrong || !c.correct)))
  console.log(JSON.stringify({ visited: report.length, issues, report }, null, 2))
  if (issues.length) process.exitCode = 1
} finally {
  socket?.close()
  browser.kill()
  await sleep(500)
  if (path.dirname(profile) === os.tmpdir() && path.basename(profile).startsWith('edulearn-ui-audit-')) {
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {})
  }
}
