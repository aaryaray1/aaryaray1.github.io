// clicking the black hole tears the page up and spirals every piece into it

(function () {
    'use strict';

    const FALL = 1100;
    // gap between near and far pieces, strings a line of text out
    const LEAD = 420;
    const SPAN = FALL + LEAD;
    const SWIRL = 3.0;
    // keyframes per piece, all parsed on the click
    const STEPS = 12;
    // letters while this lasts, words after
    const BUDGET = 420;
    // ceiling on moving pieces, so one long page cannot swamp the first frame
    const CAP = 420;
    // room round a ribbon so its glow is not clipped with it
    const HALO = 40;
    // every piece rasters at the widest scale it reaches, so this is not free
    const STRETCH = 4;

    const SIDES = ['Top', 'Right', 'Bottom', 'Left'];

    // one level into each container, so a paragraph or a card comes apart on its own
    const SHARDS = [
        '.hero-text > :not(.sky-caption)',
        '.sky-caption > *',
        '#constellationCanvas',
        '.projects-header > *',
        '#projectsConstellation',
        '.project-filters > *',
        '.project-index > *',
        '.project-card',
        '.about-header > *',
        '.about-text > *',
        '.skills-section',
        '.simplified-header > *',
        '.simplified-card-link',
        '.latest > h2',
        '.latest-list a',
        '.simplified-footer-section > h2',
        '.simplified-footer-section .social-link',
        '.footer-links > *',
        '.footer > p',
        '.view-toggle-btn'
    ].join(', ');

    let budget = 0;

    function centreOf(el) {
        const box = el.getBoundingClientRect();
        return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    }

    function seen(el) {
        const box = el.getBoundingClientRect();
        // off screen pieces are not worth the frames
        return box.width >= 0.5 && box.height >= 0.5
            && box.bottom > 0 && box.top < window.innerHeight
            && box.right > 0 && box.left < window.innerWidth;
    }

    function textLength(el) {
        return (el.textContent || '').replace(/\s+/g, ' ').trim().length;
    }

    // roughly what taking this apart costs, bands plus text, the cap gate is not exact
    function costOf(el) {
        const bands = filled(getComputedStyle(el)) ? Math.min(9, Math.round(el.getBoundingClientRect().height / 26)) : 0;
        const n = textLength(el);
        if (!n) return bands || 1;
        if (n <= 120 && budget >= n) return bands + n;
        return bands + (el.textContent || '').trim().split(/\s+/).length;
    }

    // short and still in budget gets letters, a wall of prose gets words
    function grain(el, out) {
        const n = textLength(el);
        if (n <= 120 && budget >= n && out.length + n <= CAP) {
            budget -= n;
            return true;
        }
        budget -= Math.ceil(n / 5);
        return false;
    }

    function splitText(node, perChar, out) {
        const frag = document.createDocumentFragment();

        node.nodeValue.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (!part.trim()) {
                frag.appendChild(document.createTextNode(part));
                return;
            }

            const word = document.createElement('span');
            word.className = 'bh-word';

            if (perChar) {
                Array.from(part).forEach((ch) => {
                    const bit = document.createElement('span');
                    bit.className = 'bh-bit';
                    bit.textContent = ch;
                    word.appendChild(bit);
                    out.push(bit);
                });
            } else {
                word.classList.add('bh-bit');
                word.textContent = part;
                out.push(word);
            }

            frag.appendChild(word);
        });

        node.parentNode.replaceChild(frag, node);
    }

    // worth shredding, something paints across the box not just a rule round it
    function filled(cs) {
        return cs.backgroundImage !== 'none'
            || (cs.backgroundColor !== 'transparent' && cs.backgroundColor !== 'rgba(0, 0, 0, 0)')
            || cs.boxShadow !== 'none';
    }

    function edged(cs) {
        return (cs.backdropFilter && cs.backdropFilter !== 'none')
            || SIDES.some((side) => parseFloat(cs['border' + side + 'Width']) > 0);
    }

    // anything left behind would sit still over a page that is falling
    function stripBox(el) {
        el.style.backgroundColor = 'transparent';
        el.style.backgroundImage = 'none';
        el.style.boxShadow = 'none';
        el.style.borderColor = 'transparent';
        el.style.backdropFilter = 'none';
        el.style.webkitBackdropFilter = 'none';
    }

    // lands a ribbon in the layer its source sat in, so a box never jumps its own text
    function stackOf(el) {
        let node = el;
        while (node && node !== document.body) {
            const z = parseInt(getComputedStyle(node).zIndex, 10);
            if (!isNaN(z)) return Math.max(1, z - 1);
            node = node.parentElement;
        }
        return 45;
    }

    function paintBox(cs, el) {
        el.style.backgroundColor = cs.backgroundColor;
        el.style.backgroundImage = cs.backgroundImage;
        el.style.backgroundSize = cs.backgroundSize;
        el.style.backgroundPosition = cs.backgroundPosition;
        el.style.backgroundRepeat = cs.backgroundRepeat;
        el.style.borderRadius = cs.borderRadius;
        el.style.boxShadow = cs.boxShadow;
        SIDES.forEach((side) => {
            el.style['border' + side + 'Width'] = cs['border' + side + 'Width'];
            el.style['border' + side + 'Style'] = cs['border' + side + 'Style'];
            el.style['border' + side + 'Color'] = cs['border' + side + 'Color'];
        });
    }

    // a card background arrives whole, these bands shred it, no blur per band
    function ribbons(el, cs, out) {
        const box = el.getBoundingClientRect();
        const bands = Math.max(2, Math.min(9, Math.round(box.height / 26)));
        const band = box.height / bands;
        const layer = stackOf(el);

        for (let i = 0; i < bands; i++) {
            const clip = document.createElement('div');
            clip.className = 'bh-ribbon';
            clip.style.left = (box.left - HALO).toFixed(1) + 'px';
            clip.style.top = (box.top - HALO).toFixed(1) + 'px';
            clip.style.width = (box.width + HALO * 2).toFixed(1) + 'px';
            clip.style.height = (box.height + HALO * 2).toFixed(1) + 'px';
            clip.style.zIndex = layer;
            clip.style.clipPath = 'inset(' + (HALO + i * band).toFixed(1) + 'px 0 ' +
                (HALO + (bands - 1 - i) * band).toFixed(1) + 'px 0)';

            const face = document.createElement('div');
            face.className = 'bh-ribbon-face';
            face.style.left = HALO + 'px';
            face.style.top = HALO + 'px';
            face.style.width = box.width.toFixed(1) + 'px';
            face.style.height = box.height.toFixed(1) + 'px';
            paintBox(cs, face);

            clip.appendChild(face);
            document.body.appendChild(clip);

            out.push({
                el: clip,
                x: box.left + box.width / 2,
                y: box.top + (i + 0.5) * band,
                span: Math.max(box.width, band),
                origin: (HALO + box.width / 2).toFixed(1) + 'px ' + (HALO + (i + 0.5) * band).toFixed(1) + 'px'
            });
        }

        stripBox(el);
    }

    // the lines joining the stars cannot survive the stars scattering, so they go first
    function shatterSvg(svg, out) {
        const groups = svg.querySelectorAll('.star-group');
        if (!groups.length || out.length + groups.length > CAP) return false;

        // js/constellations.js redraws on resize and would throw away these stars
        delete svg.__constellation;

        svg.querySelectorAll('.constellation-lines').forEach((lines) => {
            lines.animate([{ opacity: 0 }], { duration: 420, easing: 'ease-in', fill: 'forwards' });
        });

        groups.forEach((group) => {
            if (seen(group)) out.push(group);
        });

        return true;
    }

    function shatter(el, out) {
        // full up, so the caller drops this in whole instead of leaving half of it standing
        if (out.length >= CAP) return false;

        const kids = Array.prototype.slice.call(el.childNodes);
        const cs = getComputedStyle(el);
        let torn = false;
        let perChar = false;
        let asked = false;

        if (filled(cs)) {
            ribbons(el, cs, out);
            torn = true;
        } else if (edged(cs)) {
            // a hairline rule is not worth a band, but cannot hang in the air either
            stripBox(el);
        }

        kids.forEach((node) => {
            if (node.nodeType === 3) {
                if (!node.nodeValue.trim()) return;
                if (!asked) {
                    perChar = grain(el, out);
                    asked = true;
                }
                splitText(node, perChar, out);
                torn = true;
                return;
            }

            if (node.nodeType !== 1) return;

            const tag = node.tagName.toLowerCase();
            if (tag === 'script' || tag === 'style' || tag === 'br') return;
            if (!seen(node)) return;

            if (tag === 'svg') {
                if (shatterSvg(node, out)) {
                    torn = true;
                    return;
                }
            } else if (textLength(node) && shatter(node, out)) {
                torn = true;
                return;
            }

            out.push(node);
            torn = true;
        });

        return torn;
    }

    function collect(hole) {
        const pieces = [];
        budget = BUDGET;

        document.querySelectorAll(SHARDS).forEach((root) => {
            if (!seen(root)) return;
            if (root.tagName.toLowerCase() === 'svg') {
                if (!shatterSvg(root, pieces)) pieces.push(root);
                return;
            }
            // no room left to take this one apart, so it drops in one piece
            if (pieces.length + costOf(root) > CAP) {
                pieces.push(root);
                return;
            }
            if (!shatter(root, pieces)) pieces.push(root);
        });

        const shards = [];

        pieces.forEach((piece) => {
            // a ribbon is a descriptor, a node is not, and an svg node has its own x and y
            const made = !piece.nodeType;
            const el = made ? piece.el : piece;
            let x = made ? piece.x : undefined;
            let y = made ? piece.y : undefined;
            let origin = (made && piece.origin) || '50% 50%';
            let frame = 'border-box';
            let span = made ? piece.span : undefined;
            let scale = 1;
            let pre = '';
            let post = '';

            if (x === undefined) {
                const box = el.getBoundingClientRect();
                if (box.width < 0.5 || box.height < 0.5) return;
                x = box.left + box.width / 2;
                y = box.top + box.height / 2;
                span = Math.max(box.width, box.height);
            }

            // one unmeasurable piece would poison the tear line for every other
            if (!isFinite(x) || !isFinite(y)) return;

            // inside an svg a transform is in user units and the origin has to be spelled out
            if (el.ownerSVGElement) {
                const ctm = el.getScreenCTM();
                scale = ctm ? Math.hypot(ctm.a, ctm.b) || 1 : 1;
                const bb = el.getBBox();
                const cx = bb.x + bb.width / 2;
                const cy = bb.y + bb.height / 2;
                origin = '0px 0px';
                frame = 'view-box';
                pre = 'translate(' + cx.toFixed(2) + 'px, ' + cy.toFixed(2) + 'px) ';
                post = ' translate(' + (-cx).toFixed(2) + 'px, ' + (-cy).toFixed(2) + 'px)';
            }

            const dx = x - hole.x;
            const dy = y - hole.y;

            shards.push({
                el: el,
                x: x,
                y: y,
                a: Math.atan2(dy, dx),
                r: Math.hypot(dx, dy) || 0.001,
                scale: scale,
                origin: origin,
                frame: frame,
                // a letter draws out into a thread, a slab of card is long already
                grow: Math.max(1.5, Math.min(STRETCH, 260 / Math.max(span, 1))),
                pre: pre,
                post: post,
                bite: 2
            });
        });

        return shards;
    }

    // where the weight of the page sits, so both arms of light land on screen
    function centroidBearing(shards, hole) {
        if (!shards.length) return Math.PI / 4;
        let x = 0;
        let y = 0;
        shards.forEach((s) => { x += s.x; y += s.y; });
        return Math.atan2(y / shards.length - hole.y, x / shards.length - hole.x);
    }

    // full lean at the edges of the scene, none at the tear line
    function leanAt(y, tear, reach) {
        return Math.sin(Math.max(-1, Math.min(1, (y - tear) / reach)) * Math.PI / 2);
    }

    // radius decays, the piece draws out towards the hole, far end trailing the near one
    function infall(shard, hole, swirl, spin) {
        const frames = [];
        const s = shard.scale;
        // fully drawn out by the time it fades, not once it can no longer be seen
        const full = Math.pow(0.86, shard.bite);

        for (let i = 0; i <= STEPS; i++) {
            const t = i / STEPS;
            const pull = Math.pow(t, shard.bite);

            const along = 1 + shard.grow * Math.pow(Math.min(1, pull / full), 1.5);
            const across = Math.max(0.04, 1 - 0.96 * Math.pow(pull, 0.7));

            // hangs behind its leading point instead of straddling it
            const radius = shard.r * (1 - pull) + (along - 1) * 3;
            const angle = shard.a + swirl * pull;
            const deg = angle * 180 / Math.PI;

            const dx = (hole.x + radius * Math.cos(angle) - shard.x) / s;
            const dy = (hole.y + radius * Math.sin(angle) - shard.y) / s;

            frames.push({
                offset: t,
                opacity: t < 0.72 ? 1 : Math.max(0, 1 - (t - 0.72) / 0.28),
                transform:
                    'translate(' + dx.toFixed(1) + 'px, ' + dy.toFixed(1) + 'px) ' + shard.pre +
                    'rotate(' + deg.toFixed(2) + 'deg) ' +
                    'scale(' + along.toFixed(3) + ', ' + across.toFixed(3) + ') ' +
                    'rotate(' + (-deg).toFixed(2) + 'deg) ' +
                    'rotate(' + (spin * pull).toFixed(2) + 'deg)' + shard.post
            });
        }

        return frames;
    }

    // drawn inside the canvas by js/starfield.js, a transform would swing its edge into view
    function windSky(hole, tear) {
        const sky = document.querySelector('.stars-background');
        if (!sky) return;

        if (typeof window.collapseSky === 'function') {
            window.collapseSky(hole.x, hole.y, SPAN + 160, tear);
            return;
        }

        sky.animate([{ opacity: 1 }, { opacity: 0 }], {
            duration: SPAN + 160,
            easing: 'cubic-bezier(0.5, 0, 0.75, 0.4)',
            fill: 'forwards'
        });
    }

    function veil(className, hole) {
        const el = document.createElement('div');
        el.className = className;
        el.style.setProperty('--bh-x', hole.x.toFixed(1) + 'px');
        el.style.setProperty('--bh-y', hole.y.toFixed(1) + 'px');
        document.body.appendChild(el);
        return el;
    }

    function collapse(hole, plane) {
        // conic gradients start at twelve, atan2 starts at three
        const axis = (plane * 180 / Math.PI + 90).toFixed(1) + 'deg';
        const origin = hole.x.toFixed(1) + 'px ' + hole.y.toFixed(1) + 'px';

        // one wedge of light per arm, each wound the way its half of the page goes
        [['bh-vortex', 118, 0.5], ['bh-vortex bh-vortex--over', -118, 0.34]].forEach((arm) => {
            const light = veil(arm[0], hole);
            light.style.setProperty('--bh-axis', axis);
            light.style.transformOrigin = origin;
            light.animate([
                { opacity: 0, transform: 'rotate(0deg) scale(1)' },
                { opacity: arm[2], offset: 0.45 },
                { opacity: 0, transform: 'rotate(' + arm[1] + 'deg) scale(0.5)' }
            ], {
                duration: SPAN + 160,
                easing: 'cubic-bezier(0.5, 0, 0.75, 0.4)',
                fill: 'forwards'
            });
        });

        veil('bh-collapse', hole).animate([
            { opacity: 0 },
            { opacity: 0.2, offset: 0.55 },
            { opacity: 0.6, offset: 0.84 },
            { opacity: 1 }
        ], {
            duration: SPAN + 190,
            easing: 'linear',
            fill: 'forwards'
        });
    }

    function swallowPage(button, href) {
        const hole = centreOf(button);
        document.body.classList.add('page-sucked');

        const shards = collect(hole);
        const farthest = shards.reduce((max, s) => Math.max(max, s.r), 1);

        // the line the scene tears along, above it rides over the hole, below sinks under
        const rows = shards.map((s) => s.y);
        const tear = rows.length
            ? (Math.min.apply(null, rows) + Math.max.apply(null, rows)) / 2
            : window.innerHeight / 2;
        const reach = shards.reduce((max, s) => Math.max(max, Math.abs(s.y - tear)), 1);

        windSky(hole, tear);
        collapse(hole, centroidBearing(shards, hole));

        let first = null;

        shards.forEach((shard, i) => {
            const deep = shard.r / farthest;
            // what is already close leaves first, so a line of text is drawn out end first
            const delay = LEAD * Math.pow(deep, 1.4);
            // near end falls away at once, far end is held then snatched after it
            shard.bite = 1.3 + 1.2 * deep;

            const lean = leanAt(shard.y, tear, reach);
            // no two neighbours take the same thread, so the stream has texture
            const wobble = 0.88 + 0.24 * (Math.sin(i * 12.9898) * 0.5 + 0.5);
            // inner pieces wind hardest, so a block shears instead of sliding in whole
            const swirl = SWIRL * lean * wobble * (0.45 + 0.55 * (1 - deep));
            const spin = (lean < 0 ? -1 : 1) * (8 + (i * 37) % 14);

            // a moving backdrop blur re-reads the whole page behind it every frame
            shard.el.style.backdropFilter = 'none';
            shard.el.style.webkitBackdropFilter = 'none';
            shard.el.style.transformBox = shard.frame;
            shard.el.style.transformOrigin = shard.origin;
            const fall = shard.el.animate(infall(shard, hole, swirl, spin), {
                duration: FALL,
                delay: delay,
                easing: 'linear',
                fill: 'forwards'
            });
            first = first || fall;
        });

        let left = false;
        const leave = () => {
            if (left) return;
            left = true;
            window.location.href = href;
        };

        // the fuse only covers a first frame that never comes, so drop it once one does
        let fuse = setTimeout(leave, SPAN + (first ? 1600 : 200));
        if (first) {
            first.ready.then(() => requestAnimationFrame(() => {
                clearTimeout(fuse);
                fuse = setTimeout(leave, SPAN + 160);
            })).catch(() => {});
        }
    }

    // back out of a transition and bfcache hands the torn page straight back
    window.addEventListener('pageshow', (e) => {
        if (e.persisted && document.body.classList.contains('page-sucked')) window.location.reload();
    });

    document.addEventListener('DOMContentLoaded', () => {
        const button = document.querySelector('.black-hole-home');
        if (!button) return;

        button.addEventListener('click', (e) => {
            const href = button.getAttribute('href');
            if (!href) return;
            // leave open in new tab alone
            if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;

            // reduced motion just gets the link
            if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
            if (typeof Element.prototype.animate !== 'function') return;
            if (document.body.classList.contains('page-sucked')) return;

            e.preventDefault();
            swallowPage(button, href);
        });
    });
})();
