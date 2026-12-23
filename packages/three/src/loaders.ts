import type { AssetLoader } from '@ineka/engine'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

/**
 * Loads images as textures, for `@ineka/assets`.
 *
 * They are read as colors. For a texture that holds something else, such as a normal map, set its
 * `colorSpace` to `THREE.NoColorSpace` before it is drawn.
 *
 * @example
 * ```ts
 * engine.use(assetsPlugin({ loaders: [textureLoader, gltfLoader] }))
 * ```
 */
export const textureLoader: AssetLoader<THREE.Texture> = {
  extensions: ['png', 'jpg', 'jpeg', 'webp', 'avif', 'svg'],
  load: async (url) => {
    const texture = await new THREE.TextureLoader().loadAsync(url)
    texture.colorSpace = THREE.SRGBColorSpace
    return texture
  },
  unload: texture => texture.dispose(),
}

/**
 * Makes a loader of glTF models from a `GLTFLoader` of your own, for the files that need more than
 * what it reads alone: Draco, Meshopt or KTX2.
 *
 * @example
 * ```ts
 * const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
 * engine.use(assetsPlugin({ loaders: [createGltfLoader(loader)] }))
 * ```
 */
export function createGltfLoader(loader: GLTFLoader): AssetLoader<GLTF> {
  return {
    extensions: ['glb', 'gltf'],
    load: url => loader.loadAsync(url),
    unload: freeGltf,
  }
}

/**
 * Loads glTF models, for `@ineka/assets`. Each one is loaded once: give a clone of it to each node.
 *
 * A glTF model looks towards +z, and a node towards +x: turn it in a group.
 *
 * @example
 * ```ts
 * await loadAssets(engine, { mech: 'mech.glb' })
 * const model = getAsset<GLTF>(engine, 'mech').scene.clone()
 * model.rotation.y = Math.PI / 2
 * createNode(engine, [Model({ object: new THREE.Group().add(model) })])
 * ```
 */
export const gltfLoader: AssetLoader<GLTF> = {
  extensions: ['glb', 'gltf'],
  load: url => new GLTFLoader().loadAsync(url),
  unload: freeGltf,
}

/** Frees all that came with a model. Its clones use the same geometries, materials and textures. */
function freeGltf({ scenes }: GLTF): void {
  for (const scene of scenes) {
    scene.traverse((object) => {
      const { geometry, material, skeleton } = object as Partial<THREE.SkinnedMesh>
      geometry?.dispose()
      skeleton?.dispose()
      for (const each of material ? [material].flat() : []) {
        for (const value of Object.values(each)) {
          if (value instanceof THREE.Texture)
            value.dispose()
        }
        each.dispose()
      }
    })
  }
}
