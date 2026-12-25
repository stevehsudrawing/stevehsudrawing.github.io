/**
 * Accessibility helpers.
 * Detects keyboard, pointer and touch input modality for focus styling.
 */

/**
 * Initialize input modality detection.
 * Toggles `.user-input-keyboard`, `.user-input-pointer`, and
 * `.user-input-touch` classes on `<html>` based on the user's
 * last input method.  These classes drive `:focus-visible` styling
 * via CSS selectors (e.g. `.user-input-keyboard :focus`).
 */
export function initInputModalityDetection(): void {
  const root = document.documentElement;

  function setKeyboardMode(): void {
    root.classList.add("user-input-keyboard");
    root.classList.remove("user-input-pointer", "user-input-touch");
  }

  function setPointerMode(): void {
    root.classList.add("user-input-pointer");
    root.classList.remove("user-input-keyboard", "user-input-touch");
  }

  function setTouchMode(): void {
    root.classList.add("user-input-touch");
    root.classList.remove("user-input-keyboard", "user-input-pointer");
  }

  // Keyboard navigation enables keyboard mode
  document.addEventListener(
    "keydown",
    function (e) {
      if (
        e.key === "Tab" ||
        e.key === "ArrowUp" ||
        e.key === "ArrowDown" ||
        e.key === "ArrowLeft" ||
        e.key === "ArrowRight"
      ) {
        setKeyboardMode();
      }
    },
    true,
  );

  // Pointer interaction enables pointer mode
  ["mousedown", "pointerdown"].forEach((evt) => {
    document.addEventListener(evt, setPointerMode, true);
  });

  // Touch interaction enables touch mode (separate from mouse pointer)
  document.addEventListener("touchstart", setTouchMode, true);
}
