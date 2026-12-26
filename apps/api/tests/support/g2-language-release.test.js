import assert from 'node:assert/strict';
import { test } from 'bun:test';
import { languages, readRenderedDuration } from './g2-language-cases.js';
import { resolveProcedure } from './g2-procedure-resolution.js';
import { procedureBlock, renderVerifiedDuration, selectUniqueDuration } from '../../src/services/duration-evidence.js';

test('verified durations preserve numbers, units and bounds in all supported languages', () => {
  for (const language of languages) {
    for (const operator of ['minimum', 'maximum', 'exact']) {
      for (const unit of ['minute', 'second']) {
        for (const value of [1, 23]) {
          const fact = { operator, value, unit };
          assert.deepEqual(readRenderedDuration(renderVerifiedDuration(fact, language), language), fact);
        }
      }
    }
  }
  assert.equal(renderVerifiedDuration({ operator: 'maximum', value: 23, unit: 'minute' }, 'ja'), '時間は23分以下です。');
});

test('the procedure gate holds unresolved or unrelated citations', () => {
  assert.equal(procedureBlock(null, 'color-sample-loan'), 'unresolved_procedure');
  assert.equal(procedureBlock('foam-mold-hold', 'stencil-cooldown'), 'procedure_mismatch');
  assert.equal(procedureBlock('color-sample-loan', 'color-sample-loan'), null);
});

test('exact duration selection requires one complete reviewed claim from the requested procedure', () => {
  const fact = { operator: 'maximum', value: 23, unit: 'minute' };
  const pin = { id: 'record', version_id: 'version', source_id: 'source',
    source_revision: 2, source_url: 'https://example.invalid/duration' };
  const procedure = 'color-sample-loan';
  const row = { ...pin, procedure_id: procedure,
    edition_assertion: { key: 'duration', value: JSON.stringify(fact) } };
  const select = (rows, truncated = false) => selectUniqueDuration(procedure, rows, truncated, 'ja');
  assert.deepEqual(select([row]), { reason: null, fact, text: '時間は23分以下です。', citation: pin });
  assert.deepEqual(select([]), { reason: 'missing_evidence' });
  assert.deepEqual(select([row, row]), { reason: 'ambiguous_evidence' });
  assert.deepEqual(select([row], true), { reason: 'ambiguous_evidence' });
  assert.deepEqual(select([{ ...row, procedure_id: 'unrelated' }]), { reason: 'procedure_mismatch' });
  assert.deepEqual(select([{ ...row, edition_assertion: null }]), { reason: 'invalid_evidence' });
  assert.deepEqual(select([{ ...row, edition_assertion: { key: 'duration', value: '{"value": 23}' } }]),
    { reason: 'invalid_evidence' });
  assert.deepEqual(selectUniqueDuration(null, [row], false, 'ja'), { reason: 'unresolved_procedure' });
});

test('Japanese subject and action cues require a unique procedure', () => {
  // This catalog contains only registered names. A paraphrase is never an alias.
  const catalog = [
    { id: 'panel', aliases: ['', '化粧板の調湿', ''] },
    { id: 'mat', aliases: ['', '作業マットの調湿', ''] },
  ];
  const resolve = (question) => resolveProcedure(question, 'ja', catalog);
  assert.deepEqual(resolve('化粧用の板材を湿度に合わせるには何分必要ですか？'), { id: 'panel', reason: null });
  assert.deepEqual(resolve('作業マットと化粧用の板材を環境になじませるには何分必要ですか？'),
    { id: null, reason: 'ambiguous_procedure' });
  for (const question of [
    '化粧用の板金を環境になじませるには何分必要ですか？',
    '化粧用の板材の冷却には何分必要ですか？',
    '化粧用の板材を環境になじませない場合、何分必要ですか？',
  ]) assert.deepEqual(resolve(question), { id: null, reason: 'unresolved_procedure' });
});
