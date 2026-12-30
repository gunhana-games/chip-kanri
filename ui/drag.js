// 指やマウスで物をずらして、並びを変える動き。並びの計算はしない（どこへ置いたかを知らせるだけ）。
(function () {
  'use strict';
  const UI = CK.ui, calm = matchMedia('(prefers-reduced-motion: reduce)'), SLOP = 6;

  // 並びが変わったとき、前の場所から新しい場所へすべらせる。el には data-pid が付いている
  UI.slide = (sel, change) => {
    const old = new Map([...document.querySelectorAll(sel)].map(el => { const r = el.getBoundingClientRect(); return [el.dataset.pid, [r.left, r.top]]; }));
    change();
    if (calm.matches) return;
    document.querySelectorAll(sel).forEach(el => {
      const a = old.get(el.dataset.pid), r = el.getBoundingClientRect(); if (!a) return;
      const x = a[0] - r.left, y = a[1] - r.top;
      if (Math.abs(x) + Math.abs(y) > 1) el.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2,0,0,1)' });
    });
  };

  // grip：つかむ所、item：動く物、others()：入れかわる相手の一覧
  // list：縦の一覧（間に入れる）。なければ、重ねた相手と入れかえる
  // onDrop(番号)：others() の何番目へ置いたか
  UI.drag = (grip, item, others, onDrop, list) => {
    grip.addEventListener('pointerdown', e => {
      if (e.button || !e.isPrimary) return;
      const all = others(), from = all.indexOf(item), box = item.closest('[data-scroll]'), x0 = e.clientX, y0 = e.clientY, top0 = box ? box.scrollTop : 0;
      const rects = all.map(el => el.getBoundingClientRect()), step = list && all.length > 1 ? rects[1].top - rects[0].top : 0;
      let on = false, to = from, x = x0, y = y0, frame = 0;
      const place = () => {
        const dy = y - y0 + (box ? box.scrollTop - top0 : 0);
        item.style.transform = list ? `translateY(${dy}px)` : `translate(${x - x0}px,${dy}px) scale(1.06)`;
        if (list) {
          to = Math.max(0, Math.min(all.length - 1, from + Math.round(dy / step)));
          all.forEach((el, i) => { if (i !== from) el.style.transform = i > from && i <= to ? `translateY(${-step}px)` : i < from && i >= to ? `translateY(${step}px)` : ''; });
        } else {
          const s = box ? box.scrollTop - top0 : 0;
          to = rects.findIndex((r, i) => i !== from && x >= r.left - 8 && x <= r.right + 8 && y + s >= r.top - 8 && y + s <= r.bottom + 8);
          all.forEach((el, i) => el.classList.toggle('drop', i === to));
        }
      };
      // 端まで持っていくと、一覧も動く
      const edge = () => {
        if (box) { const r = box.getBoundingClientRect(), v = y < r.top + 40 ? -7 : y > r.bottom - 40 ? 7 : 0; if (v) { box.scrollTop += v; place(); } }
        frame = requestAnimationFrame(edge);
      };
      const move = ev => {
        if (ev.pointerId !== e.pointerId) return;
        x = ev.clientX; y = ev.clientY;
        if (!on) {
          if (Math.hypot(x - x0, y - y0) < SLOP) return;
          on = true; item.classList.add('dragging'); all.forEach(el => el.classList.add('sorting')); frame = requestAnimationFrame(edge);
        }
        place();
      };
      const end = ev => {
        if (ev.pointerId !== e.pointerId) return;
        removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); cancelAnimationFrame(frame);
        if (!on) return;
        // ずらした直後の「押した」は無視する
        const stop = c => { c.stopPropagation(); c.preventDefault(); };
        addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => removeEventListener('click', stop, { capture: true }), 50);
        const ok = ev.type === 'pointerup' && to >= 0 && to !== from && item.isConnected;
        if (ok) onDrop(to);
        all.forEach(el => { el.style.transform = ''; el.classList.remove('dragging', 'sorting', 'drop'); });
      };
      addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
    });
  };
})();
