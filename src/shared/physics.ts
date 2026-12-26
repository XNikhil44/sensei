// Uthane par hip se latakta body: ek damped pendulum jo cursor ke jhatkon se jhoolta hai.
export interface Swing { angle: number; speed: number }

export const MAX_SWING = 0.65
const GRAVITY = 9.8
const LENGTH = 0.55
const DAMPING = 2.2

/** ax = screen par daayein taraf acceleration (pixels/s²). Pair peeche reh jaate hain. */
export function swing(s: Swing, ax: number, dt: number): Swing {
  const push = Math.max(-9000, Math.min(9000, ax)) / 450 // pixels se metres
  const accel = -(GRAVITY / LENGTH) * Math.sin(s.angle) - DAMPING * s.speed - (push / LENGTH) * Math.cos(s.angle)
  let speed = s.speed + accel * dt
  let angle = s.angle + speed * dt
  if (Math.abs(angle) > MAX_SWING) {
    angle = Math.sign(angle) * MAX_SWING
    speed *= -0.3
  }
  return { angle, speed }
}
