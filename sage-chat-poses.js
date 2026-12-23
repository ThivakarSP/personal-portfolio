const groups = {
    ground: 'Grounded',
    launch: 'Taking off',
    broom: 'On the broom'
};

export const sageChatPoseGroups = groups;
export const sageChatPoses = [
    { id: 'stand', name: 'Standing by', group: 'ground', art: 'launch', frame: 1, flight: 'stand' },
    { id: 'stand-left', name: 'Facing the chat', group: 'ground', art: 'launch', frame: 1, mirror: true, flight: 'stand' },
    { id: 'ready', name: 'Ready to fly', group: 'ground', art: 'launch', frame: 2, flight: 'ready' },
    { id: 'ready-left', name: 'Broom at the shoulder', group: 'ground', art: 'launch', frame: 2, mirror: true, flight: 'ready' },
    { id: 'long-stride', name: 'Long stride', group: 'ground', art: 'run', frame: 0, flight: 'stand' },
    { id: 'quick-step', name: 'Quick step', group: 'ground', art: 'run', frame: 1, flight: 'stand' },
    { id: 'mount', name: 'Stepping onto the broom', group: 'launch', art: 'launch', frame: 3, flight: 'mounted' },
    { id: 'mount-left', name: 'Mounting toward the chat', group: 'launch', art: 'launch', frame: 3, mirror: true, flight: 'mounted' },
    { id: 'glide', name: 'Level glide', group: 'launch', art: 'flight', frame: 0, flight: 'air' },
    { id: 'climb', name: 'Lifting into a climb', group: 'launch', art: 'broom', frame: 0, flight: 'air' },
    { id: 'bank-in', name: 'Banking toward you', group: 'launch', art: 'turn', frame: 1, flight: 'air' },
    { id: 'bank-out', name: 'Banking away', group: 'launch', art: 'turn', frame: 5, flight: 'air' },
    { id: 'hover', name: 'Broom perch', group: 'broom', art: 'hover', frame: 0, flight: 'air' },
    { id: 'hover-left', name: 'Perch facing the chat', group: 'broom', art: 'hover', frame: 0, mirror: true, flight: 'air' },
    { id: 'hover-front', name: 'Face to face', group: 'broom', art: 'hover-turn', frame: 2, flight: 'air' },
    { id: 'hover-front-right', name: 'Front quarter, right', group: 'broom', art: 'hover-turn', frame: 1, flight: 'air' },
    { id: 'hover-front-left', name: 'Front quarter, left', group: 'broom', art: 'hover-turn', frame: 3, flight: 'air' },
    { id: 'hover-rear-left', name: 'Over her left shoulder', group: 'broom', art: 'hover-turn', frame: 5, flight: 'air' },
    { id: 'hover-rear-right', name: 'Over her right shoulder', group: 'broom', art: 'hover-turn', frame: 7, flight: 'air' },
    { id: 'hover-away', name: 'Looking ahead', group: 'broom', art: 'hover-turn', frame: 6, flight: 'air' }
];

const choices = new Map(sageChatPoses.map(pose => [pose.id, pose]));
const preference = 'pocketSageChatPose';

export function getSageChatPose() {
    const requested = new URLSearchParams(location.search).get('sage-pose');
    if (choices.has(requested)) {
        try { localStorage.setItem(preference, requested); } catch {}
        return requested;
    }
    try {
        const saved = localStorage.getItem(preference);
        if (choices.has(saved)) return saved;
    } catch {}
    return 'stand';
}

export function applySageChatPose(element, id) {
    const pose = choices.get(id) || choices.get('stand');
    element.dataset.dockPose = pose.id;
    element.dataset.dockArt = pose.art;
    element.dataset.dockFrame = String(pose.frame);
    element.dataset.dockFlight = pose.flight;
    element.toggleAttribute('data-dock-mirror', Boolean(pose.mirror));
}
