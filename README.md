# サラブレッド・クロニクル（Thoroughbred Chronicle）

週刊の競馬新聞の紙面で遊ぶ、競走馬育成ゲーム（ブラウザ版）。GitHub Pages で公開。

個人制作の非公式・無料作品です。特定の企業・団体・競馬主催者とは関係ありません。

## 遊び方の芯

1. **条件戦で3勝**して入厩する。
2. **厩舎**で、調教・強さ・飼い葉を1枚の指示書にまとめて決める。出す週は出馬表を見て、位置取りと騎手を選ぶ。
3. **一面**の「全馬の指示を確定して1週進める」で週が進む。レースがあれば中継になる。
4. 50週で引退。血を残して**次の代**へ。親の素質が仔の成長の上限に効くので、代を重ねるほど上の舞台に届く。

重賞を勝った馬は、下の格のレースで斤量が重くなる。弱い相手に勝ち続けるより、上を狙うほうが得になる。

## ファイル構成（v5.0.0〜）

| パス | 内容 |
| --- | --- |
| `index.html` | 本体（HTML＋ゲームの計算と保存） |
| `assets/js/paper.js` | 紙面：一面・厩舎・出馬表・中継・表紙・号外。先頭の `BALANCE` が難しさの調整値 |
| `assets/js/pages.js` | 紙面：血統書・生産・成長記・馬券・番組表・設定・引退・仔馬市場・頭絡 |
| `assets/css/theme.css` | 新聞紙面の見た目 |
| `assets/css/layout.css` | 以前の画面から引き継いだ配置だけのスタイル（色や装飾は持たない） |
| `assets/fonts/` | 見出しと題字の書体（使う文字だけに絞ったもの） |
| `assets/img/` | 画像 |
| `assets/audio/sfx/` | 実録音の効果音。読み込めない環境では合成音で代用 |
| `assets/data/real_fields.js` | 過去の出走データ（`tools/build_real_fields.py` で `research/real_fields/real_fields_all.csv` から生成） |
| `CREDITS.md` | 音源と書体のクレジット（表示が必要な素材を含むため削除しないこと） |
| `tools/build_standalone.py` | すべてを埋め込んだ単一HTMLを作る（外部ファイルを読めないアプリ内ビューア用） |

公開時は `index.html` と `assets/` をセットで置くこと。

書体は使う文字だけを収録しているので、見出しに新しい漢字を足すと、その字だけ端末の書体で表示される。

`tests/test_r*.js` は v4 までの画面を対象にしたもので、v5 の画面には対応していない。

## 単一HTMLが必要な場合

```
python3 tools/build_standalone.py index.html standalone.html            # 効果音も埋め込む（約2.5MB）
python3 tools/build_standalone.py index.html standalone.html --no-audio # 効果音なし（約1.7MB、合成音で代用）
```

## セーブデータ

ブラウザの localStorage に保存する。v4 のセーブはそのまま v5 で続きから遊べる。
