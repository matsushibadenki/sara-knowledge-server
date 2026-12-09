import { test } from 'bun:test';
import manifest from './support/g3-manual-vector-development-sources.json';
import { runManualVectorLoad } from './support/g3-manual-vector-load.js';

const benchmark = process.env.RUN_G3_MANUAL_VECTOR_LOAD === '1' ? test : test.skip;
const queries = {
  'en-US': {
    'AbortController.abort': ['asynchronouz operatoin', 'asynchronouz operation'],
    'URLSearchParams.getAll': ['parameterr valuse', 'parameterr values'],
    'ResizeObserver.observe': ['observign svgElemant', 'observign SVGElement'],
  },
  ja: {
    'AbortController.abort': ['非同期操業 フェッチリクエス卜', '非同期操作 リクエス卜'],
    'URLSearchParams.getAll': ['検索パラメータ列 関連付け値', '検索パラメーター 関連付け値'],
    'ResizeObserver.observe': ['指定さえた 監視を開姶', '指定された 監視を開姶'],
  },
  'zh-CN': {
    'AbortController.abort': ['异步操做完成 响应主休', '异步操作 响应主休'],
    'URLSearchParams.getAll': ['指定查询参量 所有值列表', '指定查询参数 所有值列表'],
    'ResizeObserver.observe': ['监听指订 SVGelemant', '监听指定 svgElemant'],
  },
};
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
const absent = ['asynchronism collaterral', 'speciefied entrustmant', 'パラメータ職位 検索人員',
  '要素色味差 調色見本', '指定时间戳 响应公文', '历史文献表 存档签章'];

benchmark('G3 multilingual manual search and overlapping corrections across 100k Records', async () => {
  await runManualVectorLoad({ documents, otherSections, absent,
    correctionWaves: ['AbortController.abort'], noIntactTerms: true });
}, 600_000);
