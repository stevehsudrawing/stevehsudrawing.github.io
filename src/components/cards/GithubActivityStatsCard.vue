<!--
  GithubActivityStatsCard.vue — Chart.js bar / line chart of recent
  GitHub event types.  Fetches events via useGithubActivity() with
  stale-while-revalidate caching.

  Toggle buttons switch between:
  - "bar"  — horizontal bar chart (event type distribution) with
             external HTML icon+label column (plan C).
  - "line" — time-series line chart (daily event frequency).

  Chart.js lifecycle: destroy → recreate on mode / data / theme change.
-->
<script setup lang="ts">
import {
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  Filler,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  TimeScale,
  Tooltip,
} from "chart.js";
import "chartjs-adapter-date-fns";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useI18n } from "../../composables/core/useI18n";
import { useTheme } from "../../composables/core/useTheme";
import {
  eventTypeI18nKey,
  eventTypeIcon,
  filterEventsByDay,
  filterEventsByOther,
  filterEventsByType,
  OTHER_EVENT_TYPE,
  useGithubActivity,
} from "../../composables/github/useGithubActivity";
import { useGithubEventsModal } from "../../composables/modals/useGithubEventsModal";
import { useRefreshWarningModal } from "../../composables/modals/useRefreshWarningModal";
import {
  DATE_LOCALES,
  LONG_DATE_FORMATS,
  SHORT_DATE_FORMATS,
} from "../../configs/language-list";
import { cssVar } from "../../platform/css-var";
import type { ActivityStat, DailyStat } from "../../types/app";
import MaterialSymbol from "../icons/MaterialSymbol.vue";
import TooltipTrigger from "../render-functions/TooltipTrigger.vue";
import LoadingPlaceholder from "../ui/LoadingPlaceholder.vue";

// =========================================================================
// Chart.js — tree-shaken registration (module-level guard)
// =========================================================================

let chartJsRegistered = false;

function ensureChartJs(): void {
  if (chartJsRegistered) return;
  Chart.register(
    BarController,
    BarElement,
    LineController,
    LineElement,
    PointElement,
    CategoryScale,
    LinearScale,
    TimeScale,
    Tooltip,
    Legend,
    Filler,
  );
  chartJsRegistered = true;
}

// =========================================================================
// State
// =========================================================================

const { t, locale } = useI18n();
const { appliedTheme } = useTheme();
const {
  events,
  stats,
  dailyStats,
  isLoading,
  error,
  refresh,
  url,
  fetchedAt,
  api,
} = useGithubActivity();
const { openGithubEventsModal } = useGithubEventsModal();
const { openRefreshWarningModal } = useRefreshWarningModal();

// ---- Chart mode ----

type ChartMode = "bar" | "line";

const chartMode = ref<ChartMode>("bar");

// ---- Canvas ref ----

const canvasRef = ref<HTMLCanvasElement | null>(null);
let chartInstance: Chart | null = null;

// ---- Derived ----

const totalCount = computed(() =>
  stats.value.reduce((sum, s) => sum + s.count, 0),
);

const headingText = computed(() =>
  chartMode.value === "bar"
    ? t("text-x-activities-recently", [String(totalCount.value)])
    : t("text-x-activities-recently", [
        String(dailyStats.value.reduce((s, d) => s + d.y, 0)),
      ]),
);

const placeholderLabel = computed(() => t("text-github-activity-stats"));

/** Whether any chart data is present for the current mode. */
const hasData = computed(() =>
  chartMode.value === "bar"
    ? stats.value.length > 0
    : dailyStats.value.length > 0,
);

// =========================================================================
// Chart creation
// =========================================================================

/** Bar-mode click: open the events modal for the clicked bar. */
function openEventsForBar(index: number): void {
  const eventType = stats.value[index]?.eventType;
  if (!eventType) return;

  // Aggregate "Other" bucket → the unmapped-types filter
  if (eventType === OTHER_EVENT_TYPE) {
    if (filterEventsByOther(events.value ?? []).length === 0) return;
    openGithubEventsModal({
      title: labelFor(eventType),
      filter: { kind: "other" },
    });
    return;
  }

  if (filterEventsByType(events.value ?? [], eventType).length === 0) return;
  openGithubEventsModal({
    title: labelFor(eventType),
    filter: { kind: "type", eventType },
  });
}

/** Line-mode click: open the events modal for the clicked UTC day. */
function openEventsForLine(index: number): void {
  const ts = dailyStats.value[index]?.x;
  if (ts === undefined) return;
  const day = new Date(ts).toISOString().slice(0, 10);
  if (filterEventsByDay(events.value ?? [], day).length === 0) return;
  openGithubEventsModal({ title: day, filter: { kind: "day", day } });
}

/** Open the refresh confirmation with this endpoint's cache state. */
function openRefresh(): void {
  openRefreshWarningModal({ api, url, fetchedAt, refresh, error });
}

