import type { CollisionWorld, ContactPair, ContactPoint, ContactSurface } from '@ineka/collision'
import type { Engine, NodeId, Point, Query, TraitInstance } from '@ineka/engine'
import { Transform } from '@ineka/engine'
import { getInverseInertia, getInverseMass } from './mass'
import { Body, Velocity } from './traits'

/** Each step is cut in smaller ones to solve contacts. This is what keeps stacks up, more than anything else. */
const SUBSTEPS = 4
/** How many times all the contacts are solved in each part: each one changes the others. */
const ITERATIONS = 2
/** Contacts are stiff springs, with a lot of damping: how many times per second they would swing. */
const STIFFNESS = 60
const DAMPING = 10
/** The highest speed at which nodes that are too deep move apart, so that they do not jump, in meters per second. */
const MAX_PUSH_SPEED = 4

/** One corner of a contact. */
interface PointConstraint {
  point: ContactPoint | null
  /** From the center of each node. */
  ax: number
  ay: number
  bx: number
  by: number
  normalMass: number
  tangentMass: number
  /** How fast it moves apart after a hit, or 0 without one. */
  bounce: number
}

interface Constraint {
  a: NodeId
  b: NodeId
  normalX: number
  normalY: number
  friction: number
  count: number
  points: [PointConstraint, PointConstraint]
}

function createConstraint(): Constraint {
  const createPoint = (): PointConstraint => ({ point: null, ax: 0, ay: 0, bx: 0, by: 0, normalMass: 0, tangentMass: 0, bounce: 0 })
  return { a: 0, b: 0, normalX: 0, normalY: 0, friction: 0, count: 0, points: [createPoint(), createPoint()] }
}

/**
 * Moves the nodes for one step: gravity, then what contacts allow, then the positions.
 *
 * Speeds are solved before anything moves, so that what is at rest does not move at all. What moves stops
 * where it first hits something, and bounces at the next step: it cannot go through, and is never shown
 * inside of a wall.
 */
export class Solver {
  private readonly _collision: CollisionWorld
  private readonly _moving: Query<[typeof Transform, typeof Velocity]>
  private readonly _body: TraitInstance<typeof Body.schema>

  // One value per node. They are all 0 between two steps, and for nodes that do not move.
  private _x = new Float64Array(0)
  private _y = new Float64Array(0)
  private _angular = new Float64Array(0)
  /** What gravity adds during this step. */
  private _fallX = new Float64Array(0)
  private _fallY = new Float64Array(0)
  private _inverseMass = new Float64Array(0)
  private _inverseInertia = new Float64Array(0)
  /** How far it moves during this step. */
  private _moveX = new Float64Array(0)
  private _moveY = new Float64Array(0)
  private _turn = new Float64Array(0)
  /** Whether something holds the node. One that bounces is already in the air. */
  private _isHeld = new Uint8Array(0)

  /** Used again at each step. */
  private readonly _constraints: Constraint[] = []
  private _count = 0
  private _hasWarned = false

  /** How deep things at rest stay in each other, so that their contact goes on. */
  private readonly _restDepth: number
  private readonly _maxPushSpeed: number

  constructor(private readonly _engine: Engine, private readonly _gravity: Point) {
    this._collision = _engine.context.collision!
    this._restDepth = this._collision.shapes.depths.rest
    this._maxPushSpeed = MAX_PUSH_SPEED * this._collision.shapes.unitsPerMeter
    this._moving = _engine.query(Transform, Velocity)
    this._body = _engine.get(Body)
  }

  public step(delta: number): void {
    this._resize()
    // A system can have created nodes since the collisions were found.
    this._collision.readAdded()
    this._readBodies(delta)
    this._createConstraints()
    const substep = delta / SUBSTEPS
    for (let i = 0; i < SUBSTEPS; i++) {
      this._fall()
      this._start()
      this._solve(substep, i === 0, true)
      this._advance(substep)
      // Once more without moving things apart, so that this gives them no speed.
      this._solve(substep, i === 0, false)
      if (i === 0)
        this._endBounces()
    }
    this._move(delta)
    this._reset()
  }

