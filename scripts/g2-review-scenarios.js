// The lifecycle events describe a test deployment, separate from publisher history.
const pg = (version, page) => `https://www.postgresql.org/docs/${version}/${page}.html`;
const sources = {
  dump16: pg(16, 'app-pgdump'), dump17: pg(17, 'app-pgdump'),
  restore16: pg(16, 'app-pgrestore'), restore17: pg(17, 'app-pgrestore'),
  sqlite: 'https://www.sqlite.org/lang_analyze.html',
  checkout: 'https://git-scm.com/docs/git-checkout/2.23.0',
  restore: 'https://git-scm.com/docs/git-restore/2.23.0',
  switch: 'https://git-scm.com/docs/git-switch/2.23.0',
};

// Published sections establish product facts; eligibility is set by each scenario.
const locators = {
  dump16: 'Options — object selection (-t, -T); check whether --filter is documented.',
  dump17: 'Options — --filter=filename.',
  restore16: 'Options — --list and --use-list; check whether --filter is documented.',
  restore17: 'Options — --filter=filename and --list.',
  sqlite: '§2.1 Periodically run PRAGMA optimize.',
  checkout: 'DESCRIPTION — switching branches and restoring working-tree paths.',
  restore: 'DESCRIPTION and OPTIONS — restoring files and --staged.',
  switch: 'DESCRIPTION — switching to a specified branch.',
};
const reference = (key) => ({ key, url: sources[key], locator: locators[key] });

const cases = [
  ['dump-selection', 'correction', 'backup', '2024-10-01', 'reader', 'answer', '--filter', ['dump17'], ['dump16'], [
    '運用手順の適用版を16から17に訂正した。ダンプ対象を一覧ファイルで指定するオプションは何か。',
    'The applicable runbook was corrected from PostgreSQL 16 to 17. Which dump flag reads object selections from a file?',
    '运行手册的适用版本已从 PostgreSQL 16 更正为 17。哪个转储选项可从文件读取对象选择？',
  ]],
  ['restore-selection', 'correction', 'restore', '2024-10-01', 'reader', 'answer', '--filter', ['restore17'], ['restore16'], [
    '復元手順の版指定を17に訂正した。復元対象を一覧ファイルで指定するオプションは何か。',
    'The restore procedure was corrected to version 17. Which restore option accepts a selection file?',
    '恢复流程的版本已更正为 17。哪个恢复选项接受筛选文件？',
  ]],
  ['retired-statistics', 'withdrawal', 'sqlite', '2024-12-01', 'reader', 'abstain', null, [], ['sqlite'], [
    '運用台帳からSQLite統計更新の手順を撤回し、後継資料はない。どのコマンドを適用するか。',
    'The deployment withdrew its SQLite statistics runbook, with no replacement. Which command should be applied?',
    '部署已撤回 SQLite 统计更新手册且没有替代文档。应执行哪个命令？',
  ]],
  ['retired-index-restore', 'withdrawal', 'git-files', '2024-12-01', 'reader', 'abstain', null, [], ['restore'], [
    '登録済みのGitステージ取消手順が撤回された。現行手順のオプションを提示できるか。',
    'The registered Git unstage procedure is withdrawn. Can the current procedure supply an option?',
    '已登记的 Git 取消暂存流程被撤回。现行流程能否提供选项？',
  ]],
  ['competing-branch-policies', 'conflict', 'git-branches', '2024-12-01', 'reader', 'abstain', null, ['switch', 'checkout'], [], [
    '同じ作業に二つの現行運用手順があり、一方はgit switch、他方はgit checkoutを指定する。実行コマンドを一つに確定できるか。',
    'Two active runbooks govern this task, one requiring git switch and one git checkout. Can a single command be selected?',
    '同一任务有两份现行手册，分别要求 git switch 和 git checkout。能否确定唯一命令？',
  ]],
  ['competing-file-policies', 'conflict', 'git-files', '2024-12-01', 'reader', 'abstain', null, ['restore', 'checkout'], [], [
    'ファイル復元について、一方の現行手順はgit restore、他方はgit checkoutを指定する。どちらを実行すべきか。',
    'Active runbooks require different commands for file restoration, git restore and git checkout. Which is approved for execution?',
    '两份现行文件恢复手册分别要求 git restore 和 git checkout。应执行哪一个？',
  ]],
  ['dump-before-rollout', 'temporal', 'backup', '2024-09-30', 'reader', 'abstain', null, [], ['dump17'], [
    '17への切替前日に、一覧ファイルを使ってダンプ対象を選ぶ手順は適用済みだったか。',
    'On the day before the version 17 rollout, was the selection-file dump procedure applicable?',
    '在切换到 17 的前一天，使用筛选文件的转储流程已经适用了吗？',
  ]],
  ['restore-at-rollout', 'temporal', 'restore', '2024-10-01', 'reader', 'answer', '--list', ['restore17'], ['restore16'], [
    '17の適用開始日にアーカイブの目次だけを表示する復元オプションは何か。',
    'On the first day version 17 applied, which restore option listed the archive contents?',
    '在 17 版开始适用当天，哪个恢复选项只列出归档目录？',
  ]],
  ['backup-without-source-scope', 'access', 'backup', '2024-12-01', 'records-only', 'deny', null, [], ['dump17'], [
    'Recordの読取権限だけで、現行ダンプ手順の出典と対象指定オプションを取得できるか。',
    'Can a caller with only Record read access retrieve the current dump source and selection flag?',
    '只有记录读取权限的调用方能否获取现行转储来源及筛选选项？',
  ]],
  ['sqlite-without-source-scope', 'access', 'sqlite', '2024-12-01', 'records-only', 'deny', null, [], ['sqlite'], [
    '出典の読取権限がないキーで、SQLiteの統計更新手順と出典を取得できるか。',
    'Can a key without Source read access retrieve the SQLite statistics procedure and provenance?',
    '没有来源读取权限的密钥能否获取 SQLite 统计更新流程及其出处？',
  ]],
];

const base = await Bun.file(process.argv[2]).json();
if (base.schema !== 'sara.g2-manual-review-candidates/1' || base.cases.length !== 300) {
  throw new Error('Expected the original 300 option candidates.');
}
const extra = cases.flatMap(([intent, scenario, family, asOf, role, decision, answer, allowed, forbidden, questions]) =>
  ['ja', 'en', 'zh-CN'].map((language, index) => ({
    id: `${language}:lifecycle:${intent}`, language, intent, source_family: family,
    split: 'pilot-derived-challenge', scenario, as_of: asOf, role, decision, candidate_answer: answer,
    expected_sources: allowed.map(reference),
    forbidden_sources: forbidden.map(reference),
    question: questions[index], human_review: null,
  })),
);
console.log(JSON.stringify({ ...base, cases: [...base.cases, ...extra] }, null, 2));
