// 全体の組み立て。状態が変わるたびに画面を作り直す。
(function () {
  'use strict';
  const UI = CK.ui, { h, btn, icon, seg } = UI;
  const store = CK.app = CK.createStore(window.localStorage), root = document.getElementById('app'), over = document.getElementById('sheets'), toast = document.getElementById('toast');
  let timer;

  UI.resetForms = () => { UI.resetNormal(); UI.resetPoker(); };
  UI.toast = (text, warn) => { clearTimeout(timer); toast.textContent = text; toast.className = 'show' + (warn ? ' warn' : ''); timer = setTimeout(() => { toast.className = ''; }, warn ? 5000 : 2600); };

  UI.hideToast = () => { clearTimeout(timer); toast.className = ''; };

  const show = (diff, old) => { UI.render(); UI.animate(diff, old); if (store.problem) UI.toast(store.problem, true); };
  // 操作を1つ実行する。できない操作なら理由を出して、何も変えない
  UI.run = (fn, after) => {
    const old = UI.snapshot(); let diff;
    try { diff = store.commit(store.doc.mode, fn); } catch (e) {
      if (!(e instanceof CK.Fail)) console.error(e);
      UI.toast(e instanceof CK.Fail ? e.message : '計算が合わなかったため、実行をやめました', true); return false;
    }
    if (after) after();
    show(diff, old); return true;
  };
  const undo = UI.undo = () => {
    const mode = store.doc.mode, h0 = store.state().history, old = UI.snapshot(), diff = store.undo(mode);
    if (!diff) return;
    const h1 = store.state().history, last = h0[h0.length - 1];
    show(diff, old);
    UI.toast(h1.length < h0.length && last ? `取り消しました：${last.title}` : '1つ前に戻しました');
  };

  const empty = mode => h('div', { class: 'welcome' }, UI.chipStacks(mode === 'normal' ? 5432n : 2345n), h('p', {}, mode === 'normal' ? '全員0枚から始めて、勝ち負けの枚数を記録します。' : '実物のカードで遊びながら、チップだけをここで管理します。'), btn('main', { 'data-key': 'first', onclick: UI.openPeople }, 'プレイヤーを追加する'), btn('sub', { onclick: UI.openHelp }, '使い方を見る'), mode === 'poker' && btn('sub', { onclick: UI.openPokerSet }, `初期チップ ${CK.fmt(store.state().set.initial)}枚・ブラインドを変える`));

  const view = () => {
    const mode = store.doc.mode, s = store.state(), any = CK.people.active(s).length > 0, tool = (n, t, f) => btn('tool', { 'data-key': 'tool' + n, onclick: f }, icon(n), h('span', {}, t));
    return [h('header', { class: 'top' }, seg('モード', [['normal', '通常'], ['poker', 'ポーカー']], mode, m => { store.setMode(m); UI.render(); }, 'mode'), btn('undo', { disabled: !store.canUndo(mode), 'data-key': 'undo', onclick: undo }, icon('undo'), '取り消し')),
      h('nav', { class: 'tools', 'aria-label': 'メニュー' }, tool('people', 'プレイヤー', UI.openPeople), mode === 'poker' && tool('plus', '補充', () => UI.openTopUp()), tool('rank', '順位', UI.openRank), tool('log', '履歴', UI.openLog), tool('help', '使い方', UI.openHelp), tool('more', '設定', UI.openMore)),
      any || (s.hand || (mode === 'normal' && s.pot > 0n)) ? [
        h('main', { class: 'table' }, mode === 'normal' ? UI.normalPot(s) : UI.pokerPot(s), h('p', { class: 'guide' }, mode === 'normal' ? UI.normalGuide(s) : UI.pokerGuide(s)), h('div', { class: 'seats', 'data-scroll': 'seats' + mode }, mode === 'normal' ? UI.normalSeats(s) : UI.pokerSeats(s))),
        h('section', { class: 'panel', 'aria-label': '操作', 'data-scroll': 'panel' + mode }, mode === 'normal' ? UI.normalPanel(s) : UI.pokerPanel(s)),
      ] : empty(mode)];
  };

  let turnWas = null;
  UI.render = () => {
    const key = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.key : null, sheets = UI.sheets, mode = store.doc.mode;
    const pos = new Map([...document.querySelectorAll('[data-scroll]')].map(el => [el.dataset.scroll, el.scrollTop]));
    document.documentElement.dataset.mode = mode;
    document.querySelector('meta[name=theme-color]').content = mode === 'normal' ? '#0c1629' : '#06281c';
    root.replaceChildren(...view().flat(Infinity).filter(Boolean)); root.inert = sheets.length > 0;
    over.replaceChildren(...sheets.map(UI.sheetView));
    document.querySelectorAll('[data-scroll]').forEach(el => { const y = pos.get(el.dataset.scroll); if (y) el.scrollTop = y; });
    const top = sheets[sheets.length - 1], opened = top && !top.seen;
    sheets.forEach(s => { s.seen = true; });
    const back = key && document.querySelector(`[data-key="${CSS.escape(key)}"]`);
    if (opened) over.lastElementChild.querySelector('.sheet').focus({ preventScroll: true });
    else if (back && !back.closest('[inert]')) back.focus({ preventScroll: true });
    else if (top) over.lastElementChild.querySelector('.sheet').focus({ preventScroll: true });
    // 番の人が一覧の外にいたら、見える所まで動かす
    const turn = mode === 'poker' && store.state().hand ? store.state().hand.turn : null;
    if (turn && turn !== turnWas) { const el = root.querySelector('.seat.turn'), box = el && el.parentElement; if (el && (el.offsetTop < box.scrollTop || el.offsetTop + el.offsetHeight > box.scrollTop + box.clientHeight)) box.scrollTop = el.offsetTop - 8; }
    turnWas = turn;
  };

  addEventListener('keydown', e => {
    const top = UI.sheets[UI.sheets.length - 1]; if (!top || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') UI.close(); else if (!top.keys || !top.keys(e)) return;
    e.preventDefault();
  });
  // 同じ端末の別の画面で変わったら、合わせる
  addEventListener('storage', e => { if (e.key === 'chip-kanri-v1') { store.load(); UI.closeAll(); UI.resetForms(); UI.render(); } });

  store.load(); UI.render();
  if (store.problem) UI.toast(store.problem, true);

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    // 開いた直後に新しい版が届いたら、そのまま読み直す。遊んでいる途中では読み直さない
    const had = !!navigator.serviceWorker.controller, t0 = Date.now(); let used = false;
    addEventListener('pointerdown', () => { used = true; }, { once: true });
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !used && Date.now() - t0 < 15000) location.reload(); });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => { /* なくても使える */ });
  }
  // 人が入っている間は、画面が勝手に暗くならないようにする（使えない端末では何もしない）
  let lock = null;
  const awake = async () => {
    const want = document.visibilityState === 'visible' && CK.people.active(store.state()).length > 0;
    if (!navigator.wakeLock || !want || (lock && !lock.released)) return;
    try { lock = await navigator.wakeLock.request('screen'); } catch (e) { /* 電池が少ないときなど */ }
  };
  addEventListener('visibilitychange', awake); addEventListener('click', awake);

  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
})();
