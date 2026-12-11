<template>
  <div class="mod-erp-sale-order">
    <el-alert
      title="目前仅支持新建现货单，历史期货单可继续查询和处理。现货单从共享库存中按确认函、产品及生产日期选择；跳过更早确认函库存时会提交货物风控审核。"
      type="info"
      :closable="false"
      show-icon>
    </el-alert>

    <el-form :inline="true" :model="queryForm" style="margin-top: 15px;">
      <el-form-item>
        <el-input
          v-model="queryForm.keyword"
          placeholder="销售单号 / 合同号 / 出库批次号 / 二批商 / 销售 / 仓库"
          clearable
          @keyup.enter.native="searchHandle()">
        </el-input>
      </el-form-item>
      <el-form-item>
        <el-select v-model="queryForm.saleType" clearable placeholder="销售类型" style="width: 140px;">
          <el-option
            v-for="item in saleTypeOptions"
            :key="item.value"
            :label="item.label"
            :value="item.value">
          </el-option>
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-select v-model="queryForm.orderSource" clearable placeholder="来源（全部）" style="width: 135px;" @change="searchHandle">
          <el-option label="牧链" value="MULIAN"></el-option>
          <el-option label="系统自建" value="ERP"></el-option>
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-select v-model="queryForm.status" clearable placeholder="流程状态" style="width: 180px;">
          <el-option
            v-for="item in statusOptions"
            :key="item.value"
            :label="item.label"
            :value="item.value">
          </el-option>
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-select v-model="queryForm.riskStatus" clearable placeholder="审核状态（全部）" style="width: 170px;">
          <el-option label="全部" value=""></el-option>
          <el-option label="待审核" value="PENDING"></el-option>
          <el-option label="已通过" value="APPROVED"></el-option>
          <el-option label="已驳回" value="REJECTED"></el-option>
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-select v-model="queryForm.depositStatus" clearable placeholder="定金状态（全部）" style="width: 152px;" @change="searchHandle">
          <el-option v-for="(label, value) in depositLabels" :key="value" :label="label" :value="value"></el-option>
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-select v-model="queryForm.completionStatus" clearable placeholder="出清状态（全部）" style="width: 152px;" @change="searchHandle">
          <el-option label="未出清" value="OPEN"></el-option>
          <el-option label="已出清" value="CLEARED"></el-option>
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-select v-model="queryForm.sellingEntityId" clearable filterable placeholder="销售主体" style="width: 190px;">
          <el-option
            v-for="item in sellingEntityOptions"
            :key="item.id"
            :label="item.entityName"
            :value="item.id">
          </el-option>
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-select v-model="queryForm.secondaryPartnerId" clearable filterable placeholder="二批商" style="width: 190px;">
          <el-option
            v-for="item in secondaryPartnerOptions"
            :key="item.id"
            :label="item.partnerName"
            :value="item.id">
          </el-option>
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-select v-model="queryForm.warehouseId" clearable filterable placeholder="仓库" style="width: 190px;">
          <el-option
            v-for="item in warehouseOptions"
            :key="item.id"
            :label="item.warehouseName"
            :value="item.id">
          </el-option>
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-date-picker
          class="sale-order-date-range"
          v-model="queryForm.contractSignDateRange"
          type="daterange"
          value-format="yyyy-MM-dd"
          range-separator="至"
          start-placeholder="签订开始日期"
          end-placeholder="签订结束日期"
          style="width: 300px;">
        </el-date-picker>
      </el-form-item>
      <el-form-item>
        <el-date-picker
          class="sale-order-date-range"
          v-model="queryForm.outboundDateRange"
          type="daterange"
          value-format="yyyy-MM-dd"
          range-separator="至"
          start-placeholder="出库开始日期"
          end-placeholder="出库结束日期"
          style="width: 300px;">
        </el-date-picker>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" @click="searchHandle()">查询</el-button>
        <el-button v-if="isAuth('erp:tradeorder:save')" type="success" @click="addHandle()">新增销售单</el-button>
        <el-button type="success" plain :loading="exportSubmitting" @click="exportSalesOrders()">导出销售数据</el-button>
        <el-button plain icon="el-icon-document" @click="$refs.salesExportTasks.open()">导出任务<span v-if="exportActiveCount">（{{ exportActiveCount }}）</span></el-button>
      </el-form-item>
    </el-form>

    <el-table :data="dataList" border stripe v-loading="dataListLoading" class="sale-order-table" style="margin-top: 15px;">
      <el-table-column prop="orderNo" label="销售单号" min-width="150" show-overflow-tooltip>
        <template slot-scope="scope">
          <span>{{ scope.row.orderNo }}</span>
          <div class="sale-order-flags">
            <sale-storage-reminder-tag :reminder="scope.row.storageReminder"></sale-storage-reminder-tag>
            <el-button v-if="isAuth('erp:tradeorder:info')" type="text" size="mini" @click="$refs.saleFunds.open(scope.row)">资金</el-button>
          </div>
        </template>
      </el-table-column>
      <el-table-column label="类型" width="100" align="center" show-overflow-tooltip>
        <template slot-scope="scope">{{ getSaleTypeLabel(scope.row.saleType) }}</template>
      </el-table-column>
      <el-table-column label="来源" width="90" align="center">
        <template slot-scope="scope">
          <el-tooltip v-if="scope.row.mulianPurchaseNo" :content="'牧链采购单号：' + scope.row.mulianPurchaseNo" placement="top">
            <el-tag size="mini" tabindex="0">牧链</el-tag>
          </el-tooltip>
        </template>
      </el-table-column>
      <el-table-column prop="saleTotalBoxes" label="销售总箱数" width="105" align="right" show-overflow-tooltip>
        <template slot-scope="scope">{{ formatListTotal(scope.row.saleTotalBoxes, 3) }}</template>
      </el-table-column>
      <el-table-column prop="saleTotalWeightKg" label="总重量KG" width="125" align="right" show-overflow-tooltip>
        <template slot-scope="scope">{{ formatListTotal(scope.row.saleTotalWeightKg, 3) }}</template>
      </el-table-column>
      <el-table-column prop="saleTotalAmount" label="销售总金额" width="140" align="right" show-overflow-tooltip>
        <template slot-scope="scope">{{ formatListTotal(scope.row.saleTotalAmount, 2) }}</template>
      </el-table-column>
      <el-table-column v-if="false" prop="sellingEntityName" label="销售主体" min-width="190" show-overflow-tooltip></el-table-column>
      <el-table-column prop="secondaryPartnerName" label="二批商" min-width="180" show-overflow-tooltip></el-table-column>
      <el-table-column label="定金状态" width="90" align="center">
        <template slot-scope="scope">
          <el-tag v-if="scope.row.listDepositStatus" size="mini" :type="depositStatusType(scope.row.listDepositStatus)">
            {{ depositLabels[scope.row.listDepositStatus] }}
          </el-tag>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column label="销售单完成状态" width="124" align="center">
        <template slot-scope="scope">
          <el-tag v-if="Number(scope.row.outboundReceiptConfirmed) === 1" size="mini" type="success">已出清</el-tag>
          <span v-else>{{ scope.row.outboundProgressPercent == null ? '-' : scope.row.outboundProgressPercent + '%' }}</span>
        </template>
      </el-table-column>
      <el-table-column label="创建时间" width="160" align="center" show-overflow-tooltip>
        <template slot-scope="scope">{{ formatDateTime(scope.row.createTime) || '-' }}</template>
      </el-table-column>
      <el-table-column prop="createUserName" label="创建人" width="108" show-overflow-tooltip>
        <template slot-scope="scope">{{ scope.row.createUserName || '-' }}</template>
      </el-table-column>
      <el-table-column v-if="false" prop="salespersonName" label="销售" min-width="130" show-overflow-tooltip>
        <template slot-scope="scope">{{ scope.row.salespersonName || '-' }}</template>
      </el-table-column>
      <el-table-column prop="warehouseName" label="仓库" min-width="160" show-overflow-tooltip></el-table-column>
      <el-table-column v-if="false" label="关联预售合同" min-width="190" show-overflow-tooltip>
        <template slot-scope="scope">{{ scope.row.sourcePresaleOrderNos || scope.row.sourcePresaleOrderNo || '-' }}</template>
      </el-table-column>
      <el-table-column v-if="false" label="关联确认函合同" min-width="190" show-overflow-tooltip>
        <template slot-scope="scope">{{ scope.row.sourceConfirmContractNos || '-' }}</template>
      </el-table-column>
      <el-table-column v-if="false" label="期货修改状态" width="125" align="center" show-overflow-tooltip>
        <template slot-scope="scope">
          <el-tag v-if="scope.row.saleType === 'FUTURES'" size="small" :type="Number(scope.row.futuresLocked || 0) === 1 ? 'info' : 'success'">
            {{ Number(scope.row.futuresLocked || 0) === 1 ? '已锁定' : '可调整' }}
          </el-tag>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column v-if="false" label="流程状态" min-width="180" align="center" show-overflow-tooltip>
        <template slot-scope="scope">
          <el-tag size="small" :type="getStatusType(scope.row.status)">{{ getStatusLabel(scope.row.status) }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="库存分配/风控" min-width="160" align="center" show-overflow-tooltip>
        <template slot-scope="scope">
          <el-tooltip v-if="scope.row.riskReason" :content="scope.row.riskReason" placement="top">
            <el-tag size="small" :type="allocationStatusType(scope.row)">{{ allocationStatusLabel(scope.row) }}</el-tag>
          </el-tooltip>
          <el-tag v-else size="small" :type="allocationStatusType(scope.row)">{{ allocationStatusLabel(scope.row) }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="收款方式" width="120" align="center" show-overflow-tooltip>
        <template slot-scope="scope">
          <el-tag size="small" :type="Number(scope.row.paymentMode || 1) === 3 ? 'warning' : (Number(scope.row.paymentMode || 1) === 2 ? 'success' : 'info')">
            {{ Number(scope.row.paymentMode || 1) === 3 ? '内部结算' : (Number(scope.row.paymentMode || 1) === 2 ? '全款付款' : '分批付款') }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column v-if="false" label="全款水单" width="120" align="center" show-overflow-tooltip>
        <template slot-scope="scope">
          <span v-if="Number(scope.row.paymentMode || 1) !== 2">-</span>
          <el-tag v-else size="small" :type="Number(scope.row.fullPaymentUploaded || 0) === 1 ? 'success' : 'warning'">
            {{ Number(scope.row.fullPaymentUploaded || 0) === 1 ? '已上传' : '待上传' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column v-if="false" label="定金记录" width="110" align="center" show-overflow-tooltip>
        <template slot-scope="scope">
          <el-tag size="small" :type="Number(scope.row.depositUploaded || 0) === 1 ? 'success' : 'info'">
            {{ Number(scope.row.depositUploaded || 0) === 1 ? '已记录' : '未记录' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="合同页面" width="250" show-overflow-tooltip>
        <template slot-scope="scope">
          <el-button
            v-if="scope.row.contractUrl"
            type="text"
            size="small"
            @click="openContract(scope.row)">
            打开合同页面
          </el-button>
          <el-button
            v-if="scope.row.contractUrl"
            type="text"
            size="small"
            @click="openContract(scope.row)">
            预览PDF
          </el-button>
          <el-button
            v-if="scope.row.contractUrl"
            type="text"
            size="small"
            @click="copyContractUrl(scope.row.contractUrl)">
            复制链接
          </el-button>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column v-if="false" label="上传通知" width="130" align="center" show-overflow-tooltip>
        <template slot-scope="scope">
          <el-tooltip
            v-if="Number(scope.row.uploadNoticeStatus || 0) === 9 && scope.row.uploadNoticeErrorMessage"
            :content="scope.row.uploadNoticeErrorMessage"
            placement="top">
            <el-tag size="small" type="danger">{{ scope.row.uploadNoticeStatusText || '发送失败' }}</el-tag>
          </el-tooltip>
          <el-tag v-else size="small" :type="getUploadNoticeType(scope.row.uploadNoticeStatus)">
            {{ scope.row.uploadNoticeStatusText || '未发送' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="secondaryPartnerSalesChannel" label="二批商销售渠道" min-width="150" show-overflow-tooltip></el-table-column>
      <el-table-column fixed="right" label="操作" width="280" align="center" class-name="operation-column">
        <template slot-scope="scope">
          <div class="action-wrap">
            <el-button v-if="isAuth('erp:tradeorder:info')" type="text" size="small" @click="viewHandle(scope.row.id)">详情</el-button>
            <el-button
              v-if="isAuth('erp:tradeorder:update')"
              type="text"
              size="small"
              @click="editHandle(scope.row.id)">
              {{ scope.row.saleType === 'FUTURES' && Number(scope.row.futuresLocked || 0) !== 1 ? '修改期货单' : (scope.row.riskStatus === 'REJECTED' ? '修改选货' : '编辑') }}
            </el-button>
            <el-button
              v-if="isAuth('erp:tradeorder:remaining-adjust')"
              type="text"
              size="small"
              @click="remainingAdjustHandle(scope.row.id)">
              调整剩余
            </el-button>
            <el-button v-if="isAuth('erp:tradeorder:price-adjust')" type="text" size="small" @click="$refs.priceAdjustDialog.init(scope.row.id)">调整单价</el-button>
            <el-button v-if="isAuth('erp:tradeorder:update') && scope.row.saleType === 'FUTURES'" type="text" size="small" @click="$refs.futuresToSpotDialog.init(scope.row.id)">期转现</el-button>
            <el-button
              v-if="isAuth('erp:tradeorder:risk:review') && scope.row.riskStatus === 'PENDING'"
              type="text"
              size="small"
              :loading="reviewLoadingId === scope.row.id"
              @click="reviewRiskHandle(scope.row, true)">
              风控通过
            </el-button>
            <el-button
              v-if="isAuth('erp:tradeorder:risk:review') && scope.row.riskStatus === 'PENDING'"
              type="text"
              size="small"
              class="danger-action"
              :loading="reviewLoadingId === scope.row.id"
              @click="reviewRiskHandle(scope.row, false)">
              风控驳回
            </el-button>
            <el-button
              v-if="isAuth('erp:tradeorder:update') && scope.row.saleType === 'FUTURES' && ['FUTURES_PENDING', 'FUTURES_PARTIAL'].indexOf(scope.row.allocationStatus) >= 0"
              type="text"
              size="small"
              @click="futuresAllocationHandle(scope.row)">
              入库后分配
            </el-button>
            <el-button
              v-if="isAuth('erp:tradeorder:update') && scope.row.saleType === 'FUTURES' && ['PENDING_RISK', 'CONFIRMED'].indexOf(scope.row.allocationStatus) >= 0"
              type="text"
              size="small"
              @click="futuresAllocationHandle(scope.row, true)">
              查看入库后分配
            </el-button>
            <el-button
              v-if="isAuth('erp:tradeorder:info')"
              type="text"
              size="small"
              :loading="documentDownloadId === scope.row.id"
              :disabled="documentDownloadId === scope.row.id"
              @click="downloadSaleOrderDocuments(scope.row)">
              下载关单检疫
            </el-button>
            <el-button
              v-if="isAuth('erp:tradeorder:delete') && !hasUploadedAttachment(scope.row)"
              type="text"
              size="small"
              @click="deleteHandle(scope.row.id)">
              删除
            </el-button>
          </div>
        </template>
      </el-table-column>
    </el-table>

    <el-pagination
      @size-change="sizeChangeHandle"
      @current-change="currentChangeHandle"
      :current-page="pageIndex"
      :page-sizes="[10, 20, 50, 100]"
      :page-size="pageSize"
      :total="totalPage"
      layout="total, sizes, prev, pager, next, jumper">
    </el-pagination>

    <sales-export-tasks ref="salesExportTasks" @active-count="exportActiveCount = $event" @submitting="exportSubmitting = $event"></sales-export-tasks>
    <sale-funds-dialog ref="saleFunds"></sale-funds-dialog>
    <sale-order-dialog
      v-if="dialogVisible"
      ref="dialog"
      @refreshDataList="handleDialogRefresh">
    </sale-order-dialog>
    <sale-futures-allocation-dialog ref="futuresAllocationDialog" @refreshDataList="getDataList"></sale-futures-allocation-dialog>
    <sale-futures-to-spot-dialog ref="futuresToSpotDialog" @converted="futuresToSpotCompleted"></sale-futures-to-spot-dialog>
    <sale-order-adjust-dialog ref="remainingAdjustDialog" @refreshDataList="getDataList"></sale-order-adjust-dialog>
    <sale-price-adjust-dialog ref="priceAdjustDialog" @refreshDataList="getDataList"></sale-price-adjust-dialog>
    <el-dialog :title="riskReviewApproved ? '风控审核通过' : '风控审核驳回'" :visible.sync="riskReviewVisible" width="720px" :close-on-click-modal="false" :close-on-press-escape="!reviewLoadingId" :show-close="!reviewLoadingId">
      <p>销售单：{{ riskReviewRow.orderNo }}</p>
      <el-alert :title="riskReviewRow.riskReason || '请核对销售单风控详情'" type="warning" :closable="false"></el-alert>
      <el-input v-model="riskReviewOpinion" type="textarea" :rows="3" maxlength="500" placeholder="审核意见（驳回必填）" :disabled="!!reviewLoadingId" style="margin:16px 0"></el-input>
      <el-upload action="#" :auto-upload="false" multiple :limit="20" :file-list="riskReviewFiles" :on-change="riskReviewFilesChange" :on-remove="riskReviewFilesChange" :on-exceed="riskReviewFilesExceeded" :disabled="!!reviewLoadingId">
        <el-button size="small" type="primary" :disabled="!!reviewLoadingId">选择审核附件（支持多个）</el-button>
        <div slot="tip" class="el-upload__tip">附件选填，最多20个，单个20MB，合计80MB；与本次审核一起提交，提交后归档不可删除。</div>
      </el-upload>
      <span slot="footer"><el-button :disabled="!!reviewLoadingId" @click="riskReviewVisible = false">取消</el-button><el-button type="primary" :loading="!!reviewLoadingId" @click="submitRiskReview">提交审核结果</el-button></span>
    </el-dialog>

    <el-dialog
      title="期货单关联预销售单"
      :visible.sync="presaleLinkVisible"
      :close-on-click-modal="false"
      width="560px">
      <el-form label-width="120px">
        <el-form-item label="销售单号">
          <el-input v-model="presaleLinkForm.orderNo" disabled></el-input>
        </el-form-item>
        <el-form-item label="当前状态">
          <el-tag :type="presaleLinkForm.confirmed ? 'success' : 'warning'">
            {{ presaleLinkForm.confirmed ? '已确认，不能修改' : '未确认，可修改' }}
          </el-tag>
        </el-form-item>
        <el-form-item label="关联预销售单">
          <el-select
            v-model="presaleLinkForm.presaleOrderId"
            :disabled="presaleLinkForm.confirmed"
            filterable
            remote
            reserve-keyword
            style="width: 100%;"
            placeholder="输入预售合同号搜索"
            :loading="presaleOrderLoading"
            :remote-method="remoteSearchPresaleOrders"
            @visible-change="presaleOrderVisibleChange"
            @change="presaleOrderChangeHandle">
            <el-option
              v-for="item in presaleOrderOptions"
              :key="item.presaleOrderId"
              :label="item.sellerContractNo || item.presaleOrderNo"
              :value="item.presaleOrderId">
              <div class="product-option-code">{{ item.sellerContractNo || item.presaleOrderNo }}</div>
              <div class="product-option-name">{{ item.customerReference || '-' }} / {{ item.brandName || '-' }}</div>
            </el-option>
          </el-select>
        </el-form-item>
      </el-form>
      <span slot="footer" class="dialog-footer">
        <el-button @click="presaleLinkVisible = false">关闭</el-button>
        <el-button
          v-if="!presaleLinkForm.confirmed"
          type="primary"
          :loading="presaleLinkSaving"
          @click="savePresaleLink()">
          保存关联
        </el-button>
        <el-button
          v-if="!presaleLinkForm.confirmed"
          type="success"
          :loading="presaleLinkConfirming"
          @click="confirmPresaleLink()">
          确认关联
        </el-button>
      </span>
    </el-dialog>
  </div>
</template>

<script>
import SaleOrderDialog from './sale-order-dialog'
import SaleFuturesAllocationDialog from './sale-futures-allocation-dialog'
import SaleFuturesToSpotDialog from './sale-futures-to-spot-dialog'
import SaleOrderAdjustDialog from './sale-order-adjust-dialog'
import SalePriceAdjustDialog from './sale-price-adjust-dialog'
import SalesExportTasks from './sales-export-tasks'
import SaleStorageReminderTag from './sale-storage-reminder-tag'
import SaleFundsDialog from './sale-funds-dialog'
import { depositLabels, depositStatusType } from './sale-deposit-status'
import { contractDocumentErrorMessage, saveContractDocumentsZip } from '@/utils/contract-document-download'

export default {
  components: {
    SaleOrderDialog,
    SaleFuturesAllocationDialog,
    SaleFuturesToSpotDialog,
    SaleOrderAdjustDialog,
    SalePriceAdjustDialog,
    SalesExportTasks,
    SaleStorageReminderTag,
    SaleFundsDialog
  },
  data () {
    return {
      depositLabels,
      queryForm: {
        keyword: '',
        saleType: '',
        status: '',
        riskStatus: '',
        depositStatus: '',
        completionStatus: '',
        sellingEntityId: '',
        secondaryPartnerId: '',
        warehouseId: '',
        contractSignDateRange: [],
        outboundDateRange: []
      },
      sellingEntityOptions: [],
      secondaryPartnerOptions: [],
      warehouseOptions: [],
      saleTypeOptions: [
        { value: 'FUTURES', label: '期货单' },
        { value: 'SPOT', label: '现货单' }
      ],
      statusOptions: [
        { value: '1', label: '待确认盖章合同' },
        { value: '5', label: '待出库完成' },
        { value: '6', label: '流程完成' }
      ],
      dataList: [],
      pageIndex: 1,
      pageSize: 10,
      totalPage: 0,
      dataListLoading: false,
      exportSubmitting: false,
      exportActiveCount: 0,
      dialogVisible: false,
      noticeSendingId: 0,
        orderSource: '',
      documentDownloadId: 0,
      reviewLoadingId: 0,
      riskReviewVisible: false,
      riskReviewApproved: true,
      riskReviewRow: {},
      riskReviewOpinion: '',
      riskReviewFiles: [],
      presaleLinkVisible: false,
      presaleLinkSaving: false,
      presaleLinkConfirming: false,
      presaleOrderLoading: false,
      presaleOrderOptions: [],
      presaleLinkForm: {
        saleOrderId: '',
        orderNo: '',
        presaleOrderId: '',
        originalPresaleOrderId: '',
        sourcePresaleOrderNo: '',
        confirmed: false
      }
    }
  },
  activated () {
    this.loadQueryOptions()
    this.getDataList()
  },
  methods: {
    depositStatusType,
    futuresToSpotCompleted (id) {
      this.getDataList()
      this.editHandle(id)
    },
    formatListTotal (value, precision) {
      if (value === null || value === undefined || String(value).trim() === '') return '-'
      const number = Number(value)
      return Number.isFinite(number) ? number.toFixed(precision) : '-'
    },
    searchHandle () {
      this.pageIndex = 1
      this.getDataList()
    },
    handleDialogRefresh (payload) {
      if (payload && payload.created) {
        this.pageIndex = 1
      }
      this.getDataList()
    },
    getDataList () {
      this.dataListLoading = true
      this.$http({
        url: this.$http.adornUrl('/erp/saleorder/list'),
        method: 'get',
        params: this.$http.adornParams(Object.assign({
          page: this.pageIndex,
          limit: this.pageSize
        }, this.buildQueryParams()))
      }).then(({ data }) => {
        if (data && data.code === 0) {
          this.dataList = data.page.list || []
          this.totalPage = data.page.totalCount || 0
        } else {
          this.dataList = []
          this.totalPage = 0
          this.$message.error((data && data.msg) || '查询失败')
        }
        this.dataListLoading = false
      }).catch(() => {
        this.dataListLoading = false
      })
    },
    buildQueryParams () {
      const range = this.queryForm.contractSignDateRange || []
      const outboundRange = this.queryForm.outboundDateRange || []
      return {
        keyword: this.queryForm.keyword,
        saleType: this.queryForm.saleType,
        status: this.queryForm.status,
        riskStatus: this.queryForm.riskStatus,
        depositStatus: this.queryForm.depositStatus,
        completionStatus: this.queryForm.completionStatus,
        sellingEntityId: this.queryForm.sellingEntityId,
        secondaryPartnerId: this.queryForm.secondaryPartnerId,
        warehouseId: this.queryForm.warehouseId,
        contractSignDateStart: range[0] || '',
        contractSignDateEnd: range[1] || '',
        outboundDateStart: outboundRange[0] || '',
        outboundDateEnd: outboundRange[1] || ''
      }
    },
    loadQueryOptions () {
      if (!this.sellingEntityOptions.length) {
        this.$http({
          url: this.$http.adornUrl('/erp/internalentity/select'),
          method: 'get'
        }).then(({ data }) => {
          this.sellingEntityOptions = (data && data.list) || []
        })
      }
      if (!this.secondaryPartnerOptions.length) {
        this.$http({
          url: this.$http.adornUrl('/erp/partner/select'),
          method: 'get',
          params: this.$http.adornParams({ businessRole: 'SECONDARY' })
        }).then(({ data }) => {
          this.secondaryPartnerOptions = (data && data.list) || []
        })
      }
      if (!this.warehouseOptions.length) {
        this.$http({
          url: this.$http.adornUrl('/erp/warehouse/select'),
          method: 'get'
        }).then(({ data }) => {
          this.warehouseOptions = (data && data.list) || []
        })
      }
    },
    exportSalesOrders () {
      return this.$refs.salesExportTasks.submit(this.buildQueryParams())
    },
    getSaleTypeLabel (value) {
      const target = this.saleTypeOptions.find(item => item.value === value)
      return target ? target.label : value
    },
    formatDateTime (value) {
      return value ? String(value).slice(0, 19).replace('T', ' ') : ''
    },
    getStatusLabel (value) {
      const target = this.statusOptions.find(item => String(item.value) === String(value))
      return target ? target.label : '待处理'
    },
    getStatusType (value) {
      const map = {
        1: 'info',
        2: 'warning',
        3: 'warning',
        4: 'warning',
        5: 'warning',
        6: 'success'
      }
      return map[value] || 'info'
    },
    getUploadNoticeType (value) {
      const status = Number(value || 0)
      if (status === 9) return 'danger'
        orderSource: this.queryForm.orderSource,
      if (status === 1 || status === 2) return 'success'
      return 'info'
    },
    allocationStatusLabel (row) {
      if (row.riskStatus === 'PENDING') return '待货物风控审核'
      if (row.riskStatus === 'REJECTED') return '风控已驳回'
      if (row.riskStatus === 'APPROVED') return '风控已通过'
      const map = {
        FUTURES_PENDING: this.futuresSourceStatusLabel(row),
        FUTURES_PARTIAL: '部分库存已分配，可继续分配',
        PENDING_RISK: '待货物风控审核',
        CONFIRMED: '库存已确认'
      }
      return map[row.allocationStatus] || '-'
    },
    futuresSourceStatusLabel (row) {
      const map = {
        UNMATCHED: '待匹配货源',
        PARTIAL: '部分匹配货源',
        MATCHED: '货源已匹配，待入库分配'
      }
      return map[row.futuresSourceStatus] || '待匹配货源'
    },
    allocationStatusType (row) {
      if (row.riskStatus === 'PENDING') return 'warning'
      if (row.riskStatus === 'REJECTED') return 'danger'
      if (row.riskStatus === 'APPROVED') return 'success'
      return row.allocationStatus === 'CONFIRMED' ? 'success' : 'info'
    },
    reviewRiskHandle (row, approved) {
      this.riskReviewRow = row
      this.riskReviewApproved = approved
      this.riskReviewOpinion = approved ? '审核通过' : ''
      this.riskReviewFiles = []
      this.riskReviewVisible = true
    },
    riskReviewFilesChange (file, files) { this.riskReviewFiles = files },
    riskReviewFilesExceeded () { this.$message.warning('每次审核最多上传20个附件') },
    submitRiskReview () {
      if (this.reviewLoadingId) return
      const row = this.riskReviewRow
      const approved = this.riskReviewApproved
      const opinion = this.riskReviewOpinion.trim()
      if (!approved && !opinion) { this.$message.error('驳回原因不能为空'); return }
      if (this.riskReviewFiles.some(f => !f.raw || !f.size || f.size > 20 * 1024 * 1024) || this.riskReviewFiles.reduce((sum, f) => sum + f.size, 0) > 80 * 1024 * 1024) {
        this.$message.error('附件不能为空，单个不能超过20MB，合计不能超过80MB'); return
      }
      const payload = new FormData()
      payload.append('saleOrderId', row.id); payload.append('approved', approved); payload.append('opinion', opinion)
      this.riskReviewFiles.forEach(f => payload.append('files', f.raw))
      this.reviewLoadingId = row.id
      this.$confirm(`确认${approved ? '通过' : '驳回'}此销售单风控审核，并归档${this.riskReviewFiles.length}个附件？`, '审核二次确认', { type: 'warning' }).then(() => {
        this.reviewLoadingId = row.id
        this.$http({
          url: this.$http.adornUrl('/erp/saleorder/risk/review-files'),
          method: 'post',
          headers: { 'Content-Type': 'multipart/form-data' },
          data: payload
        }).then(({ data }) => {
          if (data && data.code === 0) {
            this.$message.success(approved ? '风控审核已通过' : '已驳回；调价申请保留原价和原占用，具体见风控记录')
            this.getDataList()
            this.riskReviewVisible = false
            this.riskReviewFiles = []
          } else {
            this.$message.error((data && data.msg) || '风控审核失败')
          }
          this.reviewLoadingId = 0
        }).catch(() => {
          this.reviewLoadingId = 0
        })
      }).catch(() => { this.reviewLoadingId = 0 })
    },
    openContract (row) {
      if (!row || !row.id) {
        this.$message.error('合同链接不存在')
        return
      }
      window.open(this.$router.resolve({ name: 'sale-contract', params: { id: row.id } }).href, '_blank')
    },
    async downloadSaleOrderDocuments (row) {
      if (!row || !row.id || this.documentDownloadId) return
      this.documentDownloadId = row.id
      try {
        const response = await this.$http({
          url: this.$http.adornUrl('/erp/saleorder/contract-documents/' + row.id + '/download'),
          method: 'get',
          responseType: 'blob'
        })
        const missing = await saveContractDocumentsZip(response)
        if (missing.length) this.$message.warning('已下载已有证件，缺少：' + missing.join('、'))
        else this.$message.success('销售单关单、检疫证件已下载')
      } catch (error) {
        this.$message.error(error.response ? await contractDocumentErrorMessage(error.response) : (error.message || '销售单证件下载失败'))
      } finally {
        this.documentDownloadId = 0
      }
    },
    buildContractPreviewUrl (url) {
      return String(url || '').replace('/contract/', '/contract/pdf/preview/')
    },
    previewContractPdf (url) {
      if (!url) {
        this.$message.error('合同链接不存在')
        return
      }
      window.open(this.buildContractPreviewUrl(url), '_blank')
    },
    copyContractUrl (url) {
      if (!url) {
        this.$message.error('合同链接不存在')
        return
      }
      const text = String(url)
      const fallbackCopy = () => {
        const input = document.createElement('textarea')
        input.value = text
        input.setAttribute('readonly', 'readonly')
        input.style.position = 'fixed'
        input.style.top = '-9999px'
        document.body.appendChild(input)
        input.select()
        document.execCommand('copy')
        document.body.removeChild(input)
      }
      const success = () => this.$message.success('链接已复制')
      const failure = () => this.$message.error('复制失败，请手动复制')
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(success).catch(() => {
          try {
            fallbackCopy()
            success()
          } catch (e) {
            failure()
          }
        })
        return
      }
      try {
        fallbackCopy()
        success()
      } catch (e) {
        failure()
      }
    },
    sendUploadNotice (row) {
      const sent = Number(row.uploadNoticeStatus || 0) === 1 || Number(row.uploadNoticeStatus || 0) === 2
      const run = () => {
        this.noticeSendingId = row.id
        this.$http({
          url: this.$http.adornUrl('/erp/wecom/sale-upload-notice/send'),
          method: 'post',
          data: this.$http.adornData({
            saleOrderId: row.id,
            force: sent
          })
        }).then(({ data }) => {
          if (data && data.code === 0) {
            this.$message.success('已创建企业微信群发任务，请群主在企业微信里确认发送')
            this.getDataList()
          } else {
            this.$message.error((data && data.msg) || '发送上传链接失败')
            this.getDataList()
          }
          this.noticeSendingId = 0
        }).catch(() => {
          this.noticeSendingId = 0
          this.getDataList()
        })
      }
      if (!sent) {
        run()
        return
      }
      this.$confirm('该销售单已经发送过上传链接，是否重新创建群发任务？', '重新发送上传链接', {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
      }).then(run).catch(() => {})
    },
    hasUploadedAttachment (row) {
      return Number(row.signedContractUploaded || 0) > 0 ||
        Number(row.buyerPaymentUploaded || 0) > 0 ||
        Number(row.buyerBankSlipUploaded || 0) > 0 ||
        Number(row.funderPaymentUploaded || 0) > 0
    },
    openPresaleLinkDialog (row) {
      if (row.saleType !== 'FUTURES') {
        this.$message.error('只有期货单需要关联预销售单')
        return
      }
      this.presaleLinkForm = {
        saleOrderId: row.id,
        orderNo: row.orderNo,
        presaleOrderId: row.sourcePresaleOrderId || '',
        originalPresaleOrderId: row.sourcePresaleOrderId || '',
        sourcePresaleOrderNo: row.sourcePresaleOrderNo || '',
        confirmed: Number(row.presaleLinkConfirmed || 0) === 1
      }
      this.presaleOrderOptions = row.sourcePresaleOrderId ? [{
        presaleOrderId: row.sourcePresaleOrderId,
        sellerContractNo: row.sourcePresaleOrderNo,
        presaleOrderNo: row.sourcePresaleOrderNo,
        customerReference: '',
        brandName: ''
      }] : []
      this.presaleLinkVisible = true
      if (!this.presaleOrderOptions.length) {
        this.remoteSearchPresaleOrders('')
      }
    },
    presaleOrderVisibleChange (visible) {
      if (visible && !this.presaleOrderOptions.length) {
        this.remoteSearchPresaleOrders('')
      }
    },
    remoteSearchPresaleOrders (keyword) {
      this.presaleOrderLoading = true
      this.$http({
        url: this.$http.adornUrl('/erp/saleorder/presale-orders'),
        method: 'get',
        params: this.$http.adornParams({ keyword: keyword || '' })
      }).then(({ data }) => {
        if (data && data.code === 0) {
          this.presaleOrderOptions = data.list || []
        } else {
          this.presaleOrderOptions = []
        }
        this.presaleOrderLoading = false
      }).catch(() => {
        this.presaleOrderOptions = []
        this.presaleOrderLoading = false
      })
    },
    presaleOrderChangeHandle (value) {
      const target = this.presaleOrderOptions.find(item => item.presaleOrderId === value)
      this.presaleLinkForm.sourcePresaleOrderNo = target ? (target.sellerContractNo || target.presaleOrderNo || '') : ''
    },
    doSavePresaleLink () {
      return this.$http({
        url: this.$http.adornUrl('/erp/saleorder/presale-link/update'),
        method: 'post',
        data: this.$http.adornData({
          saleOrderId: this.presaleLinkForm.saleOrderId,
          presaleOrderId: this.presaleLinkForm.presaleOrderId
        })
      })
    },
    savePresaleLink () {
      if (!this.presaleLinkForm.presaleOrderId) {
        this.$message.error('请选择关联预销售单')
        return
      }
      this.presaleLinkSaving = true
      this.doSavePresaleLink().then(({ data }) => {
        if (data && data.code === 0) {
          this.$message.success('关联预销售单已保存')
          this.presaleLinkForm.originalPresaleOrderId = this.presaleLinkForm.presaleOrderId
          this.getDataList()
        } else {
          this.$message.error((data && data.msg) || '保存失败')
        }
        this.presaleLinkSaving = false
      }).catch(() => {
        this.presaleLinkSaving = false
      })
    },
    confirmPresaleLink () {
      if (!this.presaleLinkForm.presaleOrderId) {
        this.$message.error('请选择关联预销售单')
        return
      }
      this.$confirm('确认后该销售单的关联预销售单将不能再修改，是否继续？', '确认关联', {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
      }).then(() => {
        this.presaleLinkConfirming = true
        const changed = String(this.presaleLinkForm.presaleOrderId || '') !== String(this.presaleLinkForm.originalPresaleOrderId || '')
        const savePromise = changed ? this.doSavePresaleLink() : Promise.resolve({ data: { code: 0 } })
        savePromise.then(({ data }) => {
          if (!data || data.code !== 0) {
            this.$message.error((data && data.msg) || '保存关联失败')
            this.presaleLinkConfirming = false
            return
          }
          this.$http({
            url: this.$http.adornUrl('/erp/saleorder/presale-link/confirm'),
            method: 'post',
            data: this.$http.adornData({ saleOrderId: this.presaleLinkForm.saleOrderId })
          }).then(({ data }) => {
            if (data && data.code === 0) {
              this.$message.success('关联预销售单已确认')
              this.presaleLinkVisible = false
              this.getDataList()
            } else {
              this.$message.error((data && data.msg) || '确认失败')
            }
            this.presaleLinkConfirming = false
          }).catch(() => {
            this.presaleLinkConfirming = false
          })
        }).catch(() => {
          this.presaleLinkConfirming = false
        })
      }).catch(() => {})
    },
    sizeChangeHandle (val) {
      this.pageSize = val
      this.pageIndex = 1
      this.getDataList()
    },
    currentChangeHandle (val) {
      this.pageIndex = val
      this.getDataList()
    },
    addHandle () {
      this.dialogVisible = true
      this.$nextTick(() => {
        this.$refs.dialog.init(0, false)
      })
    },
    viewHandle (id) {
      this.dialogVisible = true
      this.$nextTick(() => {
        this.$refs.dialog.init(id, true)
      })
    },
    editHandle (id) {
      this.dialogVisible = true
      this.$nextTick(() => {
        this.$refs.dialog.init(id, false)
      })
    },
    remainingAdjustHandle (id) {
      this.$refs.remainingAdjustDialog.init(id)
    },
    futuresAllocationHandle (rowOrId, requestedReadOnly = false) {
      const row = typeof rowOrId === 'object'
        ? rowOrId
        : (this.dataList || []).find(item => String(item.id) === String(rowOrId))
      const id = row && row.id != null ? row.id : rowOrId
      const readOnly = requestedReadOnly || (row && ['PENDING_RISK', 'CONFIRMED'].indexOf(row.allocationStatus) >= 0)
      if (!readOnly && row && row.futuresSourceStatus !== 'MATCHED') {
        this.$message.warning(row.futuresSourceStatus === 'PARTIAL'
          ? '该期货单仅匹配了部分货源，请先补齐全部产品的货源箱数和重量'
          : '该期货单尚未匹配货源，请先关联预售单或客户订单确认函')
        return
      }
      this.$nextTick(() => {
        this.$refs.futuresAllocationDialog.init(id, readOnly)
      })
    },
    deleteHandle (id) {
      this.$confirm('确定删除这条销售单记录吗？', '提示', {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
      }).then(() => {
        this.$http({
          url: this.$http.adornUrl('/erp/saleorder/delete'),
          method: 'post',
          data: this.$http.adornData([id], false)
        }).then(({ data }) => {
          if (data && data.code === 0) {
            this.$message.success('删除成功')
            this.getDataList()
          } else {
            this.$message.error((data && data.msg) || '删除失败')
          }
        })
      }).catch(() => {})
    }
  }
}
</script>

<style scoped>
.sale-order-flags { display: flex; align-items: center; gap: 6px; }
.sale-order-date-range /deep/ .el-range-separator {
  box-sizing: content-box;
  flex: 0 0 24px;
  width: 24px;
  padding: 0 2px;
  text-align: center;
}

.sale-order-table /deep/ .el-table__header .cell,
.sale-order-table /deep/ .el-table__body .cell {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sale-order-table /deep/ .operation-column .cell {
  overflow: visible;
  white-space: normal;
}

.action-wrap {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  line-height: 1.6;
}

.action-wrap .el-button {
  margin-left: 0;
  margin-right: 10px;
}

.action-wrap .danger-action {
  color: #e23b3b;
}

.product-option-code {
  font-weight: 600;
  line-height: 20px;
}

.product-option-name {
  color: #8492a6;
  font-size: 12px;
  line-height: 18px;
}
</style>