  private _resize(): void {
    const capacity = this._engine.graph.maxNodes
    if (this._x.length === capacity)
      return
    for (const key of ['_x', '_y', '_angular', '_fallX', '_fallY', '_inverseMass', '_inverseInertia', '_moveX', '_moveY', '_turn'] as const)
      this[key] = new Float64Array(capacity)
    this._isHeld = new Uint8Array(capacity)
  }

  private _readBodies(delta: number): void {
    const { activeNodes, activeNodeCount, traits: [, { data: velocity }] } = this._moving
    const { type, gravityScale, damping, lockRotation } = this._body.data
    for (let i = 0; i < activeNodeCount; i++) {
      const id = activeNodes[i]
      const isBody = this._body.hasNode(id)
      if (isBody && type[id] === 'static')
        continue
      this._x[id] = velocity.x[id]
      this._y[id] = velocity.y[id]
      this._angular[id] = velocity.angular[id]
      if (!isBody || type[id] !== 'dynamic')
        continue
      if (this._collision.shapes.radius[id] < 0) {
        this._warn(id)
        continue
      }

      const slow = 1 / (1 + delta * Math.max(0, damping[id]))
      this._fallX[id] = this._gravity.x * gravityScale[id] * delta * slow
      this._fallY[id] = this._gravity.y * gravityScale[id] * delta * slow
      this._x[id] *= slow
      this._y[id] *= slow
      this._angular[id] = lockRotation[id] ? 0 : this._angular[id] * slow
      this._inverseMass[id] = getInverseMass(this._engine, id)
      this._inverseInertia[id] = getInverseInertia(this._engine, id)
    }
  }

  private _createConstraints(): void {
    this._count = 0
    for (const pair of this._collision.touching) {
      const { a, b } = pair
      if (pair.isEnded || pair.isSensor || this._inverseMass[a] + this._inverseMass[b] === 0)
        continue
      if (this._isSeam(pair, a) || this._isSeam(pair, b))
        continue

      this._addConstraint(a, b, pair)
      for (let i = 0; i < pair.others.length; i++)
        this._addConstraint(a, b, pair.others[i])
    }
  }

  private _addConstraint(a: NodeId, b: NodeId, surface: ContactSurface): void {
    const constraint = this._constraints[this._count++] ??= createConstraint()
    constraint.a = a
    constraint.b = b
    constraint.normalX = surface.normalX
    constraint.normalY = surface.normalY
    constraint.friction = this._mixFriction(a, b)
    constraint.count = surface.pointCount
    const bounce = this._mixBounce(a, b)
    for (let i = 0; i < surface.pointCount; i++)
      this._preparePoint(constraint, constraint.points[i], surface.points[i], bounce)
  }

  private _preparePoint(constraint: Constraint, target: PointConstraint, point: ContactPoint, bounce: number): void {
    const { a, b, normalX, normalY } = constraint
    const { shapes } = this._collision
    const ax = point.x - shapes.x[a]
    const ay = point.y - shapes.y[a]
    const bx = point.x - shapes.x[b]
    const by = point.y - shapes.y[b]
    const inverseMass = this._inverseMass[a] + this._inverseMass[b]
    const [turnA, turnB] = [ax * normalY - ay * normalX, bx * normalY - by * normalX]
    // The tangent is (-normalY, normalX).
    const [slideA, slideB] = [ax * normalX + ay * normalY, bx * normalX + by * normalY]

    target.point = point
    target.ax = ax
    target.ay = ay
    target.bx = bx
    target.by = by
    target.normalMass = 1 / (inverseMass + this._inverseInertia[a] * turnA * turnA + this._inverseInertia[b] * turnB * turnB)
    target.tangentMass = 1 / (inverseMass + this._inverseInertia[a] * slideA * slideA + this._inverseInertia[b] * slideB * slideB)

    // Gravity alone gives a small speed to what is at rest: that is not a hit.
    const fall = (this._fallX[a] - this._fallX[b]) * normalX + (this._fallY[a] - this._fallY[b]) * normalY
    const speed = this._getNormalSpeed(constraint, target)
    const isHit = point.depth >= 0 && speed < -2 * Math.abs(fall)
    // The bounce comes first, then gravity: the other way around, a ball would gain speed each time.
    target.bounce = isHit ? Math.max(0, fall / SUBSTEPS - bounce * speed) : 0
    if (target.bounce === 0)
      this._isHeld[a] = this._isHeld[b] = 1
  }

