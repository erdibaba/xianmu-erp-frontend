<template>
  <div class="mod-erp-stock-adjustment">
    <el-tabs v-model="activeTab" type="border-card" @tab-click="handleTabChange">
      <el-tab-pane v-if="!dataScopeReadonly" label="转仓库" name="WAREHOUSE_TRANSFER">
        <div class="adjust-tip">只调整库存所在仓库，不改变冷冻/冷鲜、生产日期和过期日期。</div>
        <adjustment-panel
          ref="warehousePanel"
          adjustment-type="WAREHOUSE_TRANSFER"
          :warehouse-list="warehouseList">
        </adjustment-panel>
      </el-tab-pane>
      <el-tab-pane v-if="!dataScopeReadonly" label="冷鲜转冷冻" name="FRESH_TO_FROZEN">
        <div class="adjust-tip">只能选择当前非冷冻库存；生产日期不可改，转冷冻后需要重新填写过期日期。</div>
        <adjustment-panel
          ref="freshPanel"
          adjustment-type="FRESH_TO_FROZEN"
          :warehouse-list="warehouseList">
        </adjustment-panel>
      </el-tab-pane>
      <el-tab-pane v-if="isAuth('erp:inventory-adjustment:weight')" label="箱数/重量盘盈盘亏" name="WEIGHT_GAIN_LOSS">
        <div class="adjust-tip weight-adjust-tip">修正当前可售箱数和重量，支持小数箱数及清零；不改变仓库、货权、温区和效期，不联动销售、出库和贷款。</div>
        <adjustment-panel
          ref="weightPanel"
          adjustment-type="WEIGHT_GAIN_LOSS"
          :warehouse-list="warehouseList">
        </adjustment-panel>
      </el-tab-pane>
      <el-tab-pane label="调整记录" name="RECORDS">
        <adjustment-record-panel ref="recordPanel"></adjustment-record-panel>
      </el-tab-pane>
    </el-tabs>
  </div>
</template>

