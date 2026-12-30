// ポーカーモードの画面。今やることだけを、下の操作盤に出す。
(function () {
  'use strict';
  const UI = CK.ui, { h, btn } = UI, K = CK.poker, P = CK.people;
  let win = {}, winFor = '';
  UI.resetPoker = () => { win = {}; winFor = ''; };

  const OPEN = ['', 'カードを3枚開いてください', '4枚目のカードを開いてください', '5枚目のカードを開いてください'];
  const card = on => h('i', { class: 'card' + (on ? ' on' : '') });

  const potName = (i, n) => i ? `サイドポット${n > 2 ? i : ''}` : 'メインポット';
  UI.pokerPot = s => {
    const hd = s.hand, total = K.potTotal(hd), pots = K.livePots(s), split = pots.length > 1;
    return [UI.pot(total, split ? 'ポット合計' : hd ? 'メインポット' : 'ポット', {
      side: hd && h('div', { class: 'street' }, h('div', { class: 'cards', 'aria-hidden': 'true' }, [0, 1, 2, 3, 4].map(i => card(i < K.CARDS[hd.street]))), h('strong', {}, K.STREETS[hd.street])),
    }), split && h('ul', { class: 'pots' }, pots.map((p, i) => h('li', { class: i ? '' : 'main-pot' }, h('span', {}, potName(i, pots.length)), h('b', {}, UI.num(p.amount)))))];
  };

  UI.pokerSeats = s => {
    const hd = s.hand, seat = hd || K.seating(s);
    return P.active(s).map(p => {
      const q = hd && hd.p[p.id], turn = hd && hd.turn === p.id, tags = [];
      if (seat && seat.button === p.id) tags.push(h('span', { class: 'tag d' }, 'D'));
      if (seat && seat.sb === p.id && s.set.sb > 0n) tags.push(h('span', { class: 'tag' }, 'SB'));
      if (seat && seat.bb === p.id && s.set.bb > 0n) tags.push(h('span', { class: 'tag' }, 'BB'));
      const state = q ? (q.folded ? 'フォールド' : p.stack === 0n ? 'オールイン' : q.bet > 0n ? `ベット ${CK.fmt(q.bet)}` : q.at !== null ? 'チェック' : '') : p.out ? '休み' : hd ? '次から参加' : p.stack === 0n ? 'チップなし' : '';
      const off = (q && q.folded) || p.out || (hd && !q) || (!hd && p.stack === 0n);
      return btn(`seat${turn ? ' turn' : ''}${off ? ' off' : ''}${q && !q.folded && p.stack === 0n ? ' allin' : ''}`, { 'data-pid': p.id, 'data-key': 'seat' + p.id, 'aria-current': turn ? 'true' : null, onclick: () => person(p.id) },
        h('span', { class: 'seat-top' }, h('span', { class: 'seat-name' }, p.name), tags), h('span', { class: 'seat-num' }, UI.num(p.stack, { key: p.id })), h('span', { class: 'seat-state' }, state));
    });
  };

  const person = id => UI.open(P.name(CK.app.state(), id), () => {
    const s = CK.app.state(), p = s.players.find(x => x.id === id); if (!p) return '';
    const net = K.net(s, p), busy = K.inPlay(s, id);
    return [h('dl', { class: 'facts' }, h('div', {}, h('dt', {}, '手持ち'), h('dd', {}, CK.fmt(p.stack))), h('div', {}, h('dt', {}, '累計支給'), h('dd', {}, CK.fmt(p.buyin))), h('div', {}, h('dt', {}, '純収支'), h('dd', { class: UI.tone(net) }, CK.fmtSign(net)))),
      h('div', { class: 'col' },
        btn('sub', { disabled: busy, onclick: () => UI.openTopUp([id]) }, busy ? '補充は勝負が終わってから' : 'チップを補充する'),
        btn('sub', { disabled: !!s.hand, onclick: () => { UI.close(); UI.run(t => K.setButton(t, id)); } }, '次のディーラーにする'),
        btn('sub', { onclick: () => { UI.close(); UI.run(t => K.setOut(t, id, !p.out)); } }, p.out ? '席に戻る' : '次の勝負から休む'))];
  });

  UI.openTopUp = first => {
    let ids = first || [], amt = CK.app.state().set.initial;
    const fn = s => K.topUp(s, ids, amt);
    UI.open('チップの補充', () => {
      const s = CK.app.state();
      return [h('p', { class: 'note' }, '補充した分は「累計支給」に足され、純収支は変わりません。'),
        h('div', { class: 'picks' }, P.active(s).map(p => { const busy = K.inPlay(s, p.id); return btn('pick', { 'data-key': 'top' + p.id, disabled: busy, 'aria-pressed': String(ids.includes(p.id)), onclick: () => { ids = ids.includes(p.id) ? ids.filter(x => x !== p.id) : [...ids, p.id]; UI.render(); } }, h('strong', {}, p.name), h('small', {}, busy ? '勝負中' : CK.fmt(p.stack))); })),
        UI.amount('1人あたり', amt, v => { amt = v; })];
    }, { foot: () => UI.exec(fn, `${ids.length}人に補充する`, () => UI.preview('この内容で補充しますか？', fn, null, '補充する')) });
  };

  UI.openPokerSet = () => UI.open('チップとブラインドの設定', () => {
    const s = CK.app.state(), x = s.set;
    const row = (key, label, note) => h('li', {}, h('strong', {}, label), h('small', {}, note), btn('mini-amount', { 'data-key': 'set' + key, onclick: () => UI.keypad(label, { value: x[key], error: v => { try { K.setSettings(s, { [key]: v }); } catch (e) { return e.message; } return ''; }, onOk: v => { if (v !== x[key]) UI.run(t => K.setSettings(t, { [key]: v })); } }) }, UI.num(x[key]), h('small', {}, '枚')));
    return [h('ul', { class: 'each big' }, row('initial', '初期チップ', s.no === 0 ? '席にいる全員もそろえて変わります' : 'これから入る人と、新しいゲームに使います'), row('bb', 'ビッグブラインド（BB）', '最低ベットの枚数にもなります'), row('sb', 'スモールブラインド（SB）', 'BB以下にします'), row('ante', 'アンティ', '勝負のたびに全員が出す参加費。0枚なら使いません')),
      s.hand && h('p', { class: 'note' }, 'ブラインドとアンティの変更は、次の勝負から使われます。')];
  });

  const act = (type, to) => UI.run(s => K.act(s, type, to));

  const raise = L => {
    const s = CK.app.state(), pot = K.potTotal(s.hand), word = L.isBet ? 'ベット' : 'レイズ';
    const clamp = v => CK.min(L.maxTo, CK.max(L.minTo, v)), base = L.bet + L.owe; // 相手に並んだところ
    const marks = [['最小', L.minTo], ['半ポット', clamp(base + (pot + L.owe) / 2n)], ['1ポット', clamp(base + pot + L.owe)], ['オールイン', L.maxTo]];
    UI.keypad(L.isBet ? '何枚賭けますか？' : '合計何枚まで上げますか？', {
      value: L.minTo, presets: marks, ok: `${word}する`,
      info: v => `今から ${CK.fmt(v - L.bet)}枚 出す ／ 手元 ${CK.fmt(L.stack)} → ${CK.fmt(L.stack + L.bet - v)}`,
      error: v => { try { K.act(s, 'raise', v); } catch (e) { return e.message; } return ''; }, onOk: v => act('raise', v),
    });
  };

  UI.pokerGuide = s => {
    const hd = s.hand;
    if (!hd) return '名前を押すと、補充・休み・ディーラーを選べます';
    if (hd.phase === 'bet') return `${P.name(s, hd.turn)} さんの番です。下から1つ選んでください`;
    return hd.phase === 'next' ? '全員の枚数がそろいました' : 'カードを見せ合って、勝った人を決めます';
  };

  // 押すと何が起きるかを、名前の下に書く。並びは、左上から順に強気になる
  const choice = (cls, key, title, text, act, off) => btn('act ' + cls, { 'data-key': key, disabled: off, onclick: act }, title, h('small', {}, text));
  const betting = s => {
    const L = K.legal(s), who = P.name(s, L.id), full = CK.fmt;
    return [h('div', { class: 'now' }, h('strong', {}, who), h('span', {}, 'の番'), h('small', {}, L.owe > 0n ? ['続けるには ', h('b', {}, full(L.call)), '枚'] : '0枚のまま続けられます')),
      h('div', { class: 'acts' },
        choice('fold', 'fold', 'フォールド', '降りる', () => act('fold')),
        L.canCheck ? choice('call', 'call', 'チェック', '出さずに次の人へ', () => act('check')) : choice('call', 'call', 'コール', L.callAllIn ? `残り${full(L.call)}枚で続ける` : `${full(L.call)}枚出して続ける`, () => act('call')),
        choice('raise', 'raise', L.isBet ? 'ベット' : 'レイズ', L.canRaise ? (L.isBet ? `賭ける・${full(L.minTo)}枚から` : `合計${full(L.minTo)}枚から上げる`) : '今はできません', () => raise(L), !L.canRaise),
        choice('allin', 'allin', 'オールイン', `手持ち${full(L.stack)}枚を全部`, () => UI.preview(`${who} のオールイン`, t => K.act(t, 'allin'), null, '全部出す'), !L.canAllIn))];
  };

  // 勝者を選ぶ。メインの勝者にサイドの権利があれば、サイドも同じ人になる（あとで変えられる）
  const showdown = s => {
    const hd = s.hand, pots = K.pots(hd), sign = s.no + '/' + s.history.length;
    if (winFor !== sign) { winFor = sign; win = {}; pots.forEach((p, i) => { if (p.ids.length === 1) win[i] = p.ids.slice(); }); }
    const list = () => pots.map((_, i) => win[i] || []), fn = t => K.award(t, list());
    const pick = (i, id) => {
      const now = win[i] || []; win[i] = now.includes(id) ? now.filter(x => x !== id) : [...now, id];
      for (let k = i + 1; k < pots.length; k++) { if (pots[k].ids.length === 1) continue; const same = win[i].filter(x => pots[k].ids.includes(x)); win[k] = same; }
      UI.render();
    };
    const alone = pots.every(p => p.ids.length === 1);
    return [h('div', { class: 'now' }, h('strong', {}, alone ? P.name(s, pots[0].ids[0]) : '勝った人は？'), h('small', {}, alone ? 'ほかの全員が降りました' : hd.street < 3 ? '残りのカードを全部開いてから選ぶ' : '同点なら、2人以上を選ぶ')),
      !alone && pots.map((p, i) => h('div', { class: 'award' }, h('h3', {}, potName(i, pots.length), h('b', {}, CK.fmt(p.amount))),
        h('div', { class: 'picks' }, p.ids.map(id => btn('pick', { 'data-key': `win${i}${id}`, 'aria-pressed': String((win[i] || []).includes(id)), onclick: () => pick(i, id) }, h('strong', {}, P.name(s, id))))))),
      UI.exec(fn, `${CK.fmt(K.potTotal(hd))}枚を渡す`, () => UI.preview('この内容で渡しますか？', fn, () => { const e = CK.app.state().history.slice(-1)[0]; UI.toast(e.title); }, '渡す'))];
  };

  const between = s => {
    const seat = K.seating(s), x = s.set, n = id => P.name(s, id);
    if (!seat) return [h('p', { class: 'hint' }, 'チップを持っている人が2人以上になると始められます。'), h('div', { class: 'two' }, btn('sub', { onclick: () => UI.openTopUp() }, '補充する'), btn('main', { onclick: UI.openPeople }, '人を追加する'))];
    return [h('div', { class: 'now' }, h('strong', {}, `${s.no + 1}回目の勝負`), h('small', {}, `ディーラーは ${n(seat.button)}`)),
      h('ul', { class: 'posts' }, x.ante > 0n && h('li', {}, h('span', {}, '参加費'), h('strong', {}, '全員'), h('b', {}, CK.fmt(x.ante))), h('li', {}, h('span', {}, '最初の賭け SB'), h('strong', {}, n(seat.sb)), h('b', {}, CK.fmt(x.sb))), h('li', {}, h('span', {}, '最初の賭け BB'), h('strong', {}, n(seat.bb)), h('b', {}, CK.fmt(x.bb)))),
      h('div', { class: 'who-row' }, h('span', { class: 'hint' }, 'カードを2枚ずつ配ってから始めます'), btn('text', { onclick: UI.openPokerSet }, '枚数を変える')),
      btn('main', { 'data-key': 'exec', onclick: () => UI.run(K.start) }, '勝負を始める')];
  };

  UI.pokerPanel = s => {
    const hd = s.hand; let body;
    if (!hd) return between(s);
    if (hd.phase === 'bet') body = betting(s);
    else if (hd.phase === 'show') body = showdown(s);
    else body = [h('div', { class: 'now' }, h('strong', {}, `次は${K.STREETS[hd.street + 1]}`), h('small', {}, OPEN[hd.street + 1])), btn('main', { 'data-key': 'exec', onclick: () => UI.run(K.next) }, `開いたので、${K.STREETS[hd.street + 1]}へ進む`)];
    return [body, btn('text cancel', { onclick: () => UI.confirm('この勝負を取りやめますか？', '出した枚数を全員に戻します。「取り消し」で続きに戻れます。', '取りやめる', () => UI.run(K.cancel), true) }, 'この勝負を取りやめる')];
  };
})();
