<template>
  <div class="mod-confirm-sku-invoice">
    <el-form :inline="true" size="small" @submit.native.prevent="search">
      <el-form-item label="资方">
        <el-select v-model="filters.funderId" clearable filterable placeholder="全部资方">
          <el-option v-for="f in funders" :key="f.id" :label="f.name" :value="String(f.id)"></el-option>
        </el-select>
      </el-form-item>
      <el-form-item label="确认函合同号"><el-input v-model.trim="filters.contractNo" clearable></el-input></el-form-item>
      <el-form-item label="产品编码"><el-input v-model.trim="filters.productCode" clearable></el-input></el-form-item>
      <el-form-item label="开票状态">
        <el-select v-model="filters.invoiceStatus" style="width:115px">
          <el-option label="全部" value=""></el-option><el-option label="未开票" value="0"></el-option><el-option label="已开票" value="1"></el-option>
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" native-type="submit">查询</el-button>
        <el-button @click="reset">重置</el-button>
        <el-button @click="lookup">按票号查登记</el-button>
      </el-form-item>
    </el-form>
    <p class="invoice-note">只显示首融货物已全部确认赎回或直接完成出库的 SKU。采购箱数、采购重量和采购金额沿用原采购口径。</p>
    <div v-if="canRegister" class="invoice-selection">
      <el-button type="primary" size="small" :disabled="!chosen.length" @click="openEditor()">登记发票（{{ chosen.length }}）</el-button>
      <span v-if="chosen.length">{{ chosen[0].funderName }} · 仅能合开同一首次资方的 SKU</span>
      <el-button v-if="chosen.length" type="text" @click="selected = {}">清空选择</el-button>
    </div>
    <el-table v-loading="loading" :data="rows" :row-key="rowKey" border size="small" max-height="560">
      <el-table-column v-if="canRegister" width="52" align="center">
        <template slot="header"><el-checkbox :value="pageSelected" :indeterminate="pagePartlySelected" :disabled="!selectable.length" @change="togglePage"></el-checkbox></template>
        <template slot-scope="s">
          <el-checkbox :value="!!selected[rowKey(s.row)]" :disabled="!canSelect(s.row)" @change="checked => toggle(s.row, checked)"></el-checkbox>
        </template>
      </el-table-column>
      <el-table-column prop="contractNo" label="确认函合同号" width="145"></el-table-column>
      <el-table-column prop="containerNo" label="柜号" min-width="137" show-overflow-tooltip></el-table-column>
      <el-table-column prop="productCode" label="产品编码" width="100"></el-table-column>
      <el-table-column prop="productName" label="产品名称" min-width="140" show-overflow-tooltip></el-table-column>
      <el-table-column prop="marketCirculationName" label="市场流通名称" min-width="140" show-overflow-tooltip></el-table-column>
      <el-table-column prop="purchasePrice" label="采购价" width="112" align="right"></el-table-column>
      <el-table-column prop="boxes" label="采购箱数" width="95" align="right"></el-table-column>
      <el-table-column prop="weight" label="采购重量（KG）" width="125" align="right"></el-table-column>
      <el-table-column prop="actualOutboundWeight" label="实际出库重量（KG）" width="146" align="right">
        <template slot-scope="s">{{ s.row.actualOutboundWeight == null ? '待核对' : s.row.actualOutboundWeight }}</template>
      </el-table-column>
      <el-table-column prop="redemptionWeight" label="赎回重量（KG）" width="125" align="right">
        <template slot-scope="s">{{ s.row.redemptionWeight == null ? '待核对' : s.row.redemptionWeight }}</template>
      </el-table-column>
      <el-table-column prop="weightDifference" label="差异重量（KG）" width="135" align="right">
        <template slot="header">
          <el-tooltip content="差异重量 = 首融实际出库重量 + 已确认首融赎回重量 − 采购重量" placement="top">
            <span>差异重量（KG） <i class="el-icon-info" aria-hidden="true"></i></span>
          </el-tooltip>
        </template>
      </el-table-column>
      <el-table-column label="采购金额（元）" width="130" align="right"><template slot-scope="s">{{ moneyText(s.row.purchaseAmount) }}</template></el-table-column>
      <el-table-column label="发票状态" width="100">
        <template slot-scope="s">
          <el-button v-if="s.row.invoiceId" size="small" type="text" @click="$refs.invoice.open(s.row.invoiceId)">已开票</el-button>
          <span v-else>未开票</span>
        </template>
      </el-table-column>
      <el-table-column v-if="canRegister" label="操作" width="100" fixed="right">
        <template slot-scope="s">
          <el-button v-if="!s.row.invoiceId" size="small" type="text" @click="openEditor(s.row)">登记发票</el-button>
        </template>
      </el-table-column>
    </el-table>
    <el-pagination :current-page="page" :page-size="limit" :page-sizes="[20, 50, 100]" :total="total"
      layout="total, sizes, prev, pager, next" @current-change="changePage" @size-change="changeLimit"></el-pagination>

    <el-dialog title="登记确认函发票" :visible.sync="editorVisible" width="min(940px, 95vw)" append-to-body
      :close-on-click-modal="false" :show-close="!busy" :close-on-press-escape="!busy">
      <div v-if="editor" v-loading="busy">
        <p>首次资方：<strong>{{ editor.funderName }}</strong>。不同发票号码分别登记，本次只填含税金额。</p>
        <input ref="attachments" type="file" accept=".pdf,.png,.jpg,.jpeg" multiple hidden @change="attach">
        <el-button size="small" type="primary" plain @click="$refs.attachments.click()">添加发票附件</el-button>
        <p class="invoice-note">最多 10 个附件，总大小不超过 80MB。识别结果请与原件核对，也可以手工填写。</p>
        <div v-for="(file, index) in editor.files" :key="index" class="invoice-attachment">
          <span>{{ file.name }}</span><el-button type="text" @click="recognize(file)">识别</el-button>
          <el-button type="text" @click="removeFile(index)">移除</el-button>
        </div>
        <el-alert v-if="editor.conflictingFiles" :title="editor.conflictingFiles" type="error" :closable="false"></el-alert>
        <el-form inline size="small" label-position="top">
          <el-form-item label="发票号码"><el-input v-model.trim="editor.invoiceNo" maxlength="40"></el-input></el-form-item>
          <el-form-item label="整票含税金额（元）"><el-input v-model.trim="editor.grossAmount" maxlength="19" @input="syncSingle"></el-input></el-form-item>
        </el-form>
        <el-table :data="editor.allocations" border size="small" max-height="505">
          <el-table-column prop="contractNo" label="确认函合同号" min-width="145"></el-table-column>
          <el-table-column prop="productCode" label="产品编码" width="100"></el-table-column>
          <el-table-column prop="marketCirculationName" label="市场流通名称" min-width="145" show-overflow-tooltip></el-table-column>
          <el-table-column label="采购金额（元）" width="130" align="right"><template slot-scope="s">{{ moneyText(s.row.purchaseAmount) }}</template></el-table-column>
          <el-table-column label="含税分摊金额（元）" width="190">
            <template slot-scope="s"><el-input v-model.trim="s.row.grossAmount" size="mini" maxlength="19" :disabled="editor.allocations.length === 1"></el-input></template>
          </el-table-column>
        </el-table>
        <p>待分摊金额：<strong>{{ remaining }}</strong> 元</p>
      </div>
      <span slot="footer">
        <el-button size="small" :disabled="busy" @click="editorVisible = false">取消</el-button>
        <el-button type="primary" size="small" :disabled="busy" @click="save">确认登记</el-button>
      </span>
    </el-dialog>
    <confirm-sku-invoice-detail ref="invoice" :can-delete="canDelete" @changed="load"></confirm-sku-invoice-detail>
  </div>
