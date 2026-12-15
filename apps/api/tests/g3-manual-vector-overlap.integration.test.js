import { test } from 'bun:test';
import { queries, absent } from './support/g3-manual-vector-queries.js';
import manifest from './support/g3-manual-vector-development-sources.json';
import { runManualVectorLoad } from './support/g3-manual-vector-load.js';

const benchmark = process.env.RUN_G3_MANUAL_VECTOR_LOAD === '1' ? test : test.skip;
const documents = manifest.sources.map((doc) => {
  const [q, fallback] = queries[doc.language][doc.operation];
  return { ...doc, title: doc.operation, q, fallback };
});
const otherSections = [
  'NetworkStatus changes when a browser goes offline. The event is used to refresh a connectivity indicator.',
  'Map keys compare by identity. The entries iterator returns pairs in insertion order.',
  'The MutationObserver disconnect method stops delivering notices for changes to the DOM tree.',
  '履歴の状態が変わると popstate イベントが発生します。現在の履歴項目の状態を参照できます。',
  '画面外の作業には requestIdleCallback を使い、メインスレッドの空き時間に実行します。',
  '要素が画面に入るタイミングは IntersectionObserver を使って検出できます。',
  '通过 Web Storage 记录偏好设置。会话存储在关闭页面后清除。',
  '使用变更观察器检测节点树的变化。停止时可调用 disconnect。',
  '在空闲时段安排任务，让浏览器优先处理动画和输入。',
];

benchmark('G3 multilingual manual search and overlapping corrections across 100k Records', async () => {
  await runManualVectorLoad({ documents, otherSections, absent,
    correctionWaves: ['AbortController.abort'], noIntactTerms: true });
}, 600_000);
