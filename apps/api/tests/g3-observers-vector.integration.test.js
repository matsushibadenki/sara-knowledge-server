import { test } from 'bun:test';
import manifest from './support/g3-observers-development-sources.json';
import { runManualVectorLoad } from './support/g3-manual-vector-load.js';

const benchmark = process.env.RUN_G3_OBSERVERS_VECTOR_LOAD === '1' ? test : test.skip;
const queries = {
  'en-US': {
    mutation: ['How do I monitor added child nodes and their descendants?', 'Which option reports child nodes removed from my target?'],
    performance: ['Can I receive performance entries recorded before observation began?', 'How do I select the performance entry type to observe?'],
    resize: ['Where are the border box dimensions for each fragment?', 'Which dimensions follow the inline and block directions?'],
  },
  ja: {
    mutation: ['子ノードの追加を子孫まで検知するには？', '監視した対象の子ノードが削除されたら通知できますか？'],
    performance: ['監視を開始する前の記録済みエントリーも取得できますか？', 'パフォーマンスエントリーの種類を指定するには？'],
    resize: ['要素の断片ごとに境界ボックスの寸法を得るには？', 'インライン方向とブロック方向の大きさはどこに入りますか？'],
  },
  'zh-CN': {
    mutation: ['怎么监视后代中添加或删除的子节点？', '如何让观察目标节点的所有后代也能收到变化通知？'],
    performance: ['怎么接收启动观察之前记录的性能条目？', '怎样为性能条目指定观察的类型？'],
    resize: ['如何获取每个布局片段对应的边框盒尺寸？', '哪个字段返回逻辑方向上的尺寸？'],
  },
};
const absent = [
  'How do I start playback after a keyboard shortcut?',
  'How can I read the GPU temperature from a browser?',
  '埋め込み動画の字幕を別ファイルで読み込むには？',
  '端末の振動パターンを設定するには？',
  '如何读取显卡的温度？',
  '怎么设置浏览器的新标签页背景？',
];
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