<script>
  import FreshPackagingDialog from './fresh-packaging-dialog'
  import WarehouseItemCounts from './warehouse-item-counts'
  import WarehouseCountSupplementDialog from './warehouse-count-supplement-dialog'
  import { freshPackagingLabel, validateFreshAdjustmentRows } from '@/utils/fresh-packaging'

  const AdjustmentPanel = {
    components: { WarehouseItemCounts },
    name: 'AdjustmentPanel',
    props: {
      adjustmentType: {
        type: String,
        required: true
      },
      warehouseList: {
        type: Array,
        default: () => []
      }
    },
    data () {
      const now = new Date()
      const pad = value => String(value).padStart(2, '0')
      const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
      return {
        query: {
          keyword: '',
          warehouseId: '',
          containerNos: [],
          factoryNo: ''
        },
        dataList: [],
        selectedRows: [],
        adjustList: [],
        warehouseBillingCounts: [],
        containerOptions: [],
        recognizedFileList: [],
        defaultTargetWarehouseId: '',
        defaultTargetWarehouseName: '',
        businessDate: today,
        extendDays: '',
        loading: false,
        containerLoading: false,
        uploadLoading: false,
        submitting: false
      }
    },
    computed: {
      isWarehouseTransfer () {
        return this.adjustmentType === 'WAREHOUSE_TRANSFER'
      },
      isFreshToFrozen () {
        return this.adjustmentType === 'FRESH_TO_FROZEN'
      },
      isWeightGainLoss () {
        return this.adjustmentType === 'WEIGHT_GAIN_LOSS'
      },
      canSubmit () {
        return this.isWeightGainLoss
          ? this.isAuth('erp:inventory-adjustment:weight')
          : this.isAuth('erp:inventory-adjustment:save')
      },
      uploadButtonText () {
        return this.isWarehouseTransfer ? '上传识别转仓库单据' : '上传识别鲜转冻单据'
      },
      uploadLoadingText () {
        return this.isWarehouseTransfer ? '正在识别并归档转仓库单据...' : '正在识别并归档鲜转冻单据...'
      },
      uploadSuccessText () {
        return this.isWarehouseTransfer ? '转仓库单据识别完成' : '鲜转冻单据识别完成'
      },
      uploadFailText () {
        return this.isWarehouseTransfer ? '转仓库单据识别失败' : '鲜转冻单据识别失败'
      },
      targetWarehouseLabel () {
        return this.isWarehouseTransfer ? '目标仓库' : '转入仓库'
      }
    },
    methods: {
      freshPackagingLabel,
      getDataList () {
        if (!this.query.warehouseId) {
          this.$message.warning('请先选择仓库')
          return
        }
        if (!this.query.containerNos || !this.query.containerNos.length) {
          this.$message.warning('请至少选择一个柜号')
          return
        }
        this.loading = true
        this.$http({
          url: this.$http.adornUrl('/erp/inventory-adjustment/lots'),
          method: 'get',
          params: this.$http.adornParams(Object.assign({}, this.query, {
            containerNos: this.query.containerNos.join(','),
            adjustmentType: this.adjustmentType
          }))
        }).then(({data}) => {
          if (data && data.code === 0) {
            this.dataList = (data.list || []).map(item => Object.assign({}, item, {
              transferBoxes: Number(item.adjustableBoxes == null ? item.availableBoxes : item.adjustableBoxes) === 0 ? 0 : '',
              transferPriority: 'AVAILABLE_FIRST',
              transferWeightKg: '',
              targetWarehouseId: '',
              targetWarehouseName: '',
              targetExpiryDate: this.isWarehouseTransfer ? item.expiryDate : ''
            }))
            this.selectedRows = []
          } else {
            this.dataList = []
            this.selectedRows = []
            this.$message.error((data && data.msg) || '获取库存明细失败')
          }
          this.loading = false
        }).catch(() => {
          this.loading = false
        })
      },
      resetQuery () {
        this.query = {
          keyword: '',
          warehouseId: '',
          containerNos: [],
          factoryNo: ''
        }
        this.dataList = []
        this.selectedRows = []
        this.containerOptions = []
      },
      selectionChangeHandle (rows) {
        this.selectedRows = rows || []
      },
      sourceWarehouseChange () {
        this.query.containerNos = []
        this.containerOptions = []
        this.dataList = []
        this.selectedRows = []
        this.remoteSearchContainers('')
      },
      remoteSearchContainers (keyword) {
        if (!this.query.warehouseId) {
          this.containerOptions = []
          return
        }
        this.containerLoading = true
        this.$http({
          url: this.$http.adornUrl('/erp/inventory-adjustment/containers'),
          method: 'get',
          params: this.$http.adornParams({
            adjustmentType: this.adjustmentType,
            warehouseId: this.query.warehouseId,
            keyword: keyword || ''
          })
        }).then(({data}) => {
          const list = (data && data.list) || []
          const selected = this.query.containerNos || []
          this.containerOptions = Array.from(new Set(selected.concat(list)))
          this.containerLoading = false
        }).catch(() => {
          this.containerLoading = false
        })
      },
      targetWarehouseChange (row) {
        const warehouse = this.warehouseList.find(item => String(item.id) === String(row.targetWarehouseId))
        row.targetWarehouseName = warehouse ? warehouse.warehouseName : ''
      },
      defaultTargetWarehouseChange () {
        const warehouse = this.warehouseList.find(item => String(item.id) === String(this.defaultTargetWarehouseId))
        this.defaultTargetWarehouseName = warehouse ? warehouse.warehouseName : ''
      },
      applyDefaultWarehouse () {
        if (!this.defaultTargetWarehouseId) {
          this.$message.warning(`请先选择${this.targetWarehouseLabel}`)
          return
        }
        const rows = this.adjustList
        if (!rows.length) {
          this.$message.warning('请先加入待调整列表')
          return
        }
        rows.forEach(row => {
          this.$set(row, 'targetWarehouseId', this.defaultTargetWarehouseId)
          this.$set(row, 'targetWarehouseName', this.defaultTargetWarehouseName)
        })
      },
      extendExpiryDaysHandle () {
        const days = Number(this.extendDays)
        if (!days || days <= 0) {
          this.$message.warning('请输入大于0的延长天数')
          return
        }
        const rows = this.adjustList
        if (!rows.length) {
          this.$message.warning('请先加入待调整列表')
          return
        }
        let skipped = 0
        rows.forEach(row => {
          const baseDate = this.formatDate(row.expiryDate)
          if (!baseDate) {
            skipped++
            return
          }
          this.$set(row, 'targetExpiryDate', this.addDays(baseDate, days))
        })
        if (skipped > 0) {
          this.$message.warning(`已处理可计算行，${skipped}行缺少原过期日期，请手动填写`)
        }
      },
      beforeUpload (file) {
        const name = String(file.name || '').toLowerCase()
        const valid = ['.jpg', '.jpeg', '.png', '.jfif', '.bmp', '.pdf'].some(ext => name.endsWith(ext))
        if (!valid) {
          this.$message.error('仅支持 JPG / PNG / JFIF / BMP / PDF')
        }
        return valid
      },
      recognizeAdjustmentRequest (request) {
        const formData = new FormData()
        formData.append('adjustmentType', this.adjustmentType)
        formData.append('files', request.file)
        this.uploadLoading = true
        const loading = this.$loading({
          lock: true,
          text: this.uploadLoadingText,
          spinner: 'el-icon-loading',
          background: 'rgba(255, 255, 255, 0.65)'
        })
        this.$http({
          url: this.$http.adornUrl('/erp/inventory-adjustment/recognize'),
          method: 'post',
          timeout: 1000 * 60 * 5,
          data: formData,
          headers: { 'Content-Type': 'multipart/form-data' }
        }).then(({data}) => {
          loading.close()
          this.uploadLoading = false
          if (data && data.code === 0) {
            this.applyRecognizedResult(data.result || {})
            this.$message.success(this.uploadSuccessText)
          } else {
            this.$message.error((data && data.msg) || this.uploadFailText)
          }
        }).catch(() => {
          loading.close()
          this.uploadLoading = false
        })
      },
      applyRecognizedResult (result) {
        this.recognizedFileList = this.recognizedFileList.concat(result.fileList || [])
        let unmatchedCount = 0
        let addedCount = 0
        ;(result.itemList || []).forEach(item => {
          if (!item || !item.matched) {
            unmatchedCount++
            return
          }
          const row = this.buildRecognizedRow(item)
          this.upsertAdjustRow(row)
          addedCount++
        })
        if (unmatchedCount > 0) {
          this.$message.warning(`已加入${addedCount}条匹配明细，${unmatchedCount}条未匹配明细未加入调整列表`)
        }
      },
      buildRecognizedRow (item) {
        const matched = !!item.matched
        return Object.assign({}, item, {
          _unmatched: !matched,
          _recognized: true,
          freshPackagingType: '',
          transferPriority: 'AVAILABLE_FIRST',
          productCode: matched ? item.productCode : item.recognizedProductCode,
          productName: matched ? item.productName : item.recognizedProductName,
          productNameEn: item.productNameEn || '',
          warehouseName: item.warehouseName || '',
          containerNo: item.containerNo || item.recognizedContainerNo || '',
          factoryNo: item.factoryNo || item.recognizedFactoryNo || '',
          temperatureZone: item.temperatureZone || (this.isFreshToFrozen ? '冷鲜' : ''),
          transferBoxes: item.recognizedActualQty == null ? '' : item.recognizedActualQty,
          transferWeightKg: item.recognizedTotalWeightKg || '',
          targetWarehouseId: this.defaultTargetWarehouseId || '',
          targetWarehouseName: this.defaultTargetWarehouseName || '',
          targetExpiryDate: this.isWarehouseTransfer ? item.expiryDate : '',
          lotType: matched ? item.lotType : 'UNMATCHED'
        })
      },
      addSelectedToAdjustList () {
        if (!this.selectedRows.length) {
          this.$message.warning('请先勾选候选库存')
          return
        }
        this.selectedRows.forEach(row => {
          this.upsertAdjustRow(this.buildAdjustRow(row))
        })
        this.$message.success('已加入待调整列表')
      },
      buildAdjustRow (row) {
        return Object.assign({}, row, {
          freshPackagingType: row.freshPackagingType || '',
          transferPriority: row.transferPriority || 'AVAILABLE_FIRST',
          transferBoxes: this.isWeightGainLoss ? row.availableBoxes : (row.transferBoxes == null ? '' : row.transferBoxes),
          transferWeightKg: this.isWeightGainLoss ? row.availableWeightKg : (row.transferWeightKg || ''),
          adjustedWeightKg: this.isWeightGainLoss ? row.availableWeightKg : '',
          adjustedBoxes: this.isWeightGainLoss ? row.availableBoxes : '',
          remark: row.remark || '',
          targetWarehouseId: row.targetWarehouseId || this.defaultTargetWarehouseId || '',
          targetWarehouseName: row.targetWarehouseName || this.defaultTargetWarehouseName || '',
          targetExpiryDate: this.isWarehouseTransfer ? (row.targetExpiryDate || row.expiryDate) : (row.targetExpiryDate || '')
        })
      },
      upsertAdjustRow (row) {
        const index = this.adjustList.findIndex(item => this.sameLot(item, row))
        if (index >= 0) {
          if (this.isFreshToFrozen && this.adjustList.filter(item => this.sameLot(item, row)).length > 1) return this.adjustList[index]
          const merged = Object.assign({}, this.adjustList[index], row)
          this.$set(this.adjustList, index, merged)
          return merged
        }
        this.adjustList.push(row)
        return row
      },
      splitAdjustRow (index) {
        const source = this.adjustList[index]
        if (this.adjustList.filter(row => this.sameLot(row, source)).length >= 2) { this.$message.warning('该来源已拆分，请分别填写原箱／换箱'); return }
        this.adjustList.splice(index + 1, 0, Object.assign({}, source, { freshPackagingType: '', transferBoxes: '', transferWeightKg: '' }))
      },
      removeAdjustRow (index) {
        this.adjustList.splice(index, 1)
      },
      sameLot (left, right) {
        return String(left.ownershipName || '') === String(right.ownershipName || '') &&
          String(left.sourceAdjustmentItemId || '') === String(right.sourceAdjustmentItemId || '') &&
          String(left.inboundItemId || '') === String(right.inboundItemId || '') &&
          String(left.packingItemId || '') === String(right.packingItemId || '') &&
          String(left.batchId || '') === String(right.batchId || '') &&
          String(left.productCode || '') === String(right.productCode || '') &&
          String(left.containerNo || '') === String(right.containerNo || '') &&
          String(left.factoryNo || '') === String(right.factoryNo || '') &&
          this.formatDate(left.productionDate) === this.formatDate(right.productionDate) &&
          this.formatDate(left.expiryDate) === this.formatDate(right.expiryDate)
      },
      async submitHandle () {
        if (this.submitting) return
        if (!this.adjustList.length) {
          this.$message.warning('请先加入待调整列表')
          return
        }
        const message = this.validateRows()
        if (message) {
          this.$message.warning(message)
          return
        }
        this.submitting = true
        let loading
        try {
          const makePayload = () => ({
            adjustmentType: this.adjustmentType,
            warehouseBillingCounts: this.warehouseBillingCounts,
            businessDate: this.businessDate,
            fileList: this.recognizedFileList,
            itemList: this.adjustList.map(row => ({
              sourceAdjustmentItemId: row.sourceAdjustmentItemId,
              sourceOwnershipName: row.ownershipName,
              freshPackagingType: row.freshPackagingType,
              transferPriority: row.transferPriority || 'AVAILABLE_FIRST',
              sourceInboundOrderId: row.inboundOrderId,
              sourceInboundItemId: row.inboundItemId,
              sourcePackingItemId: row.packingItemId,
              sourceBatchId: row.batchId,
              productId: row.productId,
              targetWarehouseId: row.targetWarehouseId,
              targetWarehouseName: row.targetWarehouseName,
              targetExpiryDate: row.targetExpiryDate,
              transferBoxes: Number(row.transferBoxes),
              transferWeightKg: this.normalizeAmount(row.transferWeightKg),
              adjustedWeightKg: this.normalizeAmount(row.adjustedWeightKg),
              adjustedBoxes: this.isWeightGainLoss ? Number(row.adjustedBoxes) : null,
              remark: row.remark
            }))
          })
          if (!this.isWeightGainLoss) {
            if (this.$refs.warehouseCounts && !await this.$refs.warehouseCounts.validate()) return
            if (this._isDestroyed) return
            const version = () => ({ payload: makePayload(), sources: this.adjustList })
            const original = JSON.stringify(version())
            const { boxWeightRows, confirmBoxWeight } = await import('@/utils/box-weight-warning')
            if (original !== JSON.stringify(version())) { this.$message.warning('库存调整资料已变化，请重新核对后提交'); return }
            if (!await confirmBoxWeight(this, () => boxWeightRows(this.adjustList, 'TRANSFER'), { title: this.isWarehouseTransfer ? '倒库' : '鲜转冻', version })) return
          }
          const currentError = this.validateRows()
          if (currentError) { this.$message.warning(currentError); return }
          loading = this.$loading({ lock: true, text: '正在确认库存调整...', spinner: 'el-icon-loading', background: 'rgba(255, 255, 255, 0.65)' })
          const { data } = await this.$http({ url: this.$http.adornUrl('/erp/inventory-adjustment/save'), method: 'post', data: this.$http.adornData(makePayload()) })
          if (data && data.code === 0) {
            this.$message.success('库存调整已确认')
            this.recognizedFileList = []
            this.extendDays = ''
            this.adjustList = []
            this.warehouseBillingCounts = []
            this.selectedRows = []
            this.dataList = []
          } else {
            this.$message.error((data && data.msg) || '库存调整失败')
          }
        } catch (error) {
          this.$message.error(error.message || '库存调整失败，请核对结果后重试')
        } finally {
          this.submitting = false
          if (loading) loading.close()
        }
      },
      validateRows () {
        if (this.isFreshToFrozen) {
          const packagingError = validateFreshAdjustmentRows(this.adjustList, (left, right) => this.sameLot(left, right))
          if (packagingError) return packagingError
        }
        for (let i = 0; i < this.adjustList.length; i++) {
          const row = this.adjustList[i]
          const rowNo = i + 1
          const boxes = Number(row.transferBoxes)
          const weight = Number(this.normalizeAmount(row.transferWeightKg))
          if (row._unmatched) return `第${rowNo}行${this.isFreshToFrozen ? '未匹配到冷鲜库存' : '未匹配到可用库存'}，不能确认调整`
          if (this.isWeightGainLoss) {
            const adjustedWeight = Number(this.normalizeAmount(row.adjustedWeightKg))
            const currentWeight = Number(this.normalizeAmount(row.availableWeightKg))
            const adjustedBoxes = Number(row.adjustedBoxes)
            if (row.adjustedBoxes == null || String(row.adjustedBoxes).trim() === '' || !Number.isFinite(adjustedBoxes) || adjustedBoxes < 0) return `第${rowNo}行请输入非负的盘点后箱数`
            if (this.normalizeAmount(row.adjustedWeightKg) === '' || !Number.isFinite(adjustedWeight) || adjustedWeight < 0) return `第${rowNo}行请输入非负的盘点后重量`
            if (Math.abs(adjustedWeight - currentWeight) < 0.0000005 && Math.abs(adjustedBoxes - Number(row.availableBoxes)) < 0.0005) return `第${rowNo}行盘点后箱数、重量均未变化，无需调整`
            if (!String(row.remark || '').trim()) return `第${rowNo}行请填写盘盈盘亏原因`
            if (String(row.remark || '').trim().length > 200) return `第${rowNo}行盘盈盘亏原因不能超过200字`
            continue
          }
          if (row.transferBoxes == null || String(row.transferBoxes).trim() === '' || !Number.isFinite(boxes)) return `第${rowNo}行请输入调整箱数，仅调整重量时请填写0`
          if (boxes < 0) return `第${rowNo}行调整箱数不能小于0`
          if (boxes > this.adjustable(row, 'Boxes') + 0.0000001) return `第${rowNo}行调整箱数超过可调整箱数；关联计划的占用需先删除出库批次`
          if (!Number.isFinite(weight) || weight <= 0) return `第${rowNo}行调整重量必须大于0`
          if (weight > this.adjustable(row, 'WeightKg') + 0.0000001) return `第${rowNo}行调整重量超过可调整重量；关联计划的占用需先删除出库批次`
          if (this.isWarehouseTransfer) {
            if (!this.businessDate) return '请选择倒库日期'
            if (!row.targetWarehouseId) return `第${rowNo}行请选择目标仓库`
            if (String(row.targetWarehouseId) === String(row.warehouseId)) return `第${rowNo}行目标仓库不能和原仓库相同`
          } else {
            if (!this.businessDate) return '请选择倒库日期'
            if (!row.targetWarehouseId) return `第${rowNo}行请选择转入仓库`
            if (!row.targetExpiryDate) return `第${rowNo}行请输入转冷冻后的过期日期`
          }
        }
        return ''
      },
      normalizeAmount (value) {
        if (value === null || value === undefined) return ''
        return String(value).replace(/,/g, '').trim()
      },
      adjustable (row, dimension) {
        const value = row['adjustable' + dimension]
        return Math.max(0, Number(value == null ? row['available' + dimension] || 0 : value))
      },
      occupiedQuantity (row, dimension) {
        return Number((Number(row['movableOccupied' + dimension] || 0) + Number(row['blockedOccupied' + dimension] || 0)).toFixed(6))
      },
      transferSplit (row) {
        const split = (requested, available, occupied) => {
          const total = Math.max(0, Number(requested) || 0)
          const reserved = row.transferPriority === 'OCCUPIED_FIRST'
            ? Math.min(total, Math.max(0, Number(occupied) || 0))
            : Math.max(0, total - Math.max(0, Number(available) || 0))
          return [total - reserved, reserved]
        }
        const boxes = split(row.transferBoxes, row.availableBoxes, row.movableOccupiedBoxes)
        const weight = split(this.normalizeAmount(row.transferWeightKg), row.availableWeightKg, row.movableOccupiedWeightKg)
        return `可售 ${boxes[0].toFixed(3)}箱 / ${weight[0].toFixed(6)}KG；占用 ${boxes[1].toFixed(3)}箱 / ${weight[1].toFixed(6)}KG`
      },
      canSelectTransfer (row) {
        return this.isWeightGainLoss || this.adjustable(row, 'Boxes') > 0 || this.adjustable(row, 'WeightKg') > 0
      },
      weightVariance (row) {
        const adjusted = Number(this.normalizeAmount(row.adjustedWeightKg))
        const current = Number(this.normalizeAmount(row.availableWeightKg))
        if (!Number.isFinite(adjusted) || !Number.isFinite(current)) return ''
        return (adjusted - current).toFixed(6)
      },
      weightVarianceType (row) {
        const value = Number(this.weightVariance(row))
        if (!value) return '无变化'
        return value > 0 ? '盘盈' : '盘亏'
      },
      formatDate (value) {
        if (!value) return ''
        const text = String(value)
        return text.length >= 10 ? text.substring(0, 10) : text
      },
      addDays (dateText, days) {
        const date = new Date(`${dateText}T00:00:00`)
        date.setDate(date.getDate() + days)
        const year = date.getFullYear()
        const month = String(date.getMonth() + 1).padStart(2, '0')
        const day = String(date.getDate()).padStart(2, '0')
        return `${year}-${month}-${day}`
      }
    },
    template: `
      <div class="adjust-panel">
        <section class="adjust-workflow-card source-card">
          <div class="adjust-card-heading">
            <div>
              <div class="adjust-step-title"><span class="adjust-step-number">1</span>获取待调整库存</div>
              <div class="adjust-step-desc">{{ isWeightGainLoss ? '按效期批次盘点可售箱数、重量，不调整已占用或已出库数据。' : '可以按仓库和柜号查询，也可以上传单据识别。' }}</div>
            </div>
          </div>
          <div class="adjust-source-layout" :class="{ 'query-only': isWeightGainLoss }">
            <div class="adjust-query-area">
              <div class="adjust-area-label">按库存查询</div>
              <el-form :inline="true" :model="query" size="small" class="adjust-query-form">
                <el-form-item label="来源仓库">
                  <el-select v-model="query.warehouseId" filterable clearable placeholder="请选择来源仓库" style="width: 190px;" @change="sourceWarehouseChange">
                    <el-option v-for="item in warehouseList" :key="item.id" :label="item.warehouseName" :value="item.id"></el-option>
                  </el-select>
                </el-form-item>
                <el-form-item label="柜号">
                  <el-select
                    v-model="query.containerNos"
                    multiple
                    filterable
                    remote
                    clearable
                    reserve-keyword
                    :disabled="!query.warehouseId"
                    :loading="containerLoading"
                    :remote-method="remoteSearchContainers"
                    placeholder="请选择柜号"
                    style="width: 260px;">
                    <el-option v-for="item in containerOptions" :key="item" :label="item" :value="item"></el-option>
                  </el-select>
                </el-form-item>
                <el-form-item label="产品">
                  <el-input v-model="query.keyword" placeholder="编码/中文名/英文名" clearable @keyup.enter.native="getDataList()" style="width: 190px;"></el-input>
                </el-form-item>
                <el-form-item label="厂号">
                  <el-input v-model="query.factoryNo" placeholder="请输入厂号" clearable @keyup.enter.native="getDataList()" style="width: 130px;"></el-input>
                </el-form-item>
                <el-form-item class="adjust-query-actions">
                  <el-button type="primary" @click="getDataList()">查询库存</el-button>
                  <el-button @click="resetQuery()">重置</el-button>
                </el-form-item>
              </el-form>
            </div>
            <div v-if="!isWeightGainLoss" class="adjust-upload-area">
              <div class="adjust-area-label">按单据识别</div>
              <div class="adjust-upload-desc">上传单据后，已匹配明细会直接加入待调整列表。</div>
              <el-upload
                action="#"
                :show-file-list="false"
                :http-request="recognizeAdjustmentRequest"
                :before-upload="beforeUpload"
                accept=".jpg,.jpeg,.png,.jfif,.bmp,.pdf">
                <el-button type="warning" :loading="uploadLoading">{{ uploadButtonText }}</el-button>
              </el-upload>
            </div>
          </div>
          <div class="adjust-section-heading">
            <div>
              <div class="adjust-section-title">候选库存列表</div>
              <div class="adjust-section-subtitle">勾选需要处理的库存，再加入待调整列表。</div>
            </div>
            <el-button type="primary" plain size="small" @click="addSelectedToAdjustList()">加入调整列表</el-button>
          </div>
        <el-table ref="candidateTable" :data="dataList" border stripe height="300" v-loading="loading" @selection-change="selectionChangeHandle">
          <el-table-column type="selection" :selectable="canSelectTransfer" width="45" align="center" header-align="center"></el-table-column>
          <el-table-column type="index" label="序号" width="60" align="center" header-align="center"></el-table-column>
          <el-table-column prop="productCode" label="产品编码" width="110" align="center" header-align="center"></el-table-column>
          <el-table-column prop="productName" label="中文名称" min-width="150" show-overflow-tooltip></el-table-column>
          <el-table-column v-if="!isWeightGainLoss" label="库存数量（箱 / KG）" width="265">
            <template slot-scope="scope">
              <div>可售：{{ scope.row.availableBoxes || 0 }}箱 / {{ scope.row.availableWeightKg || 0 }}KG</div>
              <div style="color: #b76a00;">占用未出库：{{ occupiedQuantity(scope.row, 'Boxes') }}箱 / {{ occupiedQuantity(scope.row, 'WeightKg') }}KG</div>
              <div style="font-weight: 600;">可调整：{{ adjustable(scope.row, 'Boxes') }}箱 / {{ adjustable(scope.row, 'WeightKg') }}KG</div>
              <div v-if="Number(scope.row.blockedOccupiedBoxes) > 0 || Number(scope.row.blockedOccupiedWeightKg) > 0" style="color: #c45656;">含关联计划占用，受限部分需先删除批次</div>
            </template>
          </el-table-column>
          <el-table-column prop="productNameEn" label="英文名称" min-width="220" show-overflow-tooltip></el-table-column>
          <el-table-column prop="warehouseName" label="当前仓库" min-width="150" show-overflow-tooltip></el-table-column>
          <el-table-column prop="containerNo" label="柜号" min-width="130" show-overflow-tooltip></el-table-column>
          <el-table-column prop="factoryNo" label="厂号" width="100" align="center" header-align="center"></el-table-column>
          <el-table-column prop="temperatureZone" label="冷冻/冷鲜" width="100" align="center" header-align="center"></el-table-column>
          <el-table-column prop="productionDate" label="生产日期" width="115" align="center" header-align="center">
            <template slot-scope="scope">{{ formatDate(scope.row.productionDate) }}</template>
          </el-table-column>
          <el-table-column prop="expiryDate" label="当前过期日期" width="120" align="center" header-align="center">
            <template slot-scope="scope">{{ formatDate(scope.row.expiryDate) }}</template>
          </el-table-column>
          <el-table-column prop="availableBoxes" label="可售箱数" width="95" align="right" header-align="center"></el-table-column>
          <el-table-column prop="availableWeightKg" label="可售重量KG" width="115" align="right" header-align="center"></el-table-column>
          <el-table-column v-if="!isWeightGainLoss" prop="ownershipName" label="货权" min-width="160" show-overflow-tooltip></el-table-column>
          <el-table-column v-if="!isWeightGainLoss" label="占用箱数" width="115" align="right"><template slot-scope="scope">{{ occupiedQuantity(scope.row, 'Boxes') }}</template></el-table-column>
          <el-table-column v-if="!isWeightGainLoss" label="占用重量KG" width="135" align="right"><template slot-scope="scope">{{ occupiedQuantity(scope.row, 'WeightKg') }}</template></el-table-column>
          <el-table-column v-if="!isWeightGainLoss" prop="movableOccupiedBoxes" label="可转占用箱数" width="125" align="right"></el-table-column>
          <el-table-column v-if="!isWeightGainLoss" prop="movableOccupiedWeightKg" label="可转占用重量KG" width="145" align="right"></el-table-column>
          <el-table-column v-if="!isWeightGainLoss" label="关联计划受限 箱/KG" width="205"><template slot-scope="scope">{{ scope.row.blockedOccupiedBoxes || 0 }} / {{ scope.row.blockedOccupiedWeightKg || 0 }}<div v-if="Number(scope.row.blockedOccupiedBoxes) > 0 || Number(scope.row.blockedOccupiedWeightKg) > 0" style="color: #e6a23c;">需先删除出库批次</div></template></el-table-column>
          <el-table-column v-if="!isWeightGainLoss" prop="adjustableBoxes" label="可调整箱数" width="115"></el-table-column>
          <el-table-column v-if="!isWeightGainLoss" prop="adjustableWeightKg" label="可调整重量KG" width="135"></el-table-column>
          <el-table-column prop="lotType" label="来源" width="90" align="center" header-align="center">
            <template slot-scope="scope">{{ scope.row.lotType === 'ADJUSTMENT' ? '调整后' : '入库' }}</template>
          </el-table-column>
        </el-table>
        </section>

        <section v-if="!isWeightGainLoss" class="adjust-workflow-card batch-setting-card">
          <div class="adjust-card-heading">
            <div>
              <div class="adjust-step-title"><span class="adjust-step-number">2</span>批量设置调整参数</div>
              <div class="adjust-step-desc">批量设置会应用到当前待调整列表，每一行仍可单独修改。</div>
            </div>
          </div>
          <el-form :inline="true" size="small" class="adjust-batch-form">
            <el-form-item label="倒库日期">
              <el-date-picker v-model="businessDate" type="date" value-format="yyyy-MM-dd" placeholder="请选择倒库日期" style="width: 150px;"></el-date-picker>
            </el-form-item>
            <el-form-item :label="targetWarehouseLabel">
              <el-select v-model="defaultTargetWarehouseId" filterable clearable placeholder="请选择仓库" style="width: 210px;" @change="defaultTargetWarehouseChange">
                <el-option v-for="item in warehouseList" :key="item.id" :label="item.warehouseName" :value="item.id"></el-option>
              </el-select>
            </el-form-item>
            <el-form-item>
              <el-button @click="applyDefaultWarehouse()">批量应用{{ targetWarehouseLabel }}</el-button>
            </el-form-item>
            <template v-if="isFreshToFrozen">
              <span class="adjust-batch-divider"></span>
              <el-form-item label="延长过期天数">
                <el-input-number v-model="extendDays" :min="1" :precision="0" :controls="false" style="width: 110px;"></el-input-number>
              </el-form-item>
              <el-form-item>
                <el-button @click="extendExpiryDaysHandle()">批量应用延长天数</el-button>
              </el-form-item>
            </template>
          </el-form>
        </section>

        <section class="adjust-workflow-card adjust-list-card">
          <warehouse-item-counts v-if="!isWeightGainLoss" ref="warehouseCounts" v-model="warehouseBillingCounts" :rows="adjustList" warehouse-field="targetWarehouseId" :date="businessDate || ''" :disabled="submitting"></warehouse-item-counts>
          <div class="adjust-section-heading adjust-list-heading">
            <div>
              <div class="adjust-step-title"><span class="adjust-step-number">{{ isWeightGainLoss ? 2 : 3 }}</span>待调整列表</div>
              <div class="adjust-step-desc">{{ isWeightGainLoss ? '填写盘点后箱数、重量和原因，可单独调整或全部清零；不联动销售、出库和贷款。' : '可按行选择优先可售或优先占用；占用转移后仍占用。关联出库计划需先删除批次。核对分配后再确认。' }}</div>
            </div>
            <el-button v-if="canSubmit" type="success" :loading="submitting" :disabled="submitting" @click="submitHandle()">确认调整</el-button>
          </div>
          <el-table ref="adjustTable" :data="adjustList" border stripe height="360" empty-text="请先查询勾选库存或上传识别单据后加入调整列表">
          <el-table-column type="index" label="序号" width="60" align="center" header-align="center"></el-table-column>
          <el-table-column prop="productCode" label="产品编码" width="110" align="center" header-align="center"></el-table-column>
          <el-table-column prop="productName" label="中文名称" min-width="150" show-overflow-tooltip></el-table-column>
          <el-table-column v-if="!isWeightGainLoss" label="库存数量（箱 / KG）" width="265">
            <template slot-scope="scope">
              <div>可售：{{ scope.row.availableBoxes || 0 }}箱 / {{ scope.row.availableWeightKg || 0 }}KG</div>
              <div style="color: #b76a00;">占用未出库：{{ occupiedQuantity(scope.row, 'Boxes') }}箱 / {{ occupiedQuantity(scope.row, 'WeightKg') }}KG</div>
              <div style="font-weight: 600;">可调整：{{ adjustable(scope.row, 'Boxes') }}箱 / {{ adjustable(scope.row, 'WeightKg') }}KG</div>
              <div v-if="Number(scope.row.blockedOccupiedBoxes) > 0 || Number(scope.row.blockedOccupiedWeightKg) > 0" style="color: #c45656;">含关联计划占用，受限部分需先删除批次</div>
            </template>
          </el-table-column>
          <el-table-column prop="productNameEn" label="英文名称" min-width="220" show-overflow-tooltip></el-table-column>
          <el-table-column prop="warehouseName" label="当前仓库" min-width="150" show-overflow-tooltip></el-table-column>
          <el-table-column prop="containerNo" label="柜号" min-width="130" show-overflow-tooltip></el-table-column>
          <el-table-column prop="factoryNo" label="厂号" width="100" align="center" header-align="center"></el-table-column>
          <el-table-column prop="temperatureZone" label="冷冻/冷鲜" width="100" align="center" header-align="center"></el-table-column>
          <el-table-column prop="productionDate" label="生产日期" width="115" align="center" header-align="center">
            <template slot-scope="scope">{{ formatDate(scope.row.productionDate) }}</template>
          </el-table-column>
          <el-table-column prop="expiryDate" label="当前过期日期" width="120" align="center" header-align="center">
            <template slot-scope="scope">{{ formatDate(scope.row.expiryDate) }}</template>
          </el-table-column>
          <el-table-column prop="availableBoxes" label="可售箱数" width="95" align="right" header-align="center"></el-table-column>
          <el-table-column prop="availableWeightKg" label="可售重量KG" width="115" align="right" header-align="center"></el-table-column>
          <el-table-column v-if="!isWeightGainLoss" prop="recognizedActualQty" label="识别箱数" width="95" align="right" header-align="center"></el-table-column>
          <el-table-column v-if="!isWeightGainLoss" prop="ownershipName" label="货权" min-width="160" show-overflow-tooltip></el-table-column>
          <el-table-column v-if="!isWeightGainLoss" label="占用箱数" width="115" align="right"><template slot-scope="scope">{{ occupiedQuantity(scope.row, 'Boxes') }}</template></el-table-column>
          <el-table-column v-if="!isWeightGainLoss" label="占用重量KG" width="135" align="right"><template slot-scope="scope">{{ occupiedQuantity(scope.row, 'WeightKg') }}</template></el-table-column>
          <el-table-column v-if="!isWeightGainLoss" prop="movableOccupiedBoxes" label="可转占用箱数" width="125" align="right"></el-table-column>
          <el-table-column v-if="!isWeightGainLoss" prop="movableOccupiedWeightKg" label="可转占用重量KG" width="145" align="right"></el-table-column>
          <el-table-column v-if="!isWeightGainLoss" label="关联计划受限 箱/KG" width="205"><template slot-scope="scope">{{ scope.row.blockedOccupiedBoxes || 0 }} / {{ scope.row.blockedOccupiedWeightKg || 0 }}<div v-if="Number(scope.row.blockedOccupiedBoxes) > 0 || Number(scope.row.blockedOccupiedWeightKg) > 0" style="color: #e6a23c;">需先删除出库批次</div></template></el-table-column>
          <el-table-column v-if="!isWeightGainLoss" prop="adjustableBoxes" label="可调整箱数" width="115"></el-table-column>
          <el-table-column v-if="!isWeightGainLoss" prop="adjustableWeightKg" label="可调整重量KG" width="135"></el-table-column>
          <el-table-column v-if="!isWeightGainLoss" label="转移优先级" width="150"><template slot-scope="scope"><el-select v-model="scope.row.transferPriority" size="small"><el-option label="优先可售" value="AVAILABLE_FIRST"></el-option><el-option label="优先占用" value="OCCUPIED_FIRST"></el-option></el-select></template></el-table-column>
          <el-table-column v-if="!isWeightGainLoss" label="本次分配预览" width="330"><template slot-scope="scope">{{ transferSplit(scope.row) }}</template></el-table-column>
          <el-table-column v-if="!isWeightGainLoss" prop="recognizedTotalWeightKg" label="识别重量KG" width="115" align="right" header-align="center"></el-table-column>
          <el-table-column v-if="!isWeightGainLoss" label="调整箱数" width="120" align="center" header-align="center">
            <template slot-scope="scope">
              <el-input-number
                v-model="scope.row.transferBoxes"
                :min="0"
                :precision="3"
                :step="0.001"
                :controls="false"
                size="small"
                style="width: 96px;">
              </el-input-number>
            </template>
          </el-table-column>
          <el-table-column v-if="isFreshToFrozen" label="包装方式（必填）" width="155" align="center">
            <template slot-scope="scope"><el-select v-model="scope.row.freshPackagingType" size="small" clearable placeholder="请选择"><el-option label="原箱" value="ORIGINAL"></el-option><el-option label="换箱" value="REPACK"></el-option></el-select></template>
          </el-table-column>
          <el-table-column v-if="!isWeightGainLoss" label="调整重量KG" width="130" align="center" header-align="center">
            <template slot-scope="scope">
              <el-input v-model="scope.row.transferWeightKg" size="small"></el-input>
            </template>
          </el-table-column>
          <el-table-column v-if="isWeightGainLoss" label="盘点后重量KG" width="150" align="center" header-align="center">
            <template slot-scope="scope">
              <el-input-number v-model="scope.row.adjustedWeightKg" :min="0" :precision="6" :controls="false" size="small" style="width: 125px;"></el-input-number>
            </template>
          </el-table-column>
          <el-table-column v-if="isWeightGainLoss" label="盘点后箱数" width="140" align="center">
            <template slot-scope="scope">
              <el-input-number v-model="scope.row.adjustedBoxes" :min="0" :precision="3" :step="0.001" :controls="false" size="small" style="width: 115px;"></el-input-number>
            </template>
          </el-table-column>
          <el-table-column v-if="isWeightGainLoss" label="差异箱数(+盈/-亏)" width="155" align="right">
            <template slot-scope="scope">{{ (Number(scope.row.adjustedBoxes) - Number(scope.row.availableBoxes)).toFixed(3) }}</template>
          </el-table-column>
          <el-table-column v-if="isWeightGainLoss" label="重量盘盈/亏" width="105" align="center" header-align="center">
            <template slot-scope="scope">
              <el-tag :type="weightVarianceType(scope.row) === '盘盈' ? 'success' : (weightVarianceType(scope.row) === '盘亏' ? 'danger' : 'info')" size="small">
                {{ weightVarianceType(scope.row) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column v-if="isWeightGainLoss" label="差异重量KG" width="125" align="right" header-align="center">
            <template slot-scope="scope">{{ weightVariance(scope.row) }}</template>
          </el-table-column>
          <el-table-column v-if="isWeightGainLoss" label="盘盈盘亏原因" min-width="220" align="center" header-align="center">
            <template slot-scope="scope">
              <el-input v-model="scope.row.remark" maxlength="200" show-word-limit size="small" placeholder="必填，最多200字"></el-input>
            </template>
          </el-table-column>
          <el-table-column v-if="isWarehouseTransfer || isFreshToFrozen" :label="isFreshToFrozen ? '转入仓库' : '目标仓库'" min-width="170" align="center" header-align="center">
            <template slot-scope="scope">
              <el-select v-model="scope.row.targetWarehouseId" filterable clearable size="small" style="width: 150px;" @change="targetWarehouseChange(scope.row)">
                <el-option v-for="item in warehouseList" :key="item.id" :label="item.warehouseName" :value="item.id"></el-option>
              </el-select>
            </template>
          </el-table-column>
          <el-table-column v-if="isFreshToFrozen" label="转冷冻后过期日期" width="170" align="center" header-align="center">
            <template slot-scope="scope">
              <el-date-picker v-model="scope.row.targetExpiryDate" type="date" value-format="yyyy-MM-dd" size="small" style="width: 145px;"></el-date-picker>
            </template>
          </el-table-column>
          <el-table-column prop="matchMessage" label="匹配状态" min-width="230" align="center" header-align="center">
            <template slot-scope="scope">
              <el-tag
                :type="scope.row._unmatched ? 'danger' : 'success'"
                size="small"
                class="match-status-tag"
                :title="scope.row.matchMessage || (scope.row._unmatched ? '未匹配' : '已匹配')">
                {{ scope.row.matchMessage || (scope.row._unmatched ? '未匹配' : '已匹配') }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="lotType" label="来源" width="90" align="center" header-align="center">
            <template slot-scope="scope">{{ scope.row.lotType === 'ADJUSTMENT' ? '调整后' : '入库' }}</template>
          </el-table-column>
          <el-table-column label="操作" width="90" fixed="right" align="center" header-align="center">
            <template slot-scope="scope">
              <el-button v-if="isFreshToFrozen" type="text" size="small" @click="splitAdjustRow(scope.$index)">拆分</el-button>
              <el-button type="text" class="adjust-remove-button" size="small" @click="removeAdjustRow(scope.$index)">移除</el-button>
            </template>
          </el-table-column>
          </el-table>
        </section>
      </div>
    `
  }

  const AdjustmentRecordPanel = {
    components: { FreshPackagingDialog, WarehouseCountSupplementDialog },
    name: 'AdjustmentRecordPanel',
    data () {
      return {
        query: {
          adjustmentNo: '',
          adjustmentType: '',
          keyword: '',
          warehouseName: '',
          containerNo: '',
          factoryNo: '',
          dateRange: []
        },
        dataList: [],
        loading: false,
        exporting: false,
        pageIndex: 1,
        pageSize: 20,
        total: 0,
        requestSeq: 0
      }
    },
    mounted () {
      this.getDataList()
    },
    methods: {
      freshPackagingLabel,
      supplementPackaging (row) { this.$refs.packaging.open(row.itemId) },
      recordParams () {
        return {
          adjustmentNo: (this.query.adjustmentNo || '').trim(),
          adjustmentType: this.query.adjustmentType,
          keyword: this.query.keyword,
          warehouseName: this.query.warehouseName,
          containerNo: this.query.containerNo,
          factoryNo: this.query.factoryNo,
          dateStart: (this.query.dateRange || [])[0] || '',
          dateEnd: (this.query.dateRange || [])[1] || ''
        }
      },
      async exportRecords () {
        if (this.exporting) return
        this.exporting = true
        try {
          const { data } = await this.$http({
            url: this.$http.adornUrl('/erp/inventory-adjustment/records/export'),
            method: 'get',
            params: this.$http.adornParams(this.recordParams()),
            responseType: 'blob'
          })
          if (data.type && (data.type.includes('json') || data.type.includes('text'))) {
            const text = await data.text()
            let message = '导出失败，请重试或重新登录'
            try { message = JSON.parse(text).msg || message } catch (e) { }
            throw new Error(message)
          }
          const url = URL.createObjectURL(data)
          const link = document.createElement('a')
          link.href = url
          link.download = '库存调整记录.xlsx'
          document.body.appendChild(link)
          link.click()
          link.remove()
          setTimeout(() => URL.revokeObjectURL(url), 1000)
        } catch (error) {
          this.$message.error(error.message || '导出失败')
        } finally {
          this.exporting = false
        }
      },
      getDataList () {
        const requestId = ++this.requestSeq
        this.loading = true
        return this.$http({
          url: this.$http.adornUrl('/erp/inventory-adjustment/records'),
          method: 'get',
          params: this.$http.adornParams(Object.assign({}, this.recordParams(), { page: this.pageIndex, limit: this.pageSize }))
        }).then(({data}) => {
          if (requestId !== this.requestSeq) return
          if (data && data.code === 0) {
            const page = data.page || {}
            this.dataList = page.list || data.list || []
            this.total = Number(page.totalCount) || 0
            this.pageIndex = Number(page.currPage) || 1
            this.pageSize = Number(page.pageSize) || this.pageSize
          } else {
            this.dataList = []
            this.total = 0
            this.$message.error((data && data.msg) || '获取调整记录失败')
          }
        }).catch(() => {
          if (requestId !== this.requestSeq) return
          this.dataList = []
          this.total = 0
          this.$message.error('获取调整记录失败，请重试')
        }).finally(() => {
          if (requestId === this.requestSeq) this.loading = false
        })
      },
      searchHandle () {
        this.pageIndex = 1
        return this.getDataList()
      },
      pageSizeChange (size) {
        this.pageSize = size
        return this.searchHandle()
      },
      pageChange (page) {
        this.pageIndex = page
        return this.getDataList()
      },
      rowIndex (index) {
        return (this.pageIndex - 1) * this.pageSize + index + 1
      },
      resetQuery () {
        this.query = {
          adjustmentNo: '',
          adjustmentType: '',
          keyword: '',
          warehouseName: '',
          containerNo: '',
          factoryNo: '',
          dateRange: []
        }
        this.searchHandle()
      },
      formatDate (value) {
        if (!value) return ''
        const text = String(value)
        return text.length >= 10 ? text.substring(0, 10) : text
      },
      formatDateTime (value) {
        if (!value) return ''
        const text = String(value).replace('T', ' ')
        return text.length >= 19 ? text.substring(0, 19) : text
      }
    },
    template: `
      <div class="adjust-record-panel">
        <el-form :inline="true" :model="query" size="small" class="adjust-record-query">
          <el-form-item>
            <el-input v-model="query.adjustmentNo" placeholder="调整单号（模糊查询）" clearable @keyup.enter.native="searchHandle()"></el-input>
          </el-form-item>
          <el-form-item>
            <el-select v-model="query.adjustmentType" clearable placeholder="调整类型" style="width: 150px;">
              <el-option label="转仓库" value="WAREHOUSE_TRANSFER"></el-option>
              <el-option label="冷鲜转冷冻" value="FRESH_TO_FROZEN"></el-option>
              <el-option v-if="dataScopeReadonly || isAuth('erp:inventory-adjustment:weight')" label="箱数/重量盘盈盘亏" value="WEIGHT_GAIN_LOSS"></el-option>
            </el-select>
          </el-form-item>
          <el-form-item>
            <el-input v-model="query.keyword" placeholder="产品/柜号" clearable @keyup.enter.native="searchHandle()"></el-input>
          </el-form-item>
          <el-form-item>
            <el-input v-model="query.warehouseName" placeholder="仓库" clearable @keyup.enter.native="searchHandle()"></el-input>
          </el-form-item>
          <el-form-item>
            <el-input v-model="query.containerNo" placeholder="柜号" clearable @keyup.enter.native="searchHandle()"></el-input>
          </el-form-item>
          <el-form-item>
            <el-input v-model="query.factoryNo" placeholder="厂号" clearable @keyup.enter.native="searchHandle()"></el-input>
          </el-form-item>
          <el-form-item>
            <el-date-picker
              v-model="query.dateRange"
              type="daterange"
              value-format="yyyy-MM-dd"
              start-placeholder="开始日期"
              end-placeholder="结束日期"
              range-separator="至"
              style="width: 240px;">
            </el-date-picker>
          </el-form-item>
          <el-form-item>
            <el-button type="primary" @click="searchHandle()">查询</el-button>
            <el-button @click="resetQuery()">重置</el-button>
            <el-button v-if="isAuth('erp:inventory-adjustment:save') && !dataScopeReadonly" @click="$refs.countSupplement.open()">补录计费品数</el-button>
            <el-button v-if="isAuth('erp:inventory-adjustment:list')" type="success" :loading="exporting" :disabled="exporting" @click="exportRecords()">导出Excel</el-button>
          </el-form-item>
        </el-form>
        <warehouse-count-supplement-dialog v-if="isAuth('erp:inventory-adjustment:save') && !dataScopeReadonly"
                                           ref="countSupplement" adjustment @saved="getDataList()"></warehouse-count-supplement-dialog>
        <fresh-packaging-dialog ref="packaging" @saved="getDataList()"></fresh-packaging-dialog>
        <el-table :data="dataList" border stripe height="650" v-loading="loading">
          <el-table-column label="包装方式" width="125"><template slot-scope="scope">{{ freshPackagingLabel(scope.row) }}</template></el-table-column>
          <el-table-column label="包装补录" width="100" fixed="right"><template slot-scope="scope"><el-button v-if="scope.row.adjustmentType === 'FRESH_TO_FROZEN' && isAuth('erp:inventory-adjustment:save') && !isAuth('erp:data-scope:diao-readonly')" type="text" @click="supplementPackaging(scope.row)">补录包装</el-button></template></el-table-column>
          <el-table-column type="index" :index="rowIndex" label="序号" width="60" align="center" header-align="center"></el-table-column>
          <el-table-column prop="adjustmentNo" label="调整单号" min-width="160" show-overflow-tooltip></el-table-column>
          <el-table-column prop="adjustmentTypeName" label="调整类型" width="110" align="center" header-align="center">
            <template slot-scope="scope">
              <el-tag :type="scope.row.adjustmentType === 'FRESH_TO_FROZEN' ? 'warning' : (scope.row.adjustmentType === 'WEIGHT_GAIN_LOSS' ? 'danger' : 'success')" size="small">{{ scope.row.adjustmentTypeName }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="businessDate" label="倒库日期" width="110" align="center" header-align="center">
            <template slot-scope="scope">{{ formatDate(scope.row.businessDate) }}</template>
          </el-table-column>
          <el-table-column prop="createTime" label="调整时间" width="165" align="center" header-align="center">
            <template slot-scope="scope">{{ formatDateTime(scope.row.createTime) }}</template>
          </el-table-column>
          <el-table-column prop="productCode" label="产品编码" width="110" align="center" header-align="center"></el-table-column>
          <el-table-column prop="productName" label="中文名称" min-width="150" show-overflow-tooltip></el-table-column>
          <el-table-column prop="productNameEn" label="英文名称" min-width="220" show-overflow-tooltip></el-table-column>
          <el-table-column prop="sourceWarehouseName" label="原仓库" min-width="150" show-overflow-tooltip></el-table-column>
          <el-table-column prop="targetWarehouseName" label="目标仓库" min-width="150" show-overflow-tooltip></el-table-column>
          <el-table-column prop="confirmContractNo" label="确认函合同号" min-width="170" show-overflow-tooltip></el-table-column>
          <el-table-column prop="containerNo" label="柜号" min-width="130" show-overflow-tooltip></el-table-column>
          <el-table-column prop="warehouseBillingItemCount" label="本次计费品数" width="112" align="right" header-align="center"></el-table-column>
          <el-table-column prop="factoryNo" label="厂号" width="100" align="center" header-align="center"></el-table-column>
          <el-table-column prop="sourceTemperatureZone" label="原温区" width="90" align="center" header-align="center"></el-table-column>
          <el-table-column prop="targetTemperatureZone" label="目标温区" width="90" align="center" header-align="center"></el-table-column>
          <el-table-column prop="productionDate" label="生产日期" width="115" align="center" header-align="center">
            <template slot-scope="scope">{{ formatDate(scope.row.productionDate) }}</template>
          </el-table-column>
          <el-table-column prop="sourceExpiryDate" label="原过期日期" width="120" align="center" header-align="center">
            <template slot-scope="scope">{{ formatDate(scope.row.sourceExpiryDate) }}</template>
          </el-table-column>
          <el-table-column prop="targetExpiryDate" label="目标过期日期" width="120" align="center" header-align="center">
            <template slot-scope="scope">{{ formatDate(scope.row.targetExpiryDate) }}</template>
          </el-table-column>
          <el-table-column prop="transferBoxes" label="调整箱数" width="100" align="right" header-align="center"></el-table-column>
          <el-table-column prop="beforeBoxes" label="盘点前箱数" width="110" align="right"></el-table-column>
          <el-table-column prop="afterBoxes" label="盘点后箱数" width="110" align="right"></el-table-column>
          <el-table-column prop="boxVariance" label="盘盈/亏箱数" width="110" align="right"></el-table-column>
          <el-table-column prop="transferWeightKg" label="调整重量KG" width="120" align="right" header-align="center"></el-table-column>
          <el-table-column prop="beforeWeightKg" label="调整前重量KG" width="125" align="right" header-align="center">
            <template slot-scope="scope">{{ scope.row.beforeWeightKg == null ? '-' : scope.row.beforeWeightKg }}</template>
          </el-table-column>
          <el-table-column prop="afterWeightKg" label="调整后重量KG" width="125" align="right" header-align="center">
            <template slot-scope="scope">{{ scope.row.afterWeightKg == null ? '-' : scope.row.afterWeightKg }}</template>
          </el-table-column>
          <el-table-column prop="weightVarianceKg" label="差异重量KG" width="120" align="right" header-align="center">
            <template slot-scope="scope">
              <span :class="scope.row.weightVarianceKg > 0 ? 'weight-gain-text' : (scope.row.weightVarianceKg < 0 ? 'weight-loss-text' : '')">
                {{ scope.row.weightVarianceKg == null ? '-' : scope.row.weightVarianceKg }}
              </span>
            </template>
          </el-table-column>
          <el-table-column prop="fileNames" label="归档原件" min-width="180" show-overflow-tooltip></el-table-column>
          <el-table-column prop="remark" label="备注" min-width="160" show-overflow-tooltip></el-table-column>
        </el-table>
        <el-pagination
          :current-page="pageIndex"
          :page-size="pageSize"
          :page-sizes="[20, 50, 100]"
          :total="total"
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="pageSizeChange"
          @current-change="pageChange">
        </el-pagination>
      </div>
    `
  }

  export default {
    components: {
      AdjustmentPanel,
      AdjustmentRecordPanel
    },
    data () {
      return {
        activeTab: this.isAuth('erp:data-scope:diao-readonly') ? 'RECORDS' : 'WAREHOUSE_TRANSFER',
        warehouseList: []
      }
    },
    activated () {
      if (this.dataScopeReadonly) this.activeTab = 'RECORDS'
      this.loadWarehouses()
    },
    methods: {
      freshPackagingLabel,
      handleTabChange () {},
      currentPanel () {
        if (this.activeTab === 'FRESH_TO_FROZEN') return this.$refs.freshPanel
        if (this.activeTab === 'WEIGHT_GAIN_LOSS') return this.$refs.weightPanel
        return this.$refs.warehousePanel
      },
      loadWarehouses () {
        this.$http({
          url: this.$http.adornUrl('/erp/warehouse/select'),
          method: 'get',
          params: this.$http.adornParams()
        }).then(({data}) => {
          this.warehouseList = (data && data.list) || []
        })
      }
    }
  }
