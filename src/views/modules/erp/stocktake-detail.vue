<template>
  <el-dialog :title="task && task.completedAt ? '盘库核对报告' : '盘库录入'" :visible.sync="visible"
    width="min(1320px, 96vw)" append-to-body :close-on-click-modal="false" :before-close="beforeClose">
    <div v-loading="busy" class="stocktake-detail">
      <template v-if="task">
        <div class="stocktake-meta">
          <span>盘点日期：<strong>{{ task.countDate }}</strong></span>
          <span>仓库：<strong>{{ task.warehouseName }}</strong></span>
          <span>货权：<strong>{{ task.ownershipName }}</strong></span>
          <span>库存快照：{{ task.snapshotAt }}</span>
          <span v-if="task.completedAt">完成时间：{{ task.completedAt }}</span>
        </div>
        <div class="stocktake-toolbar">
          <el-input v-model.trim="keyword" size="small" clearable placeholder="搜索产品、柜号、厂号" @input="page = 1"></el-input>
          <el-checkbox v-model="onlyDifferences" @change="page = 1">只看差异</el-checkbox>
          <span class="stocktake-count">明细 {{ rows.length }} 行，已保存差异 {{ differenceCount }} 行</span>
          <template v-if="editable">
            <el-button size="small" @click="download('/template', '冷库盘库录入模板.xlsx', true)">下载模板</el-button>
            <el-button size="small" @click="$refs.importFile.click()">导入覆盖</el-button>
            <el-button size="small" :disabled="hasChanges" @click="showAdd">新增冷库行</el-button>
            <input ref="importFile" type="file" accept=".xlsx" hidden @change="importFile">
          </template>
        </div>
        <p v-if="editable" class="stocktake-note">逐行填写冷库实盘箱数，没有库存请填 0。差异按已保存的箱数展示，不会调整 ERP 库存。</p>
        <p v-if="editable && hasIncompleteKeys" class="stocktake-note">ERP 快照中缺少产品编码、柜号或厂号的明细仍保留，请核对后直接手填这些行。</p>
        <p v-if="hasChanges" class="stocktake-note stocktake-warning">有未保存的实盘箱数，请先保存录入，再上传凭证或完成盘库。</p>
        <el-table :data="pageRows" border size="small" row-key="id" :max-height="480">
          <el-table-column prop="productCode" label="产品编码" width="112"></el-table-column>
          <el-table-column prop="productName" label="产品名称" min-width="140" show-overflow-tooltip></el-table-column>
          <el-table-column prop="containerNo" label="柜号" min-width="134" show-overflow-tooltip></el-table-column>
          <el-table-column prop="factoryNo" label="厂号" width="90" show-overflow-tooltip></el-table-column>
          <el-table-column prop="erpBoxes" label="ERP 在库箱数" width="124" align="right"></el-table-column>
          <el-table-column label="冷库实盘箱数" width="153" align="right">
            <template slot-scope="scope">
              <el-input v-if="editable" v-model.trim="scope.row.input" size="mini" maxlength="17" placeholder="请输入" inputmode="decimal"></el-input>
              <span v-else>{{ scope.row.actualBoxes }}</span>
            </template>
          </el-table-column>
          <el-table-column label="差额（实盘-ERP）" width="140" align="right">
            <template slot-scope="scope">
              <strong :class="{ 'stocktake-warning': different(scope.row) }">{{ scope.row.difference === null ? '—' : scope.row.difference }}</strong>
            </template>
          </el-table-column>
          <el-table-column v-if="editable" label="操作" width="76">
            <template slot-scope="scope">
              <el-button v-if="!scope.row.fromSnapshot" type="text" size="mini" :disabled="hasChanges" @click="removeLine(scope.row)">移除</el-button>
            </template>
          </el-table-column>
        </el-table>
        <el-pagination :current-page.sync="page" :page-size="20" :total="filteredRows.length" layout="total, prev, pager, next"></el-pagination>

        <div class="stocktake-files">
          <strong>冷库盘库凭证（{{ files.length }}）</strong>
          <el-button v-if="editable" size="small" :disabled="hasChanges" @click="$refs.evidence.click()">上传凭证</el-button>
          <input v-if="editable" ref="evidence" type="file" accept=".jpg,.jpeg,.png,.pdf,.xls,.xlsx" multiple hidden @change="uploadEvidence">
          <span v-if="!files.length" class="stocktake-note">暂未上传</span>
        </div>
        <div v-for="file in files" :key="file.id" class="stocktake-file">
          <span>{{ file.name }}</span>
          <el-button v-if="/\.(pdf|jpe?g|png)$/i.test(file.name)" type="text" size="small" @click="preview(file)">预览</el-button>
          <el-button type="text" size="small" @click="download(filePath(file), file.name)">下载</el-button>
          <el-button v-if="editable" type="text" size="small" :disabled="hasChanges" @click="removeFile(file)">移除</el-button>
        </div>
      </template>
    </div>
    <span slot="footer">
      <el-button size="small" :disabled="busy" @click="beforeClose(() => { visible = false })">关闭</el-button>
      <el-button v-if="editable" size="small" :disabled="busy || !hasChanges" @click="save">保存录入</el-button>
      <el-button v-if="canComplete" type="primary" size="small" :disabled="busy || hasChanges" @click="complete">完成盘库</el-button>
      <el-button v-if="task && task.completedAt && isAuth('erp:stocktake:export')" type="primary" size="small" :disabled="busy"
        @click="download(taskPath('/report'), '盘库核对报告-' + task.id + '.xlsx', true)">下载核对报告</el-button>
    </span>

    <el-dialog title="新增冷库行" :visible.sync="addVisible" width="min(500px, 94vw)" append-to-body :close-on-click-modal="false">
      <el-form label-width="110px" size="small" @submit.native.prevent="addLine">
        <el-form-item label="产品编码" required><el-input v-model.trim="newLine.productCode" maxlength="100"></el-input></el-form-item>
        <el-form-item label="柜号" required><el-input v-model.trim="newLine.containerNo" maxlength="100"></el-input></el-form-item>
        <el-form-item label="厂号" required><el-input v-model.trim="newLine.factoryNo" maxlength="100"></el-input></el-form-item>
        <el-form-item label="在库箱数（件）" required><el-input v-model.trim="newLine.boxes" inputmode="decimal" maxlength="17"></el-input></el-form-item>
      </el-form>
      <span slot="footer">
        <el-button size="small" @click="addVisible = false">取消</el-button>
        <el-button size="small" type="primary" :loading="busy" @click="addLine">保存</el-button>
      </span>
    </el-dialog>
    <el-dialog :title="previewName" :visible.sync="previewVisible" width="min(960px, 95vw)" append-to-body @closed="clearPreview">
      <img v-if="previewImage && previewUrl" :src="previewUrl" :alt="previewName" class="stocktake-preview-image">
      <iframe v-else-if="previewUrl" :src="previewUrl" :title="previewName" class="stocktake-preview-pdf"></iframe>
    </el-dialog>
  </el-dialog>
