// 絵つきの「使い方」。説明の絵は、本物の画面と同じ部品で描く。
(function () {
  'use strict';
  const UI = CK.ui, { h, icon } = UI;
  const step = (n, title, text, pic) => h('li', {}, h('b', { class: 'step-no' }, n), h('div', {}, h('strong', {}, title), h('p', {}, text), pic && h('div', { class: 'pic', 'aria-hidden': 'true' }, pic)));
  const seat = (name, num, cls, tag, tone) => h('span', { class: 'seat ' + (cls || '') }, h('span', { class: 'seat-top' }, h('span', { class: 'seat-name' }, name), tag && h('span', { class: 'tag' }, tag)), h('span', { class: 'seat-num ' + (tone || '') }, num));
  const row = (sample, title, text) => h('li', {}, h('div', { class: 'sample', 'aria-hidden': 'true' }, sample), h('div', {}, h('strong', {}, title), h('p', {}, text)));
  const cards = n => h('span', { class: 'cards big-cards' }, [0, 1, 2, 3, 4].map(i => h('i', { class: 'card' + (i < n ? ' on' : '') })));
  const minus = t => h('b', { class: 'minus' }, t), plus = t => h('b', { class: 'plus' }, t), to = () => icon('arrow');

  const normal = () => [
    h('ol', { class: 'steps' },
      step(1, '集める', '賭ける人を選び、1人あたりの枚数を入れて集めます。集めたチップは中央ポットに入ります。', [seat('さくら', '−100', 'sel on', '集める', 'minus'), icon('arrow'), h('span', { class: 'pic-pot' }, UI.chipStacks(400n), h('b', {}, '400'))]),
      step(2, 'カードやゲームで勝負', '勝負の途中でも、何度でも追加で集められます。'),
      step(3, '配当', '勝った人の名前を押して、ポットのチップを渡します。', [h('span', { class: 'pic-pot' }, UI.chipStacks(400n), h('b', {}, '400')), icon('arrow'), seat('たろう', '+300', 'sel get', '勝ち', 'plus')])),
    h('h3', {}, '配当の4つの分け方（ポット400枚の例）'),
    h('ul', { class: 'terms' },
      row(plus('+400'), '総取り', '1人が全部もらう'), row([plus('+200'), plus('+200')], '均等', '選んだ人で同じ枚数ずつ'), row([plus('+250'), plus('+100'), plus('+50')], '順位別', '1位から順に名前を押す。枚数は人数に合わせて自動で決まる'), row([plus('+320'), plus('+80')], '個別', '1人ずつ枚数を決める')),
    h('h3', {}, 'チーム戦（どちらのチームも3,000枚の例）'),
    h('ul', { class: 'terms' },
      row([minus('−1,500'), minus('−1,500')], '2人チームから集める', '1チームの枚数を、チームの人数で等分する'), row([minus('−1,000'), minus('−1,000'), minus('−1,000')], '3人チームから集める', '人数がちがっても、チームの合計は同じ'), row([plus('+3,000'), plus('+3,000')], '2人チームが勝ったら', 'ポットの6,000枚を2人で等分。差し引きで1人+1,500')),
    h('p', { class: 'note' }, 'チーム分けは、名前を押すか、メニューの「チーム分け」でいつでも変えられます。'),
    h('h3', {}, '人から人へ（ポットを使わず、直接渡す）'),
    h('ul', { class: 'terms' },
      row([minus('−30'), to(), plus('+10'), plus('+10'), plus('+10')], '人数分', '受け取る人それぞれに、同じ枚数を払う'), row([minus('−30'), to(), plus('+15'), plus('+15')], '均等', '決めた枚数を、受け取る人で等分する'), row([minus('−70'), to(), plus('+40'), plus('+20'), plus('+10')], '順位別', '受け取る人を1位から順に選び、倍率で分ける'), row([minus('−50'), to(), plus('+35'), plus('+15')], '自由', '払う枚数ももらう枚数も、1人ずつ決める')),
    h('p', { class: 'note' }, '緑は勝っている枚数、赤は負けている枚数です。全員の残高とポットを足すと、いつも0になります。まちがえたら、上の「取り消し」で1つずつ戻せます。'),
  ];

  const poker = () => {
    const act = (cls, text) => h('span', { class: 'act mini ' + cls }, text);
    return [
      h('ol', { class: 'steps' },
        step(1, 'カードを2枚ずつ配る', '始める前に、席を指でずらして実際の並びに合わせられます。カードは実物を使います。アプリで「勝負を始める」を押すと、最初の賭け金（SBとBB）が自動で出ます。'),
        step(2, '金色の人が選ぶ', '下のボタンから1つ選びます。出したチップは、まずその人の前に置かれます。全員の枚数がそろうと、まとめてポットへ入ります。', seat('さくら', '990', 'turn')),
        step(3, 'まん中のカードを開く', 'アプリの合図で3枚、1枚、1枚と開きます。開くたびに2をくり返します。', h('div', { class: 'streets' }, [[3, 'フロップ'], [4, 'ターン'], [5, 'リバー']].map(([n, t]) => h('span', {}, cards(n), h('small', {}, t))))),
        step(4, '勝った人を選ぶ', '残った人でカードを見せ合い、勝った人の名前を押します。同点なら2人以上を選べます。')),
      h('h3', {}, 'ボタンの意味（下へ行くほど強気）'),
      h('ul', { class: 'terms' },
        row(act('fold', 'フォールド'), '降りる', 'この勝負をあきらめる。出したチップは戻らない'), row(act('call', 'チェック'), '出さずに次の人へ', 'まだだれも賭けていないときだけ'), row(act('call', 'コール'), '同じ枚数を出して続ける', '前の人の賭けに合わせる'),
        row(act('raise', 'ベット'), '最初に賭ける', 'ほかの人は、合わせるか降りるかを選ぶ'), row(act('raise', 'レイズ'), '枚数を上げる', '最小は、今のベットの2倍'), row(act('allin', 'オールイン'), '手持ちを全部出す', 'もう何もせず、最後の勝負を待つ')),
      h('h3', {}, '名前の横の印'),
      h('ul', { class: 'terms' },
        row(h('span', { class: 'tag d' }, 'D'), 'ディーラー', '1回ごとに次の人へ移る'), row(h('span', { class: 'tag' }, 'SB'), 'スモールブラインド', 'ディーラーの次の人。最初に少しだけ必ず賭ける'), row(h('span', { class: 'tag' }, 'BB'), 'ビッグブラインド', 'その次の人。SBより多く必ず賭ける')),
      h('h3', {}, 'ほかの言葉'),
      h('ul', { class: 'terms' },
        row(h('b', {}, '全員'), 'アンティ', '勝負のたびに全員が出す参加費。0枚なら使わない'), row(UI.chipStacks(21n), 'サイドポット', 'オールインした人が足りない分は、別の山に自動で分かれる。まん中のポットの下に、メインとサイドの枚数が分かれて出る')),
      h('p', { class: 'note' }, 'まちがえて押したら、上の「取り消し」で1つずつ戻せます。チップがなくなった人には「補充」で足せます。'),
    ];
  };

  UI.openHelp = () => UI.open(CK.app.doc.mode === 'normal' ? '通常モードの使い方' : 'ポーカーモードの使い方', () => (CK.app.doc.mode === 'normal' ? normal : poker)());
})();
