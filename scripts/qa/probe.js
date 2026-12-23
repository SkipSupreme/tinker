// Runs inside the page. Measures what a learner would actually see, so every
// check works from rendered boxes instead of source.
window.__qa = (() => {
  const BROKEN_TEXT = /(^|[^A-Za-z])(NaN|undefined|-?Infinity|\[object Object\])([^A-Za-z]|$)/;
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

  function textBoxes(root) {
    const out = [];
    const seen = new Set();
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const text = node.nodeValue.trim();
      const parent = node.parentElement;
      if (!text || !parent || parent.closest('script,style,title,desc,select,textarea,.katex-mathml,.sr-only,.visually-hidden')) continue;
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
      for (let el = owner.parentElement; el && el !== document.documentElement; el = el.parentElement) {
        const s = getComputedStyle(el);
        if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
        if (/auto|scroll/.test(s.overflowX + s.overflowY)) { scrollable = true; break; }
        const c = el.getBoundingClientRect();
        const past = Math.max(c.left - r.left, r.right - c.right, c.top - r.top - r.height * 0.2, r.bottom - c.bottom - r.height * 0.2);
        if (past > 2) { out.push({ type: 'text-clipped', detail: `"${label}" is cut off by ${Math.round(past)}px inside <${el.tagName.toLowerCase()} ${el.getAttribute('class') ?? ''}>` }); break; }
      }
      if (!scrollable && (r.right > innerWidth + 1 || r.left < -1)) out.push({ type: 'off-screen', detail: `"${label}" runs off the side of the screen` });
    }
    return out;
  }

  // A line has a computed fill of black that is never painted, and hit testing
  // finds a shape by its stroke too. Only a real filled area is a backdrop.
  function paintsFillAt(el, x, y) {
    const m = el.getScreenCTM()?.inverse();
    return !!m && !(el instanceof SVGLineElement) && el.isPointInFill(new DOMPoint(x, y).matrixTransform(m));
  }

  function backdrop(owner, r) {
    const stack = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    for (const el of stack) {
      // A button's own fill is its text's backdrop. An svg label has no fill behind it.
      if ((owner instanceof SVGElement && el === owner) || (el !== owner && owner.contains(el)) || el.closest('text')) continue;
      const s = getComputedStyle(el);
      const isShape = el instanceof SVGGeometryElement;
      if (isShape && !paintsFillAt(el, r.left + r.width / 2, r.top + r.height / 2)) continue;
      const c = rgba(isShape ? (s.fill === 'none' ? 'transparent' : s.fill) : s.backgroundColor);
      const alpha = (c[3] / 255) * (isShape ? parseFloat(s.fillOpacity) * parseFloat(s.opacity) : 1);
      if (alpha > 0.85) return c;
      if (alpha > 0.1) return null;
      if (s.backgroundImage !== 'none') return null;
    }
    return rgba(getComputedStyle(document.body).backgroundColor);
  }

  function lowContrast(boxes) {
    const out = [];
    const done = new Set();
    for (const { owner, label, view: r, fontPx } of boxes) {
      if (!r || done.has(owner) || r.top + r.height / 2 < 0 || r.top + r.height / 2 >= innerHeight || owner.closest('[disabled],[aria-disabled=true]')) continue;
      done.add(owner);
      const s = getComputedStyle(owner);
      const fg = rgba(owner instanceof SVGElement ? s.fill : s.color);
      const bg = backdrop(owner, r);
      if (!bg || fg[3] < 200) continue;
      const ratio = contrast(fg, bg);
      const large = fontPx >= 24 || (fontPx >= 18.6 && parseInt(s.fontWeight, 10) >= 700);
      if (ratio < (large ? 3 : 4.5)) out.push({ type: 'low-contrast', ratio: +ratio.toFixed(2), detail: `"${label}" has contrast ${ratio.toFixed(2)}` });
    }
    return out;
  }

  function brokenValues(root) {
    const out = [];
    const text = root.innerText ?? root.textContent;
    const m = text.split('\n').find((line) => BROKEN_TEXT.test(line));
    if (m) out.push({ type: 'broken-value', detail: `shows "${m.trim().slice(0, 80)}"` });
    for (const el of root.querySelectorAll('svg *')) {
      for (const a of GEOMETRY) {
        const v = el.getAttribute(a);
        if (v && /NaN|undefined|Infinity/.test(v)) { out.push({ type: 'broken-geometry', detail: `<${el.tagName} ${a}="${v.slice(0, 40)}">` }); break; }
      }
      if (out.length > 6) break;
    }
    return out;
  }

  // Text sizes a learner can read. Axis numbers get a little less on a phone.
  const MIN_PX = { svg: 9.5, html: 11.5 };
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

  const nameOf = (el) => (el.getAttribute('aria-label') ?? (el.getAttribute('aria-labelledby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent ?? '').join(' ')) || [...(el.labels ?? [])].map((l) => l.textContent).join(' ') || (/^(BUTTON|A)$/.test(el.tagName) || el.getAttribute('role') === 'button' ? el.textContent : '') || el.title || '';
  function unlabeled(root) {
    return [...root.querySelectorAll('button, input, select, textarea, [role=slider], [role=button]')]
      .filter((el) => shown(el))
      .flatMap((el) => {
        const name = nameOf(el).trim();
        if (name && name !== 'Movable point') return [];
        return [{ type: 'unlabeled', detail: `<${el.tagName.toLowerCase()} ${el.getAttribute('role') ?? el.type ?? ''}> has no name for a screen reader` }];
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
    for (const el of root.querySelectorAll('button, select, [role=button], input[type=checkbox], input[type=radio]')) {
      if (!shown(el) || el.disabled) continue;
      const box = (el.closest('label') ?? el).getBoundingClientRect();
      if (Math.min(box.width, box.height) < 30) out.push({ type: 'small-target', detail: `"${nameOf(el).trim().slice(0, 30)}" is ${Math.round(box.width)}x${Math.round(box.height)}px to tap` });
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
        ...collisions(boxes), ...clipped(boxes), ...boxes.flatMap(tooSmall), ...rawMath(boxes), ...brokenValues(root),
      ]);
    },
    names: (root) => unique(unlabeled(root)),
    touch: (root) => unique(touch(root)),
    contrast: (root) => unique(lowContrast(textBoxes(root))),
    fingerprint: (root) => {
      let s = root.innerHTML;
      for (const c of root.querySelectorAll('canvas')) s += c.toDataURL();
      for (const i of root.querySelectorAll('input,select,textarea')) s += `|${i.value}${i.checked ?? ''}`;
      let h = 5381;
      for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
      return h;
    },
  };
})();
