import { applySageChatPose } from './sage-chat-poses.js?v=20';

// The seated and running sprites share the same muted green base.
const hues = { '#81947C': 0, '#00E5FF': 82, '#FFB300': -64, '#FF5252': -105, '#B388FF': 164 };

function create(host, { initialPose, accentColor, dockPose }) {
    // Warm the CSS sprite before the first pointer movement.
    if (matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)').matches) {
        for (const file of ['./sage-flight.png', './sage-hover.png']) {
            const broom = new Image();
            broom.src = new URL(file, import.meta.url).href;
        }
    }
    const portrait = document.createElement('span');
    portrait.setAttribute('aria-hidden', 'true');
    portrait.className = 'sage-pixel';
    // Independent joints share the same registration as the seated artwork.
    for (const part of ['body', 'legs', 'head', 'hand']) {
        const layer = document.createElement('span');
        layer.className = 'sage-' + part;
        portrait.appendChild(layer);
    }
    const broom = document.createElement('span');
    broom.className = 'sage-broom';
    broom.setAttribute('aria-hidden', 'true');
    // Keep the rider at the same scale while fitting the broom into the launch frame.
    const rider = document.createElement('span');
    rider.className = 'sage-rider';
    rider.setAttribute('aria-hidden', 'true');
    rider.appendChild(document.createElement('span'));
    if (dockPose) {
        const figure = document.createElement('span');
        figure.className = 'sage-chat-figure';
        applySageChatPose(figure, dockPose);
        const dockArt = document.createElement('span');
        dockArt.className = 'sage-dock-pose-art';
        figure.append(dockArt, portrait);
        host.replaceChildren(broom, figure, rider);
    } else {
        host.replaceChildren(broom, portrait, rider);
    }
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    // Animate the broom independently, with the grip as its pivot.
    function summonBroom(duration) {
        if (reduced.matches) return;
        const start = getComputedStyle(broom).transform;
        broom.getAnimations().forEach(animation => animation.cancel());
        broom.animate([
            { transform: start },
            { transform: 'translate(0%, -18%) rotate(12deg)', offset: .48 },
            { transform: 'translate(-35%, -3%) rotate(36deg)' }
        ], { duration, easing: 'ease-in-out' });
    }
    let pose;
    let accent;
    function setAccentColor(hex) {
        accent = hex;
        document.documentElement.style.setProperty('--sage-hue', (hues[hex] || 0) + 'deg');
    }
    function setPose(next) {
        pose = next;
        host.dataset.pose = pose;
    }
    function triggerEmote(name, duration = 600) {
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        if (host.closest('#home-dock')) return;
        if (name === 'wave') {
            portrait.querySelector('.sage-hand').animate([
                { transform: 'rotate(0deg)' }, { transform: 'rotate(-18deg)' },
                { transform: 'rotate(23deg)' }, { transform: 'rotate(-18deg)' },
                { transform: 'rotate(23deg)' }, { transform: 'rotate(0deg)' }
            ], { duration, easing: 'ease-in-out' });
            portrait.querySelector('.sage-head').animate([
                { transform: 'rotate(0deg)' }, { transform: 'rotate(7deg)' }, { transform: 'rotate(0deg)' }
            ], { duration, easing: 'ease-in-out' });
        }
        if (name === 'curious') {
            portrait.querySelector('.sage-hand').animate(
                [{ transform: 'rotate(-15deg)' }, { transform: 'rotate(22deg)' }],
                { duration: 185, iterations: 6, direction: 'alternate', easing: 'ease-in-out' }
            );
            broom.animate([
                { translate: '0 0', rotate: '0deg' },
                { translate: '2% -9%', rotate: '-22deg', offset: .35 },
                { translate: '0 -3%', rotate: '9deg', offset: .7 },
                { translate: '0 0', rotate: '0deg' }
            ], { duration, easing: 'ease-in-out' });
        }
        const lift = name === 'celebrate' ? '-15%' : '-6%';
        portrait.animate([
            { transform: 'none' },
            { transform: 'translateY(' + lift + ') rotate(-5deg)' },
            { transform: 'rotate(3deg)' },
            { transform: 'none' }
        ], { duration, easing: 'ease-out' });
    }
    setPose(initialPose);
    setAccentColor(accentColor);
    return { setPose, setAccentColor, triggerEmote, summonBroom, getPose: () => pose, getAccentColor: () => accent };
}

export default { create };
