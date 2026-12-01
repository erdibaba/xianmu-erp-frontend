<template>
  <el-dialog :title="title" :visible.sync="visible" width="860px" append-to-body @close="clear">
    <div v-loading="loading" class="voucher-content">
      <section v-for="group in groups" :key="group.name" class="voucher-group">
        <h4>{{ group.name }}（{{ group.files.length }}）</h4>
        <p v-if="!group.files.length" class="empty-files">暂无附件</p>
        <ul v-else class="file-list">
          <li v-for="file in group.files" :key="file.fileId">
            <span>{{ file.fileName || '水单附件' }}</span>
            <el-button type="text" size="small" :disabled="!!fileBusy" @click="showFile(file, true)">预览</el-button>
            <el-button type="text" size="small" :disabled="!!fileBusy" @click="showFile(file, false)">下载</el-button>
          </li>
        </ul>
      </section>
      <section v-if="previewUrl" class="voucher-preview">
        <div class="preview-header">
          <strong>{{ previewName }}</strong>
          <el-button type="text" size="small" @click="clearPreview">关闭预览</el-button>
        </div>
        <img v-if="previewType === 'image'" :src="previewUrl" :alt="previewName">
        <iframe v-else :src="previewUrl" :title="previewName"></iframe>
      </section>
    </div>
    <span slot="footer"><el-button @click="visible = false">关闭</el-button></span>
  </el-dialog>
</template>

<script>
const root = '/erp/outbound-batch-review'

export default {
  props: { scope: { type: String, required: true } },
  data () {
    return { visible: false, loading: false, fileBusy: false, version: 0, batch: {}, vouchers: {}, previewUrl: '', previewName: '', previewType: '' }
  },
  computed: {
    title () { return '查看水单' + (this.batch.batchNo ? ' · ' + this.batch.batchNo : '') },
    endpoint () { return root + '/' + this.scope + '/vouchers/' + this.batch.outboundBatchId },
    groups () {
      return [
        { name: '销售单定金水单' + (this.batch.saleOrderNo ? ' · ' + this.batch.saleOrderNo : ''), files: this.vouchers.depositVouchers || [] },
        { name: '本批次二批打款水单', files: this.vouchers.batchBankSlips || [] }
      ]
    }
  },
  beforeDestroy () { this.clear() },
  methods: {
    open (row) {
      this.clear()
      this.batch = row
      this.visible = true
      this.loading = true
      const version = this.version
      this.$http.get(this.$http.adornUrl(this.endpoint)).then(({ data }) => {
        if (version !== this.version) return
        if (data && data.code === 0) this.vouchers = data.vouchers || {}
        else this.$message.error((data && data.msg) || '读取水单失败')
      }).catch(() => {
        if (version === this.version) this.$message.error('读取水单失败')
      }).finally(() => {
        if (version === this.version) this.loading = false
      })
    },
    clear () {
      this.version++
      this.loading = false
      this.fileBusy = false
      this.vouchers = {}
      this.clearPreview()
    },
    clearPreview () {
      if (this.previewUrl) URL.revokeObjectURL(this.previewUrl)
      this.previewUrl = ''
      this.previewName = ''
      this.previewType = ''
    },
    async showFile (file, preview) {
      this.fileBusy = true
      const version = this.version
      try {
        const { data } = await this.$http.get(this.$http.adornUrl(this.endpoint + '/files/' + file.fileId), {
          responseType: 'blob',
          params: preview ? { preview: 1 } : undefined
        })
        if (version !== this.version) return
        if (!(data instanceof Blob) || !data.size || data.type.indexOf('json') >= 0) throw new Error('水单文件不可用')
        const name = file.fileName || '水单附件'
        if (preview) {
          const prefix = new Uint8Array(await data.slice(0, 5).arrayBuffer())
          if (version !== this.version) return
          const pdf = String.fromCharCode(...prefix) === '%PDF-'
          const image = /^image\/(png|jpeg|gif|webp|bmp)$/.test(data.type)
          if (!pdf && !image) {
            this.$message.info('该文件不支持在线预览，请下载查看')
            return
          }
          this.clearPreview()
          this.previewType = pdf ? 'pdf' : 'image'
          this.previewName = name
          this.previewUrl = URL.createObjectURL(pdf ? new Blob([data], { type: 'application/pdf' }) : data)
          return
        }
        const url = URL.createObjectURL(data)
        const link = document.createElement('a')
        link.href = url
        link.download = name
        document.body.appendChild(link)
        link.click()
        link.remove()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      } catch (_) {
        if (version === this.version) this.$message.error('读取水单文件失败')
      } finally {
        if (version === this.version) this.fileBusy = false
      }
    }
  }
}
</script>

<style scoped>
.voucher-content { min-height: 90px; max-height: 65vh; overflow: auto; }
.voucher-group + .voucher-group { margin-top: 24px; }
.voucher-group h4 { margin: 0 0 8px; }
.empty-files { color: #737987; }
.file-list { list-style: none; margin: 0; padding: 0; }
.file-list li { display: flex; align-items: center; gap: 12px; padding: 3px 0; border-bottom: 1px solid #e8ecf2; }
.file-list li > span { flex: 1; word-break: break-all; }
.voucher-preview { margin-top: 20px; }
.preview-header { display: flex; justify-content: space-between; align-items: center; }
.voucher-preview img { display: block; max-width: 100%; margin: 0 auto; }
.voucher-preview iframe { width: 100%; height: 54vh; border: 1px solid #e8ecf2; }
</style>
