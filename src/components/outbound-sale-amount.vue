<template>
  <div>
    <span>{{ row.saleAmount == null ? '—' : Number(row.saleAmount).toFixed(2) }}</span>
    <small v-if="row.saleAmount != null && row.saleAmountEstimated" class="estimate-note">
      {{ Number(row.outboundBatchStatus) === 3 ? '预计：缺少生效出库回单，按计划重量 × 销售价计算' : '预计：出库批次未完成，按计划重量 × 销售价计算' }}
    </small>
  </div>
</template>

<script>
export default { props: { row: { type: Object, required: true } } }
</script>

<style scoped>
.estimate-note {
  display: block;
  color: #b8272b;
  font-size: 12px;
  line-height: 1.4;
}
</style>
