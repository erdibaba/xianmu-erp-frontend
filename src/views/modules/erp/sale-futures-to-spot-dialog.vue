<template>
  <el-dialog title="期转现" :visible.sync="visible" width="96%" top="2vh" append-to-body :close-on-click-modal="false" :close-on-press-escape="!saving" :show-close="!saving">
    <div v-loading="loading || saving" class="futures-to-spot-body">
      <div class="order-summary">
        <span>期货销售单 {{ orderNo }}</span>
        <span>二批商 {{ customerName }}</span>
      </div>
      <el-alert title="勾选已分配实际库存，填写本次转换箱数、重量及售价。部分转换后保留期货余量，全部转完立即删除原期货单及其附件、定金和付款资料。新现货单的附件、定金及水单请自行维护。" type="warning" :closable="false" show-icon></el-alert>
      <el-table ref="table" :data="rows" row-key="rowKey" border size="mini" height="560" :row-style="{ height: '48px' }" class="conversion-table" empty-text="暂无可期转现的已分配实际库存" @selection-change="selectionChange">
        <el-table-column type="selection" width="48" fixed="left"></el-table-column>
        <el-table-column prop="productCode" label="产品编码" width="115" fixed="left" show-overflow-tooltip></el-table-column>
        <el-table-column label="市场流通名称" min-width="180" show-overflow-tooltip><template slot-scope="scope">{{ scope.row.marketCirculationName || scope.row.productName }}</template></el-table-column>
        <el-table-column label="原期货明细行" width="115"><template slot-scope="scope">{{ scope.row.originalLineNo }}</template></el-table-column>
        <el-table-column label="可转箱数" width="115" align="right"><template slot-scope="scope">{{ numberText(scope.row.availableBoxes, 3) }}</template></el-table-column>
        <el-table-column label="可转重量KG" width="135" align="right"><template slot-scope="scope">{{ numberText(scope.row.availableWeightKg, 3) }}</template></el-table-column>
        <el-table-column label="本次转换箱数" width="145"><template slot-scope="scope"><el-input-number v-model="scope.row.transferBoxes" :controls="false" :min="0" :max="Number(scope.row.availableBoxes)" :precision="3" :step="0.125" size="mini" style="width:100%"></el-input-number></template></el-table-column>
        <el-table-column label="本次转换重量KG" width="165"><template slot-scope="scope"><el-input-number v-model="scope.row.transferWeightKg" :controls="false" :min="0" :max="Number(scope.row.availableWeightKg)" :precision="3" :step="0.001" size="mini" style="width:100%"></el-input-number></template></el-table-column>
        <el-table-column label="销售价（元/KG）" width="150"><template slot-scope="scope"><el-input-number v-model="scope.row.transferPriceKg" :controls="false" :min="0" :precision="2" size="mini" style="width:100%"></el-input-number></template></el-table-column>
        <el-table-column label="定量（KG/箱）" width="135" align="right"><template slot-scope="scope">{{ numberText(scope.row.packingUnitWeightKg, 2) }}</template></el-table-column>
        <el-table-column label="是否扫码" width="140"><template slot-scope="scope"><el-select v-model="scope.row.scanFeeChoice" clearable size="mini" placeholder="按现货规则"><el-option label="有" :value="1"></el-option><el-option label="无" :value="0"></el-option></el-select></template></el-table-column>
        <el-table-column prop="confirmContractNo" label="确认函合同号" width="155" show-overflow-tooltip></el-table-column>
        <el-table-column prop="sourceContainerNo" label="柜号" width="130" show-overflow-tooltip></el-table-column>
        <el-table-column prop="warehouseName" label="仓库" min-width="150" show-overflow-tooltip></el-table-column>
        <el-table-column prop="ownershipName" label="货权" min-width="140" show-overflow-tooltip></el-table-column>
        <el-table-column prop="contractFactoryNo" label="厂号" width="80" show-overflow-tooltip></el-table-column>
        <el-table-column prop="temperatureZone" label="温区" width="90"></el-table-column>
        <el-table-column label="生产日期" width="120"><template slot-scope="scope">{{ dateText(scope.row.productionDate) }}</template></el-table-column>
        <el-table-column label="过期日期" width="120"><template slot-scope="scope">{{ dateText(scope.row.expiryDate) }}</template></el-table-column>
      </el-table>
      <div class="selection-summary" role="status">已选 {{ selected.length }} 行，{{ numberText(selectedBoxes, 3) }} 箱 / {{ numberText(selectedWeight, 3) }} KG，货款 {{ numberText(selectedAmount, 2) }} 元</div>
    </div>
    <span slot="footer"><el-button :disabled="saving" @click="visible = false">取消</el-button><el-button type="primary" :disabled="loading || saving || !selected.length" :loading="saving" @click="submit">生成现货销售单</el-button></span>
  </el-dialog>
</template>