</script>

<style>
  .mod-erp-stock-adjustment .adjust-tip {
    margin-bottom: 12px;
    padding: 10px 12px;
    border: 1px solid #d9ecff;
    border-radius: 8px;
    background: #ecf5ff;
    color: #3a6f9f;
    line-height: 1.5;
  }

  .mod-erp-stock-adjustment .weight-adjust-tip {
    border-color: #f3d19e;
    background: #fdf6ec;
    color: #9b641f;
  }

  .adjust-panel {
    padding-bottom: 8px;
  }

  .adjust-panel .adjust-workflow-card {
    margin-bottom: 14px;
    padding: 16px;
    border: 1px solid #dfe8ef;
    border-radius: 10px;
    background: #fff;
    box-shadow: 0 3px 12px rgba(29, 76, 108, 0.05);
  }

  .adjust-panel .adjust-card-heading,
  .adjust-panel .adjust-section-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
  }

  .adjust-panel .adjust-card-heading {
    margin-bottom: 14px;
  }

  .adjust-panel .adjust-step-title {
    display: flex;
    align-items: center;
    color: #183f5a;
    font-size: 16px;
    font-weight: 700;
  }

  .adjust-panel .adjust-step-number {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    margin-right: 8px;
    border-radius: 50%;
    background: #1678b8;
    color: #fff;
    font-size: 13px;
  }

  .adjust-panel .adjust-step-desc {
    margin-top: 5px;
    color: #7c8e9b;
    font-size: 12px;
    line-height: 1.5;
  }

  .adjust-panel .adjust-source-layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 280px;
    gap: 14px;
    margin-bottom: 16px;
  }

  .adjust-panel .adjust-source-layout.query-only {
    grid-template-columns: 1fr;
  }

  .adjust-record-panel .weight-gain-text {
    color: #2d8a58;
    font-weight: 600;
  }

  .adjust-record-panel .weight-loss-text {
    color: #d85050;
    font-weight: 600;
  }

  .adjust-panel .adjust-query-area,
  .adjust-panel .adjust-upload-area {
    padding: 14px;
    border-radius: 8px;
  }

  .adjust-panel .adjust-query-area {
    border: 1px solid #e3ebf0;
    background: #f8fafc;
  }

  .adjust-panel .adjust-upload-area {
    border: 1px dashed #e4b267;
    background: #fff9ef;
  }

  .adjust-panel .adjust-area-label {
    margin-bottom: 12px;
    color: #34556b;
    font-size: 13px;
    font-weight: 700;
  }

  .adjust-panel .adjust-upload-desc {
    min-height: 42px;
    margin-bottom: 12px;
    color: #8b7555;
    font-size: 12px;
    line-height: 1.6;
  }

  .adjust-panel .adjust-query-form,
  .adjust-panel .adjust-batch-form {
    margin-bottom: -10px;
  }

  .adjust-panel .adjust-query-actions {
    margin-left: 4px;
  }

  .adjust-panel .adjust-section-title {
    font-size: 14px;
    font-weight: 600;
    color: #204f74;
  }

  .adjust-panel .adjust-section-subtitle {
    margin-top: 4px;
    font-size: 12px;
    font-weight: normal;
    color: #909399;
  }

  .adjust-panel .batch-setting-card {
    border-color: #cfe3ef;
    background: linear-gradient(135deg, #f4f9fc 0%, #eef6fa 100%);
  }

  .adjust-panel .adjust-batch-form {
    padding: 4px 0 0 32px;
  }

  .adjust-panel .adjust-batch-divider {
    display: inline-block;
    width: 1px;
    height: 28px;
    margin: 1px 18px 0 4px;
    vertical-align: top;
    background: #cbdbe5;
  }

  .adjust-panel .adjust-list-heading {
    margin-bottom: 12px;
  }

  .adjust-panel .adjust-remove-button {
    color: #e05252;
  }

  .adjust-panel .match-status-tag {
    max-width: 100%;
    height: auto;
    line-height: 20px;
    white-space: normal;
    word-break: break-all;
  }

  @media (max-width: 1180px) {
    .adjust-panel .adjust-source-layout {
      grid-template-columns: 1fr;
    }

    .adjust-panel .adjust-upload-area {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
    }

    .adjust-panel .adjust-upload-area .adjust-area-label,
    .adjust-panel .adjust-upload-area .adjust-upload-desc {
      margin-bottom: 0;
    }
  }

  @media (max-width: 768px) {
    .adjust-panel .adjust-workflow-card {
      padding: 12px;
    }

    .adjust-panel .adjust-card-heading,
    .adjust-panel .adjust-section-heading,
    .adjust-panel .adjust-upload-area {
      align-items: flex-start;
      flex-direction: column;
    }

    .adjust-panel .adjust-batch-form {
      padding-left: 0;
    }

    .adjust-panel .adjust-batch-divider {
      display: none;
    }
  }
</style>
