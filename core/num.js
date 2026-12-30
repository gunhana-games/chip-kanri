// 数の部品。枚数はすべて BigInt（桁あふれ・小数の誤差なし）。画面には触れない。
(function (root) {
  'use strict';
  const CK = root.CK = root.CK || {};

  // 使う人に見せてよい、日本語の理由つきエラー
  class Fail extends Error {}
  CK.Fail = Fail;
  CK.fail = msg => { throw new Fail(msg); };

  const half = s => String(s).replace(/[０-９．]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));

  // "1,000" や "１０００" → 1000n。0以上の整数だけ
  CK.parseAmount = s => {
    const t = half(s).replace(/[,，\s]/g, '');
    if (!/^\d+$/.test(t)) CK.fail('枚数は0以上の整数で入れてください');
    return BigInt(t);
  };

  CK.fmt = n => {
    const neg = n < 0n;
    return (neg ? '−' : '') + (neg ? -n : n).toString().replace(/\B(?=(\d{3})+$)/g, ',');
  };
  CK.fmtSign = n => (n > 0n ? '+' : n === 0n ? '±' : '') + CK.fmt(n);

  const max = (a, b) => a > b ? a : b, min = (a, b) => a < b ? a : b;
  CK.max = max; CK.min = min;
  CK.sum = list => list.reduce((a, b) => a + b, 0n);

  // 倍率の文字（"0.5" など）を、そろえた整数の比に直す。2, 1, 0.5 → 20, 10, 5
  CK.ratios = mults => {
    const parts = mults.map(m => {
      const t = half(m).trim();
      if (!/^\d+(\.\d+)?$/.test(t)) CK.fail('倍率は 2 や 0.5 のように入れてください');
      const [i, f = ''] = t.split('.');
      return [i, f];
    });
    const len = parts.reduce((a, p) => Math.max(a, p[1].length), 0);
    return parts.map(([i, f]) => BigInt(i + f.padEnd(len, '0')));
  };

  // 比率で分ける。端数は、もらえる人の上位から1枚ずつ
  CK.splitWeighted = (total, weights) => {
    if (total < 0n) CK.fail('枚数がマイナスです');
    const all = CK.sum(weights);
    if (all <= 0n) CK.fail('配当のある順位がありません');
    const out = weights.map(w => total * w / all);
    let rest = total - CK.sum(out);
    for (let i = 0; rest > 0n; i = (i + 1) % out.length) {
      if (weights[i] > 0n) { out[i] += 1n; rest -= 1n; }
    }
    return out;
  };
  CK.splitEven = (total, n) => CK.splitWeighted(total, Array(n).fill(1n));

  // 保存用。BigInt は {"$n":"123"} の形にする
  CK.toJSON = (v, space) => JSON.stringify(v, (k, x) => typeof x === 'bigint' ? { $n: x.toString() } : x, space);
  CK.fromJSON = s => JSON.parse(s, (k, x) =>
    x && typeof x === 'object' && typeof x.$n === 'string' && /^-?\d+$/.test(x.$n) ? BigInt(x.$n) : x);
})(typeof globalThis !== 'undefined' ? globalThis : this);