  /** Outlines do not touch each other: one that falls would go through a floor that is one too. */
  private _warn(id: NodeId): void {
    if (this._hasWarned)
      return
    this._hasWarned = true
    console.warn(`Node ${id} has a dynamic Body and an outline, so nothing pushes it. Give it a box or a circle, or the type 'static' or 'kinematic'`)
  }

  private _fall(): void {
    const { activeNodes, activeNodeCount } = this._moving
    for (let i = 0; i < activeNodeCount; i++) {
      const id = activeNodes[i]
      this._x[id] += this._fallX[id] / SUBSTEPS
      this._y[id] += this._fallY[id] / SUBSTEPS
    }
  }

  private _advance(substep: number): void {
    const { activeNodes, activeNodeCount } = this._moving
    for (let i = 0; i < activeNodeCount; i++) {
      const id = activeNodes[i]
      this._moveX[id] += this._x[id] * substep
      this._moveY[id] += this._y[id] * substep
      this._turn[id] += this._angular[id] * substep
    }
  }

  /** Starts from the last impulses: they are nearly right for what is at rest. */
  private _start(): void {
    for (let i = 0; i < this._count; i++) {
      const constraint = this._constraints[i]
      for (let j = 0; j < constraint.count; j++) {
        const target = constraint.points[j]
        this._push(constraint, target, target.point!.normalImpulse, target.point!.tangentImpulse)
      }
    }
  }

  private _endBounces(): void {
    for (let i = 0; i < this._count; i++) {
      const { count, points } = this._constraints[i]
      for (let j = 0; j < count; j++) {
        if (points[j].bounce > 0)
          points[j].point!.normalImpulse = points[j].point!.tangentImpulse = 0
      }
    }
  }

  private _solve(substep: number, canBounce: boolean, canSeparate: boolean): void {
    for (let iteration = 0; iteration < ITERATIONS; iteration++)
      this._solveOnce(substep, canBounce, canSeparate)
  }

  private _solveOnce(substep: number, canBounce: boolean, canSeparate: boolean): void {
    const swing = 2 * Math.PI * STIFFNESS
    const damping = 2 * DAMPING + swing * substep
    const rate = swing / damping
    const softness = 1 / (1 + swing * substep * damping)

    for (let i = 0; i < this._count; i++) {
      const constraint = this._constraints[i]
      for (let j = 0; j < constraint.count; j++)
        this._solveFriction(constraint, constraint.points[j])

      for (let j = 0; j < constraint.count; j++) {
        const target = constraint.points[j]
        const point = target.point!
        const speed = this._getNormalSpeed(constraint, target)
        let wanted = 0
        let isSoft = false
        if (canBounce && target.bounce > 0) {
          wanted = target.bounce
        }
        else {
          const excess = this._getDepth(constraint, target) - this._restDepth
          // Not touching yet, it can come closer, but not go through.
          if (excess < 0) {
            wanted = excess / substep
          }
          else if (canSeparate) {
            wanted = Math.min(excess * rate, this._maxPushSpeed)
            isSoft = true
          }
        }
        const impulse = target.normalMass * (wanted - speed)
        const total = Math.max(0, (point.normalImpulse + impulse) * (isSoft ? 1 - softness : 1))
        this._push(constraint, target, total - point.normalImpulse, 0)
        point.normalImpulse = total
      }
    }
  }

