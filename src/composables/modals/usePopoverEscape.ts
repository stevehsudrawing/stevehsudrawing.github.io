import { onBeforeUnmount, watch, type Ref } from "vue";

/**
 * Close an open popover on Escape without dismissing the modal beneath it.
 *
 * The popover content is teleported to <body>, outside <BModal>'s own key
 * handler, so the key must be stopped here before the modal sees it.  The
 * capture-phase listener exists only while the popover is open, so Escape
 * keeps closing the modal when nothing is open here.
 *
 * @param shown - Reactive open state of the popover.
 */
export function usePopoverEscape(shown: Ref<boolean>): void {
  /**
   * Close the popover and keep the key from reaching the modal.
   * @param event The window-level keydown event.
   */
  function onKeydown(event: KeyboardEvent): void {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    shown.value = false;
  }

  watch(shown, (open) => {
    if (open) window.addEventListener("keydown", onKeydown, true);
    else window.removeEventListener("keydown", onKeydown, true);
  });

  onBeforeUnmount(() => {
    window.removeEventListener("keydown", onKeydown, true);
  });
}
