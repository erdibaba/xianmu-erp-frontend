<template>
  <div class="mod-spot-financing">
    <el-form :inline="true" :model="queryForm">
      <el-form-item>
        <el-input v-model="queryForm.keyword" clearable placeholder="融资单号/确认函合同号/资方" @keyup.enter.native="getDataList()"></el-input>
      </el-form-item>
      <el-form-item>
        <el-select v-model="queryForm.status" clearable placeholder="融资状态" @change="getDataList()">
          <el-option label="融资生效" :value="1"></el-option>
          <el-option label="贷款结清" :value="2"></el-option>
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" @click="getDataList()">查询</el-button>
        <el-button v-if="isAuth('erp:spotfinance:save')" type="success" @click="openCreate">新增现货融资</el-button>
      </el-form-item>
    </el-form>

    <el-table :data="dataList" border stripe v-loading="dataListLoading">
      <el-table-column prop="financingNo" label="融资单号" min-width="190"></el-table-column>
      <el-table-column prop="confirmContractNo" label="确认函合同号" min-width="160"></el-table-column>
      <el-table-column prop="funderName" label="资方" min-width="190" show-overflow-tooltip></el-table-column>
      <el-table-column prop="paymentDate" label="来款日期" width="120" align="center"></el-table-column>
      <el-table-column label="库存货值参考" width="150" align="right"><template slot-scope="scope">{{ money(scope.row.referenceStockValue) }}</template></el-table-column>
      <el-table-column label="融资本金" width="150" align="right"><template slot-scope="scope"><strong>{{ money(scope.row.modifiedAmount) }}</strong></template></el-table-column>
      <el-table-column label="货值核对" width="105" align="center">
        <template slot-scope="scope"><el-tag :type="scope.row.overReferenceFlag === 1 ? 'danger' : 'success'" size="small">{{ scope.row.overReferenceFlag === 1 ? '超过参考' : '未超过' }}</el-tag></template>
      </el-table-column>
      <el-table-column prop="loanNo" label="贷款编号" min-width="185"></el-table-column>
      <el-table-column label="剩余本金" width="145" align="right"><template slot-scope="scope">{{ money(scope.row.remainingPrincipal) }}</template></el-table-column>
      <el-table-column label="保证金登记" width="160" align="center"><template slot-scope="scope">{{ scope.row.depositRequired === 1 ? (scope.row.depositMissingCount > 0 ? `待补${scope.row.depositMissingCount}个合同` : '已登记') : '不需要' }}</template></el-table-column>
      <el-table-column label="已登记保证金" width="150" align="right"><template slot-scope="scope">{{ money(scope.row.depositTotal) }}</template></el-table-column>
      <el-table-column label="状态" width="100" align="center">
        <template slot-scope="scope"><el-tag :type="scope.row.status === 2 ? 'info' : 'warning'" size="small">{{ scope.row.status === 2 ? '贷款结清' : '融资生效' }}</el-tag></template>
      </el-table-column>
      <el-table-column fixed="right" label="操作" width="240" align="center">
        <template slot-scope="scope">
          <el-button type="text" size="small" @click="openDetail(scope.row.id)">详情</el-button>
          <el-button type="text" size="small" @click="previewVoucher(scope.row.id)">预览水单</el-button>
          <el-button v-if="isAuth('erp:spotfinance:deposit') && scope.row.depositRequired === 1 && scope.row.depositMissingCount > 0" type="text" size="small" @click="openDeposit(scope.row.id)">补保证金</el-button>
        </template>
      </el-table-column>
    </el-table>
    <el-pagination
      :current-page="pageIndex" :page-size="pageSize" :page-sizes="[10, 20, 50, 100]" :total="totalPage"
      layout="total, sizes, prev, pager, next, jumper" @size-change="sizeChangeHandle" @current-change="currentChangeHandle">
    </el-pagination>

    <el-dialog title="新增现货融资" :visible.sync="createVisible" width="1280px" top="5vh" :close-on-click-modal="false" :close-on-press-escape="!submitLoading" :show-close="!submitLoading">
      <el-alert
        title="仅可选择鲜牧货权的现货。已被销售单锁定但尚未进入出库批次的库存也允许融资；已进入出库批次的库存不会进入候选范围。"
        type="info" :closable="false" style="margin-bottom:16px">
      </el-alert>
      <el-form ref="financeForm" :model="financeForm" :rules="financeRules" label-width="120px">
        <el-row :gutter="18">
          <el-col :span="12">
            <el-form-item label="确认函合同">
              <el-select v-model="selectedConfirmIds" multiple collapse-tags filterable remote clearable :remote-method="searchContracts" :loading="contractLoading" placeholder="可搜索并选择多个合同" style="width:100%" @change="contractsChange">
                <el-option v-for="item in contractOptions" :key="item.id" :value="item.id" :label="contractLabel(item)"></el-option>
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="融资资方" prop="funderId">
              <el-select v-model="financeForm.funderId" filterable remote clearable :remote-method="searchFunders" :loading="funderLoading" placeholder="输入资方编码或名称搜索" style="width:100%">
                <el-option v-for="item in funderOptions" :key="item.id" :value="item.id" :label="item.partnerName">
                  <span>{{ item.partnerName }}</span><span class="option-extra">{{ item.partnerCode || '' }}</span>
                </el-option>
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="来款日期" prop="paymentDate"><el-date-picker v-model="financeForm.paymentDate" type="date" value-format="yyyy-MM-dd" style="width:100%"></el-date-picker></el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="确认融资本金" prop="modifiedAmount"><el-input-number v-model="financeForm.modifiedAmount" :min="0" :precision="2" :controls="false" style="width:100%" @change="financingAmountChange"></el-input-number></el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="资方来款水单" prop="filePath">
              <el-upload action="#" :show-file-list="false" :http-request="recognizeVoucher" accept=".jpg,.jpeg,.png,.jfif,.bmp,.pdf">
                <el-button type="primary" plain :loading="recognizeLoading">上传并识别水单</el-button>
              </el-upload>
              <span class="file-name">{{ financeForm.fileName || '尚未上传' }}</span>
              <div class="support-tip">支持浦发银行、建设银行、工商银行、兴业银行、农业发展银行、中国银行样本。</div>
            </el-form-item>
          </el-col>
        </el-row>

        <div class="section-head allocation-head">
          <strong>合同融资本金分摊</strong>
          <span>分摊合计 {{ money(allocationTotal) }}，差额 {{ money(allocationDiff) }}</span>
        </div>
        <el-table :data="contractAllocations" border size="small" max-height="220" empty-text="请先选择确认函合同">
          <el-table-column prop="confirmContractNo" label="确认函合同号" min-width="180"></el-table-column>
          <el-table-column label="所选库存参考货值" width="180" align="right"><template slot-scope="scope">{{ money(scope.row.referenceStockValue) }}</template></el-table-column>
          <el-table-column label="分摊融资本金" width="210">
            <template slot-scope="scope"><el-input-number v-model="scope.row.allocatedPrincipal" :min="0" :precision="2" :controls="false" size="small" style="width:175px" @change="allocationChange(scope.$index)"></el-input-number></template>
          </el-table-column>
          <el-table-column label="货值核对" width="120" align="center">
            <template slot-scope="scope"><el-tag :type="Number(scope.row.allocatedPrincipal || 0) > Number(scope.row.referenceStockValue || 0) ? 'danger' : 'success'" size="small">{{ Number(scope.row.allocatedPrincipal || 0) > Number(scope.row.referenceStockValue || 0) ? '超过参考' : '未超过' }}</el-tag></template>
          </el-table-column>
        </el-table>

        <el-form-item label="是否需要保证金" style="margin-top:16px">
          <el-radio-group v-model="financeForm.depositRequired" :disabled="submitLoading || depositBusy"><el-radio :label="0">不需要</el-radio><el-radio :label="1">需要</el-radio></el-radio-group>
        </el-form-item>
        <spot-financing-deposit-editor v-if="createVisible && financeForm.depositRequired === 1" ref="newDeposit" v-model="financeForm.depositVoucherList" :contracts="contractAllocations" :disabled="submitLoading" @busy="depositBusy = $event"></spot-financing-deposit-editor>

        <div class="section-head">
          <strong>选择融资库存</strong>
          <el-input v-model="candidateKeyword" clearable size="small" placeholder="产品编码/市场流通名称" style="width:240px" @keyup.enter.native="loadCandidates"></el-input>
          <el-button size="small" type="primary" @click="loadCandidates">查询库存</el-button>
          <span>已选 {{ selectedRows.length }} 条，{{ selectedBoxes }} 箱，参考货值 {{ money(selectedReferenceAmount) }}</span>
        </div>
        <el-table ref="candidateTable" :data="candidateList" :row-key="candidateRowKey" border height="330" v-loading="candidateLoading" @selection-change="selectionChange">
          <el-table-column type="selection" fixed="left" width="46" reserve-selection :selectable="rowSelectable"></el-table-column>
          <el-table-column prop="confirmContractNo" label="确认函合同号" fixed="left" width="145" show-overflow-tooltip></el-table-column>
          <el-table-column prop="productCode" label="产品编码" fixed="left" width="105"></el-table-column>
          <el-table-column prop="marketCirculationName" label="市场流通名称" fixed="left" min-width="170" show-overflow-tooltip>
            <template slot-scope="scope">{{ scope.row.marketCirculationName || scope.row.productName || '-' }}</template>
          </el-table-column>
          <el-table-column prop="warehouseName" label="仓库" min-width="145" show-overflow-tooltip></el-table-column>
          <el-table-column prop="containerNo" label="柜号" width="135" show-overflow-tooltip></el-table-column>
          <el-table-column prop="factoryNo" label="厂号" width="85"></el-table-column>
          <el-table-column prop="productionDate" label="生产日期" width="110"></el-table-column>
          <el-table-column prop="expiryDate" label="过期日期" width="110"></el-table-column>
          <el-table-column prop="unlockedBoxes" label="未占用箱数" width="105" align="right"></el-table-column>
          <el-table-column prop="saleLockedBoxes" label="销售锁定箱数" width="120" align="right"></el-table-column>
          <el-table-column prop="availableBoxes" label="可融资箱数" width="105" align="right"></el-table-column>
          <el-table-column label="本次融资箱数" width="145">
            <template slot-scope="scope"><el-input-number v-model="scope.row.financingBoxes" :min="1" :max="scope.row.availableBoxes" :precision="0" :controls="false" size="small" style="width:115px" @change="financingBoxesChange"></el-input-number></template>
          </el-table-column>
          <el-table-column label="预计重量KG" width="125" align="right"><template slot-scope="scope">{{ quantity(rowWeight(scope.row)) }}</template></el-table-column>
          <el-table-column label="含税采购单价" width="125" align="right"><template slot-scope="scope">{{ price(scope.row.purchaseUnitPrice) }}</template></el-table-column>
          <el-table-column label="参考货值" width="130" align="right"><template slot-scope="scope">{{ money(rowReference(scope.row)) }}</template></el-table-column>
        </el-table>
        <div v-if="isOverReference" class="amount-warning">确认融资本金超过所选库存采购货值 {{ money(selectedReferenceAmount) }}，请核对；系统允许继续确认并保留超额标记。</div>
        <el-form-item label="备注" style="margin-top:16px"><el-input v-model="financeForm.remark" maxlength="500" show-word-limit></el-input></el-form-item>
      </el-form>
      <span slot="footer"><el-button :disabled="submitLoading" @click="createVisible=false">取消</el-button><el-button type="primary" :disabled="recognizeLoading || depositBusy" :loading="submitLoading" @click="submitFinance">确认融资</el-button></span>
    </el-dialog>

    <el-dialog title="现货融资详情" :visible.sync="detailVisible" width="1200px" top="7vh">
      <el-descriptions v-if="detailData.id" :column="4" border>
        <el-descriptions-item label="融资单号">{{ detailData.financingNo }}</el-descriptions-item>
        <el-descriptions-item label="确认函合同号">{{ detailData.confirmContractNo }}</el-descriptions-item>
        <el-descriptions-item label="融资资方">{{ detailData.funderName }}</el-descriptions-item>
        <el-descriptions-item label="来款日期">{{ detailData.paymentDate }}</el-descriptions-item>
        <el-descriptions-item label="库存货值参考">{{ money(detailData.referenceStockValue) }}</el-descriptions-item>
        <el-descriptions-item label="OCR识别金额">{{ money(detailData.recognizedAmount) }}</el-descriptions-item>
        <el-descriptions-item label="确认融资本金">{{ money(detailData.modifiedAmount) }}</el-descriptions-item>
        <el-descriptions-item label="贷款编号">{{ detailData.loanNo || '-' }}</el-descriptions-item>
      </el-descriptions>
      <el-alert v-if="detailData.overReferenceFlag === 1" title="确认融资本金超过所选库存采购货值，确认时已按业务要求允许通过。" type="error" :closable="false" style="margin:16px 0"></el-alert>
      <el-table :data="detailData.contractList || []" border size="small" max-height="220" style="margin-top:16px">
        <el-table-column prop="lineNo" label="序号" width="60" align="center"></el-table-column>
        <el-table-column prop="confirmContractNo" label="确认函合同号" min-width="170"></el-table-column>
        <el-table-column label="参考货值" width="140" align="right"><template slot-scope="scope">{{ money(scope.row.referenceStockValue) }}</template></el-table-column>
        <el-table-column label="分摊本金" width="140" align="right"><template slot-scope="scope">{{ money(scope.row.allocatedPrincipal) }}</template></el-table-column>
        <el-table-column prop="loanNo" label="贷款编号" min-width="185"></el-table-column>
        <el-table-column label="剩余本金" width="140" align="right"><template slot-scope="scope">{{ money(scope.row.remainingPrincipal) }}</template></el-table-column>
        <el-table-column label="保证金登记金额" width="145" align="right"><template slot-scope="scope">{{ scope.row.depositAmount == null ? (detailData.depositRequired === 1 ? '未登记' : '不需要') : money(scope.row.depositAmount) }}</template></el-table-column>
        <el-table-column label="状态" width="100" align="center"><template slot-scope="scope">{{ scope.row.status === 2 ? '贷款结清' : '融资生效' }}</template></el-table-column>
      </el-table>
      <el-table :data="detailData.itemList || []" border height="360" style="margin-top:16px">
        <el-table-column prop="lineNo" label="序号" width="60" align="center"></el-table-column>
        <el-table-column prop="confirmContractNo" label="确认函合同号" width="145"></el-table-column>
        <el-table-column prop="productCode" label="产品编码" width="105"></el-table-column>
        <el-table-column prop="marketCirculationName" label="市场流通名称" min-width="170" show-overflow-tooltip></el-table-column>
        <el-table-column prop="warehouseName" label="仓库" min-width="150"></el-table-column>
        <el-table-column prop="containerNo" label="柜号" width="135"></el-table-column>
        <el-table-column prop="factoryNo" label="厂号" width="85"></el-table-column>
        <el-table-column prop="productionDate" label="生产日期" width="110"></el-table-column>
        <el-table-column prop="expiryDate" label="过期日期" width="110"></el-table-column>
        <el-table-column prop="financingBoxes" label="融资箱数" width="100" align="right"></el-table-column>
        <el-table-column label="预计重量KG" width="125" align="right"><template slot-scope="scope">{{ quantity(scope.row.financingWeightKg) }}</template></el-table-column>
        <el-table-column label="含税采购单价" width="125" align="right"><template slot-scope="scope">{{ price(scope.row.purchaseUnitPrice) }}</template></el-table-column>
        <el-table-column label="参考货值" width="130" align="right"><template slot-scope="scope">{{ money(scope.row.referenceAmount) }}</template></el-table-column>
      </el-table>
      <div class="section-head" style="margin-top:20px"><strong>保证金付款登记</strong><span>{{ detailData.depositRequired === 1 ? '需要保证金' : '不需要保证金' }} · 已登记 {{ money(detailData.depositTotal) }} 元</span></div>
      <div class="support-tip">仅登记，尚未参与赎回、对账抵扣；不减少贷款本金。</div>
      <el-table key="financing-detail-deposits" :data="detailData.depositVoucherList || []" border size="small" style="margin-top:10px">
        <el-table-column prop="paymentDate" label="付款日期" width="110"></el-table-column>
        <el-table-column label="确认付款金额" width="140" align="right"><template slot-scope="scope">{{ money(scope.row.confirmedAmount) }}</template></el-table-column>
        <el-table-column prop="payerName" label="付款主体" min-width="160"></el-table-column>
        <el-table-column prop="payeeName" label="收款主体" min-width="160"></el-table-column>
        <el-table-column prop="serialNo" label="流水号" min-width="170"></el-table-column>
        <el-table-column label="合同分摊" min-width="220"><template slot-scope="scope"><div v-for="item in scope.row.allocationList" :key="item.confirmId">{{ item.confirmContractNo }}：{{ money(item.amount) }}</div></template></el-table-column>
        <el-table-column label="保证金附件（只读）" min-width="230"><template slot-scope="scope"><div v-for="(file, index) in scope.row.files" :key="index">{{ file.fileName }} <el-button type="text" @click="depositFile(detailData.id, scope.row.id, index, true)">预览</el-button><el-button type="text" @click="depositFile(detailData.id, scope.row.id, index, false)">下载</el-button></div></template></el-table-column>
      </el-table>
      <span slot="footer"><el-button type="primary" plain @click="previewVoucher(detailData.id)">预览来款水单</el-button><el-button @click="detailVisible=false">关闭</el-button></span>
    </el-dialog>

    <el-dialog title="补保证金（仅登记）" :visible.sync="depositVisible" width="1080px" top="5vh" :close-on-click-modal="false" :close-on-press-escape="!depositSaving" :show-close="!depositSaving" @close="closeDeposit">
      <div v-loading="depositLoading">
        <div class="section-head"><strong>{{ depositData.financingNo }} / {{ depositData.funderName }}</strong></div>
        <div class="support-tip">只补未登记的合同，本次可先登记部分合同；已登记合同不允许修改、删除或追加。</div>
        <spot-financing-deposit-editor v-if="depositVisible && !depositLoading && depositData.id" ref="supplementDeposit" v-model="depositPayments" :contracts="depositContracts" :disabled="depositSaving" @busy="depositBusy = $event"></spot-financing-deposit-editor>
      </div>
      <span slot="footer"><el-button :disabled="depositSaving" @click="depositVisible=false">取消</el-button><el-button type="primary" :loading="depositSaving" :disabled="depositLoading || depositBusy || !depositContracts.length" @click="saveDeposit">确认登记</el-button></span>
    </el-dialog>
  </div>
