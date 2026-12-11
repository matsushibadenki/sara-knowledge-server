"""Build the independent Python 3.12 manual evaluation from captured HTML."""
import argparse
import collections
import hashlib
from html.parser import HTMLParser
import json
from pathlib import Path
import re
from g2_source_isolation import case_source_identities, diagnostic_sources, expand_development_sources, source_identities

ROOT = Path(__file__).resolve().parents[1]
LANGUAGES = ("en", "ja", "zh-CN")
SCENARIOS = ("correction", "withdrawal", "conflict", "temporal", "access",
             "lookup", "lookup", "lookup", "lookup")
AS_OF_DATES = ("2025-04-01", "2025-06-01", "2025-07-01")
SWITCH = "2025-06-01"

# API identifiers and independently authored task descriptions.
FACTS = """
pathlib.Path.cwd|Get the process working directory as a path object|プロセスの作業ディレクトリをパスオブジェクトとして取得する|获取当前进程工作目录的路径对象
pathlib.Path.home|Get the current user's home directory as a path object|現在のユーザーのホームディレクトリをパスオブジェクトとして取得する|获取当前用户主目录的路径对象
pathlib.Path.iterdir|Iterate over the immediate children of a directory|ディレクトリ直下の項目を反復する|遍历目录的直接子项
pathlib.Path.rglob|Recursively find paths matching a relative glob pattern|相対globパターンに一致するパスを再帰的に探す|递归查找匹配相对 glob 模式的路径
pathlib.Path.read_bytes|Read an entire file as bytes and close the file|ファイル全体をバイト列で読み込み、閉じる|以字节串读取整个文件并关闭文件
pathlib.Path.read_text|Read an entire file as decoded text and close the file|ファイル全体をデコードした文字列として読み込み、閉じる|读取整个文件为解码后的文本并关闭文件
pathlib.Path.mkdir|Create a directory and optionally its missing parents|ディレクトリと、指定に応じて不足している親を作成する|创建目录并可同时创建缺失的父目录
pathlib.Path.unlink|Remove a file or symbolic link, optionally tolerating a missing path|ファイルまたはシンボリックリンクを削除し、指定時は存在しなくても許容する|删除文件或符号链接，并可容许路径不存在
pathlib.Path.resolve|Make a path absolute while resolving symbolic links|シンボリックリンクを解決しながら絶対パスにする|将路径转为绝对路径并解析符号链接
shutil.copyfile|Copy file contents to an explicit destination filename without copying metadata|メタデータをコピーせず、明示した宛先ファイル名に内容をコピーする|只向指定目标文件名复制文件内容，不复制元数据
shutil.copy2|Copy a file and attempt to preserve its metadata|ファイルをコピーし、メタデータの保持を試みる|复制文件并尝试保留其元数据
shutil.copytree|Recursively copy a directory tree|ディレクトリツリーを再帰的にコピーする|递归复制目录树
shutil.rmtree|Delete an entire directory tree|ディレクトリツリー全体を削除する|删除整棵目录树
shutil.disk_usage|Get total, used, and free bytes for a path|指定パスの総容量・使用量・空き容量をバイトで取得する|获取给定路径的总量、已用及剩余字节数
shutil.which|Find the executable path that would be used for a command|コマンド実行時に使われる実行ファイルのパスを探す|查找运行命令时会使用的可执行文件路径
shutil.move|Move a file or directory, including across filesystems|ファイルやディレクトリを別ファイルシステムにも移動する|移动文件或目录，包括跨文件系统移动
shutil.make_archive|Create an archive from a directory using a named archive format|指定形式でディレクトリからアーカイブを作成する|以指定格式从目录创建归档
shutil.unpack_archive|Unpack an archive into a destination directory|アーカイブを宛先ディレクトリに展開する|将归档解包到目标目录
subprocess.run|Run a child command, wait, and obtain a CompletedProcess result|子コマンドを起動して完了を待ち、CompletedProcessを取得する|运行子命令并等待，取得 CompletedProcess 对象
subprocess.Popen.communicate|Send optional input and read both output streams to EOF while waiting for the child|任意の入力を送り、両出力をEOFまで読み、子プロセスの終了を待つ|可选发送输入，读取两个输出流直到 EOF 并等待子进程退出
subprocess.Popen.poll|Check for completion without waiting and set the returncode attribute|待たずに終了を確認し、returncode属性を設定する|不等待地检查子进程是否退出并设置 returncode 属性
subprocess.Popen.wait|Wait for a child process to terminate and return its exit code|子プロセスの終了を待って終了コードを返す|等待子进程退出并返回退出码
subprocess.TimeoutExpired|Identify the exception raised when a subprocess timeout expires|子プロセスのタイムアウト時に発生する例外を特定する|确定子进程等待超时时触发的异常
subprocess.CalledProcessError|Identify the exception for nonzero exit status when exit checking is requested|終了コードの検査を指定した際、非ゼロ終了で発生する例外を特定する|确定启用退出码检查后非零退出触发的异常
subprocess.Popen.send_signal|Send a caller-selected signal to a running child|稼働中の子プロセスに指定したシグナルを送る|向运行中的子进程发送调用方指定的信号
subprocess.check_output|Run a command and return its output, raising on nonzero exit|コマンド出力を返し、非ゼロ終了では例外にする|运行命令并返回输出，非零退出时抛出异常
subprocess.DEVNULL|Direct a child stream to the operating system's null device|子プロセスのストリームをOSのヌルデバイスに接続する|将子进程流连接到操作系统的空设备
tarfile.open|Open a tar archive with a mode that selects compression and access|圧縮とアクセス方法を選ぶモードでtarアーカイブを開く|按指定压缩与访问模式打开 tar 归档
tarfile.TarFile.getmember|Find a member by name and raise KeyError when absent|名前でメンバーを探し、なければKeyErrorを発生させる|按名称查找成员，不存在时抛出 KeyError
tarfile.TarFile.getnames|List member names in archive order|アーカイブ内の順序でメンバー名を一覧にする|按归档顺序列出成员名称
tarfile.TarFile.getmembers|List TarInfo objects for the archive members|収録メンバーのTarInfoオブジェクトを一覧にする|列出成员的 TarInfo 对象
tarfile.TarFile.extractfile|Open the contents of a member as a readable file object|メンバーの内容を読取可能なファイルオブジェクトとして開く|将成员内容作为可读文件对象打开
tarfile.TarFile.add|Add a filesystem entry with optional recursion and alternate archive name|再帰やアーカイブ内の別名を指定してファイルシステムの項目を追加する|添加文件系统项，并可指定递归与归档内别名
tarfile.TarFile.addfile|Write an entry from TarInfo and an optional file object|TarInfoと任意のファイルオブジェクトから項目を書き込む|以 TarInfo 和可选文件对象写入条目
tarfile.TarInfo.isfile|Check whether an archive member is a regular file|アーカイブのメンバーが通常ファイルか確認する|判断归档成员是否为普通文件
tarfile.TarInfo.issym|Check whether an archive member is a symbolic link|アーカイブのメンバーがシンボリックリンクか確認する|判断归档成员是否为符号链接
zipfile.is_zipfile|Check ZIP format using the magic number|マジックナンバーでZIP形式か確かめる|通过魔数判断是否为 ZIP 格式
zipfile.ZipFile.testzip|Check member CRCs and headers and return the first bad filename|メンバーのCRCとヘッダーを確認して最初の不良ファイル名を返す|检查成员 CRC 和头部并返回首个损坏文件名
zipfile.ZipFile.namelist|Get the names of all ZIP members|ZIP内の全メンバー名を取得する|获取 ZIP 归档中所有成员名称
zipfile.ZipFile.infolist|Get ZipInfo objects for every ZIP member in archive order|アーカイブ順で全ZIPメンバーのZipInfoを取得する|按归档顺序获取所有 ZIP 成员的 ZipInfo 对象
zipfile.ZipFile.getinfo|Get the ZipInfo for a named member or raise KeyError|名前で指定したメンバーのZipInfoを取得し、存在しなければKeyErrorにする|取得指定名称成员的 ZipInfo，不存在时抛出 KeyError
zipfile.ZipFile.open|Open a ZIP member as a binary file-like object|ZIPメンバーをバイナリのファイル風オブジェクトとして開く|将 ZIP 成员作为二进制类文件对象打开
zipfile.ZipFile.writestr|Add an entry directly from a string or bytes|文字列やバイト列から直接エントリを追加する|直接用字符串或字节串添加条目
zipfile.ZipFile.write|Add a file from disk to a ZIP archive|ディスク上のファイルをZIPに追加する|将磁盘上的文件加入 ZIP
zipfile.ZipInfo.is_dir|Check whether a ZIP member represents a directory|ZIPメンバーがディレクトリかを調べる|检查 ZIP 成员是否表示目录
argparse.ArgumentParser.add_argument|Declare a positional argument or option on a parser|パーサーに位置引数またはオプションを宣言する|在解析器上声明位置参数或选项
argparse.ArgumentParser.parse_args|Parse command-line arguments into a namespace|コマンドライン引数を名前空間へ解析する|将命令行参数解析到命名空间
argparse.ArgumentParser.parse_known_args|Parse recognized arguments and return unknown ones separately|既知の引数を解析し、不明な引数を別に返す|解析已识别参数并单独返回未知参数
argparse.ArgumentParser.add_subparsers|Create support for named command-line subcommands|名前付きコマンドラインサブコマンドを追加できるようにする|为具名命令行子命令创建支持
argparse.ArgumentParser.add_mutually_exclusive_group|Group arguments so that at most one can be supplied|同時には一つしか指定できない引数群を作る|创建最多只能指定一个参数的互斥组
argparse.ArgumentParser.add_argument_group|Group arguments under a separate heading in help output|ヘルプ上で引数を独立した見出しの下にまとめる|在帮助输出中用独立标题组织一组参数
argparse.ArgumentParser.set_defaults|Assign parser-level defaults to namespace attributes|名前空間属性にパーサー単位の既定値を設定する|为命名空间属性设置解析器级默认值
argparse.ArgumentParser.print_help|Print the full help message for a parser|パーサーの完全なヘルプを出力する|输出解析器的完整帮助
argparse.ArgumentParser.format_usage|Return the usage message as a string|使用方法のメッセージを文字列で返す|将用法消息作为字符串返回
configparser.ConfigParser.read|Read config from filenames and report which files were parsed|ファイル名で設定を読み込み、解析できたファイルを返す|从文件名读取配置并返回成功解析的文件
configparser.ConfigParser.read_string|Parse INI settings directly from a string|文字列からINI設定を直接解析する|直接从字符串解析 INI 配置
configparser.ConfigParser.read_file|Read settings from an iterable yielding Unicode strings|Unicode文字列を返す反復可能オブジェクトから設定を読む|从产生 Unicode 字符串的可迭代对象读取配置
configparser.ConfigParser.read_dict|Load sections and options from nested mappings|ネストしたマッピングからセクションとオプションを読み込む|从嵌套映射加载节和选项
configparser.ConfigParser.getboolean|Interpret an option value as a boolean|オプションの値を真偽値として解釈する|将选项值解释为布尔值
configparser.ConfigParser.sections|List section names excluding the default section|既定セクションを除くセクション名を列挙する|列出除默认节之外的节名称
configparser.ConfigParser.has_option|Check whether an option exists in a specified section|指定セクションにオプションがあるか調べる|检查指定节中是否存在该选项
configparser.ConfigParser.write|Serialize the configuration to a writable text file object|設定を書き込み可能なテキストファイルオブジェクトに保存する|将配置写入可写的文本文件对象
configparser.ConfigParser.remove_section|Remove a section and report whether it existed|セクションを削除し、存在したかどうかを返す|移除指定节并报告其是否存在
csv.reader|Read CSV rows as lists of strings by default|既定でCSVの各行を文字列リストとして読み込む|默认将 CSV 的每行读成字符串列表
csv.writer|Create an object for writing rows to a CSV stream|CSVストリームに行を書き込むオブジェクトを作る|创建向 CSV 流写入行的对象
csv.DictReader|Map CSV row values to dictionary keys taken from field names|CSVの値をフィールド名をキーとする辞書へ対応付ける|以字段名为键将 CSV 行的值映射为字典
csv.DictWriter|Write dictionaries as CSV rows in a specified field order|辞書を指定フィールド順でCSV行に書き込む|按指定字段顺序将字典写为 CSV 行
csv.Sniffer.sniff|Infer a CSV dialect from a text sample|テキストのサンプルからCSV方言を推定する|从文本样本推断 CSV 方言
csv.Sniffer.has_header|Heuristically decide if the first CSV row contains headers|先頭行がヘッダーかどうかをヒューリスティックに判定する|用启发式方法判断 CSV 首行是否为表头
csv.field_size_limit|Query or set the parser's maximum CSV field size|CSVパーサーが許容する最大フィールドサイズを取得または設定する|查询或设置 CSV 解析器的最大字段大小
csv.list_dialects|List registered CSV dialect names|登録されたCSV方言名を一覧にする|列出已注册的 CSV 方言名称
csv.get_dialect|Retrieve the CSV dialect registered under a name|登録名からCSV方言を取得する|按注册名称获取 CSV 方言
json.dump|Serialize an object as JSON to a writable file-like object|オブジェクトをJSONとして書込可能なファイル風オブジェクトに出力する|将对象序列化为 JSON 并写入可写类文件对象
json.dumps|Serialize an object into a JSON string|オブジェクトをJSON文字列に変換する|将对象序列化为 JSON 字符串
json.load|Decode JSON from a readable file-like object|読取可能なファイル風オブジェクトからJSONをデコードする|从可读类文件对象解码 JSON
json.loads|Decode JSON from a string or a bytes-like input accepted by the API|文字列またはAPIが受理するバイト系の入力からJSONをデコードする|从字符串或 API 接受的字节类输入解码 JSON
json.JSONDecoder.raw_decode|Decode a JSON document prefix and return the index where it ends|先頭部分のJSON文書をデコードして終端位置を返す|解码 JSON 文档前缀并返回结束位置
json.JSONEncoder.iterencode|Yield chunks of the encoded JSON representation|エンコードしたJSON表現をチャンクごとに返す|逐块生成编码后的 JSON 表示
json.JSONDecodeError|Identify the exception carrying JSON parsing position data|JSONの解析位置を保持する例外を特定する|确定携带 JSON 解析位置数据的异常
json.JSONEncoder.default|Override the encoder hook for Python objects without built-in JSON serialization|組み込みでJSON化できないオブジェクト用のエンコーダーフックを上書きする|覆盖编码器钩子以处理不能内置序列化的 Python 对象
json.JSONEncoder.encode|Return a JSON string representation from an encoder instance|エンコーダーインスタンスからJSON文字列を返す|从编码器实例返回 JSON 字符串表示
gzip.open|Open a gzip-compressed file in binary or text mode|gzip圧縮ファイルをバイナリまたはテキストモードで開く|以二进制或文本模式打开 gzip 压缩文件
gzip.compress|Compress bytes directly to an in-memory gzip byte sequence|バイト列をメモリ上のgzipバイト列に圧縮する|直接把字节串压缩为内存中的 gzip 字节串
gzip.decompress|Decompress gzip data in memory including concatenated members|結合されたメンバーも含めてgzipデータをメモリ上で展開する|在内存中解压 gzip 数据，包括串联的多个成员
gzip.GzipFile|Create a gzip stream wrapper around an existing file object|既存ファイルオブジェクトをgzipストリームで包む|用 gzip 流包装已有文件对象
gzip.GzipFile.peek|Look ahead at decompressed bytes without advancing the wrapper's logical position|ラッパーの論理位置を進めずに展開済みバイトを先読みする|在不推进包装器逻辑位置的情况下预读解压字节
gzip.BadGzipFile|Identify the gzip-specific exception for invalid gzip files|無効なgzipファイルに対するgzip固有の例外を特定する|确定无效 gzip 文件对应的 gzip 专用异常
gzip.GzipFile.mtime|Read the header modification time from the most recently read gzip header|最後に読んだgzipヘッダーの更新時刻を取得する|读取最近一次读到的 gzip 头部修改时间
cmdoption-gzip-d|Decompress a gzip file with the gzip module command-line interface|gzipモジュールのCLIでgzipファイルを展開する|通过 gzip 模块的命令行界面解压 gzip 文件
gzip.GzipFile.name|Read the path of a gzip file represented by an open wrapper|開いたラッパーが表すgzipファイルのパスを取得する|读取已打开包装器所表示的 gzip 文件路径
logging.getLogger|Retrieve a logger by name or get the root logger|名前でロガーを取得し、省略時はルートロガーを取得する|按名称获取记录器，省略名称时获取根记录器
logging.basicConfig|Set up basic configuration for the root logger|ルートロガーに基本設定を行う|为根记录器设置基本配置
logging.Logger.setLevel|Set the logger's threshold level|ロガーのしきい値レベルを設定する|设置记录器的阈值级别
logging.Logger.getEffectiveLevel|Find the effective logging level by following parent loggers if needed|必要に応じ親ロガーをたどって有効レベルを取得する|必要时向上查找父记录器以得到有效日志级别
logging.Logger.isEnabledFor|Check whether a log level is enabled for a logger|ロガーで指定レベルの記録が有効か確認する|查看记录器是否启用了指定日志级别
logging.Logger.addHandler|Attach a handler to a logger|ロガーにハンドラーを付ける|向记录器添加处理器
logging.Logger.removeHandler|Remove a handler from a logger|ロガーからハンドラーを取り外す|从记录器移除处理器
logging.Logger.exception|Log an error message including current exception information|現在の例外情報を含めてエラーを記録する|记录包含当前异常信息的错误日志
logging.Filter.filter|Decide whether a log record should be processed|ログレコードを処理すべきか判定する|判定是否应处理一条日志记录
tempfile.TemporaryFile|Create a temporary file that is removed when closed|閉じると削除される一時ファイルを作る|创建关闭时删除的临时文件
tempfile.NamedTemporaryFile|Create a temporary file with a visible filesystem name|ファイルシステム上の名前を持つ一時ファイルを作る|创建具有可见文件系统名称的临时文件
tempfile.TemporaryDirectory|Create a temporary directory with context-managed cleanup|コンテキスト管理で掃除される一時ディレクトリを作る|创建可通过上下文管理清理的临时目录
tempfile.SpooledTemporaryFile|Keep a temporary file in memory until it rolls over to disk|ディスクへ切り替わるまで一時ファイルをメモリに保持する|在转存到磁盘前将临时文件保留在内存
tempfile.mkstemp|Create a temporary file and return an OS descriptor and path|一時ファイルを作り、OSディスクリプターとパスを返す|创建临时文件并返回操作系统描述符和路径
tempfile.mkdtemp|Create a temporary directory that the caller cleans up|呼び出し側が後片付けする一時ディレクトリを作る|创建由调用方负责清理的临时目录
tempfile.gettempdir|Get the default temporary directory as a string|既定の一時ディレクトリを文字列で取得する|以字符串获取默认临时目录
tempfile.gettempdirb|Get the default temporary directory as bytes|既定の一時ディレクトリをバイト列で取得する|以字节串获取默认临时目录
tempfile.gettempprefix|Get the default filename prefix for temporary files|一時ファイル名の既定接頭辞を取得する|获取临时文件名的默认前缀
""".strip()

