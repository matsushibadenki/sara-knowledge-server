# 管理画面のレビュー / Admin review / 管理界面审核

🟢 [Done] 管理画面のトップでメールとパスワードでログインし、候補・確定Recordを検索できる。結果を選ぶと固定出典の題名・URL・版、現行版と選択した旧版の変更項目、レビュー履歴を確認できる。権限に応じて提出、承認、却下、修正依頼を行える。表示は英語・日本語・簡体字中国語に切り替え可能。

提出リクエストには画面で確認したRecord Version IDを渡す。DBトランザクション内で現行版を確認し、競合時は409を返す。承認は既存のReview IDに固定される。対応範囲はRecordの字句検索とレビュー。

実APIと隔離PostgreSQL・Redisに対し、PlaywrightとChromeでログイン、候補検索、出典2版、本文差分、提出、承認、確定検索、三言語切替、ログアウトを検証した。1280pxと375pxでスクリーンショットを確認し、375pxで横スクロールがないことを確認した。ブラウザスキルが利用できなかったためPlaywrightを使用した。検索モードと結果一覧のアクセシブル名が重複した初回試験の問題を修正し、全フローを再実行した。

English. Sign in, search candidate or confirmed Records, inspect pinned source revisions and field differences, then submit or decide a review according to your role. The API rejects a submission if the displayed Record version has changed. The real API flow was verified in Chrome at desktop and narrow widths.

简体中文。登录后可搜索候选或已确认记录，查看固定来源版本和字段差异，并根据权限提交或处理审核。当前版本与界面所见版本不一致时，API 会拒绝提交。已在 Chrome 上使用真实 API 验证桌面与窄屏流程。
