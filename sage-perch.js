/* The lounge and companion share one articulated character and broom. */
export function mountSagePerch(host, lounge) {
    if (!host || !lounge) return null;

    const rig = document.createElement('div');
    rig.className = 'sage-perch-rig';
    rig.setAttribute('aria-hidden', 'true');

    const shadow = document.createElement('div');
    shadow.className = 'sage-perch-shadow';

    const assembly = document.createElement('div');
    assembly.className = 'sage-perch-assembly';

    const broom = document.createElement('img');
    broom.src = '/sage-perch-broom.png';
    broom.alt = '';
    broom.className = 'sage-perch-img sage-perch-broom';
    broom.decoding = 'async';

    const figure = document.createElement('div');
    figure.className = 'sage-perch-figure';
    const body = document.createElement('div');
    body.className = 'sage-perch-body';

    const img = document.createElement('img');
    img.src = '/sage-perch-seated.png';
    img.alt = '';
    img.className = 'sage-perch-img sage-perch-upper';
    img.decoding = 'async';

    const head = img.cloneNode();
    head.className = 'sage-perch-img sage-perch-head';
    const legs = img.cloneNode();
    legs.className = 'sage-perch-img sage-perch-legs';

    body.append(img, head);
    figure.append(legs, body);
    assembly.append(broom, figure);
    rig.append(shadow, assembly);
    host.appendChild(rig);
    host.closest('#sage-follower')?.classList.add('has-perch-rig');

    // Leave room for the character when new replies are added.
    const log = lounge.querySelector('.sage-lounge-messages');
    if (log) {
        const messageObserver = new MutationObserver(records => {
            if (records.some(record => record.addedNodes.length > 0)) {
                requestAnimationFrame(() => { log.scrollTop = log.scrollHeight; });
            }
        });
        messageObserver.observe(log, { childList: true });
    }

    return {
        setMounted(mounted) { rig.classList.toggle('is-mounted', mounted); },
        isMounted() { return rig.classList.contains('is-mounted'); }
    };
}
