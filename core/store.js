// 保存・取り消し・書き出し・読み込み。モードごとに別々の状態と取り消しの控えを持つ。
(function (root) {
  'use strict';
  const CK = root.CK;
  const KEY = 'chip-kanri-v1', UNDO_MAX = 50;
  const ENGINE = { normal: () => CK.normal, poker: () => CK.poker };
  const DEFAULT_MULTS = ['2', '1', '0.5'];
  const fresh = () => ({
    v: 1, mode: 'normal', mults: DEFAULT_MULTS.slice(), rankAuto: true,
    normal: { state: CK.normal.create(), undo: [] }, poker: { state: CK.poker.create(), undo: [] },
  });

  // storage は localStorage と同じ形の物。テストでは偽物を渡す
  CK.createStore = storage => {
    const store = { doc: fresh(), problem: '' };

    store.load = () => {
      store.problem = '';
      let raw = null;
      try { raw = storage.getItem(KEY); } catch (e) { store.problem = 'このブラウザの設定では保存できません'; }
      if (!raw) { store.doc = fresh(); return; }
      try {
        const d = CK.fromJSON(raw), clean = validate(d);
        ['normal', 'poker'].forEach(m => { clean[m].undo = Array.isArray(d[m].undo) ? d[m].undo : []; });
        store.doc = clean;
      } catch (e) {
        // こわれたデータは捨てずに別名で残す
        try { storage.setItem(KEY + '-broken', raw); } catch (_) { /* 残せなくても続ける */ }
        store.doc = fresh(); store.problem = '保存データを読めなかったので、新しく始めました';
      }
    };

    store.save = () => {
      try { storage.setItem(KEY, CK.toJSON(store.doc)); store.problem = ''; return; } catch (e) { /* 下で軽くして、もう一度 */ }
      try {
        const light = m => ({ state: store.doc[m].state, undo: store.doc[m].undo.slice(-3) });
        storage.setItem(KEY, CK.toJSON({ ...store.doc, normal: light('normal'), poker: light('poker') })); store.problem = '';
      } catch (e) { store.problem = '保存できませんでした。「データ」から書き出しておいてください'; }
    };

    store.state = mode => store.doc[mode || store.doc.mode].state;

    // 状態を進める。整合性の確認に落ちたら、何も変えずに止める
    store.commit = (mode, fn) => {
      const box = store.doc[mode], before = box.state, after = fn(before);
      if (after === before) return null;
      ENGINE[mode]().check(after);
      const { history, ...rest } = before;
      // 記録はふつう末尾に足されるだけなので、控えには長さだけを残す。消える操作のときは丸ごと残す
      const grew = after.history.length >= history.length && (!history.length || after.history[history.length - 1] === history[history.length - 1]);
      const snap = grew ? { rest, len: history.length } : { rest, history };
      store.doc = { ...store.doc, [mode]: { state: after, undo: [...box.undo, snap].slice(-UNDO_MAX) } };
      store.save();
      return CK.diff(mode, before, after);
    };

    store.canUndo = mode => store.doc[mode].undo.length > 0;
    store.undo = mode => {
      const box = store.doc[mode], snap = box.undo[box.undo.length - 1];
      if (!snap) return null;
      const state = { ...snap.rest, history: snap.history || box.state.history.slice(0, snap.len) };
      ENGINE[mode]().check(state);
      const diff = CK.diff(mode, box.state, state);
      store.doc = { ...store.doc, [mode]: { state, undo: box.undo.slice(0, -1) } };
      store.save();
      return diff;
    };

    store.setMode = mode => { store.doc = { ...store.doc, mode }; store.save(); };
    store.setMults = mults => { CK.ratios(mults); store.doc = { ...store.doc, mults }; store.save(); };
    store.setRankAuto = on => { store.doc = { ...store.doc, rankAuto: on }; store.save(); };
    store.resetMults = () => store.setMults(DEFAULT_MULTS.slice());
    store.resetAll = mode => store.commit(mode, () => ENGINE[mode]().create());

    store.exportText = () => {
      const d = store.doc;
      return CK.toJSON({ app: 'chip-kanri', v: 1, savedAt: new Date().toISOString(), mode: d.mode, mults: d.mults, rankAuto: d.rankAuto, normal: { state: d.normal.state }, poker: { state: d.poker.state } }, 1);
    };
    // 中身を確かめるだけ。問題がなければ、入れかえに使う doc を返す
    store.readImport = text => {
      let d;
      try { d = CK.fromJSON(text); } catch (e) { CK.fail('このファイルは読めません（形式が違います）'); }
      if (!d || d.app !== 'chip-kanri') CK.fail('チップ管理アプリで書き出したファイルではありません');
      try { return validate(d); } catch (e) { CK.fail('ファイルの中身がこわれているため、読み込みませんでした'); }
    };
    store.replace = doc => { store.doc = doc; store.save(); };
    return store;
  };

  // ---- 外から来たデータの確認。知っている項目だけを写し取る ----
  const need = (ok, msg) => { if (!ok) throw new Error('データ不正: ' + msg); };
  const big = (v, neg) => { need(typeof v === 'bigint' && (neg || v >= 0n), '枚数'); return v; };
  const str = v => { need(typeof v === 'string', '文字'); return v.slice(0, 300); };
  const int = v => { need(Number.isSafeInteger(v) && v >= 0, '番号'); return v; };
  const list = v => { need(Array.isArray(v), '一覧'); return v; };

  const entry = e => {
    const o = { t: int(e.t), kind: str(e.kind), title: str(e.title), pot: big(e.pot, true), ch: list(e.ch).map(c => [str(c[0]), big(c[1], true)]) };
    if (e.note) o.note = str(e.note);
    if (e.no) o.no = int(e.no);
    return o;
  };
  const base = (s, person) => {
    const o = { players: list(s.players).map(p => Object.assign({ id: str(p.id), name: str(p.name) }, p.left ? { left: true } : {}, person(p))), nextId: int(s.nextId), history: list(s.history).map(entry) };
    // 次に作る番号が、いる人と重ならないように
    o.players.forEach(p => { const m = /^p(\d+)$/.exec(p.id); need(m && Number(m[1]) < o.nextId, 'プレイヤー番号'); });
    return o;
  };
  const hand = (h, ids) => {
    if (!h) return null;
    const order = list(h.order).map(str), has = x => { need(order.includes(x), '席'); return x; };
    need(order.length >= 2 && new Set(order).size === order.length && order.every(x => ids.has(x)), '席順');
    need(['bet', 'next', 'show'].includes(h.phase) && int(h.street) <= 3, '進行');
    const o = { order, button: has(h.button), sb: has(h.sb), bb: has(h.bb), street: h.street, phase: h.phase, turn: h.phase === 'bet' ? has(h.turn) : null, cur: big(h.cur), unit: big(h.unit), p: {} };
    order.forEach(id => {
      const q = h.p[id];
      o.p[id] = { total: big(q.total), bet: big(q.bet), folded: !!q.folded, at: q.at === null ? null : big(q.at) };
      need(q.bet <= q.total, 'ベット');
    });
    need(order.some(id => !o.p[id].folded) && (!o.turn || !o.p[o.turn].folded), '番');
    if (h.back) o.back = { id: has(h.back.id), amount: big(h.back.amount) };
    return o;
  };
  const validate = d => {
    need(d && d.v === 1, '版');
    const n = d.normal.state, k = d.poker.state;
    const normal = { ...base(n, p => Object.assign({ bal: big(p.bal, true) }, p.team ? { team: (need(int(p.team) <= CK.normal.TEAMS.length, 'チーム'), p.team) } : {})), pot: big(n.pot) };
    const poker = base(k, p => Object.assign({ stack: big(p.stack), buyin: big(p.buyin) }, p.out ? { out: true } : {}));
    const ids = new Set(poker.players.map(p => p.id));
    poker.no = int(k.no); poker.hand = hand(k.hand, ids);
    poker.button = k.button === null ? null : str(k.button);
    need(poker.button === null ? !poker.players.length : ids.has(poker.button), 'ディーラー');
    poker.set = { initial: big(k.set.initial), ante: big(k.set.ante), sb: big(k.set.sb), bb: big(k.set.bb) };
    need(poker.set.sb <= poker.set.bb, 'ブラインド');
    CK.normal.check(normal); CK.poker.check(poker);
    const mults = list(d.mults).map(str); CK.ratios(mults);
    return { v: 1, mode: d.mode === 'poker' ? 'poker' : 'normal', mults, rankAuto: d.rankAuto !== false, normal: { state: normal, undo: [] }, poker: { state: poker, undo: [] } };
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
