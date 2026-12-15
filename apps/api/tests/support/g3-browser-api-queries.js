export const queries = {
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

export const absent = [
  'Which CSS rule adjusts gaps between grid columns?',
  'How do I mute audio from all embedded videos?',
  '二段組みの列間隔を変更するCSSは何ですか？',
  'すべての埋め込み動画の音声をミュートするには？',
  '怎么修改两列网格之间的间距？',
  '如何把所有嵌入视频的音频静音？',
];
