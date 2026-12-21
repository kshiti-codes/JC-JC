// Renders the invitation as a 1080x1920 video, frame by frame on a virtual clock (smooth, no dropped frames).
const { chromium } = require('playwright')
// Usage: npm run build && npx vite preview --port 4173, then: node tools/record_video.cjs <frames-dir>
// and encode: ffmpeg -framerate 60 -i <frames-dir>/%05d.jpg -c:v libx264 -crf 17 -pix_fmt yuv420p -movflags +faststart video/out.mp4
const FPS = 60, DT = 1000 / FPS, OUT = (process.argv[2] || 'frames') + '/'
const clock = () => {
  let now = 0, id = 0; const raf = new Map(), tim = new Map(), seen = new WeakMap()
  performance.now = () => now
  window.requestAnimationFrame = (f) => (raf.set(++id, f), id)
  window.cancelAnimationFrame = (i) => raf.delete(i)
  window.setTimeout = (f, ms = 0, ...a) => (tim.set(++id, { at: now + ms, f, a }), id)
  window.clearTimeout = (i) => tim.delete(i)
  window.__tick = (ms) => {
    const end = now + ms
    for (;;) { // timers due inside this frame, in order
      let next = null; for (const [k, t] of tim) if (t.at <= end && (!next || t.at < next[1].at)) next = [k, t]
      if (!next) break; tim.delete(next[0]); now = Math.max(now, next[1].at); next[1].f(...next[1].a)
    }
    now = end
    const fs = [...raf.values()]; raf.clear(); fs.forEach((f) => f(now))
    for (const a of document.getAnimations()) {
      if (!seen.has(a)) { seen.set(a, now); a.pause() }
      a.currentTime = now - seen.get(a)
    }
  }
}
;(async () => {
  const b = await chromium.launch()
  const p = await b.newPage({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3 })
  await p.addInitScript(clock)
  await p.goto('http://localhost:4173/?test'); await p.waitForTimeout(2500)
  await p.addStyleTag({ content: '.uw .hint,.op-hint{display:none!important}' })
  let n = 0
  const frame = async () => { await p.evaluate((d) => window.__tick(d), DT); await p.screenshot({ path: OUT + String(n++).padStart(5, '0') + '.jpg', type: 'jpeg', quality: 95 }) }
  const hold = async (s) => { for (let i = 0; i < s * FPS; i++) await frame() }
  const ease = (t) => t * t * (3 - 2 * t)
  // the opener: a slow pan to the gateway, then on through the door
  const wheel = (d) => p.evaluate((d) => document.querySelector('.op')?.dispatchEvent(new WheelEvent('wheel', { deltaY: d, cancelable: true, bubbles: true })), d)
  const len = await p.evaluate(() => { const o = document.querySelector('.op'); return o.clientWidth })
  await hold(1.5)
  const travel = async (px, s) => { const k = s * FPS; let done = 0; for (let i = 1; i <= k; i++) { const to = px * ease(i / k); await wheel(to - done); done = to; await frame() } }
  const st = await p.evaluate(() => window.__opener.stops())
  await travel(st.pan, 5); await hold(0.8)
  await travel(st.door + 40, 5.5)
  for (let i = 0; i < 90 && await p.$('.op'); i++) await frame()
  await hold(5)                                 // the invitation page
  const stops = await p.evaluate(() => document.querySelectorAll('.deck [data-stop]').length)
  for (let s = 1; s < stops; s++) {
    await p.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true })))
    await hold(s === stops - 1 ? 5 : 3.2)
  }
  console.log('frames', n, 'stops', stops); await b.close()
})()
