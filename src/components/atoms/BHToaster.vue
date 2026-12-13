<template>
  <ClientOnly>
    <Teleport to="body">
      <Toaster
        :theme="isDark ? 'dark' : 'light'"
        position="bottom-right"
        :close-button="true"
        rich-colors
        :toast-options="{
          closeButtonAriaLabel: t('toast.close'),
          classes: {
            closeButton:
              '!static !h-11 !w-11 shrink-0 !transform-none focus-visible:!outline focus-visible:!outline-2 focus-visible:!outline-theme-accent-primary-strong',
          },
          style: {
            background: 'rgb(var(--color-bg-card))',
            color: 'rgb(var(--color-text-primary))',
            border: '1px solid rgb(var(--color-border-secondary))',
            fontFamily: 'Nunito, sans-serif',
          },
        }"
      />
    </Teleport>
  </ClientOnly>
</template>

<script setup lang="ts">
import { Toaster } from 'vue-sonner';
import 'vue-sonner/style.css';

const { t } = useI18n();
const { isDark } = useTheme();
</script>
