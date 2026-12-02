<template>
  <div>
    <el-dialog :visible.sync="visible" :title="title" width="min(980px, 96vw)" append-to-body :close-on-click-modal="false"
      :show-close="!busy" :close-on-press-escape="!busy" @closed="clear">
      <div v-loading="busy">
        <el-table :data="photos" border size="mini" max-height="510" empty-text="暂无外箱照片">
          <el-table-column prop="fileName" label="照片名称" min-width="170" show-overflow-tooltip></el-table-column>
          <el-table-column prop="remark" label="备注" min-width="145" show-overflow-tooltip></el-table-column>
          <el-table-column prop="uploadedBy" label="上传人" width="105" show-overflow-tooltip></el-table-column>
          <el-table-column prop="uploadedAt" label="上传时间" width="160"></el-table-column>
          <el-table-column label="操作" :width="editable ? 160 : 110" align="center">
            <template slot-scope="{ row }">
              <el-button type="text" size="mini" :disabled="busy" @click="readPhoto(row, true)">预览</el-button>
              <el-button type="text" size="mini" :disabled="busy" @click="readPhoto(row, false)">下载</el-button>
              <el-button v-if="editable && photos.length > 1" type="text" size="mini" :disabled="busy" @click="removePhoto(row)">移除</el-button>
            </template>
          </el-table-column>
        </el-table>
        <inbound-box-photo-picker v-if="visible && editable" ref="picker" :disabled="busy" class="box-photo-supplement"></inbound-box-photo-picker>
      </div>
      <span slot="footer">
        <el-button :disabled="busy" @click="visible = false">关闭</el-button>
        <el-button v-if="editable" type="primary" :loading="busy" @click="appendPhotos">保存补传照片</el-button>
      </span>
    </el-dialog>
    <el-dialog :visible.sync="previewVisible" :title="previewName" width="min(900px, 96vw)" append-to-body @closed="clearPreview">
      <img v-if="previewUrl" :src="previewUrl" :alt="previewName" class="box-photo-full-preview">
    </el-dialog>
  </div>
</template>

<script>
import InboundBoxPhotoPicker from './inbound-box-photo-picker'

export default {
  components: { InboundBoxPhotoPicker },
  data () {
    return { visible: false, busy: false, photos: [], orderId: null, title: '', editable: false, previewVisible: false, previewUrl: '', previewName: '' }
  },
  computed: {
    endpoint () { return `/erp/inbound/${this.orderId}/box-photos` }
  },
  beforeDestroy () { this.clear() },
  methods: {
    open (orderId, contractNo, editable) {
      this.clear()
      this.orderId = orderId
      this.title = contractNo ? `外箱照片 · ${contractNo}` : '外箱照片'
      this.editable = editable
      this.visible = true
      this.run(() => this.load())
    },
    clear () {
      this.orderId = null
      this.photos = []
      this.previewVisible = false
      this.clearPreview()
    },
    clearPreview () {
      if (this.previewUrl) URL.revokeObjectURL(this.previewUrl)
      this.previewUrl = ''
      this.previewName = ''
    },
    async run (task) {
      if (this.busy) return
      this.busy = true
      try { await task() } catch (error) {
        this.$message.error(error.message || '照片操作失败')
      } finally { this.busy = false }
    },
    requireSuccess (data) {
      if (!data || data.code !== 0) throw new Error((data && data.msg) || '照片操作失败')
    },
    async load () {
      const orderId = this.orderId
      const { data } = await this.$http.get(this.$http.adornUrl(this.endpoint))
      this.requireSuccess(data)
      if (this.orderId === orderId) this.photos = data.photos || []
    },
    appendPhotos () {
      const picker = this.$refs.picker
      if (!picker || !picker.photos.length) { this.$message.warning('请选择要补传的外箱照片'); return }
      this.run(async () => {
        const data = new FormData()
        picker.appendTo(data)
        const response = await this.$http.post(this.$http.adornUrl(this.endpoint), data, { headers: { 'Content-Type': 'multipart/form-data' } })
        this.requireSuccess(response.data)
        picker.reset()
        this.$emit('changed')
        this.$message.success('外箱照片已保存')
        await this.load()
      })
    },
    removePhoto (row) {
      const orderId = this.orderId
      this.$confirm('移除这张外箱照片？', '移除照片', { type: 'warning' }).then(() => {
        if (orderId !== this.orderId) return
        return this.run(async () => {
          const { data } = await this.$http.post(this.$http.adornUrl(`${this.endpoint}/${row.id}/remove`))
          this.requireSuccess(data)
          this.$emit('changed')
          await this.load()
        })
      }).catch(() => {})
    },
    readPhoto (row, preview) {
      this.run(async () => {
        const orderId = this.orderId
        const { data } = await this.$http.get(this.$http.adornUrl(`${this.endpoint}/${row.id}`), {
          responseType: 'blob',
          params: preview ? { preview: 1 } : undefined
        })
        if (orderId !== this.orderId) return
        if (!(data instanceof Blob) || !data.size || !/^image\/(jpeg|png|webp)$/.test(data.type)) {
          throw new Error('照片原件不可用')
        }
        const url = URL.createObjectURL(data)
        if (preview) {
          this.clearPreview()
          this.previewUrl = url
          this.previewName = row.fileName
          this.previewVisible = true
          return
        }
        const link = document.createElement('a')
        link.href = url
        link.download = row.fileName
        document.body.appendChild(link)
        link.click()
        link.remove()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      })
    }
  }
}
</script>

<style scoped>
.box-photo-supplement { margin-top: 14px; }
.box-photo-full-preview { display: block; max-height: 70vh; max-width: 100%; margin: auto; object-fit: contain; }
</style>