</template>

<script>
export default {
  components: { SpotFinancingDepositEditor: () => import('./spot-financing-deposit-editor') },
  data () {
    return {
      queryForm: { keyword: '', status: '' },
      dataList: [],
      dataListLoading: false,
      pageIndex: 1,
      pageSize: 10,
      totalPage: 0,
      createVisible: false,
      detailVisible: false,
      detailData: {},
      depositVisible: false,
      depositLoading: false,
      depositSaving: false,
      depositBusy: false,
      depositData: {},
      depositPayments: [],
      depositRequestSeq: 0,
      submitLoading: false,
      contractOptions: [],
      contractLoading: false,
      contractSearchTimer: null,
      contractRequestSeq: 0,
      contractOptionsLoadedAt: 0,
      selectedConfirmIds: [],
      contractAllocations: [],
      funderOptions: [],
      funderLoading: false,
      candidateList: [],
      candidateLoading: false,
      candidateKeyword: '',
      selectedRows: [],
      selectedRowMap: {},
      recognizeLoading: false,
      financeForm: this.emptyForm(),
      financeRules: {
        funderId: [{ required: true, message: '请选择融资资方', trigger: 'change' }],
        paymentDate: [{ required: true, message: '请选择来款日期', trigger: 'change' }],
        modifiedAmount: [{ required: true, validator: (r, v, cb) => Number(v) > 0 ? cb() : cb(new Error('确认融资本金必须大于0')), trigger: 'blur' }],
        filePath: [{ required: true, message: '请上传并识别资方来款水单', trigger: 'change' }]
      }
    }
  },
  computed: {
    depositContracts () { return (this.depositData.contractList || []).filter(row => row.depositAmount == null) },
    selectedBoxes () { return this.selectedRows.reduce((sum, row) => sum + Number(row.financingBoxes || 0), 0) },
    selectedReferenceAmount () { return this.selectedRows.reduce((sum, row) => sum + this.rowReference(row), 0) },
    allocationTotal () { return this.contractAllocations.reduce((sum, row) => sum + Number(row.allocatedPrincipal || 0), 0) },
    allocationDiff () { return Number(this.financeForm.modifiedAmount || 0) - this.allocationTotal },
    isOverReference () { return Number(this.financeForm.modifiedAmount || 0) > Number(this.selectedReferenceAmount || 0) && this.selectedRows.length > 0 },
    hasContractOverReference () { return this.contractAllocations.some(row => Number(row.allocatedPrincipal || 0) > Number(row.referenceStockValue || 0)) }
  },
  activated () { this.getDataList(); this.loadContractOptions('', false) },
  beforeDestroy () { if (this.contractSearchTimer) clearTimeout(this.contractSearchTimer) },
  methods: {
    emptyForm () { return { funderId: null, paymentDate: '', recognizedAmount: 0, modifiedAmount: 0, filePath: '', fileName: '', rawText: '', payerNameRecognized: '', payerNameModified: '', payeeNameRecognized: '', payeeNameModified: '', serialNoRecognized: '', serialNoModified: '', remark: '', contractList: [], itemList: [], depositRequired: 0, depositVoucherList: [] } },
    getDataList () {
      this.dataListLoading = true
      this.$http({ url: this.$http.adornUrl('/erp/spot-financing/list'), method: 'get', params: this.$http.adornParams({ page: this.pageIndex, limit: this.pageSize, ...this.queryForm }) }).then(({ data }) => {
        if (data && data.code === 0) { this.dataList = data.page.list || []; this.totalPage = data.page.totalCount || 0 } else { this.dataList = []; this.totalPage = 0; this.$message.error(data.msg || '查询失败') }
      }).finally(() => { this.dataListLoading = false })
    },
    sizeChangeHandle (val) { this.pageSize = val; this.pageIndex = 1; this.getDataList() },
    currentChangeHandle (val) { this.pageIndex = val; this.getDataList() },
    openCreate () {
      this.financeForm = this.emptyForm(); this.selectedConfirmIds = []; this.contractAllocations = []; this.candidateList = []; this.selectedRows = []; this.selectedRowMap = {}; this.candidateKeyword = ''; this.createVisible = true
      if (!this.contractOptionsLoadedAt || Date.now() - this.contractOptionsLoadedAt > 30000) this.loadContractOptions('', true)
      this.searchFunders('')
      this.depositBusy = false
    },
    searchContracts (keyword) {
      if (this.contractSearchTimer) clearTimeout(this.contractSearchTimer)
      this.contractSearchTimer = setTimeout(() => this.loadContractOptions(keyword, true), 250)
    },
    loadContractOptions (keyword, showLoading) {
      const requestSeq = ++this.contractRequestSeq
      if (showLoading) this.contractLoading = true
      this.$http({ url: this.$http.adornUrl('/erp/spot-financing/contract-options'), method: 'get', params: this.$http.adornParams({ keyword }, false) }).then(({ data }) => {
        if (requestSeq !== this.contractRequestSeq) return
        const result = data && data.code === 0 ? (data.list || []) : []
        const selectedOptions = this.contractOptions.filter(item => this.selectedConfirmIds.includes(item.id))
        const optionMap = {}
        selectedOptions.concat(result).forEach(item => { optionMap[item.id] = item })
        this.contractOptions = Object.keys(optionMap).map(key => optionMap[key])
        if (!keyword) this.contractOptionsLoadedAt = Date.now()
      }).finally(() => { if (showLoading && requestSeq === this.contractRequestSeq) this.contractLoading = false })
    },
    searchFunders (keyword) {
      this.funderLoading = true
      this.$http({ url: this.$http.adornUrl('/erp/funder-finance/funder-options'), method: 'get', params: this.$http.adornParams({ keyword }, false) }).then(({ data }) => { this.funderOptions = data && data.code === 0 ? (data.list || []) : [] }).finally(() => { this.funderLoading = false })
    },
    contractLabel (item) { return `${item.contractNo || '-'} / ${item.containerNo || '-'} / ${item.buyerPartnerName || '-'}` },
    contractsChange () {
      const allocationMap = {}
      this.contractAllocations.forEach(row => { allocationMap[row.confirmId] = row })
      this.contractAllocations = this.selectedConfirmIds.map(id => {
        if (allocationMap[id]) return allocationMap[id]
        const option = this.contractOptions.find(item => item.id === id) || {}
        return { confirmId: id, confirmContractNo: option.contractNo || '', referenceStockValue: 0, allocatedPrincipal: 0, _manual: false }
      })
      Object.keys(this.selectedRowMap).forEach(key => {
        if (!this.selectedConfirmIds.includes(Number(this.selectedRowMap[key].confirmId))) delete this.selectedRowMap[key]
      })
      this.selectedRows = Object.keys(this.selectedRowMap).map(key => this.selectedRowMap[key])
      this.syncLastAllocation(true)
      this.loadCandidates()
    },
    loadCandidates () {
      if (!this.selectedConfirmIds.length) { this.candidateList = []; return }
      this.candidateLoading = true
      const requests = this.selectedConfirmIds.map(confirmId => this.$http({ url: this.$http.adornUrl('/erp/spot-financing/candidates'), method: 'get', params: this.$http.adornParams({ confirmId, keyword: this.candidateKeyword }, false) }))
      Promise.all(requests).then(responses => {
        const rows = []
        responses.forEach(({ data }) => {
          if (data && data.code === 0) rows.push(...(data.list || []))
        })
        this.candidateList = rows.map(row => {
          const key = this.candidateRowKey(row)
          const selected = this.selectedRowMap[key]
          const candidate = { ...row, financingBoxes: selected ? selected.financingBoxes : row.availableBoxes }
          if (selected) this.selectedRowMap[key] = candidate
          return candidate
        })
        this.selectedRows = Object.keys(this.selectedRowMap).map(key => this.selectedRowMap[key])
        this.$nextTick(() => {
          this.candidateList.forEach(row => { if (this.selectedRowMap[this.candidateRowKey(row)]) this.$refs.candidateTable.toggleRowSelection(row, true) })
        })
      }).finally(() => { this.candidateLoading = false })
    },
    candidateRowKey (row) { return `${row.confirmId || 0}:${row.sourceKey || ''}` },
    selectionChange (rows) {
      this.candidateList.forEach(row => { delete this.selectedRowMap[this.candidateRowKey(row)] })
      rows.forEach(row => { this.selectedRowMap[this.candidateRowKey(row)] = row })
      this.selectedRows = Object.keys(this.selectedRowMap).map(key => this.selectedRowMap[key])
      this.syncAllocationReferences()
    },
    rowSelectable (row) { return Number(row.availableBoxes || 0) > 0 },
    financingBoxesChange () { this.syncAllocationReferences() },
    syncAllocationReferences () {
      this.contractAllocations.forEach(allocation => {
        allocation.referenceStockValue = this.selectedRows.filter(row => Number(row.confirmId) === Number(allocation.confirmId)).reduce((sum, row) => sum + this.rowReference(row), 0)
      })
    },
    financingAmountChange () { this.syncLastAllocation(true) },
    allocationChange (index) {
      if (!this.contractAllocations[index]) return
      this.contractAllocations[index]._manual = true
      if (index < this.contractAllocations.length - 1) this.syncLastAllocation(true)
    },
    syncLastAllocation (force) {
      if (!this.contractAllocations.length) return
      const lastIndex = this.contractAllocations.length - 1
      const last = this.contractAllocations[lastIndex]
      if (!force && last._manual) return
      const previousTotal = this.contractAllocations.slice(0, lastIndex).reduce((sum, row) => sum + Number(row.allocatedPrincipal || 0), 0)
      last.allocatedPrincipal = Math.max(Number(this.financeForm.modifiedAmount || 0) - previousTotal, 0)
      last._manual = false
    },
    recognizeVoucher (request) {
      const form = new FormData(); form.append('file', request.file); this.recognizeLoading = true
      this.$http({ url: this.$http.adornUrl('/erp/spot-financing/voucher/recognize'), method: 'post', timeout: 1000 * 60 * 5, data: form, headers: { 'Content-Type': 'multipart/form-data' } }).then(({ data }) => {
        if (!data || data.code !== 0) { this.$message.error((data && data.msg) || '水单识别失败'); return }
        const voucher = data.voucher || {}
        const serialNo = voucher.transactionNo || voucher.voucherNo || ''
        this.financeForm = {
          ...this.financeForm,
          recognizedAmount: Number(voucher.recognizedAmount || 0),
          modifiedAmount: Number(voucher.recognizedAmount || 0),
          paymentDate: voucher.paymentDate || '',
          filePath: voucher.filePath || '',
          fileName: voucher.fileName || request.file.name,
          rawText: voucher.rawText || '',
          payerNameRecognized: voucher.payerName || '',
          payerNameModified: voucher.payerName || '',
          payeeNameRecognized: voucher.payeeName || '',
          payeeNameModified: voucher.payeeName || '',
          serialNoRecognized: serialNo,
          serialNoModified: serialNo
        }
        this.$nextTick(() => { this.syncLastAllocation(true); this.$refs.financeForm && this.$refs.financeForm.clearValidate('filePath') })
      }).finally(() => { this.recognizeLoading = false })
    },
    submitFinance () {
      if (this.recognizeLoading || this.submitLoading || this.depositBusy) return
      this.$refs.financeForm.validate(valid => {
        if (!valid) return
        if (!this.selectedConfirmIds.length) { this.$message.warning('请至少选择一个确认函合同'); return }
        if (!this.selectedRows.length) { this.$message.warning('请至少勾选一条需要融资的库存'); return }
        if (this.contractAllocations.some(row => !this.selectedRows.some(item => Number(item.confirmId) === Number(row.confirmId)))) { this.$message.warning('每个所选合同都必须勾选融资库存'); return }
        if (this.contractAllocations.some(row => Number(row.allocatedPrincipal || 0) <= 0)) { this.$message.warning('每个合同的分摊融资本金必须大于0'); return }
        if (Math.abs(this.allocationDiff) > 0.005) { this.$message.warning('合同分摊融资本金合计必须等于确认融资本金'); return }
        if (!this.validateDeposit()) return
        if (this.selectedRows.some(row => Number(row.financingBoxes || 0) <= 0 || Number(row.financingBoxes) > Number(row.availableBoxes))) { this.$message.warning('请核对本次融资箱数'); return }
        const doSubmit = () => {
          if (this.recognizeLoading || this.submitLoading || this.depositBusy) return
          if (!this.validateDeposit()) return
          this.submitLoading = true
          const loading = this.$loading({ lock: true, text: '正在确认融资并更新货权...' })
          const payload = { ...this.financeForm, depositVoucherList: this.financeForm.depositRequired === 1 ? this.$refs.newDeposit.payload() : [], contractList: this.contractAllocations.map(({ _manual, ...row }) => ({ ...row, allocatedPrincipal: Number(row.allocatedPrincipal) })), itemList: this.selectedRows.map(row => ({ ...row, financingBoxes: Number(row.financingBoxes) })) }
          this.$http({ url: this.$http.adornUrl('/erp/spot-financing/confirm'), method: 'post', data: this.$http.adornData(payload) }).then(({ data }) => {
            if (data && data.code === 0) { this.$message.success('现货融资确认成功'); this.createVisible = false; this.contractOptionsLoadedAt = 0; this.contractOptions = []; this.getDataList() } else { this.$message.error((data && data.msg) || '确认融资失败') }
          }).finally(() => { this.submitLoading = false; loading.close() })
        }
        if (this.isOverReference || this.hasContractOverReference) { this.$confirm(`融资本金存在超过所选库存参考货值的合同，是否仍要确认？`, '金额核对提醒', { type: 'warning', confirmButtonText: '仍然确认', cancelButtonText: '返回核对' }).then(doSubmit).catch(() => {}) } else doSubmit()
      })
    },
    openDetail (id) { this.detailVisible = true; this.detailData = {}; this.$http({ url: this.$http.adornUrl(`/erp/spot-financing/info/${id}`), method: 'get' }).then(({ data }) => { if (data && data.code === 0) this.detailData = data.financing || {} }) },
    validateDeposit () {
      if (this.financeForm.depositRequired !== 1) return true
      const error = this.$refs.newDeposit ? this.$refs.newDeposit.validate(true) : '请填写合同保证金资料'
      if (error) this.$message.warning(error)
      return !error
    },
    openDeposit (id) {
      if (this.depositSaving) return
      this.depositVisible = true; this.depositLoading = true; this.depositBusy = false; this.depositData = {}; this.depositPayments = []
      const seq = ++this.depositRequestSeq
      this.$http({ url: this.$http.adornUrl(`/erp/spot-financing/info/${id}`), method: 'get' }).then(({ data }) => {
        if (seq !== this.depositRequestSeq || !this.depositVisible) return
        if (!data || data.code !== 0) { this.$message.error((data && data.msg) || '读取融资资料失败'); this.depositVisible = false; return }
        this.depositData = data.financing || {}
        if (this.depositData.depositRequired !== 1 || !this.depositContracts.length) { this.$message.warning('本笔融资无需补保证金，请刷新列表'); this.depositVisible = false }
      }).catch(() => { if (seq === this.depositRequestSeq) this.$message.error('读取融资资料失败') }).finally(() => { if (seq === this.depositRequestSeq) this.depositLoading = false })
    },
    closeDeposit () { this.depositRequestSeq++; this.depositData = {}; this.depositPayments = []; this.depositBusy = false },
    saveDeposit () {
      if (this.depositSaving || this.depositBusy || this.depositLoading || !this.depositData.id) return
      const editor = this.$refs.supplementDeposit
      const error = editor ? editor.validate(false) : '请登记保证金资料'
      if (error) { this.$message.warning(error); return }
      this.depositSaving = true
      this.$http({ url: this.$http.adornUrl(`/erp/spot-financing/deposit/supplement/${this.depositData.id}`), method: 'post', data: this.$http.adornData(editor.payload(), false) }).then(({ data }) => {
        if (data && data.code === 0) { this.$message.success('保证金已登记，本阶段尚未参与抵扣'); this.depositVisible = false; this.getDataList() } else this.$message.error((data && data.msg) || '保证金登记失败')
      }).catch(() => { this.$message.error('保证金登记失败，请刷新核对后重试') }).finally(() => { this.depositSaving = false })
    },
    depositFile (id, voucherId, index, preview) { const token = this.$cookie.get('token'); window.open(this.$http.adornUrl(`/erp/spot-financing/deposit/voucher/download/${id}/${voucherId}?index=${index}&preview=${preview ? 1 : 0}&token=${encodeURIComponent(token)}`), '_blank') },
    previewVoucher (id) { const token = this.$cookie.get('token'); window.open(this.$http.adornUrl(`/erp/spot-financing/voucher/download/${id}?preview=1&token=${encodeURIComponent(token)}`), '_blank') },
    rowWeight (row) { return Number(row.estimatedUnitWeightKg || 0) * Number(row.financingBoxes || 0) },
    rowReference (row) { return this.rowWeight(row) * Number(row.purchaseUnitPrice || 0) },
    money (value) { return Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) },
    quantity (value) { return Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 6 }) },
    price (value) { return Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 6 }) }
  }
}
</script>

<style scoped>
.section-head { display:flex; align-items:center; gap:10px; margin:2px 0 12px; color:#35576f; }
.section-head strong { margin-right:auto; font-size:15px; }
.section-head span { margin-left:8px; font-weight:600; color:#1677a8; }
.option-extra { float:right; margin-left:22px; color:#8b98a3; font-size:12px; }
.file-name { margin-left:12px; color:#566875; }
.support-tip { margin-top:6px; color:#8b98a3; font-size:12px; }
.amount-warning { margin-top:10px; color:#d13c35; font-size:13px; font-weight:600; }
</style>
