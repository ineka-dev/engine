import type { NodeId } from '@ineka/engine'
import * as THREE from 'three'

const CACHE_SIZE = 1024
const cache = new Map<string, THREE.Color>()

function parse(text: string): THREE.Color {
  let color = cache.get(text)
  if (!color) {
    // A game that makes new colors all the time must not fill the memory.
    if (cache.size >= CACHE_SIZE)
      cache.clear()
    cache.set(text, color = new THREE.Color(text))
  }
  return color
}

/** The color of each node as three numbers. A text is only read again when it is another one. */
export class NodeColors {
  public values = new Float32Array(0)
  private _texts: (string | undefined)[] = []

  public begin(maxNodes: number): void {
    if (this.values.length >= maxNodes * 3)
      return
    this.values = new Float32Array(maxNodes * 3)
    this._texts = Array.from({ length: maxNodes })
  }

  public update(nodeId: NodeId, text: string): void {
    if (this._texts[nodeId] === text)
      return
    this._texts[nodeId] = text
    parse(text).toArray(this.values, nodeId * 3)
  }
}