<script>
export default {
  data () {
    return { visible: false, loading: false, saving: false, requestSeq: 0, saleOrderId: null, version: '', orderNo: '', customerName: '', rows: [], selected: [] }
  },
  computed: {
    selectedBoxes () { return this.selected.reduce((sum, row) => sum + Number(row.transferBoxes || 0), 0) },
    selectedWeight () { return this.selected.reduce((sum, row) => sum + Number(row.transferWeightKg || 0), 0) },
    selectedAmount () { return this.selected.reduce((sum, row) => sum + Number(row.transferWeightKg || 0) * Number(row.transferPriceKg || 0), 0) }
  },
  methods: {
    init (id) {
      const seq = ++this.requestSeq
      this.saleOrderId = id
      this.visible = true
      this.loading = true
      this.saving = false
      this.version = ''
      this.orderNo = ''
      this.customerName = ''
      this.rows = []
      this.selected = []
      this.$http({ url: this.$http.adornUrl(`/erp/saleorder/futures-to-spot/${id}`), method: 'get', params: this.$http.adornParams() }).then(({ data }) => {
        if (seq !== this.requestSeq) return
        if (!data || data.code !== 0) throw new Error((data && data.msg) || '读取可期转现货物失败')
        const context = data.context || {}
        this.version = context.version
        this.orderNo = context.orderNo
        this.customerName = context.customerName
        this.rows = (context.rows || []).map(row => Object.assign({}, row, {
          transferBoxes: Number(row.availableBoxes),
          transferWeightKg: Math.floor(Number(row.availableWeightKg) * 1000 + 0.0000001) / 1000,
          transferPriceKg: row.salePriceKg == null ? undefined : Number(row.salePriceKg),
          scanFeeChoice: row.includeCodeScanFee == null ? null : Number(row.includeCodeScanFee)
        }))
        this.$nextTick(() => { if (this.$refs.table) this.$refs.table.doLayout() })
      }).catch(error => {
        if (seq === this.requestSeq) this.$message.error(error.message || '加载失败，请重新打开')
      }).finally(() => { if (seq === this.requestSeq) this.loading = false })
    },
    selectionChange (rows) { this.selected = rows },
    numberText (value, precision) {
      if (value === null || value === undefined || value === '') return ''
      const number = Number(value)
      return Number.isFinite(number) ? number.toFixed(precision) : ''
    },
    dateText (value) { return value ? String(value).substring(0, 10) : '' },
    async submit () {
      if (this.loading || this.saving || !this.selected.length || !this.version) return
      const invalid = this.selected.find(row => !Number.isFinite(Number(row.transferBoxes)) || row.transferBoxes == null || Number(row.transferBoxes) < 0 || Number(row.transferBoxes) > Number(row.availableBoxes) || !Number.isFinite(Number(row.transferWeightKg)) || Number(row.transferWeightKg) <= 0 || Number(row.transferWeightKg) > Number(row.availableWeightKg) || row.transferPriceKg == null || !Number.isFinite(Number(row.transferPriceKg)) || Number(row.transferPriceKg) < 0)
      if (invalid) { this.$message.error(`请核对产品${invalid.productCode}的转换箱数、重量和售价`); return }
      this.saving = true
      const id = this.saleOrderId
      const version = this.version
      const items = this.selected.map(row => ({
        rowKey: row.rowKey, boxes: row.transferBoxes, weightKg: row.transferWeightKg, salePriceKg: row.transferPriceKg,
        includeCodeScanFee: row.scanFeeChoice === 0 || row.scanFeeChoice === 1 ? row.scanFeeChoice : null
      }))
      try {
        await this.$confirm('确认将所选货物生成一张独立现货销售单？原期货单同步扣减货物，全部转完将立即删除原期货单及原附件、定金和付款资料。', '确认期转现', { type: 'warning', closeOnClickModal: false })
        if (!this.visible || id !== this.saleOrderId || version !== this.version) return
        const { data } = await this.$http({ url: this.$http.adornUrl('/erp/saleorder/futures-to-spot'), method: 'post', data: this.$http.adornData({ saleOrderId: id, version, items }) })
        if (!data || data.code !== 0) throw new Error((data && data.msg) || '期转现失败，请刷新核对')
        const result = data.result || {}
        this.visible = false
        this.$message.success(`已生成现货销售单${result.orderNo || ''}，${result.sourceDeleted ? '原期货单已删除' : '原期货单已保留剩余货物'}`)
        this.$emit('converted', result.saleOrderId)
      } catch (error) {
        if (error !== 'cancel' && error !== 'close') this.$message.error((error.response && error.response.data && error.response.data.msg) || error.message || '期转现失败，请刷新核对')
      } finally { this.saving = false }
    }
  }
}
</script>

<style scoped>
.futures-to-spot-body { overflow-x: hidden; }
.order-summary { display: flex; flex-wrap: wrap; gap: 12px 28px; margin-bottom: 12px; }
.conversion-table { margin-top: 14px; }
.conversion-table /deep/ .el-table__body .cell { white-space: nowrap; }
.selection-summary { padding: 14px 0 0; color: #303133; }
</style>
