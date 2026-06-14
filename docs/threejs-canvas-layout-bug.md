# Bug: Three.js canvas not filling game area

**Status:** Fixed (2026-06-14)  
**Date:** 2026-06-13  
**Symptom:** Three.js 3D scene (stars, player ship, enemies) renders in a tiny box in the center of the screen instead of filling the full game viewport. The scattered stars visible on the full screen are the CSS `.bg-stars` div, NOT Three.js.

---

## Observed behaviour

Screenshot shows:
- Full dark screen with star-like dots → these are `.bg-stars` (CSS, `position: fixed; inset: 0`)
- Tiny box in center (~100×40px) → the actual game canvas / HUD elements
- Three.js scene: not visible at all, or rendered at near-zero size

---

## Root cause — layout collapse

### Step 1: Canvas intrinsic vs display size

`main.js → resizeCanvas()` always sets:
```js
canvas.width  = 360;   // intrinsic resolution (hardcoded)
canvas.height = 640;   // intrinsic resolution (hardcoded)
canvas.style.width  = `${w}px`;  // CSS display size (responsive, e.g. 450px)
canvas.style.height = `${h}px`;  // CSS display size (responsive, e.g. 800px)
```

The canvas renders at 360×640 internal pixels, displayed at w×h CSS pixels.

### Step 2: Our CSS broke the layout

We added to `ui.css`:
```css
#game-canvas {
  opacity: 0;
  position: absolute;   /* ← THIS IS THE BUG */
  top: 0; left: 0;
  ...
}
```

The HTML structure is:
```html
<div class="canvas-frame relative">         ← position: relative
  <canvas id="game-canvas" ...></canvas>   ← now position: absolute
</div>
```

**`position: absolute` removes an element from normal flow.** The `canvas-frame` div has only one child — the game canvas — and it's now absolutely positioned. The canvas-frame **collapses to 0 height** (no normal-flow children to give it size).

### Step 3: Three.js container inherits zero height

```css
#three-canvas-container {
  position: absolute;
  top: 0; left: 0;
  width: 100%;    /* 100% of canvas-frame width */
  height: 100%;   /* 100% of canvas-frame height = 100% of 0 = 0 */
}
```

The Three.js canvas sits inside a `height: 0` container. `renderer.setSize(360, 640)` sets inline `style.height: 640px`, but because the container is 0-height and overflow:hidden, nothing renders visibly.

### Step 4: Stars visible are CSS, not Three.js

The stars across the full screen come from:
```html
<div class="fixed inset-0 bg-stars pointer-events-none" aria-hidden="true"></div>
```
This is a `position: fixed; inset: 0` CSS div with a star background — completely independent of Three.js.

---

## Evidence

| Signal | Source |
|--------|--------|
| Stars fill full screen | `.bg-stars` CSS div (fixed, inset:0) — confirmed present in HTML |
| Tiny game box in center | Game canvas (opacity:0 not working or canvas still showing) + HUD HTML elements |
| "HIT+" / "Untouched FAILED" visible | HTML overlay elements (`#nice-feedback`, score banners) positioned relative to game canvas |
| No Three.js entities visible | Three.js canvas renders at height≈0 due to collapsed canvas-frame |

---

## What needs to change

