import { test } from 'bun:test';
import manifest from './support/g3-git-development-sources.json';
import { runManualVectorLoad } from './support/g3-manual-vector-load.js';

const benchmark = process.env.RUN_G3_GIT_VECTOR_LOAD === '1' ? test : test.skip;
const queries = {
  'en-US': {
    stash: ['How can I switch branches without committing my unfinished changes?', 'How do I restore work that I put aside earlier?'],
    bisect: ['Which commit first made this test fail?', 'How can I narrow down a regression between two known revisions?'],
    submodule: ['Why are the nested directories empty after cloning this project?', 'Which commit of a nested repository does the parent project track?'],
  },
  ja: {
    stash: ['未コミットの変更を残したまま別ブランチに移るには？', '一時退避した作業を元の作業ツリーに戻せますか？'],
    bisect: ['どのコミットからテストが失敗し始めたか調べたいです', '正常と異常が分かっているときに履歴を二分探索できますか？'],
    submodule: ['複製したプロジェクトのサブモジュールも最初から取得できますか？', '依存リポジトリのどのコミットを親側が記録しますか？'],
  },
  'zh-CN': {
    stash: ['有未提交的改动时怎样先切换到另一个分支？', '如何把临时保存的修改恢复到工作区？'],
    bisect: ['怎么找出是哪次提交开始导致测试失败的？', '已知正常和故障版本，怎样缩小历史范围？'],
    submodule: ['克隆后子模块目录还是空的，怎么一起下载？', '父仓库如何指定嵌套仓库使用哪个提交？'],
  },
};
const absent = [
  'How do I see which tag a signing key signed?',
  'Where can I find the remote server port number?',
  '署名の有効期限を確認するコマンドは何ですか？',
  '差分の背景色を変更するにはどうすればよいですか？',
  '如何修改终端里差异输出的颜色？',
  '哪个配置项能关闭传输压缩？',
];
const otherSections = [
  'A detached HEAD points to a commit instead of a named branch.',
  'Amend the latest commit to update the recorded message or stage additional files.',
  'A merge conflict occurs when both sides modify the same lines.',
  'チェックアウトしたブランチは履歴の特定のコミットを指す。ブランチを確認してから変更を加える。',
  '競合を解決したファイルをステージし、マージを完了する。変更の一覧はステータスに表示する。',
  '远程跟踪分支会在获取更新后移动到新的提交。合并之前先核对历史。',
  '暂存区决定下一次提交包含哪些改动。冲突解决后可以继续合并。',
];
const documents = manifest.sources.map((source) => {
  const [q, alternate] = queries[source.language][source.operation];
  return { ...source, q, alternate };
});

benchmark('G3 natural queries on Git documentation outside the Kubernetes corpus', async () => {
  await runManualVectorLoad({ documents, otherSections, absent,
    scale: Number(process.env.G3_LOAD_SCALE || '10000') });
}, 600_000);
