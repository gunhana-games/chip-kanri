// ポーカーモード：実際の手持ちを管理する（ノーリミット）。
// いつでも「全員の手持ち ＋ 今のハンドに出ている枚数 ＝ 累計支給」。手持ちはマイナスにならない。
(function (root) {
  'use strict';
  const CK = root.CK, P = CK.people, max = CK.max, min = CK.min;
  const K = CK.poker = {};

  K.STREETS = ['プリフロップ', 'フロップ', 'ターン', 'リバー'];
  K.CARDS = [0, 3, 4, 5];

  K.create = () => ({
    players: [], nextId: 1, no: 0, button: null, hand: null, history: [],
    set: { initial: 1000n, ante: 0n, sb: 5n, bb: 10n },
  });

  K.potTotal = h => h ? CK.sum(Object.values(h.p).map(x => x.total)) : 0n;
  K.potCenter = h => h ? CK.sum(Object.values(h.p).map(x => x.total - x.bet)) : 0n;

  K.check = s => {
    const have = CK.sum(s.players.map(p => p.stack)) + K.potTotal(s.hand), given = CK.sum(s.players.map(p => p.buyin));
    if (have !== given) throw new Error(`チップの総数がずれています: ${have} / ${given}`);
    if (s.players.some(p => p.stack < 0n)) throw new Error('手持ちがマイナスです');
    if (new Set(s.players.map(p => p.id)).size !== s.players.length) throw new Error('プレイヤーの番号が重なっています');
  };

  const done = (a, b, kind, title, note) => P.log('poker', a, b, kind, title, note);
  K.inPlay = (s, id) => !!(s.hand && s.hand.p[id] && !s.hand.p[id].folded);

  // ---- 人とチップ ----
  K.add = (s, name) => {
    const n = P.cleanName(s, name), id = 'p' + s.nextId, x = s.set.initial;
    const next = { ...s, nextId: s.nextId + 1, players: [...s.players, { id, name: n, stack: x, buyin: x }], button: s.button || id };
    return done(s, next, 'people', `${n} が参加`, `初期チップ ${CK.fmt(x)}枚`);
  };
  K.leave = (s, id) => {
    const p = P.get(s, id);
    if (K.inPlay(s, id)) CK.fail('勝負中の人は削除できません。先にフォールドするか、勝負を終えてください');
    return done(s, P.patch(s, id, { left: true }), 'people', `${p.name} を削除`, `手持ち ${CK.fmt(p.stack)}枚は順位表に残ります`);
  };
  K.setOut = (s, id, out) => done(s, P.patch(s, id, { out }), 'people', `${P.name(s, id)} が${out ? '休み' : '席に戻る'}`);

  K.topUp = (s, ids, x) => {
    if (!ids.length) CK.fail('補充する人を選んでください');
    if (x <= 0n) CK.fail('枚数を入れてください');
    ids.forEach(id => { if (P.get(s, id).left) CK.fail('抜けた人が選ばれています'); if (K.inPlay(s, id)) CK.fail(`${P.name(s, id)} は勝負中です。終わってから補充できます`); });
    const next = { ...s, players: s.players.map(p => ids.includes(p.id) ? { ...p, stack: p.stack + x, buyin: p.buyin + x } : p) };
    return done(s, next, 'topup', `${ids.length === 1 ? P.name(s, ids[0]) : ids.length + '人'}に ${CK.fmt(x)}枚を補充`);
  };

  K.setSettings = (s, change) => {
    const set = { ...s.set, ...change };
    if (Object.values(set).some(v => v < 0n)) CK.fail('枚数がマイナスです');
    if (set.sb > set.bb) CK.fail('スモールブラインドは、ビッグブラインド以下にしてください');
    let next = { ...s, set };
    // まだ1回も始めていなければ、もう席にいる人の初期チップもそろえる
    if (s.no === 0) next.players = s.players.map(p => !p.left && p.stack === p.buyin && p.buyin === s.set.initial ? { ...p, stack: set.initial, buyin: set.initial } : p);
    return done(s, next, 'setting', '設定を変更', `初期 ${CK.fmt(set.initial)} / アンティ ${CK.fmt(set.ante)} / SB ${CK.fmt(set.sb)} / BB ${CK.fmt(set.bb)}`);
  };

  // ---- ハンドの始まり ----
  K.eligible = s => s.players.filter(p => !p.left && !p.out && p.stack > 0n);

  // 次のハンドの席順。order[0] がディーラーの左どなり、最後がディーラー
  K.seating = s => {
    const ok = new Set(K.eligible(s).map(p => p.id)), n = s.players.length;
    if (ok.size < 2) return null;
    let b = Math.max(0, s.players.findIndex(p => p.id === s.button));
    while (!ok.has(s.players[b].id)) b = (b + 1) % n;
    const order = [];
    for (let i = 1; i <= n; i++) { const id = s.players[(b + i) % n].id; if (ok.has(id)) order.push(id); }
    const headsUp = order.length === 2;
    return { order, button: s.players[b].id, sb: headsUp ? order[1] : order[0], bb: headsUp ? order[0] : order[1] };
  };
  K.setButton = (s, id) => {
    if (s.hand) CK.fail('ディーラーは、勝負と勝負の間に変えられます');
    P.get(s, id);
    return { ...s, button: id };
  };

  const copy = s => ({ ...s, players: s.players.map(p => ({ ...p })), hand: s.hand && { ...s.hand, p: Object.fromEntries(Object.entries(s.hand.p).map(([k, v]) => [k, { ...v }])) } });
  const stackOf = (s, id) => s.players.find(p => p.id === id).stack;
  // 手持ちから場へ x 枚（足りなければ全部）
  const put = (s, id, x, isBet) => {
    const pl = s.players.find(p => p.id === id), q = s.hand.p[id], v = min(x, pl.stack);
    pl.stack -= v; q.total += v; if (isBet) q.bet += v;
    return v;
  };

  K.start = s0 => {
    if (s0.hand) CK.fail('もう勝負が始まっています');
    const seat = K.seating(s0);
    if (!seat) CK.fail('チップを持っている人が2人以上必要です');
    const s = copy(s0), { ante, sb, bb } = s.set;
    s.no += 1; s.button = seat.button;
    s.hand = {
      ...seat, street: 0, phase: 'bet', turn: null, cur: bb, unit: max(bb, 1n),
      p: Object.fromEntries(seat.order.map(id => [id, { total: 0n, bet: 0n, folded: false, at: null }])),
    };
    seat.order.forEach(id => put(s, id, ante, false));
    put(s, seat.sb, sb, true); put(s, seat.bb, bb, true);
    const n = seat.order.length, first = bb > 0n ? (seat.order.indexOf(seat.bb) + 1) % n : 0;
    seek(s, first);
    return done(s0, s, 'hand', `${s.no}回目の勝負を開始`, `ディーラー ${P.name(s, seat.button)}`);
  };

  // ---- ベットの順番 ----
  const live = h => h.order.filter(id => !h.p[id].folded);
  const canAct = s => live(s.hand).filter(id => stackOf(s, id) > 0n);

  // order[from] から順に、まだ行動が必要な人を探す。いなければ、この回は終わり
  const seek = (s, from) => {
    const h = s.hand, alive = live(h), able = canAct(s);
    h.turn = null;
    if (alive.length > 1) {
      for (let i = 0; i < h.order.length; i++) {
        const id = h.order[(from + i) % h.order.length], q = h.p[id];
        if (!able.includes(id)) continue;
        // 動けるのが自分だけなら、ほかの人が実際に出した分に足りていれば行動は不要
        const need = able.length === 1
          ? q.bet < alive.filter(x => x !== id).reduce((m, x) => max(m, h.p[x].bet), 0n)
          : q.at === null || q.bet < h.cur;
        if (need) { h.turn = id; h.phase = 'bet'; return; }
      }
    }
    refund(s);
    h.phase = alive.length === 1 || canAct(s).length <= 1 || h.street === 3 ? 'show' : 'next';
  };

  // だれも受けていない分（いちばん多く出した人の、2番目との差）を返す
  const refund = s => {
    const h = s.hand, ids = h.order.slice().sort((a, b) => h.p[a].total > h.p[b].total ? -1 : h.p[a].total < h.p[b].total ? 1 : 0);
    const top = h.p[ids[0]], over = top.total - h.p[ids[1]].total;
    if (over > 0n && !top.folded) {
      top.total -= over; top.bet = max(0n, top.bet - over);
      s.players.find(p => p.id === ids[0]).stack += over;
      h.back = { id: ids[0], amount: over };
    }
  };

  // いまの番の人ができること
  K.legal = s => {
    const h = s.hand;
    if (!h || h.phase !== 'bet') return null;
    const id = h.turn, q = h.p[id], stack = stackOf(s, id);
    const owe = max(0n, h.cur - q.bet), maxTo = q.bet + stack;
    const others = canAct(s).some(x => x !== id);
    // レイズの最小は、今のベットの2倍（まだベットがなければ最低ベット）
    const minOver = cur => max(cur * 2n, h.unit);
    // 1回行動したあとは、そのときの最小に届くレイズがあったときだけ、もう一度レイズできる
    const open = q.at === null || h.cur >= minOver(q.at);
    const canRaise = others && open && stack > owe;
    return {
      id, stack, owe, bet: q.bet, isBet: h.cur === 0n,
      canCheck: owe === 0n, canCall: owe > 0n, call: min(owe, stack), callAllIn: owe > 0n && stack <= owe,
      canRaise, minTo: min(minOver(h.cur), maxTo), maxTo, canAllIn: stack <= owe || canRaise,
    };
  };

  // type: 'fold' | 'check' | 'call' | 'raise'（to＝この回に出す合計。最初のベットも同じ）| 'allin'
  K.act = (s0, type, to) => {
    const L = K.legal(s0) || CK.fail('いまは操作できません');
    const s = copy(s0), h = s.hand, id = h.turn, q = h.p[id], who = P.name(s, id);
    delete h.back;
    if (type === 'allin') {
      if (!L.canAllIn) CK.fail('いまはレイズできません。コールかフォールドを選んでください');
      if (L.stack <= L.owe) type = 'call'; else { type = 'raise'; to = L.maxTo; }
    }
    let title;
    if (type === 'fold') { q.folded = true; title = `${who} フォールド`; }
    else if (type === 'check') {
      if (!L.canCheck) CK.fail(`チェックできません。コールには ${CK.fmt(L.owe)}枚 必要です`);
      title = `${who} チェック`;
    } else if (type === 'call') {
      if (!L.canCall) CK.fail('コールする枚数がありません');
      const v = put(s, id, L.owe, true); title = `${who} コール ${CK.fmt(v)}`;
    } else if (type === 'raise') {
      if (!L.canRaise) CK.fail('いまはレイズできません');
      if (typeof to !== 'bigint') CK.fail('枚数を入れてください');
      if (to > L.maxTo) CK.fail(`手持ちより多いです（最大 ${CK.fmt(L.maxTo)}枚）`);
      if (to < L.minTo) CK.fail(`最低 ${CK.fmt(L.minTo)}枚 からです`);
      put(s, id, to - q.bet, true);
      h.cur = max(h.cur, to);
      title = `${who} ${L.isBet ? 'ベット' : 'レイズ'} ${CK.fmt(to)}`;
    } else CK.fail('知らない操作です');
    if (stackOf(s, id) === 0n && type !== 'fold' && type !== 'check') title += '（オールイン）';
    q.at = h.cur;
    seek(s, (h.order.indexOf(id) + 1) % h.order.length);
    return done(s0, s, 'act', title, h.back ? `受ける人のいない ${CK.fmt(h.back.amount)}枚は ${P.name(s, h.back.id)} に戻した` : '');
  };

  K.next = s0 => {
    if (!s0.hand || s0.hand.phase !== 'next') CK.fail('まだ次へ進めません');
    const s = copy(s0), h = s.hand;
    delete h.back;
    h.street += 1; h.cur = 0n;
    h.order.forEach(id => { h.p[id].bet = 0n; h.p[id].at = null; });
    seek(s, 0);
    return done(s0, s, 'street', K.STREETS[h.street]);
  };

  // ---- ポットと勝敗 ----
  // メインポットとサイドポット。[{amount, ids:もらう権利のある人}]
  // 前に出した枚数は、全員の枚数がそろうまでポットに入らない
  K.front = (h, id) => h && h.phase === 'bet' && h.p[id] ? h.p[id].bet : 0n;
  K.potNow = h => h && h.phase === 'bet' ? K.potCenter(h) : K.potTotal(h);

  // 今ポットに入っている分の内訳。前の回までにオールインした人の枚数のところで分ける
  K.livePots = s => {
    const h = s.hand;
    if (!h) return [];
    if (h.phase !== 'bet') return K.pots(h);
    const alive = live(h), able = canAct(s), all = Object.values(h.p), inside = q => q.total - q.bet;
    const caps = [...new Set(alive.filter(id => !able.includes(id)).map(id => inside(h.p[id])))].sort((a, b) => a < b ? -1 : 1);
    let low = 0n;
    const pots = caps.map(lv => {
      const amount = CK.sum(all.map(q => max(0n, min(inside(q), lv) - low)));
      low = lv;
      return { amount, ids: alive.filter(id => able.includes(id) || inside(h.p[id]) >= lv) };
    });
    pots.push({ amount: CK.sum(all.map(q => max(0n, inside(q) - low))), ids: able });
    return pots.filter(p => p.amount > 0n);
  };

  K.pots = h => {
    const alive = live(h), all = Object.values(h.p);
    const levels = [...new Set(alive.map(id => h.p[id].total))].sort((a, b) => a < b ? -1 : 1).filter(x => x > 0n);
    let low = 0n;
    const pots = levels.map(lv => {
      const amount = CK.sum(all.map(q => max(0n, min(q.total, lv) - low)));
      low = lv;
      return { amount, ids: alive.filter(id => h.p[id].total >= lv) };
    });
    // 降りた人のほうが多く出していた分は、最後のポットへ
    const rest = CK.sum(all.map(q => max(0n, q.total - low)));
    if (rest > 0n && pots.length) pots[pots.length - 1].amount += rest;
    return pots;
  };

  // winners[i] ＝ i 番目のポットの勝者（複数なら同点）。端数はディーラーの左どなりに近い人から
  K.award = (s0, winners) => {
    const h0 = s0.hand;
    if (!h0 || h0.phase !== 'show') CK.fail('まだ勝者を決められません');
    const s = copy(s0), pots = K.pots(h0), names = new Set();
    pots.forEach((pot, i) => {
      const w = h0.order.filter(id => (winners[i] || []).includes(id));
      const label = pots.length === 1 ? 'ポット' : i ? `サイドポット${pots.length > 2 ? i : ''}` : 'メインポット';
      if (!w.length) CK.fail(`${label}の勝者を選んでください`);
      if (w.length !== winners[i].length || w.some(id => !pot.ids.includes(id))) CK.fail(`${label}をもらえない人が選ばれています`);
      CK.splitEven(pot.amount, w.length).forEach((v, k) => { s.players.find(p => p.id === w[k]).stack += v; names.add(P.name(s, w[k])); });
    });
    s.hand = null; s.button = nextSeat(s, h0.button);
    return done(s0, s, 'award', `${[...names].join('・')} の勝ち`, `ポット ${CK.fmt(K.potTotal(h0))}枚`);
  };
  const nextSeat = (s, id) => {
    const n = s.players.length, b = s.players.findIndex(p => p.id === id);
    for (let i = 1; i <= n; i++) { const p = s.players[(b + i) % n]; if (!p.left && !p.out && p.stack > 0n) return p.id; }
    return id;
  };

  K.cancel = s0 => {
    if (!s0.hand) CK.fail('進行中の勝負がありません');
    const s = copy(s0);
    s.players.forEach(p => { const q = s.hand.p[p.id]; if (q) p.stack += q.total; });
    s.hand = null;
    return done(s0, s, 'hand', `${s.no}回目の勝負を取りやめ`, '出した枚数を全員に戻した');
  };

  K.newGame = s => {
    const players = P.active(s).map(p => ({ id: p.id, name: p.name, stack: s.set.initial, buyin: s.set.initial }));
    return { ...s, no: 0, hand: null, history: [], players, button: players.length ? players[0].id : null };
  };

  // 純収支 ＝ 手持ち（場に出している分も含む）− 累計支給
  K.net = (s, p) => p.stack + (s.hand && s.hand.p[p.id] ? s.hand.p[p.id].total : 0n) - p.buyin;
  K.ranking = s => CK.rankRows(s.players.filter(p => !p.left || p.buyin > 0n).map(p => ({ p, net: K.net(s, p) })));
})(typeof globalThis !== 'undefined' ? globalThis : this);
