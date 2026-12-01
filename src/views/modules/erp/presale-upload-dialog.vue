<template>
  <el-dialog
    :title="dialogTitle"
    :close-on-click-modal="false"
    :close-on-press-escape="!isArchiveUpload || !loading"
    :show-close="!isArchiveUpload || !loading"
    :visible.sync="visible"
    append-to-body
    width="900px">
    <div class="presale-upload-dialog">
      <el-alert
        :title="tipText"
        type="info"
        :closable="false"
        show-icon>
      </el-alert>

      <el-upload
        class="upload-box"
        drag
        action=""
        :auto-upload="false"
        :disabled="isArchiveUpload && loading"
        :show-file-list="true"
        :http-request="handleRequest"
        :before-upload="beforeUpload"
        :on-change="handleChange"
        :on-remove="handleRemove"
        :file-list="fileList"
        :multiple="allowMultipleFiles"
        :limit="uploadLimit"
        :accept="acceptTypes">
        <i class="el-icon-upload"></i>
        <div class="el-upload__text">将文件拖到此处，或<em>点击上传</em></div>
        <div slot="tip" class="el-upload__tip">{{ fileTip }}</div>
      </el-upload>

      <div class="action-bar">
        <el-button type="primary" :loading="loading" @click="submitUpload()">{{ actionButtonText }}</el-button>
        <el-button :disabled="isArchiveUpload && loading" @click="visible = false">关闭</el-button>
      </div>

      <div v-if="archiveRows.length" class="result-box">
        <el-table :data="archiveRows" border size="small" max-height="450">
          <el-table-column type="index" width="56" label="序号"></el-table-column>
          <el-table-column prop="fileName" label="文件名称" min-width="205" show-overflow-tooltip></el-table-column>
          <el-table-column v-if="uploadType === 'customs'" label="识别毛重(KG)" width="145" align="right">
            <template slot-scope="scope">{{ scope.row.recognizedGrossWeight == null ? '未识别' : scope.row.recognizedGrossWeight }}</template>
          </el-table-column>
          <el-table-column v-if="uploadType === 'quarantine'" label="识别检疫证日期" width="140">
            <template slot-scope="scope">{{ scope.row.recognizedQuarantineDate || '未识别' }}</template>
          </el-table-column>
          <el-table-column v-if="uploadType === 'quarantine'" label="确认检疫证日期" width="170">
            <template slot-scope="scope">
              <el-date-picker v-model="scope.row.confirmedQuarantineDate" type="date" value-format="yyyy-MM-dd"
                size="mini" style="width: 145px;" :disabled="loading"></el-date-picker>
            </template>
          </el-table-column>
          <el-table-column label="预览" width="86" align="center">
            <template slot-scope="scope">
              <el-button type="text" @click="previewSelectedFile(scope.row.file)">打开原件</el-button>
            </template>
          </el-table-column>
        </el-table>
        <el-form v-if="uploadType === 'customs'" class="archive-total" inline>
          <el-form-item label="确认总毛重(KG)">
            <el-input-number v-model="confirmedGrossWeight" :precision="3" :min="0" :controls="false"
              size="mini" :disabled="loading"></el-input-number>
          </el-form-item>
        </el-form>
      </div>

      <div v-if="!isArchiveUpload && resultData" class="result-box">
        <el-descriptions :column="2" border size="small">
          <el-descriptions-item label="识别类型">{{ resultData.docType || '-' }}</el-descriptions-item>
          <el-descriptions-item label="归档原件">{{ resultData.savedFilePath || '-' }}</el-descriptions-item>
          <template v-if="uploadType === 'packing'">
            <el-descriptions-item label="合同号">{{ ((resultData.packingDraft || {}).contractNo) || '-' }}</el-descriptions-item>
            <el-descriptions-item label="柜号">{{ ((resultData.packingDraft || {}).containerNo) || '-' }}</el-descriptions-item>
            <el-descriptions-item label="保质期天数">{{ ((resultData.packingDraft || {}).shelfLifeDays) || '-' }}</el-descriptions-item>
            <el-descriptions-item label="总箱数">{{ ((resultData.packingDraft || {}).totalBoxes) || '-' }}</el-descriptions-item>
            <el-descriptions-item label="总重量(KG)">{{ ((resultData.packingDraft || {}).totalWeight) || '-' }}</el-descriptions-item>
            <el-descriptions-item label="明细行数">{{ ((resultData.packingDraft || {}).itemList || []).length }}</el-descriptions-item>
          </template>
          <template v-else>
            <el-descriptions-item label="识别阶段">{{ ((resultData.orderDraft || {}).docStage) || '-' }}</el-descriptions-item>
            <el-descriptions-item label="合同号">{{ ((resultData.orderDraft || {}).contractNo) || '-' }}</el-descriptions-item>
            <el-descriptions-item label="柜号">{{ ((resultData.orderDraft || {}).containerNo) || '-' }}</el-descriptions-item>
            <el-descriptions-item label="客户/采购方">{{ ((resultData.orderDraft || {}).partnerName) || '-' }}</el-descriptions-item>
            <el-descriptions-item label="品牌方">{{ ((resultData.orderDraft || {}).brandName) || '-' }}</el-descriptions-item>
            <el-descriptions-item label="明细行数">{{ ((resultData.orderDraft || {}).itemList || []).length }}</el-descriptions-item>
          </template>
        </el-descriptions>
      </div>
    </div>
    <span slot="footer" class="dialog-footer">
      <el-button :disabled="isArchiveUpload && loading" @click="visible = false">取消</el-button>
      <el-button v-if="!isArchiveUpload" type="primary" :disabled="!resultData" @click="confirmHandle()">{{ editButtonText }}</el-button>
      <el-button v-else type="primary" :loading="loading" :disabled="!archiveRows.length"
        @click="confirmArchiveUpload()">{{ replaceMode ? '确认覆盖保存' : '确认保存' }}</el-button>
    </span>
  </el-dialog>
