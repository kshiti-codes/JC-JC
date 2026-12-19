# Wedding invitation: sideways-scrolling illustrated site

A static single page (plain HTML, CSS and vanilla JS, no build step). The guest scrolls
sideways through painted scenes: a lakeside opener whose gateway doors swing open, the
invitation hall, the couple and family frames, a photo gallery, the four events, an
archway out to a lakeside mandap, and a dusk "thank you" screen.

- **Bride-side link:** `index.html`
- **Groom-side link:** `index.html#groom`. The groom is introduced first, the names are
  swapped everywhere, the Bharuch opener is used, and the two frame scenes are mirrored so
  each person keeps their own frame and photo.

## Folders

| Path | What it is | Published? |
|---|---|---|
| `site/index.html` | the whole page (styles and script inline) | yes |
| `site/img/` | WebP images used by the page | yes |
| `assets/` | the original artwork plus the spec-named scene images built from it | **no** |
| `tools/` | build and test scripts | no |

Publish only the `site/` folder (for example as the root of GitHub Pages or Netlify).

## Run it locally

```bash
cd site
python3 -m http.server 8000
# open http://localhost:8000/  and  http://localhost:8000/#groom
```

## Fill in the details

Everything you need to edit is in the `CFG` object at the top of the `<script>` in
`site/index.html`:

```js
const CFG = {
  side: 'bride',
  people: { bride: { name: 'Bride Name' }, groom: { name: 'Groom Name' } },
  cities: { bride: 'Vadodara', groom: 'Bharuch' },
  date: { text: '14 February 2027', iso: '2027-02-14' },   // iso turns on "Add to calendar"
  hashtag: '#BrideAndGroom',
  events: [ { id: 'haldi', date: '…', time: '…', venue: '…', dress: '…' }, … ],  // haldi, garba, wedding, reception
  mapQuery: 'Venue name, Vadodara',          // used by "View map" on the mandap board
  eventsUrl: '',                             // optional "All events" link in the event sheets
  contacts: [ { who: 'brideFamily', tel: '+91 …' }, { who: 'groomFamily', tel: '+91 …' } ],
  photos: { bride: 'img/photos/bride.jpg', groom: '…', brideFamily: '…', groomFamily: '…', g1: '…', …, g6: '…' }
};
```

- **Photos:** put the files in `site/img/photos/` (any name, ideally a few hundred KB each)
  and give their paths in `CFG.photos`. Empty slots show "Your photo". A filled slot
  "develops" from sepia when its scene comes into view and opens full screen on tap.
- **Text and translations:** all wording lives in the `S` dictionary right below `CFG`
  (`en`, `hi`, `gu`). The language choice is remembered on the guest's device.
- **Optional closing picture:** put `closing.jpg` in `assets/` and run
  `python3 tools/prepare_web.py`. It becomes the background of the closing screen.

> **Hindi and Gujarati text needs proofreading by a native reader.** I wrote it to be
> natural, warm and respectful, but nobody fluent has checked it.

## How the scenes were made

Of the supplied artwork, only the two openers and the hall were full 21:9 scenes. The
other scenes are composed from the painted cut-outs by `tools/compose_scenes.py`:

| Scene | Built from |
|---|---|
| `opener.jpg` | `1723238A-….png` (Vadodara: Laxmi Vilas Palace, Shiva statue, gateway) |
| `opener-groom.jpg` | `24F3837E-….png` (Bharuch: Golden Bridge, ghat, fort, banyan island) |
| `scene2.png` invitation hall | `…421f5009….jpeg`; the lake painting inside the centre frame is replaced with blank parchment |
| `scene3.png` couple frames | two jharokha windows (`…246d7ea7….png`, one mirrored) on a painted wall |
| `scene4.png` family frames | two hanging scrolls (`…b36eabfe….png`); their cream panels become the photo windows |
| `scene5.png` gallery | a marigold rope stamped from flowers on the decoration sheet (`…58fc7029….png`) and six polaroids |
| `scene6.png` events | four curtained arches (`…6e951770….png`) holding the haldi, baraat, fire-pavilion and seated-couple vignettes; the ribbon banners (`ribbon.png`) are placed by the page so they can unfurl |
| `exit.png` | the archway with the palace view (`…bf0f3f78….jpeg`) |
| `mandap.png` | the Golden Bridge (groom opener) + the lakeside fire pavilion (`…23d88ac8….jpeg`) + Laxmi Vilas (bride opener) + the seated guests (`…94eb2c13….png`) + a small easel board |

Photo windows are painted pure green in these PNGs. `tools/prepare_web.py` finds them with
OpenCV and makes them transparent, so the photos show through the painted openings.

## Rebuild after changing artwork

```bash
pip install opencv-python-headless numpy pillow
python3 tools/compose_scenes.py   # assets/*.png and tools/compose_meta.json
python3 tools/prepare_web.py      # site/img/*.webp, door leaves, couple sprite, layout -> index.html
```

`prepare_web.py` writes check overlays to `tools/check/` (door outlines, photo-window
rectangles, couple cut-out). Look at them after changing artwork. The door outline is
hand-traced in `DOORS` and the couple outline in `COUPLE_POLY`.

## Screenshot test

```bash
node tools/screens.js              # 1440x810, 844x390 and 390x844 -> tools/shots/
GROOM=1 node tools/screens.js      # the #groom link
SIZES=1440x810 node tools/screens.js
```

It serves `site/`, steps through the cover, the opener, the door at q = 0.30, 0.40, 0.62
and 0.85, the start of every scene, the middle of every join, the mandap and the closing
screen. It also opens an event sheet and switches languages, and prints any console error.
It needs Node with Playwright and Chromium.
