# Wedding invitation

Standalone version of the Framer "WeddingInvitation" page: same code and animations, our own art, no Framer needed.

- `src/content.ts`: all text, dates, colours and which picture goes with each function.
- `src/WeddingInvitation.tsx`: the invitation (gate doors, walk-through, sideways panorama, unrolling scrolls).
- `assets/`: original paintings (untouched).
- `tools/prepare_art.py`: cuts the paintings into the layers in `public/art` (lossless PNG, no resizing).

```bash
npm install
npm run dev      # local preview
npm run build    # static site in dist/ (ready for GitHub Pages, not published yet)
npm run art      # re-create public/art after changing assets (needs Pillow, numpy, scipy, opencv)
```
