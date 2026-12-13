<template>
  <ActiveHouseholdGate>
    <template #creation>
      <HouseholdCreationScreen
        :cancelable="!!activeHousehold"
        @cancel="cancelCreation"
      />
    </template>
    <template #selection="{ households }">
      <HouseholdCreationScreen
        v-if="isCreatingAdditionalHousehold"
        cancelable
        @cancel="closeHouseholdCreation"
        @created="closeHouseholdCreation"
      />
      <HouseholdSelectionScreen
        v-else
        :cancelable="!!activeHousehold"
        :households="households"
        :last-used-household-id="activeHousehold?.id"
        @cancel="cancelSelection"
        @create="openHouseholdCreation"
      />
    </template>

    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </ActiveHouseholdGate>
  <BHToaster />
</template>

<script setup lang="ts">
const { locale } = useI18n();

const { activeHousehold, cancelCreation, cancelSelection } =
  useActiveHousehold();

useHead({
  titleTemplate: (title) =>
    title ? `${title} · Beehive Vault` : 'Beehive Vault',
  htmlAttrs: computed(() => ({ lang: locale.value })),
});

const isCreatingAdditionalHousehold = ref(false);

function openHouseholdCreation(): void {
  isCreatingAdditionalHousehold.value = true;
}

function closeHouseholdCreation(): void {
  isCreatingAdditionalHousehold.value = false;
}
</script>
