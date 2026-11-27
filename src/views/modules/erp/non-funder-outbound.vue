<template>
  <div>
    <el-form :inline="true" :model="query" @submit.native.prevent="search">
      <el-form-item>
        <el-input v-model="query.keyword" clearable placeholder="批次号/销售单号/确认函合同号/客户/货权"></el-input>
      </el-form-item>
      <el-form-item>
        <el-select v-model="query.outboundBatchStatus" clearable placeholder="出库批次状态">
          <el-option v-for="status in statuses" :key="status.value" :label="status.name" :value="status.value"></el-option>
        </el-select>
      </el-form-item>
      <el-form-item label="货权">
        <el-input v-model="query.ownershipName" clearable placeholder="输入货权"></el-input>
      </el-form-item>
      <el-form-item label="出库日期">
        <el-date-picker v-model="query.outboundDateRange" type="daterange" value-format="yyyy-MM-dd"
          range-separator="至" start-placeholder="开始日期" end-placeholder="结束日期" clearable
          style="width: 280px; max-width: 100%;"></el-date-picker>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" native-type="submit">查询</el-button>
        <el-button @click="reset">重置</el-button>
      </el-form-item>
    </el-form>

    <el-table v-loading="loading" :data="rows" border stripe>
      <el-table-column prop="batchNo" label="出库批次号" min-width="160" show-overflow-tooltip></el-table-column>
      <el-table-column prop="outboundDate" label="出库批次日期" width="125" align="center"></el-table-column>
      <el-table-column label="销售金额（元）" min-width="285" align="right">
        <template slot-scope="scope"><outbound-sale-amount :row="scope.row"></outbound-sale-amount></template>
      </el-table-column>
      <el-table-column prop="saleOrderNo" label="销售单号" min-width="170" show-overflow-tooltip></el-table-column>
      <el-table-column prop="confirmContractNos" label="确认函合同号" min-width="180" show-overflow-tooltip></el-table-column>
      <el-table-column prop="customerName" label="客户" min-width="180" show-overflow-tooltip></el-table-column>
      <el-table-column v-for="field in emptyColumns" :key="field.label" :label="field.label" :width="field.width" :align="field.align">
        <template slot-scope="scope">—</template>
      </el-table-column>
      <el-table-column prop="secondaryPartnerSalesChannel" label="二批商销售渠道" min-width="150" show-overflow-tooltip></el-table-column>
      <el-table-column prop="ownershipName" label="货权" min-width="180" show-overflow-tooltip></el-table-column>
      <el-table-column label="状态" width="140" align="center">
        <template slot-scope="scope">
          <el-tag size="small" :type="status(scope.row.outboundBatchStatus).type">{{ status(scope.row.outboundBatchStatus).name }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="completedAt" label="完成时间" width="180" show-overflow-tooltip></el-table-column>
      <el-table-column prop="completedUserName" label="完成人" width="120" show-overflow-tooltip></el-table-column>
      <el-table-column fixed="right" label="操作" width="170" align="center">
        <template slot-scope="scope">
          <el-button type="text" size="small" @click="openDetail(scope.row)">详情</el-button>
          <outbound-voucher-button :row="scope.row" @open="$refs.outboundVouchers.open(scope.row)"></outbound-voucher-button>
        </template>
      </el-table-column>
    </el-table>

    <el-pagination :current-page="page" :page-size="limit" :page-sizes="[10, 20, 50, 100]" :total="total"
      layout="total, sizes, prev, pager, next, jumper" @size-change="changeSize" @current-change="changePage"></el-pagination>

    <outbound-vouchers-dialog ref="outboundVouchers" scope="non-funder"></outbound-vouchers-dialog>
    <el-dialog :title="detailTitle" :visible.sync="detailVisible" width="1460px" top="5vh"
      custom-class="non-funder-detail" @close="clearDetail">
      <div v-loading="detailLoading" class="detail-body">
        <template v-if="detail">
          <div class="batch-facts">
            <span>销售单：{{ detail.saleOrderNo || '—' }}</span>
            <span>客户：{{ detail.customerName || '—' }}</span>
            <span>出库日期：{{ detail.outboundDate || '—' }}</span>
            <span>货权：{{ detail.ownershipName || '—' }}</span>
          </div>
          <el-alert :title="quantityNotice" :type="detail.quantityBasis === 'ACTUAL' ? 'info' : 'warning'" :closable="false"></el-alert>
          <h4>货物明细</h4>
          <el-table :data="detail.items" border stripe size="small" max-height="580">
            <el-table-column prop="confirmContractNo" label="确认函合同号" min-width="145" show-overflow-tooltip></el-table-column>
            <el-table-column prop="productCode" label="产品编码" min-width="100"></el-table-column>
            <el-table-column prop="productName" label="品名" min-width="175" show-overflow-tooltip></el-table-column>
            <el-table-column prop="containerNo" label="柜号" min-width="125"></el-table-column>
            <el-table-column prop="factoryNo" label="厂号" min-width="80"></el-table-column>
            <el-table-column prop="warehouseName" label="仓库" min-width="145" show-overflow-tooltip></el-table-column>
            <el-table-column prop="ownershipName" label="货权" min-width="145" show-overflow-tooltip></el-table-column>
            <el-table-column label="箱数" min-width="85" align="right">
              <template slot-scope="scope">{{ number(scope.row.boxes, 3) }}</template>
            </el-table-column>
            <el-table-column label="重量（KG）" min-width="108" align="right">
              <template slot-scope="scope">{{ number(scope.row.weight, 3) }}</template>
            </el-table-column>
            <el-table-column label="含税采购价（元/KG）" min-width="145" align="right">
              <template slot-scope="scope">{{ price(scope.row.purchasePrice) }}</template>
            </el-table-column>
            <el-table-column label="销售单价（元/KG）" min-width="146" align="right">
              <template slot-scope="scope">{{ price(scope.row.salePrice) }}</template>
            </el-table-column>
            <el-table-column label="销售金额（元）" min-width="125" align="right">
              <template slot-scope="scope"><span class="sales-amount">{{ number(scope.row.saleAmount, 2) }}</span></template>
            </el-table-column>
            <el-table-column label="出库日成本（元/KG）" min-width="158" align="right">
              <template slot-scope="scope">
                <span v-if="scope.row.unmatched" class="quality-note">实际回单未匹配计划</span>
                <span v-else-if="detail.quantityBasis === 'ACTUAL' && scope.row.outboundDayCost == null" class="quality-note">缺少出库日成本</span>
                <span v-else>{{ price(scope.row.outboundDayCost) }}</span>
              </template>
            </el-table-column>
          </el-table>
          <h4>本批次按产品汇总</h4>
          <el-table :data="detail.productTotals" border stripe size="small" max-height="460">
            <el-table-column prop="productCode" label="产品编码" min-width="125"></el-table-column>
            <el-table-column prop="productName" label="品名" min-width="220"></el-table-column>
            <el-table-column label="箱数" min-width="105" align="right"><template slot-scope="scope">{{ number(scope.row.boxes, 3) }}</template></el-table-column>
            <el-table-column label="重量（KG）" min-width="130" align="right"><template slot-scope="scope">{{ number(scope.row.weight, 3) }}</template></el-table-column>
            <el-table-column label="本批销售金额（元）" min-width="160" align="right">
              <template slot-scope="scope"><span class="sales-amount">{{ number(scope.row.saleAmount, 2) }}</span></template>
            </el-table-column>
          </el-table>
        </template>
      </div>
      <span slot="footer"><el-button @click="detailVisible = false">关闭</el-button></span>
    </el-dialog>
  </div>
</template>

<script>
import OutboundSaleAmount from '@/components/outbound-sale-amount'
import OutboundVoucherButton from '@/components/outbound-voucher-button'
import OutboundVouchersDialog from '@/components/outbound-vouchers-dialog'

const root = '/erp/outbound-batch-review/non-funder'
const blankFilters = () => ({ keyword: '', outboundBatchStatus: '', ownershipName: '', outboundDateRange: [] })

export default {
  components: { OutboundSaleAmount, OutboundVoucherButton, OutboundVouchersDialog },
  data () {
    return {
      query: blankFilters(), rows: [], page: 1, limit: 20, total: 0, loading: false, listVersion: 0,
      detail: null, detailRow: {}, detailVisible: false, detailLoading: false, detailVersion: 0,
      statuses: [
        { value: 0, name: '待上传回单', type: 'info' },
        { value: 1, name: '待水单或内部结算', type: 'warning' },
        { value: 2, name: '待确认', type: 'warning' },
        { value: 3, name: '已完成', type: 'success' },
        { value: 9, name: '已作废', type: 'info' }
      ],
      emptyColumns: [
        { label: '核算日期', width: 115, align: 'center' },
        { label: '系统预计应付', width: 135, align: 'right' },
        { label: '资方核算金额', width: 135, align: 'right' }
      ]
    }
  },
  computed: {
    detailTitle () { return '出库批次详情' + (this.detailRow.batchNo ? ' · ' + this.detailRow.batchNo : '') },
    quantityNotice () {
      if (this.detail.quantityBasis === 'ACTUAL') return '按已生效的实际出库箱数和重量展示。出库日成本缺失时不以当前成本替代。'
      if (this.detail.quantityBasis === 'VOID') return '本批次已作废，货物仅展示历史计划，不计销售金额。'
      return '预计：按计划重量 × 销售价计算，尚无生效出库回单。'
    }
  },
  activated () { this.load() },
  methods: {
    status (value) {
      return this.statuses.find(row => value != null && row.value === Number(value)) || { name: '待核对', type: 'info' }
    },
    number (value, scale) { return value == null ? '—' : Number(value).toFixed(scale) },
    price (value) {
      return value == null ? '—' : Number(value).toFixed(4).replace(/(\.\d{2})0+$/, '$1').replace(/(\.\d{3})0$/, '$1')
    },
    search () { this.page = 1; this.load() },
    reset () { this.query = blankFilters(); this.search() },
    changeSize (size) { this.limit = size; this.search() },
    changePage (page) { if (page !== this.page) { this.page = page; this.load() } },
    async load () {
      const version = ++this.listVersion
      this.loading = true
      const [start, end] = this.query.outboundDateRange || []
      try {
        const { data } = await this.$http.get(this.$http.adornUrl(root + '/list'), {
          params: this.$http.adornParams({
            page: this.page, limit: this.limit, keyword: this.query.keyword, ownershipName: this.query.ownershipName,
            outboundBatchStatus: this.query.outboundBatchStatus, outboundDateStart: start || '', outboundDateEnd: end || ''
          })
        })
        if (version !== this.listVersion) return
        if (!data || data.code !== 0) throw new Error((data && data.msg) || '读取出库批次列表失败')
        this.rows = data.page.list || []
        this.total = data.page.totalCount || 0
      } catch (error) {
        if (version === this.listVersion) {
          this.rows = []
          this.total = 0
          this.$message.error(error.message)
        }
      } finally {
        if (version === this.listVersion) this.loading = false
      }
    },
    async openDetail (row) {
      const version = ++this.detailVersion
      this.detailRow = row
      this.detail = null
      this.detailVisible = true
      this.detailLoading = true
      try {
        const { data } = await this.$http.get(this.$http.adornUrl(root + '/info/' + row.outboundBatchId))
        if (version !== this.detailVersion) return
        if (!data || data.code !== 0) throw new Error((data && data.msg) || '读取出库批次详情失败')
        this.detail = data.detail
      } catch (error) {
        if (version === this.detailVersion) this.$message.error(error.message)
      } finally {
        if (version === this.detailVersion) this.detailLoading = false
      }
    },
    clearDetail () { this.detailVersion++; this.detail = null; this.detailLoading = false }
  }
}
</script>

<style scoped>
.detail-body { min-height: 90px; max-height: 71vh; overflow: auto; }
.batch-facts { display: flex; flex-wrap: wrap; gap: 10px 24px; margin-bottom: 12px; }
.quality-note, .sales-amount { color: #b8272b; }
/deep/ .non-funder-detail { max-width: calc(100vw - 24px); }
</style>
