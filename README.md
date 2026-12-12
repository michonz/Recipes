# Recipes

Markdown で管理できる自分用のレシピサイト（GitHub Pages 用）です。

## 構成

- `recipes/` : レシピの Markdown ファイル（1ファイル＝1レシピ）
- `src/` : サイトの HTML / CSS / JavaScript
- `scripts/build.py` : `recipes/*.md` を解析して `dist/` を生成するビルドスクリプト（Python 3 標準ライブラリのみ使用）
- `.github/workflows/deploy.yml` : `main` ブランチへの push 時に GitHub Pages へ自動公開するワークフロー

## レシピの書き方

`recipes/` フォルダに `.md` ファイルを作成します（ファイル名は英数字・ハイフン推奨、例: `karaage.md`）。  
雛形として `recipes/_template.md` をコピーして使えます（`_` 始まりのファイルは公開サイトには表示されません）。

```markdown
---
title: 鶏の唐揚げ
genres: [和食, 肉]
---

## 材料（2人前）
- 鶏もも肉: 300g
- 醤油: 大さじ2
- 酒: 大さじ1
- おろししょうが: 小さじ1
- 片栗粉: 適量

## 作り方
1. 鶏もも肉は一口大に切り、醤油・酒・おろししょうがを揉み込んで15分ほど置く。
2. 水気を軽く切って片栗粉をまぶし、170℃の油で3〜4分ほど揚げる。
```

### ジャンルについて

- 基本ジャンル: `和食`, `洋食`, `中華`, `汁物`, `漬物`, `野菜`, `肉`, `魚`
- `genres` に複数指定できます（例: `[和食, 汁物, 肉, 野菜]`）。
- 基本ジャンル以外の名前（例: `麺類`, `おつまみ` など）を `genres` に書くと、左ペインの「ジャンル」一覧に自動で追加されます。

## レシピの追加方法

### 1. GitHub のブラウザから追加する場合
1. GitHub でこのリポジトリを開き、`recipes` フォルダを開く
2. 右上の **Add file** → **Create new file** をクリック
3. ファイル名（例: `recipes/karaage.md`）とレシピ内容を入力
4. **Commit changes...** で `main` ブランチに直接コミットすると、自動でサイトが更新されます

### 2. ローカル（PC）から追加する場合
1. `recipes/` に `.md` ファイルを追加・編集する
2. `git add recipes/ && git commit -m "Add recipe" && git push` を実行すると、自動でサイトが更新されます

## GitHub Pages の初回設定

1. このリポジトリを GitHub に push する
2. GitHub のリポジトリページで **Settings** → **Pages** を開く
3. **Build and deployment** の **Source** を **GitHub Actions** に変更する
4. `main` に push（または Actions タブから手動実行）すると公開 URL が発行されます

## ローカルでのプレビュー

```bash
python3 scripts/build.py
python3 -m http.server -d dist 8000
```

ブラウザで `http://localhost:8000` を開くと表示を確認できます。
