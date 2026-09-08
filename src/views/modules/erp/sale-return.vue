<template>
  <div class="mod-sale-return">
    <el-alert title="销售退货用于已确认出库后的货物退回。确认退货后按所选仓库和货权重新进入可售库存；原销售合同不自动修改。" type="info" :closable="false" show-icon></el-alert>
    <el-form :inline="true" :model="queryForm" style="margin-top: 15px;">
      <el-form-item><el-input v-model.trim="queryForm.keyword" clearable placeholder="退货单号/销售单号/批次号/二批商" @keyup.enter.native="search"></el-input></el-form-item>
      <el-form-item>
        <el-select v-model="queryForm.status" clearable placeholder="状态" style="width: 130px;">
          <el-option label="草稿" :value="0"></el-option><el-option label="已确认" :value="1"></el-option>
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" @click="search">查询</el-button>
        <el-button v-if="isAuth('erp:sale-return:save')" type="success" @click="openCreate">新增销售退货</el-button>
      </el-form-item>
    </el-form>
    <el-table :data="dataList" border stripe v-loading="dataLoading">
      <el-table-column prop="returnNo" label="退货单号" width="175"></el-table-column>
      <el-table-column prop="saleOrderNo" label="原销售单号" width="165"></el-table-column>
      <el-table-column prop="outboundBatchNo" label="原出库批次" width="140"></el-table-column>
      <el-table-column prop="secondaryPartnerName" label="二批商" min-width="170" show-overflow-tooltip></el-table-column>
      <el-table-column prop="returnDate" label="退货日期" width="110" align="center"></el-table-column>
      <el-table-column prop="targetWarehouseName" label="退入仓库" min-width="160" show-overflow-tooltip></el-table-column>
      <el-table-column prop="targetOwnershipName" label="退回货权" min-width="180" show-overflow-tooltip></el-table-column>
      <el-table-column label="退款" width="120" align="center"><template slot-scope="s">{{ Number(s.row.hasRefund || 0) === 1 ? ('是 / ' + money(s.row.refundAmount)) : '否' }}</template></el-table-column>
      <el-table-column label="状态" width="90" align="center"><template slot-scope="s"><el-tag :type="Number(s.row.status) === 1 ? 'success' : 'warning'">{{ Number(s.row.status) === 1 ? '已确认' : '草稿' }}</el-tag></template></el-table-column>
      <el-table-column fixed="right" label="操作" width="235" align="center">
        <template slot-scope="s">
          <el-button type="text" size="small" @click="openDetail(s.row.id, Number(s.row.status) === 1)">{{ Number(s.row.status) === 1 ? '详情' : '修改' }}</el-button>
          <el-button v-if="Number(s.row.status) === 0 && isAuth('erp:sale-return:confirm')" type="text" size="small" @click="confirmReturn(s.row.id)">确认退货</el-button>
          <el-button v-if="Number(s.row.status) === 1 && isAuth('erp:sale-return:revoke-delete')" type="text" size="small" :disabled="revoking" style="color:#f56c6c" @click="revokeDelete(s.row)">撤回并删除</el-button>
        </template>
      </el-table-column>
    </el-table>
    <el-pagination :current-page="pageIndex" :page-size="pageSize" :page-sizes="[10,20,50]" :total="total" layout="total, sizes, prev, pager, next, jumper" @size-change="sizeChange" @current-change="currentChange"></el-pagination>

    <el-dialog :title="readonly ? '销售退货详情' : (form.id ? '修改销售退货' : '新增销售退货')" :visible.sync="dialogVisible" :close-on-click-modal="false" width="1320px" top="2vh">
      <div v-loading="dialogLoading">
        <el-form :model="form" ref="form" :rules="rules" label-width="105px">
          <el-row :gutter="14">
            <el-col :span="8"><el-form-item label="原销售单" prop="saleOrderId">
              <el-select v-model="form.saleOrderId" filterable remote reserve-keyword :remote-method="searchSaleOrders" :loading="optionLoading" :disabled="readonly || !!form.id" placeholder="销售单号/合同号/二批商" style="width:100%" @change="saleOrderChanged">
                <el-option v-for="o in saleOrderOptions" :key="o.id" :label="saleOrderLabel(o)" :value="o.id"></el-option>
              </el-select>
            </el-form-item></el-col>
            <el-col :span="8"><el-form-item label="原出库批次" prop="outboundBatchId">
              <el-select v-model="form.outboundBatchId" :disabled="readonly || !!form.id || !form.saleOrderId" placeholder="选择已完成批次" style="width:100%" @change="batchChanged">
                <el-option v-for="o in batchOptions" :key="o.id" :label="o.batchNo + ' / ' + (o.outboundDate || '-')" :value="o.id"></el-option>
              </el-select>
            </el-form-item></el-col>
            <el-col :span="8"><el-form-item label="退货日期" prop="returnDate"><el-date-picker v-model="form.returnDate" value-format="yyyy-MM-dd" type="date" :disabled="readonly" style="width:100%"></el-date-picker></el-form-item></el-col>
            <el-col :span="8"><el-form-item label="退入仓库" prop="targetWarehouseId"><el-select v-model="form.targetWarehouseId" filterable :disabled="readonly" style="width:100%"><el-option v-for="o in warehouseOptions" :key="o.id" :label="o.warehouseName" :value="o.id"></el-option></el-select></el-form-item></el-col>
            <el-col :span="8"><el-form-item label="退回货权" prop="targetOwnershipEntityId">
              <el-select v-model="form.targetOwnershipEntityId" filterable remote reserve-keyword :remote-method="searchOwnership" :disabled="readonly" placeholder="默认鲜牧，可选择资方" style="width:100%" @change="ownershipChanged">
                <el-option v-for="o in ownershipOptions" :key="o.id" :label="o.partnerName" :value="o.id"></el-option>
              </el-select>
            </el-form-item></el-col>
            <el-col :span="4"><el-form-item label="是否退款"><el-switch v-model="form.hasRefund" :active-value="1" :inactive-value="0" :disabled="readonly"></el-switch></el-form-item></el-col>
            <el-col :span="4"><el-form-item label="退款金额"><el-input-number v-model="form.refundAmount" :min="0" :precision="2" :controls="false" :disabled="readonly || Number(form.hasRefund) !== 1" style="width:100%"></el-input-number></el-form-item></el-col>
            <el-col :span="24"><el-form-item label="备注"><el-input v-model.trim="form.remark" type="textarea" :rows="2" maxlength="500" :disabled="readonly"></el-input></el-form-item></el-col>
          </el-row>
        </el-form>
        <div class="section-title">退货明细</div>
        <div class="return-quantity-tip">箱数支持3位小数；仅退重量时箱数填0，重量须大于0。箱数、重量均不能超过当前可退数量。</div>
        <el-table class="return-items-table" :data="form.itemList" border stripe height="330">
          <el-table-column type="index" label="序号" width="55" align="center"></el-table-column>
          <el-table-column prop="productCode" label="产品编码" width="95"></el-table-column>
          <el-table-column prop="marketCirculationName" label="市场流通名称" min-width="160" show-overflow-tooltip></el-table-column>
          <el-table-column prop="confirmContractNo" label="确认函合同号" width="135"></el-table-column>
          <el-table-column prop="containerNo" label="柜号" width="125"></el-table-column>
          <el-table-column prop="factoryNo" label="厂号" width="75"></el-table-column>
          <el-table-column prop="productionDate" label="生产日期" width="105"></el-table-column>
          <el-table-column label="可退箱数" width="90" align="right"><template slot-scope="s">{{ numberText(s.row.returnableBoxes != null ? s.row.returnableBoxes : s.row.returnBoxes, 3) }}</template></el-table-column>
          <el-table-column label="可退重量KG" width="110" align="right"><template slot-scope="s">{{ numberText(s.row.returnableWeightKg != null ? s.row.returnableWeightKg : s.row.returnWeightKg, 3) }}</template></el-table-column>
          <el-table-column label="本次退货箱数" width="145"><template slot-scope="s"><el-input-number v-model="s.row.returnBoxes" :min="0" :max="quantityLimit(s.row, 'returnableBoxes', 'shippedBoxes')" :precision="3" :step="0.001" :controls="false" :disabled="readonly" style="width:125px" @change="boxesChanged(s.row)"></el-input-number></template></el-table-column>
          <el-table-column label="本次退货重量KG" width="160"><template slot-scope="s"><el-input-number v-model="s.row.returnWeightKg" :min="0" :max="quantityLimit(s.row, 'returnableWeightKg', 'shippedWeightKg')" :precision="3" :controls="false" :disabled="readonly" style="width:140px"></el-input-number></template></el-table-column>
        </el-table>
        <div class="section-title">退款凭证归档</div>
        <el-upload v-if="!readonly" action="#" multiple :auto-upload="false" :file-list="uploadFiles" :on-change="fileChanged" :on-remove="fileRemoved"><el-button size="small" type="primary">选择退款凭证</el-button><span slot="tip" class="el-upload__tip">仅在选择“有退款”时必传；先保存草稿后自动归档。</span></el-upload>
        <el-table v-if="form.fileList && form.fileList.length" :data="form.fileList" border size="mini" style="margin-top:10px" max-height="150">
          <el-table-column type="index" label="序号" width="55"></el-table-column><el-table-column prop="fileName" label="文件名" min-width="250"></el-table-column>
          <el-table-column label="操作" width="130" align="center"><template slot-scope="s"><el-button type="text" size="mini" @click="openFile(s.row, true)">预览</el-button><el-button type="text" size="mini" @click="openFile(s.row, false)">下载</el-button></template></el-table-column>
        </el-table>
      </div>
      <span slot="footer"><el-button @click="dialogVisible=false">关闭</el-button><el-button v-if="!readonly" type="primary" :loading="saving" @click="saveDraft">保存草稿</el-button></span>
    </el-dialog>
  </div>
