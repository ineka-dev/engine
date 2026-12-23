import type { DrawTrace, Engine, GraphicsTimer } from '@ineka/engine'
import type * as THREE from 'three'
import type { Models } from './models'
import type { ThreeContext } from './plugin'
import { Name } from '@ineka/engine'

/** Says what is being drawn, to the tools that ask. Until then, the renderer is left as it is. */
export class DrawTracer {
  private _object: THREE.Object3D | null = null
  private _count = 0
  private _unhook = (): void => {}

  constructor(
    private readonly _engine: Engine,
    private readonly _three: ThreeContext,
    private readonly _models: Models,
    private readonly _timer: GraphicsTimer,
  ) {}

  public start(): DrawTrace {
    if (this._count++ === 0)
      this._hook()
    let isStopped = false
    const [timer, getName] = [this._timer, () => this._getName()]
    return {
      get pass() { return timer.pass },
      get object() { return getName() },
      stop: () => {
        if (!isStopped && --this._count === 0)
          this._unhook()
        isStopped = true
      },
    }
  }

  /** `WebGLRenderer` draws everything through this method, the shadows too. The others do not have it. */
  private _hook(): void {
    const renderer = this._three.renderer as Partial<THREE.WebGLRenderer>
    const draw = renderer.renderBufferDirect
    if (!draw)
      return
    const traced: typeof draw = (camera, scene, geometry, material, object, group) => {
      this._object = object
      draw.call(renderer, camera, scene, geometry, material, object, group)
      this._object = null
    }
    renderer.renderBufferDirect = traced
    this._unhook = () => {
      // Something else can have replaced it since.
      if (renderer.renderBufferDirect === traced)
        renderer.renderBufferDirect = draw
    }
  }

  /** The node and the part of its model, such as `Tank/barrel`. */
  private _getName(): string {
    let part = ''
    for (let object = this._object; object && object !== this._three.scene; object = object.parent) {
      const nodeId = this._models.nodes.get(object)
      const name = nodeId !== undefined && this._engine.has(nodeId, Name) && this._engine.get(Name).data.value[nodeId]
      if (name)
        return part && part !== name ? `${name}/${part}` : name
      part ||= object.name
    }
    return part || (this._object as Partial<THREE.Mesh> | null)?.geometry?.type || ''
  }
}
