<template>
  <el-button type="text" size="small" :disabled="!tone" :class="tone"
    :title="title" @click="$emit('open')">查看水单</el-button>
</template>

<script>
export default {
  props: { row: { type: Object, required: true } },
  computed: {
    tone () {
      return this.row.hasBatchBankSlip ? 'has-slip' : this.row.hasDepositVoucher ? 'deposit-only' : ''
    },
    title () {
      if (this.row.hasBatchBankSlip) return this.row.hasDepositVoucher ? '已上传定金和二批打款水单' : '已上传二批打款水单'
      return this.row.hasDepositVoucher ? '仅上传定金水单' : '没有可查看的水单'
    }
  }
}
</script>

<style scoped>
.el-button.has-slip { color: #2465bc; }
.el-button.deposit-only { color: #b8272b; }
</style>
