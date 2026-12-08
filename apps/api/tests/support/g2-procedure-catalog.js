// These task labels are independent of the approved, obsolete or revoked texts.
// Only a positive, unique match binds the request to a stable procedure ID.
export const fixtureProcedureIds = {
  'python312:shutil.copy2': 'file-copy-preserve-metadata',
  'python312:pathlib.Path.cwd': 'current-working-directory',
};

const copyMetadata = {
  en: { terms: [/\bcopy(?:ing)?\b/u, /\bfiles?\b/u, /\bmetadata\b/u, /\b(?:keep\w*|preserv\w*|retain\w*|maintain\w*)\b/u],
    exclude: /\b(?:without|discard\w*|omit\w*|ignore\w*|not)\b/u },
  ja: { terms: [/ファイル/u, /コピー|複製/u, /メタデータ/u, /残す|保つ|保持|維持/u], exclude: /除外|不要|保持しない|残さない/u },
  'zh-CN': { terms: [/文件/u, /复制|拷贝/u, /元数据/u, /保留|保持/u], exclude: /不保留|无需|忽略|丢弃/u },
};
const workingDirectory = {
  en: { terms: [/\bworking directory\b/u, /\b(?:find|get|return|show|obtain|report)\b/u],
    exclude: /\b(?:change|set|move|home)\b/u },
  ja: { terms: [/作業ディレクトリ/u, /取得|得る|返す|調べる|表示/u], exclude: /変更|設定|移動|ホーム/u },
  'zh-CN': { terms: [/工作目录/u, /获取|返回|查询|显示/u], exclude: /更改|切换|设置|主目录/u },
};
const catalog = [
  ['file-copy-preserve-metadata', copyMetadata],
  ['current-working-directory', workingDirectory],
];

export function resolveProcedure(task, language) {
  const normalized = task.normalize('NFKC').toLowerCase();
  const matches = catalog.filter(([, translations]) => {
    const rule = translations[language];
    return rule && !rule.exclude.test(normalized) && rule.terms.every((term) => term.test(normalized));
  });
  return matches.length === 1 ? matches[0][0] : null;
}
