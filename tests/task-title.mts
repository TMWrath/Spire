import assert from 'node:assert/strict';
import {cleanTaskTitle} from '../client/task-title-policy.ts';
assert.equal(cleanTaskTitle('<think>hidden</think>\nTitle: Replace pump seal'),'Replace pump seal');assert.throws(()=>cleanTaskTitle('<think>unfinished'));
