import type { NodeId, TraitArrays, TraitDataSchema, TraitDefinition } from '@ineka/engine'
import * as PIXI from 'pixi.js'

/** How the data of a trait becomes a PixiJS object. */
export interface Drawing<S extends TraitDataSchema = any, T extends PIXI.Container = any> {
  readonly trait: TraitDefinition<S>
  create: () => T
  /** Called when a field has changed. */
  update: (object: T, data: TraitArrays<S>, nodeId: NodeId) => void
  /** Called for each frame, for what does not only depend on the fields. */
  refresh?: (object: T, data: TraitArrays<S>, nodeId: NodeId, hasChanged: boolean) => void
}

/** The settings of the anchor fields in the editor. */
export const ANCHOR_HINT = { min: 0, max: 1, step: 0.05 }

const invalidColors = new Set<string>()

/** A color PixiJS can read. An invalid one, such as a color being typed in the editor, is white. */
export function toColor(color: string): string {
  try {
    PIXI.Color.shared.setValue(color)
    return color
  }
  catch {
    if (!invalidColors.has(color)) {
      invalidColors.add(color)
      console.warn(`"${color}" is not a color: write it as in CSS, for example "#ff8800" or "orange"`)
    }
    return '#ffffff'
  }
}
