/* Shared, lightweight sound design for the portfolio, companion, and arcade. */
(function () {
    'use strict';
    if (window.SageAudio) return;

    const preferenceKey = 'pocketSageSound';
    let enabled = true;
    try {
        const saved = localStorage.getItem(preferenceKey) ?? sessionStorage.getItem(preferenceKey);
        enabled = saved !== '0';
    } catch (_) { /* Storage is optional. */ }

    let context = null, master = null, noiseBuffer = null;
    let unlocked = false;
    const lastPlayed = new Map();
    const cooldowns = { hover: 260, tap: 75, collect: 75, impact: 110, damage: 250, launch: 500, dock: 400 };

    function unlock() {
        if (!enabled) return Promise.resolve(false);
        const AudioCtor = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtor) return Promise.resolve(false);
        try {
            if (!context) {
                context = new AudioCtor();
                master = context.createGain();
                master.gain.value = .34;
                const limiter = context.createDynamicsCompressor();
                limiter.threshold.value = -17;
                limiter.ratio.value = 5;
                master.connect(limiter);
                limiter.connect(context.destination);
            }
            if (context.state === 'running') {
                unlocked = true;
                return Promise.resolve(true);
            }
            return context.resume().then(() => {
                unlocked = context.state === 'running';
                return unlocked;
            }).catch(() => false);
        } catch (_) { return Promise.resolve(false); }
    }

    function envelope(node, at, duration, peak, attack = .014) {
        const gain = node.gain;
        gain.setValueAtTime(.0001, at);
        gain.exponentialRampToValueAtTime(peak, at + Math.min(attack, duration * .4));
        gain.exponentialRampToValueAtTime(.0001, at + duration);
    }

    function tone(at, frequency, duration, volume = .1, type = 'sine', end = frequency) {
        const osc = context.createOscillator(), gain = context.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(frequency, at);
        if (frequency !== end) osc.frequency.exponentialRampToValueAtTime(end, at + duration);
        envelope(gain, at, duration, volume);
        osc.connect(gain).connect(master);
        osc.start(at);
        osc.stop(at + duration + .025);
        osc.onended = () => { osc.disconnect(); gain.disconnect(); };
    }

    function noise(at, duration, volume, from, to, q = .8) {
        if (!noiseBuffer) {
            noiseBuffer = context.createBuffer(1, Math.floor(context.sampleRate * .8), context.sampleRate);
            const samples = noiseBuffer.getChannelData(0);
            for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
        }
        const source = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain();
        source.buffer = noiseBuffer;
        filter.type = 'bandpass';
        filter.Q.value = q;
        filter.frequency.setValueAtTime(from, at);
        filter.frequency.exponentialRampToValueAtTime(to, at + duration);
        envelope(gain, at, duration, volume, Math.min(.045, duration * .22));
        source.connect(filter).connect(gain).connect(master);
        source.start(at);
        source.stop(at + duration);
        source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); };
    }

    function notes(at, values, interval = .07, duration = .18, volume = .10, type = 'sine') {
        values.forEach((frequency, i) => tone(at + i * interval, frequency, duration, volume, type));
    }

    function synthesize(kind, detail) {
        const t = context.currentTime + .008;
        switch (kind) {
            case 'hover': tone(t, 720, .048, .032, 'sine', 600); break;
            case 'tap': tone(t, 550, .07, .073, 'triangle', 340); break;
            case 'navigate': notes(t, [392, 587], .045, .15, .075); break;
            case 'theme': notes(t, [330, 495, 660], .05, .16, .075); break;
            case 'welcome':
                noise(t, .40, .075, 420, 2400);
                notes(t + .05, [392, 523.25, 659.25, 783.99], .085, .28, .10);
                break;
            case 'arrival':
                noise(t, .27, .075, 1600, 350);
                notes(t + .075, [440, 659.25, 880], .07, .22, .085);
                break;
            case 'greet': notes(t, [523.25, 659.25, 783.99], .065, .19, .11); break;
            case 'launch':
                noise(t, .32, .10, 350, 2150, 1.1);
                tone(t + .03, 180, .28, .075, 'sine', 440);
                break;
            case 'dock': case 'rest': case 'close':
                notes(t, [392, 262], .045, .135, .075, 'triangle');
                break;
            case 'open': case 'wake': case 'invite':
                notes(t, [392, 587, 784], .05, .16, .085);
                break;
            case 'guide': notes(t, [440, 554.37, 659.25], .055, .16, .075); break;
            case 'send': tone(t, 360, .12, .085, 'triangle', 680); break;
            case 'reply': notes(t, [523.25, 783.99], .065, .16, .075); break;
            case 'celebrate': case 'verified':
                notes(t, [523.25, 659.25, 783.99, 1046.5], .075, .23, .10);
                break;
            case 'start':
                notes(t, [330, 440, 587, 784], .075, .19, .11);
                noise(t, .18, .045, 550, 1900);
                break;
            case 'pause': notes(t, [440, 330], .055, .13, .07); break;
            case 'resume': notes(t, [330, 440], .055, .13, .07); break;
            case 'collect': {
                const pitch = Math.pow(2, Math.min(9, Math.max(0, detail.combo || 0)) / 24);
                notes(t, [660 * pitch, 990 * pitch], .036, .13, .10);
                break;
            }
            case 'shield':
                noise(t, .30, .12, 440, 2600, 1.2);
                tone(t, 160, .24, .12, 'sine', 360);
                tone(t + .07, 580, .18, .08, 'sine', 980);
                break;
            case 'impact': noise(t, .10, .075, 1200, 280); tone(t, 145, .09, .07, 'triangle', 80); break;
            case 'damage': noise(t, .18, .11, 1200, 230); tone(t, 220, .22, .11, 'triangle', 95); break;
            case 'end': notes(t, [523.25, 392, 330], .085, .23, .085); break;
            default: break;
        }
    }

    function play(kind, detail = {}) {
        if (!enabled || !unlocked || !context || document.hidden) return;
        const now = performance.now();
        if (now - (lastPlayed.get(kind) ?? -Infinity) < (cooldowns[kind] ?? 140)) return;
        lastPlayed.set(kind, now);
        const run = () => {
            if (!enabled || document.hidden || context.state !== 'running') return;
            try { synthesize(kind, detail); } catch (_) { /* Sound must never interrupt the UI. */ }
        };
        if (context.state === 'running') run();
        else context.resume().then(run).catch(() => {});
    }

    function renderControls() {
        document.querySelectorAll('[data-sage-sound-toggle]').forEach(button => {
            const text = button.hasAttribute('data-sage-sound-compact') ? (enabled ? 'SFX on' : 'SFX off') : (enabled ? 'Sound on' : 'Sound off');
            button.textContent = text;
            button.setAttribute('aria-pressed', String(enabled));
            button.setAttribute('aria-label', enabled ? 'Mute website sound effects' : 'Enable website sound effects');
            button.classList.toggle('is-enabled', enabled);
        });
    }

    function applyEnabled(next, persist) {
        enabled = Boolean(next);
        if (persist) {
            const preference = enabled ? '1' : '0';
            try { localStorage.setItem(preferenceKey, preference); }
            catch { try { sessionStorage.setItem(preferenceKey, preference); } catch {} }
        }
        if (master && context) master.gain.setTargetAtTime(enabled ? .34 : 0, context.currentTime, .015);
        renderControls();
        window.dispatchEvent(new CustomEvent('sage:soundchange', { detail: enabled }));
    }

    function toggle() {
        applyEnabled(!enabled, true);
        if (enabled) unlock().then(ready => { if (ready) play('wake'); });
    }

    // A trusted pointer or keyboard gesture is required by browser audio policies.
    const activate = event => { if (event.isTrusted && enabled && (!context || context.state !== 'running')) void unlock(); };
    document.addEventListener('pointerdown', activate, { capture: true, passive: true });
    document.addEventListener('keydown', activate, { capture: true, passive: true });
    document.addEventListener('click', event => {
        const target = event.target?.closest?.('button, a[href], [role="button"]');
        if (!target || target.disabled || target.getAttribute('aria-disabled') === 'true') return;
        if (target.hasAttribute('data-sage-sound-toggle')) { toggle(); return; }
        if (target.matches('.sage-enter,.sage-wave-action,.sage-invitation-actions button,.sage-invite-tour,.sage-rest-btn,#sage-recall-pill,.rag-send,.sage-drawer-close,#sage-launcher,#start,#restart,#pause,a[download],a[href*="SDE_Resume"]')) return;
        if (target.id === 'theme-toggle') play('theme');
        else if (target.matches('a[href]')) play('navigate');
        else play('tap');
    }, { capture: true });
    document.addEventListener('pointerover', event => {
        if (event.pointerType === 'touch') return;
        const target = event.target?.closest?.('nav a,.bottom-nav-item,.dossier-item,.card,.btn-cta');
        if (target && !target.contains(event.relatedTarget)) play('hover');
    }, { passive: true });
    window.addEventListener('storage', event => {
        if (event.key === preferenceKey) applyEnabled(event.newValue !== '0', false);
    });

    window.SageAudio = { play, toggle, unlock, renderControls, isEnabled: () => enabled };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', renderControls, { once: true });
    else renderControls();
})();
