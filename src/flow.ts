import { effect, effectScope } from 'alien-signals';
import { normalize, onRender } from './jsx';
import reconcileArrays from './reconcile';

/**
 * This is the master reconciliation logic for keyed lists.
 * It's what gets registered by the <For> component.
 */
function keyedReconcile<T>(
  parent: Node,
  startMarker: Node,
  endMarker: Node | null,
  list: () => T[],
  render: (item: T) => any,
) {
  let itemMap = new Map<T, { nodes: Node[], disposer: () => void }>();

  effect(() => {
    const newItems = list();
    const newNodes: Node[] = [];
    const newMap = new Map<T, { nodes: Node[], disposer: () => void }>();

    // Build the new list of nodes
    for (const item of newItems) {
      let memo = itemMap.get(item);
      if (!memo) {
        // Item is new, create its nodes and scope
        const scope = effectScope(() => {
          const element = render(item);
          const nodes = normalize(element);
          memo = { nodes: nodes.length > 0 ? nodes : [document.createComment('placeholder')], disposer: scope.stop };
        });
      }
      newNodes.push(...memo!.nodes);
      newMap.set(item, memo!);
    }

    // Dispose of scopes for items that are no longer in the list
    for (const [item, memo] of itemMap.entries()) {
      if (!newMap.has(item)) {
        memo.disposer();
      }
    }

    // Get the current nodes from the DOM for diffing
    const currentNodes: Node[] = [];
    let currentNode = startMarker.nextSibling;
    while(currentNode && currentNode !== endMarker) {
        currentNodes.push(currentNode);
        currentNode = currentNode.nextSibling;
    }

    // Patch the DOM
    reconcileArrays(parent, currentNodes, newNodes, endMarker);

    itemMap = newMap;
  });
}

/**
 * The <For> component. It uses the `onRender` hook to register its custom,
 * high-performance reconciliation logic and then returns null.
 */
export function For<T>(props: { each: () => T[], children: (item: T) => any }) {
  const { each, children } = props;
  const renderFn = Array.isArray(children) ? children[0] : children;

  onRender((parent, startNode, endNode) => {
    keyedReconcile(parent, startNode, endNode, each, renderFn);
  });

  return null;
}
