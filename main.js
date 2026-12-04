// Mandelbrot Set Explorer - High-performance WebGL-style rendering with multi-sampling

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
const zoomBox = document.getElementById('zoomBox');
const loading = document.getElementById('loading');

// Color palettes
const palettes = {
    classic: [],
    fire: [],
    ocean: [],
    sunset: [],
    rainbow: [],
    grayscale: [],
    neon: [],
    ice: []
};

// Generate color palettes
function generatePalettes() {
    // Classic - smooth gradient
    for (let i = 0; i < 256; i++) {
        const t = i / 255;
        const r = Math.sin(t * Math.PI * 2) * 127 + 128;
        const g = Math.sin(t * Math.PI * 2 + 2) * 127 + 128;
        const b = Math.sin(t * Math.PI * 2 + 4) * 127 + 128;
        palettes.classic.push([r, g, b]);
    }

    // Fire
    for (let i = 0; i < 256; i++) {
        const t = i / 255;
        const r = Math.min(255, t * 255 * 1.5);
        const g = Math.min(255, Math.max(0, (t - 0.3) * 255 * 2));
        const b = Math.min(255, Math.max(0, (t - 0.7) * 255 * 3));
        palettes.fire.push([r, g, b]);
    }

    // Ocean
    for (let i = 0; i < 256; i++) {
        const t = i / 255;
        const r = Math.max(0, Math.min(255, (t - 0.5) * 200));
        const g = Math.sin(t * Math.PI * 1.5) * 100 + 100;
        const b = Math.sin(t * Math.PI * 2 + 1) * 127 + 128;
        palettes.ocean.push([r, g, b]);
    }

    // Sunset
    for (let i = 0; i < 256; i++) {
        const t = i / 255;
        const r = Math.min(255, 100 + t * 200);
        const g = Math.min(255, Math.max(0, 50 + (t - 0.2) * 300));
        const b = Math.min(255, Math.max(0, 150 + (t - 0.6) * 200));
        palettes.sunset.push([r, g, b]);
    }

    // Rainbow
    for (let i = 0; i < 256; i++) {
        const h = (i / 255) * 360;
        const s = 1, l = 0.5;
        const c = (1 - Math.abs(2 * l - 1)) * s;
        const x = c * (1 - Math.abs((h / 60) % 2 - 1));
        const m = l - c / 2;
        let r, g, b;
        if (h < 60) [r, g, b] = [c, x, 0];
        else if (h < 120) [r, g, b] = [x, c, 0];
        else if (h < 180) [r, g, b] = [0, c, x];
        else if (h < 240) [r, g, b] = [0, x, c];
        else if (h < 300) [r, g, b] = [x, 0, c];
        else [r, g, b] = [c, 0, x];
        palettes.rainbow.push([(r + m) * 255, (g + m) * 255, (b + m) * 255]);
    }

    // Grayscale
    for (let i = 0; i < 256; i++) {
        const v = i;
        palettes.grayscale.push([v, v, v]);
    }

    // Neon
    for (let i = 0; i < 256; i++) {
        const t = i / 255;
        const r = Math.sin(t * Math.PI * 4) * 127 + 128;
        const g = Math.sin(t * Math.PI * 4 + 1) * 127 + 128;
        const b = Math.sin(t * Math.PI * 4 + 2) * 127 + 128;
        palettes.neon.push([r, g, b]);
    }

    // Ice
    for (let i = 0; i < 256; i++) {
        const t = i / 255;
        const r = Math.max(0, Math.min(255, t * 200));
        const g = Math.min(255, 180 + t * 75);
        const b = 255;
        palettes.ice.push([r, g, b]);
    }
}

generatePalettes();

// View state
let state = {
    centerX: -0.5,
    centerY: 0,
    scale: 4, // Width of view in complex plane
    maxIter: 200,
    quality: 2, // Supersampling factor
    palette: 'classic',
    width: 0,
    height: 0,
    devicePixelRatio: window.devicePixelRatio || 1
};

