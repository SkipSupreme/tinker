// Runs inside the page. Measures what a learner would actually see, so every
// check works from rendered boxes instead of source.
window.__qa = (() => {
  const BROKEN_TEXT = /(^|[^A-Za-z])(NaN|undefined|-?Infinity|\[object Object\])([^A-Za-z]|$)/;
  /** -0.00, with either minus sign. */
  const BELOW_ZERO = /(^|[^\d.])[-\u2212]0(\.0+)?(?![\d.])/;
  const GEOMETRY = ['d', 'x', 'y', 'x1', 'x2', 'y1', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'width', 'height', 'points', 'transform'];
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  const rgbaCache = new Map();

  const rgba = (color) => {
    if (!rgbaCache.has(color)) {
      pen.clearRect(0, 0, 1, 1);
      pen.fillStyle = '#000';
      pen.fillStyle = color;
      pen.fillRect(0, 0, 1, 1);
      rgbaCache.set(color, [...pen.getImageData(0, 0, 1, 1).data]);
    }
    return rgbaCache.get(color);
  };
  const luminance = ([r, g, b]) => {
    const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const contrast = (a, b) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };

  const shown = (el) => el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
  const blockOf = (el) => {
    while (el && getComputedStyle(el).display === 'inline') el = el.parentElement;
    return el;
  };
  const screenScale = (el) => {
    const svgEl = el.closest('foreignObject') ?? (el instanceof SVGGraphicsElement ? el : null);
    const m = svgEl?.getScreenCTM?.();
    return m ? { scale: Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)), tilted: Math.abs(m.b) > 0.02 * Math.abs(m.a) } : { scale: 1, tilted: false };
  };

  /** The part of r that isn't scrolled out of sight or cut off, or null. */
  function inView(el, { left, top, right, bottom }) {
    for (let at = el; at && at !== document.body; at = at.parentElement) {
      const s = getComputedStyle(at);
      if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
      const c = at.getBoundingClientRect();
      left = Math.max(left, c.left);
      top = Math.max(top, c.top);
      right = Math.min(right, c.right);
      bottom = Math.min(bottom, c.bottom);
    }
    return right - left > 1 && bottom - top > 1 ? new DOMRect(left, top, right - left, bottom - top) : null;
  }

  /** Text for screen readers is shrunk to a dot. The class name alone proves nothing. */
  const isHidden = (el) => !!el && el.getBoundingClientRect().width <= 1;
  const leaked = (root) =>
    [...root.querySelectorAll('.sr-only')]
      .filter((el) => el.textContent.trim() && el.getClientRects().length > 0 && !isHidden(el))
      .map((el) => ({ type: 'visible-hidden-text', detail: `"${el.textContent.trim().slice(0, 40)}" is only for screen readers, and it shows` }));

  function textBoxes(root) {
    const out = [];
    const seen = new Set();
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const text = node.nodeValue.trim();
      const parent = node.parentElement;
      if (!text || !parent || parent.closest('script,style,title,desc,select,textarea,.katex-mathml') || isHidden(parent.closest('.sr-only'))) continue;
      const katex = parent.closest('.katex');
      const svgText = parent.closest('text');
      const owner = katex ?? svgText ?? parent;
      if ((katex || svgText) && seen.has(owner)) continue;
      seen.add(owner);
      if (!shown(owner)) continue;
      let rects;
      if (katex) rects = [(katex.querySelector('.katex-html') ?? katex).getBoundingClientRect()];
      else if (svgText) rects = [svgText.getBoundingClientRect()];
      else {
        const range = document.createRange();
        range.selectNodeContents(node);
        rects = [...range.getClientRects()];
      }
      const { scale, tilted } = screenScale(owner);
      const label = (katex ? (katex.querySelector('annotation')?.textContent ?? katex.textContent) : svgText ? svgText.textContent : text).trim().replace(/\s+/g, ' ').slice(0, 48);
      for (const r of rects) {
        if (r.width < 1 || r.height < 1) continue;
        out.push({ owner, label, block: katex || svgText ? owner : blockOf(owner), r, view: inView(owner, r), tilted, fontPx: parseFloat(getComputedStyle(owner).fontSize) * scale });
      }
    }
    return out;
  }

  // Line boxes carry empty space above and below the glyphs. Trim it, or
  // ordinary tight stacking reads as a collision.
  const glyphs = ({ view: r }) => ({ left: r.left + 1, right: r.right - 1, top: r.top + r.height * 0.2, bottom: r.bottom - r.height * 0.2 });

  function collisions(all) {
    const out = [];
    const boxes = all.filter((b) => b.view);
    const g = boxes.map(glyphs);
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const [a, b] = [boxes[i], boxes[j]];
        if (a.tilted || b.tilted || a.block === b.block || a.owner.contains(b.owner) || b.owner.contains(a.owner)) continue;
        const w = Math.min(g[i].right, g[j].right) - Math.max(g[i].left, g[j].left);
        const h = Math.min(g[i].bottom, g[j].bottom) - Math.max(g[i].top, g[j].top);
        if (w > 2 && h > 2) out.push({ type: 'text-overlap', detail: `"${a.label}" and "${b.label}" overlap by ${Math.round(w)}x${Math.round(h)}px` });
      }
    }
    return out;
  }

  function clipped(boxes) {
    const out = [];
    for (const { owner, label, r } of boxes) {
      let scrollable = false;
      for (let el = owner; el && el !== document.documentElement; el = el.parentElement) {
        const s = getComputedStyle(el);
        if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
        if (/auto|scroll/.test(s.overflowX + s.overflowY)) { scrollable = true; break; }
        const c = el.getBoundingClientRect();
        // In a box filled from the bottom, like a log, the oldest lines leave at the top.
        const isLog = s.display === 'flex' && s.flexDirection === 'column' && s.justifyContent.endsWith('end');
        const past = Math.max(c.left - r.left, r.right - c.right, isLog ? 0 : c.top - r.top - r.height * 0.2, r.bottom - c.bottom - r.height * 0.2);
        if (past > 2) { out.push({ type: 'text-clipped', detail: `"${label}" is cut off by ${Math.round(past)}px inside <${el.tagName.toLowerCase()} ${el.getAttribute('class') ?? ''}>` }); break; }
      }
      if (!scrollable && (r.right > innerWidth + 1 || r.left < -1)) out.push({ type: 'off-screen', detail: `"${label}" runs off the side of the screen` });
    }
    return out;
  }

  /** Text that sticks out of the panel it is in. */
  function escaped(boxes) {
    return boxes.flatMap(({ owner, label, view }) => {
      const panel = view && owner.closest('.widget, .option, [data-check], [data-choice]')?.getBoundingClientRect();
      const past = panel ? Math.max(view.right - panel.right, panel.left - view.left) : 0;
      return past > 1 ? [{ type: 'sticks-out', detail: `"${label}" sticks out of its panel by ${Math.round(past)}px` }] : [];
    });
  }

  // A line has a computed fill of black that is never painted, and hit testing
  // finds a shape by its stroke too. Only a real filled area is a backdrop.
  function paintsFillAt(el, x, y) {
    const m = el.getScreenCTM()?.inverse();
    return !!m && !(el instanceof SVGLineElement) && el.isPointInFill(new DOMPoint(x, y).matrixTransform(m));
  }

  const over = (top, alpha, under) => [0, 1, 2].map((i) => top[i] * alpha + under[i] * (1 - alpha));
  /** How much of an element is left after every see-through box around it. */
  const opacityOf = (el) => {
    let left = 1;
    for (let at = el; at; at = at.parentElement) left *= parseFloat(getComputedStyle(at).opacity);
    return left;
  };

  /** The colors in a gradient. The canvas reads each one, whatever way the browser writes it. */
  const stopsOf = (image) => (image.match(/[a-z-]+\([^()]*\)/g) ?? []).filter((c) => !/^(url|calc|var)/.test(c)).map(rgba);
  /** An arrow on a menu is a picture too, and there is no text on it. */
  const isSmall = (el, { backgroundSize }) => {
    const [w] = backgroundSize.split(' ').map(parseFloat);
    return backgroundSize.includes('px') && w < el.getBoundingClientRect().width / 2;
  };

  /** The color behind some text, with see-through layers mixed in. Over a gradient, the one that is hardest to read. Null over a picture. */
  function backdrop(owner, r, ink) {
    const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
    const layers = [];
    // A label that lets clicks through is missing from the list below, and its own background with it.
    for (let el = owner.parentElement; el && !(owner instanceof SVGElement); el = el.parentElement) {
      const s = getComputedStyle(el);
      if (s.pointerEvents !== 'none') break;
      const c = rgba(s.backgroundColor);
      const alpha = (c[3] / 255) * opacityOf(el);
      if (alpha > 0.99) return layers.reduceRight((under, [top, a]) => over(top, a, under), c);
      if (alpha > 0) layers.push([c, alpha]);
    }
    let base = rgba(getComputedStyle(document.body).backgroundColor);
    for (const el of document.elementsFromPoint(x, y)) {
      // A button's own fill is its text's backdrop. An svg label has no fill behind it.
      if ((owner instanceof SVGElement && el === owner) || (el !== owner && owner.contains(el)) || el.closest('text')) continue;
      const s = getComputedStyle(el);
      const isShape = el instanceof SVGGeometryElement;
      if (isShape && !paintsFillAt(el, x, y)) continue;
      if (!isShape && s.backgroundImage !== 'none' && !isSmall(el, s)) {
        const stops = stopsOf(s.backgroundImage).filter((c) => c[3] > 252);
        if (stops.length === 0) return null;
        base = stops.reduce((a, b) => (contrast(b, ink) < contrast(a, ink) ? b : a));
        break;
      }
      const c = rgba(isShape ? (s.fill === 'none' ? 'transparent' : s.fill) : s.backgroundColor);
      const alpha = (c[3] / 255) * (isShape ? parseFloat(s.fillOpacity) : 1) * opacityOf(el);
      if (alpha > 0.99) { base = c; break; }
      if (alpha > 0) layers.push([c, alpha]);
    }
    return layers.reduceRight((under, [c, alpha]) => over(c, alpha, under), base);
  }

  function lowContrast(boxes) {
    const out = [];
    const done = new Set();
    for (const { owner, label, view: r, fontPx } of boxes) {
      if (!r || done.has(owner) || r.top + r.height / 2 < 0 || r.top + r.height / 2 >= innerHeight || owner.closest('[disabled],[aria-disabled=true]')) continue;
      done.add(owner);
      const s = getComputedStyle(owner);
      const ink = rgba(owner instanceof SVGElement ? s.fill : s.color);
      const bg = backdrop(owner, r, ink);
      if (!bg) continue;
      const alpha = (ink[3] / 255) * (owner instanceof SVGElement ? parseFloat(s.fillOpacity) : 1) * opacityOf(owner);
      const ratio = contrast(over(ink, alpha, bg), bg);
      const large = fontPx >= 24 || (fontPx >= 18.6 && parseInt(s.fontWeight, 10) >= 700);
      if (ratio < (large ? 3 : 4.5)) out.push({ type: 'low-contrast', ratio: +ratio.toFixed(2), detail: `"${label}" has contrast ${ratio.toFixed(2)}` });
    }
    return out;
  }

  // Measured in Playwright's WebKit in December 2026. Past 25,600 px to a unit it draws
  // nothing in the chart, not even a dot. A path with a point a billion device
  // pixels away disappears too, and a phone has three of those to a px.
  const SAFARI = { zoom: 25_600, reach: 3e8 };
  function blankInSafari(root) {
    const out = [];
    for (const el of root.querySelectorAll('svg path, svg line, svg circle, svg ellipse, svg rect, svg polygon, svg polyline')) {
      const m = el.getScreenCTM();
      if (!m || !shown(el)) continue;
      const zoom = Math.max(Math.hypot(m.a, m.b), Math.hypot(m.c, m.d));
      if (zoom > SAFARI.zoom) return [{ type: 'blank-in-safari', detail: `a chart puts ${Math.round(zoom).toLocaleString('en-US')} px on one unit, and Safari stops drawing at 25,600. Scale the function and keep the viewBox near 1` }];
      const b = el.getBBox();
      const reach = Math.max(Math.abs(b.x), Math.abs(b.y), Math.abs(b.x + b.width), Math.abs(b.y + b.height)) * zoom;
      if (reach > SAFARI.reach) out.push({ type: 'blank-in-safari', detail: `<${el.tagName} ${el.getAttribute('class') ?? ''}> reaches ${reach.toExponential(0)} px away, and Safari drops the whole shape` });
    }
    return out;
  }

  function brokenValues(root) {
    const out = [];
    // A lesson can say "undefined" and mean it, and so can one of the answers to pick from, or a comment in a program. A widget can't.
    const widgets = root.closest('astro-island, [data-qa-root]') ? [root] : [...root.querySelectorAll('astro-island')];
    for (const widget of widgets) {
      const words = document.createTreeWalker(widget, NodeFilter.SHOW_TEXT);
      while (words.nextNode()) {
        const { nodeValue: text, parentElement: owner } = words.currentNode;
        if (!(BROKEN_TEXT.test(text) || BELOW_ZERO.test(text)) || owner.closest('.option, pre i, script, style, .katex-mathml') || !shown(owner)) continue;
        out.push({ type: 'broken-value', detail: `shows "${text.trim().slice(0, 80)}"` });
      }
    }
    for (const el of root.querySelectorAll('svg *')) {
      for (const a of GEOMETRY) {
        const v = el.getAttribute(a);
        if (v && /NaN|undefined|Infinity/.test(v)) { out.push({ type: 'broken-geometry', detail: `<${el.tagName} ${a}="${v.slice(0, 40)}">` }); break; }
      }
      if (out.length > 6) break;
    }
    return out;
  }

  const drawnAndTyped = (root, control) =>
    [...root.querySelectorAll('canvas')].map((c) => c.toDataURL()).join() + [...root.querySelectorAll('input,select,textarea')].map((i) => (i === control ? '' : `|${i.value}${i.checked ?? ''}`)).join('');
  function hash(s) {
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return h;
  }

  // The least DESIGN.md allows. The rest is room for rounding.
  const MIN_PX = { svg: 11.4, html: 11.9 };
  const MIN_TAP = 43.5;
  const tooSmall = ({ owner, label, fontPx }) => {
    const drawn = owner instanceof SVGElement || owner.classList.contains('katex') || !!owner.closest('.katex');
    return fontPx < (drawn ? MIN_PX.svg : MIN_PX.html) ? [{ type: 'tiny-text', detail: `"${label}" renders at ${fontPx.toFixed(1)}px` }] : [];
  };

  const LATEX = /\\[a-zA-Z]{2,}|[_^]\{|(^|[^\w`.])[A-Za-z]_[0-9a-zA-Z](?![\w(])/;
  function rawMath(boxes) {
    return boxes
      .filter(({ owner }) => !owner.closest('.katex, code, pre, .code, [data-code]'))
      .filter(({ label }) => LATEX.test(label))
      .map(({ label }) => ({ type: 'raw-latex', detail: `shows "${label}" as plain text` }));
  }

  /** What a browser reads out of an element. The drawing of a formula is hidden from it, so only the formula's own name counts. */
  const spoken = (el) => {
    if (!el) return '';
    const copy = el.cloneNode(true);
    for (const formula of copy.querySelectorAll('.katex')) formula.replaceWith(formula.querySelector('math')?.getAttribute('aria-label') ?? '');
    for (const hidden of copy.querySelectorAll('[aria-hidden="true"]')) hidden.remove();
    return copy.textContent;
  };
  const nameOf = (el) => (el.getAttribute('aria-label') ?? (el.getAttribute('aria-labelledby') ?? '').split(' ').map((id) => spoken(document.getElementById(id))).join(' ')) || [...(el.labels ?? [])].map(spoken).join(' ') || (/^(BUTTON|A)$/.test(el.tagName) || el.getAttribute('role') === 'button' ? spoken(el) : '') || el.title || '';
  function unlabeled(root) {
    return [...root.querySelectorAll('button, a[href], input, select, textarea, [role=slider], [role=button]')]
      .filter((el) => shown(el))
      .flatMap((el) => {
        const name = nameOf(el).trim();
        if (name && name !== 'Movable point') return [];
        return [{ type: 'unlabeled', detail: `<${el.tagName.toLowerCase()} ${el.getAttribute('role') ?? el.type ?? ''}> has no name for a screen reader` }];
      });
  }

  /** How far up and down a finger can miss the middle and still hit it. A ::before can make that more than its box. */
  function tapHeight(el) {
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    const b = el.getBoundingClientRect();
    const [x, y] = [b.left + b.width / 2, b.top + b.height / 2];
    const hits = (at) => el.contains(document.elementFromPoint(x, at));
    const STEP = 0.25; // whole pixels would lose one of them at the bottom edge
    let [up, down] = [0, 0];
    while (up < 30 && hits(y - up - STEP)) up += STEP;
    while (down < 30 && hits(y + down + STEP)) down += STEP;
    return up + down;
  }

  // Astro drops a line break next to a tag, and then two sentences run together.
  // Svelte doesn't, and widgets show text that models wrote, which can be anything.
  function runTogether(root) {
    return [...root.querySelectorAll('p, li, label, figcaption, h1, h2, h3')].flatMap((el) => {
      if (!shown(el) || el.closest('astro-island, [data-qa-root]') || [...el.children].some((child) => getComputedStyle(child).display !== 'inline')) return [];
      const copy = el.cloneNode(true);
      for (const other of copy.querySelectorAll('code, .katex, br, svg')) other.replaceWith(' ');
      const hit = /.{0,20}\p{Ll}{2}(?:[.!?]\p{Lu}|[,;:]\p{L}).{0,20}/u.exec(copy.textContent);
      return hit ? [{ type: 'run-together', detail: `"${hit[0].trim()}"` }] : [];
    });
  }

  // Phone only: things a thumb has to do.
  function touch(root) {
    const out = [];
    for (const el of root.querySelectorAll('*')) {
      if (getComputedStyle(el).touchAction !== 'none' || !shown(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 220 && r.height > 140) out.push({ type: 'scroll-trap', detail: `<${el.tagName.toLowerCase()} ${el.getAttribute('class') ?? ''}> blocks scrolling over ${Math.round(r.width)}x${Math.round(r.height)}px` });
    }
    for (const el of root.querySelectorAll('button, select, summary, [role=button], [role=slider]:not(input), input[type=checkbox], input[type=radio]')) {
      if (!shown(el) || el.disabled) continue;
      const target = el.closest('label') ?? el;
      const box = target.getBoundingClientRect();
      const tall = box.height >= MIN_TAP ? box.height : tapHeight(target);
      if (tall < MIN_TAP || box.width < 30) out.push({ type: 'small-target', detail: `"${nameOf(el).trim().slice(0, 30)}" is ${Math.round(box.width)}x${Math.round(tall)}px to tap` });
    }
    // A long formula scrolls sideways, but nothing on a phone says so, and the
    // part you can't see is usually the answer.
    for (const el of root.querySelectorAll('.katex-display')) {
      const hidden = el.scrollWidth - el.clientWidth;
      if (hidden > 1 && shown(el)) out.push({ type: 'formula-cut-off', detail: `"${el.querySelector('annotation').textContent.trim().slice(0, 48)}" has ${hidden}px past the edge` });
    }
    return out;
  }

  const unique = (issues) => [...new Map(issues.map((i) => [i.type + i.detail, i])).values()];

  return {
    values: (root) => unique(brokenValues(root)),
    layout: (root) => {
      const boxes = textBoxes(root);
      const wide = document.documentElement.scrollWidth - innerWidth;
      return unique([
        ...(wide > 1 ? [{ type: 'page-overflow', detail: `page is ${wide}px wider than the screen` }] : []),
        ...collisions(boxes), ...clipped(boxes), ...escaped(boxes), ...boxes.flatMap(tooSmall), ...rawMath(boxes), ...brokenValues(root), ...blankInSafari(root), ...leaked(root), ...runTogether(root),
      ]);
    },
    names: (root) => unique(unlabeled(root)),
    touch: (root) => unique(touch(root)),
    contrast: (root) => unique(lowContrast(textBoxes(root))),
    /** How many things there are to look at or to work. A widget with nothing to say yet can say so with data-quiet. */
    drawn: (root) => root.querySelectorAll('[data-quiet]').length + [...root.querySelectorAll('svg, canvas, button, input, select, table, pre, .katex')].filter((el) => shown(el) && Math.min(el.getBoundingClientRect().width, el.getBoundingClientRect().height) > 8).length,
    /** Changes when anything in `root` does. */
    fingerprint: (root) => hash(root.innerHTML + drawnAndTyped(root)),
    /** What `root` shows besides `control` and its label, with the words apart, and which of those are the number that `control` stands at. */
    around: (root, control) => {
      const all = [...root.querySelectorAll('*')];
      const copy = root.cloneNode(true);
      const twins = [...copy.querySelectorAll('*')];
      for (const own of [control, ...control.labels]) twins[all.indexOf(own)]?.remove();
      const words = [];
      const walk = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) {
        const says = walk.currentNode.nodeValue.trim();
        const isOwn = control.type === 'range' && says !== '' && (says === control.getAttribute('aria-valuetext') || Number(says.replace('\u2212', '-')) === Number(control.value));
        words.push({ says, isOwn });
        walk.currentNode.nodeValue = '';
      }
      return { words, rest: hash(copy.innerHTML + drawnAndTyped(root, control)) };
    },
  };
})();
