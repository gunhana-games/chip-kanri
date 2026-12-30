// 画面づくりの小さな部品。文字は必ず textContent で入れる（名前に記号があっても安全）。
(function () {
  'use strict';
  const UI = CK.ui = {};
  const SVG = 'http://www.w3.org/2000/svg';

  const make = (el, props, kids) => {
    for (const [k, v] of Object.entries(props || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'style') Object.entries(v).forEach(([n, x]) => el.style.setProperty(n, x));
      else el.setAttribute(k, v === true ? '' : v);
    }
    kids.flat(Infinity).forEach(c => { if (c !== null && c !== undefined && c !== false) el.append(c); });
    return el;
  };
  const h = UI.h = (tag, props, ...kids) => make(document.createElement(tag), props, kids);
  const g = UI.g = (tag, props, ...kids) => make(document.createElementNS(SVG, tag), props, kids);

  const ICON = {
    undo: 'M4 9h10a6 6 0 0 1 0 12H9M4 9l5-5M4 9l5 5', people: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM2 21c0-4 3-6 7-6s7 2 7 6M16 3.5a4 4 0 0 1 0 7M18 15.5c2.5.8 4 2.5 4 5.5',
    rank: 'M5 21V11M12 21V4M19 21v-6', log: 'M4 6h16M4 12h16M4 18h10', more: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 4.500v5M8 14.500v5',
    plus: 'M12 5v14M5 12h14', close: 'M6 6l12 12M18 6 6 18', up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6', back: 'M9 5H21v14H9l-6-7ZM12 9l6 6M18 9l-6 6',
    help: 'M12 21.5a9.500 9.500 0 1 0 0-19 9.500 9.500 0 0 0 0 19ZM9.300 9.300a2.800 2.800 0 1 1 4 2.600c-.9.4-1.300 1-1.300 1.900M12 17v.2', share: 'M12 15V3M8 7l4-4 4 4M5 12v8h14v-8',
    grip: 'M5 8h14M5 12h14M5 16h14', left: 'M4 12a8 8 0 1 0 3-6.200M4 3.500V8.500H9', right: 'M20 12a8 8 0 1 1-3-6.200M20 3.500V8.500H15',
    check: 'M5 12.500l5 5L20 7', arrow: 'M4 12h15M13 6l6 6-6 6',
  };
  UI.icon = n => g('svg', { viewBox: '0 0 24 24', class: 'icon', 'aria-hidden': 'true' }, g('path', { d: ICON[n] }));

  UI.btn = (cls, props, ...kids) => h('button', { type: 'button', class: cls, ...props }, ...kids);
  // 横に並ぶ切り替え。items: [値, 文字, 短い説明]
  UI.seg = (label, items, now, pick, cls) => h('div', { class: 'seg ' + (cls || ''), role: 'group', 'aria-label': label },
    items.map(([v, text, sub]) => UI.btn('', { 'aria-pressed': String(v === now), 'data-key': label + v, onclick: () => pick(v) }, text, sub && h('small', {}, sub))));

  // ---- チップの絵 ----
  // 位ごとの色：1 白、10 赤、100 青、1000 緑、万 黒、十万 紫、以下くり返し
  const COLORS = [['#ece6d8', '#8d94a5'], ['#c8463f', '#f7ded8'], ['#2f6fc4', '#dcebff'], ['#2d9462', '#dcf7e8'], ['#272a33', '#d9b45b'], ['#7b4fb0', '#efe2ff']];
  const color = UI.chipColor = place => COLORS[place % COLORS.length];

  // 真上から見た1枚
  UI.chipTop = (place, text) => {
    const [c, e] = color(place);
    return g('svg', { viewBox: '0 0 48 48', class: 'chip', 'aria-hidden': 'true' },
      g('circle', { cx: 24, cy: 24, r: 23, fill: c }),
      g('circle', { cx: 24, cy: 24, r: 19.500, fill: 'none', stroke: e, 'stroke-width': 7, 'stroke-dasharray': '8.200 12.220' }),
      g('circle', { cx: 24, cy: 24, r: 15, fill: c, stroke: e, 'stroke-width': 1 }),
      text && g('text', { x: 24, y: 24, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': text.length > 3 ? 11 : 14, 'font-weight': 800, fill: place % 6 === 0 ? '#1b2233' : '#fff' }, text));
  };

  // 横から見た山。数字の各けたがそのまま枚数になる（1,230 → 1000が1枚・100が2枚・10が3枚）
  UI.chipStacks = amount => {
    const digits = (amount < 0n ? -amount : amount).toString(), cols = [];
    for (let i = 0; i < digits.length && i < 7; i++) if (digits[i] !== '0') cols.push([Number(digits[i]), digits.length - 1 - i]);
    const W = 40, w = Math.max(1, cols.length) * W, H = 70;
    const svg = g('svg', { viewBox: `0 0 ${w} ${H}`, preserveAspectRatio: 'xMidYMax meet', class: 'stacks', style: { width: w + 'px' }, 'aria-hidden': 'true' });
    cols.forEach(([n, place], k) => {
      const [c, e] = color(place), x = k * W + W / 2;
      svg.append(g('ellipse', { cx: x + 1, cy: H - 7, rx: 19, ry: 6.500, fill: '#000', opacity: .35 }));
      for (let i = 0; i < n; i++) {
        const y = H - 14 - i * 5, j = ((i * 7 + place * 3) % 5 - 2) * .6; // 少しずれて積まれる
        svg.append(g('path', { d: `M${x + j - 17} ${y}v4.600a17 6 0 0 0 34 0v-4.600Z`, fill: c, stroke: '#0006', 'stroke-width': .7 }),
          ...[-11, 0, 11].map(dx => g('path', { d: `M${x + j + dx - 2.500} ${y + (dx ? 4.300 : 5.700)}h5v4.500h-5Z`, fill: e })),
          g('ellipse', { cx: x + j, cy: y, rx: 17, ry: 6, fill: c, stroke: '#0004', 'stroke-width': .6 }));
        if (i === n - 1) svg.append(g('ellipse', { cx: x + j, cy: y, rx: 14.500, ry: 4.700, fill: 'none', stroke: e, 'stroke-width': 2.200, 'stroke-dasharray': '5 6' }), g('ellipse', { cx: x + j, cy: y, rx: 9.500, ry: 3, fill: 'none', stroke: e, 'stroke-width': .8 }));
      }
    });
    return svg;
  };

  // 長い数字は字を小さくし、それでも長ければ折り返す
  UI.num = (n, { sign, key, cls } = {}) => {
    const text = sign ? CK.fmtSign(n) : CK.fmt(n), len = text.length;
    const size = len <= 7 ? 1 : len <= 9 ? .84 : len <= 11 ? .7 : len <= 14 ? .56 : .46;
    return h('span', { class: `num ${cls || ''}`, style: { '--fit': size }, 'data-num': key, 'data-sign': !!sign }, len > 14 ? text.replace(/,/g, ',\u200B') : text); // 長い数字は、けた区切りの所で折る
  };
  // 真ん中のポットの器。長い数字のときは、チップの絵より数字を優先する
  UI.pot = (n, label, { slim, extra, side } = {}) => h('div', { class: 'pot' + (slim ? ' slim' : '') + (CK.fmt(n).length > 11 ? ' long' : '') + (side ? ' with-side' : ''), 'data-pot': true },
    h('div', { class: 'pot-chips' }, n > 0n ? UI.chipStacks(n) : h('span', { class: 'pot-empty' })),
    h('div', { class: 'pot-text' }, h('span', {}, label), h('b', {}, UI.num(n, { key: 'pot' })), extra), side);
  UI.tone = n => n > 0n ? 'plus' : n < 0n ? 'minus' : 'zero';
})();
