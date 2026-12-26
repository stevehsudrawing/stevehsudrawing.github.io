/**
 * Link cards composable — resolves the link-card JSON config for a page.
 *
 * Configs are static imports, so the real cards exist during SSR and in the
 * prerendered HTML.
 */
import { computed, ref, type Ref } from "vue";
import aboutCards from "../../../configs/link-cards/about.json";
import artworksCards from "../../../configs/link-cards/artworks-and-videos.json";
import blogsCards from "../../../configs/link-cards/blogs-and-sponsor.json";
import chattingCards from "../../../configs/link-cards/chatting.json";
import softwaresCards from "../../../configs/link-cards/softwares.json";
import type { LinkCardGroupData } from "../../types/app";

// =========================================================================
// Constants
// =========================================================================

/** Map of page names to their link-card config data. */
const configData: Record<string, unknown> = {
  about: aboutCards,
  "artworks-and-videos": artworksCards,
  "blogs-and-sponsor": blogsCards,
  chatting: chattingCards,
  softwares: softwaresCards,
};

// =========================================================================
// Composable
// =========================================================================

/**
 * Resolve link-card data for a given page name.
 *
 * @param pageName - A ref to the page name without .html extension (e.g. "about").
 * @returns Reactive refs for groups and page path.
 */
export function useLinkCards(pageName: Ref<string>): {
  groups: Ref<LinkCardGroupData[] | null>;
  pagePath: Ref<string>;
} {
  const data = configData[pageName.value];
  // JSON imports widen string literal types (e.g. type: "picture" becomes
  // string) — cast to the strict runtime shape.
  const groups = ref<LinkCardGroupData[] | null>(
    (data as LinkCardGroupData[] | undefined) ?? null,
  );

  const pagePath = computed(() => {
    const name = pageName.value;
    return name === "index" ? "/" : `/${name}.html`;
  });

  return { groups, pagePath };
}
