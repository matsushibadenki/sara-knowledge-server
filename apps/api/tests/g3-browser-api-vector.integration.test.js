import { test } from 'bun:test';
import manifest from './support/g3-browser-api-development-sources.json';
import { runManualVectorLoad } from './support/g3-manual-vector-load.js';

const benchmark = process.env.RUN_G3_BROWSER_API_VECTOR_LOAD === '1' ? test : test.skip;
const queries = {
  'en-US': {
    storage: ['What keeps browser data available after I close and reopen a page?', 'Can pages from different origins read the same stored values?'],
    intersection: ['How can I load images as they enter the viewport?', 'Which callback fires when visibility passes a threshold?'],
    broadcast: ['How do I send a message to another tab on this site?', 'Can workers receive messages sent by tabs on the same origin?'],
  },
  ja: {
    storage: ['ページを閉じたあともブラウザーに保存したデータは残りますか？', '異なるオリジンのページから同じ保存領域を読み取れますか？'],
    intersection: ['画面に入った画像だけ読み込むにはどうすればよいですか？', '可視率がしきい値を超えるとコールバックが呼ばれますか？'],
    broadcast: ['同じサイトを開いている別のタブへメッセージを送るには？', 'タブから送ったメッセージをワーカーでも受け取れますか？'],
  },
  'zh-CN': {
    storage: ['关掉网页后重新打开，之前保存的数据会保留吗？', '不同源的网页可以读取同一份存储数据吗？'],
    intersection: ['如何等图像进入视口再加载它？', '元素的可见比例达到阈值时会触发哪个回调？'],
    broadcast: ['怎样给同一个网站的另一个标签页发消息？', '工作线程能收到标签页发过来的消息吗？'],
  },
};
const absent = [
  'Which CSS rule adjusts gaps between grid columns?',
  'How do I mute audio from all embedded videos?',
  '二段組みの列間隔を変更するCSSは何ですか？',
  'すべての埋め込み動画の音声をミュートするには？',
  '怎么修改两列网格之间的间距？',
  '如何把所有嵌入视频的音频静音？',
];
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
