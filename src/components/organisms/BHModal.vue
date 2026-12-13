<template>
  <Teleport to="body">
    <Transition name="modal-overlay">
      <div
        v-if="modelValue"
        class="bh-modal-overlay"
        aria-hidden="true"
        @click="onOverlayClick"
      />
    </Transition>
    <Transition name="modal">
      <div
        v-if="modelValue"
        ref="modalRef"
        class="bh-modal"
        :class="sizeClass"
        :style="viewportStyle"
        :role="role"
        aria-modal="true"
        :aria-labelledby="titleId"
        :aria-describedby="describedBy"
      >
        <header class="bh-modal__header">
          <component
            :is="icon"
            v-if="icon"
            :size="20"
            class="bh-modal__icon"
            :class="iconClass"
            aria-hidden="true"
          />
          <h2 :id="titleId" class="bh-modal__title">{{ title }}</h2>
          <button
            type="button"
            class="bh-modal__close"
            :class="{ 'bh-modal__close--large': largeCloseTarget }"
            :aria-label="t('common.close')"
            @click="close"
          >
            <LucideX :size="20" aria-hidden="true" />
          </button>
        </header>

        <div class="bh-modal__content">
          <slot />
        </div>

        <footer v-if="$slots.footer" class="bh-modal__footer">
          <slot name="footer" />
        </footer>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { LucideX } from '#components';
import type { Component } from 'vue';

interface Props {
  modelValue: boolean;
  title: string;
  icon?: Component;
  iconClass?: string;
  size?: 'sm' | 'md' | 'lg';
  closeOnOverlayClick?: boolean;
  closeOnEscape?: boolean;
  role?: 'dialog' | 'alertdialog';
  describedBy?: string;
  largeCloseTarget?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  icon: undefined,
  iconClass: undefined,
  size: 'md',
  closeOnOverlayClick: true,
  closeOnEscape: true,
  role: 'dialog',
  describedBy: undefined,
  largeCloseTarget: true,
});

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void;
}>();

const { t } = useI18n();
const modalRef = ref<HTMLElement | null>(null);
const titleId = useId();

const sizeClass = computed(() => `bh-modal--${props.size}`);

function close() {
  emit('update:modelValue', false);
}

function onOverlayClick() {
  if (props.closeOnOverlayClick) close();
}

const isScrollLocked = useScrollLock(() =>
  import.meta.client ? document.body : null,
);
const isOpen = computed(() => props.modelValue);
// A virtual keyboard can shrink and pan the visible area without resizing
// the layout viewport used for fixed positioning.
const viewportStyle = ref<Record<string, string>>();
watchEffect((onCleanup) => {
  if (!import.meta.client || !isOpen.value || !window.visualViewport) return;
  const viewport = window.visualViewport;
  const update = (event?: Event) => {
    viewportStyle.value =
      viewport.scale === 1
        ? {
            '--viewport-height': `${viewport.height}px`,
            '--viewport-top': `${viewport.offsetTop}px`,
          }
        : undefined;
    if (event?.type === 'resize' && viewport.scale === 1) {
      nextTick(() => {
        const field = document.activeElement;
        if (field && modalRef.value?.contains(field)) {
          field.scrollIntoView({ block: 'nearest' });
        }
      });
    }
  };
  update();
  viewport.addEventListener('resize', update);
  viewport.addEventListener('scroll', update);
  onCleanup(() => {
    viewport.removeEventListener('resize', update);
    viewport.removeEventListener('scroll', update);
  });
});

watch(isOpen, (open) => {
  isScrollLocked.value = open;
});
useModalFocusTrap(modalRef, isOpen, { escapeDeactivates: false });

onKeyStroke('Escape', (e) => {
  if (!props.modelValue || !props.closeOnEscape) return;
  e.preventDefault();
  close();
});
</script>

<style lang="css" scoped>
.bh-modal-overlay {
  @apply fixed inset-0 z-40;
  @apply bg-theme-overlay/60;
  @apply cursor-pointer;
}

.bh-modal {
  @apply fixed z-50;
  @apply bg-theme-bg-card border border-theme-border-secondary shadow-2xl;
  @apply left-0 right-0 overflow-y-auto overscroll-contain rounded-t-2xl;
  overflow-wrap: anywhere;
  max-height: calc(var(--viewport-height, 100dvh) * 0.9);
  bottom: max(
    0px,
    calc(100% - var(--viewport-top, 0px) - var(--viewport-height, 100%))
  );
  padding-bottom: env(safe-area-inset-bottom);
}

@media (min-width: 768px) {
  .bh-modal {
    @apply bottom-auto right-auto w-full rounded-2xl pb-0;
    max-height: calc(var(--viewport-height, 100dvh) * 0.85);
    top: calc(var(--viewport-top, 0px) + var(--viewport-height, 100%) / 2);
    left: 50%;
    transform: translate(-50%, -50%);
  }
}

.bh-modal--sm {
  @apply md:max-w-sm;
}

.bh-modal--md {
  @apply md:max-w-lg;
}

.bh-modal--lg {
  @apply md:max-w-2xl;
}

.bh-modal__header {
  @apply flex items-center gap-3;
  @apply px-4 py-3 md:px-6 md:py-4;
  @apply border-b border-theme-border-secondary;
}

.bh-modal__icon {
  @apply shrink-0;
}

.bh-modal__title {
  @apply flex-1;
  @apply font-poppins text-lg md:text-xl font-semibold text-theme-text-primary;
}

.bh-modal__close {
  @apply flex items-center justify-center;
  @apply h-11 w-11 shrink-0;
  @apply rounded-lg;
  @apply text-theme-text-muted;
  @apply hover:bg-theme-bg-elevated hover:text-theme-text-primary;
  @apply transition-colors;
  @apply focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent-primary-strong;
}

.bh-modal__close--large {
  @apply min-h-[44px] min-w-[44px];
}

.bh-modal__content {
  @apply px-4 py-4 md:px-6 md:py-5;
}

.bh-modal__footer {
  @apply flex flex-wrap items-center justify-end gap-3;
  @apply px-4 py-3 md:px-6 md:py-4;
  @apply border-t border-theme-border-secondary;
}

/* Overlay fade in/out */
.modal-overlay-enter-active,
.modal-overlay-leave-active {
  transition: opacity 200ms ease-out;
}

.modal-overlay-enter-from,
.modal-overlay-leave-to {
  opacity: 0;
}

/* Modal: mobile slides from bottom */
.modal-enter-active,
.modal-leave-active {
  transition:
    transform 250ms ease-out,
    opacity 200ms ease-out;
}

.modal-enter-from,
.modal-leave-to {
  transform: translateY(100%);
  opacity: 0;
}

/* Desktop: override to fade + scale */
@media (min-width: 768px) {
  .modal-enter-from,
  .modal-leave-to {
    transform: translate(-50%, -50%) scale(0.95);
    opacity: 0;
  }

  .modal-enter-to,
  .modal-leave-from {
    transform: translate(-50%, -50%) scale(1);
    opacity: 1;
  }
}
</style>
