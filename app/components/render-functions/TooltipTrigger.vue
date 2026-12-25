<!--
  TooltipTrigger.vue — Renderless wrapper for Bootstrap tooltip with delayed show.

  Encapsulates v-b-tooltip.top.manual with a built-in delayed-show timer.
  The tooltip directive, its event handlers and its click-to-dismiss are
  merged onto the first slot child via cloneVNode + withDirectives.  The
  directive's own host <span> is appended to <body> (its `.body`
  modifier) rather than beside the target, so no parent counts it as a
  flex or grid item.  Shows on hover AND keyboard focus (focusin /
  focusout), so tooltips stay reachable without a mouse.

  A blank title returns the slot child unchanged: no directive, no
  chained handlers, no host span and no empty bubble.  A caller with an
  optional title can therefore always wrap its child.

  The first slot child MUST be an ELEMENT (a plain element or a
  component with a single element root) — the directive binds to a DOM
  node, so a bare text child attaches nothing silently.

  Usage:
  ```vue
  <TooltipTrigger :title="$t('text-settings')">
    <button class="btn">⚙</button>
  </TooltipTrigger>
  ```
-->
<script lang="ts">
import { vBTooltip } from "bootstrap-vue-next";
import {
  cloneVNode,
  defineComponent,
  onUnmounted,
  reactive,
  ref,
  withDirectives,
  type VNode,
} from "vue";

export default defineComponent({
  props: {
    /**
     * Tooltip text to display; an empty or blank value renders the slot
     * without a tooltip (no directive and no host span).
     */
    title: { type: String, default: "" },
    /** Bootstrap tooltip placement (top / bottom / left / right). */
    placement: { type: String, default: "top" },
    /** Hover delay before the tooltip appears, in milliseconds. */
    delay: { type: Number, default: 500 },
  },
  setup(props, { slots }) {
    // ---- Delayed tooltip state (inlined from useDelayedTooltip) ----

    const visible = ref(false);
    let timer: ReturnType<typeof setTimeout> | null = null;

    function scheduleShow(): void {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        visible.value = true;
      }, props.delay);
    }

    function cancelAndHide(): void {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      visible.value = false;
    }

    onUnmounted(() => {
      if (timer) clearTimeout(timer);
    });

    // Wrapping with reactive() ensures that `tip.visible` in the
    // directive value is auto-unwrapped to a boolean, matching what
    // BPopover/BTooltip's `modelValue` prop expects.
    const tip = reactive({ visible, scheduleShow, cancelAndHide });

    return () => {
      const children = slots.default?.();
      if (!children || children.length === 0) return null;

      const vnode = children[0] as VNode;
      if (!vnode) return null;

      // Blank title: render the child unchanged.  Binding the directive
      // would still create the host span under <body> and an empty bubble.
      // The guard must run before the handler block below, which strips
      // the child's own handlers so the chained versions cannot double
      // fire — a child returned after that would never get them back.
      if (!props.title.trim()) return vnode;

      // ---- Build tooltip directive value ----
      const tooltipValue: Record<string, unknown> = {
        modelValue: tip.visible,
        title: props.title,
      };

      // ---- Chain event handlers (tooltip action runs first) ----
      //
      // cloneVNode merges same-name event handlers into an array,
      // which would cause the original handler to fire twice
      // (once via the vnode's own props, once via the chained
      // wrapper).  Strip the originals first so only the chained
      // version remains.
      const origProps = (vnode.props ?? {}) as Record<string, unknown>;

      const origOnClick = origProps.onClick;
      const origOnMouseenter = origProps.onMouseenter;
      const origOnMouseleave = origProps.onMouseleave;
      const origOnFocusin = origProps.onFocusin;
      const origOnFocusout = origProps.onFocusout;

      if (vnode.props) {
        delete vnode.props.onClick;
        delete vnode.props.onMouseenter;
        delete vnode.props.onMouseleave;
        delete vnode.props.onFocusin;
        delete vnode.props.onFocusout;
      }

      const onMouseenter = chainHandler(origOnMouseenter, tip.scheduleShow);
      const onMouseleave = chainHandler(origOnMouseleave, tip.cancelAndHide);
      const onFocusin = chainHandler(origOnFocusin, tip.scheduleShow);
      const onFocusout = chainHandler(origOnFocusout, tip.cancelAndHide);
      const onClick = chainHandler(origOnClick, tip.cancelAndHide);

      const cloned = cloneVNode(vnode, {
        onMouseenter,
        onMouseleave,
        onFocusin,
        onFocusout,
        onClick,
      });

      // Apply v-b-tooltip.<placement>.manual directive
      return withDirectives(cloned, [
        [
          vBTooltip,
          tooltipValue,
          undefined,
          { [props.placement]: true, manual: true, body: true },
        ],
      ]);
    };
  },
});

// =========================================================================
// Helpers
// =========================================================================

/**
 * Chain a new event handler before an existing one.
 * The extra handler runs first, then the original.
 */
function chainHandler(
  existing: unknown,
  extra: (...args: unknown[]) => void,
): ((...args: unknown[]) => void) | undefined {
  if (typeof existing !== "function") return extra;
  const existingFn = existing as (...args: unknown[]) => void;
  return (...args: unknown[]) => {
    extra(...args);
    existingFn(...args);
  };
}
</script>
