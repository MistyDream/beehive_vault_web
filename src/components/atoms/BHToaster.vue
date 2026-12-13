<template>
  <ClientOnly>
    <Teleport to="body">
      <Toaster
        :theme="isDark ? 'dark' : 'light'"
        position="bottom-right"
        expand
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

<style>
/* Keep Sonner's stack movement without fading newly announced text. */
[data-sonner-toast][data-visible='true'] {
  transition-property: transform, height, box-shadow;
}

/* Sonner keeps both the toast and its close button tabbable at zero opacity. */
[data-sonner-toast][data-visible='false'],
[data-sonner-toast][data-removed='true'] {
  visibility: hidden;
}

[data-sonner-toast]:focus-visible {
  outline: 2px solid rgb(var(--color-accent-primary-strong));
  outline-offset: 2px;
}
</style>
