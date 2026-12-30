// 通常モード：全員0枚から始める収支の計算。いつでも「全員の残高 ＋ 中央ポット ＝ 0」。
(function (root) {
  'use strict';
  const CK = root.CK, P = CK.people;
  const N = CK.normal = {};

  N.create = () => ({ players: [], nextId: 1, pot: 0n, history: [] });

  N.check = s => {
    const total = CK.sum(s.players.map(p => p.bal)) + s.pot;
    if (total !== 0n) throw new Error('残高とポットの合計が0ではありません: ' + total);
    if (s.pot < 0n) throw new Error('ポットがマイナスです');
    if (new Set(s.players.map(p => p.id)).size !== s.players.length) throw new Error('プレイヤーの番号が重なっています');
  };

  const done = (a, b, kind, title, note) => P.log('normal', a, b, kind, title, note);

  N.add = (s, name) => {
    const n = P.cleanName(s, name);
    const next = { ...s, nextId: s.nextId + 1, players: [...s.players, { id: 'p' + s.nextId, name: n, bal: 0n }] };
    return done(s, next, 'people', `${n} が参加`);
  };
  N.leave = (s, id) => {
    const p = P.get(s, id);
    return done(s, P.patch(s, id, { left: true }), 'people', `${p.name} を削除`,
      p.bal === 0n ? '' : `残高 ${CK.fmtSign(p.bal)} は順位表に残ります`);
  };

  const uniq = (s, ids, what) => {
    if (!ids.length) CK.fail(`${what}を選んでください`);
    if (new Set(ids).size !== ids.length) CK.fail('同じ人が2回選ばれています');
    ids.forEach(id => { if (P.get(s, id).left) CK.fail('抜けた人が選ばれています'); });
  };
  const positive = (n, msg) => { if (typeof n !== 'bigint' || n <= 0n) CK.fail(msg || '枚数を入れてください'); };

  // changes: [[id, 増減]]、potDelta: ポットの増減
  const apply = (s, changes, potDelta) => {
    const m = new Map();
    changes.forEach(([id, d]) => m.set(id, (m.get(id) || 0n) + d));
    return { ...s, pot: s.pot + potDelta, players: s.players.map(p => m.has(p.id) ? { ...p, bal: p.bal + m.get(p.id) } : p) };
  };

  // 集める：ids の全員から per 枚ずつポットへ
  N.collect = (s, ids, per) => {
    uniq(s, ids, '集める人'); positive(per);
    const next = apply(s, ids.map(id => [id, -per]), per * BigInt(ids.length));
    return done(s, next, 'collect', `${ids.length}人から ${CK.fmt(per)}枚ずつ集めた`);
  };

  // ---- チーム戦。p.team はチームの番号（1＝A）。なければ、どこにも入っていない ----
  N.TEAMS = ['A', 'B', 'C', 'D', 'E', 'F'];
  N.setTeam = (s, id, team) => {
    P.get(s, id);
    if (team !== null && !(Number.isInteger(team) && team >= 1 && team <= N.TEAMS.length)) CK.fail('そのチームはありません');
    return { ...s, players: s.players.map(p => { if (p.id !== id) return p; const { team: _, ...q } = p; return team ? { ...q, team } : q; }) };
  };
  N.teams = s => N.TEAMS.map((x, i) => ({ team: i + 1, name: 'チーム' + x, ids: P.active(s).filter(p => p.team === i + 1).map(p => p.id) })).filter(t => t.ids.length);
  // 選んだチームから per 枚ずつ。チームの中では人数で等分する（端数は並びの上の人から）
  N.teamCollect = (s, teams, per) => {
    const list = N.teams(s).filter(t => teams.includes(t.team));
    if (N.teams(s).length < 2) CK.fail('2つ以上のチームに分けてください');
    if (!list.length) CK.fail('集めるチームを選んでください');
    positive(per);
    const ch = list.flatMap(t => CK.splitEven(per, t.ids.length).map((x, i) => [t.ids[i], -x]));
    return done(s, apply(s, ch, per * BigInt(list.length)), 'collect', `${list.length}チームから ${CK.fmt(per)}枚ずつ集めた`);
  };
  // 勝ったチームがポットを全部もらい、チームの中で等分する
  N.teamWin = (s, team) => {
    if (s.pot === 0n) CK.fail('ポットが空です');
    const t = N.teams(s).find(x => x.team === team) || CK.fail('勝ったチームを選んでください');
    return done(s, apply(s, CK.splitEven(s.pot, t.ids.length).map((x, i) => [t.ids[i], x]), -s.pot), 'payout', `${t.name} の勝ち`);
  };

  // 順位の比で分ける。mults[0] が1位の倍率。足りない順位は0倍
  N.rankShares = (total, count, mults) => {
    const w = CK.ratios(Array.from({ length: count }, (_, i) => mults[i] === undefined ? '0' : mults[i]));
    // きりのよい枚数にそろえる。100枚単位 → だめなら10枚単位 → 1枚単位。
    // 合計が割り切れない・もらえるはずの順位が0枚になる・上下の順位が並んでしまうときは、細かい単位へ
    for (const unit of [100n, 10n]) {
      if (total % unit !== 0n) continue;
      const a = CK.splitWeighted(total / unit, w);
      if (w.every((x, i) => (x === 0n || a[i] > 0n) && w.every((y, j) => x <= y || a[i] > a[j]))) return a.map(x => x * unit);
    }
    return CK.splitWeighted(total, w);
  };
  // 今のポットに賭けた人と枚数。ポットが空になったところから数え直す
  N.round = s => {
    let pot = 0n, bets = new Map();
    for (const e of s.history) {
      pot += e.pot;
      if (e.kind === 'collect') e.ch.forEach(([id, d]) => bets.set(id, (bets.get(id) || 0n) - d));
      if (pot === 0n) bets = new Map();
    }
    const list = [...bets.values()];
    return { n: list.length, same: list.every(x => x === list[0]) };
  };

  // 人数に合わせた順位別の配当。もらえる順位の分だけの一覧を返す（それより下は0枚）。
  //   最下位は0枚／3人増えるごとに得をする順位が1つ増える／そのすぐ下は掛け金そのまま、次は半分（3人のときは半分なし）
  //   残りは得をする順位で、上ほど多く分ける
  N.autoShares = (total, n) => {
    if (total <= 0n) CK.fail('枚数を入れてください');
    if (n <= 2) return [total];
    const N_ = BigInt(n), top = Math.floor(n / 3), T = BigInt(top), hasHalf = n >= 4;
    const spread = T * (T + 1n) / 2n, extra = 2n * N_ - 3n - 2n * T; // 得をする順位の取り分 ＝ 1倍 ＋ 上乗せ
    const w = Array.from({ length: top }, (_, i) => 2n * spread + extra * BigInt(top - i));
    for (const unit of [100n, 10n, 1n]) {
      if (total % unit !== 0n) continue;
      if (unit > 1n && (total % N_ !== 0n || total / N_ % unit !== 0n)) continue; // 「そのまま」がずれるなら細かい単位へ
      const even = total / N_, half = hasHalf ? even / 2n / unit * unit : 0n;
      const a = [...CK.splitWeighted((total - even - half) / unit, w).map(x => x * unit), even, ...(hasHalf ? [half] : [])];
      if (unit === 1n || a.every((x, i) => x > 0n && (!i || a[i - 1] > x))) return a.filter(x => x > 0n);
    }
  };
  const shares = (kind, total, ids, mults) =>
    kind === 'rank' ? N.rankShares(total, ids.length, mults) : CK.splitEven(total, ids.length);
  const pick = (ids, amounts) => ids.map(id => (amounts && amounts[id]) || 0n);

  // 配当：spec = {kind:'all'|'even'|'rank'|'custom', ids, amount, mults, amounts}
  N.payout = (s, spec) => {
    const { kind, ids } = spec;
    if (s.pot === 0n) CK.fail('ポットが空です');
    uniq(s, ids, kind === 'all' ? '勝った人' : 'もらう人');
    let gets, title;
    if (kind === 'all') {
      if (ids.length !== 1) CK.fail('総取りは1人だけ選んでください');
      gets = [s.pot]; title = `${P.name(s, ids[0])} の総取り`;
    } else if (kind === 'custom') {
      gets = pick(ids, spec.amounts); title = '枚数を決めて配当';
      if (gets.some(g => g < 0n)) CK.fail('枚数がマイナスです');
      positive(CK.sum(gets));
    } else {
      const total = spec.amount === undefined || spec.amount === null ? s.pot : spec.amount;
      positive(total);
      if (kind === 'rank' && spec.auto) {
        const plan = N.autoShares(total, N.round(s).n);
        if (ids.length < plan.length) CK.fail(`あと${plan.length - ids.length}人、${plan.length}位まで選んでください`);
        gets = ids.map((_, i) => plan[i] || 0n);
      } else gets = shares(kind, total, ids, spec.mults);
      title = kind === 'rank' ? '順位別に配当' : `${ids.length}人に均等に配当`;
    }
    const total = CK.sum(gets);
    if (total > s.pot) CK.fail(`ポットより ${CK.fmt(total - s.pot)}枚 多いです`);
    return done(s, apply(s, ids.map((id, i) => [id, gets[i]]), -total), 'payout', title);
  };

  // 自由分配の計算だけ。{pays, gets} を返す（pays[i] は from[i] が払う枚数）
  // spec = {kind:'head'|'even'|'rank'|'custom', from, to, basis:'each'|'total', amount, mults, pays, gets}
  N.freePlan = spec => {
    const { kind, from, to, basis } = spec, f = BigInt(from.length), t = BigInt(to.length);
    if (kind === 'custom') {
      const gets = pick(to, spec.gets), got = CK.sum(gets);
      const pays = basis === 'total' ? CK.splitEven(got, from.length) : pick(from, spec.pays);
      if ([...gets, ...pays].some(x => x < 0n)) CK.fail('枚数がマイナスです');
      positive(CK.sum(pays) + got);
      const d = CK.sum(pays) - got;
      if (d > 0n) CK.fail(`受け取りが ${CK.fmt(d)}枚 足りません`);
      if (d < 0n) CK.fail(`支払いが ${CK.fmt(-d)}枚 足りません`);
      return { pays, gets };
    }
    const x = spec.amount; positive(x);
    if (kind === 'head') {
      // 受け取る人1人につき x 枚。each＝支払う人それぞれが x 枚、total＝支払う人全員で合わせて x 枚
      const total = basis === 'each' ? x * f * t : x * t;
      return { pays: CK.splitEven(total, from.length), gets: to.map(() => basis === 'each' ? x * f : x) };
    }
    const total = basis === 'each' ? x * f : x;
    return { pays: CK.splitEven(total, from.length), gets: shares(kind, total, to, spec.mults) };
  };

  const FREE = { head: '人数分支払い', even: '均等分配', rank: '順位別分配', custom: '完全自由分配' };
  N.free = (s, spec) => {
    uniq(s, spec.from, '支払う人'); uniq(s, spec.to, '受け取る人');
    if (spec.from.some(id => spec.to.includes(id))) CK.fail('支払う人と受け取る人に同じ人がいます');
    const { pays, gets } = N.freePlan(spec);
    const next = apply(s, [...spec.from.map((id, i) => [id, -pays[i]]), ...spec.to.map((id, i) => [id, gets[i]])], 0n);
    return done(s, next, 'free', FREE[spec.kind]);
  };

  // 新しいゲーム：今いる人のまま、全員0枚・記録も空に
  N.newGame = s => ({ ...s, pot: 0n, history: [], players: P.active(s).map(p => ({ ...p, bal: 0n })) });

  // 順位表。同じ枚数は同じ順位
  N.ranking = s => rank(s.players.filter(p => !p.left || p.bal !== 0n).map(p => ({ p, net: p.bal })));
  const rank = CK.rankRows = rows => {
    rows.sort((a, b) => a.net === b.net ? 0 : a.net > b.net ? -1 : 1);
    rows.forEach((r, i) => { r.place = i && rows[i - 1].net === r.net ? rows[i - 1].place : i + 1; });
    return rows;
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
