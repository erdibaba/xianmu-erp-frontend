
<template>
  <section class="bulk-fee">
    <div class="bulk-fee-toolbar">
      <el-button size="small" @click="$emit('back')">返回资方对账</el-button>
      <strong>批量对账</strong>
    </div>
    <el-tabs v-model="stage" @tab-click="search">
      <el-tab-pane label="匹配对账" name="0"></el-tab-pane>
      <el-tab-pane label="确认对账" name="1"></el-tab-pane>
      <el-tab-pane label="财务打款" name="2"></el-tab-pane>
    </el-tabs>

    <el-form inline size="small" @submit.native.prevent="search">
      <el-form-item label="资方">
        <el-select v-model="funder" placeholder="请选择资方" @change="search">
          <el-option :label="wind" :value="wind"></el-option>
        </el-select>
      </el-form-item>
      <el-form-item label="货权"><el-input v-model="ownership" clearable @keyup.enter.native="search"></el-input></el-form-item>
      <el-form-item v-if="stage === '0'" label="对账状态">
        <el-select v-model="bulkMatchStatus" style="width:115px" @change="search">
          <el-option label="全部" value="ALL"></el-option>
          <el-option label="待对账" value="PENDING"></el-option>
          <el-option label="已对账" value="COMPLETED"></el-option>
        </el-select>
      </el-form-item>
      <el-form-item label="出库日期">
        <el-date-picker v-model="dates" type="daterange" value-format="yyyy-MM-dd"
          range-separator="至" start-placeholder="开始日期" end-placeholder="结束日期"></el-date-picker>
      </el-form-item>
      <el-form-item><el-input v-model="keyword" clearable placeholder="批次号/销售单号/确认函/资方销售订单合同号" @keyup.enter.native="search"></el-input></el-form-item>
      <el-form-item><el-button type="primary" native-type="submit">查询</el-button></el-form-item>
    </el-form>

    <div class="bulk-fee-toolbar">
      <el-button size="small" :disabled="!rows.length || busy" @click="togglePage(!allOnPage)">{{ allOnPage ? '取消本页' : '全选本页' }}</el-button>
      <el-button size="small" :disabled="!funder || busy || total === 0" @click="selectAll">全选查询结果</el-button>
      <el-button size="small" :disabled="!count || busy" @click="clearSelection">清空选择</el-button>
      <span>已选 {{ count }} 批<span v-if="stage === '0' && completedSelected">（{{ completedSelected }} 批已对账，仅核对）</span></span>
      <el-button v-if="stage === '1'" type="primary" size="small" :disabled="!count || busy" @click="confirmSaved">批量确认核对</el-button>
      <el-button v-if="stage === '2'" type="primary" size="small" :disabled="!count || busy" @click="openPayment">新增打款凭证</el-button>
    </div>
    <el-table v-loading="busy" :data="rows" border stripe size="small" height="420">
      <el-table-column label="选择" width="60" align="center">
        <template slot-scope="scope"><el-checkbox :value="!!selected[keyFor(scope.row)]" :disabled="busy" @change="toggle(scope.row, $event)"></el-checkbox></template>
      </el-table-column>
      <el-table-column prop="batchNo" label="出库批次号" min-width="145"></el-table-column>
      <el-table-column prop="outboundDate" label="出库批次日期" width="120"></el-table-column>
      <el-table-column prop="saleOrderNo" label="销售单号" width="155" show-overflow-tooltip></el-table-column>
      <el-table-column prop="confirmContractNos" label="确认函合同号" min-width="170" show-overflow-tooltip></el-table-column>
      <el-table-column prop="ownershipName" label="货权" min-width="170" show-overflow-tooltip></el-table-column>
      <el-table-column prop="settlementDate" label="原结算日" width="115" v-if="stage === '0'"></el-table-column>
      <el-table-column v-else prop="settlementDate" label="结算日" width="115"></el-table-column>
      <el-table-column label="对账状态" width="116">
        <template slot-scope="scope">
          <el-tag v-if="stage === '0' && completed(scope.row)" type="info" size="small">已对账</el-tag>
          <span v-else>{{ scope.row.workflowStatusName }}</span>
        </template>
      </el-table-column>
      <el-table-column prop="funderSaleContractNos" label="资方销售订单合同号" min-width="210" show-overflow-tooltip></el-table-column>
    </el-table>
    <el-pagination :current-page="page" :page-size="20" :total="total" layout="total, prev, pager, next" @current-change="loadPage"></el-pagination>

    <template v-if="stage === '0'">
      <div class="bulk-fee-toolbar bulk-fee-actions">
        <el-date-picker v-model="settlementDate" type="date" value-format="yyyy-MM-dd" size="small" placeholder="请选择结算日期" @change="clearPreview"></el-date-picker>
        <el-button size="small" :disabled="!funder || busy" @click="downloadTemplate">下载风行模板</el-button>
        <el-upload action="" :show-file-list="false" :auto-upload="false" accept=".xlsx" :on-change="selectExcel">
          <el-button size="small" :disabled="busy">导入 Excel</el-button>
        </el-upload>
        <span v-if="excel">{{ excel.name }}</span>
        <el-button type="primary" size="small" :disabled="!canPreview || busy" @click="runPreview">开始核对</el-button>
        <el-button v-if="preview" size="small" :loading="exportingSplit" :disabled="busy || bindingsDirty || !canPreview" @click="exportSplit">
          下载按批次拆分
        </el-button>
      </div>
      <div v-if="preview">
        <div class="bulk-fee-toolbar">
          <span>Excel 原表 ¥{{ amount(preview.excelTotal) }}</span>
          <span>已归集 ¥{{ amount(Number(preview.excelTotal) - Number(preview.pendingExcel)) }}</span>
          <span>待分摊或匹配 ¥{{ amount(preview.pendingExcel) }}</span>
          <span>通过 {{ passIds.length }} 批</span>
          <span v-if="completedSelected">已对账，仅核对 {{ completedMatched }} / {{ completedSelected }} 批一致</span>
          <el-button v-if="contractPendingCount || bindingsDirty" type="text" @click="resultTab = 'goods'">合同号归属待确认 {{ contractPendingCount }} 批</el-button>
          <el-button v-if="bindingsDirty" type="primary" size="mini" :disabled="busy" @click="runPreview">重新核对合同号归属</el-button>
        </div>
        <el-tabs v-model="resultTab">
          <el-tab-pane label="批次预览" name="batches">
            <div class="bulk-fee-toolbar">
              <el-button size="small" :disabled="!passIds.length || bindingsDirty" @click="saveIds = passIds.slice()">勾选全部通过批次</el-button>
              <el-upload action="" :show-file-list="false" :auto-upload="false" :on-change="selectStatement">
                <el-button size="small">选择资方计算单</el-button>
              </el-upload>
              <span v-if="statement">{{ statement.name }}</span>
              <el-button type="primary" size="small" :disabled="!statement || !saveIds.length || busy || bindingsDirty" @click="save">批量保存（{{ saveIds.length }}）</el-button>
            </div>
            <el-table :data="batchResults" border stripe size="small" max-height="490">
              <el-table-column width="52" align="center">
                <template slot-scope="scope"><el-checkbox :value="saveIds.indexOf(scope.row.batchId) >= 0" :disabled="scope.row.completed || !scope.row.passed || scope.row.contractBindingRequired || bindingsDirty || busy" @change="toggleSave(scope.row.batchId, $event)"></el-checkbox></template>
              </el-table-column>
              <el-table-column prop="batchNo" label="出库批次号" width="150"></el-table-column>
              <el-table-column prop="outboundDate" label="出库日期" width="120"></el-table-column>
              <el-table-column label="对账状态" width="100"><template slot-scope="scope">{{ scope.row.completed ? '已对账' : '待对账' }}</template></el-table-column>
              <el-table-column label="Excel 已归集金额" width="145" align="right"><template slot-scope="scope">{{ amount(scope.row.excelAmount) }}</template></el-table-column>
              <el-table-column label="ERP 核对金额" width="135" align="right"><template slot-scope="scope">{{ amount(scope.row.erpAmount) }}</template></el-table-column>
              <el-table-column label="整批差额" width="120" align="right"><template slot-scope="scope">{{ scope.row.matched || scope.row.passed ? '0.00' : '见货品核对' }}</template></el-table-column>
              <el-table-column prop="status" label="核对结果" min-width="210"></el-table-column>
              <el-table-column label="资方销售订单合同号" min-width="210" show-overflow-tooltip>
                <template slot-scope="scope">{{ contractText(scope.row.funderSaleContractNos) }}</template>
              </el-table-column>
            </el-table>
          </el-tab-pane>
          <el-tab-pane label="货品核对" name="goods">
            <el-checkbox v-model="differencesOnly">只看待核对</el-checkbox>
            <el-alert v-if="contractPendingCount || bindingsDirty" type="warning" :closable="false" title="同组货品涉及不同外部合同号时，请在最后一列确认各出库批次的对应合同号，再点击重新核对；其他已通过批次可单独保存。"></el-alert>
            <el-table :data="goods" border stripe size="small" max-height="540">
              <el-table-column type="expand">
                <template slot-scope="scope">
                  <el-table :data="scope.row.details" border size="mini">
                    <el-table-column prop="batchNo" label="出库批次号" width="150" show-overflow-tooltip></el-table-column>
                    <el-table-column label="对账状态" width="95"><template slot-scope="item">{{ item.row.completed ? '已对账' : '待对账' }}</template></el-table-column>
                    <el-table-column prop="contract" label="ERP 确认函" min-width="180"></el-table-column>
                    <el-table-column prop="factory" label="ERP 厂号" width="90"></el-table-column>
                    <el-table-column prop="boxes" label="结算箱数" width="105"></el-table-column>
                    <el-table-column prop="weight" label="计费重量 KG" width="150"></el-table-column>
                    <el-table-column label="ERP 应付金额" width="130" align="right"><template slot-scope="item">{{ amount(item.row.amount) }}</template></el-table-column>
                  </el-table>
                </template>
              </el-table-column>
              <el-table-column label="Excel 行" width="90"><template slot-scope="scope">{{ scope.row.rows.join('、') }}</template></el-table-column>
              <el-table-column prop="contract" label="外商合同号" width="155" show-overflow-tooltip></el-table-column>
              <el-table-column label="涉及出库批次号" min-width="185" show-overflow-tooltip><template slot-scope="scope">{{ involvedBatchNos(scope.row.details) }}</template></el-table-column>
              <el-table-column prop="container" label="柜号" width="126"></el-table-column>
              <el-table-column prop="factory" label="厂号" width="85"></el-table-column>
              <el-table-column prop="sku" label="小编码" width="90"></el-table-column>
              <el-table-column label="箱数 Excel / ERP" width="130"><template slot-scope="scope">{{ scope.row.excelBoxes }} / {{ scope.row.details.length ? scope.row.erpBoxes : '—' }}</template></el-table-column>
              <el-table-column label="重量 KG Excel / ERP" width="170"><template slot-scope="scope">{{ Number(scope.row.excelWeight).toFixed(3) }} / {{ scope.row.details.length ? Number(scope.row.erpWeight).toFixed(3) : '—' }}</template></el-table-column>
              <el-table-column label="Excel 应回款" width="125" align="right"><template slot-scope="scope">{{ amount(scope.row.excelAmount) }}</template></el-table-column>
              <el-table-column label="ERP 应付" width="110" align="right"><template slot-scope="scope">{{ scope.row.details.length ? amount(scope.row.erpAmount) : '—' }}</template></el-table-column>
              <el-table-column label="差额 ERP－Excel" width="140" align="right"><template slot-scope="scope">{{ scope.row.details.length && scope.row.erpAmount != null ? amount(cents(scope.row.erpAmount - scope.row.excelAmount) / 100) : '—' }}</template></el-table-column>
              <el-table-column prop="status" label="结果" width="190"></el-table-column>
              <el-table-column label="确认匹配厂号" width="160">
                <template slot-scope="scope">
                  <el-select v-if="scope.row.factoryOptions.length" size="mini" :value="overrides[scope.row.rows[0]]"
                    placeholder="请选择" @change="setFactory(scope.row.rows[0], $event)">
                    <el-option v-for="factory in scope.row.factoryOptions" :key="factory" :label="factory" :value="factory"></el-option>
                  </el-select>
                  <span v-else-if="scope.row.resolvedFactory">{{ scope.row.resolvedFactory }}
                    <el-button type="text" size="mini" @click="setFactory(scope.row.rows[0], '')">撤销</el-button>
                  </span>
                </template>
              </el-table-column>
              <el-table-column label="资方销售订单合同号" min-width="310">
                <template slot-scope="scope">
                  <div>{{ contractText(scope.row.saleContracts) }}</div>
                  <div v-if="scope.row.contractBindingRequired" class="contract-binding-options">
                    <div v-for="source in scope.row.contractSources" :key="source.saleContractNo" class="contract-source">
                      {{ source.saleContractNo || '原表无合同号' }}（Excel行 {{ source.rows.join('、') }}）：{{ source.boxes }}箱 / {{ Number(source.weight).toFixed(3) }}KG / ¥{{ amount(source.amount) }}
                    </div>
                    <div v-if="(scope.row.unassignedSaleContracts || []).length" class="contract-source contract-warning">未分配：{{ contractText(scope.row.unassignedSaleContracts) }}</div>
                    <div v-for="batch in bindingBatches(scope.row.details)" :key="batch.batchId" class="contract-binding-row">
                      <span>{{ batch.batchNo }}{{ batch.completed ? '（已对账，仅核对）' : '' }}</span>
                      <el-select multiple size="mini" collapse-tags :disabled="busy" :value="bindingValue(scope.row, batch.batchId)" placeholder="确认对应合同号"
                        @change="setContractBinding(scope.row, batch.batchId, $event)">
                        <el-option v-for="contract in scope.row.saleContracts" :key="contract" :label="contract" :value="contract"></el-option>
                        <el-option v-if="scope.row.hasBlankSaleContract" label="原表无合同号" value=""></el-option>
                      </el-select>
                    </div>
                  </div>
                </template>
              </el-table-column>
            </el-table>
          </el-tab-pane>
        </el-tabs>
      </div>
    </template>

    <el-dialog title="批量财务打款" :visible.sync="paymentVisible" width="92%" top="4vh" :close-on-click-modal="false">
      <el-form inline size="small">
        <el-form-item label="银行凭证">
          <el-upload action="" :show-file-list="false" :http-request="uploadVoucher">
            <el-button :loading="uploading">上传并识别</el-button>
          </el-upload>
          <span v-if="voucher.fileName">{{ voucher.fileName }}</span>
        </el-form-item>
        <el-form-item label="确认金额">
          <el-input-number v-model="voucher.confirmedAmount" :min="0" :precision="2" :controls="false"></el-input-number>
        </el-form-item>
        <el-form-item label="实际打款日期"><el-date-picker v-model="voucher.paymentDate" type="date" value-format="yyyy-MM-dd"></el-date-picker></el-form-item>
        <el-form-item label="银行"><voucher-bank-select v-model="voucher.bankCode" :bank-name="voucher.bankName"></voucher-bank-select></el-form-item>
        <el-form-item label="流水号"><el-input v-model="voucher.bankSerialNo" maxlength="128"></el-input></el-form-item>
      </el-form>
      <el-table :data="paymentRows" border stripe size="small" max-height="500">
        <el-table-column type="expand">
          <template slot-scope="scope">
            <el-table :data="scope.row.allocations" border size="mini">
              <el-table-column prop="confirmContractNo" label="确认函合同号" width="155" show-overflow-tooltip></el-table-column>
              <el-table-column label="剩余应付" width="125"><template slot-scope="item">{{ amount(item.row.remainingPaymentAmount) }}</template></el-table-column>
              <el-table-column label="本次分摊" width="155"><template slot-scope="item"><el-input-number v-model="item.row.paymentAmount" size="mini" :min="0" :max="Number(item.row.remainingPaymentAmount)" :precision="2" :controls="false" @change="applyPayment(item.row)"></el-input-number></template></el-table-column>
              <el-table-column label="本次还本" width="155"><template slot-scope="item"><el-input-number v-model="item.row.principalAmount" :disabled="item.row.expectedDepositAmount != null" size="mini" :min="0" :precision="2" :controls="false" @change="syncFee(item.row)"></el-input-number></template></el-table-column>
              <el-table-column label="保证金抵扣" width="125"><template slot-scope="item">{{ amount(item.row.depositAmount) }}</template></el-table-column>
              <el-table-column label="费用/抵扣" width="125"><template slot-scope="item">{{ amount(item.row.feeAmount) }}</template></el-table-column>
            </el-table>
          </template>
        </el-table-column>
        <el-table-column prop="batchNo" label="出库批次号" width="150" show-overflow-tooltip></el-table-column>
        <el-table-column label="应付金额" width="120"><template slot-scope="scope">{{ amount(scope.row.expected) }}</template></el-table-column>
        <el-table-column label="已付金额" width="120"><template slot-scope="scope">{{ amount(scope.row.paid) }}</template></el-table-column>
        <el-table-column label="剩余应付" width="120"><template slot-scope="scope">{{ amount(scope.row.remaining) }}</template></el-table-column>
        <el-table-column label="本次确认金额" width="170"><template slot-scope="scope"><el-input-number :value="batchPayment(scope.row)" size="small" :min="0" :max="scope.row.remaining" :precision="2" :controls="false" @change="allocateBatch(scope.row, $event)"></el-input-number></template></el-table-column>
        <el-table-column label="打款后剩余" width="120"><template slot-scope="scope">{{ amount(scope.row.remaining - batchPayment(scope.row)) }}</template></el-table-column>
      </el-table>
      <div class="bulk-fee-actions">分摊合计 ¥{{ amount(paymentTotal / 100) }}　与凭证差额 ¥{{ amount((paymentTotal - cents(voucher.confirmedAmount)) / 100) }}</div>
      <div slot="footer">
        <el-button :disabled="busy" @click="paymentVisible = false">关闭</el-button>
        <el-button type="primary" :loading="busy" :disabled="!readyToPay" @click="pay">确认财务打款</el-button>
      </div>
    </el-dialog>
  </section>
