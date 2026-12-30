// 下から出る紙（シート）と、その中身のうち共通の物
(function () {
  'use strict';
  const UI = CK.ui, { h, btn, icon } = UI;
  const stack = UI.sheets = [];
  let seq = 0;

  UI.open = (title, body, opt = {}) => { UI.hideToast(); stack.push({ id: ++seq, title, body, ...opt }); UI.render(); };
  UI.close = () => { stack.pop(); UI.render(); };
  UI.closeAll = () => { stack.length = 0; };

  UI.sheetView = (s, i) => h('div', { class: 'sheet-wrap' + (s.seen ? '' : ' enter'), inert: i < stack.length - 1, onclick: e => { if (e.target === e.currentTarget) UI.close(); } },
    h('section', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': s.title, tabindex: -1, 'data-key': 'sheet' + s.id },
      h('header', {}, h('h2', {}, s.title), btn('round', { 'aria-label': '閉じる', onclick: UI.close }, icon('close'))),
      h('div', { class: 'sheet-body', 'data-scroll': 'sheet' + s.id }, s.body(s)),
      s.foot && h('footer', {}, s.foot(s))));

  // ---- 数字を打つ画面 ----
  // opt: {value, decimal, presets:[[文字, 値]], info(v), error(v), ok:文字, onOk(v)}。値は枚数なら BigInt、decimal なら文字
  UI.keypad = (title, opt) => {
    const start = opt.value === undefined || opt.value === null ? '' : String(opt.value);
    const st = { text: start === '0' ? '' : start, first: true };
    const value = () => opt.decimal ? (st.text.replace(/\.$/, '') || '0') : BigInt(st.text || '0');
    const push = k => {
      if (k === 'del') st.text = st.first ? '' : st.text.slice(0, -1);
      else if (k === '.') { if (st.first) st.text = ''; if (!st.text.includes('.')) st.text = (st.text || '0') + '.'; }
      else { st.text = ((st.first ? '' : st.text) + k).replace(/^0+(?=\d)/, ''); if (!opt.decimal && /^0*$/.test(st.text)) st.text = ''; }
      st.first = false; UI.render();
    };
    const err = () => { try { return (opt.error && opt.error(value())) || ''; } catch (e) { return e.message; } };
    const ok = () => { if (err()) return; const v = value(); stack.pop(); opt.onOk(v); UI.render(); };
    UI.open(title, () => h('div', { class: 'keypad' },
      h('div', { class: 'keypad-value', 'aria-live': 'polite' }, opt.decimal ? h('span', { class: 'num' }, st.text || '0', h('small', {}, '倍')) : UI.num(value())),
      h('p', { class: 'keypad-info' + (err() ? ' warn' : '') }, err() || (opt.info ? opt.info(value()) : '')),
      opt.presets && h('div', { class: 'presets' }, opt.presets.map(([t, v]) => btn('small', { onclick: () => { st.text = v === 0n ? '' : String(v); st.first = true; UI.render(); } }, h('span', {}, t), h('b', {}, opt.decimal ? v : CK.fmt(v))))),
      h('div', { class: 'keys' }, ['1', '2', '3', '4', '5', '6', '7', '8', '9', opt.decimal ? '.' : '00', '0', 'del'].map(k => btn('key', { 'data-key': 'k' + k, 'aria-label': k === 'del' ? '1文字消す' : k, onclick: () => push(k) }, k === 'del' ? icon('back') : k)))),
    { keys: e => {
      if (/^[0-9]$/.test(e.key)) push(e.key); else if (e.key === 'Backspace') push('del'); else if (e.key === '.' && opt.decimal) push('.'); else if (e.key === 'Enter') ok(); else return false;
      return true;
    }, foot: () => btn('main', { disabled: !!err(), 'data-key': 'kok', onclick: ok }, opt.ok || '決定') });
  };

  // 枚数の入力欄。数字を押すと上の画面、チップを押すと足し算
  UI.amount = (label, value, set, max, beside) => h('div', { class: 'amount' + (beside ? ' has-side' : '') },
    beside && [h('p', { class: 'note' }, label), beside],
    btn('amount-box', { 'aria-label': `${label} ${CK.fmt(value)}枚。押すと数字を入力`, onclick: () => UI.keypad(label, { value, presets: max === undefined ? null : [['全額', max]], onOk: v => { set(v); } }) }, !beside && h('span', {}, label, h('small', {}, '押して数字を入力')), h('b', {}, UI.num(value), h('small', {}, '枚'))),
    h('div', { class: 'chips' },
      [1n, 10n, 100n, 1000n].map((c, i) => btn('chip-btn', { 'aria-label': `${c}枚を足す`, onclick: () => { set(value + c); UI.render(); } }, UI.chipTop(i, String(c)))),
      btn('clear', { disabled: value === 0n, onclick: () => { set(0n); UI.render(); } }, 'クリア')));

  UI.confirm = (title, lines, okText, run, danger) => UI.open(title, () => h('div', { class: 'lead' }, [].concat(lines).map(t => h('p', {}, t))),
    { foot: () => h('div', { class: 'two' }, btn('sub', { onclick: UI.close }, 'やめる'), btn('main' + (danger ? ' danger' : ''), { onclick: () => { UI.close(); run(); } }, okText)) });

  // ---- 実行前の確認。実際に計算した結果をそのまま見せる ----
  UI.preview = (title, fn, after, okText) => {
    const mode = CK.app.doc.mode, a = CK.app.state(), b = fn(a), d = CK.diff(mode, a, b), P = CK.people;
    const held = (s, id) => { const p = P.get(s, id); return mode === 'normal' ? p.bal : p.stack; };
    const row = (name, delta, x, y, cls, sign = false) => h('li', { class: cls }, h('span', { class: 'who' }, name), h('b', { class: UI.tone(delta) }, UI.num(delta, { sign: true })),
      h('span', { class: 'from-to' }, UI.num(x, { sign }), icon('arrow'), UI.num(y, { sign, cls: sign ? UI.tone(y) : '' })));
    UI.open(title, () => h('ul', { class: 'preview' },
      d.pot !== 0n && row(mode === 'poker' && b.hand ? '場に出ている合計' : 'ポット', d.pot, CK.potOf(mode, a), CK.potOf(mode, b), 'is-pot'),
      d.ch.map(([id, x]) => row(P.name(b, id), x, held(a, id), held(b, id), '', mode === 'normal'))),
    { foot: () => h('div', { class: 'two' }, btn('sub', { onclick: UI.close }, '直す'), btn('main', { 'data-key': 'run', onclick: () => { UI.closeAll(); UI.run(fn, after); } }, okText || 'この内容で実行')) });
  };

  // 実行ボタン。できない間は、理由がそのままボタンの文字になる
  UI.exec = (fn, text, act) => {
    try { fn(CK.app.state()); } catch (e) { if (!(e instanceof CK.Fail)) throw e; return btn('main', { disabled: true }, e.message); }
    return btn('main', { 'data-key': 'exec', onclick: act }, text);
  };

  // ---- 履歴 ----
  const time = t => { const d = new Date(t), z = n => String(n).padStart(2, '0'), day = d.toDateString() === new Date().toDateString() ? '' : `${d.getMonth() + 1}/${d.getDate()} `; return `${day}${z(d.getHours())}:${z(d.getMinutes())}`; };
  UI.openLog = () => {
    let n = 60;
    UI.open('チップの移動履歴', () => {
      const s = CK.app.state(), all = s.history, list = all.slice(-n).reverse();
      if (!list.length) return h('p', { class: 'empty' }, 'まだ記録がありません。');
      return [h('div', { class: 'who-row' }, h('span', { class: 'hint' }, '新しい順です'), btn('sub', { disabled: !CK.app.canUndo(CK.app.doc.mode), 'data-key': 'logundo', onclick: UI.undo }, '1つ取り消す')), h('ol', { class: 'log' }, list.map(e => h('li', {}, h('time', {}, time(e.t)), h('div', {},
        h('strong', {}, e.title), e.note && h('p', {}, e.note),
        (e.ch.length > 0 || e.pot !== 0n) && h('p', { class: 'deltas' }, e.ch.map(([id, x]) => h('span', {}, CK.people.name(s, id) + ' ', h('b', { class: UI.tone(x) }, CK.fmtSign(x)))), e.pot !== 0n && h('span', { class: 'p' }, CK.app.doc.mode === 'poker' ? '場 ' : 'ポット ', h('b', {}, CK.fmtSign(e.pot)))))))),
      all.length > n && btn('sub', { onclick: () => { n += 100; UI.render(); } }, `もっと見る（残り ${all.length - n}件）`)];
    });
  };

  // ---- 順位 ----
  UI.openRank = () => UI.open('収支ランキング', () => {
    const mode = CK.app.doc.mode, s = CK.app.state(), rows = (mode === 'normal' ? CK.normal : CK.poker).ranking(s);
    if (!rows.length) return h('p', { class: 'empty' }, 'プレイヤーがいません。');
    const text = () => [`${mode === 'normal' ? 'チップの収支' : 'ポーカーの収支'}`, ...rows.map(r => `${r.place}位 ${r.p.name} ${CK.fmtSign(r.net)}`)].join('\n');
    const send = async () => {
      try { if (navigator.share) await navigator.share({ text: text() }); else { await navigator.clipboard.writeText(text()); UI.toast('結果をコピーしました'); } } catch (e) { if (e.name !== 'AbortError') UI.toast('送れませんでした', true); }
    };
    return [h('p', { class: 'note' }, mode === 'normal' ? '緑は勝っている枚数、赤は負けている枚数です。' : '手持ち − 累計支給（もらった合計）の枚数です。'), h('ol', { class: 'rank' }, rows.map(({ p, net, place }) => h('li', { class: place === 1 && net > 0n ? 'top' : '' }, h('span', { class: 'place' }, place + '位'),
      h('div', { class: 'who' }, h('strong', {}, p.name), p.left && h('small', {}, '（退席）'), mode === 'poker' && h('p', {}, `手持ち ${CK.fmt(net + p.buyin)} ／ 累計支給 ${CK.fmt(p.buyin)}`)),
      h('b', { class: UI.tone(net) }, UI.num(net, { sign: true }))))),
      btn('sub icon-btn', { 'data-key': 'share', onclick: send }, icon('share'), navigator.share ? '結果を送る' : '結果をコピー')];
  });

  // ---- プレイヤー ----
  UI.openPeople = () => {
    let draft = '', count = 1;
    const engine = () => CK.app.doc.mode === 'normal' ? CK.normal : CK.poker;
    const add = () => { const name = draft; if (UI.run(s => engine().add(s, name.trim() || CK.people.freeName(s)))) { draft = ''; UI.render(); } };
    const sort = (id, to) => UI.slide('.people:not(.gone) > li', () => UI.run(s => CK.people.moveTo(s, id, to)));
    UI.open('プレイヤー', () => {
      const mode = CK.app.doc.mode, s = CK.app.state(), act = CK.people.active(s), gone = s.players.filter(p => p.left);
      const have = new Set(act.map(p => p.name)), other = CK.people.active(CK.app.state(mode === 'normal' ? 'poker' : 'normal')).filter(p => !have.has(p.name));
      const input = h('input', { type: 'text', maxlength: 30, placeholder: '名前（空なら自動でつきます）', 'aria-label': '追加する人の名前', 'data-key': 'addname', enterkeyhint: 'done', autocomplete: 'off', oninput: e => { draft = e.target.value; } });
      input.value = draft;
      return [
        h('form', { class: 'add', onsubmit: e => { e.preventDefault(); add(); } }, input, h('button', { class: 'main', type: 'submit' }, '追加')),
        h('div', { class: 'bulk' }, h('span', {}, '人数で追加'), btn('round', { 'aria-label': '人数を減らす', disabled: count <= 1, onclick: () => { count--; UI.render(); } }, '−'),
          btn('count', { onclick: () => UI.keypad('追加する人数', { value: count, error: v => v < 1n ? '1人以上にしてください' : v > 500n ? '一度に追加できるのは500人までです（何回でも追加できます）' : '', onOk: v => { count = Number(v); } }) }, count + '人'),
          btn('round', { 'aria-label': '人数を増やす', onclick: () => { count++; UI.render(); } }, '＋'),
          btn('sub', { onclick: () => UI.run(s => { let t = s; for (let i = 0; i < count; i++) t = engine().add(t, CK.people.freeName(t)); return t; }) }, '追加')),
        other.length > 0 && btn('sub wide', { onclick: () => UI.run(s => other.reduce((t, p) => engine().add(t, p.name), s)) }, `${mode === 'normal' ? 'ポーカー' : '通常モード'}と同じ人を入れる（${other.length}人）`),
        act.length > 0 && h('p', { class: 'note' }, mode === 'poker' ? '並び順が、席の順番（時計回り）になります。左の印を指でずらすか、矢印で動かせます。' : '名前を押すと変えられます。左の印を指でずらすか、矢印で並べかえられます。'),
        mode === 'normal' && act.length > 1 && btn('sub wide', { 'data-key': 'toteams', onclick: UI.openTeams }, 'チーム分け'),
        h('ul', { class: 'people' }, act.map((p, i) => {
          const name = h('input', { type: 'text', maxlength: 30, 'aria-label': `${p.name} の名前を変更`, 'data-key': 'name' + p.id, enterkeyhint: 'done', autocomplete: 'off', onchange: e => { UI.run(s => CK.people.rename(mode, s, p.id, e.target.value)); UI.render(); }, onkeydown: e => { if (e.key === 'Enter' && !e.isComposing) e.target.blur(); } });
          name.value = p.name;
          const grip = h('span', { class: 'grip', 'aria-hidden': 'true' }, icon('grip')), row = h('li', { 'data-pid': p.id }, grip, name, btn('round', { 'aria-label': `${p.name} を上へ`, 'data-key': 'up' + p.id, disabled: i === 0, onclick: () => sort(p.id, i - 1) }, icon('up')), btn('round', { 'aria-label': `${p.name} を下へ`, 'data-key': 'dn' + p.id, disabled: i === act.length - 1, onclick: () => sort(p.id, i + 1) }, icon('down')),
            btn('text danger', { onclick: () => { const x = mode === 'normal' ? p.bal : p.stack; UI.confirm(`${p.name} を削除しますか？`, x === 0n ? '「取り消し」で元に戻せます。' : [`${mode === 'normal' ? '残高 ' + CK.fmtSign(x) : '手持ち ' + CK.fmt(x)}枚が残っています。合計がずれないよう、順位表には「退席」として残します。`, 'あとで復帰もできます。'], '削除する', () => UI.run(s => engine().leave(s, p.id)), true); } }, '削除'));
          UI.drag(grip, row, () => [...row.parentElement.children], to => sort(p.id, to), true);
          return row;
        })),
        gone.length > 0 && [h('h3', {}, '退席した人'), h('ul', { class: 'people gone' }, gone.map(p => h('li', {}, h('span', {}, p.name), h('b', { class: mode === 'normal' ? UI.tone(p.bal) : '' }, mode === 'normal' ? CK.fmtSign(p.bal) : CK.fmt(p.stack)), btn('text', { onclick: () => UI.run(s => CK.people.back(mode, s, p.id)) }, '復帰'))))],
      ];
    }, { foot: () => { const n = CK.people.active(CK.app.state()).length; return btn('main', { 'data-key': 'pdone', disabled: n < 2, onclick: UI.close }, n < 2 ? '2人以上を追加してください' : `${n}人で決定`); } });
  };

  // ---- その他（新規・データ） ----
  UI.openMore = () => UI.open('メニュー', () => {
    const mode = CK.app.doc.mode, label = mode === 'normal' ? '通常モード' : 'ポーカーモード', engine = mode === 'normal' ? CK.normal : CK.poker, d = CK.app.doc;
    const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async e => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const doc = CK.app.readImport(await f.text()), n = m => CK.people.active(doc[m].state).length;
        UI.confirm('データを入れかえますか？', [`読み込むデータ：通常 ${n('normal')}人、ポーカー ${n('poker')}人`, '今の内容は、両方のモードとも消えます。この操作は取り消せません。必要なら先に書き出してください。'], '入れかえる', () => { CK.app.replace(doc); UI.closeAll(); UI.resetForms(); UI.toast('データを読み込みました'); UI.render(); }, true);
      } catch (err) { UI.toast(err.message, true); }
      e.target.value = '';
    } });
    const line = (title, text, act, danger) => btn('line' + (danger ? ' danger' : ''), { onclick: act }, h('strong', {}, title), h('span', {}, text));
    const tile = (n, t, f) => btn('tile', { 'data-key': 'tile' + n, onclick: f }, icon(n), t);
    return [
      h('div', { class: 'tiles' }, tile('log', '履歴', UI.openLog), tile('help', '使い方', UI.openHelp), mode === 'normal' ? tile('people', 'チーム分け', UI.openTeams) : tile('plus', '補充', () => UI.openTopUp())),
      mode === 'poker' && CK.app.state().hand && line('この勝負を取りやめる', '出した枚数を全員に戻す', () => UI.confirm('この勝負を取りやめますか？', '出した枚数を全員に戻します。「取り消し」で続きに戻れます。', '取りやめる', () => { UI.closeAll(); UI.run(CK.poker.cancel); }, true), true),
      h('h3', {}, label),
      mode === 'normal' ? line('順位別の倍率（自分で決めるとき）', d.mults.map((m, i) => `${i + 1}位 ${m}倍`).join('、'), UI.openMults) : line('チップとブラインドの設定', '初期チップ・アンティ・SB・BB', UI.openPokerSet),
      line('新しいゲームを始める', mode === 'normal' ? '今の人のまま、全員0枚に戻す' : '今の人のまま、全員を初期チップに戻す', () => UI.confirm('新しいゲームを始めますか？', [`${label}の残高と履歴を消して、${mode === 'normal' ? '全員0枚' : `全員 ${CK.fmt(CK.app.state().set.initial)}枚`}から始めます。退席した人は一覧から消えます。`, '「取り消し」で元に戻せます。'], '始める', () => { UI.closeAll(); UI.resetForms(); UI.run(engine.newGame); })),
      line('全部リセット', 'プレイヤーも消して、最初の状態に戻す', () => UI.confirm(`${label}を全部消しますか？`, ['プレイヤー・残高・履歴を消します。もう片方のモードはそのままです。', '「取り消し」で元に戻せます。'], '全部消す', () => { UI.closeAll(); UI.resetForms(); UI.run(() => engine.create()); }, true), true),
      h('h3', {}, 'データ（両方のモード）'),
      line('書き出す', '残高と履歴をファイルに保存する', () => {
        const t = new Date(), z = n => String(n).padStart(2, '0'), a = h('a', { href: URL.createObjectURL(new Blob([CK.app.exportText()], { type: 'application/json' })), download: `chip-kanri_${t.getFullYear()}-${z(t.getMonth() + 1)}-${z(t.getDate())}_${z(t.getHours())}${z(t.getMinutes())}.json` });
        document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); UI.toast('ファイルに書き出しました');
      }),
      line('読み込む', '書き出したファイルで置きかえる', () => file.click()), file,
      h('p', { class: 'note' }, 'データはこの端末のブラウザの中だけに自動で保存され、外へは送られません。ブラウザの閲覧データを消すと一緒に消えるので、残したいときは書き出してください。'),
    ];
  });
})();
