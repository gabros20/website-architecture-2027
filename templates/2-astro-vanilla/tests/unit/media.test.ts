import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cropAt, widthsFor } from '../../lib/media.ts';

test('a photograph is offered at its own width too, up to the widest that its place asks for', () => {
  assert.deepEqual(widthsFor(1536, [480, 800, 1200, 1600]), [480, 800, 1200, 1536]);
  assert.deepEqual(widthsFor(4000, [480, 800, 1200, 1600]), [480, 800, 1200, 1600]);
  assert.deepEqual(widthsFor(800, [480, 800]), [480, 800]);
  assert.deepEqual(widthsFor(300, [480, 800]), [300]);
});

test('a crop keeps the third of the picture that its focal point is in', () => {
  assert.equal(cropAt([0.5, 0.5]), 'center');
  assert.equal(cropAt([0.1, 0.9]), 'left bottom');
  assert.equal(cropAt([0.5, 0.2]), 'top');
});
