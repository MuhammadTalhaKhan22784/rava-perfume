import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import { loadSequence, pickFrame, drawCover } from './sequence.js'

gsap.registerPlugin(ScrollTrigger)

const M = '/media'
const FRAMES = 190
const SEQ_KEYS = ['c2', 'c3', 'c4', 'c5', 'c6', 'c7']
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const isPortrait = () => window.innerWidth < window.innerHeight

/*
  One sticky stage. Master progress 0..1 across .story.
  Chapters are playing videos; the cut between them is a whip (zoom + blur) scrubbed by scroll.
  The last chapter (still → bottle) is a frame sequence scrubbed by scroll so the product UI
  lands on an exact frame.
*/
const CH = [
  { key: 'c1', from: 0.00, to: 0.12 }, // hero
  { key: 'c2', from: 0.12, to: 0.25 }, // saffron
  { key: 'c3', from: 0.25, to: 0.38 }, // rose
  { key: 'c4', from: 0.38, to: 0.51 }, // oud
  { key: 'c5', from: 0.51, to: 0.64 }, // still
  { key: 'c6', from: 0.64, to: 0.77 }, // resting
]
const C7 = { from: 0.77, to: 0.91 }
const WHIP = 0.02 // half-width of a cut

const CAPS = [
  { sel: '.cap--1', from: 0.14, to: 0.235 },
  { sel: '.cap--2', from: 0.27, to: 0.365 },
  { sel: '.cap--3', from: 0.40, to: 0.495 },
  { sel: '.cap--4', from: 0.53, to: 0.625 },
  { sel: '.cap--5', from: 0.66, to: 0.755 },
  { sel: '.buy', from: 0.89, to: 1.01 },
]

const SCENTS = [
  { id: 'ember', name: 'Ember', char: 'Warm · oud amber', price: 8900, img: 'ember', notes: 'Saffron, pink pepper, bergamot · Taif rose, oud · amber, vanilla, musk' },
  { id: 'noir', name: 'Noir', char: 'Dark · evening', price: 7900, img: 'noir', notes: 'Black pepper, cardamom · smoky oud, leather accord · tonka, labdanum' },
  { id: 'lune', name: 'Lune', char: 'Fresh · clean', price: 7900, img: 'lune', notes: 'Bergamot, sea salt · white tea, iris · white musk, cedar' },
  { id: 'rosa', name: 'Rosa', char: 'Floral · soft', price: 7900, img: 'rosa', notes: 'Pink pepper, lychee · Taif rose, peony · sandalwood, musk' },
]

/* ---------- helpers ---------- */

function Words({ parts }) {
  return parts.map((p, i) => {
    const text = typeof p === 'string' ? p : p.em
    const isEm = typeof p !== 'string'
    const br = typeof p !== 'string' && p.br
    return (
      <span key={i}>
        <span className="word"><span>{isEm ? <em>{text}</em> : text}</span></span>
        {br ? <br /> : ' '}
      </span>
    )
  })
}

function Chars({ text, em = false }) {
  return (
    <span className={`chars ${em ? 'italic text-ember' : ''}`}>
      {[...text].map((ch, i) => <span className="char" key={i}>{ch === ' ' ? ' ' : ch}</span>)}
    </span>
  )
}

function countUp(el, duration = 1.4, delay = 0) {
  const target = parseFloat(el.dataset.count)
  const decimals = (el.dataset.count.split('.')[1] || '').length
  const suffix = el.dataset.suffix || ''
  const o = { v: 0 }
  return gsap.to(o, { v: target, duration, delay, ease: 'power3.out', onUpdate: () => { el.textContent = o.v.toFixed(decimals) + suffix } })
}

