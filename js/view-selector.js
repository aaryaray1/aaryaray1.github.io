// switches between constellation and simplified view, css does the hiding off html[data-view]

const VIEW_STORAGE_KEY = 'portfolioViewMode';
const VIEW_MODES = {
    CONSTELLATION: 'constellation',
    SIMPLIFIED: 'simplified'
};

// inline svg not emoji, so the icons inherit text colour and scale
const VIEW_ICONS = {
    [VIEW_MODES.CONSTELLATION]: `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.1"
             stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
            <path d="M4.5 15.5 10 7.5l4.5 5.5L20 5" opacity="0.55"/>
            <circle cx="4.5" cy="15.5" r="1.5" fill="currentColor" stroke="none"/>
            <circle cx="10" cy="7.5" r="2" fill="currentColor" stroke="none"/>
            <circle cx="14.5" cy="13" r="1.5" fill="currentColor" stroke="none"/>
            <circle cx="20" cy="5" r="1.2" fill="currentColor" stroke="none"/>
            <circle cx="7" cy="20" r="0.9" fill="currentColor" stroke="none" opacity="0.6"/>
            <circle cx="18" cy="18.5" r="1.1" fill="currentColor" stroke="none" opacity="0.6"/>
        </svg>`,
    [VIEW_MODES.SIMPLIFIED]: `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3"
             stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
            <rect x="3.5" y="4" width="17" height="6.5" rx="1.8"/>
            <rect x="3.5" y="13.5" width="17" height="6.5" rx="1.8"/>
            <path d="M6.5 7.25h6M6.5 16.75h6" opacity="0.55"/>
        </svg>`
};

const otherMode = (mode) => mode === VIEW_MODES.SIMPLIFIED
    ? VIEW_MODES.CONSTELLATION
    : VIEW_MODES.SIMPLIFIED;

// storage throws when cookies are blocked, the view still has to work
function readViewMode() {
    try {
        const saved = localStorage.getItem(VIEW_STORAGE_KEY);
        return Object.values(VIEW_MODES).includes(saved) ? saved : null;
    } catch (e) {
        return null;
    }
}

function writeViewMode(mode) {
    try {
        localStorage.setItem(VIEW_STORAGE_KEY, mode);
    } catch (e) {
        // lasts for this page only
    }
}

// the inline script in the head has already set one
const shownMode = () => document.documentElement.dataset.view;

function applyViewMode(mode) {
    document.documentElement.dataset.view = mode;
    if (mode === VIEW_MODES.CONSTELLATION) {
        try {
            window.renderSky();
        } catch (e) {
            // no sky, the cards still have everything
            console.error(e);
            mode = VIEW_MODES.SIMPLIFIED;
            document.documentElement.dataset.view = mode;
        }
    }

    const subtitle = document.getElementById('projectsSubtitle');
    if (subtitle) {
        subtitle.textContent = mode === VIEW_MODES.SIMPLIFIED
            ? 'Everything I have been building'
            : 'Pick a star to explore each project';
    }

    syncToggle();
}

// the icon shows the view you would switch to, not the one you are in
function syncToggle() {
    let button = document.getElementById('viewToggleBtn');
    if (!button) {
        button = document.createElement('button');
        button.id = 'viewToggleBtn';
        button.className = 'view-toggle-btn';
        button.type = 'button';
        button.addEventListener('click', toggleViewMode);
        document.body.appendChild(button);
    }

    const target = otherMode(shownMode());
    button.title = `Switch to ${target} view`;
    button.setAttribute('aria-label', button.title);
    button.innerHTML = VIEW_ICONS[target];
}

function toggleViewMode() {
    const next = otherMode(shownMode());
    writeViewMode(next);

    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (document.startViewTransition && !still) {
        document.startViewTransition(() => applyViewMode(next));
    } else {
        applyViewMode(next);
    }
}

function showViewChooser() {
    const option = (mode, title, text) => `
        <label class="view-option">
            <input type="radio" name="viewMode" value="${mode}" ${mode === shownMode() ? 'checked' : ''}>
            <span class="view-option-icon">${VIEW_ICONS[mode]}</span>
            <span class="view-option-title">${title}</span>
            <span class="view-option-desc">${text}</span>
        </label>`;

    const dialog = document.createElement('dialog');
    dialog.className = 'view-selector-modal';
    dialog.setAttribute('aria-labelledby', 'viewSelectorTitle');
    dialog.innerHTML = `
        <form class="view-selector-content" method="dialog">
            <h2 id="viewSelectorTitle">Welcome</h2>
            <p>Choose how you would like to explore the portfolio. You can switch at any time.</p>
            <div class="view-options">
                ${option(VIEW_MODES.CONSTELLATION, 'Constellation', 'Navigate by the stars of a real night-sky constellation.')}
                ${option(VIEW_MODES.SIMPLIFIED, 'Simplified', 'A plain card layout, best on phones and small screens.')}
            </div>
            <div class="view-selector-buttons">
                <button type="submit" autofocus>Continue</button>
            </div>
        </form>`;

    // escape lands here too, so the choice is kept either way
    dialog.addEventListener('close', () => {
        const mode = dialog.querySelector('input:checked').value;
        writeViewMode(mode);
        dialog.remove();
        applyViewMode(mode);
        document.dispatchEvent(new Event('viewready'));
    });

    document.body.appendChild(dialog);
    dialog.showModal();
}

document.addEventListener('DOMContentLoaded', () => {
    applyViewMode(shownMode() || readViewMode() || VIEW_MODES.CONSTELLATION);
    if (readViewMode()) {
        document.dispatchEvent(new Event('viewready'));
    } else {
        showViewChooser();
    }
});

// back can restore a page from before the view was switched elsewhere
window.addEventListener('pageshow', (e) => {
    const saved = readViewMode();
    if (e.persisted && saved && saved !== shownMode()) applyViewMode(saved);
});
