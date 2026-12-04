// A tiny, local-only diversion. Its clock and score never drive a file operation.
export const PLAYER_X = 78
export const PLAYER_WIDTH = 32
const GRAVITY = 710
const JUMP_SPEED = 305

export function createRun() {
  return { height: 0, velocity: 0, obstacleX: 440, obstacleHeight: 18, cleared: 0, playing: false, stumbled: false, scored: false }
}

export function jump(run) {
  if (run.stumbled || run.height > 0 || run.velocity > 0) return false
  run.playing = true
  run.velocity = JUMP_SPEED
  return true
}

export function advance(run, elapsed) {
  if (!run.playing || run.stumbled) return
  // Ignore long gaps after a tab is suspended; integrate at small steps so
  // a slow frame cannot tunnel through an obstacle or skip a landing.
  let remaining = Math.min(Math.max(elapsed, 0), 0.05)
  while (remaining > 0) {
    const dt = Math.min(remaining, 1 / 120)
    remaining -= dt
    run.height = Math.max(0, run.height + run.velocity * dt - GRAVITY * dt * dt / 2)
    run.velocity = run.height > 0 ? run.velocity - GRAVITY * dt : 0
    run.obstacleX -= (138 + Math.min(run.cleared * 4, 44)) * dt
    const overlaps = run.obstacleX < PLAYER_X + PLAYER_WIDTH - 5 && run.obstacleX + 19 > PLAYER_X + 5
    if (overlaps && run.height < run.obstacleHeight - 3) {
      run.stumbled = true
      run.playing = false
      return
    }
    if (!run.scored && run.obstacleX + 19 < PLAYER_X) {
      run.cleared++
      run.scored = true
    }
    if (run.obstacleX < -28) {
      run.obstacleX = 440 + (run.cleared % 3) * 37
      run.obstacleHeight = run.cleared % 2 ? 23 : 18
      run.scored = false
    }
  }
}