</template>

<script>
import VoucherBankSelect from '@/components/voucher-bank-select'
import { saveOutboundBill as saveExcelDownload } from '@/utils/outbound-bill-download'
import { secondaryAllocation } from '@/utils/secondary-settlement'

const root = '/erp/funder-finance/fee-reconciliation'
const wind = '广州风行商贸有限公司'
const blankVoucher = () => ({ confirmedAmount: 0, recognizedAmount: 0, paymentDate: '', bankCode: '', bankName: '', bankSerialNo: '', filePath: '', fileName: '' })
const cents = value => Math.round(Number(value || 0) * 100)

export default {
  components: { VoucherBankSelect },
  props: { filters: Object },
  data () {
    return {
      wind,
      funder: '',
      stage: '0',
      bulkMatchStatus: 'ALL',
      ownership: '',
      dates: [],
      keyword: '',
      page: 1,
      total: 0,
      rows: [],
      selected: {},
      busy: false,
      exportingSplit: false,
      excel: null,
      statement: null,
      preview: null,
      settlementDate: '',
      overrides: {},
      contractBindings: {},
      bindingsDirty: false,
      saveIds: [],
      resultTab: 'batches',
      differencesOnly: false,
      paymentVisible: false,
      paymentRows: [],
      voucher: blankVoucher(),
      uploading: false
    }
  },
  computed: {
    count () { return Object.keys(this.selected).length },
    allOnPage () { return this.rows.length > 0 && this.rows.every(row => !!this.selected[this.keyFor(row)]) },
    completedSelected () { return Object.values(this.selected).filter(this.completed).length },
    completedMatched () { return this.preview ? this.preview.batches.filter(row => row.completed && row.matched).length : 0 },
    canPreview () { return this.funder && this.count > 0 && (this.settlementDate || this.completedSelected === this.count) && this.excel },
    passIds () { return this.preview ? this.preview.batches.filter(row => !row.completed && row.passed && !row.contractBindingRequired).map(row => row.batchId) : [] },
    contractPendingCount () { return this.preview ? this.preview.batches.filter(row => row.passed && row.contractBindingRequired).length : 0 },
    batchResults () {
      if (!this.preview) return []
      const calculated = {}
      this.preview.batches.forEach(row => { calculated[row.batchId] = row })
      return Object.values(this.selected).map(row => {
        const result = calculated[row.outboundBatchId]
        const completed = this.completed(row) || (this.preview.completedBatchIds || []).includes(row.outboundBatchId)
        return Object.assign({ batchId: row.outboundBatchId, batchNo: row.batchNo, outboundDate: row.outboundDate },
          result || { completed, passed: false, status: this.preview.blocked[row.outboundBatchId] || '待核对' })
      })
    },
    goods () { return this.preview.groups.filter(row => !this.differencesOnly || row.status !== '一致' || (row.unresolvedBatchIds || []).length || (this.bindingsDirty && row.contractBindingRequired)) },
    paymentTotal () { return this.paymentRows.reduce((total, row) => total + cents(this.batchPayment(row)), 0) },
    readyToPay () {
      return !this.uploading && !!this.voucher.filePath && this.voucher.paymentDate && this.voucher.bankCode &&
        String(this.voucher.bankSerialNo || '').trim() && this.paymentTotal > 0 && this.paymentTotal === cents(this.voucher.confirmedAmount)
    }
  },
  created () {
    const filters = this.filters || {}
    this.ownership = filters.ownershipName || ''
    if (filters.outboundDateStart && filters.outboundDateEnd) this.dates = [filters.outboundDateStart, filters.outboundDateEnd]
  },
  methods: {
    cents,
    completed (row) { return Number(row.workflowStatus) === 3 },
    amount (value) { return value == null ? '—' : Number(value).toFixed(2) },
    involvedBatchNos (details) {
      const batchNos = (details || []).map(row => String(row.batchNo || '').trim()).filter(Boolean)
      return Array.from(new Set(batchNos)).join('、') || '—'
    },
    async exportSplit () {
      if (!this.preview || !this.canPreview || this.bindingsDirty || this.busy || this.exportingSplit) return
      this.exportingSplit = true
      try {
        const response = await this.$http({
          url: this.$http.adornUrl(root + '/bulk/split/export'),
          method: 'post',
          data: this.matchingPayload(false),
          responseType: 'blob'
        })
        await saveExcelDownload(response, '资方对账按批次拆分.xlsx')
      } catch (error) {
        this.$message.error(error.message || '按批次拆分导出失败')
      } finally {
        this.exportingSplit = false
      }
    },
    contractText (values) { return (values || []).join('、') || '—' },
    bindingBatches (details) {
      const byId = {}
      ;(details || []).forEach(row => { byId[row.batchId] = row })
      return Object.values(byId)
    },
    bindingValue (row, batchId) {
      return (this.contractBindings[row.rows[0]] || {})[batchId] || (row.referenceSaleContracts || {})[batchId] || []
    },
    setContractBinding (row, batchId, values) {
      const rowNo = row.rows[0]
      if (!this.contractBindings[rowNo]) this.$set(this.contractBindings, rowNo, {})
      this.$set(this.contractBindings[rowNo], batchId, values)
      this.bindingsDirty = true
      this.saveIds = []
    },
    keyFor (row) { return this.stage === '0' ? row.outboundBatchId : row.settlementId },
    toggle (row, checked) {
      if (checked) this.$set(this.selected, this.keyFor(row), row)
      else this.$delete(this.selected, this.keyFor(row))
      this.clearPreview()
    },
    togglePage (checked) { this.rows.forEach(row => this.toggle(row, checked)) },
    clearSelection () { this.selected = {}; this.clearPreview() },
    clearPreview () { this.preview = null; this.saveIds = []; this.contractBindings = {}; this.bindingsDirty = false },
    search () {
      this.clearSelection()
      this.rows = []
      this.total = 0
      this.loadPage(1)
    },
    request (path, method, params, data) {
      const config = {
        url: this.$http.adornUrl(path),
        method,
        params: params && this.$http.adornParams(params),
        data,
        timeout: 180000
      }
      if (data instanceof FormData) {
        config.headers = { 'Content-Type': 'multipart/form-data' }
      }
      return this.$http(config).then(({ data: body }) => {
        if (!body || body.code !== 0) throw new Error((body && body.msg) || '请求失败，请重试')
        return body
      })
    },
    query (page, limit) {
      return this.request(root + '/list', 'get', {
        page,
        limit,
        workflowStatus: this.stage,
        bulkMatchStatus: this.stage === '0' ? this.bulkMatchStatus : '',
        reconciliationFunder: this.funder,
        actionEnabledOnly: true,
        bulkReconciliation: this.stage === '1',
        ownershipName: this.ownership,
        keyword: this.keyword,
        outboundDateStart: (this.dates || [])[0] || '',
        outboundDateEnd: (this.dates || [])[1] || ''
      }).then(body => body.page)
    },
    loadPage (page) {
      this.page = page
      if (!this.funder) return
      this.run(() => this.query(page, 20).then(result => { this.rows = result.list || []; this.total = result.totalCount }))
    },
    selectAll () {
      this.run(() => this.query(1, 2147483647).then(result => {
        this.selected = {}
        ;(result.list || []).forEach(row => this.$set(this.selected, this.keyFor(row), row))
        this.clearPreview()
      }))
    },
    run (work) {
      this.busy = true
      return Promise.resolve().then(work).catch(error => this.$message.error(error.message || '操作失败')).finally(() => { this.busy = false })
    },
    downloadTemplate () {
      this.run(() => this.$http({ url: this.$http.adornUrl(root + '/bulk/template'),
        method: 'get',
        params: this.$http.adornParams({ funder: this.funder }),
        responseType: 'blob' }).then(({ data }) => {
          const url = URL.createObjectURL(data)
          const a = document.createElement('a')
          a.href = url
          a.download = '广州风行资方对账模板.xlsx'
          document.body.appendChild(a)
          a.click()
          a.remove()
          window.setTimeout(() => URL.revokeObjectURL(url), 1000)
        }))
    },
    selectExcel (file) { this.excel = file.raw; this.overrides = {}; this.clearPreview() },
    selectStatement (file) { this.statement = file.raw },
    setFactory (rowNo, value) {
      if (value) this.$set(this.overrides, rowNo, value)
      else this.$delete(this.overrides, rowNo)
      this.$delete(this.contractBindings, rowNo)
      this.runPreview()
    },
    matchingPayload (save) {
      const payload = new FormData()
      payload.append('selection', JSON.stringify({
        funder: this.funder,
        settlementDate: this.settlementDate,
        batchIds: Object.keys(this.selected).map(Number),
        saveBatchIds: save ? this.saveIds : [],
        factoryOverrides: this.overrides,
        contractBindings: this.contractBindings
      }))
      payload.append('excel', this.excel)
      if (save) payload.append('statement', this.statement)
      return payload
    },
    runPreview () {
      this.run(() => this.request(root + '/bulk/preview', 'post', null, this.matchingPayload(false)).then(body => {
        this.preview = body.preview
        this.bindingsDirty = false
        this.saveIds = this.passIds.slice()
      }))
    },
    toggleSave (id, checked) {
      this.saveIds = this.saveIds.filter(value => value !== id)
      if (checked && this.passIds.includes(id)) this.saveIds.push(id)
    },
    save () {
      this.run(() => this.request(root + '/bulk/save', 'post', null, this.matchingPayload(true))).then(body => {
        if (!body || body.code !== 0) return
        this.$message.success('已批量保存，请在「确认对账」确认核对')
        this.stage = '1'
        this.search()
      })
    },
    confirmSaved () {
      this.$confirm('确认已核对所选批次及资方计算单？', '批量确认核对', { type: 'warning' }).then(() =>
        this.run(() => this.request(root + '/bulk/confirm', 'post', null, Object.keys(this.selected).map(Number)))
      ).then(body => {
        if (!body || body.code !== 0) return
        this.$message.success('批次已完成资方核对')
        this.stage = '2'
        this.search()
      }).catch(() => {})
    },
    openPayment () {
      this.run(() => Promise.all(Object.keys(this.selected).map(id => this.request(root + '/info', 'get', { settlementId: id }))))
        .then(bodies => {
          if (!Array.isArray(bodies)) return
          this.paymentRows = bodies.map(({ settlement }) => ({
            id: settlement.id,
            batchNo: settlement.batchNo,
            remaining: Number(settlement.remainingPaymentAmount || 0),
            paid: Number(settlement.paidPaymentAmount || 0),
            expected: (cents(settlement.remainingPaymentAmount) + cents(settlement.paidPaymentAmount)) / 100,
            allocations: (settlement.paymentAllocationList || []).map(row => Object.assign({}, row, {
              paymentAmount: 0, principalAmount: 0, feeAmount: 0, depositAmount: 0
            }))
          }))
          this.voucher = blankVoucher()
          this.paymentVisible = true
        })
    },
    uploadVoucher (upload) {
      const payload = new FormData()
      payload.append('file', upload.file)
      this.uploading = true
      this.request(root + '/bulk/voucher/recognize', 'post', null, payload).then(({ voucher }) => {
        this.voucher = Object.assign(blankVoucher(), voucher, {
          confirmedAmount: Number(voucher.recognizedAmount || 0), bankSerialNo: voucher.serialNo || voucher.bankSerialNo || voucher.transactionNo || ''
        })
      }).catch(error => this.$message.error(error.message)).finally(() => { this.uploading = false })
    },
    batchPayment (batch) { return batch.allocations.reduce((total, row) => total + cents(row.paymentAmount), 0) / 100 },
    allocateBatch (batch, value) {
      let left = cents(value)
      batch.allocations.forEach(row => {
        const allocation = Math.min(left, cents(row.remainingPaymentAmount))
        row.paymentAmount = allocation / 100
        this.applyPayment(row)
        left -= allocation
      })
    },
    applyPayment (row) {
      if (secondaryAllocation(row)) return
      const payment = cents(row.paymentAmount)
      const remaining = Math.max(0, Math.min(cents(row.remainingSettlementPrincipal), cents(row.remainingPrincipal)))
      row.principalAmount = (payment === cents(row.remainingPaymentAmount) ? remaining : Math.min(payment, remaining)) / 100
      this.syncFee(row)
    },
    syncFee (row) {
      row.feeAmount = (cents(row.paymentAmount) - cents(row.principalAmount) + cents(row.depositAmount)) / 100
    },
    pay () {
      const allocations = {}
      this.paymentRows.forEach(batch => {
        const valid = batch.allocations.filter(row => cents(row.paymentAmount) > 0)
        if (valid.length) {
          allocations[batch.id] = valid.map(row => ({
            loanId: row.loanId,
            confirmId: row.confirmId,
            principalAmount: row.principalAmount,
            paymentAmount: row.paymentAmount,
            feeAmount: row.feeAmount,
            depositAmount: row.depositAmount
          }))
        }
      })
      this.$confirm('确认整张财务水单及所有批次分摊无误？', '确认财务打款', { type: 'warning' }).then(() =>
        this.run(() => this.request(root + '/bulk/payment', 'post', null, { voucher: this.voucher, allocations }))
      ).then(body => {
        if (!body || body.code !== 0) return
        this.paymentVisible = false
        this.$message.success('财务水单已确认')
        this.search()
      }).catch(() => {})
    }
  }
}
</script>

<style scoped>
.bulk-fee-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin: 10px 0; }
.bulk-fee-toolbar strong { font-size: 16px; }
.bulk-fee-actions { margin: 16px 0; }
.contract-source { font-size: 12px; color: #606266; }
.contract-warning { color: #e6a23c; }
.contract-binding-row { display: flex; align-items: center; gap: 6px; margin-top: 4px; }
.contract-binding-row span { flex-shrink: 0; }
.contract-binding-row .el-select { min-width: 140px; flex: 1; }
</style>
