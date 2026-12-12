<template>
  <TransactionFormScreen :transaction-id="String(route.params.transactionId)" />
</template>

<script setup lang="ts">
const route = useRoute();
</script>
