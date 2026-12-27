---
description: The Ineka words for what you know from KAPLAY, Phaser, Godot or Unity
---

# Coming from another engine

Find the Ineka word for what you already use.

## The words

::: code-group
```txt [KAPLAY]
add([pos(), sprite(), area()])   createNode(engine, [Transform(), Sprite(), Collider()])
body()                           Body(), which brings a Velocity
a component                      a trait: defineTrait({ … })
a tag: "enemy"                   a trait without data: Enemy
get("enemy")                     engine.query(Enemy)
isKeyDown("left")                isKeyDown(engine, 'LEFT')
onUpdate("enemy", fn)            engine.addSystem('fixed-step', defineSystem([Enemy], fn))
player.onCollide("coin", fn)     forEachContactStarted(engine, player, Coin, fn)
dt()                             delta, the second argument of a system
go("game")                       switchScene(engine, Game)
fixed()                          Display({ fixed: true })
destroy(obj)                     destroyNode(engine, node)
```
```txt [Phaser]
this.add.sprite(x, y, 'hero')    createNode(engine, [Transform({ x, y }), Sprite({ texture: 'hero' })])
class Player extends Sprite      a trait for its data, a system for its code
update(time, delta)              a system. delta is in seconds, not in milliseconds
a Group                          engine.query(Enemy)
cursors.left.isDown              isKeyDown(engine, 'LEFT')
physics.add.collider(a, b)       a Collider on both, and a Body on what moves
physics.add.overlap(a, b, fn)    forEachContact(engine, A, B, fn), at each step
                                 forEachContactStarted(engine, A, B, fn), once
this.tweens.add({ … })           tween(engine, node, Transform, { … }, { … }). duration is in seconds
this.load.image(…)               loadAssets(engine, { … })
this.scene.start('level')        switchScene(engine, Level)
setScrollFactor(0)               Display({ fixed: true })
```
```txt [Godot]
Node2D and its children          a node, and addChild(engine, parent, child)
a script on a node               a trait for its data, a system for its code
a group                          a trait without data: Enemy
_physics_process(delta)          a system in 'fixed-step'
_process(delta)                  a system in 'step'
move_and_slide()                 moveAndSlide(engine, node, speedX * delta, speedY * delta)
the signal body_entered          forEachContactStarted(engine, A, B, fn)
an Area2D                        Collider({ isSensor: true })
an @export variable              a field of a trait: the editor shows them all
queue_free()                     destroyNode(engine, node), which acts at once
a PackedScene                    definePrefab, and spawnPrefab
change_scene_to_file()           switchScene(engine, Level)
the Input Map                    defineActions
a CanvasLayer                    Display({ fixed: true })
an autoload                      engine.context
```
```txt [Unity]
a GameObject                     a node, which is a number
the fields of a MonoBehaviour    a trait
Update, FixedUpdate              a system in 'step', a system in 'fixed-step'
GetComponent<Health>()           engine.get(Health).data.value[node]
a Prefab                         definePrefab, and spawnPrefab
a Rigidbody2D                    a Body, and a Velocity
OnCollisionEnter2D               forEachContactStarted(engine, A, B, fn)
OnTriggerEnter2D                 the same, with Collider({ isSensor: true })
RequireComponent                 the autoAdd option of defineTrait
transform.SetParent(parent)      addChild(engine, parent, child)
Time.deltaTime                   delta, the second argument of a system
Time.timeScale                   engine.time.scale
a Tag                            a trait without data: Enemy
```
:::

## Split data and code

In most engines, an enemy is an object with its data and its code. In Ineka, the data goes in a trait, and one function handles every node that has it:

```ts
const Patrol = defineTrait({ from: 0, to: 0, speed: 100 }, { name: 'Patrol' })

const patrolSystem = defineSystem([Transform, Patrol], (engine, delta, id, transform, patrol) => {
  const { x } = transform.data
  const { from, to, speed } = patrol.data
  x[id] += speed[id] * delta
  if (x[id] > to[id])
    speed[id] = -Math.abs(speed[id])
  if (x[id] < from[id])
    speed[id] = Math.abs(speed[id])
})
```

Give `Patrol` to a platform and it patrols too.

## Four habits to change

- **Read `x[id]` where you wrote `node.x`.** Ineka keeps one array per field, and the node is the index.
- **Ask for contacts.** In a `fixed-step` system, you ask which bullets started to touch an enemy. Nodes have no callbacks.
- **Count in pixels, seconds and radians.** `y` grows downwards, so a jump is a negative speed. Pictures and colliders are centered on their node.
- **Pass `engine` to each function.** Ineka has no global engine, so your tests can run several games at once.

## Coming from Bevy or another ECS

An entity is a node and a component is a trait. Queries and systems keep their names.

| You know | Here |
| --- | --- |
| `Without<T>`, `Option<&T>` | Test with `hasTrait` in the loop |
| `Changed<T>` | No change detection |
| `Added<T>` | `engine.get(T).onAdd` and `onRemove` |
| Systems in parallel | One thread, ordered by `before` and `after` |
| Run conditions, states | `system.enabled = false`, and [scenes](./scenes) |
| Resources | A variable in your scene, or [`engine.context`](./plugins) |
| Bundles | A function that returns traits, or `autoAdd` in `defineTrait` |
| Relations | Parent and child. For the rest, a `nodeRef()` in a trait |
| Generational IDs | `getNodeRef`. A plain `NodeId` is valid until the system ends |
| Command buffers | None: queries update when the current system ends |

Watch the plain `NodeId`: if you store one, it can point to another node later. Store a [reference](./advanced-traits#references-to-nodes).
