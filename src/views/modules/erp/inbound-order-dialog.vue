<template>
  <el-dialog
    :title="readonly ? '入库单详情' : '入库单维护'"
    :close-on-click-modal="false"
    :visible.sync="visible"
    width="97%"
    top="4vh"
    @opened="onDialogOpened"
    custom-class="inbound-order-dialog-modal">
    <div ref="dialogBody" class="inbound-order-dialog" v-loading="detailLoading">
      <el-alert
        v-if="dataForm.coreLocked"
        class="core-lock-alert"
        :title="dataForm.coreLockMessage || '该入库单核心数据已锁定，如需调整请联系管理员操作'"
        type="warning"
        :closable="false"
        show-icon>
      </el-alert>
      <el-form
        ref="dataForm"
        :model="dataForm"
        :rules="dataRule"
        label-width="110px"
        @keyup.enter.native="dataFormSubmit()">
        <el-row :gutter="20">
          <el-col :span="8">
            <el-form-item label="合同号" prop="contractNo">
              <el-input v-model="dataForm.contractNo" :disabled="readonly"></el-input>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="客户">
              <el-input v-model="dataForm.customerName" disabled></el-input>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="品牌方">
              <el-input v-model="dataForm.brandName" disabled></el-input>
            </el-form-item>
          </el-col>
        </el-row>

        <el-row :gutter="20">
          <el-col :span="8">
            <el-form-item label="入库日期" prop="actualInboundDate">
              <el-date-picker
                v-model="dataForm.actualInboundDate"
                type="date"
                value-format="yyyy-MM-dd"
                format="yyyy-MM-dd"
                style="width:100%;"
                :disabled="readonly">
              </el-date-picker>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="预计到港">
              <el-date-picker
                v-model="dataForm.expectedArrivalDate"
                type="date"
                value-format="yyyy-MM-dd HH:mm:ss"
                style="width:100%;"
                disabled>
              </el-date-picker>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="仓库" prop="warehouseId">
              <el-select
                v-model="dataForm.warehouseId"
                :disabled="readonly"
                filterable
                clearable
                placeholder="请选择仓库"
                style="width:100%;"
                @change="warehouseChangeHandle">
                <el-option
                  v-for="item in warehouseList"
                  :key="item.id"
                  :label="item.warehouseName"
                  :value="item.id">
                </el-option>
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>

        <el-row :gutter="20">
          <el-col :span="8">
            <el-form-item label="集装箱号">
              <el-input v-model="dataForm.containerNo" :disabled="readonly"></el-input>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="司机姓名">
              <el-select
                v-if="!readonly"
                v-model="dataForm.driverId"
                filterable
                clearable
                remote
                reserve-keyword
                :remote-method="searchDrivers"
                :loading="driverLoading"
                placeholder="输入司机姓名/车牌号/手机号/身份证号搜索"
                style="width:100%;"
                @visible-change="driverSelectVisibleChange"
                @change="driverSelectChange">
                <el-option
                  v-for="item in driverOptions"
                  :key="item.id"
                  :label="`${item.driverName} / ${item.plateNo} / ${item.mobile}`"
                  :value="item.id">
                  <div class="driver-option-main">{{ item.driverName }} / {{ item.plateNo }} / {{ item.mobile }}</div>
                  <div class="driver-option-sub">身份证：{{ item.idCardNo || '-' }}</div>
                </el-option>
              </el-select>
              <el-input v-else v-model="dataForm.driverName" disabled></el-input>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="身份证号">
              <el-input v-model="dataForm.idCardNo" disabled></el-input>
            </el-form-item>
          </el-col>
        </el-row>

        <el-row :gutter="20">
          <el-col v-if="readonly" :span="8">
            <el-form-item label="计费品数">
              <el-input :value="inboundBillingItemCount" disabled></el-input>
            </el-form-item>
          </el-col>
          <el-col v-if="false" :span="8">
            <el-form-item label="电话">
              <el-input v-model="dataForm.driverPhone" disabled></el-input>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="客户订单号">
              <el-input v-model="dataForm.customerOrderNo" :disabled="readonly"></el-input>
            </el-form-item>
          </el-col>
        </el-row>

        <el-row :gutter="20">
          <el-col :span="8">
            <el-form-item label="WMS订单号">
              <el-input v-model="dataForm.wmsOrderNo" :disabled="readonly"></el-input>
            </el-form-item>
          </el-col>
          <el-col :span="16">
            <el-form-item label="备注">
              <el-input v-model="dataForm.remark" type="textarea" :disabled="readonly"></el-input>
            </el-form-item>
          </el-col>
        </el-row>

        <div class="archive-action-wrap">
          <el-button size="mini" @click="archiveDialogVisible = true">
            查看归档原件（{{ (dataForm.fileList || []).length }}）
          </el-button>
          <el-button v-if="dataForm.id && isAuth('erp:tradeorder:info')" size="mini" @click="openBoxPhotos">
            查看外箱照片
          </el-button>
          <el-button size="mini" @click="expenseDialogVisible = true">
            查看关联支出费用（{{ (dataForm.expenseList || []).length }}）
          </el-button>
        </div>

        <el-form-item v-if="visible && !readonly && !dataForm.id && !detailLoading" label="外箱照片" required>
          <inbound-box-photo-picker ref="newBoxPhotos" :disabled="saveLoading"></inbound-box-photo-picker>
        </el-form-item>

        <div class="sku-title-row">
          <div class="sub-title">SKU明细</div>
          <div v-if="!readonly">
            <el-button
              size="mini"
              type="success"
              :loading="packingDraftLoading"
              @click="applyPackingDraft()">
              按装箱单数据带入
            </el-button>
            <el-button size="mini" type="primary" @click="addItemRow()">新增明细</el-button>
          </div>
        </div>
        <el-table ref="skuTable" :data="dataForm.itemList" border size="mini" :height="skuTableHeight" :fit="false" class="item-table">
          <el-table-column type="index" label="序号" width="60" align="center"></el-table-column>
          <el-table-column v-if="!readonly" label="操作" width="80" align="center">
            <template slot-scope="scope">
              <el-button type="text" size="small" @click="removeItemRow(scope.$index)">删除</el-button>
            </template>
          </el-table-column>
          <el-table-column label="报损" width="90" align="center">
            <template slot-scope="scope">
              <el-button
                v-if="!readonly"
                type="text"
                size="small"
                @click="openDamageDialog(scope.row)">
                入库报损
              </el-button>
              <span v-else>-</span>
            </template>
          </el-table-column>

          <el-table-column label="SKU" min-width="180">
            <template slot-scope="scope">
              <el-input
                v-model="scope.row.skuCode"
                size="mini"
                :disabled="readonly"
                @change="skuChangeHandle(scope.row)">
              </el-input>
            </template>
          </el-table-column>

          <el-table-column label="产品编码" min-width="240">
            <template slot-scope="scope">
              <el-select
                v-model="scope.row.productId"
                filterable
                clearable
                remote
                reserve-keyword
                size="mini"
                :disabled="readonly"
                :loading="scope.row._productLoading"
                placeholder="请输入产品编码/中文/英文搜索"
                style="width: 100%;"
                @visible-change="(visible) => productSelectVisibleChange(scope.row, visible)"
                :remote-method="(keyword) => remoteSearchProducts(scope.row, keyword)"
                @change="(value) => productSelectChange(scope.row, value)">
                <el-option
                  v-for="item in scope.row._productOptions"
                  :key="item.id"
                  :label="item.productCode"
                  :value="item.id">
                  <div class="product-option-code">{{ item.productCode }}</div>
                  <div class="product-option-name">{{ item.productName || '-' }} / {{ item.productNameEn || '-' }}</div>
                </el-option>
              </el-select>
              <div v-if="!scope.row.productId && scope.row.productCode" class="recognized-product-code">
                识别编码：{{ scope.row.productCode }}
              </div>
            </template>
          </el-table-column>

          <el-table-column prop="productName" label="中文名称" min-width="150" show-overflow-tooltip></el-table-column>
          <el-table-column prop="productNameEn" label="英文名称" min-width="220" show-overflow-tooltip></el-table-column>
          <el-table-column prop="productSpec" label="规格" width="90"></el-table-column>
          <el-table-column label="定量（KG/箱）" width="130" align="right">
            <template slot-scope="scope">{{ packingUnitWeightText(scope.row.packingUnitWeightKg) }}</template>
          </el-table-column>
          <el-table-column prop="unit" label="单位" width="80"></el-table-column>

          <el-table-column label="规格重量" width="110">
            <template slot-scope="scope">
              <el-input-number
                v-model="scope.row.specWeight"
                :disabled="readonly"
                :controls="false"
                :precision="4"
                :min="0"
                size="mini"
                style="width:100%;">
              </el-input-number>
            </template>
          </el-table-column>

          <el-table-column label="预期数" width="90">
            <template slot-scope="scope">
              <el-input-number
                v-model="scope.row.expectedQty"
                :disabled="readonly"
                :controls="false"
                :precision="0"
                :min="0"
                size="mini"
                style="width:100%;">
              </el-input-number>
            </template>
          </el-table-column>

          <el-table-column label="实收数" width="90">
            <template slot-scope="scope">
              <el-input-number
                v-model="scope.row.actualQty"
                :disabled="readonly"
                :controls="false"
                :precision="0"
                :min="0"
                size="mini"
                style="width:100%;">
              </el-input-number>
            </template>
          </el-table-column>

          <el-table-column prop="packingBoxes" label="装箱单箱数" width="100"></el-table-column>
          <el-table-column label="实收重量KG" width="150">
            <template slot-scope="scope"><el-input-number v-model="scope.row.actualWeightKg" :disabled="readonly" :controls="false" :precision="6" :min="0" size="mini" style="width:100%;"></el-input-number></template>
          </el-table-column>
          <el-table-column prop="factoryNo" label="厂号" width="80" show-overflow-tooltip></el-table-column>
          <el-table-column label="报损重量(KG)" width="120" align="right">
            <template slot-scope="scope">{{ formatDamageWeight(scope.row.damageWeightKg) }}</template>
          </el-table-column>

          <el-table-column label="温区" width="90">
            <template slot-scope="scope">
              <el-input v-model="scope.row.temperatureZone" size="mini" :disabled="readonly"></el-input>
            </template>
          </el-table-column>

          <el-table-column label="生产日期" width="130">
            <template slot-scope="scope">
              <el-date-picker
                v-model="scope.row.productionDate"
                type="date"
                value-format="yyyy-MM-dd HH:mm:ss"
                size="mini"
                :disabled="readonly"
                style="width:100%;">
              </el-date-picker>
            </template>
          </el-table-column>

          <el-table-column label="过期日期" width="130">
            <template slot-scope="scope">
              <el-date-picker
                v-model="scope.row.expiryDate"
                type="date"
                value-format="yyyy-MM-dd HH:mm:ss"
                size="mini"
                :disabled="readonly"
                style="width:100%;">
              </el-date-picker>
            </template>
          </el-table-column>

          <el-table-column label="保质期天数" width="100">
            <template slot-scope="scope">
              <el-input-number
                v-model="scope.row.shelfLifeDays"
                :disabled="readonly"
                :controls="false"
                :precision="0"
                :min="0"
                size="mini"
                style="width:100%;">
              </el-input-number>
            </template>
          </el-table-column>
        </el-table>
        <warehouse-item-counts v-if="visible && !readonly && !dataForm.coreLocked" ref="warehouseCounts" v-model="dataForm.warehouseBillingCounts" :rows="[dataForm]" :date="dataForm.actualInboundDate || ''" :disabled="saveLoading"></warehouse-item-counts>
      </el-form>
    </div>

    <span slot="footer" class="dialog-footer">
      <el-button @click="visible = false">取消</el-button>
      <el-button @click="openReceiptCheck">实收明细核对</el-button>
      <el-button v-if="!readonly" type="primary" :loading="saveLoading" @click="dataFormSubmit()">保存</el-button>
    </span>

    <el-dialog title="实收明细核对" :visible.sync="receiptCheckVisible" width="92%" append-to-body>
      <el-alert title="请按生产日期、效期填写实收箱数和重量。未到货批次填0；不按均重推算，原装箱单不变。" type="info" :closable="false"></el-alert>
      <el-table :data="receiptCheckRows" border height="450">
        <el-table-column prop="productCode" label="产品编码" width="110"></el-table-column>
        <el-table-column prop="productName" label="产品名称" min-width="160"></el-table-column>
        <el-table-column label="生产日期" width="120"><template slot-scope="scope">{{ formatDate(scope.row.productionDate) }}</template></el-table-column>
        <el-table-column label="过期日期" width="120"><template slot-scope="scope">{{ formatDate(scope.row.expiryDate) }}</template></el-table-column>
        <el-table-column prop="packingBoxes" label="装箱单箱数" width="100"></el-table-column>
        <el-table-column prop="packingWeightKg" label="装箱单重量KG" width="140"></el-table-column>
        <el-table-column label="实收箱数" width="140"><template slot-scope="scope"><el-input-number v-model="scope.row.actualQty" :disabled="readonly" :controls="false" :min="0" :precision="0" size="mini" style="width:100%;"></el-input-number></template></el-table-column>
        <el-table-column label="实收重量KG" width="160"><template slot-scope="scope"><el-input-number v-model="scope.row.actualWeightKg" :disabled="readonly" :controls="false" :min="0" :precision="6" size="mini" style="width:100%;"></el-input-number></template></el-table-column>
        <el-table-column label="箱数差异" width="110"><template slot-scope="scope">{{ isEmptyNumber(scope.row.actualQty) ? '-' : scope.row.actualQty - (scope.row.packingBoxes || 0) }}</template></el-table-column>
      </el-table>
      <div v-if="dataForm.receiptDifferenceSummary">已保存差异：{{ dataForm.receiptDifferenceSummary }}</div>
      <div v-if="dataForm.receiptDifferenceReason">差异原因：{{ dataForm.receiptDifferenceReason }}</div>
      <span slot="footer"><el-button @click="receiptCheckVisible = false">关闭</el-button><el-button v-if="!readonly" type="primary" @click="applyReceiptCheck">确认实收明细</el-button></span>
    </el-dialog>
    <inbound-box-photos-dialog ref="savedBoxPhotos" @changed="$emit('refreshDataList')"></inbound-box-photos-dialog>
    <el-dialog
      title="归档原件"
      append-to-body
      :visible.sync="archiveDialogVisible"
      width="60%"
      top="10vh">
      <el-table :data="dataForm.fileList" border size="mini" class="archive-dialog-table">
        <el-table-column prop="fileName" label="文件名称" min-width="180" show-overflow-tooltip></el-table-column>
        <el-table-column prop="filePath" label="归档路径" min-width="280" show-overflow-tooltip></el-table-column>
        <el-table-column label="操作" width="120" align="center">
          <template slot-scope="scope">
            <el-button type="text" size="small" @click="previewFile(scope.row)">预览</el-button>
            <el-button type="text" size="small" @click="downloadFile(scope.row)">下载</el-button>
          </template>
        </el-table-column>
      </el-table>
      <span slot="footer" class="dialog-footer">
        <el-button @click="archiveDialogVisible = false">关闭</el-button>
      </span>
    </el-dialog>

    <el-dialog
      title="关联支出费用"
      append-to-body
      :visible.sync="expenseDialogVisible"
      width="72%"
      top="10vh">
      <el-table :data="dataForm.expenseList || []" border size="mini" height="360" class="expense-dialog-table">
        <el-table-column prop="expenseName" label="费用名称" width="120"></el-table-column>
        <el-table-column prop="warehouseName" label="仓库" min-width="150" show-overflow-tooltip></el-table-column>
        <el-table-column prop="temperatureZone" label="温区" width="80" align="center"></el-table-column>
        <el-table-column label="业务日期" width="110" align="center">
          <template slot-scope="scope">{{ formatDate(scope.row.businessStartDate) }}</template>
        </el-table-column>
        <el-table-column label="重量(吨)" width="100" align="right">
          <template slot-scope="scope">{{ formatNumber(scope.row.weightTon, 3) }}</template>
        </el-table-column>
        <el-table-column label="费率" width="90" align="right">
          <template slot-scope="scope">{{ formatNumber(scope.row.rate, 2) }}</template>
        </el-table-column>
        <el-table-column label="金额" width="110" align="right">
          <template slot-scope="scope">{{ formatMoney(scope.row.totalAmount) }}</template>
        </el-table-column>
        <el-table-column prop="remark" label="备注" min-width="185" show-overflow-tooltip></el-table-column>
      </el-table>
      <span slot="footer" class="dialog-footer">
        <el-button @click="expenseDialogVisible = false">关闭</el-button>
      </span>
    </el-dialog>

    <el-dialog
      title="入库报损"
      append-to-body
      :visible.sync="damageDialogVisible"
      width="520px"
      top="12vh">
      <el-form
        ref="damageForm"
        :model="damageForm"
        :rules="damageRule"
        label-width="110px">
        <el-form-item label="产品编码">
          <el-input v-model="damageForm.productCode" disabled></el-input>
        </el-form-item>
        <el-form-item label="中文名称">
          <el-input v-model="damageForm.productName" disabled></el-input>
        </el-form-item>
        <el-form-item label="英文名称">
          <el-input v-model="damageForm.productNameEn" disabled></el-input>
        </el-form-item>
        <el-form-item label="报损重量" prop="damageWeightKg">
          <el-input-number
            v-model="damageForm.damageWeightKg"
            :controls="false"
            :precision="2"
            :min="0"
            size="small"
            style="width: 180px;">
          </el-input-number>
          <span class="damage-unit">KG</span>
        </el-form-item>
        <el-form-item label="报损原因" prop="damageReason">
          <el-input
            v-model="damageForm.damageReason"
            type="textarea"
            :rows="4"
            maxlength="200"
            show-word-limit
            placeholder="请输入报损原因，最多200字">
          </el-input>
        </el-form-item>
      </el-form>
      <span slot="footer" class="dialog-footer">
        <el-button @click="damageDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="damageSaving" @click="saveDamage()">保存</el-button>
      </span>
    </el-dialog>
  </el-dialog>
