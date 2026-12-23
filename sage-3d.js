/**
 * PocketSage3D — Lightweight Monochrome 3D Female Character ("Sage")
 * Pure browser ES module (no bundler/importmap required).
 * Renders via Three.js CDN ES module with graceful WebGL / CDN / reduced-motion fallback.
 */

const THREE_CDN_URLS = [
    'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js',
    'https://unpkg.com/three@0.170.0/build/three.module.min.js',
    'https://esm.sh/three@0.170.0'
];

const STATE_ALIASES = {
    idle: 'idle',
    welcome: 'welcome',
    follow: 'following',
    following: 'following',
    walk: 'walking',
    walking: 'walking',
    listen: 'listening',
    listening: 'listening',
    think: 'thinking',
    thinking: 'thinking',
    talk: 'speaking',
    speak: 'speaking',
    speaking: 'speaking',
    rest: 'resting',
    resting: 'resting',
    sleep: 'resting',
    doze: 'resting',
    dozing: 'resting',
    lost: 'lost',
    wave: 'wave',
    wake: 'wake',
    stretch: 'wake',
    celebrate: 'celebrate',
    peek: 'peek',
    curious: 'curious',
    confirm: 'confirm',
    success: 'confirm',
    happy: 'confirm',
    confused: 'confused',
    error: 'error',
    fail: 'error'
};

let threePromise = null;

function loadThree() {
    if (typeof window !== 'undefined' && window.__THREE_OVERRIDE__) {
        return Promise.resolve(window.__THREE_OVERRIDE__);
    }
    if (threePromise) return threePromise;

    threePromise = (async () => {
        let lastError = null;
        for (const url of THREE_CDN_URLS) {
            try {
                const mod = await import(/* @vite-ignore */ url);
                if (mod && mod.Scene && mod.WebGLRenderer) {
                    return mod;
                }
            } catch (err) {
                lastError = err;
            }
        }
        throw lastError || new Error('Failed to load Three.js module from CDN');
    })().catch(error => {
        threePromise = null;
        throw error;
    });

    return threePromise;
}

function normalizeState(state) {
    if (typeof state !== 'string') return 'idle';
    const key = state.trim().toLowerCase();
    return STATE_ALIASES[key] || 'idle';
}

function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
}

