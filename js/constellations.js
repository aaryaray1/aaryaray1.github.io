// puts real constellations on the page, star data lives in js/constellation-data.js

const SVG_NS = 'http://www.w3.org/2000/svg';
const DEG = Math.PI / 180;

// geel, where the sky over the page is measured from
const OBSERVER = { lat: 51.16, lon: 4.99, place: 'Belgium' };
// degrees, lower than this a figure is lost in the trees
const UP_LIMIT = 10;

// mean direction of the stars, averaged as vectors so 0h and the pole behave
function skyCentre(stars) {
    let x = 0;
    let y = 0;
    let z = 0;
    stars.forEach(([ra, dec]) => {
        x += Math.cos(dec * DEG) * Math.cos(ra * 15 * DEG);
        y += Math.cos(dec * DEG) * Math.sin(ra * 15 * DEG);
        z += Math.sin(dec * DEG);
    });
    return { ra: Math.atan2(y, x), dec: Math.atan2(z, Math.hypot(x, y)) };
}

// stereographic round the centre, north up and east left like looking at the sky
function projectStars(stars) {
    const c = skyCentre(stars);
    return stars.map(([ra, dec]) => {
        const d = dec * DEG;
        const h = ra * 15 * DEG - c.ra;
        const k = 200 / (1 + Math.sin(c.dec) * Math.sin(d) + Math.cos(c.dec) * Math.cos(d) * Math.cos(h));
        return {
            x: -k * Math.cos(d) * Math.sin(h),
            y: -k * (Math.cos(c.dec) * Math.sin(d) - Math.sin(c.dec) * Math.cos(d) * Math.cos(h))
        };
    });
}

// degrees above the observer's horizon, from sidereal time
function altitudeOf(name, date) {
    const c = skyCentre(CONSTELLATION_DATA[name].stars);
    const days = date.getTime() / 86400000 + 2440587.5 - 2451545;
    const sidereal = (280.46062 + 360.98564737 * days + OBSERVER.lon) * DEG;
    const lat = OBSERVER.lat * DEG;
    // precession since j2000, in arcseconds a year
    const drift = days / 365.25 / 3600 * DEG;
    const ra = c.ra + (46.124 + 20.043 * Math.sin(c.ra) * Math.tan(c.dec)) * drift;
    const dec = c.dec + 20.043 * Math.cos(c.ra) * drift;
    return Math.asin(
        Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(sidereal - ra)
    ) / DEG;
}

