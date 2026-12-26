/**
 * Toast composable — inject the app's toast API.
 *
 * app/layouts/default.vue provides `TOAST_KEY`, delegating to the mounted
 * ToastStack, so any descendant of the default layout can show or dismiss a
 * toast without importing the stack.
 */
import { inject, type InjectionKey } from "vue";
import type { ToastType } from "../../types/app";

/** The injected toast API — show one and keep its id, or dismiss it early. */
export interface ToastApi {
  /** Show a toast, returning its id (`-1` before the stack mounts). */
  showToast: (
    type: ToastType,
    message: string,
    durationMs?: number,
    noCloseButton?: boolean,
  ) => number;
  /** Dismiss one toast by id before it expires. */
  dismissToast: (id: number) => void;
}

/**
 * Injection key for the toast API (provided by app/layouts/default.vue).
 */
export const TOAST_KEY: InjectionKey<ToastApi> = Symbol("toast");

/**
 * Inject the toast API.
 * @returns The app's `showToast` / `dismissToast` pair.
 * @throws When called outside a component tree that provides `TOAST_KEY`.
 */
export function useToast(): ToastApi {
  const api = inject(TOAST_KEY);
  if (!api) {
    throw new Error(
      "useToast() must be called within a component tree that provides TOAST_KEY",
    );
  }
  return api;
}
