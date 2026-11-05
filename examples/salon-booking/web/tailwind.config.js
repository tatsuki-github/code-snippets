// Vite を `vite build web`（作業ディレクトリ = プロジェクト直下）で実行するため、content はプロジェクト直下からのパスで指定する
export default { content: ['./web/index.html', './web/src/**/*.{ts,tsx}'], theme: { extend: {} }, plugins: [] };
