import { test } from 'bun:test';
import manifest from './support/g3-kubernetes-development-sources.json';
import { runManualVectorLoad } from './support/g3-manual-vector-load.js';

const benchmark = process.env.RUN_G3_KUBERNETES_VECTOR_LOAD === '1' ? test : test.skip;
const queries = {
  'en-US': {
    readiness: ['Why is my pod still running but the service sends no traffic?', 'Which readiness probe failure keeps a container out of rotation?'],
    schedule: ['How can I schedule a backup job to run every night?', 'Does a CronJob start a new job on each scheduled run?'],
    quota: ['How do I cap total resource usage for one namespace?', 'Can a namespace quota limit how many objects our team creates?'],
    disruption: ['How many replicas can go offline during a node drain?', 'Can a disruption budget keep some pods alive during eviction?'],
    autoscaling: ['How can CPU utilization automatically change the replica count?', 'Can a HorizontalPodAutoscaler add or remove replicas based on metrics?'],
    configmap: ['How can a Pod read configuration as environment variables?', 'Can I mount ConfigMap settings as files in a volume?'],
  },
  ja: {
    readiness: ['Podは動いているのに Service からトラフィックが届かないのはなぜ？', 'Readiness Probe に失敗した Pod は通信から外れますか？'],
    schedule: ['毎晩 バックアップ を走らせる定期ジョブはどう設定しますか？', 'CronJob は指定した時刻のたびに新しい Job を作りますか？'],
    quota: ['名前空間 ごとにチームのリソース使用量に上限を設けたいです', 'ResourceQuota でオブジェクトの作成数も制限できますか？'],
    disruption: ['ノードをドレインするとき レプリカ を何個止めてよいですか？', 'PodDisruptionBudget で同時に停止する Pod を制限できますか？'],
    autoscaling: ['CPU使用率が上がったときにレプリカ数を自動で増やせますか？', 'HorizontalPodAutoscaler はどんな指標で Pod の数を変えますか？'],
    configmap: ['Podに機密ではない設定を環境変数として渡すには？', 'ConfigMap の設定をボリューム内のファイルとして読み込めますか？'],
  },
  'zh-CN': {
    readiness: ['为什么 Pod 还在运行，Service 却没有给它发送流量？', '就绪探针 失败时服务会把这个容器摘掉吗？'],
    schedule: ['怎样安排一个 Job 每晚自动备份？', 'CronJob 到了计划时间会创建新的 Job 吗？'],
    quota: ['怎么限制一个 命名空间 占用的资源总量？', '资源配额 可以限制团队创建的对象数量吗？'],
    disruption: ['腾空节点时如何限制同时不可用的 应用副本？', 'PodDisruptionBudget 能让驱逐期间保留几个 Pod 吗？'],
    autoscaling: ['CPU利用率升高时怎样自动增加副本数？', 'HorizontalPodAutoscaler 可以根据观测指标调整 Pod 数量吗？'],
    configmap: ['怎样把非机密配置作为环境变量传给 Pod？', 'ConfigMap 可以挂载成卷中的配置文件吗？'],
  },
};
const refreshProbes = {
  readiness: 'readiness traficc',
  schedule: 'cronjob schedulng',
  quota: 'resourcequota namespce',
  disruption: 'poddisruptionbudget evicton',
  autoscaling: 'horizontalpodautoscaler scaleing',
  configmap: 'configmap environmnt',
};
const documents = manifest.sources.map((source) => {
  const [q, alternate] = queries[source.language][source.operation];
  return { ...source, q, alternate, fallback: refreshProbes[source.operation] };
});
// Synthetic background passages with terminology shared by the indexed manuals.
const otherSections = [
  'Pod resource requests influence scheduler placement; CPU limits apply to a container.',
  'The node controller checks conditions and records when kubelet heartbeats are lost.',
  'A deployment manages replicaset rollouts and retains revision history for rollback.',
  'An admission webhook may validate object updates and applies a failure policy.',
  'Serviceはラベルセレクターを利用してPodを選択し、通信先を管理します。',
  'デプロイメントの更新では、更新前後のReplicaSetとロールアウトの進行を確認します。',
  'コンテナのCPUリクエストは、スケジューラーが配置先を選ぶ際に使用します。',
  '通过标签选择器找到 Service 的后端 Pod，并通过服务发现取得地址。',
  '容器的资源请求用于调度，应用副本的滚动更新由 Deployment 管理。',
  '准入控制在对象变更写入之前验证请求，节点状态由控制面观测。',
];
const absent = [
  'How do I rotate the certificate for my ingress controller?',
  'How can I inspect DNS forwarding and resolver logs?',
  'Can I change the encryption key used for persistent volumes?',
  'Ingress の TLS 証明書を更新するコマンドは何ですか？',
  'クラスタのDNS転送先と名前解決ログをどこで確認しますか？',
  '永続ボリュームの暗号化キーを変更する方法は？',
  '如何更新 Ingress 控制器使用的 TLS 证书？',
  '怎样查看集群 DNS 的转发和解析日志？',
  '可以更换持久卷使用的加密密钥吗？',
];

benchmark('G3 Kubernetes natural queries under sequential waves of Source correction', async () => {
  await runManualVectorLoad({ documents, otherSections, absent,
    correctionWaves: ['readiness', 'schedule', 'quota', 'disruption', 'autoscaling', 'configmap'],
    wavePauseMs: Number(process.env.G3_WAVE_PAUSE_MS ?? '12000'),
    scale: Number(process.env.G3_LOAD_SCALE || '100000') });
}, 600_000);