</template>

<script>
import WarehouseItemCounts from './warehouse-item-counts'
import InboundBoxPhotoPicker from './inbound-box-photo-picker'
import InboundBoxPhotosDialog from './inbound-box-photos-dialog'
export default {
  components: { WarehouseItemCounts, InboundBoxPhotoPicker, InboundBoxPhotosDialog },
  data () {
    return {
      visible: false,
      readonly: false,
      archiveDialogVisible: false,
      expenseDialogVisible: false,
      damageDialogVisible: false,
      detailLoading: false,
      saveLoading: false,
      receiptCheckVisible: false,
      receiptCheckRows: [],
      packingDraftLoading: false,
      damageSaving: false,
      skuTableHeight: 300,
      packingBoxMap: {},
      packingBoxOptionMap: {},
      productList: [],
      warehouseList: [],
      driverOptions: [],
      driverLoading: false,
      currentDamageRow: null,
      damageForm: {
        itemId: '',
        productCode: '',
        productName: '',
        productNameEn: '',
        damageWeightKg: null,
        damageReason: ''
      },
      dataForm: this.defaultForm(),
      dataRule: {
        contractNo: [{ required: true, message: '合同号不能为空', trigger: 'blur' }],
        actualInboundDate: [{ required: true, message: '请选择入库日期', trigger: 'change' }],
        warehouseId: [{ required: true, message: '请选择仓库', trigger: 'change' }]
      },
      damageRule: {
        damageWeightKg: [{ required: true, message: '请输入报损重量', trigger: 'change' }],
        damageReason: [{ max: 200, message: '报损原因最多200字', trigger: 'blur' }]
      }
    }
  },
  computed: {
    inboundBillingItemCount () {
      const { warehouseId, containerNo, warehouseBillingCounts } = this.dataForm
      if (!warehouseId || !containerNo) return ''
      const container = String(containerNo).trim().toUpperCase()
      const count = (warehouseBillingCounts || []).find(row =>
        String(row.warehouseId) === String(warehouseId) &&
        String(row.containerNo || '').trim().toUpperCase() === container)
      return count ? count.itemCount : ''
    }
  },
  mounted () {
    this.updateSkuTableHeight()
    window.addEventListener('resize', this.updateSkuTableHeight)
  },
  beforeDestroy () {
    window.removeEventListener('resize', this.updateSkuTableHeight)
  },
  methods: {
    defaultForm () {
      return {
        id: 0,
        presaleOrderId: 0,
        confirmId: 0,
        brandId: '',
        brandName: '',
        contractNo: '',
        customerName: '',
        warehouseId: '',
        warehouseName: '',
        orderDate: '',
        actualInboundDate: '',
        expectedArrivalDate: '',
        containerNo: '',
        driverId: '',
        driverName: '',
        truckNo: '',
        driverPhone: '',
        idCardNo: '',
        customerOrderNo: '',
        wmsOrderNo: '',
        rawText: '',
        remark: '',
        coreLocked: false,
        coreLockMessage: '',
        fileList: [],
        expenseList: [],
        itemList: [],
        warehouseBillingCounts: []
      }
    },
    init (presaleOrderId, confirmId, readonly) {
      if (typeof confirmId === 'boolean') {
        readonly = confirmId
        confirmId = 0
      }
      this.visible = true
      this.readonly = readonly
      this.$nextTick(this.updateSkuTableHeight)
      this.archiveDialogVisible = false
      this.expenseDialogVisible = false
      this.damageDialogVisible = false
      this.driverOptions = []
      this.dataForm = this.defaultForm()
      this.detailLoading = true
      Promise.all([this.loadProductList(), this.loadWarehouseList(), this.loadPackingBoxMap(presaleOrderId, confirmId)]).then(() => {
        return this.fetchDetail(presaleOrderId, confirmId)
      }).finally(() => {
        this.detailLoading = false
        this.$nextTick(this.updateSkuTableHeight)
      })
    },
    initFromRecognizedResult (presaleOrderId, confirmId, result, inboundOrderId) {
      if (result === undefined) {
        result = confirmId
        confirmId = 0
      }
      const recognizedResult = (result && result.result) || result || {}
      this.visible = true
      this.readonly = false
      this.$nextTick(this.updateSkuTableHeight)
      this.archiveDialogVisible = false
      this.expenseDialogVisible = false
      this.damageDialogVisible = false
      this.driverOptions = []
      this.dataForm = this.defaultForm()
      this.detailLoading = true
      const draft = recognizedResult.inboundDraft || {}
      this.dataForm = this.normalizeForm(Object.assign({}, draft, {
        id: inboundOrderId || draft.id || 0,
        presaleOrderId: presaleOrderId,
        confirmId: confirmId || draft.confirmId || 0
      }))
      this.detailLoading = false
      Promise.all([this.loadProductList(), this.loadWarehouseList(), this.loadPackingBoxMap(presaleOrderId, confirmId)]).then(() => {
        this.syncProductRows(this.dataForm.itemList || [])
        return this.resolveRecognizedDriver()
      }).finally(() => {
        this.detailLoading = false
        this.$nextTick(this.updateSkuTableHeight)
      })
    },
    fetchDetail (presaleOrderId, confirmId) {
      return this.$http({
        url: this.$http.adornUrl(`/erp/inbound/info/${presaleOrderId}`),
        method: 'get',
        params: this.$http.adornParams({
          confirmId: confirmId || 0
        })
      }).then(({ data }) => {
        if (data && data.code === 0) {
          this.dataForm = this.normalizeForm(data.inboundOrder || {})
          if (this.dataForm.coreLocked) {
            this.readonly = true
          }
        } else {
          this.$message.error((data && data.msg) || '加载失败')
        }
      })
    },
    onDialogOpened () {
      if (this.$refs.dialogBody) this.$refs.dialogBody.scrollTop = 0
      this.updateSkuTableHeight()
    },
    updateSkuTableHeight () {
      this.$nextTick(() => {
        const viewportHeight = window.innerHeight || 900
        const fallbackHeight = Math.max(180, Math.min(460, viewportHeight - 510))
        const dialogBody = this.$refs.dialogBody
        const skuTable = this.$refs.skuTable && this.$refs.skuTable.$el
        if (!dialogBody || !skuTable) {
          this.skuTableHeight = fallbackHeight
          return
        }
        const bodyRect = dialogBody.getBoundingClientRect()
        const tableRect = skuTable.getBoundingClientRect()
        // Scrolling the form must not change the table's measured position within it.
        const availableHeight = Math.floor(bodyRect.bottom - tableRect.top - dialogBody.scrollTop - 12)
        this.skuTableHeight = availableHeight > 0
          ? Math.max(180, Math.min(460, availableHeight))
          : fallbackHeight
        this.$nextTick(() => {
          if (this.$refs.skuTable) {
            this.$refs.skuTable.doLayout()
          }
        })
      })
    },
    loadProductList () {
      return this.$http({
        url: this.$http.adornUrl('/erp/product/select'),
        method: 'get',
        params: this.$http.adornParams()
      }).then(({ data }) => {
        this.productList = (data && data.list) || []
      }).catch(() => {
        this.productList = []
      })
    },
    loadWarehouseList () {
      return this.$http({
        url: this.$http.adornUrl('/erp/warehouse/select'),
        method: 'get',
        params: this.$http.adornParams()
      }).then(({ data }) => {
        this.warehouseList = (data && data.list) || []
      }).catch(() => {
        this.warehouseList = []
      })
    },
    loadPackingBoxMap (presaleOrderId, confirmId) {
      return this.$http({
        url: this.$http.adornUrl(`/erp/inbound/packing-boxes/${presaleOrderId}`),
        method: 'get',
        params: this.$http.adornParams({
          confirmId: confirmId || 0
        })
      }).then(({ data }) => {
        this.packingBoxMap = (data && data.packingBoxMap) || {}
        this.packingBoxOptionMap = (data && data.packingBoxOptionMap) || {}
      }).catch(() => {
        this.packingBoxMap = {}
        this.packingBoxOptionMap = {}
      })
    },
    driverSelectVisibleChange (visible) {
      if (visible && !this.driverOptions.length) {
        this.searchDrivers(this.dataForm.driverName || this.dataForm.truckNo || this.dataForm.driverPhone || this.dataForm.idCardNo || '')
      }
    },
    searchDrivers (keyword) {
      this.driverLoading = true
      this.$http({
        url: this.$http.adornUrl('/erp/inbound/driver/select'),
        method: 'get',
        params: this.$http.adornParams({
          keyword: keyword || ''
        })
      }).then(({ data }) => {
        this.driverOptions = data && data.code === 0 ? (data.page.list || []) : []
      }).catch(() => {
        this.driverOptions = []
      }).finally(() => {
        this.driverLoading = false
      })
    },
    driverSelectChange (value) {
      if (!value) {
        this.dataForm.driverId = ''
        return
      }
      const driver = this.driverOptions.find(item => String(item.id) === String(value))
      if (driver) {
        this.applyDriver(driver)
      }
    },
    ensureDriverOption (driver) {
      if (!driver || !driver.id) {
        return
      }
      const exists = this.driverOptions.some(item => String(item.id) === String(driver.id))
      if (!exists) {
        this.driverOptions = [driver].concat(this.driverOptions)
      }
    },
    applyDriver (driver) {
      this.ensureDriverOption(driver)
      this.dataForm.driverId = driver.id
      this.dataForm.driverName = driver.driverName || ''
      this.dataForm.truckNo = driver.plateNo || ''
      this.dataForm.driverPhone = driver.mobile || ''
      this.dataForm.idCardNo = driver.idCardNo || this.dataForm.idCardNo || ''
    },
    normalizePlateNo (value) {
      return String(value || '').trim().toUpperCase()
    },
    normalizeText (value) {
      return String(value || '').trim()
    },
    findExactDriver (drivers) {
      const name = this.normalizeText(this.dataForm.driverName)
      const plate = this.normalizePlateNo(this.dataForm.truckNo)
      const mobile = this.normalizeText(this.dataForm.driverPhone)
      const idCardNo = this.normalizeText(this.dataForm.idCardNo)
      return (drivers || []).find(driver => {
        const driverName = this.normalizeText(driver.driverName)
        const driverPlate = this.normalizePlateNo(driver.plateNo)
        const driverMobile = this.normalizeText(driver.mobile)
        const driverIdCardNo = this.normalizeText(driver.idCardNo)
        if (idCardNo && driverIdCardNo === idCardNo) {
          return true
        }
        return !!(name && plate && mobile &&
          driverName === name && driverPlate === plate && driverMobile === mobile)
      })
    },
    resolveRecognizedDriver () {
      const hasRecognizedDriver = this.dataForm.driverName || this.dataForm.truckNo || this.dataForm.driverPhone || this.dataForm.idCardNo
      if (!hasRecognizedDriver) {
        return Promise.resolve()
      }
      const keyword = this.dataForm.truckNo || this.dataForm.driverPhone || this.dataForm.idCardNo || this.dataForm.driverName || ''
      return this.$http({
        url: this.$http.adornUrl('/erp/inbound/driver/select'),
        method: 'get',
        params: this.$http.adornParams({
          keyword
        })
      }).then(({ data }) => {
        const drivers = data && data.code === 0 ? (data.page.list || []) : []
        this.driverOptions = drivers
        const matched = this.findExactDriver(drivers)
        if (matched) {
          this.applyDriver(matched)
          return
        }
        return this.confirmCreateRecognizedDriver()
      }).catch(() => {
        return this.confirmCreateRecognizedDriver()
      })
    },
    confirmCreateRecognizedDriver () {
      const driver = {
        driverName: this.normalizeText(this.dataForm.driverName),
        plateNo: this.normalizePlateNo(this.dataForm.truckNo),
        mobile: this.normalizeText(this.dataForm.driverPhone),
        idCardNo: this.normalizeText(this.dataForm.idCardNo),
        status: 1
      }
      if (!driver.driverName && !driver.plateNo && !driver.mobile && !driver.idCardNo) {
        return Promise.resolve()
      }
      return this.completeRecognizedDriverForCreate(driver).then(completedDriver => {
        if (!completedDriver) {
          return
        }
        return this.$confirm(
          `识别到司机 ${completedDriver.driverName} / ${completedDriver.plateNo} / ${completedDriver.mobile}，司机档案中不存在，是否新增？`,
          '新增司机信息',
          {
            confirmButtonText: '确认新增',
            cancelButtonText: '暂不新增',
            type: 'warning'
          }
        ).then(() => {
          this.detailLoading = true
          return this.$http({
            url: this.$http.adornUrl('/erp/inbound/driver/save'),
            method: 'post',
            data: this.$http.adornData(completedDriver)
          }).then(({ data }) => {
            if (data && data.code === 0) {
              const savedDriver = data.driver || completedDriver
              this.applyDriver(savedDriver)
              this.$message.success('司机信息已新增并带入')
            } else {
              this.$message.error((data && data.msg) || '新增司机失败')
            }
          }).finally(() => {
            this.detailLoading = false
          })
        })
      }).catch(() => {
        // 用户取消补全或暂不新增时，仅保留OCR识别字段供人工核对。
      })
    },
    completeRecognizedDriverForCreate (driver) {
      const work = Object.assign({}, driver)
      const promptField = (field, title, message, normalizer) => {
        if (work[field]) {
          return Promise.resolve()
        }
        return this.$prompt(message, title, {
          confirmButtonText: '继续',
          cancelButtonText: '暂不新增',
          inputValue: '',
          inputValidator: value => !!this.normalizeText(value) || `${message}不能为空`,
          inputErrorMessage: `${message}不能为空`
        }).then(({ value }) => {
          work[field] = normalizer ? normalizer(value) : this.normalizeText(value)
        })
      }
      return promptField('driverName', '补全司机姓名', '请输入司机姓名')
        .then(() => promptField('plateNo', '补全车牌号', '请输入车牌号', this.normalizePlateNo))
        .then(() => promptField('mobile', '补全手机号', '请输入手机号'))
        .then(() => work)
    },
    normalizeForm (form) {
      const source = form || {}
      const result = Object.assign(this.defaultForm(), source)
      result.fileList = (source.fileList || []).map(item => Object.assign({
        id: 0,
        filePath: '',
        fileName: ''
      }, item))
      result.expenseList = source.expenseList || []
      if (result.driverId && result.driverName) {
        this.ensureDriverOption({
          id: result.driverId,
          driverName: result.driverName,
          plateNo: result.truckNo,
          mobile: result.driverPhone,
          idCardNo: result.idCardNo
        })
      }
      result.itemList = (source.itemList || []).map(item => Object.assign({
        id: 0,
        productId: '',
        productCode: '',
        skuCode: '',
        productName: '',
        productNameEn: '',
        productSpec: '',
        packingUnitWeightKg: null,
        factoryNo: '',
        unit: '',
        expectedQty: 0,
        actualQty: 0,
        actualWeightKg: null,
        receiptBatchList: [],
        packingBoxes: 0,
        damageWeightKg: null,
        damageReason: '',
        temperatureZone: '',
        productionDate: '',
        expiryDate: '',
        shelfLifeDays: 0,
        specWeight: null,
        _productKeyword: '',
        _productPageSize: 15,
        _productLoading: false,
        _productOptions: [],
        _packingItemId: item.packingItemId || '',
        _recognizedProductCode: item.productCode || this.extractProductCodeFromSku(item.skuCode),
        _recognizedProductName: item.productName || '',
        _recognizedProductNameEn: item.productNameEn || ''
      }, item))
      this.syncProductRows(result.itemList)
      return result
    },
    warehouseChangeHandle (value) {
      const warehouse = this.warehouseList.find(item => String(item.id) === String(value))
      this.dataForm.warehouseName = warehouse ? warehouse.warehouseName : ''
    },
    syncProductRows (itemList) {
      itemList.forEach(row => {
        const normalizedCode = this.normalizeProductCode(row.productCode) || this.extractProductCodeFromSku(row.skuCode)
        row._recognizedProductCode = row._recognizedProductCode || normalizedCode
        const product = row.productId
          ? this.productList.find(item => String(item.id) === String(row.productId))
          : this.productList.find(item => String(item.productCode) === normalizedCode)
        if (product) {
          this.applyProductToRow(row, product, itemList)
          return
        }
        // Packing drafts already contain a resolved product; a paginated selector
        // need not include it in the currently loaded options.
        if (row.productId && row.packingItemId) {
          this.assignPackingBoxes(row, normalizedCode, itemList)
          return
        }
        row.productId = ''
        row.productCode = row._recognizedProductCode || normalizedCode || ''
        row.productSpec = ''
        row.unit = ''
        row.packingUnitWeightKg = null
        row.packingBoxes = 0
        row.productName = row._recognizedProductName || row.productName
        row.productNameEn = row._recognizedProductNameEn || row.productNameEn
      })
    },
    defaultItemRow () {
      return {
        id: 0,
        productId: '',
        productCode: '',
        skuCode: '',
        productName: '',
        productNameEn: '',
        productSpec: '',
        packingUnitWeightKg: null,
        factoryNo: '',
        unit: '',
        expectedQty: null,
        actualQty: null,
        actualWeightKg: null,
        receiptBatchList: [],
        packingBoxes: 0,
        damageWeightKg: null,
        damageReason: '',
        temperatureZone: '',
        productionDate: '',
        expiryDate: '',
        shelfLifeDays: null,
        specWeight: null,
        _productKeyword: '',
        _productPageSize: 15,
        _productLoading: false,
        _productOptions: [],
        _packingItemId: '',
        _recognizedProductCode: '',
        _recognizedProductName: '',
        _recognizedProductNameEn: ''
      }
    },
    addItemRow () {
      if (this.readonly) {
        return
      }
      if (!this.dataForm.itemList) {
        this.$set(this.dataForm, 'itemList', [])
      }
      this.dataForm.itemList.push(this.defaultItemRow())
    },
    fillPackingReceiptValues (rows) {
      rows.forEach(item => {
        this.$set(item, 'actualWeightKg', this.isEmptyNumber(item.totalWeightKg) ? null : Number(item.totalWeightKg))
        const option = this.receiptOption(item)
        this.$set(item, 'receiptBatchList', ((option && option.batches) || []).map(batch => ({
          packingBatchId: batch.id,
          actualQty: this.isEmptyNumber(batch.boxCount) ? null : Number(batch.boxCount),
          actualWeightKg: this.isEmptyNumber(batch.weight) ? null : Number(batch.weight)
        })))
      })
    },
    applyPackingDraft () {
      if (this.readonly || this.packingDraftLoading) {
        return
      }
      const hasItems = (this.dataForm.itemList || []).length > 0
      const confirmPromise = hasItems
        ? this.$confirm(
          '按装箱单数据带入将覆盖当前SKU明细，已上传的入库单原件和表头信息会保留，是否继续？',
          '覆盖确认',
          {
            confirmButtonText: '确认带入',
            cancelButtonText: '取消',
            type: 'warning'
          })
        : Promise.resolve()
      confirmPromise.then(() => {
        this.packingDraftLoading = true
        const loading = this.$loading({ lock: true, text: '正在读取装箱单明细...' })
        this.$http({
          url: this.$http.adornUrl(`/erp/inbound/packing-draft/${this.dataForm.presaleOrderId}`),
          method: 'get',
          params: this.$http.adornParams({
            confirmId: this.dataForm.confirmId || 0
          })
        }).then(async ({ data }) => {
          if (!data || data.code !== 0) {
            this.$message.error((data && data.msg) || '装箱单数据带入失败')
            return
          }
          const draft = data.inboundDraft || {}
          await this.loadPackingBoxMap(this.dataForm.presaleOrderId, this.dataForm.confirmId)
          const rows = this.normalizeForm({ itemList: draft.itemList || [] }).itemList
          this.fillPackingReceiptValues(rows)
          if (!rows.length) {
            this.$message.warning('当前装箱单没有可带入的产品明细')
            return
          }
          this.$set(this.dataForm, 'itemList', rows)
          if (!this.dataForm.containerNo && draft.containerNo) {
            this.dataForm.containerNo = draft.containerNo
          }
          this.$message.success(`已按装箱单带入${rows.length}条产品明细，请核对后保存`)
          this.$nextTick(() => {
            this.updateSkuTableHeight()
            if (this.$refs.skuTable) {
              this.$refs.skuTable.doLayout()
            }
          })
        }).catch(error => {
          const responseMsg = (((error || {}).response || {}).data || {}).msg
          this.$message.error(responseMsg || '读取装箱单数据失败')
        }).finally(() => {
          this.packingDraftLoading = false
          loading.close()
        })
      }).catch(() => {})
    },
    removeItemRow (index) {
      if (this.readonly || !this.dataForm.itemList) {
        return
      }
      this.dataForm.itemList.splice(index, 1)
    },
    extractProductCodeFromSku (skuCode) {
      const sku = String(skuCode || '').trim()
      const exact = this.productList.filter(item => sku === item.productCode || sku.startsWith(item.productCode + '-'))
        .sort((a, b) => b.productCode.length - a.productCode.length)
      if (exact.length) return exact[0].productCode
      const text = String(skuCode || '').toUpperCase()
      const fMatch = text.match(/^F(\d{5})(?:-|$)/)
      if (fMatch) {
        return fMatch[1]
      }
      const match = text.match(/^C?(\d{5})(?:-|$)/)
      return match ? match[1] : ''
    },
    normalizeProductCode (code) {
      return String(code || '').trim()
    },
    skuChangeHandle (row) {
      const normalizedCode = this.extractProductCodeFromSku(row.skuCode)
      row._recognizedProductCode = normalizedCode || row._recognizedProductCode || ''
      const product = this.productList.find(item => String(item.productCode) === normalizedCode)
      if (product) {
        this.applyProductToRow(row, product)
        return
      }
      row.productId = ''
      row.productCode = row._recognizedProductCode || normalizedCode || ''
      row.productSpec = ''
      row.unit = ''
      row.packingUnitWeightKg = null
      row.packingBoxes = 0
      row.productName = row._recognizedProductName || row.productName
      row.productNameEn = row._recognizedProductNameEn || row.productNameEn
    },
    applyProductToRow (row, product, itemList) {
      row.productId = product.id
      row.productCode = product.productCode
      row.productName = product.productName || row._recognizedProductName || ''
      row.productNameEn = product.productNameEn || row._recognizedProductNameEn || ''
      row.productSpec = product.productSpec
      row.unit = product.unit
      this.assignPackingBoxes(row, product.productCode, itemList)
      if (!row._productOptions.find(item => String(item.id) === String(product.id))) {
        row._productOptions = [product].concat(row._productOptions)
      }
    },
    assignPackingBoxes (row, productCode, itemList) {
      const options = this.packingBoxOptionMap[String(productCode)] || []
      if (!options.length) {
        row.packingUnitWeightKg = null
        if (this.packingBoxMap[String(productCode)] !== undefined) {
          row.packingBoxes = this.packingBoxMap[String(productCode)] || 0
        }
        return
      }
      const normalizedFactoryNo = this.normalizeFactoryNo(row.factoryNo)
      const usedIds = (itemList || this.dataForm.itemList || [])
        .filter(item => item !== row && item._packingItemId)
        .map(item => String(item._packingItemId))
      let option = row._packingItemId
        ? options.find(item => String(item.packingItemId) === String(row._packingItemId)) : null
      if (!option && normalizedFactoryNo) {
        option = options.find(item =>
          this.normalizeFactoryNo(item.factoryNo) === normalizedFactoryNo &&
          usedIds.indexOf(String(item.packingItemId)) < 0)
      }
      if (!option && row._packingItemId) {
        option = options.find(item => String(item.packingItemId) === String(row._packingItemId))
      }
      if (!option) {
        option = options.find(item => usedIds.indexOf(String(item.packingItemId)) < 0) || options[0]
      }
      row._packingItemId = option.packingItemId
      row.factoryNo = option.factoryNo || row.factoryNo || ''
      row.packingBoxes = this.toNumber(option.totalBoxes)
      row.packingUnitWeightKg = option.productId && row.productId && String(option.productId) === String(row.productId)
        ? this.calculatePackingUnitWeight(option.totalWeightKg, option.totalBoxes)
        : null
    },
    normalizeFactoryNo (factoryNo) {
      return String(factoryNo || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^ME/, '')
    },
    productSelectVisibleChange (row, visible) {
      if (!visible || this.readonly) {
        return
      }
      if (row._productOptions.length > 0) {
        return
      }
      row._productKeyword = row.productCode || this.extractProductCodeFromSku(row.skuCode) || ''
      this.fetchRowProductOptions(row)
    },
    remoteSearchProducts (row, keyword) {
      row._productKeyword = keyword
      this.fetchRowProductOptions(row)
    },
    fetchRowProductOptions (row) {
      row._productLoading = true
      this.$http({
        url: this.$http.adornUrl('/erp/product/selectPage'),
        method: 'get',
        params: this.$http.adornParams({
          page: 1,
          limit: row._productPageSize,
          keyword: row._productKeyword
        })
      }).then(({ data }) => {
        if (data && data.code === 0) {
          row._productOptions = (data.page.list || []).map(item => Object.assign({}, item))
        } else {
          row._productOptions = []
          this.$message.error((data && data.msg) || '获取产品列表失败')
        }
        row._productLoading = false
      }).catch(() => {
        row._productOptions = []
        row._productLoading = false
      })
    },
    productSelectChange (row, value) {
      if (!value) {
        row.productId = ''
        row.productCode = row._recognizedProductCode || ''
        row.productSpec = ''
        row.unit = ''
        row.packingUnitWeightKg = null
        row.packingBoxes = 0
        row.productName = row._recognizedProductName || row.productName
        row.productNameEn = row._recognizedProductNameEn || row.productNameEn
        return
      }
      const product = row._productOptions.find(item => String(item.id) === String(value)) ||
        this.productList.find(item => String(item.id) === String(value))
      if (!product) {
        row.productId = ''
        row.productCode = row._recognizedProductCode || ''
        row.productSpec = ''
        row.unit = ''
        row.packingUnitWeightKg = null
        row.packingBoxes = 0
        row.productName = row._recognizedProductName || row.productName
        row.productNameEn = row._recognizedProductNameEn || row.productNameEn
        return
      }
      this.applyProductToRow(row, product)
    },
    toNumber (value) {
      if (value === '' || value === null || value === undefined) {
        return 0
      }
      const parsed = Number(value)
      return isNaN(parsed) ? 0 : parsed
    },
    calculatePackingUnitWeight (weight, boxes) {
      const totalWeight = Number(weight)
      const totalBoxes = Number(boxes)
      if (!Number.isFinite(totalWeight) || totalWeight < 0 || !Number.isFinite(totalBoxes) || totalBoxes <= 0) {
        return null
      }
      return Number((totalWeight / totalBoxes).toFixed(2))
    },
    packingUnitWeightText (value) {
      if (value === null || value === undefined || String(value).trim() === '') {
        return ''
      }
      const parsed = Number(value)
      return Number.isFinite(parsed) && parsed >= 0 ? parsed.toFixed(2) : ''
    },
    isEmptyNumber (value) {
      return value === '' || value === null || value === undefined
    },
    formatDamageWeight (value) {
      if (value === '' || value === null || value === undefined) {
        return '-'
      }
      const parsed = Number(value)
      return isNaN(parsed) ? '-' : parsed.toFixed(2)
    },
    formatDate (value) {
      if (!value) return '-'
      return String(value).substring(0, 10)
    },
    formatNumber (value, precision) {
      const parsed = Number(value || 0)
      return isNaN(parsed) ? '-' : parsed.toFixed(precision)
    },
    formatMoney (value) {
      const parsed = Number(value || 0)
      if (isNaN(parsed)) return '-'
      return parsed.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    },
    openDamageDialog (row) {
      if (this.readonly) {
        this.$message.error('详情页仅支持查看，请在修改页进行入库报损')
        return
      }
      this.currentDamageRow = row
      this.damageForm = {
        itemId: row.id || '',
        productCode: row.productCode || '',
        productName: row.productName || '',
        productNameEn: row.productNameEn || '',
        damageWeightKg: row.damageWeightKg === '' || row.damageWeightKg === null || row.damageWeightKg === undefined ? null : Number(row.damageWeightKg),
        damageReason: row.damageReason || ''
      }
      this.damageDialogVisible = true
      this.$nextTick(() => {
        if (this.$refs.damageForm) {
          this.$refs.damageForm.clearValidate()
        }
      })
    },
    saveDamage () {
      if (this.readonly) {
        this.$message.error('详情页仅支持查看，请在修改页进行入库报损')
        return
      }
      this.$refs.damageForm.validate((valid) => {
        if (!valid) return false
        if (!this.currentDamageRow) return false
        const damageWeight = this.damageForm.damageWeightKg === '' || this.damageForm.damageWeightKg === null || this.damageForm.damageWeightKg === undefined
          ? null
          : Number(this.damageForm.damageWeightKg).toFixed(2)
        const applyLocal = () => {
          this.currentDamageRow.damageWeightKg = damageWeight
          this.currentDamageRow.damageReason = this.damageForm.damageReason || ''
          this.damageDialogVisible = false
          this.$message.success('报损信息已保存')
        }
        if (!this.damageForm.itemId) {
          applyLocal()
          return
        }
        this.damageSaving = true
        this.$http({
          url: this.$http.adornUrl('/erp/inbound/item/damage'),
          method: 'post',
          data: this.$http.adornData({
            itemId: this.damageForm.itemId,
            damageWeightKg: damageWeight,
            damageReason: this.damageForm.damageReason || ''
          })
        }).then(({ data }) => {
          if (data && data.code === 0) {
            applyLocal()
          } else {
            this.$message.error((data && data.msg) || '报损保存失败')
          }
          this.damageSaving = false
        }).catch(() => {
          this.damageSaving = false
        })
      })
    },
    downloadFile (row) {
      if (!row.id) {
        this.$message.error('缺少归档文件ID')
        return
      }
      const token = this.$cookie.get('token') || ''
      window.open(this.$http.adornUrl(`/erp/inbound/download/file/${row.id}?token=${encodeURIComponent(token)}`), '_blank')
    },
    previewFile (row) {
      if (!row.id) {
        this.$message.error('缺少归档文件ID')
        return
      }
      const token = this.$cookie.get('token') || ''
      window.open(this.$http.adornUrl(`/erp/inbound/download/file/${row.id}?preview=1&token=${encodeURIComponent(token)}`), '_blank')
    },
    receiptOption (item) {
      return (this.packingBoxOptionMap[String(item.productCode)] || []).find(option =>
        String(option.packingItemId) === String(item._packingItemId || item.packingItemId))
    },
    openReceiptCheck () {
      this.receiptCheckRows = []
      ;(this.dataForm.itemList || []).forEach((item, itemIndex) => {
        const option = this.receiptOption(item)
        const batches = (option && option.batches) || []
        const sources = batches.length ? batches : [{ id: null, productionDate: item.productionDate, expiryDate: item.expiryDate, boxCount: option ? option.totalBoxes : 0, weight: option ? option.totalWeightKg : null }]
        sources.forEach(batch => {
          const saved = (item.receiptBatchList || []).find(row => String(row.packingBatchId) === String(batch.id))
          this.receiptCheckRows.push({
            itemIndex,
            packingBatchId: batch.id,
            productCode: item.productCode,
            productName: item.productName,
            productionDate: batch.productionDate,
            expiryDate: batch.expiryDate,
            packingBoxes: batch.boxCount,
            packingWeightKg: batch.weight,
            actualQty: sources.length === 1 ? item.actualQty : (saved ? saved.actualQty : null),
            actualWeightKg: sources.length === 1 ? item.actualWeightKg : (saved ? saved.actualWeightKg : null)
          })
        })
      })
      this.receiptCheckVisible = true
    },
    applyReceiptCheck () {
      if (this.receiptCheckRows.some(row => this.isEmptyNumber(row.actualQty) || this.isEmptyNumber(row.actualWeightKg) || Number(row.actualQty) < 0 || Number(row.actualWeightKg) < 0)) {
        this.$message.error('请填写每个效期的实收箱数和重量，未到货填0')
        return
      }
      ;(this.dataForm.itemList || []).forEach((item, index) => {
        const rows = this.receiptCheckRows.filter(row => row.itemIndex === index)
        this.$set(item, 'actualQty', rows.reduce((sum, row) => sum + Number(row.actualQty), 0))
        this.$set(item, 'actualWeightKg', Number(rows.reduce((sum, row) => sum + Number(row.actualWeightKg), 0).toFixed(6)))
        this.$set(item, 'receiptBatchList', rows.filter(row => row.packingBatchId).map(row => ({ packingBatchId: row.packingBatchId, actualQty: row.actualQty, actualWeightKg: row.actualWeightKg })))
      })
      this.receiptCheckVisible = false
    },
    openBoxPhotos () {
      const editable = this.isAuth('erp:tradeorder:update') && !this.dataScopeReadonly
      this.$refs.savedBoxPhotos.open(this.dataForm.id, this.dataForm.contractNo, editable)
    },
    dataFormSubmit () {
      if (this.readonly || this.saveLoading) {
        return
      }
      this.$refs.dataForm.validate(async (valid) => {
        if (!valid) {
          return false
        }
        if (this.$refs.warehouseCounts && !await this.$refs.warehouseCounts.validate()) return false
        if (this.saveLoading || this.visible === false || this._isDestroyed) return false
        const picker = this.$refs.newBoxPhotos
        if (!this.dataForm.id && (!picker || !picker.photos.length)) {
          this.$message.error('请至少上传一张外箱照片')
          return false
        }
        const itemList = this.dataForm.itemList || []
        const invalidProductRow = itemList.find(item => !item.productId || !String(item.productCode || '').trim())
        if (invalidProductRow) {
          this.$message.error(`第${itemList.indexOf(invalidProductRow) + 1}行产品编码未选择`)
          return false
        }
        const invalidSkuRow = itemList.find(item => !String(item.skuCode || '').trim())
        if (invalidSkuRow) {
          this.$message.error(`第${itemList.indexOf(invalidSkuRow) + 1}行SKU不能为空`)
          return false
        }
        const invalidExpectedQtyRow = itemList.find(item => this.isEmptyNumber(item.expectedQty))
        if (invalidExpectedQtyRow) {
          this.$message.error(`第${itemList.indexOf(invalidExpectedQtyRow) + 1}行预期数不能为空`)
          return false
        }
        const invalidActualQtyRow = itemList.find(item => this.isEmptyNumber(item.actualQty))
        if (invalidActualQtyRow) {
          this.$message.error(`第${itemList.indexOf(invalidActualQtyRow) + 1}行实收数不能为空`)
          return false
        }
        if (!itemList.length || itemList.some(item => this.isEmptyNumber(item.actualWeightKg))) {
          this.$message.error('请填写实收重量，并核对实收效期明细')
          this.openReceiptCheck()
          return
        }
        const incomplete = itemList.some(item => {
          const option = this.receiptOption(item)
          const batches = (option && option.batches) || []
          if (batches.length <= 1) {
            this.$set(item, 'receiptBatchList', batches.map(batch => ({ packingBatchId: batch.id, actualQty: item.actualQty, actualWeightKg: item.actualWeightKg })))
            return false
          }
          const receipts = item.receiptBatchList || []
          return receipts.length !== batches.length || receipts.some(row => !batches.find(batch => String(batch.id) === String(row.packingBatchId))) ||
            receipts.reduce((sum, row) => sum + Number(row.actualQty), 0) !== Number(item.actualQty) ||
            Math.abs(receipts.reduce((sum, row) => sum + Number(row.actualWeightKg), 0) - Number(item.actualWeightKg)) > 0.0000001
        })
        if (incomplete) {
          this.$message.error('请按效期核对实收明细，合计需与实收总数及重量一致')
          this.openReceiptCheck()
          return
        }
        const payload = this.buildSubmitData()
        payload.receiptDifferenceConfirmed = false
        const difference = this.validatePackingBoxMatch(itemList)
        this.saveLoading = true
        if (difference) {
          try {
            const { value } = await this.$prompt(difference + '。库存按实收数和实收重量入账，原装箱单不变。请填写差异原因后确认保存。', '差异入库确认', {
              inputType: 'textarea',
              inputValue: this.dataForm.receiptDifferenceReason || '',
              inputValidator: value => (String(value || '').trim().length > 0 && String(value || '').trim().length <= 500) || '请填写1至500字差异原因',
              confirmButtonText: '确认差异并保存',
              cancelButtonText: '返回核对',
              closeOnClickModal: false
            })
            payload.receiptDifferenceReason = String(value).trim()
            payload.receiptDifferenceConfirmed = true
          } catch (e) {
            this.saveLoading = false
            return
          }
        }
        const request = this.dataForm.id ? {
          url: this.$http.adornUrl('/erp/inbound/update'),
          method: 'post',
          data: this.$http.adornData(payload)
        } : this.newInboundPhotoRequest(payload, picker)
        this.$http(request).then(({ data }) => {
          if (data && data.code === 0) {
            this.$message.success('保存成功')
            this.visible = false
            this.$emit('refreshDataList')
          } else {
            this.$message.error((data && data.msg) || '保存失败')
          }
          this.saveLoading = false
        }).catch(() => {
          this.saveLoading = false
        })
      })
    },
    newInboundPhotoRequest (payload, picker) {
      const data = new FormData()
      data.append('order', new Blob([JSON.stringify(payload)], { type: 'application/json' }))
      picker.appendTo(data)
      return {
        url: this.$http.adornUrl('/erp/inbound/save-with-box-photos'),
        method: 'post',
        data,
        headers: { 'Content-Type': 'multipart/form-data' }
      }
    },
    buildSubmitData () {
      return Object.assign({}, this.dataForm, {
        warehouseName: this.dataForm.warehouseName,
        fileList: (this.dataForm.fileList || []).map(item => ({
          id: item.id,
          filePath: item.filePath,
          fileName: item.fileName
        })),
        itemList: (this.dataForm.itemList || []).map(item => ({
          id: item.id,
          productId: item.productId,
          productCode: item.productCode,
          skuCode: item.skuCode,
          productName: item.productName,
          productNameEn: item.productNameEn,
          productSpec: item.productSpec,
          unit: item.unit,
          expectedQty: item.expectedQty,
          actualQty: item.actualQty,
          actualWeightKg: item.actualWeightKg,
          receiptBatchList: (item.receiptBatchList || []).map(row => ({ packingBatchId: row.packingBatchId, actualQty: row.actualQty, actualWeightKg: row.actualWeightKg })),
          packingBoxes: item.packingBoxes,
          packingItemId: item._packingItemId || item.packingItemId || null,
          factoryNo: item.factoryNo,
          damageWeightKg: item.damageWeightKg,
          damageReason: item.damageReason,
          temperatureZone: item.temperatureZone,
          productionDate: item.productionDate,
          expiryDate: item.expiryDate,
          shelfLifeDays: item.shelfLifeDays,
          specWeight: item.specWeight
        }))
      })
    },
    validatePackingBoxMatch (itemList) {
      const actualQtyByCode = {}
      const packingBoxesByCode = this.packingBoxMap
      const differences = []
      ;(itemList || []).forEach(item => {
        const productCode = String(item.productCode || '').trim()
        if (!productCode) {
          return
        }
        actualQtyByCode[productCode] = this.toNumber(actualQtyByCode[productCode]) + this.toNumber(item.actualQty)
        const option = this.receiptOption(item)
        if (option && Number(option.totalBoxes) !== Number(item.actualQty)) {
          differences.push(`产品${productCode}厂号${option.factoryNo || '-'}装箱${option.totalBoxes}箱，实收${item.actualQty}箱`)
        }
        if (option && option.totalWeightKg !== null && option.totalWeightKg !== undefined && Math.abs(Number(item.actualWeightKg) - Number(option.totalWeightKg)) > 0.0000001) {
          differences.push(`产品${productCode}装箱${option.totalWeightKg}KG，实收${item.actualWeightKg}KG`)
        }
        ;(item.receiptBatchList || []).forEach(receipt => {
          const batch = option && (option.batches || []).find(row => String(row.id) === String(receipt.packingBatchId))
          if (batch && (Number(batch.boxCount) !== Number(receipt.actualQty) || (batch.weight !== null && batch.weight !== undefined && Math.abs(Number(batch.weight) - Number(receipt.actualWeightKg)) > 0.0000001))) {
            differences.push(`产品${productCode}效期${this.formatDate(batch.expiryDate)}：装箱${batch.boxCount}箱/${batch.weight == null ? '-' : batch.weight}KG，实收${receipt.actualQty}箱/${receipt.actualWeightKg}KG`)
          }
        })
      })
      Array.from(new Set(Object.keys(packingBoxesByCode).concat(Object.keys(actualQtyByCode)))).forEach(code => {
        const expected = this.toNumber(packingBoxesByCode[code])
        const actual = this.toNumber(actualQtyByCode[code])
        if (actual !== expected) differences.push(`产品${code}装箱${expected}箱，实收${actual}箱，${actual < expected ? '少' : '多'}${Math.abs(actual - expected)}箱`)
      })
      const totalActualQty = Object.keys(actualQtyByCode).reduce((sum, productCode) => sum + this.toNumber(actualQtyByCode[productCode]), 0)
      const totalPackingBoxes = Object.keys(packingBoxesByCode).reduce((sum, productCode) => sum + this.toNumber(packingBoxesByCode[productCode]), 0)
      if (totalActualQty !== totalPackingBoxes) {
        differences.push(`合计装箱${totalPackingBoxes}箱，实收${totalActualQty}箱，差异${totalActualQty - totalPackingBoxes}箱`)
      }
      return differences.join('；')
    }
  }
}
</script>