function useMagnets(scopeRef) {
  useEffect(() => {
    if (reduceMotion() || !matchMedia('(pointer:fine)').matches) return
    const els = (scopeRef?.current || document).querySelectorAll('.magnet')
    const offs = []
    els.forEach((el) => {
      const xTo = gsap.quickTo(el, 'x', { duration: 0.5, ease: 'power3' })
      const yTo = gsap.quickTo(el, 'y', { duration: 0.5, ease: 'power3' })
      const move = (e) => { const r = el.getBoundingClientRect(); xTo((e.clientX - (r.left + r.width / 2)) * 0.35); yTo((e.clientY - (r.top + r.height / 2)) * 0.35) }
      const leave = () => { xTo(0); yTo(0) }
      el.addEventListener('pointermove', move); el.addEventListener('pointerleave', leave)
      offs.push(() => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', leave) })
    })
    return () => offs.forEach((f) => f())
  }, [])
}

/* tilt + glare for cards */
function useTilt(scopeRef, selector) {
  useEffect(() => {
    if (reduceMotion() || !matchMedia('(pointer:fine)').matches) return
    const cards = scopeRef.current.querySelectorAll(selector)
    const offs = []
    cards.forEach((card) => {
      const glare = card.querySelector('.card__glare')
      const rx = gsap.quickTo(card, 'rotationX', { duration: 0.7, ease: 'power3' })
      const ry = gsap.quickTo(card, 'rotationY', { duration: 0.7, ease: 'power3' })
      const gx = gsap.quickTo(glare, '--gx', { duration: 0.5 }), gy = gsap.quickTo(glare, '--gy', { duration: 0.5 })
      const move = (e) => {
        const r = card.getBoundingClientRect()
        const px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5
        ry(px * 10); rx(-py * 8); gx((px + 0.5) * 100); gy((py + 0.5) * 100)
        gsap.to(glare, { opacity: 0.5, duration: 0.4 })
      }
      const leave = () => { rx(0); ry(0); gsap.to(glare, { opacity: 0, duration: 0.6 }) }
      card.addEventListener('pointermove', move); card.addEventListener('pointerleave', leave)
      offs.push(() => { card.removeEventListener('pointermove', move); card.removeEventListener('pointerleave', leave) })
    })
    return () => offs.forEach((f) => f())
  }, [])
}

/* ---------- loader: a gold line draws the bottle, it fills with attar, the screen parts like a curtain ---------- */

const BOTTLE_PATH = 'M38 2h24v10h-24z M30 14h40a4 4 0 0 1 4 4v86a6 6 0 0 1-6 6h-36a6 6 0 0 1-6-6v-86a4 4 0 0 1 4-4z'

function Loader({ progress, done, onGone }) {
  const ref = useRef(null)
  const fill = useRef(null)
  const line = useRef(null)
  useLayoutEffect(() => {
    const ctx = gsap.context(() => {
      gsap.fromTo('.loader__word span', { opacity: 0, y: 8, filter: 'blur(4px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 1, ease: 'power2.out', stagger: 0.08, delay: 0.2 })
    }, ref)
    return () => ctx.revert()
  }, [])
  useEffect(() => {
    const len = 420
    gsap.to(line.current, { strokeDashoffset: len - len * Math.min(1, progress * 1.15), duration: 0.6, ease: 'power2.out' })
    gsap.to(fill.current, { attr: { y: 108 - 84 * progress }, duration: 0.6, ease: 'power2.out' })
  }, [progress])
  useEffect(() => {
    if (!done) return
    const el = ref.current
    const tl = gsap.timeline({ delay: 0.35 })
    tl.to('.loader__bottle', { scale: 1.06, duration: 0.5, ease: 'power2.inOut' }, 0)
      .to('.loader__bottle, .loader__word, .loader__kicker', { opacity: 0, y: -12, duration: 0.45, ease: 'power2.in' }, 0.3)
      .fromTo('.loader__seam', { scaleX: 0, opacity: 1 }, { scaleX: 1, duration: 0.6, ease: 'power3.inOut' }, 0.45)
      .set(el, { pointerEvents: 'none' })
      .call(() => onGone(), null, 0.95)
      .to('.loader__half--top', { yPercent: -100, duration: 1.1, ease: 'power4.inOut' }, 0.95)
      .to('.loader__half--bottom', { yPercent: 100, duration: 1.1, ease: 'power4.inOut' }, 0.95)
      .to('.loader__seam', { opacity: 0, duration: 0.4 }, 1.2)
      .set(el, { display: 'none' })
    return () => tl.kill()
  }, [done])
  return (
    <div className="loader" ref={ref} aria-hidden="true">
      <div className="loader__half loader__half--top" />
      <div className="loader__half loader__half--bottom" />
      <i className="loader__seam" />
      <div className="loader__center">
        <svg className="loader__bottle" viewBox="0 0 100 110" width="110" height="121">
          <defs>
            <clipPath id="bClip"><path d={BOTTLE_PATH} /></clipPath>
            <linearGradient id="bGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#E8C58A" /><stop offset="1" stopColor="#8A4A14" /></linearGradient>
          </defs>
          <rect ref={fill} x="0" y="108" width="100" height="110" fill="url(#bGrad)" clipPath="url(#bClip)" />
          <path ref={line} d={BOTTLE_PATH} fill="none" stroke="#D4A35A" strokeWidth="1.2" strokeDasharray="420" strokeDashoffset="420" strokeLinejoin="round" />
        </svg>
        <div className="loader__word">{'RAVVA'.split('').map((l, i) => <span key={i}>{l}</span>)}</div>
        <p className="kicker loader__kicker" style={{ opacity: 0.7 }}>Pure attar · alcohol-free</p>
      </div>
    </div>
  )
}

/* ---------- nav ---------- */

function Nav({ count }) {
  return (
    <header className="nav">
      <div className="nav__pill">
        <a className="nav__logo" href="#top" aria-label="RAVVA home">RAVVA</a>
        <nav className="nav__links">
          <a href="#story">The story</a>
          <a href="#collection">Collection</a>
          <a href="#shop">Ember</a>
        </nav>
        <a className="nav__cart magnet" href="#shop">Bag <span>{count}</span></a>
      </div>
    </header>
  )
}

/* ---------- story stage ---------- */

function Story({ ready, seqs, onAdd }) {
  const story = useRef(null)
  const canvas = useRef(null)
  const heroVid = useRef(null)
  const [size, setSize] = useState('50 ml')
  const [qty, setQty] = useState(1)
  const [toast, setToast] = useState(false)
  const price = size === '50 ml' ? 8900 : 13900

  // hero intro once
  const introDone = useRef(false)
  useEffect(() => {
    if (!ready || introDone.current) return
    introDone.current = true
    const q = gsap.utils.selector(story)
    gsap.timeline({ defaults: { ease: 'power4.out' } })
      .fromTo(q('.layer--c1'), { scale: 1.18, filter: 'blur(8px)' }, { scale: 1, filter: 'blur(0px)', duration: 2.4, ease: 'expo.out' }, 0)
      .fromTo(q('.hero__title .char'), { yPercent: 120, rotateX: -70, opacity: 0, filter: 'blur(10px)' }, { yPercent: 0, rotateX: 0, opacity: 1, filter: 'blur(0px)', duration: 1.3, stagger: 0.03 }, 0.5)
      .fromTo(q('.hero__meta, .hero__lede, .hero__actions'), { opacity: 0, y: 16, filter: 'blur(6px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 1, ease: 'power3.out', stagger: 0.1 }, 1.2)
      .fromTo(q('.rail'), { opacity: 0, x: 12 }, { opacity: 1, x: 0, duration: 1 }, 1.4)
  }, [ready])

  useLayoutEffect(() => {
    const el = story.current
    const cv = canvas.current
    const ctx2d = cv.getContext('2d', { alpha: false })
    let W = 0, H = 0
    const state = { p: 0, lastKey: '' }
    const endScale = (p) => { if (p <= 0.90) return 1; const k = Math.min(1, (p - 0.90) / 0.08); return 1 - 0.1 * (1 - Math.pow(1 - k, 3)) }
    // which sequence + frame for a progress value (hero chapter shows the first frame of c2)
    const frameFor = (p) => {
      const segs = [...CH.slice(1).map((c) => ({ key: c.key, from: c.from, to: c.to })), { key: 'c7', from: C7.from, to: C7.to }]
      if (p < segs[0].from) return ['c2', 0]
      for (const s of segs) if (p >= s.from && p < s.to) return [s.key, ((p - s.from) / (s.to - s.from)) * (FRAMES - 1)]
      return ['c7', FRAMES - 1]
    }
    const poster = new Image(); poster.src = `${M}/c1-poster.jpg`
    function draw(p, force) {
      const [key, f] = frameFor(p)
      const sc = Math.round(endScale(p) * 200) / 200
      const idx = Math.round(f)
      const k = key + ':' + idx + ':' + sc
      if (!force && k === state.lastKey) return
      if (sc < 1) { ctx2d.fillStyle = '#0a0809'; ctx2d.fillRect(0, 0, W, H) }
      const drawn = pickFrame(seqs.current[key].frames, idx)
      if (drawn) drawCover(ctx2d, drawn, W, H, isPortrait() ? 0.6 : 0.5, sc)
      if (!drawn) {
        if (!state.warned) { state.warned = true; console.warn(`RAVVA: no frames loaded for /media/seq/${key}/`) }
        if (poster.complete && poster.naturalWidth) drawCover(ctx2d, poster, W, H, 0.5, sc)
        return
      }
      state.lastKey = k
    }
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      W = el.clientWidth; H = window.innerHeight
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr)
      cv.style.width = W + 'px'; cv.style.height = H + 'px'
      ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0)
      draw(state.p, true)
    }

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: { trigger: el, start: 'top top', end: 'bottom bottom', scrub: 0.9, invalidateOnRefresh: true },
      })
      tl.to(state, { p: 1, duration: 1, onUpdate: () => draw(state.p) }, 0)

      // hero copy leaves before the first cut
      tl.to('.hero__copy', { yPercent: -20, opacity: 0, duration: 0.03 }, 0.08)

      // hero video → canvas: a whip
      const b0 = CH[1].from
      tl.to('.layer--c1', { scale: 1.6, filter: 'blur(26px)', opacity: 0, duration: WHIP * 2, ease: 'power3.in' }, b0 - WHIP)
        .fromTo('.layer--frames', { scale: 1.6, filter: 'blur(26px)', opacity: 0 }, { scale: 1, filter: 'blur(0px)', opacity: 1, duration: WHIP * 2, ease: 'power3.out', immediateRender: true }, b0 - WHIP * 0.4)
      // whip cuts between frame chapters: the single canvas punches in, the frame switches at the boundary, it settles back
      const cuts = [...CH.slice(2).map((c) => c.from), C7.from]
      cuts.forEach((b) => {
        tl.to('.layer--frames', { scale: 1.5, filter: 'blur(22px)', duration: WHIP, ease: 'power3.in' }, b - WHIP)
          .to('.layer--frames', { scale: 1, filter: 'blur(0px)', duration: WHIP, ease: 'power3.out' }, b)
      })

      // scroll-linked captions + rail
      CAPS.slice(0, 5).forEach((c) => tl.fromTo(c.sel + ' > div', { y: 60 }, { y: -60, duration: c.to - c.from + 0.03 }, c.from - 0.01))
      tl.fromTo('.rail__fill', { scaleY: 0 }, { scaleY: 1, duration: C7.to }, 0)
      CH.slice(1).forEach((c, i) => tl.to(`.rail__item:nth-child(${i + 1})`, { opacity: 1, color: '#D4A35A', duration: 0.02 }, c.from))
      tl.to('.rail', { opacity: 0, duration: 0.03 }, C7.from + 0.08)

      // product wash + ground
      tl.fromTo('.stage__wash', { opacity: 0 }, { opacity: 1, duration: 0.04 }, 0.885)
        .fromTo('.stage__ground', { opacity: 0 }, { opacity: 1, duration: 0.05 }, 0.92)

      // caption players: time-based, threshold-triggered
      const players = CAPS.map((c) => {
        const node = el.querySelector(c.sel)
        const show = gsap.timeline({ paused: true })
          .set(node, { opacity: 1, y: 0 })
          .fromTo(node.querySelectorAll('.cap__index'), { opacity: 0, x: -12 }, { opacity: 1, x: 0, duration: 0.6, ease: 'power2.out' }, 0)
          .fromTo(node.querySelectorAll('.word > span'), { yPercent: 110, y: 0 }, { yPercent: 0, y: 0, duration: 0.9, ease: 'power4.out', stagger: 0.06 }, 0.05)
          .fromTo(node.querySelectorAll('.cap__note, .buy > :not(.buy__toast)'), { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.7, ease: 'power3.out', stagger: 0.05 }, 0.3)
        return { ...c, node, show, on: false, hide: null }
      })
      const EDGE = 0.006 // hysteresis so wheel/Lenis jitter at a threshold can't re-fire a caption
      const setCaps = (p) => players.forEach((c) => {
        const enter = p >= c.from && p < c.to
        const leave = p < c.from - EDGE || p >= c.to + EDGE
        if (enter && !c.on) { c.on = true; if (c.hide) { c.hide.kill(); c.hide = null } c.show.restart() }
        if (leave && c.on) { c.on = false; c.show.progress(1).pause(); c.hide = gsap.to(c.node, { opacity: 0, y: p >= c.to ? -24 : 24, duration: 0.4, ease: 'power2.in', overwrite: 'auto' }) }
      })
      setCaps(0)

      ScrollTrigger.create({
        trigger: el, start: 'top top', end: 'bottom bottom',
        onUpdate: (self) => {
          const p = self.progress
          setCaps(p)
          const v = heroVid.current
          if (v) { const on = p < CH[0].to + 0.05; if (on && v.paused) v.play().catch(() => {}); if (!on && !v.paused) v.pause() }
        },
      })
    }, el)

    resize()
    const ro = new ResizeObserver(resize); ro.observe(el)
    const t = setInterval(() => draw(state.p, false), 250)
    return () => { ro.disconnect(); clearInterval(t); ctx.revert() }
  }, [])

  function add() {
    onAdd(qty); setToast(true)
    gsap.fromTo('.nav__cart', { scale: 1 }, { scale: 1.18, duration: 0.18, yoyo: true, repeat: 1 })
    setTimeout(() => setToast(false), 2200)
  }

  const caps = [
    { n: '01', k: 'Saffron', parts: ['Three', 'threads', { em: 'per', br: true }, { em: 'flower.' }], note: 'Each crocus gives three red stigmas, picked by hand before the sun is up. A kilo takes a hundred and fifty thousand flowers.' },
    { n: '02', k: 'Taif rose', parts: ['Picked', { em: 'before', br: true }, { em: 'the', br: false }, { em: 'sun.' }], note: 'Damask roses are gathered at dawn in April, when the oil is highest. By noon, half of it is gone.' },
    { n: '03', k: 'Oud', parts: ['Twenty', 'years', { em: 'inside', br: true }, { em: 'the', br: false }, { em: 'tree.' }], note: 'Agarwood only forms when the tree is wounded and heals around it. The resin is the scar. That is why it costs what it costs.' },
    { n: '04', k: 'The still', parts: ['Drop', { em: 'by', br: true }, { em: 'drop.' }], note: 'Copper stills, wood fire, water and petals. Nothing else. The oil rises with the steam and is caught one drop at a time.' },
    { n: '05', k: 'Resting', parts: ['Six', 'weeks', { em: 'in', br: true }, { em: 'the', br: false }, { em: 'dark.' }], note: 'The blend sits in the dark until the notes stop arguing. We bottle it only when the saffron and the oud agree.' },
  ]

  return (
    <div className="story" ref={story} id="story">
      <div className="stage" id="top">
        <canvas ref={canvas} className="layer layer--frames" style={{ opacity: 0 }} aria-hidden="true" />
        <div className="layer layer--c1">
          <video ref={heroVid} src={`${M}/c1.mp4`} poster={`${M}/c1-poster.jpg`} muted loop playsInline preload="auto" autoPlay aria-hidden="true" />
        </div>
        <div className="stage__vignette" aria-hidden="true" />
        <div className="stage__wash" aria-hidden="true" />
        <div className="stage__ground" aria-hidden="true" />
        <div className="stage__grain" aria-hidden="true" />
        <aside className="rail" aria-hidden="true">
          <div className="rail__track"><i className="rail__fill" /></div>
          <ol className="rail__list">{['Saffron', 'Rose', 'Oud', 'Still', 'Resting'].map((n, i) => <li className="rail__item" key={n}><b>0{i + 1}</b>{n}</li>)}</ol>
        </aside>

        {/* hero copy */}
        <div className="overlay hero__copy">
          <p className="kicker hero__meta">Ember · pure attar · alcohol-free · 50 ml</p>
          <h1 className="display hero__title"><Chars text="Every bottle" /><br /><Chars text="starts in a field." em /></h1>
          <div className="hero__row">
            <p className="hero__lede">Saffron, Taif rose and oud, distilled drop by drop and rested in the dark. No alcohol, only oil. Scroll to follow it from the field to the bottle.</p>
            <div className="hero__actions flex gap-3 items-center">
              <a className="btn btn--ember magnet" href="#shop">Shop Ember</a>
              <a className="btn btn--ghost magnet" href="#collection">The collection</a>
            </div>
          </div>
        </div>

        {caps.map((c, i) => (
          <div className={`overlay cap cap--${i + 1}`} key={c.n}>
            <div>
              <p className="cap__index">{c.n} &nbsp;/&nbsp; {c.k}</p>
              <h2 className="display cap__title"><Words parts={c.parts} /></h2>
              <p className="cap__note">{c.note}</p>
            </div>
          </div>
        ))}

        {/* product UI over the final frame */}
        <div className="overlay buy" id="shop">
          <p className="kicker buy__kicker">Signature attar · 01 of 04</p>
          <h2 className="display buy__name">Ember<em>.</em></h2>
          <p className="buy__line">Saffron opens it. Taif rose carries it. Oud and amber stay until morning.</p>
          <div className="buy__priceRow">
            <span className="buy__price">Rs {price.toLocaleString()}</span>
            <span className="buy__sizes">
              {['50 ml', '100 ml'].map((s) => <button key={s} className={`buy__size ${size === s ? 'is-active' : ''}`} onClick={() => setSize(s)} aria-pressed={size === s}>{s}</button>)}
            </span>
          </div>
          <dl className="buy__notes">
            <div><dt>Top</dt><dd>Saffron · pink pepper · bergamot</dd></div>
            <div><dt>Heart</dt><dd>Taif rose · oud</dd></div>
            <div><dt>Base</dt><dd>Amber · vanilla · musk</dd></div>
          </dl>
          <div className="buy__cta">
            <button className="btn btn--ember magnet" onClick={add}>Add to bag</button>
            <button className="buy__sample" onClick={() => onAdd(1)}>Try a 2 ml sample · Rs 900</button>
          </div>
          <p className={`buy__toast ${toast ? 'is-on' : ''}`} aria-live="polite">Added to your bag</p>
          <p className="buy__facts">Oil-based · alcohol-free · 12 h on skin · free delivery in Pakistan · 30-day return, even opened</p>
        </div>
      </div>
    </div>
  )
}

