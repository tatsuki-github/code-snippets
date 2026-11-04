# 設計

ローカル専用、認証なしの React・TypeScript スニペット管理アプリ。React + Vite と Express を使用する。

1 スニペットは複数のコードファイルを含む JSON として data/snippets に保存する。API は更新を直列化し、revision で同時更新を検出する。一時ファイルからの置換で書き込み途中のデータを避ける。検索はタイトル、説明、タグ、コードに対する部分一致で行う。


## UIプレビュー

POST /api/previewは保存ファイルを実行せずesbuildでブラウザ用コードへ変換し、Tailwind CSSをローカル生成する。相対参照は同一スニペット内、外部依存は許可リスト内のパッケージに限定する。ブラウザはsandbox="allow-scripts"のiframeでコードを実行し、CSPで通信を制限する。Preview.tsx／Preview.jsxのdefault exportを優先し、既存UIには組み込みデモを提供する。ローディング、コンパイル失敗、実行時エラーを表示する。切り替えや選択変更時に古いリクエストを中断する。
