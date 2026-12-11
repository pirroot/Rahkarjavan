"use client";

/**
 * GoogleTranslatePatch — a tiny client-only safety patch that wraps
 * `Node.prototype.removeChild` and `Node.prototype.insertBefore` so they
 * don't throw when Google Translate's `<font>` wrapper is removed by
 * React's reconciler.
 *
 * The problem: Google Translate wraps translated text nodes in `<font class="...">`
 * elements at runtime. When React later tries to remove or move a child it
 * originally created, the DOM child may now be wrapped by a `<font>` node, so
 * `parent.removeChild(child)` throws `NotFoundError: Failed to execute
 * 'removeChild' on 'Node'` and React renders an error boundary.
 *
 * The fix: wrap the native methods so that if a removal/insert fails because
 * the child isn't a direct child of the parent, we walk up to find the real
 * containing node and operate on that instead. This is a well-known
 * community workaround for Google Translate + React.
 *
 * This component renders nothing; it only installs the patch on mount.
 */

import { useEffect } from "react";

export function GoogleTranslatePatch() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    // Only install once, even in Strict Mode double-mount.
    if ((window as any).__rjGtPatchInstalled) return;
    (window as any).__rjGtPatchInstalled = true;

    const proto = Node.prototype;
    const origRemoveChild = proto.removeChild;
    const origInsertBefore = proto.insertBefore;

    // Wrap removeChild: if `parent.removeChild(child)` would throw, find the
    // actual parent of `child` and remove from there.
    proto.removeChild = function <T extends Node>(child: T): T {
      try {
        return origRemoveChild.call(this, child) as T;
      } catch {
        if (child && (child as any).parentNode) {
          return (child as any).parentNode.removeChild(child) as T;
        }
        // No parent — return the child so React keeps its bookkeeping sane.
        return child;
      }
    } as typeof proto.removeChild;

    // Wrap insertBefore: if `parent.insertBefore(new, ref)` fails because
    // `ref` isn't a child of `parent`, find the real parent of `ref` and
    // insert there.
    proto.insertBefore = function <T extends Node>(
      newChild: Node,
      refChild: Node | null,
    ): T {
      try {
        return origInsertBefore.call(this, newChild, refChild) as T;
      } catch {
        if (refChild && (refChild as any).parentNode) {
          return (refChild as any).parentNode.insertBefore(
            newChild,
            refChild,
          ) as T;
        }
        // No reference — fall back to appendChild on the original parent.
        return origInsertBefore.call(this, newChild, null) as T;
      }
    } as typeof proto.insertBefore;
  }, []);

  return null;
}
