import { test } from 'bun:test';
import { queries, absent } from './support/g3-observers-queries.js';
import manifest from './support/g3-observers-development-sources.json';
import { runManualVectorLoad } from './support/g3-manual-vector-load.js';

const benchmark = process.env.RUN_G3_OBSERVERS_VECTOR_LOAD === '1' ? test : test.skip;
const otherSections = [
  'An observer can notify a callback when the observed target changes.',
  'The inspection panel can print recorded entries for each target.',
  'The browser layout inspector displays box dimensions for the selected element.',
  '監視対象の変更は通知として確認できる。診断画面では通知の種類を表示する。',
  'ブラウザーの確認画面に対象の状態とコールバックの記録を表示する。',
  '观察目标发生变化时，回调会收到通知，诊断面板可以显示处理结果。',
  '浏览器检查器能查看当前元素的布局和框的尺寸。',
];
const commonSections = {
  'en-US': [
    'During maintenance, verify the observer callback is installed before opening the inspection panel.',
    'The trace panel reports notifications from several observers at once. Match the target in the log to your example.',
    'In a test page, change one setting per run and label the callback output with the component being inspected.',
    'Stop monitoring at the end of the session so later updates go to the expected component.',
  ],
  ja: [
    '動作確認では、まずコールバックを登録してからブラウザーの確認画面を開く。複数の監視を同時に動かす場合は、ログに表示される対象をテスト中の要素と照合する。',
    '設定を一つずつ変更し、監視対象ごとに名前を変えて通知を記録する。試験終了後は監視を終了し、別の画面で記録した通知と区別する。',
    '再現には小さなページを使う。診断時はテストの条件と設定値を控え、再実行したときの通知と一緒に比較する。',
  ],
  'zh-CN': [
    '验证时先注册回调，再打开浏览器检查器。多个观察器同时工作时，用日志中的目标标识对应当前示例。',
    '每次只调整一个选项，并按组件分别记录回调输出。测试完成后停止监视，避免后续更新与本次记录混在一起。',
    '复现时请使用简化的页面，将设置值与观察结果一同记录，再与下一次运行的输出进行比较。',
  ],
};
const documents = manifest.sources.map((source) => {
  const [q, alternate] = queries[source.language][source.operation];
  const appendix = commonSections[source.language].join('\n\n');
  return { ...source, q, alternate, excerpt: [source.excerpt, appendix, appendix, appendix].join('\n\n'), minimumChunks: 2 };
});

benchmark('G3 observer questions with similar terminology and multiple chunks', async () => {
  await runManualVectorLoad({ documents, otherSections, absent,
    scale: Number(process.env.G3_LOAD_SCALE || '10000') });
}, 600_000);