// Zoom history for back navigation
const zoomHistory = [];
let historyIndex = -1;

// Offscreen canvas for rendering
let offscreenCanvas = null;
let offscreenCtx = null;

// Worker pool for parallel rendering
const workers = [];
const WORKER_COUNT = navigator.hardwareConcurrency || 4;
let workerCode = null;

// Initialize worker code as string (will be converted to blob URL)
function getWorkerCode() {
    return `
        // Mandelbrot worker - computes escape iterations for a tile
        self.onmessage = function(e) {
            const { tileX, tileY, tileWidth, tileHeight,
                    centerX, centerY, scale, maxIter, quality,
                    canvasWidth, canvasHeight } = e.data;

            const samples = quality * quality;
            const invQuality = 1 / quality;
            const pixelScale = scale / canvasWidth;
            const startX = centerX - scale / 2;
            const startY = centerY - scale / 2;

            const imageData = new Uint8ClampedArray(tileWidth * tileHeight * 4);
            const palette = new Float32Array(e.data.palette);

            for (let py = 0; py < tileHeight; py++) {
                const canvasY = tileY + py;
                for (let px = 0; px < tileWidth; px++) {
                    const canvasX = tileX + px;

                    let rSum = 0, gSum = 0, bSum = 0;

                    // Multi-sampling for anti-aliasing
                    for (let sy = 0; sy < quality; sy++) {
                        for (let sx = 0; sx < quality; sx++) {
                            const sampleX = canvasX + (sx + 0.5) * invQuality;
                            const sampleY = canvasY + (sy + 0.5) * invQuality;

                            const cx = startX + sampleX * pixelScale;
                            const cy = startY + sampleY * pixelScale;

                            // Mandelbrot iteration
                            let x = 0, y = 0;
                            let iter = 0;
                            for (; iter < maxIter; iter++) {
                                const x2 = x * x - y * y + cx;
                                const y2 = 2 * x * y + cy;
                                x = x2;
                                y = y2;
                                if (x * x + y * y > 4) break;
                            }

                            // Smooth coloring
                            let colorIndex;
                            if (iter === maxIter) {
                                colorIndex = 0;
                            } else {
                                const logZn = Math.log(x * x + y * y) * 0.5;
                                const nu = Math.log(logZn / Math.log(2)) / Math.log(2);
                                const smoothIter = iter + 1 - nu;
                                colorIndex = Math.floor((smoothIter / maxIter) * 255) % 256;
                            }

                            const idx = colorIndex * 3;
                            rSum += palette[idx];
                            gSum += palette[idx + 1];
                            bSum += palette[idx + 2];
                        }
                    }

                    const pixelIdx = (py * tileWidth + px) * 4;
                    imageData[pixelIdx] = rSum / samples;
                    imageData[pixelIdx + 1] = gSum / samples;
                    imageData[pixelIdx + 2] = bSum / samples;
                    imageData[pixelIdx + 3] = 255;
                }
            }

            self.postMessage({ tileX, tileY, tileWidth, tileHeight, imageData }, [imageData.buffer]);
        };
    `;
}

function initWorkers() {
    if (workerCode === null) {
        workerCode = getWorkerCode();
    }
    const blob = new Blob([workerCode], { type: 'application/javascript' });
    const workerUrl = URL.createObjectURL(blob);

    for (let i = 0; i < WORKER_COUNT; i++) {
        const worker = new Worker(workerUrl);
        workers.push({ worker, busy: false });
    }
}

function getIdleWorker() {
    return workers.find(w => !w.busy);
}

