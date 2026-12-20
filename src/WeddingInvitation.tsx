import {
    version,
    useCallback,
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
    type CSSProperties,
    type ReactNode,
} from "react"
import { content, type Picture } from "./content"
import Opener from "./Opener"

/**
 * Wedding invitation, ported from the Framer code component "WeddingInvitation".
 * The palace doors open, the camera walks in, and the rest is one long panorama:
 * invitation, hall of functions, riverside wedding. No Framer runtime is needed.
 */

const ART_DIR = `${import.meta.env.BASE_URL}art/`
const ART = {
    lake: ART_DIR + "lake.png",
    room: ART_DIR + "room.jpg",
    arcade: ART_DIR + "arcade.jpg",
    facade: ART_DIR + "facade.png",
    doorLeft: ART_DIR + "door-left.png",
    doorRight: ART_DIR + "door-right.png",
    scroll: ART_DIR + "scroll.png",
    toran: ART_DIR + "toran.png",
    mandap: ART_DIR + "mandap.png",
    guests: ART_DIR + "guests.png",
    haldi: ART_DIR + "haldi.png",
    ladies: ART_DIR + "ladies.png",
    baraat: ART_DIR + "baraat.png",
}
type ArtKey = keyof typeof ART

const SCENES = ["Gate", "Invitation", "Celebrations", "Ceremony"]