/** Shared Chart.js options.onClick handler (pointer cursor + open modal). */
function chartOnClick(elements: { index: number }[]): void {
  if (elements.length === 0) return;
  const index = elements[0].index;
  if (chartMode.value === "bar") {
    openEventsForBar(index);
  } else {
    openEventsForLine(index);
  }
}

/** Shared Chart.js options.onHover handler (pointer cursor feedback). */
function chartOnHover(
  event: { native?: Event | null },
  elements: unknown[],
): void {
  const target = event.native?.target as HTMLCanvasElement | null;
  if (target) {
    target.style.cursor = elements.length > 0 ? "pointer" : "default";
  }
}

/**
 * The site's resolved font stack for canvas text (the `body` computed
 * font-family — follows the language-specific stacks).
 * @returns The CSS font-family list.
 */
function readFontFamily(): string {
  return (
    getComputedStyle(document.body).fontFamily ||
    "'Inter Variable', 'Helvetica Neue', Helvetica, Arial, sans-serif"
  );
}

/** Build a Chart.js bar chart (horizontal, event-type distribution). */
function createBarChart(
  canvas: HTMLCanvasElement,
  data: ActivityStat[],
): Chart {
  const primary = cssVar("bs-primary", "#1780a0");
  const hoverColor = cssVar("bs-link-hover-color", "#1780a0");
  const textColor = cssVar("bs-body-color", "#222");
  const gridColor = cssVar("bs-border-color", "#e2e2e2");

  return new Chart(canvas, {
    type: "bar",
    data: {
      labels: data.map((s) => s.eventType),
      datasets: [
        {
          data: data.map((s) => s.count),
          backgroundColor: primary,
          hoverBackgroundColor: hoverColor,
          borderRadius: 0,
          borderWidth: 0,
        },
      ],
    },
    options: {
      indexAxis: "y",
      responsive: true,
      maintainAspectRatio: false,
      font: { family: readFontFamily() },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            // Localized event-type label (the raw GitHub event type
            // would render as e.g. "PushEvent").
            title: (items) => {
              const type = data[items[0]?.dataIndex ?? -1]?.eventType;
              return type ? labelFor(type) : "";
            },
          },
        },
      },
      onClick: (_e, elements) => chartOnClick(elements),
      onHover: (e, elements) => chartOnHover(e, elements),
      scales: {
        x: {
          type: "linear",
          // Default nice interval — no forced stepSize (the counts
          // are plain integers; Chart.js derives the step from the
          // axis range).  Gridlines match the line chart's (border
          // colour); the category axis keeps none.
          ticks: { color: textColor },
          grid: { color: gridColor },
          border: { display: false },
        },
        y: {
          type: "category",
          ticks: { display: false },
          grid: { display: false },
          border: { display: false },
        },
      },
    },
  });
}