function damp(current, target, lambda, dt) {
    return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

function isWebGLAvailable() {
    if (typeof document === 'undefined') return false;
    try {
        const canvas = document.createElement('canvas');
        return !!(
            window.WebGLRenderingContext &&
            (canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
        );
    } catch (_) {
        return false;
    }
}

function getReducedMotionQuery() {
    if (typeof window === 'undefined' || !window.matchMedia) return null;
    return window.matchMedia('(prefers-reduced-motion: reduce)');
}

function prefersReducedMotion() {
    const mql = getReducedMotionQuery();
    return mql ? mql.matches : false;
}

function parseHexColor(hex, fallbackHex = 0x00e5ff) {
    if (typeof hex === 'number' && Number.isFinite(hex)) {
        return hex & 0xffffff;
    }
    if (typeof hex !== 'string') return fallbackHex;
    const clean = hex.trim().replace(/^#/, '');
    if (/^[0-9a-fA-F]{3}$/.test(clean)) {
        const expanded = clean.split('').map((c) => c + c).join('');
        return parseInt(expanded, 16);
    }
    if (/^[0-9a-fA-F]{6}$/.test(clean)) {
        return parseInt(clean, 16);
    }
    return fallbackHex;
}

function hexNumberToCss(num) {
    return '#' + (num & 0xffffff).toString(16).padStart(6, '0');
}

function lerpHexCss(hexA, hexB, t) {
    const u = clamp(t, 0, 1);
    const rA = (hexA >> 16) & 255;
    const gA = (hexA >> 8) & 255;
    const bA = hexA & 255;
    const rB = (hexB >> 16) & 255;
    const gB = (hexB >> 8) & 255;
    const bB = hexB & 255;
    const r = Math.round(rA + (rB - rA) * u);
    const g = Math.round(gA + (gB - gA) * u);
    const b = Math.round(bA + (bB - bA) * u);
    return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

function resolveDarkMode(themeOption) {
    if (themeOption === 'dark') return true;
    if (themeOption === 'light') return false;
    if (typeof document === 'undefined') return false;
    return (
        document.body?.classList.contains('dark-mode') ||
        document.documentElement?.classList.contains('dark-mode') ||
        false
    );
}

/**
 * Creates a crisp monochrome SVG fallback inside the wrapper when WebGL or Three.js is unavailable.
 */
function createFallbackElement(wrapper) {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 120 120');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.style.width = '100%';
    svg.style.height = '100%';
    svg.style.display = 'block';
    svg.style.pointerEvents = 'none';
    svg.style.overflow = 'visible';

    svg.innerHTML = `
        <g class="sage3d-fb-root" stroke-linecap="round" stroke-linejoin="round">
            <ellipse class="sage3d-fb-halo" cx="60" cy="40" rx="28" ry="8" fill="none" stroke="#00e5ff" stroke-opacity="0.72" stroke-width="1.8" transform="rotate(-12 60 40)"/>
            <!-- Back hair bob -->
            <path d="M36 42 C33 56 35 68 42 73 L78 73 C85 68 87 56 84 42 C82 23 38 23 36 42 Z" fill="#141414" stroke="#ffffff" stroke-width="1.5"/>
            <!-- Torso / cropped collar jacket -->
            <path d="M44 68 L76 68 L83 95 C72 99 48 99 37 95 Z" fill="#f0f0f0" stroke="#141414" stroke-width="2"/>
            <path d="M51 68 L60 77 L69 68" fill="none" stroke="#141414" stroke-width="2"/>
            <line x1="60" y1="77" x2="60" y2="96" stroke="#141414" stroke-width="1.8"/>
            <!-- Neck -->
            <rect x="55" y="59" width="10" height="10" rx="4" fill="#f5f5f5" stroke="#141414" stroke-width="1.5"/>
            <!-- Face -->
            <path d="M42 40 C42 28 78 28 78 40 C78 55 69 63 60 63 C51 63 42 55 42 40 Z" fill="#ffffff" stroke="#141414" stroke-width="2"/>
            <!-- Bangs -->
            <path d="M39 38 C42 23 78 23 81 38 C74 32 67 35 61 29 C55 36 46 33 39 38 Z" fill="#141414"/>
            <!-- Expressive eyes -->
            <g class="sage3d-fb-eyes">
                <ellipse cx="52" cy="46" rx="3.2" ry="4" fill="#111111"/>
                <circle cx="53.1" cy="44.6" r="1.1" fill="#ffffff"/>
                <ellipse cx="68" cy="46" rx="3.2" ry="4" fill="#111111"/>
                <circle cx="69.1" cy="44.6" r="1.1" fill="#ffffff"/>
            </g>
            <!-- Mouth -->
            <path class="sage3d-fb-mouth" d="M57 54 Q60 56 63 54" fill="none" stroke="#141414" stroke-width="1.8"/>
            <!-- Floating hands -->
            <circle cx="34" cy="83" r="4.5" fill="#ffffff" stroke="#141414" stroke-width="1.8"/>
            <circle cx="86" cy="83" r="4.5" fill="#ffffff" stroke="#141414" stroke-width="1.8"/>
        </g>
    `;

    wrapper.innerHTML = '';
    wrapper.appendChild(svg);
    return svg;
}

/**
 * Build the stylized monochrome 3D female character ("Sage") and return the rig + disposables.
 */
function buildSageRig(THREE) {
    const geometries = [];
    const materials = [];

    const trackGeo = (g) => {
        geometries.push(g);
        return g;
    };
    const trackMat = (m) => {
        materials.push(m);
        return m;
    };

    // ── Monochrome Palette Materials ──
    const matSkin = trackMat(new THREE.MeshStandardMaterial({
        color: 0xf7f7f7,
        roughness: 0.52,
        metalness: 0.04
    }));

    const matHair = trackMat(new THREE.MeshStandardMaterial({
        color: 0x161616,
        roughness: 0.3,
        metalness: 0.14
    }));

    const matCoat = trackMat(new THREE.MeshStandardMaterial({
        color: 0xebebeb,
        roughness: 0.62,
        metalness: 0.05
    }));

    const matInner = trackMat(new THREE.MeshStandardMaterial({
        color: 0x1e1e1e,
        roughness: 0.55,
        metalness: 0.08
    }));

    const matAccentWhite = trackMat(new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xffffff,
        emissiveIntensity: 0.18,
        roughness: 0.25,
        metalness: 0.1
    }));

    const matSelectiveTrim = trackMat(new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0x00e5ff,
        emissiveIntensity: 0.65,
        roughness: 0.22,
        metalness: 0.15
    }));

    const matEye = trackMat(new THREE.MeshStandardMaterial({
        color: 0x0b0b0b,
        roughness: 0.12,
        metalness: 0.25
    }));

    const matCatchlight = trackMat(new THREE.MeshBasicMaterial({
        color: 0xffffff
    }));

    const matMouth = trackMat(new THREE.MeshBasicMaterial({
        color: 0x161616
    }));

    const matHalo = trackMat(new THREE.MeshBasicMaterial({
        color: 0x00e5ff,
        transparent: true,
        opacity: 0.78
    }));

    const matOrbitDot = trackMat(new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0x00e5ff,
        emissiveIntensity: 0.75,
        roughness: 0.2,
        metalness: 0.2
    }));

    // Inverted-hull outlines ensure sharp silhouette on both light and dark sections
    const matOutlineDark = trackMat(new THREE.MeshBasicMaterial({
        color: 0x111111,
        side: THREE.BackSide
    }));

    const matOutlineLight = trackMat(new THREE.MeshBasicMaterial({
        color: 0xf2f2f2,
        side: THREE.BackSide,
        transparent: true,
        opacity: 0.85
    }));

    const addWithOutline = (parent, geo, mat, outlineMat, outlineScale = 1.045) => {
        const mesh = new THREE.Mesh(geo, mat);
        parent.add(mesh);
        if (outlineMat) {
            const outline = new THREE.Mesh(geo, outlineMat);
            outline.scale.setScalar(outlineScale);
            mesh.add(outline);
        }
        return mesh;
    };

    // ── Root & Rig Hierarchy ──
    const root = new THREE.Group();
    const character = new THREE.Group();
    root.add(character);

    const bodyGroup = new THREE.Group();
    bodyGroup.position.set(0, -0.18, 0);
    character.add(bodyGroup);

    // ── Feminine Torso / Cropped Tech Jacket (Lathe Profile) ──
    const torsoPoints = [
        new THREE.Vector2(0.001, -0.34),
        new THREE.Vector2(0.28, -0.34), // flared cropped hem
        new THREE.Vector2(0.25, -0.22),
        new THREE.Vector2(0.165, -0.05), // narrow waist
        new THREE.Vector2(0.21, 0.14),   // chest/ribcage
        new THREE.Vector2(0.18, 0.26),   // graceful shoulders
        new THREE.Vector2(0.085, 0.30),  // collarbone
        new THREE.Vector2(0.001, 0.30)
    ];
    const torsoGeo = trackGeo(new THREE.LatheGeometry(torsoPoints, 24));
    const torsoMesh = addWithOutline(bodyGroup, torsoGeo, matCoat, matOutlineDark, 1.05);
    torsoMesh.scale.set(1.04, 1, 0.82);

    // Dark inner turtleneck panel & center placket
    const placketGeo = trackGeo(new THREE.BoxGeometry(0.05, 0.56, 0.04));
    const placket = new THREE.Mesh(placketGeo, matInner);
    placket.position.set(0, -0.02, 0.175);
    bodyGroup.add(placket);

    // Sleek standing monochrome collar / cowl
    const collarGeo = trackGeo(new THREE.CylinderGeometry(0.135, 0.155, 0.13, 20, 1, true));
    const collar = new THREE.Mesh(collarGeo, matInner);
    collar.position.set(0, 0.32, 0);
    bodyGroup.add(collar);

    const collarRimGeo = trackGeo(new THREE.TorusGeometry(0.136, 0.014, 8, 24));
    const collarRim = new THREE.Mesh(collarRimGeo, matSelectiveTrim);
    collarRim.rotation.x = Math.PI / 2;
    collarRim.position.set(0, 0.38, 0);
    bodyGroup.add(collarRim);

    // Hem trim ring
    const hemGeo = trackGeo(new THREE.TorusGeometry(0.275, 0.015, 8, 28));
    const hem = new THREE.Mesh(hemGeo, matInner);
    hem.rotation.x = Math.PI / 2;
    hem.scale.set(1.04, 0.82, 1);
    hem.position.set(0, -0.33, 0);
    bodyGroup.add(hem);

    // ── Neck ──
    const neckGeo = trackGeo(new THREE.CylinderGeometry(0.068, 0.078, 0.16, 16));
    const neck = addWithOutline(bodyGroup, neckGeo, matSkin, matOutlineDark, 1.08);
    neck.position.set(0, 0.37, 0.01);

    // ── Lower Silhouette / Stylized Legs & Boots ──
    const legGroupL = new THREE.Group();
    const legGroupR = new THREE.Group();
    legGroupL.position.set(-0.105, -0.30, 0);
    legGroupR.position.set(0.105, -0.30, 0);
    bodyGroup.add(legGroupL, legGroupR);

    const legGeo = trackGeo(new THREE.CapsuleGeometry(0.052, 0.22, 6, 12));
    const bootCuffGeo = trackGeo(new THREE.TorusGeometry(0.056, 0.012, 6, 16));
    const soleGeo = trackGeo(new THREE.CylinderGeometry(0.058, 0.064, 0.035, 14));

    [legGroupL, legGroupR].forEach((lg) => {
        const leg = addWithOutline(lg, legGeo, matInner, matOutlineLight, 1.07);
        leg.position.set(0, -0.15, 0);
        const cuff = new THREE.Mesh(bootCuffGeo, matAccentWhite);
        cuff.rotation.x = Math.PI / 2;
        cuff.position.set(0, -0.20, 0);
        lg.add(cuff);
        const sole = new THREE.Mesh(soleGeo, matAccentWhite);
        sole.position.set(0, -0.30, 0.015);
        sole.scale.set(0.95, 1, 1.25);
        lg.add(sole);
    });

    // ── Articulated Arms + Floating Stylized Hands ──
    const armGroupL = new THREE.Group();
    const armGroupR = new THREE.Group();
    armGroupL.position.set(-0.24, 0.22, 0);
    armGroupR.position.set(0.24, 0.22, 0);
    bodyGroup.add(armGroupL, armGroupR);

    const shoulderGeo = trackGeo(new THREE.SphereGeometry(0.068, 14, 12));
    const sleeveGeo = trackGeo(new THREE.CapsuleGeometry(0.048, 0.17, 6, 12));
    const wristRingGeo = trackGeo(new THREE.TorusGeometry(0.046, 0.01, 6, 14));
    const handGeo = trackGeo(new THREE.SphereGeometry(0.056, 14, 12));
    const thumbGeo = trackGeo(new THREE.CapsuleGeometry(0.016, 0.025, 4, 8));

    const buildArm = (armGroup, sideSign) => {
        const shoulder = new THREE.Mesh(shoulderGeo, matCoat);
        armGroup.add(shoulder);

        const sleeve = addWithOutline(armGroup, sleeveGeo, matCoat, matOutlineDark, 1.07);
        sleeve.position.set(sideSign * 0.04, -0.12, 0);
        sleeve.rotation.z = sideSign * 0.22;

        const wrist = new THREE.Mesh(wristRingGeo, matInner);
        wrist.rotation.x = Math.PI / 2;
        wrist.position.set(sideSign * 0.075, -0.23, 0.02);
        armGroup.add(wrist);

        const handGroup = new THREE.Group();
        handGroup.position.set(sideSign * 0.085, -0.29, 0.03);
        armGroup.add(handGroup);

        const hand = addWithOutline(handGroup, handGeo, matSkin, matOutlineDark, 1.09);
        hand.scale.set(0.88, 1.08, 0.78);

        const thumb = new THREE.Mesh(thumbGeo, matSkin);
        thumb.position.set(-sideSign * 0.042, 0.015, 0.02);
        thumb.rotation.z = -sideSign * 0.55;
        handGroup.add(thumb);

        return handGroup;
    };

    const handL = buildArm(armGroupL, -1);
    const handR = buildArm(armGroupR, 1);

    // ── Head Group (Pivots cleanly at top of neck) ──
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.48, 0.01);
    bodyGroup.add(headGroup);

    // Sculpted feminine face/cranium via LatheGeometry (soft cheeks, tapered chin)
    const headPoints = [
        new THREE.Vector2(0.001, -0.23), // delicate chin
        new THREE.Vector2(0.11, -0.20),
        new THREE.Vector2(0.22, -0.12),  // jawline
        new THREE.Vector2(0.295, -0.01), // cheeks
        new THREE.Vector2(0.305, 0.11),  // brow
        new THREE.Vector2(0.26, 0.24),
        new THREE.Vector2(0.14, 0.32),
        new THREE.Vector2(0.001, 0.34)
    ];
    const headGeo = trackGeo(new THREE.LatheGeometry(headPoints, 28));
    const headMesh = addWithOutline(headGroup, headGeo, matSkin, matOutlineDark, 1.035);
    headMesh.position.set(0, 0.12, 0);
    headMesh.scale.set(1.02, 1.0, 0.94);

    // ── Expressive Eyes + Eyelashes + Brows + Mouth ──
    const faceRig = new THREE.Group();
    faceRig.position.set(0, 0.12, 0);
    headGroup.add(faceRig);

    const eyeSocketGeo = trackGeo(new THREE.SphereGeometry(0.056, 16, 14));
    const irisGeo = trackGeo(new THREE.SphereGeometry(0.04, 14, 12));
    const catchlightGeo = trackGeo(new THREE.SphereGeometry(0.013, 10, 8));
    const lashGeo = trackGeo(new THREE.BoxGeometry(0.115, 0.018, 0.025));
    const browGeo = trackGeo(new THREE.CapsuleGeometry(0.009, 0.072, 4, 8));

    const createEye = (sideSign) => {
        const eyePivot = new THREE.Group();
        eyePivot.position.set(sideSign * 0.115, -0.025, 0.252);
        eyePivot.rotation.y = sideSign * 0.22;
        faceRig.add(eyePivot);

        // Eyelid scale container for blinking
        const blinkGroup = new THREE.Group();
        eyePivot.add(blinkGroup);

        const scleraRim = new THREE.Mesh(eyeSocketGeo, matEye);
        scleraRim.scale.set(0.88, 1.15, 0.42);
        blinkGroup.add(scleraRim);

        // Pupil/Iris group that tracks cursor slightly inside the eye
        const pupilGroup = new THREE.Group();
        pupilGroup.position.set(0, 0, 0.016);
        blinkGroup.add(pupilGroup);

        const iris = new THREE.Mesh(irisGeo, matEye);
        iris.scale.set(0.86, 1.12, 0.35);
        pupilGroup.add(iris);

        const catchMain = new THREE.Mesh(catchlightGeo, matCatchlight);
        catchMain.position.set(0.014, 0.022, 0.016);
        pupilGroup.add(catchMain);

        const catchSub = new THREE.Mesh(catchlightGeo, matCatchlight);
        catchSub.scale.setScalar(0.5);
        catchSub.position.set(-0.012, -0.016, 0.015);
        pupilGroup.add(catchSub);

        // Winged upper eyelash for unmistakable feminine charm
        const lash = new THREE.Mesh(lashGeo, matEye);
        lash.position.set(sideSign * 0.014, 0.056, 0.018);
        lash.rotation.z = sideSign * 0.16;
        blinkGroup.add(lash);

        // Expressive eyebrow
        const brow = new THREE.Mesh(browGeo, matHair);
        brow.rotation.z = Math.PI / 2 - sideSign * 0.08;
        brow.position.set(0, 0.105, 0.032);
        eyePivot.add(brow);

        return { eyePivot, blinkGroup, pupilGroup, brow };
    };

    const eyeL = createEye(-1);
    const eyeR = createEye(1);

    // Subtle mouth / expression capsule
    const mouthGroup = new THREE.Group();
    mouthGroup.position.set(0, -0.135, 0.194);
    faceRig.add(mouthGroup);

    const mouthGeo = trackGeo(new THREE.CapsuleGeometry(0.008, 0.044, 4, 8));
    const mouthMesh = new THREE.Mesh(mouthGeo, matMouth);
    mouthMesh.rotation.z = Math.PI / 2;
    mouthGroup.add(mouthMesh);

    // ── Stylized Female Hair (Obsidian Bob + Layered Bangs + Side Locks + Ponytail) ──
    const hairGroup = new THREE.Group();
    hairGroup.position.set(0, 0.12, 0);
    headGroup.add(hairGroup);

    // Back & crown bob helmet
    const hairCrownGeo = trackGeo(new THREE.SphereGeometry(0.328, 24, 20, 0, Math.PI * 2, 0, Math.PI * 0.62));
    const hairCrown = addWithOutline(hairGroup, hairCrownGeo, matHair, matOutlineLight, 1.032);
    hairCrown.position.set(0, 0.02, -0.02);
    hairCrown.rotation.x = -0.22;

    // Sculpted back bob shell wrapping down to neck
    const hairBackGeo = trackGeo(new THREE.CylinderGeometry(0.305, 0.33, 0.36, 22, 1, false, Math.PI * 0.62, Math.PI * 0.76));
    const hairBack = addWithOutline(hairGroup, hairBackGeo, matHair, matOutlineLight, 1.03);
    hairBack.position.set(0, -0.06, -0.03);

    // Front layered asymmetric bangs
    const bangGeo = trackGeo(new THREE.ConeGeometry(0.09, 0.22, 10));
    const bangConfigs = [
        { x: -0.17, y: 0.14, z: 0.23, rx: 0.38, rz: -0.32, sx: 1.05, sy: 1.0, sz: 0.45 },
        { x: -0.06, y: 0.16, z: 0.275, rx: 0.32, rz: -0.12, sx: 1.15, sy: 0.95, sz: 0.45 },
        { x: 0.07, y: 0.16, z: 0.27, rx: 0.34, rz: 0.18, sx: 1.2, sy: 1.02, sz: 0.45 },
        { x: 0.19, y: 0.13, z: 0.22, rx: 0.4, rz: 0.36, sx: 0.95, sy: 0.96, sz: 0.45 }
    ];
    bangConfigs.forEach((b) => {
        const strand = addWithOutline(hairGroup, bangGeo, matHair, matOutlineLight, 1.06);
        strand.position.set(b.x, b.y, b.z);
        strand.rotation.set(b.rx, 0, Math.PI + b.rz);
        strand.scale.set(b.sx, b.sy, b.sz);
    });

    // Cheek-framing inward bob locks (feminine silhouette)
    const sideLockGeo = trackGeo(new THREE.CapsuleGeometry(0.056, 0.28, 6, 10));
    const sideLockL = new THREE.Group();
    const sideLockR = new THREE.Group();
    sideLockL.position.set(-0.29, 0.06, 0.08);
    sideLockR.position.set(0.29, 0.06, 0.08);
    hairGroup.add(sideLockL, sideLockR);

    const lockMeshL = addWithOutline(sideLockL, sideLockGeo, matHair, matOutlineLight, 1.05);
    lockMeshL.position.set(0.015, -0.14, 0);
    lockMeshL.rotation.z = 0.16;
    lockMeshL.scale.set(0.85, 1, 1.15);

    const lockMeshR = addWithOutline(sideLockR, sideLockGeo, matHair, matOutlineLight, 1.05);
    lockMeshR.position.set(-0.015, -0.14, 0);
    lockMeshR.rotation.z = -0.16;
    lockMeshR.scale.set(0.85, 1, 1.15);

    // High swept ponytail + crisp white geometric hair ring
    const ponytailGroup = new THREE.Group();
    ponytailGroup.position.set(0, 0.18, -0.30);
    hairGroup.add(ponytailGroup);

    const tieGeo = trackGeo(new THREE.TorusGeometry(0.062, 0.018, 8, 18));
    const hairTie = new THREE.Mesh(tieGeo, matSelectiveTrim);
    hairTie.rotation.x = Math.PI / 3;
    ponytailGroup.add(hairTie);

    const tailMainGeo = trackGeo(new THREE.ConeGeometry(0.11, 0.44, 14));
    const tailMain = addWithOutline(ponytailGroup, tailMainGeo, matHair, matOutlineLight, 1.05);
    tailMain.position.set(0, -0.18, -0.11);
    tailMain.rotation.x = -Math.PI * 0.82;
    tailMain.scale.set(0.95, 1, 0.72);

    // ── Geometric Monochrome Halo & Orbiting Dots ──
    const haloGroup = new THREE.Group();
    haloGroup.position.set(0, 0.62, -0.05);
    bodyGroup.add(haloGroup);

    const haloRingGeo = trackGeo(new THREE.TorusGeometry(0.46, 0.011, 8, 48));
    const haloRing = new THREE.Mesh(haloRingGeo, matHalo);
    haloRing.rotation.x = Math.PI * 0.44;
    haloRing.rotation.y = -0.18;
    haloGroup.add(haloRing);

    const orbitDotsGroup = new THREE.Group();
    orbitDotsGroup.position.set(0, 0.64, 0);
    bodyGroup.add(orbitDotsGroup);

    const dotGeo = trackGeo(new THREE.OctahedronGeometry(0.032, 0));
    const orbitDots = [];
    for (let i = 0; i < 3; i++) {
        const dot = new THREE.Mesh(dotGeo, matOrbitDot);
        const angle = (i / 3) * Math.PI * 2;
        dot.position.set(Math.cos(angle) * 0.48, 0, Math.sin(angle) * 0.48);
        orbitDotsGroup.add(dot);
        orbitDots.push(dot);
    }

    let baseHaloOpacity = 0.78;
    const applyTheme = (isDark) => {
        if (isDark) {
            matOutlineDark.color.setHex(0x000000);
            matOutlineLight.color.setHex(0xffffff);
            matOutlineLight.opacity = 0.9;
            baseHaloOpacity = 0.84;
        } else {
            matOutlineDark.color.setHex(0x111111);
            matOutlineLight.color.setHex(0xe0e0e0);
            matOutlineLight.opacity = 0.72;
            baseHaloOpacity = 0.74;
        }
    };

    const dispose = () => {
        for (const g of geometries) g.dispose();
        for (const m of materials) m.dispose();
    };

    return {
        root,
        character,
        bodyGroup,
        headGroup,
        faceRig,
        eyeL,
        eyeR,
        mouthGroup,
        mouthMesh,
        sideLockL,
        sideLockR,
        ponytailGroup,
        armGroupL,
        armGroupR,
        handL,
        handR,
        legGroupL,
        legGroupR,
        haloGroup,
        haloRing,
        orbitDotsGroup,
        orbitDots,
        matHalo,
        matAccentWhite,
        matSelectiveTrim,
        matOrbitDot,
        getBaseHaloOpacity: () => baseHaloOpacity,
        applyTheme,
        dispose
    };
}

