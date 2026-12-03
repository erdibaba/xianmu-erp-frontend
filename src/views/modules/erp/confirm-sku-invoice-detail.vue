<template>
  <el-dialog title="确认函发票详情" :visible.sync="visible" width="min(880px, 95vw)" append-to-body>
    <div v-loading="busy">
      <template v-if="invoice">
        <p><strong>{{ invoice.invoiceNo }}</strong>　{{ invoice.funderName }}　整票含税金额：{{ invoice.grossAmount }} 元</p>
        <el-alert v-if="invoice.sourceChanged" title="部分 SKU 的出库或赎回状态已变化，请核对原登记。" type="warning" :closable="false"></el-alert>
        <el-table :data="invoice.allocations" border size="small" max-height="505">
          <el-table-column prop="contractNo" label="确认函合同号" min-width="150"></el-table-column>
          <el-table-column prop="productCode" label="产品编码" width="120"></el-table-column>
          <el-table-column prop="grossAmount" label="含税分摊金额（元）" min-width="145" align="right"></el-table-column>
        </el-table>
        <p>发票附件（{{ invoice.files.length }}）</p>
        <div v-for="file in invoice.files" :key="file.id">
          <el-button type="text" :disabled="busy" @click="download(file)">{{ file.fileName }}</el-button>
        </div>
      </template>
    </div>
    <span slot="footer">
      <el-button size="small" @click="visible = false">关闭</el-button>
      <el-button v-if="canDelete && invoice && !confirmId" type="danger" size="small" :disabled="busy" @click="remove">删除开票登记</el-button>
    </span>
  </el-dialog>
</template>

<script>
import { outboundBillErrorMessage } from '@/utils/outbound-bill-download'

export default {
  props: { canDelete: Boolean },
  data () { return { visible: false, busy: false, invoice: null, confirmId: '', path: '' } },
  methods: {
    async request (path, method = 'get', params) {
      const { data } = await this.$http({ url: this.$http.adornUrl('/erp/confirm-sku-invoice' + path),
        method,
        params: this.$http.adornParams(params) })
      if (!data || data.code !== 0) throw new Error((data && data.msg) || '发票操作失败')
      return data.data
    },
    async open (invoiceId, confirmId, invoiceNo) {
      if (this.busy) return
      this.confirmId = confirmId || ''
      this.path = confirmId ? `/board/${encodeURIComponent(confirmId)}/${encodeURIComponent(invoiceId)}` : `/detail/${encodeURIComponent(invoiceId)}`
      this.invoice = null
      this.visible = true
      this.busy = true
      try {
        this.invoice = invoiceNo ? await this.request('/lookup', 'get', { invoiceNo }) : await this.request(this.path)
        if (invoiceNo) this.path = `/detail/${encodeURIComponent(this.invoice.id)}`
      } catch (e) {
        this.$message.error(e.message)
        this.visible = false
      } finally { this.busy = false }
    },
    async download (file) {
      this.busy = true
      try {
        const response = await this.$http({ url: this.$http.adornUrl(`/erp/confirm-sku-invoice${this.path}/file/${file.id}`),
          method: 'get',
          responseType: 'blob' })
        if (!/^application\/octet-stream/i.test((response.headers || {})['content-type'] || '')) {
          throw new Error(await outboundBillErrorMessage(response))
        }
        const url = URL.createObjectURL(response.data)
        const link = document.createElement('a')
        link.href = url
        link.download = file.fileName
        document.body.appendChild(link)
        link.click()
        link.remove()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      } catch (e) { this.$message.error(e.message) } finally { this.busy = false }
    },
    async remove () {
      if (!this.invoice || !this.canDelete || this.busy || this.confirmId) return
      const invoice = this.invoice
      const shown = invoice.allocations.slice(0, 8).map(a => `${a.contractNo} / ${a.productCode}`).join('、')
      try {
        await this.$confirm(`将删除整张发票的登记、附件和 ${invoice.allocations.length} 条 SKU 分摊（${shown}${invoice.allocations.length > 8 ? '等' : ''}）。符合条件的 SKU 将恢复为未开票，是否继续？`, '删除开票登记', { type: 'warning' })
      } catch (_) { return }
      this.busy = true
      try {
        await this.request('/delete/' + invoice.id, 'post')
        this.visible = false
        this.$message.success('开票登记已删除')
        this.$emit('changed')
      } catch (e) { this.$message.error(e.message) } finally { this.busy = false }
    }
  }
}
</script>
