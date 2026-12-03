<!--
  GithubUserCard.vue — Displays the site owner's GitHub profile info.
  Fetches data via useGithubProfile() with stale-while-revalidate caching.

  Variants:
  - "full"  : portrait card with avatar, bio, stats, and link (for About / Index hero).
  - "compact": two-line bar with the avatar, the name and handle, one
    statistics line, and a link to the full card (for Softwares section).
-->
<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "../../composables/core/useI18n";
import { useGithubProfile } from "../../composables/github/useGithubProfile";
import { useRefreshWarningModal } from "../../composables/modals/useRefreshWarningModal";
import { TypeAwareImageProps } from "../../types/app.ts";
import MaterialSymbol from "../icons/MaterialSymbol.vue";
import FeatureAwarePicture from "../images/FeatureAwarePicture.vue";
import TypeAwareLink from "../links/TypeAwareLink.vue";
import TooltipTrigger from "../render-functions/TooltipTrigger.vue";
import LoadingPlaceholder from "../ui/LoadingPlaceholder.vue";

// =========================================================================
// Props
// =========================================================================

const props = withDefaults(
  defineProps<{
    /**
     * Display variant:
     * - "full"    — portrait card with avatar, bio, stats, and link.
     * - "compact" — inline bar with avatar, stats, and link.
     */
    variant?: "full" | "compact";
  }>(),
  { variant: "full" },
);

// =========================================================================
// State
// =========================================================================

const { t } = useI18n();
const {
  data: profile,
  isLoading,
  error,
  refresh,
  url,
  fetchedAt,
  api,
} = useGithubProfile();
const { openRefreshWarningModal } = useRefreshWarningModal();

const githubIcon = computed(
  () =>
    ({
      type: "colored-img",
      imgProps: {
        src: "/images/webp/icons/github.webp",
        colorVar: "bs-body-color",
        alt: t("text-github"),
      },
    }) satisfies TypeAwareImageProps,
);

// ---- Derived ----

/** Whether profile data is available (from cache or fresh fetch). */
const hasData = computed(() => profile.value !== null);

/** Whether to show a loading placeholder (loading with no cached data). */
const showLoading = computed(
  () => isLoading.value && profile.value === null && error.value === null,
);

/** Whether to show an error placeholder (fetch failed, no cached data). */
const showError = computed(
  () => error.value !== null && profile.value === null,
);

/** Label shown below the loading spinner / error icon. */
const placeholderLabel = computed(() => t("text-my-github-profile"));

/** GitHub @handle string. */
const handle = computed(() => (profile.value ? `@${profile.value.login}` : ""));

/** Stats string (e.g. "x repos · x followers · x following"). */
const statsText = computed(() => {
  if (!profile.value) return "";
  const p = profile.value;
  const reposText = t("text-repos");
  const followersText = t("text-followers");
  const followingText = t("text-following");
  return `${p.public_repos} ${reposText} · ${p.followers} ${followersText} · ${p.following} ${followingText}`;
});

// =========================================================================
// Actions
// =========================================================================

/** Open the refresh confirmation with this endpoint's cache state. */
function openRefresh(): void {
  openRefreshWarningModal({ api, url, fetchedAt, refresh, error });
}
</script>

