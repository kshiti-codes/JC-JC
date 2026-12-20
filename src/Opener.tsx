import { useEffect, useRef } from "react"
import { content } from "./content"

/**
 * Opener: one 21:9 painting (never split) seen through a virtual camera, as one continuous shot.
 * Everything is a function of ONE progress value p in [0, pan + door]: the pan across the three stops,
 * the zoom into the painted door, its two leaves swinging open, the glow behind them, the room
 * appearing through the doorway, and the cover fading out. Scrolling back reverses every step.
 * Input only moves a target; the shown value eases towards it every frame (same follower as the
 * Celebrations glide), so wheel, touch and buttons all move with the same smoothness.
 */

const SRC = `${import.meta.env.BASE_URL}art/opener.png`
const ART = `${import.meta.env.BASE_URL}art/`
const IW = 1493,
    IH = 640,
    AR = IW / IH
// The painted door, traced by hand on the painting (tools/prepare_art.py uses the same points).
const PX = { x0: 1146, x1: 1256, y0: 287, y1: 479, seam: 1200 }
const POLY: [number, number][] = [[1146, 479], [1146, 345], [1148, 330], [1150, 319], [1158, 308], [1172, 299], [1186, 292],
    [1200, 287], [1214, 292], [1228, 299], [1242, 308], [1250, 319], [1253, 330], [1256, 345], [1256, 479]]
const pctX = (x: number) => (x / IW) * 100
const pctY = (y: number) => (y / IH) * 100
const DOOR = { x0: pctX(PX.x0), x1: pctX(PX.x1), y0: pctY(PX.y0), y1: pctY(PX.y1) }
const DOOR_C = { x: (DOOR.x0 + DOOR.x1) / 2, y: (DOOR.y0 + DOOR.y1) / 2 }
// The lantern and garland strings that hang in front of the door: they stay while the leaves swing.
const FRONT = { x: 1181, y: 279, w: 72, h: 67 }
// The painting with the doorway cut out (one outline, a zero-width bridge from the bottom edge, even-odd fill).
const HOLE = `polygon(evenodd,0% 0%,100% 0%,100% 100%,${pctX(PX.x0)}% 100%,${POLY.map(([x, y]) => `${pctX(x)}% ${pctY(y)}%`).join(",")},${pctX(PX.x0)}% ${pctY(PX.y1)}%,${pctX(PX.x0)}% 100%,0% 100%)`

// Door phase, as parts of q in [0, 1]
const ZOOM = [0, 0.6] // the camera centres on the door
const SWING = [0.25, 0.65] // the leaves open
const ROOM = [0.55, 0.9] // the glow clears and the room shows through the doorway
const PUSH = [0.6, 1] // the camera walks through the doorway
const FADE = [0.8, 1] // only then does the cover fade out
const DOOR_ON_SCREEN = 0.42 // door height / screen height at the end of the zoom

// Follower time constants, ms (same as the Celebrations glide)
const TAU = { drag: 130, finger: 60, jump: 320 }

