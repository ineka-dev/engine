/**
 * A lightweight, strongly-typed Event Emitter.
 */
export class EventEmitter<Events extends Record<keyof Events, any>> {
  private _listeners: { [K in keyof Events]?: Array<(payload: Events[K]) => void> } = {}

  /**
   * Subscribes to an event. Returns a function that unsubscribes from it.
   *
   * @example
   * ```ts
   * engine.on('nodeCreated', (nodeId) => console.log('Spawned', nodeId))
   * ```
   */
  public on<K extends keyof Events>(event: K, listener: (payload: Events[K]) => void): () => void {
    // The array is copied on change, so that an emit in progress is not disturbed.
    this._listeners[event] = [...(this._listeners[event] ?? []), listener]
    return () => this.off(event, listener)
  }

  /**
   * Unsubscribes from an event.
   *
   * @example
   * ```ts
   * engine.off('nodeCreated', myListener)
   * ```
   */
  public off<K extends keyof Events>(event: K, listener: (payload: Events[K]) => void): void {
    const listeners = this._listeners[event]
    const index = listeners?.indexOf(listener) ?? -1
    if (index !== -1)
      this._listeners[event] = listeners!.toSpliced(index, 1)
  }

  /** Whether anything listens to an event. */
  public hasListeners(event: keyof Events): boolean {
    return (this._listeners[event]?.length ?? 0) > 0
  }

  /**
   * Emits an event, calling all registered listeners.
   */
  public emit<K extends keyof Events>(event: K, payload: Events[K]): void {
    const listeners = this._listeners[event]
    if (!listeners)
      return
    for (let i = 0; i < listeners.length; i++)
      listeners[i](payload)
  }

  /**
   * Clears all listeners.
   */
  public clear(): void {
    this._listeners = {}
  }
}