  private _solveFriction(constraint: Constraint, target: PointConstraint): void {
    const { a, b, normalX, normalY } = constraint
    const point = target.point!
    const speedX = this._x[a] - this._angular[a] * target.ay - this._x[b] + this._angular[b] * target.by
    const speedY = this._y[a] + this._angular[a] * target.ax - this._y[b] - this._angular[b] * target.bx
    const speed = speedY * normalX - speedX * normalY
    const limit = constraint.friction * point.normalImpulse
    const total = Math.max(-limit, Math.min(limit, point.tangentImpulse - target.tangentMass * speed))
    this._push(constraint, target, 0, total - point.tangentImpulse)
    point.tangentImpulse = total
  }

  private _getNormalSpeed({ a, b, normalX, normalY }: Constraint, target: PointConstraint): number {
    const speedX = this._x[a] - this._angular[a] * target.ay - this._x[b] + this._angular[b] * target.by
    const speedY = this._y[a] + this._angular[a] * target.ax - this._y[b] - this._angular[b] * target.bx
    return speedX * normalX + speedY * normalY
  }

  /** How deep a corner is, after what has already moved during this step. */
  private _getDepth({ a, b, normalX, normalY }: Constraint, target: PointConstraint): number {
    const x = this._moveX[a] - this._turn[a] * target.ay - this._moveX[b] + this._turn[b] * target.by
    const y = this._moveY[a] + this._turn[a] * target.ax - this._moveY[b] - this._turn[b] * target.bx
    return target.point!.depth - x * normalX - y * normalY
  }

  /** Applies an impulse to the first node, and the opposite to the second one. */
  private _push({ a, b, normalX, normalY }: Constraint, target: PointConstraint, normal: number, tangent: number): void {
    const x = normal * normalX - tangent * normalY
    const y = normal * normalY + tangent * normalX
    this._x[a] += x * this._inverseMass[a]
    this._y[a] += y * this._inverseMass[a]
    this._angular[a] += (target.ax * y - target.ay * x) * this._inverseInertia[a]
    this._x[b] -= x * this._inverseMass[b]
    this._y[b] -= y * this._inverseMass[b]
    this._angular[b] -= (target.bx * y - target.by * x) * this._inverseInertia[b]
  }

  private _move(delta: number): void {
    const { activeNodes, activeNodeCount, traits: [transform, { data: velocity }] } = this._moving
    const { shapes } = this._collision
    let longest = 0
    for (let i = 0; i < activeNodeCount; i++)
      longest = Math.max(longest, Math.hypot(this._moveX[activeNodes[i]], this._moveY[activeNodes[i]]))

    for (let i = 0; i < activeNodeCount; i++) {
      const id = activeNodes[i]
      const isDynamic = this._body.hasNode(id) && this._body.data.type[id] === 'dynamic'
      let moveX = this._moveX[id]
      let moveY = this._moveY[id]
      if (isDynamic) {
        if (!this._isHeld[id]) {
          // Half of the time at the speed before gravity, half after: the exact curve of a fall.
          moveX -= this._fallX[id] * delta / SUBSTEPS / 2
          moveY -= this._fallY[id] * delta / SUBSTEPS / 2
        }
        const distance = Math.hypot(moveX, moveY)
        if (distance > this._restDepth && shapes.boundsX[id] > 0) {
          const time = this._findHit(id, moveX, moveY, distance, longest)
          if (time < 1) {
            moveX = moveX * time + this._stepBackX
            moveY = moveY * time + this._stepBackY
            // It has stopped, so gravity has too. Otherwise a ball would bounce higher each time.
            if (!this._isHeld[id]) {
              this._x[id] -= this._fallX[id] * (1 - time)
              this._y[id] -= this._fallY[id] * (1 - time)
            }
          }
        }
        velocity.x[id] = this._x[id]
        velocity.y[id] = this._y[id]
        velocity.angular[id] = this._angular[id]
      }

      const turn = this._turn[id]
      if (turn !== 0) {
        if (isDynamic && shapes.boundsX[id] > 0) {
          // It turns around the center of its shape, which can be away from the node.
          const x = transform.data.worldX[id] - shapes.x[id]
          const y = transform.data.worldY[id] - shapes.y[id]
          const cos = Math.cos(turn)
          const sin = Math.sin(turn)
          moveX += x * cos - y * sin - x
          moveY += x * sin + y * cos - y
        }
        const rotation = transform.data.rotation[id] + turn
        // Large angles lose precision.
        transform.data.rotation[id] = rotation - Math.PI * 2 * Math.round(rotation / (Math.PI * 2))
      }
      if (moveX !== 0 || moveY !== 0)
        this._collision.translate(id, moveX, moveY)
    }
  }