// Resize canvas to fill container
function resizeCanvas() {
    const container = canvas.parentElement;
    const rect = container.getBoundingClientRect();

    // Use CSS pixels for canvas size, scale by devicePixelRatio for quality
    const cssWidth = Math.floor(rect.width);
    const cssHeight = Math.floor(rect.height - 120); // Account for header/controls

    state.width = cssWidth;
    state.height = cssHeight;

    canvas.width = cssWidth * state.devicePixelRatio;
    canvas.height = cssHeight * state.devicePixelRatio;
    canvas.style.width = cssWidth + 'px';
    canvas.style.height = cssHeight + 'px';

    // Scale context to handle devicePixelRatio
    ctx.setTransform(state.devicePixelRatio, 0, 0, state.devicePixelRatio, 0, 0);

    // Create offscreen canvas at CSS pixel resolution
    if (!offscreenCanvas || offscreenCanvas.width !== cssWidth || offscreenCanvas.height !== cssHeight) {
        offscreenCanvas = new OffscreenCanvas(cssWidth, cssHeight);
        offscreenCtx = offscreenCanvas.getContext('2d', { alpha: false });
    }

    updateInfo();
}

// Render the Mandelbrot set using workers
async function render() {
    if (state.width === 0 || state.height === 0) return;

    loading.classList.add('active');
    const startTime = performance.now();

    // Convert palette to Float32Array for transfer
    const paletteArr = new Float32Array(palettes[state.palette].flat());

    const tileSize = 128; // 128x128 pixel tiles
    const tilesX = Math.ceil(state.width / tileSize);
    const tilesY = Math.ceil(state.height / tileSize);

    const tilePromises = [];

    for (let ty = 0; ty < tilesY; ty++) {
        for (let tx = 0; tx < tilesX; tx++) {
            const tileX = tx * tileSize;
            const tileY = ty * tileSize;
            const tileWidth = Math.min(tileSize, state.width - tileX);
            const tileHeight = Math.min(tileSize, state.height - tileY);

            tilePromises.push(renderTile(tileX, tileY, tileWidth, tileHeight, paletteArr));
        }
    }

    // Process tiles in batches to avoid overwhelming workers
    const batchSize = WORKER_COUNT * 2;
    for (let i = 0; i < tilePromises.length; i += batchSize) {
        const batch = tilePromises.slice(i, i + batchSize);
        const results = await Promise.all(batch);

        // Draw completed tiles to offscreen canvas
        for (const result of results) {
            const { tileX, tileY, tileWidth, tileHeight, imageData } = result;
            const imageDataObj = new ImageData(imageData, tileWidth, tileHeight);
            offscreenCtx.putImageData(imageDataObj, tileX, tileY);
        }
    }

    // Copy offscreen to main canvas
    ctx.drawImage(offscreenCanvas, 0, 0);

    const renderTime = performance.now() - startTime;
    document.getElementById('timeInfo').textContent = renderTime.toFixed(1) + 'ms';
    loading.classList.remove('active');
}

function renderTile(tileX, tileY, tileWidth, tileHeight, paletteArr) {
    return new Promise((resolve) => {
        const waitForWorker = () => {
            const w = getIdleWorker();
            if (w) {
                w.busy = true;
                w.worker.postMessage({
                    tileX, tileY, tileWidth, tileHeight,
                    centerX: state.centerX,
                    centerY: state.centerY,
                    scale: state.scale,
                    maxIter: state.maxIter,
                    quality: state.quality,
                    canvasWidth: state.width,
                    canvasHeight: state.height,
                    palette: paletteArr
                }, [paletteArr.buffer]);

                w.worker.onmessage = (e) => {
                    w.busy = false;
                    resolve(e.data);
                };
            } else {
                // No idle worker, wait a bit and retry
                setTimeout(waitForWorker, 1);
            }
        };
        waitForWorker();
    });
}

// Update info panel
function updateInfo() {
    document.getElementById('centerInfo').textContent =
        `(${state.centerX.toFixed(6)}, ${state.centerY.toFixed(6)})`;
    document.getElementById('zoomInfo').textContent =
        (4 / state.scale).toFixed(2) + '×';
    document.getElementById('resInfo').textContent =
        `${state.width}×${state.height}`;
}

