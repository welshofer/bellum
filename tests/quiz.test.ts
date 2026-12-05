import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { QUIZ_QUESTIONS, matchesQuizTheater } from '../src/data/quizQuestions';
import { MAX_DAY, MIN_DAY, parseDateToDay } from '../src/utils/time';

describe('classroom WWII strategy quiz dataset', () => {
  it('validates all 28+ quiz questions have unique IDs, valid dates, coordinates, and 4 unique options', () => {
    const ids = new Set<string>();
    assert.ok(QUIZ_QUESTIONS.length >= 28, `Expected >=28 questions, got ${QUIZ_QUESTIONS.length}`);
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

  it('partitions quiz questions across Europe, Pacific/Asia, and Global theater buckets', () => {
    const eur = QUIZ_QUESTIONS.filter((q) => matchesQuizTheater(q, 'europe'));
    const pac = QUIZ_QUESTIONS.filter((q) => matchesQuizTheater(q, 'pacific'));
    const glob = QUIZ_QUESTIONS.filter((q) => matchesQuizTheater(q, 'global'));
    assert.ok(eur.length >= 8, `Expected >=8 Europe questions, got ${eur.length}`);
    assert.ok(pac.length >= 6, `Expected >=6 Pacific/Asia questions, got ${pac.length}`);
    assert.ok(glob.length >= 5, `Expected >=5 Global questions, got ${glob.length}`);
  });
});
