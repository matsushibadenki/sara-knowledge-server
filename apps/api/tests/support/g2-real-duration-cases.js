import { languages } from './g2-language-cases.js';

const timeout = ['en-US', 'ja', 'zh-CN'].map((lang) =>
  `https://developer.mozilla.org/${lang}/docs/Web/API/Window/setTimeout`);
function aws(path) {
  return ['', 'ja_jp/', 'zh_cn/'].map((locale) => `https://docs.aws.amazon.com/${locale}${path}`);
}
const pod = ['', 'ja/', 'zh-cn/'].map((locale) =>
  `https://kubernetes.io/${locale}docs/concepts/workloads/pods/pod-lifecycle/`);
const inactiveTab = [
  ['switching away', 'background', 'inactive'],
  ['別のタブに移', '裏に回', 'バックグラウンド', '非アクティブ'],
  ['切到另一个标签', '后台', '非活动', '不活动'],
];

export const documents = [
  {
    id: 'lambda-default-timeout',
    urls: aws('lambda/latest/dg/configuration-timeout.html'),
    title: ['Lambda event function default timeout', 'Lambdaイベント関数の既定タイムアウト', 'Lambda 事件函数默认超时'],
    note: [
      'For a Lambda event function the timeout setting starts at 3 seconds.',
      'Lambdaのイベント関数では、実行タイムアウトの初期設定は3秒。',
      'Lambda 事件函数的执行超时初始设置为 3 秒。',
    ],
    questions: [
      'If I leave a Lambda event function unchanged, when does execution time out?',
      'Lambdaのイベント関数を初期設定のまま動かすと、実行は何秒で打ち切られますか？',
      'Lambda 事件函数保持初始设置，执行多久会被终止？',
    ],
    fact: { operator: 'exact', value: 3, unit: 'second' },
    topic: [['lambda'], ['lambda'], ['lambda']],
    cue: [['event function', 'execution'], ['イベント関数', '実行'], ['事件函数', '执行']],
  },
  {
    id: 'queue-visibility-default',
    urls: aws('AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html'),
    title: ['SQS queue visibility timeout', 'SQSキューの可視性タイムアウト', 'SQS 队列的可见性超时'],
    note: [
      'A message fetched from an SQS queue is hidden from other consumers for 30 seconds by default.',
      'SQSのキューから読み取ったメッセージは、既定では30秒間ほかのコンシューマーに見えない。',
      '默认情况下，从 SQS 队列取出的消息会对其他消费者隐藏 30 秒。',
    ],
    questions: [
      'After an SQS worker takes a message, how long is it hidden by default?',
      'SQSのキューから受け取ったメッセージは、設定を変えなければ別の利用者に何秒間見えませんか？',
      '从 SQS 取走一条消息后，按默认设置其他消费者多久看不见它？',
    ],
    fact: { operator: 'exact', value: 30, unit: 'second' },
    topic: [['sqs'], ['sqs'], ['sqs']],
    cue: [['hidden', 'visibility'], ['見え', '可視性'], ['看不见', '可见性', '隐藏']],
  },
  {
    id: 'pod-grace-default',
    urls: pod,
    title: ['Kubernetes Pod termination grace period', 'Kubernetes Podの正常終了猶予', 'Kubernetes Pod 优雅终止期限'],
    note: [
      'Kubernetes normally grants a Pod 30 seconds to finish shutting down.',
      'KubernetesでPodを正常終了させるための既定の猶予は30秒。',
      'Kubernetes 通常给 Pod 30 秒时间完成优雅终止。',
    ],
    questions: [
      'How much time does a Kubernetes Pod get to finish shutting down normally?',
      'KubernetesでPodを消すとき、強制停止まで通常は何秒待ってもらえますか？',
      '在 Kubernetes 删除 Pod 时，默认留多久给它正常退出？',
    ],
    fact: { operator: 'exact', value: 30, unit: 'second' },
    topic: [['pod'], ['pod'], ['pod']],
    cue: [['shut', 'terminat', 'delete'], ['消す', '終了', '停止', '削除'], ['删除', '退出', '终止']],
  },
  {
    id: 'firefox-desktop-background',
    urls: timeout,
    title: ['Firefox desktop inactive-tab timer minimum', 'デスクトップ版Firefoxの非アクティブタブの最小待ち時間', 'Firefox 桌面版非活动标签页定时器下限'],
    note: [
      'In Firefox on desktop, an ordinary timer in an inactive tab has a minimum delay of one second.',
      'デスクトップ版Firefoxでは、アクティブでないタブの通常のタイマーは最低1秒待つ。',
      'Firefox 桌面版的非活动标签页中，普通定时器的最短延迟为 1 秒。',
    ],
    questions: [
      'On my computer, what is the shortest Firefox timer delay in a background tab?',
      'PCのFirefoxで、裏に回したタブのタイマーは最短で何秒後に動きますか？',
      '电脑上的 Firefox 把标签页切到后台后，普通定时器最快多久触发？',
    ],
    fact: { operator: 'minimum', value: 1, unit: 'second' },
    topic: [['firefox'], ['firefox'], ['firefox']],
    cue: inactiveTab,
    platform: [['computer', 'desktop', 'pc'], ['pc', 'デスクトップ', 'パソコン'], ['电脑', '桌面']],
  },
  {
    id: 'firefox-android-background',
    urls: timeout,
    title: ['Firefox Android inactive-tab timer minimum', 'Android版Firefoxの非アクティブタブの最小待ち時間', 'Firefox 安卓版非活动标签页定时器下限'],
    note: [
      'In Firefox for Android, a timer in an inactive tab has a minimum delay of 15 minutes.',
      'Android版Firefoxでは、アクティブでないタブのタイマーの待ち時間は最低15分。',
      'Firefox 安卓版的非活动标签页中，定时器的延迟至少为 15 分钟。',
    ],
    questions: [
      'On Android, how soon can a Firefox timer run after switching away to another tab?',
      'AndroidのFirefoxで別のタブに移ったら、元のタブのタイマーは最低何分待たされますか？',
      '安卓上的 Firefox 切到另一个标签页后，原标签的定时器至少等几分钟？',
    ],
    fact: { operator: 'minimum', value: 15, unit: 'minute' },
    topic: [['firefox'], ['firefox'], ['firefox']],
    cue: inactiveTab,
    platform: [['android'], ['android'], ['android', '安卓']],
  },
];

