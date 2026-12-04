# RAVVA Attar — origin-story scroll site

Vite + React + Tailwind + GSAP ScrollTrigger + Lenis. Portfolio concept by Syncxperts. Modelled on the
wearebrand "Terra Noir" reel: full-bleed video chapters, one headline per chapter, whip cuts between them.

## Run
    npm install
    npm run dev        # http://localhost:5173
    npm run build && npm run preview   # judge motion here, not in dev (StrictMode double-runs effects)

## How it works
One sticky stage inside an 1150vh scroller (`.story`). Master progress 0..1:

    0.00–0.13  hero       c1 loop (bottle + smoke)
    0.13–0.26  saffron    c2
    0.26–0.39  rose       c3
    0.39–0.52  oud        c4
    0.52–0.65  still      c5
    0.65–0.78  resting    c6
    0.78–0.92  reveal     c7 as 119 webp frames scrubbed on canvas (still → bottle)
    0.92–1.00  product UI holds on the final frame

Chapters are normal playing videos (only the one on screen plays). The cut between chapters is a whip:
the outgoing layer scales 1→1.6 with blur and fades while the incoming one does the reverse, scrubbed
over ±2.2% of progress around each boundary (`WHIP` in App.jsx). Captions are time-based players
triggered by thresholds (`CAPS`), so text never stutters with the wheel.

## Files
    src/App.jsx        loader, nav, Story stage, Editorial (collection), Closing, Footer
    src/index.css      Tailwind + tokens + the few things Tailwind can't express cleanly
    src/sequence.js    frame loading / cover-fit drawing
    tailwind.config.js palette: ground #09080A, panel #141215, ivory #F2ECE4, smoke #A69F98, ember #D4A35A
    public/media/      c1–c6.mp4 loops (cropped to top-left 90%, audio stripped), seq/c7 frames, product + ingredient jpgs

## Regenerating media
    ffmpeg -i CLIP.mp4 -vf "crop=1728:972:0:0,scale=1600:900" -an -c:v libx264 -crf 22 public/media/cX.mp4
    ffmpeg -i C7.mp4 -vf "crop=1728:972:0:0,fps=15,scale=1440:810" -c:v libwebp -quality 74 public/media/seq/c7/%03d.webp

## Notes
- Copy is halal-safe by design: "pure attar · alcohol-free", no people beyond hands, no wine/intoxication words.
- "Add to bag" only updates the counter.
- Scents and prices live in `SCENTS` and the product block in App.jsx.
