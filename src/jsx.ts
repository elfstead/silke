import { effect, effectScope, startBatch, endBatch } from 'alien-signals';

// Standardized JSX type information automatically used by TypeScript for JSX typechecking
export declare namespace JSX {
  // A Node, a primitive type, a list, or a function returning one of those
  type Element = Node | string | number | boolean | null | undefined | Element[] | ((...args: any[]) => Element);

  interface IntrinsicElements {
    [elemName: string]: { [key: string]: any };
  }
}

// JSX Elements receive both attrs and children from JSX parser
export type PropsType = {
  children?: JSX.Element;
  [key: string]: any;
};

// Components are just functions
export type Component = (props: PropsType) => JSX.Element;

export function normalize(el: JSX.Element): Node[] {
  if (el == null || typeof el === 'boolean') return [];
  if (Array.isArray(el)) return el.flatMap(normalize);
  if (typeof el === 'function') return normalize(el());
  if (el instanceof Node) return [el];
  return [document.createTextNode(String(el))];
}

// The main function for what it's all about
// We currently have only three special "directives"
// "on...=" is for setting an event handler function
// "$...=" is for setting the value of a property
// "ref=" is for calling a function on the newly created element
// Signals will cause attributes to be updated automatically
// We can add more directives, or let users add custom ones, in a future version
export function jsx(
  type: keyof HTMLElementTagNameMap | Component,
  props: PropsType | null,
): JSX.Element {
  // Components must defer invocation until they are to be inserted
  // This is so effect scopes can be cleaned up if the component is removed
  if (typeof type === 'function') {
    return () => type(props || {});
  }

  const { children, ...attrs } = (props || {});
  const el = document.createElement(type);

  for (const [key, value] of Object.entries(attrs)) {
    // 1. Batched event handler directive
    if (key.startsWith('on') && typeof value === 'function') {
      const eventName = key.slice(2).toLowerCase();
      const batchedHandler = (event: Event) => {
        startBatch();
        try {
          value(event);
        } finally {
          endBatch();
        }
      };
      el.addEventListener(eventName, batchedHandler);
      // 2. Prop binding directive (one way)
    } else if (key.startsWith('$')) {
      const propName = key.slice(1);
      if (typeof value === 'function') {
        effect(() => ((el as any)[propName] = value()));
      } else {
        (el as any)[propName] = value;
      }
      // 3. ref directive
    } else if (key === 'ref') {
      if (typeof value === 'function') value(el);
      // (4a) Reactive attributes
    } else if (typeof value === 'function') {
      effect(() => el.setAttribute(key, value()));
      // (4b) static attributes
    } else {
      el.setAttribute(key, value);
    }
  }

  let stopScope: (() => void) | undefined;
  effect(() => {
    stopScope?.();
    stopScope = effectScope(() => {
      const nodes = normalize(children);
      el.replaceChildren(...nodes);
    });
  });

  return el;
}

// jsxs is used when children are comptime known
export const jsxs = jsx;
// Can add special devtime ergonomics to this function
export const jsxDEV = jsx;

// Obligatory first party 'Fragment' component
export function Fragment(props: { children?: JSX.Element }): DocumentFragment {
  const fragment = document.createDocumentFragment();
  const nodes = normalize(props.children);
  fragment.append(...nodes);
  return fragment;
}
