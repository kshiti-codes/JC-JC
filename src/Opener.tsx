import { useEffect, useRef } from "react"
import { content } from "./content"

/**
 * Opener: one 21:9 painting (never split) seen through a virtual camera.
 * The guest travels through three stops (palace, the couple, the gateway), then the camera
 * zooms into the painted door until it sits exactly where the gate scene's door is,
 * and the opener cross-fades into that scene. Everything is driven by one virtual position.
 */

const SRC = `${import.meta.env.BASE_URL}art/opener.png`
const AR = 1493 / 640
// The painted door, in % of the opener (measured on the painting).
const DOOR = { x0: 76.6, x1: 84.4, y0: 45, y1: 74.7 }
const DOOR_C = { x: (DOOR.x0 + DOOR.x1) / 2, y: (DOOR.y0 + DOOR.y1) / 2 }
// The gate scene's doorway, as fractions of the gate height (.gate / .doorway in WeddingInvitation).
const GATE = { doorH: 0.5491, doorBottom: 0.0421, bottom: 0.09 }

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
.op{position:absolute;inset:0;z-index:30;overflow:hidden;background:var(--ivory);touch-action:none;user-select:none;-webkit-user-select:none}
.op img{display:block;-webkit-user-drag:none}
.op-fill{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;filter:blur(28px) saturate(1.1);transform:scale(1.25)}
.op-cam{position:absolute;left:0;top:0;transform-origin:0 0;will-change:transform}
.op-cam>img{width:100%;height:100%}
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
    const cam = useRef<HTMLDivElement>(null)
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
        const lens = () => ({ pan: 2.6 * vh, door: 1.3 * vh })
        let pos = 0 // virtual scroll position, px
        let tween: { from: number; to: number; t0: number; ms: number; fn: (v: number) => void | number } | null = null
        let touching = false
        let lastInput = performance.now()
        let snapTimer = 0
        let drift = 0
        let done = false
        const born = performance.now()
        const total = () => lens().pan + lens().door

        // Debug hook for the screenshot tests (?test): freeze the camera at a position.
        const frozen = { on: false }
        if (location.search.includes("test"))
            (window as any).__opener = {
                at: (t: number, q = 0) => {
                    frozen.on = true
                    pos = q > 0 ? lens().pan + q * lens().door : t * lens().pan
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
                // end camera: the painted door lands exactly on the gate scene's door
                const gh = (vw / vh >= 0.75 ? 0.76 : 0.72) * vh
                const z = (GATE.doorH * gh) / (((DOOR.y1 - DOOR.y0) / 100) * vh)
                const Y = vh * (1 - GATE.bottom) - gh * (GATE.doorBottom + GATE.doorH / 2)
                const end = { cx: DOOR_C.x, cy: ((vh / 2 - Y) / (vh * z)) * 100 + DOOR_C.y, z }
                const v = ease(q)
                c = lerpCam(S[2], end, v)
                w = 1 - v // let go of the edge clamp while zooming in, so the door can centre exactly
            }
            return { c, w, t, q }
        }

        const place = (c: Cam, w: number) => {
            const sw = vh * AR,
                sh = vh,
                z = c.z
            const rx = vw / 2 - (c.cx / 100) * sw * z,
                ry = vh / 2 - (c.cy / 100) * sh * z
            const kx = sw * z >= vw ? clamp(rx, vw - sw * z, 0) : (vw - sw * z) / 2
            const ky = sh * z >= vh ? clamp(ry, vh - sh * z, 0) : ((vh - sh * z) / 2) * 0.75
            const box = cam.current!
            box.style.width = `${sw}px`
            box.style.height = `${sh}px`
            box.style.transform = `translate(${lerp(rx, kx, w)}px,${lerp(ry, ky, w)}px) scale(${z})`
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
            const { c, w, t, q } = camera()
            // very slow breathing zoom while resting on a stop
            const atStop = q === 0 && [0, 0.5, 1].some((s) => Math.abs(t - s) < 0.015)
            const wantDrift = !calm && atStop && !touching && !tween && now - lastInput > 600 ? 1 : 0
            drift += (wantDrift - drift) * 0.03
            c.z *= 1 + 0.015 * Math.sin((now / 9000) * Math.PI * 2) * drift
            place(c, w)
            // captions: one per stop, cross-fading with distance
            const op = [0, 0.5, 1].map((s, k) => clamp(1 - Math.abs(t - s) * 4) * (k === 2 ? clamp(1 - q * 3.5) : 1))
            op.forEach((o, k) => caps.current[k] && (caps.current[k]!.style.opacity = String(o)))
            if (door.current) {
                door.current.style.opacity = String(op[2])
                door.current.style.pointerEvents = op[2] > 0.5 ? "auto" : "none"
            }
            const near = Math.round(t * 2)
            dots.current.forEach((d, k) => d?.setAttribute("aria-current", String(k === near && q === 0)))
            if (hint.current) hint.current.style.opacity = t < 0.08 && now - born < 5000 ? "1" : "0"
            el.style.opacity = String(1 - clamp((q - 0.72) / 0.28))
            if (q >= 1 && !done && !frozen.on) {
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
        const toEnd = () => go(total(), 1700)
        api.current = { toStop, toEnd }

        // After input stops: settle on a nearby stop, and never leave the door half-zoomed.
        const settle = () => {
            if (touching || frozen.on) return
            const { pan } = lens()
            const t = clamp(pos / pan),
                q = clamp((pos - pan) / lens().door)
            if (q > 0 && q < 1) return q > 0.2 ? toEnd() : go(pan, 450, easeOut)
            const k = Math.round(t * 2)
            if (calm || Math.abs(t - k / 2) < 0.12) go((k / 2) * pan, 450, easeOut)
        }
        const moved = (d: number) => {
            if (frozen.on) return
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
    }, [onDone])

    const t = content.opener
    return (
        <div className="op" ref={root} role="group" aria-label={`${content.couple.names}: ${t.invited}`}>
            <style>{CSS}</style>
            <img className="op-fill" src={SRC} alt="" />
            <div className="op-cam" ref={cam}>
                <img src={SRC} alt="" draggable={false} />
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
