// tailwind.config.js は web/ にあるため、場所を明示する（Tailwind は作業ディレクトリ直下しか自動探索しない）
export default { plugins: { tailwindcss: { config: './web/tailwind.config.js' }, autoprefixer: {} } };
