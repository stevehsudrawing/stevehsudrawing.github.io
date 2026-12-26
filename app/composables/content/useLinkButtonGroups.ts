/**
 * Link button groups composable — resolves the link-button-group JSON config
 * for a given page.
 *
 * The config is a static import, so the real buttons exist during SSR and in
 * the prerendered HTML.
 */
import { ref, type Ref } from "vue";
import indexButtons from "../../../configs/link-button-groups/index.json";
import type { LinkButtonGroupData } from "../../types/app";

// =========================================================================
// Constants
// =========================================================================

/** Map of page names to their link-button-group config data. */
const configData: Record<string, unknown> = {
  index: indexButtons,
};

// =========================================================================
// Composable
// =========================================================================

/**
 * Resolve link-button-group data for a given page name.
 *
 * @param pageName - A ref to the page name (e.g. "index").
 * @returns Reactive ref of all button groups for this page, or null if none.
 */
export function useLinkButtonGroups(pageName: Ref<string>): {
  groups: Ref<LinkButtonGroupData[] | null>;
} {
  const data = configData[pageName.value];
  // JSON imports widen string literal types (e.g. type: "picture" becomes
  // string) — cast to the strict runtime shape.
  const groups = ref<LinkButtonGroupData[] | null>(
    (data as LinkButtonGroupData[] | undefined) ?? null,
  );

  return { groups };
}