</template>

<script>
import Big from 'big.js'
import ConfirmSkuInvoiceDetail from './confirm-sku-invoice-detail'

const filters = () => ({ funderId: '', contractNo: '', productCode: '', invoiceStatus: '' })
const amount = raw => /^\d{1,16}(\.\d{1,2})?$/.test(String(raw)) ? new Big(raw) : null
const mb = 1024 * 1024
export default {
  components: { ConfirmSkuInvoiceDetail },
  data () {
    return { filters: filters(),
      applied: filters(),
      rows: [],
      funders: [],
      selected: {},
      page: 1,
      limit: 20,
      total: 0,
      loading: false,
      querySequence: 0,
      busy: false,
      editorVisible: false,
      editor: null }
  },
  computed: {
    canRegister () { return this.isAuth('erp:confirmsku-invoice:register') && !this.dataScopeReadonly },
    canDelete () { return this.isAuth('erp:confirmsku-invoice:delete') && !this.dataScopeReadonly },
    chosen () { return Object.values(this.selected) },
    selectable () { return this.rows.filter(this.canSelect) },
    pageSelected () { return this.selectable.length > 0 && this.selectable.every(row => this.selected[this.rowKey(row)]) },
    pagePartlySelected () { return !this.pageSelected && this.selectable.some(row => this.selected[this.rowKey(row)]) },
    remaining () {
      if (!this.editor) return '—'
      const total = amount(this.editor.grossAmount)
      return total ? this.editor.allocations.reduce((value, a) => value.minus(amount(a.grossAmount) || 0), total).toFixed(2) : '—'
    }
  },
  created () {
    this.request('/funders').then(data => { this.funders = data.list || [] }).catch(e => this.$message.error(e.message))
    this.load()
  },
  methods: {
    async request (path, params, data) {
      const { data: response } = await this.$http({ url: this.$http.adornUrl('/erp/confirm-sku-invoice' + path),
        method: data ? 'post' : 'get',
        params: this.$http.adornParams(params),
        data,
        timeout: 60000 })
      if (!response || response.code !== 0) throw new Error((response && response.msg) || '发票操作失败')
      return response
    },
    async load () {
      const seq = ++this.querySequence
      this.loading = true
      try {
        const { page } = await this.request('/list', { ...this.applied, page: this.page, limit: this.limit })
        if (seq !== this.querySequence) return
        this.total = page.totalCount
        this.rows = page.list || []
        this.rows.filter(r => r.invoiceId).forEach(r => this.$delete(this.selected, this.rowKey(r)))
      } catch (e) {
        if (seq === this.querySequence) this.$message.error(e.message)
      } finally { if (seq === this.querySequence) this.loading = false }
    },
    search () { this.applied = { ...this.filters }; this.page = 1; this.load() },
    reset () { this.filters = filters(); this.selected = {}; this.search() },
    changePage (value) { this.page = value; this.load() },
    changeLimit (value) { this.limit = value; this.page = 1; this.load() },
    rowKey (row) { return `${row.confirmId}/${row.productCode}` },
    moneyText (value) { return value == null ? '' : new Big(value).toFixed(2) },
    canSelect (row) { return !row.invoiceId && (!this.chosen.length || this.chosen[0].funderId === row.funderId) },
    toggle (row, checked) {
      const key = this.rowKey(row)
      if (!checked) this.$delete(this.selected, key)
      else if (this.canSelect(row) && !this.selected[key]) {
        if (this.chosen.length >= 100) return this.$message.warning('一张发票最多登记 100 条 SKU')
        this.$set(this.selected, key, row)
      }
    },
    togglePage (checked) {
      const funder = (this.chosen[0] || this.selectable[0] || {}).funderId
      this.selectable.filter(r => r.funderId === funder).forEach(r => this.toggle(r, checked))
    },
    openEditor (row) {
      const rows = row ? [row] : this.chosen
      if (!this.canRegister || this.busy || !rows.length || rows.some(item => item.invoiceId)) return
      this.editor = { funderName: rows[0].funderName,
        invoiceNo: '',
        grossAmount: '',
        files: [],
        conflictingFiles: '',
        recognized: [],
        allocations: rows.map(r => ({ ...r, grossAmount: '' })) }
      this.editorVisible = true
    },
    syncSingle () {
      if (this.editor.allocations.length === 1) this.editor.allocations[0].grossAmount = this.editor.grossAmount
    },
    async attach (event) {
      const incoming = Array.from(event.target.files || [])
      event.target.value = ''
      if (!incoming.length) return
      const files = [...this.editor.files, ...incoming]
      if (files.length > 10 || files.some(f => f.size > 20 * mb) || files.reduce((sum, f) => sum + f.size, 0) > 80 * mb) {
        return this.$message.warning('最多 10 个附件，单个不超过 20MB，合计不超过 80MB')
      }
      if (files.some(f => !/\.(pdf|png|jpe?g)$/i.test(f.name))) return this.$message.warning('只支持 PDF、JPG、PNG')
      this.editor.files = files
      await this.run(async () => {
        for (const file of incoming) await this.recognizeFile(file)
      })
    },
    recognize (file) { this.run(() => this.recognizeFile(file)) },
    async recognizeFile (file) {
      const body = new FormData()
      body.append('file', file)
      const { recognition } = await this.request('/recognize', {}, body)
      const record = { file, number: String(recognition.invoiceNo || '').trim() }
      this.editor.recognized = [...this.editor.recognized.filter(item => item.file !== file), record]
      if (record.number && !this.editor.invoiceNo) this.editor.invoiceNo = record.number
      if (recognition.grossAmount != null && !this.editor.grossAmount) {
        this.editor.grossAmount = String(recognition.grossAmount)
        this.syncSingle()
      }
      this.checkFiles()
      if (!recognition.recognized && recognition.grossAmount == null) this.$message.warning(`${file.name} 未识别到金额，请按原件填写`)
    },
    checkFiles () {
      const numbers = new Set(this.editor.recognized.filter(r => r.number && this.editor.files.includes(r.file)).map(r => r.number))
      this.editor.conflictingFiles = numbers.size > 1 ? '附件识别出多个发票号码，请核对后分开登记。' : ''
    },
    removeFile (index) {
      this.editor.files.splice(index, 1)
      this.checkFiles()
    },
    save () {
      this.checkFiles()
      if (this.editor.conflictingFiles) return
      this.syncSingle()
      const value = amount(this.editor.grossAmount)
      if (!this.editor.invoiceNo || !value || !value.gt(0) || !this.editor.files.length) {
        return this.$message.warning('请填写发票号码、正数含税金额并上传发票附件')
      }
      if (this.editor.allocations.some(a => !amount(a.grossAmount)) || this.remaining !== '0.00') {
        return this.$message.warning('请一次分完，分摊合计必须等于整票含税金额')
      }
      this.run(async () => {
        const body = new FormData()
        this.editor.files.forEach(file => body.append('files', file))
        body.append('payload', JSON.stringify({ invoiceNo: this.editor.invoiceNo,
          grossAmount: this.editor.grossAmount,
          allocations: this.editor.allocations.map(({ confirmId, productCode, grossAmount }) => ({ confirmId, productCode, grossAmount })) }))
        await this.request('/save', {}, body)
        this.editor.allocations.forEach(row => this.$delete(this.selected, this.rowKey(row)))
        this.editorVisible = false
        this.$message.success('发票已登记')
        this.load()
      })
    },
    async lookup () {
      try {
        const { value } = await this.$prompt('请输入完整发票号码', '查找开票登记', { inputValidator: v => !!String(v || '').trim() })
        this.$refs.invoice.open('', '', value.trim())
      } catch (_) {}
    },
    async run (work) {
      if (this.busy) return
      this.busy = true
      try { await work() } catch (e) { this.$message.error(e.message) } finally { this.busy = false }
    }
  }
}
</script>

<style scoped>
.invoice-note { color: #606d7e; }
.invoice-selection, .invoice-attachment { display: flex; align-items: center; gap: 12px; margin: 8px 0; }
.el-pagination { margin-top: 12px; }
</style>
