<template>
  <div class="grid min-w-0 grid-cols-1 items-start gap-3 sm:grid-cols-2">
    <BHSelect
      :id="`csv-nature-${suffix}`"
      v-model="choice.nature"
      :label="t('csv.fields.nature')"
      :placeholder="t('common.select_placeholder')"
      :options="natures"
      :error="natureError"
      :required="choice.selected"
      @update:model-value="choice.effect = ''"
    />
    <BHSelect
      :id="`csv-effect-${suffix}`"
      v-model="choice.effect"
      :label="t('csv.fields.effect')"
      :placeholder="t('common.select_placeholder')"
      :options="effects"
      :disabled="!choice.nature"
      :required="choice.selected"
      :help="help"
      :error="effectError"
    />
  </div>
</template>

<script setup lang="ts">
import type { CsvChoice } from '~/types/csv';

defineProps<{
  suffix: number | 'bulk';
  natureError?: string;
  effectError?: string;
}>();
const choice = defineModel<CsvChoice>({ required: true });
const { t } = useI18n();
const natures = computed(() =>
  ['expense', 'income'].map((value) => ({
    value,
    label: t(`transactions.natures.${value}`),
  })),
);
const effects = computed(() =>
  choice.value.nature
    ? ['standard', 'reversal'].map((value) => ({
        value,
        label: t(`csv.effects.${choice.value.nature}.${value}`),
      }))
    : [],
);
const help = computed(() => {
  const { nature, effect } = choice.value;
  if (!nature) return t('csv.choose_nature');
  return effect ? t(`csv.meanings.${nature}.${effect}`) : '';
});
</script>

<style scoped>
:deep(.bh-form-field),
:deep(.bh-select) {
  @apply min-w-0 grid-cols-1;
}
</style>
