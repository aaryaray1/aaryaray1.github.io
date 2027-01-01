// the cards in projects.html are the only copy of the project data
(function () {
    'use strict';

    const svg = document.getElementById('projectsConstellation');
    const index = document.getElementById('projectIndex');
    const filters = document.getElementById('projectFilters');
    const dialog = document.getElementById('projectModal');
    if (!svg || !index || !filters || !dialog) return;

    const projects = Array.from(document.querySelectorAll('.project-card')).map((card) => ({
        id: card.id,
        name: card.querySelector('h2').textContent,
        year: card.querySelector('.project-year').textContent,
        kinds: (card.dataset.kind || '').split(' '),
        card
    }));

    let activeKind = 'all';
    let openId = '';

    // more stars than this and the captions stop fitting
    const skyRoom = () => (window.innerWidth < 600 ? 7 : 12);

    const matches = (project) => activeKind === 'all' || project.kinds.includes(activeKind);

    function starFor(id) {
        return Array.from(svg.querySelectorAll('.star-group')).find((group) => group.dataset.id === id);
    }

    function buildIndex() {
        projects.forEach((project) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'index-item';
            button.dataset.id = project.id;

            const name = document.createElement('span');
            name.textContent = project.name;
            const year = document.createElement('span');
            year.className = 'index-year';
            year.textContent = project.year;
            button.append(name, year);

            button.addEventListener('click', () => openProject(project));
            const light = (on) => () => {
                const star = starFor(project.id);
                if (star) lightStar(svg, star, on);
            };
            button.addEventListener('pointerenter', light(true));
            button.addEventListener('pointerleave', light(false));
            button.addEventListener('focus', light(true));
            button.addEventListener('blur', light(false));

            index.appendChild(button);
        });
    }

    const skyItems = () => projects.filter(matches).slice(0, skyRoom())
        .map((project) => ({ label: project.name, id: project.id, project }));

    // same constellation, hung with whatever matches
    function setFilter(kind) {
        activeKind = kind;
        filters.querySelectorAll('[data-filter]').forEach((chip) => {
            chip.setAttribute('aria-pressed', String(chip.dataset.filter === kind));
        });
        projects.forEach((project) => {
            project.card.hidden = !matches(project);
            index.querySelector(`[data-id="${project.id}"]`).hidden = !matches(project);
        });
        rehangSky(svg);
    }

    function buildFilters() {
        filters.addEventListener('click', (e) => {
            const chip = e.target.closest('[data-filter]');
            if (chip) setFilter(chip.dataset.filter);
        });
        filters.hidden = false;
    }

    function copyLink(source, link) {
        link.hidden = !source;
        if (source) {
            link.href = source.href;
            link.setAttribute('aria-label', source.getAttribute('aria-label'));
        } else {
            link.removeAttribute('href');
        }
    }

    function fillDialog(project) {
        openId = project.id;
        dialog.querySelector('#projectModalTitle').textContent = project.name;
        dialog.querySelector('.modal-year').textContent = project.year;
        dialog.querySelector('.modal-description').textContent =
            project.card.querySelector('.project-description').textContent.trim();

        const tech = project.card.querySelector('.project-tech').cloneNode(true);
        tech.className = 'modal-tech';
        dialog.querySelector('.modal-tech').replaceWith(tech);

        copyLink(project.card.querySelector('.project-site'), dialog.querySelector('.project-site'));
        copyLink(project.card.querySelector('.project-github'), dialog.querySelector('.project-modal-github'));
        dialog.scrollTop = 0;
        // keeps a shared link on the project being shown
        if (window.location.hash) history.replaceState(history.state, '', '#' + project.id);
    }

    function openProject(project) {
        fillDialog(project);
        if (!dialog.open) dialog.showModal();
    }

    function step(by) {
        const shown = projects.filter(matches);
        const at = shown.findIndex((project) => project.id === openId);
        const focused = document.activeElement;
        fillDialog(shown[(at + by + shown.length) % shown.length]);
        // the next project may not have the link that was focused, close is up by the title
        if (focused.hidden) dialog.querySelector('.modal-close').focus({ preventScroll: true });
    }

    dialog.querySelector('.modal-close').addEventListener('click', () => dialog.close());
    dialog.querySelector('[data-step="-1"]').addEventListener('click', () => step(-1));
    dialog.querySelector('[data-step="1"]').addEventListener('click', () => step(1));
    dialog.addEventListener('click', (e) => {
        if (e.target === dialog) dialog.close();
    });
    dialog.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowLeft') step(-1);
        if (e.key === 'ArrowRight') step(1);
    });
    dialog.addEventListener('close', () => {
        const item = index.querySelector(`[data-id="${openId}"]`);
        if (item && !item.hidden) item.focus({ preventScroll: true });
    });

    function openFromHash() {
        const project = projects.find((p) => '#' + p.id === window.location.hash);
        if (!project) return;
        if (!matches(project)) setFilter('all');
        if (document.documentElement.dataset.view === 'constellation') openProject(project);
        else project.card.scrollIntoView();
    }

    buildIndex();
    buildFilters();

    window.renderSky = () => {
        mountSky(svg, skyItems, {
            onStarClick: (star) => openProject(star.project),
            dropCrowded: true
        });
    };

    window.addEventListener('hashchange', openFromHash);
    document.addEventListener('viewready', openFromHash, { once: true });
}());
