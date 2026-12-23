'use strict';

const canvas = document.getElementById('sage-stage');
const ctx = canvas.getContext('2d');
const guide = document.querySelector('.guide');
const choices = [...document.querySelectorAll('[data-scene]')];
const motionButton = document.getElementById('motion-toggle');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const stageWidth = 640;
const stageHeight = 384;
const riderHeight = 88;
const spriteLayer = document.createElement('canvas');
spriteLayer.width = 208;
spriteLayer.height = 144;
const spriteCtx = spriteLayer.getContext('2d');
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function ease(time, start, end) {
    const progress = clamp((time - start) / (end - start), 0, 1);
    return progress * progress * progress * (progress * (progress * 6 - 15) + 10);
}

const scenes = {
    glide: {
        title: 'Glide In',
        description: 'Sage glides in on her broom, slows down, and floats into place.',
        still: 3.25,
        duration: 5.5,
        position(time) {
            const arrival = ease(time, 0, 2.8);
            return {
                x: 126 + 205 * arrival - 11 * ease(time, 2.5, 3.6),
                y: 245 - 41 * arrival + 6 * ease(time, 2.6, 3.8)
            };
        }
    },
    bank: {
        title: 'Bank & Settle',
        description: 'Sage dips, banks through a wide arc, and levels out.',
        still: 2.4,
        duration: 6,
        position(time) {
            const sweep = ease(time, .1, 3.7);
            return {
                x: 138 + 192 * sweep - 10 * ease(time, 3.5, 4.6),
                y: 210 + 61 * ease(time, .12, 1.76) - 70 * ease(time, 1.68, 3.7) + 9 * ease(time, 3.48, 4.62)
            };
        }
    },
    hover: {
        title: 'Hover & Lift',
        description: 'Sage floats, dips before a small lift, then settles gently back.',
        still: 2.75,
        duration: 6.3,
        position(time) {
            return {
                x: 294 + 31 * ease(time, 1.4, 3.35) - 5 * ease(time, 3.35, 4.7),
                y: 213 + 17 * ease(time, .55, 1.48) - 79 * ease(time, 1.45, 3.08) + 62 * ease(time, 3, 5.05)
            };
        }
    }
};

let scene = scenes.glide;
let sprites = null;
let elapsed = 0;
let lastTime = null;
let frame = null;
let playing = !reducedMotion.matches;
let inView = true;

async function prepareSprite(source) {
    const image = new Image();
    image.src = source;
    await image.decode();

    // Both original images use the same rider-height and upper-body anchor.
    const crop = document.createElement('canvas');
    const w = crop.width = image.naturalWidth;
    const h = crop.height = image.naturalHeight;
    const cropCtx = crop.getContext('2d', { willReadFrequently: true });
    cropCtx.drawImage(image, 0, 0);
    const { data } = cropCtx.getImageData(0, 0, w, h);
    let top = h, bottom = 0, left = w, right = 0;
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            if (data[(y * w + x) * 4 + 3] < 140) continue;
            top = Math.min(top, y);
            bottom = Math.max(bottom, y);
            left = Math.min(left, x);
            right = Math.max(right, x);
        }
    }

    let weight = 0;
    let centerSum = 0;
    for (let y = top; y < top + (bottom - top) * .52; y++) {
        for (let x = left; x <= right; x++) {
            const alpha = data[(y * w + x) * 4 + 3];
            if (alpha < 140) continue;
            weight += alpha;
            centerSum += x * alpha;
        }
    }

    const prepared = document.createElement('canvas');
    prepared.width = spriteLayer.width;
    prepared.height = spriteLayer.height;
    const height = bottom - top + 1;
    const ratio = riderHeight / height;
    const center = weight ? centerSum / weight : (left + right) / 2;
    const spriteWidth = right - left + 1;
    prepared.getContext('2d').drawImage(image, left, top, spriteWidth, height,
        prepared.width / 2 + (left - center) * ratio, (prepared.height - riderHeight) / 2,
        spriteWidth * ratio, riderHeight);
    return prepared;
}

