import { test } from 'bun:test';
import { queries, absent } from './support/g3-browser-api-queries.js';
import manifest from './support/g3-browser-api-development-sources.json';
import { runManualVectorLoad } from './support/g3-manual-vector-load.js';

const benchmark = process.env.RUN_G3_BROWSER_API_VECTOR_LOAD === '1' ? test : test.skip;
const otherSections = [
  'Session history tracks previously visited pages inside a browsing context.',
  'A resize callback provides the observed element size after layout.',
  'A task in a dedicated worker cannot manipulate the DOM directly.',
  'フォームの入力内容を保存すると、ページを開き直したときに表示できる。',
  '現在のビューポートの寸法はウィンドウのリサイズイベントで確認できる。',
  '页面的布局变化可能使元素尺寸变化，回调会收到新的宽度和高度。',
  '后台工作线程通过任务队列处理事件，网页仍然可以正常响应。',
];
const documents = manifest.sources.map((source) => {
  const [q, alternate] = queries[source.language][source.operation];
  return { ...source, q, alternate };
});

benchmark('G3 natural queries on previously unused browser API references', async () => {
  await runManualVectorLoad({ documents, otherSections, absent,
    scale: Number(process.env.G3_LOAD_SCALE || '10000') });
}, 600_000);
