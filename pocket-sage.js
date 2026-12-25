/**
 * Pocket Sage — Unified Frontend Controller, Choreography FSM & Companion Suite
 * Features:
 *  - Two-stage full-screen monochrome Welcome on index.html -> smooth glide to #home-dock
 *  - Explicit FSM (WELCOME, DOCKED_HOME, FOLLOWING, DOCKED_CHAT, RESTING) + 30s Guided Tour
 *  - Single-layer fixed #sage-follower stage with rAF spring physics & velocity lean (cursor + scroll)
 *  - Expressive 3D micro-interactions (typing listen, card glance, edge peek, celebrate, 45s doze, 404 lost)
 *  - Page-aware smart prompts, linger nudges, agentic navigation, 404 rescue, Audience & Sound toggles
 *  - Inline home conversation, subpage chat, and keyboard shortcuts
 */
import PixelSage from './pixel-sage.js?v=plain-chat';
import { getSageChatPose } from './sage-chat-poses.js?v=20';
import { mountSagePerch } from './sage-perch.js?v=broom-flight';
import './sage-audio.js?v=flight-cues';

(function initPocketSageModule() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    if (window.__POCKET_SAGE_INITIALIZED__) return;
    window.__POCKET_SAGE_INITIALIZED__ = true;

    // ── Config & Storage Keys ─────────────────────────────────────────────
    const SAGE_SESSION_KEY = 'pocket_sage_session_id';
    const SAGE_HISTORY_KEY = 'pocket_sage_history_v1';
    const SAGE_RESTED_KEY = 'pocketSageRested';
    const SAGE_WELCOMED_KEY = 'pocketSageWelcomedV5';
    const SAGE_COMPANION_KEY = 'pocketSageCompanion';
    const SAGE_AUDIENCE_KEY = 'pocketSageAudience';
    const SAGE_ACCENT_UNLOCKED_KEY = 'pocketSageAccentUnlocked';
    const SAGE_ACCENT_KEY = 'pocketSageAccent';
    const SAGE_HUNT_PB_KEY = 'pocket_sage_hunt_pb_v1';
    const SAGE_HUNT_HANDLE_KEY = 'pocketSageHuntHandle';

    const ACCENT_OPTIONS = [
        { name: 'Sage green', hex: '#81947C', rgb: '129, 148, 124' },
        { name: 'Cyan', hex: '#00E5FF', rgb: '0, 229, 255' },
        { name: 'Amber', hex: '#FFB300', rgb: '255, 179, 0' },
        { name: 'Coral', hex: '#FF5252', rgb: '255, 82, 82' },
        { name: 'Violet', hex: '#B388FF', rgb: '179, 136, 255' }
    ];

    const HUNT_DURATION_MS = 15000;
    const HUNT_ACTIVE_NODES = 3;

    const MAX_HISTORY_ITEMS = 50;
    const RAG_RATE_LIMIT = 5;
    const RAG_RATE_WINDOW_MS = 60_000;
    const HEALTH_TIMEOUT_MS = 8000;
    const HEALTH_SLOW_THRESHOLD_MS = 2000;
    const HEALTH_POLL_INTERVAL_MS = 2500;
    const WARMUP_LIMIT_MS = 75000;
    const CHAT_TIMEOUT_MS = 45000;
    const MAX_CHAT_RETRIES = 3;

    const SPRITE_BASE_SIZE = 220;
    const STAGE_SIZE = 84;
    const HALF_STAGE = STAGE_SIZE / 2;
    const VIEWPORT_PAD = 14;
    const DOZE_IDLE_MS = 45000;
    const LINGER_DELAY_MS = 8500;
    const TOUR_STEP_MS = 9500;

    const STATES = {
        WELCOME: 'WELCOME',
        DOCKED_HOME: 'DOCKED_HOME',
        FOLLOWING: 'FOLLOWING',
        DOCKED_CHAT: 'DOCKED_CHAT',
        RESTING: 'RESTING'
    };

    const DEFAULT_GREETINGS = [
        "Hey, I'm Pocket Sage — ask me anything about Thivakar's experience, projects, or skills.",
        'He specialises in scalable backend systems, cloud infrastructure, and AI integrations. Where would you like to start?'
    ];

    const SAGE_SECTION_LINES = {
        home: "Ask Pocket Sage anything about Thivakar's work.",
        about: 'The background and engineering approach behind the builds.',
        tech: 'Technologies Thivakar uses in his projects.',
        projects: 'Four builds — open any row for system details.',
        testimonials: 'Thivakar is gathering feedback from faculty, classmates and project teammates.',
        accreditations: 'Certifications and structured coursework.',
        'chromatic-hunt': 'Guide Sage with your cursor, collect crystals, and dodge spirits in Spellbound Chase.',
        contact: 'Want to connect or collaborate? Reach out here.'
    };
    const SAGE_SECTIONS = Object.keys(SAGE_SECTION_LINES);

    const SECTION_PROMPTS = {
        home: ['Show backend projects', 'Tech stack overview', '30s Tour'],
        about: ['Engineering background?', 'What systems has he built?', '30s Tour'],
        tech: ['Experience with Go & Kafka?', 'AI & RAG integrations?', 'Show tech stack'],
        projects: ['Ask about the architecture', 'Hardest bug solved?', 'Go to contact'],
        testimonials: ['Ask about his projects', 'Download resume', '30s Tour'],
        accreditations: ['Microsoft DP-800 details?', 'List certifications', 'Download resume'],
        'chromatic-hunt': ['How do I play Spellbound Chase?', 'Show backend projects', 'Go to contact'],
        contact: ['How to reach Thivakar?', 'Open to backend roles?', 'Download resume']
    };

    function clamp(v, min, max) {
        return Math.max(min, Math.min(max, v));
    }

    const localSite = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
    const SAGE_API_URL = localSite ? 'http://localhost:8000' : 'https://pocket-sage-backend.onrender.com';

    function readStorage(key, fallback = '') {
        try {
            const v = sessionStorage.getItem(key);
            return v === null ? fallback : v;
        } catch (_) {
            return fallback;
        }
    }

    function writeStorage(key, value) {
        try {
            if (value === null || value === undefined || value === '') {
                sessionStorage.removeItem(key);
            } else {
                sessionStorage.setItem(key, String(value));
            }
        } catch (_) {
            // Ignore quota errors
        }
    }

    function generateUuid() {
        if (typeof window.crypto.randomUUID === 'function') {
            return window.crypto.randomUUID();
        }
        const bytes = window.crypto.getRandomValues(new Uint8Array(16));
        bytes[6] = (bytes[6] & 15) | 64;
        bytes[8] = (bytes[8] & 63) | 128;
        const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
        return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    }

    function getSessionId() {
        let id = readStorage(SAGE_SESSION_KEY, '');
        if (!/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(id)) {
            id = generateUuid();
            writeStorage(SAGE_SESSION_KEY, id);
        }
        return id;
    }

    function setSessionId(id) {
        if (id) writeStorage(SAGE_SESSION_KEY, id);
    }

    function loadHistory() {
        try {
            const raw = readStorage(SAGE_HISTORY_KEY, '');
            if (!raw) return [];
            const parsed = JSON.parse(raw);
            if (!Array.isArray(parsed)) return [];
            return parsed.filter(
                (item) => item && (item.role === 'user' || item.role === 'ai') && typeof item.text === 'string'
            );
        } catch (_) {
            return [];
        }
    }

    function saveHistory(items) {
        try {
            writeStorage(SAGE_HISTORY_KEY, JSON.stringify(items.slice(-MAX_HISTORY_ITEMS)));
        } catch (_) {
            // Ignore
        }
    }

    function appendHistoryItem(role, text) {
        const items = loadHistory();
        const entry = { role, text };
        items.push(entry);
        saveHistory(items);
    }

    const reduceMotionQuery = window.matchMedia
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : { matches: false };
    const coarsePointerQuery = window.matchMedia
        ? window.matchMedia('(pointer: coarse)')
        : { matches: false };

    function isReducedMotion() {
        return !!(reduceMotionQuery && reduceMotionQuery.matches);
    }

    function isMobileOrCoarse() {
        return !!(coarsePointerQuery && coarsePointerQuery.matches) || window.innerWidth < 769;
    }

    function supportsDesktopHints() {
        return !isReducedMotion() && !isMobileOrCoarse();
    }

    function sleep(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
    }

    function escapeHtml(str) {
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function escapeAttr(str) {
        return escapeHtml(str).replace(/'/g, '&#39;');
    }

    // ── Shared site sound effects ────────────────────────────────────────
    const audio = window.SageAudio;
    function playTone(kind, detail) { audio?.play(kind, detail); }

    // ── Page & Dock Anchor Discovery ──────────────────────────────────────
    function detectPageKind() {
        const path = (window.location.pathname || '').toLowerCase();
        if (path.includes('project-detail')) return 'project-detail';
        if (path.includes('404')) return '404';
        if (document.getElementById('sage-lounge')) return 'home';
        return 'subpage';
    }

    const pageKind = detectPageKind();
    const lounge = pageKind === 'home' ? document.getElementById('sage-lounge') : null;
    const hasLounge = !!lounge;
    const loungeTour = lounge?.querySelector('.sage-lounge-tour');
    const loungeTourLabel = loungeTour?.querySelector('.sage-lounge-tour-label');
    const companionInvite = hasLounge ? document.querySelector('.sage-companion-invite') : null;
    const companionLine = companionInvite?.querySelector('.sage-companion-line');
    const companionJoin = companionInvite?.querySelector('[data-sage-companion="join"]');
    const openFromHome = (!location.hash || location.hash === '#home') &&
        new URLSearchParams(location.search).get('tour') !== '1';
    const loungeScene = lounge?.querySelector('.sage-lounge-scene');
    if (!hasLounge && document.body) {
        document.body.classList.add('sage-subpage');
    }

    let activeAudience = readStorage(SAGE_AUDIENCE_KEY, '');
    if (activeAudience !== 'recruiter' && activeAudience !== 'engineer') {
        activeAudience = '';
    }
    let activeSection = 'home';
    let accentUnlocked = readStorage(SAGE_ACCENT_UNLOCKED_KEY, '') === '1';
    let activeAccentHex = accentUnlocked ? readStorage(SAGE_ACCENT_KEY, '#81947C') : '#81947C';
    if (!ACCENT_OPTIONS.some((a) => a.hex === activeAccentHex)) {
        activeAccentHex = '#81947C';
    }

    function getSmartPrompts() {
        if (pageKind === 'project-detail') {
            return ['Ask about the architecture', 'Hardest bug here?', 'How does idempotency work?'];
        }
        if (pageKind === '404') {
            return ['Show backend projects', 'Tech stack overview', 'Go to contact'];
        }
        return SECTION_PROMPTS[activeSection] || SECTION_PROMPTS.home;
    }

    function buildAccentSwitcherHtml() {
        const dots = ACCENT_OPTIONS.map(
            (opt) =>
                `<button type="button" class="sage-accent-dot${activeAccentHex === opt.hex ? ' is-active' : ''}" data-accent-hex="${opt.hex}" style="background:${opt.hex}" aria-label="Select ${opt.name} accent" title="${opt.name}"></button>`
        ).join('');
        return `<div class="sage-accent-switcher${accentUnlocked ? ' is-unlocked' : ''}" role="group" aria-label="Accent color">${dots}</div>`;
    }

    function buildControlsMarkup(chips) {
        const chipsHtml = chips
            .map((s) => `<button type="button" class="rag-chip" data-sage-chip="${escapeAttr(s)}">${escapeHtml(s)}</button>`)
            .join('');
        return `
            <div class="sage-chat-controls">
                <div class="sage-chat-right-tools">
                    <button type="button" class="sage-mini-tool sage-play-btn" aria-label="Play the Sage mini-game" title="Play Sage mini-game">Play</button>
                    <button type="button" class="sage-mini-tool sage-trophy-btn" aria-label="View Top 5 Leaderboard" title="Top 5 Leaderboard">&#127942;</button>
                    ${buildAccentSwitcherHtml()}
                </div>
                <div class="sage-audience-group" role="group" aria-label="Audience mode">
                    <button type="button" class="sage-audience-btn${activeAudience === 'recruiter' ? ' is-active' : ''}" data-audience="recruiter" aria-pressed="${activeAudience === 'recruiter'}">Recruiter</button>
                    <button type="button" class="sage-audience-btn${activeAudience === 'engineer' ? ' is-active' : ''}" data-audience="engineer" aria-pressed="${activeAudience === 'engineer'}">Engineer</button>
                </div>
            </div>
            <div class="rag-suggestions" role="group" aria-label="Suggested questions">${chipsHtml}</div>
        `;
    }

    function ensureStageDom() {
        let cornerDock = document.getElementById('corner-dock');
        if (!cornerDock) {
            cornerDock = document.createElement('div');
            cornerDock.id = 'corner-dock';
            cornerDock.className = 'sage-corner-dock';
            cornerDock.setAttribute('aria-hidden', 'true');
            document.body.appendChild(cornerDock);
        }

        let follower = document.getElementById('sage-follower');
        if (!follower) {
            follower = document.createElement('div');
            follower.id = 'sage-follower';
            follower.setAttribute('aria-hidden', 'true');
            document.body.appendChild(follower);
        } else if (follower.parentNode !== document.body) {
            document.body.appendChild(follower);
        }

        let sprite = document.getElementById('sage-sprite');
        if (!sprite) {
            sprite = document.createElement('div');
            sprite.id = 'sage-sprite';
            sprite.className = 'sage-sprite';
        }
        sprite.innerHTML = '';
        if (sprite.parentNode !== follower) {
            follower.appendChild(sprite);
        }

        let bubble = document.getElementById('sage-bubble');
        if (!bubble) {
            bubble = document.createElement('button');
            bubble.type = 'button';
            bubble.id = 'sage-bubble';
            bubble.setAttribute('role', 'status');
            bubble.setAttribute('aria-live', 'polite');
        }
        if (bubble.parentNode !== follower) {
            follower.appendChild(bubble);
        }

        Array.from(follower.children).forEach((child) => {
            if (child !== sprite && child !== bubble) child.remove();
        });

        return { cornerDock, follower, sprite, bubble };
    }

    function createAssistantDom() {
        let drawer = document.getElementById('sage-drawer');
        if (!hasLounge && !drawer) {
            drawer = document.createElement('aside');
            drawer.id = 'sage-drawer';
            drawer.className = 'sage-drawer';
            drawer.setAttribute('role', 'dialog');
            drawer.setAttribute('aria-label', 'Pocket Sage Assistant');
            drawer.setAttribute('aria-hidden', 'true');

            drawer.innerHTML = `
                <div class="rag-header sage-drawer-header">
                    <div class="rag-header-left">
                        <div class="sage-dock-slot" id="chat-dock" aria-hidden="true"></div>
                        <div class="rag-header-text">
                            <span class="rag-header-title">Pocket Sage</span>
                            <span class="rag-header-subtitle">
                                <span class="rag-status-dot" aria-hidden="true"></span>
                                <span class="rag-status-label">Your guide to Thivakar's work</span>
                            </span>
                        </div>
                    </div>
                    <div class="rag-header-actions">
                        <button type="button" class="rag-header-btn sage-sound-btn" data-sage-sound-toggle data-sage-sound-compact>${audio.isEnabled() ? 'SFX on' : 'SFX off'}</button>
                        <button type="button" class="rag-header-btn sage-rest-btn" aria-label="Rest Pocket Sage" aria-pressed="false" title="Rest or wake Sage (Alt+S)">Rest</button>
                        <button type="button" class="rag-header-btn rag-clear-btn" aria-label="Clear conversation">Clear</button>
                        <button type="button" class="rag-header-btn sage-drawer-close" aria-label="Close Pocket Sage">ESC &times;</button>
                    </div>
                </div>
                <div class="rag-messages" role="log" aria-live="polite" aria-label="Chat messages"></div>
                ${buildControlsMarkup(getSmartPrompts())}
                <div class="rag-input-area">
                    <input type="text" id="rag-input" class="rag-input" placeholder="Ask Pocket Sage... (/ or Ctrl+K)" aria-label="Ask a question" maxlength="500">
                    <button type="button" class="rag-send" aria-label="Send message">Send</button>
                </div>
            `;
            document.body.appendChild(drawer);
        }

        let launcher = document.getElementById('sage-launcher');
        if (!hasLounge && !launcher) {
            const actionBar = document.createElement('div');
            actionBar.id = 'sage-action-bar';
            actionBar.className = 'sage-action-bar';
            launcher = document.createElement('button');
            launcher.type = 'button';
            launcher.id = 'sage-launcher';
            launcher.className = 'sage-launcher';
            launcher.setAttribute('aria-expanded', 'false');
            launcher.setAttribute('aria-controls', 'sage-drawer');
            launcher.innerHTML = `<span class="sage-launcher-dot" aria-hidden="true"></span><span>Ask Sage</span>`;
            actionBar.appendChild(launcher);
            document.body.appendChild(actionBar);
        }

        let tourHud = document.getElementById('sage-tour-hud');
        if (!tourHud) {
            tourHud = document.createElement('div');
            tourHud.id = 'sage-tour-hud';
            tourHud.className = 'sage-tour-hud';
            tourHud.setAttribute('role', 'region');
            tourHud.setAttribute('aria-label', 'Guided portfolio tour');
            tourHud.innerHTML = `
                <div class="sage-tour-copy" aria-live="polite" aria-atomic="true">
                    <span class="sage-tour-step"></span>
                    <span class="sage-tour-pitch"></span>
                </div>
            `;
            document.body.appendChild(tourHud);
        }

        let huntHud = document.getElementById('sage-hunt-hud');
        if (!huntHud) {
            huntHud = document.createElement('div');
            huntHud.id = 'sage-hunt-hud';
            huntHud.className = 'sage-hunt-hud';
            huntHud.setAttribute('role', 'status');
            huntHud.setAttribute('aria-label', 'Chromatic Hunt HUD');
            huntHud.innerHTML = `
                <div class="sage-hunt-stats">
                    <span>NODES <strong class="sage-hunt-stat-accent" data-hunt-nodes>0</strong></span>
                    <span>AVG <strong data-hunt-avg>0ms</strong></span>
                    <span>TIME <strong class="sage-hunt-stat-accent" data-hunt-time>15.0s</strong></span>
                </div>
                <div class="sage-hunt-actions">
                    <button type="button" class="rag-header-btn sage-hunt-pause">Pause</button>
                    <button type="button" class="rag-header-btn sage-hunt-exit">Exit</button>
                </div>
            `;
            document.body.appendChild(huntHud);
        }

        let briefingModal = document.getElementById('sage-briefing-modal');
        if (!briefingModal && !document.getElementById('sage-hunt-arena')) {
            briefingModal = document.createElement('section');
            briefingModal.id = 'sage-briefing-modal';
            briefingModal.className = 'sage-briefing-modal';
            briefingModal.setAttribute('role', 'dialog');
            briefingModal.setAttribute('aria-label', 'Chromatic Hunt Rules');
            briefingModal.setAttribute('aria-hidden', 'true');
            briefingModal.innerHTML = `
                <div class="sage-lb-header">
                    <div class="sage-lb-title"><span class="sage-lb-badge" aria-hidden="true"></span><span>Chromatic Hunt &middot; 15s Sprint</span></div>
                    <button type="button" class="rag-header-btn sage-briefing-close" aria-label="Close rules">ESC &times;</button>
                </div>
                <ol class="sage-briefing-rules">
                    <li><strong>Sweep to Reveal:</strong> Move your cursor (or tap on mobile) to reveal hidden nodes.</li>
                    <li><strong>Watch Sage:</strong> She runs beneath the nearest node. When her marker fills, look above her and tap the revealed target.</li>
                    <li><strong>15s Sprint &amp; Unlock:</strong> Capture nodes fast to hit the <strong>Top 5 Leaderboard</strong> and unlock custom accents (5+ nodes).</li>
                </ol>
                <div class="sage-briefing-actions">
                    <button type="button" class="sage-arena-start-btn sage-modal-start-btn">Start Hunt (15s)</button>
                    <button type="button" class="sage-arena-secondary-btn sage-modal-top5-btn">Top 5</button>
                    <a href="/index.html#chromatic-hunt" class="sage-arena-secondary-btn">Full Arena &rarr;</a>
                </div>
            `;
            document.body.appendChild(briefingModal);
        }

        let leaderboardCard = document.getElementById('sage-leaderboard-card');
        if (!leaderboardCard) {
            leaderboardCard = document.createElement('section');
            leaderboardCard.id = 'sage-leaderboard-card';
            leaderboardCard.className = 'sage-leaderboard-card';
            leaderboardCard.setAttribute('role', 'dialog');
            leaderboardCard.setAttribute('aria-label', 'Chromatic Hunt Leaderboard');
            leaderboardCard.setAttribute('aria-hidden', 'true');
            leaderboardCard.innerHTML = `
                <div class="sage-lb-header">
                    <div class="sage-lb-title"><span class="sage-lb-badge" aria-hidden="true"></span><span>Chromatic Hunt · Top 5</span></div>
                    <button type="button" class="rag-header-btn sage-lb-close" aria-label="Close leaderboard">ESC &times;</button>
                </div>
                <div class="sage-lb-summary" hidden></div>
                <form class="sage-lb-form" hidden novalidate>
                    <input type="text" class="sage-lb-input" placeholder="HANDLE (3-10 ALPHANUM)" maxlength="10" minlength="3" pattern="[A-Za-z0-9]{3,10}" aria-label="Player handle">
                    <button type="submit" class="rag-send" style="padding:0.45rem 0.85rem;font-size:0.78rem;">Submit</button>
                </form>
                <div class="sage-lb-status" role="status" aria-live="polite"></div>
                <table class="sage-lb-table" aria-label="Top 5 Performers">
                    <thead><tr><th>#</th><th>Handle</th><th>Nodes</th><th>Avg</th></tr></thead>
                    <tbody></tbody>
                </table>
                <div class="sage-lb-actions">
                    <span class="sage-lb-pb" style="font-family:'Space Mono',monospace;font-size:0.7rem;color:var(--text-dim);"></span>
                    <button type="button" class="rag-header-btn sage-lb-replay">Play Again</button>
                </div>
            `;
            document.body.appendChild(leaderboardCard);
        }

        return { drawer, launcher, tourHud, huntHud, briefingModal, leaderboardCard };
    }

    const { cornerDock, follower, sprite, bubble } = ensureStageDom();
    const { drawer, launcher, tourHud, huntHud, briefingModal, leaderboardCard } = createAssistantDom();
    const chatPanel = lounge || drawer;
    const chatInput = chatPanel.querySelector('.rag-input');
    const loungeOptions = lounge?.querySelector('.sage-lounge-options');
    const homeDock = document.getElementById('home-dock');
    const chatDock = document.getElementById('chat-dock');
    const huntArenaEl = document.getElementById('sage-hunt-arena');
    const huntArenaField = document.getElementById('sage-arena-field');
    const runner = document.getElementById('sage-runner');
    const hasHuntArena = !!(huntArenaEl && huntArenaField);

    function getChatPanels() {
        return [chatPanel];
    }

    // ── 3D Character Adapter ──────────────────────────────────────────────
    let sageInstance = null;
    let loungePerch = null;

    function drivePose(pose) {
        const p = isReducedMotion() && pose === 'following' ? 'idle' : pose;
        if (lounge && lounge.dataset.sageChatPose !== p) lounge.dataset.sageChatPose = p;
        if (!sageInstance) return;
        if (typeof sageInstance.setPose === 'function') sageInstance.setPose(p);
        else if (typeof sageInstance.setState === 'function') sageInstance.setState(p);
    }

    function driveLookTarget(nx, ny) {
        if (!sageInstance) return;
        const x = clamp(nx, -1, 1);
        const y = clamp(ny, -1, 1);
        if (typeof sageInstance.setLookTarget === 'function') sageInstance.setLookTarget(x, y);
        else if (typeof sageInstance.setCursor === 'function') sageInstance.setCursor(x, y);
    }

    function driveVelocity(vx, vy) {
        if (!sageInstance) return;
        if (typeof sageInstance.setVelocity === 'function') {
            sageInstance.setVelocity(clamp(vx, -1, 1), clamp(vy, -1, 1));
        }
    }

    function driveEmote(name, durationMs = 1100) {
        if (!sageInstance || isReducedMotion()) return;
        if (typeof sageInstance.triggerEmote === 'function') sageInstance.triggerEmote(name, durationMs);
        else if (typeof sageInstance.triggerReaction === 'function') sageInstance.triggerReaction(name, durationMs);
    }

    function driveAccentColor(hex) {
        if (sageInstance && typeof sageInstance.setAccentColor === 'function') {
            sageInstance.setAccentColor(hex);
        }
    }

    function driveProximity(val) {
        if (sageInstance && typeof sageInstance.setProximity === 'function') {
            sageInstance.setProximity(val);
        }
    }

    function applyAccent(hex) {
        const match = ACCENT_OPTIONS.find((a) => a.hex.toLowerCase() === String(hex || '').toLowerCase());
        if (!match) return;
        activeAccentHex = match.hex;
        writeStorage(SAGE_ACCENT_KEY, match.hex);
        document.documentElement.style.setProperty('--sage-accent', match.hex);
        document.documentElement.style.setProperty('--sage-accent-rgb', match.rgb);
        driveAccentColor(match.hex);
        getChatPanels().forEach((panel) => {
            panel.querySelectorAll('.sage-accent-dot').forEach((dot) => {
                dot.classList.toggle('is-active', dot.getAttribute('data-accent-hex') === match.hex);
            });
        });
    }

    function unlockAccent() {
        if (!accentUnlocked) {
            accentUnlocked = true;
            writeStorage(SAGE_ACCENT_UNLOCKED_KEY, '1');
        }
        getChatPanels().forEach((panel) => {
            const sw = panel.querySelector('.sage-accent-switcher');
            if (sw) sw.classList.add('is-unlocked');
        });
    }

    // Apply initial accent CSS vars
    applyAccent(activeAccentHex);

    // ── Custom Inverted Dot Cursor Controller ─────────────────────────────
    let pointerX = window.innerWidth ? window.innerWidth * 0.72 : 800;
    let pointerY = window.innerHeight ? window.innerHeight * 0.45 : 350;
    let hasPointerMoved = false;
    let flying = false;
    const arcadeFrame = document.getElementById('spellbound-chase-frame');
    let arcadePointer = false;
    let arcadeVisible = false;
    let arcadePlaying = false;
    let arcadeInside = false;
    let arcadeArrival = null;
    let arcadeArrivalTimer = null;
    let arcadeArtwork = null;
    let arcadeArtworkActive = false;
    let arcadePointerPosition = null;
    const arcadeArtRatio = .6;
    let arcadeReaction = null;
    let arcadeReactionTimer = null;
    let arcadeReactionAnimation = null;

    function stopArcadeReaction() {
        clearTimeout(arcadeReactionTimer);
        arcadeReactionTimer = null;
        arcadeReactionAnimation?.cancel();
        arcadeReactionAnimation = null;
        arcadeReaction = null;
        delete follower.dataset.arcadeReaction;
    }

    function playArcadeReaction(result, target) {
        if (!arcadeArtwork || !target || isReducedMotion()) return;
        stopArcadeReaction();
        const reaction = ['personal-best', 'loss', 'complete'].includes(result) ? result : 'complete';
        arcadeReaction = target;
        follower.dataset.arcadeReaction = reaction;
        const original = arcadeArtwork.style.transform || 'none';
        const base = original === 'none' ? '' : original;
        const frames = reaction === 'personal-best' ? [
            { transform: original },
            { transform: `translateY(-22px) rotate(-9deg) ${base}`, offset: .38 },
            { transform: `translateY(-6px) rotate(5deg) ${base}`, offset: .72 },
            { transform: original }
        ] : reaction === 'loss' ? [
            { transform: original },
            { transform: `translateY(10px) rotate(11deg) ${base}`, offset: .40 },
            { transform: `translateY(8px) rotate(9deg) ${base}`, offset: .72 },
            { transform: original }
        ] : [
            { transform: original },
            { transform: `translateY(-5px) rotate(-4deg) ${base}`, offset: .45 },
            { transform: original }
        ];
        const duration = reaction === 'personal-best' ? 780 : reaction === 'loss' ? 840 : 520;
        arcadeReactionAnimation = arcadeArtwork.animate(frames, { duration, easing: 'ease-in-out' });
        arcadeReactionTimer = setTimeout(() => {
            stopArcadeReaction();
            ensureStageLoop();
        }, duration);
        ensureStageLoop();
    }

    function drawArcadeArtwork(pose) {
        const draw = arcadeFrame?.contentWindow?.drawSageHandoff;
        if (typeof draw !== 'function') return false;
        if (!arcadeArtwork) {
            arcadeArtwork = document.createElement('canvas');
            arcadeArtwork.className = 'sage-arcade-art';
            arcadeArtwork.width = 180;
            arcadeArtwork.height = 120;
            arcadeArtwork.setAttribute('aria-hidden', 'true');
            sprite.appendChild(arcadeArtwork);
        }
        draw(arcadeArtwork.getContext('2d'), pose);
        arcadeArtwork.style.transform = `rotate(${pose.rotation || 0}rad) scale(${pose.scaleX || 1}, ${pose.scaleY || 1})`;
        if (!arcadeArtworkActive) {
            arcadeArtworkActive = true;
            posScale *= .99 / arcadeArtRatio;
            velScale = 0;
            follower.classList.add('using-arcade-art');
        }
        return true;
    }

    function returnToCompanionArtwork() {
        if (!arcadeArtworkActive) return;
        arcadeArtworkActive = false;
        posScale *= arcadeArtRatio / .99;
        velScale = 0;
        follower.classList.remove('using-arcade-art');
    }

    function updateArcadeHandoff() {
        if (arcadePointer || arcadeInside || arcadeArrival || arcadeReaction) hideBubble();
        follower.classList.toggle('in-arcade-round', Boolean(arcadeInside && arcadeVisible && flying));
        if (arcadeInside || arcadeArrival) audio?.setFlightWind(null);
        ensureStageLoop();
    }

    function arcadePoint(point) {
        if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
        const rect = arcadeFrame.getBoundingClientRect();
        return {
            x: rect.left + point.x - HALF_STAGE,
            y: rect.top + point.y - HALF_STAGE,
            scale: arcadeArtworkActive && Number.isFinite(point.scale) ?
                120 * point.scale / SPRITE_BASE_SIZE :
                (homeDock?.offsetHeight || STAGE_SIZE) / SPRITE_BASE_SIZE
        };
    }

    function finishArcadeArrival(entered) {
        if (!arcadeArrival) return;
        const { id } = arcadeArrival;
        if (entered) {
            const target = arcadePoint(arcadeArrival.point);
            if (target) {
                posX = target.x;
                posY = target.y;
                posScale = target.scale;
                velX = velY = velScale = 0;
                applyStageTransform(posX, posY, posScale);
            }
        }
        clearTimeout(arcadeArrivalTimer);
        arcadeArrivalTimer = null;
        arcadeArrival = null;
        arcadeInside = entered;
        updateArcadeHandoff();
        arcadeFrame.contentWindow?.postMessage({ type: 'sage-arcade-arrived', id, entered }, location.origin);
    }
    const savedCompanionChoice = readStorage(SAGE_COMPANION_KEY);
    let companionChoice = savedCompanionChoice === 'fly' ? true : savedCompanionChoice === 'solo' ? false : null;
    let takeoffTimer = null;
    let takeoffStarted = 0;
    let landingStarted = null;
    let landingTimer = null;
    let loungeFlightTimer = null;
    let emberTimer;
    let lastEmber = 0;

    function shedEmber() {
        if (!flying || arcadeInside || takeoffTimer !== null || document.hidden || isReducedMotion()) return;
        const now = performance.now();
        const moving = Math.hypot(velX, velY) > 25;
        if (now - lastEmber < (moving ? 35 : 320)) return;
        lastEmber = now;
        const tail = sprite.classList.contains('fly-left') ? 1 : -1;
        const width = SPRITE_BASE_SIZE * posScale * .86;
        const spark = document.createElement('i');
        spark.className = 'sage-ember';
        spark.setAttribute('aria-hidden', 'true');
        spark.style.left = (posX + HALF_STAGE + tail * width * .41) + 'px';
        spark.style.top = (posY + HALF_STAGE + width * .16 + Math.random() * 8 - 4) + 'px';
        spark.style.setProperty('--drift', tail * (8 + Math.random() * 18) + 'px');
        spark.style.setProperty('--fall', (6 + Math.random() * 19) + 'px');
        document.body.appendChild(spark);
        setTimeout(() => spark.remove(), 680);
    }

    function setFlight(active, silent = false) {
        if (!active) {
            if (flying) audio?.setFlightWind(null);
            stopArcadeReaction();
            finishArcadeArrival(false);
            arcadeInside = false;
            returnToCompanionArtwork();
        }
        const interrupted = !active && takeoffTimer !== null;
        if (interrupted) {
            clearTimeout(takeoffTimer);
            takeoffTimer = null;
            delete follower.dataset.takeoff;
            delete follower.dataset.launch;
        }
        if (active === flying) return;
        const wasFlying = flying;
        if (active) cancelLoungeLanding();
        const dockFlight = sprite.querySelector('.sage-chat-figure')?.dataset.dockFlight;
        if (active && takeoffTimer === null && homeDock && follower.parentNode === homeDock && (loungePerch || dockFlight !== 'air')) {
            launchFromLounge();
        } else if (active && loungePerch) {
            loungePerch.setMounted(true);
        }
        flying = active;
        updateArcadeHandoff();
        if (active && takeoffTimer === null) {
            if (!silent && !welcomeActive) playTone('launch');
        }
        clearInterval(emberTimer);
        if (active) emberTimer = setInterval(shedEmber, 360);
        follower.classList.toggle('flying', active && takeoffTimer === null);
        if (!active && wasFlying && !interrupted && homeDock && !isReducedMotion()) {
            follower.classList.add('is-landing');
        }
        syncPortraitDock();
        ensureStageLoop();
        if (interrupted && tourActive && !tourHud.classList.contains('is-active')) showTourStop(0);
    }
    let lastActivityAt = Date.now();
    let isDozing = false;
    let lastDockPeekAt = 0;
    let glanceTarget = null;

    function recordActivity(wakeFromDoze = true) {
        lastActivityAt = Date.now();
        if (wakeFromDoze && isDozing) {
            isDozing = false;
            syncChoreographyPose();
            driveEmote('wake', 900);
        }
    }

    function initInvertedCursor() {
        let cursor = document.getElementById('invertedCursor');
        if (!cursor) {
            cursor = document.createElement('div');
            cursor.id = 'invertedCursor';
            cursor.className = 'inverted-cursor';
            cursor.setAttribute('aria-hidden', 'true');
            document.body.appendChild(cursor);
        }

        const interactiveSelector = [
            'a', 'button', 'input', 'select', 'textarea', 'summary', '[role="button"]', 'label',
            '.interactive-target', '.lightbox-close-btn', '.bottom-nav-item', '.project-card',
            '.dossier-item', '.bento-card', '.proof-metric-item', '.btn-action', '.btn-action-primary',
            '.btn-action-ghost', '.rag-chip', '.rag-send', '.rag-retry-btn', '.rag-header-btn',
            '.sage-launcher', '.sage-audience-btn', '.sage-404-btn',
            '.sage-mini-tool', '.sage-accent-dot', '.sage-hunt-node',
            '#sage-bubble', '.action-btn', '.back-link', '.theme-toggle-btn', '.p-node'
        ].join(', ');
        const nativeSelector = 'input, textarea, select, iframe, object, embed, video[controls], dialog:modal, [popover]:popover-open, [data-native-cursor]';
        const customPointer = matchMedia('(any-hover: hover) and (any-pointer: fine) and (forced-colors: none)');
        let pointerPresent = false;
        let scrollCursorFrame = null;

        function enterArcade() {
            arcadePointer = true;
            if (fsmState === STATES.FOLLOWING && supportsDesktopHints() && !huntActive && !isRested) {
                setFlight(true, true);
            }
            updateArcadeHandoff();
        }

        function paintPointer(target) {
            const visible = pointerPresent && customPointer.matches && target &&
                !target.isContentEditable && !target.closest(nativeSelector);
            cursor.classList.toggle('is-visible', Boolean(visible));
            document.documentElement.classList.toggle('has-sage-cursor', Boolean(visible));
            const interactive = visible && target.closest(interactiveSelector);
            cursor.classList.toggle('is-hovering', Boolean(interactive && !interactive.matches(':disabled, [aria-disabled="true"]')));
        }

        function resetPointer(event) {
            if (arcadeFrame && arcadeVisible && (document.activeElement === arcadeFrame ||
                (event?.type === 'pointerout' && document.elementFromPoint(event.clientX, event.clientY) === arcadeFrame))) {
                enterArcade();
            }
            pointerPresent = false;
            hasPointerMoved = false;
            if (loungeFlightTimer === null && !arcadePointer) setFlight(false);
            cursor.classList.remove('is-clicking');
            paintPointer(null);
        }

        let lensRafId = null;
        let lensElements = null;
        function updateColorLens(cx, cy) {
            lensRafId = null;
            if (isReducedMotion() || isMobileOrCoarse()) return;
            if (!lensElements) {
                lensElements = Array.from(document.querySelectorAll('.dossier-item, .arch-diagram-box, .tech-node, .c4-img-frame'));
            }
            const radius = 170;
            for (const el of lensElements) {
                const r = el.getBoundingClientRect();
                if (r.width === 0 || r.height === 0) continue;
                const inside =
                    cx >= r.left - radius &&
                    cx <= r.right + radius &&
                    cy >= r.top - radius &&
                    cy <= r.bottom + radius;
                if (inside) {
                    el.classList.add('is-lens-lit');
                    el.style.setProperty('--lens-x', `${Math.round(cx - r.left)}px`);
                    el.style.setProperty('--lens-y', `${Math.round(cy - r.top)}px`);
                } else if (el.classList.contains('is-lens-lit')) {
                    el.classList.remove('is-lens-lit');
                }
            }
        }

        function updatePosition(e) {
            if (e.pointerType === 'touch' || !(e.target instanceof Element)) return;
            if (e.target.closest('iframe, object, embed')) {
                if (e.target === arcadeFrame) {
                    enterArcade();
                }
                resetPointer();
                return;
            }
            if (arcadePointer) {
                arcadePointer = false;
                arcadePointerPosition = null;
                updateArcadeHandoff();
            }
            if (!arcadeInside && !arcadeArrival && !arcadeReaction) returnToCompanionArtwork();
            pointerPresent = true;
            pointerX = e.clientX;
            pointerY = e.clientY;
            hasPointerMoved = true;
            if (fsmState === STATES.FOLLOWING && !huntActive && supportsDesktopHints()) {
                setFlight(true, true);
                ensureStageLoop();
            }
            recordActivity(true);
            cursor.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0) translate(-50%, -50%)`;
            paintPointer(e.target);
            cursor.classList.toggle('is-clicking', Boolean(e.buttons & 1) && cursor.classList.contains('is-visible'));

            if (lensRafId === null && !isReducedMotion() && !isMobileOrCoarse()) {
                lensRafId = requestAnimationFrame(() => updateColorLens(pointerX, pointerY));
            }
            if (huntActive && !huntPaused) {
                updateHuntCompass();
            }

            // Playful 'curious' peek when cursor hovers right beside her active dock
            if (!isRested && !isSending && !huntActive && !tourActive && (welcomeActive || fsmState === STATES.DOCKED_HOME || fsmState === STATES.DOCKED_CHAT)) {
                const distToSage = Math.hypot(pointerX - (posX + HALF_STAGE), pointerY - (posY + HALF_STAGE));
                if (distToSage < Math.max(86, posScale * HALF_STAGE * 2) && Date.now() - lastDockPeekAt > 2200) {
                    lastDockPeekAt = Date.now();
                    driveEmote('curious', 900);
                }
            }
        }

        window.addEventListener('pointermove', updatePosition, { passive: true });
        window.addEventListener('pointerover', updatePosition, { passive: true });
        window.addEventListener('pointerdown', event => {
            if (event.pointerType === 'touch') resetPointer();
            else updatePosition(event);
        }, { passive: true });
        window.addEventListener('pointerup', () => cursor.classList.remove('is-clicking'), { passive: true });
        window.addEventListener('pointerout', event => {
            if (event.relatedTarget === arcadeFrame && arcadeFrame) {
                enterArcade();
            }
            if (!event.relatedTarget || event.relatedTarget.closest?.('iframe, object, embed')) resetPointer();
        }, { passive: true });
        window.addEventListener('pointercancel', resetPointer);
        window.addEventListener('blur', resetPointer);
        if (arcadeFrame) {
            arcadeFrame.addEventListener('pointerenter', () => {
                enterArcade();
                resetPointer();
            });
            window.addEventListener('message', event => {
                if (event.source !== arcadeFrame.contentWindow || event.origin !== location.origin) return;
                if (event.data?.type === 'sage-arcade-enter') {
                    stopArcadeReaction();
                    finishArcadeArrival(false);
                    const point = arcadePoint(event.data.point);
                    if (!arcadeVisible || !point || !flying || isReducedMotion()) {
                        arcadeFrame.contentWindow?.postMessage({ type: 'sage-arcade-arrived', id: event.data.id, entered: false }, location.origin);
                        return;
                    }
                    arcadePointer = true;
                    drawArcadeArtwork(event.data.point);
                    arcadeArrival = {
                        id: event.data.id, point: event.data.point, started: performance.now(),
                        from: { x: posX, y: posY, scale: posScale }
                    };
                    arcadeArrivalTimer = setTimeout(() => finishArcadeArrival(true), 770);
                    ensureStageLoop();
                } else if (event.data?.type === 'sage-arcade-phase') {
                    arcadePlaying = event.data.phase === 'playing';
                    if (!arcadePlaying && arcadeInside) {
                        if (event.data.point) drawArcadeArtwork(event.data.point);
                        const exit = arcadePoint(event.data.point);
                        if (exit && arcadeVisible && flying) {
                            posX = exit.x;
                            posY = exit.y;
                            posScale = exit.scale;
                            velX = velY = velScale = 0;
                            applyStageTransform(posX, posY, posScale);
                        }
                        arcadeInside = false;
                        if (event.data.phase === 'ended' && arcadeVisible && flying) {
                            playArcadeReaction(event.data.result, exit);
                        }
                    }
                    updateArcadeHandoff();
                } else if (event.data?.type === 'sage-arcade-pointer') {
                    enterArcade();
                    const point = event.data.point;
                    if (point && Number.isFinite(point.x) && Number.isFinite(point.y)) {
                        arcadePointerPosition = point;
                    }
                    resetPointer();
                }
            });
            new IntersectionObserver(([entry]) => {
                arcadeVisible = entry.isIntersecting;
                if (!arcadeVisible) {
                    stopArcadeReaction();
                    arcadePointer = false;
                    finishArcadeArrival(false);
                    arcadeInside = false;
                    arcadePointerPosition = null;
                    returnToCompanionArtwork();
                    if (!hasPointerMoved && loungeFlightTimer === null) setFlight(false);
                }
                updateArcadeHandoff();
            }).observe(arcadeFrame);
        }
        document.addEventListener('visibilitychange', () => { if (document.hidden) resetPointer(); });
        customPointer.addEventListener('change', resetPointer);
        window.addEventListener('scroll', () => {
            if (!pointerPresent || scrollCursorFrame !== null) return;
            scrollCursorFrame = requestAnimationFrame(() => {
                scrollCursorFrame = null;
                if (pointerPresent) paintPointer(document.elementFromPoint(pointerX, pointerY));
            });
        }, { passive: true, capture: true });
    }

    // ── Finite State Machine & Single-Layer Spring Choreography ───────────
    let fsmState = STATES.DOCKED_HOME;
    let isDrawerOpen = false;
    let isRested = readStorage(SAGE_RESTED_KEY, '') === '1';
    let welcomeActive = false;
    let welcomeStageEl = null;

    let chatActivityPose = null;
    let busyTimer = null;

    // Single-layer stage coordinates
    let posX = 0;
    let posY = 0;
    let posScale = 1;
    let velX = 0;
    let velY = 0;
    let velScale = 0;
    let scrollVelY = 0;
    let lastScrollY = window.scrollY || 0;
    let lastScrollTime = performance.now();
    let stageInitialized = false;
    let springRafId = null;
    let lastFrameTime = 0;
    let lastLookX = 0;
    let lastLookY = 0;
    let lastVelSentX = 0;
    let lastVelSentY = 0;

    // Guided Tour state
    let tourActive = false;
    let tourIndex = 0;
    let tourTimer = null;
    let tourHighlightedEl = null;

    // Chromatic Hunt mini-game state
    let huntActive = false;
    let huntPaused = false;
    let huntNodes = [];
    let huntNodesCaptured = 0;
    let huntElapsedMs = 0;
    let huntLastTickAt = 0;
    let huntTotalReactionMs = 0;
    let huntLastCaptureAt = 0;
    let huntIntervalId = null;
    let huntCompassTarget = null;
    let isBriefingOpen = false;
    let isLeaderboardOpen = false;

    function getActiveDockElement() {
        if (isDrawerOpen && chatDock) return chatDock;
        return homeDock || cornerDock;
    }

    function syncPortraitDock() {
        const dock = getActiveDockElement();
        const isDocked = !huntActive && !tourActive && !flying && !welcomeActive;
        const atLounge = isDocked && dock === homeDock;
        follower.classList.toggle('at-launcher', isDocked && dock === cornerDock);
        follower.classList.toggle('at-lounge', atLounge);
        if (loungeScene) {
            const scene = takeoffTimer !== null ? 'launching' :
                follower.classList.contains('is-landing') || landingTimer !== null ? 'landing' :
                atLounge && follower.parentNode === homeDock ? 'parked' : 'away';
            if (loungeScene.dataset.scene !== scene) loungeScene.dataset.scene = scene;
        }
        if (!atLounge && follower.parentNode === homeDock) {
            const pose = getDockPoseTarget(homeDock);
            posX = pose.x;
            posY = pose.y;
            posScale = pose.scale;
            velX = velY = velScale = 0;
            document.body.appendChild(follower);
            applyStageTransform(posX, posY, posScale);
        }
    }

    function getDockPoseTarget(dockEl) {
        const rect = dockEl.getBoundingClientRect();
        return {
            x: rect.left + rect.width / 2 - HALF_STAGE,
            y: rect.top + rect.height / 2 - HALF_STAGE,
            scale: (dockEl === homeDock ? rect.height : STAGE_SIZE) / SPRITE_BASE_SIZE
        };
    }

    function getWelcomeTarget() {
        const vw = window.innerWidth || 1280;
        const vh = window.innerHeight || 800;
        const sun = welcomeStageEl?.querySelector('.sage-landing-anchor').getBoundingClientRect();
        return {
            x: (sun ? sun.left + sun.width / 2 : vw / 2) - HALF_STAGE,
            y: (sun ? sun.top + sun.height / 2 : vh / 2) - HALF_STAGE,
            scale: (sun?.height || 220) / SPRITE_BASE_SIZE
        };
    }

    function getTourTarget() {
        const size = homeDock?.offsetHeight || STAGE_SIZE;
        const radius = size / 2;
        const card = tourHud.getBoundingClientRect();
        const side = tourIndex % 2 ? card.right - radius : card.left + radius;
        const x = clamp(side, radius, innerWidth - radius);
        const y = Math.max(radius + VIEWPORT_PAD, card.top - radius - 9);
        return { x: x - HALF_STAGE, y: y - HALF_STAGE, scale: size / SPRITE_BASE_SIZE };
    }

    function getCurrentTargetPose() {
        if (fsmState === STATES.WELCOME) return getWelcomeTarget();
        if (huntActive && hasHuntArena) return { x: posX, y: posY, scale: STAGE_SIZE / SPRITE_BASE_SIZE };
        if (flying) {
            if (arcadeReaction) return arcadeReaction;
            if (arcadeInside) return { x: posX, y: posY, scale: posScale };
            if (arcadeArrival) return arcadePoint(arcadeArrival.point);
            if (takeoffTimer !== null && homeDock) {
                const dock = getDockPoseTarget(homeDock);
                const elapsed = performance.now() - takeoffStarted;
                if (loungePerch) {
                    const reach = easeBetween(elapsed, 0, 320);
                    const lift = easeBetween(elapsed, 300, 780);
                    return { ...dock, x: dock.x - 4 * reach - 20 * lift, y: dock.y - 32 * lift };
                }
                const grip = easeBetween(elapsed, 165, 510);
                const lift = easeBetween(elapsed, 695, 1060);
                return { ...dock, x: dock.x + grip * 5 + lift * 19, y: dock.y + grip * 3 - lift * 31 };
            }
            if (loungeFlightTimer !== null) {
                const dock = getDockPoseTarget(homeDock);
                return { ...dock, x: dock.x + 11, y: dock.y - 38 };
            }
            const size = homeDock?.offsetHeight || STAGE_SIZE;
            const radius = size / 2;
            if (arcadePointer && arcadeVisible) {
                const rect = arcadeFrame.getBoundingClientRect();
                const pointer = arcadePointerPosition;
                const x = pointer ? rect.left + pointer.x : pointerX;
                const y = pointer ? rect.top + pointer.y : pointerY;
                const gapX = Math.max(76, radius + 24);
                const gapY = Math.max(45, radius * .68);
                return {
                    x: clamp(x + (x > innerWidth - gapX - radius ? -gapX : gapX), radius, innerWidth - radius) - HALF_STAGE,
                    y: clamp(y + (y > innerHeight - gapY - radius ? -gapY : gapY), radius, innerHeight - radius) - HALF_STAGE,
                    scale: size / SPRITE_BASE_SIZE * (arcadeArtworkActive ? .99 / arcadeArtRatio : 1)
                };
            }
            const offsetX = Math.max(96, radius + 38);
            const offsetY = Math.max(68, radius * .72);
            const cx = pointerX + (pointerX > innerWidth - offsetX - radius ? -offsetX : offsetX);
            const cy = pointerY + (pointerY > innerHeight - offsetY - radius ? -offsetY : offsetY);
            return {
                x: clamp(cx, radius, innerWidth - radius) - HALF_STAGE,
                y: clamp(cy, radius, innerHeight - radius) - HALF_STAGE,
                scale: size / SPRITE_BASE_SIZE * (arcadeArtworkActive ? .99 / arcadeArtRatio : 1)
            };
        }
        if (tourActive) return getTourTarget();
        if (homeDock && follower.classList.contains('is-landing')) {
            const dock = getDockPoseTarget(homeDock);
            const descent = landingStarted === null ? 0 : easeBetween(performance.now() - landingStarted, 0, loungePerch ? 480 : 330);
            const offsetX = loungePerch ? -20 : 12;
            return { ...dock, x: dock.x + offsetX * (1 - descent), y: dock.y - 29 * (1 - descent) };
        }
        return getDockPoseTarget(getActiveDockElement());
    }

    function easeBetween(value, start, end) {
        const progress = clamp((value - start) / (end - start), 0, 1);
        return progress * progress * (3 - 2 * progress);
    }

    function applyStageTransform(x, y, scale) {
        if (flying && takeoffTimer === null && !arcadeInside && !arcadeArrival) {
            audio?.setFlightWind(Math.hypot(velX, velY) / 950);
        }
        if (flying) {
            // Separate thresholds keep small cursor adjustments from flickering between poses.
            const speed = Math.hypot(velX, velY);
            if (speed < 22) sprite.classList.add('hovering');
            else if (speed > 85) sprite.classList.remove('hovering');
        }
        if (flying && Math.abs(velX) > 45) {
            sprite.classList.toggle('fly-left', velX < 0);
        }
        follower.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
        sprite.style.transform = `scale(${scale.toFixed(4)})`;

        if (follower.classList.contains('at-lounge') && follower.parentNode !== homeDock) {
            const dock = getDockPoseTarget(homeDock);
            const landing = follower.classList.contains('is-landing');
            const landingOffsetX = loungePerch ? -20 : 12;
            if (landing && landingStarted === null &&
                Math.hypot(x - dock.x - landingOffsetX, y - dock.y + 29) < 3) {
                landingStarted = performance.now();
            }
            const reachedFloor = !landing || (landingStarted !== null && performance.now() - landingStarted >= (loungePerch ? 480 : 330));
            if (reachedFloor && Math.hypot(x - dock.x, y - dock.y) < 1 && Math.abs(scale - dock.scale) < .005) {
                homeDock.appendChild(follower);
                follower.classList.remove('is-landing');
                landingStarted = null;
                if (landing) playTone('land');
                if (loungePerch?.isMounted() || (landing && !isReducedMotion())) settleAtLounge();
                syncPortraitDock();
            }
        }

        if (bubble) {
            const vw = window.innerWidth || 1280;
            const vh = window.innerHeight || 800;
            const cursorLeftOfSage = hasPointerMoved && fsmState === STATES.FOLLOWING && pointerX < x + HALF_STAGE;
            const cursorAboveSage = hasPointerMoved && fsmState === STATES.FOLLOWING && pointerY < y + HALF_STAGE;
            const flipBelow = !welcomeActive && (y < 80 || (cursorAboveSage && y + STAGE_SIZE + 84 < vh - 16));
            const flipRight = !welcomeActive && (x < 260 || (cursorLeftOfSage && x + 260 < vw - 16));
            bubble.classList.toggle('flip-below', flipBelow);
            bubble.classList.toggle('flip-right', flipRight);
        }
    }

    function updateRelativeLookAndVelocity() {
        if (!sageInstance) return;

        if (fsmState === STATES.RESTING || isDozing) {
            if (lastLookX !== 0 || lastLookY !== 0.25) {
                lastLookX = 0;
                lastLookY = 0.25;
                driveLookTarget(0, 0.25);
            }
            if (lastVelSentX !== 0 || lastVelSentY !== 0) {
                lastVelSentX = 0;
                lastVelSentY = 0;
                driveVelocity(0, 0);
            }
            return;
        }

        if (!isReducedMotion()) {
            let targetScreenX = pointerX;
            let targetScreenY = pointerY;
            let hasTarget = hasPointerMoved;

            if (huntActive && !huntPaused && huntCompassTarget) {
                targetScreenX = huntCompassTarget.x;
                targetScreenY = huntCompassTarget.y;
                hasTarget = true;
            } else if (glanceTarget && performance.now() < glanceTarget.until) {
                targetScreenX = glanceTarget.x;
                targetScreenY = glanceTarget.y;
                hasTarget = true;
            } else if (tourActive && tourHighlightedEl) {
                const tr = tourHighlightedEl.getBoundingClientRect();
                targetScreenX = tr.left + tr.width * 0.45;
                targetScreenY = tr.top + tr.height * 0.35;
                hasTarget = true;
            }

            if (hasTarget) {
                const centerX = posX + HALF_STAGE;
                const centerY = posY + HALF_STAGE;
                const normX = clamp((targetScreenX - centerX) / Math.max(220, (window.innerWidth || 1280) * 0.32), -1, 1);
                const normY = clamp((targetScreenY - centerY) / Math.max(180, (window.innerHeight || 800) * 0.32), -1, 1);
                if (Math.abs(normX - lastLookX) > 0.008 || Math.abs(normY - lastLookY) > 0.008) {
                    lastLookX = normX;
                    lastLookY = normY;
                    driveLookTarget(normX, normY);
                }
            }
        }

        if (fsmState === STATES.FOLLOWING && !isReducedMotion()) {
            const vx = clamp(velX / 680, -1, 1);
            const vy = clamp((velY + scrollVelY * 0.4) / 680, -1, 1);
            if (Math.abs(vx - lastVelSentX) > 0.01 || Math.abs(vy - lastVelSentY) > 0.01) {
                lastVelSentX = vx;
                lastVelSentY = vy;
                driveVelocity(vx, vy);
            }
        } else if (lastVelSentX !== 0 || lastVelSentY !== 0) {
            lastVelSentX = 0;
            lastVelSentY = 0;
            driveVelocity(0, 0);
        }
    }

    function ensureStageLoop() {
        if (document.hidden || !stageInitialized) return;
        if (springRafId === null) {
            lastFrameTime = performance.now();
            springRafId = requestAnimationFrame(stepStageLoop);
        }
    }

    function stopStageLoop() {
        if (springRafId !== null) {
            cancelAnimationFrame(springRafId);
            springRafId = null;
        }
    }

    function stepStageLoop(now) {
        springRafId = null;
        if (document.hidden || !stageInitialized) return;

        const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
        lastFrameTime = now;

        // Smooth decay of scroll velocity
        scrollVelY *= Math.exp(-8 * dt);
        if (Math.abs(scrollVelY) < 4) scrollVelY = 0;


        const target = getCurrentTargetPose();
        const reduced = isReducedMotion();

        if (arcadeArrival && !reduced) {
            const progress = easeBetween(now - arcadeArrival.started, 0, 720);
            const from = arcadeArrival.from;
            posX = from.x + (target.x - from.x) * progress;
            posY = from.y + (target.y - from.y) * progress - Math.sin(progress * Math.PI) * 18;
            posScale = from.scale + (target.scale - from.scale) * progress;
            velX = velY = velScale = 0;
            applyStageTransform(posX, posY, posScale);
            ensureStageLoop();
            return;
        }

        if (reduced) {
            posX = target.x;
            posY = target.y;
            posScale = target.scale;
            velX = 0;
            velY = 0;
            velScale = 0;
            applyStageTransform(posX, posY, posScale);
            updateRelativeLookAndVelocity();
            return;
        }

        const dx = target.x - posX;
        const dy = target.y - posY;
        const ds = target.scale - posScale;
        const distSq = dx * dx + dy * dy;

        if (!tourActive && distSq < 0.25 && Math.abs(ds) < 0.003 && (velX * velX + velY * velY) < 4) {
            posX = target.x;
            posY = target.y;
            posScale = target.scale;
            velX = 0;
            velY = 0;
            velScale = 0;
        } else {
            const k = fsmState === STATES.FOLLOWING ? 120 : 240;
            const d = fsmState === STATES.FOLLOWING ? 21 : 30;
            const ax = dx * k - velX * d;
            const ay = dy * k - velY * d;
            const as = ds * 185 - velScale * 26;

            velX += ax * dt;
            velY += ay * dt;
            velScale += as * dt;

            posX += velX * dt;
            posY += velY * dt;
            posScale += velScale * dt;
        }

        applyStageTransform(posX, posY, posScale);
        if (flying) shedEmber();
        updateRelativeLookAndVelocity();

        const settled =
            Math.abs(target.x - posX) < 0.2 &&
            Math.abs(target.y - posY) < 0.2 &&
            Math.abs(target.scale - posScale) < 0.002 &&
            Math.abs(velX) < 1.5 &&
            Math.abs(velY) < 1.5 &&
            Math.abs(scrollVelY) < 4;

        if (settled && arcadeArtworkActive && !arcadeInside && !arcadeArrival && !arcadeReaction) {
            returnToCompanionArtwork();
            applyStageTransform(posX, posY, posScale);
        }

        if (!settled || takeoffTimer !== null || follower.classList.contains('is-landing') ||
            arcadeArrival !== null || arcadeReaction !== null ||
            (glanceTarget && now < glanceTarget.until)) {
            ensureStageLoop();
        }
    }

    function syncChoreographyPose() {
        if (tourActive) {
            drivePose(flying ? 'following' : 'speaking');
            return;
        }
        if (fsmState === STATES.RESTING) {
            drivePose('resting');
            return;
        }
        if (huntActive && !huntPaused) {
            drivePose('thinking');
            return;
        }
        if (fsmState === STATES.DOCKED_CHAT) {
            drivePose(chatActivityPose || 'listening');
            return;
        }
        if (fsmState === STATES.WELCOME) {
            drivePose(isReducedMotion() ? 'idle' : 'welcome');
            return;
        }
        if (pageKind === '404' && (!hasPointerMoved || fsmState === STATES.DOCKED_HOME)) {
            drivePose('lost');
            return;
        }
        if (fsmState === STATES.FOLLOWING) {
            drivePose('following');
            return;
        }
        if (isDozing) {
            drivePose('dozing');
            return;
        }
        drivePose(chatActivityPose || 'idle');
    }

    function updateRestAndLauncherUI() {
        const following = fsmState === STATES.FOLLOWING && (hasPointerMoved || (arcadePointer && flying)) && supportsDesktopHints();
        const hovering = loungeFlightTimer !== null && !isReducedMotion() && !isRested;
        setFlight(!huntActive && (following || hovering));
        const showLauncher = !isDrawerOpen && !welcomeActive && !tourActive;
        launcher?.classList.toggle('is-visible', showLauncher);
        syncPortraitDock();
        if (loungeTourLabel) {
            const traveling = hovering || (companionChoice && !isRested && supportsDesktopHints());
            loungeTourLabel.textContent = traveling ? 'Touch down' : 'Let’s fly';
        }

        getChatPanels().forEach((panel) => {
            const btn = panel.querySelector('.sage-rest-btn');
            if (btn) {
                btn.classList.toggle('is-resting', isRested);
                btn.setAttribute('aria-pressed', isRested ? 'true' : 'false');
                btn.textContent = isRested ? 'Wake' : 'Rest';
                btn.setAttribute('aria-label', isRested ? 'Wake Pocket Sage' : 'Rest Pocket Sage');
            }
        });
        audio.renderControls();
    }

    function computeDesiredState() {
        if (isDrawerOpen) {
            return STATES.DOCKED_CHAT;
        }
        if (isRested) {
            return STATES.RESTING;
        }
        if (welcomeActive && hasLounge) {
            return STATES.WELCOME;
        }
        if (companionChoice && supportsDesktopHints()) {
            return STATES.FOLLOWING;
        }
        return STATES.DOCKED_HOME;
    }

    function transitionTo(nextState, reason = '') {
        const prevState = fsmState;
        fsmState = nextState;

        if (nextState !== STATES.WELCOME && welcomeActive) {
            dismissWelcomeStage(true);
        }

        if (nextState === STATES.RESTING || nextState === STATES.DOCKED_CHAT) {
            isDozing = false;
            hideBubble();
        }

        syncChoreographyPose();
        updateRestAndLauncherUI();
        ensureStageLoop();

        if (prevState !== nextState) {
            if (reason === 'recall') {
                driveEmote('wake', 1100);
                playTone('wake');
            } else if (prevState === STATES.WELCOME && nextState === STATES.DOCKED_HOME) {
                playTone('dock');
            }
        }
    }

    function reconcileState(reason = '') {
        const nextState = computeDesiredState();
        transitionTo(nextState, reason);
    }

    function restSage() {
        if (isRested) return;
        playTone('rest');
        isRested = true;
        isDozing = false;
        writeStorage(SAGE_RESTED_KEY, '1');
        if (welcomeActive) dismissWelcomeStage(true);
        if (tourActive) stopTour();
        clearTimeout(busyTimer);
        chatActivityPose = null;
        hideBubble();
        if (isDrawerOpen) {
            closeDrawer({ skipReconcile: true });
        }
        reconcileState('rest');
    }

    function recallSage() {
        recordActivity(false);
        isDozing = false;
        if (!isRested) return;
        isRested = false;
        writeStorage(SAGE_RESTED_KEY, '');
        reconcileState('recall');
    }

    function toggleRestSage() {
        if (isRested) recallSage();
        else restSage();
    }

    // ── Two-Stage Welcome Overlay Helpers ─────────────────────────────────
    function mountWelcomeStage() {
        if (welcomeStageEl) return;
        const stage = document.createElement('div');
        stage.id = 'sage-welcome-stage';
        stage.setAttribute('role', 'dialog');
        stage.setAttribute('aria-modal', 'true');
        stage.setAttribute('aria-labelledby', 'sage-welcome-title');
        stage.innerHTML = `
            <div class="sage-mast"><strong>TS.</strong></div>
            <div class="sage-art">
                <div class="sage-entrance-scene" aria-hidden="true">
                    <div class="sage-landing-anchor">
                        <div class="sage-welcome-aperture"></div>
                        <div class="sage-welcome-orbit"></div>
                        <div class="sage-welcome-portrait">
                            <img src="sage-pixel.png" alt="" width="1200" height="1298" fetchpriority="high">
                            <span class="sage-welcome-hand"></span>
                        </div>
                        <div class="sage-welcome-sweep"></div>
                    </div>
                </div>
            </div>
            <div class="sage-welcome-copy">
                <h2 class="sage-name" id="sage-welcome-title"><span>Welcome to</span> Thivakar’s portfolio.</h2>
                <p class="sage-role">I’m Pocket Sage. I’m glad you’re here.</p>
                <button class="sage-enter" type="button">Enter portfolio <span aria-hidden="true">→</span></button>
            </div>
        `;
        const skip = (event) => {
            if (!welcomeActive) return;
            playTone('welcome');
            dismissWelcomeStage(false);
            if (event.type === 'click') loungeTour?.focus({ preventScroll: true });
        };
        stage.querySelector('.sage-enter').addEventListener('click', skip);
        stage.addEventListener('keydown', (event) => {
            if (event.key === 'Tab') event.preventDefault();
        });
        stage.addEventListener('wheel', skip, { passive: true, once: true });
        stage.addEventListener('touchmove', skip, { passive: true, once: true });
        document.body.appendChild(stage);
        welcomeStageEl = stage;
        document.querySelector('.content-layer')?.setAttribute('inert', '');
        follower.classList.add('is-welcoming');
        stage.querySelector('.sage-enter').focus({ preventScroll: true });
    }

    function dismissWelcomeStage(fromTransition = false) {
        if (welcomeStageEl) {
            const landing = getWelcomeTarget();
            posX = landing.x;
            posY = landing.y;
            posScale = landing.scale;
            velX = velY = velScale = 0;
            applyStageTransform(posX, posY, posScale);
        }
        welcomeActive = false;
        document.documentElement.classList.remove('sage-intro-pending');
        document.querySelector('.content-layer')?.removeAttribute('inert');
        follower.classList.remove('is-welcoming');

        if (welcomeStageEl) {
            const el = welcomeStageEl;
            welcomeStageEl = null;
            el.classList.add('is-exiting');
            el.setAttribute('inert', '');
            setTimeout(() => {
                el.remove();
                if (!fromTransition) showCompanionInvite();
            }, isReducedMotion() ? 0 : 700);
        }
        hideBubble();
        if (!fromTransition) reconcileState('welcome-complete');
    }

    // ── Speech Bubble Helpers ─────────────────────────────────────────────
    let sageBubbleTimer = null;
    let sageBubbleCurrent = null;
    let bubbleActionHandler = null;

    function hideBubble() {
        clearTimeout(sageBubbleTimer);
        sageBubbleCurrent = null;
        bubbleActionHandler = null;
        if (!bubble) return;
        bubble.classList.remove('visible', 'is-welcome');
        bubble.style.opacity = '0';
        bubble.style.visibility = 'hidden';
        bubble.textContent = '';
    }

    function canShowBubble() {
        if (isDrawerOpen || isRested || fsmState === STATES.DOCKED_CHAT ||
            arcadePointer || arcadeInside || arcadeArrival || arcadeReaction) return false;
        if (lounge && !welcomeActive) {
            const rect = lounge.getBoundingClientRect();
            if (rect.top < innerHeight && rect.bottom > 0) return false;
        }
        return true;
    }

    function showBubbleText(key, line, durationMs = 0, onClickAction = null) {
        if (!bubble || !line || !canShowBubble()) return;
        if (key === sageBubbleCurrent) return;

        clearTimeout(sageBubbleTimer);
        sageBubbleCurrent = key;
        bubbleActionHandler = onClickAction;
        bubble.classList.toggle('is-welcome', key === 'welcome');
        bubble.style.transition = isReducedMotion() ? 'none' : 'opacity 0.22s ease, transform 0.22s ease';
        bubble.style.opacity = '0';
        bubble.style.visibility = 'hidden';

        const display = () => {
            if (key !== sageBubbleCurrent || !canShowBubble()) return;
            bubble.textContent = line;
            bubble.style.opacity = '';
            bubble.style.visibility = '';
            bubble.classList.add('visible');

            if (durationMs > 0) {
                clearTimeout(sageBubbleTimer);
                sageBubbleTimer = setTimeout(() => hideBubble(), durationMs);
            }
        };

        if (isReducedMotion()) display();
        else sageBubbleTimer = setTimeout(display, 130);
    }

    function sageBubbleRefresh() {
        if (!hasLounge || fsmState !== STATES.FOLLOWING || chatActivityPose || isDrawerOpen || isRested || tourActive) return;
        let bestId = null;
        let bestDist = Infinity;
        const mid = window.innerHeight / 2;
        SAGE_SECTIONS.forEach((id) => {
            const el = document.getElementById(id);
            if (!el) return;
            const r = el.getBoundingClientRect();
            if (r.bottom < 0 || r.top > window.innerHeight) return;
            const dist = Math.abs(r.top + r.height / 2 - mid);
            if (dist < bestDist) {
                bestDist = dist;
                bestId = id;
            }
        });
        if (bestId && bestId !== 'home') {
            showBubbleText(bestId, SAGE_SECTION_LINES[bestId], 4500);
        }
    }

    // ── Smart Prompts & Audience Sync ─────────────────────────────────────
    function refreshAllPanelChips() {
        const prompts = getSmartPrompts();
        getChatPanels().forEach((panel) => {
            const box = panel.querySelector('.rag-suggestions');
            if (!box) return;
            box.innerHTML = '';
            prompts.forEach((p) => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'rag-chip';
                btn.setAttribute('data-sage-chip', p);
                btn.textContent = p;
                btn.addEventListener('click', (e) => {
                    e.preventDefault();
                    fillRagInput(p, panel);
                });
                box.appendChild(btn);
            });
        });
    }

    function setAudience(next) {
        const normalized = activeAudience === next ? '' : next;
        activeAudience = normalized;
        writeStorage(SAGE_AUDIENCE_KEY, normalized);
        getChatPanels().forEach((panel) => {
            panel.querySelectorAll('.sage-audience-btn').forEach((btn) => {
                const isMatch = btn.getAttribute('data-audience') === activeAudience;
                btn.classList.toggle('is-active', isMatch);
                btn.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
            });
        });
    }

    function toggleSound() {
        audio.toggle();
    }

    // ── Drawer Open / Close & Quick Summon ────────────────────────────────
    let drawerReturnFocus = null;

    function openChat() {
        recordActivity(true);
        if (welcomeActive) dismissWelcomeStage(true);
        if (hasLounge) {
            chatInput.focus();
            return;
        }
        if (isDrawerOpen) return;
        if (tourActive) stopTour();
        playTone('open');
        isDrawerOpen = true;
        drawerReturnFocus = document.activeElement;
        drawer.classList.add('is-open');
        drawer.setAttribute('aria-hidden', 'false');
        launcher.setAttribute('aria-expanded', 'true');
        reconcileState('drawer-open');
        chatInput.focus({ preventScroll: true });
        warmUpHealth();
    }

    function closeDrawer(opts = {}) {
        if (!isDrawerOpen) return;
        playTone('close');
        isDrawerOpen = false;
        drawer.classList.remove('is-open');
        drawer.setAttribute('aria-hidden', 'true');
        launcher.setAttribute('aria-expanded', 'false');

        if (!isSending) {
            clearTimeout(busyTimer);
            chatActivityPose = null;
        }

        if (!opts.skipReconcile) reconcileState('drawer-close');

        if (drawerReturnFocus && document.contains(drawerReturnFocus) && typeof drawerReturnFocus.focus === 'function') {
            drawerReturnFocus.focus();
        }
        drawerReturnFocus = null;
    }

    function toggleDrawer() {
        if (isDrawerOpen) closeDrawer();
        else openChat();
    }

    function quickSummonChat() {
        if (welcomeActive) dismissWelcomeStage(false);
        if (isRested) recallSage();
        openChat();
    }

    // ── Backend Health Warm-Up & Cold-Start Handling ──────────────────────
    let healthInFlight = null;
    let lastHealthReadyAt = 0;
    const HEALTH_CACHE_MS = 20000;

    function updateStatusUI(state, label) {
        getChatPanels().forEach((panel) => {
            const dot = panel.querySelector('.rag-status-dot');
            const textEl = panel.querySelector('.rag-status-label');
            if (dot) {
                dot.classList.remove('is-ready', 'is-warming', 'is-busy', 'is-error');
                if (state === 'ready') dot.classList.add('is-ready');
                else if (state === 'warming') dot.classList.add('is-warming');
                else if (state === 'busy') dot.classList.add('is-busy');
                else if (state === 'error') dot.classList.add('is-error');
            }
            if (textEl && label) textEl.textContent = label;
        });
        const launcherDot = launcher?.querySelector('.sage-launcher-dot');
        if (launcherDot) {
            launcherDot.classList.toggle('is-warming', state === 'warming' || state === 'busy');
        }
    }

    async function pingHealthOnce(timeoutMs) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
            const res = await fetch(`${SAGE_API_URL}/api/health`, {
                method: 'GET',
                cache: 'no-store',
                signal: controller.signal
            });
            if (!res.ok) return { ready: false, status: res.status >= 500 ? 'retry' : 'error' };
            return await res.json();
        } catch (err) {
            return { ready: false, status: 'retry', error: err };
        } finally {
            clearTimeout(timer);
        }
    }

    function warmUpHealth() {
        if (Date.now() - lastHealthReadyAt < HEALTH_CACHE_MS) return Promise.resolve(true);
        if (healthInFlight) return healthInFlight;

        const slowTimer = setTimeout(() => {
            if (!isSending) updateStatusUI('warming', "Waking up Sage's server...");
        }, HEALTH_SLOW_THRESHOLD_MS);

        const maxPollUntil = Date.now() + WARMUP_LIMIT_MS;

        healthInFlight = (async () => {
            try {
                while (Date.now() < maxPollUntil) {
                    const data = await pingHealthOnce(Math.min(HEALTH_TIMEOUT_MS, maxPollUntil - Date.now()));

                    if (data?.ready === true) {
                        lastHealthReadyAt = Date.now();
                        if (!isSending) updateStatusUI('ready', "Your guide to Thivakar's work");
                        return true;
                    }

                    if (data?.status === 'warming_up' || data?.status === 'retry') {
                        if (!isSending) updateStatusUI('warming', "Waking up Sage's server...");
                        await sleep(Math.min(HEALTH_POLL_INTERVAL_MS, Math.max(0, maxPollUntil - Date.now())));
                        continue;
                    }

                    return false;
                }
                return false;
            } finally {
                clearTimeout(slowTimer);
                if (!isSending && Date.now() - lastHealthReadyAt >= HEALTH_CACHE_MS) {
                    updateStatusUI('idle', "Your guide to Thivakar's work");
                }
                healthInFlight = null;
            }
        })();

        return healthInFlight;
    }

    // ── Chat Rendering & Sync Across Panels ───────────────────────────────
    let ragMessageTimestamps = [];
    let chatRateNotice = [];
    let chatRateNoticeTimer = null;
    let isSending = false;
    let activeChatRequest = null;

    function clearChatRateNotice() {
        clearTimeout(chatRateNoticeTimer);
        chatRateNoticeTimer = null;
        chatRateNotice.forEach(({ wrap }) => wrap.remove());
        chatRateNotice = [];
    }

    function chatRateWait() {
        const now = Date.now();
        ragMessageTimestamps = ragMessageTimestamps.filter(t => now - t < RAG_RATE_WINDOW_MS);
        return ragMessageTimestamps.length >= RAG_RATE_LIMIT ? ragMessageTimestamps[0] + RAG_RATE_WINDOW_MS - now : 0;
    }

    function showChatRateNotice(wait) {
        const text = `You can ask five questions per minute. Try again in ${Math.ceil(wait / 1000)} seconds.`;
        if (chatRateNotice.some(({ wrap }) => wrap.isConnected)) {
            chatRateNotice.forEach(({ bubbleEl }) => bubbleEl.textContent = text);
        } else {
            chatRateNotice = appendToAllPanels('ai', text, { isStatus: true });
        }
        clearTimeout(chatRateNoticeTimer);
        chatRateNoticeTimer = setTimeout(clearChatRateNotice, wait);
    }

    function appendReplyText(element, text) {
        const portfolioUrl = /https:\/\/(?:www\.linkedin\.com\/in\/thivakarparthiban|leetcode\.com\/u\/Thivakar_Parthiban|github\.com\/ThivakarSP(?:\/[\w-]+)?)\/?(?![\w/-])/gi;
        let end = 0;
        for (const match of text.matchAll(portfolioUrl)) {
            element.append(text.slice(end, match.index));
            const link = document.createElement('a');
            link.className = 'rag-reply-link';
            link.href = match[0];
            link.textContent = match[0];
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            element.append(link);
            end = match.index + match[0].length;
        }
        element.append(text.slice(end));
    }

    function createMessageBubble(role, text, options = {}) {
        const wrap = document.createElement('div');
        wrap.className = role === 'user' ? 'rag-message-wrap user' : 'rag-message-wrap';

        const bubbleEl = document.createElement('div');
        bubbleEl.className = role === 'user' ? 'rag-message user' : 'rag-message ai';
        if (options.isStatus) bubbleEl.classList.add('is-status');
        if (text && options.reveal && !isReducedMotion()) {
            const words = text.match(/\S+\s*|\s+/g) ?? [];
            // Lay out the complete reply once, then stagger short groups without shifting the chat.
            const groupSize = Math.max(1, Math.ceil(words.length / 24));
            for (let start = 0; start < words.length; start += groupSize) {
                const chunk = document.createElement('span');
                chunk.className = 'rag-reply-chunk';
                chunk.style.animationDelay = `${start / groupSize * 45}ms`;
                appendReplyText(chunk, words.slice(start, start + groupSize).join(''));
                bubbleEl.appendChild(chunk);
            }
        } else if (text) {
            if (role === 'ai') appendReplyText(bubbleEl, text);
            else bubbleEl.textContent = text;
        }

        if (typeof options.onRetry === 'function') {
            const retryRow = document.createElement('div');
            retryRow.className = 'rag-retry-row';
            const retryBtn = document.createElement('button');
            retryBtn.type = 'button';
            retryBtn.className = 'rag-retry-btn';
            retryBtn.textContent = 'Retry';
            retryBtn.addEventListener('click', () => {
                if (isSending) return;
                retryBtn.disabled = true;
                options.onRetry();
            });
            retryRow.appendChild(retryBtn);
            bubbleEl.appendChild(retryRow);
        }

        wrap.appendChild(bubbleEl);
        return { wrap, bubbleEl };
    }

    function scrollMessagesToBottom(container) {
        if (container) container.scrollTop = container.scrollHeight;
    }

    function showCompanionInvite() {
        if (typeof companionInvite?.showModal !== 'function' || companionInvite.open || !openFromHome ||
            (location.hash && location.hash !== '#home') || companionChoice !== null || welcomeActive ||
            isRested || isDrawerOpen || tourActive || isReducedMotion()) return;
        companionLine.textContent = supportsDesktopHints()
            ? 'Can I come along?'
            : 'Want to see me fly?';
        companionInvite.showModal();
    }

    function answerCompanionInvite(join, event) {
        companionInvite.close();
        setCompanion(join, event);
        if (join && !supportsDesktopHints()) startLoungeFlight();
        if (event.detail === 0 || event.type === 'cancel') loungeTour?.focus({ preventScroll: true });
    }

    function setCompanion(join, event) {
        if (join && isDrawerOpen) closeDrawer({ skipReconcile: true });
        companionChoice = join;
        writeStorage(SAGE_COMPANION_KEY, join ? 'fly' : 'solo');

        if (join && supportsDesktopHints()) {
            pointerX = event?.detail ? event.clientX : posX + HALF_STAGE;
            pointerY = event?.detail ? event.clientY : posY + HALF_STAGE;
            hasPointerMoved = true;
            if (isRested) recallSage();
        }
        if (!join && takeoffTimer !== null) playTone('dock');
        reconcileState('companion-choice');
    }

    function stopLoungeFlight() {
        if (loungeFlightTimer === null) return;
        clearTimeout(loungeFlightTimer);
        loungeFlightTimer = null;
        reconcileState('lounge-landing');
    }

    function startLoungeFlight() {
        if (isRested) recallSage();
        loungeFlightTimer = setTimeout(stopLoungeFlight, 3100);
        reconcileState('lounge-hover');
    }

    function launchFromLounge() {
        if (loungePerch) {
            loungePerch.setMounted(true);
            if (isReducedMotion()) return;
            follower.dataset.takeoff = '';
            takeoffStarted = performance.now();
            takeoffTimer = setTimeout(() => {
                takeoffTimer = null;
                delete follower.dataset.takeoff;
                follower.classList.add('flying');
                syncPortraitDock();
                playTone('launch');
                if (tourActive && !tourHud.classList.contains('is-active')) showTourStop(0);
                ensureStageLoop();
            }, 780);
            ensureStageLoop();
            return;
        }
        follower.dataset.takeoff = '';
        takeoffStarted = performance.now();
        const pose = sprite.querySelector('.sage-chat-figure')?.dataset.dockFlight;
        const steps = pose === 'mounted' ? [['mount', 1060]] :
            pose === 'ready' ? [['lift', 660], ['mount', 400]] :
                [['stand', 260], ['lift', 400], ['mount', 400]];
        function advance(index) {
            const step = steps[index];
            if (step) {
                const [pose, duration] = step;
                follower.dataset.launch = pose;
                takeoffTimer = setTimeout(() => advance(index + 1), duration);
                ensureStageLoop();
                return;
            }
            takeoffTimer = null;
            delete follower.dataset.takeoff;
            delete follower.dataset.launch;
            follower.classList.add('flying');
            syncPortraitDock();
            playTone('launch');
            if (tourActive && !tourHud.classList.contains('is-active')) showTourStop(0);
            ensureStageLoop();
        }
        advance(0);
    }

    function settleAtLounge() {
        if (loungePerch) {
            loungePerch.setMounted(false);
            if (isReducedMotion()) return;
            landingTimer = setTimeout(() => {
                landingTimer = null;
                syncPortraitDock();
            }, 660);
            return;
        }
        follower.dataset.launch = 'mount';
        landingTimer = setTimeout(() => {
            follower.dataset.launch = 'lift';
            landingTimer = setTimeout(() => {
                landingTimer = null;
                delete follower.dataset.launch;
                syncPortraitDock();
            }, 255);
        }, 185);
    }

    function cancelLoungeLanding() {
        landingStarted = null;
        follower.classList.remove('is-landing');
        if (landingTimer === null) return;
        clearTimeout(landingTimer);
        landingTimer = null;
        delete follower.dataset.launch;
    }

    function renderInitialOrStoredMessages() {
        const history = loadHistory();
        getChatPanels().forEach((panel) => {
            const container = panel.querySelector('.rag-messages');
            if (!container) return;
            container.innerHTML = '';

            if (history.length === 0) {
                if (hasLounge) {
                    const greeting = 'Ask me about a project, skill, or role in Thivakar’s portfolio.';
                    container.appendChild(createMessageBubble('ai', greeting).wrap);
                } else DEFAULT_GREETINGS.forEach((msg) => {
                    const { wrap } = createMessageBubble('ai', msg);
                    container.appendChild(wrap);
                });
            } else {
                history.forEach((item) => {
                    if (item.caseFile === true && item.text === "Here’s the notification fanout case file.") return;
                    const { wrap } = createMessageBubble(item.role, item.text);
                    container.appendChild(wrap);
                });
            }
            scrollMessagesToBottom(container);
        });
    }

    function appendToAllPanels(role, text, options = {}) {
        const created = [];
        getChatPanels().forEach((panel) => {
            const container = panel.querySelector('.rag-messages');
            if (!container) return;
            const item = createMessageBubble(role, text, options);
            container.appendChild(item.wrap);
            scrollMessagesToBottom(container);
            created.push({ container, ...item });
        });
        return created;
    }

    function appendThinkingToAllPanels() {
        const wraps = [];
        getChatPanels().forEach((panel) => {
            const container = panel.querySelector('.rag-messages');
            if (!container) return;
            const thinkingWrap = document.createElement('div');
            thinkingWrap.className = 'rag-message-wrap';
            const dots = document.createElement('div');
            dots.className = 'thinking-dots';
            dots.setAttribute('aria-label', 'Pocket Sage is thinking');
            dots.innerHTML = '<span></span><span></span><span></span>';
            thinkingWrap.appendChild(dots);
            container.appendChild(thinkingWrap);
            scrollMessagesToBottom(container);
            wraps.push({ container, wrap: thinkingWrap });
        });
        return wraps;
    }

    function setSendDisabled(disabled) {
        getChatPanels().forEach((panel) => {
            const btn = panel.querySelector('.rag-send');
            if (btn) btn.disabled = disabled;
        });
    }

    // ── Agentic Navigation & 30-Second Guided Tour ────────────────────────
    function highlightElementBriefly(el) {
        if (!el) return;
        el.classList.add('sage-tour-highlight');
        setTimeout(() => {
            if (!tourActive || tourHighlightedEl !== el) {
                el.classList.remove('sage-tour-highlight');
            }
        }, 2400);
    }

    function navigateToSection(sectionId) {
        if (!hasLounge) {
            window.location.href = `/index.html#${sectionId}`;
            return;
        }
        const target = document.getElementById(sectionId);
        if (target) {
            target.scrollIntoView({ behavior: isReducedMotion() ? 'auto' : 'smooth', block: 'start' });
            highlightElementBriefly(target);
        }
    }

    function triggerResumeDownload() {
        const existing = document.querySelector('a[href*="SDE_Resume"]');
        const a = existing || document.createElement('a');
        if (!existing) {
            a.href = '/SDE_Resume.pdf';
            a.setAttribute('download', 'Thivakar_Resume.pdf');
            document.body.appendChild(a);
            a.click();
            a.remove();
        } else {
            existing.click();
        }
        driveEmote('celebrate', 1200);
        playTone('celebrate');
    }

    const TOUR_STOPS = [
        {
            selector: '#about',
            label: 'Tour 1/3 · Engineering Profile',
            pitch: 'First, meet Thivakar. He builds backend systems that handle many requests at once and connects them to cloud services and AI tools.'
        },
        {
            selector: '#projects .dossier-item',
            label: 'Tour 2/3 · Featured Architecture',
            pitch: 'His FastAPI booking platform supports five reservation strategies, and his Go notification engine queues email, SMS and push jobs through Kafka and Asynq.'
        },
        {
            selector: '#tech',
            label: 'Tour 3/3 · Stack & Connect',
            pitch: 'Thivakar works with Go, Python, PostgreSQL, Redis and Kafka. Ask me about a project or head to Contact to reach him.'
        }
    ];

    function clearTourHighlight() {
        if (tourHighlightedEl) {
            tourHighlightedEl.classList.remove('sage-tour-highlight');
            tourHighlightedEl = null;
        }
    }

    function showTourStop(idx) {
        if (!tourActive) return;
        clearTimeout(tourTimer);
        clearTourHighlight();

        if (idx >= TOUR_STOPS.length) {
            stopTour(true);
            return;
        }

        tourIndex = idx;
        playTone('guide');
        const stop = TOUR_STOPS[idx];
        const el = document.querySelector(stop.selector);
        if (el) {
            tourHighlightedEl = el;
            el.classList.add('sage-tour-highlight');
            el.scrollIntoView({
                behavior: isReducedMotion() ? 'auto' : 'smooth',
                block: el.offsetHeight > window.innerHeight * 0.6 ? 'start' : 'center'
            });
        }

        const stepEl = tourHud.querySelector('.sage-tour-step');
        const pitchEl = tourHud.querySelector('.sage-tour-pitch');
        if (stepEl) stepEl.textContent = stop.label;
        if (pitchEl) pitchEl.textContent = stop.pitch;

        tourHud.classList.add('is-active');
        syncChoreographyPose();
        ensureStageLoop();

        tourTimer = setTimeout(() => showTourStop(idx + 1), TOUR_STEP_MS);
    }

    function startTour(event) {
        if (!hasLounge) {
            window.location.href = '/index.html?tour=1';
            return;
        }
        if (welcomeActive) dismissWelcomeStage(false);
        if (isRested) recallSage();
        if (isDrawerOpen) closeDrawer({ skipReconcile: true });
        if (supportsDesktopHints()) setCompanion(true, event);
        tourActive = true;
        reconcileState('tour-start');
        if (takeoffTimer === null) showTourStop(0);
    }

    function stopTour(completed = false) {
        if (!tourActive) return;
        clearTimeout(tourTimer);
        tourTimer = null;
        tourActive = false;
        clearTourHighlight();
        tourHud.classList.remove('is-active');
        if (completed) {
            driveEmote('celebrate', 1100);
            playTone('celebrate');
        }
        reconcileState('tour-stop');
    }

    function handleAgenticCommand(trimmed) {
        const lower = trimmed.toLowerCase().trim();
        let reply = null;
        let action = null;

        if (/^(show|go to|open|jump to)?\s*(backend\s+)?projects?$/.test(lower)) {
            reply = 'Here are Thivakar’s projects.';
            action = () => navigateToSection('projects');
        } else if (/^(go to|open|jump to)?\s*contact(\s+section)?$/.test(lower)) {
            reply = 'Taking you to the contact section.';
            action = () => navigateToSection('contact');
        } else if (/^(show|go to|open|jump to)?\s*(his\s+)?tech\s*stack$/.test(lower)) {
            reply = "Here are the technologies Thivakar works with.";
            action = () => navigateToSection('tech');
        } else if (/^(download|get|open)\s+(the\s+)?resume$/.test(lower)) {
            reply = 'Downloading Thivakar_Resume.pdf.';
            action = () => triggerResumeDownload();
        } else if (/^(start|run|begin)?\s*(30s|30\s*sec(ond)?|guided)\s+tour$/.test(lower)) {
            reply = 'Starting the 30-second guided tour of the portfolio.';
            action = () => startTour();
        } else if (/^(hi|hello|hey)[!. ]*$/.test(lower)) {
            reply = 'Hi! What would you like to know about Thivakar’s work?';
        } else if (/^is (now|this) (a )?good time to (talk|speak)\??$/.test(lower)) {
            reply = 'I’m here if you’d like to talk about Thivakar’s work. If you’d like to speak with him directly, send him a note through the contact section.';
        }

        if (!reply) return false;

        appendToAllPanels('user', trimmed);
        appendHistoryItem('user', trimmed);
        appendToAllPanels('ai', reply, { reveal: true });
        appendHistoryItem('ai', reply);
        setChatActivity('speaking', 1800);
        driveEmote('confirm', 900);
        playTone('reply');
        if (action) action();
        return true;
    }

    async function fetchChatWithRetry(message, sessionId, signal, onWarmupNotice) {
        const payload = { message, session_id: sessionId };
        if (activeAudience) payload.audience = activeAudience;

        // Share the probe started on focus. Only start the reply timeout once Sage is ready.
        const noticeTimer = setTimeout(onWarmupNotice, HEALTH_SLOW_THRESHOLD_MS);
        try {
            const ready = await warmUpHealth();
            if (signal.aborted) throw signal.reason;
            if (!ready) throw new Error('Sage did not become ready');
        } finally {
            clearTimeout(noticeTimer);
        }
        for (let attempt = 0; ; attempt++) {
            if (signal.aborted) throw signal.reason;
            updateStatusUI('busy', 'Thinking...');
            const controller = new AbortController();
            const cancel = () => controller.abort();
            signal.addEventListener('abort', cancel, { once: true });
            const timer = setTimeout(() => controller.abort(
                new DOMException('Chat timed out', 'TimeoutError')
            ), CHAT_TIMEOUT_MS);
            let response;
            try {
                response = await fetch(`${SAGE_API_URL}/api/chat`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                    signal: controller.signal
                });
                if (response.ok) return await response.json();
            } finally {
                clearTimeout(timer);
                signal.removeEventListener('abort', cancel);
            }

            const retryAfter = Number(response.headers.get('Retry-After'));
            if (response.status === 429 && retryAfter > 0 && retryAfter <= 10 && attempt === 0) {
                await sleep(retryAfter * 1000);
                continue;
            }
            if (response.status === 503 && retryAfter > 0 && attempt < MAX_CHAT_RETRIES) {
                onWarmupNotice();
                await sleep(Math.min(8000, Math.max(1500, retryAfter * 1000)));
                continue;
            }

            const error = new Error(`Chat request returned HTTP ${response.status}`);
            error.status = response.status;
            throw error;
        }
    }

    function setChatActivity(pose, idleAfterMs = 0) {
        clearTimeout(busyTimer);
        chatActivityPose = pose;
        reconcileState('chat-activity');
        if (idleAfterMs > 0) {
            busyTimer = setTimeout(() => {
                chatActivityPose = null;
                reconcileState('chat-activity-end');
            }, idleAfterMs);
        }
    }

    async function dispatchChatMessage(message, opts = {}) {
        const trimmed = (message || '').trim();
        if (!trimmed || isSending) return;
        recordActivity(true);

        if (!opts.isRetry && handleAgenticCommand(trimmed)) {
            opts.onAccepted?.();
            return;
        }

        if (!opts.isRetry) {
            const wait = chatRateWait();
            if (wait > 0) {
                showChatRateNotice(wait);
                return;
            }
            clearChatRateNotice();
            ragMessageTimestamps.push(Date.now());
            opts.onAccepted?.();
            appendToAllPanels('user', trimmed);
            appendHistoryItem('user', trimmed);
        }

        if (isRested) {
            isRested = false;
            writeStorage(SAGE_RESTED_KEY, '');
        }

        const request = new AbortController();
        activeChatRequest = request;
        isSending = true;
        setSendDisabled(true);
        setChatActivity('thinking');
        updateStatusUI('busy', 'Thinking...');

        const thinkingWraps = appendThinkingToAllPanels();
        let coldStartNoticeShown = false;

        try {
            const data = await fetchChatWithRetry(trimmed, getSessionId(), request.signal, () => {
                if (request.signal.aborted) return;
                updateStatusUI('warming', "Waking up Sage's server…");
                if (!coldStartNoticeShown) {
                    coldStartNoticeShown = true;
                    thinkingWraps.forEach(({ container, wrap }) => {
                        let notice = wrap.querySelector('.rag-coldstart-note');
                        if (!notice) {
                            notice = document.createElement('span');
                            notice.className = 'rag-coldstart-note';
                            notice.textContent = "Waking up Sage's server...";
                            wrap.appendChild(notice);
                            scrollMessagesToBottom(container);
                        }
                    });
                }
            });

            if (request.signal.aborted) return;
            thinkingWraps.forEach(({ wrap }) => wrap.remove());

            const answer = (data && data.answer) ? String(data.answer) : 'No response received.';
            appendHistoryItem('ai', answer);

            lastHealthReadyAt = Date.now();
            updateStatusUI('ready', "Your guide to Thivakar's work");
            setChatActivity('speaking', 2200);

            appendToAllPanels('ai', answer, { reveal: true });
            driveEmote('confirm', 900);
            playTone('reply');
        } catch (err) {
            if (request.signal.aborted) return;
            console.warn('Pocket Sage backend error:', err);
            thinkingWraps.forEach(({ wrap }) => wrap.remove());

            setChatActivity('error', 2800);
            driveEmote('error', 1100);
            playTone('form-error');
            lastHealthReadyAt = 0;
            let statusLabel = 'Connection failed';
            let friendlyMsg = 'I couldn’t connect to Sage. Check your connection and try again.';
            if (err?.status === 429) {
                statusLabel = 'Sage is temporarily busy';
                friendlyMsg = 'Give me a moment, then try again.';
            } else if (err?.status === 504 || err?.name === 'TimeoutError') {
                statusLabel = 'Reply timed out';
                friendlyMsg = 'My reply took too long. You can retry your question below.';
            } else if (err?.status === 502) {
                statusLabel = 'AI provider unavailable';
                friendlyMsg = 'My AI provider couldn’t answer right now. Please try again shortly.';
            } else if (err?.status >= 500 || err?.message === 'Sage did not become ready') {
                statusLabel = 'Sage is unavailable';
                friendlyMsg = 'Sage isn’t ready yet. Retry below to send the same question.';
            }
            updateStatusUI('error', statusLabel);

            const errorMessages = appendToAllPanels('ai', friendlyMsg, {
                onRetry: () => {
                    if (isSending) return;
                    errorMessages.forEach(({ wrap }) => wrap.remove());
                    dispatchChatMessage(trimmed, { isRetry: true });
                }
            });

        } finally {
            if (activeChatRequest === request) {
                activeChatRequest = null;
                isSending = false;
                setSendDisabled(false);
                sageBubbleRefresh();
            }
        }
    }

    function sendRagMessage(sourcePanel) {
        const input = sourcePanel ? sourcePanel.querySelector('.rag-input') : chatInput;
        if (!input) return;
        const message = input.value.trim();
        if (!message || isSending) return;
        dispatchChatMessage(message, {
            onAccepted: () => {
                playTone('send');
                getChatPanels().forEach((p) => {
                    const inp = p.querySelector('.rag-input');
                    if (inp) inp.value = '';
                });
            }
        });
    }

    function fillRagInput(text, sourcePanel) {
        const panel = sourcePanel || chatPanel;
        const input = panel.querySelector('.rag-input');
        if (!input) {
            dispatchChatMessage(text);
            return;
        }
        input.value = text;
        input.focus();
        warmUpHealth();
        setTimeout(() => sendRagMessage(panel), 150);
    }

    function handleRagInput(event) {
        if (event && event.key === 'Enter' && !event.isComposing) {
            event.preventDefault();
            const panel = event.target?.closest?.('.rag-widget, .sage-drawer, .sage-lounge');
            sendRagMessage(panel);
        }
    }

    async function clearConversation() {
        clearChatRateNotice();
        activeChatRequest?.abort();
        activeChatRequest = null;
        isSending = false;
        setSendDisabled(false);
        setChatActivity(null);
        updateStatusUI('idle', "Your guide to Thivakar's work");
        const oldSession = getSessionId();
        writeStorage(SAGE_HISTORY_KEY, '');
        setSessionId(generateUuid());
        renderInitialOrStoredMessages();
        driveEmote('wave', 900);
        try {
            await fetch(`${SAGE_API_URL}/api/session/${encodeURIComponent(oldSession)}`, { method: 'DELETE' });
        } catch (_) {
            // Non-blocking cleanup
        }
    }

    window.sendRagMessage = sendRagMessage;
    window.fillRagInput = fillRagInput;
    window.handleRagInput = handleRagInput;
    window.GlobalSage = {
        el: follower,
        getState: () => fsmState,
        set: (pose) => drivePose(pose),
        rest: restSage,
        recall: recallSage,
        toggleRest: toggleRestSage
    };
    window.PocketSage = {
        open: openChat,
        close: closeDrawer,
        toggle: toggleDrawer,
        clear: clearConversation,
        warmUp: warmUpHealth,
        rest: restSage,
        recall: recallSage,
        toggleRest: toggleRestSage,
        setAudience,
        getAudience: () => activeAudience || null,
        setAccent: applyAccent,
        getAccent: () => activeAccentHex,
        isAccentUnlocked: () => accentUnlocked,
        toggleSound,
        isSoundEnabled: () => audio.isEnabled(),
        startTour,
        stopTour,
        openHuntBriefing,
        startHunt: startChromaticHuntRound,
        stopHunt: stopChromaticHunt,
        openLeaderboard: () => openLeaderboard(null),
        closeLeaderboard,
        getState: () => fsmState,
        isRested: () => isRested,
        getApiUrl: () => SAGE_API_URL,
        get3D: () => sageInstance
    };

    // ── Chromatic Hunt Mini-Game & Top-5 Leaderboard ──────────────────────
    function readPersonalBest() {
        try {
            const raw = localStorage.getItem(SAGE_HUNT_PB_KEY) || readStorage(SAGE_HUNT_PB_KEY, '');
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            return parsed && typeof parsed.nodes === 'number' ? parsed : null;
        } catch (_) {
            return null;
        }
    }

    function writePersonalBest(nodes, avgMs) {
        const entry = { nodes, avg_ms: avgMs };
        try {
            localStorage.setItem(SAGE_HUNT_PB_KEY, JSON.stringify(entry));
        } catch (_) {
            // Fallback to sessionStorage
        }
        writeStorage(SAGE_HUNT_PB_KEY, JSON.stringify(entry));
    }

    function isBetterScore(nodes, avgMs, other) {
        if (!other) return true;
        if (nodes !== other.nodes) return nodes > other.nodes;
        return avgMs < other.avg_ms;
    }

    function refreshArenaPersonalBest() {
        if (!huntArenaEl) return;
        const pb = readPersonalBest();
        const pbEl = huntArenaEl.querySelector('[data-hunt-pb]');
        if (pbEl) {
            pbEl.textContent = pb ? `PB: ${pb.nodes} (${pb.avg_ms}ms)` : 'PB: —';
        }
    }

    function closeHuntBriefing() {
        isBriefingOpen = false;
        if (briefingModal) {
            briefingModal.classList.remove('is-open');
            briefingModal.setAttribute('aria-hidden', 'true');
        }
    }

    function openEmbeddedChase(showRanks = false) {
        const frame = document.getElementById("spellbound-chase-frame");
        if (!frame) return false;
        if (welcomeActive) dismissWelcomeStage(false);
        if (tourActive) stopTour(false);
        if (isDrawerOpen) closeDrawer({ skipReconcile: true });
        frame.scrollIntoView({ behavior: isReducedMotion() ? "auto" : "smooth", block: "start" });
        if (showRanks) {
            const focusRanks = () => {
                const ranks = frame.contentDocument?.getElementById('leaderboard-title');
                ranks?.focus();
                return Boolean(ranks);
            };
            if (!focusRanks()) frame.addEventListener('load', focusRanks, { once: true });
        }
        return true;
    }

    function openHuntBriefing() {
        if (openEmbeddedChase()) return;
        if (!hasHuntArena) {
            window.location.href = '/#chromatic-hunt';
            return;
        }
        if (welcomeActive) dismissWelcomeStage(false);
        if (tourActive) stopTour(false);
        if (isRested) recallSage();
        if (isDrawerOpen) closeDrawer({ skipReconcile: true });
        closeLeaderboard();

        if (hasHuntArena) {
            if (huntActive) stopChromaticHunt();
            huntArenaEl.setAttribute('data-hunt-state', 'briefing');
            refreshArenaPersonalBest();
            const sec = document.getElementById('chromatic-hunt') || huntArenaEl;
            sec.scrollIntoView({ behavior: isReducedMotion() ? 'auto' : 'smooth', block: 'center' });
            const startBtn = huntArenaEl.querySelector('.sage-arena-start-btn');
            if (startBtn) {
                setTimeout(() => startBtn.focus({ preventScroll: true }), isReducedMotion() ? 0 : 280);
            }
            return;
        }

        if (briefingModal) {
            if (huntActive) stopChromaticHunt();
            isBriefingOpen = true;
            briefingModal.classList.add('is-open');
            briefingModal.setAttribute('aria-hidden', 'false');
            const startBtn = briefingModal.querySelector('.sage-modal-start-btn');
            if (startBtn) requestAnimationFrame(() => startBtn.focus({ preventScroll: true }));
        }
    }

    function pickHuntNodeCoords() {
        if (hasHuntArena) {
            const w = Math.max(240, huntArenaField.clientWidth || 720);
            const h = Math.max(200, huntArenaField.clientHeight || 365);
            const padX = Math.min(44, Math.floor(w * 0.1));
            const padY = Math.min(40, Math.floor(h * 0.14));
            const minX = padX;
            const maxX = Math.max(minX + 40, w - padX);
            const minY = padY;
            const maxY = Math.max(minY + 40, h - padY);

            for (let tries = 0; tries < 25; tries++) {
                const x = minX + Math.random() * (maxX - minX);
                const y = minY + Math.random() * (maxY - minY);
                if (huntNodes.some((n) => Math.hypot(n.x - x, n.y - y) < 76)) continue;
                return { x: Math.round(x), y: Math.round(y) };
            }
            return {
                x: Math.round(minX + Math.random() * (maxX - minX)),
                y: Math.round(minY + Math.random() * (maxY - minY))
            };
        }

        const vw = window.innerWidth || 1280;
        const vh = window.innerHeight || 800;
        const padX = Math.min(90, Math.floor(vw * 0.12));
        const minY = 92;
        const maxY = Math.max(minY + 60, vh - 108);
        const maxX = Math.max(padX + 60, vw - padX);

        for (let tries = 0; tries < 25; tries++) {
            const x = padX + Math.random() * (maxX - padX);
            const y = minY + Math.random() * (maxY - minY);
            // Keep clear of bottom-right action bar & Sage
            if (x > vw - 270 && y > vh - 135) continue;
            if (Math.hypot(x - (posX + HALF_STAGE), y - (posY + HALF_STAGE)) < 95) continue;
            if (huntNodes.some((n) => Math.hypot(n.x - x, n.y - y) < 88)) continue;
            return { x: Math.round(x), y: Math.round(y) };
        }
        return {
            x: Math.round(padX + Math.random() * (maxX - padX)),
            y: Math.round(minY + Math.random() * (maxY - minY))
        };
    }

    function spawnHuntSplash(x, y) {
        if (isReducedMotion()) return;
        const splash = document.createElement('div');
        splash.className = hasHuntArena ? 'sage-hunt-splash is-arena-splash' : 'sage-hunt-splash';
        splash.style.left = `${x}px`;
        splash.style.top = `${y}px`;
        (hasHuntArena ? huntArenaField : document.body).appendChild(splash);
        setTimeout(() => splash.remove(), 500);
    }

    function syncArenaActionVisibility(playing) {
        if (!huntArenaEl) return;
        follower.classList.toggle('in-hunt', playing);
        if (runner) {
            runner.hidden = !playing;
            runner.classList.remove('paused', 'running');
        }
        huntArenaEl.setAttribute('data-hunt-state', playing ? 'playing' : 'briefing');
        const pauseBtn = huntArenaEl.querySelector('.sage-hunt-pause');
        const exitBtn = huntArenaEl.querySelector('.sage-hunt-exit');
        const top5Btn = huntArenaEl.querySelector('#sage-arena-topbar .sage-arena-top5-btn');
        if (pauseBtn) pauseBtn.hidden = !playing;
        if (exitBtn) exitBtn.hidden = !playing;
        if (top5Btn) top5Btn.hidden = playing;
    }

    function updateHuntHud() {
        const avgMs = huntNodesCaptured > 0 ? Math.round(huntTotalReactionMs / huntNodesCaptured) : 0;
        const remSec = Math.max(0, (HUNT_DURATION_MS - huntElapsedMs) / 1000);
        [huntHud, huntArenaEl].filter(Boolean).forEach((root) => {
            const nodesEl = root.querySelector('[data-hunt-nodes]');
            const avgEl = root.querySelector('[data-hunt-avg]');
            const timeEl = root.querySelector('[data-hunt-time]');
            const pauseBtn = root.querySelector('.sage-hunt-pause');
            if (nodesEl) nodesEl.textContent = String(huntNodesCaptured);
            if (avgEl) avgEl.textContent = `${avgMs}ms`;
            if (timeEl) timeEl.textContent = `${remSec.toFixed(1)}s`;
            if (pauseBtn) pauseBtn.textContent = huntPaused ? 'Resume' : 'Pause';
        });
    }

    function getNodeViewportCenter(nodeObj) {
        if (!hasHuntArena) return { x: nodeObj.x, y: nodeObj.y };
        const fieldRect = huntArenaField.getBoundingClientRect();
        return { x: fieldRect.left + nodeObj.x, y: fieldRect.top + nodeObj.y };
    }

    function updateHuntCompass() {
        if (!huntActive || huntPaused || huntNodes.length === 0) {
            huntCompassTarget = null;
            driveProximity(null);
            return;
        }
        const refX = hasPointerMoved ? pointerX : posX + HALF_STAGE;
        const refY = hasPointerMoved ? pointerY : posY + HALF_STAGE;
        let bestCenter = null;
        let minDist = Infinity;

        for (const node of huntNodes) {
            const center = getNodeViewportCenter(node);
            const dist = Math.hypot(center.x - refX, center.y - refY);
            node.el.classList.toggle('is-revealed', dist < 165);
            if (dist < minDist) {
                minDist = dist;
                bestCenter = center;
            }
        }

        huntCompassTarget = bestCenter;
        if (runner) {
            const field = huntArenaField.getBoundingClientRect();
            const target = clamp(bestCenter.x - field.left, 29, field.width - 29);
            const current = runner.getBoundingClientRect().left - field.left + runner.offsetWidth / 2;
            if (Math.abs(target - current) > 2) {
                runner.classList.toggle('faces-left', target < current);
                runner.classList.add('running');
            }
            runner.style.left = target + 'px';
            runner.classList.toggle('near', minDist < 165);
        }
        const prox = clamp(1 - minDist / 380, 0, 1);
        driveProximity(prox);
        ensureStageLoop();
    }

    function clearHuntNodes() {
        huntNodes.forEach((n) => n.el.remove());
        huntNodes = [];
        huntCompassTarget = null;
        driveProximity(null);
    }

    function spawnHuntNode() {
        if (!huntActive) return;
        const { x, y } = pickHuntNodeCoords();
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = hasHuntArena ? 'sage-hunt-node is-arena-node' : 'sage-hunt-node';
        btn.style.left = `${x}px`;
        btn.style.top = `${y}px`;
        btn.setAttribute('aria-label', 'Capture Chromatic Hunt node');
        btn.innerHTML = '<span class="sage-hunt-node-ring" aria-hidden="true"></span>';

        const nodeObj = { el: btn, x, y, spawnedAt: performance.now() };
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (!huntActive || huntPaused) return;
            captureHuntNode(nodeObj);
        });
        (hasHuntArena ? huntArenaField : document.body).appendChild(btn);
        huntNodes.push(nodeObj);
        updateHuntCompass();
    }

    function captureHuntNode(nodeObj) {
        const now = performance.now();
        const interval = clamp(Math.round(now - huntLastCaptureAt), 150, 8000);
        huntLastCaptureAt = now;
        huntTotalReactionMs += interval;
        huntNodesCaptured++;

        if (runner && !isReducedMotion()) {
            const milestone = huntNodesCaptured % 5 === 0;
            runner.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(' + (milestone ? -18 : -9) + 'px)' }, { transform: 'translateY(0)' }],
                { duration: milestone ? 420 : 260, easing: 'ease-out' });
        }
        spawnHuntSplash(nodeObj.x, nodeObj.y);
        nodeObj.el.remove();
        huntNodes = huntNodes.filter((n) => n !== nodeObj);

        if (huntNodesCaptured % 5 === 0) {
            driveEmote('celebrate', 1000);
            playTone('celebrate');
        } else {
            driveEmote('confirm', 650);
            playTone('wake');
        }

        spawnHuntNode();
        updateHuntHud();
    }

    function startChromaticHuntRound() {
        if (huntActive) return;
        if (welcomeActive) dismissWelcomeStage(false);
        if (tourActive) stopTour(false);
        if (isRested) recallSage();
        if (isDrawerOpen) closeDrawer({ skipReconcile: true });
        closeHuntBriefing();
        closeLeaderboard();
        hideBubble();

        if (hasHuntArena) {
            const r = huntArenaEl.getBoundingClientRect();
            if (r.top < 16 || r.bottom > (window.innerHeight || 800) - 16) {
                huntArenaEl.scrollIntoView({ behavior: isReducedMotion() ? 'auto' : 'smooth', block: 'center' });
            }
        }

        huntActive = true;
        setFlight(false);
        huntPaused = false;
        huntNodesCaptured = 0;
        huntElapsedMs = 0;
        huntTotalReactionMs = 0;
        huntLastTickAt = performance.now();
        huntLastCaptureAt = huntLastTickAt;

        syncArenaActionVisibility(true);
        if (!hasHuntArena) huntHud.classList.add('is-active');

        clearHuntNodes();
        for (let i = 0; i < HUNT_ACTIVE_NODES; i++) {
            spawnHuntNode();
        }
        updateHuntHud();
        syncChoreographyPose();
        ensureStageLoop();

        clearInterval(huntIntervalId);
        huntIntervalId = setInterval(() => {
            if (!huntActive || huntPaused) return;
            const now = performance.now();
            huntElapsedMs += Math.max(0, now - huntLastTickAt);
            huntLastTickAt = now;
            if (huntElapsedMs >= HUNT_DURATION_MS) {
                huntElapsedMs = HUNT_DURATION_MS;
                finishChromaticHunt();
                return;
            }
            updateHuntHud();
            updateHuntCompass();
        }, 100);
    }

    function togglePauseHunt() {
        if (!huntActive) return;
        if (huntPaused) {
            huntPaused = false;
            huntLastTickAt = performance.now();
            huntLastCaptureAt = huntLastTickAt;
            updateHuntCompass();
        } else {
            huntElapsedMs += Math.max(0, performance.now() - huntLastTickAt);
            huntPaused = true;
            driveProximity(null);
        }
        runner?.classList.toggle('paused', huntPaused);
        syncChoreographyPose();
        updateHuntHud();
    }

    function stopChromaticHunt() {
        if (!huntActive) return;
        huntActive = false;
        huntPaused = false;
        huntNodesCaptured = 0;
        huntElapsedMs = 0;
        huntTotalReactionMs = 0;
        clearInterval(huntIntervalId);
        huntIntervalId = null;
        huntHud.classList.remove('is-active');
        syncArenaActionVisibility(false);
        updateHuntHud();
        clearHuntNodes();
        reconcileState('hunt-exit');
    }

    function finishChromaticHunt() {
        const finalDuration = clamp(Math.round(huntElapsedMs), 1000, 30000);
        const rawAvg = huntNodesCaptured > 0 ? Math.round(huntTotalReactionMs / huntNodesCaptured) : 0;
        const maxAllowedAvg = huntNodesCaptured > 0 ? Math.floor((finalDuration + 2400) / huntNodesCaptured) : 0;
        const finalAvg = huntNodesCaptured > 0 ? clamp(Math.min(rawAvg, maxAllowedAvg), 150, finalDuration) : 0;
        const nodes = clamp(huntNodesCaptured, 0, 60);

        stopChromaticHunt();

        const prevPb = readPersonalBest();
        const beatPb = nodes >= 1 && isBetterScore(nodes, finalAvg, prevPb);
        if (beatPb) writePersonalBest(nodes, finalAvg);
        refreshArenaPersonalBest();
        if (nodes >= 5 || beatPb) unlockAccent();

        if (nodes >= 5 || beatPb) {
            driveEmote('celebrate', 1300);
            playTone('celebrate');
        } else {
            driveEmote('confirm', 900);
        }

        openLeaderboard({ nodes, avg_ms: finalAvg, duration_ms: finalDuration, beatPb });
    }

    function renderLeaderboardRows(rows) {
        const tbody = leaderboardCard.querySelector('.sage-lb-table tbody');
        if (!tbody) return;
        tbody.innerHTML = '';
        if (!Array.isArray(rows) || rows.length === 0) {
            const tr = document.createElement('tr');
            tr.innerHTML = '<td colspan="4" style="text-align:center;color:var(--text-dim);">No scores yet — claim #1!</td>';
            tbody.appendChild(tr);
            return;
        }
        rows.forEach((row) => {
            const tr = document.createElement('tr');
            tr.innerHTML = `<td>#${escapeHtml(row.rank)}</td><td>${escapeHtml(row.handle)}</td><td>${escapeHtml(row.nodes)}</td><td>${escapeHtml(row.avg_ms)}ms</td>`;
            tbody.appendChild(tr);
        });
    }

    let pendingRoundScore = null;

    async function fetchLeaderboard() {
        const statusEl = leaderboardCard.querySelector('.sage-lb-status');
        try {
            const res = await fetch(`${SAGE_API_URL}/leaderboard`, { cache: 'no-store' });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const data = await res.json();
            const list = Array.isArray(data.leaderboard) ? data.leaderboard : [];
            renderLeaderboardRows(list);
            if (statusEl && !statusEl.dataset.locked) statusEl.textContent = '';
            return list;
        } catch (_) {
            renderLeaderboardRows([]);
            if (statusEl) statusEl.textContent = 'Leaderboard offline right now — personal best saved locally.';
            return null;
        }
    }

    async function openLeaderboard(roundResult) {
        if (!roundResult && openEmbeddedChase(true)) return;
        if (!hasHuntArena) {
            window.location.href = '/#chromatic-hunt';
            return;
        }
        closeHuntBriefing();
        isLeaderboardOpen = true;
        pendingRoundScore = roundResult && roundResult.nodes >= 1 ? roundResult : null;

        const summaryEl = leaderboardCard.querySelector('.sage-lb-summary');
        const formEl = leaderboardCard.querySelector('.sage-lb-form');
        const inputEl = leaderboardCard.querySelector('.sage-lb-input');
        const statusEl = leaderboardCard.querySelector('.sage-lb-status');
        const pbEl = leaderboardCard.querySelector('.sage-lb-pb');

        if (statusEl) {
            delete statusEl.dataset.locked;
            statusEl.textContent = 'Loading Top 5...';
        }
        if (summaryEl) {
            if (roundResult) {
                summaryEl.hidden = false;
                summaryEl.innerHTML = `<span>Captured: <strong>${roundResult.nodes}</strong> nodes &middot; Avg: <strong>${roundResult.avg_ms}ms</strong></span><span>${roundResult.beatPb ? 'New Personal Best! Accent switcher unlocked.' : (roundResult.nodes >= 5 ? 'Great run! Accent switcher unlocked.' : 'Tip: Capture 5+ nodes or hit Top 5 to unlock custom Sage accents.')}</span>`;
            } else {
                summaryEl.hidden = true;
            }
        }
        if (formEl) formEl.hidden = true;

        const pb = readPersonalBest();
        if (pbEl) {
            pbEl.textContent = pb ? `PB: ${pb.nodes} nodes (${pb.avg_ms}ms)` : 'PB: —';
        }

        leaderboardCard.classList.add('is-open');
        leaderboardCard.setAttribute('aria-hidden', 'false');

        const list = await fetchLeaderboard();
        if (pendingRoundScore && formEl && inputEl) {
            const fifth = list && list.length >= 5 ? list[4] : null;
            const qualifiesTop5 = !list || list.length < 5 || isBetterScore(pendingRoundScore.nodes, pendingRoundScore.avg_ms, fifth);
            if (qualifiesTop5 || pendingRoundScore.beatPb) {
                formEl.hidden = false;
                inputEl.value = readStorage(SAGE_HUNT_HANDLE_KEY, '');
                const submitBtn = formEl.querySelector('button[type="submit"]');
                if (submitBtn) submitBtn.disabled = false;
                requestAnimationFrame(() => inputEl.focus());
            }
        }
    }

    function closeLeaderboard() {
        if (!isLeaderboardOpen) return;
        isLeaderboardOpen = false;
        pendingRoundScore = null;
        leaderboardCard.classList.remove('is-open');
        leaderboardCard.setAttribute('aria-hidden', 'true');
    }

    async function handleLeaderboardSubmit(e) {
        e.preventDefault();
        if (!pendingRoundScore) return;
        const formEl = leaderboardCard.querySelector('.sage-lb-form');
        const inputEl = leaderboardCard.querySelector('.sage-lb-input');
        const statusEl = leaderboardCard.querySelector('.sage-lb-status');
        const submitBtn = formEl ? formEl.querySelector('button[type="submit"]') : null;

        const handle = (inputEl ? inputEl.value : '').trim();
        if (!/^[A-Za-z0-9]{3,10}$/.test(handle)) {
            if (statusEl) {
                statusEl.dataset.locked = '1';
                statusEl.textContent = 'Enter 3–10 alphanumeric characters (A–Z, 0–9).';
            }
            return;
        }

        writeStorage(SAGE_HUNT_HANDLE_KEY, handle);
        if (submitBtn) submitBtn.disabled = true;
        if (statusEl) {
            statusEl.dataset.locked = '1';
            statusEl.textContent = 'Submitting score...';
        }

        try {
            const res = await fetch(`${SAGE_API_URL}/leaderboard`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    handle,
                    nodes: pendingRoundScore.nodes,
                    avg_ms: pendingRoundScore.avg_ms,
                    duration_ms: pendingRoundScore.duration_ms
                })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                if (submitBtn) submitBtn.disabled = false;
                if (statusEl) {
                    statusEl.textContent = res.status === 429
                        ? 'Rate limit reached — please wait a moment and retry.'
                        : (data.detail || `Could not submit (${res.status}).`);
                }
                return;
            }
            if (Array.isArray(data.leaderboard)) renderLeaderboardRows(data.leaderboard);
            if (formEl) formEl.hidden = true;
            if (data.is_top_5) {
                unlockAccent();
                driveEmote('celebrate', 1300);
                playTone('celebrate');
            }
            if (statusEl) {
                statusEl.textContent = data.is_top_5
                    ? `Ranked #${data.rank} on Top 5! Accent switcher unlocked.`
                    : 'Score submitted!';
            }
            pendingRoundScore = null;
        } catch (_) {
            if (submitBtn) submitBtn.disabled = false;
            if (statusEl) statusEl.textContent = 'Server offline — score kept in your local personal best.';
        }
    }

    // ── Event Wiring ──────────────────────────────────────────────────────
    function isTypingTarget(el) {
        if (!el) return false;
        const tag = el.tagName;
        return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || !!el.isContentEditable;
    }

    function wirePanelEvents(panel) {
        if (!panel) return;
        const input = panel.querySelector('.rag-input');
        const form = input?.form;
        const sendBtn = panel.querySelector('.rag-send');
        const clearBtn = panel.querySelector('.rag-clear-btn');
        const restBtn = panel.querySelector('.sage-rest-btn');
        const closeBtn = panel.querySelector('.sage-drawer-close');

        panel.addEventListener('pointerenter', () => warmUpHealth(), { once: true });

        if (input) {
            input.addEventListener('focus', () => {
                recordActivity(true);
                if (hasLounge) {
                    if (tourActive) stopTour();
                    stopLoungeFlight();
                    if (companionChoice) setCompanion(false);
                }
                warmUpHealth();
                if (hasLounge && !isSending && !chatActivityPose) setChatActivity('listening', 1200);
            });
            input.addEventListener('input', () => {
                recordActivity(true);
                if (!isSending && input.value.trim().length > 0) {
                    setChatActivity('listening', 2200);
                } else if (!isSending && chatActivityPose === 'listening') {
                    setChatActivity(null);
                }
            });
            input.addEventListener('blur', () => {
                if (!isSending && chatActivityPose === 'listening') setChatActivity(null);
            });
            if (!form) input.addEventListener('keydown', handleRagInput);
        }

        (form || sendBtn)?.addEventListener(form ? 'submit' : 'click', (e) => {
            e.preventDefault();
            if (form && document.activeElement !== input) input.focus({ preventScroll: true });
            sendRagMessage(panel);
        });

        if (clearBtn) {
            clearBtn.addEventListener('click', (e) => {
                e.preventDefault();
                clearConversation();
            });
        }

        if (restBtn) {
            restBtn.addEventListener('click', (e) => {
                e.preventDefault();
                toggleRestSage();
            });
        }

        if (closeBtn) {
            closeBtn.addEventListener('click', (e) => {
                e.preventDefault();
                closeDrawer();
            });
        }

        panel.querySelectorAll('.sage-audience-btn').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                setAudience(btn.getAttribute('data-audience') || '');
            });
        });

        panel.querySelectorAll('.sage-play-btn').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                openHuntBriefing();
            });
        });

        panel.querySelectorAll('.sage-trophy-btn').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                openLeaderboard(null);
            });
        });

        panel.querySelectorAll('.sage-accent-dot').forEach((dot) => {
            dot.addEventListener('click', (e) => {
                e.preventDefault();
                applyAccent(dot.getAttribute('data-accent-hex') || '#81947C');
            });
        });

        panel.querySelectorAll('.rag-chip').forEach((chip) => {
            if (chip.hasAttribute('onclick')) chip.removeAttribute('onclick');
            chip.addEventListener('click', (e) => {
                e.preventDefault();
                const q = chip.getAttribute('data-sage-chip') || chip.textContent.replace(/\s+/g, ' ').trim();
                if (q) fillRagInput(q, panel);
            });
        });

        if (input && input.hasAttribute('onkeydown')) input.removeAttribute('onkeydown');
        if (sendBtn && sendBtn.hasAttribute('onclick')) sendBtn.removeAttribute('onclick');
    }

    companionInvite?.addEventListener('click', (event) => {
        const choice = event.target.closest('[data-sage-companion]');
        if (choice && companionInvite.open) answerCompanionInvite(choice === companionJoin, event);
    });
    companionInvite?.addEventListener('cancel', (event) => {
        event.preventDefault();
        answerCompanionInvite(false, event);
    });

    loungeTour?.addEventListener('click', (event) => {
        if (tourActive) stopTour();
        if (supportsDesktopHints()) {
            setCompanion(!companionChoice || isRested, event);
            return;
        }
        if (isReducedMotion()) return;
        if (loungeFlightTimer !== null) {
            stopLoungeFlight();
            return;
        }
        startLoungeFlight();
    });
    wirePanelEvents(chatPanel);

    launcher?.addEventListener('pointerenter', () => warmUpHealth());
    launcher?.addEventListener('click', (e) => {
        e.preventDefault();
        toggleDrawer();
    });

    const huntPauseBtn = huntHud.querySelector('.sage-hunt-pause');
    const huntExitBtn = huntHud.querySelector('.sage-hunt-exit');
    if (huntPauseBtn) huntPauseBtn.addEventListener('click', () => togglePauseHunt());
    if (huntExitBtn) huntExitBtn.addEventListener('click', () => stopChromaticHunt());

    if (huntArenaEl) {
        refreshArenaPersonalBest();
        runner?.addEventListener('transitionend', e => {
            if (e.propertyName === 'left') runner.classList.remove('running');
        });
        huntArenaField.addEventListener('pointerdown', e => {
            if (!huntActive || huntPaused) return;
            pointerX = e.clientX;
            pointerY = e.clientY;
            hasPointerMoved = true;
            updateHuntCompass();
        });
        const arenaStartBtn = huntArenaEl.querySelector('.sage-arena-start-btn');
        const arenaPauseBtn = huntArenaEl.querySelector('.sage-hunt-pause');
        const arenaExitBtn = huntArenaEl.querySelector('.sage-hunt-exit');
        if (arenaStartBtn) arenaStartBtn.addEventListener('click', () => startChromaticHuntRound());
        if (arenaPauseBtn) arenaPauseBtn.addEventListener('click', () => togglePauseHunt());
        if (arenaExitBtn) arenaExitBtn.addEventListener('click', () => stopChromaticHunt());
        huntArenaEl.querySelectorAll('.sage-arena-top5-btn').forEach((btn) => {
            btn.addEventListener('click', () => openLeaderboard(null));
        });
    }

    if (briefingModal) {
        const modalCloseBtn = briefingModal.querySelector('.sage-briefing-close');
        const modalStartBtn = briefingModal.querySelector('.sage-modal-start-btn');
        const modalTop5Btn = briefingModal.querySelector('.sage-modal-top5-btn');
        if (modalCloseBtn) modalCloseBtn.addEventListener('click', () => closeHuntBriefing());
        if (modalStartBtn) modalStartBtn.addEventListener('click', () => startChromaticHuntRound());
        if (modalTop5Btn) modalTop5Btn.addEventListener('click', () => openLeaderboard(null));
    }

    const lbCloseBtn = leaderboardCard.querySelector('.sage-lb-close');
    const lbReplayBtn = leaderboardCard.querySelector('.sage-lb-replay');
    const lbForm = leaderboardCard.querySelector('.sage-lb-form');
    if (lbCloseBtn) lbCloseBtn.addEventListener('click', () => closeLeaderboard());
    if (lbReplayBtn) lbReplayBtn.addEventListener('click', () => startChromaticHuntRound());
    if (lbForm) lbForm.addEventListener('submit', handleLeaderboardSubmit);

    // 404 Rescue buttons
    const rescueAskBtn = document.getElementById('sage-404-ask-btn');
    if (rescueAskBtn) rescueAskBtn.addEventListener('click', openChat);
    const rescuePlayBtn = document.getElementById('sage-404-play-btn');
    if (rescuePlayBtn) rescuePlayBtn.addEventListener('click', () => openHuntBriefing());

    bubble.addEventListener('pointerenter', () => warmUpHealth());
    bubble.addEventListener('click', (e) => {
        e.preventDefault();
        if (typeof bubbleActionHandler === 'function') {
            const fn = bubbleActionHandler;
            hideBubble();
            fn();
            return;
        }
        openChat();
    });
    bubble.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            bubble.click();
        }
    });

    // Global keyboard shortcuts: Escape, /, Ctrl+K, Alt+S, Shift+R
    if (loungeOptions) {
        document.addEventListener('click', (event) => {
            if (!loungeOptions.open) return;
            const inside = loungeOptions.contains(event.target);
            if (inside && event.target.closest('.sage-lounge-menu button')) {
                loungeOptions.querySelector('summary').focus();
            } else if (inside) {
                return;
            }
            loungeOptions.open = false;
        });
    }
    document.addEventListener('keydown', (e) => {
        recordActivity(true);
        if (companionInvite?.open) return;

        if (welcomeActive && (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape')) {
            if (e.key !== 'Escape' && e.target?.closest('#sage-welcome-stage button')) return;
            e.preventDefault();
            playTone('welcome');
            dismissWelcomeStage(false);
            return;
        }

        if (e.key === 'Escape') {
            if (loungeOptions?.open) {
                e.preventDefault();
                loungeOptions.open = false;
                loungeOptions.querySelector('summary').focus();
                return;
            }
            const lightbox = document.getElementById('certLightboxModal');
            if (lightbox && lightbox.classList.contains('is-open')) return;
            if (isLeaderboardOpen) {
                e.preventDefault();
                closeLeaderboard();
                return;
            }
            if (isBriefingOpen) {
                e.preventDefault();
                closeHuntBriefing();
                return;
            }
            if (huntActive) {
                e.preventDefault();
                stopChromaticHunt();
                return;
            }
            if (tourActive) {
                e.preventDefault();
                stopTour(false);
                return;
            }
            if (isDrawerOpen) {
                e.preventDefault();
                closeDrawer();
            }
            return;
        }

        if (isTypingTarget(e.target)) return;

        const isSlash = e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey;
        const isCtrlK = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k';
        if (isSlash || isCtrlK) {
            e.preventDefault();
            quickSummonChat();
            return;
        }

        const isAltS = e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 's';
        const isShiftR = e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && e.key === 'R';
        if (isAltS || isShiftR) {
            e.preventDefault();
            toggleRestSage();
        }
    });

    // ── Expressive Micro-Interactions: Card Glance, Celebrate & Linger ────
    let lingerTimer = null;
    let hoveredDossierCard = null;

    function clearLingerTimer() {
        clearTimeout(lingerTimer);
        lingerTimer = null;
    }

    document.addEventListener('pointerenter', (e) => {
        const target = e.target && e.target.closest
            ? e.target.closest('.dossier-item, .bento-card, .btn-cta, .btn-ghost, .action-btn')
            : null;
        if (!target) return;

        if (!isReducedMotion() && !huntActive) {
            const r = target.getBoundingClientRect();
            glanceTarget = {
                x: r.left + r.width / 2,
                y: r.top + r.height / 2,
                until: performance.now() + 900
            };
            ensureStageLoop();
        }
    }, true);

    document.querySelectorAll('.dossier-item').forEach((card) => {
        card.addEventListener('mouseenter', () => {
            if (isDrawerOpen || isRested || welcomeActive || tourActive || huntActive) return;
            hoveredDossierCard = card;
            clearLingerTimer();
            const titleEl = card.querySelector('h3');
            const title = titleEl ? titleEl.textContent.trim() : 'this project';
            lingerTimer = setTimeout(() => {
                if (hoveredDossierCard === card && !isDrawerOpen && !isRested && !tourActive && !huntActive) {
                    showBubbleText('linger-project-' + title, 'Want the 10-second summary?', 5500, () => {
                        if (!isDrawerOpen) openChat();
                        fillRagInput(`Give me a 10-second summary of ${title}.`);
                    });
                }
            }, LINGER_DELAY_MS);
        });

        card.addEventListener('mouseleave', () => {
            if (hoveredDossierCard === card) {
                hoveredDossierCard = null;
                clearLingerTimer();
            }
        });
    });

    // Celebrate on resume download, mailto, or project/GitHub click
    document.addEventListener('click', (e) => {
        const celTarget = e.target && e.target.closest
            ? e.target.closest('a[download], a[href*="SDE_Resume"], a[href^="mailto:"], .dossier-actions a, .case-actions-bar a')
            : null;
        if (celTarget && !isRested) {
            driveEmote('celebrate', 1200);
            playTone('celebrate');
        }
    });

    document.addEventListener('copy', () => {
        if (!isRested) {
            driveEmote('celebrate', 1100);
            playTone('celebrate');
        }
    });

    // Periodic subtle edge 'peek' + 45s inactivity doze
    setInterval(() => {
        if (document.hidden || isRested || isSending || isDrawerOpen || welcomeActive || tourActive) return;
        const idleMs = Date.now() - lastActivityAt;
        if (!isDozing && fsmState === STATES.DOCKED_HOME && idleMs > DOZE_IDLE_MS) {
            isDozing = true;
            syncChoreographyPose();
            return;
        }
        if (!isDozing && !isReducedMotion() && fsmState === STATES.DOCKED_HOME && idleMs > 6000) {
            driveEmote('peek', 900);
        }
    }, 6000);

    // ── Section Prompts & Scroll Listeners ──────
    let contactLingerTimer = null;
    if (hasLounge && typeof IntersectionObserver !== 'undefined') {
        const sectionObserver = new IntersectionObserver(
            (entries) => {
                let best = null;
                for (const entry of entries) {
                    if (entry.isIntersecting && (!best || entry.intersectionRatio > best.intersectionRatio)) {
                        best = entry;
                    }
                }
                if (!best) return;
                const secId = best.target.id;
                if (secId !== activeSection) {
                    activeSection = secId;
                    refreshAllPanelChips();

                    clearTimeout(contactLingerTimer);
                    if (secId === 'contact' && !isDrawerOpen && !isRested && !tourActive && !huntActive) {
                        contactLingerTimer = setTimeout(() => {
                            if (activeSection === 'contact' && !isDrawerOpen && !isRested && !tourActive && !huntActive) {
                                const emailLink = document.getElementById('portfolio-email');
                                if (!emailLink) return;
                                const email = emailLink.href.slice('mailto:'.length);
                                showBubbleText('linger-contact', `Copy ${email}?`, 5500, async () => {
                                    try {
                                        await navigator.clipboard.writeText(email);
                                        driveEmote('celebrate', 1100);
                                        playTone('celebrate');
                                        showBubbleText('copied-email', `Copied ${email}`, 2500);
                                    } catch {
                                        showBubbleText('email', email, 4000, () => emailLink.click());
                                    }
                                });
                            }
                        }, LINGER_DELAY_MS);
                    }
                }

                if (fsmState === STATES.FOLLOWING && !chatActivityPose && !isDrawerOpen && !isRested && !tourActive) {
                    if (secId !== 'home' && SAGE_SECTION_LINES[secId]) {
                        showBubbleText(secId, SAGE_SECTION_LINES[secId], 4500);
                    }
                }
            },
            { rootMargin: '-45% 0px -45% 0px', threshold: 0 }
        );

        SAGE_SECTIONS.forEach((id) => {
            const el = document.getElementById(id);
            if (el) sectionObserver.observe(el);
        });
    }

    // Abort tour on manual wheel/touch scroll
    window.addEventListener('wheel', () => {
        if (tourActive) stopTour(false);
    }, { passive: true });
    window.addEventListener('touchmove', () => {
        if (tourActive) stopTour(false);
    }, { passive: true });

    let scrollSyncPending = false;
    window.addEventListener(
        'scroll',
        () => {
            recordActivity(true);
            const now = performance.now();
            const dt = Math.max(0.016, (now - lastScrollTime) / 1000);
            const curScrollY = window.scrollY || 0;
            scrollVelY = clamp((curScrollY - lastScrollY) / dt, -900, 900);
            lastScrollY = curScrollY;
            lastScrollTime = now;

            if (welcomeActive) {
                dismissWelcomeStage(false);
            }
            if (!scrollSyncPending) {
                scrollSyncPending = true;
                requestAnimationFrame(() => {
                    scrollSyncPending = false;
                    if (huntActive && !huntPaused) updateHuntCompass();
                    ensureStageLoop();
                });
            }
        },
        { passive: true }
    );

    window.addEventListener('resize', () => {
        reconcileState('resize');
        ensureStageLoop();
    }, { passive: true });

    document.addEventListener('visibilitychange', () => {
        if (document.hidden) stopStageLoop();
        else ensureStageLoop();
    });

    if (typeof reduceMotionQuery.addEventListener === 'function') {
        reduceMotionQuery.addEventListener('change', () => {
            if (isReducedMotion()) {
                cancelLoungeLanding();
                stopLoungeFlight();
            }
            reconcileState('reduced-motion');
        });
    }
    if (typeof coarsePointerQuery.addEventListener === 'function') {
        coarsePointerQuery.addEventListener('change', () => reconcileState('pointer-change'));
    }

    // ── Boot Sequence ─────────────────────────────────────────────────────
    function boot() {
        initInvertedCursor();
        renderInitialOrStoredMessages();

        let wantTourOnBoot = false;
        try {
            wantTourOnBoot = new URLSearchParams(window.location.search).get('tour') === '1';
        } catch (_) {
            wantTourOnBoot = false;
        }

        const wasAlreadyWelcomed = readStorage(SAGE_WELCOMED_KEY, '') === '1';
        const showStage1 =
            hasLounge &&
            !window.location.hash &&
            window.scrollY === 0 &&
            !isRested &&
            !wasAlreadyWelcomed &&
            !isReducedMotion() &&
            !wantTourOnBoot;

        if (showStage1) {
            welcomeActive = true;
            writeStorage(SAGE_WELCOMED_KEY, '1');
            mountWelcomeStage();
        } else {
            document.documentElement.classList.remove('sage-intro-pending');
        }

        const initialState = computeDesiredState();
        fsmState = initialState;

        let initialPose = 'idle';
        if (initialState === STATES.RESTING) initialPose = 'resting';
        else if (initialState === STATES.WELCOME) initialPose = 'welcome';
        else if (initialState === STATES.FOLLOWING) initialPose = 'following';
        else if (pageKind === '404') initialPose = 'lost';

        if (PixelSage && typeof PixelSage.create === 'function') {
            sageInstance = PixelSage.create(sprite, {
                initialPose: initialPose,
                initialState: initialPose,
                theme: 'auto',
                accentColor: activeAccentHex,
                scale: 1,
                dockPose: hasLounge ? getSageChatPose() : null,
                respectReducedMotion: true
            });
            if (hasLounge) loungePerch = mountSagePerch(sprite, lounge);
        }

        lounge?.addEventListener('animationend', () => ensureStageLoop());
        if (lounge && typeof IntersectionObserver !== 'undefined') {
            new IntersectionObserver(([entry]) => {
                if (entry.isIntersecting && !welcomeActive) hideBubble();
            }).observe(lounge);
        }
        if (drawer) {
            drawer.addEventListener('transitionend', () => ensureStageLoop());
        }

        const initialPoseTarget = getCurrentTargetPose();
        posX = initialPoseTarget.x;
        posY = initialPoseTarget.y;
        posScale = initialPoseTarget.scale;
        stageInitialized = true;
        applyStageTransform(posX, posY, posScale);
        follower.classList.add('is-ready');

        syncChoreographyPose();
        updateRestAndLauncherUI();
        ensureStageLoop();

        if (!welcomeActive) {
            showCompanionInvite();
            if (hasLounge && !wasAlreadyWelcomed && isReducedMotion() && !wantTourOnBoot && !window.location.hash) {
                writeStorage(SAGE_WELCOMED_KEY, '1');
            }
            if (hasLounge && wasAlreadyWelcomed && !isRested && !isReducedMotion()) {
                driveEmote('wave', 950);
            }
            if (wantTourOnBoot && hasLounge) {
                setTimeout(() => startTour(), 350);
            } else if (hasLounge && window.location.hash === '#rag-input') {
                quickSummonChat();
            } else if (!hasLounge && !isRested) {
                const subpageLine =
                    pageKind === '404'
                        ? 'Lost route? Try Back to Home or ask me!'
                        : 'Ask me about this architecture or Thivakar’s stack.';
                setTimeout(() => {
                    if (!isDrawerOpen && !isRested) showBubbleText(pageKind, subpageLine, 4200);
                }, 700);
            }
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})();