function render() {
    ctx.setTransform(canvas.width / stageWidth, 0, 0, canvas.height / stageHeight, 0, 0);
    ctx.fillStyle = '#e7ede4';
    ctx.fillRect(0, 0, stageWidth, stageHeight);
    ctx.fillStyle = '#9eaa9b53';
    for (let x = 20; x < stageWidth; x += 20) {
        for (let y = 69; y < stageHeight - 12; y += 20) ctx.fillRect(x, y, 1.5, 1.5);
    }
    ctx.beginPath();
    ctx.ellipse(320, 221, 198, 83, -.19, 0, Math.PI * 2);
    ctx.strokeStyle = '#7c907b55';
    ctx.stroke();
    if (!sprites) return;

    const time = elapsed;
    const point = scene.position(time);
    const before = scene.position(time - .025);
    const after = scene.position(time + .025);
    const vx = (after.x - before.x) / .05;
    const vy = (after.y - before.y) / .05;
    const lean = ease(Math.hypot(vx, vy), 2, 145);
    const bob = (1 - lean * .76) * (Math.sin(time * 2.3) * 3.7 + Math.sin(time * 4.6) * .6);
    const tilt = clamp(vy / 355, -.18, .18) + (1 - lean) * Math.sin(time * 1.9) * .022;

    ctx.beginPath();
    ctx.ellipse(point.x, 327, 70, 7, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(57, 71, 57, .13)';
    ctx.fill();

    // A premultiplied blend keeps Sage fully drawn as she leans and relaxes.
    spriteCtx.clearRect(0, 0, spriteLayer.width, spriteLayer.height);
    spriteCtx.globalCompositeOperation = 'lighter';
    spriteCtx.globalAlpha = 1 - lean;
    spriteCtx.drawImage(sprites[0], 0, 0);
    spriteCtx.globalAlpha = lean;
    spriteCtx.drawImage(sprites[1], 0, 0);
    spriteCtx.globalAlpha = 1;
    spriteCtx.globalCompositeOperation = 'source-over';

    ctx.save();
    ctx.translate(point.x, point.y + bob);
    ctx.rotate(tilt);
    ctx.drawImage(spriteLayer, -spriteLayer.width / 2, -spriteLayer.height / 2);
    ctx.restore();
}

function tick(now) {
    frame = null;
    if (!playing || !inView || document.hidden) return;
    if (lastTime !== null) elapsed = Math.min(scene.duration, elapsed + Math.min(.06, (now - lastTime) / 1000));
    lastTime = now;
    render();
    if (elapsed >= scene.duration) setPlaying(false);
    else frame = requestAnimationFrame(tick);
}

function syncPlayback() {
    cancelAnimationFrame(frame);
    frame = null;
    lastTime = null;
    if (sprites && playing && inView && !document.hidden) frame = requestAnimationFrame(tick);
}

function setPlaying(next) {
    playing = next;
    motionButton.textContent = playing ? 'Pause motion' : elapsed >= scene.duration ? 'Replay motion' : 'Play motion';
    syncPlayback();
}

function choose(key, updateHash = true) {
    scene = scenes[key];
    guide.dataset.active = key;
    choices.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.scene === key)));
    document.getElementById('scene-title').textContent = scene.title;
    document.getElementById('scene-description').textContent = scene.description;
    canvas.setAttribute('aria-label', scene.description);
    elapsed = reducedMotion.matches ? scene.still : 0;
    if (updateHash) history.replaceState(null, '', '#' + key);
    render();
    setPlaying(!reducedMotion.matches);
}

function resize() {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(stageWidth * ratio);
    canvas.height = Math.round(stageHeight * ratio);
    render();
}

function selectHash() {
    const aliases = { starmap: 'glide', paper: 'bank', portal: 'hover' };
    const hash = location.hash.slice(1);
    const key = Object.hasOwn(aliases, hash) ? aliases[hash] : hash;
    choose(Object.hasOwn(scenes, key) ? key : 'glide', false);
}

choices.forEach(button => button.addEventListener('click', () => choose(button.dataset.scene)));
window.addEventListener('hashchange', selectHash);
window.addEventListener('resize', resize);
motionButton.addEventListener('click', () => {
    if (elapsed >= scene.duration) elapsed = 0;
    setPlaying(!playing);
});
document.getElementById('scene-action').addEventListener('click', () => {
    elapsed = 0;
    document.getElementById('scene-status').textContent = 'Playing ' + scene.title + '.';
    setPlaying(true);
});
reducedMotion.addEventListener('change', selectHash);
document.addEventListener('visibilitychange', syncPlayback);
if (typeof IntersectionObserver !== 'undefined') {
    const observer = new IntersectionObserver(([entry]) => {
        inView = entry.isIntersecting;
        syncPlayback();
    });
    observer.observe(canvas);
}
selectHash();
resize();
Promise.all([prepareSprite('sage-hover.png'), prepareSprite('sage-flight.png')]).then(images => {
    sprites = images;
    render();
    syncPlayback();
}).catch(() => {
    document.getElementById('scene-status').textContent = 'The Sage artwork did not load. Refresh the preview to try again.';
});