function shuffled(list) {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

// one constellation with the items hung on its best spread stars
function buildFigure(name, items) {
    const data = CONSTELLATION_DATA[name];
    const points = projectStars(data.stars);
    const itemForStar = new Map();
    pickSpreadIndices(points, items.length).forEach((star, n) => itemForStar.set(star, items[n]));

    return {
        name,
        description: data.description,
        connections: data.lines,
        stars: points.map((point, i) => ({
            ...(itemForStar.get(i) || { label: '' }),
            ...point,
            mag: data.stars[i][2],
            name: data.stars[i][3],
            decorative: !itemForStar.has(i)
        }))
    };
}

// 0 when every star can be tapped and every caption fits
function crowding(figure, m) {
    const stars = fitStars(figure, m);
    const carriers = stars.filter((star) => !star.decorative);
    const gap = Math.min(...carriers.map((star) => nearestGap(star, carriers))) / m.unit;
    return layoutLabels(stars, m, m.vbWidth, m.vbHeight).conflicts * 100
        + Math.max(0, m.hitRadius / m.unit * 2 - gap);
}

// what is up right now goes first, then whatever reads cleanly at this size
function pickConstellation(items, svg, recent) {
    const m = metricsFor(svg);
    const now = new Date();
    const names = shuffled(Object.keys(CONSTELLATION_DATA))
        .filter((name) => !recent.includes(name) && CONSTELLATION_DATA[name].stars.length >= items.length);
    const isUp = (name) => altitudeOf(name, now) >= UP_LIMIT;
    // a reshuffle roams the whole sky
    const groups = recent.length ? [names] : [names.filter(isUp), names.filter((name) => !isUp(name))];

    let best = null;
    let bestCost = Infinity;
    for (const group of groups) {
        for (const name of group) {
            const figure = buildFigure(name, items);
            const cost = crowding(figure, m);
            if (cost < bestCost) {
                best = figure;
                bestCost = cost;
            }
            if (cost === 0) return best;
        }
        // tight but every caption fits, better than one below the horizon
        if (bestCost < 100) break;
    }
    return best;
}

function describeConstellation(figure) {
    const altitude = altitudeOf(figure.name, new Date());
    const where = altitude >= UP_LIMIT
        ? `its centre is ${Math.round(altitude)}° up over ${OBSERVER.place} right now`
        : altitude > 0
            ? `its centre is low over ${OBSERVER.place} right now`
            : `its centre is below the horizon in ${OBSERVER.place} right now`;
    return { title: `${figure.name}: ${figure.description}`, where };
}

// farthest point sampling for well spread stars, in reading order
function pickSpreadIndices(stars, count) {
    const total = stars.length;
    if (count >= total) return stars.map((star, index) => index);
    if (count <= 0) return [];

    const cx = stars.reduce((sum, star) => sum + star.x, 0) / total;
    const cy = stars.reduce((sum, star) => sum + star.y, 0) / total;

    let seed = 0;
    let seedDist = -1;
    stars.forEach((star, index) => {
        const d = Math.hypot(star.x - cx, star.y - cy);
        if (d > seedDist) {
            seedDist = d;
            seed = index;
        }
    });

    const chosen = [seed];
    const best = stars.map((star) => Math.hypot(star.x - stars[seed].x, star.y - stars[seed].y));
    best[seed] = -1;

    while (chosen.length < count) {
        let pick = -1;
        let pickDist = -1;
        for (let i = 0; i < total; i++) {
            if (best[i] > pickDist) {
                pickDist = best[i];
                pick = i;
            }
        }
        if (pick < 0) break;

        chosen.push(pick);
        best[pick] = -1;
        for (let i = 0; i < total; i++) {
            if (best[i] < 0) continue;
            const d = Math.hypot(stars[i].x - stars[pick].x, stars[i].y - stars[pick].y);
            if (d < best[i]) best[i] = d;
        }
    }

    // reading order, so item 1 is not at the bottom of the figure
    return chosen.sort((a, b) => (stars[a].y - stars[b].y) || (stars[a].x - stars[b].x));
}

// target sizes in css px, converted to viewBox units by metricsFor
const STAR_RADIUS_PX = 11;     // the ring round a clickable star
const STAR_HIT_RADIUS_PX = 22; // the (invisible) pointer target
const LABEL_SIZE_PX = 15;
const LABEL_GAP_ABOVE_PX = 21;
const LABEL_GAP_BELOW_PX = 30;
const LABEL_GAP_SIDE_PX = 5;   // clearance when a caption sits beside a star
const STAR_HALO_PX = 6;         // the glow around a star, which text must clear

// half the average glyph advance in em, measured on ibm plex sans
const GLYPH_HALF_EM = 0.33;
const EDGE_PADDING_PX = 10;    // breathing room at the canvas edge

const NARROW_PX = 600;

// derives the viewBox and every metric from the real on-screen size
function metricsFor(svg) {
    const box = svg.getBoundingClientRect();
    const boxW = box.width || 800;
    const boxH = box.height || 600;

    const vbHeight = 600;
    // viewBox units per screen pixel
    const unit = vbHeight / boxH;
    // data-scale enlarges stars, targets and captions, less so on a phone
    const extra = (Number(svg.dataset.scale) || 1) - 1;
    const mark = unit * (1 + (boxW < NARROW_PX ? extra / 3 : extra));
    // must match the container aspect ratio, or preserveAspectRatio letterboxes it
    const vbWidth = Math.round(vbHeight * (boxW / boxH));

    const labelSize = LABEL_SIZE_PX * mark;

    return {
        unit,
        mark,
        vbWidth,
        vbHeight,
        starRadius: STAR_RADIUS_PX * mark,
        hitRadius: STAR_HIT_RADIUS_PX * mark,
        labelSize,
        labelCharHalf: labelSize * GLYPH_HALF_EM,
        labelGapAbove: LABEL_GAP_ABOVE_PX * mark,
        labelGapBelow: LABEL_GAP_BELOW_PX * mark,
        labelGapSide: LABEL_GAP_SIDE_PX * mark,
        starHalo: STAR_HALO_PX * mark,
        edgePadding: EDGE_PADDING_PX * unit
    };
}

// shortens a caption at a word boundary, the full label still drives the click
function truncateLabel(text, maxChars = 18) {
    if (!text || text.length <= maxChars) return text;
    const cut = text.slice(0, maxChars);
    const lastSpace = cut.lastIndexOf(' ');
    const trimmed = lastSpace > maxChars * 0.5 ? cut.slice(0, lastSpace) : cut;
    return `${trimmed.trimEnd()}…`;
}

// caption positions tried round a star, best reading sides first
const LABEL_SIDES = [
    { dx: 0, dy: 1, anchor: 'middle' },
    { dx: 0, dy: -1, anchor: 'middle' },
    { dx: 1, dy: 0, anchor: 'start' },
    { dx: -1, dy: 0, anchor: 'end' },
    { dx: 1, dy: 1, anchor: 'start' },
    { dx: -1, dy: 1, anchor: 'end' },
    { dx: 1, dy: -1, anchor: 'start' },
    { dx: -1, dy: -1, anchor: 'end' },
    { dx: 0.55, dy: 1, anchor: 'start' },
    { dx: -0.55, dy: 1, anchor: 'end' },
    { dx: 0.55, dy: -1, anchor: 'start' },
    { dx: -0.55, dy: -1, anchor: 'end' }
];

// distances a caption is tried at, as multiples of the base gap
const LABEL_RINGS = [1, 1.5, 2.1];

// collision costs, at or above COST_CONFLICT the caption did not fit
const COST_OFF_CANVAS = 1000;
const COST_OVER_LABEL = 150;
const COST_OVER_STAR = 150;
const COST_OVER_DIM_STAR = 12;
// nearer someone else's star than its own
const COST_MISLEADING = 120;
const COST_CONFLICT = 100;

function distanceToBox(star, box) {
    return Math.hypot(
        Math.max(box.left - star.tx, 0, star.tx - box.right),
        Math.max(box.top - star.ty, 0, star.ty - box.bottom)
    );
}

function boxesOverlap(a, b, pad) {
    return !(a.right + pad < b.left || b.right + pad < a.left ||
             a.bottom + pad < b.top || b.bottom + pad < a.top);
}

// stars are fixed, so captions take the emptiest side that clears everything
function placeLabels(m, stars, svgWidth, svgHeight, labelChars) {
    const placements = new Array(stars.length).fill(null);
    const placed = [];
    let conflicts = 0;
    const pad = m.labelSize * 0.18;
    const edge = m.labelSize * 0.4;

    // stars and their glow are obstacles too, including the caption own star
    const starBoxes = stars.map((star) => {
        const dim = star.decorative || !star.label;
        const r = (dim ? star.r : m.starRadius) + (dim ? 0 : m.starHalo) + pad;
        return {
            left: star.tx - r, right: star.tx + r, top: star.ty - r, bottom: star.ty + r,
            // clipping a bright star is the worst, clipping a dim point barely shows
            cost: dim ? COST_OVER_DIM_STAR : COST_OVER_STAR
        };
    });

    // longest captions first, while there is still room
    const order = stars
        .map((star, index) => index)
        .filter((index) => stars[index].label && !stars[index].decorative)
        .sort((a, b) => stars[b].label.length - stars[a].label.length);

    order.forEach((index) => {
        const star = stars[index];
        const text = truncateLabel(star.label, labelChars);
        const halfW = text.length * m.labelCharHalf;
        const height = m.labelSize * 1.15;

        // sum the inverse square pull of nearby stars and head the other way
        let crowdX = 0;
        let crowdY = 0;
        stars.forEach((other, j) => {
            if (j === index) return;
            const dx = other.tx - star.tx;
            const dy = other.ty - star.ty;
            const d = Math.hypot(dx, dy);
            if (d < 1 || d > m.labelSize * 9) return;
            crowdX += dx / (d * d);
            crowdY += dy / (d * d);
        });
        const crowd = Math.hypot(crowdX, crowdY) || 1;
        const awayX = -crowdX / crowd;
        const awayY = -crowdY / crowd;

        const candidates = LABEL_SIDES.map((side, rank) => {
            const len = Math.hypot(side.dx, side.dy) || 1;
            const align = (side.dx / len) * awayX + (side.dy / len) * awayY;
            // alignment with the empty direction decides, biased to better sides
            return { side, score: align - rank * 0.02 };
        }).sort((a, b) => b.score - a.score);

        let best = null;
        let bestPenalty = Infinity;

        // each side tried at increasing distances, what lets a crowded figure resolve
        for (let r = 0; r < LABEL_RINGS.length && bestPenalty > 0; r++) {
            const ring = LABEL_RINGS[r];

            for (let c = 0; c < candidates.length; c++) {
                const side = candidates[c].side;
                // a corner already has the vertical gap, so it tucks in closer
                const tuck = side.dy === 0 ? 1 : 0.6;
                const gapX = (m.starRadius + m.starHalo + m.labelGapSide) * ring * tuck;
                const gapY = (side.dy > 0 ? m.labelGapBelow : m.labelGapAbove) * ring;

                const x = star.tx + side.dx * gapX;
                const y = star.ty + (side.dy === 0 ? m.labelSize * 0.34 : side.dy * gapY);

                const left = side.anchor === 'middle' ? x - halfW
                    : side.anchor === 'start' ? x : x - halfW * 2;
                const top = y - m.labelSize * 0.8;
                const box = { left, right: left + halfW * 2, top, bottom: top + height };

                let penalty = 0;
                // off canvas is disqualifying, a clipped caption is unreadable
                if (box.left < edge || box.right > svgWidth - edge ||
                    box.top < edge || box.bottom > svgHeight - edge) {
                    penalty += COST_OFF_CANVAS;
                }
                // text over a caption and over a star are equally unreadable
                placed.forEach((other) => { if (boxesOverlap(box, other, pad)) penalty += COST_OVER_LABEL; });
                starBoxes.forEach((sb) => { if (boxesOverlap(box, sb, 0)) penalty += sb.cost; });

                const own = distanceToBox(star, box);
                if (stars.some((other, j) => j !== index && !other.decorative && distanceToBox(other, box) < own * 1.15)) {
                    penalty += COST_MISLEADING;
                }

                // nudge towards the nearer rings when nothing is clean
                const adjusted = penalty === 0 ? 0 : penalty + r * 4;

                if (adjusted < bestPenalty) {
                    bestPenalty = adjusted;
                    best = { box: box, x: x, y: y, anchor: side.anchor };
                }
                if (penalty === 0) break;
            }
        }

        // last resort, nothing was clean so at least keep it on canvas
        if (bestPenalty >= COST_OFF_CANVAS) {
            const shiftX = Math.min(0, svgWidth - edge - best.box.right) +
                           Math.max(0, edge - best.box.left);
            const shiftY = Math.min(0, svgHeight - edge - best.box.bottom) +
                           Math.max(0, edge - best.box.top);
            best.x += shiftX;
            best.y += shiftY;
            best.box = {
                left: best.box.left + shiftX,
                right: best.box.right + shiftX,
                top: best.box.top + shiftY,
                bottom: best.box.bottom + shiftY
            };
        }

        // clipping a dim point is fine, a caption or a bright star is not
        if (bestPenalty >= COST_CONFLICT) conflicts++;

        placed.push(best.box);
        placements[index] = { x: best.x, y: best.y, anchor: best.anchor, text: text, crowded: bestPenalty >= COST_CONFLICT };
    });

    return { placements: placements, conflicts: conflicts };
}

// retries the layout, shortening text then type, until every caption fits
function layoutLabels(stars, m, svgWidth, svgHeight) {
    let chars = 18;
    let size = m.labelSize;
    let best = null;

    for (let pass = 0; pass < 7; pass++) {
        const trial = placeLabels(
            Object.assign({}, m, { labelSize: size, labelCharHalf: size * GLYPH_HALF_EM }),
            stars, svgWidth, svgHeight, chars
        );

        if (!best || trial.conflicts < best.conflicts) {
            best = { placements: trial.placements, conflicts: trial.conflicts, size: size };
        }
        if (trial.conflicts === 0) break;

        // shorten before shrinking, an abbreviated name beats an unreadable one
        if (chars > 10) chars -= 3;
        else if (size > m.labelSize * 0.72) size *= 0.9;
        else break;
    }

    return best;
}


// brighter star, bigger disc, sirius at -1.44 down to the faint ones
function coreRadiusPx(mag) {
    return Math.max(2.2, Math.min(9.5, 2.4 + (5.4 - mag) * 1.05));
}

function nearestGap(star, others) {
    return others.reduce(
        (min, other) => (other === star ? min : Math.min(min, Math.hypot(other.tx - star.tx, other.ty - star.ty))),
        Infinity
    );
}

// scales and centres a figure in the viewBox, leaving room for edge captions
function fitStars(figure, m) {
    const xs = figure.stars.map((star) => star.x);
    const ys = figure.stars.map((star) => star.y);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const rawWidth = Math.max(...xs) - minX || 1;
    const rawHeight = Math.max(...ys) - minY || 1;

    const longest = Math.max(...figure.stars.map((star) => truncateLabel(star.label || '').length));
    const marginY = m.hitRadius * 1.9;
    // capped, or long captions would squeeze the figure to a strip on a phone
    const marginX = Math.min(Math.max(marginY, longest * m.labelCharHalf + m.edgePadding), m.vbWidth * 0.2);
    const scale = Math.min((m.vbWidth - 2 * marginX) / rawWidth, (m.vbHeight - 2 * marginY) / rawHeight);

    const offsetX = (m.vbWidth - rawWidth * scale) / 2 - minX * scale;
    const offsetY = (m.vbHeight - rawHeight * scale) / 2 - minY * scale;
    return figure.stars.map((star) => ({
        ...star,
        tx: star.x * scale + offsetX,
        ty: star.y * scale + offsetY,
        r: coreRadiusPx(star.mag) * m.mark
    }));
}

function svgNode(tag, attrs, parent) {
    const el = document.createElementNS(SVG_NS, tag);
    Object.entries(attrs).forEach(([key, value]) => el.setAttribute(key, value));
    if (parent) parent.appendChild(el);
    return el;
}

// lights a star and every line that meets it
function lightStar(svg, group, on) {
    group.classList.toggle('is-lit', on);
    svg.querySelectorAll('.constellation-lines line').forEach((line) => {
        if (line.dataset.a === group.dataset.index || line.dataset.b === group.dataset.index) {
            line.classList.toggle('is-lit', on);
        }
    });
}

function drawStar(svg, parent, star, index, m, hitRadius, place, options) {
    const link = !star.decorative && star.link;
    const group = svgNode(link ? 'a' : 'g', {
        class: star.decorative ? 'star-group star-group-decorative' : 'star-group',
        'data-index': index
    }, parent);
    if (star.id) group.dataset.id = star.id;

    const at = { cx: star.tx, cy: star.ty };
    const core = svgNode('circle', {
        ...at,
        r: star.r,
        class: star.decorative ? 'constellation-star constellation-star-decorative' : 'constellation-star'
    }, group);
    core.style.animationDelay = `${index * 0.15}s`;

    const title = `${star.name}, magnitude ${star.mag}`;
    if (star.decorative) {
        svgNode('title', {}, core).textContent = title;
        return;
    }

    svgNode('circle', { ...at, r: Math.max(star.r + 5 * m.mark, m.starRadius), class: 'constellation-ring' }, group);
    const hit = svgNode('circle', { ...at, r: hitRadius, class: 'constellation-hit' }, group);
    svgNode('title', {}, hit).textContent = `${star.label}, on ${title}`;

    if (place) {
        const label = svgNode('text', { x: place.x, y: place.y, class: 'constellation-label' }, group);
        // inline, a stylesheet rule would beat the attributes
        label.style.textAnchor = place.anchor;
        label.style.fontSize = `${m.labelSize}px`;
        label.textContent = place.text;
    }

    if (link) {
        group.setAttribute('href', link);
        group.setAttribute('aria-label', star.label);
        if (/^http|\.pdf$/.test(link)) {
            group.setAttribute('target', '_blank');
            group.setAttribute('rel', 'noopener');
        }
    } else if (options.onStarClick) {
        group.addEventListener('click', () => options.onStarClick(star));
    }

    group.addEventListener('pointerenter', () => lightStar(svg, group, true));
    group.addEventListener('pointerleave', () => lightStar(svg, group, false));
    group.addEventListener('focus', () => lightStar(svg, group, true));
    group.addEventListener('blur', () => lightStar(svg, group, false));
}

// how long the lines take to draw themselves in, a redraw inside it starts them over
const DRAW_MS = 1800;
const renderedSize = new WeakMap();

function renderConstellation(figure, svg, options = {}, mountedAt = performance.now()) {
    // by link not by star, the figure can change under it
    const focused = svg.contains(document.activeElement) ? document.activeElement.getAttribute('href') : null;
    const box = svg.getBoundingClientRect();
    renderedSize.set(svg, { width: box.width, height: box.height });

    // kept so a resize redraws the same constellation
    svg.__constellation = { figure, options, mountedAt };
    svg.replaceChildren();
    svg.classList.toggle('is-drawing', performance.now() - mountedAt < DRAW_MS);

    const m = metricsFor(svg);
    svg.setAttribute('viewBox', `0 0 ${m.vbWidth} ${m.vbHeight}`);
    svg.style.setProperty('--px', m.unit);
    const stars = fitStars(figure, m);

    const lines = svgNode('g', { class: 'constellation-lines' }, svg);
    figure.connections.forEach(([a, b], i) => {
        const line = svgNode('line', {
            x1: stars[a].tx, y1: stars[a].ty, x2: stars[b].tx, y2: stars[b].ty,
            pathLength: 1, 'data-a': a, 'data-b': b
        }, lines);
        line.style.setProperty('--i', i / figure.connections.length);
    });

    const layout = layoutLabels(stars, m, m.vbWidth, m.vbHeight);
    m.labelSize = layout.size;

    const carriers = stars.filter((star) => !star.decorative);
    const group = svgNode('g', { class: 'stars-group' }, svg);
    // plain stars go underneath so they never take a tap
    const order = [...stars.keys()].sort((a, b) => stars[b].decorative - stars[a].decorative);
    order.forEach((index) => {
        const star = stars[index];
        const place = layout.placements[index];
        // never past halfway to the next one, so a tap lands on the star under it
        const hitRadius = star.decorative ? 0 : Math.min(m.hitRadius, nearestGap(star, carriers) / 2);
        const fits = place && !(options.dropCrowded && place.crowded);
        drawStar(svg, group, star, index, m, hitRadius, fits ? place : null, options);
    });

    if (focused) svg.querySelector(`a[href="${focused}"]`)?.focus();
}

// how many figures a reshuffle stays away from
const SKY_MEMORY = 5;

function captionSky(svg) {
    if (!svg.__constellation) return;
    const label = document.getElementById('skyLabel');
    const { title, where } = describeConstellation(svg.__constellation.figure);
    const status = document.createElement('span');
    status.className = 'sky-status';
    status.textContent = where;
    label.replaceChildren(title, ' ', status);
    label.classList.add('visible');
}

// new items on the constellation already up, or another one if they do not fit
function rehangSky(svg) {
    const state = svg.__constellation;
    if (!state) return;
    const items = state.options.items();
    const m = metricsFor(svg);
    let figure = buildFigure(state.figure.name, items);
    const cost = figure.stars.length < items.length ? Infinity : crowding(figure, m);
    if (cost > 0) {
        const other = pickConstellation(items, svg, []);
        if (crowding(other, m) < cost) figure = other;
    }
    renderConstellation(figure, svg, state.options, state.mountedAt);
    captionSky(svg);
}

// picks a constellation, draws it and wires the caption, safe to call again
function mountSky(svg, items, options = {}) {
    if (svg.__constellation) return;

    const shuffle = document.getElementById('skyShuffle');
    const recent = [];

    const show = () => {
        // a filter or a resize can swap the figure without the button
        const shown = svg.__constellation ? [svg.__constellation.figure.name] : [];
        const figure = pickConstellation(items(), svg, recent.concat(shown));
        recent.push(figure.name);
        if (recent.length > SKY_MEMORY) recent.shift();
        renderConstellation(figure, svg, { ...options, items });
        captionSky(svg);
    };

    show();
    shuffle.hidden = false;
    shuffle.addEventListener('click', show);

    // the sky turns, a tab left open should not lie about it
    setInterval(() => captionSky(svg), 60000);
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) captionSky(svg);
    });
}

// redraws when the box changes size, never picks a new constellation
(function watchConstellationSize() {
    function redraw(svg) {
        const state = svg.__constellation;
        if (!state) return;

        const { width, height } = svg.getBoundingClientRect();
        if (height < 1 || width < 1) return;

        // a phone carries fewer projects than a desktop
        const carried = state.figure.stars.filter((star) => !star.decorative).length;
        if (carried !== state.options.items().length) {
            rehangSky(svg);
            return;
        }

        const last = renderedSize.get(svg);
        const sameScale = last && (last.width < NARROW_PX) === (width < NARROW_PX);
        if (sameScale && Math.abs(last.width - width) < 2 && Math.abs(last.height - height) < 2) return;

        if (crowding(state.figure, metricsFor(svg)) > 0) rehangSky(svg);
        else renderConstellation(state.figure, svg, state.options, state.mountedAt);
    }

    let timer = 0;
    const observer = new ResizeObserver((entries) => {
        clearTimeout(timer);
        timer = setTimeout(() => entries.forEach((entry) => redraw(entry.target)), 120);
    });
    document.querySelectorAll('#constellationCanvas, #projectsConstellation').forEach((svg) => observer.observe(svg));
}());
