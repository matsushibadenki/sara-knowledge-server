# Local synchronization for sparse spiking networks · 疎なSNNの接続別同期 · 稀疏 SNN 的逐连接同步

[English](#english) · [日本語](#日本語) · [简体中文](#简体中文) · [Reproduction / 再実行 / 复现](#reproduction--再実行--复现)

## English

Nguyen et al. advance each group once its upstream groups have delivered every spike that could arrive at its next simulated step. The lower bound is the shortest synaptic delay for each directed connection. A counter advances after publication, including silent steps, so messages can carry spikes only. The paper finds that partitioning has mixed effects and that GPU batching can provide higher throughput. [Preprint, §§III–V](https://arxiv.org/html/2612.48624v1)

We tested the scheduling idea in a small fixed-point leaky integrate-and-fire network. Four CPU threads each owned 64 units and ran 1,000 steps. All arms used the same dynamics, event-only payloads and input sequence. The controls synchronize every step or at the global minimum cross-group delay. The local variants use producer progress and per-link minimum delays. One variant also prevents a producer from publishing more than eight steps ahead of a consumer. Each run records spike delivery and queue sizes. Hardware was an Apple M4; timing includes thread creation and joining, with the network and input already prepared.

The 24 deterministic inputs ran twice per condition, with rotating mode order. Each p95 is the nearest rank over 48 timings. All **768 timed simulations** agreed on full spike timing and final potentials within each matched trial. Cross-group pulse and batch counts agreed as well. Three tests cover a delayed spike with a silent producer, cyclic group dependencies and rejection of zero delay.

| Condition | Global every step p95 | Global min-delay p95 | Local p95 | Local with lead limit p95 |
| --- | ---: | ---: | ---: | ---: |
| Sparse, unit cross delays | 9.664 ms | 9.928 ms | 6.179 ms | 5.807 ms |
| Sparse, mixed cross delays | 9.496 ms | 9.619 ms | 2.335 ms | 2.441 ms |
| Sparse, uniform eight-step cross delay | 9.915 ms | 1.635 ms | 2.113 ms | 2.465 ms |
| High activity, mixed cross delays | 12.682 ms | 11.966 ms | 7.547 ms | 5.781 ms |

Local synchronization won on mixed delays in both measurement blocks. Global min-delay scheduling won when long delays were uniform, giving a useful fallback. In the high-activity condition, the maximum observed single-inbox backlog was 256 pulses under global min-delay scheduling, 2,560 with unrestricted local scheduling, and 2,048 with the lead limit. The limit constrains clock lead. The measured inbox backlog remains a separate criterion.

The next research gate is to replay fixed delay graphs from SARA Engine workloads, check exact spike and output agreement under bounded memory, and compare p95 and throughput against the global min-delay control. This experiment exercises scheduling on synthetic networks. SARA Engine can use the result for candidate generation research, and the Knowledge Server validates applicable versions and access at release.

## 日本語

論文は、接続ごとの最短シナプス遅延から、次の時刻に届き得るスパイクがすべて送信済みかを判定し、条件を満たしたグループから進めます。発火がない時刻も進捗カウンタで伝え、メッセージは発火時だけ送ります。著者の測定では分割方式の効果にはばらつきがあり、バッチ処理のスループットではGPUが上回る条件もありました。 [論文 §III–V](https://arxiv.org/html/2612.48624v1)

固定小数点の簡易LIFモデルを、4グループ各64ユニット、1,000ステップで試しました。全方式で入力・更新式・発火時だけの送信をそろえました。対照は毎ステップの全体同期と、グループ間の全接続の最短遅延を使う全体同期です。接続別同期には、送信側が受信側を8ステップより先行しない構成も加えました。Apple M4で測り、時間にはスレッドの起動と終了を含め、ネットワークと入力の生成は分けました。

各条件で24入力を2回ずつ使い、方式の実行順を交互に変えました。p95は48計測の最近順位法で求めました。**計768回の計測**で、同じ入力・設定なら全方式の発火時刻と最終膜電位が一致しました。グループ間の配送件数と送信バッチ数も一致しました。遅延と無発火の送信側、循環依存、ゼロ遅延の拒否を対象に3試験が通過しました。

| 条件 | 毎ステップ全体同期 p95 | 最短遅延の全体同期 p95 | 接続別同期 p95 | 接続別＋先行制限 p95 |
| --- | ---: | ---: | ---: | ---: |
| 低発火・遅延1 | 9.664 ms | 9.928 ms | 6.179 ms | 5.807 ms |
| 低発火・遅延混在 | 9.496 ms | 9.619 ms | 2.335 ms | 2.441 ms |
| 低発火・遅延8で一律 | 9.915 ms | 1.635 ms | 2.113 ms | 2.465 ms |
| 高発火・遅延混在 | 12.682 ms | 11.966 ms | 7.547 ms | 5.781 ms |

遅延混在では、2回の計測とも接続別同期が速くなりました。遅延8で一律の条件では、最短遅延を使う全体同期が速く、対照として残す価値があります。高発火条件で、受信キュー1個の最大観測滞留は、最短遅延の全体同期256件、接続別同期2,560件、先行制限付き2,048件でした。先行時間とキュー滞留を別の指標として管理する必要があります。

次の研究では、SARA Engineの固定遅延グラフから実入力を再生し、メモリ量を制限した上で、発火列と出力の一致、p95、スループットを最短遅延の全体同期と比較します。今回の値は合成ネットワークの実行条件での測定値です。SARA Engine側で候補生成に使う余地を検証し、Knowledge Server側では返却前に版の有効性と権限を照合します。

## 简体中文

论文按每条连接的最短突触延迟判断下一仿真步可能到达的脉冲是否均已发送，让满足条件的组先推进。无发放的步也通过进度计数器表示完成，仅在发放时传送脉冲消息。原论文显示，分组方法的收益因情况而异，GPU 批处理在部分条件下具有更高吞吐量。 [论文 §III–V](https://arxiv.org/html/2612.48624v1)

试验采用固定点简化 LIF 模型，4 个 CPU 线程各处理 64 个单元，运行 1,000 步。各方案共用输入、状态更新规则和仅发放时发送的通信方式。对照为逐步全局同步与按全局最短组间延迟同步。逐连接方案另设一个变体，发送端最多领先接收端八步。使用 Apple M4，计时包括线程创建及回收，网络和输入预先生成。

每种条件使用 24 组固定输入，各运行两轮并轮换执行顺序。p95 采用 48 次计时的最近秩法。**768 次计时仿真**中，每次配对的完整发放时序和最终膜电位一致，组间脉冲与批次计数也一致。通过了延迟及静默发送端、环形依赖和拒绝零延迟三项测试。

| 条件 | 逐步全局同步 p95 | 全局最短延迟 p95 | 逐连接同步 p95 | 逐连接且限制领先 p95 |
| --- | ---: | ---: | ---: | ---: |
| 低活动、延迟均为 1 | 9.664 ms | 9.928 ms | 6.179 ms | 5.807 ms |
| 低活动、混合延迟 | 9.496 ms | 9.619 ms | 2.335 ms | 2.441 ms |
| 低活动、延迟均为 8 | 9.915 ms | 1.635 ms | 2.113 ms | 2.465 ms |
| 高活动、混合延迟 | 12.682 ms | 11.966 ms | 7.547 ms | 5.781 ms |

在混合延迟下，两轮试验均显示逐连接同步更快。延迟统一为 8 时，全局最短延迟同步更快，可继续作为对照。高活动条件下，单个接收队列最大观测积压为全局最短延迟 256 条、逐连接 2,560 条、限制领先后 2,048 条。领先步数与队列积压需分别核验。

下一步将用 SARA Engine 的固定延迟图和真实输入回放，在限定内存下核验发放时序与输出的一致性，并与全局最短延迟同步比较 p95 和吞吐量。本次测量使用合成网络。SARA Engine 可研究该方案作为候选生成的执行方式，Knowledge Server 在返回时核验版本和访问权限。

## Reproduction / 再実行 / 复现

```sh
mkdir -p tmp
rustc -O --test experiments/snn-local-synchronization.rs -o tmp/snn-local-test
tmp/snn-local-test
rustc -O experiments/snn-local-synchronization.rs -o tmp/snn-local
tmp/snn-local > tmp/snn-local-a.csv
tmp/snn-local > tmp/snn-local-b.csv
```

[Trial data / 逐試行ログ / 逐次数据](snn-local-synchronization.csv.gz)