</template>

<script>
import { outboundBillErrorMessage, saveOutboundBill } from '@/utils/outbound-bill-download'
import { stocktakeRequest, validCount } from './stocktake-request'

export default {
  data () {
    return {
      visible: false,
      busy: false,
      id: '',
      task: null,
      rows: [],
      files: [],
      keyword: '',
      onlyDifferences: false,
      page: 1,
      addVisible: false,
      newLine: {},
      previewVisible: false,
      previewName: '',
      previewImage: false,
      previewUrl: ''
    }
  },
  computed: {
    editable () { return !!this.task && !this.task.completedAt && this.isAuth('erp:stocktake:edit') },
    canComplete () { return !!this.task && !this.task.completedAt && this.isAuth('erp:stocktake:complete') },
    changed () { return this.rows.filter(row => row.input !== (row.actualBoxes === null ? '' : row.actualBoxes)) },
    hasChanges () { return this.changed.length > 0 },
    hasIncompleteKeys () { return this.rows.some(row => !row.productCode || !row.containerNo || !row.factoryNo) },
    differenceCount () { return this.rows.filter(this.different).length },
    filteredRows () {
      const keyword = this.keyword.toLowerCase()
      return this.rows.filter(row => (!this.onlyDifferences || this.different(row)) &&
        (!keyword || [row.productCode, row.productName, row.containerNo, row.factoryNo].some(value => value.toLowerCase().includes(keyword))))
    },
    pageRows () { return this.filteredRows.slice((this.page - 1) * 20, this.page * 20) }
  },
  beforeDestroy () { this.clearPreview() },
  methods: {
    different (row) { return row.difference !== null && row.difference !== '0' },
    taskPath (suffix = '') { return '/' + this.id + suffix },
    filePath (file) { return this.taskPath('/files/' + file.id) },
    async open (id) {
      if (this.busy) return
      this.id = id
      this.rows = []
      this.task = null
      this.page = 1
      this.keyword = ''
      this.onlyDifferences = false
      this.visible = true
      await this.run(() => this.refresh(), () => { this.visible = false })
    },
    async refresh () {
      const { data } = await stocktakeRequest(this, this.taskPath())
      this.task = data.task
      this.rows = data.lines.map(row => ({ ...row, input: row.actualBoxes === null ? '' : row.actualBoxes }))
      this.files = data.files
      this.page = Math.min(this.page, Math.max(1, Math.ceil(this.filteredRows.length / 20)))
    },
    async run (work, onError) {
      if (this.busy) return
      this.busy = true
      try { await work() } catch (e) {
        this.$message.error(e.message)
        if (onError) onError()
      } finally { this.busy = false }
    },
    async ask (message, title) {
      try {
        await this.$confirm(message, title, { type: 'warning' })
        return true
      } catch (_) { return false }
    },
    async beforeClose (done) {
      if (this.busy) return
      if (!this.hasChanges || await this.ask('关闭后，未保存的实盘箱数会丢失。', '关闭盘库')) done()
    },
    async mutate (path, data, message, query = true) {
      await stocktakeRequest(this, this.taskPath(path), { method: 'post', data, params: query ? { revision: this.task.revision } : {} })
      await this.refresh()
      this.$message.success(message)
    },
    save () {
      const invalid = this.changed.find(row => row.input !== '' && !validCount(row.input))
      if (invalid) return this.$message.warning('请检查 ' + invalid.productCode + ' / ' + invalid.containerNo + ' 的箱数，最多 3 位小数')
      const updates = this.changed.map(row => ({ id: row.id, boxes: row.input }))
      this.run(() => this.mutate('/counts', { revision: this.task.revision, updates }, '实盘箱数已保存', false))
    },
    showAdd () {
      this.newLine = { productCode: '', containerNo: '', factoryNo: '', boxes: '' }
      this.addVisible = true
    },
    addLine () {
      const newLine = this.newLine
      if (!newLine.productCode || !newLine.containerNo || !newLine.factoryNo || !validCount(newLine.boxes)) {
        return this.$message.warning('请填写产品编码、柜号、厂号和有效箱数')
      }
      this.run(async () => {
        await this.mutate('/counts', { revision: this.task.revision, add: newLine }, '冷库明细已保存', false)
        this.addVisible = false
      })
    },
    async removeLine (line) {
      if (await this.ask('确定移除该冷库新增行？', '移除明细')) {
        await this.run(() => this.mutate('/counts/' + line.id + '/remove', null, '已移除冷库明细'))
      }
    },
    async importFile (event) {
      const file = event.target.files[0]
      event.target.value = ''
      if (!file || !await this.ask('本次文件会覆盖整单实盘箱数（含未保存的录入）。文件未包含的 ERP 行恢复为空，之前新增的冷库行会被替换。ERP 快照和凭证不变。', '导入覆盖')) return
      const form = new FormData()
      form.append('file', file)
      await this.run(() => this.mutate('/import', form, '已按文件覆盖实盘箱数'))
    },
    uploadEvidence (event) {
      const files = Array.from(event.target.files)
      event.target.value = ''
      if (!files.length) return
      const form = new FormData()
      files.forEach(file => form.append('files', file))
      this.run(() => this.mutate('/files', form, '冷库凭证已上传'))
    },
    async removeFile (file) {
      if (await this.ask('确定移除这份凭证？', '移除凭证')) {
        await this.run(() => this.mutate('/files/' + file.id + '/remove', null, '已移除凭证'))
      }
    },
    async complete () {
      const blanks = this.rows.filter(row => row.actualBoxes === null).length
      if (blanks) return this.$message.warning('还有 ' + blanks + ' 行未填写箱数，没有库存的请填写 0')
      if (!this.files.length) return this.$message.warning('完成前请上传至少一份冷库凭证')
      if (await this.ask('完成后只能查看凭证和下载报告，不能再修改。存在的差异会照常记录，不会调整实际库存。', '完成盘库')) {
        await this.run(async () => {
          await this.mutate('/complete', null, '盘库已完成')
          this.$emit('updated')
        })
      }
    },
    async blob (path, preview = false) {
      return this.$http({
        url: this.$http.adornUrl('/erp/stocktake' + path),
        method: 'get',
        params: this.$http.adornParams(preview ? { preview: true } : {}),
        responseType: 'blob'
      })
    },
    download (path, filename, workbook = false) {
      this.run(async () => {
        const response = await this.blob(path)
        if (workbook) return saveOutboundBill(response, filename)
        if (!/^application\/octet-stream/i.test(response.data.type)) throw new Error(await outboundBillErrorMessage(response))
        const url = URL.createObjectURL(response.data)
        const link = document.createElement('a')
        link.href = url
        link.download = filename
        document.body.appendChild(link)
        link.click()
        link.remove()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      })
    },
    preview (file) {
      this.run(async () => {
        const response = await this.blob(this.filePath(file), true)
        if (!/^(application\/pdf|image\/(jpeg|png))$/i.test(response.data.type)) {
          throw new Error(await outboundBillErrorMessage(response))
        }
        this.clearPreview()
        this.previewName = file.name
        this.previewImage = response.data.type.startsWith('image/')
        this.previewUrl = URL.createObjectURL(response.data)
        this.previewVisible = true
      })
    },
    clearPreview () {
      if (this.previewUrl) URL.revokeObjectURL(this.previewUrl)
      this.previewUrl = ''
    }
  }
}
</script>

<style scoped>
.stocktake-detail { max-height: 71vh; overflow: auto; }
.stocktake-meta, .stocktake-toolbar, .stocktake-files, .stocktake-file {
  display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px;
}
.stocktake-meta { background: #f2f8f8; padding: 10px 12px; margin-bottom: 12px; }
.stocktake-toolbar .el-input { width: 230px; }
.stocktake-toolbar .el-button + .el-button { margin-left: 0; }
.stocktake-count, .stocktake-note { color: #626e7b; font-size: 12px; }
.stocktake-note { margin: 8px 0; }
.stocktake-warning { color: #bd3a3a; }
.stocktake-files { margin: 15px 0 6px; }
.stocktake-file { overflow-wrap: anywhere; }
.el-pagination { margin-top: 8px; }
.stocktake-preview-image { display: block; margin: auto; max-width: 100%; max-height: 72vh; }
.stocktake-preview-pdf { width: 100%; height: 68vh; border: 0; }
</style>
