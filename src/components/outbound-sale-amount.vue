<template>
  <span :class="{ 'estimated-amount': row.saleAmount != null && row.saleAmountEstimated }">
    {{ row.saleAmount == null ? '—' : Number(row.saleAmount).toFixed(2) }}
  </span>
</template>

<script>
export default { props: { row: { type: Object, required: true } } }
</script>

<style scoped>
.estimated-amount { color: #b8272b; }
</style>
