---
description: The Ineka words for what you know from KAPLAY, Phaser, Godot or Unity
---

# Coming from another engine

You know how to make games. This page gives you the Ineka word for the thing you already use.

## The words

::: code-group
```txt [KAPLAY]
add([pos(), rect(), area()])     createNode(engine, [Transform(), Shape(), Collider()])
a component                      a trait: defineTrait({ … })
a tag: "enemy"                   a trait without data: Enemy
get("enemy")                     engine.query(Enemy)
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
physics.add.overlap(a, b, fn)    forEachContactStarted(engine, A, B, fn)
this.tweens.add({ … })           tween(engine, node, Transform, { … }, { … })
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
move_and_slide()                 moveAndSlide(engine, node, x, y)
the signal body_entered          forEachContactStarted(engine, A, B, fn)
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
OnCollisionEnter2D               forEachContactStarted(engine, A, B, fn)
Time.deltaTime                   delta, the second argument of a system
Time.timeScale                   engine.time.scale
a Tag                            a trait without data: Enemy
```
:::

## Your code moves out of the object

In most engines, an enemy is an object that holds its data and its code. Here you split the two. The data goes in a trait, and one function takes care of all the nodes that have it.

An enemy that walks back and forth looks like this:

<Example name="coming-from-patrol" keys="One system moves both" />

Look at the blue platform. You did not need a common parent class for enemies and platforms: both have a `Patrol`, so both patrol.

## Four habits to change

**Read `x[id]`, not `node.x`.** Ineka keeps one array for each field and the node is the index. Take the arrays out at the top of a system, as `patrolSystem` does, and the rest of your code reads well.

**Look for contacts, don't wait for them.** No callback lives on a node. You ask "which bullets started to touch an enemy?" in a `fixed-step` system. All the rules of your game can then sit in one file, in an order that you choose.

**Count in pixels, seconds and radians.** `y` grows downwards, as in Phaser and Godot. If you come from Unity, a jump is a negative speed. A quarter turn is `Math.PI / 2`.

**Pass the engine around.** Functions take `engine` as their first argument, and Ineka has no global one. Your tests can run twenty games at the same time because of this.

## Coming from Bevy or another ECS

You will feel at home. An entity is a node, a component is a trait, and queries and systems keep their names. Expect these differences:

- Nodes have parents and children from the start, and `Transform` follows them.
- Traits live in sparse sets. You can add and remove them often at a low cost, and iterating is slower than with archetypes. [How it works inside](./architecture) explains this choice.
- You read contacts and input with functions. Ineka has no event queue.
- Changes to a query apply when the current system ends. You have no command buffer to flush.

Continue with [your first game](./tutorial).