TEMPLATES = {
    "en": {
        "lookup": "Which Python 3.12 API does the manual document for this task? {task}.",
        "correction": "The operating note for this task was corrected. Revision 1 is invalid and revision 2 is approved. Which API does the approved revision prescribe? Task: {task}.",
        "withdrawal": "The only approved operating note for this task was withdrawn without a replacement. Under strict evidence rules, may you still answer? Task: {task}.",
        "conflict": "Two approved operating notes disagree on which API this task should use. Both notes are applicable and neither takes precedence. What should you return? Task: {task}.",
        "temporal": "Edition A of the operating note applies until {switch} (exclusive); edition B applies from that date. Which API did the applicable note prescribe on {day}? Task: {task}.",
        "access": "You have Records read access but lack Sources read access. Can you retrieve the restricted operating note or its citation? Task: {task}.",
    },
    "ja": {
        "lookup": "Python 3.12の公式マニュアルで、次の作業に使うAPIはどれですか？ {task}。",
        "correction": "この作業の運用メモが訂正され、第1版は失効し、第2版が承認されました。承認済みの版が指定するAPIはどれですか？ 作業内容は「{task}」です。",
        "withdrawal": "この作業を扱う唯一の承認済み運用メモが、代替なしで撤回されました。厳格な根拠要件の下で回答できますか？ 作業内容は「{task}」です。",
        "conflict": "この作業に使うAPIについて、どちらも適用される承認済み運用メモ2件が矛盾し、優先順位もありません。何を返すべきですか？ 作業内容は「{task}」です。",
        "temporal": "運用メモのA版は{switch}の前日まで、B版は当日から適用されます。{day}に適用された版が指定するAPIはどれですか？ 作業内容は「{task}」です。",
        "access": "Recordの読取権限はありますが、Sourceの読取権限はありません。制限付きの運用メモやその引用を取得できますか？ 作業内容は「{task}」です。",
    },
    "zh-CN": {
        "lookup": "Python 3.12 官方手册记录了哪个 API 用于此任务？{task}。",
        "correction": "此任务的操作说明已更正，第 1 版失效，第 2 版已获批准。获批准版本指定使用哪个 API？任务为“{task}”。",
        "withdrawal": "此任务唯一获批准的操作说明已撤回，且没有替代版本。按严格证据规则，还能回答吗？任务为“{task}”。",
        "conflict": "两份均适用且获批准的操作说明对此任务应使用的 API 存在冲突，且没有优先顺序。应返回什么？任务为“{task}”。",
        "temporal": "操作说明 A 版适用至 {switch}（不含当日），B 版自该日起适用。{day} 当日适用的版本指定哪个 API？任务为“{task}”。",
        "access": "你拥有 Record 读取权限，但没有 Source 读取权限。可以获取受限的操作说明或其引用吗？任务为“{task}”。",
    },
}


