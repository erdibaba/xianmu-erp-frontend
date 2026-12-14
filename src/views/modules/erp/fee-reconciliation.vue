<template>
  <div class="mod-fee-reconciliation">
    <fee-reconciliation-bulk v-if="bulkVisible" :filters="buildQueryParams()" @back="leaveBulk"></fee-reconciliation-bulk>
    <div v-show="!bulkVisible">
    <el-form :inline="true" :model="queryForm" class="query-form">
      <el-form-item>
        <el-input v-model="queryForm.keyword" clearable placeholder="批次号/销售单号/确认函/资方销售订单合同号/客户/货权" @keyup.enter.native="searchHandle"></el-input>
      </el-form-item>
      <el-form-item label="银行流水号">
        <el-input v-model.trim="queryForm.bankSerialNo" clearable maxlength="128" placeholder="输入完整银行流水号"
          @keyup.enter.native="searchHandle"></el-input>
      </el-form-item>
      <el-form-item>
        <el-select v-model="queryForm.workflowStatus" clearable placeholder="对账状态">
          <el-option label="待对账" :value="0"></el-option>
          <el-option label="待确认" :value="1"></el-option>
          <el-option label="待财务打款" :value="2"></el-option>
          <el-option label="已完成" :value="3"></el-option>
        </el-select>
      </el-form-item>
      <el-form-item label="货权">
        <el-input v-model="queryForm.ownershipName" clearable placeholder="输入货权" @keyup.enter.native="searchHandle"></el-input>
      </el-form-item>
      <el-form-item label="出库日期">
        <el-date-picker v-model="queryForm.outboundDateRange" type="daterange" value-format="yyyy-MM-dd"
          range-separator="至" start-placeholder="开始日期" end-placeholder="结束日期" clearable
          style="width: 280px; max-width: 100%;"></el-date-picker>
      </el-form-item>
      <el-form-item><el-button type="primary" @click="searchHandle">查询</el-button></el-form-item>
      <el-form-item><el-button @click="resetQuery">重置</el-button></el-form-item>
      <el-form-item v-if="!dataScopeReadonly && isAuth('erp:funderloan:list') && isAuth('erp:fee-reconciliation:bulk')">
        <el-button type="primary" @click="bulkVisible = true">批量对账</el-button>
      </el-form-item>
      <el-form-item v-if="isAuth('erp:funderloan:list') && (canProfitExport || canPendingExport)">
        <reconciliation-export-jobs :filters="buildQueryParams()" :profit-allowed="canProfitExport"
          :pending-allowed="canPendingExport"></reconciliation-export-jobs>
      </el-form-item>
      <el-form-item>
        <el-button @click="openPaymentEstimateDate">试算日期 {{ paymentEstimateDate || paymentEstimateResolvedDate || '今天' }}</el-button>
      </el-form-item>
    </el-form>

    <outbound-sale-amount-note :rows="dataList"></outbound-sale-amount-note>
    <el-table :data="dataList" border stripe v-loading="dataListLoading">
      <el-table-column prop="batchNo" label="出库批次号" width="150" fixed="left" show-overflow-tooltip></el-table-column>
      <el-table-column prop="confirmContractNos" label="确认函合同号" width="180" fixed="left" show-overflow-tooltip></el-table-column>
      <el-table-column prop="outboundDate" label="出库批次日期" width="115" align="center"></el-table-column>
      <el-table-column label="销售金额（元）" width="140" align="right" show-overflow-tooltip>
        <template slot-scope="scope">
          <outbound-sale-amount :row="scope.row"></outbound-sale-amount>
        </template>
      </el-table-column>
      <el-table-column prop="saleOrderNo" label="销售单号" width="155" show-overflow-tooltip></el-table-column>
      <el-table-column label="核算日期" width="115" align="center">
        <template slot-scope="scope">{{ dateOnly(scope.row.settlementDate) }}</template>
      </el-table-column>
      <el-table-column label="系统预计应付" width="155" align="right">
        <template slot-scope="scope">
          <span v-if="scope.row.settlementId">{{ amount(scope.row.expectedPaymentAmount) }}</span>
          <el-tooltip v-else-if="paymentEstimates[scope.row.outboundBatchId]"
            :content="paymentEstimateHint(scope.row.outboundBatchId)" placement="top">
            <span v-if="paymentEstimates[scope.row.outboundBatchId].amount != null">
              {{ amount(paymentEstimates[scope.row.outboundBatchId].amount) }} <small class="payment-estimate-label">试算</small>
            </span>
            <span v-else class="payment-estimate-label">{{ paymentEstimates[scope.row.outboundBatchId].failed ? '试算失败' : '待核算' }}</span>
          </el-tooltip>
          <span v-else class="payment-estimate-label">试算中</span>
          <el-button v-if="scope.row.settlementId ? scope.row.expectedPaymentAmount != null
            : paymentEstimates[scope.row.outboundBatchId] && paymentEstimates[scope.row.outboundBatchId].amount != null"
            type="text" size="mini" class="expected-payment-button" title="查看预计应付费用明细" aria-label="查看预计应付费用明细"
            @click.stop="$refs.expectedPaymentBreakdown.open(scope.row, paymentEstimates[scope.row.outboundBatchId])">
            <i class="el-icon-warning-outline" aria-hidden="true"></i>
          </el-button>
        </template>
      </el-table-column>
      <el-table-column label="资方核算金额" width="135" align="right">
        <template slot-scope="scope">{{ amount(scope.row.statementAmount) }}</template>
      </el-table-column>
      <el-table-column prop="stockFunderNames" label="出资方" min-width="165" show-overflow-tooltip></el-table-column>
      <el-table-column prop="customerName" label="客户" min-width="180" show-overflow-tooltip></el-table-column>
      <el-table-column prop="secondaryPartnerSalesChannel" label="二批商销售渠道" min-width="150" show-overflow-tooltip></el-table-column>
      <el-table-column prop="ownershipName" label="货权" min-width="180" show-overflow-tooltip></el-table-column>
      <el-table-column label="状态" width="120" align="center">
        <template slot-scope="scope">
          <el-tag :type="statusTag(scope.row.workflowStatus)" size="small">{{ scope.row.workflowStatusName }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="completedAt" label="完成时间" width="160" show-overflow-tooltip></el-table-column>
      <el-table-column prop="completedUserName" label="完成人" width="100" show-overflow-tooltip></el-table-column>
      <el-table-column prop="funderSaleContractNos" label="资方销售订单合同号" min-width="210" show-overflow-tooltip></el-table-column>
      <el-table-column fixed="right" label="操作" width="275" align="center">
        <template slot-scope="scope">
          <el-button type="text" size="small" @click="openReconciliation(scope.row)">{{ actionText(scope.row) }}</el-button>
          <outbound-voucher-button :row="scope.row" @open="$refs.outboundVouchers.open(scope.row)"></outbound-voucher-button>
          <el-button v-if="scope.row.settlementId && isAuth('erp:fee-reconciliation:restart')" type="text" size="small" class="restart-button" @click="restartReconciliation(scope.row)">重新开始对账</el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-pagination
      :current-page="pageIndex" :page-size="pageSize" :page-sizes="[10, 20, 50, 100]" :total="totalCount"
      layout="total, sizes, prev, pager, next, jumper"
      @size-change="sizeChangeHandle" @current-change="currentChangeHandle">
    </el-pagination>
    <el-dialog title="预计应付试算日期" :visible.sync="paymentEstimateDateVisible" width="400px" append-to-body
      :close-on-click-modal="false">
      <el-date-picker v-model="paymentEstimateDateDraft" type="date" value-format="yyyy-MM-dd"
        placeholder="默认按北京时间今天" :editable="false" style="width:100%"></el-date-picker>
      <span slot="footer">
        <el-button @click="paymentEstimateDateVisible = false">取消</el-button>
        <el-button type="primary" @click="applyPaymentEstimateDate">应用</el-button>
      </span>
    </el-dialog>
    <expected-payment-breakdown ref="expectedPaymentBreakdown"></expected-payment-breakdown>
    <outbound-vouchers-dialog ref="outboundVouchers" scope="funder"></outbound-vouchers-dialog>

    <el-dialog :key="dialogInstanceKey" title="按出库批次费用对账" :visible.sync="dialogVisible" width="1280px" top="2vh" custom-class="batch-settlement-dialog" :close-on-click-modal="false" @close="closeStatementUploads">
      <div v-loading="dialogLoading" class="reconciliation-dialog-body">
        <div class="reconciliation-scroll-area">
          <el-alert :title="workflowNotice" :type="workflowNoticeType" :closable="false" style="margin-bottom:16px"></el-alert>
          <el-form :model="form" label-width="150px">
          <el-row :gutter="18" class="reconciliation-form-grid">
            <el-col :span="12" :xs="24" :sm="24" :lg="12"><el-form-item label="出库批次"><el-input :value="batchDisplayName" disabled></el-input></el-form-item></el-col>
            <el-col :span="6" :xs="24" :sm="12" :lg="6">
              <el-form-item label="结算日期" required>
                <el-date-picker v-model="form.settlementDate" type="date" value-format="yyyy-MM-dd" placeholder="请选择结算日期" style="width:100%" :disabled="!reconciliationEditable || settlementDateLocked || submitLoading" @change="recalculate"></el-date-picker>
                <div class="settlement-date-tip">{{ settlementDateTip }}</div>
              </el-form-item>
            </el-col>
            <el-col :span="6" :xs="24" :sm="12" :lg="6"><el-form-item label="资方规则"><el-input :value="ruleName(form.ruleType)" disabled></el-input></el-form-item></el-col>
            <el-col v-if="form.internalContributionFlag === 1" :span="12" :xs="24"><el-form-item label="内部出资主体"><el-input :value="form.contributionEntityNames || '-'" disabled></el-input></el-form-item></el-col>
            <el-col :span="24" class="reconciliation-scan-fee-field"><el-form-item label="是否有扫码费" required>
              <template v-if="form.scanFeeByItem">
                <span>{{ scanFeeSummary(form.itemList) }}</span>
                <div class="scan-fee-tip">按下方确认函、产品、仓库；历史空值在对账完成后回填。</div>
              </template>
              <template v-else>
                <el-select v-model="form.includeCodeScanFee" :disabled="!reconciliationEditable || form.codeScanFeeChoiceAllowed !== true" placeholder="请选择有/无" @change="recalculate">
                  <el-option label="有" :value="1"></el-option><el-option label="无" :value="0"></el-option>
                </el-select>
                <div class="scan-fee-tip">{{ form.codeScanFeeChoiceAllowed === true ? '历史批次未维护，对账完成后回填' : '沿用出库批次；历史已完成对账保留原记录' }}</div>
              </template>
            </el-form-item></el-col>
            <el-col v-if="form.ruleType === 'CHAOYUE'" :span="8" :xs="24" :sm="12" :lg="8"><el-form-item label="资方认定回款本金"><el-input v-if="form.contractPrincipalList.length" :value="form.confirmedPrincipalAmount == null ? '待填写完整' : amount(form.confirmedPrincipalAmount)" disabled></el-input><el-input-number v-else v-model="form.confirmedPrincipalAmount" :min="0" :precision="2" :controls="false" style="width:100%" :disabled="!reconciliationEditable" @change="recalculate"></el-input-number></el-form-item></el-col>
            <el-col v-if="form.ruleType === 'WANXIANG'" :span="8" :xs="24" :sm="12" :lg="8"><el-form-item label="补税点费用"><el-input :value="calculationPendingText || amount(form.taxAdjustAmount)" disabled></el-input></el-form-item></el-col>
            <el-col v-if="form.ruleType === 'WANXIANG'" :span="8" :xs="24" :sm="12" :lg="8"><el-form-item label="毛重费用"><el-input :value="calculationPendingText || amount(form.grossWeightFeeAmount)" disabled></el-input></el-form-item></el-col>
            <el-col v-if="form.ruleType === 'WANXIANG'" :span="8" :xs="24" :sm="12" :lg="8"><el-form-item label="额外仓储天数"><el-input-number v-model="form.extraStorageDays" :min="0" :precision="0" :controls="false" style="width:100%" :disabled="!reconciliationEditable" @change="recalculate"></el-input-number></el-form-item></el-col>
            <el-col v-if="!chaoyueReconciliation" :span="8" :xs="24" :sm="12" :lg="8"><el-form-item :label="secondaryReconciliation ? '调价差额及税费' : '其他费用'"><el-input v-if="secondaryReconciliation" :value="calculationPendingText || amount(form.otherFeeAmount)" disabled></el-input><el-input-number v-else v-model="form.otherFeeAmount" :min="0" :precision="2" :controls="false" style="width:100%" :disabled="!reconciliationEditable" @change="recalculate"></el-input-number></el-form-item></el-col>
            <el-col :span="8" :xs="24" :sm="12" :lg="8"><el-form-item :label="chaoyueReconciliation ? '测算本金参考' : '系统还本'"><el-input :value="calculationPendingText || amount(form.systemPrincipalAmount)" disabled></el-input></el-form-item></el-col>
            <el-col :span="8" :xs="24" :sm="12" :lg="8"><el-form-item label="确认还本"><el-input :value="calculationPendingText || amount(form.confirmedPrincipalAmount)" disabled></el-input></el-form-item></el-col>
            <el-col v-if="form.contractPrincipalList.length" :span="24"><chaoyue-contract-principals v-model="form.contractPrincipalList" :disabled="!reconciliationEditable" @input="contractPrincipalInput" @change="recalculate"></chaoyue-contract-principals></el-col>
            <el-col :span="24">
              <div class="fee-summary-card">
                <div class="fee-summary-head"><span>费用说明</span><el-button v-if="reconciliationEditable" type="text" @click="recalculate">重新计算</el-button><el-button type="text" icon="el-icon-question" :disabled="goodsPreview" @click="formulaDialogVisible = true">查看计算明细</el-button></div>
                <div class="fee-summary-grid">
                  <div class="fee-summary-item"><span>利息/资金成本</span><strong>{{ calculationPendingText || ('¥' + amount(form.interestAmount)) }}</strong></div>
                  <div class="fee-summary-item"><span>{{ storageFeeName }}</span><strong>{{ calculationPendingText || ('¥' + amount(form.storageFeeAmount)) }}</strong></div>
                  <div class="fee-summary-item"><span>其他应付/扣减费用</span><strong>{{ calculationPendingText || ('¥' + amount(otherFees)) }}</strong></div>
                </div>
              </div>
            </el-col>
            <el-col :span="8" :xs="24" :sm="12" :lg="8"><el-form-item label="系统预计应付"><el-input :value="calculationPendingText || (boxInputsPending ? '待确认结算箱数' : amount(form.expectedPaymentAmount))" disabled></el-input></el-form-item></el-col>
            <el-col :span="24"><el-form-item label="备注"><el-input v-model="form.remark" maxlength="500" :disabled="!reconciliationEditable"></el-input></el-form-item></el-col>
          </el-row>
          </el-form>

          <el-alert v-if="averageBoxBilling" :title="boxInputsPending ? '存在0箱或小数箱，请填写结算箱数（0或正整数）后重新计算；当前金额尚未完成核算，不能保存。' : '结算箱数仅用于资方计费，不改变实际出库数量；按来源均重计算，不补尾，不自动补收或抹平贷款余额。'" type="warning" :closable="false" style="margin-bottom:12px"></el-alert>

          <el-alert v-if="billingInputsPending" title="请先选择确认函计费原行；当前仅为待确认试算，不是0元费用，不能保存。原行缺箱数、重量或采购价时需核对原件维护。" type="warning" :closable="false" style="margin-bottom:12px"></el-alert>
          <el-alert v-if="!form.settlementDate" title="已展示批次计划货物，可先核对明细，再手动选择结算日期计算；当前费用待核算，不是0元。结算日期与出库日期独立。" type="warning" :closable="false" style="margin-bottom:12px"></el-alert>
          <el-alert v-if="chaoyueReconciliation" title="超跃二融：按本笔融资产品均重、二融单价测算货值；资方确认本金允许上下调整，不超过贷款余额。应付仅为确认本金＋利息，截止日取用户选择的结算日，不另计其他费用或保证金抵扣。" type="info" :closable="false" style="margin-bottom:12px"></el-alert>
          <el-alert v-if="chaoyuePrincipalMessage" :title="chaoyuePrincipalMessage" type="warning" :closable="false" style="margin-bottom:12px"></el-alert>
          <el-table class="batch-settlement-item-table" :data="displayItemList" border stripe :max-height="560">
          <el-table-column prop="lineNo" label="序号" width="60" align="center" fixed="left"></el-table-column>
          <el-table-column prop="confirmContractNo" label="确认函合同号" width="145" fixed="left" show-overflow-tooltip></el-table-column>
          <el-table-column prop="productCode" label="产品编码" width="100" fixed="left"></el-table-column>
          <el-table-column label="品名" width="150" fixed="left" show-overflow-tooltip><template slot-scope="scope">{{ scope.row.displayProductName || scope.row.productName || '-' }}</template></el-table-column>
          <el-table-column prop="warehouseName" label="仓库" width="180" show-overflow-tooltip></el-table-column>
          <el-table-column v-if="form.scanFeeByItem" label="是否有扫码费" width="145"><template slot-scope="scope"><el-select v-if="reconciliationEditable && scope.row.codeScanFeeChoiceAllowed === true" v-model="scope.row.includeCodeScanFee" placeholder="请选择" size="small" @change="scanFeeChanged(scope.row)"><el-option label="有" :value="1"></el-option><el-option label="无" :value="0"></el-option></el-select><span v-else>{{ scanFeeText(scope.row.includeCodeScanFee) }}</span></template></el-table-column>
          <el-table-column prop="containerNo" label="柜号" width="125" show-overflow-tooltip></el-table-column>
          <el-table-column prop="factoryNo" label="厂号" width="85"></el-table-column>
          <el-table-column prop="shippedBoxes" label="出库箱数" width="85" align="right"></el-table-column>
          <el-table-column label="计划重量KG" width="145" align="right"><template slot-scope="scope">{{ scope.row.shippedWeight == null ? '未记录' : String(scope.row.shippedWeight) }}</template></el-table-column>
          <el-table-column v-if="averageBoxBilling" label="结算箱数" width="150"><template slot-scope="scope"><el-input v-if="reconciliationEditable" v-model="scope.row.settlementBoxes" placeholder="必填：0或正整数" inputmode="numeric" size="small" @change="settlementBoxesChanged(scope.row)"></el-input><span v-else>{{ scope.row.settlementBoxes == null ? '历史未记录' : scope.row.settlementBoxes }}</span></template></el-table-column>
          <template v-if="!goodsPreview">
          <el-table-column v-if="averageBoxBilling" label="均重KG/箱" width="155" align="right"><template slot-scope="scope">{{ scope.row.packingAvgWeight == null ? '-' : String(scope.row.packingAvgWeight) }}</template></el-table-column>
          <el-table-column label="计费重量KG" :width="form.ruleType === 'YUEXIU' ? 145 : 115" align="right"><template slot-scope="scope">{{ scope.row.billingBasisRequired ? '待确认原行' : feeWeightText(scope.row.feeWeight) }}</template></el-table-column>
          <el-table-column v-if="secondaryReconciliation" label="二融进货价" width="125"><template slot-scope="scope">{{ (secondarySnapshot(scope.row) || {}).refinancingPrice }}</template></el-table-column>
          <el-table-column v-if="shoufaReconciliation" label="系统首发赎单价" width="145"><template slot-scope="scope">{{ (secondarySnapshot(scope.row) || {}).systemShoufaPrice }}</template></el-table-column>
          <el-table-column v-if="shoufaReconciliation" label="实际首发赎单价" width="180"><template slot-scope="scope"><el-input-number v-if="reconciliationEditable && (secondarySnapshot(scope.row) || {}).rule === 'SHOUFA' && Number(scope.row.settlementBoxes) > 0" v-model="scope.row.actualShoufaPrice" :min="0" :precision="4" :controls="false" placeholder="默认自动测算" size="small" style="width:150px" @change="shoufaPriceChanged(scope.row)"></el-input-number><span v-else>{{ (secondarySnapshot(scope.row) || {}).actualShoufaPrice }}</span></template></el-table-column>
          <el-table-column label="仓储费率(元/吨/天)" width="155" align="right"><template slot-scope="scope">{{ amount(scope.row.storageFeeRate) }}</template></el-table-column>
          <el-table-column prop="warehouseRateEffectiveDate" label="费率生效日" width="110"></el-table-column>
          <el-table-column label="确认函单价" width="105" align="right"><template slot-scope="scope">{{ unitPrice(scope.row.unitPriceInclTax) }}</template></el-table-column>
          <el-table-column label="结算销售单价" width="150" align="right"><template slot-scope="scope"><span>{{ unitPrice(scope.row.settlementUnitPrice) }}</span><el-popover placement="top" width="460" trigger="click"><div>{{ settlementPriceFormula(scope.row) }}</div><i slot="reference" class="el-icon-question settlement-price-icon"></i></el-popover></template></el-table-column>
          <el-table-column label="货值金额" width="110" align="right"><template slot-scope="scope">{{ amount(scope.row.costAmount) }}</template></el-table-column>
          <el-table-column :label="chaoyueReconciliation ? '本金参考值' : '系统还本'" width="110" align="right"><template slot-scope="scope">{{ amount(scope.row.systemPrincipalAmount) }}</template></el-table-column>
          <el-table-column label="确认还本" width="110" align="right"><template slot-scope="scope">{{ amount(scope.row.confirmedPrincipalAmount) }}</template></el-table-column>
          <el-table-column prop="loanDays" label="计息天数" width="90" align="right"></el-table-column>
          <el-table-column label="利息/资金成本" width="130" align="right"><template slot-scope="scope">{{ amount(scope.row.interestAmount) }}</template></el-table-column>
          <el-table-column label="预计应付" width="110" align="right"><template slot-scope="scope">{{ amount(scope.row.expectedPaymentAmount) }}</template></el-table-column>
          </template>
          <el-table-column v-if="form.ruleType === 'YUEXIU' || form.ruleType === 'WANXIANG'" label="确认函计费原行" width="370"><template slot-scope="scope"><billing-line-select :row="scope.row" :readonly="!reconciliationEditable" @change="recalculate"></billing-line-select></template></el-table-column>
          </el-table>
          <div class="statement-files-scroll-section">
            <div class="section-title">资方计算单附件（{{ statementFiles.length }}份）</div>
            <el-table :data="statementFiles" border size="mini" max-height="640" empty-text="请上传至少一份资方计算单">
              <el-table-column prop="fileName" label="资方计算单文件名" min-width="300" show-overflow-tooltip></el-table-column>
              <el-table-column label="操作" width="160" fixed="right"><template slot-scope="scope"><el-button type="text" @click="downloadStatement(scope.row)">下载</el-button><el-button v-if="reconciliationActionEnabled" type="text" :disabled="reconciliationBusy" @click="removeStatement(scope.$index)">移除</el-button></template></el-table-column>
            </el-table>
            <div v-if="statementFileDirty" class="statement-files-tip">附件有变更，请先保存对账资料，再确认核对。</div>
          </div>
          <div class="reconciliation-followup">
            <template v-if="form.workflowStatus != null && Number(form.workflowStatus) <= 1">
              <div class="section-title">资方计算单核对</div>
              <el-form :inline="true" label-width="120px">
                <el-form-item label="资方计算单" required>
                  <el-upload v-if="reconciliationActionEnabled" action="" multiple :show-file-list="false" :http-request="uploadStatement" :disabled="dialogLoading || submitLoading || paymentUploading">
                    <el-button size="small" type="primary" :loading="statementUploading" :disabled="dialogLoading || submitLoading || paymentUploading">上传资方计算单</el-button>
                  </el-upload>
                  <span v-else-if="Number(form.workflowStatus) === 0" class="action-locked-tip">完成出库批次或确认来款水单后开放</span>
                  <span class="statement-files-tip">可多选或追加，至少1份，最多100份。</span>
                </el-form-item>
                <el-form-item label="资方核算金额" required>
                  <el-input-number v-model="form.statementAmount" :min="0" :precision="2" :controls="false" :disabled="!reconciliationActionEnabled" @change="markStatementAmountManual"></el-input-number>
                </el-form-item>
                <el-form-item label="对账差异">
                  <span :class="{ 'amount-difference': hasStatementDifference }">{{ calculationPendingText || amount(statementDifference) }}</span>
                </el-form-item>
              </el-form>
              <div v-if="form.statementContracts.length" class="statement-contracts">
                <div class="statement-contracts-header">
                  <div class="section-title">按确认函核对账单金额</div>
                  <el-button v-if="statementTrialVisible" size="small" :disabled="!canApplyStatementTrial" @click="applyStatementTrial">带入系统试算</el-button>
                </div>
                <p>按资方原账单填每份确认函的应付（含已付款抵扣）和本次应还本金。费用或抵扣差额不冲本金。</p>
                <p v-if="statementTrialVisible" class="statement-files-tip">按确认函和贷款汇总，只填空白金额，不覆盖已填项；核对无误后再保存确认。</p>
                <el-table :data="form.statementContracts" border stripe max-height="520">
                  <el-table-column prop="confirmContractNo" label="确认函合同号" min-width="150"></el-table-column>
                  <el-table-column label="账单应付（元）" min-width="160"><template slot-scope="scope">
                    <el-input-number v-model="scope.row.paymentAmount" :min="0" :precision="2" :controls="false"
                      :disabled="!reconciliationActionEnabled || reconciliationBusy" @change="reconciliationDirty = true"></el-input-number>
                  </template></el-table-column>
                  <el-table-column label="账单本次还本（元）" min-width="160"><template slot-scope="scope">
                    <el-input-number v-model="scope.row.principalAmount" :min="0" :precision="2" :controls="false"
                      :disabled="!reconciliationActionEnabled || reconciliationBusy" @change="reconciliationDirty = true"></el-input-number>
                  </template></el-table-column>
                </el-table>
                <div v-if="statementContractPaymentTotals" class="statement-contracts-totals" role="status">
                  <span>账单应付合计：¥{{ amount(statementContractPaymentTotals.sum / 100) }}</span>
                  <span v-if="statementContractPaymentTotals.difference !== 0" class="amount-difference">
                    {{ statementContractPaymentTotals.difference > 0 ? '比资方核算金额多' : '比资方核算金额少' }}
                    ¥{{ amount(Math.abs(statementContractPaymentTotals.difference) / 100) }}，请核对账单应付。
                  </span>
                  <span v-else>与资方核算金额一致</span>
                </div>
              </div>
              <div v-if="hasStatementDifference" class="difference-tip">资方核算金额与系统预计应付金额存在差异，请核对。</div>
            </template>

            <template v-else>
              <div class="confirmed-statement-bar">
                <strong>已确认资方计算单</strong>
                <span>{{ statementFiles.length }} 份附件</span>
                <span>资方核算金额：¥{{ amount(form.statementAmount) }}</span>
                <span :class="{ 'amount-difference': hasStatementDifference }">对账差异：¥{{ amount(statementDifference) }}</span>
              </div>
              <el-table v-if="form.statementContracts.length" :data="form.statementContracts" border stripe max-height="520">
                <el-table-column prop="confirmContractNo" label="确认函合同号" min-width="150"></el-table-column>
                <el-table-column label="账单应付（元）" width="145" align="right"><template slot-scope="scope">{{ amount(scope.row.paymentAmount) }}</template></el-table-column>
                <el-table-column label="账单本次还本（元）" width="145" align="right" show-overflow-tooltip><template slot-scope="scope">{{ amount(scope.row.principalAmount) }}</template></el-table-column>
              </el-table>
              <div class="section-title">财务打款凭证</div>
              <div class="payment-progress">
                <span>应付合计：¥{{ amount(paymentTargetAmount) }}</span>
                <span>累计已付：¥{{ amount(form.paidPaymentAmount) }}</span>
                <strong>剩余应付：¥{{ amount(form.remainingPaymentAmount) }}</strong>
                <el-button v-if="!dataScopeReadonly && Number(form.workflowStatus) === 2" size="small" type="primary" @click="openPaymentVoucherDialog">新增打款凭证</el-button>
              </div>
              <el-table :data="form.paymentVoucherList || []" border stripe size="mini" max-height="180">
                <el-table-column prop="sortNo" label="序号" width="60" align="center"></el-table-column>
                <el-table-column prop="voucherNo" label="凭证编号" width="145"></el-table-column>
                <el-table-column label="打款日期" width="110"><template slot-scope="scope">{{ dateOnly(scope.row.paymentDate) }}</template></el-table-column>
                <el-table-column prop="bankSerialNo" label="银行流水单号" min-width="190" show-overflow-tooltip></el-table-column>
                <el-table-column prop="bankName" label="水单银行" min-width="170" show-overflow-tooltip></el-table-column>
                <el-table-column label="识别金额" width="110" align="right"><template slot-scope="scope">{{ amount(scope.row.recognizedAmount) }}</template></el-table-column>
                <el-table-column label="确认金额" width="110" align="right"><template slot-scope="scope">{{ amount(scope.row.confirmedAmount) }}</template></el-table-column>
                <el-table-column label="涉及确认函" min-width="220" show-overflow-tooltip><template slot-scope="scope">{{ voucherContracts(scope.row) }}</template></el-table-column>
                <el-table-column label="原件" width="180"><template slot-scope="scope"><el-tag v-if="scope.row.sharedPaymentId" size="mini">共用</el-tag> <el-button type="text" @click="downloadPaymentVoucher(scope.row)">{{ scope.row.fileName || '下载凭证' }}</el-button></template></el-table-column>
              </el-table>
            </template>
          </div>
        </div>
      </div>

      <span slot="footer" class="dialog-footer">
        <el-button @click="dialogVisible = false">关闭</el-button>
        <el-button v-if="reconciliationActionEnabled" type="primary" :loading="submitLoading" :disabled="!canSaveReconciliation" @click="saveReconciliation">保存对账资料</el-button>
        <el-button v-if="!dataScopeReadonly && Number(form.workflowStatus) === 1 && batchSettlementReady" type="success" :loading="submitLoading" :disabled="!canConfirmReconciliation" @click="confirmReconciliation">确认核对无误</el-button>
      </span>
    </el-dialog>

    <el-dialog title="新增财务打款凭证" :visible.sync="paymentVoucherDialogVisible" width="1050px" append-to-body :close-on-click-modal="false">
      <el-form label-width="120px">
        <el-row :gutter="16">
          <el-col :span="8"><el-form-item label="打款凭证" required><el-upload action="" :show-file-list="false" :http-request="recognizePaymentVoucher"><el-button size="small" type="primary" :loading="paymentUploading">上传并识别凭证</el-button></el-upload><div class="voucher-file-name">{{ paymentVoucherForm.fileName || '尚未上传' }}</div></el-form-item></el-col>
          <el-col :span="8"><el-form-item label="识别金额"><el-input :value="amount(paymentVoucherForm.recognizedAmount)" disabled></el-input></el-form-item></el-col>
          <el-col :span="8"><el-form-item label="确认金额" required><el-input-number v-model="paymentVoucherForm.confirmedAmount" :min="0" :precision="2" :controls="false" style="width:100%" @change="suggestPaymentAllocations"></el-input-number></el-form-item></el-col>
          <el-col :span="8"><el-form-item label="实际打款日期" required><el-date-picker v-model="paymentVoucherForm.paymentDate" type="date" value-format="yyyy-MM-dd" style="width:100%"></el-date-picker></el-form-item></el-col>
          <el-col :span="8"><el-form-item label="付款人"><el-input v-model="paymentVoucherForm.payerName" maxlength="255"></el-input></el-form-item></el-col>
          <el-col :span="8"><el-form-item label="收款人"><el-input v-model="paymentVoucherForm.payeeName" maxlength="255"></el-input></el-form-item></el-col>
          <el-col :span="16"><el-form-item label="银行流水单号" required><el-input v-model.trim="paymentVoucherForm.bankSerialNo" maxlength="128" placeholder="必填，识别不到时请手工补填"></el-input></el-form-item></el-col>
          <el-col :span="8"><el-form-item label="水单银行" required><voucher-bank-select v-model="paymentVoucherForm.bankCode" :bank-name="paymentVoucherForm.bankName"></voucher-bank-select></el-form-item></el-col>
        </el-row>
      </el-form>
      <el-alert :title="secondaryReconciliation ? '勾选本张凭证涉及的确认函。二融还本金含保证金：本次还本金－保证金抵扣＋费用＝现金打款；还本和抵扣按累计付款进度自动计算，分摊合计须等于凭证金额。' : '勾选本张凭证涉及的确认函。本次还本金 + 费用/抵扣 = 分摊打款金额，分摊合计必须等于凭证确认金额。费用或抵扣可输入负数。'" type="info" :closable="false" style="margin-bottom:10px"></el-alert>
      <el-alert v-if="paymentAllocationRows.length > 1" title="一张水单请只勾选实际涉及的确认函。水单识别金额不等于确认函匹配，系统不会自动分摊。" type="warning" :closable="false" style="margin-bottom:10px"></el-alert>
      <el-table ref="paymentAllocationTable" :data="paymentAllocationRows" border stripe max-height="360" @selection-change="paymentAllocationSelectionChange">
        <el-table-column type="selection" width="48" :selectable="paymentAllocationSelectable"></el-table-column>
        <el-table-column prop="confirmContractNo" label="确认函合同号" width="150"></el-table-column>
        <el-table-column label="应付金额" width="110" align="right"><template slot-scope="scope">{{ amount(scope.row.expectedPaymentAmount) }}</template></el-table-column>
        <el-table-column label="累计已付" width="110" align="right"><template slot-scope="scope">{{ amount(scope.row.paidPaymentAmount) }}</template></el-table-column>
        <el-table-column label="剩余应付" width="110" align="right"><template slot-scope="scope">{{ amount(scope.row.remainingPaymentAmount) }}</template></el-table-column>
        <el-table-column v-if="form.statementContracts.length" label="剩余待冲本金" width="125" align="right"><template slot-scope="scope">{{ amount(scope.row.remainingSettlementPrincipal) }}</template></el-table-column>
        <el-table-column label="本次还本金" width="145"><template slot-scope="scope"><el-input-number v-model="scope.row.principalAmount" :disabled="scope.row.expectedDepositAmount != null" :min="0" :max="Number(scope.row.remainingPrincipal || 0)" :precision="2" :controls="false" style="width:125px" @change="syncAllocationPayment(scope.row)"></el-input-number></template></el-table-column>
        <el-table-column label="保证金抵扣" width="120"><template slot-scope="scope">{{ scope.row.expectedDepositAmount == null ? '—' : amount(scope.row.depositAmount) }}</template></el-table-column>
        <el-table-column label="费用/抵扣" width="145"><template slot-scope="scope"><el-input-number v-model="scope.row.feeAmount" :disabled="scope.row.expectedDepositAmount != null" :precision="2" :controls="false" style="width:125px" @change="syncAllocationPayment(scope.row)"></el-input-number></template></el-table-column>
        <el-table-column label="分摊打款金额" width="140"><template slot-scope="scope"><el-input-number v-model="scope.row.paymentAmount" :min="0" :precision="2" :controls="false" style="width:120px" @change="syncAllocationFee(scope.row)"></el-input-number></template></el-table-column>
      </el-table>
      <div class="allocation-total" :class="{ 'amount-difference': hasVoucherAllocationDifference }">分摊合计：¥{{ amount(paymentAllocationTotal) }}；与凭证差额：¥{{ amount(paymentVoucherAllocationDifference) }}</div>
      <span slot="footer"><el-button @click="paymentVoucherDialogVisible = false">取消</el-button><el-button type="primary" :loading="submitLoading" @click="confirmPaymentVoucher">确认本张凭证</el-button></span>
    </el-dialog>

    <el-dialog title="费用计算说明" :visible.sync="formulaDialogVisible" width="1180px" append-to-body>
      <el-alert :title="feeRuleText" type="info" :closable="false" class="formula-alert"></el-alert>
      <el-alert v-if="goodsPreview" title="当前仅展示计划货物；选择结算日期并完成计算后，再查看费用公式。" type="warning" :closable="false"></el-alert>
      <secondary-calculation v-else-if="(form.itemList || []).some(row => !!row.secondaryCalculationJson)" :rows="form.itemList"></secondary-calculation>
      <el-collapse v-else v-model="feeExplainActiveNames" class="formula-collapse">
        <el-collapse-item title="应付金额汇总公式" name="summary">
          <el-table :data="feeSummaryRows" border stripe size="mini"><el-table-column prop="name" label="项目" width="170"></el-table-column><el-table-column label="金额" width="140" align="right"><template slot-scope="scope">{{ feeAmount(scope.row) }}</template></el-table-column><el-table-column prop="formula" label="计算公式" min-width="680"></el-table-column></el-table>
        </el-collapse-item>
        <el-collapse-item title="费用项目规则" name="rules">
          <el-table :data="feeRuleRows" border stripe size="mini"><el-table-column prop="name" label="费用项目" width="170"></el-table-column><el-table-column prop="formula" label="计算规则/来源" min-width="760"></el-table-column></el-table>
        </el-collapse-item>
        <el-collapse-item title="By产品代入公式" name="detail">
          <el-table :data="feeDetailRows" border stripe size="mini" max-height="420"><el-table-column prop="lineNo" label="行号" width="60" align="center"></el-table-column><el-table-column prop="confirmContractNo" label="确认函合同号" width="145"></el-table-column><el-table-column prop="productCode" label="产品编码" width="100"></el-table-column><el-table-column prop="productName" label="品名" min-width="140" show-overflow-tooltip></el-table-column><el-table-column prop="warehouseName" label="仓库" width="180" show-overflow-tooltip></el-table-column><el-table-column prop="feeName" label="计算项目" width="150"></el-table-column><el-table-column label="金额" width="125" align="right"><template slot-scope="scope">{{ feeAmount(scope.row) }}</template></el-table-column><el-table-column prop="formula" label="实际代入公式" min-width="700"></el-table-column></el-table>
        </el-collapse-item>
      </el-collapse>
      <span slot="footer"><el-button @click="formulaDialogVisible = false">关闭</el-button></span>
    </el-dialog>
    </div>
  </div>
</template>

<script>
import ExpectedPaymentBreakdown from './expected-payment-breakdown.vue'
import FeeReconciliationBulk from './fee-reconciliation-bulk'
import { averageBilling, prepareSettlementBoxes, settlementBoxesError, zeroBoxPayment } from '@/utils/settlement-boxes'
import VoucherBankSelect from '@/components/voucher-bank-select'
import OutboundSaleAmount from '@/components/outbound-sale-amount'
import OutboundSaleAmountNote from '@/components/outbound-sale-amount-note'
import OutboundVoucherButton from '@/components/outbound-voucher-button'
import OutboundVouchersDialog from '@/components/outbound-vouchers-dialog'
import BillingLineSelect from '@/components/billing-line-select'
import ChaoyueContractPrincipals from '@/components/chaoyue-contract-principals'
import ReconciliationExportJobs from './reconciliation-export-jobs'
import { billingLineError, billingFormula } from '@/utils/original-line-billing'
import { secondaryRule, secondarySnapshot, secondaryAllocation } from '@/utils/secondary-settlement'
import { prepareShoufaPrice, shoufaPriceHasValue } from '@/utils/shoufa-redemption-price'
import { primaryDepositPercent } from '@/utils/partial-calculation'
import { scanFeeText, scanFeeSummary, scanFeeRowsError, setScanFeeGroup, itemHasScanFee } from '@/utils/outbound-scan-fee'
import { ruihexiangBasis, ruihexiangPrincipalFormula, ruihexiangExpectedFormula } from '@/utils/ruihexiang-billing'
import { chaoyueBasis, chaoyueRules, chaoyueSummary, chaoyueRows, chaoyueExpectedFormula, chaoyuePrincipalNotice, contractPrincipalTotal, contractPrincipalError, contractPrincipalSignature } from '@/utils/chaoyue-billing'
import { statementFiles as readStatementFiles, setStatementFiles, appendStatementFile, statementFileLimit } from '@/utils/funder-statement-files'
const showPendingTrialExport = false
const settlementDay = value => value ? String(value).slice(0, 10) : ''
const calculationSignature = value => JSON.stringify([value.outboundBatchId, settlementDay(value.settlementDate), value.confirmedPrincipalAmount, contractPrincipalSignature(value)])
const emptyForm = () => ({
  id: null,
  outboundBatchId: null,
  batchNo: '',
  saleOrderNo: '',
  confirmContractNos: '',
  funderName: '',
  ownershipName: '',
  internalContributionFlag: 0,
  contributionEntityNames: '',
  settlementDate: '',
  settlementDateLocked: false,
  workflowStatus: 0,
  bankSlipCompleted: false,
  reconciliationActionEnabled: false,
  includeCodeScanFee: null,
  scanFeeByItem: false,
  outboundBatchCodeScanFee: null,
  codeScanFeeChoiceAllowed: false,
  extraStorageDays: 0,
  otherFeeAmount: 0,
  expectedPaymentAmount: 0,
  statementAmount: 0,
  statementContracts: [],
  statementFilePath: '',
  statementFileName: '',
  statementFileList: [],
  recognizedPaymentAmount: 0,
  confirmedPaymentAmount: 0,
  paymentDate: '',
  filePath: '',
  fileName: '',
  rawText: '',
  itemList: [],
  contractPrincipalList: [],
  paymentVoucherList: [],
  paymentAllocationList: [],
  paidPaymentAmount: 0,
  remainingPaymentAmount: 0
})

const reconciliationForm = value => Object.assign(emptyForm(), value || {}, {
  statementFileList: readStatementFiles(value),
  statementContracts: ((value && value.statementContracts) || []).map(row => Object.assign({}, row, {
    paymentAmount: row.paymentAmount == null ? undefined : row.paymentAmount,
    principalAmount: row.principalAmount == null ? undefined : row.principalAmount
  }))
})
const contractKey = row => row.loanId + ':' + row.confirmId
const statementNumber = value => value != null && value !== '' && Number.isFinite(Number(value)) && Number(value) >= 0
const blankStatementAmount = value => value == null || value === ''
const statementCents = value => {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null
  const cents = Math.round(Number(value) * 100)
  return Number.isSafeInteger(cents) ? cents : null
}
const addStatementCents = (current, value) => {
  const cents = statementCents(value)
  return current !== null && cents !== null && Number.isSafeInteger(current + cents) ? current + cents : null
}
const statementTrialTotals = items => {
  const totals = new Map()
  items.forEach(row => {
    if (row.loanId == null || row.confirmId == null) return
    const key = contractKey(row)
    const current = totals.get(key) || { paymentAmount: 0, principalAmount: 0 }
    totals.set(key, {
      paymentAmount: addStatementCents(current.paymentAmount, row.expectedPaymentAmount),
      principalAmount: addStatementCents(current.principalAmount, row.systemPrincipalAmount)
    })
  })
  return totals
}
const emptyPaymentVoucherForm = () => ({
  settlementId: null,
  recognizedAmount: 0,
  confirmedAmount: 0,
  paymentDate: '',
  payerName: '',
  payeeName: '',
  bankSerialNo: '',
  bankCode: '',
  bankName: '',
  filePath: '',
  fileName: '',
  rawText: '',
  allocationList: []
})

export default {
  components: {
    ExpectedPaymentBreakdown,
    FeeReconciliationBulk,
    VoucherBankSelect,
    BillingLineSelect,
    ChaoyueContractPrincipals,
    ReconciliationExportJobs,
    OutboundSaleAmount,
    OutboundSaleAmountNote,
    OutboundVoucherButton,
    OutboundVouchersDialog,
    SecondaryCalculation: () => import('./secondary-calculation')
  },
  data () {
    return {
      bulkVisible: false,
      queryForm: { keyword: '', bankSerialNo: '', workflowStatus: '', outboundDateRange: [], ownershipName: '' },
      dataList: [],
      dataListLoading: false,
      listRequestSequence: 0,
      paymentEstimates: {},
      paymentEstimateSequence: 0,
      paymentEstimateDate: '',
      paymentEstimateResolvedDate: '',
      paymentEstimateDateDraft: '',
      paymentEstimateDateVisible: false,
      pageIndex: 1,
      pageSize: 20,
      totalCount: 0,
      dialogVisible: false,
      dialogLoading: false,
      statementUploading: false,
      statementUploadCount: 0,
      statementUploadGeneration: 0,
      statementFileDirty: false,
      paymentUploading: false,
      submitLoading: false,
      statementAmountAutoSync: true,
      formulaDialogVisible: false,
      feeExplainActiveNames: ['summary'],
      paymentVoucherDialogVisible: false,
      paymentVoucherForm: emptyPaymentVoucherForm(),
      paymentAllocationRows: [],
      selectedPaymentAllocations: [],
      dialogInstanceKey: 0,
      calculationSequence: 0,
      calculatedInputSignature: '',
      lastSavedSettlementDate: '',
      reconciliationDirty: false,
      form: emptyForm()
    }
  },
  computed: {
    canProfitExport () { return this.isAuth('erp:fee-reconciliation:profit-export') },
    canPendingExport () { return showPendingTrialExport && this.isAuth('erp:fee-reconciliation:pending-export') },
    statementFiles () { return readStatementFiles(this.form) },
    chaoyuePrincipalMessage () { return this.chaoyueReconciliation ? chaoyuePrincipalNotice(this.form, this.amount) : '' },
    secondaryReconciliation () { return secondaryRule(this.form.ruleType) || (this.form.itemList || []).some(row => secondarySnapshot(row)) },
    shoufaReconciliation () { return this.form.ruleType === 'SHOUFA' || (this.form.itemList || []).some(row => (secondarySnapshot(row) || {}).rule === 'SHOUFA') },
    reconciliationEditable () {
      return !this.dataScopeReadonly && this.form.workflowStatus != null && Number(this.form.workflowStatus) <= 1 && !this.settlementDateLocked
    },
    settlementDateLocked () {
      return Number(this.form.workflowStatus) >= 2 || (this.form.workflowStatus == null && (!!this.form.id || this.form.settlementDateLocked === true))
    },
    settlementDateTip () {
      return this.settlementDateLocked
        ? '已确认的结算日期只读，历史金额保持不变'
        : '请手动选择结算日期，与出库日期独立；修改后须重新计算并保存，再确认核对'
    },
    settlementDateDirty () {
      return this.reconciliationDirty || settlementDay(this.form.settlementDate) !== this.lastSavedSettlementDate
    },
    reconciliationBusy () {
      return this.dialogLoading || this.submitLoading || this.statementUploading || this.paymentUploading
    },
    calculationAvailable () {
      return !!this.form.settlementDate && !!this.form.itemList.length && this.calculatedInputSignature === calculationSignature(this.form)
    },
    goodsPreview () {
      const draft = !this.form.id || (this.form.workflowStatus != null && Number(this.form.workflowStatus) <= 1)
      return draft && !this.calculationAvailable
    },
    calculationPendingText () {
      if (this.form.id && (this.form.workflowStatus == null || Number(this.form.workflowStatus) >= 2)) return ''
      if (!this.form.settlementDate) return '待选择结算日期'
      return this.goodsPreview ? '待重新计算' : ''
    },
    canSaveReconciliation () {
      return this.reconciliationActionEnabled && !this.reconciliationBusy && this.calculationAvailable && !this.boxInputsPending && !this.billingInputsPending
    },
    statementTrialVisible () {
      return this.reconciliationActionEnabled && this.form.statementContracts.length > 1 && this.form.ruleType !== 'CHAOYUE' &&
        !this.chaoyueReconciliation && !this.secondaryReconciliation
    },
    canApplyStatementTrial () {
      if (!this.statementTrialVisible || !this.canSaveReconciliation) return false
      const scanFeeReady = this.form.scanFeeByItem ? !scanFeeRowsError(this.form.itemList) : [0, 1].includes(this.form.includeCodeScanFee)
      return scanFeeReady && this.form.statementContracts.some(row => blankStatementAmount(row.paymentAmount) || blankStatementAmount(row.principalAmount))
    },
    statementContractPaymentTotals () {
      const rows = this.form.statementContracts
      if (!rows.length || !statementNumber(this.form.statementAmount) || rows.some(row => !statementNumber(row.paymentAmount))) return null
      const sum = rows.reduce((current, row) => addStatementCents(current, row.paymentAmount), 0)
      const statement = statementCents(this.form.statementAmount)
      return sum === null || statement === null ? null : { sum, difference: sum - statement }
    },
    canConfirmReconciliation () {
      return this.canSaveReconciliation && Number(this.form.workflowStatus) === 1 && !!this.form.id && !!this.lastSavedSettlementDate && !this.settlementDateDirty && !this.statementFileDirty && !this.statementContractsError
    },
    statementContractsError () {
      const rows = this.form.statementContracts
      if (!rows.length) return ''
      if (rows.some(row => !statementNumber(row.paymentAmount) || !statementNumber(row.principalAmount))) return '请逐份填写确认函的应付及本次还本金额'
      if (rows.some(row => Number(row.paymentAmount) === 0 && Number(row.principalAmount) > 0)) return '应付为零的确认函不能登记本次还本'
      const sum = rows.reduce((total, row) => total + Math.round(Number(row.paymentAmount) * 100), 0)
      return sum === Math.round(Number(this.form.statementAmount || 0) * 100) ? '' : '确认函应付合计必须等于资方核算金额'
    },
    bankSlipCompleted () {
      return this.form.bankSlipCompleted === true
    },
    batchSettlementReady () {
      return this.form.reconciliationActionEnabled === true
    },
    reconciliationActionEnabled () {
      return this.reconciliationEditable && this.batchSettlementReady
    },
    workflowNoticeType () {
      if (this.form.outboundReleased && !this.bankSlipCompleted) return 'warning'
      return this.reconciliationActionEnabled ? 'info' : 'warning'
    },
    includeCodeScanFee: {
      get () { return Number(this.form.includeCodeScanFee || 0) === 1 },
      set (value) { this.form.includeCodeScanFee = value ? 1 : 0 }
    },
    workflowNotice () {
      if (!this.batchSettlementReady) {
        return '当前批次已作废或状态无效，不能办理费用对账，请核对批次。'
      }
      if (this.form.outboundReleased && !this.bankSlipCompleted) return '本批次已自动放行，无需人工确认；按手动选择的结算日期及计划货物对账。来款水单、实际出库回单可后补，不代表客户已付款或批次已完成。'
      if (!this.bankSlipCompleted) {
        return '二批来款水单尚未确认，本次按出库批次已完成状态放行费用对账。'
      }
      const messages = [
        '请按系统计算结果核对费用，上传资方计算单后保存。',
        '资方计算单已保存，请核对差异并确认无误。',
        '费用已核对确认，请财务上传打款凭证并确认打款。',
        '本批次费用对账及财务打款已完成，当前为只读查看。'
      ]
      return messages[Number(this.form.workflowStatus || 0)] || messages[0]
    },
    batchDisplayName () {
      return `${this.form.confirmContractNos || '-'} / ${this.form.batchNo || '-'} / ${this.form.saleOrderNo || '-'} / ${this.form.ownershipName || this.form.funderName || '-'}`
    },
    otherFees () {
      const f = this.form
      return (this.secondaryReconciliation ? Number(f.handlingFeeAmount || 0) : 0) + Number(f.codeScanFeeAmount || 0) + Number(f.stampTaxAmount || 0) - Number(f.depositAmount || 0) +
        Number(f.taxAdjustAmount || 0) + Number(f.grossWeightFeeAmount || 0) + Number(f.otherFeeAmount || 0)
    },
    statementDifference () {
      return Number(this.form.statementAmount || 0) - Number(this.form.expectedPaymentAmount || 0)
    },
    hasStatementDifference () {
      return Math.abs(this.statementDifference) >= 0.01
    },
    paymentDifference () {
      return Number(this.form.confirmedPaymentAmount || 0) - Number(this.form.statementAmount || 0)
    },
    hasPaymentDifference () {
      return Math.abs(this.paymentDifference) >= 0.01
    },
    paymentTargetAmount () {
      return Number(this.form.statementAmount || this.form.expectedPaymentAmount || 0)
    },
    paymentAllocationTotal () {
      return (this.selectedPaymentAllocations || []).reduce((total, row) => total + Number(row.paymentAmount || 0), 0)
    },
    paymentVoucherAllocationDifference () {
      return Number(this.paymentAllocationTotal || 0) - Number(this.paymentVoucherForm.confirmedAmount || 0)
    },
    hasVoucherAllocationDifference () {
      return Math.abs(this.paymentVoucherAllocationDifference) >= 0.01
    },
    storageFeeName () {
      return this.form.ruleType === 'WANXIANG' ? '额外仓储费' : '仓储费用'
    },
    goodsValueTotal () {
      return (this.form.itemList || []).reduce((total, item) => total + Number(item.costAmount || 0), 0)
    },
    averageBoxBilling () { return (this.form.itemList || []).some(averageBilling) },
    chaoyueReconciliation () { return !!(this.form.itemList && this.form.itemList.length && this.form.itemList.every(chaoyueBasis)) },
    billingInputsPending () { return !!billingLineError(this.form.itemList) },
    boxInputsPending () { return !!settlementBoxesError(this.form.itemList) },
    displayItemList () {
      if (this.averageBoxBilling) return this.form.itemList || []
      const rows = []
      const groups = Object.create(null)
      const dimensionFields = [
        'confirmId', 'confirmContractNo', 'productId', 'productCode', 'productName',
        'warehouseId', 'warehouseName', 'containerNo', 'factoryNo', 'storageFeeRate',
        'warehouseRateEffectiveDate', 'unitPriceInclTax', 'settlementUnitPrice', 'loanDays'
      ]
      const totalFields = [
        'shippedBoxes', 'shippedWeight', 'feeWeight', 'costAmount', 'systemPrincipalAmount',
        'confirmedPrincipalAmount', 'interestAmount', 'storageFeeAmount', 'handlingFeeAmount',
        'codeScanFeeAmount', 'stampTaxAmount', 'depositAmount', 'taxAdjustAmount',
        'grossWeightFeeAmount', 'otherFeeAmount', 'expectedPaymentAmount', 'principalBasisAmount',
        'grossDiffWeight'
      ]
      const add = (left, right) => Number((Number(left || 0) + Number(right || 0)).toFixed(11))

      ;(this.form.itemList || []).forEach(item => {
        const key = JSON.stringify(dimensionFields.map(field => item[field] == null ? '' : String(item[field])))
        if (!groups[key]) {
          const row = Object.assign({}, item, { sourceLineCount: 1 })
          groups[key] = row
          rows.push(row)
          return
        }
        const row = groups[key]
        totalFields.forEach(field => { row[field] = add(row[field], item[field]) })
        row.sourceLineCount += 1
      })
      rows.forEach((row, index) => { row.lineNo = index + 1 })
      return rows
    },
    feeRuleText () {
      return `当前资方规则：${this.ruleName(this.form.ruleType)}。公式中的单价、费率、天数和金额均保存为本次对账快照，历史查看不会按最新费率重新计算。`
    },
    feeSummaryRows () {
      const f = this.form
      if (this.chaoyueReconciliation) return chaoyueSummary(f, this.amount)
      const ruihexiang = (f.itemList || []).some(ruihexiangBasis)
      const expectedFormula = ruihexiang ? ruihexiangExpectedFormula(f, this.amount) : this.form.ruleType === 'YUEXIU'
        ? `应付货物成本${this.amount(f.confirmedPrincipalAmount)} + 利息${this.amount(f.interestAmount)} + 其他费用${this.amount(f.otherFeeAmount)} = ${this.amount(f.expectedPaymentAmount)}`
        : `货值${this.amount(this.goodsValueTotal)} + ${this.storageFeeName}${this.amount(f.storageFeeAmount)} + 扫码费${this.amount(this.effectiveCodeScanFee)} + 印花税${this.amount(f.stampTaxAmount)} - 保证金/押金${this.precise(f.depositAmount)} + 补税点费用${this.amount(f.taxAdjustAmount)} + 毛重费用${this.amount(f.grossWeightFeeAmount)} + 其他费用${this.amount(f.otherFeeAmount)} = ${this.amount(f.expectedPaymentAmount)}`
      return [
        { name: '货值金额', amount: this.goodsValueTotal, formula: '各产品行：计费重量KG × 结算销售单价，然后汇总。' },
        { name: ruihexiang || this.form.ruleType === 'YUEXIU' ? '利息/资金成本' : '利息/资金成本（说明项）', amount: f.interestAmount, formula: ruihexiang ? '瑞和祥二融按确认还本×6%÷365×计息天数计算，计入预计应付；跨月只计结算当月。' : this.form.ruleType === 'YUEXIU' ? '按应付货物成本、本笔年利率和计息天数计算，计入预计应付。' : '按确认还本、年利率和计息天数计算；已包含在结算销售单价规则中，不重复加入预计应付。' },
        { name: '装卸费（说明项）', amount: f.handlingFeeAmount, formula: '按计费重量和仓库费用历史计算；已包含在结算销售单价规则中，不重复加入预计应付。' },
        { name: this.storageFeeName, amount: f.storageFeeAmount, formula: this.form.ruleType === 'WANXIANG' ? '万翔结算销售单价已含基础仓储费，此处只加入人工录入额外仓储天数产生的费用。' : '按计费重量、仓储费率计算。' },
        { name: '系统预计应付', amount: f.expectedPaymentAmount, formula: expectedFormula }
      ]
    },
    feeRuleRows () {
      if (this.chaoyueReconciliation) return chaoyueRules(true)
      const ruihexiang = (this.form.itemList || []).some(ruihexiangBasis)
      return [
        { name: '计费重量', formula: '本次结算箱数×来源装箱均重；0箱或小数箱须人工填写0或正整数；不补尾、不自动补收或抹平贷款余额。历史记录保留原计算结果。' },
        { name: '结算销售单价', formula: '确认函含税采购单价 + 基础加价 + 延期提货费率×延期天数 + 超期提货费率×超期天数。非万翔规则直接取确认函单价。' },
        { name: '系统还本', formula: ruihexiang ? '本次采购货值×本笔融资合同本金÷本笔融资合同货值；按贷款汇总舍入且不超过剩余本金，不取整张确认函分摊、不补尾。' : this.form.ruleType === 'YUEXIU' ? '采购金额－产品保证金抵扣；越秀20%，广州风行取确认的20%或30%；按确认函和产品汇总后四舍五入，且不超过贷款剩余本金。' : '还本采购货值基数 × 贷款金额占确认函总金额比例；结果不能超过该贷款剩余本金。' },
        { name: '利息/资金成本', formula: ruihexiang ? '确认还本×6%÷365×计息天数，计入预计应付；同月首尾均算，跨月只计结算当月1日至结算日。' : this.form.ruleType === 'YUEXIU' ? '应付货物成本 × 本笔年利率 ÷ 360 × MAX(结算日期-资方打款日期+1, 10)，计入预计应付。' : '确认还本 × 本次年利率 ÷ 年基准天数 × 计息天数，仅作费用说明，不重复计入预计应付。' },
        { name: this.storageFeeName, formula: this.form.ruleType === 'WANXIANG' ? '计费重量KG ÷ 1000 × 仓储费率 × 额外仓储天数。' : '计费重量KG ÷ 1000 × 仓储费率。' },
        { name: '扫码费', formula: this.form.scanFeeByItem ? '仅选择有扫码费的明细按原仓库费率计算，其他明细为0。' : Number(this.form.includeCodeScanFee || 0) === 1 ? '按仓库费用历史维护的扫码计费方式和费率计算。' : '本次选择不计算扫码费。' },
        { name: '印花税', formula: '计费重量KG × 确认函含税单价 × 0.0006。' },
        { name: '保证金/押金', formula: this.form.ruleType === 'YUEXIU' ? '采购金额×产品保证金比例；越秀20%，广州风行按快照20%或30%，历史未维护20%；四舍五入保留2位。' : '计费重量KG × 基础销售单价 × 25%，在预计应付金额中作为减项。' },
        { name: '补税点费用', formula: '按万翔税点等价系数及本次货值、仓储、扫码、印花税等金额自动计算。' },
        { name: '毛重费用', formula: '按报关单毛重分摊至产品和出库箱数，再结合毛重费率、计费天数计算。' },
        { name: '其他费用', formula: '用户人工补充金额，直接计入预计应付。' }
      ]
    },
    feeDetailRows () {
      const rows = []
      ;(this.form.itemList || []).forEach(item => {
        const base = {
          lineNo: item.lineNo,
          confirmContractNo: item.confirmContractNo,
          productCode: item.productCode,
          productName: item.displayProductName || item.productName,
          warehouseName: item.warehouseName
        }
        if (chaoyueBasis(item)) {
          chaoyueRows(item, this.amount).forEach(row => rows.push(Object.assign({}, base, row, { feeName: row.name })))
          return
        }
        rows.push(Object.assign({}, base, { feeName: '计费重量', amount: item.feeWeight, formula: (!ruihexiangBasis(item) && billingFormula(item)) || (item.settlementBoxes == null ? '历史结算箱数未记录，保留原已保存计费重量，不按新口径重算。' : `结算${item.settlementBoxes}箱 ×（${item.packingTotalWeight}KG ÷ ${item.packingTotalBoxes}箱）= ${item.feeWeight}KG，不补尾。`) }))
        rows.push(Object.assign({}, base, { feeName: '结算销售单价', amount: item.settlementUnitPrice, unitPrice: true, formula: this.settlementPriceFormula(item) }))
        rows.push(Object.assign({}, base, { feeName: '货值金额', amount: item.costAmount, formula: `${this.weight(item.feeWeight)}KG × ${this.unitPrice(item.settlementUnitPrice)}元/KG = ${this.amount(item.costAmount)}` }))
        rows.push(Object.assign({}, base, { feeName: '系统还本', amount: item.systemPrincipalAmount, formula: this.principalFormula(item) }))
        rows.push(Object.assign({}, base, { feeName: '利息/资金成本', amount: item.interestAmount, formula: this.interestFormula(item) }))
        rows.push(Object.assign({}, base, { feeName: this.storageFeeName, amount: item.storageFeeAmount, formula: this.storageFormula(item) }))
        rows.push(Object.assign({}, base, { feeName: '装卸费（说明项）', amount: item.handlingFeeAmount, formula: this.handlingFormula(item) }))
        rows.push(Object.assign({}, base, { feeName: '扫码费', amount: itemHasScanFee(this.form, item) ? item.codeScanFeeAmount : 0, formula: this.codeScanFormula(item) }))
        rows.push(Object.assign({}, base, { feeName: '印花税', amount: item.stampTaxAmount, formula: `${this.weight(item.feeWeight)}KG × ${this.unitPrice(item.unitPriceInclTax)} × 0.0006 = ${this.amount(item.stampTaxAmount)}` }))
        rows.push(Object.assign({}, base, { feeName: '保证金/押金', amount: item.depositAmount, precise: true, formula: this.form.ruleType === 'YUEXIU' ? `采购金额${this.precise(item.principalBasisAmount)} × ${primaryDepositPercent(item)} = ${this.precise(item.depositAmount)}（预付款抵扣）` : `${this.weight(item.feeWeight)}KG × 基础销售单价${this.unitPrice(item.baseSettlementUnitPrice || item.unitPriceInclTax)} × 25% = ${this.precise(item.depositAmount)}（减项）` }))
        rows.push(Object.assign({}, base, { feeName: '补税点费用', amount: item.taxAdjustAmount, formula: `系统按万翔税点等价规则计算 = ${this.amount(item.taxAdjustAmount)}` }))
        rows.push(Object.assign({}, base, { feeName: '毛重费用', amount: item.grossWeightFeeAmount, formula: this.grossWeightFormula(item) }))
        rows.push(Object.assign({}, base, { feeName: '本行预计应付', amount: item.expectedPaymentAmount, formula: this.expectedFormula(item) }))
      })
      return rows
    }
  },
  activated () {
    this.getDataList()
  },
  methods: {
    scanFeeText,
    scanFeeSummary,
    scanFeeChanged (row) { setScanFeeGroup(this.form.itemList, row, row.includeCodeScanFee); this.recalculate() },
    secondaryRule,
    secondarySnapshot,
    dateOnly (value) {
      if (!value) return '-'
      return String(value).slice(0, 10)
    },
    searchHandle () {
      this.pageIndex = 1
      this.getDataList()
    },
    leaveBulk () {
      this.bulkVisible = false
      this.getDataList()
    },
    buildQueryParams () {
      const range = this.queryForm.outboundDateRange || []
      return {
        keyword: this.queryForm.keyword,
        workflowStatus: this.queryForm.workflowStatus,
        ownershipName: this.queryForm.ownershipName,
        outboundDateStart: range[0] || '',
        outboundDateEnd: range[1] || ''
      }
    },
    openPaymentEstimateDate () {
      this.paymentEstimateDateDraft = this.paymentEstimateDate
      this.paymentEstimateDateVisible = true
    },
    applyPaymentEstimateDate () {
      this.paymentEstimateDate = this.paymentEstimateDateDraft || ''
      this.paymentEstimateResolvedDate = ''
      this.paymentEstimateDateVisible = false
      if (!this.dataListLoading) this.loadPaymentEstimates()
    },
    paymentEstimateHint (id) {
      const estimate = this.paymentEstimates[id]
      return estimate.reason || ('试算日期 ' + estimate.date)
    },
    async loadPaymentEstimates () {
      const sequence = ++this.paymentEstimateSequence
      this.paymentEstimates = {}
      const ids = this.dataList.filter(row => !row.settlementId && row.outboundBatchId)
        .map(row => String(row.outboundBatchId))
      let date = this.paymentEstimateDate
      const chunkSize = 20
      for (let offset = 0; offset < ids.length; offset += chunkSize) {
        if (sequence !== this.paymentEstimateSequence) return
        const chunk = ids.slice(offset, offset + chunkSize)
        try {
          const { data } = await this.$http({
            url: this.$http.adornUrl('/erp/funder-finance/fee-reconciliation/list-estimates'),
            method: 'get',
            params: this.$http.adornParams({ batchIds: chunk.join(','), previewDate: date || undefined })
          })
          if (sequence !== this.paymentEstimateSequence) return
          if (!data || data.code !== 0 || !data.preview) {
            throw new Error((data && data.msg) || '试算失败，请重试')
          }
          date = data.preview.date
          this.paymentEstimateResolvedDate = date
          const estimates = data.preview.estimates || {}
          chunk.forEach(id => {
            const estimate = estimates[id] || { reason: '批次状态已变化，请刷新列表' }
            this.$set(this.paymentEstimates, id, Object.assign({ date }, estimate))
          })
        } catch (error) {
          if (sequence !== this.paymentEstimateSequence) return
          const reason = error.message || '试算失败，请重试'
          chunk.forEach(id => this.$set(this.paymentEstimates, id, { failed: true, reason }))
        }
      }
    },
    getDataList () {
      const sequence = ++this.listRequestSequence
      this.paymentEstimateSequence++
      this.dataListLoading = true
      this.$http({
        url: this.$http.adornUrl('/erp/funder-finance/fee-reconciliation/list'),
        method: 'get',
        params: this.$http.adornParams(Object.assign({}, this.buildQueryParams(), {
          bankSerialNo: this.queryForm.bankSerialNo,
          page: this.pageIndex,
          limit: this.pageSize,
          includeSaleAmount: true
        }))
      }).then(({ data }) => {
        if (sequence !== this.listRequestSequence) return
        if (data && data.code === 0) {
          this.dataList = (data.page && data.page.list) || []
          this.totalCount = (data.page && data.page.totalCount) || 0
        } else {
          this.$message.error((data && data.msg) || '获取费用对账列表失败')
        }
      }).catch(() => {
        if (sequence === this.listRequestSequence) this.$message.error('获取费用对账列表失败，请检查后端服务')
      }).finally(() => {
        if (sequence !== this.listRequestSequence) return
        this.dataListLoading = false
        this.loadPaymentEstimates()
      })
    },
    resetQuery () {
      this.queryForm = { keyword: '', bankSerialNo: '', workflowStatus: '', outboundDateRange: [], ownershipName: '' }
      this.pageIndex = 1
      this.getDataList()
    },
    sizeChangeHandle (value) {
      this.pageSize = value
      this.pageIndex = 1
      this.getDataList()
    },
    currentChangeHandle (value) {
      this.pageIndex = value
      this.getDataList()
    },
    openReconciliation (row) {
      const sequence = ++this.calculationSequence
      this.dialogInstanceKey += 1
      this.closeStatementUploads()
      this.statementFileDirty = false
      this.form = emptyForm()
      this.lastSavedSettlementDate = ''
      this.reconciliationDirty = false
      this.calculatedInputSignature = ''
      this.statementAmountAutoSync = true
      this.paymentVoucherDialogVisible = false
      this.formulaDialogVisible = false
      this.paymentVoucherForm = emptyPaymentVoucherForm()
      this.paymentAllocationRows = []
      this.selectedPaymentAllocations = []
      this.dialogVisible = true
      this.dialogLoading = true
      return this.$http({
        url: this.$http.adornUrl('/erp/funder-finance/fee-reconciliation/info'),
        method: 'get',
        params: this.$http.adornParams({ settlementId: row.settlementId || '', outboundBatchId: row.outboundBatchId || '' })
      }).then(({ data }) => {
        if (sequence !== this.calculationSequence) return
        if (data && data.code === 0) {
          this.form = reconciliationForm(data.settlement)
          this.lastSavedSettlementDate = this.form.id ? settlementDay(this.form.settlementDate) : ''
          this.calculatedInputSignature = this.form.settlementDate && this.form.itemList.length ? calculationSignature(this.form) : ''
          if (this.reconciliationEditable) {
            this.form.itemList = (this.form.itemList || []).map(row => prepareShoufaPrice(prepareSettlementBoxes(row, 'shippedBoxes')))
          }
          this.statementAmountAutoSync = Number(this.form.workflowStatus || 0) === 0 && !this.statementFiles.length
          if (!this.form.id && !this.form.statementAmount && Number(this.form.workflowStatus || 0) === 0) {
            this.form.statementAmount = Number(this.form.expectedPaymentAmount || 0)
          }
        } else {
          this.$message.error((data && data.msg) || '加载费用对账失败')
        }
      }).catch(() => {
        if (sequence === this.calculationSequence) this.$message.error('加载费用对账失败，请检查后端服务')
      }).finally(() => {
        if (sequence === this.calculationSequence) this.dialogLoading = false
      })
    },
    contractPrincipalInput (rows) {
      this.form.confirmedPrincipalAmount = contractPrincipalTotal(rows)
      this.reconciliationDirty = true
      this.calculatedInputSignature = ''
    },
    recalculate () {
      if (this.statementUploading) return this.$message.warning('请等待资方计算单上传完成后再重新计算')
      const sequence = ++this.calculationSequence
      if (!this.reconciliationEditable || this.submitLoading) { this.dialogLoading = false; return }
      this.reconciliationDirty = true
      this.calculatedInputSignature = ''
      if (!this.form.outboundBatchId || !this.form.settlementDate) { this.dialogLoading = false; return }
      const boxError = settlementBoxesError(this.form.itemList)
      if (boxError) { this.dialogLoading = false; return this.$message.warning(boxError) }
      const principalError = contractPrincipalError(this.form.contractPrincipalList)
      if (principalError) { this.dialogLoading = false; return this.$message.warning(principalError) }
      const shouldSyncStatementAmount = this.statementAmountAutoSync && !this.statementFiles.length
      const inputSignature = calculationSignature(this.form)
      const preserved = {
        id: this.form.id,
        workflowStatus: this.form.workflowStatus,
        settlementDate: this.form.settlementDate,
        settlementDateLocked: this.form.settlementDateLocked,
        statementFilePath: this.form.statementFilePath,
        statementFileName: this.form.statementFileName,
        statementFileList: readStatementFiles(this.form),
        bankSlipCompleted: this.form.bankSlipCompleted,
        reconciliationActionEnabled: this.form.reconciliationActionEnabled,
        remark: this.form.remark
      }
      if (!shouldSyncStatementAmount) preserved.statementAmount = this.form.statementAmount
      this.dialogLoading = true
      return this.$http({
        url: this.$http.adornUrl('/erp/funder-finance/fee-reconciliation/calculate'),
        method: 'post',
        data: this.$http.adornData(this.form)
      }).then(({ data }) => {
        if (sequence !== this.calculationSequence || inputSignature !== calculationSignature(this.form)) return
        if (data && data.code === 0 && data.settlement) {
          const settlement = data.settlement
          const immutable = Number(settlement.workflowStatus) >= 2 || (settlement.workflowStatus === null && !!settlement.id)
          // A confirmed server snapshot must never inherit captured draft fields.
          if (immutable) {
            this.form = reconciliationForm(settlement)
            this.statementFileDirty = false
            this.lastSavedSettlementDate = settlementDay(this.form.settlementDate)
            this.reconciliationDirty = false
            this.calculatedInputSignature = calculationSignature(this.form)
            this.statementAmountAutoSync = false
            return
          }
          const previousContracts = new Map(this.form.statementContracts.map(row => [contractKey(row), row]))
          this.form = Object.assign(reconciliationForm(settlement), preserved)
          this.form.statementContracts = this.form.statementContracts.map(row => {
            const previous = previousContracts.get(contractKey(row))
            return previous ? Object.assign({}, row, { paymentAmount: previous.paymentAmount, principalAmount: previous.principalAmount }) : row
          })
          this.form.itemList = (this.form.itemList || []).map(prepareShoufaPrice)
          this.calculatedInputSignature = calculationSignature(this.form)
          if (shouldSyncStatementAmount) {
            this.form.statementAmount = Number(this.form.expectedPaymentAmount || 0)
          }
        } else {
          this.$message.error((data && data.msg) || '重新计算费用失败')
        }
      }).catch(() => {
        if (sequence === this.calculationSequence && inputSignature === calculationSignature(this.form)) this.$message.error('重新计算费用失败，请检查后端服务')
      }).finally(() => { if (sequence === this.calculationSequence) this.dialogLoading = false })
    },
    uploadStatement (request) {
      if (!this.reconciliationActionEnabled || this.dialogLoading || this.submitLoading || this.paymentUploading) {
        return this.$message.warning('请先完成出库批次的结算确认')
      }
      const outboundBatchId = Number(this.form.outboundBatchId || 0)
      if (!outboundBatchId) {
        return this.$message.error('当前出库批次信息未加载完成，请关闭窗口后重新打开再上传')
      }
      if (this.statementFiles.length + this.statementUploadCount >= statementFileLimit) return this.$message.warning('资方计算单最多支持100份附件')
      const generation = this.statementUploadGeneration
      const current = () => generation === this.statementUploadGeneration && this.dialogVisible && Number(this.form.outboundBatchId) === outboundBatchId
      this.statementUploadCount += 1
      this.statementUploading = true
      const queued = (this._statementUploadQueue || Promise.resolve()).catch(() => {}).then(() => {
        if (!current() || !this.reconciliationActionEnabled) return
        const formData = new FormData()
        formData.append('outboundBatchId', String(outboundBatchId))
        formData.append('file', request.file)
        return this.$http({
          url: this.$http.adornUrl('/erp/funder-finance/fee-reconciliation/statement/upload'),
          method: 'post',
          params: this.$http.adornParams({ outboundBatchId }),
          data: formData,
          headers: { 'Content-Type': 'multipart/form-data' },
          timeout: 1000 * 60 * 5
        }).then(({ data }) => {
          if (!current()) return
          if (!data || data.code !== 0) throw new Error((data && data.msg) || '上传资方计算单失败')
          const file = Object.assign({ fileName: request.file.name }, data.file || {})
          appendStatementFile(this.form, file)
          this.statementFileDirty = true
          this.statementAmountAutoSync = false
          this.$message.success('资方计算单已上传，请保存对账资料')
        })
      }).catch(error => {
        if (!current()) return
        const response = error && error.response && error.response.data
        this.$message.error((response && response.msg) || error.message || '上传资方计算单失败')
      }).finally(() => {
        if (generation !== this.statementUploadGeneration) return
        this.statementUploadCount = Math.max(0, this.statementUploadCount - 1)
        this.statementUploading = this.statementUploadCount > 0
      })
      this._statementUploadQueue = queued
      return queued
    },
    closeStatementUploads () {
      this.statementUploadGeneration += 1
      this.statementUploadCount = 0
      this.statementUploading = false
      this._statementUploadQueue = Promise.resolve()
    },
    removeStatement (index) {
      if (!this.reconciliationActionEnabled || this.reconciliationBusy) return
      const files = this.statementFiles
      if (!Number.isInteger(index) || index < 0 || index >= files.length) return
      files.splice(index, 1)
      setStatementFiles(this.form, files)
      this.statementFileDirty = true
    },
    markStatementAmountManual () {
      this.statementAmountAutoSync = false
      this.reconciliationDirty = true
    },
    applyStatementTrial () {
      if (!this.canApplyStatementTrial) return
      const totals = statementTrialTotals(this.form.itemList)
      let filled = false
      let unavailable = false
      this.form.statementContracts.forEach(row => {
        const trial = totals.get(contractKey(row))
        for (const field of ['paymentAmount', 'principalAmount']) {
          if (!blankStatementAmount(row[field])) continue
          const cents = trial && trial[field]
          if (!Number.isSafeInteger(cents) || cents < 0) {
            unavailable = true
            continue
          }
          row[field] = cents / 100
          filled = true
        }
      })
      if (filled) this.reconciliationDirty = true
      if (unavailable) this.$message.warning('部分空白项没有可带入的试算值，请按资方原账单填写')
    },
    saveReconciliation () {
      const principalError = contractPrincipalError(this.form.contractPrincipalList)
      if (principalError) return this.$message.error(principalError)
      if (this.statementContractsError) return this.$message.error(this.statementContractsError)
      if (this.form.scanFeeByItem) {
        const scanError = scanFeeRowsError(this.form.itemList)
        if (scanError) return this.$message.error(scanError)
      } else if (this.form.includeCodeScanFee !== 0 && this.form.includeCodeScanFee !== 1) return this.$message.error('请明确选择是否有扫码费；非历史已完成批次请先在出库批次维护')
      const boxError = settlementBoxesError(this.form.itemList)
      if (boxError) return this.$message.error(boxError)
      if (!this.reconciliationActionEnabled) return this.$message.warning('请先完成出库批次的结算确认')
      if (!this.form.settlementDate) return this.$message.error('请先选择结算日期')
      if (!this.canSaveReconciliation) return this.$message.warning('请等待加载完成，并按所选结算日期完成费用计算后再保存')
      if (!this.statementFiles.length) return this.$message.error('请先上传资方计算单据（至少一份）')
      const lineError = billingLineError(this.form.itemList)
      if (lineError) return this.$message.error(lineError)
      if (Number(this.form.statementAmount || 0) < 0 || (Number(this.form.statementAmount || 0) === 0 && !zeroBoxPayment(this.form.itemList, this.form.expectedPaymentAmount, this.form.otherFeeAmount))) return this.$message.error('资方核算金额必须大于0；结算0箱且无费用时可填0')
      const savedDate = settlementDay(this.form.settlementDate)
      const generation = this.statementUploadGeneration
      return this.runWithLoading('正在保存费用对账资料...', '/erp/funder-finance/fee-reconciliation/save', this.form).then(data => {
        if (data && data.code === 0) {
          if (generation !== this.statementUploadGeneration || !this.dialogVisible) { this.getDataList(); return }
          this.form = reconciliationForm(data.settlement)
          this.statementFileDirty = false
          this.lastSavedSettlementDate = settlementDay(this.form.settlementDate) || savedDate
          this.reconciliationDirty = false
          this.calculatedInputSignature = calculationSignature(this.form)
          this.$message.success('费用对账资料已保存')
          this.getDataList()
        }
      }).catch(() => {})
    },
    confirmReconciliation () {
      if (!this.batchSettlementReady) return this.$message.warning('请先完成出库批次，或确认二批来款水单')
      if (this.statementFileDirty) return this.$message.warning('附件有变更，请先保存对账资料')
      if (!this.canConfirmReconciliation) return this.$message.warning('请选择结算日期并完成计算、保存，等待加载完成后再确认')
      const settlementId = this.form.id
      const savedDate = this.lastSavedSettlementDate
      return this.$confirm('确认资方计算单及系统费用核对无误？确认后费用不可修改。', '确认核对', { type: 'warning' }).then(() => {
        if (!this.canConfirmReconciliation || this.form.id !== settlementId || this.lastSavedSettlementDate !== savedDate) return
        return this.runWithLoading('正在确认费用核对...', `/erp/funder-finance/fee-reconciliation/confirm/${settlementId}`, { settlementDate: savedDate })
      }).then(data => {
        if (data && data.code === 0) {
          const noPayment = Number(this.form.statementAmount || 0) === 0 && zeroBoxPayment(this.form.itemList, this.form.expectedPaymentAmount, this.form.otherFeeAmount)
          this.form.workflowStatus = noPayment ? 3 : 2
          this.form.confirmedPaymentAmount = Number(this.form.statementAmount || this.form.expectedPaymentAmount || 0)
          this.$message.success(noPayment ? '已按0箱无费用完成对账，贷款余额不变，无需打款' : '核对已确认，请财务上传打款凭证')
          this.getDataList()
        }
      }).catch(() => {})
    },
    restartReconciliation (row) {
      if (!row || !row.settlementId) return
      const batchNo = row.batchNo || '当前对账记录'
      this.$confirm(
        `确认将${batchNo}重新回到“开始对账”吗？此操作会清除资方计算单、打款凭证、分摊、还款记录及对账资料，并恢复贷款余额；销售单、出库回单和库存不受影响。`,
        '二次确认重新开始对账',
        { type: 'warning', confirmButtonText: '确认重新开始', cancelButtonText: '取消', closeOnClickModal: false }
      ).then(() => {
        return this.runWithLoading('正在回滚费用对账资料...', `/erp/funder-finance/fee-reconciliation/restart/${row.settlementId}`, {})
      }).then(data => {
        if (data && data.code === 0) {
          if (this.form.id === row.settlementId) this.dialogVisible = false
          this.$message.success('已恢复为开始对账状态')
          this.getDataList()
        }
      }).catch(() => {})
    },
    recognizePaymentVoucher (request) {
      const formData = new FormData()
      formData.append('file', request.file)
      this.paymentUploading = true
      const loading = this.$loading({ lock: true, text: '正在识别并归档财务打款凭证...' })
      this.$http({
        url: this.$http.adornUrl('/erp/funder-finance/voucher/recognize'),
        method: 'post',
        data: formData,
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 1000 * 60 * 5
      }).then(({ data }) => {
        if (data && data.code === 0) {
          const voucher = data.voucher || {}
          this.paymentVoucherForm.recognizedAmount = Number(voucher.recognizedAmount || 0)
          this.paymentVoucherForm.confirmedAmount = Number(voucher.recognizedAmount || 0)
          this.paymentVoucherForm.paymentDate = voucher.paymentDate || this.paymentVoucherForm.paymentDate
          this.paymentVoucherForm.payerName = voucher.payerName || ''
          this.paymentVoucherForm.payeeName = voucher.payeeName || ''
          this.paymentVoucherForm.bankSerialNo = voucher.serialNo || voucher.bankSerialNo || voucher.transactionNo || ''
          this.paymentVoucherForm.bankCode = voucher.bankCode || ''
          this.paymentVoucherForm.bankName = voucher.bankName || ''
          this.paymentVoucherForm.filePath = voucher.filePath || ''
          this.paymentVoucherForm.fileName = voucher.fileName || request.file.name
          this.paymentVoucherForm.rawText = voucher.rawText || ''
          this.suggestPaymentAllocations()
          this.$message.success('财务打款凭证识别完成，请确认金额和日期')
        } else {
          this.$message.error((data && data.msg) || '识别财务打款凭证失败')
        }
      }).catch(() => this.$message.error('识别财务打款凭证失败')).finally(() => {
        this.paymentUploading = false
        loading.close()
      })
    },
    openPaymentVoucherDialog () {
      const canCarryLegacyDraft = Number(this.form.workflowStatus) === 2 && this.form.filePath &&
        !(this.form.paymentVoucherList || []).length
      this.paymentVoucherForm = Object.assign(emptyPaymentVoucherForm(), {
        settlementId: this.form.id,
        recognizedAmount: canCarryLegacyDraft ? Number(this.form.recognizedPaymentAmount || 0) : 0,
        confirmedAmount: canCarryLegacyDraft ? Number(this.form.confirmedPaymentAmount || 0) : 0,
        paymentDate: canCarryLegacyDraft ? this.form.paymentDate : '',
        filePath: canCarryLegacyDraft ? this.form.filePath : '',
        fileName: canCarryLegacyDraft ? this.form.fileName : '',
        rawText: canCarryLegacyDraft ? this.form.rawText : ''
      })
      this.paymentAllocationRows = (this.form.paymentAllocationList || []).map(row => Object.assign({}, row, {
        principalAmount: 0,
        feeAmount: 0,
        paymentAmount: 0
      }))
      this.selectedPaymentAllocations = []
      this.paymentVoucherDialogVisible = true
      this.$nextTick(() => {
        if (canCarryLegacyDraft) this.suggestPaymentAllocations()
        else if (this.$refs.paymentAllocationTable) this.$refs.paymentAllocationTable.clearSelection()
      })
    },
    paymentAllocationSelectable (row) {
      return Number(row.remainingPaymentAmount || 0) > 0
    },
    paymentAllocationSelectionChange (rows) {
      this.selectedPaymentAllocations = rows || []
    },
    suggestPaymentAllocations () {
      if (this.paymentAllocationRows.length !== 1) return
      let left = Number(this.paymentVoucherForm.confirmedAmount || 0)
      this.paymentAllocationRows.forEach(row => {
        const amount = Math.min(Math.max(left, 0), Number(row.remainingPaymentAmount || 0))
        row.paymentAmount = Number(amount.toFixed(2))
        row.principalAmount = Number(Math.min(amount, Number(row.remainingSettlementPrincipal || 0), Number(row.remainingPrincipal || 0)).toFixed(2))
        row.feeAmount = Number((row.paymentAmount - row.principalAmount).toFixed(2))
        secondaryAllocation(row)
        left = Number((left - amount).toFixed(2))
      })
      this.$nextTick(() => {
        if (!this.$refs.paymentAllocationTable) return
        this.$refs.paymentAllocationTable.clearSelection()
        this.paymentAllocationRows.filter(row => Number(row.paymentAmount || 0) > 0)
          .forEach(row => this.$refs.paymentAllocationTable.toggleRowSelection(row, true))
      })
    },
    syncAllocationPayment (row) {
      row.paymentAmount = Number((Number(row.principalAmount || 0) + Number(row.feeAmount || 0)).toFixed(2))
    },
    syncAllocationFee (row) {
      if (secondaryAllocation(row)) return
      row.feeAmount = Number((Number(row.paymentAmount || 0) - Number(row.principalAmount || 0)).toFixed(2))
    },
    confirmPaymentVoucher () {
      if (!this.batchSettlementReady) return this.$message.warning('请先完成出库批次，或确认二批来款水单')
      if (!this.paymentVoucherForm.filePath) return this.$message.error('请先上传财务打款凭证')
      if (Number(this.paymentVoucherForm.confirmedAmount || 0) <= 0) return this.$message.error('确认打款金额必须大于0')
      if (!this.paymentVoucherForm.paymentDate) return this.$message.error('请选择实际打款日期')
      const bankSerialNo = String(this.paymentVoucherForm.bankSerialNo || '').trim()
      if (!bankSerialNo) return this.$message.error('请填写银行流水单号')
      if (bankSerialNo.length > 128) return this.$message.error('银行流水单号不能超过128位')
      if (!String(this.paymentVoucherForm.bankCode || '').trim()) return this.$message.error('请选择水单银行')
      if (!this.selectedPaymentAllocations.length) return this.$message.error('请至少勾选一个确认函合同')
      if (this.hasVoucherAllocationDifference) return this.$message.error('确认函分摊合计必须等于本张凭证确认金额')
      const payload = Object.assign({}, this.paymentVoucherForm, {
        bankSerialNo,
        settlementId: this.form.id,
        allocationList: this.selectedPaymentAllocations.map(row => ({
          loanId: row.loanId,
          confirmId: row.confirmId,
          principalAmount: Number(row.principalAmount || 0),
          feeAmount: Number(row.feeAmount || 0),
          depositAmount: row.expectedDepositAmount == null ? undefined : Number(row.depositAmount || 0),
          paymentAmount: Number(row.paymentAmount || 0)
        }))
      })
      this.$confirm('确认本张财务凭证及确认函分摊无误？确认后将立即生成对应还款记录并扣减贷款余额。', '确认财务打款', { type: 'warning' }).then(() => {
        return this.runWithLoading('正在生成本张凭证的还款记录...', '/erp/funder-finance/fee-reconciliation/payment-voucher/confirm', payload)
      }).then(data => {
        if (data && data.code === 0) {
          this.paymentVoucherDialogVisible = false
          this.$message.success('本张财务打款凭证已确认')
          this.reloadCurrentReconciliation()
          this.getDataList()
        }
      }).catch(() => {})
    },
    reloadCurrentReconciliation () {
      if (!this.form.id || this.settlementDateDirty) return
      const sequence = ++this.calculationSequence
      const settlementId = this.form.id
      const selectedDate = this.form.settlementDate
      this.dialogLoading = true
      return this.$http({
        url: this.$http.adornUrl('/erp/funder-finance/fee-reconciliation/info'),
        method: 'get',
        params: this.$http.adornParams({ settlementId: this.form.id })
      }).then(({ data }) => {
        if (sequence !== this.calculationSequence || this.form.id !== settlementId || this.form.settlementDate !== selectedDate || this.settlementDateDirty) return
        if (data && data.code === 0) {
          this.form = Object.assign(reconciliationForm(data.settlement), { settlementDate: selectedDate })
          this.calculatedInputSignature = settlementDay((data.settlement || {}).settlementDate) === settlementDay(selectedDate) ? calculationSignature(this.form) : ''
        }
      }).catch(() => {
        if (sequence === this.calculationSequence) this.$message.error('加载费用对账失败，请检查后端服务')
      }).finally(() => { if (sequence === this.calculationSequence) this.dialogLoading = false })
    },
    runWithLoading (text, url, payload) {
      this.submitLoading = true
      const loading = this.$loading({ lock: true, text })
      return this.$http({
        url: this.$http.adornUrl(url),
        method: 'post',
        data: this.$http.adornData(payload)
      }).then(({ data }) => {
        if (!data || data.code !== 0) {
          this.$message.error((data && data.msg) || '操作失败')
        }
        return data
      }).catch(error => {
        this.$message.error((error.response && error.response.data && error.response.data.msg) || '请求失败，请检查后端服务')
        throw error
      }).finally(() => {
        this.submitLoading = false
        loading.close()
      })
    },
    downloadStatement (file) {
      if (!this.form.id || !file || !file.fileKey) return this.$message.warning('请先保存对账资料后再下载该附件')
      return this.download(`/erp/funder-finance/fee-reconciliation/statement/download/${this.form.id}?fileKey=${encodeURIComponent(file.fileKey)}`, file.fileName)
    },
    downloadPayment () {
      if (this.form.id) this.download(`/erp/funder-finance/fee-reconciliation/payment/download/${this.form.id}`, this.form.fileName)
    },
    downloadPaymentVoucher (voucher) {
      if (voucher && voucher.id) this.download(`/erp/funder-finance/fee-reconciliation/payment-voucher/download/${voucher.id}`, voucher.fileName)
    },
    voucherContracts (voucher) {
      return (voucher.allocationList || []).map(item => item.confirmContractNo).filter(Boolean).join('、') || '-'
    },
    download (url, fileName) {
      const loading = this.$loading({ lock: true, text: '正在获取文件...' })
      this.$http({ url: this.$http.adornUrl(url), method: 'get', responseType: 'blob' }).then(response => {
        const blob = new Blob([response.data], { type: response.headers['content-type'] || 'application/octet-stream' })
        const link = document.createElement('a')
        link.href = URL.createObjectURL(blob)
        link.download = fileName || '附件'
        link.click()
        URL.revokeObjectURL(link.href)
      }).catch(() => this.$message.error('获取文件失败')).finally(() => loading.close())
    },
    statusTag (status) {
      return ['warning', '', 'danger', 'success'][Number(status || 0)] || 'info'
    },
    actionText (row) {
      if (this.dataScopeReadonly) return '查看'
      const status = Number((row && row.workflowStatus) || 0)
      if (status === 0 && row && row.reconciliationActionEnabled !== true) return '查看试算'
      return ['开始对账', '继续核对', '财务打款', '查看'][status] || '查看'
    },
    amount (value) {
      if (value === null || value === undefined || value === '') return '-'
      return Number(value || 0).toFixed(2)
    },
    precise (value) { return Number(value || 0).toFixed(11) },
    weight (value) { return Number(value || 0).toFixed(11) },
    feeWeightText (value) {
      const text = this.weight(value)
      return this.form.ruleType === 'YUEXIU' ? text.replace(/\.?0+$/, '') : text
    },
    unitPrice (value) { return Number(value || 0).toFixed(6) },
    feeAmount (row) {
      if (row && row.unitPrice) return this.unitPrice(row.amount)
      if (row && row.precise) return this.precise(row.amount)
      return this.amount(row && row.amount)
    },
    ruleName (value) {
      return ({ RUIHEXIANG: '瑞和祥', CHAOYUE: '超跃', WANXIANG: '万翔', YUEXIU: '越秀', SHOUFA: '北京首发二融', HENGMAO: '湖北恒茂二融', DEFAULT: '默认资方' })[value] || value || '-'
    },
    secondaryFormula (item, name) {
      const snapshot = secondarySnapshot(item)
      const row = snapshot && (snapshot.formulas || []).find(row => row.name === name)
      return row ? row.formula : ''
    },
    settlementBoxesChanged (item) {
      if (String(item.settlementBoxes).trim() !== '' && Number(item.settlementBoxes) === 0) {
        this.$set(item, 'actualShoufaPrice', undefined)
        this.$set(item, 'actualShoufaPriceEdited', false)
      }
      return this.recalculate()
    },
    shoufaPriceChanged (item) {
      this.$set(item, 'actualShoufaPriceEdited', shoufaPriceHasValue(item.actualShoufaPrice))
      return this.recalculate()
    },
    settlementPriceFormula (item) {
      if (chaoyueBasis(item)) return `取本笔融资产品二融单价${chaoyueBasis(item).refinancingUnitPrice}元/KG，不取原确认函采购价`
      if (secondarySnapshot(item)) return `按本笔融资二融价${secondarySnapshot(item).refinancingPrice}结算，不改原确认函采购价`
      const purchase = this.unitPrice(item.unitPriceInclTax)
      if (this.form.ruleType !== 'WANXIANG') return `非万翔规则：直接取确认函含税单价 ${purchase}`
      const base = this.unitPrice(item.baseSettlementUnitPrice || item.unitPriceInclTax)
      const extensionRate = this.unitPrice(item.extensionPickupFeeRate)
      const overdueRate = this.unitPrice(item.overduePickupFeeRate)
      const extensionDays = Number(item.extensionPickupDays || 0)
      const overdueDays = Number(item.overduePickupDays || 0)
      const latest = item.latestPickupDate ? `；最迟提货日${item.latestPickupDate}` : ''
      return `基础销售单价${base} + 延期费率${extensionRate}×${extensionDays}天 + 超期费率${overdueRate}×${overdueDays}天 = ${this.unitPrice(item.settlementUnitPrice)}${latest}`
    },
    principalFormula (item) {
      if (chaoyueBasis(item)) return chaoyueRows(item, this.amount).find(row => row.key === 'systemPrincipalAmount').formula
      if (secondarySnapshot(item)) return this.secondaryFormula(item, '本次冲本金')
      if (ruihexiangBasis(item)) return ruihexiangPrincipalFormula(item, this.amount)
      const basis = Number(item.principalBasisAmount || 0)
      const ratio = Number(item.loanAllocationRatio || 0)
      if (this.form.ruleType === 'YUEXIU') return `采购金额${this.precise(basis)} - ${primaryDepositPercent(item)}预付款抵扣${this.precise(item.depositAmount)} = ${this.amount(item.systemPrincipalAmount)}`
      if (!basis || !ratio) return `按确认函采购货值和贷款占比计算，结果为 ${this.amount(item.systemPrincipalAmount)}`
      return `采购货值基数${this.precise(basis)} × 贷款分摊比例${(ratio * 100).toFixed(8)}% = ${this.amount(item.systemPrincipalAmount)}`
    },
    interestFormula (item) {
      if (chaoyueBasis(item)) return chaoyueRows(item, this.amount).find(row => row.key === 'interestAmount').formula
      if (secondarySnapshot(item)) return this.secondaryFormula(item, '利息')
      const rate = Number(item.annualInterestRate || 0)
      const daysBase = Number(item.interestDaysBase || (this.form.ruleType === 'WANXIANG' || this.form.ruleType === 'CHAOYUE' ? 360 : 365))
      const suffix = this.form.ruleType === 'YUEXIU' || ruihexiangBasis(item) ? '（计入预计应付）' : '（说明项，不重复计入应付）'
      return `确认还本${this.amount(item.confirmedPrincipalAmount)} × 年利率${(rate * 100).toFixed(6)}% ÷ ${daysBase} × ${Number(item.loanDays || 0)}天 = ${this.amount(item.interestAmount)}${suffix}`
    },
    tonRate (amount, weight, days) {
      const ton = Number(weight || 0) / 1000
      const divisor = ton * Math.max(Number(days || 1), 1)
      return divisor > 0 ? Number(amount || 0) / divisor : 0
    },
    storageFormula (item) {
      if (secondarySnapshot(item)) return this.secondaryFormula(item, '仓储费') || '本规则不单独收取仓储费'
      const days = Number(item.extraStorageDays || this.form.extraStorageDays || 0)
      const rate = Number(item.storageFeeRate || 0) || this.tonRate(item.storageFeeAmount, item.feeWeight, this.form.ruleType === 'WANXIANG' ? days : 1)
      const rateSource = `${item.warehouseName || '未维护仓库'}${item.warehouseRateEffectiveDate ? `（费率生效日${item.warehouseRateEffectiveDate}）` : ''}`
      if (this.form.ruleType === 'WANXIANG') return `${rateSource}：${this.weight(item.feeWeight)}KG ÷ 1000 × ${this.amount(rate)}元/吨/天 × ${days}天 = ${this.amount(item.storageFeeAmount)}`
      return `${rateSource}：${this.weight(item.feeWeight)}KG ÷ 1000 × ${this.amount(rate)}元/吨 = ${this.amount(item.storageFeeAmount)}`
    },
    handlingFormula (item) {
      if (secondarySnapshot(item)) return this.secondaryFormula(item, '装卸费') || '本规则不单独收取装卸费'
      const rate = Number(item.handlingFeeRate || 0) || this.tonRate(item.handlingFeeAmount, item.feeWeight, 1)
      const rateSource = `${item.warehouseName || '未维护仓库'}${item.warehouseRateEffectiveDate ? `（费率生效日${item.warehouseRateEffectiveDate}）` : ''}`
      return `${rateSource}：${this.weight(item.feeWeight)}KG ÷ 1000 × ${this.amount(rate)}元/吨 = ${this.amount(item.handlingFeeAmount)}（说明项，不重复计入应付）`
    },
    codeScanFormula (item) {
      if (secondarySnapshot(item)) return this.secondaryFormula(item, '扫码费') || '本规则不单独收取扫码费'
      if (!itemHasScanFee(this.form, item)) return '本行不计算扫码费，金额为0。'
      const boxes = Number(item.shippedBoxes || 0)
      const amount = Number(item.codeScanFeeAmount || 0)
      if (boxes > 0) return `${boxes}箱，按仓库扫码规则计算 = ${this.amount(amount)}`
      return `按仓库扫码规则计算 = ${this.amount(amount)}`
    },
    grossWeightFormula (item) {
      if (!Number(item.grossWeightFeeAmount || 0)) return '本行未产生毛重费用。'
      return `计费毛重${this.weight(item.grossDiffWeight)}KG ÷ 1000 × 费率${this.precise(item.grossFeeRate)} × ${Number(item.grossFeeDays || 0)}天 = ${this.amount(item.grossWeightFeeAmount)}`
    },
    expectedFormula (item) {
      if (chaoyueBasis(item)) return chaoyueExpectedFormula(item, this.amount)
      if (secondarySnapshot(item)) return this.secondaryFormula(item, '系统预计应付')
      if (ruihexiangBasis(item)) return ruihexiangExpectedFormula(item, this.amount)
      if (this.form.ruleType === 'YUEXIU') return `应付货物成本${this.amount(item.confirmedPrincipalAmount)} + 利息${this.amount(item.interestAmount)} + 其他费用${this.amount(item.otherFeeAmount)} = ${this.amount(item.expectedPaymentAmount)}`
      return `货值${this.amount(item.costAmount)} + ${this.storageFeeName}${this.amount(item.storageFeeAmount)} + 扫码费${this.amount(itemHasScanFee(this.form, item) ? item.codeScanFeeAmount : 0)} + 印花税${this.amount(item.stampTaxAmount)} - 保证金${this.precise(item.depositAmount)} + 补税点${this.amount(item.taxAdjustAmount)} + 毛重费${this.amount(item.grossWeightFeeAmount)} + 其他费用${this.amount(item.otherFeeAmount)} = ${this.amount(item.expectedPaymentAmount)}`
    }
  }
}
</script>

<style scoped>
.payment-estimate-label { color: #606266; font-size: 12px; }
.expected-payment-button { margin-left: 3px; padding: 0; font-size: 15px; vertical-align: middle; }
.query-form { margin-bottom: 4px; }
.section-title { margin: 16px 0 10px; padding-left: 9px; border-left: 3px solid #168b80; font-weight: 700; }
.formula-alert { margin-bottom: 10px; }
.formula-collapse { margin-bottom: 14px; }
.fee-summary-card { margin: 0 0 18px 150px; border: 1px solid #e4e7ed; border-radius: 4px; background: #fafafa; }
.fee-summary-head { display: flex; align-items: center; justify-content: space-between; padding: 7px 14px; border-bottom: 1px solid #e4e7ed; font-weight: 700; }
.fee-summary-grid { display: grid; grid-template-columns: repeat(3, 1fr); }
.fee-summary-item { padding: 12px 16px; border-right: 1px solid #e4e7ed; }
.fee-summary-item:last-child { border-right: 0; }
.fee-summary-item span { display: block; margin-bottom: 6px; color: #606266; font-size: 13px; }
.fee-summary-item strong { color: #168b80; font-size: 17px; }
.settlement-price-icon { margin-left: 5px; color: #168b80; cursor: pointer; }
.amount-difference, .difference-tip { color: #f04444; font-weight: 600; }
.difference-tip { margin: -5px 0 8px 120px; font-size: 12px; }
.statement-contracts-header, .statement-contracts-totals { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; }
.statement-contracts-header { justify-content: space-between; }
.statement-contracts-totals { justify-content: flex-end; margin-top: 8px; font-size: 13px; }
.settlement-date-tip { margin-top: 3px; color: #909399; font-size: 12px; line-height: 16px; }
.statement-files-scroll-section { padding: 0 12px 12px; }
.statement-files-tip { margin: 5px 0; color: #909399; font-size: 12px; line-height: 18px; }
.mod-fee-reconciliation /deep/ .batch-settlement-dialog {
  display: flex;
  flex-direction: column;
  height: 96vh;
  max-width: calc(100vw - 24px);
  margin-bottom: 0;
}
.mod-fee-reconciliation /deep/ .batch-settlement-dialog > .el-dialog__header,
.mod-fee-reconciliation /deep/ .batch-settlement-dialog > .el-dialog__footer {
  flex: 0 0 auto;
}
.mod-fee-reconciliation /deep/ .batch-settlement-dialog > .el-dialog__body {
  display: flex;
  flex: 1;
  min-height: 0;
  padding: 12px 20px;
}
.reconciliation-form-grid { display: flex; flex-wrap: wrap; }
.reconciliation-form-grid > .el-col { min-width: 0; }
.scan-fee-tip { margin-top: 3px; color: #909399; font-size: 12px; line-height: 18px; }
.action-locked-tip { color: #e6a23c; font-size: 12px; }
.reconciliation-dialog-body { display: flex; flex-direction: column; flex: 1; min-width: 0; min-height: 0; }
.reconciliation-scroll-area { flex: 1; min-height: 0; overflow-x: hidden; overflow-y: auto; padding-right: 4px; }
.reconciliation-followup { padding: 0 12px 8px; border-top: 1px solid #dfe6e4; }
.reconciliation-followup .section-title { margin-top: 10px; }
.reconciliation-followup .el-form-item { margin-bottom: 8px; }
.confirmed-statement-bar { display: flex; align-items: center; gap: 18px; min-height: 38px; padding-top: 5px; color: #606266; }
.confirmed-statement-bar strong { color: #303133; }
.payment-progress { display: flex; align-items: center; gap: 24px; margin-bottom: 9px; color: #606266; }
.payment-progress strong { color: #168b80; }
.payment-progress .el-button { margin-left: auto; }
.voucher-file-name { margin-top: 4px; color: #909399; font-size: 12px; line-height: 18px; }
.allocation-total { margin-top: 10px; text-align: right; font-weight: 700; }
@media (max-width: 900px) {
  .fee-summary-grid { grid-template-columns: 1fr; }
  .fee-summary-card { margin-left: 0; }
  .confirmed-statement-bar { align-items: flex-start; flex-direction: column; gap: 2px; }
  .batch-settlement-item-table /deep/ .el-table__fixed { display: none; }
  .batch-settlement-item-table /deep/ .is-hidden > * { visibility: visible; }
}
</style>