// Add to zoom history
function addToHistory() {
    // Truncate history after current index
    zoomHistory.splice(historyIndex + 1);
    zoomHistory.push({ ...state });
    historyIndex = zoomHistory.length - 1;
    if (zoomHistory.length > 50) {
        zoomHistory.shift();
        historyIndex--;
    }
}

// Zoom to a specific region
function zoomTo(x, y, newScale) {
    // Convert screen coordinates to complex coordinates
    const pixelScale = state.scale / state.width;
    const startX = state.centerX - state.scale / 2;
    const startY = state.centerY - state.scale / 2;

    const newCenterX = startX + x * pixelScale;
    const newCenterY = startY + y * pixelScale;

    state.centerX = newCenterX;
    state.centerY = newCenterY;
    state.scale = newScale;

    addToHistory();
    render();
}

// Reset view
function resetView() {
    state.centerX = -0.5;
    state.centerY = 0;
    state.scale = 4;
    addToHistory();
    render();
}

// Save current view as PNG
function saveImage() {
    const link = document.createElement('a');
    link.download = `mandelbrot_${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
}

// Mouse interaction for zoom box
let isSelecting = false;
let selectStart = { x: 0, y: 0 };

canvas.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return; // Left click only
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * state.devicePixelRatio;
    const y = (e.clientY - rect.top) * state.devicePixelRatio;

    isSelecting = true;
    selectStart = { x, y };
    zoomBox.style.left = x + 'px';
    zoomBox.style.top = y + 'px';
    zoomBox.style.width = '0px';
    zoomBox.style.height = '0px';
    zoomBox.style.display = 'block';
});

canvas.addEventListener('mousemove', (e) => {
    if (!isSelecting) return;
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * state.devicePixelRatio;
    const y = (e.clientY - rect.top) * state.devicePixelRatio;

    const left = Math.min(selectStart.x, x);
    const top = Math.min(selectStart.y, y);
    const width = Math.abs(x - selectStart.x);
    const height = Math.abs(y - selectStart.y);

    zoomBox.style.left = left + 'px';
    zoomBox.style.top = top + 'px';
    zoomBox.style.width = width + 'px';
    zoomBox.style.height = height + 'px';
});

canvas.addEventListener('mouseup', (e) => {
    if (!isSelecting) return;
    isSelecting = false;
    zoomBox.style.display = 'none';

    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * state.devicePixelRatio;
    const y = (e.clientY - rect.top) * state.devicePixelRatio;

    const width = Math.abs(x - selectStart.x);
    const height = Math.abs(y - selectStart.y);

    if (width < 10 || height < 10) {
        // Click - zoom in 2x at point
        const clickX = Math.min(selectStart.x, x) + width / 2;
        const clickY = Math.min(selectStart.y, y) + height / 2;
        zoomTo(clickX, clickY, state.scale / 2);
    } else {
        // Drag - zoom to selection
        const centerX = Math.min(selectStart.x, x) + width / 2;
        const centerY = Math.min(selectStart.y, y) + height / 2;
        const scaleX = state.scale * (width / state.width);
        const scaleY = state.scale * (height / state.height);
        const newScale = Math.max(scaleX, scaleY);
        zoomTo(centerX, centerY, newScale);
    }
});

// Wheel zoom
canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * state.devicePixelRatio;
    const y = (e.clientY - rect.top) * state.devicePixelRatio;

    const zoomFactor = e.deltaY > 0 ? 1.5 : 1 / 1.5;
    zoomTo(x, y, state.scale * zoomFactor);
}, { passive: false });

// Double-click to zoom in
canvas.addEventListener('dblclick', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * state.devicePixelRatio;
    const y = (e.clientY - rect.top) * state.devicePixelRatio;
    zoomTo(x, y, state.scale / 2);
});

// Touch support for mobile
let lastTouchDistance = 0;
let lastTouchCenter = { x: 0, y: 0 };

canvas.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2) {
        e.preventDefault();
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const rect = canvas.getBoundingClientRect();
        const x1 = (t1.clientX - rect.left) * state.devicePixelRatio;
        const y1 = (t1.clientY - rect.top) * state.devicePixelRatio;
        const x2 = (t2.clientX - rect.left) * state.devicePixelRatio;
        const y2 = (t2.clientY - rect.top) * state.devicePixelRatio;

        lastTouchDistance = Math.hypot(x2 - x1, y2 - y1);
        lastTouchCenter = { x: (x1 + x2) / 2, y: (y1 + y2) / 2 };
    }
}, { passive: false });

canvas.addEventListener('touchmove', (e) => {
    if (e.touches.length === 2) {
        e.preventDefault();
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const rect = canvas.getBoundingClientRect();
        const x1 = (t1.clientX - rect.left) * state.devicePixelRatio;
        const y1 = (t1.clientY - rect.top) * state.devicePixelRatio;
        const x2 = (t2.clientX - rect.left) * state.devicePixelRatio;
        const y2 = (t2.clientY - rect.top) * state.devicePixelRatio;

        const distance = Math.hypot(x2 - x1, y2 - y1);
        const scaleFactor = lastTouchDistance / distance;
        zoomTo(lastTouchCenter.x, lastTouchCenter.y, state.scale * scaleFactor);

        lastTouchDistance = distance;
    }
}, { passive: false });

// UI Controls
document.getElementById('maxIter').addEventListener('input', (e) => {
    state.maxIter = parseInt(e.target.value);
    document.getElementById('maxIterValue').textContent = state.maxIter;
    render();
});

document.getElementById('quality').addEventListener('change', (e) => {
    state.quality = parseInt(e.target.value);
    render();
});

document.getElementById('resetBtn').addEventListener('click', resetView);
document.getElementById('saveBtn').addEventListener('click', saveImage);

// Palette selector
const paletteSelector = document.getElementById('paletteSelector');
Object.keys(palettes).forEach((name, i) => {
    const btn = document.createElement('button');
    btn.className = 'palette-btn' + (i === 0 ? ' active' : '');
    btn.style.background = `linear-gradient(90deg,
        rgb(${palettes[name][0].join(',')}),
        rgb(${palettes[name][64].join(',')}),
        rgb(${palettes[name][128].join(',')}),
        rgb(${palettes[name][192].join(',')}),
        rgb(${palettes[name][255].join(',')}))`;
    btn.title = name;
    btn.addEventListener('click', () => {
        state.palette = name;
        document.querySelectorAll('.palette-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        render();
    });
    paletteSelector.appendChild(btn);
});

// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;

    const panAmount = state.scale * 0.1;
    switch (e.key) {
        case 'ArrowUp':
            state.centerY -= panAmount;
            addToHistory();
            render();
            break;
        case 'ArrowDown':
            state.centerY += panAmount;
            addToHistory();
            render();
            break;
        case 'ArrowLeft':
            state.centerX -= panAmount;
            addToHistory();
            render();
            break;
        case 'ArrowRight':
            state.centerX += panAmount;
            addToHistory();
            render();
            break;
        case '+':
        case '=':
            zoomTo(state.width / 2, state.height / 2, state.scale / 1.5);
            break;
        case '-':
            zoomTo(state.width / 2, state.height / 2, state.scale * 1.5);
            break;
        case '0':
            resetView();
            break;
        case 's':
            saveImage();
            break;
    }
});

// Handle window resize
let resizeTimeout;
window.addEventListener('resize', () => {
    clearTimeout(resizeTimeout);
    resizeTimeout = setTimeout(() => {
        resizeCanvas();
        render();
    }, 100);
});

// Initialize
function init() {
    initWorkers();
    resizeCanvas();
    addToHistory();
    render();
}

// Start when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}