<style scoped>
.inbound-order-dialog {
  height: calc(100vh - 246px);
  max-height: calc(100vh - 246px);
  overflow-x: hidden;
  overflow-y: auto;
  padding: 0 4px 0 0;
}

.core-lock-alert {
  margin-bottom: 12px;
}

.inbound-order-dialog /deep/ .el-form-item {
  margin-bottom: 14px;
}

.sub-title {
  font-size: 14px;
  font-weight: 600;
  margin: 10px 0 8px;
}

.sku-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 10px 0 8px;
}

.sku-title-row .sub-title {
  margin: 0;
}

.archive-action-wrap {
  margin: 2px 0 8px;
}

.item-table /deep/ .el-table__body-wrapper {
  overflow: auto !important;
}

.item-table {
  margin-bottom: 8px;
}

.item-table /deep/ .el-table__fixed-right {
  height: auto !important;
}

.archive-dialog-table /deep/ .el-table__body-wrapper {
  height: 150px;
  max-height: 150px;
  overflow-y: auto;
}

.damage-unit {
  margin-left: 8px;
  color: #606266;
}

.product-option-code {
  color: #303133;
  font-weight: 600;
  line-height: 18px;
}

.product-option-name {
  color: #909399;
  font-size: 12px;
  line-height: 18px;
}

.recognized-product-code {
  margin-top: 4px;
  color: #E6A23C;
  font-size: 12px;
  line-height: 16px;
}

.driver-option-main {
  color: #303133;
  font-weight: 600;
  line-height: 18px;
}

.driver-option-sub {
  color: #909399;
  font-size: 12px;
  line-height: 18px;
}
</style>
