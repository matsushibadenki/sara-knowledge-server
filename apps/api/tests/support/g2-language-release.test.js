import assert from 'node:assert/strict';
import { test } from 'bun:test';
import { languages, readRenderedDuration } from './g2-language-cases.js';
import { procedureBlock, renderVerifiedDuration } from './g2-language-release.js';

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
