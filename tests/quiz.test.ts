import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { QUIZ_QUESTIONS } from '../src/data/quizQuestions';
import { MAX_DAY, MIN_DAY, parseDateToDay } from '../src/utils/time';

describe('classroom WWII strategy quiz dataset', () => {
  it('validates all quiz questions have unique IDs, valid dates, coordinates, and 4 unique options', () => {
    const ids = new Set<string>();
    assert.ok(QUIZ_QUESTIONS.length >= 12);
    for (const q of QUIZ_QUESTIONS) {
      assert.ok(!ids.has(q.id), `Duplicate quiz id: ${q.id}`);
      ids.add(q.id);
      const day = parseDateToDay(q.date);
      assert.ok(day >= MIN_DAY && day <= MAX_DAY, `Quiz date out of range: ${q.date}`);
      assert.equal(q.options.length, 4);
      assert.equal(new Set(q.options).size, 4, `Duplicate options in ${q.id}`);
      assert.ok(q.correctIndex >= 0 && q.correctIndex <= 3);
      assert.ok(q.explanation.trim().length > 20);
      assert.ok(q.camera.center[0] >= -180 && q.camera.center[0] <= 360);
      assert.ok(q.camera.center[1] >= -62 && q.camera.center[1] <= 78);
    }
  });
});
