// チップが飛ぶ動きと、数字が変わっていく動き。計算はしない（終わった結果を受け取って見せるだけ）。
(function () {
  'use strict';
  const UI = CK.ui, calm = matchMedia('(prefers-reduced-motion: reduce)');
  const FLY = 460, STEP = 45;

  const center = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const spot = id => {
    const el = document.querySelector(id === 'pot' ? '[data-pot]' : id.startsWith('front:') ? `[data-front="${id.slice(6)}"]` : `[data-pid="${id}"]`);
    if (!el) return null;
    const [x, y] = center(el), box = document.querySelector('.seats');
    if (id === 'pot' || id.startsWith('front:') || !box) return [x, y];
    const b = box.getBoundingClientRect(); // 画面外の人は、一覧の端から出す
    return [x, Math.min(b.bottom - 8, Math.max(b.top + 8, y))];
  };

  UI.snapshot = () => {
    const m = new Map([...document.querySelectorAll('[data-num]')].map(el => [el.dataset.num, el.textContent]));
    m.fronts = new Map([...document.querySelectorAll('[data-front]')].map(el => [el.dataset.front, { at: center(el), n: BigInt(el.textContent.replace(/[^0-9]/g, '')) }])); // 前に出ていた枚数と場所
    return m;
  };

  const roll = (el, from, to) => {
    if (from === to) return;
    const parse = t => BigInt(t.replace(/[,+±\u200B]/g, '').replace('−', '-'));
    const a = parse(from), b = parse(to), put = n => { el.textContent = el.dataset.sign !== undefined ? CK.fmtSign(n) : CK.fmt(n); };
    const t0 = performance.now(), wait = FLY * .55, len = 380;
    el.textContent = from;
    const step = t => {
      const k = Math.min(1, Math.max(0, (t - t0 - wait) / len));
      if (k >= 1) { el.textContent = to; return; }
      put(a + (b - a) * BigInt(Math.round((1 - (1 - k) ** 3) * 1000)) / 1000n);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    setTimeout(() => { el.textContent = to; }, wait + len + 120); // 裏に回っても正しい数で終わる
  };

  // diff: {ch:[[id, 増減]], pot} 、old: 変わる前の数字
  UI.animate = (diff, old) => {
    if (calm.matches || !diff) return;
    document.querySelectorAll('.table [data-num]').forEach(el => { const f = old.get(el.dataset.num); if (f !== undefined) roll(el, f, el.textContent); });
    let list = [...diff.ch, ['pot', diff.pot]];
    const now = new Set([...document.querySelectorAll('[data-front]')].map(el => el.dataset.front)), gone = [...old.fronts].filter(([id]) => !now.has(id));
    // 出したばかりの枚数は、その人の前へ。前にあった枚数が消えたら（全員そろった）、ポットへ
    const paid = diff.ch.filter(c => c[1] < 0n);
    if (now.size && paid.length) { paid.forEach(c => { fly(c, [now.has(c[0]) ? 'front:' + c[0] : 'pot', -c[1]], 1); }); list = []; }
    const hand = CK.app.state('poker').hand;
    if (gone.length && hand && hand.phase !== 'bet') { gone.forEach(([id, f], i) => fly([id, -f.n], ['pot', f.n], 1, i, f.at)); }
    const from = list.filter(c => c[1] < 0n), to = list.filter(c => c[1] > 0n);
    if (!from.length || !to.length) return;
    const pairs = [], n = Math.max(from.length, to.length);
    for (let i = 0; i < n && i < 16; i++) pairs.push([from[i % from.length], to[i % to.length]]);
    const each = Math.max(1, Math.min(5, Math.floor(28 / pairs.length)));
    pairs.forEach(([f, t], i) => fly(f, t, each, i));
    to.forEach(([id]) => {
      const el = document.querySelector(id === 'pot' ? '[data-pot]' : `[data-pid="${id}"]`);
      if (el) el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.035)' }, { transform: 'scale(1)' }], { duration: 220, delay: FLY * .9 });
    });
  };

  // チップを each 枚、f から t へ飛ばす。start があれば、そこから
  function fly(f, t, each, i = 0, start) {
      const a = start || spot(f[0]), b = spot(t[0]);
      if (!a || !b) return;
      const amount = f[0] === 'pot' ? t[1] : -f[1], place = amount.toString().length - 1;
      for (let k = 0; k < each; k++) {
        const el = UI.h('div', { class: 'fly' }, UI.chipTop(k % 2 && place ? place - 1 : place));
        const j = (k - (each - 1) / 2) * 7, mid = [(a[0] + b[0]) / 2 + j * 2, Math.min(a[1], b[1]) - 26 + (Math.abs(a[1] - b[1])) * .3];
        document.body.append(el);
        const at = (p, s) => `translate(${p[0] - 14}px,${p[1] - 14}px) scale(${s})`;
        const an = el.animate([{ transform: at(a, .7), opacity: 0 }, { transform: at(a, 1), opacity: 1, offset: .08 }, { transform: at(mid, 1.15), offset: .5 }, { transform: at([b[0] + j, b[1]], .8), opacity: 1, offset: .94 }, { transform: at([b[0] + j, b[1]], .6), opacity: 0 }],
          { duration: FLY, delay: k * STEP + i * 12, easing: 'cubic-bezier(.3,.1,.3,1)', fill: 'both' });
        an.onfinish = () => el.remove();
        setTimeout(() => el.remove(), 2500);
      }
  }
})();
