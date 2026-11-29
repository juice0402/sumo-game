// オンライン（本物の対戦相手・サーバー）の数字。サーバーの設計はネット副業プロジェクトの claude/sumo-server.md・API は docs/server.md
// 試しのページと手元のテストでは、ページの URL に ?api=http://127.0.0.1:8799 のようにつけるとサーバーの場所を変えられる
export const API_BASE = 'https://sumo-api.juice-juice-0402.workers.dev';

export const NET = {
  timeout: 9000,        // 1回の問い合わせを待つ長さ（ms）
  saveGap: 300000,      // 保存を預けるのは5分に1回まで（サーバーも同じ）
  saveMax: 32768,       // 預ける保存（gzip）は32KBまで（こえるときは帳面の古い取組から外す）
};

// 利用規約・プライバシーポリシー・お問い合わせ（ios-kobo のページ。中身はこのリポジトリの docs/kobo/online.json から【ios】が作る）
export const LINKS = {
  terms: 'https://juice0402.github.io/ios-kobo/sumo/terms.html',
  privacy: 'https://juice0402.github.io/ios-kobo/sumo/privacy.html',
  support: 'https://juice0402.github.io/ios-kobo/sumo/',
};
// 同意した利用規約の版（docs/kobo/online.json の date。中身を大きく変えたら上げる → 次に入るときもう一度「同意して始める」）
export const TERMS_VER = '2026-11-29';
