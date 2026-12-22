/**
 * The index of a node in the graph and in every trait column (`transform.data.x[nodeId]`).
 *
 * IDs are recycled: once a node is destroyed, its ID can be given to a new node.
 * To remember a node across frames (a target, an owner), store a {@link NodeRef} instead.
 */
export type NodeId = number

/**
 * A safe, storable reference to a node: its ID combined with a generation.
 * It stops resolving when the node is destroyed, even if the ID is used again.
 *
 * Create one with `getNodeRef` and read it with `resolveNodeRef`.
 * It needs 53 bits, so store it in a `nodeRef()` trait field and not in a plain number field.
 */
export type NodeRef = number

/** The "no node" value, for both {@link NodeId} and {@link NodeRef}. */
export const NO_NODE = -1