// The picture under each scroll: width, sideways nudge and height off the floor, all in scroll-steps.
// "paper" pictures are painted on cream paper: the page blends the paper away.
const PICTURES: Record<Exclude<Picture, "none">, { w: number; x?: number; y?: number; paper?: boolean; soft?: boolean }> = {
    haldi: { w: 0.86, paper: true },
    ladies: { w: 0.86, paper: true },
    baraat: { w: 0.9, paper: true },
    guests: { w: 0.8, soft: true },
    mandap: { w: 0.56 },
}

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,500;1,600&family=Marcellus&family=Rasa:ital,wght@0,400;0,500;0,600;1,500&family=Tiro+Devanagari+Hindi&display=swap');
.uw{position:relative;width:100%;overflow:hidden;container-type:size;background:var(--ivory);color:var(--ink);font-family:Marcellus,Rasa,Georgia,serif;font-size:16px;line-height:1.45;-webkit-font-smoothing:antialiased;-webkit-tap-highlight-color:transparent}
.uw *,.uw *::before,.uw *::after{box-sizing:border-box}
.uw h1,.uw h2,.uw h3,.uw p,.uw fieldset{margin:0;padding:0;border:0;font-weight:inherit}
.uw button,.uw input,.uw textarea{font:inherit;color:inherit}
.uw button{cursor:pointer}
.uw :focus-visible{outline:2px solid var(--teal);outline-offset:3px}
.uw{--bar:calc(68px + env(safe-area-inset-bottom));--u:min(100cqw,56cqh);--head:calc(3.2cqh + 34px + clamp(38px,calc(var(--u)*.115),62px));--step:min(80cqw,(100cqh - var(--head) - var(--bar))/2.03);--gh:72cqh;--zoom:5}
.uw .deck{position:absolute;inset:0;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;overscroll-behavior:none;touch-action:pan-x;transform-origin:50% 58%}
.uw .deck::-webkit-scrollbar{display:none}
.uw .strip{position:relative;display:flex;width:max-content;height:100%;overflow:clip;isolation:isolate}
.uw .strip{--tuck:0px}
.uw .shore{margin-left:calc(-1*var(--tuck))}
.uw .scene{position:relative;flex:0 0 auto;width:100cqw;height:100%}
.uw .lake{position:absolute;z-index:0;inset:0;background-repeat:repeat-x;background-size:auto 100%;background-position:calc(50cqw - 143cqh) 0}
.uw .ground{position:absolute;z-index:2;left:0;right:0;bottom:0;height:calc(var(--bar) + var(--step)*.36);background:linear-gradient(180deg,transparent,#F9F4EB 26%)}
/* The palace room, shown whole: the room is as wide as the painting at full height. */
.uw .room{width:max(100cqw,calc(100cqh*1493/640))}
.uw .painting{position:absolute;z-index:3;inset:0;width:100%;height:100%;object-fit:contain;pointer-events:none}
.uw .abs{position:absolute}
.uw img{display:block;-webkit-user-drag:none;user-select:none}

.uw .full{width:100%;height:auto}
.uw .rise{opacity:0;transform:translateY(16px);transition:opacity .75s ease var(--d,0s),transform .75s cubic-bezier(.22,.8,.3,1) var(--d,0s)}
.uw .rise[data-open]{opacity:1;transform:none}
.uw .sway{transform-origin:50% 0}
.uw .sway{animation:uw-sway 3.2s ease-in-out infinite alternate}
@keyframes uw-sway{from{transform:rotate(calc(var(--deg,2) * -1deg))}to{transform:rotate(calc(var(--deg,2) * 1deg))}}

.uw .veil{position:relative;isolation:isolate}
.uw .veil::before{content:"";position:absolute;z-index:-1;inset:-14px -10px;border-radius:48px;background:var(--ivory);opacity:var(--veil,.86);filter:blur(16px)}
.uw .center{text-align:center}
.uw .hi{font-family:"Tiro Devanagari Hindi",serif;color:var(--teal);font-size:clamp(18px,calc(var(--u)*.05),26px);line-height:1.5}
.uw .display{font-family:"Cormorant Garamond",Rasa,Georgia,serif;font-weight:600;color:var(--teal);line-height:1.02;letter-spacing:-.005em}
.uw .it{font-family:"Cormorant Garamond",Rasa,Georgia,serif;font-style:italic;font-weight:600;font-size:clamp(17px,calc(var(--u)*.046),23px);line-height:1.25}
.uw .small{font-size:clamp(14px,calc(var(--u)*.037),17px)}
.uw .title{font-size:clamp(38px,calc(var(--u)*.115),62px)}
.uw .rule{width:88px;height:1px;background:linear-gradient(90deg,transparent,var(--gold),transparent);margin:12px auto}
.uw .pill{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 22px;border-radius:99px;border:1px solid var(--gold);background:var(--teal);color:var(--ivory);text-decoration:none;font-size:15px;white-space:nowrap;transition:transform .2s ease,background .2s ease}
.uw .pill:active{transform:scale(.97)}
.uw .pill.ghost{background:var(--ivory);color:var(--teal)}
.uw .entry{position:absolute;inset:0;z-index:20;overflow:hidden;transform-origin:50% calc(91cqh - var(--gh)*.31)}
/* The sky has a hole exactly where the doorway is, so the first scene shows through the open doors. */
.uw .sky{--door-w:calc(var(--gh)*.3417);--door-h:calc(var(--gh)*.5491);position:absolute;inset:0;background:var(--ivory);-webkit-mask:linear-gradient(#000,#000) 0 0/100% 100% no-repeat,linear-gradient(#000,#000) left 50% bottom calc(9cqh + var(--gh)*.0421)/var(--door-w) var(--door-h) no-repeat;-webkit-mask-composite:xor;mask:linear-gradient(#000,#000) 0 0/100% 100% no-repeat,linear-gradient(#000,#000) left 50% bottom calc(9cqh + var(--gh)*.0421)/var(--door-w) var(--door-h) no-repeat;mask-composite:exclude}
.uw .sky .lake{opacity:.8}
.uw .sky .mist{position:absolute;z-index:2;left:0;right:0;bottom:0;height:34cqh;background:linear-gradient(180deg,transparent,var(--ivory) 62%)}
.uw .gate{position:absolute;z-index:3;left:50%;bottom:9cqh;height:var(--gh);aspect-ratio:706/641;transform:translateX(-50%)}
.uw .gate .facade{position:absolute;inset:0;width:100%;height:100%;z-index:3;pointer-events:none}
.uw .doorway{position:absolute;z-index:2;left:34.56%;right:34.42%;top:40.87%;bottom:4.21%;perspective:900px;perspective-origin:50% 55%}
.uw .doorway .leaf{position:absolute;top:0;width:50%;height:100%;max-width:none;transition:transform 2s cubic-bezier(.5,.04,.3,1),filter 2s ease}
.uw .doorway .l{left:0;transform-origin:0 50%}.uw .doorway .r{right:0;transform-origin:100% 50%}
.uw .go .l{transform:rotateY(84deg);filter:brightness(.72)}
.uw .go .r{transform:rotateY(-84deg);filter:brightness(.72)}
.uw .fade{transition:opacity .5s ease,visibility .5s}
.uw .go .fade{opacity:0;visibility:hidden}
/* Opening shot: the doors swing, then the camera walks through the doorway while the room behind settles into place. */
.uw .entry.go{animation:uw-walk 2.7s cubic-bezier(.62,.02,.55,.95) .9s forwards}
.uw .deck.wait{transform:scale(1.3)}
.uw .deck.arrive{animation:uw-arrive 2.7s cubic-bezier(.5,.05,.25,1) .9s both}
.uw .veil::before{transition:opacity 1.2s ease}
.uw .wait .veil::before,.uw .arrive .veil::before{opacity:0}
@keyframes uw-walk{60%{opacity:1}100%{transform:scale(var(--zoom));opacity:0}}
@keyframes uw-arrive{from{transform:scale(1.3)}to{transform:none}}

/* Celebrations: one whole arch painting per function. --ah is its height, so it fits both the screen height (under the title) and width. */
.uw .hall{--ah:min(100cqh - var(--head) + 12px,100cqw*1344/756);--step:calc(var(--ah)*756/1344);width:calc(100cqw + (var(--n) - 1)*var(--step))}
.uw .stop-at{position:absolute;top:0;width:100cqw;height:1px;left:calc(var(--i)*var(--step));pointer-events:none}
.uw .hall .head{position:sticky;left:0;z-index:6;width:100cqw;height:0;padding-top:3.2cqh}
.uw .hall .at{position:absolute;left:calc(50cqw + var(--i)*var(--step));translate:-50% 0;max-width:none}
/* The celebrations room: one painted arch for every two functions, side by side like a colonnade. */
.uw .hall .arcade{z-index:3;bottom:0;height:var(--ah);width:var(--step)}
.uw .hall .people{z-index:6;height:auto;bottom:calc(var(--ah)*.035 + var(--y)*var(--step));width:calc(var(--w)*var(--step));margin-left:calc(var(--x)*var(--step))}
/* Figures painted on cream paper: multiply makes the paper vanish into the ivory floor, the mask softens its edge. */
.uw .hall .people.paper{mix-blend-mode:multiply;-webkit-mask-image:radial-gradient(closest-side,#000 72%,transparent);mask-image:radial-gradient(closest-side,#000 72%,transparent);-webkit-mask-size:100% 125%;mask-size:100% 125%;-webkit-mask-position:50% 0;mask-position:50% 0;-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat}
/* Scenes with their own floor: fade the sides and top so they melt into the hall. */
.uw .hall .people.soft{-webkit-mask-image:linear-gradient(90deg,transparent,#000 14%,#000 86%,transparent),linear-gradient(180deg,transparent,#000 22%);mask-image:linear-gradient(90deg,transparent,#000 14%,#000 86%,transparent),linear-gradient(180deg,transparent,#000 22%);-webkit-mask-composite:source-in;mask-composite:intersect}
.uw .banner{z-index:5;top:calc(100cqh - var(--ah)*.86);width:calc(var(--step)*.5);aspect-ratio:670/1261;container-type:size}
.uw .banner .cloth{position:relative;width:100%;height:100%;clip-path:inset(0 0 83% 0);transition:clip-path 1.5s cubic-bezier(.3,.7,.25,1) .1s}
.uw .banner img{width:100%;height:100%}
.uw .banner .text{position:absolute;left:25%;right:25%;top:21%;bottom:30%;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;text-wrap:balance;isolation:isolate;opacity:0;transition:opacity .9s ease .9s}
.uw .banner .text::before{content:"";position:absolute;z-index:-1;inset:3% 1%;background:#FBF5E6;opacity:.9;filter:blur(7px)}
.uw .banner[data-open] .cloth{clip-path:inset(0 0 0 0)}
.uw .banner[data-open] .text{opacity:1}
.uw .banner h3{font-size:min(13.5cqw,42px);line-height:1.12;white-space:pre-line}
.uw .banner h3.long{font-size:min(9.6cqw,31px);line-height:1.2}
.uw .banner p{font-size:clamp(12px,6.4cqw,19px);line-height:1.35}
.uw .banner .it{font-size:clamp(13px,7cqw,21px);line-height:1.15;color:var(--teal);margin-top:2.4cqh}
.uw .fgwrap{--fg:min(57.4cqw,40cqh);position:absolute;inset:0;z-index:4;pointer-events:none}
.uw .fg{position:absolute;left:50%;translate:-50% 0;bottom:calc(var(--bar) - 2px);height:var(--fg);width:auto;max-width:none;-webkit-mask-image:linear-gradient(90deg,transparent,#000 8%,#000 92%,transparent);mask-image:linear-gradient(90deg,transparent,#000 8%,#000 92%,transparent)}

.uw .mandap{position:absolute;z-index:2;left:50%;translate:-50% 0;bottom:calc(var(--bar) + var(--fg)*.8);height:min(38cqh,80cqw);aspect-ratio:712/821}
.uw .mandap img{width:100%;height:100%}

.uw .bar{position:absolute;z-index:50;left:0;right:0;bottom:0;height:calc(68px + env(safe-area-inset-bottom));padding:0 18px calc(6px + env(safe-area-inset-bottom));display:flex;align-items:center;justify-content:space-between;pointer-events:none}
.uw .bar>*{pointer-events:auto}
.uw .hint{border:0;background:color-mix(in srgb,var(--ivory) 88%,transparent);color:var(--ink);border-radius:99px;min-height:44px;padding:0 16px;font-size:15px}
.uw .prog{position:absolute;left:0;right:0;bottom:0;height:3px;background:color-mix(in srgb,var(--gold) 28%,transparent)}
.uw .prog i{display:block;height:100%;background:var(--gold);transform-origin:0 50%;transform:scaleX(.02)}

@container (min-aspect-ratio:3/4){
 .uw .strip{--tuck:30cqw}
 .uw .entry{--gh:76cqh}
 .uw .entry{--zoom:8}
 .uw .bar{padding-left:32px;padding-right:32px}
}
@container (max-height:700px){
 .uw .mandap{height:31cqh}
}
@media (prefers-reduced-motion:reduce){
 .uw *,.uw .sway{animation:none!important;transition-duration:.01s!important;transition-delay:0s!important}
}
/* The deck is the whole page, so the page itself never scrolls behind it. */
html,body{overflow:hidden;overscroll-behavior:none}
`

// React 18 needs a string here, React 19 a boolean.
const OFF: any = parseInt(version) >= 19 ? true : ""
const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(" ")
const delay = (s: number) => ({ "--d": `${s}s` }) as CSSProperties

export default function WeddingInvitation() {
    const p = content
    const deck = useRef<HTMLDivElement>(null)
    const prog = useRef<HTMLElement>(null)
    const activeRef = useRef(0)
    const [active, setActive] = useState(0)
    const [last, setLast] = useState(false)
    const [phase, setPhase] = useState<"intro" | "closed" | "opening" | "in">("intro")
    const introEnd = useRef(0)
    const introDone = useCallback(() => {
        introEnd.current = performance.now()
        setPhase("closed")
    }, [])
    const n = p.events.length
    const pairs = Math.ceil(n / 2)
    const stops = n + 2 // invitation, every function, ceremony

    const enter = useCallback(() => {
        const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches
        // the opener's last swipe can still be moving: don't let it open the doors by itself
        if (performance.now() - introEnd.current < 900) return
        setPhase((v) => (v === "closed" ? (calm ? "in" : "opening") : v))
    }, [])
    const stopsX = useCallback(() => {
        const el = deck.current
        if (!el) return []
        const left = el.getBoundingClientRect().left - el.scrollLeft
        return Array.from(el.querySelectorAll("[data-stop]"), (s) => s.getBoundingClientRect().left - left)
    }, [])

    // Before the doors open, any swipe, wheel turn or key opens them.
    useEffect(() => {
        if (phase !== "closed") return
        let y = 0,
            x = 0
        const key = (e: KeyboardEvent) => {
            if (
                ["ArrowRight", "ArrowDown", "PageDown", " "].includes(e.key) &&
                !(e.target as Element).closest?.("button")
            )
                enter()
        }
        const start = (e: TouchEvent) => {
            x = e.touches[0].clientX
            y = e.touches[0].clientY
        }
        const end = (e: TouchEvent) => {
            const t = e.changedTouches[0]
            if (Math.hypot(t.clientX - x, t.clientY - y) > 40) enter()
        }
        window.addEventListener("wheel", enter, { passive: true })
        window.addEventListener("keydown", key)
        window.addEventListener("touchstart", start, { passive: true })
        window.addEventListener("touchend", end)
        return () => {
            window.removeEventListener("wheel", enter)
            window.removeEventListener("keydown", key)
            window.removeEventListener("touchstart", start)
            window.removeEventListener("touchend", end)
        }
    }, [phase, enter])

    // Start on the middle of the palace room.
    useLayoutEffect(() => {
        const el = deck.current
        const room = el?.querySelector<HTMLElement>(".room")
        if (el && room) el.scrollLeft = (room.offsetWidth - el.clientWidth) / 2 // offsets ignore the zoom transform
    }, [])

    // Never leave a guest stuck at the door if the animation event is missed.
    useEffect(() => {
        if (phase !== "opening") return
        const t = setTimeout(() => setPhase("in"), 4200)
        return () => clearTimeout(t)
    }, [phase])

    // Smooth sideways glide: eases the deck's scroll position towards a target.
    const glide = useRef<{ to: number | null; raf: number }>({ to: null, raf: 0 })
    const glideTo = useCallback((x: number, ease: number) => {
        const el = deck.current
        if (!el) return
        const g = glide.current
        g.to = Math.max(0, Math.min(el.scrollWidth - el.clientWidth, x))
        cancelAnimationFrame(g.raf)
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            el.scrollLeft = g.to
            g.to = null
            return
        }
        let at = el.scrollLeft,
            last = performance.now()
        const tick = (now: number) => {
            if (g.to === null) return
            at += (g.to - at) * (1 - Math.exp(-(now - last) / ease))
            last = now
            if (Math.abs(g.to - at) < 0.6) {
                el.scrollLeft = g.to
                g.to = null
                return
            }
            el.scrollLeft = at
            g.raf = requestAnimationFrame(tick)
        }
        g.raf = requestAnimationFrame(tick)
    }, [])
    // On to the next (1) or previous (-1) scene from wherever the guest has scrolled to.
    const go = useCallback(
        (dir: 1 | -1) => {
            const el = deck.current
            if (!el) return
            const x = stopsX(),
                from = glide.current.to ?? el.scrollLeft,
                gap = el.clientWidth * 0.08
            const next = dir > 0 ? x.find((v) => v > from + gap) : x.filter((v) => v < from - gap).pop()
            glideTo(next ?? (dir > 0 ? x[x.length - 1] : 0), 320)
        },
        [stopsX, glideTo]
    )

    useEffect(() => {
        const el = deck.current
        if (!el || phase !== "in") return
        const g = glide.current
        const onScroll = () => {
            const x = stopsX()
            if (prog.current)
                prog.current.style.transform = `scaleX(${Math.max(0.02, (el.scrollLeft - x[0]) / (x[x.length - 1] - x[0] || 1))})`
            setLast(el.scrollLeft > x[x.length - 1] - 40)
            const i = x.reduce(
                (best, v, k) => (Math.abs(v - el.scrollLeft) < Math.abs(x[best] - el.scrollLeft) ? k : best),
                0
            )
            if (i !== activeRef.current) {
                activeRef.current = i
                setActive(i)
            }
        }
        // The wheel pans the whole scene sideways.
        const onWheel = (e: WheelEvent) => {
            if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
                g.to = null
                return
            }
            e.preventDefault()
            const px = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY
            glideTo((g.to ?? el.scrollLeft) + px * 1.5, 130)
        }
        const onKey = (e: KeyboardEvent) => {
            const step = ({ ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1 } as Record<string, 1 | -1>)[e.key]
            if (!step) return
            e.preventDefault()
            go(step)
        }
        // Sideways swipes scroll natively; a swipe up or down moves on to the next or previous stop.
        let x0 = 0,
            y0 = 0
        const onStart = (e: TouchEvent) => {
            g.to = null
            x0 = e.touches[0].clientX
            y0 = e.touches[0].clientY
        }
        const onEnd = (e: TouchEvent) => {
            const dx = e.changedTouches[0].clientX - x0,
                dy = e.changedTouches[0].clientY - y0
            if (Math.abs(dy) > 50 && Math.abs(dy) > Math.abs(dx) * 1.5) go(dy < 0 ? 1 : -1)
        }
        // Keep the same place in view when the screen rotates or resizes.
        let width = el.clientWidth
        const ro = new ResizeObserver(() => {
            if (el.clientWidth === width) return
            width = el.clientWidth
            g.to = null
            el.scrollLeft = stopsX()[activeRef.current] ?? 0
        })
        ro.observe(el)
        // Text fades in and scrolls unroll once, as they come into view.
        const io = new IntersectionObserver(
            (list) =>
                list.forEach((e) => {
                    if (e.isIntersecting) {
                        e.target.setAttribute("data-open", "")
                        io.unobserve(e.target)
                    }
                }),
            { root: el, threshold: 0.45 }
        )
        el.querySelectorAll(".banner,.rise").forEach((b) => io.observe(b))
        el.addEventListener("scroll", onScroll, { passive: true })
        el.addEventListener("wheel", onWheel, { passive: false })
        el.addEventListener("touchstart", onStart, { passive: true })
        el.addEventListener("touchend", onEnd)
        window.addEventListener("keydown", onKey)
        return () => {
            g.to = null
            ro.disconnect()
            io.disconnect()
            el.removeEventListener("scroll", onScroll)
            el.removeEventListener("wheel", onWheel)
            el.removeEventListener("touchstart", onStart)
            el.removeEventListener("touchend", onEnd)
            window.removeEventListener("keydown", onKey)
        }
    }, [phase, go, glideTo, stopsX, stops])

    const art = (k: ArtKey, className?: string) => (
        <img className={className} src={ART[k]} alt="" draggable={false} decoding="async" />
    )
    const at = (i: number) => ({ "--i": i }) as CSSProperties
    const mapUrl =
        p.ceremony.mapUrl ||
        `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.ceremony.venue)}`
    const vars = {
        "--teal": p.colors.teal,
        "--ivory": p.colors.ivory,
        "--gold": p.colors.gold,
        "--ink": p.colors.ink,
    } as CSSProperties
    const line = (d: number, className: string, children: ReactNode, style?: CSSProperties) => (
        <div className={cx("rise", className)} style={{ ...style, ...delay(d) }}>
            {children}
        </div>
    )
    const big: CSSProperties = { fontSize: "clamp(36px,calc(var(--u)*.11),56px)" }

    // ---------- 1 Gate ----------
    const gate = (
        <div
            className={cx("entry", phase === "opening" && "go")}
            onAnimationEnd={(e) => {
                if (e.animationName === "uw-walk") setPhase("in")
            }}
        >
            <div className="sky">
                <div className="lake" style={{ backgroundImage: `url("${ART.lake}")`, backgroundPosition: "50% 0" }} />
                <div className="mist" />
            </div>
            <div className="gate">
                <div className="doorway">
                    {art("doorLeft", "leaf l")}
                    {art("doorRight", "leaf r")}
                </div>
                {art("facade", "facade")}
            </div>
            <div className="abs center fade" style={{ zIndex: 4, left: 0, right: 0, top: "5cqh" }}>
                <p className="hi" style={{ fontSize: "clamp(26px,calc(var(--u)*.075),40px)" }}>
                    {p.gate.welcome}
                </p>
                <p className="small">{p.gate.tagline}</p>
            </div>
            <div
                className="abs"
                style={{ zIndex: 4, inset: 0, cursor: phase === "closed" ? "pointer" : undefined }}
                onClick={enter}
            />
            <div className="abs center fade" style={{ zIndex: 5, left: 0, right: 0, bottom: "calc(var(--bar) + 10px)" }}>
                <button type="button" className="pill" onClick={enter}>
                    {p.gate.button}
                </button>
            </div>
        </div>
    )

    // ---------- The panorama: 2 Invitation, 3 Celebrations, 4 Ceremony ----------
    const strip = (
        <div className="strip" style={{ "--n": pairs * 2 } as CSSProperties}>
            <div className="lake" style={{ backgroundImage: `url("${ART.lake}")` }} />
            <div className="ground" />

            <section className="scene room" aria-label={SCENES[1]}>
                <i className="stop-at" data-stop="" style={{ left: "calc(50% - 50cqw)" }} />
                {art("room", "painting")}
                <div
                    className="abs"
                    style={{ zIndex: 4, left: "50%", top: "-1cqh", width: "min(104cqw,66cqh)", translate: "-50% 0" }}
                >
                    <div className="sway" style={{ "--deg": 1.5 } as CSSProperties}>
                        {art("toran", "full")}
                    </div>
                </div>
                <div
                    className="abs center"
                    style={{
                        zIndex: 5,
                        left: 0,
                        right: 0,
                        top: "21cqh",
                        bottom: "calc(var(--bar) + 8px)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                    }}
                >
                    <div className="veil" style={{ width: "min(78cqw,430px)" }}>
                        {line(0, "hi", p.invite.invocation)}
                        {line(0.25, "small", p.invite.host, { margin: "10px auto 18px", maxWidth: 320 })}
                        {line(
                            0.6,
                            "",
                            <>
                                <h1 className="display" style={big}>
                                    {p.couple.groom}
                                </h1>
                                <p className="small" style={{ marginTop: 4 }}>
                                    Son of {p.couple.groomParents}
                                </p>
                            </>
                        )}
                        {line(0.95, "display", "&", {
                            color: "var(--gold)",
                            fontStyle: "italic",
                            fontSize: 40,
                            margin: "8px 0",
                        })}
                        {line(
                            1.3,
                            "",
                            <>
                                <h1 className="display" style={big}>
                                    {p.couple.bride}
                                </h1>
                                <p className="small" style={{ marginTop: 4 }}>
                                    Daughter of {p.couple.brideParents}
                                </p>
                            </>
                        )}
                        {line(
                            1.7,
                            "",
                            <>
                                <div className="rule" style={{ margin: "18px auto" }} />
                                <p className="it">
                                    {p.invite.summary.split(" · ").map((t) => (
                                        <span key={t} style={{ display: "block" }}>
                                            {t}
                                        </span>
                                    ))}
                                </p>
                            </>
                        )}
                    </div>
                </div>
            </section>

            <section className="scene hall" aria-label={SCENES[2]}>
                {p.events.map((_, i) => (
                    <i key={i} className="stop-at" data-stop="" style={at(i)} />
                ))}
                <div className="head center">
                    <div className="rise veil" style={{ width: "fit-content", margin: "0 auto", padding: "0 24px" }}>
                        <h2 className="display title">{p.celebrations.title}</h2>
                        <p className="it">{p.celebrations.subtitle}</p>
                    </div>
                </div>
                {/* One whole arch per function: its scroll hangs inside, its figures stand on its floor. */}
                {p.events.map((_, k) => (
                    <img
                        key={k}
                        className="at arcade"
                        style={at(k)}
                        src={ART.arcade}
                        alt=""
                        draggable={false}
                        decoding="async"
                    />
                ))}
                {p.events.map((e, i) => {
                    const pic = e.picture !== "none" ? PICTURES[e.picture] : undefined
                    return pic ? (
                        <img
                            key={i}
                            className={cx("at people", pic.paper && "paper", pic.soft && "soft")}
                            style={
                                {
                                    ...at(i),
                                    "--w": pic.w,
                                    "--x": pic.x ?? 0,
                                    "--y": pic.y ?? 0,
                                } as CSSProperties
                            }
                            src={ART[e.picture as ArtKey]}
                            alt=""
                            draggable={false}
                            decoding="async"
                        />
                    ) : null
                })}
                {p.events.map((e, i) => (
                    <div key={i} className="at banner" style={at(i)}>
                        <div className="cloth">
                            {art("scroll")}
                            <div className="text">
                                <h3 className={cx("display", e.name.length > 15 && "long")}>
                                    {e.name.replace(" / ", " /\n")}
                                </h3>
                                <div className="rule" style={{ width: "70%", margin: "2.4cqh auto" }} />
                                <p>{e.date}</p>
                                <p>{e.time}</p>
                                {e.venue && <p className="it">{e.venue}</p>}
                            </div>
                        </div>
                    </div>
                ))}
            </section>

            <section className="scene shore" data-stop="" aria-label={SCENES[3]}>
                <div className="fgwrap">
                    <div className="mandap">{art("mandap")}</div>
                    <div style={{ position: "relative", zIndex: 5, height: "100%" }}>{art("guests", "fg")}</div>
                </div>
                <div
                    className="abs center"
                    style={{ zIndex: 6, left: 0, right: 0, top: "3.5cqh", display: "flex", justifyContent: "center" }}
                >
                    <div
                        className="veil rise"
                        style={{ width: "min(86cqw,480px)", "--veil": 0.72, ...delay(0.15) } as CSSProperties}
                    >
                        <p className="hi">{p.ceremony.invocation}</p>
                        <h2 className="display title">{p.ceremony.title}</h2>
                        <p className="it" style={{ marginTop: 4 }}>
                            {p.ceremony.date}
                        </p>
                        <p className="small" style={{ marginTop: 4 }}>
                            {p.ceremony.dress}
                        </p>
                        <p className="small">{p.ceremony.venue}</p>
                        <a
                            className="pill ghost"
                            style={{ marginTop: "1.2cqh" }}
                            href={mapUrl}
                            target="_blank"
                            rel="noreferrer"
                        >
                            View on map
                        </a>
                    </div>
                </div>
            </section>
        </div>
    )

    return (
        <div className="uw" style={{ width: "100%", height: "100dvh", ...vars }}>
            <style>{CSS}</style>
            <div
                className={cx("deck", (phase === "closed" || phase === "intro") && "wait", phase === "opening" && "arrive")}
                ref={deck}
                role="group"
                aria-label={`${p.couple.names} wedding invitation`}
                {...(phase === "in" ? {} : { inert: OFF })}
            >
                {strip}
            </div>
            {phase !== "in" && gate}
            {phase === "intro" && <Opener onDone={introDone} />}
            {phase === "in" && (
                <div className="bar">
                    <button type="button" className="hint" onClick={() => (last ? glideTo(stopsX()[0] ?? 0, 420) : go(1))}>
                        {last ? "‹ Back to start" : "Swipe or scroll ›››"}
                    </button>
                    <div
                        className="prog"
                        role="progressbar"
                        aria-label="Invitation progress"
                        aria-valuemin={1}
                        aria-valuemax={stops}
                        aria-valuenow={active + 1}
                    >
                        <i ref={prog as any} />
                    </div>
                </div>
            )}
        </div>
    )
}
