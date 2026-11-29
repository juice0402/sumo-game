// オンライン（本物の対戦相手・サーバー）の数字。サーバーの設計はネット副業プロジェクトの claude/sumo-server.md・API は docs/server.md
// 試しのページと手元のテストでは、ページの URL に ?api=http://127.0.0.1:8799 のようにつけるとサーバーの場所を変えられる
export const API_BASE = 'https://sumo-api.juice-juice-0402.workers.dev';

export const NET = {
  timeout: 9000,        // 1回の問い合わせを待つ長さ（ms）
  saveGap: 300000,      // 保存を預けるのは5分に1回まで（サーバーも同じ）
  saveMax: 32768,       // 預ける保存（gzip）は32KBまで（こえるときは帳面の古い取組から外す）
};
