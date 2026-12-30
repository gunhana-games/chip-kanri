// プレイヤーの出入り。通常・ポーカーの両方で使う。元の状態は書きかえず、新しい状態を返す。
// 抜けた人は left:true で残す（残高ごと消すと、全体の合計がずれるため）。
(function (root) {
  'use strict';
  const CK = root.CK;
  const P = CK.people = {};

  P.active = s => s.players.filter(p => !p.left);
  P.get = (s, id) => s.players.find(p => p.id === id) || CK.fail('プレイヤーが見つかりません');
  P.name = (s, id) => { const p = s.players.find(x => x.id === id); return p ? p.name : '？'; };
  P.patch = (s, id, change) => ({ ...s, players: s.players.map(p => p.id === id ? { ...p, ...change } : p) });

  P.cleanName = (s, name, selfId) => {
    const n = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 30);
    if (!n) CK.fail('名前を入れてください');
    if (s.players.some(p => !p.left && p.id !== selfId && p.name === n)) CK.fail(`「${n}」はもういます`);
    return n;
  };
  P.freeName = s => {
    let i = 1;
    while (s.players.some(p => !p.left && p.name === 'プレイヤー' + i)) i++;
    return 'プレイヤー' + i;
  };

  // 記録を1件足す。before と after の差から作るので、記録と残高は必ず一致する
  P.log = (mode, before, after, kind, title, note) => {
    const d = CK.diff(mode, before, after);
    const e = { t: Date.now(), kind, title, ch: d.ch, pot: d.pot };
    if (note) e.note = note;
    if (after.no) e.no = after.no;
    return { ...after, history: [...after.history, e] };
  };

  const held = (mode, p) => mode === 'normal' ? p.bal : p.stack;
  CK.potOf = (mode, s) => mode === 'normal' ? s.pot : CK.poker.potTotal(s.hand);

  CK.diff = (mode, a, b) => {
    const old = new Map(a.players.map(p => [p.id, held(mode, p)]));
    const ch = [];
    for (const p of b.players) {
      const d = held(mode, p) - (old.get(p.id) || 0n);
      if (d !== 0n) ch.push([p.id, d]);
    }
    return { ch, pot: CK.potOf(mode, b) - CK.potOf(mode, a) };
  };

  P.rename = (mode, s, id, name) => {
    const old = P.get(s, id).name, n = P.cleanName(s, name, id);
    if (n === old) return s;
    return P.log(mode, s, P.patch(s, id, { name: n }), 'people', `${old} → ${n} に名前を変更`);
  };

  // 席の順番を1つ動かす（ポーカーの番の順になる）
  P.move = (s, id, dir) => {
    const act = P.active(s), i = act.findIndex(p => p.id === id), other = act[i + dir];
    if (i < 0 || !other) return s;
    const list = s.players.slice(), a = list.findIndex(p => p.id === id), b = list.findIndex(p => p.id === other.id);
    [list[a], list[b]] = [list[b], list[a]];
    return { ...s, players: list };
  };

  P.back = (mode, s, id) => {
    const name = P.cleanName(s, P.get(s, id).name, id);
    return P.log(mode, s, P.patch(s, id, { left: false, name }), 'people', `${name} が復帰`);
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
