export const queries = {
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

export const absent = [
  'How do I start playback after a keyboard shortcut?',
  'How can I read the GPU temperature from a browser?',
  '埋め込み動画の字幕を別ファイルで読み込むには？',
  '端末の振動パターンを設定するには？',
  '如何读取显卡的温度？',
  '怎么设置浏览器的新标签页背景？',
];
