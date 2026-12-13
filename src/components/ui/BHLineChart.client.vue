<template>
  <div class="bh-line-chart" aria-hidden="true">
    <div class="flex" :style="{ justifyContent: alignment }">
      <div role="tooltip" class="bh-line-chart__tooltip">
        <slot name="tooltip" :index="selected" />
      </div>
    </div>
    <div
      class="bh-line-chart__plot"
      @click="selectAt"
      @pointermove="onPointerMove"
    >
      <VChart :option="option" :init-options="initOptions" autoresize />
      <span class="bh-line-chart__marker" :style="{ left: position }" />
    </div>
  </div>
</template>

<script lang="ts">
import { use } from 'echarts/core';
import { LineChart } from 'echarts/charts';
import { GridComponent } from 'echarts/components';
import { SVGRenderer } from 'echarts/renderers';
import VChart from 'vue-echarts';

use([LineChart, GridComponent, SVGRenderer]);
</script>

<script setup lang="ts">
const props = defineProps<{
  labels: string[];
  values: (number | null)[];
  selected: number;
}>();
const emit = defineEmits<{ select: [index: number] }>();
const initOptions = { renderer: 'svg' } as const;
const fraction = computed(() => (props.selected + 0.5) / props.labels.length);
const position = computed(() => `${fraction.value * 100}%`);
const alignment = computed(() => {
  if (fraction.value < 0.33) return 'flex-start';
  return fraction.value > 0.67 ? 'flex-end' : 'center';
});

// Each category spans one equal band, including dates with no symbol.
function selectAt(event: MouseEvent) {
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
  if (!box.width) return;
  const count = props.labels.length;
  const index = Math.floor(((event.clientX - box.left) / box.width) * count);
  emit('select', Math.max(0, Math.min(index, count - 1)));
}

function onPointerMove(event: PointerEvent) {
  if (event.pointerType === 'mouse') selectAt(event);
}

// SVG presentation attributes inherit these tokens on every theme change.
const line = 'rgb(var(--color-accent-secondary-strong))';
const text = 'rgb(var(--color-text-secondary))';
const option = computed(() => chartOption(props.selected));

function chartOption(selected: number) {
  return {
    animation: false,
    grid: { top: 12, bottom: 32, left: 0, right: 0, outerBoundsMode: 'none' },
    xAxis: {
      type: 'category',
      boundaryGap: true,
      data: props.labels,
      axisTick: { show: false },
      axisLine: { onZero: true, lineStyle: { color: text } },
      axisLabel: { color: text, hideOverlap: true, interval: 0 },
    },
    yAxis: {
      type: 'value',
      splitNumber: 4,
      splitLine: { lineStyle: { color: 'rgb(var(--color-border-primary))' } },
      axisLabel: {
        inside: true,
        color: text,
        formatter: (value: number) => (value === 0 ? '0' : ''),
      },
    },
    series: [
      {
        type: 'line',
        data: props.values,
        connectNulls: false,
        showSymbol: true,
        showAllSymbol: true,
        symbol: 'circle',
        silent: true,
        lineStyle: { color: line, width: 3 },
        symbolSize: (_: unknown, { dataIndex }: { dataIndex: number }) =>
          dataIndex === selected ? 13 : 7,
        itemStyle: {
          borderColor: line,
          borderWidth: 2,
          color: ({ dataIndex }: { dataIndex: number }) =>
            dataIndex === selected
              ? 'rgb(var(--color-accent-primary))'
              : 'rgb(var(--color-bg-card))',
        },
      },
    ],
  };
}
</script>

<style scoped>
.bh-line-chart__plot {
  @apply relative h-44 cursor-pointer sm:h-60;
}

.bh-line-chart__marker {
  @apply pointer-events-none absolute top-0 bottom-8 border-l border-dashed border-theme-text-secondary;
}

.bh-line-chart__tooltip {
  @apply flex max-w-full flex-wrap items-center gap-x-3 rounded-control bg-theme-bg-elevated px-3 py-2 text-sm;
  overflow-wrap: anywhere;
}
</style>
