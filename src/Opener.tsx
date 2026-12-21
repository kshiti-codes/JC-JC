import { useEffect, useRef } from "react"
import { content } from "./content"

/**
 * Opener: one 21:9 painting (never split) seen through a virtual camera, as one continuous shot.
 * Everything is a function of ONE progress value p in [0, pan + door]: the pan along the full-height painting
 * (the invitation written in its sky, like the reference cover), until the door is in the middle,
 * the zoom into the painted door, its two leaves swinging open, the riverside room seen through them, the room
 * appearing through the doorway, and the cover fading out. Scrolling back reverses every step.
 * Input only moves a target; the shown value eases towards it every frame (same follower as the
 * Celebrations glide), so wheel, touch and buttons all move with the same smoothness.
 */

const SRC = `${import.meta.env.BASE_URL}art/opener.jpg`
const ART = `${import.meta.env.BASE_URL}art/`
const IW = 1493,
    IH = 640,
    AR = IW / IH
// The painted door, traced by hand on the painting (tools/prepare_art.py uses the same points).
const PX = { x0: 1184, x1: 1299, y0: 265, y1: 471, seam: 1240 }
const POLY: [number, number][] = [[1184, 471], [1184, 341], [1186, 321], [1188, 309], [1192, 301], [1198, 293], [1207, 285], [1219, 277],
    [1233, 269], [1240, 265], [1247, 269], [1261, 277], [1273, 285], [1282, 293], [1288, 301], [1292, 305], [1294, 309], [1296, 321], [1298, 341], [1299, 471]]
const pctX = (x: number) => (x / IW) * 100
const pctY = (y: number) => (y / IH) * 100
const DOOR = { x0: pctX(PX.x0), x1: pctX(PX.x1), y0: pctY(PX.y0), y1: pctY(PX.y1) }
const DOOR_C = { x: (DOOR.x0 + DOOR.x1) / 2, y: (DOOR.y0 + DOOR.y1) / 2 }
// The painting with the doorway cut out (one outline, a zero-width bridge from the bottom edge, even-odd fill).
const HOLE = `polygon(evenodd,0% 0%,100% 0%,100% 100%,${pctX(PX.x0)}% 100%,${POLY.map(([x, y]) => `${pctX(x)}% ${pctY(y)}%`).join(",")},${pctX(PX.x0)}% ${pctY(PX.y1)}%,${pctX(PX.x0)}% 100%,0% 100%)`

// Door phase, as parts of q in [0, 1]
const ZOOM = [0, 0.6] // the camera centres on the door
const SWING = [0.25, 0.65] // the leaves open
const PUSH = [0.6, 1] // the camera walks through the doorway
const FADE = [0.8, 1] // only then does the cover fade out
const DOOR_ON_SCREEN = 0.42 // door height / screen height at the end of the zoom

// Follower time constants, ms (same as the Celebrations glide)
const TAU = { drag: 130, finger: 60, jump: 320 }

