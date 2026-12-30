// 通常モードの画面。人の選択は、卓の上の名前を直接押して行う。
(function () {
  'use strict';
  const UI = CK.ui, { h, btn, seg } = UI, N = CK.normal;
  let F;
  UI.resetNormal = () => {
    F = {
      tab: null, collect: { by: null, ids: null, teams: null, amt: 0n }, // tab が null のときは、名前と枚数だけの画面
      payout: { kind: null, team: null, ids: [], full: true, amt: 0n, each: {} },
      free: { kind: 'head', role: 'from', from: [], to: [], basis: 'each', amt: 0n, pays: {}, gets: {} },
    };
  };
  UI.resetNormal();

  const people = () => CK.people.active(CK.app.state());
  const name = id => CK.people.name(CK.app.state(), id);
  const collectIds = () => F.collect.ids || people().map(p => p.id);
  const teams = () => N.teams(CK.app.state());
  const byTeam = () => F.collect.by ? F.collect.by === 'team' : teams().length > 1; // チームがあれば、最初からチームごと
  const teamIds = () => F.collect.teams || teams().map(t => t.team);
  const teamOf = id => CK.app.state().players.find(p => p.id === id).team || null;
  const kindNow = () => F.payout.kind && (F.payout.kind !== 'team' || teams().length > 1) ? F.payout.kind : teams().length > 1 ? 'team' : 'all';
  const toggle = (list, id) => list.includes(id) ? list.filter(x => x !== id) : [...list, id];
  const redo = fn => (...a) => { fn(...a); UI.render(); };

  // 抜けた人を選択から外す
  const prune = () => {
    const ok = new Set(people().map(p => p.id)), keep = l => l.filter(id => ok.has(id));
    if (F.collect.ids) F.collect.ids = keep(F.collect.ids);
    F.payout.ids = keep(F.payout.ids); F.free.from = keep(F.free.from); F.free.to = keep(F.free.to);
  };

  const tap = id => {
    if (!F.tab) return person(id);
    const team = teamOf(id);
    if (F.tab === 'collect' && byTeam()) { if (!team) return UI.toast(`${name(id)} は、まだチームに入っていません`, true); F.collect.teams = toggle(teamIds(), team); }
    else if (F.tab === 'collect') F.collect.ids = toggle(collectIds(), id);
    else if (F.tab === 'payout' && kindNow() === 'team') { if (!team) return UI.toast(`${name(id)} は、まだチームに入っていません`, true); F.payout.team = F.payout.team === team ? null : team; }
    else if (F.tab === 'payout') F.payout.ids = kindNow() === 'all' ? (F.payout.ids[0] === id ? [] : [id]) : toggle(F.payout.ids, id);
    else {
      const f = F.free, mine = f.role, other = mine === 'from' ? 'to' : 'from';
      f[mine] = toggle(f[mine], id); f[other] = f[other].filter(x => x !== id);
    }
    UI.render();
  };
  const mark = id => {
    if (!F.tab) return null;
    if (F.tab === 'collect' && byTeam()) return teamIds().includes(teamOf(id)) ? ['on', '集める'] : null;
    if (F.tab === 'payout' && kindNow() === 'team') return F.payout.team && F.payout.team === teamOf(id) ? ['get', '勝ち'] : null;
    if (F.tab === 'collect') return collectIds().includes(id) ? ['on', '集める'] : null;
    if (F.tab === 'payout') { const i = F.payout.ids.indexOf(id); return i < 0 ? null : ['get', kindNow() === 'rank' ? `${i + 1}位` : kindNow() === 'all' ? '勝ち' : 'もらう']; }
    const a = F.free.from.indexOf(id), b = F.free.to.indexOf(id);
    return a >= 0 ? ['pay', '支払う'] : b >= 0 ? ['get', F.free.kind === 'rank' ? `${b + 1}位` : '受け取る'] : null;
  };

  // 人が少ないうちは、画面いっぱいにカードを広げる。2チームなら左右に向かい合わせる
  const teamHead = t => h('h3', { class: 'team-head t' + t.team }, h('span', {}, t.name), h('small', {}, t.ids.length + '人'));
  UI.normalSeats = s => {
    const list = teams(), all = people(), free = all.filter(p => !p.team);
    const busy = F.tab ? ' busy' : all.length <= 4 && all.every(p => CK.fmtSign(p.bal).length <= 6) ? ' roomy' : '', get = ids => ids.map(id => card(all.find(p => p.id === id)));
    const box = (cls, ...kids) => h('div', { class: `seats ${cls}${busy}`, 'data-scroll': 'seatsnormal' }, kids);
    if (!list.length) return box('grid', all.map(card));
    if (list.length === 2 && !free.length && list.every(t => t.ids.length <= 5)) return box('versus', list.map(t => h('div', { class: 'team-col' }, teamHead(t), get(t.ids))));
    return box('grid grouped', list.map(t => [teamHead(t), get(t.ids)]), free.length > 0 && [h('h3', { class: 'team-head' }, h('span', {}, 'チームなし'), h('small', {}, free.length + '人')), free.map(card)]);
  };
  const card = p => {
    const m = mark(p.id);
    return btn('seat ' + (m ? 'sel ' + m[0] : ''), { 'data-pid': p.id, 'data-key': 'seat' + p.id, 'aria-pressed': String(!!m), onclick: () => tap(p.id) },
      h('span', { class: 'seat-top' }, h('span', { class: 'seat-name' }, p.name), m && h('span', { class: 'tag' }, m[1])),
      h('span', { class: 'seat-num ' + UI.tone(p.bal) }, UI.num(p.bal, { sign: true, key: p.id })));
  };

  // ---- チーム分け ----
  let shown = 2; // 選べるチームの数
  const teamPick = id => {
    const now = teamOf(id), n = Math.max(shown, ...teams().map(t => t.team));
    return h('div', { class: 'team-pick', role: 'group', 'aria-label': `${name(id)} のチーム` }, [null, ...N.TEAMS.slice(0, n).map((_, i) => i + 1)].map(t =>
      btn(t ? 't' + t : '', { 'aria-pressed': String(now === t), 'data-key': `team${id}-${t}`, onclick: () => { if (now !== t) UI.run(s => N.setTeam(s, id, t)); } }, t ? N.TEAMS[t - 1] : 'なし')));
  };
  UI.openTeams = () => UI.open('チーム分け', () => {
    const list = teams(), n = Math.max(shown, ...list.map(t => t.team));
    return [people().length ? h('ul', { class: 'team-list' }, people().map(p => h('li', {}, h('strong', {}, p.name), teamPick(p.id)))) : h('p', { class: 'empty' }, '先にプレイヤーを追加してください。'),
      h('div', { class: 'two' }, btn('sub', { disabled: n >= N.TEAMS.length, onclick: () => { shown = n + 1; UI.render(); } }, 'チームを増やす'),
        btn('sub', { disabled: !list.length, onclick: () => { shown = 2; UI.run(s => s.players.reduce((t, p) => N.setTeam(t, p.id, null), s)); } }, '全員チームなし'))];
  }, { foot: () => btn('main', { 'data-key': 'teamok', onclick: UI.close }, teams().length > 1 ? teams().map(t => `${N.TEAMS[t.team - 1]} ${t.ids.length}人`).join('・') + 'で決定' : '閉じる') });

  // ふだんの画面で名前を押したとき
  const person = id => UI.open(name(id), () => {
    const p = CK.app.state().players.find(x => x.id === id);
    return [h('p', { class: 'person-num ' + UI.tone(p.bal) }, UI.num(p.bal, { sign: true })), h('h3', {}, 'チーム'), teamPick(id), btn('sub', { onclick: () => { UI.closeAll(); UI.openPeople(); } }, '名前を変える・削除する')];
  });
  // チームの中で、1人あたり何枚になるか
  const teamRows = (list, per, sign) => h('ul', { class: 'team-rows' }, list.map(t => { const a = CK.splitEven(per, t.ids.length), same = a[0] === a[a.length - 1]; return h('li', {}, h('span', { class: 'dot t' + t.team }), h('strong', {}, `${t.name}・${t.ids.length}人`), h('span', {}, '1人'), h('b', {}, same ? CK.fmt(a[0]) : `${CK.fmt(a[a.length - 1])}〜${CK.fmt(a[0])}`), h('small', {}, '枚')); }));

  UI.normalPot = s => UI.pot(s.pot, '中央ポット');

  const who = (label, n, all, none) => h('div', { class: 'who-row' }, h('span', {}, label, h('b', {}, n + '人')), btn('text', { onclick: redo(all) }, '全員'), btn('text', { onclick: redo(none) }, '外す'));

  // 人数に合わせた配当の一覧。まだ選んでいない順位も、もらえる枚数を先に見せる
  const planRows = (s, ids, total) => {
    const { n, same } = N.round(s), plan = total > 0n && n ? N.autoShares(total, n) : [], T = BigInt(n);
    const times = x => { const v = x * T * 20n / total; const r = Number((v + 1n) / 2n) / 10; return r === 1 ? 'そのまま' : r === .5 ? '半分' : r + '倍'; };
    return h('div', { class: 'plan' }, n > 0 && h('p', { class: 'hint' }, `${n}人が${same ? '' : '平均'}${CK.fmt(total / T)}枚ずつの勝負。${plan.length + 1}位から下は0枚`),
      h('ol', { class: 'plan-list' }, plan.map((x, i) => h('li', { class: ids[i] ? '' : i === ids.length ? 'next' : 'yet' }, h('span', {}, `${i + 1}位`), h('strong', {}, ids[i] ? name(ids[i]) : i === ids.length ? '← 名前を押す' : '—'), h('small', {}, times(x)), h('b', {}, CK.fmt(x))))));
  };

  // 順位ごとの倍率と、今の計算での枚数
  const rankRows = (ids, total) => {
    const mults = CK.app.doc.mults; let get = null;
    try { get = N.rankShares(total, ids.length, mults); } catch (e) { /* まだ計算できないときは枚数を出さない */ }
    return h('div', { class: 'ranks' }, ids.length ? h('ol', {}, ids.map((id, i) => h('li', {}, h('span', {}, `${i + 1}位`), h('strong', {}, name(id)), h('small', {}, (mults[i] || '0') + '倍'), h('b', {}, get && total > 0n ? CK.fmt(get[i]) : '—')))) : h('p', { class: 'hint' }, '1位の人から順に、名前を押してください'),
      btn('text', { onclick: UI.openMults }, '倍率を変える'));
  };
  const eachRows = (ids, box, empty, cap) => ids.length ? h('ul', { class: 'each' }, ids.map(id => h('li', {}, h('strong', {}, name(id)),
    btn('mini-amount', { 'data-key': 'each' + id, onclick: () => UI.keypad(`${name(id)} の枚数`, { value: box[id] || 0n, presets: cap ? [['残り全部', CK.max(0n, cap - CK.sum(ids.filter(x => x !== id).map(x => box[x] || 0n)))]] : null, onOk: v => { box[id] = v; } }) }, UI.num(box[id] || 0n), h('small', {}, '枚'))))) : h('p', { class: 'hint' }, empty);

  const collectBy = () => h('div', { class: 'by-row' }, seg('集め方', [['solo', '1人ずつ'], ['team', 'チームごと']], byTeam() ? 'team' : 'solo', redo(v => { F.collect.by = v; }), 'thin'), byTeam() && teams().length > 1 && btn('text', { onclick: UI.openTeams }, 'チーム分け'));
  const teamCollect = () => {
    const f = F.collect, pick = teamIds(), list = teams().filter(t => pick.includes(t.team)), fn = s => N.teamCollect(s, pick, f.amt), sum = f.amt * BigInt(list.length);
    if (teams().length < 2) return [collectBy(), h('p', { class: 'hint' }, 'まず、だれがどのチームかを決めます'), btn('main', { 'data-key': 'mkteam', onclick: UI.openTeams }, 'チームに分ける')];
    return [collectBy(), UI.amount('1チームあたり', f.amt, v => { f.amt = v; }), f.amt > 0n && list.length > 0 && teamRows(list, f.amt),
      UI.exec(fn, `合計 ${CK.fmt(sum)}枚を集める`, () => UI.preview('この内容で集めますか？', fn, finish(`${CK.fmt(sum)}枚を集めました`), '集める'))];
  };
  const collect = () => {
    if (byTeam()) return teamCollect();
    const f = F.collect, ids = collectIds(), fn = s => N.collect(s, ids, f.amt);
    return [collectBy(), who('集める人', ids.length, () => { f.ids = null; }, () => { f.ids = []; }),
      UI.amount('1人あたり', f.amt, v => { f.amt = v; }),
      UI.exec(fn, `合計 ${CK.fmt(f.amt * BigInt(ids.length))}枚を集める`, () => UI.preview('この内容で集めますか？', fn, finish(`${CK.fmt(f.amt * BigInt(ids.length))}枚を集めました`), '集める'))];
  };

  const payout = s => {
    const f = F.payout, kind = kindNow(), list = teams();
    const kinds = seg('配り方', [list.length > 1 && ['team', 'チーム', '中で等分'], ['all', '総取り', '1人が全部'], ['even', '均等', '同じ枚数'], ['rank', '順位別', '順位で差'], ['custom', '個別', '1人ずつ']].filter(Boolean), kind, redo(v => { if (v === 'all') f.ids = f.ids.slice(0, 1); f.kind = v; }), list.length > 1 ? 'five' : '');
    if (kind === 'team') {
      const fn = st => N.teamWin(st, f.team), won = list.filter(t => t.team === f.team);
      return [kinds, s.pot > 0n && teamRows(won.length ? won : list, s.pot),
        UI.exec(fn, `${won.length ? won[0].name : ''}に ${CK.fmt(s.pot)}枚を配当する`, () => UI.preview('この内容で配当しますか？', fn, finish('配当しました', () => { f.team = null; }), '配当する'))];
    }
    const total = f.full ? s.pot : f.amt, spec = { kind, ids: f.ids, amount: total, mults: CK.app.doc.mults, auto: CK.app.doc.rankAuto, amounts: f.each }, fn = st => N.payout(st, spec);
    const all = () => { f.ids = people().map(p => p.id); }, none = () => { f.ids = []; };
    return [kinds,
      kind !== 'all' && kind !== 'rank' && who('もらう人', f.ids.length, all, none),
      (kind === 'even' || kind === 'rank') && !f.full && UI.amount('配る合計', f.amt, v => { f.amt = v; }, s.pot),
      kind === 'rank' && s.pot > 0n && (CK.app.doc.rankAuto ? planRows(s, f.ids, total) : rankRows(f.ids, total)),
      s.pot > 0n && (kind === 'even' || kind === 'rank') && h('div', { class: 'who-row links' }, btn('text', { onclick: redo(() => { f.full = !f.full; f.amt = 0n; }) }, f.full ? '一部だけ配る' : 'ポットを全部配る'),
        kind === 'rank' && [btn('text', { onclick: () => { CK.app.setRankAuto(!CK.app.doc.rankAuto); UI.render(); } }, CK.app.doc.rankAuto ? '倍率を自分で決める' : '人数に合わせて自動'), btn('text', { disabled: !f.ids.length, onclick: redo(none) }, '選び直す')]),
      kind === 'custom' && eachRows(f.ids, f.each, 'もらう人の名前を押してください', s.pot),
      UI.exec(fn, `${CK.fmt(kind === 'custom' ? CK.sum(f.ids.map(id => f.each[id] || 0n)) : kind === 'all' ? s.pot : total)}枚を配当する`, () => UI.preview('この内容で配当しますか？', fn, finish('配当しました', () => { f.ids = []; f.each = {}; }), '配当する'))];
  };

  const LABEL = {
    head: { each: '支払う人それぞれが、1人につき', total: '支払う人全員で、1人につき' },
    even: { each: '支払う人1人あたり', total: '支払う人全員の合計' },
  };
  LABEL.rank = LABEL.even;
  const free = () => {
    const f = F.free, spec = { kind: f.kind, from: f.from, to: f.to, basis: f.basis, amount: f.amt, mults: CK.app.doc.mults, pays: f.pays, gets: f.gets }, fn = s => N.free(s, spec);
    let sum = 0n; try { sum = CK.sum(N.freePlan(spec).gets); } catch (e) { /* 未入力 */ }
    const set = (key, other) => [() => { f[key] = people().map(p => p.id).filter(id => !f[other].includes(id)); }, () => { f[key] = []; }];
    const basis = seg('枚数の決め方', f.kind === 'custom' ? [['each', '支払いも1人ずつ'], ['total', '支払いは等分']] : [['each', '1人あたり'], ['total', '全員の合計']], f.basis, redo(v => { f.basis = v; }), 'thin');
    const [all, none] = f.role === 'from' ? set('from', 'to') : set('to', 'from');
    return [seg('分け方', [['head', '人数分', '相手ごとに'], ['even', '均等', '等しく分ける'], ['rank', '順位別', '順位で差'], ['custom', '自由', '1人ずつ']], f.kind, redo(v => { f.kind = v; })),
      h('div', { class: 'who-row roles' }, seg('選ぶ相手', [['from', `支払う ${f.from.length}人`], ['to', `受け取る ${f.to.length}人`]], f.role, redo(v => { f.role = v; }), 'role'), btn('text', { onclick: redo(all) }, f.from.length + f.to.length ? '残り全員' : '全員'), btn('text', { onclick: redo(none) }, '外す')),
      f.kind === 'custom' && basis,
      f.kind !== 'custom' ? UI.amount(LABEL[f.kind][f.basis], f.amt, v => { f.amt = v; }, undefined, basis) : [f.basis === 'each' && [h('h3', {}, '支払う枚数'), eachRows(f.from, f.pays, '「支払う」を選び、名前を押してください')], h('h3', {}, '受け取る枚数'), eachRows(f.to, f.gets, '「受け取る」を選び、名前を押してください')],
      f.kind === 'rank' && rankRows(f.to, f.basis === 'each' ? f.amt * BigInt(f.from.length) : f.amt),
      UI.exec(fn, `合計 ${CK.fmt(sum)}枚を動かす`, () => UI.preview('この内容で動かしますか？', fn, finish('チップを動かしました', () => { f.from = []; f.to = []; f.role = 'from'; f.pays = {}; f.gets = {}; }), '実行する'))];
  };

  // 操作盤の題の横に出す、今やること
  const guide = s => {
    if (F.tab === 'collect') return byTeam() ? 'チームを押すと外せます' : '名前を押すと外せます';
    if (F.tab === 'payout') return s.pot === 0n ? '先に「集める」で集めます' : { team: '勝ったチームを押してください', all: '勝った人を押してください', even: 'もらう人を押してください', rank: '1位の人から順に押してください', custom: 'もらう人を押してください' }[kindNow()];
    return F.free.role === 'from' ? '支払う人を押してください' : F.free.kind === 'rank' ? '1位から順に押してください' : '受け取る人を押してください';
  };

  // ふだんは大きなボタン3つだけ。押すと、その操作に要る物だけが出る
  const TITLE = { collect: '集める', payout: '配当', free: '人から人へ' };
  const go = v => redo(() => { F.tab = v; });
  const finish = (text, clean) => () => { if (clean) clean(); F.tab = null; UI.toast(text); };
  UI.normalPanel = s => {
    prune();
    if (!F.tab) {
      const big = (v, sub, key) => btn(key ? 'main' : 'sub', { 'data-key': 'go' + v, onclick: go(v) }, TITLE[v], h('small', {}, sub));
      return h('div', { class: 'home' }, big('collect', '人 → ポット', s.pot === 0n), big('payout', 'ポット → 人', s.pot > 0n), big('free', '直接わたす'));
    }
    return [h('header', { class: 'op' }, h('strong', {}, TITLE[F.tab]), h('span', {}, guide(s)), btn('round', { 'aria-label': 'やめて戻る', 'data-key': 'opclose', onclick: go(null) }, UI.icon('close'))), { collect, payout, free }[F.tab](s)];
  };

  UI.openMults = () => UI.open('順位別の倍率', () => {
    const m = CK.app.doc.mults, set = v => { CK.app.setMults(v); UI.render(); };
    let sample = null; try { sample = N.rankShares(700n, m.length, m); } catch (e) { /* 全部0倍 */ }
    return [h('p', { class: 'note' }, 'この比率で全部を分け、余りが出ないように100枚単位（少ないときは10枚単位）へ自動でそろえます。ここにない順位は配当なしです。'),
      h('ul', { class: 'each big' }, m.map((x, i) => h('li', {}, h('strong', {}, `${i + 1}位`), h('small', {}, sample ? `700枚なら ${CK.fmt(sample[i])}枚` : '配当なし'), btn('mini-amount', { 'data-key': 'mult' + i, onclick: () => UI.keypad(`${i + 1}位の倍率`, { value: x, decimal: true, presets: ['0.5', '1', '1.5', '2', '3'].map(v => ['', v]), onOk: v => set(m.map((y, k) => k === i ? v : y)) }) }, h('span', { class: 'num' }, x), h('small', {}, '倍'))))),
      h('div', { class: 'three' }, btn('sub', { onclick: () => set([...m, '0.25']) }, `${m.length + 1}位を足す`), btn('sub', { disabled: m.length <= 1, onclick: () => set(m.slice(0, -1)) }, `${m.length}位を外す`), btn('sub', { onclick: () => { CK.app.resetMults(); UI.render(); } }, '最初に戻す'))];
  });
})();
