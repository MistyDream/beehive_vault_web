<template>
  <TransactionFormScreen :transfer-id="String(route.params.transferId)" />
</template>

<script setup lang="ts">
const route = useRoute();
</script>
