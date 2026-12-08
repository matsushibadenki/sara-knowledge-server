import { expect, test } from 'bun:test';
import { resolveProcedure } from './support/g2-procedure-catalog.js';

test('binds multilingual task wording to procedure identifiers before search', () => {
  for (const [language, copying, directory] of [
    ['en', 'Copy the source file and preserve its metadata', 'Show the current working directory'],
    ['ja', 'ファイルを複製してメタデータも保持する', '現在の作業ディレクトリを取得する'],
    ['zh-CN', '拷贝文件并保留其元数据', '获取当前工作目录'],
  ]) {
    expect(resolveProcedure(copying, language)).toBe('file-copy-preserve-metadata');
    expect(resolveProcedure(directory, language)).toBe('current-working-directory');
  }
});

test('keeps the directory from binding unrelated, negated or multiple tasks', () => {
  expect(resolveProcedure('Resolve the path to a file', 'en')).toBeNull();
  expect(resolveProcedure('Copy the file without preserving metadata', 'en')).toBeNull();
  expect(resolveProcedure('ファイルをコピーするときメタデータを保持しない', 'ja')).toBeNull();
  expect(resolveProcedure('复制文件但不保留元数据', 'zh-CN')).toBeNull();
  expect(resolveProcedure('Find the working directory and copy a file preserving its metadata', 'en')).toBeNull();
});
