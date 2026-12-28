# Visual evidence from images · 画像の根拠確認 · 图像证据核验

[English](#english) · [日本語](#日本語) · [简体中文](#简体中文) · [Reproduction / 再実行 / 复现](#reproduction--再実行--复现)

## English

Six newly generated 1440 × 1440 PNG pages cover an inspection table and a control diagram in each language. Each page has two answerable questions and one with a missing note. The value and its unit appear in separate panels, with the unit in a distant footnote or legend. The fixed grid and explicit item and note IDs make this a test of evidence selection and release with scan-like images. Independent scanned originals, unlabelled regions, and automatic layout segmentation remain open.

Both arms share Apple Vision OCR on 320 × 320 tile previews and the same release rules. The staged arm follows a unique item → reference → note link and sends those two original 480 × 480 regions as one image. If the link is unresolved, it uses the whole-page call budget and abstains when the required link remains unverified. The whole-page arm always sends the original page. Both use one image and one call per question, with the same warm model, prompt, context cap, output cap, and seed. Ingestion OCR is timed separately. Request time includes Asset hash verification, database checks, image preparation, inference, and release. Trials interleave the two arms. Ollama's automatic prefix caching remains enabled.

| Metric | Whole page | Staged |
| --- | ---: | ---: |
| Exact value and unit | 3/12 | 6/12 |
| Both required citation regions | 3/12 | 6/12 |
| Correct value, unit, and both citations | 3/12 | 6/12 |
| Correct holds with missing evidence | 6/6 | 6/6 |
| All holds | 15/18 | 12/18 |
| Median request time | 8.21 s | 2.42 s |
| Request p95 | 9.40 s | 3.03 s |
| Reported prompt tokens, total | 38,334 | 19,434 |

The combined score rose from 1/4 to 2/4 in each language. Both arms withheld all six missing-note cases and returned zero incorrect answers. All six answerable seconds questions still abstained with staging. An English table replay returned uppercase `S` with duplicate region IDs after cropping. Whole-page replay cited the wrong footnote and read its `ms` unit. Treat the latency result as a single warm, mixed-cache run. With 18 queries per arm, nearest-rank p95 is the maximum. Page OCR took 1.30 s at the median, including a 25.29 s first invocation in the six-page sample. On Apple M4 with 32 GiB, the highest sampled Ollama runner RSS was 1.97 GiB over the latter 24 requests, spanning both arms. Samples exclude earlier requests and do not measure peak GPU memory or a per-arm difference.

Across eight late-change trials and eight subsequent retries, zero invalid values or citations were returned. Corrections and withdrawals led to abstention. Removing either `assets:read` or `sources:read` led to denial. Subsequent attempts and a separate tampered-PNG test dispatched no model call. The harness also passed the three existing exact-path integration tests. Next, verify citation labels and unit transcription on independent scans with unlabelled or irregular layouts before considering wider use.

The probe uses reviewed Record versions and pinned Source revisions in disposable PostgreSQL. The original PNG bytes come from fixture files with registered Asset metadata. Each returned citation includes the original hash, Source and Record versions, page, and pixel coordinates. Database eligibility and the caller's API-key scopes are checked before dispatch and again when the response is assembled. The lifecycle tests replay a valid model candidate at the release boundary to isolate invalidation behavior. The experiment runs as a test harness.

## 日本語

英語・日本語・簡体字中国語で点検表と制御系統図を各1枚、計6枚の1440 × 1440 PNGを新規作成しました。各ページに、数値と単位を答えられる2問と、参照先が欠けた1問があります。単位は数値欄から離れた脚注または凡例に置きました。固定グリッドと項目・注記IDを用いた画像の試験です。独立したスキャン原本、IDのない参照、レイアウトの自動分割は今後の検証項目です。

両方式ともApple Visionで320 × 320の領域プレビューを読み取り、同じ回答条件を使います。段階方式は項目から参照IDをたどり、注記が一意なら原本の480 × 480の2領域を画像1枚にまとめます。つながりが確定しなければ全ページを1回処理し、必要な根拠を照合できなければ保留します。全ページ方式は毎回原本を渡します。両方式で、ウォームアップ済みのモデル、プロンプト、文脈長・出力上限、シード、設問ごとの1画像・1呼び出しをそろえました。事前OCRは別計時とし、照会時間にはハッシュ照合、DB確認、画像準備、推論、応答組み立てを含めました。実施順は交互にし、Ollamaの自動プレフィックスキャッシュを有効にしたまま測定しました。

| 指標 | 全ページ | 段階方式 |
| --- | ---: | ---: |
| 数値・単位の正答 | 3/12 | 6/12 |
| 必要な両領域の引用 | 3/12 | 6/12 |
| 正答と両引用 | 3/12 | 6/12 |
| 根拠欠落時に正しく保留 | 6/6 | 6/6 |
| 全保留 | 15/18 | 12/18 |
| 照会時間の中央値 | 8.21 s | 2.42 s |
| 照会p95 | 9.40 s | 3.03 s |
| 報告された入力トークン合計 | 38,334 | 19,434 |

正答と両引用が揃った件数は、各言語とも4問中1問から2問になりました。両方式とも注記のない6問はすべて保留し、誤答を返した件数は0です。段階方式でも、秒単位を問う6問は保留が残りました。英語の表を再生すると、切り出し方式は大文字の `S` と重複した領域番号を返し、全ページ方式では別の脚注を引用して `ms` と読みました。遅延はウォームアップ後の1回の比較で、各方式18件の最近順位法によるp95は最大値です。事前OCRは中央値1.30秒、初回25.29秒でした。Apple M4・32 GiB環境で後半24照会の両方式を計測したOllamaランナーの最大観測RSSは1.97 GiBでした。全期間のピークやGPUメモリ、方式別の差は未計測です。

応答直前の変更8件と変更後の再照会8件で、無効な値・引用の返却は0件でした。訂正・撤回では保留し、`assets:read` または `sources:read` の削除では拒否しました。変更後の再照会と原本の改変試験では、モデルを呼び出しませんでした。既存の根拠経路の統合テスト3件も通過しました。次は領域番号と単位の読み取りを改善し、参照IDのない不規則なレイアウトを含む独立したスキャン原本で検証します。

隔離したPostgreSQLに、承認済みRecordと固定した出典版を登録しました。原本PNGはAssetメタデータを登録したローカルの試験ファイルから読みます。引用には原本のハッシュ、SourceとRecordの版、ページとピクセル座標を含めます。推論の呼び出し前と応答組み立て時に、DBで出典版とAPIキーの権限を再照合します。訂正などの試験では、推論結果の形式を満たす候補を再生し、応答直前の失効判定を確認しました。試作は評価ランナーとして実行します。

## 简体中文

新生成六张 1440 × 1440 的 PNG 页面，英语、日语、简体中文各包含一张检查表和一张控制示意图。每页有两道可回答的问题和一道缺少注释的问题。数值与单位分处不同区域，单位位于远处的脚注或图例中。试验采用固定网格和明确的项目及注释编号。独立扫描原件、没有编号的引用和自动版面分割仍需验证。

两种方式均使用 Apple Vision 对 320 × 320 的区域预览执行 OCR，并采用相同的回答条件。分层方式按项目的引用编号找到唯一注释，将两个 480 × 480 原图区域合为一张图像。无法确定关联时，在预算内执行一次整页推理，必要证据仍无法核验时暂缓作答。整页方式每次输入原图。两种方式使用相同的预热模型、提示词、上下文和输出上限、随机种子，每题输入一张图像并调用一次模型。入库 OCR 单独计时。查询用时包括哈希校验、数据库核查、图像准备、推理和响应组装。两种方式交替执行，保留 Ollama 自动前缀缓存。

| 指标 | 整页 | 分层 |
| --- | ---: | ---: |
| 数值与单位均正确 | 3/12 | 6/12 |
| 两处必需区域均引用 | 3/12 | 6/12 |
| 答案正确且两处引用齐全 | 3/12 | 6/12 |
| 缺少证据时正确暂缓 | 6/6 | 6/6 |
| 全部暂缓 | 15/18 | 12/18 |
| 请求耗时中位数 | 8.21 s | 2.42 s |
| 请求 p95 | 9.40 s | 3.03 s |
| 报告的输入 token 总数 | 38,334 | 19,434 |

三种语言中，答案和两处引用均正确的结果都由 4 道中的 1 道增至 2 道。两种方式对缺少注释的 6 道题均暂缓作答，返回错误答案的次数均为 0。分层方式在以秒为单位的 6 道题上仍然暂缓。重放英语表格试题时，裁剪方式返回大写 `S` 和重复的区域编号，整页方式则引用了另一条脚注及其单位 `ms`。延迟统计来自预热后的一次对照，18 次请求采用最近秩法，p95 等于最大值。入库 OCR 的耗时中位数为 1.30 秒，首次为 25.29 秒。在 Apple M4、32 GiB 环境中，对后 24 次请求进行采样，两种方式共用的 Ollama 推理进程观测到的最大 RSS 为 1.97 GiB。未测量完整运行期间的峰值、GPU 内存及方式间的内存差异。

响应前变更试验 8 次，变更后重试 8 次，返回失效数值或引文的次数为 0。更正或撤回后暂缓作答，移除 `assets:read` 或 `sources:read` 后拒绝访问。变更后重试及篡改 PNG 的试验均未调用模型。现有的 3 项证据路径集成测试也已通过。下一步核验区域编号和单位的识别，并在没有引用编号、版面不规则的独立扫描原件上测试。

试验在隔离的 PostgreSQL 中登记已审核的 Record 和固定的来源版本。原始 PNG 从已登记 Asset 元数据的本地试验文件读取。引用包含原始图像哈希、Source 和 Record 版本、页码及像素坐标。调用模型前和组装响应时，均在数据库中复核来源版本和 API 密钥权限。更正等变更测试重放格式有效的模型候选结果，以单独核查响应前的失效处理。原型通过试验运行器执行。

## Reproduction / 再実行 / 复现

Use macOS with Apple Vision and the system fonts, Bun, Python with Pillow, Ollama, and a migrated **disposable** PostgreSQL and Redis with the integration administrator seeded. Set the same `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` as the disposable workspace. Run from the repository root.

macOSのApple Visionとシステムフォント、Bun、Pillow入りPython、Ollamaを使います。隔離したPostgreSQL・Redisを起動し、DB移行と試験管理者の作成を済ませ、上記の環境変数を設定してリポジトリ直下で実行します。

使用 macOS 的 Apple Vision 和系统字体、Bun、装有 Pillow 的 Python、Ollama，以及已迁移并创建测试管理员的独立 PostgreSQL 和 Redis。设置上述环境变量后在仓库根目录执行。

```sh
mkdir -p tmp/g2-visual-repro
swiftc experiments/g2-visual-ocr.swift -o tmp/g2-visual-repro/ocr
ollama pull lfm3-omni:latest
G2_VISUAL_PYTHON=python3 G2_VISUAL_OCR=tmp/g2-visual-repro/ocr \
  G2_VISUAL_DIR=tmp/g2-visual-repro RUN_G2_VISUAL=1 RUN_INTEGRATION=1 \
  bun test "$PWD/apps/api/tests/g2-visual-evidence.integration.test.js" \
    "$PWD/apps/api/tests/exact-path.integration.test.js"
```

Model / モデル / 模型 · `lfm3-omni:latest`, Ollama 0.40.26, digest `8c2f5a2d126da5ff7b7914722faa31710f3e3f683267f2639e9c34a518b35b09`. Context 4096, maximum output 96, temperature 0, seed 42.

[Trial data / 測定ログ / 测试数据](g2-visual-evidence-2026-12-29.json)
