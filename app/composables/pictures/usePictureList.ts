/**
 * Picture list composable — the group pool.
 *
 * `configs/picture-groups.json` is the single pool: each group lists
 * picture ids (resolved through the registry) and the pages that render
 * it (`pages`).  Group ids and picture ids therefore share one global
 * space, which is what lets the lightboxes be addressed from any page.
 *
 * The pool is a static import, so the carousel and gallery data exist during
 * SSR and in the prerendered HTML. The data is immutable config, so the
 * shared module-level ref is safe to read across requests.
 */
import { computed, ref, type Ref } from "vue";
import { useRoute } from "vue-router";
import pictureGroupsData from "../../../configs/picture-groups.json";
import registryData from "../../../configs/picture-registry.json";
import { findPictureEntry } from "../../core/picture-registry";
import type {
  DisplayPictureGroupData,
  RegistryPictureEntry,
} from "../../types/app";

// =========================================================================
// Pool loading (module-level singleton)
// =========================================================================

/** The registry array, used to validate the pool's picture ids. */
const registry = registryData as RegistryPictureEntry[];

/** The group pool. */
const groups = ref<DisplayPictureGroupData[] | null>(
  pictureGroupsData as unknown as DisplayPictureGroupData[],
);

/**
 * Dev-only: report pool entries that reference an unknown picture id.
 *
 * @param pool - The loaded pool.
 */
function warnAboutUnknownPictures(pool: DisplayPictureGroupData[]): void {
  for (const group of pool) {
    for (const id of group.contents ?? []) {
      if (!findPictureEntry(registry, id)) {
        console.warn(
          `[picture-groups] group "${group.id}" references an unknown picture id: "${id}"`,
        );
      }
    }
  }
}

if (import.meta.env.DEV) {
  warnAboutUnknownPictures(
    pictureGroupsData as unknown as DisplayPictureGroupData[],
  );
}

// =========================================================================
// Composable
// =========================================================================

/**
 * Access the group pool.
 *
 * @returns `groups` (the whole pool), `pagePath` (the current route, for
 *   anchor / copy links), `findGroup(id)` and `groupsForPage(pageName)` (the
 *   `pages` filter shared with the build).
 */
export function usePictureList(): {
  groups: Ref<DisplayPictureGroupData[] | null>;
  pagePath: Ref<string>;
  findGroup: (groupId: string) => DisplayPictureGroupData | null;
  groupsForPage: (pageName: string) => DisplayPictureGroupData[];
} {
  const route = useRoute();

  /** Current page path for anchor/copy-link URLs (index page = "/"). */
  const pagePath = computed(() => {
    const path = route.path;
    return path === "/index.html" || path === "/" ? "/" : path;
  });

  function findGroup(groupId: string): DisplayPictureGroupData | null {
    return groups.value?.find((group) => group.id === groupId) ?? null;
  }

  function groupsForPage(pageName: string): DisplayPictureGroupData[] {
    return (groups.value ?? []).filter((group) =>
      (group.pages ?? []).includes(pageName),
    );
  }

  return { groups, pagePath, findGroup, groupsForPage };
}
