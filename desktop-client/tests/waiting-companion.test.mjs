import test from 'node:test'
import assert from 'node:assert/strict'
import { advance, createRun, jump } from '../src/components/waiting-companion/runner.js'

test('waiting remains idle until a user starts; repeated keys cannot double-jump', () => {
  const run = createRun()
  advance(run, 1)
  assert.equal(run.obstacleX, 440)
  assert.equal(jump(run), true)
  assert.equal(jump(run), false)
  advance(run, 0.05)
  assert(run.height > 0)
  assert.equal(jump(run), false)
})

test('a grounded runner stops at a stone without accumulating score', () => {
  const run = createRun()
  run.playing = true
  run.obstacleX = 116
  for (let i = 0; i < 20; i++) advance(run, 1 / 60)
  assert.equal(run.stumbled, true)
  assert.equal(run.playing, false)
  assert.equal(run.cleared, 0)
  const stopped = { ...run }
  advance(run, 10)
  assert.deepEqual(run, stopped)
})

test('one successful jump counts one obstacle and lands back on the ground', () => {
  const run = createRun()
  run.obstacleX = 155
  jump(run)
  for (let i = 0; i < 75; i++) advance(run, 1 / 60)
  assert.equal(run.stumbled, false)
  assert.equal(run.cleared, 1)
  assert.equal(run.height, 0)
  assert.equal(jump(run), true)
})

test('slow frames and resumed tabs cannot tunnel through a stone', () => {
  const run = createRun()
  run.playing = true
  run.obstacleX = 108
  advance(run, 180)
  assert.equal(run.stumbled, true)
  assert.equal(run.cleared, 0)
  assert(run.obstacleX > 100)
})