/** Build a Chart.js line chart (time-series, daily frequency). */
function createLineChart(canvas: HTMLCanvasElement, data: DailyStat[]): Chart {
  const primary = cssVar("bs-primary", "#1780a0");
  const primaryRgb = cssVar("bs-primary-rgb", "23, 128, 160");
  const gridColor = cssVar("bs-border-color", "#e2e2e2");
  const textColor = cssVar("bs-body-color", "#222");

  return new Chart(canvas, {
    type: "line",
    data: {
      datasets: [
        {
          data,
          borderColor: primary,
          backgroundColor: `rgba(${primaryRgb}, 0.15)`,
          fill: true,
          pointRadius: 2,
          borderWidth: 2,
          pointBackgroundColor: primary,
          pointBorderColor: primary,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      font: { family: readFontFamily() },
      plugins: { legend: { display: false } },
      onClick: (_e, elements) => chartOnClick(elements),
      onHover: (e, elements) => chartOnHover(e, elements),
      scales: {
        x: {
          type: "time",
          // date-fns locale — the adapter forwards this object
          // verbatim to format() for ticks and tooltips.
          adapters: { date: { locale: DATE_LOCALES[locale.value] } },
          time: {
            unit: "day",
            // Shared per-language formats (configs/language-list.ts).
            displayFormats: { day: SHORT_DATE_FORMATS[locale.value] },
            tooltipFormat: LONG_DATE_FORMATS[locale.value],
          },
          ticks: { color: textColor, maxTicksLimit: 8 },
          grid: { color: gridColor },
          border: { color: gridColor },
        },
        y: {
          type: "linear",
          beginAtZero: true,
          ticks: { stepSize: 1, precision: 0, color: textColor },
          grid: { color: gridColor },
          border: { display: false },
        },
      },
    },
  });
}

/**
 * Destroy the current chart and create a new one for the given mode.
 * Called on mode change, data change, or theme change.
 */
function rebuildChart(): void {
  if (!canvasRef.value) return;
  chartInstance?.destroy();

  ensureChartJs();

  if (chartMode.value === "bar" && stats.value.length > 0) {
    chartInstance = createBarChart(canvasRef.value, stats.value);
  } else if (chartMode.value === "line" && dailyStats.value.length > 0) {
    chartInstance = createLineChart(canvasRef.value, dailyStats.value);
  }
}

// ---- Initial render + watchers ----

onMounted(() => {
  rebuildChart();
});

watch(
  [() => stats.value, () => dailyStats.value, chartMode, appliedTheme, locale],
  () => {
    rebuildChart();
  },
  { flush: "post" },
);

onBeforeUnmount(() => {
  chartInstance?.destroy();
  chartInstance = null;
});

// =========================================================================
// Helpers
// =========================================================================

function labelFor(eventType: string): string {
  return t(eventTypeI18nKey(eventType));
}
</script>

<template>
  <div class="card github-activity-stats-card h-100">
    <div class="card-body d-flex flex-column gap-2">
      <!-- ==== Heading + Buttons ==== -->
      <div class="d-flex flex-wrap justify-content-between">
        <!-- Heading -->
        <div class="me-2">
          <h3 class="h5 card-title mb-0">{{ headingText }}</h3>
          <span class="text-body-secondary small">{{
            $t("text-github-event-display-range")
          }}</span>
        </div>

        <!-- Buttons -->
        <div>
          <!-- Toggle buttons -->
          <div class="btn-group btn-group-sm" role="group">
            <TooltipTrigger :title="$t('text-bar-chart')">
              <button
                type="button"
                class="btn btn-outline-secondary btn-same-padding"
                :class="{ active: chartMode === 'bar' }"
                @click="chartMode = 'bar'"
              >
                <MaterialSymbol name="bar_chart" />
              </button>
            </TooltipTrigger>
            <TooltipTrigger :title="$t('text-line-chart')">
              <button
                type="button"
                class="btn btn-outline-secondary btn-same-padding"
                :class="{ active: chartMode === 'line' }"
                @click="chartMode = 'line'"
              >
                <MaterialSymbol name="show_chart" />
              </button>
            </TooltipTrigger>
          </div>

          <!-- Refresh button -->
          <TooltipTrigger :title="$t('text-refresh')">
            <button
              type="button"
              class="btn btn-sm btn-outline-secondary btn-same-padding ms-2"
              :aria-label="$t('text-refresh')"
              :disabled="isLoading"
              @click="openRefresh"
            >
              <MaterialSymbol name="refresh" />
            </button>
          </TooltipTrigger>
        </div>
      </div>

      <!-- ==== Content: chart (only when data is present) ==== -->
      <template v-if="hasData">
        <!-- Bar mode: external labels + canvas -->
        <div v-if="chartMode === 'bar'" class="chart-with-labels flex-grow-1">
          <!-- External icon+label column (plan C) -->
          <div class="chart-labels-col">
            <span
              v-for="stat in stats"
              :key="stat.eventType"
              class="chart-label-item text-body-secondary small text-nowrap"
            >
              <MaterialSymbol
                :name="eventTypeIcon(stat.eventType)"
                class="me-1"
              />
              {{ labelFor(stat.eventType) }}
            </span>
            <span class="chart-label-item-placeholder">&nbsp;</span>
          </div>
          <!-- Canvas column -->
          <div class="chart-canvas-col">
            <canvas ref="canvasRef"></canvas>
          </div>
        </div>

        <!-- Line mode: canvas only -->
        <div v-else class="chart-canvas-wrapper flex-grow-1">
          <canvas ref="canvasRef"></canvas>
        </div>
      </template>

      <!-- ==== Placeholder states ==== -->
      <LoadingPlaceholder
        v-else-if="isLoading"
        :label="placeholderLabel"
        state="loading"
      />
      <LoadingPlaceholder
        v-else-if="error"
        :label="placeholderLabel"
        state="error"
        :error-message="error"
      />
      <LoadingPlaceholder
        v-else
        :label="placeholderLabel"
        state="empty"
        :empty-message="t('text-github-activity-empty')"
      />
    </div>
  </div>
</template>

<style scoped>
/* ---- Chart with external labels ---- */

.chart-with-labels {
  display: flex;
  gap: 0.5rem;
  flex: 1;
  min-height: 5rem;
}

.chart-labels-col {
  display: flex;
  flex-direction: column;
  justify-content: space-around;
  flex-shrink: 0;
  overflow: hidden;
}

.chart-label-item {
  line-height: 1.6;
}

.chart-label-item-placeholder {
  line-height: 1.6;
}

.chart-canvas-col {
  flex: 1;
  min-width: 0;
  position: relative;
}

.chart-canvas-col canvas {
  position: absolute;
  top: 0;
  left: 0;
  width: 100% !important;
  height: 100% !important;
}

.chart-canvas-wrapper {
  flex: 1;
  min-height: 0;
  position: relative;
  min-height: 120px;
}

.chart-canvas-wrapper canvas {
  position: absolute;
  top: 0;
  left: 0;
  width: 100% !important;
  height: 100% !important;
}
</style>