type Cam = { cx: number; cy: number; z: number }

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
.op-back{position:absolute;inset:0;background:linear-gradient(180deg,#f3ddd2 0%,#f6e8dc 35%,#f8f0e4 70%,#f7efe3 100%)}
.op-back img{position:absolute;top:0;left:50%;height:100%;width:auto;max-width:none;translate:-50% 0}
.op-cam{position:absolute;left:0;top:0;transform-origin:0 0;will-change:transform}
.op-cam>.base{position:absolute;inset:0;width:100%;height:100%}
.op-leaves{position:absolute;perspective:900px;perspective-origin:50% 55%;pointer-events:none}
.op-leaves img{position:absolute;top:0;height:100%}
.op-dress{position:absolute;pointer-events:none}
.op-flame{position:absolute;pointer-events:none;border-radius:50%;background:radial-gradient(closest-side,rgba(255,226,150,.85),rgba(255,190,90,.35) 55%,rgba(255,170,60,0));mix-blend-mode:screen;animation:op-flicker 2.4s ease-in-out infinite}
@keyframes op-flicker{0%,100%{opacity:.75;transform:scale(1)}30%{opacity:1;transform:scale(1.12)}55%{opacity:.82;transform:scale(.96)}80%{opacity:.95;transform:scale(1.06)}}
.op-door{position:absolute;border:0;padding:0;background:none;cursor:pointer;border-radius:46% 46% 4px 4px/30% 30% 4px 4px}
.op-door i{position:absolute;left:50%;top:55%;width:70%;aspect-ratio:1;translate:-50% -50%;border-radius:50%;border:2px solid var(--gold);box-shadow:0 0 18px color-mix(in srgb,var(--gold) 70%,transparent);animation:op-ring 1.8s ease-out infinite}
@keyframes op-ring{0%{transform:scale(.55);opacity:.95}100%{transform:scale(1.35);opacity:0}}
.op-sky{position:absolute;translate:-50% -50%;text-align:center;white-space:nowrap;pointer-events:none;color:#6b4426;text-shadow:0 0 12px rgba(255,248,232,.9),0 0 3px rgba(255,248,232,.9)}
.op-script{font-family:"Great Vibes",cursive;font-size:max(30px,calc(var(--u)*7.2));line-height:1.05}
.op-names{font-family:"Great Vibes",cursive;font-size:max(20px,calc(var(--u)*4.2));color:#7a4a2a}
.op-hint{position:absolute;left:50%;bottom:calc(env(safe-area-inset-bottom) + 56px);translate:-50% 0;padding:8px 16px;border-radius:99px;background:color-mix(in srgb,var(--ivory) 88%,transparent);color:var(--ink);font-size:15px;transition:opacity .6s ease;pointer-events:none}
@media (prefers-reduced-motion:reduce){.op-door i,.op-flame{animation:none;opacity:.8}}
`

export default function Opener({ onDone }: { onDone: () => void }) {
    const root = useRef<HTMLDivElement>(null)
    const cam = useRef<HTMLDivElement>(null)
    const base = useRef<HTMLImageElement>(null)
    const leafL = useRef<HTMLImageElement>(null)
    const leafR = useRef<HTMLImageElement>(null)
    const door = useRef<HTMLButtonElement>(null)
    const sky = useRef<HTMLDivElement>(null)
    const hint = useRef<HTMLDivElement>(null)
    const api = useRef<{ toEnd: () => void }>()

    useEffect(() => {
        const el = root.current!
        const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches
        let vw = el.clientWidth,
            vh = el.clientHeight
        // The painting fills the screen height (or its width on very wide screens) and pans 1:1,
        // ending with the painted door in the middle of the screen.
        const z0 = () => Math.max(1, vw / (vh * AR))
        const W = () => vh * AR * z0()
        const pan = () => Math.max(0, Math.min(W() - vw, (DOOR_C.x / 100) * W() - vw / 2))
        const doorLen = () => 0.9 * vh
        const total = () => pan() + doorLen()

        // The follower: input moves `target`; `cur` (what is shown) eases towards it.
        let target = 0,
            cur = 0,
            tau = TAU.drag
        let finger = false
        let snapTimer = 0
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
            const z = Math.max(z0(), DOOR_ON_SCREEN / ((DOOR.y1 - DOOR.y0) / 100), vw / (2 * side * sw), 1 / (2 * up))
            return { cx: DOOR_C.x, cy: DOOR_C.y, z }
        }
        const render = (p: number, now: number) => {
            const P = pan(),
                q = P + doorLen() > 0 ? clamp((p - P) / doorLen()) : 0
            const panCam = (x: number): Cam => ({ cx: ((x + vw / 2) / W()) * 100, cy: 50, z: z0() })
            // pan: straight along the painting; door: from the end of the pan into the door
            const c = q <= 0 ? panCam(p) : lerpCam(panCam(P), endCam(), ease(part(q, ZOOM)))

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
            box.style.setProperty("--u", `${vh / 100}px`)
            // the invitation is written in the sky, in the first view of the painting
            sky.current!.style.left = `${Math.min(45, (vw / 2 / W()) * 100)}%`

            // the door: leaves swing, the room behind shows through the doorway
            const swing = ease(part(q, SWING))
            leafL.current!.style.transform = `rotateY(${84 * swing}deg)`
            leafR.current!.style.transform = `rotateY(${-84 * swing}deg)`
            leafL.current!.style.filter = leafR.current!.style.filter = swing ? `brightness(${1 - 0.3 * swing})` : ""
            const open = q >= SWING[0] // the leaves still cover the whole doorway at this moment
            base.current!.style.clipPath = open ? HOLE : ""
            if (!fading) el.style.opacity = String(1 - part(q, FADE))

            // the ring on the door, and the hint at the start
            const ring = 1 - part(q, [0, 0.15])
            door.current!.style.opacity = String(ring)
            door.current!.style.pointerEvents = q < 0.15 ? "auto" : "none"
            hint.current!.style.opacity = p < 40 && now - born < 5000 ? "1" : "0"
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

        const toEnd = () => (calm ? crossfade() : setTarget(total(), TAU.jump))
        api.current = { toEnd }

        // After 120 ms without input, inside the door phase: only ever go forward past 20%, else back to its start.
        const settle = () => {
            if (finger || test.frozen) return
            const P = pan(),
                q = (target - P) / doorLen()
            if (q > 0 && q < 1) q > 0.2 ? toEnd() : setTarget(P, TAU.jump)
        }
        const idle = () => {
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
            const fwd = ["ArrowRight", "ArrowDown", "PageDown", " "].includes(e.key)
            if (!fwd && !["ArrowLeft", "ArrowUp", "PageUp"].includes(e.key)) return
            e.preventDefault()
            if (fwd && target >= pan() - 1) return toEnd()
            const step = (e.key.startsWith("Page") || e.key === " " ? 0.8 : 0.25) * vw
            nudge(fwd ? step : -step, TAU.jump)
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
            {/* behind the painting: the invitation room exactly as it lies under the opener, seen only through the open door */}
            <div className="op-back">
                <img src={`${ART}room.jpg`} alt="" draggable={false} />
            </div>
            <div className="op-cam" ref={cam}>
                <img className="base" ref={base} src={SRC} alt="" draggable={false} />
                <div className="op-sky" ref={sky} style={{ top: "13%" }}>
                    <div className="op-script">{t.invited}</div>
                    <div className="op-names">{content.couple.names}</div>
                </div>
                {/* the painted door's own leaves, locked to it, the room behind them */}
                <div className="op-leaves" style={box(PX.x0, PX.y0, PX.x1, PX.y1)}>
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
                {/* the door's dressing: toran, marigold strands and two lit diyas; it stays while the leaves swing */}
                <img className="op-dress" src={`${ART}door-decor.png`} alt="" style={box(1140, 228, 1320, 400)} />
                <i className="op-flame" style={box(1176, 292, 1191, 307)} />
                <i className="op-flame" style={{ ...box(1279, 292, 1294, 307), animationDelay: "-.7s" }} />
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
            <div className="op-hint" ref={hint}>
                {t.hint}
            </div>
        </div>
    )
}