<template>
  <!-- ==== Full variant: always render card shell for layout stability ==== -->
  <div v-if="variant === 'full'" class="card github-user-card h-100">
    <div class="card-body d-flex flex-column">
      <!-- Data loaded -->
      <template v-if="hasData">
        <!-- Avatar row, then bio and stats -->
        <div class="d-flex flex-column gap-2">
          <!-- Avatar + (Name + Handle) + Refresh button -->
          <div class="d-flex flex-grow-1 flex-row gap-3 mb-1">
            <!-- Avatar -->
            <FeatureAwarePicture
              class="github-avatar no-copy"
              :src="profile!.avatar_url"
              :alt="profile!.name ?? profile!.login"
              :width="48"
              :height="48"
              loading="lazy"
            />

            <!-- Name + Handle -->
            <div class="flex-grow-1">
              <h3 v-if="profile!.name" class="h5 mb-0">
                {{ profile!.name }}
              </h3>
              <TypeAwareLink
                class="link link-secondary small"
                no-underline
                type="external"
                :href="profile!.html_url"
                :icon="githubIcon"
              >
                {{ handle }}
              </TypeAwareLink>
            </div>

            <!-- Refresh button -->
            <div>
              <TooltipTrigger :title="$t('text-refresh')" teleport>
                <button
                  type="button"
                  class="btn btn-same-padding btn-outline-secondary btn-sm"
                  :aria-label="$t('text-refresh')"
                  :disabled="isLoading"
                  @click="openRefresh"
                >
                  <MaterialSymbol name="refresh" />
                </button>
              </TooltipTrigger>
            </div>
          </div>

          <!-- Bio -->
          <div v-if="profile!.bio" class="card-text">{{ profile!.bio }}</div>

          <!-- Stats -->
          <div class="flex-grow-1 card-text text-body-secondary small">
            {{ statsText }}
          </div>
        </div>
      </template>

      <!-- Loading / Error / Empty placeholders at card-body level -->
      <LoadingPlaceholder
        v-else-if="showLoading"
        :label="placeholderLabel"
        state="loading"
      />
      <LoadingPlaceholder
        v-else-if="showError"
        :label="placeholderLabel"
        state="error"
        :error-message="error ?? undefined"
      />
      <LoadingPlaceholder
        v-else
        :label="placeholderLabel"
        state="empty"
        :empty-message="$t('text-no-data-available')"
      />
    </div>
  </div>

  <!-- ==== Compact variant ==== -->
  <template v-else>
    <template v-if="hasData">
      <div class="github-user-bar d-flex align-items-center gap-3 py-3">
        <FeatureAwarePicture
          class="github-avatar no-copy"
          :src="profile!.avatar_url"
          :alt="profile!.name ?? profile!.login"
          :width="45"
          :height="45"
          loading="lazy"
        />
        <div class="flex-grow-1 d-flex flex-wrap gap-2">
          <div class="flex-grow-1">
            <div>
              <strong v-if="profile!.name">{{ profile!.name }}</strong>
              <TypeAwareLink
                class="link link-secondary ms-1 small"
                no-underline
                type="external"
                :href="profile!.html_url"
                :icon="githubIcon"
                >{{ handle }}
              </TypeAwareLink>
            </div>
            <div class="small">
              <span class="text-body-secondary">{{ statsText }}</span>
            </div>
          </div>
          <div class="my-auto">
            <!-- The only action here: go to the full card on the Softwares page. -->
            <div class="btn-group">
              <TooltipTrigger :title="$t('text-more-information')" teleport>
                <TypeAwareLink
                  class="btn btn-same-padding btn-outline-secondary btn-sm"
                  no-underline
                  type="internal"
                  href="/softwares.html#my-github-profile"
                >
                  <MaterialSymbol name="more_horiz" />
                </TypeAwareLink>
              </TooltipTrigger>
            </div>
          </div>
        </div>
      </div>
    </template>

    <!-- Loading / Error / Empty placeholder for compact variant -->
    <LoadingPlaceholder
      v-else-if="showLoading"
      :label="placeholderLabel"
      state="loading"
    />
    <LoadingPlaceholder
      v-else-if="showError"
      :label="placeholderLabel"
      state="error"
      :error-message="error ?? undefined"
    />
    <LoadingPlaceholder
      v-else
      :label="placeholderLabel"
      state="empty"
      :empty-message="$t('text-no-data-available')"
    />
  </template>
</template>

<style scoped>
/* ---- Avatar ---- */

.github-avatar {
  object-fit: cover;
  flex-shrink: 0;
}

/* ---- Bar (compact variant) ---- */

.github-user-bar {
  border-top: 1px solid var(--bs-border-color);
  border-bottom: 1px solid var(--bs-border-color);
}
</style>
