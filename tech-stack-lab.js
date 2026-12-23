(() => {
    'use strict';

    const projects = {
        booking: {
            name: 'Booking platform', short: 'Booking',
            url: 'https://github.com/ThivakarSP/BookingMiddleware',
            description: 'Adaptive booking middleware with five configurable reservation strategies and separate customer and admin portals.',
            stages: [
                ['API', 'FastAPI gateway', 'Python / REST', 'Receives customer and admin requests, applies authentication and routes booking operations.'],
                ['R', 'Rate & fraud', 'Redis / Gemini', 'Redis enforces scoped rate limits. A rule-based pre-filter and optional Gemini scorer screen risky requests.'],
                ['Q', 'Booking engine', 'Python / YAML', 'Delegates to seat, capacity, slot, resource or inventory strategies selected by domain configuration.'],
                ['DB', 'State & workers', 'SQLite / PostgreSQL / RabbitMQ', 'Persists transactional holds and bookings, while RabbitMQ buffers overflow for asynchronous workers.']
            ]
        },
        limiter: {
            name: 'Rate limiter', short: 'Limiter',
            url: 'https://github.com/ThivakarSP/distributed-dual-cache-rate-limiter',
            description: 'A dual-cache Go service for distributed API protection and hot-reloadable rate rules.',
            stages: [
                ['API', 'Request check', 'REST / gRPC', 'Receives a rate limit check with a domain, descriptors and requested token count.'],
                ['L1', 'Local cache', 'Ristretto', 'Locally caches recent denials to reduce unnecessary distributed checks.'],
                ['L2', 'Atomic evaluation', 'Redis Lua', 'Executes token bucket, sliding window, fixed window or leaky bucket logic atomically.'],
                ['DB', 'Rules & decision', 'PostgreSQL / Redis Pub/Sub', 'Stores rules durably and broadcasts configuration reload events. Returns an allow or deny decision.']
            ]
        },
        fanout: {
            name: 'Notification engine', short: 'Fanout',
            url: 'https://github.com/ThivakarSP/async-notification-fanout-engine',
            description: 'Event-driven delivery of email, SMS and push notifications with deduplication and rate-limited queues.',
            stages: [
                ['GO', 'Event ingestion', 'Go chi / REST', 'Accepts a business event with an idempotency key and recipient information.'],
                ['R', 'Deduplication', 'Redis SETNX', 'Suppresses duplicate event keys within a 24-hour expiration window.'],
                ['K', 'Kafka event bus', 'Kafka', 'Publishes the event for asynchronous consumption by the fanout worker.'],
                ['DB', 'Audience filter', 'PostgreSQL / Go templates', 'Looks up recipient preferences, filters opted-out channels, and renders localized templates.'],
                ['Q', 'Delivery queues', 'Asynq / Redis', 'Queues email, SMS and push jobs with rate controls and retries, with Prometheus metrics.']
            ]
        },
        codetrail: {
            name: 'CodeTrail', short: 'CodeTrail',
            url: 'https://github.com/ThivakarSP/CodeTrail',
            description: 'A browser extension that synchronizes accepted LeetCode submissions and documentation to GitHub.',
            stages: [
                ['JS', 'Accepted submission', 'Content script', 'Observes the LeetCode page for successful submissions.'],
                ['{}', 'Extract & format', 'JavaScript', 'Collects solution code, runtime, memory, difficulty and problem tags.'],
                ['SW', 'Sync queue', 'Manifest V3 worker', 'Manages background synchronization and networking while the user browses.'],
                ['GIT', 'Atomic commit', 'GitHub REST Git Data API', 'Creates blobs, trees and commits for solutions, generated READMEs and the categorized index.']
            ]
        },
        sage: {
            name: 'Pocket Sage', short: 'Sage',
            url: 'https://github.com/ThivakarSP/personal-portfolio',
            description: 'A context-aware portfolio assistant powered by retrieval, language models and interactive web experiences.',
            stages: [
                ['UI', 'Visitor question', 'JavaScript / FastAPI', 'The portfolio interface submits a question to the backend and renders the response.'],
                ['ONNX', 'Semantic query', 'FastEmbed', 'Generates an embedding locally using the configured ONNX model.'],
                ['DB', 'Context retrieval', 'ChromaDB', 'Retrieves relevant resume and repository-verified portfolio context.'],
                ['AI', 'Grounded response', 'LangChain / Groq', 'Uses the retrieved context, verified project reference and session memory to generate a short answer.']
            ]
        }
    };

    const groups = [
        { id: 'languages', name: 'Languages', code: 'LANG', description: 'Languages used in the featured projects.', skills: [
            ['Go', 'GO', 'Backend services for the rate limiter and notification engine.', ['limiter', 'fanout']],
            ['Python', 'PY', 'Booking middleware and the Pocket Sage backend.', ['booking', 'sage']],
            ['JavaScript', 'JS', 'Browser automation and interactive web interfaces.', ['booking', 'codetrail', 'sage']],
            ['SQL', 'SQL', 'Relational queries, data modeling and persistence.', ['booking', 'limiter', 'fanout']],
            ['HTML/CSS', 'WEB', 'Page structure, styling and responsive interfaces.', ['booking', 'codetrail', 'sage']]
        ]},
        { id: 'backend', name: 'Backend & APIs', code: 'API', description: 'Frameworks and interfaces used in the backend projects.', skills: [
            ['FastAPI', 'API', 'Python HTTP API for booking operations and Pocket Sage.', ['booking', 'sage']],
            ['REST APIs', 'HTTP', 'HTTP interfaces for the services, portfolio and GitHub integration.', ['booking', 'limiter', 'fanout', 'codetrail', 'sage']],
            ['gRPC', 'RPC', 'Typed service interface for the Go rate limiter.', ['limiter']],
            ['SQLAlchemy', 'SA', 'Database access and models for the booking platform.', ['booking']],
            ['Go chi', 'CHI', 'HTTP routing for event ingestion in the notification engine.', ['fanout']],
            ['JWT', 'JWT', 'Token-based authentication for the booking platform.', ['booking']]
        ]},
        { id: 'data', name: 'Data & caching', code: 'DB', description: 'Database and cache technologies used in the projects.', skills: [
            ['PostgreSQL', 'PG', 'Booking data, limiter rules, notification preferences and game scores.', ['booking', 'limiter', 'fanout', 'sage']],
            ['Redis', 'RD', 'Distributed rate limits, caching, idempotency and queue backing.', ['booking', 'limiter', 'fanout']],
            ['SQLite', 'SQ', 'Local booking storage and the development leaderboard.', ['booking', 'sage']],
            ['Ristretto', 'L1', 'In-memory cache for recent denials in the rate limiter.', ['limiter']]
        ]},
        { id: 'messaging', name: 'Distributed systems', code: 'SYS', description: 'Event processing, distributed coordination and monitoring.', skills: [
            ['Kafka', 'K', 'Event streaming between notification ingestion and fanout.', ['fanout']],
            ['RabbitMQ', 'MQ', 'Queues booking overflow for asynchronous workers.', ['booking']],
            ['Asynq', 'Q', 'Redis-backed queues for retryable notification jobs.', ['fanout']],
            ['Redis Lua', 'LUA', 'Atomic execution of distributed rate-limit algorithms.', ['limiter']],
            ['Redis Pub/Sub', 'PS', 'Broadcasts live configuration updates to rate-limiter instances.', ['limiter']],
            ['Prometheus', 'PM', 'Collects metrics for the notification and booking services.', ['booking', 'fanout']]
        ]},
        { id: 'web', name: 'Web & tools', code: 'WEB', description: 'Frontend and development tools used in the projects.', skills: [
            ['React', 'RE', 'Customer and administration interfaces in the booking platform.', ['booking']],
            ['Vite', 'V', 'Build tooling for the booking platform’s React interfaces.', ['booking']],
            ['Tailwind CSS', 'TW', 'Utility-based styling for the booking platform’s React interfaces.', ['booking']],
            ['Chrome MV3', 'MV3', 'Browser extension content scripts and background service workers.', ['codetrail']],
            ['Git', 'GIT', 'Version control and repository workflows.', ['booking', 'limiter', 'fanout', 'codetrail', 'sage']],
            ['Docker', 'DK', 'Containerized infrastructure and reproducible backend deployments.', ['booking', 'limiter', 'fanout', 'sage']],
            ['GitHub API', 'GH', 'Git Data API for atomic CodeTrail commits.', ['codetrail']]
        ]},
        { id: 'ai', name: 'AI & retrieval', code: 'AI', description: 'Technologies used to build the Pocket Sage assistant.', skills: [
            ['RAG', 'RAG', 'Retrieves relevant portfolio knowledge before answering.', ['sage']],
            ['LangChain', 'LC', 'Builds the retrieval-augmented response chain.', ['sage']],
            ['FastEmbed', 'FE', 'Local ONNX-based semantic embedding generation.', ['sage']],
            ['ChromaDB', 'CH', 'Vector storage used to retrieve portfolio knowledge.', ['sage']],
            ['Groq', 'GQ', 'Language model inference for Pocket Sage answers.', ['sage']],
            ['ONNX', 'OX', 'Local embedding model execution for Pocket Sage.', ['sage']]
        ]}
    ];

    const skills = groups.flatMap(group => group.skills.map(([name, code, description, evidence], index) => ({
        id: `${group.id}-${index}`, name, code, description, evidence, group: group.id
    })));
    const groupMap = Object.fromEntries(groups.map(group => [group.id, group]));
    const skillMap = Object.fromEntries(skills.map(skill => [skill.id, skill]));
    const designs = [
        { id: 'switchboard', title: 'Switchboard', symbol: '▦', description: 'A modular control board with interactive technology groups and a focused skill inspector.' },
        { id: 'flow', title: 'System flow', symbol: '⇢', description: 'An animated architecture diagram that reveals how the tools connect inside each real project.' },
        { id: 'index', title: 'Editorial index', symbol: '≡', description: 'A clean, expandable editorial layout that makes a large technical stack easy to scan.' },
        { id: 'matrix', title: 'Evidence matrix', symbol: '⊞', description: 'A skill-to-project matrix showing where each technology appears in the current work.' },
        { id: 'deck', title: 'Layer deck', symbol: '▱', description: 'A tactile stack of layered cards, inspired by the conceptual layers of a software system.' },
        { id: 'console', title: 'Command console', symbol: '>_', description: 'A keyboard-friendly, searchable terminal-style interface that reveals skills and their context.' },
        { id: 'mosaic', title: 'Type mosaic', symbol: 'Aa', description: 'A typographic poster with filterable skills, graphic tiles, and an expandable detail strip.' }
    ];

    const tabs = document.getElementById('design-tabs');
    const preview = document.getElementById('preview');
    const position = document.getElementById('design-position');
    const description = document.getElementById('design-description');
    const previous = document.getElementById('previous-design');
    const next = document.getElementById('next-design');
    let activeDesign = 0;
    let activeGroup = groups[0].id;
    let activeSkill = skills[0].id;
    let activeProject = 'booking';
    let activeStep = 0;
    let searchQuery = '';

    const esc = text => String(text).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
    const groupSkills = id => id === 'all' ? skills : skills.filter(skill => skill.group === id);
    const getSkill = () => skillMap[activeSkill];
    const skillButton = skill => `<button class="skill-chip" type="button" data-skill="${skill.id}" aria-pressed="${skill.id === activeSkill}"><span class="chip-code" aria-hidden="true">${esc(skill.code)}</span>${esc(skill.name)}</button>`;
    const heading = (label, title, detail) => `<div class="stage-heading"><div><span class="panel-kicker">${esc(label)}</span><h2>${esc(title)}</h2></div><p>${esc(detail)}</p></div>`;
    const filter = () => `<div class="filter-row" aria-label="Filter skills">${[{ id: 'all', name: 'All skills' }, ...groups].map(group => `<button type="button" class="filter-pill" data-group="${group.id}" aria-pressed="${activeGroup === group.id}">${esc(group.name)}</button>`).join('')}</div>`;

    function evidenceLinks(skill) {
        const links = skill.evidence.map(id => `<a href="${projects[id].url}" target="_blank" rel="noopener noreferrer">${esc(projects[id].short)} ↗</a>`);
        return `<div class="evidence-list">${links.join('')}</div>`;
    }

    function skillDetail(skill, className = '') {
        return `<article class="detail-panel ${className}" aria-live="polite"><span class="detail-code" aria-hidden="true">${esc(skill.code)}</span><div class="section-label">${esc(groupMap[skill.group].name)}</div><h3>${esc(skill.name)}</h3><p>${esc(skill.description)}</p>${evidenceLinks(skill)}</article>`;
    }

    function renderSwitchboard() {
        const selected = groupMap[activeGroup];
        return `${heading('Explore by domain', 'A stack built to connect.', 'Select a domain and open any technology to see where it fits.')}
            <div class="switchboard"><div class="switch-grid">${groups.map(group => `<button type="button" class="switch-tile" data-group="${group.id}" aria-pressed="${activeGroup === group.id}"><span class="tile-code">${esc(group.code)}</span><strong>${esc(group.name)}</strong><small>${group.skills.length} technologies</small></button>`).join('')}</div>
            <div class="switch-inspector"><div><p class="section-label">Explore ${esc(selected.name)}</p><h3>${esc(selected.description)}</h3></div><div class="skill-list">${groupSkills(activeGroup).map(skillButton).join('')}</div>${skillDetail(getSkill())}</div></div>`;
    }

    function renderFlow() {
        const project = projects[activeProject];
        const stage = project.stages[activeStep];
        return `${heading('From request to result', 'See the systems work.', 'Choose a real project and inspect each stage of its architecture.')}
            <div class="filter-row" aria-label="Projects">${Object.entries(projects).map(([id, item]) => `<button type="button" class="filter-pill" data-project="${id}" aria-pressed="${activeProject === id}">${esc(item.name)}</button>`).join('')}</div>
            <div class="flow-board"><p class="flow-description">${esc(project.description)}</p><div class="flow-track">${project.stages.map(([symbol, title, stack], index) => `<button type="button" class="flow-node" data-step="${index}" aria-pressed="${index === activeStep}"><span class="node-symbol">${esc(symbol)}</span><strong>${esc(title)}</strong><small>${esc(stack)}</small></button>`).join('')}</div>
            <div class="flow-detail" aria-live="polite"><div><span class="mono">${esc(stage[2])}</span><h3>${esc(stage[1])}</h3><a href="${project.url}" target="_blank" rel="noopener noreferrer">View project source ↗</a></div><p>${esc(stage[3])}</p></div></div>`;
    }

    function renderIndex() {
        return `${heading('Curated technology index', 'Every domain, at a glance.', 'Expand a domain to explore its technologies and project evidence.')}
            <div class="index-layout"><div class="index-list">${groups.map(group => `<div class="index-row"><button type="button" data-group="${group.id}" aria-expanded="${activeGroup === group.id}" aria-controls="index-${group.id}"><span class="index-code">${esc(group.code)}</span><span class="index-title">${esc(group.name)}</span><span class="index-count">${group.skills.length}</span><span class="index-arrow" aria-hidden="true">+</span></button><div id="index-${group.id}" ${activeGroup === group.id ? 'class="index-row-content"' : 'hidden'}>${activeGroup === group.id ? `<div class="skill-list">${groupSkills(group.id).map(skillButton).join('')}</div>` : ''}</div></div>`).join('')}</div><aside class="index-side">${skillDetail(getSkill())}</aside></div>`;
    }

    function renderMatrix() {
        const projectEntries = Object.entries(projects);
        return `${heading('Project evidence', 'Skills with real applications.', 'Explore which technologies are used in the featured repositories and portfolio.')}${filter()}
            <div class="matrix-wrap"><div class="matrix-scroll" tabindex="0" aria-label="Scrollable skill-to-project matrix"><table class="matrix"><thead><tr><th scope="col">Technology</th>${projectEntries.map(([, project]) => `<th scope="col">${esc(project.short)}</th>`).join('')}</tr></thead><tbody>${groupSkills(activeGroup).map(skill => `<tr data-active="${skill.id === activeSkill}"><td><button type="button" class="matrix-skill" data-skill="${skill.id}" aria-pressed="${skill.id === activeSkill}"><span class="mono" aria-hidden="true">${esc(skill.code)}</span>${esc(skill.name)}</button></td>${projectEntries.map(([id, project]) => `<td>${skill.evidence.includes(id) ? `<span class="matrix-dot" role="img" aria-label="Used in ${esc(project.name)}"></span>` : `<span class="matrix-empty" aria-label="No project evidence">—</span>`}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>
            <div class="matrix-caption"><span><span class="matrix-dot" aria-hidden="true"></span> Used in project</span><span>Select a technology to see its project details.</span></div>${skillDetail(getSkill(), 'matrix-detail')}`;
    }

    function renderDeck() {
        const selected = groupMap[activeGroup];
        return `${heading('Engineering layers', 'A modular foundation.', 'Pick a layer to bring its tools forward and explore individual technologies.')}
            <div class="deck-layout"><div class="layers">${groups.map((group, index) => `<button type="button" class="layer-card" style="--layer:${index}" data-group="${group.id}" aria-pressed="${activeGroup === group.id}"><span class="layer-label"><small>${esc(group.code)}</small><strong>${esc(group.name)}</strong></span><small>${group.skills.length} tools ↗</small></button>`).join('')}</div><div class="deck-surface"><p class="section-label">Selected layer</p><h3>${esc(selected.name)}</h3><p>${esc(selected.description)}</p><div class="skill-list">${groupSkills(activeGroup).map(skillButton).join('')}</div>${skillDetail(getSkill())}</div></div>`;
    }

    function matchingSkills() {
        const query = searchQuery.toLowerCase().trim();
        return skills.filter(skill => !query || `${skill.name} ${skill.code} ${groupMap[skill.group].name} ${skill.description} ${skill.evidence.map(id => projects[id].name).join(' ')}`.toLowerCase().includes(query));
    }

    function consoleRows() {
        const results = matchingSkills();
        return results.length ? results.map(skill => `<button type="button" data-skill="${skill.id}" aria-pressed="${skill.id === activeSkill}"><span class="mono">${esc(skill.code)}</span><span>${esc(skill.name)}</span><span>${esc(groupMap[skill.group].name)}</span></button>`).join('') : '<p class="console-empty">No matching technologies. Try another term.</p>';
    }

    function renderConsole() {
        return `${heading('Interactive capability search', 'Find the right tool.', 'Search by technology, domain, project or capability. Use ↑ and ↓ to explore results.')}
            <div class="console"><div class="console-top"><div class="console-lights" aria-hidden="true"><i></i><i></i><i></i></div><span>thivakar / stack</span><span>LOCAL INDEX</span></div><div class="console-input-wrap"><span class="console-prompt" aria-hidden="true">$ find</span><label class="skip-link" for="console-search">Search technologies</label><input id="console-search" type="search" autocomplete="off" placeholder="Try Redis, RAG, GitHub…" value="${esc(searchQuery)}"></div><div class="console-body"><div class="console-results" id="console-results" aria-label="Search results">${consoleRows()}</div><div class="console-info" id="console-info">${skillDetail(getSkill())}</div></div><div class="console-bottom"><span id="console-count" aria-live="polite">${matchingSkills().length} technologies</span><span>↑ ↓ navigate · Enter select</span></div></div>`;
    }

    function renderMosaic() {
        return `${heading('The technology collection', 'A toolkit in type.', 'Filter the collection and select any tile to reveal its purpose and related work.')}${filter()}
            <div class="mosaic-scroll"><div class="mosaic-grid">${groupSkills(activeGroup).map(skill => `<button type="button" class="mosaic-tile" data-skill="${skill.id}" aria-pressed="${activeSkill === skill.id}"><span class="mosaic-caption"><span>${esc(groupMap[skill.group].code)}</span><span aria-hidden="true">↗</span></span><strong>${esc(skill.name)}</strong></button>`).join('')}</div></div>${skillDetail(getSkill(), 'mosaic-detail')}`;
    }

    const renderers = { switchboard: renderSwitchboard, flow: renderFlow, index: renderIndex, matrix: renderMatrix, deck: renderDeck, console: renderConsole, mosaic: renderMosaic };

    function renderTabs() {
        tabs.innerHTML = designs.map((design, index) => `<button type="button" id="tab-${design.id}" class="design-tab" role="tab" aria-selected="${index === activeDesign}" aria-controls="preview" tabindex="${index === activeDesign ? 0 : -1}" data-design="${index}"><span class="tab-symbol" aria-hidden="true">${esc(design.symbol)}</span>${esc(design.title)}</button>`).join('');
    }

    function renderPreview(focusSelector = '', preserveScroll = false, animate = false) {
        const design = designs[activeDesign];
        const scroller = preview.querySelector('.matrix-scroll, .mosaic-scroll, .console-results');
        const scrollTop = preserveScroll && scroller ? scroller.scrollTop : 0;
        preview.setAttribute('aria-labelledby', `tab-${design.id}`);
        preview.innerHTML = `<div class="design-content${animate ? ' is-entering' : ''}" data-layout="${design.id}">${renderers[design.id]()}</div>`;
        const newScroller = preview.querySelector('.matrix-scroll, .mosaic-scroll, .console-results');
        if (newScroller && scrollTop) newScroller.scrollTop = scrollTop;
        description.innerHTML = `<strong>${esc(design.title)}</strong> — ${esc(design.description)}`;
        position.textContent = `${activeDesign + 1} / ${designs.length}`;
        previous.disabled = activeDesign === 0;
        next.disabled = activeDesign === designs.length - 1;
        if (focusSelector) preview.querySelector(focusSelector)?.focus({ preventScroll: true });
    }

    function showDesign(index, focusTab = false) {
        activeDesign = Math.max(0, Math.min(designs.length - 1, index));
        const id = designs[activeDesign].id;
        activeGroup = ['matrix', 'mosaic', 'console'].includes(id) ? 'all' : groups[0].id;
        activeSkill = groupSkills(activeGroup)[0].id;
        activeProject = 'booking';
        activeStep = 0;
        searchQuery = '';
        renderTabs();
        renderPreview('', false, true);
        const tab = tabs.querySelector(`[data-design="${activeDesign}"]`);
        if (focusTab) tab.focus({ preventScroll: true });
        tab.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    }

    tabs.addEventListener('click', event => {
        const button = event.target.closest('[data-design]');
        if (button) showDesign(Number(button.dataset.design), true);
    });
    tabs.addEventListener('keydown', event => {
        const key = event.key;
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) return;
        event.preventDefault();
        const index = key === 'Home' ? 0 : key === 'End' ? designs.length - 1 : (activeDesign + (key === 'ArrowRight' ? 1 : -1) + designs.length) % designs.length;
        showDesign(index, true);
    });
    previous.addEventListener('click', () => showDesign(activeDesign - 1));
    next.addEventListener('click', () => showDesign(activeDesign + 1));

    preview.addEventListener('click', event => {
        const button = event.target.closest('button');
        if (!button) return;
        const { group, skill, project, step } = button.dataset;
        if (group) {
            activeGroup = group;
            if (!groupSkills(group).some(item => item.id === activeSkill)) activeSkill = groupSkills(group)[0].id;
            renderPreview(`[data-group="${group}"]`);
        } else if (skill) {
            activeSkill = skill;
            if (designs[activeDesign].id === 'console') {
                updateConsole(false);
                preview.querySelector(`[data-skill="${activeSkill}"]`)?.focus({ preventScroll: true });
            } else {
                renderPreview(`[data-skill="${skill}"]`, true);
            }
        } else if (project) {
            activeProject = project;
            activeStep = 0;
            renderPreview(`[data-project="${project}"]`);
        } else if (step !== undefined) {
            activeStep = Number(step);
            renderPreview(`[data-step="${step}"]`);
        }
    });

    function updateConsole(resetScroll = true) {
        const results = matchingSkills();
        if (!results.some(skill => skill.id === activeSkill) && results.length) activeSkill = results[0].id;
        const resultList = preview.querySelector('#console-results');
        const scrollTop = resultList.scrollTop;
        resultList.innerHTML = consoleRows();
        if (!resetScroll) resultList.scrollTop = scrollTop;
        preview.querySelector('#console-info').innerHTML = results.length ? skillDetail(getSkill()) : '<p class="console-empty">No skill selected.</p>';
        preview.querySelector('#console-count').textContent = `${results.length} ${results.length === 1 ? 'technology' : 'technologies'}`;
    }

    preview.addEventListener('input', event => {
        if (event.target.id !== 'console-search') return;
        searchQuery = event.target.value;
        updateConsole();
    });

    preview.addEventListener('keydown', event => {
        if (designs[activeDesign].id !== 'console' || !['ArrowUp', 'ArrowDown', 'Enter'].includes(event.key)) return;
        if (event.target.id !== 'console-search' && !event.target.closest('#console-results')) return;
        const results = matchingSkills();
        if (!results.length) return;
        event.preventDefault();
        const index = results.findIndex(skill => skill.id === activeSkill);
        if (event.key !== 'Enter') {
            const offset = event.key === 'ArrowDown' ? 1 : -1;
            activeSkill = results[(index + offset + results.length) % results.length].id;
            updateConsole(false);
        }
        const button = preview.querySelector(`[data-skill="${activeSkill}"]`);
        button?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        if (event.key === 'Enter' || event.target.id !== 'console-search') button?.focus({ preventScroll: true });
    });

    const themeToggle = document.getElementById('theme-toggle');
    const themeLabel = document.getElementById('theme-label');
    let savedTheme;
    try { savedTheme = localStorage.getItem('theme'); } catch (_) { /* Storage can be unavailable. */ }
    let theme = savedTheme === 'dark' || savedTheme === 'light' ? savedTheme : (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    function applyTheme() {
        document.documentElement.dataset.theme = theme;
        themeToggle.setAttribute('aria-pressed', String(theme === 'dark'));
        themeToggle.setAttribute('aria-label', `Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`);
        themeLabel.textContent = theme === 'dark' ? 'Light' : 'Dark';
    }
    themeToggle.addEventListener('click', () => {
        theme = theme === 'dark' ? 'light' : 'dark';
        try { localStorage.setItem('theme', theme); } catch (_) { /* Theme still changes locally. */ }
        applyTheme();
    });
    applyTheme();
    showDesign(0);
})();
