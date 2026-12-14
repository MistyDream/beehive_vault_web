<template>
  <div
    v-if="invalidFields.length > 1"
    role="alert"
    tabindex="-1"
    class="account-error-summary"
  >
    <p>{{ t('accounts.error_summary') }}</p>
    <a
      v-for="[field, id] in invalidFields"
      :key="id"
      :href="`#${id}`"
      @click.prevent="focusField(id)"
    >
      {{ errors[field] }}
    </a>
  </div>
</template>

<script setup lang="ts">
const props = defineProps<{
  fieldIds: Record<string, string>;
  errors: Record<string, string>;
}>();
const { t } = useI18n();
const invalidFields = computed(() =>
  Object.entries(props.fieldIds).filter(([field]) => props.errors[field]),
);

function focusField(id: string) {
  document.getElementById(id)?.focus();
}
</script>

<style scoped>
.account-error-summary {
  @apply mb-5 rounded-control bg-theme-status-error/10 p-3 text-sm text-theme-status-error-strong;
}

.account-error-summary a {
  @apply flex min-h-11 items-center underline;
  @apply focus-visible:outline focus-visible:outline-2 focus-visible:outline-theme-accent-primary-strong;
}
</style>