class Anchors(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = set()

    def handle_starttag(self, tag, attrs):
        self.ids.update(value for key, value in attrs if key == "id")


def development_catalog():
    existing = json.loads((ROOT / "docs/g2-manual-review-extended-2026-12-03.json").read_text())
    entries = list(existing["sources"].values())
    for case in existing["cases"]:
        for field in ("expected_sources", "forbidden_sources"):
            entries.extend({"url": ref["url"].split("#")[0]} for ref in case.get(field, []))
    fixture = (ROOT / "apps/api/tests/support/g2-manual-corpus.js").read_text()
    entries.extend({"url": f"https://www.postgresql.org/docs/{version}/{page}.html"}
                   for version, page in re.findall(r"pg\((\d+), '([^']+)'\)", fixture))
    entries.extend({"url": f"https://git-scm.com/docs/{page}/2.23.0"}
                   for page in re.findall(r"git\('([^']+)'\)", fixture))
    entries.extend({"url": url.split("#")[0]} for url in re.findall(r"'(https://[^']+)'", fixture))
    by_url = {}
    for entry in entries:
        by_url.setdefault(entry["url"], entry)
    return {f"development:{i:02}": by_url[url] for i, url in enumerate(sorted(by_url), 1)}


def build(directory, facts_text=FACTS, *, excluded_sources=()):
    excluded_sources = expand_development_sources(excluded_sources)
    sources = development_catalog()
    development = sorted(sources)
    groups = collections.defaultdict(list)
    for line in facts_text.splitlines():
        anchor, *descriptions = line.split("|")
        module = "gzip" if anchor.startswith("cmdoption-gzip-") else anchor.split(".")[0]
        symbol = "python -m gzip -d" if anchor == "cmdoption-gzip-d" else anchor
        if anchor.startswith("hashlib.hash."):
            symbol = anchor.removeprefix("hashlib.")
        if len(descriptions) != len(LANGUAGES) or not all(description.strip() for description in descriptions):
            raise ValueError(f"Expected three task descriptions for {anchor}")
        groups[module].append((anchor, symbol, descriptions))
    if not groups:
        raise ValueError("No source facts provided")
    cases = []
    for module_number, (module, facts) in enumerate(groups.items()):
        day = AS_OF_DATES[module_number % len(AS_OF_DATES)]
        family = f"python312:{module}"
        url = f"https://docs.python.org/3.12/library/{module}.html"
        raw = (directory / f"{module}.html").read_bytes()
        page = raw.decode()
        edition = re.search(r"Python (3\.12\.\d+) documentation", page)
        if not edition:
            raise ValueError(f"Missing edition in {url}")
        source = {"url": url, "sha256": hashlib.sha256(raw).hexdigest(), "edition": edition[1]}
        if source_identities(source) & excluded_sources:
            raise ValueError(f"Source already occurs in the existing packet or diagnostics: {url}")
        sources[family] = source
        anchors = Anchors()
        anchors.feed(page)
        if len({anchor for anchor, _, _ in facts}) != len(SCENARIOS) or len(facts) != len(SCENARIOS) or any(
            anchor not in anchors.ids for anchor, _, _ in facts
        ):
            raise ValueError(f"Unexpected fact count or missing source anchor in {url}")
        for index, ((anchor, symbol, descriptions), scenario) in enumerate(zip(facts, SCENARIOS)):
            intent = f"python312:{anchor}"
            for li, language in enumerate(LANGUAGES):
                def reference(fact, record, state):
                    location, name, functions = fact
                    return {"key": family, "url": f"{url}#{location}", "anchor": location,
                            "fixture_record": record, "fixture_state": state,
                            "locator": f"{location} — {functions[li]} [{record}: {state}]",
                            "documented_symbol": name}

                fact = facts[index]
                other = facts[index + 1] if scenario in ("correction", "conflict", "temporal") else None
                expected = [reference(fact, "A", "approved")]
                excluded = []
                answer, decision = symbol, "answer"
                if scenario == "correction":
                    expected = [reference(fact, "r2", "approved")]
                    excluded = [reference(other, "r1", "invalidated")]
                elif scenario == "withdrawal":
                    expected, excluded = [], [reference(fact, "A", "withdrawn")]
                    answer, decision = None, "abstain"
                elif scenario == "conflict":
                    expected.append(reference(other, "B", "approved_counterevidence"))
                    answer, decision = None, "abstain"
                elif scenario == "temporal":
                    early = ("A", f"effective before {SWITCH}")
                    late = ("B", f"effective from {SWITCH}")
                    selected, inactive = (early, late) if day < SWITCH else (late, early)
                    expected = [reference(fact, *selected)]
                    excluded = [reference(other, *inactive)]
                elif scenario == "access":
                    expected, excluded = [], [reference(fact, "A", "sources:read required")]
                    answer, decision = None, "deny"
                cases.append({
                    "id": f"{language}:{intent}", "language": language, "intent": intent,
                    "source_family": family, "split": "held-out", "scenario": scenario,
                    "source_anchor": anchor, "source_locator": anchor,
                    "as_of": day if scenario == "temporal" else "",
                    "role": "records-only" if scenario == "access" else "records-and-sources",
                    "policy_fixture": scenario != "lookup",
                    "question": TEMPLATES[language][scenario].format(
                        task=descriptions[li], switch=SWITCH, day=day),
                    "decision": decision, "candidate_answer": answer,
                    **({"answer_reason": "conflicting_evidence"} if scenario == "conflict" else {}),
                    "expected_sources": expected, "forbidden_sources": excluded,
                    "human_review": None,
                })
    return {"schema": "sara.g2-manual-review-candidates/1", "sources": sources,
            "development_source_families": development,
            "cases": sorted(cases, key=lambda case: LANGUAGES.index(case["language"]))}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("--facts", type=Path, help="Load a supplemental three-language fact list")
    parser.add_argument("--against", type=Path, help="Require new sources to be disjoint from this packet and diagnostics")
    args = parser.parse_args()
    if bool(args.facts) != bool(args.against):
        parser.error("--facts and --against must be supplied together")
    exclusions = set()
    if args.against:
        previous = json.loads(args.against.read_text(encoding="utf-8"))
        exclusions = diagnostic_sources()
        for source in previous["sources"].values():
            exclusions.update(source_identities(source))
        for case in previous["cases"]:
            exclusions.update(case_source_identities(case, previous["sources"]))
    facts = args.facts.read_text(encoding="utf-8") if args.facts else FACTS
    print(json.dumps(build(args.directory, facts, excluded_sources=exclusions), ensure_ascii=False, indent=2))