/**
 * Create an interactive PocketSage3D instance inside `containerElement`.
 *
 * Poses: 'welcome' | 'idle' | 'following' | 'listening' | 'thinking' | 'speaking' | 'resting' ('dozing') | 'lost' | 'wave' | 'walking' | 'confirm' | 'confused' | 'error'
 * Emotes: 'wake' ('stretch') | 'celebrate' | 'peek' | 'curious' | 'wave' | 'confirm' | 'confused' | 'error' | 'blink'
 *
 * @param {HTMLElement} containerElement
 * @param {Object} [options]
 * @param {string} [options.initialPose='idle']
 * @param {string} [options.initialState='idle']
 * @param {string} [options.accentColor='#00E5FF']
 * @param {'auto'|'light'|'dark'} [options.theme='auto']
 * @param {number} [options.scale=1]
 * @param {boolean} [options.respectReducedMotion=true]
 * @param {boolean} [options.forceFallback=false]
 * @returns {{ setPose, setLookTarget, setVelocity, triggerEmote, setAccentColor, getAccentColor, setProximity, getProximity, getPose, setState, setCursor, triggerReaction, getState, resize, destroy }}
 */
export function create(containerElement, options = {}) {
    if (!containerElement || !(containerElement instanceof Element)) {
        throw new Error('PocketSage3D.create requires a valid DOM containerElement');
    }

    const opts = {
        initialState: 'idle',
        accentColor: '#00E5FF',
        theme: 'auto',
        scale: 1,
        respectReducedMotion: true,
        forceFallback: false,
        ...options
    };

    let destroyed = false;
    let currentState = normalizeState(opts.initialPose || opts.initialState);
    let activeReaction = null; // { type, elapsed, duration }
    let primaryAccentHex = parseHexColor(opts.accentColor, 0x00e5ff);
    let proximityTarget = null; // null or 0..1
    let proximitySmooth = 0;
    let cursorTargetX = 0;
    let cursorTargetY = 0;
    let cursorX = 0;
    let cursorY = 0;
    let velocityTargetX = 0;
    let velocityTargetY = 0;
    let velocityX = 0;
    let velocityY = 0;
    let isDark = resolveDarkMode(opts.theme);
    let isVisible = typeof document !== 'undefined' ? !document.hidden : true;
    let isInViewport = true;
    const reducedMotionQuery = getReducedMotionQuery();
    let reducedMotionActive = reducedMotionQuery ? reducedMotionQuery.matches : false;
    const isReducedMotion = () => !!(opts.respectReducedMotion && reducedMotionActive);

    // Host wrapper guarantees pointer-events: none and never mutates container layout
    const wrapper = document.createElement('div');
    wrapper.className = 'pocket-sage-3d-host';
    wrapper.setAttribute('aria-hidden', 'true');
    wrapper.style.position = 'relative';
    wrapper.style.width = '100%';
    wrapper.style.height = '100%';
    wrapper.style.pointerEvents = 'none';
    wrapper.style.userSelect = 'none';
    wrapper.style.display = 'block';
    wrapper.style.overflow = 'visible';
    containerElement.appendChild(wrapper);

    // Mount crisp monochrome fallback immediately while Three.js loads asynchronously
    let fallbackSvg = createFallbackElement(wrapper);
    let fallbackMode = true;

    let renderer = null;
    let scene = null;
    let camera = null;
    let rig = null;
    let lights = [];
    let rimLight = null;
    let accentRimLight = null;
    let colorScratch = null;
    let rimIntensitySmooth = 1.95;
    let glowIntensitySmooth = 0.72;
    let haloOpacitySmooth = 0.78;
    let rafId = null;
    let lastTime = 0;
    let elapsed = 0;

    // Natural blink & ambient idle glance timers
    let nextBlinkAt = 2.4;
    let blinkProgress = -1; // < 0 means eyes open
    let nextAmbientGlanceAt = 4.2;
    let ambientGlance = { active: false, elapsed: 0, duration: 1.5, x: 0, y: 0 };

    // Smoothed pose state
    const pose = {
        bodyY: 0,
        bodyRotX: 0,
        bodyRotY: 0,
        bodyRotZ: 0,
        headRotX: 0,
        headRotY: 0,
        headRotZ: 0,
        armLRotX: 0,
        armLRotZ: -0.15,
        armRRotX: 0,
        armRRotZ: 0.15,
        legLRotX: 0,
        legRRotX: 0,
        mouthScaleX: 1,
        mouthScaleY: 1,
        orbitSpeed: 0.7,
        orbitRadius: 0.48,
        orbitOpacity: 0.45
    };

    const updateFallbackAppearance = () => {
        if (!fallbackSvg) return;
        const effectiveState = activeReaction ? activeReaction.type : currentState;
        fallbackSvg.dataset.state = effectiveState;
        fallbackSvg.dataset.pose = effectiveState;
        fallbackSvg.dataset.reducedMotion = isReducedMotion() ? 'true' : 'false';
        const rootEl = fallbackSvg.querySelector('.sage3d-fb-root');
        if (rootEl) {
            const tx = clamp(cursorTargetX, -1, 1) * (isReducedMotion() ? 1.2 : 2.5);
            const ty = clamp(cursorTargetY, -1, 1) * (isReducedMotion() ? 0.8 : 1.8);
            const lean = (!isReducedMotion() && (effectiveState === 'following' || effectiveState === 'walking'))
                ? clamp(velocityTargetX, -1, 1) * 5
                : 0;
            rootEl.style.transform = `translate(${tx}px, ${ty}px) rotate(${lean}deg)`;
            rootEl.style.transformOrigin = '60px 75px';
        }
        const eyesEl = fallbackSvg.querySelector('.sage3d-fb-eyes');
        if (eyesEl) {
            eyesEl.style.transformOrigin = '60px 46px';
            eyesEl.style.transform = effectiveState === 'resting' ? 'scaleY(0.18)' : 'scaleY(1)';
            eyesEl.style.opacity = effectiveState === 'resting' ? '0.65' : '1';
        }
        const haloEl = fallbackSvg.querySelector('.sage3d-fb-halo');
        if (haloEl) {
            let strokeHex = hexNumberToCss(primaryAccentHex);
            let strokeOpacity = '0.78';
            if (proximityTarget !== null) {
                strokeHex = lerpHexCss(0x00e5ff, 0xffb300, proximityTarget);
                strokeOpacity = String((0.68 + proximityTarget * 0.28).toFixed(2));
            } else if (effectiveState === 'welcome') {
                strokeHex = '#ffb300';
            } else if (effectiveState === 'celebrate' || effectiveState === 'confirm') {
                strokeHex = '#00e676';
                strokeOpacity = '0.95';
            } else if (effectiveState === 'error') {
                strokeHex = '#ff5252';
            } else if (effectiveState === 'resting') {
                strokeHex = '#7c9aa3';
                strokeOpacity = '0.28';
            }
            haloEl.setAttribute('stroke', strokeHex);
            haloEl.setAttribute('stroke-opacity', strokeOpacity);
        }
    };

    const resize = () => {
        if (destroyed) return;
        const width = wrapper.clientWidth || containerElement.clientWidth || 80;
        const height = wrapper.clientHeight || containerElement.clientHeight || 80;
        if (!renderer || !camera || width <= 0 || height <= 0) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const maxDim = Math.max(width, height);
        // Keep a crisp minimum internal resolution (240px) so CSS-scaled welcome/dock transitions stay sharp without reallocating buffers
        const renderScale = maxDim < 240 ? 240 / maxDim : 1;
        const renderWidth = Math.round(width * renderScale);
        const renderHeight = Math.round(height * renderScale);

        renderer.setPixelRatio(dpr);
        renderer.setSize(renderWidth, renderHeight, false);

        const aspect = width / height;
        camera.aspect = aspect;
        camera.position.z = aspect < 1 ? 4.55 / Math.max(0.68, aspect) : 4.55;
        camera.updateProjectionMatrix();

        if (isReducedMotion()) {
            stepAnimation(0.016);
            renderer.render(scene, camera);
        } else if (isVisible && isInViewport) {
            ensureLoopRunning();
        }
    };

    const stepAnimation = (dt) => {
        const reduced = isReducedMotion();
        if (!reduced) {
            elapsed += dt;
        }

        // Smooth cursor tracking & velocity damping
        if (reduced) {
            cursorX = cursorTargetX;
            cursorY = cursorTargetY;
            velocityX = 0;
            velocityY = 0;
        } else {
            cursorX = damp(cursorX, cursorTargetX, 10, dt);
            cursorY = damp(cursorY, cursorTargetY, 10, dt);
            velocityX = damp(velocityX, velocityTargetX, 9, dt);
            velocityY = damp(velocityY, velocityTargetY, 9, dt);
        }

        // Advance active one-shot reaction
        let effectiveState = currentState;
        let reactionProgress = 0;
        if (activeReaction) {
            if (reduced) {
                activeReaction = null;
            } else {
                activeReaction.elapsed += dt;
                if (activeReaction.elapsed >= activeReaction.duration) {
                    activeReaction = null;
                } else {
                    effectiveState = activeReaction.type;
                    reactionProgress = activeReaction.elapsed / activeReaction.duration;
                }
            }
        }

        // Periodic natural eye blink (paused in resting or reduced-motion)
        let eyeScaleY = 1;
        if (effectiveState === 'resting') {
            blinkProgress = -1;
            eyeScaleY = 0.11;
        } else if (!reduced) {
            if (elapsed >= nextBlinkAt && blinkProgress < 0) {
                blinkProgress = 0;
                nextBlinkAt = elapsed + 2.6 + Math.random() * 3.0;
            }
            if (blinkProgress >= 0) {
                blinkProgress += dt * 7.2; // ~0.27s full blink
                if (blinkProgress >= 1) {
                    blinkProgress = -1;
                    eyeScaleY = 1;
                } else {
                    eyeScaleY = Math.max(0.08, Math.abs(Math.cos(blinkProgress * Math.PI)));
                }
            }
        }

        const motionAmp = reduced ? 0 : 1;

        // Subtle ambient glances when idle (disabled in reduced-motion or non-idle)
        let ambientX = 0;
        let ambientY = 0;
        if (!reduced && effectiveState === 'idle') {
            if (!ambientGlance.active && elapsed >= nextAmbientGlanceAt) {
                ambientGlance.active = true;
                ambientGlance.elapsed = 0;
                ambientGlance.duration = 1.4 + Math.random() * 0.7;
                ambientGlance.x = (Math.random() > 0.5 ? 1 : -1) * (0.12 + Math.random() * 0.14);
                ambientGlance.y = (Math.random() - 0.5) * 0.1;
                nextAmbientGlanceAt = elapsed + 5.2 + Math.random() * 4.0;
            }
            if (ambientGlance.active) {
                ambientGlance.elapsed += dt;
                if (ambientGlance.elapsed >= ambientGlance.duration) {
                    ambientGlance.active = false;
                } else {
                    const env = Math.sin((ambientGlance.elapsed / ambientGlance.duration) * Math.PI);
                    ambientX = ambientGlance.x * env;
                    ambientY = ambientGlance.y * env;
                }
            }
        } else {
            ambientGlance.active = false;
        }

        const lookX = clamp(cursorX + ambientX, -1, 1);
        const lookY = clamp(cursorY + ambientY, -1, 1);

        // Target pose parameters by state
        let tBodyY = Math.sin(elapsed * 2.0) * 0.045 * motionAmp;
        let tBodyRotX = 0;
        let tBodyRotY = lookX * 0.14;
        let tBodyRotZ = 0;
        let tHeadRotX = lookY * 0.22;
        let tHeadRotY = lookX * 0.34;
        let tHeadRotZ = 0;
        let tArmLRotX = Math.sin(elapsed * 2.0 + 0.6) * 0.06 * motionAmp;
        let tArmLRotZ = -0.15 - Math.sin(elapsed * 1.8) * 0.03 * motionAmp;
        let tArmRRotX = Math.sin(elapsed * 2.0 + 1.2) * 0.06 * motionAmp;
        let tArmRRotZ = 0.15 + Math.sin(elapsed * 1.8) * 0.03 * motionAmp;
        let tLegLRotX = 0;
        let tLegRRotX = 0;
        let tMouthScaleX = 1;
        let tMouthScaleY = 1;
        let tOrbitSpeed = reduced ? 0 : 0.65;
        let tOrbitRadius = 0.48;
        let tOrbitOpacity = 0.35;
        let tBrowL = 0.08;
        let tBrowR = -0.08;

        switch (effectiveState) {
            case 'welcome': {
                const waveOsc = Math.sin(elapsed * 6.2) * motionAmp;
                const nodOsc = Math.sin(elapsed * 3.1) * 0.05 * motionAmp;
                tBodyY = Math.sin(elapsed * 2.4) * 0.055 * motionAmp + 0.025;
                tBodyRotZ = -0.045;
                tHeadRotX = cursorY * 0.18 - 0.04 + nodOsc;
                tHeadRotY = cursorX * 0.3;
                tHeadRotZ = -0.08 + Math.sin(elapsed * 2.1) * 0.03 * motionAmp;
                tArmRRotX = -0.34;
                tArmRRotZ = 1.98 + waveOsc * 0.28;
                tArmLRotX = -0.12 + Math.sin(elapsed * 2.4) * 0.05 * motionAmp;
                tArmLRotZ = -0.22;
                tMouthScaleX = 1.28;
                tMouthScaleY = 1.28;
                tBrowL = 0.14;
                tBrowR = -0.14;
                tOrbitSpeed = reduced ? 0 : 1.35;
                tOrbitRadius = 0.52;
                tOrbitOpacity = 0.72;
                break;
            }
            case 'following': {
                const speedMag = Math.min(1, Math.hypot(velocityX, velocityY));
                const glide = elapsed * 6.4;
                tBodyY = (Math.sin(glide) * 0.045 + 0.04) * motionAmp;
                // Lean smoothly into both cursor & scroll velocity
                tBodyRotX = 0.07 + velocityY * 0.16 * motionAmp + speedMag * 0.05 * motionAmp;
                tBodyRotY = cursorX * 0.14 + velocityX * 0.18 * motionAmp;
                tBodyRotZ = -velocityX * 0.20 * motionAmp;
                tHeadRotX = cursorY * 0.18 - 0.03 + velocityY * 0.05 * motionAmp;
                tHeadRotY = cursorX * 0.32 + velocityX * 0.09 * motionAmp;
                tHeadRotZ = velocityX * 0.07 * motionAmp;
                tArmLRotX = (0.14 + Math.sin(glide) * 0.22 * speedMag) * motionAmp;
                tArmRRotX = (0.14 - Math.sin(glide) * 0.22 * speedMag) * motionAmp;
                tArmLRotZ = -0.22 - speedMag * 0.08 * motionAmp;
                tArmRRotZ = 0.22 + speedMag * 0.08 * motionAmp;
                tLegLRotX = (0.12 - Math.sin(glide) * 0.18 * speedMag) * motionAmp;
                tLegRRotX = (0.12 + Math.sin(glide) * 0.18 * speedMag) * motionAmp;
                tOrbitSpeed = reduced ? 0 : 1.15 + speedMag * 0.85;
                tOrbitOpacity = 0.55;
                break;
            }
            case 'listening': {
                tBodyY = Math.sin(elapsed * 2.0) * 0.03 * motionAmp;
                tBodyRotX = 0.10;
                tBodyRotY = cursorX * 0.14;
                tHeadRotX = cursorY * 0.16 - 0.06;
                tHeadRotY = cursorX * 0.28;
                tHeadRotZ = 0.11;
                tArmLRotX = -0.24;
                tArmLRotZ = -0.18;
                tArmRRotX = -0.24;
                tArmRRotZ = 0.18;
                tMouthScaleX = 0.92;
                tMouthScaleY = 1.05;
                tOrbitSpeed = reduced ? 0 : 1.1;
                tOrbitRadius = 0.5;
                tOrbitOpacity = 0.65;
                tBrowL = 0.15;
                tBrowR = -0.15;
                break;
            }
            case 'resting': {
                tBodyY = -0.05 + Math.sin(elapsed * 0.95) * 0.01 * motionAmp;
                tBodyRotX = 0.09;
                tBodyRotY = cursorX * 0.02;
                tHeadRotX = 0.25 + Math.sin(elapsed * 0.95) * 0.02 * motionAmp;
                tHeadRotY = cursorX * 0.04;
                tHeadRotZ = 0.07;
                tArmLRotX = 0.04;
                tArmLRotZ = -0.09;
                tArmRRotX = 0.04;
                tArmRRotZ = 0.09;
                tMouthScaleX = 0.7;
                tMouthScaleY = 0.82;
                tOrbitSpeed = reduced ? 0 : 0.1;
                tOrbitRadius = 0.42;
                tOrbitOpacity = 0.12;
                tBrowL = -0.06;
                tBrowR = 0.06;
                break;
            }
            case 'lost': {
                const scan = Math.sin(elapsed * 1.9) * 0.36 * motionAmp;
                const quizzicalTilt = reduced ? -0.18 : (-0.14 + Math.sin(elapsed * 1.25) * 0.11);
                tBodyY = Math.sin(elapsed * 1.8) * 0.04 * motionAmp;
                tBodyRotY = scan * 0.3;
                tHeadRotX = cursorY * 0.14 - 0.05;
                tHeadRotY = cursorX * 0.22 + scan;
                tHeadRotZ = quizzicalTilt;
                tArmLRotX = -0.12;
                tArmLRotZ = -0.34;
                tArmRRotX = -0.28 + Math.sin(elapsed * 1.8) * 0.08 * motionAmp;
                tArmRRotZ = 0.36;
                tMouthScaleX = 0.72;
                tMouthScaleY = 0.95;
                tBrowL = 0.18;
                tBrowR = 0.06;
                tOrbitSpeed = reduced ? 0 : 0.45;
                tOrbitOpacity = 0.45;
                break;
            }
            case 'walking': {
                const stride = elapsed * 8.2;
                tBodyY = (Math.abs(Math.sin(stride)) * 0.075 - 0.02) * motionAmp;
                tBodyRotX = 0.09 + velocityY * 0.12 * motionAmp;
                tBodyRotY = cursorX * 0.1 + (Math.sin(stride) * 0.08 + velocityX * 0.14) * motionAmp;
                tBodyRotZ = (Math.cos(stride) * 0.04 - velocityX * 0.16) * motionAmp;
                tHeadRotX = cursorY * 0.16 - 0.04;
                tHeadRotY = cursorX * 0.28 - Math.sin(stride) * 0.05 * motionAmp;
                tArmLRotX = Math.sin(stride) * 0.55 * motionAmp;
                tArmRRotX = -Math.sin(stride) * 0.55 * motionAmp;
                tArmLRotZ = -0.18;
                tArmRRotZ = 0.18;
                tLegLRotX = -Math.sin(stride) * 0.48 * motionAmp;
                tLegRRotX = Math.sin(stride) * 0.48 * motionAmp;
                tOrbitSpeed = reduced ? 0 : 1.4;
                break;
            }
            case 'thinking': {
                const chinTap = Math.sin(elapsed * 5.2) * 0.06 * motionAmp;
                tBodyY = Math.sin(elapsed * 1.6) * 0.05 * motionAmp + 0.03;
                tBodyRotY = -0.12 + cursorX * 0.08;
                tHeadRotX = -0.07 + cursorY * 0.12;
                tHeadRotY = cursorX * 0.18 - 0.1;
                tHeadRotZ = 0.19;
                // Right hand raised smoothly near chin with subtle chin-tap
                tArmRRotX = -1.28 + chinTap;
                tArmRRotZ = -0.44;
                tArmLRotX = -0.2;
                tArmLRotZ = -0.22;
                tMouthScaleX = 0.68;
                tOrbitSpeed = reduced ? 0 : 2.9;
                tOrbitRadius = 0.55;
                tOrbitOpacity = 0.96;
                tBrowL = 0.19;
                tBrowR = -0.02;
                break;
            }
            case 'speaking': {
                const talkPulse = Math.sin(elapsed * 11.5) * motionAmp;
                tBodyY = Math.sin(elapsed * 3.4) * 0.045 * motionAmp;
                tHeadRotX = cursorY * 0.16 + Math.sin(elapsed * 6.8) * 0.09 * motionAmp;
                tHeadRotY = cursorX * 0.28 + Math.sin(elapsed * 3.1) * 0.1 * motionAmp;
                tHeadRotZ = Math.sin(elapsed * 2.4) * 0.06 * motionAmp;
                tArmLRotX = -0.46 + Math.sin(elapsed * 5.2) * 0.2 * motionAmp;
                tArmLRotZ = -0.36 - Math.sin(elapsed * 4.0) * 0.12 * motionAmp;
                tArmRRotX = -0.46 + Math.cos(elapsed * 5.2) * 0.2 * motionAmp;
                tArmRRotZ = 0.36 + Math.cos(elapsed * 4.0) * 0.12 * motionAmp;
                tMouthScaleX = 0.85 + Math.abs(talkPulse) * 0.35;
                tMouthScaleY = 1.1 + Math.max(0, talkPulse) * 1.9;
                tOrbitSpeed = reduced ? 0 : 1.9;
                tOrbitRadius = 0.52;
                tOrbitOpacity = 0.78;
                break;
            }
            case 'wake': {
                if (!activeReaction || reactionProgress < 0.45) {
                    // Quick wake-up stretch
                    tBodyY = 0.08 * motionAmp;
                    tHeadRotX = -0.14;
                    tHeadRotZ = -0.06;
                    tArmLRotX = -0.3;
                    tArmLRotZ = -1.65;
                    tArmRRotX = -0.3;
                    tArmRRotZ = 1.65;
                    tMouthScaleX = 1.15;
                    tMouthScaleY = 1.3;
                } else {
                    // Friendly wave after stretch
                    const waveOsc = Math.sin(elapsed * 9.5) * motionAmp;
                    tBodyY = 0.05 * motionAmp;
                    tBodyRotZ = -0.04;
                    tHeadRotZ = -0.08;
                    tArmRRotX = -0.34;
                    tArmRRotZ = 2.05 + waveOsc * 0.3;
                    tArmLRotZ = -0.2;
                    tMouthScaleX = 1.25;
                    tMouthScaleY = 1.25;
                }
                tBrowL = 0.15;
                tBrowR = -0.15;
                tOrbitSpeed = reduced ? 0 : 2.1;
                tOrbitOpacity = 0.82;
                break;
            }
            case 'celebrate': {
                const hop = activeReaction
                    ? Math.abs(Math.sin(reactionProgress * Math.PI * 2.5)) * 0.14 * motionAmp
                    : Math.abs(Math.sin(elapsed * 7.5)) * 0.12 * motionAmp;
                const cheerOsc = Math.sin(elapsed * 11.0) * 0.26 * motionAmp;
                tBodyY = hop;
                tHeadRotX = -0.1 + Math.sin(elapsed * 9.5) * 0.12 * motionAmp;
                tHeadRotZ = -0.06;
                tArmLRotX = -0.45;
                tArmLRotZ = -1.55 - cheerOsc * 0.7;
                tArmRRotX = -0.45;
                tArmRRotZ = 2.05 + cheerOsc;
                tMouthScaleX = 1.38;
                tMouthScaleY = 1.48;
                tBrowL = 0.18;
                tBrowR = -0.18;
                tOrbitSpeed = reduced ? 0 : 4.0;
                tOrbitRadius = 0.6;
                tOrbitOpacity = 1.0;
                break;
            }
            case 'peek':
            case 'curious': {
                const dir = lookX >= 0 ? 1 : -1;
                tBodyY = Math.sin(elapsed * 2.4) * 0.03 * motionAmp;
                tBodyRotX = 0.1;
                tBodyRotZ = -dir * 0.07;
                tHeadRotX = cursorY * 0.14 - 0.04;
                tHeadRotY = lookX * 0.4;
                tHeadRotZ = -dir * 0.2;
                tArmLRotX = -0.25;
                tArmLRotZ = -0.22;
                tArmRRotX = -0.48;
                tArmRRotZ = 0.16;
                tMouthScaleX = 0.85;
                tMouthScaleY = 1.15;
                tBrowL = 0.2;
                tBrowR = -0.02;
                tOrbitSpeed = reduced ? 0 : 1.3;
                tOrbitOpacity = 0.7;
                break;
            }
            case 'wave': {
                const waveOsc = Math.sin(elapsed * 8.5) * motionAmp;
                tBodyY = Math.sin(elapsed * 2.8) * 0.05 * motionAmp;
                tBodyRotZ = -0.05;
                tHeadRotZ = -0.09;
                tArmRRotX = -0.35;
                tArmRRotZ = 2.18 + waveOsc * 0.32;
                tArmLRotZ = -0.2;
                tMouthScaleX = 1.25;
                tMouthScaleY = 1.3;
                break;
            }
            case 'confirm': {
                const bounce = Math.abs(Math.sin(elapsed * 7.0)) * motionAmp;
                tBodyY = bounce * 0.12;
                tHeadRotX = -0.08 + Math.sin(elapsed * 9.0) * 0.14 * motionAmp;
                tArmLRotX = -0.55;
                tArmLRotZ = -0.55;
                tArmRRotX = -0.55;
                tArmRRotZ = 0.55;
                tMouthScaleX = 1.35;
                tMouthScaleY = 1.45;
                tOrbitSpeed = reduced ? 0 : 3.2;
                tOrbitRadius = 0.58;
                tOrbitOpacity = 0.95;
                break;
            }
            case 'confused': {
                tHeadRotZ = -0.24;
                tHeadRotY = cursorX * 0.18 + Math.sin(elapsed * 2.2) * 0.12 * motionAmp;
                tArmLRotZ = -0.28;
                tArmRRotZ = 0.28;
                tMouthScaleX = 0.7;
                tBrowL = -0.14;
                tBrowR = -0.22;
                tOrbitSpeed = reduced ? 0 : 0.35;
                break;
            }
            case 'error': {
                const decay = activeReaction ? (1 - reactionProgress) : 0.75;
                const shake = Math.sin(elapsed * 24.0) * 0.22 * decay * motionAmp;
                tHeadRotY = shake;
                tHeadRotZ = 0.08;
                tBodyRotX = -0.05;
                tArmLRotX = 0.18;
                tArmLRotZ = -0.32;
                tArmRRotX = 0.18;
                tArmRRotZ = 0.32;
                tMouthScaleX = 0.75;
                tMouthScaleY = 0.85;
                tBrowL = -0.24;
                tBrowR = 0.24;
                tOrbitSpeed = reduced ? 0 : 0.2;
                break;
            }
            case 'idle':
            default:
                break;
        }

        // Smooth interpolation into pose (or immediate snap in reduced-motion static render)
        if (reduced) {
            pose.bodyY = tBodyY;
            pose.bodyRotX = tBodyRotX;
            pose.bodyRotY = tBodyRotY;
            pose.bodyRotZ = tBodyRotZ;
            pose.headRotX = tHeadRotX;
            pose.headRotY = tHeadRotY;
            pose.headRotZ = tHeadRotZ;
            pose.armLRotX = tArmLRotX;
            pose.armLRotZ = tArmLRotZ;
            pose.armRRotX = tArmRRotX;
            pose.armRRotZ = tArmRRotZ;
            pose.legLRotX = tLegLRotX;
            pose.legRRotX = tLegRRotX;
            pose.mouthScaleX = tMouthScaleX;
            pose.mouthScaleY = tMouthScaleY;
            pose.orbitSpeed = 0;
            pose.orbitRadius = tOrbitRadius;
            pose.orbitOpacity = tOrbitOpacity;
        } else {
            const k = 11;
            pose.bodyY = damp(pose.bodyY, tBodyY, k, dt);
            pose.bodyRotX = damp(pose.bodyRotX, tBodyRotX, k, dt);
            pose.bodyRotY = damp(pose.bodyRotY, tBodyRotY, k, dt);
            pose.bodyRotZ = damp(pose.bodyRotZ, tBodyRotZ, k, dt);
            pose.headRotX = damp(pose.headRotX, tHeadRotX, k, dt);
            pose.headRotY = damp(pose.headRotY, tHeadRotY, k, dt);
            pose.headRotZ = damp(pose.headRotZ, tHeadRotZ, k, dt);
            pose.armLRotX = damp(pose.armLRotX, tArmLRotX, k, dt);
            pose.armLRotZ = damp(pose.armLRotZ, tArmLRotZ, k, dt);
            pose.armRRotX = damp(pose.armRRotX, tArmRRotX, k, dt);
            pose.armRRotZ = damp(pose.armRRotZ, tArmRRotZ, k, dt);
            pose.legLRotX = damp(pose.legLRotX, tLegLRotX, k, dt);
            pose.legRRotX = damp(pose.legRRotX, tLegRRotX, k, dt);
            pose.mouthScaleX = damp(pose.mouthScaleX, tMouthScaleX, 14, dt);
            pose.mouthScaleY = damp(pose.mouthScaleY, tMouthScaleY, 16, dt);
            pose.orbitSpeed = damp(pose.orbitSpeed, tOrbitSpeed, 6, dt);
            pose.orbitRadius = damp(pose.orbitRadius, tOrbitRadius, 6, dt);
            pose.orbitOpacity = damp(pose.orbitOpacity, tOrbitOpacity, 6, dt);
        }

        // Apply transforms to rig
        rig.bodyGroup.position.y = -0.18 + pose.bodyY;
        rig.bodyGroup.rotation.set(pose.bodyRotX, pose.bodyRotY, pose.bodyRotZ);

        // Subtle breathing scale on torso (disabled in reduced motion)
        const breathAmp = effectiveState === 'resting' ? 0.008 : 0.015;
        const breath = 1 + Math.sin(elapsed * 2.2) * breathAmp * motionAmp;
        rig.bodyGroup.scale.set(breath, 1, breath);

        rig.headGroup.rotation.set(pose.headRotX, pose.headRotY, pose.headRotZ);

        // Hair secondary sway (lags slightly behind body/head & velocity)
        rig.ponytailGroup.rotation.x = (Math.sin(elapsed * 2.3 - 0.5) * 0.07 * motionAmp) + pose.bodyRotX * 0.6;
        rig.ponytailGroup.rotation.z = -pose.headRotZ * 0.7 - pose.headRotY * 0.25 - velocityX * 0.22 * motionAmp + Math.sin(elapsed * 2.0) * 0.04 * motionAmp;
        rig.sideLockL.rotation.z = 0.03 + Math.sin(elapsed * 2.2) * 0.025 * motionAmp - pose.headRotZ * 0.35 - velocityX * 0.08 * motionAmp;
        rig.sideLockR.rotation.z = -0.03 - Math.sin(elapsed * 2.2) * 0.025 * motionAmp - pose.headRotZ * 0.35 - velocityX * 0.08 * motionAmp;

        // Eyes: blink/rest + subtle pupil tracking
        rig.eyeL.blinkGroup.scale.y = eyeScaleY;
        rig.eyeR.blinkGroup.scale.y = eyeScaleY;
        const eyesClosed = effectiveState === 'resting';
        rig.eyeL.pupilGroup.visible = !eyesClosed;
        rig.eyeR.pupilGroup.visible = !eyesClosed;

        const pupilX = clamp(lookX * 0.012, -0.014, 0.014);
        const pupilY = clamp(-lookY * 0.01, -0.012, 0.012);
        rig.eyeL.pupilGroup.position.x = pupilX;
        rig.eyeL.pupilGroup.position.y = pupilY;
        rig.eyeR.pupilGroup.position.x = pupilX;
        rig.eyeR.pupilGroup.position.y = pupilY;

        if (reduced) {
            rig.eyeL.brow.rotation.z = Math.PI / 2 + tBrowL;
            rig.eyeR.brow.rotation.z = Math.PI / 2 + tBrowR;
        } else {
            rig.eyeL.brow.rotation.z = damp(rig.eyeL.brow.rotation.z, Math.PI / 2 + tBrowL, 12, dt);
            rig.eyeR.brow.rotation.z = damp(rig.eyeR.brow.rotation.z, Math.PI / 2 + tBrowR, 12, dt);
        }

        rig.mouthMesh.scale.set(pose.mouthScaleY, pose.mouthScaleX, 1);

        // Arms & legs
        rig.armGroupL.rotation.set(pose.armLRotX, 0, pose.armLRotZ);
        rig.armGroupR.rotation.set(pose.armRRotX, 0, pose.armRRotZ);
        rig.legGroupL.rotation.x = pose.legLRotX;
        rig.legGroupR.rotation.x = pose.legRRotX;

        // Halo & orbiting monochrome dots
        rig.haloGroup.rotation.z = Math.sin(elapsed * 1.1) * 0.08 * motionAmp - pose.headRotZ * 0.4;
        rig.haloRing.rotation.z = elapsed * pose.orbitSpeed * 0.5;

        // Selective Color Anchor: state-driven rim lights, halo, and trim glow
        if (colorScratch && rimLight && accentRimLight) {
            const cs = colorScratch;
            cs.primaryAccent.setHex(primaryAccentHex);

            let targetRimInt = 1.95;
            let targetGlowInt = 0.72;
            let targetHaloOp = rig.getBaseHaloOpacity();

            if (proximityTarget !== null) {
                proximitySmooth = reduced ? proximityTarget : damp(proximitySmooth, proximityTarget, 12, dt);
                cs.targetPrimary.lerpColors(cs.cyan, cs.amber, proximitySmooth);
                cs.targetSecondary.copy(cs.targetPrimary);
                const pulse = 1 + Math.sin(elapsed * (6 + proximitySmooth * 9)) * 0.24 * proximitySmooth * motionAmp;
                targetRimInt = (1.7 + proximitySmooth * 1.45) * pulse;
                targetGlowInt = (0.65 + proximitySmooth * 0.58) * pulse;
                targetHaloOp = clamp((0.68 + proximitySmooth * 0.28) * (0.92 + 0.12 * pulse), 0.4, 0.98);
            } else if (effectiveState === 'welcome') {
                cs.targetPrimary.copy(cs.amber);
                cs.targetSecondary.copy(cs.cyan);
                targetRimInt = 2.35;
                targetGlowInt = 0.88;
                targetHaloOp = clamp(rig.getBaseHaloOpacity() + 0.08, 0.5, 0.95);
            } else if (effectiveState === 'celebrate' || effectiveState === 'confirm') {
                cs.targetPrimary.copy(cs.emerald);
                cs.targetSecondary.copy(cs.emerald);
                targetRimInt = 2.55;
                targetGlowInt = 1.05;
                targetHaloOp = 0.95;
            } else if (effectiveState === 'error') {
                cs.targetPrimary.copy(cs.coral);
                cs.targetSecondary.copy(cs.coral);
                targetRimInt = 2.15;
                targetGlowInt = 0.82;
            } else if (effectiveState === 'confused' || effectiveState === 'lost') {
                cs.targetPrimary.lerpColors(cs.primaryAccent, cs.amber, 0.5);
                cs.targetSecondary.copy(cs.amber);
                targetRimInt = 2.0;
                targetGlowInt = 0.75;
            } else if (effectiveState === 'resting') {
                cs.targetPrimary.lerpColors(cs.primaryAccent, cs.muted, 0.72);
                cs.targetSecondary.copy(cs.muted);
                targetRimInt = 0.65;
                targetGlowInt = 0.18;
                targetHaloOp = 0.22;
            } else {
                cs.targetPrimary.copy(cs.primaryAccent);
                cs.targetSecondary.copy(cs.primaryAccent);
                if (effectiveState === 'thinking' || effectiveState === 'speaking') {
                    targetRimInt = 2.25;
                    targetGlowInt = 0.9;
                    targetHaloOp = clamp(rig.getBaseHaloOpacity() + 0.08, 0.5, 0.92);
                }
            }

            if (reduced) {
                cs.currentPrimary.copy(cs.targetPrimary);
                cs.currentSecondary.copy(cs.targetSecondary);
                rimIntensitySmooth = targetRimInt;
                glowIntensitySmooth = targetGlowInt;
                haloOpacitySmooth = targetHaloOp;
            } else {
                const cAlpha = 1 - Math.exp(-8 * dt);
                cs.currentPrimary.lerp(cs.targetPrimary, cAlpha);
                cs.currentSecondary.lerp(cs.targetSecondary, cAlpha);
                rimIntensitySmooth = damp(rimIntensitySmooth, targetRimInt, 9, dt);
                glowIntensitySmooth = damp(glowIntensitySmooth, targetGlowInt, 9, dt);
                haloOpacitySmooth = damp(haloOpacitySmooth, targetHaloOp, 9, dt);
            }

            rimLight.color.copy(cs.currentPrimary);
            rimLight.intensity = rimIntensitySmooth;
            accentRimLight.color.copy(cs.currentSecondary);
            accentRimLight.intensity = rimIntensitySmooth * 0.72;

            rig.matHalo.color.copy(cs.currentPrimary);
            rig.matHalo.opacity = haloOpacitySmooth;
            rig.matSelectiveTrim.emissive.copy(cs.currentPrimary);
            rig.matSelectiveTrim.emissiveIntensity = glowIntensitySmooth;
            rig.matOrbitDot.emissive.copy(cs.currentPrimary);
            rig.matOrbitDot.emissiveIntensity = glowIntensitySmooth * 1.1;
        } else {
            rig.matHalo.opacity = effectiveState === 'resting' ? 0.24 : rig.getBaseHaloOpacity();
        }

        if (!reduced) {
            rig.orbitDotsGroup.rotation.y += dt * (proximityTarget !== null ? (pose.orbitSpeed + proximitySmooth * 2.2) : pose.orbitSpeed);
        }
        rig.orbitDotsGroup.rotation.z = effectiveState === 'thinking' ? 0.25 : 0.08;
        rig.orbitDots.forEach((dot, idx) => {
            const a = (idx / 3) * Math.PI * 2;
            const r = proximityTarget !== null ? (pose.orbitRadius + proximitySmooth * 0.08) : pose.orbitRadius;
            dot.position.set(
                Math.cos(a) * r,
                Math.sin(elapsed * 2.4 + idx * 1.7) * 0.04 * motionAmp,
                Math.sin(a) * r
            );
            const proxBoost = proximityTarget !== null ? (1 + proximitySmooth * 0.25) : 1;
            const s = (0.7 + pose.orbitOpacity * 0.45) * proxBoost * (0.88 + 0.16 * Math.sin(elapsed * 3.5 + idx) * motionAmp);
            dot.scale.setScalar(s);
            if (!reduced) {
                dot.rotation.y += dt * 1.5;
            }
        });
    };

    const renderLoop = (now) => {
        if (destroyed) return;
        rafId = null;

        if (!isVisible || !isInViewport || !renderer || !scene || !camera) {
            return;
        }

        const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.05) : 0.016;
        lastTime = now;

        stepAnimation(dt);
        renderer.render(scene, camera);

        if (!isReducedMotion()) {
            rafId = requestAnimationFrame(renderLoop);
        }
    };

    const ensureLoopRunning = () => {
        if (destroyed || fallbackMode || !renderer) return;
        if (!isVisible || !isInViewport) return;

        if (isReducedMotion()) {
            stepAnimation(0.016);
            renderer.render(scene, camera);
            return;
        }
        if (rafId === null) {
            lastTime = performance.now();
            rafId = requestAnimationFrame(renderLoop);
        }
    };

    const stopLoop = () => {
        if (rafId !== null) {
            cancelAnimationFrame(rafId);
            rafId = null;
        }
    };

    // Observers & listeners
    const onVisibilityChange = () => {
        isVisible = !document.hidden;
        if (isVisible) {
            ensureLoopRunning();
        } else {
            stopLoop();
        }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const onReducedMotionChange = (e) => {
        reducedMotionActive = !!e.matches;
        if (fallbackMode) {
            updateFallbackAppearance();
            return;
        }
        if (isReducedMotion()) {
            stopLoop();
            if (renderer && scene && camera) {
                stepAnimation(0.016);
                renderer.render(scene, camera);
            }
        } else {
            ensureLoopRunning();
        }
    };
    if (reducedMotionQuery) {
        if (typeof reducedMotionQuery.addEventListener === 'function') {
            reducedMotionQuery.addEventListener('change', onReducedMotionChange);
        } else if (typeof reducedMotionQuery.addListener === 'function') {
            reducedMotionQuery.addListener(onReducedMotionChange);
        }
    }

    let resizeObserver = null;
    if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(() => {
            resize();
        });
        resizeObserver.observe(containerElement);
    }

    let intersectionObserver = null;
    if (typeof IntersectionObserver !== 'undefined') {
        intersectionObserver = new IntersectionObserver((entries) => {
            for (const entry of entries) {
                isInViewport = entry.isIntersecting;
            }
            if (isInViewport) {
                ensureLoopRunning();
            } else {
                stopLoop();
            }
        }, { threshold: 0 });
        intersectionObserver.observe(wrapper);
    }

    let themeObserver = null;
    if (opts.theme === 'auto' && typeof MutationObserver !== 'undefined' && document.body) {
        themeObserver = new MutationObserver(() => {
            const nextDark = resolveDarkMode('auto');
            if (nextDark !== isDark) {
                isDark = nextDark;
                if (rig) rig.applyTheme(isDark);
                if (isReducedMotion() && renderer) {
                    renderer.render(scene, camera);
                }
            }
        });
        themeObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });
        themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    }

    let canvasEvents = null;
    // Async WebGL + Three.js Initialization
    const initWebGL = async () => {
        if (opts.forceFallback || !isWebGLAvailable()) {
            return;
        }

        let THREE;
        try {
            THREE = await loadThree();
        } catch (_) {
            return; // Keep crisp SVG fallback
        }

        if (destroyed) return;

        try {
            const width = wrapper.clientWidth || containerElement.clientWidth || 80;
            const height = wrapper.clientHeight || containerElement.clientHeight || 80;

            renderer = new THREE.WebGLRenderer({
                antialias: true,
                alpha: true,
                powerPreference: 'high-performance'
            });
            renderer.setClearColor(0x000000, 0);
            renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
            renderer.setSize(width, height, false);
            if ('outputColorSpace' in renderer && THREE.SRGBColorSpace) {
                renderer.outputColorSpace = THREE.SRGBColorSpace;
            }

            const canvas = renderer.domElement;
            canvas.style.pointerEvents = 'none';
            canvas.style.display = 'block';
            canvas.style.width = '100%';
            canvas.style.height = '100%';
            canvas.setAttribute('aria-hidden', 'true');

            canvasEvents = new AbortController();
            canvas.addEventListener('webglcontextlost', (e) => {
                e.preventDefault();
                stopLoop();
                if (!destroyed && !fallbackSvg) {
                    fallbackMode = true;
                    canvas.style.display = 'none';
                    fallbackSvg = createFallbackElement(wrapper);
                    updateFallbackAppearance();
                }
            }, { signal: canvasEvents.signal });
            canvas.addEventListener('webglcontextrestored', () => {
                if (destroyed) return;
                fallbackSvg?.remove();
                fallbackSvg = null;
                fallbackMode = false;
                canvas.style.display = 'block';
                resize();
                ensureLoopRunning();
            }, { signal: canvasEvents.signal });

            scene = new THREE.Scene();
            const aspect = width > 0 && height > 0 ? width / height : 1;
            camera = new THREE.PerspectiveCamera(32, aspect, 0.1, 30);
            camera.position.set(0, 0.14, aspect < 1 ? 4.55 / Math.max(0.68, aspect) : 4.55);
            camera.lookAt(0, 0.08, 0);

            // Monochrome 3-point key/fill + dual selective-color rim lighting
            const hemi = new THREE.HemisphereLight(0xffffff, 0x3f3f3f, 1.15);
            const key = new THREE.DirectionalLight(0xffffff, 1.52);
            key.position.set(2.4, 3.8, 3.6);
            const fill = new THREE.DirectionalLight(0xe5e5e5, 0.58);
            fill.position.set(-2.6, 1.0, 2.2);

            rimLight = new THREE.DirectionalLight(primaryAccentHex, 2.05);
            rimLight.position.set(-2.5, 2.6, -3.5);
            accentRimLight = new THREE.DirectionalLight(primaryAccentHex, 1.48);
            accentRimLight.position.set(2.6, 2.0, -3.2);

            colorScratch = {
                cyan: new THREE.Color(0x00e5ff),
                amber: new THREE.Color(0xffb300),
                emerald: new THREE.Color(0x00e676),
                coral: new THREE.Color(0xff5252),
                muted: new THREE.Color(0x7c9aa3),
                primaryAccent: new THREE.Color(primaryAccentHex),
                targetPrimary: new THREE.Color(primaryAccentHex),
                targetSecondary: new THREE.Color(primaryAccentHex),
                currentPrimary: new THREE.Color(primaryAccentHex),
                currentSecondary: new THREE.Color(primaryAccentHex)
            };

            scene.add(hemi, key, fill, rimLight, accentRimLight);
            lights = [hemi, key, fill, rimLight, accentRimLight];

            rig = buildSageRig(THREE);
            rig.root.scale.setScalar(opts.scale || 1);
            rig.applyTheme(isDark);
            scene.add(rig.root);

            // Swap SVG fallback for live WebGL canvas
            wrapper.innerHTML = '';
            wrapper.appendChild(canvas);
            fallbackSvg = null;
            fallbackMode = false;

            resize();
            ensureLoopRunning();
        } catch (_) {
            // Fall back cleanly if WebGL renderer creation throws
            canvasEvents?.abort();
            if (renderer) {
                renderer.dispose();
                renderer = null;
            }
            fallbackMode = true;
            if (!fallbackSvg && !destroyed) {
                fallbackSvg = createFallbackElement(wrapper);
                updateFallbackAppearance();
            }
        }
    };

    initWebGL();

    const setPose = (poseName) => {
        if (destroyed) return;
        currentState = normalizeState(poseName);
        if (fallbackMode) {
            updateFallbackAppearance();
        } else if (isReducedMotion() && renderer) {
            stepAnimation(0.016);
            renderer.render(scene, camera);
        }
    };

    const getPose = () => (activeReaction ? activeReaction.type : currentState);

    const setLookTarget = (nx, ny) => {
        if (destroyed) return;
        if (Number.isFinite(nx)) cursorTargetX = clamp(nx, -1, 1);
        if (Number.isFinite(ny)) cursorTargetY = clamp(ny, -1, 1);
        if (fallbackMode) {
            updateFallbackAppearance();
        } else if (isReducedMotion() && renderer) {
            stepAnimation(0.016);
            renderer.render(scene, camera);
        }
    };

    const setVelocity = (vx, vy) => {
        if (destroyed) return;
        if (Number.isFinite(vx)) velocityTargetX = clamp(vx, -1, 1);
        if (Number.isFinite(vy)) velocityTargetY = clamp(vy, -1, 1);
        if (fallbackMode) {
            updateFallbackAppearance();
        }
    };

    const triggerEmote = (name, durationMs = 1100) => {
        if (destroyed) return;
        const normalized = normalizeState(name);
        if (name === 'blink') {
            if (!isReducedMotion()) {
                blinkProgress = 0;
            }
            return;
        }
        if (isReducedMotion()) {
            if (fallbackMode) {
                updateFallbackAppearance();
            } else if (renderer) {
                stepAnimation(0.016);
                renderer.render(scene, camera);
            }
            return;
        }
        activeReaction = {
            type: normalized === 'idle' ? 'confirm' : normalized,
            elapsed: 0,
            duration: Math.max(0.25, (Number(durationMs) || 1100) / 1000)
        };
        if (fallbackMode) {
            updateFallbackAppearance();
        }
    };

    const setAccentColor = (hex) => {
        if (destroyed) return;
        primaryAccentHex = parseHexColor(hex, 0x00e5ff);
        if (fallbackMode) {
            updateFallbackAppearance();
        } else if (isReducedMotion() && renderer) {
            stepAnimation(0.016);
            renderer.render(scene, camera);
        }
    };

    const getAccentColor = () => hexNumberToCss(primaryAccentHex);

    const setProximity = (value) => {
        if (destroyed) return;
        if (value === null || value === undefined || value === '' || typeof value === 'boolean' || !Number.isFinite(Number(value))) {
            proximityTarget = null;
        } else {
            proximityTarget = clamp(Number(value), 0, 1);
        }
        if (fallbackMode) {
            updateFallbackAppearance();
        } else if (isReducedMotion() && renderer) {
            stepAnimation(0.016);
            renderer.render(scene, camera);
        }
    };

    const getProximity = () => proximityTarget;

    const instance = {
        setPose,
        getPose,
        setLookTarget,
        setVelocity,
        triggerEmote,
        setAccentColor,
        getAccentColor,
        setProximity,
        getProximity,

        // Backward-compatible aliases
        setState: setPose,
        getState: getPose,
        setCursor: setLookTarget,
        triggerReaction: triggerEmote,

        resize,

        destroy() {
            if (destroyed) return;
            destroyed = true;
            stopLoop();

            document.removeEventListener('visibilitychange', onVisibilityChange);
            if (reducedMotionQuery) {
                if (typeof reducedMotionQuery.removeEventListener === 'function') {
                    reducedMotionQuery.removeEventListener('change', onReducedMotionChange);
                } else if (typeof reducedMotionQuery.removeListener === 'function') {
                    reducedMotionQuery.removeListener(onReducedMotionChange);
                }
            }
            if (resizeObserver) resizeObserver.disconnect();
            if (intersectionObserver) intersectionObserver.disconnect();
            if (themeObserver) themeObserver.disconnect();
            canvasEvents?.abort();

            if (rig) {
                rig.dispose();
                rig = null;
            }
            lights.forEach((l) => l.dispose && l.dispose());
            lights = [];
            rimLight = null;
            accentRimLight = null;
            colorScratch = null;

            if (renderer) {
                renderer.dispose();
                renderer = null;
            }
            scene = null;
            camera = null;
            fallbackSvg = null;

            if (wrapper.parentNode) {
                wrapper.parentNode.removeChild(wrapper);
            }
        }
    };

    return instance;
}

export const PocketSage3D = {
    create,
    loadThree,
    isWebGLAvailable
};

if (typeof window !== 'undefined') {
    window.PocketSage3D = PocketSage3D;
    window.dispatchEvent(new CustomEvent('pocketsage3d:ready', { detail: PocketSage3D }));
}

export default PocketSage3D;