  private _stepBackX = 0
  private _stepBackY = 0

  /** When a node hits something it does not touch yet, from 0 to 1, or 1 when it does not. */
  private _findHit(id: NodeId, moveX: number, moveY: number, distance: number, longest: number): number {
    const collision = this._collision
    const { shapes } = collision
    // Two fast nodes could pass each other without either one coming near where the other was.
    const size = Math.min(shapes.halfWidth[id], shapes.halfHeight[id]) * 2
    const isFast = distance > size
    let time = 1
    const nearby = collision.search(id, moveX, moveY, isFast ? longest : 0)
    for (let i = 0; i < nearby.length; i++) {
      const other = nearby[i]
      if (!collision.canBlock(id, other))
        continue
      const x = moveX - this._moveX[other]
      const y = moveY - this._moveY[other]
      const contact = collision.findContact(id, other)
      const isOutline = shapes.radius[other] < 0
      // The speeds already take care of the ones it touches, unless it rolls over them very fast.
      if (contact && !isOutline && (x * contact.normalX + y * contact.normalY) * (contact.a === id ? -1 : 1) < size / 4)
        continue
      // An outline can have another side in the way: a ball rolls on the floor of a cave, towards its wall.
      if (!collision.sweep(id, x, y, other, undefined, contact ?? null, size / 4) || collision.hit.time >= time)
        continue
      time = collision.hit.time
      // When both move, each one does half of the way back. All of it twice would end the contact.
      const back = this._inverseMass[other] > 0 ? this._restDepth / 2 : this._restDepth
      this._stepBackX = collision.hit.normalX * back
      this._stepBackY = collision.hit.normalY * back
    }
    return time
  }

  private _reset(): void {
    const { activeNodes, activeNodeCount } = this._moving
    for (let i = 0; i < activeNodeCount; i++) {
      const id = activeNodes[i]
      this._x[id] = this._y[id] = this._angular[id] = 0
      this._fallX[id] = this._fallY[id] = 0
      this._inverseMass[id] = this._inverseInertia[id] = 0
      this._moveX[id] = this._moveY[id] = this._turn[id] = 0
      this._isHeld[id] = 0
    }
  }

  /**
   * Whether a circle only touches the corner of a box because it is on the flat side of the next one.
   * On a row of tiles, that corner would throw the circle off course.
   */
  private _isSeam(pair: ContactPair, circle: NodeId): boolean {
    const contacts = this._collision.getContacts(circle)
    if (!(this._collision.shapes.radius[circle] > 0) || !contacts || contacts.length < 2)
      return false
    for (let i = 0; i < contacts.length; i++) {
      const other = contacts[i]
      if (other === pair || other.isEnded || other.isSensor || other.depth <= pair.depth)
        continue
      const side = (other.a === circle) === (pair.a === circle) ? 1 : -1
      const alignment = (other.normalX * pair.normalX + other.normalY * pair.normalY) * side
      // Would it still touch this one, once out of the other one?
      if (alignment > 0.5 && pair.depth - other.depth * alignment < this._restDepth / 10)
        return true
    }
    return false
  }

  private _mixFriction(a: NodeId, b: NodeId): number {
    const { friction } = this._body.data
    const frictionA = this._body.hasNode(a) ? friction[a] : friction[b]
    const frictionB = this._body.hasNode(b) ? friction[b] : friction[a]
    return Math.sqrt(Math.max(0, frictionA * frictionB))
  }

  private _mixBounce(a: NodeId, b: NodeId): number {
    const { bounce } = this._body.data
    return Math.max(this._body.hasNode(a) ? bounce[a] : 0, this._body.hasNode(b) ? bounce[b] : 0)
  }
}
