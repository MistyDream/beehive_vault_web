<template>
  <figure class="sankey">
    <figcaption class="text-lg font-semibold">
      {{ t('monthly_report.breakdown') }}
      <span class="sr-only">{{ t('monthly_report.description') }}</span>
    </figcaption>
    <div ref="plot" class="sankey-plot">
      <div v-for="column in columns" :key="column.nature" class="sankey-column">
        <div
          v-for="node in column.nodes"
          :key="node.to ?? 'net'"
          class="sankey-node"
          :style="{ minHeight: `${node.width * thickness + gap}px` }"
        >
          <component
            :is="node.to ? NuxtLink : 'span'"
            :to="node.to"
            class="sankey-label"
          >
            <strong>
              <span v-if="node.to" class="sr-only">{{ column.label }}</span>
              {{ node.label }}
            </strong>
            <BHCurrencyDisplay
              :amount="node.amount"
              :currency="currency"
              minimum-fraction-digits="currency"
              :maximum-fraction-digits="precision"
              :show-sign="!node.to"
            />
          </component>
        </div>
      </div>
      <svg
        aria-hidden="true"
        preserveAspectRatio="none"
        :viewBox="`0 0 100 ${height}`"
      >
        <g
          v-for="column in ribbons"
          :key="column.nature"
          :transform="column.transform"
          :class="column.color"
        >
          <g v-for="band in column.bands" :key="band.key">
            <path
              :d="band.path"
              :class="{ 'fill-theme-accent-primary': band.net }"
              fill-opacity="0.35"
            />
            <rect
              :y="band.top"
              width="1.5"
              :height="band.width"
              :class="{ 'fill-theme-accent-primary': band.net }"
            />
          </g>
        </g>
        <rect
          x="49"
          :y="(height - thickness) / 2"
          width="2"
          :height="thickness"
          class="fill-theme-text-secondary"
        />
      </svg>
    </div>
  </figure>
</template>

<script setup lang="ts">
import { NuxtLink } from '#components';
import type { RegularTransactionNature } from '~/types/transaction';

export interface FlowNode {
  label: string;
  amount: string;
  width: number;
  to?: string;
}

interface FlowColumn {
  nature: RegularTransactionNature;
  label: string;
  nodes: FlowNode[];
}

const props = defineProps<{
  columns: FlowColumn[];
  currency: string;
  precision: number;
}>();
const { t } = useI18n();
const thickness = 160;
const gap = 64;
const plot = ref<HTMLElement>();
const height = ref(thickness);
const centers = ref<number[][]>([]);

// Match the ribbons to the actual label positions, including wrapped names,
// zoom changes and the transition from the mobile lists to the desktop plot.
useResizeObserver(plot, () => {
  const element = plot.value;
  if (!element?.offsetHeight) return;
  height.value = element.offsetHeight;
  centers.value = Array.from(
    element.querySelectorAll('.sankey-column'),
    (column) =>
      Array.from(
        column.querySelectorAll<HTMLElement>('.sankey-node'),
        (node) => node.offsetTop + node.offsetHeight / 2,
      ),
  );
});

const ribbons = computed(() =>
  props.columns.map(({ nature, nodes }, side) => {
    let cursor = (height.value - thickness) / 2;
    const bands = nodes.map((node, index) => {
      const width = node.width * thickness;
      const middle = cursor;
      cursor += width;
      const center = centers.value[side]?.[index] ?? middle + width / 2;
      const top = center - width / 2;
      const bottom = top + width;
      return {
        key: node.to ?? 'net',
        net: !node.to,
        top,
        width,
        path: `M0 ${top} C25 ${top} 25 ${middle} 50 ${middle}
          V${cursor} C25 ${cursor} 25 ${bottom} 0 ${bottom} Z`,
      };
    });
    const incoming = nature === 'income';
    return {
      nature,
      bands,
      transform: incoming ? undefined : 'translate(100 0) scale(-1 1)',
      color: incoming
        ? 'fill-theme-status-success'
        : 'fill-theme-accent-secondary',
    };
  }),
);
</script>

<style scoped>
.sankey {
  @apply hidden rounded-surface border border-theme-border-primary bg-theme-bg-card p-5 lg:block;
}

.sankey-plot {
  @apply relative mt-3 grid grid-cols-[27%_46%_27%] items-center;
}

.sankey-column:first-child {
  @apply pr-3 text-right;
}

.sankey-column:nth-child(2) {
  @apply col-start-3 pl-3;
}

.sankey-plot svg {
  @apply absolute left-[27%] top-0 h-full w-[46%];
}

.sankey-node {
  @apply grid items-center;
}

.sankey-label {
  @apply grid min-h-11 content-center rounded-control p-1 text-sm no-underline;
  @apply focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent-primary-strong;
}

a.sankey-label:hover {
  @apply bg-theme-bg-elevated;
}
</style>
