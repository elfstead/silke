import { effect, effectScope } from 'alien-signals';
import { normalize, type JSX } from './jsx';

type ForProps<T> = {
  each: () => T[];
  children: (item: T, index: number) => JSX.Element;
};

export function For<T>(props: ForProps<T>): DocumentFragment {
  const fragment = document.createDocumentFragment();
  const marker = document.createTextNode('');
  fragment.appendChild(marker);

  type RenderedBlock = {
    scope: () => void;
    nodes: Node[];
    item: T;
  };

  let renderedBlocks: RenderedBlock[] = [];

  effect(() => {
    const parent = marker.parentNode || fragment;
    const newItems = props.each();
    const renderFn = props.children;

    // Unkeyed Reconciliation Logic
    for (let i = 0; i < newItems.length; i++) {
      const newItem = newItems[i]!;
      if (i < renderedBlocks.length) {
        // UPDATE
        const block = renderedBlocks[i]!;
        if (block.item !== newItem) {
          block.scope();

          const newScope = effectScope(() => {
            const newNodes = normalize(renderFn(newItem, i));
            const anchor = (renderedBlocks[i + 1]?.nodes[0]) || marker;
            const parentNode = block.nodes[0]?.parentNode;

            if (parentNode) {
              block.nodes.forEach(node => parentNode.removeChild(node));
              for (const node of newNodes) {
                parentNode.insertBefore(node, anchor);
              }
            }
            block.nodes = newNodes;
          });

          block.scope = newScope;
          block.item = newItem;
        }
      } else {
        // ADD
        let nodes: Node[];
        const scope = effectScope(() => {
          nodes = normalize(renderFn(newItem, i));
        });
        const block: RenderedBlock = {
          nodes: nodes!,
          scope,
          item: newItem,
        };

        for (const node of block.nodes) {
          parent.insertBefore(node, marker);
        }
        renderedBlocks.push(block);
      }
    }

    // REMOVE
    if (newItems.length < renderedBlocks.length) {
      const realParent = marker.parentNode;
      if (realParent) {
        for (let i = newItems.length; i < renderedBlocks.length; i++) {
          const block = renderedBlocks[i]!;
          block.scope();
          block.nodes.forEach(node => realParent.removeChild(node));
        }
        renderedBlocks.length = newItems.length;
      }
    }
  });

  return fragment;
}