</template>

<script>
const blank = () => ({ id: null, saleOrderId: '', outboundBatchId: '', returnDate: '', targetWarehouseId: '', targetOwnershipEntityId: '', targetOwnershipName: '', hasRefund: 0, refundAmount: 0, remark: '', itemList: [], fileList: [] })
export default {
  data () {
    return {
      queryForm: { keyword: '', status: '' },
      dataList: [],
      pageIndex: 1,
      pageSize: 10,
      total: 0,
      dataLoading: false,
      dialogVisible: false,
      dialogLoading: false,
      saving: false,
      revoking: false,
      readonly: false,
      form: blank(),
      saleOrderOptions: [],
      batchOptions: [],
      warehouseOptions: [],
      ownershipOptions: [],
      optionLoading: false,
      uploadFiles: [],
      rules: {
        saleOrderId: [{ required: true, message: '请选择原销售单', trigger: 'change' }],
        outboundBatchId: [{ required: true, message: '请选择原出库批次', trigger: 'change' }],
        returnDate: [{ required: true, message: '请选择退货日期', trigger: 'change' }],
        targetWarehouseId: [{ required: true, message: '请选择退入仓库', trigger: 'change' }],
        targetOwnershipEntityId: [{ required: true, message: '请选择退回货权', trigger: 'change' }]
      }
    }
  },
  activated () { this.loadWarehouses(); this.searchOwnership(''); this.getDataList() },
  methods: {
    async revokeDelete (row) {
      if (this.revoking) return
      this.revoking = true
      try {
        const response = await this.$http({ url: this.$http.adornUrl('/erp/sale-return/info/' + row.id), method: 'get' })
        if (!response.data || response.data.code !== 0) throw new Error((response.data && response.data.msg) || '加载退货明细失败')
        const items = (response.data.saleReturn && response.data.saleReturn.itemList) || []
        if (!items.length) throw new Error('退货明细缺失，请核对后再撤回')
        const boxes = items.reduce((sum, item) => sum + Number(item.returnBoxes || 0), 0).toFixed(3)
        const weight = items.reduce((sum, item) => sum + Number(item.returnWeightKg || 0), 0).toFixed(6)
        const { value } = await this.$prompt('彻底删除退货单 ' + row.returnNo + '，请填写撤回原因。', '撤回退货', { inputType: 'textarea', inputValidator: v => !!(v && v.trim() && v.trim().length <= 500), inputErrorMessage: '请填写撤回原因（最多500字）', closeOnClickModal: false })
        await this.$confirm('将永久删除该退货单及明细、附件关联，撤销回补库存 ' + boxes + '箱 / ' + weight + 'KG。已实际退款不会自动追回，原销售和出库保持不变。存在后续占用、出库、转仓或融资时会拒绝操作。确认继续？', '二次确认：彻底删除', { type: 'warning', confirmButtonText: '确认撤回并删除', closeOnClickModal: false })
        const { data } = await this.$http({ url: this.$http.adornUrl('/erp/sale-return/revoke-delete/' + row.id), method: 'post', data: this.$http.adornData({ reason: value.trim(), confirmed: true }) })
        if (!data || data.code !== 0) throw new Error((data && data.msg) || '撤回删除失败')
        this.$message.success('退货单已删除，回补库存已撤销')
        this.search()
      } catch (e) {
        if (e !== 'cancel' && e !== 'close') this.$message.error(e.message || '撤回删除失败')
      } finally { this.revoking = false }
    },
    money (v) { return Number(v || 0).toFixed(2) },
    numberText (v, p) { return Number(v || 0).toFixed(p) },
    search () { this.pageIndex = 1; this.getDataList() },
    getDataList () {
      this.dataLoading = true
      this.$http({ url: this.$http.adornUrl('/erp/sale-return/list'), method: 'get', params: this.$http.adornParams({ page: this.pageIndex, limit: this.pageSize, keyword: this.queryForm.keyword, status: this.queryForm.status }) }).then(({ data }) => {
        if (data && data.code === 0) { this.dataList = data.page.list || []; this.total = Number(data.page.totalCount || 0) } else this.$message.error((data && data.msg) || '查询失败')
      }).finally(() => { this.dataLoading = false })
    },
    sizeChange (v) { this.pageSize = v; this.search() },
    currentChange (v) { this.pageIndex = v; this.getDataList() },
    loadWarehouses () { this.$http({ url: this.$http.adornUrl('/erp/warehouse/select'), method: 'get' }).then(({ data }) => { if (data && data.code === 0) this.warehouseOptions = data.list || [] }) },
    searchSaleOrders (keyword) { this.optionLoading = true; this.$http({ url: this.$http.adornUrl('/erp/sale-return/sale-orders'), method: 'get', params: this.$http.adornParams({ keyword }) }).then(({ data }) => { if (data && data.code === 0) this.saleOrderOptions = data.list || [] }).finally(() => { this.optionLoading = false }) },
    searchOwnership (keyword) { this.$http({ url: this.$http.adornUrl('/erp/sale-return/ownership-options'), method: 'get', params: this.$http.adornParams({ keyword }) }).then(({ data }) => { if (data && data.code === 0) { this.ownershipOptions = data.list || []; if (!this.form.targetOwnershipEntityId) { const owner = this.ownershipOptions.find(o => String(o.partnerName || '').indexOf('鲜牧') >= 0 && (Number(o.internalEntityFlag || 0) === 1 || String(o.businessRole || '').indexOf('INTERNAL') >= 0 || String(o.businessRole || '').indexOf('内部') >= 0)); if (owner) { this.form.targetOwnershipEntityId = owner.id; this.form.targetOwnershipName = owner.partnerName } } } }) },
    saleOrderLabel (o) { return [o.orderNo, o.contractNo, o.secondaryPartnerName].filter(Boolean).join(' / ') },
    saleOrderChanged () { this.form.outboundBatchId = ''; this.form.itemList = []; this.loadBatches() },
    loadBatches () { if (!this.form.saleOrderId) return; this.$http({ url: this.$http.adornUrl('/erp/sale-return/batches'), method: 'get', params: this.$http.adornParams({ saleOrderId: this.form.saleOrderId }) }).then(({ data }) => { if (data && data.code === 0) this.batchOptions = data.list || [] }) },
    batchChanged () { if (!this.form.outboundBatchId) return; this.dialogLoading = true; this.$http({ url: this.$http.adornUrl('/erp/sale-return/returnable-items'), method: 'get', params: this.$http.adornParams({ saleOrderId: this.form.saleOrderId, batchId: this.form.outboundBatchId }) }).then(({ data }) => { if (data && data.code === 0) this.form.itemList = (data.list || []).map(i => Object.assign({}, i, { returnBoxes: 0, returnWeightKg: 0 })) }).finally(() => { this.dialogLoading = false }) },
    ownershipChanged (id) { const owner = this.ownershipOptions.find(o => String(o.id) === String(id)); this.form.targetOwnershipName = owner ? owner.partnerName : '' },
    quantityLimit (row, remaining, shipped) { return Number(row[remaining] != null ? row[remaining] : (row[shipped] || 0)) },
    boxesChanged (row) {
      const boxes = Number(row.returnBoxes || 0)
      if (boxes <= 0) return
      const availableBoxes = this.quantityLimit(row, 'returnableBoxes', 'shippedBoxes')
      const availableWeight = this.quantityLimit(row, 'returnableWeightKg', 'shippedWeightKg')
      if (availableBoxes <= 0 || boxes > availableBoxes) return
      row.returnWeightKg = boxes === availableBoxes ? availableWeight : Number((availableWeight * boxes / availableBoxes).toFixed(3))
    },
    openCreate () { this.form = blank(); this.readonly = false; this.uploadFiles = []; this.saleOrderOptions = []; this.batchOptions = []; this.dialogVisible = true; this.searchSaleOrders(''); this.searchOwnership('') },
    openDetail (id, readonly) { this.readonly = readonly; this.dialogVisible = true; this.dialogLoading = true; this.uploadFiles = []; this.$http({ url: this.$http.adornUrl('/erp/sale-return/info/' + id), method: 'get' }).then(({ data }) => { if (data && data.code === 0) { this.form = data.saleReturn; this.loadBatches(); this.searchOwnership('') } else this.$message.error((data && data.msg) || '加载失败') }).finally(() => { this.dialogLoading = false }) },
    fileChanged (file, list) { this.uploadFiles = list },
    fileRemoved (file, list) { this.uploadFiles = list },
    saveDraft () { this.$refs.form.validate(valid => { if (!valid) return; this.saving = true; this.$http({ url: this.$http.adornUrl('/erp/sale-return/save'), method: 'post', data: this.$http.adornData(this.form) }).then(({ data }) => { if (!data || data.code !== 0) throw new Error((data && data.msg) || '保存失败'); this.form = data.saleReturn; return this.uploadRefundFiles() }).then(() => { this.$message.success('退货草稿已保存'); this.dialogVisible = false; this.getDataList() }).catch(e => { this.$message.error(e.message || '保存失败') }).finally(() => { this.saving = false }) }) },
    uploadRefundFiles () { const files = this.uploadFiles.map(i => i.raw).filter(Boolean); if (!files.length) return Promise.resolve(); const formData = new FormData(); formData.append('returnId', this.form.id); files.forEach(f => formData.append('files', f)); return this.$http({ url: this.$http.adornUrl('/erp/sale-return/refund/upload'), method: 'post', data: formData, headers: { 'Content-Type': 'multipart/form-data' } }) },
    confirmReturn (id) { this.$confirm('确认后将生成退回库存且不能修改，是否继续？', '确认销售退货', { type: 'warning' }).then(() => { const loading = this.$loading({ lock: true, text: '正在确认退货并更新库存...' }); this.$http({ url: this.$http.adornUrl('/erp/sale-return/confirm/' + id), method: 'post' }).then(({ data }) => { if (data && data.code === 0) { this.$message.success('退货已确认，库存已更新'); this.getDataList() } else this.$message.error((data && data.msg) || '确认失败') }).finally(() => loading.close()) }).catch(() => {}) },
    openFile (file, preview) { this.$http({ url: this.$http.adornUrl('/erp/sale-return/file/' + file.id + (preview ? '?preview=1' : '')), method: 'get', responseType: 'blob' }).then(({ data }) => { const url = URL.createObjectURL(data); if (preview) window.open(url, '_blank'); else { const a = document.createElement('a'); a.href = url; a.download = file.fileName || '退货附件'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000) } }) }
  }
}
</script>

<style scoped>
.section-title { margin: 16px 0 10px; padding-left: 10px; border-left: 3px solid #1686a0; color: #173b4a; font-weight: 700; }
.return-quantity-tip { margin-bottom: 8px; color: #606266; font-size: 12px; }
.el-pagination { margin-top: 14px; text-align: right; }
</style>
