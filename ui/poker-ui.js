// ポーカーモードの画面。今やることだけを、下の操作盤に出す。
(function () {
  'use strict';
  const UI = CK.ui, { h, btn } = UI, K = CK.poker, P = CK.people;
  let win = {}, winFor = '';
  let moving = null; // 席替え中に選んでいる人
  UI.resetPoker = () => { win = {}; winFor = ''; moving = null; };
  const swap = (a, b) => UI.slide('.seats .seat', () => UI.run(s => P.swap(s, a, b)));

  const OPEN = ['', 'カードを3枚開いてください', '4枚目のカードを開いてください', '5枚目のカードを開いてください'];
  const card = on => h('i', { class: 'card' + (on ? ' on' : '') });

  const potName = (i, n) => i ? `サイドポット${n > 2 ? i : ''}` : 'メインポット';
  // 席の場所（卓の幅・高さに対する%）。上から時計回り
  const R = 82.5, L_ = 17.5;
  const SPOTS = { 1: [[50, 10]], 2: [[50, 10], [50, 90]], 3: [[50, 10], [R, 80], [L_, 80]], 4: [[L_, 20], [R, 20], [R, 80], [L_, 80]], 5: [[50, 10], [R, 36], [R, 80], [L_, 80], [L_, 36]],
    6: [[L_, 15], [R, 15], [R, 50], [R, 85], [L_, 85], [L_, 50]], 7: [[50, 10], [R, 30], [R, 58], [R, 86], [L_, 86], [L_, 58], [L_, 30]], 8: [[50, 9], [R, 25], [R, 50], [R, 75], [50, 91], [L_, 75], [L_, 50], [L_, 25]] };

  // 前に出した枚数。卓では席のふちに付ける（席の中の字や、まん中の数字とは重ならない）
  const frontChip = (id, n) => h('span', { class: 'front', 'data-front': id }, UI.chipTop(n.toString().length - 1), h('b', {}, UI.num(n, { key: 'front' + id })));

  // 8人までは卓を囲む形。それより多いときや、枚数がとても長いときは、カードの並びにする
  const isRound = s => { const all = P.active(s); return !!SPOTS[all.length] && [K.potTotal(s.hand), ...all.map(p => p.stack)].every(n => CK.fmt(n).length <= 9); };
  UI.pokerTable = s => {
    const hd = s.hand, all = P.active(s), total = K.potNow(hd), pots = K.livePots(s), split = pots.length > 1, spots = SPOTS[all.length];
    const round = isRound(s);
    const label = split ? 'ポット合計' : hd ? 'メインポット' : 'ポット';
    const street = hd && h('div', { class: 'street' }, h('div', { class: 'cards', 'aria-hidden': 'true' }, [0, 1, 2, 3, 4].map(i => card(i < K.CARDS[hd.street]))), h('strong', {}, K.STREETS[hd.street]));
    const parts = split && h('ul', { class: 'pots' }, pots.map((p, i) => h('li', { class: i ? '' : 'main-pot' }, h('span', {}, potName(i, pots.length)), h('b', {}, UI.num(p.amount)))));
    if (!round) return [UI.pot(total, label, { side: street }), parts, h('div', { class: 'seats grid', 'data-scroll': 'seatspoker' }, all.map(p => movable(s, seatOf(s, p), p.id)))];
    return h('div', { class: `seats felt n${all.length}` },
      h('div', { class: 'oval', 'data-pot': true }, !split && total > 0n && UI.chipStacks(total), h('span', {}, label), h('b', {}, UI.num(total, { key: 'pot' })), parts, street, !hd && all.length > 1 && h('small', { class: 'tip' }, '席は指でずらして', h('br'), '入れかえられます')),
      all.map((p, i) => {
        const el = seatOf(s, p), n = K.front(hd, p.id), [x, y] = spots[i], up = y > 60 && (x === 50 || all.length < 6);
        const box = n > 0n ? h('div', { class: `spot${up ? ' up' : ''}` }, el, frontChip(p.id, n)) : el;
        box.style.left = x + '%'; box.style.top = y + '%';
        return movable(s, box, p.id);
      }));
  };

  // 勝負と勝負の間は、席をずらして、重ねた人と入れかえられる。一覧の形では画面の送りとぶつかるので、席替え中だけ
  const movable = (s, el, id) => {
    if (s.hand || (!moving && !SPOTS[P.active(s).length])) return el;
    el.classList.add('movable');
    UI.drag(el, el, () => [...document.querySelectorAll('.seats .seat')], to => { const other = P.active(CK.app.state())[to].id; if (moving) moving = id; swap(id, other); });
    return el;
  };
  const arranging = s => {
    const ids = P.active(s).map(p => p.id); if (!ids.includes(moving)) moving = ids[0];
    const go = d => () => { const i = ids.indexOf(moving); swap(moving, ids[(i + d + ids.length) % ids.length]); }, end = () => { moving = null; UI.render(); };
    return [h('header', { class: 'op' }, h('strong', {}, '席替え'), h('span', {}, '指でずらすか、選んで矢印'), btn('round', { 'aria-label': '席替えを終わる', onclick: end }, UI.icon('close'))),
      h('div', { class: 'two' }, btn('sub icon-btn', { 'data-key': 'mvleft', onclick: go(-1) }, UI.icon('left'), '左回りへ'), btn('sub icon-btn', { 'data-key': 'mvright', onclick: go(1) }, '右回りへ', UI.icon('right'))),
      btn('main', { 'data-key': 'mvok', onclick: end }, 'この席に決める')];
  };

  const seatOf = (s, p) => {
    const hd = s.hand, seat = hd || K.seating(s), q = hd && hd.p[p.id], turn = hd && hd.turn === p.id, tags = [];
    if (seat && seat.button === p.id) tags.push(h('span', { class: 'tag d' }, 'D'));
    if (seat && seat.sb === p.id && s.set.sb > 0n) tags.push(h('span', { class: 'tag' }, 'SB'));
    if (seat && seat.bb === p.id && s.set.bb > 0n) tags.push(h('span', { class: 'tag' }, 'BB'));
    const show = picking(s), can = show && show.pots[show.at].ids.includes(p.id), won = show && (win[show.at] || []).includes(p.id);
    const state = show ? (won ? '勝ち' : can ? '' : q && !q.folded ? '対象外' : '降りた') : turn ? 'この人の番' : q ? (q.folded ? '降りた' : p.stack === 0n ? 'オールイン' : K.front(hd, p.id) > 0n || hd.phase !== 'bet' ? '' : q.at !== null ? 'チェック' : '') : p.out ? '休み' : hd ? '次から参加' : p.stack === 0n ? 'チップなし' : '';
    const off = show ? !can : (q && q.folded) || p.out || (hd && !q) || (!hd && p.stack === 0n);
    const picked = !hd && moving === p.id;
    return btn(`seat${picked ? ' won' : ''}${turn ? ' turn' : ''}${won ? ' won' : ''}${can && !won ? ' can' : ''}${off ? ' off' : ''}${q && !q.folded && p.stack === 0n ? ' allin' : ''}`, { 'data-pid': p.id, 'data-key': 'seat' + p.id, 'aria-current': turn ? 'true' : null, 'aria-pressed': show ? String(!!won) : null, disabled: show && !can, onclick: () => { if (show) show.pick(p.id); else if (moving && !hd) { moving = p.id; UI.render(); } else person(p.id); } },
      h('span', { class: 'seat-top' }, h('span', { class: 'seat-name' }, p.name), tags), h('span', { class: 'seat-num' }, UI.num(p.stack, { key: p.id })), h('span', { class: 'seat-state' }, state), K.front(hd, p.id) > 0n && !isRound(s) && frontChip(p.id, q.bet));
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

  // 押すと何が起きるかを、名前の下に書く。並びは、左上から順に強気になる
  const choice = (cls, key, title, text, act, off) => btn('act ' + cls, { 'data-key': key, disabled: off, onclick: act }, title, h('small', {}, text));
  const betting = s => {
    const L = K.legal(s), who = P.name(s, L.id), full = CK.fmt;
    return [h('div', { class: 'acts' },
        choice('fold', 'fold', 'フォールド', '降りる', () => act('fold')),
        L.canCheck ? choice('call', 'call', 'チェック', '出さずに次の人へ', () => act('check')) : choice('call', 'call', 'コール', L.callAllIn ? `残り${full(L.call)}枚で続ける` : `${full(L.call)}枚出して続ける`, () => act('call')),
        choice('raise', 'raise', L.isBet ? 'ベット' : 'レイズ', L.canRaise ? (L.isBet ? `賭ける・${full(L.minTo)}枚から` : `合計${full(L.minTo)}枚から上げる`) : '今はできません', () => raise(L), !L.canRaise),
        choice('allin', 'allin', 'オールイン', `手持ち${full(L.stack)}枚を全部`, () => UI.preview(`${who} のオールイン`, t => K.act(t, 'allin'), null, '全部出す'), !L.canAllIn))];
  };

  // 勝者を選ぶ。卓の席を押して決める。メインの勝者にサイドの権利があれば、サイドも同じ人になる（あとで変えられる）
  let at = 0;
  const picking = s => {
    const hd = s.hand; if (!hd || hd.phase !== 'show') return null;
    const pots = K.pots(hd), sign = s.no + '/' + s.history.length;
    if (winFor !== sign) { winFor = sign; win = {}; at = 0; pots.forEach((p, i) => { if (p.ids.length === 1) win[i] = p.ids.slice(); }); }
    const pick = id => {
      const now = win[at] || []; win[at] = now.includes(id) ? now.filter(x => x !== id) : [...now, id];
      for (let k = at + 1; k < pots.length; k++) { if (pots[k].ids.length === 1) continue; win[k] = win[at].filter(x => pots[k].ids.includes(x)); }
      UI.render();
    };
    return { pots, at, pick };
  };
  const showdown = s => {
    const hd = s.hand, { pots } = picking(s), fn = t => K.award(t, pots.map((_, i) => win[i] || [])), alone = pots.every(p => p.ids.length === 1);
    return [h('div', { class: 'now' }, h('strong', {}, alone ? `${P.name(s, pots[0].ids[0])} の勝ち` : '勝った人を押してください'), h('small', {}, alone ? 'ほかの全員が降りました' : hd.street < 3 ? '先に、残りのカードを全部開く' : '同点なら2人以上')),
      pots.length > 1 && h('div', { class: 'award-tabs' }, pots.map((p, i) => btn('award', { 'aria-pressed': String(i === at), 'data-key': 'pot' + i, onclick: () => { at = i; UI.render(); } }, h('span', {}, potName(i, pots.length)), h('b', {}, CK.fmt(p.amount)), h('small', {}, (win[i] || []).map(id => P.name(s, id)).join('・') || '勝者をえらぶ')))),
      UI.exec(fn, `${CK.fmt(K.potTotal(hd))}枚を渡す`, () => UI.preview('この内容で渡しますか？', fn, () => { const e = CK.app.state().history.slice(-1)[0]; UI.toast(e.title); }, '渡す'))];
  };

  const between = s => {
    const seat = K.seating(s), x = s.set;
    if (!seat) return [h('p', { class: 'hint' }, 'チップを持っている人が2人以上になると始められます。'), h('div', { class: 'two' }, btn('sub', { onclick: () => UI.openTopUp() }, '補充する'), btn('main', { onclick: UI.openPeople }, '人を追加する'))];
    return [h('div', { class: 'now' }, h('strong', {}, `${s.no + 1}回目の勝負`), h('small', {}, 'カードを2枚ずつ配ってから始めます')),
      h('div', { class: 'who-row' }, h('span', { class: 'blinds' }, [['SB', x.sb], ['BB', x.bb], x.ante > 0n && ['参加費', x.ante]].filter(Boolean).map(([t, n]) => h('span', {}, t, h('b', {}, CK.fmt(n))))), btn('text', { 'data-key': 'arrange', onclick: () => { moving = P.active(s)[0].id; UI.render(); } }, '席替え'), btn('text', { onclick: UI.openPokerSet }, '枚数を変える')),
      btn('main', { 'data-key': 'exec', onclick: () => UI.run(K.start) }, '勝負を始める')];
  };

  UI.pokerPanel = s => {
    const hd = s.hand;
    if (hd) moving = null;
    if (!hd) return moving ? arranging(s) : between(s);
    if (hd.phase === 'bet') return betting(s);
    if (hd.phase === 'show') return showdown(s);
    return [h('div', { class: 'now' }, h('strong', {}, `次は${K.STREETS[hd.street + 1]}`), h('small', {}, OPEN[hd.street + 1])), btn('main', { 'data-key': 'exec', onclick: () => UI.run(K.next) }, `開いたので、${K.STREETS[hd.street + 1]}へ進む`)];
  };
})();
