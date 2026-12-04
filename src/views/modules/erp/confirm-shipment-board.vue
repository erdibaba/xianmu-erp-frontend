<template>
  <div class="mod-confirm-shipment-board">
    <div class="board-title">
      <div><h2>确认函出货看板</h2><p>确认函 → 出库时货权 → 出库批次 → 盈亏</p></div>
      <div class="board-actions"><el-button type="primary" icon="el-icon-download" :loading="exportLoading" :disabled="loading" @click="exportBoard">导出Excel</el-button><el-button icon="el-icon-refresh" :loading="loading" @click="loadSummary">刷新</el-button></div>
    </div>
    <el-form :inline="true" class="board-query" @submit.native.prevent="loadSummary">
      <el-form-item><el-input v-model="queryForm.keyword" placeholder="确认函合同号 / 柜号" clearable @keyup.enter.native="loadSummary"></el-input></el-form-item>
      <el-form-item><el-input v-model="queryForm.productCode" placeholder="SKU / 市场流通名称" clearable @keyup.enter.native="loadSummary"></el-input></el-form-item>
      <el-form-item label="确认函创建时间"><el-date-picker v-model="queryForm.createdDateRange" type="daterange" value-format="yyyy-MM-dd" range-separator="至" start-placeholder="开始日期" end-placeholder="结束日期" clearable></el-date-picker></el-form-item>
      <el-form-item label="临期天数">
        <el-input-number v-model="queryForm.nearExpiryDays" :min="0" :precision="0" size="small" controls-position="right" label="临期天数" class="near-expiry-input"></el-input-number>
      </el-form-item>
      <el-form-item><el-button type="primary" :loading="loading" @click="loadSummary">查询</el-button><el-button @click="resetQuery">重置</el-button></el-form-item>
    </el-form>
    <div class="board-totals">
      <span>确认函 <b>{{ totals.confirmCount || 0 }}</b> 张</span>
      <span>净出库 <b>{{ weight(totals.outboundWeight) }}</b> KG</span>
      <span>剩余库存 <b>{{ weight(totals.remainingWeight) }}</b> KG</span>
      <span>其中占用未出库 <b>{{ weight(totals.onSaleWeight) }}</b> KG</span>
    </div>
    <p class="board-hint">只按实际出库区分出货状态；剩余库存包括可售、占用未出库和退货回库。SKU只筛选和排序，不改变整张确认函的出货状态。</p>
    <div v-loading="loading" class="board-content">
      <section v-for="section in displaySections" :key="section.key" class="board-section">
        <div class="section-title">
          <button type="button" class="section-toggle" :aria-expanded="String(!section.collapsed)" :aria-controls="'confirm-board-section-' + section.key" @click="toggleSection(section.key)">
            <i :class="section.collapsed ? 'el-icon-arrow-right' : 'el-icon-arrow-down'"></i>
            <h3>{{ section.title }}</h3>
          </button>
          <el-tag size="small">{{ section.cards.length }} 张</el-tag><span>{{ section.note }}</span>
        </div>
        <div v-show="!section.collapsed" :id="'confirm-board-section-' + section.key">
          <div class="card-grid">
            <button v-for="card in visibleCards(section)" :key="card.confirmId" type="button" class="confirm-card" :class="{ 'target-done': card.targetDone }" @click="openConfirm(card)">
              <div class="card-heading"><strong :title="card.confirmContractNo">{{ card.confirmContractNo }}</strong><span class="card-badge">{{ cardBadge(card) }}</span></div>
              <div class="card-meta"><span class="card-container" :title="card.containerNo">{{ card.containerNo || '未维护柜号' }}</span><span class="card-company" :title="card.internalCompanyFullText || cardCompanyText(card)">{{ cardCompanyText(card) }}</span></div>
              <small>{{ card.status === 'FUTURES_NOT_INBOUND' ? '合同货量' : '剩余库存' }} / KG</small>
              <b class="card-weight">{{ weight(card.status === 'FUTURES_NOT_INBOUND' ? card.totalWeight : card.remainingWeight) }}</b>
              <div class="progress-track"><span :style="{ width: progress(card) + '%' }"></span></div>
              <div class="card-caption"><span>{{ card.status === 'FUTURES_NOT_INBOUND' ? '已确认付款' : '净出库' }}</span><span>{{ card.status === 'FUTURES_NOT_INBOUND' ? money(Number(card.funderPaidAmount || 0) + Number(card.companyPaidAmount || 0)) + ' 元' : weight(card.outboundWeight) + ' KG' }}</span></div>
              <div class="card-expiry" :class="{ expired: isExpired(card.expiryDate) }">{{ expiryText(card) }}</div>
            </button>
            <div v-if="!section.cards.length && !loading" class="empty-state">当前条件下暂无确认函</div>
          </div>
          <el-button v-if="visibleCards(section).length < section.cards.length" class="load-more" type="text" @click="showMore(section.key)">加载更多（已展示 {{ visibleCards(section).length }} / {{ section.cards.length }}）</el-button>
        </div>
      </section>
    </div>

    <el-dialog title="确认函出货明细" :visible.sync="detailVisible" width="94%" top="4vh" append-to-body custom-class="confirm-board-dialog" @close="closeDetail">
      <div v-loading="detailLoading">
        <template v-if="detail.confirm">
          <div class="detail-heading"><h3>{{ detail.confirm.confirmContractNo }}</h3><el-tag size="small">{{ statusName(detail.confirm.status) }}</el-tag><el-tag v-if="detail.confirm.partialInbound" type="warning" size="small">部分入库</el-tag></div>
          <div class="detail-metrics"><span>净出库 <b>{{ weight(detail.confirm.outboundWeight) }} KG</b></span><span>剩余库存 <b>{{ weight(detail.confirm.remainingWeight) }} KG</b></span><span>待入库 <b>{{ weight(detail.confirm.waitingWeight) }} KG</b></span><span>退货回库 <b>{{ weight(detail.confirm.returnedWeight) }} KG</b></span></div>
          <div class="payment-panel">
            <h4>确认函付款情况 <el-tag size="small">{{ detail.confirm.paymentStatus }}</el-tag></h4>
            <div class="detail-metrics"><span>合同应付 <b>¥{{ money(detail.confirm.totalAmount) }}</b></span><span>资方已付 <b>¥{{ money(detail.confirm.funderPaidAmount) }}</b></span><span>{{ detail.confirm.paymentMode === 'FUNDER' ? '保证金' : '公司已付' }} <b>¥{{ money(detail.confirm.companyPaidAmount) }}</b></span></div>
            <p>只取预销售单打款管理分配到本确认函的已确认款，不含二批商来款、二融本金或赎回还本。</p>
          </div>
          <el-tabs v-model="detailTab">
            <el-tab-pane label="货权与出库批次" name="batches">
              <p class="board-hint">按出库时货权分组；不将转仓、融资、赎回或仅有计划的批次重复算作出货。</p>
              <div v-for="group in ownerGroups" :key="group.name" class="owner-group">
                <h4>{{ group.name }} <small>{{ group.batches.length }} 个批次 · {{ weight(group.weight) }} KG</small></h4>
                <el-table :data="group.batches" border stripe height="470" size="small">
                  <el-table-column prop="batchNo" label="出库批次" min-width="140"></el-table-column>
                  <el-table-column prop="secondaryPartnerName" label="二批商" min-width="180" show-overflow-tooltip><template slot-scope="s">{{ (s.row.secondaryPartnerName || '').trim() || '—' }}</template></el-table-column>
                  <el-table-column prop="saleOrderNo" label="销售单号" width="155" show-overflow-tooltip></el-table-column>
                  <el-table-column prop="saleContractNo" label="销售合同号" min-width="160"></el-table-column>
                  <el-table-column prop="outboundDate" label="出库日期" width="115"></el-table-column>
                  <el-table-column label="实际箱数" width="105" align="right"><template slot-scope="s">{{ weight(s.row.outboundBoxes) }}</template></el-table-column>
                  <el-table-column label="实际重量KG" width="130" align="right"><template slot-scope="s">{{ weight(s.row.outboundWeight) }}</template></el-table-column>
                  <el-table-column label="操作" width="100" fixed="right"><template slot-scope="s"><el-button type="text" @click="openBatch(s.row)">查看盈亏</el-button></template></el-table-column>
                </el-table>
              </div>
              <div v-if="!ownerGroups.length" class="empty-state">尚无实际出库批次；计划、放行和完成对账不提前算出货。</div>
            </el-tab-pane>
            <el-tab-pane label="产品与剩余库存" name="stock">
              <el-table :data="detail.products" border stripe height="470" size="small">
                <el-table-column prop="productCode" label="产品编码" width="110"></el-table-column>
                <el-table-column prop="productName" label="产品名称" min-width="150" show-overflow-tooltip></el-table-column>
                <el-table-column prop="marketCirculationName" label="市场流通名称" min-width="150" show-overflow-tooltip></el-table-column>
                <el-table-column label="含税采购价（元/KG）" width="150" align="right" show-overflow-tooltip><template slot-scope="s">{{ purchasePriceText(s.row) }}</template></el-table-column>
                <el-table-column label="来源重量KG" width="130" align="right"><template slot-scope="s">{{ weight(s.row.totalWeight) }}</template></el-table-column>
                <el-table-column label="净出库KG" width="120" align="right"><template slot-scope="s">{{ weight(s.row.outboundWeight) }}</template></el-table-column>
                <el-table-column label="待入库KG" width="120" align="right"><template slot-scope="s">{{ weight(s.row.waitingWeight) }}</template></el-table-column>
                <el-table-column label="可售KG" width="120" align="right"><template slot-scope="s">{{ weight(s.row.availableWeight) }}</template></el-table-column>
                <el-table-column label="占用未出库KG" width="135" align="right"><template slot-scope="s">{{ weight(s.row.onSaleWeight) }}</template></el-table-column>
                <el-table-column prop="expiryDate" label="最早剩余效期" width="130"></el-table-column>
                <el-table-column label="发票状态" width="100">
                  <template slot-scope="s"><el-button v-if="s.row.confirmSkuInvoiceId" size="small" type="text" @click="$refs.confirmSkuInvoice.open(s.row.confirmSkuInvoiceId, detail.confirm.confirmId)">已开票</el-button></template>
                </el-table-column>
              </el-table>
              <h4>剩余库存来源</h4>
              <el-table :data="detail.lots" border stripe height="470" size="small">
                <el-table-column prop="productCode" label="产品编码" width="110"></el-table-column>
                <el-table-column prop="ownershipName" label="当前货权" min-width="190"></el-table-column>
                <el-table-column prop="warehouseName" label="仓库" min-width="190"></el-table-column>
                <el-table-column prop="factoryNo" label="厂号" width="80" show-overflow-tooltip></el-table-column>
                <el-table-column label="剩余箱数" width="110"><template slot-scope="s">{{ weight(s.row.remainingBoxes) }}</template></el-table-column>
                <el-table-column label="剩余重量KG" width="130"><template slot-scope="s">{{ weight(s.row.remainingWeight) }}</template></el-table-column>
                <el-table-column label="占用未出库KG" width="135"><template slot-scope="s">{{ weight(s.row.onSaleWeight) }}</template></el-table-column>
                <el-table-column prop="expiryDate" label="当前效期" width="130"></el-table-column>
                <el-table-column label="鲜转冻" width="85"><template slot-scope="s">{{ Number(s.row.freshToFrozenFlag) === 1 ? '是' : '否' }}</template></el-table-column>
              </el-table>
            </el-tab-pane>
          </el-tabs>
        </template>
      </div>
    </el-dialog>

    <el-dialog title="当前确认函 · 出库批次盈亏" :visible.sync="batchVisible" width="94%" top="4vh" append-to-body custom-class="confirm-board-dialog" @close="closeBatch">
      <div v-loading="batchLoading">
        <template v-if="batchDetail.batch">
          <div class="detail-heading"><h3>{{ batchDetail.batch.batchNo }}</h3><el-tag>{{ batchDetail.totals.settlementStatus }}</el-tag><span>{{ detail.confirm && detail.confirm.confirmContractNo }}</span></div>
          <p class="board-hint">{{ batchDetail.notice }}</p>
          <div class="detail-metrics"><span>销售收入 <b>{{ money(batchDetail.totals.salesAmount) }}</b></span><span>延期收入 <b>{{ money(batchDetail.totals.delayAmount) }}</b></span><span>采购成本 <b>{{ money(batchDetail.totals.purchaseAmount) }}</b></span><span>本次成本费用 <b>{{ money(batchDetail.totals.totalFeeAmount) }}</b></span><span>盈亏 <b>{{ money(batchDetail.totals.profitAmount) }}</b></span></div>
          <p class="board-hint">盈亏＝销售收入＋延期收入－采购成本－本次成本费用。待对账或依据缺失时显示“待核算”，不按零成本计算利润。</p>
          <el-table :data="batchDetail.rows" border stripe height="470" size="small">
            <el-table-column prop="productCode" label="产品编码" width="110" fixed="left"></el-table-column>
            <el-table-column prop="productName" label="产品名称" min-width="150" show-overflow-tooltip></el-table-column>
            <el-table-column prop="marketCirculationName" label="市场流通名称" min-width="150" show-overflow-tooltip></el-table-column>
            <el-table-column label="出库箱数" width="100"><template slot-scope="s">{{ weight(s.row.outboundBoxes) }}</template></el-table-column>
            <el-table-column label="出库重量KG" width="125"><template slot-scope="s">{{ weight(s.row.outboundWeight) }}</template></el-table-column>
            <el-table-column prop="salePriceKg" label="销售价" width="120"></el-table-column>
            <el-table-column v-for="column in moneyColumns" :key="column.key" :label="column.label" width="130" align="right"><template slot-scope="s">{{ money(s.row[column.key]) }}</template></el-table-column>
          </el-table>
          <h4>已保存资方对账费用拆分（参考依据，不再重复扣减）</h4>
          <el-table :data="batchDetail.fees" border stripe height="470" size="small" empty-text="暂无已保存的对账费用，不能认定为零费用">
            <el-table-column prop="productCode" label="产品编码" width="110"></el-table-column>
            <el-table-column v-for="column in feeColumns" :key="column.key" :label="column.label" min-width="130" align="right"><template slot-scope="s">{{ money(s.row[column.key]) }}</template></el-table-column>
          </el-table>
        </template>
      </div>
    </el-dialog>
    <confirm-sku-invoice-detail ref="confirmSkuInvoice"></confirm-sku-invoice-detail>
  </div>