export const holds = [
  { id: 'unspecified-firefox-platform', reason: 'ambiguous_procedure', questions: [
    'How long does Firefox make timers wait in a background tab?',
    'Firefoxで裏に回したタブのタイマーは最低どのくらい待ちますか？',
    'Firefox 切到后台的标签页里，定时器至少需要等多久？',
  ] },
  { id: 'undocumented-fifo-retention', reason: 'unresolved_procedure', questions: [
    'What is the default retention time for SQS FIFO messages?',
    'SQSのFIFOキューでは、メッセージを既定でどのくらい保存しますか？',
    'SQS 的 FIFO 队列默认把消息保留多长时间？',
  ] },
];

export function resolveRealProcedure(question, language) {
  const locale = languages.indexOf(language);
  const normalized = question.normalize('NFKC').toLowerCase();
  const has = (terms) => terms.some((term) => normalized.includes(term));
  const topic = documents.filter((item) => has(item.topic[locale]));
  const explicit = topic.filter((item) => item.platform && has(item.platform[locale]));
  const candidates = (explicit.length ? explicit : topic).filter((item) => has(item.cue[locale]));
  if (candidates.length > 1) return { id: null, reason: 'ambiguous_procedure' };
  if (candidates.length === 1) return { id: candidates[0].id, reason: null };
  return { id: null, reason: 'unresolved_procedure' };
}
