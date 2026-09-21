// constellation and page bits on load
document.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('constellationCanvas');
    
    if (canvas) {
        const viewMode = localStorage.getItem('portfolioViewMode');
        
        // constellation view only, or nothing picked yet
        if (!viewMode || viewMode === 'constellation') {
            const constellation = getRandomConstellation();
            renderConstellation(constellation, canvas);

            // name the real constellation on screen
            const skyLabel = document.getElementById('skyLabel');
            if (skyLabel) {
                skyLabel.textContent = describeConstellation(constellation);
                requestAnimationFrame(() => skyLabel.classList.add('visible'));
            }
        }
    }

    // smooth scroll for in-page anchors
    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', function (e) {
            const targetSelector = this.getAttribute('href');
            if (!targetSelector || targetSelector === '#') return;

            const target = document.querySelector(targetSelector);
            if (target) {
                e.preventDefault();
                target.scrollIntoView({ behavior: 'smooth' });
            }
        });
    });
});