/* ---------- editorial: typographic intro (ivory) + pinned horizontal collection (ink) ---------- */

function Editorial({ onAdd }) {
  const ref = useRef(null)
  const hs = useRef(null)
  useLayoutEffect(() => {
    const ctx = gsap.context(() => {
      gsap.fromTo('.ed__title .word > span', { yPercent: 110, y: 0 }, { yPercent: 0, y: 0, duration: 1, ease: 'power4.out', stagger: 0.06, scrollTrigger: { trigger: '.ed__title', start: 'top 80%', once: true } })
      gsap.fromTo('.ed__lines p', { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.9, ease: 'power3.out', stagger: 0.12, scrollTrigger: { trigger: '.ed__lines', start: 'top 80%', once: true } })
      ScrollTrigger.create({ trigger: '.ed__lines', start: 'top 80%', once: true, onEnter: () => ref.current.querySelectorAll('[data-count]').forEach((n, i) => countUp(n, 2, i * 0.15)) })

      // horizontal gallery: vertical scroll moves the track sideways
      const track = hs.current.querySelector('.hs__track')
      const panels = gsap.utils.toArray('.hs__panel')
      const dist = () => track.scrollWidth - window.innerWidth
      const move = gsap.to(track, { x: () => -dist(), ease: 'none', scrollTrigger: { trigger: hs.current, start: 'top top', end: () => '+=' + dist() * 1.2, scrub: 0.6, pin: true, invalidateOnRefresh: true, anticipatePin: 1 } })
      panels.forEach((p, i) => {
        gsap.fromTo(p.querySelector('.hs__img'), { xPercent: -10 }, { xPercent: 10, ease: 'none', scrollTrigger: { trigger: p, containerAnimation: move, start: 'left right', end: 'right left', scrub: true } })
        gsap.fromTo(p.querySelector('.hs__name'), { xPercent: 20 }, { xPercent: -20, ease: 'none', scrollTrigger: { trigger: p, containerAnimation: move, start: 'left right', end: 'right left', scrub: true } })
        ScrollTrigger.create({ trigger: p, containerAnimation: move, start: 'left 55%', end: 'right 45%', onToggle: (s) => { if (s.isActive) hs.current.querySelector('.hs__index b').textContent = '0' + (i + 1) } })
      })
    }, ref)
    return () => ctx.revert()
  }, [])
  return (
    <section className="editorial" ref={ref}>
      <div className="px-[var(--gutter)] pt-[clamp(96px,14vh,180px)] pb-[clamp(72px,10vh,120px)]">
        <p className="kicker mb-6" style={{ color: '#9A6A2A' }}>The house</p>
        <h2 className="display ed__title text-[clamp(44px,7vw,120px)] max-w-[11ch]"><Words parts={['A', 'scent', 'is', 'a', { em: 'memory', br: true }, { em: 'you' }, { em: 'choose.' }]} /></h2>
        <div className="ed__lines mt-14 grid md:grid-cols-3 gap-x-10 gap-y-8 max-w-5xl">
          <p className="text-[15px] leading-relaxed text-[#5a4a3a]">Four attars, one house. All of them oil-based and alcohol-free, so they sit close to the skin and open slowly through the day.</p>
          <p className="text-[15px] leading-relaxed text-[#5a4a3a]">Ember is where we began. Noir came from the same oud, taken further into the night. Lune and Rosa are the mornings.</p>
          <p className="text-[15px] leading-relaxed text-[#5a4a3a]">Blended and bottled in small batches in Karachi. If a batch is not right, it does not ship.</p>
        </div>
        <div className="mt-16 flex flex-wrap gap-x-12 gap-y-6">
          {[['0', '%', 'alcohol'], ['3', '', 'threads per crocus'], ['6', ' weeks', 'of resting'], ['12', ' h', 'on the skin']].map(([v, s, l]) => (
            <div key={l} className="flex items-baseline gap-3"><b className="font-serif text-[clamp(36px,4.5vw,72px)] leading-none" data-count={v} data-suffix={s}>0{s}</b><span className="text-[12px] tracking-[0.2em] uppercase text-[#9A6A2A] font-semibold">{l}</span></div>
          ))}
        </div>
      </div>

      <div className="hs" ref={hs} id="collection">
        <div className="hs__head">
          <span className="kicker">The collection</span>
          <span className="hs__index"><b>01</b> / 04</span>
        </div>
        <div className="hs__track">
          {SCENTS.map((s, i) => (
            <article className="hs__panel" key={s.id}>
              <div className="hs__name display">{s.name.toUpperCase()}</div>
              <div className="hs__img"><img src={`${M}/${s.img}.jpg`} alt={`RAVVA ${s.name}`} loading="lazy" /></div>
              <div className="hs__body">
                <p className="kicker">{s.char}</p>
                <h3 className="display hs__title">{s.name}<em>.</em></h3>
                <ul className="hs__notes">
                  {s.notes.split(' · ').map((n, k) => <li key={k}><b>{['Top', 'Heart', 'Base'][k]}</b><span>{n}</span></li>)}
                </ul>
                <div className="hs__row">
                  <span className="hs__price">Rs {s.price.toLocaleString()} <small>50 ml</small></span>
                  <button className="btn btn--ember magnet" onClick={() => onAdd(1)}>Add to bag</button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ---------- closing + footer ---------- */

function Closing() {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const ctx = gsap.context(() => {
      gsap.fromTo('.close__img', { scale: 1.2 }, { scale: 1, ease: 'none', scrollTrigger: { trigger: ref.current, start: 'top bottom', end: 'bottom top', scrub: true } })
      gsap.fromTo('.close__title .word > span', { yPercent: 110, y: 0 }, { yPercent: 0, y: 0, duration: 1.1, ease: 'power4.out', stagger: 0.07, scrollTrigger: { trigger: ref.current, start: 'top 55%', once: true } })
      gsap.fromTo('.close__sub, .close__cta', { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.9, ease: 'power2.out', stagger: 0.12, scrollTrigger: { trigger: ref.current, start: 'top 50%', once: true } })
    }, ref)
    return () => ctx.revert()
  }, [])
  return (
    <section className="close" ref={ref}>
      <img className="close__img" src={`${M}/family-dark.jpg`} alt="The RAVVA collection in golden light" loading="lazy" />
      <div className="close__shade" />
      <div className="close__inner">
        <p className="kicker close__sub">Begin here</p>
        <h2 className="display close__title"><Words parts={['Start', 'with', { em: 'Ember.' }]} /></h2>
        <p className="close__sub close__lede">One bottle, one story. If it is not yours after thirty days, send it back, even opened.</p>
        <div className="close__cta"><a className="btn btn--ember magnet" href="#shop">Shop Ember</a><a className="close__link" href="#story">Watch the story again</a></div>
      </div>
    </section>
  )
}

function Footer() {
  return (
    <footer className="footer px-[var(--gutter)] pt-[clamp(72px,10vh,120px)] pb-7">
      <div className="relative text-center">
        <a className="footer__mark" href="#top" aria-label="RAVVA home">R A V V A</a>
        <p className="mt-5 text-sm text-smoke">Pure attar · alcohol-free · Karachi</p>
      </div>
      <div className="relative mt-[clamp(48px,7vh,80px)] grid grid-cols-2 md:grid-cols-4 gap-8 max-w-5xl mx-auto">
        <div className="footer__col"><h4>Shop</h4><a href="#shop">Ember</a><a href="#collection">Noir</a><a href="#collection">Lune</a><a href="#collection">Rosa</a></div>
        <div className="footer__col"><h4>House</h4><a href="#story">The story</a><a href="#collection">The collection</a><a href="#top">Journal</a></div>
        <div className="footer__col"><h4>Help</h4><a href="#shop">How to wear attar</a><a href="#shop">Delivery and returns</a><a href="mailto:hello@ravva.pk">hello@ravva.pk</a></div>
        <div className="footer__col col-span-2 md:col-span-1">
          <h4>New batches</h4>
          <form className="footer__form" onSubmit={(e) => e.preventDefault()}><input type="email" placeholder="Email address" aria-label="Email address" /><button type="submit">Join</button></form>
        </div>
      </div>
      <div className="relative mt-[clamp(48px,7vh,80px)] pt-6 border-t border-ivory/10 flex justify-between flex-wrap gap-4 text-xs text-smoke">
        <span>© {new Date().getFullYear()} RAVVA. A concept store by <a className="text-ivory/80" href="https://syncxperts.com" target="_blank" rel="noreferrer">Syncxperts</a>.</span>
        <span>Instagram · TikTok · WhatsApp</span>
      </div>
    </footer>
  )
}

/* ---------- app ---------- */

export default function App() {
  const [count, setCount] = useState(0)
  const [progress, setProgress] = useState(0)
  const [loaded, setLoaded] = useState(false)
  const [ready, setReady] = useState(false)
  const [gone, setGone] = useState(false)
  const root = useRef(null)
  const seqs = useRef(Object.fromEntries(SEQ_KEYS.map((k) => [k, { frames: new Array(FRAMES).fill(null) }])))
  useMagnets(root)

  // loader waits for the hero video + the first chapter; the rest stream in order behind it
  useEffect(() => {
    const prog = { seq: 0, vid: 0 }
    const report = () => setProgress((prog.seq + prog.vid) / 2)
    // frames live in /media/seq/<chapter>/; tolerate a zip extracted one level too deep
    const isImg = async (u) => { try { const r = await fetch(u); return r.ok && /image\//.test(r.headers.get('content-type') || '') } catch { return false } }
    const base = async () => {
      if (await isImg(`${M}/seq/c2/001.webp`)) return `${M}/seq`
      if (await isImg(`${M}/seq/seq/c2/001.webp`)) { console.warn('RAVVA: frames found in /media/seq/seq — move c2…c7 up one level'); return `${M}/seq/seq` }
      console.error('RAVVA: no chapter frames found under /media/seq/ — extract seq.zip into public/media/'); return `${M}/seq`
    }
    let cancelled = false
    base().then(async (B) => {
      if (cancelled) return
      const first = loadSequence(`${B}/c2`, FRAMES, (v) => { prog.seq = v; report() })
      seqs.current.c2 = first
    const v = document.createElement('video'); v.src = `${M}/c1.mp4`; v.preload = 'auto'; v.muted = true
    const vidDone = new Promise((res) => { const ok = () => { prog.vid = 1; report(); res() }; v.addEventListener('canplaythrough', ok, { once: true }); setTimeout(ok, 6000) })
    v.load()
      await Promise.all([first.done, vidDone])
      setLoaded(true)
      for (const k of SEQ_KEYS.slice(1)) { const s = loadSequence(`${B}/${k}`, FRAMES); seqs.current[k] = s; await s.done }
    })
    return () => { cancelled = true }
  }, [])

  useEffect(() => { document.documentElement.classList.toggle('is-locked', !ready) }, [ready])

  const lenisRef = useRef(null)
  useEffect(() => { if (lenisRef.current) { ready ? lenisRef.current.start() : lenisRef.current.stop() } }, [ready])
  useEffect(() => {
    if (reduceMotion()) return
    const lenis = new Lenis({ lerp: 0.07, smoothWheel: true, wheelMultiplier: 0.9 })
    lenisRef.current = lenis
    lenis.stop()
    lenis.on('scroll', ScrollTrigger.update)
    const tick = (t) => lenis.raf(t * 1000)
    gsap.ticker.add(tick); gsap.ticker.lagSmoothing(0)
    const onClick = (e) => {
      const a = e.target.closest('a[href^="#"]'); if (!a) return
      const id = a.getAttribute('href'); e.preventDefault()
      if (id === '#shop') { const s = document.querySelector('.story'); lenis.scrollTo(s.offsetTop + (s.offsetHeight - window.innerHeight) * 0.965, { duration: 2 }); return }
      const el = document.querySelector(id); if (el) lenis.scrollTo(el, { offset: 0, duration: 1.4 })
    }
    document.addEventListener('click', onClick)
    const refresh = () => ScrollTrigger.refresh()
    window.addEventListener('load', refresh); document.fonts && document.fonts.ready.then(refresh)
    return () => { document.removeEventListener('click', onClick); window.removeEventListener('load', refresh); gsap.ticker.remove(tick); lenis.destroy() }
  }, [])

  return (
    <div ref={root}>
      {!gone && <Loader progress={progress} done={loaded} onGone={() => { setReady(true); setTimeout(() => setGone(true), 1400) }} />}
      <Nav count={count} />
      <main>
        <Story ready={ready} seqs={seqs} onAdd={(n) => setCount((c) => c + n)} />
        <Editorial onAdd={(n) => setCount((c) => c + n)} />
        <Closing />
      </main>
      <Footer />
    </div>
  )
}
