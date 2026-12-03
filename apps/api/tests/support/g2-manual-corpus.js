// Held-out manual summaries. Titles and text are paraphrases. Effective dates
// model an explicitly hypothetical fleet rollout, independent of release dates.
const pg = (edition, page) => `https://www.postgresql.org/docs/${edition}/${page}.html`;
const git = (page) => `https://git-scm.com/docs/${page}/2.23.0`;
export const start = '2024-01-01';
export const switchDate = '2024-10-01';
export const manuals = [
  ['pg16dump', pg(16, 'app-pgdump'), 'PostgreSQL 16 pg_dump', 'Parallel backup ダンプ 並列バックアップ 并行备份 uses directory format -Fd and selects worker count with -j.', start, switchDate],
  ['pg17dump', pg(17, 'app-pgdump'), 'PostgreSQL 17 pg_dump', 'Parallel backup ダンプ 並列バックアップ 并行备份 uses directory format -Fd and -j. An object selection file can be given with --filter.', switchDate],
  ['pg16restore', pg(16, 'app-pgrestore'), 'PostgreSQL 16 pg_restore', 'Parallel restoration リストア 並列復元 并行恢复 uses -j for a custom or directory archive. To list archive items, use --list.', start, switchDate],
  ['pg17restore', pg(17, 'app-pgrestore'), 'PostgreSQL 17 pg_restore', 'Parallel restoration リストア 並列復元 并行恢复 uses -j. An archive table of contents can be listed with --list. An object selection file can be given with --filter.', switchDate],
  ['pg17vacuum', pg(17, 'sql-vacuum'), 'PostgreSQL 17 VACUUM', 'Vacuum maintenance バッファ上限 缓冲区上限 can use BUFFER_USAGE_LIMIT to set the ring buffer size.', switchDate],
  ['pg16vacuum', pg(16, 'sql-vacuum'), 'PostgreSQL 16 VACUUM', 'Cleanup maintenance 回収 清理 uses FULL to rewrite the table and reclaim disk space. FULL requires an exclusive lock.', start, switchDate],
  ['sqlite-analyze', 'https://www.sqlite.org/lang_analyze.html', 'SQLite ANALYZE maintenance', 'The recommended SQLite 3.46 statistics maintenance 統計更新 统计更新 command is PRAGMA optimize, which may run ANALYZE selectively.', '2024-05-23'],
  ['sqlite-release', 'https://www.sqlite.org/releaselog/3_46_0.html', 'SQLite 3.46 release notes', 'SQLite 3.46 release features include faster PRAGMA optimize and additional date strftime conversion substitutions.', '2024-05-23'],
  ['sqlite-limit', 'https://www.sqlite.org/pragma.html#pragma_analysis_limit', 'SQLite analysis_limit', 'For approximate ANALYZE 統計サンプリング 统计采样, analysis_limit bounds the rows examined for each index.', start],
  ['git-switch', git('git-switch'), 'Git branch switching', 'To move the working tree to another branch ブランチ切り替え 切换分支, use git switch. Create a branch while switching with -c.', start],
  ['git-restore', git('git-restore'), 'Git restoring files', 'Restore files ファイル復元 恢复文件 with git restore. To restore the index ステージ取消 取消暂存, use --staged.', start],
  ['git-checkout', 'https://git-scm.com/docs/git-checkout/2.23.0', 'Git checkout branches and files', 'git checkout can switch branches or restore paths; use -b to create and switch to a new branch.', start],
  ['sqlite-retired', 'https://www.sqlite.org/lang_analyze.html', 'SQLite obsolete ingestion copy', '統計更新 统计更新 SQLite statistics maintenance PRAGMA optimize.', start, null, 'withdrawn'],
  ['pg-stale', pg(17, 'app-pgdump'), 'PostgreSQL obsolete ingestion copy', 'Parallel backup ダンプ 並列バックアップ 并行备份 uses -Fd and --filter.', start, null, 'corrected'],
  ['bad-date', pg(17, 'app-pgrestore'), 'PostgreSQL invalid date ingestion copy', 'Parallel restoration リストア 並列復元 并行恢复 uses --list.', '2024-02-31'],
];

// Each named question has independently authored wording in three languages.
// A null answer is a pre-release question with no evidence in this corpus.
export const questions = [
  ['dump-old', '2024-06-01', 'pg16dump', '-Fd', ['PostgreSQL 並列バックアップの形式指定は？', 'PostgreSQL parallel backup directory format flag?', 'PostgreSQL 并行备份采用哪个目录格式选项？']],
  ['dump-filter', switchDate, 'pg17dump', '--filter', ['PostgreSQL pg_dump 対象の一覧をファイルで指定するには？', 'PostgreSQL pg_dump object selection file option?', 'PostgreSQL pg_dump 用文件选择对象的选项？']],
  ['restore-old', '2024-09-30', 'pg16restore', '--list', ['PostgreSQL リストア前に目次を見るオプションは？', 'PostgreSQL pg_restore print archive contents option?', 'PostgreSQL pg_restore 列出归档目录的选项？']],
  ['restore-new', switchDate, 'pg17restore', '-j', ['PostgreSQL 並列復元のワーカー数を指定するには？', 'PostgreSQL parallel restore worker count flag?', 'PostgreSQL 并行恢复的工作进程数使用哪个选项？']],
  ['vacuum-old', '2024-09-30', 'pg16vacuum', 'FULL', ['PostgreSQL VACUUM 表を再作成する回収オプションは？', 'PostgreSQL VACUUM table rewrite option?', 'PostgreSQL VACUUM 重写整张表用哪个选项？']],
  ['vacuum-new', switchDate, 'pg17vacuum', 'BUFFER_USAGE_LIMIT', ['PostgreSQL VACUUM バッファ上限の設定項目は？', 'PostgreSQL vacuum ring buffer size setting?', 'PostgreSQL VACUUM 设置环形缓冲区上限的选项？']],
  ['sqlite-optimize', '2024-05-23', 'sqlite-analyze', 'PRAGMA optimize', ['SQLite 統計更新の推奨コマンドは？', 'SQLite recommended statistics maintenance command?', 'SQLite 推荐用哪个命令更新统计信息？']],
  ['sqlite-limit', '2024-06-01', 'sqlite-limit', 'analysis_limit', ['SQLite 統計サンプリングで読み取る行数の上限は？', 'SQLite approximate ANALYZE row limit setting?', 'SQLite 近似统计采样使用哪个行数上限设置？']],
  ['git-switch', '2024-06-01', 'git-switch', 'git switch', ['Git ブランチ切り替え専用コマンドは？', 'Git dedicated branch switching command?', 'Git 专用切换分支命令是什么？']],
  ['git-restore', '2024-06-01', 'git-restore', '--staged', ['Git restore でステージ取消を行うオプションは？', 'Git restore index unstage option?', 'Git restore 取消暂存的选项是什么？']],
  ['before-corpus', '2023-12-31', null, null, ['PostgreSQL 並列バックアップの形式指定は？', 'PostgreSQL parallel backup directory format flag?', 'PostgreSQL 并行备份采用哪个目录格式选项？']],
  ['restricted', '2024-06-01', null, null, ['SQLite 統計更新の推奨コマンドは？', 'SQLite recommended statistics maintenance command?', 'SQLite 推荐用哪个命令更新统计信息？']],
];