</template>

<script>
import { saveOutboundBill as saveWorkbook } from '@/utils/outbound-bill-download'
import ConfirmSkuInvoiceDetail from './confirm-sku-invoice-detail'

const nearExpiryKey = 'NEAR_EXPIRY'
const defaultNearExpiryDays = 55
const millisPerDay = 24 * 60 * 60 * 1000
const beijingToday = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' })
const calendarDay = date => {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith('0000-')) return null
  const time = Date.parse(date + 'T00:00:00Z')
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === date ? time / millisPerDay : null
}
const blankQuery = () => ({ keyword: '', productCode: '', createdDateRange: [], nearExpiryDays: defaultNearExpiryDays })
const phases = [
  { key: 'FUTURES_NOT_INBOUND', title: '期货-未入库', note: '付款状态按本确认函已确认打款判断' },
  { key: 'INBOUND_NOT_STARTED', title: '已入库-未开始出货', note: '部分入库另行标识' },
  { key: 'INBOUND_PARTIAL', title: '已入库-部分出货', note: '仍有剩余库存、退货回库或待入库货物' },
  { key: nearExpiryKey, title: '临期货品' },
  { key: 'COMPLETED', title: '全部出完', note: '实物已出清，不参与临期排序' }
]
const blankDetail = () => ({ confirm: null, products: [], lots: [], batches: [] })
const blankBatch = () => ({ batch: null, rows: [], fees: [], totals: {}, notice: '' })
export default {
  components: { ConfirmSkuInvoiceDetail },
  data () {
    return {
      loading: false,
      exportLoading: false,
      detailLoading: false,
      batchLoading: false,
      summaryRequest: 0,
      detailRequest: 0,
      batchRequest: 0,
      queryForm: blankQuery(),
      expiryToday: beijingToday(),
      totals: {},
      sections: phases.map(p => Object.assign({}, p, { cards: [], shown: 40, collapsed: false })),
      detailVisible: false,
      detailTab: 'batches',
      detail: blankDetail(),
      batchVisible: false,
      batchDetail: blankBatch(),
      moneyColumns: [{ key: 'salesAmount', label: '销售收入' }, { key: 'delayAmount', label: '延期收入' }, { key: 'purchaseAmount', label: '采购成本' }, { key: 'totalFeeAmount', label: '本次成本费用' }, { key: 'profitAmount', label: '盈亏' }, { key: 'depositAmount', label: '采购保证金' }, { key: 'principalAmount', label: '采购本金' }, { key: 'paidAmount', label: '资方实付' }],
      feeColumns: [{ key: 'interestAmount', label: '利息' }, { key: 'storageFeeAmount', label: '仓储费' }, { key: 'handlingFeeAmount', label: '装卸费' }, { key: 'scanFeeAmount', label: '扫码费' }, { key: 'otherFeeAmount', label: '税费及其他费用' }]
    }
  },
  computed: {
    displaySections () {
      const value = this.queryForm.nearExpiryDays
      const limit = Number.isInteger(value) && value >= 0 ? value : defaultNearExpiryDays
      const candidates = []
      this.sections.forEach(section => {
        if (section.key !== 'INBOUND_NOT_STARTED' && section.key !== 'INBOUND_PARTIAL') return
        section.cards.forEach(card => {
          if (card.targetDone || card.waitingWithoutStock) return
          const days = this.expiryDays(card.expiryDate)
          if (days !== null && days <= limit) candidates.push({ card, days })
        })
      })
      const cards = candidates.sort((a, b) => a.days - b.days).map(entry => entry.card)
      return this.sections.map(section => section.key !== nearExpiryKey ? section : Object.assign({}, section, {
        cards,
        note: `剩余效期 ≤ ${limit} 天（含已过期），按天数从少到多`
      }))
    },
    ownerGroups () {
      const map = {}
      ;(this.detail.batches || []).forEach(row => {
        const name = row.ownershipName || '未维护货权'
        if (!map[name]) map[name] = { name, batches: [], weight: 0 }
        map[name].batches.push(row)
        map[name].weight += Number(row.outboundWeight || 0)
      })
      return Object.keys(map).map(key => map[key])
    }
  },
  activated () { this.loadSummary() },
  methods: {
    queryParams () {
      const range = this.queryForm.createdDateRange || []
      return { keyword: this.queryForm.keyword, productCode: this.queryForm.productCode, createdDateStart: range[0] || '', createdDateEnd: range[1] || '' }
    },
    async exportBoard () {
      if (this.exportLoading) return
      this.exportLoading = true
      const params = this.queryParams()
      try {
        const response = await this.$http({ url: this.$http.adornUrl('/erp/confirm-shipment-board/export'),
          method: 'get',
          timeout: 120000,
          responseType: 'blob',
          params: this.$http.adornParams(params) })
        await saveWorkbook(response, '确认函看板.xlsx')
      } catch (error) { this.$message.error(error.message || '导出确认函看板失败，请稍后重试') } finally { this.exportLoading = false }
    },
    async loadSummary () {
      this.expiryToday = beijingToday()
      const request = ++this.summaryRequest
      this.loading = true
      try {
        const { data } = await this.$http({ url: this.$http.adornUrl('/erp/confirm-shipment-board/summary'),
          method: 'get',
          timeout: 120000,
          params: this.$http.adornParams(this.queryParams()) })
        if (request !== this.summaryRequest) return
        if (!data || data.code !== 0) throw new Error((data && data.msg) || '加载看板失败')
        const result = data.data || {}
        this.totals = result.totals || {}
        const collapsed = this.sections.reduce((state, section) => {
          state[section.key] = section.collapsed
          return state
        }, {})
        this.sections = phases.map(p => Object.assign({}, p, { cards: (result.sections || {})[p.key] || [], shown: 40, collapsed: Boolean(collapsed[p.key]) }))
      } catch (error) {
        if (request !== this.summaryRequest) return
        this.totals = {}; this.sections = phases.map(p => Object.assign({}, p, { cards: [], shown: 40, collapsed: false }))
        this.$message.error(error.message || '加载看板失败')
      } finally { if (request === this.summaryRequest) this.loading = false }
    },
    resetQuery () { this.queryForm = blankQuery(); this.loadSummary() },
    visibleCards (section) { return section.cards.slice(0, section.shown) },
    showMore (key) { this.sections.find(s => s.key === key).shown += 40 },
    toggleSection (key) {
      const section = this.sections.find(item => item.key === key)
      if (section) section.collapsed = !section.collapsed
    },
    async openConfirm (card) {
      const request = ++this.detailRequest
      this.closeBatch(); this.batchVisible = false
      this.detailVisible = true; this.detailLoading = true; this.detailTab = 'batches'; this.detail = blankDetail()
      try {
        const { data } = await this.$http({ url: this.$http.adornUrl('/erp/confirm-shipment-board/detail/' + encodeURIComponent(card.confirmId)), method: 'get', timeout: 120000 })
        if (request !== this.detailRequest) return
        if (!data || data.code !== 0) throw new Error((data && data.msg) || '加载确认函失败')
        this.detail = data.data || blankDetail()
      } catch (error) { if (request === this.detailRequest) this.$message.error(error.message || '加载确认函失败') } finally { if (request === this.detailRequest) this.detailLoading = false }
    },
    closeDetail () { ++this.detailRequest; this.detailLoading = false; this.closeBatch(); this.batchVisible = false },
    closeBatch () { ++this.batchRequest; this.batchLoading = false; this.batchDetail = blankBatch() },
    async openBatch (row) {
      if (!this.detail.confirm) return
      const request = ++this.batchRequest
      this.batchVisible = true; this.batchLoading = true; this.batchDetail = blankBatch()
      try {
        const { data } = await this.$http({ url: this.$http.adornUrl('/erp/confirm-shipment-board/batch/' + encodeURIComponent(row.batchId)),
          method: 'get',
          timeout: 120000,
          params: this.$http.adornParams({ confirmId: this.detail.confirm.confirmId }) })
        if (request !== this.batchRequest) return
        if (!data || data.code !== 0) throw new Error((data && data.msg) || '加载盈亏失败')
        this.batchDetail = data.data || blankBatch()
      } catch (error) { if (request === this.batchRequest) this.$message.error(error.message || '加载盈亏失败') } finally { if (request === this.batchRequest) this.batchLoading = false }
    },
    statusName (key) { return (phases.find(p => p.key === key) || {}).title || '-' },
    cardCompanyText (card) { return (card && card.internalCompanyText && String(card.internalCompanyText).trim()) || '未维护' },
    purchasePriceText (row) {
      if (row && Array.isArray(row.purchasePrices)) {
        const prices = row.purchasePrices.map(value => String(value))
        if (row.purchasePriceMissing) prices.push('未维护')
        return prices.join(' / ') || '未维护'
      }
      return row && row.purchasePriceKg != null ? String(row.purchasePriceKg) : '未维护'
    },
    cardBadge (card) { return card.status === 'FUTURES_NOT_INBOUND' ? card.paymentStatus : card.partialInbound ? '部分入库' : '查看明细' },
    progress (card) {
      const total = Number(card.status === 'FUTURES_NOT_INBOUND' ? card.totalAmount : card.totalWeight)
      const value = Number(card.status === 'FUTURES_NOT_INBOUND' ? Number(card.funderPaidAmount || 0) + Number(card.companyPaidAmount || 0) : card.outboundWeight)
      return total > 0 ? Math.min(100, Math.max(0, value / total * 100)) : 0
    },
    expiryDays (date) {
      const expiry = calendarDay(date)
      const today = calendarDay(this.expiryToday)
      return expiry === null || today === null ? null : expiry - today
    },
    isExpired (date) { return this.expiryDays(date) < 0 },
    expiryText (card) {
      if (card.targetDone) return '查询SKU已出完，不参与临期排序'
      if (card.status === 'COMPLETED') return '无剩余库存'
      if (card.status === 'FUTURES_NOT_INBOUND') return '待入库 · 效期暂未知'
      const days = this.expiryDays(card.expiryDate)
      if (days === null) return '剩余效期待核对'
      return `${days < 0 ? '已过期' : '到期日'} ${card.expiryDate} · ${days}天`
    },
    weight (value) { return value == null ? '待核对' : Number(value).toLocaleString('zh-CN', { maximumFractionDigits: 3 }) },
    money (value) { return value == null ? '待核算' : Number(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }
  }
}
</script>

<style lang="scss">
.mod-confirm-shipment-board, .confirm-board-dialog {
  color: #243c50;
  h2, h3, h4 { color: #193d59; }
  .board-title, .detail-heading { display: flex; align-items: center; gap: 12px; margin-bottom: 18px; }
  .board-title { justify-content: space-between; flex-wrap: wrap; border-left: 4px solid #18a398; padding-left: 16px; }
  .board-actions { flex-shrink: 0; }
  .board-title h2 { margin: 0 0 7px; font-size: 23px; }
  .board-title p, .board-hint { margin: 7px 0 14px; color: #62778a; font-size: 13px; line-height: 1.7; }
  .board-query { padding: 15px 16px 0; border: 1px solid #dce7ed; border-radius: 7px; background: #f8fbfc; }
  .board-query .el-input { width: 205px; }
  .board-query .near-expiry-input { width: 104px; }
  .board-query .near-expiry-input .el-input { width: 100%; }
  .board-totals { display: flex; flex-wrap: wrap; gap: 12px 30px; padding: 18px 0 10px; }
  .board-totals b { font-size: 19px; color: #138b84; }
  .board-content { min-height: 240px; }
  .board-section { padding: 18px 0; border-top: 1px solid #dde7ed; }
  .section-title { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; margin-bottom: 15px; }
  .section-toggle { display: inline-flex; align-items: center; gap: 7px; padding: 0; border: 0; background: transparent; color: inherit; cursor: pointer; }
  .section-toggle:focus-visible { outline: 2px solid #139a92; outline-offset: 3px; border-radius: 3px; }
  .section-toggle i { color: #138b84; font-size: 15px; }
  .section-title h3 { margin: 0; font-size: 18px; }
  .section-title > span:last-child { font-size: 12px; color: #667c8f; }
  .card-grid { display: grid; grid-template-columns: repeat(auto-fill, 200px); gap: 16px; }
  .confirm-card { width: 200px; height: 200px; padding: 14px; text-align: left; position: relative; border: 1px solid #cddfe9; border-radius: 8px; background: linear-gradient(155deg, #fff, #f3f9fc); color: #2b465c; cursor: pointer; transition: border-color .15s ease; }
  .confirm-card:hover, .confirm-card:focus { border-color: #139a92; box-shadow: 0 5px 16px rgba(25, 70, 100, .1); }
  .card-heading { display: flex; align-items: center; justify-content: space-between; gap: 4px; }
  .card-heading strong { font-size: 16px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .card-badge { color: #157d77; font-size: 11px; flex-shrink: 0; }
  .card-meta { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin: 7px 0 14px; font-size: 12px; color: #657d91; }
  .card-container { min-width: 0; max-width: 70%; flex-shrink: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .card-company { min-width: 0; max-width: 50%; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #157d77; text-align: right; }
  .confirm-card small { color: #667e91; font-size: 12px; }
  .card-weight { display: block; margin: 3px 0 12px; font-size: 27px; line-height: 1.1; letter-spacing: -1px; font-variant-numeric: tabular-nums; }
  .progress-track { height: 4px; border-radius: 4px; overflow: hidden; background: #dfebf1; }
  .progress-track span { display: block; height: 100%; background: #159c94; }
  .card-caption { display: flex; justify-content: space-between; margin-top: 7px; font-size: 11px; }
  .card-expiry { margin-top: 12px; font-size: 12px; color: #5d768c; }
  .card-expiry.expired { color: #c84f3f; font-weight: bold; }
  .target-done { opacity: .72; background: #f6f8fa; }
  .empty-state { grid-column: 1 / -1; padding: 30px; color: #728797; background: #f8fbfc; border: 1px dashed #d4e1e9; text-align: center; }
  .detail-heading h3 { margin: 0; font-size: 22px; }
  .detail-metrics { display: flex; gap: 18px 32px; flex-wrap: wrap; margin: 14px 0 20px; }
  .detail-metrics span { color: #5c768b; font-size: 13px; }
  .detail-metrics b { display: block; margin-top: 6px; color: #173f5a; font-size: 19px; }
  .payment-panel { border: 1px solid #d7e6ed; background: #f4f9fb; padding: 4px 16px; border-radius: 7px; margin-bottom: 18px; }
  .payment-panel p { color: #657f91; font-size: 12px; }
  .owner-group { margin-bottom: 22px; }
  .owner-group h4 { padding: 12px; background: #eff7f9; border-left: 3px solid #19a094; font-size: 15px; }
  .owner-group small { margin-left: 14px; color: #657e90; font-size: 12px; font-weight: normal; }
  @media (max-width: 600px) {
    .card-grid { grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 10px; }
    .confirm-card { width: 100%; }
    .card-weight { font-size: 24px; }
    .board-query .el-date-editor { width: 100%; }
    .detail-heading { flex-wrap: wrap; }
  }
}
</style>
