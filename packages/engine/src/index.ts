/**
 *  ___  ________   _______   ___  __    ________
 * |\  \|\   ___  \|\  ___ \ |\  \|\  \ |\   __  \
 * \ \  \ \  \\ \  \ \   __/|\ \  \/  /|\ \  \|\  \
 *  \ \  \ \  \\ \  \ \  \_|/_\ \   ___  \ \   __  \
 *   \ \  \ \  \\ \  \ \  \_|\ \ \  \\ \  \ \  \ \  \
 *    \ \__\ \__\\ \__\ \_______\ \__\\ \__\ \__\ \__\
 *     \|__|\|__| \|__|\|_______|\|__| \|__|\|__|\|__|
 */

/*! Ineka | MIT License | github.com/ineka-dev/engine */

// API:
export * from './api/graph'
export * from './api/system'
export * from './api/trait'

// Core:
export { Engine } from './core/Engine'
export type { EngineContext, EngineEvents, Plugin } from './core/Engine'
export { EventEmitter } from './core/EventEmitter'
export { f64, i32, nodeRef } from './core/fields'
export type { Column, NumberField } from './core/fields'
export { Graph } from './core/Graph'
export { GraphicsTimer } from './core/GraphicsTimer'
export type { GraphicsProfiler, GraphicsProfilerOptions, GraphicsTiming } from './core/GraphicsTimer'
export { InputState } from './core/InputState'
export type { InputStateOptions } from './core/InputState'
export { findSimilarName } from './core/names'
export { Query } from './core/Query'
export type { TraitInstances } from './core/Query'
export type { System, SystemFunction, SystemOptions, SystemPhase, SystemProfiler } from './core/System'
export { Time } from './core/Time'
export { defineTrait, findTrait, TraitInstance } from './core/Trait'

export type {
  FieldEditorHint,
  FieldInterpolation,
  TraitArrays,
  TraitConfig,
  TraitDataSchema,
  TraitDefinition,
  TraitEditorHints,
  TraitInitializer,
  TraitValues,
} from './core/Trait'

// Errors:
export { EngineError } from './errors/EngineError'

// Built-in Traits:
export { Name } from './traits/Name'
export { getTransformParent, setWorldPosition, setWorldRotation, Transform, worldToLocal } from './traits/Transform'

// Types:
export type { AssetLoader, AssetSource } from './types/assets'
export type { Command } from './types/command'
export type { EngineErrorCode } from './types/errors'
export type { InputDevice } from './types/input'
export * from './types/node'
export type { EngineOptions } from './types/options'
export type { Bounds, CameraView, DebugDraw, DebugLayer, DrawTrace, EngineView, Point } from './types/view'