The Three.js canvas must be positioned relative to the **viewport** (or the game's display container), not relative to the canvas-frame which collapses when its child is removed from flow.

### Option A — fix the canvas-frame collapse

Give the `canvas-frame` an explicit size that matches the game canvas display size:

```js
// In main.js resizeCanvas(), after setting canvas dimensions:
canvas.parentElement.style.width  = `${Math.round(w)}px`;
canvas.parentElement.style.height = `${Math.round(h)}px`;
```

And keep `#game-canvas { position: absolute }`. The canvas-frame is now explicitly sized.

### Option B — remove `position: absolute` from game-canvas

Keep the game-canvas in normal flow (it sizes the canvas-frame). Instead make the Three.js canvas `position: absolute` within that already-sized frame:

```css
/* Remove from game-canvas: */
#game-canvas { opacity: 0; /* remove position:absolute */ }

/* Three.js canvas already inside position:absolute container — fine */
```

### Option C — append Three.js canvas to `document.body` or the outer game container instead of `gameCanvas.parentElement`

Use `position: fixed; inset: 0` on the Three.js container so it always fills the viewport, independent of the canvas-frame layout.

---

## Recommended fix: Option A

It's the smallest change (one line in `resizeCanvas()`), doesn't change DOM structure, and is correct — the canvas-frame should always match the game canvas display size.

```js
// main.js resizeCanvas() — add after setting canvas style dimensions:
const frame = canvas.parentElement;
if (frame) {
  frame.style.width  = `${Math.round(w)}px`;
  frame.style.height = `${Math.round(h)}px`;
}
```

---

## Affected files

- `js/main.js` — `resizeCanvas()` needs canvas-frame sizing (Option A fix)
- `css/ui.css` — `#game-canvas { position: absolute }` caused the collapse
- `js/three/renderer3d.js` — canvas insertion point may need to change (Option C)

---

## ✅ Resolution (2026-06-14)

Option A (sizing `.canvas-frame` from JS in `resizeCanvas()`) **did** fix the frame
collapse — Playwright confirmed the frame measured 405×720 / 480×853 correctly.
But two problems remained, which is why the user still reported a "tiny" window:

1. **Fragility / cache.** The layout only held because `resizeCanvas()` ran and set
   explicit inline px on `.canvas-frame`. With `#game-canvas { position: absolute }`
   the frame has no in-flow child, so any stale/cached/uninitialized JS state
   re-collapses it. Option A treated the symptom, not the structural cause.
2. **Arbitrary size caps.** `resizeCanvas()` capped the play area at `480px` wide /
   `854px` tall. On a 1920×1080 desktop the game was a narrow 480×853 strip using
   only ~79% of the height — *this* is what reads as "tiny/small on screen".

### What actually fixed it

**1. Structural fix (Option B) — `css/ui.css`:**
`#game-canvas` is now `position: relative` (kept `opacity: 0`, `z-index: 1`). It
stays in normal flow and **intrinsically sizes `.canvas-frame`**, so the frame can
never collapse to ~0 — independent of JS timing or browser cache. The Three.js
`#three-canvas-container` remains `position: absolute` filling the frame
(`width/height: 100%`), with its WebGL canvas stretched via `width/height: 100% !important`.

**2. Sizing fix — `js/main.js` `resizeCanvas()`:**
Drive sizing from available **height** (the binding dimension for a 9:16 game on a
landscape desktop) and raise caps: `maxW = min(innerWidth-16, 560)`,
`maxH = innerHeight - 72`. The game now fills the full screen height.

### Verification (Playwright, fresh no-cache load)

| Viewport | Before (frame) | After (frame) | After WebGL canvas rect |
|----------|----------------|---------------|--------------------------|
| 1280×800 | 405×720 | **410×728** | 410×728 (fills frame) |
| 1920×1080 | 480×853 (79% h) | **560×996 (92% h)** | 560×996 (fills frame) |

Robustness test: after clearing the inline size off `.canvas-frame` at runtime
(simulating stale/absent JS), the frame **held 564×1050** — no collapse. With the
old `position: absolute` it would have dropped to ~0.

A portrait 9:16 game is inherently letterboxed on a 16:9 monitor; the fix maximizes
the play area within that constraint rather than leaving a small fixed-width strip.

### Could an automated agent detect this?

Partially. The Playwright agent reads `window.__SKY_FORCE__.getState()` which only
exposes the **internal** canvas buffer (360×640) — it has no visibility into the CSS
display rect, the frame size, or the on-screen proportion, so it could not flag
"the window is small". Detecting this requires DOM `getBoundingClientRect()` checks
(frame/container/WebGL canvas all non-collapsed and a reasonable fraction of the
viewport) plus a screenshot/visual diff. Worth adding a layout assertion to the
agent harness: fail if `.canvas-frame` height < e.g. 60% of `min(innerHeight, …)`.
