<template>
  <small v-if="notice" class="estimate-note">{{ notice }}</small>
</template>

<script>
export default {
  props: { rows: { type: Array, required: true } },
  computed: {
    notice () {
      const estimated = this.rows.filter(row => row.saleAmount != null && row.saleAmountEstimated)
      if (!estimated.length) return ''
      const hasMissingReceipt = estimated.some(row => Number(row.outboundBatchStatus) === 3)
      const hasUnfinished = estimated.some(row => Number(row.outboundBatchStatus) !== 3)
      const reason = hasMissingReceipt
        ? (hasUnfinished ? '出库批次未完成或缺少生效出库回单' : '缺少生效出库回单')
        : '出库批次未完成'
      return `预计：${reason}，按计划重量 × 销售价计算（红色金额）`
    }
  }
}
</script>

<style scoped>
.estimate-note {
  display: block;
  margin: 0 0 8px;
  color: #b8272b;
  font-size: 12px;
  line-height: 1.4;
}
</style>
