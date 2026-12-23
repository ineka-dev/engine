import * as THREE from 'three'

interface Entry {
  readonly matrix: THREE.Matrix4
  /** The frame that can read it, which is the one after it was drawn. */
  frame: number
}

/** Where the objects of the scene were in the last frame. Nothing is kept until somebody asks. */
export class ObjectsBefore {
  private readonly _entries = new WeakMap<THREE.Object3D, Entry>()
  private _frame = 0
  private _isAsked = false

  public getMatrix(object: THREE.Object3D): THREE.Matrix4 {
    this._isAsked = true
    const entry = this._entries.get(object)
    return entry?.frame === this._frame ? entry.matrix : object.matrixWorld
  }

  /** To call when a frame is drawn: the matrices are then the ones that it has used. */
  public keep(scene: THREE.Object3D): void {
    this._frame++
    if (!this._isAsked)
      return
    this._isAsked = false
    scene.traverseVisible(this._keepOne)
  }

  private _keepOne = (object: THREE.Object3D): void => {
    // Only what is drawn.
    if (!('geometry' in object))
      return
    let entry = this._entries.get(object)
    if (!entry)
      this._entries.set(object, entry = { matrix: new THREE.Matrix4(), frame: 0 })
    entry.matrix.copy(object.matrixWorld)
    entry.frame = this._frame
  }
}
