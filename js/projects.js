// project data for the constellation and the tiles
const projects = [
    {
        id: 'captain-alex',
        name: 'Captain Alex',
        year: '2026'
    },
    {
        id: 'portfolio-website',
        name: 'Portfolio Website',
        year: '2026'
    },
    {
        id: 'homelab',
        name: 'Homelab',
        year: 'Ongoing'
    },
    {
        id: 'machine-learning',
        name: 'Machine Learning',
        year: 'Ongoing'
    },
    {
        id: 'good-times',
        name: 'Good Times Music Blog',
        year: '2025'
    },
    {
        id: 'speeds7ers',
        name: 'Speeds7ers',
        year: '2024'
    },
    {
        id: 'scout-agent-search',
        name: 'Scout Agent Search',
        year: 'Ongoing'
    },
    {
        id: 'grow-kasterlee',
        name: 'Grow Kasterlee',
        year: ''
    },
    {
        id: 'the-andersons',
        name: 'The Andersons',
        year: ''
    }
];

document.addEventListener('DOMContentLoaded', () => {
    const viewMode = localStorage.getItem('portfolioViewMode');

    // constellation view only, or nothing picked yet
    if (!viewMode || viewMode === 'constellation') {
        initProjectConstellation();
    }
});

// real star geometry from the home engine, one project per star
function initProjectConstellation() {
    const svg = document.getElementById('projectsConstellation');
    if (!svg) return;

    const items = projects.map((project) => ({
        label: project.name,
        project
    }));

    const constellation = pickConstellationForItems(items);

    renderConstellation(constellation, svg, {
        onStarClick: (star) => showProjectCard(star.project)
    });

    const skyLabel = document.getElementById('skyLabel');
    if (skyLabel) {
        skyLabel.textContent = describeConstellation(constellation);
        // fade in on the next frame
        requestAnimationFrame(() => skyLabel.classList.add('visible'));
    }
}

function showProjectCard(project) {
    const projectCard = document.getElementById(project.id);
    if (!projectCard) return;

    const existing = document.getElementById('projectModal');
    if (existing) existing.remove();

    // pull the copy back out of the card markup
    const header = projectCard.querySelector('.project-header h3');
    const year = projectCard.querySelector('.project-year');
    const description = projectCard.querySelector('.project-description');
    const techTags = projectCard.querySelectorAll('.tech-tag');
    const githubLink = projectCard.querySelector('.project-github');

    const modal = document.createElement('div');
    modal.id = 'projectModal';
    modal.className = 'project-modal';

    let ghButton = '';
    if (githubLink && githubLink.href !== '#') {
        ghButton = `<a href="${githubLink.href}" class="project-modal-github" target="_blank"><i class="fab fa-github"></i></a>`;
    }

    let techHTML = '';
    if (techTags.length > 0) {
        techHTML = '<div class="modal-tech">';
        techTags.forEach(tag => {
            techHTML += `<span class="tech-tag">${tag.textContent}</span>`;
        });
        techHTML += '</div>';
    }

    modal.innerHTML = `
        <div class="project-modal-content">
            <button class="modal-close">&times;</button>
            <h3>${header.textContent}</h3>
            <span class="modal-year">${year.textContent}</span>
            <p class="modal-description">${description.textContent}</p>
            ${techHTML}
            ${ghButton}
        </div>
    `;

    document.body.appendChild(modal);

    modal.querySelector('.modal-close').addEventListener('click', () => modal.remove());
    modal.addEventListener('click', (e) => {
        if (e.target === modal) modal.remove();
    });

    setTimeout(() => modal.classList.add('active'), 10);
}