type Cam = { cx: number; cy: number; z: number }
// Stops in % of the image. Portrait: a real camera move. Landscape: the image is barely wider than the screen.
const STOPS = (portrait: boolean): Cam[] =>
    portrait
        ? [
              { cx: 30, cy: 48, z: 0.62 }, // A: palace and river
              { cx: 64, cy: 62, z: 0.9 }, // B: the couple, statue behind
              { cx: DOOR_C.x, cy: DOOR_C.y, z: 1 }, // C: the gateway
          ]
        : [
              { cx: 30, cy: 50, z: 1 },
              { cx: 66, cy: 66, z: 1.12 },
              { cx: DOOR_C.x, cy: DOOR_C.y, z: 1 },
          ]

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const ease = (v: number) => (v < 0.5 ? 4 * v * v * v : 1 - (-2 * v + 2) ** 3 / 2)
const lerp = (a: number, b: number, v: number) => a + (b - a) * v
const part = (q: number, [a, b]: number[]) => clamp((q - a) / (b - a))
const lerpCam = (a: Cam, b: Cam, v: number): Cam => ({
    cx: lerp(a.cx, b.cx, v),
    cy: lerp(a.cy, b.cy, v),
    z: Math.exp(lerp(Math.log(a.z), Math.log(b.z), v)),
})

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Great+Vibes&display=swap');
.op{position:absolute;inset:0;z-index:30;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none}
.op img{display:block;-webkit-user-drag:none}
.op-fill{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;filter:blur(28px) saturate(1.1);transform:scale(1.25)}
.op-cam{position:absolute;left:0;top:0;transform-origin:0 0;will-change:transform}
.op-cam>.base{position:absolute;inset:0;width:100%;height:100%}
.op-leaves{position:absolute;perspective:900px;perspective-origin:50% 55%;pointer-events:none}
.op-leaves img{position:absolute;top:0;height:100%}
.op-leaves .glow{left:0;width:100%;opacity:0}
.op-front{position:absolute;pointer-events:none}
.op-door{position:absolute;border:0;padding:0;background:none;cursor:pointer;border-radius:46% 46% 4px 4px/30% 30% 4px 4px}
.op-door i{position:absolute;left:50%;top:55%;width:70%;aspect-ratio:1;translate:-50% -50%;border-radius:50%;border:2px solid var(--gold);box-shadow:0 0 18px color-mix(in srgb,var(--gold) 70%,transparent);animation:op-ring 1.8s ease-out infinite}
@keyframes op-ring{0%{transform:scale(.55);opacity:.95}100%{transform:scale(1.35);opacity:0}}
.op-caps{position:absolute;left:0;right:0;top:calc(env(safe-area-inset-top) + 14px);display:grid;justify-items:center;pointer-events:none}
.op-cap{grid-area:1/1;text-align:center;padding:6px 26px 12px;position:relative;isolation:isolate;opacity:0}
.op-cap::before{content:"";position:absolute;z-index:-1;inset:0;border-radius:40px;background:var(--ivory);opacity:.72;filter:blur(14px)}
.op-script{font-family:"Great Vibes",cursive;color:var(--teal);font-size:clamp(46px,12vw,76px);line-height:1.05}
.op-names{font-family:"Cormorant Garamond",Georgia,serif;font-weight:600;color:var(--ink);font-size:clamp(20px,5.4vw,30px)}
.op-line{font-family:"Cormorant Garamond",Georgia,serif;font-style:italic;font-weight:600;color:var(--teal);font-size:clamp(26px,7vw,40px)}
.op-hint{position:absolute;left:50%;bottom:calc(env(safe-area-inset-bottom) + 56px);translate:-50% 0;padding:8px 16px;border-radius:99px;background:color-mix(in srgb,var(--ivory) 88%,transparent);color:var(--ink);font-size:15px;transition:opacity .6s ease;pointer-events:none}
.op-dots{position:absolute;left:50%;bottom:calc(env(safe-area-inset-bottom) + 18px);translate:-50% 0;display:flex;gap:4px}
.op-dots button{width:28px;height:28px;border:0;background:none;padding:0;display:grid;place-items:center;cursor:pointer}
.op-dots button::after{content:"";width:8px;height:8px;border-radius:50%;background:color-mix(in srgb,var(--gold) 40%,transparent);transition:transform .3s,background .3s}
.op-dots button[aria-current="true"]::after{background:var(--gold);transform:scale(1.35)}
@media (prefers-reduced-motion:reduce){.op-door i{animation:none;opacity:.8}}
`

export default function Opener({ onDone }: { onDone: () => void }) {
    const root = useRef<HTMLDivElement>(null)
    const fill = useRef<HTMLImageElement>(null)
    const cam = useRef<HTMLDivElement>(null)
    const base = useRef<HTMLImageElement>(null)
    const leafL = useRef<HTMLImageElement>(null)
    const leafR = useRef<HTMLImageElement>(null)
    const glow = useRef<HTMLImageElement>(null)
    const door = useRef<HTMLButtonElement>(null)
    const caps = useRef<(HTMLDivElement | null)[]>([])
    const dots = useRef<(HTMLButtonElement | null)[]>([])
    const hint = useRef<HTMLDivElement>(null)
    const api = useRef<{ toStop: (k: number) => void; toEnd: () => void }>()

    useEffect(() => {
        const el = root.current!
        const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches
        let vw = el.clientWidth,
            vh = el.clientHeight
        const pan = () => 2.6 * vh
        const doorLen = () => 0.9 * vh
        const total = () => pan() + doorLen()

        // The follower: input moves `target`; `cur` (what is shown) eases towards it.
        let target = 0,
            cur = 0,
            tau = TAU.drag
        let finger = false
        let lastInput = performance.now()
        let snapTimer = 0
        let drift = 0
        let done = false
        let fading = false
        const born = performance.now()

        const setTarget = (v: number, t: number) => {
            target = clamp(v, 0, total())
            tau = t
            if (calm) cur = target
        }

        // Test hook (?test): freeze at a progress, read and record the shown value.
        const test = { frozen: false, rec: null as number[] | null }
        if (location.search.includes("test"))
            (window as any).__opener = {
                at: (p: number) => {
                    test.frozen = true
                    target = cur = clamp(p, 0, total())
                },
                stops: () => ({ pan: pan(), door: doorLen(), total: total() }),
                get: () => ({ cur, target }),
                rec: (on: boolean) => {
                    const r = test.rec
                    test.rec = on ? [] : null
                    return r
                },
            }

        // ---------- the shot, as a function of p ----------
        const endCam = (): Cam => {
            // the door centred, zoomed in enough that the painting still covers the screen
            const sw = vh * AR,
                side = Math.min(DOOR_C.x, 100 - DOOR_C.x) / 100,
                up = Math.min(DOOR_C.y, 100 - DOOR_C.y) / 100
            const z = Math.max(DOOR_ON_SCREEN / ((DOOR.y1 - DOOR.y0) / 100), vw / (2 * side * sw), 1 / (2 * up))
            return { cx: DOOR_C.x, cy: DOOR_C.y, z }
        }
        const render = (p: number, now: number) => {
            const S = STOPS(vw < vh)
            const t = clamp(p / pan()),
                q = clamp((p - pan()) / doorLen())
            let c: Cam
            if (q <= 0) {
                const seg = Math.min(1, Math.floor(t * 2)),
                    u = t * 2 - seg
                const v = clamp((u - 0.06) / 0.88) // a short hold at each stop
                c = lerpCam(S[seg], S[seg + 1], ease(v))
            } else {
                const v = ease(part(q, ZOOM))
                // the end framing already has the door centred inside the edges, so the clamp stays on
                c = lerpCam(S[2], endCam(), v)
            }
            // slow breathing zoom while resting on a stop
            const atStop = q === 0 && [0, 0.5, 1].some((s) => Math.abs(t - s) < 0.015)
            const still = Math.abs(target - cur) < 0.5 && !finger && now - lastInput > 600
            drift += ((!calm && atStop && still ? 1 : 0) - drift) * 0.03
            c.z *= 1 + 0.015 * Math.sin((now / 9000) * Math.PI * 2) * drift

            // camera placement: translate(tx,ty) scale(z), clamped so no edge shows, then the walk-through push
            const sw = vh * AR,
                sh = vh,
                z = c.z
            const rx = vw / 2 - (c.cx / 100) * sw * z,
                ry = vh / 2 - (c.cy / 100) * sh * z
            const kx = sw * z >= vw ? clamp(rx, vw - sw * z, 0) : (vw - sw * z) / 2
            const ky = sh * z >= vh ? clamp(ry, vh - sh * z, 0) : ((vh - sh * z) / 2) * 0.75
            let x = kx,
                y = ky,
                k = z
            const push = Math.exp(Math.log(3.2 / DOOR_ON_SCREEN) * ease(part(q, PUSH)))
            if (push > 1) {
                const px = x + (DOOR_C.x / 100) * sw * z,
                    py = y + (DOOR_C.y / 100) * sh * z
                x = px + (x - px) * push
                y = py + (y - py) * push
                k = z * push
            }
            const box = cam.current!
            box.style.width = `${sw}px`
            box.style.height = `${sh}px`
            box.style.transform = `translate(${x}px,${y}px) scale(${k})`

            // the door: leaves swing, the glow covers the doorway, then clears to show the room behind
            const swing = ease(part(q, SWING))
            leafL.current!.style.transform = `rotateY(${84 * swing}deg)`
            leafR.current!.style.transform = `rotateY(${-84 * swing}deg)`
            leafL.current!.style.filter = leafR.current!.style.filter = swing ? `brightness(${1 - 0.3 * swing})` : ""
            const open = q >= SWING[0] // the leaves still cover the whole doorway at this moment
            base.current!.style.clipPath = open ? HOLE : ""
            glow.current!.style.opacity = String(open ? 1 - ease(part(q, ROOM)) : 0)
            fill.current!.style.opacity = String(1 - part(q, [0.4, 0.55])) // the painting covers the screen by then
            if (!fading) el.style.opacity = String(1 - part(q, FADE))

            // HUD
            const op = [0, 0.5, 1].map((s, i) => clamp(1 - Math.abs(t - s) * 4) * (i === 2 ? 1 - part(q, [0, 0.25]) : 1))
            op.forEach((o, i) => caps.current[i] && (caps.current[i]!.style.opacity = String(o)))
            const ring = clamp(1 - Math.abs(t - 1) * 4) * (1 - part(q, [0, 0.15]))
            door.current!.style.opacity = String(ring)
            door.current!.style.pointerEvents = t > 0.8 && q < 0.15 ? "auto" : "none"
            const near = Math.round(t * 2)
            dots.current.forEach((d, i) => d?.setAttribute("aria-current", String(i === near && q === 0)))
            hint.current!.style.opacity = t < 0.08 && now - born < 5000 ? "1" : "0"
        }

        // ---------- frame loop: the damped follower ----------
        let raf = 0,
            last = performance.now()
        const frame = (now: number) => {
            raf = requestAnimationFrame(frame)
            const dt = Math.min(64, now - last)
            last = now
            if (!test.frozen) {
                cur += (target - cur) * (1 - Math.exp(-dt / tau))
                if (Math.abs(target - cur) < 0.3) cur = target
            }
            test.rec?.push(cur)
            render(cur, now)
            if (!done && !test.frozen && cur >= total() - 0.5) {
                done = true
                onDone() // straight on into the invitation room
            }
        }
        raf = requestAnimationFrame(frame)

        // Reduced motion: no camera moves inside the door phase, a plain cross-fade to the room.
        const crossfade = () => {
            if (fading) return
            fading = true
            el.style.transition = "opacity .6s ease"
            el.style.opacity = "0"
            setTimeout(() => {
                done = true
                onDone()
            }, 600)
        }

        const toStop = (k: number) => setTarget(k * 0.5 * pan(), TAU.jump)
        const toEnd = () => (calm ? crossfade() : setTarget(total(), TAU.jump))
        api.current = { toStop, toEnd }

        // After 120 ms without input: settle on a stop, and inside the door phase only ever go forward.
        const settle = () => {
            if (finger || test.frozen) return
            const P = pan(),
                q = (target - P) / doorLen()
            if (q > 0) return q > 0.2 ? toEnd() : setTarget(P, TAU.jump)
            const t = clamp(target / P),
                k = Math.round(t * 2)
            if (Math.abs(t - k / 2) < 0.12) setTarget((k / 2) * P, TAU.jump)
        }
        const idle = () => {
            lastInput = performance.now()
            clearTimeout(snapTimer)
            snapTimer = window.setTimeout(settle, 120)
        }
        const nudge = (d: number, t: number) => {
            if (test.frozen || fading) return
            if (calm && target + d > pan()) return crossfade()
            setTarget(target + d, t)
            idle()
        }

        const onWheel = (e: WheelEvent) => {
            e.preventDefault()
            const d = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX
            nudge(d * (e.deltaMode === 1 ? 32 : 1), TAU.drag)
        }
        // Touch: the target follows the finger 1:1; on release a short throw, then the snap.
        let lx = 0,
            ly = 0,
            lt = 0,
            vel = 0
        const onStart = (e: TouchEvent) => {
            finger = true
            lx = e.touches[0].clientX
            ly = e.touches[0].clientY
            lt = performance.now()
            vel = 0
            clearTimeout(snapTimer)
        }
        const onMove = (e: TouchEvent) => {
            const x = e.touches[0].clientX,
                y = e.touches[0].clientY,
                now = performance.now()
            const dx = x - lx,
                dy = y - ly
            lx = x
            ly = y
            // swipe up or left to move on; vertical swipes count 1.4x
            let d: number
            if (Math.abs(dy) > Math.abs(dx)) {
                e.preventDefault()
                d = -dy * 1.4
            } else d = -dx
            const dt = Math.max(1, now - lt)
            lt = now
            vel = vel * 0.6 + (d / dt) * 0.4 // px per ms, smoothed
            nudge(d, TAU.finger)
        }
        const onEnd = () => {
            if (!finger) return
            finger = false
            if (performance.now() - lt > 80) vel = 0 // the finger had stopped before lifting
            const throwBy = clamp(vel * 180, -0.6 * vh, 0.6 * vh)
            nudge(throwBy, TAU.drag)
        }
        const onKey = (e: KeyboardEvent) => {
            const P = pan(),
                k = Math.round(clamp(target / P) * 2)
            if (["ArrowRight", "ArrowDown", "PageDown", " "].includes(e.key)) {
                e.preventDefault()
                if (target >= P - 1) toEnd()
                else toStop(Math.min(2, k + (target >= (k / 2) * P - 2 ? 1 : 0)))
            } else if (["ArrowLeft", "ArrowUp", "PageUp"].includes(e.key)) {
                e.preventDefault()
                toStop(Math.max(0, k - (target <= (k / 2) * P + 2 ? 1 : 0)))
            }
        }
        // Keep the same place in the story when the screen turns or resizes.
        const ro = new ResizeObserver(() => {
            const before = total()
            vw = el.clientWidth
            vh = el.clientHeight
            const r = total() / before
            cur *= r
            target *= r
        })
        ro.observe(el)
        el.addEventListener("wheel", onWheel, { passive: false })
        el.addEventListener("touchstart", onStart, { passive: true })
        el.addEventListener("touchmove", onMove, { passive: false })
        el.addEventListener("touchend", onEnd)
        el.addEventListener("touchcancel", onEnd)
        window.addEventListener("keydown", onKey)
        return () => {
            cancelAnimationFrame(raf)
            clearTimeout(snapTimer)
            ro.disconnect()
            el.removeEventListener("wheel", onWheel)
            el.removeEventListener("touchstart", onStart)
            el.removeEventListener("touchmove", onMove)
            el.removeEventListener("touchend", onEnd)
            el.removeEventListener("touchcancel", onEnd)
            window.removeEventListener("keydown", onKey)
        }
    }, [onDone])

    const t = content.opener
    const box = (x0: number, y0: number, x1: number, y1: number) => ({
        left: `${pctX(x0)}%`,
        top: `${pctY(y0)}%`,
        width: `${pctX(x1 - x0)}%`,
        height: `${pctY(y1 - y0)}%`,
    })
    return (
        <div className="op" ref={root} role="group" aria-label={`${content.couple.names}: ${t.invited}`}>
            <style>{CSS}</style>
            <img className="op-fill" ref={fill} src={SRC} alt="" />
            <div className="op-cam" ref={cam}>
                <img className="base" ref={base} src={SRC} alt="" draggable={false} />
                {/* the painted door's own leaves, locked to it, with the glow behind them */}
                <div className="op-leaves" style={box(PX.x0, PX.y0, PX.x1, PX.y1)}>
                    <img className="glow" ref={glow} src={`${ART}door-glow.png`} alt="" />
                    <img
                        ref={leafL}
                        src={`${ART}door-l.png`}
                        alt=""
                        style={{ left: 0, width: `${((PX.seam - PX.x0) / (PX.x1 - PX.x0)) * 100}%`, transformOrigin: "0 50%" }}
                    />
                    <img
                        ref={leafR}
                        src={`${ART}door-r.png`}
                        alt=""
                        style={{ right: 0, width: `${((PX.x1 - PX.seam) / (PX.x1 - PX.x0)) * 100}%`, transformOrigin: "100% 50%" }}
                    />
                </div>
                <img className="op-front" src={`${ART}door-front.png`} alt="" style={box(FRONT.x, FRONT.y, FRONT.x + FRONT.w, FRONT.y + FRONT.h)} />
                <button
                    ref={door}
                    type="button"
                    className="op-door"
                    aria-label={t.gateway}
                    style={box(PX.x0, PX.y0, PX.x1, PX.y1)}
                    onClick={() => api.current?.toEnd()}
                >
                    <i />
                </button>
            </div>
            <div className="op-caps" aria-live="polite">
                <div className="op-cap" ref={(e) => (caps.current[0] = e)}>
                    <div className="op-script">{t.invited}</div>
                    <div className="op-names">{content.couple.names}</div>
                </div>
                <div className="op-cap" ref={(e) => (caps.current[1] = e)}>
                    <div className="op-line">{t.walk}</div>
                </div>
                <div className="op-cap" ref={(e) => (caps.current[2] = e)}>
                    <div className="op-line">{t.gateway}</div>
                </div>
            </div>
            <div className="op-hint" ref={hint}>
                {t.hint}
            </div>
            <div className="op-dots">
                {[0, 1, 2].map((k) => (
                    <button
                        key={k}
                        type="button"
                        aria-label={`Stop ${k + 1}`}
                        ref={(e) => (dots.current[k] = e)}
                        onClick={() => api.current?.toStop(k)}
                    />
                ))}
            </div>
        </div>
    )
}
