"""Export the paraphrased G2 diagnostic questions and corpus-only distractors."""
import argparse
import json
from pathlib import Path

LANGUAGES = ("en", "ja", "zh-CN")
TASKS = {
    "pathlib.Path.cwd": (
        "Find the working directory of the running process as a path object",
        "実行中のプロセスの作業ディレクトリをパスとして得る",
        "以路径对象获取运行进程所处的工作目录",
    ),
    "pathlib.Path.read_text": (
        "Load the complete file into a decoded string and close it",
        "ファイルを最後まで文字列として読み、読み込み後に閉じる",
        "读取整个文件并解码为字符串，完成后关闭文件",
    ),
    "shutil.copy2": (
        "Copy a file while retaining as much of its metadata as possible",
        "ファイルのコピー時に、可能な限り元のメタデータを残す",
        "复制文件时尽量保留源文件的元数据",
    ),
    "shutil.which": (
        "Resolve the executable path for a command name",
        "コマンド名から実際に起動される実行ファイルの場所を特定する",
        "根据命令名定位实际会运行的可执行文件",
    ),
    "subprocess.Popen.wait": (
        "Wait for the child to exit and read its exit status",
        "子プロセスが終わるまで待機して終了ステータスを受け取る",
        "等待子进程结束并取得退出状态",
    ),
    "zipfile.ZipFile.infolist": (
        "List the metadata objects for every entry in archive order",
        "全エントリのメタデータオブジェクトをアーカイブ順に列挙する",
        "按归档顺序列出所有条目的元数据对象",
    ),
    "zipfile.ZipFile.open": (
        "Read one ZIP entry through a binary stream",
        "ZIP内の1エントリをバイナリストリームとして読み取る",
        "通过二进制流读取 ZIP 中的单个条目",
    ),
    "argparse.ArgumentParser.add_mutually_exclusive_group": (
        "Define a mutually exclusive group of command-line flags",
        "コマンドライン引数を同時指定できないグループにまとめる",
        "定义一组不能同时指定的命令行参数",
    ),
    "configparser.ConfigParser.read_dict": (
        "Read section and option data from a nested dictionary",
        "入れ子の辞書からセクションとオプションを読み込む",
        "从嵌套字典读取节和选项数据",
    ),
    "csv.DictReader": (
        "Read each CSV row as a mapping keyed by column names",
        "各CSV行を列名をキーとするマッピングとして読み込む",
        "以列名为键将 CSV 的每行读成映射",
    ),
    "csv.Sniffer.has_header": (
        "Estimate whether the first row of a CSV sample is a header",
        "CSVサンプルの先頭行がヘッダーかどうか推定する",
        "估计 CSV 样本首行是否为表头",
    ),
}
DISTRACTORS = {
    "pathlib.Path.mkdir", "pathlib.Path.resolve",
    "shutil.move", "shutil.unpack_archive",
    "subprocess.check_output", "subprocess.Popen.send_signal",
    "zipfile.ZipFile.write", "zipfile.ZipFile.writestr",
    "argparse.ArgumentParser.add_argument_group", "argparse.ArgumentParser.set_defaults",
    "configparser.ConfigParser.has_option", "configparser.ConfigParser.write",
    "csv.list_dialects", "csv.get_dialect",
}

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("packet", type=Path)
parser.add_argument("output_directory", type=Path)
args = parser.parse_args()
packet = json.loads(args.packet.read_text(encoding="utf-8"))
queries, distractors = [], []
for case in packet["cases"]:
    intent = case["intent"].removeprefix("python312:")
    if intent in TASKS:
        ref = (case["expected_sources"] or case["forbidden_sources"])[0]
        original_task = ref["locator"].split(" — ", 1)[1].rsplit(" [", 1)[0]
        assert case["question"].count(original_task) == 1, case["id"]
        task = TASKS[intent][LANGUAGES.index(case["language"])]
        queries.append({**case, "human_review": None, "question": case["question"].replace(original_task, task)})
    elif intent in DISTRACTORS:
        assert case["scenario"] == "lookup"
        distractors.append(case)
assert len(queries) == len(TASKS) * len(LANGUAGES)
assert len(distractors) == len(DISTRACTORS) * len(LANGUAGES)
for name, cases in (("confusable-queries", queries), ("confusable-distractors", distractors)):
    (args.output_directory / f"{name}.json").write_text(
        json.dumps({**packet, "cases": cases}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
