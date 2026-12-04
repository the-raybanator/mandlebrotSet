# Mandelbrot Set Explorer

A high-performance, interactive Mandelbrot set visualizer with smooth zoom capabilities to explore the infinite geometry of the Mandelbrot set.

## Features

- **Multi-sampled rendering**: Each pixel averages multiple sub-pixel coordinates (configurable 1x-4x quality) for smooth anti-aliased edges
- **Parallel computation**: Uses Web Workers to utilize all CPU cores for fast frame rendering
- **Smooth coloring**: Continuous escape-time algorithm with smooth iteration count for beautiful gradients
- **Infinite zoom**: Explore the fractal at arbitrary depths (limited only by double precision)
- **Multiple color palettes**: 8 beautiful color schemes (Classic, Fire, Ocean, Sunset, Rainbow, Grayscale, Neon, Ice)
- **Interactive controls**:
  - Drag to select zoom region
  - Scroll wheel to zoom in/out at cursor
  - Double-click to zoom in 2x
  - Pinch-to-zoom on touch devices
  - Arrow keys to pan
  - +/- keys to zoom
  - 0 to reset view
- **Save as PNG**: Export high-resolution images
- **Real-time performance**: 60fps target with adjustable quality/iterations

## Files

| File | Description |
|------|-------------|
| `standalone.html` | **Single-file version** - works directly from file:// without a server |
| `index.html` | Main HTML (requires local server for ES modules) |
| `main.js` | Main JavaScript module (ES6 modules) |

## Quick Start

### Option 1: Standalone (Recommended)
Simply open `standalone.html` in any modern browser - no server needed!

```bash
# Windows
start "C:\Users\rayyan\mandelbrot set\standalone.html"

# macOS
open "C:\Users\rayyan\mandelbrot set\standalone.html"

# Linux
xdg-open "C:\Users\rayyan\mandelbrot set\standalone.html"
```

### Option 2: Modular (Requires local server)
```bash
cd "C:\Users\rayyan\mandelbrot set"
npx serve .
# or
python -m http.server 8000
```
Then open `http://localhost:8000`

## Controls

| Action | Mouse/Keyboard |
|--------|----------------|
| Zoom in/out at cursor | Scroll wheel |
| Select zoom region | Drag with left mouse |
| Zoom in 2x at point | Double-click |
| Pan | Arrow keys |
| Zoom in/out | +/- keys |
| Reset view | 0 key / Reset button |
| Save image | S key / Save button |
| Change palette | Click palette swatches |
| Adjust iterations | Max Iterations slider |
| Adjust quality | Quality dropdown |

## Technical Details

### Multi-sampling (Anti-aliasing)
Each pixel samples a `quality × quality` grid of sub-pixel coordinates and averages the colors. This implements the requirement: *"1 pixel to have average behaviour of a few coordinates around it"*

- Quality 1: 1 sample per pixel (fastest)
- Quality 2: 4 samples per pixel (default, balanced)
- Quality 3: 9 samples per pixel (high quality)
- Quality 4: 16 samples per pixel (ultra quality)

### Smooth Coloring Algorithm
Uses the continuous iteration count formula:
```
smoothIter = iter + 1 - log(log|z|) / log(2)
```
This eliminates banding artifacts and creates smooth gradients.

### Parallel Rendering
- Divides the canvas into 128×128 pixel tiles
- Distributes tiles across Web Workers (one per CPU core)
- Uses `OffscreenCanvas` for efficient worker-to-main-thread transfer
- Transfers `ImageData` via zero-copy `postMessage` with transferable objects

### Precision Limits
- Uses JavaScript `number` (IEEE 754 double precision, ~15-17 decimal digits)
- Practical zoom limit: ~10¹⁴× before precision artifacts appear
- For deeper zoom, arbitrary-precision libraries would be needed

## Performance Tips

1. **Lower max iterations** for faster rendering at low zoom levels
2. **Reduce quality** for real-time exploration, increase for final renders
3. **Smaller window** = faster rendering
4. **Close other tabs** to free CPU cores for workers

## Browser Support

- Chrome 69+, Firefox 79+, Safari 16.4+, Edge 79+
- Requires: `OffscreenCanvas`, `Web Workers`, `transferable objects`
- Works on desktop and mobile (touch support included)

## License

MIT License - Feel free to use, modify, and distribute.