</template>

<script>
export default {
  props: {
    uploadType: {
      type: String,
      default: 'estimate'
    },
    orderId: {
      type: [Number, String],
      default: 0
    },
    confirmId: {
      type: [Number, String],
      default: 0
    },
    replaceMode: {
      type: Boolean,
      default: false
    }
  },
  data () {
    return {
      visible: false,
      loading: false,
      fileList: [],
      resultData: null,
      archiveRows: [],
      confirmedGrossWeight: undefined
    }
  },
  computed: {
    isArchiveUpload () {
      return this.uploadType === 'customs' || this.uploadType === 'quarantine'
    },
    allowMultipleFiles () {
      return this.uploadType === 'packing' || this.uploadType === 'customs' || this.uploadType === 'quarantine'
    },
    uploadLimit () {
      return this.allowMultipleFiles ? 20 : 1
    },
    dialogTitle () {
      if (this.uploadType === 'confirm') return '上传客户订单确认函'
      if (this.uploadType === 'packing') return this.replaceMode ? '重新上传装箱单' : '上传装箱单'
      if (this.uploadType === 'customs') return this.replaceMode ? '重新上传报关单' : '上传报关单'
      if (this.uploadType === 'quarantine') return this.replaceMode ? '重新上传检疫证明' : '上传检疫证明'
      return '上传预售销售单'
    },
    tipText () {
      if (this.uploadType === 'confirm') {
        return '上传客户订单确认函/付款通知书，识别后带入“客户订单确认函”页签，可人工核对修改。'
      }
      if (this.uploadType === 'packing') {
        if (this.replaceMode) {
          return '重新上传识别后将带入“装箱单”页签核对；点击保存会覆盖当前确认函原有装箱单、产品明细、生产日期明细及归档原件。'
        }
        return '可同时上传多张装箱单 PDF/图片，识别后带入“装箱单”页签，系统会合并提取总箱数、总重量、保质期和生产日期分布。'
      }
      if (this.uploadType === 'customs') {
        return this.replaceMode
          ? '重新上传后系统会识别毛重；请核对确认毛重，保存时将覆盖当前确认函原报关单及毛重结果。'
          : '上传报关单原件后，系统会先识别毛重；请核对确认毛重后再保存归档。'
      }
      if (this.uploadType === 'quarantine') {
        return this.replaceMode
          ? '重新上传后系统会识别检疫证日期；请核对确认日期，保存时将覆盖当前确认函原检疫证明及日期结果。'
          : '上传检疫证明原件，系统会识别检疫证日期；请核对确认日期后再保存归档。'
      }
      return '上传预售销售单 PDF，识别后带入“预售销售单”页签，用户修改后保存，原始记录会长期保留。'
    },
    actionButtonText () {
      if (this.uploadType === 'confirm') return '识别客户订单确认函'
      if (this.uploadType === 'packing') return this.replaceMode ? '重新识别装箱单' : '识别装箱单'
      if (this.uploadType === 'customs') return this.replaceMode ? '重新识别报关单' : '识别报关单'
      if (this.uploadType === 'quarantine') return this.replaceMode ? '重新识别检疫证明' : '识别检疫证明'
      return '识别预售销售单'
    },
    editButtonText () {
      return this.uploadType === 'packing' && this.replaceMode ? '带入覆盖编辑' : '带入编辑'
    },
    acceptTypes () {
      if (this.isArchiveUpload) {
        return '.jpg,.jpeg,.png,.jfif,.bmp,.pdf,.xls,.xlsx,.doc,.docx'
      }
      return '.jpg,.jpeg,.png,.jfif,.bmp,.pdf'
    },
    fileTip () {
      if (this.uploadType === 'confirm') {
        return '支持 JPG / PNG / JFIF / BMP / PDF，当前主要用于客户订单确认函与付款通知书。'
      }
      if (this.uploadType === 'packing') {
        return '支持 JPG / PNG / JFIF / BMP / PDF，可一次选择多张装箱单。'
      }
      if (this.uploadType === 'customs') {
        return '支持 JPG / PNG / JFIF / BMP / PDF / XLS / XLSX / DOC / DOCX，当前用于报关单归档和毛重识别。'
      }
      if (this.uploadType === 'quarantine') {
        return '支持 JPG / PNG / JFIF / BMP / PDF / XLS / XLSX / DOC / DOCX，当前用于检疫证明归档和检疫日期识别。'
      }
      return '支持 JPG / PNG / JFIF / BMP / PDF，当前主要用于预售销售单。'
    }
  },
  methods: {
    init () {
      this.visible = true
      this.loading = false
      this.fileList = []
      this.resultData = null
      this.archiveRows = []
      this.confirmedGrossWeight = undefined
    },
    beforeUpload (file) {
      const allow = this.isArchiveUpload
        ? /\.(jpg|jpeg|png|jfif|bmp|pdf|xls|xlsx|doc|docx)$/i.test(file.name)
        : /\.(jpg|jpeg|png|jfif|bmp|pdf)$/i.test(file.name)
      if (!allow) {
        this.$message.error(this.isArchiveUpload
          ? '仅支持 jpg/jpeg/png/jfif/bmp/pdf/xls/xlsx/doc/docx 文件'
          : '仅支持 jpg/jpeg/png/jfif/bmp/pdf 文件')
      }
      return allow
    },
    handleChange (file, fileList) {
      this.resultData = null
      this.archiveRows = []
      this.fileList = this.allowMultipleFiles ? fileList : fileList.slice(-1)
    },
    handleRemove (file, fileList) {
      this.resultData = null
      this.archiveRows = []
      this.fileList = fileList
    },
    submitUpload () {
      if (this.loading) return
      const files = this.fileList.map(item => item.raw || item).filter(Boolean)
      if (!files.length) {
        this.$message.error('请先选择文件')
        return
      }
      if (this.isArchiveUpload) {
        if (!files.every(file => this.beforeUpload(file))) return
        return this.recognizeArchiveFiles(files)
      }
      return this.recognizeRequest({ files })
    },
    async recognizeArchiveFiles (files) {
      this.loading = true
      this.archiveRows = []
      this.confirmedGrossWeight = undefined
      try {
        const rows = []
        for (const file of files) {
          const data = await this.archiveRequest('/erp/presale/recognize-' + this.uploadType, new FormData(), file)
          const attachment = data.attachment || {}
          rows.push({
            file,
            fileName: file.name,
            recognizedGrossWeight: attachment.recognizedGrossWeight,
            recognizedQuarantineDate: this.normalizeDateOnly(attachment.recognizedQuarantineDate),
            confirmedQuarantineDate: this.normalizeDateOnly(attachment.confirmedQuarantineDate)
          })
        }
        this.archiveRows = rows
        if (this.uploadType === 'customs') {
          const recognized = rows.filter(row => row.recognizedGrossWeight != null)
          if (recognized.length) {
            const total = recognized.reduce((sum, row) => sum + Number(row.recognizedGrossWeight), 0)
            this.confirmedGrossWeight = Number(total.toFixed(3))
          }
          if (recognized.length !== rows.length) this.$message.warning('部分报关单未识别到毛重，请核对并填写确认总毛重')
        } else if (rows.some(row => !row.confirmedQuarantineDate)) {
          this.$message.warning('部分检疫证未识别到日期，请逐份确认')
        }
      } catch (error) {
        this.$message.error(error.message || '识别失败，请检查文件或重试')
      } finally {
        this.loading = false
      }
    },
    async archiveRequest (url, formData, file) {
      if (file) formData.append('file', file)
      const { data } = await this.$http({
        url: this.$http.adornUrl(url),
        method: 'post',
        timeout: 1000 * 60 * 5,
        data: formData,
        headers: { 'Content-Type': 'multipart/form-data' }
      })
      if (!data || data.code !== 0) throw new Error((data && data.msg) || '证件处理失败')
      return data
    },
    previewSelectedFile (file) {
      const preview = window.open('', '_blank')
      if (!preview) {
        this.$message.error('请允许弹出窗口后重试')
        return
      }
      preview.opener = null
      const url = URL.createObjectURL(file)
      preview.location.replace(url)
      setTimeout(() => URL.revokeObjectURL(url), 60000)
    },
    handleRequest () {},
    recognizeRequest (option) {
      const files = option.files || (option.file ? [option.file] : [])
      if (!files.length) return
      this.loading = true
      const formData = new FormData()
      if (files.length === 1) {
        formData.append('file', files[0])
      } else {
        files.forEach(file => formData.append('files', file))
      }
      formData.append('orderTypeHint', this.uploadType === 'confirm' ? 'PURCHASE' : (this.uploadType === 'packing' ? 'PACKING' : 'SALE'))
      this.$http({
        url: this.$http.adornUrl('/erp/ocr/recognize'),
        method: 'post',
        timeout: 1000 * 60 * 5,
        data: formData,
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      }).then(({ data }) => {
        if (data && data.code === 0) {
          this.resultData = data.result
        } else {
          this.$message.error((data && data.msg) || '识别失败')
        }
        this.loading = false
      }).catch(() => {
        this.loading = false
        this.$message.error('识别失败，请检查文件或后端服务')
      })
    },
    confirmHandle () {
      this.$emit('recognized', this.resultData)
      this.visible = false
    },
    async confirmArchiveUpload () {
      if (this.loading || !this.archiveRows.length) return
      if (!this.orderId) {
        this.$message.error('请先保存预销售单后再上传附件')
        return
      }
      const customs = this.uploadType === 'customs'
      if (customs && !Number.isFinite(this.confirmedGrossWeight)) {
        this.$message.error('请填写确认总毛重')
        return
      }
      if (!customs && this.archiveRows.some(row => !row.confirmedQuarantineDate)) {
        this.$message.error('请逐份确认检疫证日期')
        return
      }
      const formData = new FormData()
      formData.append('presaleOrderId', this.orderId)
      if (this.confirmId) formData.append('confirmId', this.confirmId)
      formData.append('attachmentType', customs ? 'CUSTOMS' : 'QUARANTINE')
      formData.append('overwriteExisting', 'true')
      if (customs) formData.append('confirmedGrossWeight', this.confirmedGrossWeight)
      this.archiveRows.forEach(row => {
        formData.append('files', row.file)
        if (!customs) formData.append('confirmedQuarantineDates', row.confirmedQuarantineDate)
      })
      this.loading = true
      try {
        const { attachments } = await this.archiveRequest('/erp/presale/upload-attachment/batch', formData)
        if (!Array.isArray(attachments) || attachments.length !== this.archiveRows.length) {
          throw new Error('服务器返回的归档份数不符，请核对归档记录')
        }
        this.$message.success(`已归档 ${attachments.length} 份${customs ? '报关单' : '检疫证明'}`)
        this.$emit('uploaded', attachments)
        this.visible = false
      } catch (error) {
        this.$message.error(error.message || '归档失败，请重试')
      } finally {
        this.loading = false
      }
    },
    normalizeDateOnly (value) {
      if (!value) {
        return ''
      }
      if (typeof value === 'string') {
        return value.length >= 10 ? value.substring(0, 10) : value
      }
      const date = new Date(value)
      if (isNaN(date.getTime())) {
        return ''
      }
      const month = String(date.getMonth() + 1).padStart(2, '0')
      const day = String(date.getDate()).padStart(2, '0')
      return `${date.getFullYear()}-${month}-${day}`
    }
  }
}
</script>

<style scoped>
.presale-upload-dialog .upload-box {
  margin-top: 15px;
}

.presale-upload-dialog .action-bar {
  margin: 15px 0;
}

.presale-upload-dialog .result-box {
  margin-top: 10px;
}

.archive-total {
  margin-top: 12px;
}
</style>
