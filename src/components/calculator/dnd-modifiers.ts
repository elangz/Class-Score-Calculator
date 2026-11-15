import type { Modifier } from "@dnd-kit/core";

/**
 * Lock a dragged item to the vertical axis by zeroing horizontal movement.
 * Same behaviour as `restrictToVerticalAxis` from `@dnd-kit/modifiers`,
 * without adding that package.
 */
export const restrictToVerticalAxis: Modifier = ({ transform }) => ({
  ...transform,
  x: 0,
});

/**
 * Keep a dragged item vertically inside its parent element, so it can go no
 * higher than the top of the list and no lower than the bottom.
 *
 * dnd-kit measures both rects when the drag starts: `draggingNodeRect` is the
 * item at its starting position and `containerNodeRect` is its parent element.
 * `transform.y` is the offset from that starting position, so the allowed
 * range is the gap between the item's edges and the container's edges.
 */
export const restrictToParentVertically: Modifier = ({
  transform,
  draggingNodeRect,
  containerNodeRect,
}) => {
  if (!draggingNodeRect || !containerNodeRect) {
    return transform;
  }

  const minY = containerNodeRect.top - draggingNodeRect.top;
  const maxY = containerNodeRect.bottom - draggingNodeRect.bottom;

  // A card taller than its list (shouldn't happen) would make minY > maxY.
  // Hold it in place rather than letting it jump.
  if (minY > maxY) {
    return { ...transform, y: 0 };
  }

  return { ...transform, y: Math.min(maxY, Math.max(minY, transform.y)) };
};
