import { test } from 'bun:test';
import { queries, absent } from './support/g3-kubernetes-queries.js';
import manifest from './support/g3-kubernetes-development-sources.json';
import { runManualVectorLoad } from './support/g3-manual-vector-load.js';

const benchmark = process.env.RUN_G3_KUBERNETES_VECTOR_LOAD === '1' ? test : test.skip;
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

benchmark('G3 Kubernetes natural queries under sequential waves of Source correction', async () => {
  await runManualVectorLoad({ documents, otherSections, absent,
    correctionWaves: ['readiness', 'schedule', 'quota', 'disruption', 'autoscaling', 'configmap'],
    wavePauseMs: Number(process.env.G3_WAVE_PAUSE_MS ?? '12000'),
    scale: Number(process.env.G3_LOAD_SCALE || '100000') });
}, 600_000);
