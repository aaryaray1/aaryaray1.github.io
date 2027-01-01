// clicking the black hole copies the page onto one canvas and spirals every piece of it in

(function () {
    'use strict';

    const FALL = 1100;
    // gap between near and far pieces, strings a line of text out
    const LEAD = 420;
    const SPAN = FALL + LEAD;
    const SWIRL = 3.0;
    // letters while this lasts, words after
    const BUDGET = 160;
    // longest text that comes apart letter by letter
    const SHORT = 120;
    const STRETCH = 4;
    const LINES_FADE = 420;
    // most pixels one sheet may hold, a 4k screen gets a slightly softer copy
    const SHEET_PIXELS = 5e6;
    const ATLAS_HEIGHT = 480;
    // what lies over what, cards at the bottom and writing on top
    const CARD = 0;
    const CHIP = 1;
    const DIM_STAR = 2;
    const STAR = 3;
    const TEXT = 4;
    // added to all of a control that floats over the page
    const FLOATING = 5;

    const SIDES = ['Top', 'Right', 'Bottom', 'Left'];
    const COLOURS = /rgba?\([^)]+\)/g;

    // everything on the page that falls
    const ROOTS = 'main, .footer, .view-toggle-btn';

    function centreOf(el) {
        const box = el.getBoundingClientRect();
        return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    }

    function onScreen(box) {
        return box.width >= 0.5 && box.height >= 0.5
            && box.bottom > 0 && box.top < window.innerHeight
            && box.right > 0 && box.left < window.innerWidth;
    }

    function makeCanvas(canvas, width, height, dpr) {
        canvas.width = Math.ceil(width * dpr);
        canvas.height = Math.ceil(height * dpr);
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('no canvas to draw on');
        ctx.scale(dpr, dpr);
        return { canvas, ctx };
    }

    // cards and writing are painted where they stand, small things get a spot of their own
    function makeSheets() {
        const wide = window.innerWidth;
        const high = window.innerHeight;
        const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(SHEET_PIXELS / (wide * high)));
        const made = {};
        const sheet = (name, height) => {
            if (!made[name]) made[name] = makeCanvas(document.createElement('canvas'), wide, height, dpr);
            return made[name];
        };
        const next = { x: 0, y: 0, row: 0, page: 0 };

        // left to right in rows, then on to another sheet
        const spot = (width, height) => {
            if (next.x + width > wide) {
                next.x = 0;
                next.y += next.row;
                next.row = 0;
            }
            if (width > wide || height > ATLAS_HEIGHT) return null;
            if (next.y + height > ATLAS_HEIGHT) {
                next.x = 0;
                next.y = 0;
                next.row = 0;
                next.page++;
            }
            const at = { x: next.x, y: next.y, sheet: sheet('atlas' + next.page, ATLAS_HEIGHT) };
            next.x += Math.ceil(width) + 1;
            next.row = Math.max(next.row, Math.ceil(height) + 1);
            return at;
        };
        return { dpr, spot, cards: () => sheet('cards', high), text: () => sheet('text', high) };
    }

    function visible(colour) {
        return colour !== 'transparent' && !/, 0\)$/.test(colour);
    }

    function paintBox(ctx, box, cs) {
        const radius = Math.min(parseFloat(cs.borderTopLeftRadius) || 0, box.width / 2, box.height / 2);
        const round = cs.borderTopLeftRadius.endsWith('%') ? Math.min(box.width, box.height) / 2 : radius;
        const outline = (inset) => {
            ctx.beginPath();
            ctx.roundRect(box.left + inset, box.top + inset, box.width - inset * 2, box.height - inset * 2, Math.max(0, round - inset));
        };

        if (visible(cs.backgroundColor)) {
            outline(0);
            ctx.fillStyle = cs.backgroundColor;
            ctx.fill();
        }
        const stops = cs.backgroundImage.match(COLOURS);
        if (stops) {
            const wash = ctx.createLinearGradient(0, box.top, 0, box.bottom);
            stops.forEach((colour, i) => wash.addColorStop(stops.length > 1 ? i / (stops.length - 1) : 0, colour));
            outline(0);
            ctx.fillStyle = wash;
            ctx.fill();
        }

        const widths = SIDES.map((side) => parseFloat(cs['border' + side + 'Width']) || 0);
        if (widths.every((width) => width > 0)) {
            outline(widths[0] / 2);
            ctx.lineWidth = widths[0];
            ctx.strokeStyle = cs.borderTopColor;
            ctx.stroke();
            return;
        }
        if (widths[0]) {
            ctx.fillStyle = cs.borderTopColor;
            ctx.fillRect(box.left, box.top, box.width, widths[0]);
        }
        if (widths[2]) {
            ctx.fillStyle = cs.borderBottomColor;
            ctx.fillRect(box.left, box.bottom - widths[2], box.width, widths[2]);
        }
    }

    function isFilled(cs) {
        return cs.backgroundImage !== 'none' || visible(cs.backgroundColor);
    }

    function hasBox(cs) {
        return isFilled(cs) || SIDES.some((side) => parseFloat(cs['border' + side + 'Width']) > 0);
    }

    function setFont(ctx, cs, size) {
        ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${size}px ${cs.fontFamily}`;
        ctx.letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing;
    }

    const shapePath = {
        circle: (s) => { const p = new Path2D(); p.arc(s.cx.baseVal.value, s.cy.baseVal.value, s.r.baseVal.value, 0, Math.PI * 2); return p; },
        line: (s) => { const p = new Path2D(); p.moveTo(s.x1.baseVal.value, s.y1.baseVal.value); p.lineTo(s.x2.baseVal.value, s.y2.baseVal.value); return p; },
        rect: (s) => { const p = new Path2D(); p.roundRect(s.x.baseVal.value, s.y.baseVal.value, s.width.baseVal.value, s.height.baseVal.value, s.rx.baseVal.value); return p; },
        path: (s) => new Path2D(s.getAttribute('d'))
    };

    function paintShape(ctx, shape, dpr, glow) {
        const make = shapePath[shape.tagName.toLowerCase()];
        const ctm = shape.getScreenCTM();
        if (!make || !ctm) return;
        const cs = getComputedStyle(shape);
        const path = make(shape);

        ctx.save();
        ctx.globalAlpha *= parseFloat(cs.opacity);
        ctx.transform(ctm.a, ctm.b, ctm.c, ctm.d, ctm.e, ctm.f);
        if (cs.fill !== 'none' && visible(cs.fill)) {
            if (glow) {
                ctx.shadowColor = 'rgba(214, 196, 250, 0.9)';
                ctx.shadowBlur = glow * dpr;
            }
            ctx.fillStyle = cs.fill;
            ctx.fill(path);
            ctx.shadowBlur = 0;
        }
        if (cs.stroke !== 'none') {
            ctx.lineWidth = parseFloat(cs.strokeWidth) / (cs.vectorEffect === 'non-scaling-stroke' ? ctm.a : 1);
            ctx.lineCap = cs.strokeLinecap;
            ctx.strokeStyle = cs.stroke;
            ctx.stroke(path);
        }
        ctx.restore();
    }

    // reads the page once and never changes it, so nothing is laid out again
    function copyPage() {
        const sheets = makeSheets();
        const pieces = [];
        const lines = [];
        const range = document.createRange();
        let budget = BUDGET;
        let lift = 0;

        // sx and sy say where on the sheet the piece was painted
        const cut = (layer, sheet, left, top, width, height, sx = left, sy = top) => {
            if (!onScreen(new DOMRect(left, top, width, height))) return;
            pieces.push({ layer: layer + lift, canvas: sheet.canvas, sx, sy, width, height, x: left + width / 2, y: top + height / 2 });
        };

        // painted alone, so a neighbour never comes along in its crop
        function cutAlone(layer, alpha, boxLeft, boxTop, boxWidth, boxHeight, paint) {
            if (!onScreen(new DOMRect(boxLeft, boxTop, boxWidth, boxHeight))) return;
            // only the part that shows, the rest would slide in from the edge
            const left = Math.max(boxLeft, 0);
            const top = Math.max(boxTop, 0);
            const width = Math.min(boxLeft + boxWidth, window.innerWidth) - left;
            const height = Math.min(boxTop + boxHeight, window.innerHeight) - top;
            const spot = sheets.spot(width, height);
            if (!spot) return;
            const sheet = spot.sheet;
            sheet.ctx.save();
            sheet.ctx.beginPath();
            sheet.ctx.rect(spot.x, spot.y, width, height);
            sheet.ctx.clip();
            sheet.ctx.translate(spot.x - left, spot.y - top);
            sheet.ctx.globalAlpha = alpha;
            paint(sheet.ctx);
            sheet.ctx.restore();
            cut(layer, sheet, left, top, width, height, spot.x, spot.y);
        }

        function boxOf(node, from, to) {
            range.setStart(node, from);
            range.setEnd(node, to);
            return range.getBoundingClientRect();
        }

        // a word broken at a hyphen is one fragment per line
        function fragments(node, from, to) {
            range.setStart(node, from);
            range.setEnd(node, to);
            if (range.getClientRects().length < 2) return [[from, to]];
            const found = [];
            let top = null;
            for (let i = from; i < to; i++) {
                const box = boxOf(node, i, i + 1);
                if (top === null || Math.abs(box.top - top) > box.height / 2) {
                    found.push([i, i + 1]);
                    top = box.top;
                } else {
                    found[found.length - 1][1] = i + 1;
                }
            }
            return found;
        }

        function copyText(node, cs, alpha) {
            const words = node.nodeValue.matchAll(/\S+/g);
            const parent = node.parentElement;
            const length = parent.textContent.trim().length;
            const perLetter = length <= SHORT && budget >= length;
            if (perLetter) budget -= node.nodeValue.trim().length;

            const sheet = sheets.text();
            const ctx = sheet.ctx;
            const ctm = parent.ownerSVGElement ? parent.getScreenCTM() : null;
            setFont(ctx, cs, parseFloat(cs.fontSize) * (ctm ? ctm.a : 1));
            ctx.fillStyle = ctm ? cs.fill : cs.color;
            ctx.globalAlpha = alpha;
            const ascent = ctx.measureText('x').fontBoundingBoxAscent;
            const shown = (text) => (cs.textTransform === 'uppercase' ? text.toUpperCase() : text);

            const copyFragment = ([from, to]) => {
                const whole = boxOf(node, from, to);
                if (!onScreen(whole)) return;
                ctx.fillText(shown(node.nodeValue.slice(from, to)), whole.left, whole.top + ascent);

                if (!perLetter) {
                    cut(TEXT, sheet, whole.left - 1, whole.top, whole.width + 3, whole.height);
                    return;
                }
                for (let i = from; i < to; i++) {
                    const box = boxOf(node, i, i + 1);
                    if (box.width) cut(TEXT, sheet, box.left, box.top, box.width, box.height);
                }
            };
            for (const word of words) fragments(node, word.index, word.index + word[0].length).forEach(copyFragment);
        }

        // icon fonts live in ::before, which has no text node to read
        function copyIcon(el, box, alpha) {
            const cs = getComputedStyle(el, '::before');
            const glyph = cs.content.replace(/^"|"$/g, '');
            if (!glyph || glyph === 'none' || glyph === 'normal') return;
            cutAlone(TEXT, alpha, box.left - 2, box.top - 2, box.width + 4, box.height + 4, (ctx) => {
                setFont(ctx, cs, parseFloat(cs.fontSize));
                ctx.fillStyle = cs.color;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(glyph, box.left + box.width / 2, box.top + box.height / 2);
            });
        }

        // the diamond before a skill is a turned ::before box
        function copyMarker(el, box, alpha) {
            const cs = getComputedStyle(el, '::before');
            const size = parseFloat(cs.width);
            if (cs.content === 'none' || !size || !isFilled(cs)) return;
            const x = box.left + parseFloat(cs.left) + size / 2;
            const y = box.top + parseFloat(cs.top) + size / 2;
            const turn = new DOMMatrix(cs.transform);
            cutAlone(CHIP, alpha * parseFloat(cs.opacity), x - size, y - size, size * 2, size * 2, (ctx) => {
                ctx.translate(x, y);
                ctx.transform(turn.a, turn.b, turn.c, turn.d, 0, 0);
                ctx.fillStyle = cs.backgroundColor;
                ctx.fillRect(-size / 2, -size / 2, size, size);
            });
        }

        function copyStar(group, alpha) {
            const circles = Array.from(group.querySelectorAll('circle:not(.constellation-hit)'));
            const half = Math.max(...circles.map((circle) => circle.getBoundingClientRect().width / 2)) + 8;
            const at = centreOf(circles[0]);
            const plain = group.classList.contains('star-group-decorative');
            cutAlone(plain ? DIM_STAR : STAR, alpha, at.x - half, at.y - half, half * 2, half * 2, (ctx) => {
                circles.forEach((circle) => {
                    paintShape(ctx, circle, sheets.dpr, circle.classList.contains('constellation-star') ? 12 : 0);
                });
            });

            const label = group.querySelector('text');
            if (label) {
                const cs = getComputedStyle(label);
                copyText(label.firstChild, cs, alpha * parseFloat(cs.opacity));
            }
        }

        function copySky(svg, alpha) {
            svg.querySelectorAll('.constellation-lines line').forEach((line) => {
                const ctm = line.getScreenCTM();
                const cs = getComputedStyle(line);
                // a line still drawing itself in is only copied as far as it got
                const drawn = cs.strokeDasharray === 'none' ? 1 : 1 - (parseFloat(cs.strokeDashoffset) || 0);
                if (!ctm || drawn <= 0) return;
                const at = (x, y) => ({ x: ctm.a * x + ctm.e, y: ctm.d * y + ctm.f });
                const from = at(line.x1.baseVal.value, line.y1.baseVal.value);
                const end = at(line.x2.baseVal.value, line.y2.baseVal.value);
                lines.push({
                    from,
                    to: { x: from.x + (end.x - from.x) * drawn, y: from.y + (end.y - from.y) * drawn },
                    colour: cs.stroke,
                    alpha: alpha * parseFloat(cs.opacity)
                });
            });
            svg.querySelectorAll('.star-group').forEach((group) => {
                if (onScreen(group.getBoundingClientRect())) copyStar(group, alpha);
            });
        }

        function copyBox(box, cs, alpha) {
            // a rule under a row is all there is to copy of it
            if (!isFilled(cs) && !(parseFloat(cs.borderLeftWidth) > 0)) {
                const rule = (top, thick) => {
                    // the line itself has to show, not just the room round it
                    if (!thick || !onScreen(new DOMRect(box.left, top, box.width, thick))) return;
                    cutAlone(CHIP, alpha, box.left, top - 1, box.width, thick + 2, (ctx) => paintBox(ctx, box, cs));
                };
                const under = parseFloat(cs.borderBottomWidth);
                rule(box.top, parseFloat(cs.borderTopWidth));
                rule(box.bottom - under, under);
                return;
            }
            // a card comes apart in bands, a chip falls whole
            if (box.height < 60) {
                cutAlone(CHIP, alpha, box.left, box.top, box.width, box.height, (ctx) => paintBox(ctx, box, cs));
                return;
            }
            const sheet = sheets.cards();
            sheet.ctx.globalAlpha = alpha;
            paintBox(sheet.ctx, box, cs);
            const bands = Math.min(9, Math.round(box.height / 26));
            const band = box.height / bands;
            for (let i = 0; i < bands; i++) cut(CARD, sheet, box.left, box.top + i * band, box.width, band);
        }

        function walk(el, alpha) {
            const cs = getComputedStyle(el);
            if (cs.display === 'none' || cs.visibility === 'hidden') return;
            const own = alpha * parseFloat(cs.opacity);
            const box = el.getBoundingClientRect();
            if (own < 0.02 || !onScreen(box)) return;

            if (el.tagName.toLowerCase() === 'svg') {
                if (el.querySelector('.star-group')) {
                    copySky(el, own);
                    return;
                }
                cutAlone(TEXT, own, box.left, box.top, box.width, box.height, (ctx) => {
                    el.querySelectorAll('circle, line, rect, path').forEach((shape) => paintShape(ctx, shape, sheets.dpr, 0));
                });
                return;
            }

            // the footer is as wide as the page, its wash would read as a slab
            if (hasBox(cs) && !el.classList.contains('footer')) copyBox(box, cs, own);
            if (el.tagName === 'LI') copyMarker(el, box, own);
            if (el.tagName === 'I') {
                copyIcon(el, box, own);
                return;
            }
            el.childNodes.forEach((node) => {
                if (node.nodeType === 3 && node.nodeValue.trim()) copyText(node, cs, own);
                else if (node.nodeType === 1) walk(node, own);
            });
        }

        document.querySelectorAll(ROOTS).forEach((root) => {
            lift = root.matches('.view-toggle-btn') ? FLOATING : 0;
            walk(root, 1);
        });
        pieces.sort((a, b) => a.layer - b.layer);
        return { pieces, lines, sheets };
    }

    // where the weight of the page sits, so both arms of light land on screen
    function centroidBearing(pieces, hole) {
        if (!pieces.length) return Math.PI / 4;
        const x = pieces.reduce((sum, p) => sum + p.x, 0) / pieces.length;
        const y = pieces.reduce((sum, p) => sum + p.y, 0) / pieces.length;
        return Math.atan2(y - hole.y, x - hole.x);
    }

    // everything about a fall that does not change while it runs
    function plotFalls(pieces, hole, tear) {
        const reach = pieces.reduce((max, p) => Math.max(max, Math.abs(p.y - tear)), 1);
        pieces.forEach((p) => {
            p.r = Math.hypot(p.x - hole.x, p.y - hole.y) || 0.001;
            p.a = Math.atan2(p.y - hole.y, p.x - hole.x);
        });
        const farthest = pieces.reduce((max, p) => Math.max(max, p.r), 1);

        pieces.forEach((p, i) => {
            const deep = p.r / farthest;
            // what is already close leaves first, so a line of text is drawn out end first
            p.delay = LEAD * Math.pow(deep, 1.4);
            // near end falls away at once, far end is held then snatched after it
            p.bite = 1.3 + 1.2 * deep;
            // full lean at the edges of the scene, none at the tear line
            const lean = Math.sin(Math.max(-1, Math.min(1, (p.y - tear) / reach)) * Math.PI / 2);
            // no two neighbours take the same thread, so the stream has texture
            const wobble = 0.88 + 0.24 * (Math.sin(i * 12.9898) * 0.5 + 0.5);
            // inner pieces wind hardest, so a block shears instead of sliding in whole
            p.swirl = SWIRL * lean * wobble * (0.45 + 0.55 * (1 - deep));
            p.spin = (lean < 0 ? -1 : 1) * (8 + (i * 37) % 14) * Math.PI / 180;
            // a letter draws out into a thread, a slab of card is long already
            p.grow = Math.max(1.5, Math.min(STRETCH, 260 / Math.max(p.width, p.height, 1)));
            // fully drawn out by the time it fades, not once it can no longer be seen
            p.full = Math.pow(0.86, p.bite);
        });
    }

    // radius decays, the piece draws out towards the hole, far end trailing the near one
    function drawPiece(ctx, p, since, hole, dpr) {
        const t = Math.max(0, (since - p.delay) / FALL);
        if (t >= 1) return;
        const pull = Math.pow(t, p.bite);
        const along = 1 + p.grow * Math.pow(Math.min(1, pull / p.full), 1.5);
        const across = Math.max(0.04, 1 - 0.96 * Math.pow(pull, 0.7));
        // hangs behind its leading point instead of straddling it
        const radius = p.r * (1 - pull) + (along - 1) * 3;
        const angle = p.a + p.swirl * pull;

        ctx.globalAlpha = t < 0.72 ? 1 : 1 - (t - 0.72) / 0.28;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.translate(hole.x + radius * Math.cos(angle), hole.y + radius * Math.sin(angle));
        if (pull > 0) {
            ctx.rotate(angle);
            ctx.scale(along, across);
            ctx.rotate(p.spin * pull - angle);
        }
        ctx.drawImage(
            p.canvas,
            p.sx * dpr, p.sy * dpr, p.width * dpr, p.height * dpr,
            -p.width / 2, -p.height / 2, p.width, p.height
        );
    }

    function drawLines(ctx, lines, since, dpr) {
        const left = 1 - since / LINES_FADE;
        if (left <= 0) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.lineWidth = 1.25;
        lines.forEach((line) => {
            ctx.globalAlpha = line.alpha * left;
            ctx.strokeStyle = line.colour;
            ctx.beginPath();
            ctx.moveTo(line.from.x, line.from.y);
            ctx.lineTo(line.to.x, line.to.y);
            ctx.stroke();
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

    // light and dark round the hole, both on the compositor
    function collapse(hole, plane) {
        // conic gradients start at twelve, atan2 starts at three
        const axis = (plane * 180 / Math.PI + 90).toFixed(1) + 'deg';

        // one wedge of light per arm, each wound the way its half of the page goes
        [['bh-vortex', 118, 0.5], ['bh-vortex bh-vortex--over', -118, 0.34]].forEach(([name, turn, glow]) => {
            const light = veil(name, hole);
            light.style.setProperty('--bh-axis', axis);
            light.style.transformOrigin = `${hole.x.toFixed(1)}px ${hole.y.toFixed(1)}px`;
            light.animate([
                { opacity: 0, transform: 'rotate(0deg) scale(1)' },
                { opacity: glow, offset: 0.45 },
                { opacity: 0, transform: `rotate(${turn}deg) scale(0.5)` }
            ], { duration: SPAN + 160, easing: 'cubic-bezier(0.5, 0, 0.75, 0.4)', fill: 'forwards' });
        });

        veil('bh-collapse', hole).animate([
            { opacity: 0 },
            { opacity: 0.2, offset: 0.55 },
            { opacity: 0.6, offset: 0.84 },
            { opacity: 1 }
        ], { duration: SPAN + 190, easing: 'linear', fill: 'forwards' });
    }

    // throws before it touches the page if there is no canvas to be had
    function swallowPage(button, href) {
        const hole = centreOf(button);
        const { pieces, lines, sheets } = copyPage();
        const dpr = sheets.dpr;
        const { canvas: stage, ctx } = makeCanvas(document.createElement('canvas'), window.innerWidth, window.innerHeight, dpr);
        stage.className = 'bh-stage';

        // the line the scene tears along, above it rides over the hole, below sinks under
        const rows = pieces.map((p) => p.y);
        const tear = rows.length ? (Math.min(...rows) + Math.max(...rows)) / 2 : window.innerHeight / 2;
        plotFalls(pieces, hole, tear);

        let left = false;
        const leave = () => {
            if (left) return;
            left = true;
            window.location.href = href;
        };
        // covers a tab whose frames stop coming
        setTimeout(leave, SPAN + 1600);

        const draw = (since) => {
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.clearRect(0, 0, stage.width, stage.height);
            drawLines(ctx, lines, since, dpr);
            pieces.forEach((p) => drawPiece(ctx, p, since, hole, dpr));
        };

        // the copy lands exactly over the page, then the page goes
        draw(0);
        document.body.appendChild(stage);
        document.body.classList.add('page-sucked');

        let start = 0;
        const frame = (now) => {
            if (!start) {
                // the clock starts once the copy is up, so the setup never eats into the fall
                start = now;
                collapse(hole, centroidBearing(pieces, hole));
                if (typeof window.collapseSky === 'function') window.collapseSky(hole.x, hole.y, SPAN + 160, tear);
            }
            draw(now - start);
            if (now - start < SPAN + 160) requestAnimationFrame(frame);
            else leave();
        };
        requestAnimationFrame(frame);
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
            // zoomed in on a phone, most of the page is out of sight
            if (window.visualViewport && window.visualViewport.scale > 1.01) return;
            // older browsers too
            if (typeof Element.prototype.animate !== 'function' || !CanvasRenderingContext2D.prototype.roundRect) return;

            if (document.body.classList.contains('page-sucked')) {
                e.preventDefault();
                return;
            }
            try {
                swallowPage(button, href);
                e.preventDefault();
            } catch (err) {
                // no animation then, the link still works
            }
        });
    });
})();
