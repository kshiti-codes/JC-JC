import { useEffect, useRef } from "react"
import { content } from "./content"

/**
 * Opener: one 21:9 painting (never split) seen through a virtual camera.
 * The guest travels through three stops (palace, the couple, the gateway), the camera centres on
 * the painted door, its two leaves swing open in place, and the camera walks through the doorway
 * into the invitation room (the deck behind, seen through a hole cut in the painting).
 * The pan and the door zoom follow one virtual scroll position; the opening is a timed shot.
 */

const SRC = `${import.meta.env.BASE_URL}art/opener.png`
const AR = 1493 / 640
const ART = `${import.meta.env.BASE_URL}art/`
// The painted door, traced by hand on the 1493 x 640 painting (tools/prepare_art.py, same points).
const PX = { x0: 1146, x1: 1256, y0: 287, y1: 479, seam: 1200 }
const POLY: [number, number][] = [[1146, 479], [1146, 345], [1148, 330], [1150, 319], [1158, 308], [1172, 299], [1186, 292],
    [1200, 287], [1214, 292], [1228, 299], [1242, 308], [1250, 319], [1253, 330], [1256, 345], [1256, 479]]
const pctX = (x: number) => (x / 1493) * 100
const pctY = (y: number) => (y / 640) * 100
const DOOR = { x0: pctX(PX.x0), x1: pctX(PX.x1), y0: pctY(PX.y0), y1: pctY(PX.y1) }
const DOOR_C = { x: (DOOR.x0 + DOOR.x1) / 2, y: (DOOR.y0 + DOOR.y1) / 2 }
// The lantern and garland strings in front of the door (they stay while the leaves swing).
const FRONT = { x: 1181, y: 279, w: 72, h: 67 }
// The doorway outline in % of the door box, for the glow behind the leaves.
const CLIP = `polygon(${POLY.map(([x, y]) => `${((x - PX.x0) / (PX.x1 - PX.x0)) * 100}% ${((y - PX.y0) / (PX.y1 - PX.y0)) * 100}%`).join(",")})`
// End of the door zoom: the door this tall on screen, centred.
const DOOR_ON_SCREEN = 0.42
// The opening shot, ms: the leaves swing, then the camera walks through the doorway.
const SWING = 1600
const WALK = 2500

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
const easeOut = (v: number) => 1 - (1 - v) ** 3
const lerp = (a: number, b: number, v: number) => a + (b - a) * v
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
.op-back{position:absolute;inset:0;overflow:hidden;background:var(--ivory)}
.op-cam>img{width:100%;height:100%}
.op-cam.top{pointer-events:none}
.op-leaves{position:absolute;perspective:900px;perspective-origin:50% 55%}
.op-leaves img{position:absolute;top:0;height:100%;backface-visibility:visible}
.op-glow{position:absolute;inset:0;opacity:0;background:radial-gradient(ellipse 70% 60% at 50% 62%,#FFF4D6,#F6CF86 55%,#E9A955)}
.op-front{position:absolute}
.op-door{position:absolute;pointer-events:auto;border:0;padding:0;background:none;cursor:pointer;border-radius:46% 46% 4px 4px/30% 30% 4px 4px}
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

export default function Opener({ onOpen, onDone }: { onOpen: () => void; onDone: () => void }) {
    const root = useRef<HTMLDivElement>(null)
    const cam = useRef<HTMLDivElement>(null)
    const top = useRef<HTMLDivElement>(null)
    const back = useRef<HTMLDivElement>(null)
    const leafL = useRef<HTMLImageElement>(null)
    const leafR = useRef<HTMLImageElement>(null)
    const glow = useRef<HTMLDivElement>(null)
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
        const lens = () => ({ pan: 2.6 * vh, door: 0.9 * vh })
        let pos = 0 // virtual scroll position, px
        let tween: { from: number; to: number; t0: number; ms: number; fn: (v: number) => void | number } | null = null
        let touching = false
        let lastInput = performance.now()
        let snapTimer = 0
        let drift = 0
        let opened = 0 // when the doors started to open (0: still closed)
        let done = false
        const born = performance.now()
        const total = () => lens().pan + lens().door

        // Debug hook for the screenshot tests (?test): freeze the camera at a position.
        const frozen: { on: boolean; o: number | null } = { on: false, o: null }
        if (location.search.includes("test"))
            (window as any).__opener = {
                at: (t: number, q = 0) => {
                    frozen.on = true
                    pos = q > 0 ? lens().pan + q * lens().door : t * lens().pan
                },
                get: () => ({ pos, total: total(), opened, vw, vh }),
                // ms into the opening shot (doors swing, then the walk through)
                open: (ms: number) => {
                    frozen.on = true
                    pos = total()
                    if (!opened) open()
                    frozen.o = ms
                },
            }

        // The camera for a given position, plus how strongly the "no visible edge" clamp applies.
        const camera = () => {
            const portrait = vw < vh
            const S = STOPS(portrait)
            const { pan } = lens()
            const t = clamp(pos / pan)
            const q = clamp((pos - pan) / lens().door)
            let c: Cam, w = 1
            if (q <= 0) {
                const seg = Math.min(1, Math.floor(t * 2)),
                    u = t * 2 - seg
                // a short hold at each end of a segment so each stop reads clearly
                const v = clamp((u - 0.06) / 0.88)
                c = lerpCam(S[seg], S[seg + 1], calm ? Math.round(v) : ease(v))
            } else {
                // end camera: the door centred on screen
                // (zoomed in enough that the painting still covers the screen with the door centred)
                const sw = vh * AR,
                    side = Math.min(DOOR_C.x, 100 - DOOR_C.x) / 100,
                    up = Math.min(DOOR_C.y, 100 - DOOR_C.y) / 100
                const z = Math.max(DOOR_ON_SCREEN / ((DOOR.y1 - DOOR.y0) / 100), vw / (2 * side * sw), 1 / (2 * up))
                const end = { cx: DOOR_C.x, cy: DOOR_C.y, z }
                const v = ease(q)
                c = lerpCam(S[2], end, v)
                w = 1 - v // let go of the edge clamp while zooming in, so the door can centre exactly
            }
            return { c, w, t, q }
        }

        const place = (c: Cam, w: number, push = 1) => {
            const sw = vh * AR,
                sh = vh,
                z = c.z
            const rx = vw / 2 - (c.cx / 100) * sw * z,
                ry = vh / 2 - (c.cy / 100) * sh * z
            const kx = sw * z >= vw ? clamp(rx, vw - sw * z, 0) : (vw - sw * z) / 2
            const ky = sh * z >= vh ? clamp(ry, vh - sh * z, 0) : ((vh - sh * z) / 2) * 0.75
            let x = lerp(rx, kx, w),
                y = lerp(ry, ky, w),
                k = z
            if (push !== 1) {
                // walk through: scale about the door's centre on screen
                const px = x + (DOOR_C.x / 100) * sw * z,
                    py = y + (DOOR_C.y / 100) * sh * z
                x = px + (x - px) * push
                y = py + (y - py) * push
                k = z * push
            }
            const tf = `translate(${x}px,${y}px) scale(${k})`
            for (const box of [cam.current!, top.current!]) {
                box.style.width = `${sw}px`
                box.style.height = `${sh}px`
                box.style.transform = tf
            }
            // once the doors open, cut the doorway out of the painting so the room behind shows through
            back.current!.style.clipPath = opened
                ? `path(evenodd,"M0 0H${vw}V${vh}H0Z M${POLY.map(([px, py]) => `${x + (px / 1493) * sw * k} ${y + (py / 640) * sh * k}`).join(" L")}Z")`
                : ""
        }

        const open = () => {
            opened = performance.now()
            tween = null
            onOpen()
        }

        let raf = 0
        const frame = (now: number) => {
            raf = requestAnimationFrame(frame)
            if (tween && !frozen.on) {
                const v = clamp((now - tween.t0) / tween.ms)
                pos = lerp(tween.from, tween.to, (tween.fn(v) as number) ?? v)
                if (v >= 1) tween = null
            }
            pos = clamp(pos, 0, total())
            if (pos >= total() - 0.5 && !opened) open()
            const { c, w, t, q } = camera()
            // the opening shot, timed from the moment the doors start to move
            const o = opened ? frozen.o ?? now - opened : 0
            const swing = calm ? 0 : ease(clamp(o / SWING))
            const walk = clamp((o - SWING) / WALK)
            if (leafL.current && leafR.current) {
                leafL.current.style.transform = `rotateY(${84 * swing}deg)`
                leafR.current.style.transform = `rotateY(${-84 * swing}deg)`
                leafL.current.style.filter = leafR.current.style.filter = `brightness(${1 - 0.3 * swing})`
            }
            if (glow.current) glow.current.style.opacity = String(opened && !calm ? Math.min(clamp(o / 400), 1 - clamp((o - 900) / 1700)) : 0)
            // very slow breathing zoom while resting on a stop
            const atStop = q === 0 && [0, 0.5, 1].some((s) => Math.abs(t - s) < 0.015)
            const wantDrift = !calm && atStop && !touching && !tween && now - lastInput > 600 ? 1 : 0
            drift += (wantDrift - drift) * 0.03
            c.z *= 1 + 0.015 * Math.sin((now / 9000) * Math.PI * 2) * drift
            // push: enough to carry the door past the screen edges
            const far = 3.2 / DOOR_ON_SCREEN
            place(c, w, calm ? 1 : Math.exp(Math.log(far) * ease(walk)))
            // captions: one per stop, cross-fading with distance
            const op = [0, 0.5, 1].map((s, k) => clamp(1 - Math.abs(t - s) * 4) * (k === 2 ? 1 - clamp(o / 600) : 1))
            op.forEach((o, k) => caps.current[k] && (caps.current[k]!.style.opacity = String(o)))
            if (door.current) {
                const ring = opened ? 0 : clamp(1 - Math.abs(t - 1) * 4) * clamp(1 - q * 3)
                door.current.style.opacity = String(ring)
                door.current.style.pointerEvents = !opened && t > 0.8 ? "auto" : "none"
            }
            const near = Math.round(t * 2)
            dots.current.forEach((d, k) => d?.setAttribute("aria-current", String(k === near && q === 0)))
            if (hint.current) hint.current.style.opacity = t < 0.08 && now - born < 5000 ? "1" : "0"
            // fade only in the last 30% of the walk (reduced motion: a plain cross-fade)
            el.style.opacity = String(calm ? 1 - clamp(o / 700) : 1 - clamp((walk - 0.7) / 0.3))
            if (opened && o >= (calm ? 700 : SWING + WALK) && !done && !frozen.on) {
                done = true
                onDone()
            }
        }
        raf = requestAnimationFrame(frame)

        const go = (to: number, ms: number, fn = ease) => {
            if (calm) {
                pos = to
                tween = null
                return
            }
            tween = { from: pos, to, t0: performance.now(), ms, fn }
        }
        const toStop = (k: number) => go(k * 0.5 * lens().pan, 900)
        const toEnd = () => go(total(), 1400)
        api.current = { toStop, toEnd }

        // After input stops: settle on a nearby stop, and never leave the door half-zoomed.
        const settle = () => {
            if (touching || frozen.on || opened) return
            const { pan } = lens()
            const t = clamp(pos / pan),
                q = clamp((pos - pan) / lens().door)
            if (q > 0 && q < 1) return q > 0.2 ? toEnd() : go(pan, 450, easeOut)
            const k = Math.round(t * 2)
            if (calm || Math.abs(t - k / 2) < 0.12) go((k / 2) * pan, 450, easeOut)
        }
        const moved = (d: number) => {
            if (frozen.on || opened) return
            tween = null
            pos = clamp(pos + d, 0, total())
            lastInput = performance.now()
            clearTimeout(snapTimer)
            snapTimer = window.setTimeout(settle, 120)
        }
        const onWheel = (e: WheelEvent) => {
            e.preventDefault()
            const d = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX
            moved(d * (e.deltaMode === 1 ? 32 : 1))
        }
        let lx = 0,
            ly = 0
        const onStart = (e: TouchEvent) => {
            touching = true
            tween = null
            lx = e.touches[0].clientX
            ly = e.touches[0].clientY
        }
        const onMove = (e: TouchEvent) => {
            const x = e.touches[0].clientX,
                y = e.touches[0].clientY
            const dx = x - lx,
                dy = y - ly
            lx = x
            ly = y
            // both directions tell the story: swipe left or up to move on
            if (Math.abs(dy) > Math.abs(dx)) {
                e.preventDefault()
                moved(-dy * 1.4)
            } else moved(-dx)
        }
        const onEnd = () => {
            touching = false
            clearTimeout(snapTimer)
            snapTimer = window.setTimeout(settle, 120)
        }
        const onKey = (e: KeyboardEvent) => {
            const { pan } = lens()
            const at = tween ? tween.to : pos // repeated presses keep moving on from where the last one is heading
            const k = Math.round(clamp(at / pan) * 2)
            if (["ArrowRight", "ArrowDown", "PageDown", " "].includes(e.key)) {
                e.preventDefault()
                if (at >= pan - 1) toEnd()
                else toStop(Math.min(2, k + (at >= (k / 2) * pan - 2 ? 1 : 0)))
            } else if (["ArrowLeft", "ArrowUp", "PageUp"].includes(e.key)) {
                e.preventDefault()
                toStop(Math.max(0, k - (at <= (k / 2) * pan + 2 ? 1 : 0)))
            }
        }
        // Keep the same place in the story when the screen turns or resizes.
        const onResize = () => {
            const before = total()
            vw = el.clientWidth
            vh = el.clientHeight
            const k = total() / before
            pos *= k
            if (tween) tween = { ...tween, from: tween.from * k, to: tween.to * k }
        }
        const ro = new ResizeObserver(onResize)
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
    }, [onOpen, onDone])

    const t = content.opener
    return (
        <div className="op" ref={root} role="group" aria-label={`${content.couple.names}: ${t.invited}`}>
            <style>{CSS}</style>
            <div className="op-back" ref={back}>
                <img className="op-fill" src={SRC} alt="" />
                <div className="op-cam" ref={cam}>
                    <img src={SRC} alt="" draggable={false} />
                </div>
            </div>
            {/* the same camera, not cut by the doorway: glow, the two leaves, the lantern in front, the ring */}
            <div className="op-cam top" ref={top}>
                <div
                    className="op-leaves"
                    style={{ left: `${DOOR.x0}%`, top: `${DOOR.y0}%`, width: `${DOOR.x1 - DOOR.x0}%`, height: `${DOOR.y1 - DOOR.y0}%` }}
                >
                    <div className="op-glow" ref={glow} style={{ clipPath: CLIP }} />
                    <img ref={leafL} src={`${ART}leaf-left.png`} alt="" style={{ left: 0, width: `${((PX.seam - PX.x0) / (PX.x1 - PX.x0)) * 100}%`, transformOrigin: "0 50%" }} />
                    <img ref={leafR} src={`${ART}leaf-right.png`} alt="" style={{ right: 0, width: `${((PX.x1 - PX.seam) / (PX.x1 - PX.x0)) * 100}%`, transformOrigin: "100% 50%" }} />
                </div>
                <img
                    className="op-front"
                    src={`${ART}door-front.png`}
                    alt=""
                    style={{ left: `${pctX(FRONT.x)}%`, top: `${pctY(FRONT.y)}%`, width: `${pctX(FRONT.w)}%`, height: `${pctY(FRONT.h)}%` }}
                />
                <button
                    ref={door}
                    type="button"
                    className="op-door"
                    aria-label={t.gateway}
                    style={{
                        left: `${DOOR.x0}%`,
                        top: `${DOOR.y0}%`,
                        width: `${DOOR.x1 - DOOR.x0}%`,
                        height: `${DOOR.y1 - DOOR.y0}%`,
                    }}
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
