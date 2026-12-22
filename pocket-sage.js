/**
 * Pocket Sage — Unified Frontend Controller, Choreography FSM & Companion Suite
 * Features:
 *  - Two-stage full-screen monochrome Welcome on index.html -> smooth glide to #home-dock
 *  - Explicit FSM (WELCOME, DOCKED_HOME, FOLLOWING, DOCKED_CHAT, RESTING) + 30s Guided Tour
 *  - Single-layer fixed #sage-follower stage with rAF spring physics & velocity lean (cursor + scroll)
 *  - Expressive 3D micro-interactions (typing listen, card glance, edge peek, celebrate, 45s doze, 404 lost)
 *  - Page-aware smart prompts, linger nudges, agentic navigation, 404 rescue, Audience & Sound toggles
 *  - Single always-visible bottom Rest Sage / Wake Sage toggle pill + Alt+S / Shift+R / / / Ctrl+K / Escape
 */
import PixelSage from './pixel-sage.js?v=portrait2';

(function initPocketSageModule() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    if (window.__POCKET_SAGE_INITIALIZED__) return;
    window.__POCKET_SAGE_INITIALIZED__ = true;

    // ── Config & Storage Keys ─────────────────────────────────────────────
    const SAGE_SESSION_KEY = 'pocket_sage_session_id';
    const SAGE_HISTORY_KEY = 'pocket_sage_history_v1';
    const SAGE_RESTED_KEY = 'pocketSageRested';
    const SAGE_WELCOMED_KEY = 'pocketSageWelcomed';
    const SAGE_AUDIENCE_KEY = 'pocketSageAudience';
    const SAGE_SOUND_KEY = 'pocketSageSound';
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
    const RAG_RATE_WINDOW_MS = 60 * 1000;
    const HEALTH_TIMEOUT_MS = 65000;
    const HEALTH_SLOW_THRESHOLD_MS = 2000;
    const HEALTH_POLL_INTERVAL_MS = 2500;
    const CHAT_TIMEOUT_MS = 35000;
    const MAX_CHAT_RETRIES = 3;

    const SPRITE_BASE_SIZE = 220;
    const STAGE_SIZE = 84;
    const HALF_STAGE = STAGE_SIZE / 2;
    const VIEWPORT_PAD = 14;
    const WELCOME_DURATION_MS = 6000;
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
        tech: 'Languages, distributed systems, and tools in rotation.',
        projects: 'Four builds — open any row for system details.',
        testimonials: 'Feedback from teammates and collaborators.',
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
        testimonials: ['How do teams describe him?', 'Download resume', '30s Tour'],
        accreditations: ['Microsoft DP-800 details?', 'List certifications', 'Download resume'],
        'chromatic-hunt': ['How do I play Spellbound Chase?', 'Show backend projects', 'Go to contact'],
        contact: ['How to reach Thivakar?', 'Open to backend roles?', 'Download resume']
    };

    function clamp(v, min, max) {
        return Math.max(min, Math.min(max, v));
    }

    function resolveApiUrl() {
        try {
            const params = new URLSearchParams(window.location.search);
            const override = params.get('sage_api') || window.__POCKET_SAGE_API_URL__;
            if (override) return String(override).replace(/\/+$/, '');
        } catch (_) {
            // Ignore URL parsing issues
        }
        const host = window.location.hostname;
        if (host === 'localhost' || host === '127.0.0.1' || host === '[::1]') {
            return 'http://localhost:8000';
        }
        return 'https://pocket-sage-backend.onrender.com';
    }

    const SAGE_API_URL = resolveApiUrl();

    function getTimeOfDayGreeting() {
        const h = new Date().getHours();
        if (h >= 5 && h < 12) return 'Good morning.';
        if (h >= 12 && h < 17) return 'Good afternoon.';
        if (h >= 17 && h < 22) return 'Good evening.';
        return 'Late-night browsing?';
    }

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
        if (window.crypto && typeof window.crypto.randomUUID === 'function') {
            return window.crypto.randomUUID();
        }
        return 'sage-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
    }

    function getSessionId() {
        let id = readStorage(SAGE_SESSION_KEY, '');
        if (!id) {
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

    function appendHistoryItem(role, text, sources) {
        const items = loadHistory();
        const entry = { role, text };
        if (Array.isArray(sources) && sources.length > 0) entry.sources = sources;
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

    // ── Minimal Retro Monochrome Web Audio SFX (Muted by Default) ─────────
    let isSoundEnabled = readStorage(SAGE_SOUND_KEY, '0') === '1';
    let audioCtx = null;

    function playTone(kind) {
        if (!isSoundEnabled || isReducedMotion()) return;
        const AudioCtor = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtor) return;
        try {
            if (!audioCtx) audioCtx = new AudioCtor();
            if (audioCtx.state === 'suspended') audioCtx.resume();

            const seq =
                kind === 'wake' ? [440, 660] :
                kind === 'dock' ? [280] :
                kind === 'celebrate' ? [523, 659, 784] :
                [523, 784];

            const now = audioCtx.currentTime;
            seq.forEach((freq, idx) => {
                const osc = audioCtx.createOscillator();
                const gain = audioCtx.createGain();
                osc.type = kind === 'dock' ? 'triangle' : 'sine';
                osc.frequency.setValueAtTime(freq, now + idx * 0.065);
                gain.gain.setValueAtTime(0.0001, now + idx * 0.065);
                gain.gain.exponentialRampToValueAtTime(0.025, now + idx * 0.065 + 0.015);
                gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.065 + 0.085);
                osc.connect(gain);
                gain.connect(audioCtx.destination);
                osc.start(now + idx * 0.065);
                osc.stop(now + idx * 0.065 + 0.095);
            });
        } catch (_) {
            // Ignore audio restriction errors
        }
    }

    // ── Page & Dock Anchor Discovery ──────────────────────────────────────
    function detectPageKind() {
        const path = (window.location.pathname || '').toLowerCase();
        if (path.includes('project-detail')) return 'project-detail';
        if (path.includes('404')) return '404';
        if (document.querySelector('.hero-right .rag-widget')) return 'home';
        return 'subpage';
    }

    const pageKind = detectPageKind();
    const inlineWidget = pageKind === 'home' ? document.querySelector('.hero-right .rag-widget') : null;
    const hasInlineWidget = !!inlineWidget;
    if (!hasInlineWidget && document.body) {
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
                    <button type="button" class="sage-mini-tool sage-play-btn" aria-label="Play the Sage mini-game" title="Play Sage mini-game">&#9670; Play</button>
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

    function normalizeInlineWidget(widget) {
        if (!widget) return null;
        const header = widget.querySelector('.rag-header');
        if (header) {
            let left = header.querySelector('.rag-header-left');
            if (!left) {
                left = document.createElement('div');
                left.className = 'rag-header-left';
                Array.from(header.childNodes).forEach((node) => left.appendChild(node));
                header.appendChild(left);
            }

            if (!left.querySelector('#home-dock')) {
                const dock = document.createElement('div');
                dock.id = 'home-dock';
                dock.className = 'sage-dock-slot';
                dock.setAttribute('aria-hidden', 'true');
                left.insertBefore(dock, left.firstChild);
            }

            const subtitleEl = header.querySelector('.rag-header-subtitle');
            if (subtitleEl && !subtitleEl.querySelector('.rag-status-dot')) {
                const text = subtitleEl.textContent.trim() || "Your guide to Thivakar's work";
                subtitleEl.innerHTML = '';
                const dot = document.createElement('span');
                dot.className = 'rag-status-dot';
                dot.setAttribute('aria-hidden', 'true');
                const span = document.createElement('span');
                span.className = 'rag-status-label';
                span.textContent = text;
                subtitleEl.appendChild(dot);
                subtitleEl.appendChild(span);
            }

            let actions = header.querySelector('.rag-header-actions');
            if (!actions) {
                actions = document.createElement('div');
                actions.className = 'rag-header-actions';
                header.appendChild(actions);
            }
            if (!actions.querySelector('.sage-sound-btn')) {
                const soundBtn = document.createElement('button');
                soundBtn.type = 'button';
                soundBtn.className = 'rag-header-btn sage-sound-btn';
                soundBtn.textContent = isSoundEnabled ? 'SFX' : 'Mute';
                soundBtn.setAttribute('aria-label', 'Toggle Sage sound effects');
                soundBtn.setAttribute('aria-pressed', isSoundEnabled ? 'true' : 'false');
                actions.insertBefore(soundBtn, actions.firstChild);
            }
            if (!actions.querySelector('.sage-rest-btn')) {
                const restBtn = document.createElement('button');
                restBtn.type = 'button';
                restBtn.className = 'rag-header-btn sage-rest-btn';
                restBtn.textContent = 'Rest';
                restBtn.setAttribute('aria-label', 'Rest Pocket Sage');
                restBtn.setAttribute('aria-pressed', 'false');
                restBtn.title = 'Rest or wake Sage (Alt+S)';
                actions.insertBefore(restBtn, actions.firstChild);
            }
            if (!actions.querySelector('.rag-clear-btn')) {
                const clearBtn = document.createElement('button');
                clearBtn.type = 'button';
                clearBtn.className = 'rag-header-btn rag-clear-btn';
                clearBtn.textContent = 'Clear';
                clearBtn.setAttribute('aria-label', 'Clear conversation');
                actions.appendChild(clearBtn);
            }
        }

        // Upgrade suggestions area with audience toggle + smart prompts slot
        const oldSuggestions = widget.querySelector('.rag-suggestions');
        if (oldSuggestions && !widget.querySelector('.sage-chat-controls')) {
            const wrapper = document.createElement('div');
            wrapper.innerHTML = buildControlsMarkup(getSmartPrompts());
            oldSuggestions.replaceWith(...Array.from(wrapper.children));
        }

        return widget;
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

    function createDrawerAndBarDom() {
        let drawer = document.getElementById('sage-drawer');
        if (!drawer) {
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
                        <button type="button" class="rag-header-btn sage-sound-btn" aria-label="Toggle Sage sound effects" aria-pressed="${isSoundEnabled}">${isSoundEnabled ? 'SFX' : 'Mute'}</button>
                        <button type="button" class="rag-header-btn sage-rest-btn" aria-label="Rest Pocket Sage" aria-pressed="false" title="Rest or wake Sage (Alt+S)">Rest</button>
                        <button type="button" class="rag-header-btn rag-clear-btn" aria-label="Clear conversation">Clear</button>
                        <button type="button" class="rag-header-btn sage-drawer-close" aria-label="Close Pocket Sage">ESC &times;</button>
                    </div>
                </div>
                <div class="rag-messages" role="log" aria-live="polite" aria-label="Chat messages"></div>
                ${buildControlsMarkup(getSmartPrompts())}
                <div class="rag-input-area">
                    <input type="text" class="rag-input" placeholder="Ask Pocket Sage... (/ or Ctrl+K)" aria-label="Ask a question" maxlength="500">
                    <button type="button" class="rag-send" aria-label="Send message">Send</button>
                </div>
            `;
            document.body.appendChild(drawer);
        }

        let actionBar = document.getElementById('sage-action-bar');
        if (!actionBar) {
            actionBar = document.createElement('div');
            actionBar.id = 'sage-action-bar';
            actionBar.className = 'sage-action-bar';
            document.body.appendChild(actionBar);
        }

        let recallPill = document.getElementById('sage-recall-pill');
        if (!recallPill) {
            recallPill = document.createElement('button');
            recallPill.type = 'button';
            recallPill.id = 'sage-recall-pill';
            recallPill.className = 'sage-recall-pill is-visible';
            recallPill.setAttribute('aria-pressed', 'false');
            recallPill.setAttribute('aria-label', 'Rest Pocket Sage');
            recallPill.title = 'Rest or wake Sage (Alt+S)';
            recallPill.textContent = 'Rest Sage';
            actionBar.appendChild(recallPill);
        }

        let launcher = document.getElementById('sage-launcher');
        if (!launcher) {
            launcher = document.createElement('button');
            launcher.type = 'button';
            launcher.id = 'sage-launcher';
            launcher.className = 'sage-launcher';
            launcher.setAttribute('aria-expanded', 'false');
            launcher.setAttribute('aria-controls', 'sage-drawer');
            launcher.innerHTML = `<span class="sage-launcher-dot" aria-hidden="true"></span><span>Ask Sage</span>`;
            actionBar.appendChild(launcher);
        }

        let tourHud = document.getElementById('sage-tour-hud');
        if (!tourHud) {
            tourHud = document.createElement('div');
            tourHud.id = 'sage-tour-hud';
            tourHud.className = 'sage-tour-hud';
            tourHud.setAttribute('role', 'region');
            tourHud.setAttribute('aria-label', 'Guided portfolio tour');
            tourHud.innerHTML = `
                <div class="sage-tour-copy">
                    <span class="sage-tour-step"></span>
                    <span class="sage-tour-pitch"></span>
                </div>
                <div class="sage-tour-actions">
                    <button type="button" class="rag-header-btn sage-tour-next">Next &rarr;</button>
                    <button type="button" class="rag-header-btn sage-tour-stop">Stop</button>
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
                <div class="sage-tour-actions">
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
                    <button type="button" class="rag-header-btn sage-lb-replay">&#9670; Play Again</button>
                </div>
            `;
            document.body.appendChild(leaderboardCard);
        }

        return { drawer, recallPill, launcher, tourHud, huntHud, briefingModal, leaderboardCard };
    }

    normalizeInlineWidget(inlineWidget);
    const { cornerDock, follower, sprite, bubble } = ensureStageDom();
    const { drawer, recallPill, launcher, tourHud, huntHud, briefingModal, leaderboardCard } = createDrawerAndBarDom();
    const homeDock = document.getElementById('home-dock');
    const chatDock = document.getElementById('chat-dock');
    const huntArenaEl = document.getElementById('sage-hunt-arena');
    const huntArenaField = document.getElementById('sage-arena-field');
    const runner = document.getElementById('sage-runner');
    const hasHuntArena = !!(huntArenaEl && huntArenaField);

    function getChatPanels() {
        const panels = [];
        if (inlineWidget) panels.push(inlineWidget);
        if (drawer) panels.push(drawer);
        return panels;
    }

    // ── 3D Character Adapter ──────────────────────────────────────────────
    let sageInstance = null;

    function drivePose(pose) {
        if (!sageInstance) return;
        const p = isReducedMotion() && pose === 'following' ? 'idle' : pose;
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
    let companionChoice = null;
    let launchTarget = null;
    let launchTimer;
    let emberTimer;
    let lastEmber = 0;

    function shedEmber() {
        if (!flying || follower.dataset.launch || document.hidden || isReducedMotion()) return;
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

    function setFlight(active) {
        if (!active) {
            clearTimeout(launchTimer);
            launchTarget = null;
            delete follower.dataset.launch;
        }
        if (active === flying) return;
        flying = active;
        clearInterval(emberTimer);
        if (active) emberTimer = setInterval(shedEmber, 360);
        follower.classList.toggle('flying', active && !follower.dataset.launch);
        follower.classList.toggle('at-launcher', !active && !tourActive && launcher.classList.contains('is-visible'));
        launcher.classList.toggle('has-portrait', !active && !tourActive && !isRested);
        ensureStageLoop();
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
            '.sage-launcher', '.sage-recall-pill', '.sage-audience-btn', '.sage-404-btn',
            '.sage-mini-tool', '.sage-accent-dot', '.sage-hunt-node',
            '#sage-bubble', '.action-btn', '.back-link', '.theme-toggle-btn', '.p-node'
        ].join(', ');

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
            if (!e || typeof e.clientX !== 'number') return;
            pointerX = e.clientX;
            pointerY = e.clientY;
            hasPointerMoved = true;
            if (fsmState === STATES.FOLLOWING && !huntActive && !tourActive && supportsDesktopHints()) {
                setFlight(true);
                ensureStageLoop();
            }
            recordActivity(true);
            cursor.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0) translate(-50%, -50%)`;
            cursor.classList.add('is-visible');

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
        window.addEventListener('mousemove', updatePosition, { passive: true });

        document.addEventListener('mouseleave', () => {
            setFlight(false);
            cursor.classList.remove('is-visible', 'is-hovering', 'is-clicking');
        });

        document.addEventListener('mouseenter', (e) => {
            cursor.classList.add('is-visible');
            updatePosition(e);
        });

        window.addEventListener('mousedown', () => {
            recordActivity(true);
            cursor.classList.add('is-clicking');
        });

        window.addEventListener('mouseup', () => {
            cursor.classList.remove('is-clicking');
        });

        document.addEventListener('mouseover', (e) => {
            if (e.target && e.target.closest && e.target.closest(interactiveSelector)) {
                cursor.classList.add('is-hovering');
            }
        });

        document.addEventListener('mouseout', (e) => {
            const targetMatch = e.target && e.target.closest && e.target.closest(interactiveSelector);
            if (!targetMatch) return;
            const relatedMatch = e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest(interactiveSelector);
            if (!relatedMatch) cursor.classList.remove('is-hovering');
        });
    }

    // ── Finite State Machine & Single-Layer Spring Choreography ───────────
    let fsmState = STATES.DOCKED_HOME;
    let isDrawerOpen = false;
    let isInlineChatFocused = false;
    let isRested = readStorage(SAGE_RESTED_KEY, '') === '1';
    let isHomeInView = hasInlineWidget;
    let welcomeActive = false;
    let welcomeStageEl = null;
    let welcomeTimer = null;
    let welcomeCountdownStarted = false;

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
    let tourWalk = null;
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
        if (fsmState === STATES.DOCKED_CHAT) {
            if (isDrawerOpen && chatDock) return chatDock;
            if (hasInlineWidget && isHomeInView && homeDock) return homeDock;
            return cornerDock;
        }
        if (fsmState === STATES.RESTING) {
            if (hasInlineWidget && isHomeInView && homeDock) return homeDock;
            return cornerDock;
        }
        if (fsmState === STATES.WELCOME || fsmState === STATES.DOCKED_HOME) {
            if (hasInlineWidget && isHomeInView && homeDock) return homeDock;
            return cornerDock;
        }
        return cornerDock;
    }

    function getDockPoseTarget(dockEl) {
        const rect = dockEl.getBoundingClientRect();
        return {
            x: rect.left + rect.width / 2 - HALF_STAGE,
            y: rect.top + rect.height / 2 - HALF_STAGE,
            scale: STAGE_SIZE / SPRITE_BASE_SIZE
        };
    }

    function getWelcomeTarget() {
        const vw = window.innerWidth || 1280;
        const vh = window.innerHeight || 800;
        const sun = welcomeStageEl?.querySelector('.sage-sun').getBoundingClientRect();
        return {
            x: (sun ? sun.left + sun.width / 2 : vw / 2) - HALF_STAGE,
            y: (sun ? sun.top + sun.height / 2 : vh / 2) - HALF_STAGE,
            scale: (sun?.width || 220) / SPRITE_BASE_SIZE
        };
    }

    function getTourTarget() {
        const vw = window.innerWidth || 1280;
        const vh = window.innerHeight || 800;
        const card = tourHud.getBoundingClientRect();
        const end = tourIndex % 2 ? card.right - STAGE_SIZE : card.left;
        let x = end;
        if (tourWalk) {
            const progress = Math.min(1, (performance.now() - tourWalk.start) / tourWalk.duration);
            x = tourWalk.from + (end - tourWalk.from) * progress;
            if (progress === 1) {
                tourWalk = null;
                syncChoreographyPose();
            }
        }
        const y = Math.max(VIEWPORT_PAD, card.top - STAGE_SIZE - 5);
        return { x: clamp(x, 0, vw - STAGE_SIZE), y, scale: STAGE_SIZE / SPRITE_BASE_SIZE };
    }

    function getCurrentTargetPose() {
        if (fsmState === STATES.WELCOME) return getWelcomeTarget();
        if (huntActive && hasHuntArena) return { x: posX, y: posY, scale: STAGE_SIZE / SPRITE_BASE_SIZE };
        if (tourActive && !isDrawerOpen && !isRested) return getTourTarget();
        if (flying) {
            if (launchTarget) return launchTarget;
            const cx = pointerX + (pointerX > innerWidth - 160 ? -96 : 96);
            const cy = pointerY + (pointerY > innerHeight - 150 ? -68 : 68);
            return {
                x: clamp(cx, 65, innerWidth - 65) - HALF_STAGE,
                y: clamp(cy, 50, innerHeight - 50) - HALF_STAGE,
                scale: STAGE_SIZE / SPRITE_BASE_SIZE
            };
        }
        return getDockPoseTarget(getActiveDockElement());
    }

    function applyStageTransform(x, y, scale) {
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

        if (hasInlineWidget) {
            checkHomeInViewWithHysteresis();
        }

        const target = getCurrentTargetPose();
        const reduced = isReducedMotion();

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

        if (!settled || (glanceTarget && now < glanceTarget.until)) {
            ensureStageLoop();
        }
    }

    function syncChoreographyPose() {
        if (tourActive) {
            drivePose(tourWalk ? 'walking' : 'speaking');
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
        setFlight(fsmState === STATES.FOLLOWING && hasPointerMoved && !tourActive && !huntActive && supportsDesktopHints());
        const showLauncher = !isDrawerOpen && !welcomeActive && (!hasInlineWidget || !isHomeInView);
        launcher.classList.toggle('is-visible', showLauncher);
        follower.classList.toggle('at-launcher', showLauncher && !tourActive && !flying);
        launcher.classList.toggle('has-portrait', showLauncher && !tourActive && !isRested && !flying);

        recallPill.classList.toggle('is-visible', !welcomeActive);
        recallPill.classList.toggle('is-resting', isRested);
        recallPill.setAttribute('aria-pressed', isRested ? 'true' : 'false');
        recallPill.textContent = isRested ? 'Wake Sage' : 'Rest Sage';
        recallPill.setAttribute('aria-label', isRested ? 'Wake Pocket Sage' : 'Rest Pocket Sage');

        getChatPanels().forEach((panel) => {
            const btn = panel.querySelector('.sage-rest-btn');
            if (btn) {
                btn.classList.toggle('is-resting', isRested);
                btn.setAttribute('aria-pressed', isRested ? 'true' : 'false');
                btn.textContent = isRested ? 'Wake' : 'Rest';
                btn.setAttribute('aria-label', isRested ? 'Wake Pocket Sage' : 'Rest Pocket Sage');
            }
            const soundBtn = panel.querySelector('.sage-sound-btn');
            if (soundBtn) {
                soundBtn.classList.toggle('is-enabled', isSoundEnabled);
                soundBtn.setAttribute('aria-pressed', isSoundEnabled ? 'true' : 'false');
                soundBtn.textContent = isSoundEnabled ? 'SFX' : 'Mute';
            }
        });
    }

    function computeDesiredState() {
        if (isDrawerOpen || (isInlineChatFocused && isHomeInView)) {
            return STATES.DOCKED_CHAT;
        }
        if (isRested) {
            return STATES.RESTING;
        }
        if (chatActivityPose && (isDrawerOpen || (hasInlineWidget && isHomeInView))) {
            return STATES.DOCKED_CHAT;
        }
        if (welcomeActive && hasInlineWidget) {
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
        isInlineChatFocused = false;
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
        stage.setAttribute('aria-label', 'Pocket Sage Introduction');
        stage.innerHTML = `
            <div class="sage-mast"><strong>TS.</strong> Thivakar S P &nbsp;/&nbsp; Portfolio</div>
            <div class="sage-art">
                <div class="sage-sun" aria-hidden="true">
                    <i></i><i></i><b>✦</b><b>✦</b>
                </div>
            </div>
            <div class="sage-welcome-copy">
                <div class="sage-hello">${escapeHtml(getTimeOfDayGreeting())}</div>
                <div class="sage-name">I’m Pocket Sage.</div>
                <div class="sage-role">I’m Thivakar’s assistant. Ask me about his projects, skills or experience anytime.</div>
                <button type="button">Enter portfolio <span aria-hidden="true">→</span></button>
            </div>
            <div class="sage-foot">Click, scroll or press Enter <i></i></div>
        `;
        const skip = () => { if (welcomeActive) dismissWelcomeStage(false); };
        stage.addEventListener('click', skip);
        stage.addEventListener('wheel', skip, { passive: true, once: true });
        stage.addEventListener('touchmove', skip, { passive: true, once: true });
        document.body.appendChild(stage);
        welcomeStageEl = stage;
        stage.querySelector('button').focus({ preventScroll: true });
    }

    function dismissWelcomeStage(fromTransition = false) {
        clearTimeout(welcomeTimer);
        welcomeTimer = null;
        welcomeActive = false;
        document.documentElement.classList.remove('sage-intro-pending');

        if (welcomeStageEl) {
            const el = welcomeStageEl;
            welcomeStageEl = null;
            el.classList.add('is-exiting');
            setTimeout(() => el.remove(), isReducedMotion() ? 0 : 460);
        }
        hideBubble();
        if (!fromTransition) {
            reconcileState('welcome-complete');
        }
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

    function showBubbleText(key, line, durationMs = 0, onClickAction = null) {
        if (!bubble || !line || isDrawerOpen || isRested) return;
        if (fsmState === STATES.DOCKED_CHAT) return;
        if (key === sageBubbleCurrent) return;

        sageBubbleCurrent = key;
        bubbleActionHandler = onClickAction;
        bubble.classList.toggle('is-welcome', key === 'welcome');
        bubble.style.transition = isReducedMotion() ? 'none' : 'opacity 0.22s ease, transform 0.22s ease';
        bubble.style.opacity = '0';
        bubble.style.visibility = 'hidden';

        const display = () => {
            if (isDrawerOpen || isRested || fsmState === STATES.DOCKED_CHAT) return;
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
        else setTimeout(display, 130);
    }

    function sageBubbleRefresh() {
        if (!hasInlineWidget || fsmState !== STATES.FOLLOWING || chatActivityPose || isDrawerOpen || isRested || tourActive) return;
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
        isSoundEnabled = !isSoundEnabled;
        writeStorage(SAGE_SOUND_KEY, isSoundEnabled ? '1' : '0');
        updateRestAndLauncherUI();
        if (isSoundEnabled) playTone('wake');
    }

    // ── Drawer Open / Close & Quick Summon ────────────────────────────────
    let drawerReturnFocus = null;

    function openDrawer() {
        recordActivity(true);
        if (welcomeActive) dismissWelcomeStage(true);
        if (isDrawerOpen) return;
        isDrawerOpen = true;
        drawerReturnFocus = document.activeElement;
        drawer.classList.add('is-open');
        drawer.setAttribute('aria-hidden', 'false');
        launcher.setAttribute('aria-expanded', 'true');
        reconcileState('drawer-open');
        warmUpHealth();

        const input = drawer.querySelector('.rag-input');
        if (input) requestAnimationFrame(() => input.focus());
    }

    function closeDrawer(opts = {}) {
        if (!isDrawerOpen) return;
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
        else openDrawer();
    }

    function quickSummonChat() {
        if (welcomeActive) dismissWelcomeStage(false);
        if (isRested) recallSage();
        if (hasInlineWidget && isHomeInView && inlineWidget) {
            const input = inlineWidget.querySelector('.rag-input');
            if (input) {
                input.focus();
                isInlineChatFocused = true;
                reconcileState('quick-summon');
            }
        } else {
            openDrawer();
        }
    }

    // ── Backend Health Warm-Up & Cold-Start Handling ──────────────────────
    let healthInFlight = null;
    let lastHealthReadyAt = 0;
    const HEALTH_CACHE_MS = 20000;
    let currentHealthState = 'idle';

    function updateStatusUI(state, label) {
        currentHealthState = state;
        getChatPanels().forEach((panel) => {
            const dot = panel.querySelector('.rag-status-dot');
            const textEl = panel.querySelector('.rag-status-label');
            if (dot) {
                dot.classList.remove('is-ready', 'is-warming', 'is-busy', 'is-error');
                if (state === 'ready') dot.classList.add('is-ready');
                else if (state === 'warming') dot.classList.add('is-warming');
                else if (state === 'busy') dot.classList.add('is-busy');
            }
            if (textEl && label) textEl.textContent = label;
        });
        const launcherDot = launcher.querySelector('.sage-launcher-dot');
        if (launcherDot) {
            launcherDot.classList.toggle('is-warming', state === 'warming' || state === 'busy');
        }
    }

    async function pingHealthOnce() {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), HEALTH_TIMEOUT_MS);
        try {
            const res = await fetch(`${SAGE_API_URL}/api/health`, {
                method: 'GET',
                cache: 'no-store',
                signal: controller.signal
            });
            clearTimeout(timer);
            if (!res.ok) return { ready: false, status: 'error' };
            return await res.json();
        } catch (err) {
            clearTimeout(timer);
            return { ready: false, status: 'error', error: err };
        }
    }

    function warmUpHealth() {
        if (Date.now() - lastHealthReadyAt < HEALTH_CACHE_MS) return Promise.resolve(true);
        if (healthInFlight) return healthInFlight;

        const slowTimer = setTimeout(() => {
            if (currentHealthState !== 'busy') updateStatusUI('warming', "Waking up Sage's server...");
        }, HEALTH_SLOW_THRESHOLD_MS);

        const startedAt = Date.now();
        const maxPollUntil = startedAt + 60000;

        healthInFlight = (async () => {
            try {
                while (Date.now() < maxPollUntil) {
                    const data = await pingHealthOnce();
                    clearTimeout(slowTimer);

                    if (data && data.ready === true) {
                        lastHealthReadyAt = Date.now();
                        if (currentHealthState !== 'busy') updateStatusUI('ready', "Your guide to Thivakar's work");
                        return true;
                    }

                    if (data && data.status === 'warming_up') {
                        if (currentHealthState !== 'busy') updateStatusUI('warming', "Waking up Sage's server...");
                        await sleep(HEALTH_POLL_INTERVAL_MS);
                        continue;
                    }

                    if (Date.now() - startedAt < 10000) {
                        await sleep(HEALTH_POLL_INTERVAL_MS);
                        continue;
                    }
                    return false;
                }
                return false;
            } finally {
                clearTimeout(slowTimer);
                healthInFlight = null;
            }
        })();

        return healthInFlight;
    }

    // ── Chat Rendering & Sync Across Panels ───────────────────────────────
    let ragMessageTimestamps = [];
    let isSending = false;

    function isRateLimited() {
        const now = Date.now();
        ragMessageTimestamps = ragMessageTimestamps.filter((t) => now - t < RAG_RATE_WINDOW_MS);
        return ragMessageTimestamps.length >= RAG_RATE_LIMIT;
    }

    function formatSourceTopic(raw) {
        if (typeof raw !== 'string') return '';
        const trimmed = raw.trim();
        if (!trimmed) return '';

        const secMatch = trimmed.match(/\(section:\s*([^)]+)\)/i);
        let label = secMatch ? secMatch[1].trim() : trimmed;
        if (!secMatch) {
            label = label.split(/[\\/]/).pop() || label;
            label = label.replace(/\.(md|pdf|txt|docx?)$/i, '');
            if (/^sde[_-]?resume$/i.test(label)) return 'Resume';
            if (/^portfolio[_-]?profile$/i.test(label)) return 'Profile';
        }

        const cleaned = label.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
        if (!cleaned) return '';
        return cleaned.replace(/\b\w/g, (c) => c.toUpperCase());
    }

    function formatSourcesLabel(sources) {
        if (!Array.isArray(sources) || sources.length === 0) return '';
        const seen = new Set();
        const topics = [];
        for (const src of sources) {
            const topic = formatSourceTopic(src);
            if (!topic) continue;
            const key = topic.toLowerCase();
            if (seen.has(key)) continue;
            seen.add(key);
            topics.push(topic);
            if (topics.length >= 3) break;
        }
        return topics.length ? 'From: ' + topics.join(' · ') : '';
    }

    function appendSourcesFooter(bubbleEl, sources) {
        const label = formatSourcesLabel(sources);
        if (!label) return;
        const srcEl = document.createElement('div');
        srcEl.className = 'rag-sources';
        srcEl.textContent = label;
        bubbleEl.appendChild(srcEl);
    }

    function createMessageBubble(role, text, options = {}) {
        const wrap = document.createElement('div');
        wrap.className = role === 'user' ? 'rag-message-wrap user' : 'rag-message-wrap';

        const bubbleEl = document.createElement('div');
        bubbleEl.className = role === 'user' ? 'rag-message user' : 'rag-message ai';
        if (options.isStatus) bubbleEl.classList.add('is-status');
        if (text) bubbleEl.textContent = text;

        appendSourcesFooter(bubbleEl, options.sources);

        if (typeof options.onRetry === 'function') {
            const retryRow = document.createElement('div');
            retryRow.className = 'rag-retry-row';
            const retryBtn = document.createElement('button');
            retryBtn.type = 'button';
            retryBtn.className = 'rag-retry-btn';
            retryBtn.textContent = 'Retry';
            retryBtn.addEventListener('click', () => {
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

    function addCompanionOffer(container) {
        const offer = document.createElement('div');
        offer.className = 'sage-companion';
        const prompt = document.createElement('div');
        const controls = document.createElement('div');
        offer.append(prompt, controls);
        container.appendChild(offer);
        function render() {
            controls.replaceChildren();
            prompt.textContent = companionChoice === null
                ? 'Want me to fly along as you explore?'
                : companionChoice ? 'I’ll follow your cursor on my broom.' : 'I’ll be here if you need me.';
            for (const join of [true, false]) {
                if (join === companionChoice) continue;
                const button = document.createElement('button');
                button.type = 'button';
                button.textContent = join ? 'Fly with me' : 'Stay here';
                button.addEventListener('click', event => {
                    companionChoice = join;
                    if (join && supportsDesktopHints()) {
                        const dock = getDockPoseTarget(homeDock || inlineWidget);
                        pointerX = event.detail ? event.clientX : dock.x + HALF_STAGE;
                        pointerY = event.detail ? event.clientY : dock.y + HALF_STAGE;
                        hasPointerMoved = true;
                        isInlineChatFocused = false;
                        chatActivityPose = null;
                        if (isRested) recallSage();
                        posX = dock.x;
                        posY = dock.y;
                        posScale = dock.scale;
                        velX = velY = velScale = 0;
                        const liftOff = {
                            x: clamp(inlineWidget.getBoundingClientRect().left - 116, 20, innerWidth - 120),
                            y: Math.max(12, dock.y - 55),
                            scale: STAGE_SIZE / SPRITE_BASE_SIZE
                        };
                        // Keep her feet planted as she stands up at the edge of the chat.
                        const launchPad = {
                            x: liftOff.x + 32,
                            y: Math.max(12, dock.y - 28),
                            scale: STAGE_SIZE / SPRITE_BASE_SIZE
                        };
                        const steps = [['stand', 720], ['lift', 400], ['mount', 360]];
                        function nextFrame() {
                            if (steps.length) {
                                const [pose, duration] = steps.shift();
                                if (pose === 'stand') sageInstance?.summonBroom(duration);
                                follower.dataset.launch = pose;
                                launchTarget = launchPad;
                                launchTimer = setTimeout(nextFrame, duration);
                            } else {
                                delete follower.dataset.launch;
                                follower.classList.add('flying');
                                launchTarget = liftOff;
                                launchTimer = setTimeout(() => {
                                    launchTarget = null;
                                    ensureStageLoop();
                                }, 520);
                            }
                            ensureStageLoop();
                        }
                        nextFrame();
                    }
                    reconcileState('companion-choice');
                    render();
                    scrollMessagesToBottom(container);
                });
                controls.appendChild(button);
            }
        }
        render();
    }

    function renderInitialOrStoredMessages() {
        const history = loadHistory();
        getChatPanels().forEach((panel) => {
            const container = panel.querySelector('.rag-messages');
            if (!container) return;
            container.innerHTML = '';

            if (history.length === 0) {
                const greetings = panel === inlineWidget && supportsDesktopHints()
                    ? DEFAULT_GREETINGS.slice(0, 1) : DEFAULT_GREETINGS;
                greetings.forEach((msg) => {
                    const { wrap } = createMessageBubble('ai', msg);
                    container.appendChild(wrap);
                });
            } else {
                history.forEach((item) => {
                    const { wrap } = createMessageBubble(item.role, item.text, { sources: item.sources });
                    container.appendChild(wrap);
                });
            }
            if (panel === inlineWidget) addCompanionOffer(container);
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

    function streamTextToTargets(targets, text, sources, onDone) {
        if (isReducedMotion() || !text) {
            targets.forEach(({ container, bubbleEl }) => {
                bubbleEl.textContent = text;
                appendSourcesFooter(bubbleEl, sources);
                scrollMessagesToBottom(container);
            });
            if (onDone) onDone();
            return;
        }

        const cursors = targets.map(({ bubbleEl }) => {
            const c = document.createElement('span');
            c.className = 'typing-cursor';
            c.setAttribute('aria-hidden', 'true');
            bubbleEl.textContent = '';
            bubbleEl.appendChild(c);
            return c;
        });

        const words = text.split(' ');
        let i = 0;
        const delay = Math.min(48, Math.max(22, 1600 / Math.max(1, words.length)));

        function next() {
            if (i < words.length) {
                const token = (i === 0 ? '' : ' ') + words[i];
                targets.forEach(({ container, bubbleEl }, idx) => {
                    bubbleEl.insertBefore(document.createTextNode(token), cursors[idx]);
                    scrollMessagesToBottom(container);
                });
                i++;
                setTimeout(next, delay);
            } else {
                targets.forEach(({ container, bubbleEl }, idx) => {
                    cursors[idx].remove();
                    appendSourcesFooter(bubbleEl, sources);
                    scrollMessagesToBottom(container);
                });
                if (onDone) onDone();
            }
        }
        next();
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
        if (!hasInlineWidget) {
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
            a.setAttribute('download', '');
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
            pitch: 'Here are two projects I’d start with. His booking middleware handles 8,000 requests a second, and his notification engine uses Go and Kafka.'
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
        const nextBtn = tourHud.querySelector('.sage-tour-next');
        if (stepEl) stepEl.textContent = stop.label;
        if (pitchEl) pitchEl.textContent = stop.pitch;
        if (nextBtn) nextBtn.textContent = idx === TOUR_STOPS.length - 1 ? 'Finish' : 'Next →';

        tourHud.classList.add('is-active');
        tourWalk = isReducedMotion() ? null : {
            from: posX, start: performance.now(), duration: idx === 0 ? 1400 : 1900
        };
        syncChoreographyPose();
        if (idx === 0) nextBtn?.focus({ preventScroll: true });
        ensureStageLoop();

        tourTimer = setTimeout(() => showTourStop(idx + 1), TOUR_STEP_MS);
    }

    function startTour() {
        if (!hasInlineWidget) {
            window.location.href = '/index.html?tour=1';
            return;
        }
        if (welcomeActive) dismissWelcomeStage(false);
        if (isRested) recallSage();
        if (isDrawerOpen) closeDrawer({ skipReconcile: true });
        tourActive = true;
        reconcileState('tour-start');
        showTourStop(0);
    }

    function stopTour(completed = false) {
        if (!tourActive) return;
        clearTimeout(tourTimer);
        tourTimer = null;
        tourActive = false;
        tourWalk = null;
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
            reply = 'Scrolled to Selected Works & Case Studies.';
            action = () => navigateToSection('projects');
        } else if (/^(go to|open|jump to)?\s*contact(\s+section)?$/.test(lower)) {
            reply = 'Taking you to the contact section.';
            action = () => navigateToSection('contact');
        } else if (/^(show|go to|open|jump to)?\s*(his\s+)?tech\s*stack$/.test(lower)) {
            reply = "Here is Thivakar's tech stack orbital.";
            action = () => navigateToSection('tech');
        } else if (/^(download|get|open)\s+(the\s+)?resume$/.test(lower)) {
            reply = 'Starting resume download (SDE_Resume.pdf).';
            action = () => triggerResumeDownload();
        } else if (/^(start|run|begin)?\s*(30s|30\s*sec(ond)?|guided)\s+tour$/.test(lower)) {
            reply = 'Starting the 30-second guided tour of the portfolio.';
            action = () => startTour();
        }

        if (!reply) return false;

        appendToAllPanels('user', trimmed);
        appendHistoryItem('user', trimmed);
        appendToAllPanels('ai', reply);
        appendHistoryItem('ai', reply);
        driveEmote('confirm', 900);
        playTone('reply');
        if (action) action();
        return true;
    }

    async function fetchChatWithRetry(message, sessionId, onWarmupNotice) {
        let lastError = null;
        const payload = {
            message,
            session_id: sessionId
        };
        if (activeAudience === 'recruiter' || activeAudience === 'engineer') {
            payload.audience = activeAudience;
        }

        for (let attempt = 0; attempt <= MAX_CHAT_RETRIES; attempt++) {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), CHAT_TIMEOUT_MS);
            const slowNoticeId = setTimeout(() => {
                if (onWarmupNotice) onWarmupNotice("Waking up Sage's server...");
            }, HEALTH_SLOW_THRESHOLD_MS);

            try {
                const res = await fetch(`${SAGE_API_URL}/api/chat`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                    signal: controller.signal
                });

                clearTimeout(timeoutId);
                clearTimeout(slowNoticeId);

                if (res.status === 503 && attempt < MAX_CHAT_RETRIES) {
                    const retryAfter = parseFloat(res.headers.get('Retry-After') || '3');
                    const waitMs = Number.isFinite(retryAfter) ? Math.min(8000, Math.max(1500, retryAfter * 1000)) : 3000;
                    if (onWarmupNotice) onWarmupNotice("Waking up Sage's server...");
                    await sleep(waitMs);
                    continue;
                }

                if (res.status === 429) {
                    const errBody = await res.json().catch(() => ({}));
                    const retryAfter = parseFloat(res.headers.get('Retry-After') || '5');
                    const err = new Error(errBody.detail || 'Rate limit reached — please wait a few seconds.');
                    err.status = 429;
                    err.retryAfter = retryAfter;
                    throw err;
                }

                if (!res.ok) {
                    const errBody = await res.json().catch(() => ({}));
                    const err = new Error(errBody.detail || `Server responded with ${res.status}`);
                    err.status = res.status;
                    throw err;
                }

                return await res.json();
            } catch (err) {
                clearTimeout(timeoutId);
                clearTimeout(slowNoticeId);
                lastError = err;

                const isTransient =
                    err.name === 'AbortError' ||
                    err instanceof TypeError ||
                    (err.status && err.status >= 500 && err.status !== 504);

                if (isTransient && attempt < MAX_CHAT_RETRIES) {
                    if (onWarmupNotice) onWarmupNotice("Waking up Sage's server...");
                    await sleep(2500);
                    continue;
                }
                throw err;
            }
        }

        throw lastError || new Error('Request failed');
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
            return;
        }

        if (!opts.isRetry && isRateLimited()) {
            appendToAllPanels('ai', 'Please slow down — you can send up to 5 messages per minute.');
            return;
        }

        if (!opts.isRetry) {
            ragMessageTimestamps.push(Date.now());
            appendToAllPanels('user', trimmed);
            appendHistoryItem('user', trimmed);
        }

        if (isRested) {
            isRested = false;
            writeStorage(SAGE_RESTED_KEY, '');
        }

        isSending = true;
        setSendDisabled(true);
        setChatActivity('thinking');
        updateStatusUI('busy', 'Thinking...');

        const thinkingWraps = appendThinkingToAllPanels();
        let coldStartNoticeShown = false;

        try {
            const data = await fetchChatWithRetry(trimmed, getSessionId(), (statusText) => {
                updateStatusUI('warming', statusText);
                if (!coldStartNoticeShown) {
                    coldStartNoticeShown = true;
                    thinkingWraps.forEach(({ container, wrap }) => {
                        let notice = wrap.querySelector('.rag-coldstart-note');
                        if (!notice) {
                            notice = document.createElement('span');
                            notice.className = 'rag-sources rag-coldstart-note';
                            notice.style.marginTop = '0';
                            notice.style.marginLeft = '8px';
                            notice.style.borderTop = 'none';
                            notice.textContent = "Waking up Sage's server...";
                            wrap.appendChild(notice);
                            scrollMessagesToBottom(container);
                        }
                    });
                }
            });

            thinkingWraps.forEach(({ wrap }) => wrap.remove());

            if (data && data.session_id) setSessionId(data.session_id);

            const answer = (data && data.answer) ? String(data.answer) : 'No response received.';
            const sources = data && Array.isArray(data.sources) ? data.sources : [];
            appendHistoryItem('ai', answer, sources);

            lastHealthReadyAt = Date.now();
            updateStatusUI('ready', "Your guide to Thivakar's work");
            setChatActivity('speaking');

            const targets = appendToAllPanels('ai', '');
            streamTextToTargets(targets, answer, sources, () => {
                driveEmote('confirm', 900);
                playTone('reply');
                setChatActivity('listening', 2200);
                isSending = false;
                setSendDisabled(false);
                sageBubbleRefresh();
            });
        } catch (err) {
            console.warn('Pocket Sage backend error:', err);
            thinkingWraps.forEach(({ wrap }) => wrap.remove());

            setChatActivity('error', 2800);
            driveEmote('error', 1100);
            updateStatusUI('error', 'Server offline — retry below');

            const friendlyMsg =
                err && err.status === 429
                    ? 'Sage is receiving too many requests right now. Please wait a few seconds and retry.'
                    : "I couldn't reach Sage's server right now (it may still be waking up).";

            appendToAllPanels('ai', friendlyMsg, {
                onRetry: () => dispatchChatMessage(trimmed, { isRetry: true })
            });

            isSending = false;
            setSendDisabled(false);
            sageBubbleRefresh();
        }
    }

    function sendRagMessage(sourcePanel) {
        const panel = sourcePanel || (isDrawerOpen ? drawer : inlineWidget || drawer);
        const input = panel ? panel.querySelector('.rag-input') : document.getElementById('rag-input');
        if (!input) return;
        const message = input.value.trim();
        if (!message || isSending) return;

        getChatPanels().forEach((p) => {
            const inp = p.querySelector('.rag-input');
            if (inp) inp.value = '';
        });

        dispatchChatMessage(message);
    }

    function fillRagInput(text, sourcePanel) {
        const panel = sourcePanel || (isDrawerOpen ? drawer : inlineWidget || drawer);
        const input = panel ? panel.querySelector('.rag-input') : document.getElementById('rag-input');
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
            const panel = event.target && event.target.closest ? event.target.closest('.rag-widget, .sage-drawer') : null;
            sendRagMessage(panel);
        }
    }

    async function clearConversation() {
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
        open: openDrawer,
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
        isSoundEnabled: () => isSoundEnabled,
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
            const focusRanks = () => frame.contentDocument?.getElementById("handle")?.focus({ preventScroll: true });
            if (frame.contentDocument?.getElementById("handle")) focusRanks();
            else frame.addEventListener("load", focusRanks, { once: true });
        }
        return true;
    }

    function openHuntBriefing() {
        if (openEmbeddedChase()) return;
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
        const sendBtn = panel.querySelector('.rag-send');
        const clearBtn = panel.querySelector('.rag-clear-btn');
        const restBtn = panel.querySelector('.sage-rest-btn');
        const soundBtn = panel.querySelector('.sage-sound-btn');
        const closeBtn = panel.querySelector('.sage-drawer-close');

        panel.addEventListener('pointerenter', () => warmUpHealth(), { once: true });

        if (input) {
            input.addEventListener('focus', () => {
                recordActivity(true);
                warmUpHealth();
                if (panel === inlineWidget) {
                    isInlineChatFocused = true;
                    reconcileState('inline-focus');
                }
            });
            input.addEventListener('input', () => {
                recordActivity(true);
                if (!isSending && input.value.trim().length > 0) {
                    setChatActivity('listening', 1400);
                }
            });
            input.addEventListener('blur', () => {
                if (panel === inlineWidget) {
                    setTimeout(() => {
                        if (document.activeElement !== input) {
                            isInlineChatFocused = false;
                            reconcileState('inline-blur');
                        }
                    }, 120);
                }
            });
            input.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' && !e.isComposing) {
                    e.preventDefault();
                    sendRagMessage(panel);
                }
            });
        }

        if (sendBtn) {
            sendBtn.addEventListener('click', (e) => {
                e.preventDefault();
                sendRagMessage(panel);
            });
        }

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

        if (soundBtn) {
            soundBtn.addEventListener('click', (e) => {
                e.preventDefault();
                toggleSound();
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

    wirePanelEvents(inlineWidget);
    wirePanelEvents(drawer);

    launcher.addEventListener('pointerenter', () => warmUpHealth());
    launcher.addEventListener('click', (e) => {
        e.preventDefault();
        toggleDrawer();
    });

    recallPill.addEventListener('click', (e) => {
        e.preventDefault();
        toggleRestSage();
    });

    const tourNextBtn = tourHud.querySelector('.sage-tour-next');
    const tourStopBtn = tourHud.querySelector('.sage-tour-stop');
    if (tourNextBtn) tourNextBtn.addEventListener('click', () => showTourStop(tourIndex + 1));
    if (tourStopBtn) tourStopBtn.addEventListener('click', () => stopTour(false));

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
    if (rescueAskBtn) rescueAskBtn.addEventListener('click', () => openDrawer());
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
        if (hasInlineWidget && isHomeInView) {
            const input = inlineWidget && inlineWidget.querySelector('.rag-input');
            if (input) input.focus();
            hideBubble();
        } else {
            openDrawer();
        }
    });
    bubble.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            bubble.click();
        }
    });

    // Global keyboard shortcuts: Escape, /, Ctrl+K, Alt+S, Shift+R
    document.addEventListener('keydown', (e) => {
        recordActivity(true);

        if (welcomeActive && (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape')) {
            e.preventDefault();
            dismissWelcomeStage(false);
            return;
        }

        if (e.key === 'Escape') {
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
                        if (!isDrawerOpen && !(hasInlineWidget && isHomeInView)) openDrawer();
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

    // ── Hero Hysteresis Observer, Section Prompts & Scroll Listeners ──────
    function checkHomeInViewWithHysteresis() {
        if (!inlineWidget) {
            isHomeInView = false;
            return;
        }
        const anchorRect = (homeDock || inlineWidget).getBoundingClientRect();
        const widgetRect = inlineWidget.getBoundingClientRect();
        const vh = window.innerHeight || 800;

        if (isHomeInView) {
            if (anchorRect.top < 8 || anchorRect.bottom > vh + 24 || widgetRect.bottom < 80) {
                isHomeInView = false;
                if (isInlineChatFocused) {
                    isInlineChatFocused = false;
                    if (inlineWidget && document.activeElement && inlineWidget.contains(document.activeElement)) {
                        document.activeElement.blur();
                    }
                }
                reconcileState('scroll-past-hero');
            }
        } else if (anchorRect.top >= 44 && anchorRect.bottom <= vh - 36) {
            isHomeInView = true;
            reconcileState('scroll-to-hero');
        }
    }

    if (hasInlineWidget && inlineWidget && typeof IntersectionObserver !== 'undefined') {
        const heroObserver = new IntersectionObserver(
            () => checkHomeInViewWithHysteresis(),
            { threshold: [0, 0.25, 0.5, 0.75, 1] }
        );
        heroObserver.observe(homeDock || inlineWidget);
        heroObserver.observe(inlineWidget);
    }

    let contactLingerTimer = null;
    if (hasInlineWidget && typeof IntersectionObserver !== 'undefined') {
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
                                showBubbleText('linger-contact', 'Copy email? (hello.thivakar@gmail.com)', 5500, () => {
                                    if (navigator.clipboard && navigator.clipboard.writeText) {
                                        navigator.clipboard.writeText('hello.thivakar@gmail.com').catch(() => {});
                                    }
                                    driveEmote('celebrate', 1100);
                                    playTone('celebrate');
                                    showBubbleText('copied-email', 'Copied hello.thivakar@gmail.com!', 2500);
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
            } else {
                checkHomeInViewWithHysteresis();
            }
            if (!scrollSyncPending) {
                scrollSyncPending = true;
                requestAnimationFrame(() => {
                    scrollSyncPending = false;
                    checkHomeInViewWithHysteresis();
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
        reduceMotionQuery.addEventListener('change', () => reconcileState('reduced-motion'));
    }
    if (typeof coarsePointerQuery.addEventListener === 'function') {
        coarsePointerQuery.addEventListener('change', () => reconcileState('pointer-change'));
    }

    // ── Boot Sequence ─────────────────────────────────────────────────────
    function boot() {
        initInvertedCursor();
        renderInitialOrStoredMessages();

        if (hasInlineWidget && inlineWidget) {
            const r = (homeDock || inlineWidget).getBoundingClientRect();
            const vh = window.innerHeight || 800;
            isHomeInView = r.top >= 8 && r.bottom <= vh - 20;
        } else {
            isHomeInView = false;
        }

        let wantTourOnBoot = false;
        try {
            wantTourOnBoot = new URLSearchParams(window.location.search).get('tour') === '1';
        } catch (_) {
            wantTourOnBoot = false;
        }

        const wasAlreadyWelcomed = readStorage(SAGE_WELCOMED_KEY, '') === '1';
        const hasChromaticHash = window.location.hash === '#chromatic-hunt';
        const showStage1 =
            hasInlineWidget &&
            (isHomeInView || (window.scrollY === 0 && !window.location.hash)) &&
            !isRested &&
            !wasAlreadyWelcomed &&
            !isReducedMotion() &&
            !wantTourOnBoot &&
            !hasChromaticHash;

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
                respectReducedMotion: true
            });
        }

        if (inlineWidget) {
            inlineWidget.addEventListener('animationend', () => ensureStageLoop());
            setTimeout(() => ensureStageLoop(), 900);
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

        if (welcomeActive) {
            const startCountdown = () => {
                if (welcomeCountdownStarted || !welcomeActive) return;
                welcomeCountdownStarted = true;
                welcomeStageEl?.style.setProperty('--welcome-time', WELCOME_DURATION_MS + 'ms');
                welcomeStageEl?.classList.add('is-counting');
                welcomeTimer = setTimeout(() => dismissWelcomeStage(false), WELCOME_DURATION_MS);
            };
            startCountdown();
        } else {
            if (hasInlineWidget && wasAlreadyWelcomed && !isRested && !isReducedMotion()) {
                driveEmote('wave', 950);
            }
            if (wantTourOnBoot && hasInlineWidget) {
                setTimeout(() => startTour(), 350);
            } else if (!hasInlineWidget && !isRested) {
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
