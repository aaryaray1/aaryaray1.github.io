// home page sky, one nav link per star
const NAV_LINKS = [
    { link: 'about.html', label: 'About Me' },
    { link: 'projects.html', label: 'Projects' },
    { link: 'assets/cv.pdf', label: 'CV' },
    { link: 'mailto:aaryaray2502@gmail.com', label: 'Contact' },
    { link: 'https://www.linkedin.com/in/aarya-ray/', label: 'LinkedIn' },
    { link: 'https://www.kaggle.com/aaryaraychaudhuri', label: 'Kaggle' },
    { link: 'https://github.com/aaryaray1', label: 'GitHub' }
];

if (document.getElementById('constellationCanvas')) {
    window.renderSky = () => mountSky(document.getElementById('constellationCanvas'), () => NAV_LINKS);
}
