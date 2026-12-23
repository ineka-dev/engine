---
description: The Ineka words for what you know from KAPLAY, Phaser, Godot or Unity
---

# Coming from another engine

This page gives you the Ineka word for what you already use in another engine.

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

## Your code moves out of the object

In most engines, an enemy is an object that holds its data and its code. Here you split the two. The data goes in a trait, and one function takes care of all the nodes that have it.

An enemy that walks back and forth looks like this:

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

Give `Patrol` to a platform and it patrols too. The two do not need a common parent class.

## Four habits to change

**Read `x[id]`, not `node.x`.** Ineka keeps one array for each field and the node is the index. Take the arrays out at the top of a system, as `patrolSystem` does, and the rest of your code reads well.

**Look for contacts, don't wait for them.** No callback lives on a node. You ask "which bullets started to touch an enemy?" in a `fixed-step` system. All the rules of your game can then sit in one file, in an order that you choose, and a rule can destroy a node without breaking the physics.

**Count in pixels, seconds and radians.** `y` grows downwards, as in KAPLAY, Phaser and Godot. If you come from Unity, a jump is a negative speed. A quarter turn is `Math.PI / 2`, clockwise. A picture and a collider are centered on their node, where KAPLAY starts from the top left.

**Pass the engine around.** Functions take `engine` as their first argument, and Ineka has no global one. Tests can run several games at the same time because of this.

## Coming from Bevy or another ECS

An entity is a node, a component is a trait, and queries and systems keep their names. Expect these differences:

- Nodes have parents and children from the start, and `Transform` follows them.
- The list of the nodes that have a trait is a sparse set, and the values sit at the index of the node. You can add and remove traits often at a low cost, and iterating is slower than with archetypes. [Nodes, traits and systems](./concepts#systems) compares the three layouts.
- You read contacts and input with functions. Ineka has no event queue.
- Changes to a query apply when the current system ends. You have no command buffer to flush.

::: details Which features of an ECS will you miss?
| You know | Here |
| --- | --- |
| `Without<T>`, `Option<&T>` in a query | A query only asks for traits that are there. Test the others with `hasTrait` in the loop |
| `Changed<T>`, `Added<T>` | No change detection. `engine.get(T).onAdd` and `onRemove` call you when a trait comes or goes |
| Systems in parallel | One thread. The systems of a phase run in the order of their `before` and `after` |
| Run conditions, states | `system.enabled = false`, and [scenes](./scenes) that add and remove their systems |
| Resources | A variable in your scene, or [`engine.context`](./plugins) |
| Bundles, required components | A function that returns traits, or `autoAdd` in `defineTrait` |
| Relations | Parent and child only. For the rest, store a `nodeRef()` in a trait |
| Generational entity IDs everywhere | A node is a plain index, valid until the end of the system. `getNodeRef` gives the version with a generation |

Watch the last line. A stored `NodeId` can point to another node later, and nothing warns you: see [References to nodes](./advanced-traits#references-to-nodes).
:::

Continue with [your first game](./tutorial).
