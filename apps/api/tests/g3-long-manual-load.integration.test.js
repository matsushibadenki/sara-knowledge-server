import { test } from 'bun:test';
import manifest from './support/g3-long-manual-development-sources.json';
import { runManualVectorLoad } from './support/g3-manual-vector-load.js';

const benchmark = process.env.RUN_G3_LONG_MANUAL_LOAD === '1' ? test : test.skip;
const mixedContent = process.env.G3_MIXED_CONTENT === '1';
const measurePhases = process.env.G3_MEASURE_SEARCH_PHASES === '1';
const probeHnsw = process.env.G3_PROBE_HNSW_ALLOCATION === '1';
const sustainedCycles = Number(process.env.G3_SUSTAINED_CORRECTION_CYCLES || '0');
const queries = {
  'en-US': {
    margin: ['Can positive margins expand the root bounding rectangle?', 'Why do returned margin offsets have four components?'],
    storage: ['How do I estimate storage usage and quota for this origin?', 'Which value describes storage allowance measured in bytes?'],
    channel: ['How can a receiver read the incoming message payload?', 'What fires when a broadcast message arrives on the channel?'],
  },
  ja: {
    margin: ['正の余白でルートの境界矩形を広げられますか？', '返される余白は常に4成分ですか？'],
    storage: ['オリジンのストレージ使用量と割当量はどう推定しますか？', 'ストレージ容量の推定値は何バイトですか？'],
    channel: ['受信したメッセージのデータを取得するには？', 'メッセージが届いた時のイベントは何ですか？'],
  },
  'zh-CN': {
    margin: ['如何通过正外边距扩大根元素边界矩形？', '返回的外边距字符串有几个分量？'],
    storage: ['怎样估算当前来源的存储用量与配额？', '存储使用量以字节表示吗？'],
    channel: ['如何从消息事件中获取收到的数据？', '频道收到广播时会触发什么事件？'],
  },
};
const common = [
  'Start the verification with a fresh test page. Record the client build, time and settings in the run log. Keep a copy of the diagnostic output so the next maintainer can reproduce the behavior.',
  '試験は空のページで始める。使ったブラウザーのバージョン、実行時刻、設定値を作業票に残す。再現に必要な診断ログは、調査を続ける担当者が確認できる場所へ保存する。',
  '从空白测试页面开始。记录浏览器版本、运行时间及设置。保存诊断输出，以便后续维护者在复测时对照。检查完毕后关闭测试页面，并将环境恢复为初始状态。',
];
const otherSections = [
  'The inspection team reviews layout screenshots and applies the publication checklist. Collect the render log and compare the device profile before filing a report.',
  '別のページの設定を比較し、通知の時刻と診断画面を作業票に記録する。調査時に取得した記録は補足資料として保管する。',
  '检查浏览器页面的布局截图和界面配置。将复测使用的设备型号和测试结果登记到报告，便于下次继续诊断。',
].map((section) => [section, ...common, section, ...common, ...common].join('\n\n'));
const absent = [
  'How do I enable background geolocation reporting?',
  'Can I change the playback volume of a speech synthesizer?',
  '音声合成の再生速度を変更できますか？',
  'ページから端末の温度センサーを読み取れますか？',
  '怎么调用语音合成调整语速？',
  '能否查询显卡风扇的转速？',
];
const documents = manifest.sources.map((source) => {
  const [q, alternate] = queries[source.language][source.operation];
  // Keep the answer between shared sections, away from the title and the end.
  const excerpt = [...common, ...common, source.excerpt, ...common, ...common].join('\n\n');
  const content = !mixedContent || source.operation === 'margin' ? { text: excerpt }
    : { text: source.operation === 'storage' ? excerpt : source.excerpt, settings: { audience: 'browser developers' } };
  return { ...source, q, alternate, fallback: q, excerpt, content, minimumChunks: 2 };
});

benchmark('G3 long manuals and long distractors during Source corrections', async () => {
  await runManualVectorLoad({ documents, otherSections, absent, longDistractors: true, mixedContent, measurePhases, probeHnsw,
    profileSearch: process.env.G3_PROFILE_SEARCH === '1',
    explainSearch: process.env.G3_EXPLAIN_SEARCH === '1',
    correctionWaves: ['margin', 'storage', 'channel'],
    sustainedCycles,
    fixedCorpus: process.env.G3_FIXED_CORPUS,
    seedOnly: process.env.G3_SEED_FIXED_CORPUS === '1',
    wavePauseMs: Number(process.env.G3_WAVE_PAUSE_MS || (sustainedCycles ? '3500' : '10000')),
    scale: Number(process.env.G3_LOAD_SCALE || '10000') });
}, 1_800_000);
