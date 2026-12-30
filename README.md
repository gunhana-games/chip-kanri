# チップ管理

ボードゲームやカードゲームのチップを、スマホ1台で管理するWebアプリ。使う：https://gunhana.com/chip-kanri/ （手元では `index.html` をダブルクリックしても開けます）

ホーム画面への追加とオフライン利用（PWA）は、`https://` で公開した場所から開いたときだけ働きます。

## 決まり

- **通常モード**：全員0枚から。いつでも「全員の残高 ＋ 中央ポット ＝ 0」。
- **ポーカーモード**：実際の手持ち。いつでも「全員の手持ち ＋ 場に出ている枚数 ＝ 累計支給」。手持ちはマイナスにならない。
- 残高・履歴・取り消しは、モードごとに別。取り消しは直近50回まで。
- 端数は上の順位（選んだ順）から1枚ずつ。ポーカーの同点は、ディーラーの左どなりに近い人から。
- 残高のある人を削除すると「退席」として順位表に残る（消すと合計がずれるため）。

## 中身

React・Vite は使わず、ビルドなしの HTML・CSS・JavaScript（2026-12-29、Node.js を入れない方針に決定）。

| 場所 | 役目 |
|---|---|
| `core/` | 計算と保存。画面には触れない。枚数はすべて BigInt |
| `ui/` | 画面。計算はせず、`core/` の結果を見せるだけ |
| `sw.js` | オフライン用。ファイルを足したら `FILES` にも足す |
| `test/` | 自動テスト（公開していない） |
| `tools/icons.py` | アイコンを作り直す（公開していない） |

## 直したら

```
python test/run.py
python test/ui.py
```

`run.py` は計算のテスト。オフライン用の版の名前（`sw.js` の `VERSION`）も付け直すので、**公開前に必ず実行する**。`ui.py` は画面を実際に押すテスト。

## 素材

| 素材 | 作者 | ライセンス | 出どころ |
|---|---|---|---|
| Noto Sans JP（数字だけに切り出し） | Adobe / Google | SIL Open Font License 1.1 | Google Fonts |
| Shippori Mincho B1（数字だけに切り出し） | The Shippori Mincho Project Authors | SIL Open Font License 1.1 | https://github.com/fontdasu/ShipporiMincho |

チップの絵とアイコンは、このアプリのためにコードで描いた物。
