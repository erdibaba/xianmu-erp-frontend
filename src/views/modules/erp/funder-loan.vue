<template>
  <div class="mod-funder-loan">
    <el-form :inline="true" :model="queryForm">
      <el-form-item>
        <el-input v-model="queryForm.keyword" clearable placeholder="贷款编号/合同号/资方" @keyup.enter.native="searchHandle()"></el-input>
      </el-form-item>
      <el-form-item>
        <el-select v-model="queryForm.status" clearable placeholder="还款状态">
          <el-option label="待还款" :value="0"></el-option>
          <el-option label="还款完成" :value="1"></el-option>
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-select v-model="queryForm.dueStatus" clearable placeholder="到期状态">
          <el-option label="未到预警期" value="normal"></el-option>
          <el-option label="即将到期" value="warning"></el-option>
          <el-option label="已逾期" value="overdue"></el-option>
          <el-option label="已结清" value="settled"></el-option>
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" @click="searchHandle()">查询</el-button>
        <el-button type="success" @click="exportLoans()">导出Excel</el-button>
      </el-form-item>
      <el-form-item>
      </el-form-item>
      <el-form-item>
        <el-button v-if="isAuth('erp:funderloan:update')" type="warning" @click="openSaleOrderSettlement">客户一次性付款还款</el-button>
      </el-form-item>
    </el-form>

    <el-table :data="dataList" border stripe v-loading="dataListLoading">
      <el-table-column prop="loanNo" label="贷款编号" min-width="190"></el-table-column>
      <el-table-column label="还款状态" width="100" align="center">
        <template slot-scope="scope"><el-tag :type="scope.row.status === 1 ? 'success' : 'warning'" size="small">{{ scope.row.status === 1 ? '还款完成' : '待还款' }}</el-tag></template>
      </el-table-column>
      <el-table-column prop="funderName" label="资方" min-width="190" show-overflow-tooltip></el-table-column>
      <el-table-column prop="sellerContractNo" label="预售合同号" width="155" show-overflow-tooltip></el-table-column>
      <el-table-column prop="confirmContractNo" label="确认函合同号" width="155" show-overflow-tooltip></el-table-column>
      <el-table-column prop="currentOwnershipName" label="当前货权" min-width="160" show-overflow-tooltip></el-table-column>
      <el-table-column prop="loanDate" label="首次打款日期" width="120" align="center"></el-table-column>
      <el-table-column prop="currentDueDate" label="当前到期日" width="120" align="center"></el-table-column>
      <el-table-column label="剩余天数" width="100" align="right">
        <template slot-scope="scope">{{ scope.row.remainingDays === null || scope.row.remainingDays === undefined ? '-' : scope.row.remainingDays }}</template>
      </el-table-column>
      <el-table-column label="到期状态" width="110" align="center">
        <template slot-scope="scope">
          <el-tag :type="dueTagType(scope.row.dueAlertStatus)" size="small">{{ scope.row.dueAlertStatusName || '-' }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="贷款本金" width="140" align="right"><template slot-scope="scope">{{ money(scope.row.loanAmount) }}</template></el-table-column>
      <el-table-column label="年利率（%）" width="110" align="right"><template slot-scope="scope">{{ rate(scope.row.annualInterestRate) }}</template></el-table-column>
      <el-table-column label="已还本金" width="140" align="right"><template slot-scope="scope">{{ money(scope.row.repaidPrincipal) }}</template></el-table-column>
      <el-table-column label="剩余本金" width="140" align="right"><template slot-scope="scope"><strong>{{ money(scope.row.remainingPrincipal) }}</strong></template></el-table-column>
      <el-table-column label="已结清利息" width="140" align="right"><template slot-scope="scope">{{ money(scope.row.settledInterestAmount) }}</template></el-table-column>
      <el-table-column label="截至今日应计利息" width="145" align="right" show-overflow-tooltip>
        <template slot-scope="scope">
          <el-tooltip placement="top" effect="light">
            <div slot="content">测算截止：{{ scope.row.currentAccruedInterestAsOfDate || '-' }}；计息天数：{{ scope.row.currentAccruedInterestDays || 0 }}天</div>
            <strong>{{ money(scope.row.currentAccruedInterestAmount) }}</strong>
          </el-tooltip>
        </template>
      </el-table-column>
      <el-table-column label="累计利息" width="140" align="right"><template slot-scope="scope">{{ money(scope.row.totalInterestAmount) }}</template></el-table-column>
      <el-table-column fixed="right" label="操作" width="420" align="center">
        <template slot-scope="scope">
          <el-button type="text" size="small" @click="openDetail(scope.row.id)">还款明细</el-button>
          <el-button v-if="isAuth('erp:funderloan:list')" type="text" size="small" @click="openPartialRedemption(scope.row, true)">历史部分赎回</el-button>
          <el-button v-if="scope.row.status !== 1 && isAuth('erp:funderloan:update')" type="text" size="small" @click="openExtendDueDate(scope.row)">延期</el-button>
          <el-button v-if="scope.row.status !== 1 && isAuth('erp:funderloan:update')" type="text" size="small" @click="openRepayment(scope.row)">新增还款</el-button>
          <el-button v-if="scope.row.status !== 1 && isAuth('erp:funderloan:update')" type="text" size="small" @click="openPartialRedemption(scope.row)">部分赎回</el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-pagination
      :current-page="pageIndex" :page-size="pageSize" :page-sizes="[10, 20, 50, 100]" :total="totalPage"
      layout="total, sizes, prev, pager, next, jumper"
      @size-change="sizeChangeHandle" @current-change="currentChangeHandle">
    </el-pagination>

    <el-dialog title="贷款及还款明细" :visible.sync="detailVisible" width="1200px">
      <el-descriptions v-if="detailData.id" :column="4" border>
        <el-descriptions-item label="贷款编号">{{ detailData.loanNo }}</el-descriptions-item>
        <el-descriptions-item label="资方">{{ detailData.funderName }}</el-descriptions-item>
        <el-descriptions-item label="预售合同号">{{ detailData.sellerContractNo }}</el-descriptions-item>
        <el-descriptions-item label="确认函合同号">{{ detailData.confirmContractNo }}</el-descriptions-item>
        <el-descriptions-item label="贷款本金">{{ money(detailData.loanAmount) }}</el-descriptions-item>
        <el-descriptions-item v-if="detailData.internalContributionFlag === 1" label="内部出资主体">{{ detailData.contributionEntityName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="年利率">{{ rate(detailData.annualInterestRate) }}%</el-descriptions-item>
        <el-descriptions-item label="账期天数">{{ detailData.loanCreditDays || '-' }}</el-descriptions-item>
        <el-descriptions-item label="预警天数">{{ detailData.warningDays === null || detailData.warningDays === undefined ? '-' : detailData.warningDays }}</el-descriptions-item>
        <el-descriptions-item label="原始到期日">{{ detailData.originalDueDate || '-' }}</el-descriptions-item>
        <el-descriptions-item label="当前到期日">{{ detailData.currentDueDate || '-' }}</el-descriptions-item>
        <el-descriptions-item label="到期状态">{{ detailData.dueAlertStatusName || '-' }}</el-descriptions-item>
        <el-descriptions-item label="延期原因">{{ detailData.dueExtendReason || '-' }}</el-descriptions-item>
        <el-descriptions-item label="已还本金">{{ money(detailData.repaidPrincipal) }}</el-descriptions-item>
        <el-descriptions-item label="剩余本金">{{ money(detailData.remainingPrincipal) }}</el-descriptions-item>
        <el-descriptions-item label="已结清利息">{{ money(detailData.settledInterestAmount) }}</el-descriptions-item>
        <el-descriptions-item label="截至今日应计利息">{{ money(detailData.currentAccruedInterestAmount) }}</el-descriptions-item>
        <el-descriptions-item label="应计利息天数">{{ detailData.currentAccruedInterestDays || 0 }}天</el-descriptions-item>
        <el-descriptions-item label="累计利息">{{ money(detailData.totalInterestAmount) }}</el-descriptions-item>
      </el-descriptions>
      <el-button v-if="detailData.id && isAuth('erp:funderloan:update')" type="warning" plain size="small" style="margin-top:16px" @click="$refs.principalTail.open(detailData.id)">核验／处理本金尾差</el-button>
      <el-table :data="detailData.repaymentList || []" border style="margin-top:16px" max-height="420">
        <el-table-column prop="lineNo" label="序号" width="60" align="center"></el-table-column>
        <el-table-column prop="repaymentNo" label="还款编号" min-width="190"></el-table-column>
        <el-table-column prop="repaymentSource" label="来源" width="100">
          <template slot-scope="scope">{{ repaymentSourceLabel(scope.row) }}</template>
        </el-table-column>
        <el-table-column prop="outboundBatchNo" label="出库批次" min-width="140"></el-table-column>
        <el-table-column prop="repaymentDate" label="还款日期" width="120"></el-table-column>
        <el-table-column prop="loanDays" label="贷款天数" width="100" align="right"></el-table-column>
        <el-table-column label="归还本金" width="140" align="right"><template slot-scope="scope">{{ money(scope.row.repaymentPrincipal) }}</template></el-table-column>
        <el-table-column label="利息金额" width="180" align="right"><template slot-scope="scope">{{ decimal10(scope.row.interestAmount) }}</template></el-table-column>
        <el-table-column label="手续费" width="130" align="right"><template slot-scope="scope">{{ money(scope.row.handlingFeeAmount) }}</template></el-table-column>
        <el-table-column prop="handlingFeeReason" label="手续费原因" min-width="180" show-overflow-tooltip></el-table-column>
        <el-table-column label="预计打款金额" width="180" align="right"><template slot-scope="scope">{{ decimal10(scope.row.expectedPaymentAmount) }}</template></el-table-column>
        <el-table-column label="实际打款金额" width="150" align="right"><template slot-scope="scope">{{ money(scope.row.modifiedAmount) }}</template></el-table-column>
        <el-table-column prop="remark" label="备注／调整原因" min-width="200" show-overflow-tooltip></el-table-column>
        <el-table-column label="金额核对" width="100" align="center">
          <template slot-scope="scope"><el-tag :type="scope.row.amountMatched === 1 ? 'success' : 'danger'" size="small">{{ scope.row.amountMatched === 1 ? '一致' : '有差异' }}</el-tag></template>
        </el-table-column>
        <el-table-column fixed="right" label="凭证" width="120" align="center">
          <template slot-scope="scope">
            <template v-if="scope.row.filePath"><el-button type="text" size="small" @click="previewRepayment(scope.row.id)">预览</el-button>
            <el-button type="text" size="small" @click="downloadRepayment(scope.row.id, scope.row.fileName)">下载</el-button></template>
            <span v-else>{{ scope.row.repaymentSource === 'PRINCIPAL_ADJUSTMENT' ? '非现金调整' : '-' }}</span>
          </template>
        </el-table-column>
      </el-table>
    </el-dialog>

    <principal-tail-dialog ref="principalTail" @changed="principalTailChanged"></principal-tail-dialog>

    <el-dialog title="修改账期到期日" :visible.sync="dueExtendVisible" width="520px" :close-on-click-modal="false">
      <el-form ref="dueExtendForm" :model="dueExtendForm" :rules="dueExtendRules" label-width="120px">
        <el-form-item label="贷款编号">
          <el-input :value="dueExtendForm.loanNo" disabled></el-input>
        </el-form-item>
        <el-form-item label="原当前到期日">
          <el-input :value="dueExtendForm.oldCurrentDueDate || '-'" disabled></el-input>
        </el-form-item>
        <el-form-item label="新到期日" prop="currentDueDate">
          <el-date-picker v-model="dueExtendForm.currentDueDate" type="date" value-format="yyyy-MM-dd" style="width:100%"></el-date-picker>
        </el-form-item>
        <el-form-item label="延期原因" prop="dueExtendReason">
          <el-input v-model="dueExtendForm.dueExtendReason" type="textarea" maxlength="500" :rows="3" show-word-limit></el-input>
        </el-form-item>
      </el-form>
      <span slot="footer">
        <el-button @click="dueExtendVisible = false">取消</el-button>
        <el-button type="primary" :loading="dueExtendLoading" @click="submitExtendDueDate">保存</el-button>
      </span>
    </el-dialog>

    <el-dialog title="新增还款" :visible.sync="repaymentVisible" width="820px" :close-on-click-modal="false">
      <el-alert title="本次输入的是归还本金，系统按首次资方打款日至本次还款日的自然日差计算利息。" type="info" :closable="false" style="margin-bottom:16px"></el-alert>
      <el-form ref="repaymentForm" :model="repaymentForm" :rules="repaymentRules" label-width="150px">
        <el-row :gutter="18">
          <el-col :span="12"><el-form-item label="贷款编号"><el-input :value="activeLoan.loanNo" disabled></el-input></el-form-item></el-col>
          <el-col :span="12"><el-form-item label="贷款日期"><el-input :value="activeLoan.loanDate" disabled></el-input></el-form-item></el-col>
          <el-col v-if="activeLoan.internalContributionFlag === 1" :span="12"><el-form-item label="内部出资主体"><el-input :value="activeLoan.contributionEntityName || '-'" disabled></el-input></el-form-item></el-col>
          <el-col :span="12"><el-form-item label="剩余待还本金"><el-input :value="money(activeLoan.remainingPrincipal)" disabled></el-input></el-form-item></el-col>
          <el-col :span="12">
            <el-form-item label="本次归还本金" prop="repaymentPrincipal">
              <el-input-number v-model="repaymentForm.repaymentPrincipal" :min="0" :max="Number(activeLoan.remainingPrincipal || 0)" :precision="2" :controls="false" style="width:100%" @change="calculateRepayment"></el-input-number>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="还款日期" prop="repaymentDate">
              <el-date-picker v-model="repaymentForm.repaymentDate" type="date" value-format="yyyy-MM-dd" style="width:100%" @change="calculateRepayment"></el-date-picker>
            </el-form-item>
          </el-col>
          <el-col :span="12"><el-form-item label="贷款天数"><el-input :value="repaymentForm.loanDays" disabled></el-input></el-form-item></el-col>
          <el-col :span="12"><el-form-item label="年利率（%）"><el-input :value="rate(activeLoan.annualInterestRate)" disabled></el-input></el-form-item></el-col>
          <el-col :span="12"><el-form-item label="利息金额"><el-input :value="decimal10(repaymentForm.interestAmount)" disabled></el-input></el-form-item></el-col>
          <el-col :span="12">
            <el-form-item label="手续费金额">
              <el-input-number v-model="repaymentForm.handlingFeeAmount" :min="0" :precision="2" :controls="false" style="width:100%" @change="calculateRepayment"></el-input-number>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="手续费原因" prop="handlingFeeReason">
              <el-input v-model="repaymentForm.handlingFeeReason" maxlength="200" placeholder="填写手续费时必填" @blur="calculateRepayment"></el-input>
            </el-form-item>
          </el-col>
          <el-col :span="12"><el-form-item label="预计打款金额"><el-input :value="decimal10(repaymentForm.expectedPaymentAmount)" disabled></el-input></el-form-item></el-col>
          <el-col :span="24">
            <el-form-item label="还款凭证" prop="filePath">
              <el-upload action="#" :show-file-list="false" :http-request="recognizeRepaymentVoucher" accept=".jpg,.jpeg,.png,.jfif,.bmp,.pdf">
                <el-button type="primary" plain :loading="recognizeLoading">上传并识别还款凭证</el-button>
              </el-upload>
              <span class="file-name">{{ repaymentForm.fileName || '尚未上传' }}</span>
              <div class="bank-voucher-tip">{{ bankVoucherSupportTip }}</div>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="修改金额" prop="modifiedAmount">
              <el-input-number v-model="repaymentForm.modifiedAmount" :min="0" :precision="2" :controls="false" style="width:100%"></el-input-number>
            </el-form-item>
          </el-col>
          <el-col :span="24" v-if="amountMismatch">
            <div class="amount-warning">实际打款金额与预计打款金额有差异，请核对。允许确认，但系统会保留差异标记。</div>
          </el-col>
        </el-row>
      </el-form>
      <span slot="footer">
        <el-button @click="repaymentVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitLoading" @click="confirmRepayment()">确认还款</el-button>
      </span>
    </el-dialog>

    <el-dialog :title="partialHistoryOnly ? '历史部分赎回' : '部分赎回'" :visible.sync="partialRedemptionVisible" width="94%" top="4vh" custom-class="partial-redemption-dialog" :close-on-click-modal="false">
      <div v-loading="partialRedemptionLoading" element-loading-text="正在加载部分赎回数据...">
        <el-alert v-if="partialHistoryOnly" :title="`确认函合同号：${partialLoan.confirmContractNo || '-'}；贷款编号：${partialLoan.loanNo || '-'}。贷款结清后仍可查看历史赎回明细及凭证。`" type="info" :closable="false"></el-alert>
        <template v-if="!partialHistoryOnly">
        <el-alert title="先选择要赎回的可售库存或已占用未出库库存，再选择赎回后仓库和货权主体。确认后将同步库存货权、销售占用货源和贷款剩余本金。" type="info" :closable="false"></el-alert>
        <el-form label-width="120px" class="partial-redemption-form">
          <el-row :gutter="16">
            <el-col :span="6"><el-form-item label="贷款编号"><el-input :value="partialLoan.loanNo" disabled></el-input></el-form-item></el-col>
            <el-col :span="6"><el-form-item label="确认函合同号"><el-input :value="partialLoan.confirmContractNo" disabled></el-input></el-form-item></el-col>
            <el-col :span="6"><el-form-item label="资方"><el-input :value="partialLoan.funderName" disabled></el-input></el-form-item></el-col>
            <el-col :span="6"><el-form-item label="剩余本金"><el-input :value="money(partialLoan.remainingPrincipal)" disabled></el-input></el-form-item></el-col>
            <el-col :span="6"><el-form-item label="结算日期" required><el-date-picker v-model="partialRedemptionForm.settlementDate" type="date" value-format="yyyy-MM-dd" style="width:100%"></el-date-picker></el-form-item></el-col>
            <el-col :span="6"><el-form-item label="赎回后仓库" required><el-select v-model="partialRedemptionForm.targetWarehouseId" filterable style="width:100%" @change="partialWarehouseChange"><el-option v-for="item in partialWarehouseOptions" :key="item.id" :label="item.warehouseName" :value="item.id"></el-option></el-select></el-form-item></el-col>
            <el-col :span="6"><el-form-item label="赎回后货权" required><el-select v-model="partialRedemptionForm.targetOwnershipEntityId" filterable style="width:100%" @change="partialOwnershipChange"><el-option v-for="item in partialOwnershipOptions" :key="item.id" :label="item.entityName" :value="item.id"></el-option></el-select></el-form-item></el-col>
            <el-col :span="8"><el-form-item label="收取存货人变更费" label-width="150px"><el-select v-model="partialRedemptionForm.warehouseOwnerChangeFee" :disabled="partialSubmitLoading" placeholder="未登记" style="width:100%"><el-option label="否" :value="0"></el-option><el-option label="是" :value="1"></el-option></el-select></el-form-item></el-col>
            <el-col :span="6" v-if="partialRedemptionForm.ruleType === 'WANXIANG'"><el-form-item label="是否计算扫码费" class="partial-scan-fee-item"><el-switch v-model="partialIncludeCodeScanFee" active-text="计算" inactive-text="不计算"></el-switch></el-form-item></el-col>
            <el-col :span="6" v-if="partialRedemptionForm.ruleType === 'WANXIANG'"><el-form-item label="额外仓储天数"><el-input-number v-model="partialRedemptionForm.extraStorageDays" :min="0" :precision="0" :controls="false" style="width:100%"></el-input-number></el-form-item></el-col>
          </el-row>
        </el-form>

        <div class="partial-section-title">选择赎回库存</div>
        <el-alert v-if="partialChaoyue" title="超跃二融：按本笔融资合同、产品的融资均重和二融单价测算；还本按资方账单确认，允许上下调整但不超过贷款余额。应付仅为本金＋利息，截止日取本次结算日期，不另计其他费用或保证金抵扣。" type="info" :closable="false" style="margin-bottom:12px"></el-alert>
        <el-alert v-if="partialAverageBoxBilling" :title="partialChaoyue ? '结算箱数仅用于资方计费：按本笔二融合同该产品融资总重量÷融资总箱数计算均重。0箱或小数箱须人工确认0或正整数，整数箱也可改为0，不补尾；实物赎回箱重仍按原库存流程处理。' : partialSecondaryRule ? '结算箱数仅用于资方计费：按本笔融资、确认函、产品的融资均重计算；0箱或小数箱须人工确认整数结算箱数，不补尾。保证金与货款尾款冲本金，费用不冲本金。' : '结算箱数仅用于资方计费：0箱或小数箱必须人工填写0或正整数；整数箱也可改为0。按装箱均重计费，不补尾；修改后请重新计算费用。'" type="warning" :closable="false" style="margin-bottom:12px"></el-alert>
        <el-form inline @submit.native.prevent="partialProductCodeFilter = partialProductCodeQuery.trim()">
          <el-form-item label="产品编码"><el-input v-model="partialProductCodeQuery" placeholder="手动输入产品编码" clearable @clear="partialProductCodeFilter = ''"></el-input></el-form-item>
          <el-form-item><el-button type="primary" @click="partialProductCodeFilter = partialProductCodeQuery.trim()">查询</el-button><el-button @click="partialProductCodeQuery = ''; partialProductCodeFilter = ''">重置</el-button></el-form-item>
        </el-form>
        <el-table ref="partialCandidateTable" v-loading="partialCandidateLoading" :data="filteredPartialCandidates" :row-key="partialCandidateKey" border stripe height="300" @selection-change="partialSelectionChange">
          <el-table-column type="selection" :reserve-selection="true" width="48" fixed="left"></el-table-column>
          <el-table-column label="库存状态" width="115"><template slot-scope="scope"><el-tag :type="scope.row.stockSourceType === 'OCCUPIED' ? 'warning' : 'success'" size="small">{{ scope.row.stockSourceType === 'OCCUPIED' ? '已占用未出库' : '可售库存' }}</el-tag></template></el-table-column>
          <el-table-column prop="saleOrderNo" label="占用销售单" min-width="150" show-overflow-tooltip></el-table-column>
          <el-table-column prop="productCode" label="产品编码" width="110"></el-table-column>
          <el-table-column prop="marketCirculationName" label="市场流通名称" min-width="170" show-overflow-tooltip></el-table-column>
          <el-table-column prop="sourceWarehouseName" label="来源仓库" min-width="160" show-overflow-tooltip></el-table-column>
          <el-table-column prop="containerNo" label="柜号" width="130" show-overflow-tooltip></el-table-column>
          <el-table-column prop="factoryNo" label="厂号" width="90"></el-table-column>
          <el-table-column prop="productionDate" label="生产日期" width="115"></el-table-column>
          <el-table-column prop="expiryDate" label="过期日期" width="115"></el-table-column>
          <el-table-column label="可赎回箱数" width="115" align="right"><template slot-scope="scope">{{ boxText(scope.row.redeemableBoxes) }}</template></el-table-column>
          <el-table-column label="可赎回重量KG" width="130" align="right"><template slot-scope="scope">{{ number6(scope.row.redeemableWeightKg) }}</template></el-table-column>
          <el-table-column label="本次赎回箱数" width="140"><template slot-scope="scope"><el-input-number v-model="scope.row.redeemBoxes" :min="0" :max="Number(scope.row.redeemableBoxes || 0)" :precision="3" :step="0.001" :controls="false" size="small" style="width:115px" @change="partialBoxesChanged(scope.row)"></el-input-number></template></el-table-column>
          <el-table-column v-if="partialAverageBoxBilling" label="结算箱数" width="150"><template slot-scope="scope"><el-input v-model="scope.row.settlementBoxes" placeholder="必填：0或正整数" inputmode="numeric" size="small" @change="partialSettlementBoxesChanged(scope.row)"></el-input></template></el-table-column>
          <el-table-column label="实际赎回重量KG" width="155"><template slot-scope="scope"><el-input-number v-model="scope.row.redeemWeightKg" :min="0" :max="Number(scope.row.redeemableWeightKg || 0)" :precision="6" :controls="false" size="small" style="width:130px"></el-input-number></template></el-table-column>
          <el-table-column label="资方计费重量KG" width="150" align="right" show-overflow-tooltip><template slot-scope="scope">{{ partialFeeWeightText(scope.row) }}</template></el-table-column>
          <el-table-column v-if="partialRedemptionForm.ruleType === 'YUEXIU' || partialRedemptionForm.ruleType === 'WANXIANG'" label="确认函计费原行" width="370"><template slot-scope="scope"><billing-line-select :row="scope.row" :readonly="partialHistoryOnly" @change="calculatePartialRedemption"></billing-line-select></template></el-table-column>
          <el-table-column v-if="partialSecondaryRule" label="二融进货价" width="125"><template slot-scope="scope">{{ partialSecondaryValue(scope.row, 'refinancingPrice') }}</template></el-table-column>
          <el-table-column v-if="partialChaoyue" label="产品二融单价" width="140"><template slot-scope="scope">{{ partialChaoyueValue(scope.row, 'refinancingUnitPrice') }}</template></el-table-column>
          <el-table-column v-if="partialSecondaryType === 'SHOUFA'" label="系统首发赎单价" width="145"><template slot-scope="scope">{{ partialSecondaryValue(scope.row, 'systemShoufaPrice') }}</template></el-table-column>
          <el-table-column v-if="partialSecondaryType === 'SHOUFA'" label="实际首发赎单价" width="180"><template slot-scope="scope"><el-input-number v-if="Number(scope.row.settlementBoxes) > 0" v-model="scope.row.actualShoufaPrice" :min="0" :precision="4" :controls="false" placeholder="默认自动测算" size="small" style="width:150px" @change="partialShoufaPriceChanged(scope.row)"></el-input-number><span v-else>—</span></template></el-table-column>
        </el-table>
        <div class="partial-action-row"><span>已选择 {{ partialSelectedItems.length }} 条，共 {{ boxText(partialSelectionTotals.boxes) }} 箱 / {{ number6(partialSelectionTotals.weight) }} KG（含搜索隐藏的已选库存）</span><el-button type="primary" plain @click="calculatePartialRedemption">计算赎回费用</el-button></div>

        <warehouse-item-counts v-if="partialRedemptionVisible && !partialHistoryOnly" ref="partialWarehouseCounts" v-model="partialRedemptionForm.warehouseBillingCounts" :rows="partialSelectedItems" :warehouse-id="partialRedemptionForm.targetWarehouseId" :date="partialRedemptionForm.settlementDate || ''" :disabled="partialSubmitLoading || partialRedemptionLoading"></warehouse-item-counts>
        <el-button type="text" :disabled="partialRedemptionLoading" @click="showPartialCalculation()">查看计算明细</el-button>
        <el-row :gutter="16" class="partial-summary">
          <el-col :span="4"><div>赎回箱数<strong>{{ boxText(partialSelectionTotals.boxes) }}</strong></div></el-col>
          <el-col :span="4"><div>赎回重量KG<strong>{{ number6(partialSelectionTotals.weight) }}</strong></div></el-col>
          <el-col :span="4"><div>{{ partialChaoyue ? '测算货值（本金参考）' : '系统还本' }}<strong>{{ money(partialRedemptionForm.systemPrincipalAmount) }}</strong></div></el-col>
          <el-col :span="4"><div>利息/资金成本<strong>{{ money(partialRedemptionForm.interestAmount) }}</strong></div></el-col>
          <el-col :span="4"><div>仓储及其他费用<strong>{{ money(partialOtherFees) }}</strong></div></el-col>
          <el-col :span="4"><div>预计支付<strong>{{ money(partialRedemptionForm.expectedPaymentAmount) }}</strong></div></el-col>
        </el-row>
        <el-form label-width="120px">
          <el-row :gutter="16">
            <el-col v-if="!partialSecondaryRule && partialRedemptionForm.ruleType !== 'WANXIANG' && partialRedemptionForm.ruleType !== 'YUEXIU'" :span="8"><el-form-item :label="partialChaoyue ? '资方确认本金' : '本次还本金额'" required><el-input-number v-model="partialRedemptionForm.principalAmount" :min="0" :max="Number(partialLoan.remainingPrincipal || 0)" :precision="2" :controls="false" style="width:100%" @change="partialPrincipalChanged"></el-input-number></el-form-item></el-col>
            <el-col :span="16"><el-form-item label="备注"><el-input v-model="partialRedemptionForm.remark" maxlength="500"></el-input></el-form-item></el-col>
          </el-row>
        </el-form>

        <el-alert v-if="partialChaoyuePrincipalMessage" :title="partialChaoyuePrincipalMessage" type="warning" :closable="false" style="margin-bottom:12px"></el-alert>
        <div class="partial-section-title">打款凭证（支持多张）</div>
        <el-upload action="#" multiple :show-file-list="false" :http-request="recognizePartialVoucher" accept=".jpg,.jpeg,.png,.jfif,.bmp,.pdf">
          <el-button type="primary" plain :loading="partialVoucherLoading">上传并识别凭证</el-button>
        </el-upload>
        <div class="bank-voucher-tip">{{ bankVoucherSupportTip }}</div>
        <el-table :data="partialRedemptionForm.voucherList" border style="margin-top:8px" max-height="210">
          <el-table-column type="index" label="序号" width="60" align="center"></el-table-column>
          <el-table-column prop="fileName" label="文件" min-width="180" show-overflow-tooltip></el-table-column>
          <el-table-column prop="payerName" label="付款人" min-width="150" show-overflow-tooltip></el-table-column>
          <el-table-column prop="payeeName" label="收款人" min-width="150" show-overflow-tooltip></el-table-column>
          <el-table-column label="识别金额" width="130" align="right"><template slot-scope="scope">{{ money(scope.row.recognizedAmount) }}</template></el-table-column>
          <el-table-column label="确认金额" width="150"><template slot-scope="scope"><el-input-number v-model="scope.row.confirmedAmount" :min="0" :precision="2" :controls="false" size="small" style="width:125px"></el-input-number></template></el-table-column>
          <el-table-column label="打款日期" width="155"><template slot-scope="scope"><el-date-picker v-model="scope.row.paymentDate" type="date" value-format="yyyy-MM-dd" size="small" style="width:135px"></el-date-picker></template></el-table-column>
          <el-table-column label="银行流水单号（必填）" min-width="220"><template slot-scope="scope"><el-input v-model.trim="scope.row.bankSerialNo" maxlength="200" size="small" placeholder="识别不到时请手工补填"></el-input></template></el-table-column>
          <el-table-column label="水单银行（必填）" min-width="220"><template slot-scope="scope"><voucher-bank-select v-model="scope.row.bankCode" :bank-name="scope.row.bankName"></voucher-bank-select></template></el-table-column>
          <el-table-column label="操作" width="70" align="center"><template slot-scope="scope"><el-button type="text" size="small" @click="removePartialVoucher(scope.$index)">删除</el-button></template></el-table-column>
        </el-table>

        </template>
        <div class="partial-section-title history-title">历史部分赎回</div>
        <el-table v-loading="partialHistoryLoading" :data="partialHistoryList" border height="360" class="partial-history-table">
          <el-table-column prop="redemptionNo" label="赎回单号" min-width="170"></el-table-column>
          <el-table-column prop="createTime" label="创建时间" width="160" show-overflow-tooltip></el-table-column>
          <el-table-column prop="createUserName" label="创建人" width="120" show-overflow-tooltip></el-table-column>
          <el-table-column prop="settlementDate" label="结算日期" width="115"></el-table-column>
          <el-table-column prop="targetWarehouseName" label="赎回后仓库" min-width="150"></el-table-column>
          <el-table-column prop="targetOwnershipName" label="赎回后货权" min-width="170"></el-table-column>
          <el-table-column label="赎回箱数" width="100" align="right"><template slot-scope="scope">{{ boxText(scope.row.totalBoxes) }}</template></el-table-column>
          <el-table-column label="赎回重量KG" width="120" align="right"><template slot-scope="scope">{{ number6(scope.row.totalWeightKg) }}</template></el-table-column>
          <el-table-column label="还本金额" width="120" align="right"><template slot-scope="scope">{{ money(scope.row.principalAmount) }}</template></el-table-column>
          <el-table-column prop="expectedPaymentAmount" label="系统预计应付金额" width="150" align="right"><template slot-scope="scope">{{ scope.row.expectedPaymentAmount == null || scope.row.expectedPaymentAmount === '' ? '—' : money(scope.row.expectedPaymentAmount) }}</template></el-table-column>
          <el-table-column label="打款合计金额" width="130" align="right"><template slot-scope="scope">{{ money(partialVoucherConfirmedTotal(scope.row)) }}</template></el-table-column>
          <el-table-column label="利息/资金成本" width="130" align="right"><template slot-scope="scope">{{ money(scope.row.interestAmount) }}</template></el-table-column>
          <el-table-column label="仓储及其他费用" width="140" align="right"><template slot-scope="scope">{{ money(partialHistoryOtherFees(scope.row)) }}</template></el-table-column>
          <el-table-column label="是否计算扫码费" width="130" align="center"><template slot-scope="scope"><el-tag :type="Number(scope.row.includeCodeScanFee || 0) === 1 ? 'success' : 'info'" size="small">{{ Number(scope.row.includeCodeScanFee || 0) === 1 ? '计算' : '不计算' }}</el-tag></template></el-table-column>
          <el-table-column label="存货人变更费" width="110" align="center"><template slot-scope="scope">{{ scope.row.warehouseOwnerChangeFee == null ? '未登记' : (Number(scope.row.warehouseOwnerChangeFee) === 1 ? '收取' : '不收取') }}</template></el-table-column>
          <el-table-column prop="remark" label="备注" min-width="180" show-overflow-tooltip></el-table-column>
          <el-table-column label="赎回明细" width="100" align="center">
            <template slot-scope="scope">
              <el-button v-if="scope.row.itemList && scope.row.itemList.length" type="text" size="small" @click="showPartialItemDetail(scope.row)">查看明细</el-button>
              <span v-else>-</span>
            </template>
          </el-table-column>
          <el-table-column label="计算明细" width="130" align="center"><template slot-scope="scope"><el-button type="text" @click="showPartialCalculation(scope.row)">查看计算明细</el-button></template></el-table-column>
          <el-table-column label="识别凭证" min-width="210">
            <template slot-scope="scope">
              <div v-if="scope.row.voucherList && scope.row.voucherList.length" class="partial-history-vouchers">
                <el-button type="text" size="small" @click="showPartialVoucherDetail(scope.row)">凭证明细</el-button>
                <!-- <span v-for="(voucher, voucherIndex) in scope.row.voucherList" :key="voucher.id || voucherIndex" class="partial-history-voucher">
                  <el-button type="text" size="small" @click="previewPartialVoucher(voucher)">预览{{ scope.row.voucherList.length > 1 ? voucherIndex + 1 : '' }}</el-button>
                  <el-button type="text" size="small" @click="downloadPartialVoucher(voucher)">下载{{ scope.row.voucherList.length > 1 ? voucherIndex + 1 : '' }}</el-button>
                </span> -->
              </div>
              <span v-else>-</span>
            </template>
          </el-table-column>
          <el-table-column label="状态" width="90" align="center"><template slot-scope="scope"><el-tag :type="scope.row.status === 1 ? 'success' : 'info'" size="small">{{ scope.row.status === 1 ? '已确认' : '草稿' }}</el-tag></template></el-table-column>
          <el-table-column label="操作" width="170" align="center">
            <template slot-scope="scope">
              <el-button v-if="!partialHistoryOnly && scope.row.status !== 1" type="text" size="small" @click="editPartialDraft(scope.row)">继续编辑</el-button>
              <el-button
                v-if="isAuth('erp:funderloan:partial-redemption:delete')"
                type="text"
                size="small"
                class="partial-delete-button"
                @click="deletePartialRedemption(scope.row)"
              >{{ scope.row.status === 1 ? '撤销并删除' : '删除草稿' }}</el-button>
            </template>
          </el-table-column>
        </el-table>
      </div>
      <span slot="footer">
        <el-button @click="partialRedemptionVisible = false">关闭</el-button>
        <el-button v-if="!partialHistoryOnly" :loading="partialSubmitLoading" @click="savePartialRedemptionDraft">保存草稿</el-button>
        <el-button v-if="!partialHistoryOnly" type="primary" :loading="partialSubmitLoading" @click="confirmPartialRedemption">确认赎回</el-button>
      </span>
    </el-dialog>

    <el-dialog title="打款凭证明细" :visible.sync="partialVoucherDetailVisible" width="960px" custom-class="partial-voucher-detail-dialog" :close-on-click-modal="false">
      <div v-if="partialVoucherDetailRow.redemptionNo" class="partial-voucher-detail-header">
        赎回单号：{{ partialVoucherDetailRow.redemptionNo }}
      </div>
      <el-table :data="partialVoucherDetailList" border stripe max-height="360">
        <el-table-column type="index" label="序号" width="60" align="center"></el-table-column>
        <el-table-column prop="fileName" label="文件" min-width="190" show-overflow-tooltip></el-table-column>
        <el-table-column prop="payerName" label="付款人" min-width="150" show-overflow-tooltip></el-table-column>
        <el-table-column prop="payeeName" label="收款人" min-width="150" show-overflow-tooltip></el-table-column>
        <el-table-column label="识别金额" width="120" align="right"><template slot-scope="scope">{{ money(scope.row.recognizedAmount) }}</template></el-table-column>
        <el-table-column label="确认金额" width="120" align="right"><template slot-scope="scope">{{ money(scope.row.confirmedAmount) }}</template></el-table-column>
        <el-table-column prop="paymentDate" label="打款日期" width="120"></el-table-column>
        <el-table-column prop="bankSerialNo" label="银行流水单号" min-width="190" show-overflow-tooltip></el-table-column>
        <el-table-column prop="bankName" label="水单银行" min-width="170" show-overflow-tooltip></el-table-column>
        <el-table-column label="文件操作" width="140" align="center">
          <template slot-scope="scope">
            <el-button type="text" size="small" @click="previewPartialVoucher(scope.row)">预览</el-button>
            <el-button type="text" size="small" @click="downloadPartialVoucher(scope.row)">下载</el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="partial-voucher-detail-total">
        <span>识别金额合计：<strong>{{ money(partialVoucherTotal('recognizedAmount')) }}</strong></span>
        <span>确认金额合计：<strong>{{ money(partialVoucherTotal('confirmedAmount')) }}</strong></span>
      </div>
      <span slot="footer">
        <el-button @click="partialVoucherDetailVisible = false">关闭</el-button>
      </span>
    </el-dialog>

    <el-dialog title="部分赎回产品明细" :visible.sync="partialItemDetailVisible" width="1200px" custom-class="partial-item-detail-dialog" :close-on-click-modal="false">
      <div v-if="partialItemDetailRow.redemptionNo" class="partial-voucher-detail-header">
        赎回单号：{{ partialItemDetailRow.redemptionNo }}
      </div>
      <el-table :data="partialItemDetailList" border stripe max-height="420">
        <el-table-column type="index" label="序号" width="60" align="center"></el-table-column>
        <el-table-column prop="confirmContractNo" label="确认函合同号" min-width="145" show-overflow-tooltip></el-table-column>
        <el-table-column prop="productCode" label="产品编码" width="95"></el-table-column>
        <el-table-column prop="productName" label="品名" min-width="150" show-overflow-tooltip></el-table-column>
        <el-table-column prop="sourceWarehouseName" label="来源仓库" min-width="145" show-overflow-tooltip></el-table-column>
        <el-table-column prop="containerNo" label="柜号" min-width="125" show-overflow-tooltip></el-table-column>
        <el-table-column prop="factoryNo" label="厂号" width="80"></el-table-column>
        <el-table-column prop="productionDate" label="生产日期" width="110"></el-table-column>
        <el-table-column prop="expiryDate" label="过期日期" width="110"></el-table-column>
        <el-table-column label="赎回箱数" width="100" align="right"><template slot-scope="scope">{{ boxText(scope.row.redeemBoxes) }}</template></el-table-column>
        <el-table-column label="实际赎回重量KG" width="140" align="right"><template slot-scope="scope">{{ number6(scope.row.redeemWeightKg) }}</template></el-table-column>
          <el-table-column label="结算箱数" width="120" align="right"><template slot-scope="scope">{{ scope.row.settlementBoxes == null ? '历史未记录' : scope.row.settlementBoxes }}</template></el-table-column>
          <el-table-column label="资方计费重量KG" width="150" align="right" show-overflow-tooltip><template slot-scope="scope">{{ scope.row.feeWeight == null ? '历史口径：实际重量' : String(scope.row.feeWeight) }}</template></el-table-column>
          <el-table-column label="确认函计费原行" width="370"><template slot-scope="scope"><billing-line-select :row="scope.row" readonly></billing-line-select></template></el-table-column>
        <el-table-column label="赎回前货权" min-width="150" show-overflow-tooltip><template slot-scope="scope">{{ scope.row.ownershipName || scope.row.sourceOwnershipName || '-' }}</template></el-table-column>
        <el-table-column prop="targetWarehouseName" label="赎回后仓库" min-width="145" show-overflow-tooltip></el-table-column>
        <el-table-column prop="targetOwnershipName" label="赎回后货权" min-width="150" show-overflow-tooltip></el-table-column>
      </el-table>
      <span slot="footer">
        <el-button @click="partialItemDetailVisible = false">关闭</el-button>
      </span>
    </el-dialog>

    <el-dialog :title="batchSettlementDialogTitle" :visible.sync="batchSettlementVisible" width="1280px" custom-class="batch-settlement-dialog" :close-on-click-modal="false">
      <div v-loading="batchSettlementLoading" :element-loading-text="batchSettlementLoadingText">
        <el-alert
          :title="batchSettlementNotice"
          type="info"
          :closable="false"
          style="margin-bottom:16px">
        </el-alert>
        <el-form ref="batchSettlementForm" :model="batchSettlementForm" label-width="150px">
        <el-row :gutter="18">
          <el-col :span="12">
            <el-form-item v-if="settlementMode === 'BATCH'" label="出库批次" required>
              <el-select
                v-model="batchSettlementForm.outboundBatchId"
                filterable
                remote
                reserve-keyword
                clearable
                placeholder="输入确认函合同号/批次号/销售单号/货权搜索"
                :remote-method="searchBatchOptions"
                :loading="batchOptionLoading"
                style="width:100%"
                @change="batchSettlementBatchChange">
                <el-option
                  v-for="item in batchOptions"
                  :key="item.id"
                  :label="`${item.confirmContractNos || '-'} / ${item.batchNo} / ${item.saleOrderNo || '-'} / ${item.ownershipName || '-'}`"
                  :value="item.id">
                </el-option>
              </el-select>
            </el-form-item>
            <el-form-item v-else label="销售合同" required>
              <el-select
                v-model="batchSettlementForm.saleOrderId"
                filterable
                remote
                reserve-keyword
                clearable
                placeholder="输入销售单号/确认函合同号/二批商/货权搜索"
                :remote-method="searchSaleOrderOptions"
                :loading="batchOptionLoading"
                style="width:100%"
                @change="batchSettlementBatchChange">
                <el-option
                  v-for="item in saleOrderOptions"
                  :key="item.id"
                  :label="`${item.confirmContractNos || '-'} / ${item.orderNo || '-'} / ${item.secondaryPartnerName || '-'} / ${item.funderName || item.ownershipName || '-'}`"
                  :value="item.id">
                </el-option>
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="6">
            <el-form-item label="结算日期" required>
              <el-date-picker v-model="batchSettlementForm.settlementDate" type="date" value-format="yyyy-MM-dd" style="width:100%" @change="calculateBatchSettlement"></el-date-picker>
            </el-form-item>
          </el-col>
          <el-col :span="6"><el-form-item label="资方规则"><el-input :value="ruleName(batchSettlementForm.ruleType)" disabled></el-input></el-form-item></el-col>
          <el-col v-if="batchSettlementForm.internalContributionFlag === 1" :span="12"><el-form-item label="内部出资主体"><el-input :value="batchSettlementForm.contributionEntityNames || '-'" disabled></el-input></el-form-item></el-col>
          <el-col :span="6">
            <el-form-item :label="settlementMode === 'BATCH' ? '是否有扫码费' : '计算扫码费'">
              <el-switch
                v-if="settlementMode !== 'BATCH'"
                v-model="batchSettlementForm.includeCodeScanFee"
                :active-value="1"
                :inactive-value="0"
                active-text="计算"
                inactive-text="不计算"
                @change="calculateBatchSettlement">
              </el-switch>
              <div v-else-if="batchSettlementForm.scanFeeByItem">{{ scanFeeSummary(batchSettlementForm.itemList) }}<br><small>按下方确认函、产品、仓库选择</small></div>
              <el-select v-else v-model="batchSettlementForm.includeCodeScanFee" :disabled="batchSettlementForm.codeScanFeeChoiceAllowed !== true" placeholder="请选择有/无" @change="calculateBatchSettlement">
                <el-option label="有" :value="1"></el-option><el-option label="无" :value="0"></el-option>
              </el-select>
            </el-form-item>
          </el-col>
          <el-col v-if="batchSettlementForm.ruleType === 'CHAOYUE'" :span="8">
            <el-form-item label="资方认定回款本金">
              <el-input v-if="batchSettlementForm.contractPrincipalList.length" :value="batchSettlementForm.confirmedPrincipalAmount == null ? '待填写完整' : calcAmount(batchSettlementForm.confirmedPrincipalAmount)" disabled></el-input>
              <el-input-number v-else v-model="batchSettlementForm.confirmedPrincipalAmount" :min="0" :precision="2" :controls="false" style="width:100%" @change="calculateBatchSettlement"></el-input-number>
            </el-form-item>
          </el-col>
          <el-col v-if="batchSettlementForm.contractPrincipalList.length" :span="24"><chaoyue-contract-principals v-model="batchSettlementForm.contractPrincipalList" @input="batchContractPrincipalInput" @change="calculateBatchSettlement"></chaoyue-contract-principals></el-col>
          <el-col v-if="batchSettlementForm.ruleType === 'WANXIANG'" :span="8">
            <el-form-item label="补税点费用">
              <el-input :value="calcAmount(batchSettlementForm.taxAdjustAmount)" disabled></el-input>
            </el-form-item>
          </el-col>
          <el-col v-if="batchSettlementForm.ruleType === 'WANXIANG'" :span="8">
            <el-form-item label="毛重费用">
              <el-input :value="calcAmount(batchSettlementForm.grossWeightFeeAmount)" disabled></el-input>
            </el-form-item>
          </el-col>
          <el-col v-if="batchSettlementForm.ruleType === 'WANXIANG'" :span="8">
            <el-form-item label="额外仓储天数">
              <el-input-number v-model="batchSettlementForm.extraStorageDays" :min="0" :precision="0" :controls="false" style="width:100%" @change="calculateBatchSettlement"></el-input-number>
            </el-form-item>
          </el-col>
          <el-col v-if="!batchChaoyue" :span="8">
            <el-form-item :label="settlementMode === 'SALE_ORDER' ? '手续费' : '其他费用'">
              <el-input-number v-model="batchSettlementForm.otherFeeAmount" :min="0" :precision="2" :controls="false" style="width:100%" @change="calculateBatchSettlement"></el-input-number>
            </el-form-item>
          </el-col>
          <el-col v-if="settlementMode === 'SALE_ORDER'" :span="16">
            <el-form-item label="手续费原因">
              <el-input v-model="batchSettlementForm.handlingFeeReason" maxlength="200" placeholder="录入手续费时必填" @blur="calculateBatchSettlement"></el-input>
            </el-form-item>
          </el-col>
          <el-col :span="8"><el-form-item label="系统还本"><el-input :value="calcAmount(batchSettlementForm.systemPrincipalAmount)" disabled></el-input></el-form-item></el-col>
          <el-col :span="8"><el-form-item label="确认还本"><el-input :value="calcAmount(batchSettlementForm.confirmedPrincipalAmount)" disabled></el-input></el-form-item></el-col>
          <el-col :span="24">
            <div class="fee-summary-card">
              <div class="fee-summary-head">
                <span>费用说明</span>
                <el-button type="text" icon="el-icon-question" @click="otherFeeDetailVisible = true">查看计算明细</el-button>
              </div>
              <div class="fee-summary-grid">
                <div class="fee-summary-item">
                  <span>利息/资金成本</span>
                  <strong>¥{{ calcAmount(batchSettlementForm.interestAmount) }}</strong>
                </div>
                <div class="fee-summary-item">
                  <span>{{ storageFeeName }}</span>
                  <strong>¥{{ calcAmount(batchSettlementForm.storageFeeAmount) }}</strong>
                </div>
                <div class="fee-summary-item">
                  <span>其他应付/扣减费用</span>
                  <strong>¥{{ calcAmount(otherBatchFees) }}</strong>
                </div>
              </div>
            </div>
          </el-col>
          <el-col :span="8"><el-form-item label="系统预计应付"><el-input :value="money(batchSettlementForm.expectedPaymentAmount)" disabled></el-input></el-form-item></el-col>
          <el-col :span="8">
            <el-form-item label="资方还款凭证" required>
              <el-upload action="#" :show-file-list="false" :http-request="recognizeBatchVoucher" accept=".jpg,.jpeg,.png,.jfif,.bmp,.pdf">
                <el-button type="primary" plain :loading="batchRecognizeLoading">上传并识别凭证</el-button>
              </el-upload>
              <span class="file-name">{{ batchSettlementForm.fileName || '尚未上传' }}</span>
            </el-form-item>
          </el-col>
          <el-col :span="8"><el-form-item label="识别金额"><el-input :value="money(batchSettlementForm.recognizedPaymentAmount)" disabled></el-input></el-form-item></el-col>
          <el-col :span="8">
            <el-form-item label="确认应付金额" required>
              <el-input-number v-model="batchSettlementForm.confirmedPaymentAmount" :min="0" :precision="2" :controls="false" style="width:100%"></el-input-number>
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="备注">
              <el-input v-model="batchSettlementForm.remark" maxlength="500"></el-input>
            </el-form-item>
          </el-col>
        </el-row>
        </el-form>
        <el-alert v-if="batchChaoyuePrincipalMessage" :title="batchChaoyuePrincipalMessage" type="warning" :closable="false" style="margin-bottom:12px"></el-alert>
        <el-table class="batch-settlement-item-table" :data="batchSettlementForm.itemList || []" border stripe height="460">
          <el-table-column prop="lineNo" label="序号" width="60" align="center"></el-table-column>
          <el-table-column prop="confirmContractNo" label="确认函合同号" min-width="150" show-overflow-tooltip></el-table-column>
          <el-table-column prop="productCode" label="产品编码" width="100"></el-table-column>
          <el-table-column prop="productName" label="品名" min-width="160" show-overflow-tooltip></el-table-column>
          <el-table-column prop="warehouseName" label="仓库" width="160" show-overflow-tooltip></el-table-column>
          <el-table-column v-if="settlementMode === 'BATCH' && batchSettlementForm.scanFeeByItem" label="是否有扫码费" width="145"><template slot-scope="scope"><el-select v-if="scope.row.codeScanFeeChoiceAllowed === true && !dataScopeReadonly" v-model="scope.row.includeCodeScanFee" placeholder="请选择" size="small" @change="batchScanFeeChanged(scope.row)"><el-option label="有" :value="1"></el-option><el-option label="无" :value="0"></el-option></el-select><span v-else>{{ scanFeeText(scope.row.includeCodeScanFee) }}</span></template></el-table-column>
          <el-table-column prop="containerNo" label="柜号" width="130" show-overflow-tooltip></el-table-column>
          <el-table-column prop="factoryNo" label="厂号" width="90"></el-table-column>
          <el-table-column label="出库箱数" width="90" align="right"><template slot-scope="scope">{{ scope.row.shippedBoxes || 0 }}</template></el-table-column>
          <el-table-column v-if="batchAverageBoxBilling" label="结算箱数" width="150"><template slot-scope="scope"><el-input v-model="scope.row.settlementBoxes" placeholder="必填：0或正整数" inputmode="numeric" size="small" @change="calculateBatchSettlement"></el-input></template></el-table-column>
          <el-table-column label="计费重量KG" width="120" align="right"><template slot-scope="scope">{{ number3(scope.row.feeWeight == null ? scope.row.shippedWeight : scope.row.feeWeight) }}</template></el-table-column>
          <el-table-column v-if="settlementMode === 'BATCH' && (batchSettlementForm.ruleType === 'YUEXIU' || batchSettlementForm.ruleType === 'WANXIANG')" label="确认函计费原行" width="370"><template slot-scope="scope"><billing-line-select :row="scope.row" :readonly="dataScopeReadonly" @change="calculateBatchSettlement"></billing-line-select></template></el-table-column>
          <el-table-column label="确认函单价" width="110" align="right"><template slot-scope="scope">{{ number6(scope.row.unitPriceInclTax) }}</template></el-table-column>
          <el-table-column label="结算销售单价" width="150" align="right">
            <template slot-scope="scope">
              <span>{{ number6(scope.row.settlementUnitPrice || scope.row.unitPriceInclTax) }}</span>
              <el-popover placement="top" width="460" trigger="click">
                <div class="settlement-price-explain">{{ itemSettlementPriceFormula(scope.row) }}</div>
                <i slot="reference" class="el-icon-question settlement-price-icon"></i>
              </el-popover>
            </template>
          </el-table-column>
          <el-table-column label="货值金额" width="120" align="right"><template slot-scope="scope">{{ calcAmount(scope.row.costAmount) }}</template></el-table-column>
          <el-table-column label="系统还本" width="120" align="right"><template slot-scope="scope">{{ calcAmount(scope.row.systemPrincipalAmount) }}</template></el-table-column>
          <el-table-column label="确认还本" width="120" align="right"><template slot-scope="scope">{{ calcAmount(scope.row.confirmedPrincipalAmount) }}</template></el-table-column>
          <el-table-column prop="loanDays" label="计息天数" width="90" align="right"></el-table-column>
          <el-table-column label="利息/资金成本" width="130" align="right"><template slot-scope="scope">{{ calcAmount(scope.row.interestAmount) }}</template></el-table-column>
          <el-table-column label="预计应付" width="120" align="right"><template slot-scope="scope">{{ money(scope.row.expectedPaymentAmount) }}</template></el-table-column>
        </el-table>
      </div>
      <span slot="footer">
        <el-button @click="batchSettlementVisible = false">取消</el-button>
        <el-button type="primary" :loading="batchSubmitLoading" @click="confirmBatchSettlement">{{ batchSettlementConfirmText }}</el-button>
      </span>
    </el-dialog>

    <el-dialog title="费用计算说明" :visible.sync="otherFeeDetailVisible" width="1180px" append-to-body>
      <el-alert
        :title="batchFeeRuleText"
        type="info"
        :closable="false"
        style="margin-bottom:12px">
      </el-alert>
      <el-collapse v-model="feeExplainActiveNames">
        <el-collapse-item title="费用汇总" name="summary">
          <el-table :data="batchFeeSummaryRows" border stripe size="mini">
            <el-table-column prop="name" label="费用大类" width="150"></el-table-column>
            <el-table-column label="金额" width="130" align="right">
              <template slot-scope="scope">{{ feeAmountText(scope.row) }}</template>
            </el-table-column>
            <el-table-column prop="formula" label="汇总公式" min-width="520" show-overflow-tooltip></el-table-column>
          </el-table>
        </el-collapse-item>
        <el-collapse-item title="费用项公式" name="formula">
          <el-table :data="batchFeeFormulaRows" border stripe size="mini">
            <el-table-column prop="name" label="费用项" width="130"></el-table-column>
            <el-table-column label="金额" width="120" align="right">
              <template slot-scope="scope">{{ feeAmountText(scope.row) }}</template>
            </el-table-column>
            <el-table-column prop="formula" label="计算公式/来源" min-width="620" show-overflow-tooltip></el-table-column>
          </el-table>
        </el-collapse-item>
        <el-collapse-item title="明细代入公式" name="detail">
          <el-table :data="batchFeeDetailRows" border stripe size="mini" max-height="360">
            <el-table-column prop="lineNo" label="行号" width="60" align="center"></el-table-column>
            <el-table-column prop="productCode" label="产品编码" width="100"></el-table-column>
            <el-table-column prop="productName" label="品名" min-width="150" show-overflow-tooltip></el-table-column>
            <el-table-column prop="containerNo" label="柜号" width="120" show-overflow-tooltip></el-table-column>
            <el-table-column prop="feeName" label="费用项" width="120"></el-table-column>
            <el-table-column label="金额" width="110" align="right">
              <template slot-scope="scope">{{ feeAmountText(scope.row) }}</template>
            </el-table-column>
            <el-table-column prop="formula" label="明细公式" min-width="520" show-overflow-tooltip></el-table-column>
          </el-table>
        </el-collapse-item>
      </el-collapse>
      <div class="other-fee-total">费用合计：¥{{ calcAmount(batchFeeTotal) }}</div>
      <span slot="footer">
        <el-button @click="otherFeeDetailVisible = false">关闭</el-button>
      </span>
    </el-dialog>
    <partial-calculation-dialog ref="partialCalculation"></partial-calculation-dialog>
  </div>
</template>

<script>
import WarehouseItemCounts from './warehouse-item-counts'
import { averageBilling, prepareSettlementBoxes, settlementBoxesError, zeroBoxPayment } from '@/utils/settlement-boxes'
import { ruihexiangBasis, ruihexiangPrincipalFormula, ruihexiangExpectedFormula } from '@/utils/ruihexiang-billing'
import { chaoyueBasis, chaoyueRules, chaoyueSummary, chaoyueRows, chaoyuePrincipalNotice, contractPrincipalTotal, contractPrincipalError, contractPrincipalSignature } from '@/utils/chaoyue-billing'
import { secondaryRule, secondarySnapshot } from '@/utils/secondary-settlement'
import { prepareShoufaPrice, shoufaPriceHasValue } from '@/utils/shoufa-redemption-price'
import PartialCalculationDialog from './partial-calculation-dialog'
import VoucherBankSelect from '@/components/voucher-bank-select'
import BillingLineSelect from '@/components/billing-line-select'
import ChaoyueContractPrincipals from '@/components/chaoyue-contract-principals'
import { billingLineError } from '@/utils/original-line-billing'
import { scanFeeText, scanFeeSummary, scanFeeRowsError, setScanFeeGroup, itemHasScanFee } from '@/utils/outbound-scan-fee'
const emptyRepayment = loanId => ({
  loanId,
  repaymentPrincipal: 0,
  repaymentDate: '',
  loanDays: 0,
  interestAmount: 0,
  handlingFeeAmount: 0,
  handlingFeeReason: '',
  expectedPaymentAmount: 0,
  recognizedAmount: 0,
  modifiedAmount: 0,
  filePath: '',
  fileName: '',
  rawText: ''
})

const emptyBatchSettlement = () => ({
  outboundBatchId: '',
  saleOrderId: '',
  settlementSource: 'BATCH',
  settlementDate: new Date().toISOString().slice(0, 10),
  ruleType: '',
  internalContributionFlag: 0,
  contributionEntityNames: '',
  systemPrincipalAmount: 0,
  confirmedPrincipalAmount: undefined,
  contractPrincipalList: [],
  interestAmount: 0,
  storageFeeAmount: 0,
  extraStorageDays: 0,
  handlingFeeAmount: 0,
  codeScanFeeAmount: 0,
  stampTaxAmount: 0,
  depositAmount: 0,
  taxAdjustAmount: 0,
  grossWeightFeeAmount: 0,
  includeCodeScanFee: null,
  outboundBatchCodeScanFee: null,
  scanFeeByItem: false,
  codeScanFeeChoiceAllowed: false,
  otherFeeAmount: 0,
  expectedPaymentAmount: 0,
  recognizedPaymentAmount: 0,
  confirmedPaymentAmount: 0,
  filePath: '',
  fileName: '',
  rawText: '',
  remark: '',
  handlingFeeReason: '',
  itemList: []
})

const emptyPartialRedemption = loanId => ({
  id: null,
  loanId,
  settlementDate: new Date().toISOString().slice(0, 10),
  targetWarehouseId: null,
  targetWarehouseName: '',
  targetOwnershipEntityId: null,
  targetOwnershipName: '',
  ruleType: '',
  includeCodeScanFee: 0,
  warehouseOwnerChangeFee: 0,
  extraStorageDays: 0,
  totalBoxes: 0,
  totalWeightKg: 0,
  systemPrincipalAmount: 0,
  principalAmount: 0,
  interestAmount: 0,
  storageFeeAmount: 0,
  codeScanFeeAmount: 0,
  stampTaxAmount: 0,
  depositAmount: 0,
  taxAdjustAmount: 0,
  grossWeightFeeAmount: 0,
  otherFeeAmount: 0,
  expectedPaymentAmount: 0,
  confirmedPaymentAmount: 0,
  remark: '',
  itemList: [],
  voucherList: []
})

export default {
  components: { WarehouseItemCounts, PartialCalculationDialog, VoucherBankSelect, BillingLineSelect, ChaoyueContractPrincipals, PrincipalTailDialog: () => import('./principal-tail-dialog.vue') },
  data () {
    return {
      queryForm: { keyword: '', status: '', dueStatus: '' },
      dataList: [],
      pageIndex: 1,
      pageSize: 10,
      totalPage: 0,
      dataListLoading: false,
      detailVisible: false,
      detailData: {},
      repaymentVisible: false,
      activeLoan: {},
      repaymentForm: emptyRepayment(null),
      partialRedemptionVisible: false,
      partialHistoryOnly: false,
      partialLoadSequence: 0,
      partialCalculationSequence: 0,
      partialVoucherDetailVisible: false,
      partialVoucherDetailRow: {},
      partialVoucherDetailList: [],
      partialItemDetailVisible: false,
      partialItemDetailRow: {},
      partialItemDetailList: [],
      partialRedemptionLoading: false,
      partialCandidateLoading: false,
      partialHistoryLoading: false,
      partialVoucherLoading: false,
      partialVoucherPending: 0,
      partialSubmitLoading: false,
      partialLoan: {},
      partialRedemptionForm: emptyPartialRedemption(null),
      partialCandidateList: [],
      partialSelectedItems: [],
      partialProductCodeQuery: '',
      partialProductCodeFilter: '',
      partialHistoryList: [],
      partialWarehouseOptions: [],
      partialOwnershipOptions: [],
      bankVoucherSupportTip: '支持浦发银行、建设银行、工商银行、兴业银行、农发行电子回单样本，支持 PDF / JPG / PNG，识别后请核对金额和日期。',
      recognizeLoading: false,
      submitLoading: false,
      batchSettlementVisible: false,
      batchSettlementForm: emptyBatchSettlement(),
      settlementMode: 'BATCH',
      batchOptions: [],
      saleOrderOptions: [],
      batchOptionLoading: false,
      batchSettlementLoading: false,
      batchSettlementCalcToken: 0,
      batchRecognizeLoading: false,
      batchSubmitLoading: false,
      otherFeeDetailVisible: false,
      feeExplainActiveNames: ['summary', 'formula'],
      dueExtendVisible: false,
      dueExtendLoading: false,
      dueExtendForm: {
        id: null,
        loanNo: '',
        oldCurrentDueDate: '',
        currentDueDate: '',
        dueExtendReason: ''
      },
      dueExtendRules: {
        currentDueDate: [{ required: true, message: '请选择新的到期日', trigger: 'change' }],
        dueExtendReason: [{ required: true, message: '请输入延期原因', trigger: 'blur' }]
      },
      repaymentRules: {
        repaymentPrincipal: [{ required: true, message: '请输入本次归还本金', trigger: 'blur' }],
        repaymentDate: [{ required: true, message: '请选择还款日期', trigger: 'change' }],
        filePath: [{ required: true, message: '请上传还款凭证', trigger: 'change' }],
        modifiedAmount: [{ required: true, message: '请输入修改金额', trigger: 'blur' }],
        handlingFeeReason: [{
          validator: (rule, value, callback) => {
            if (Number(this.repaymentForm.handlingFeeAmount || 0) > 0 && !value) {
              callback(new Error('填写手续费时必须填写手续费原因'))
              return
            }
            callback()
          },
          trigger: 'blur'
        }]
      }
    }
  },
  computed: {
    partialChaoyuePrincipalMessage () { return this.partialChaoyue && (this.partialRedemptionForm.itemList || []).some(chaoyueBasis) ? chaoyuePrincipalNotice(this.partialRedemptionForm, this.money) : '' },
    batchChaoyuePrincipalMessage () { return this.batchChaoyue ? chaoyuePrincipalNotice(this.batchSettlementForm, this.money) : '' },
    partialSecondaryType () {
      if (secondaryRule(this.partialRedemptionForm.ruleType)) return this.partialRedemptionForm.ruleType
      if (!this.partialLoan.spotFinancingId) return ''
      const name = this.partialLoan.funderName || ''
      return name.includes('首发') ? 'SHOUFA' : name.includes('恒茂') ? 'HENGMAO' : ''
    },
    partialSecondaryRule () { return secondaryRule(this.partialSecondaryType) },
    partialChaoyue () { return !!this.partialLoan.spotFinancingId && String(this.partialLoan.funderName || '').includes('超跃') },
    batchChaoyue () { return !!(this.batchSettlementForm.itemList && this.batchSettlementForm.itemList.length && this.batchSettlementForm.itemList.every(chaoyueBasis)) },
    batchAverageBoxBilling () { return (this.batchSettlementForm.itemList || []).some(averageBilling) },
    partialAverageBoxBilling () { return (this.partialCandidateList || []).some(averageBilling) },
    filteredPartialCandidates () {
      const code = this.partialProductCodeFilter.toLowerCase()
      return this.partialCandidateList.filter(item => String(item.productCode || '').toLowerCase().includes(code))
    },
    partialSelectionTotals () {
      // Sum scaled quantities so fractional boxes and six-place weights retain their precision.
      return {
        boxes: this.partialSelectedItems.reduce((sum, item) => sum + Math.round(Number(item.redeemBoxes || 0) * 1000), 0) / 1000,
        weight: this.partialSelectedItems.reduce((sum, item) => sum + Math.round(Number(item.redeemWeightKg || 0) * 1000000), 0) / 1000000
      }
    },
    partialIncludeCodeScanFee: {
      get () { return Number(this.partialRedemptionForm.includeCodeScanFee || 0) === 1 },
      set (value) { this.partialRedemptionForm.includeCodeScanFee = value ? 1 : 0 }
    },
    partialOtherFees () {
      const f = this.partialRedemptionForm
      return Number(f.storageFeeAmount || 0) + Number(f.codeScanFeeAmount || 0) + Number(f.stampTaxAmount || 0) - Number(f.depositAmount || 0) + Number(f.taxAdjustAmount || 0) + Number(f.grossWeightFeeAmount || 0) + Number(f.otherFeeAmount || 0)
    },
    batchSettlementDialogTitle () {
      return this.settlementMode === 'SALE_ORDER' ? '客户一次性付款还款' : '按出库批次还款'
    },
    batchSettlementLoadingText () {
      return this.settlementMode === 'SALE_ORDER' ? '正在加载销售合同还款数据...' : '正在加载批次还款数据...'
    },
    batchSettlementNotice () {
      if (this.settlementMode === 'SALE_ORDER') {
        return '仅能选择已上传客户全款水单、且未按销售合同结算过的销售单。系统会按销售合同下的资方货权明细计算还款，手续费可在本窗口补充。'
      }
      return '仅能选择已确认完成且未结算过的出库批次。系统会按出库批次实际出库重量追溯到客户订单确认函小合同，再按资方规则计算并分摊还款。'
    },
    batchSettlementConfirmText () {
      return this.settlementMode === 'SALE_ORDER' ? '确认销售合同还款' : '确认批次还款'
    },
    amountMismatch () {
      return Math.round(Number(this.repaymentForm.modifiedAmount || 0) * 100) !== Math.round(Number(this.repaymentForm.expectedPaymentAmount || 0) * 100)
    },
    otherBatchFees () {
      const f = this.batchSettlementForm
      return Number(this.effectiveCodeScanFee || 0) + Number(f.stampTaxAmount || 0) - Number(f.depositAmount || 0) + Number(f.taxAdjustAmount || 0) + Number(f.grossWeightFeeAmount || 0) + Number(f.otherFeeAmount || 0)
    },
    batchFeeTotal () {
      const f = this.batchSettlementForm
      return Number(f.interestAmount || 0) + Number(f.storageFeeAmount || 0) + Number(this.otherBatchFees || 0)
    },
    storageFeeName () {
      return this.batchSettlementForm.ruleType === 'WANXIANG' ? '额外仓储费' : '仓储费用'
    },
    batchFeeSummaryRows () {
      const f = this.batchSettlementForm
      if (this.batchChaoyue) return chaoyueSummary(f, this.calcAmount)
      return [
        { name: '利息/资金成本', amount: f.interestAmount, formula: this.sumFormula('各明细行利息/资金成本', f.interestAmount) },
        { name: this.storageFeeName, amount: f.storageFeeAmount, formula: this.sumFormula(`各明细行${this.storageFeeName}`, f.storageFeeAmount) },
        { name: '其他应付/扣减费用', amount: this.otherBatchFees, formula: `扫码费${this.calcAmount(this.effectiveCodeScanFee)} + 印花税${this.calcAmount(f.stampTaxAmount)} - 保证金/押金${this.preciseAmount(f.depositAmount)} + 补税点费用${this.calcAmount(f.taxAdjustAmount)} + 毛重费用${this.calcAmount(f.grossWeightFeeAmount)} + 其他费用${this.money(f.otherFeeAmount)} = ${this.calcAmount(this.otherBatchFees)}` }
      ]
    },
    batchFeeFormulaRows () {
      const f = this.batchSettlementForm
      if (this.batchChaoyue) return chaoyueRules()
      return [
        { name: '利息/资金成本', amount: f.interestAmount, formula: this.interestRuleFormula() },
        { name: this.storageFeeName, amount: f.storageFeeAmount, formula: this.batchSettlementForm.ruleType === 'WANXIANG' ? '万翔结算销售单价已包含基础仓储费，这里只计算额外仓储费：各明细行按 计费重量KG ÷ 1000 × 仓储费单价 × 手工录入额外仓储天数 计算后汇总。' : '各明细行按：出库重量KG ÷ 1000 × 仓储费单价（按仓库费用历史和业务日期取价）计算后汇总。' },
        { name: '装卸费（已含结算销售单价）', amount: f.handlingFeeAmount, formula: '各明细行按：出库重量KG ÷ 1000 × 装卸费单价（按仓库费用历史和业务日期取价）计算后汇总。该金额仅用于费用拆解展示，万翔结算销售单价已包含装卸费，不计入系统预计应付。' },
        { name: '扫码费', amount: this.effectiveCodeScanFee, formula: '批次按明细选择有/无，仅选择有的货物沿用对应仓库原计费方式和费率。' },
        { name: '印花税', amount: f.stampTaxAmount, formula: '各明细行按：出库重量KG × 确认函含税单价 × 0.0006 计算后汇总。' },
        { name: '保证金/押金', amount: f.depositAmount, formula: '各明细行按：保证金基数 × 25%；保证金基数 = 计费重量KG × 基础销售单价，不包含延期/超期提货费加价。保证金/押金在应付金额里按减项处理。' },
        { name: '补税点费用', amount: f.taxAdjustAmount, formula: '万翔规则自动计算：先计算 出库金额 + 应补仓储费 + 抄码费 + 印花税，与 采购单价 + 银蕨资金成本 对应金额的差额，再按 1.082152 / 1.048552 补税点系数折算差额。' },
        { name: '毛重费用', amount: f.grossWeightFeeAmount, formula: '各明细行按：先用 产品总净重 ÷ 确认单整单净重 × 报关单确认毛重 得到产品总毛重，再按 产品总毛重 ÷ 产品总箱数 × 本次出库箱数 得到本次计费毛重，最后按 本次计费毛重KG ÷ 1000 × 毛重费率 × 计费天数 计算后汇总。' },
        { name: '其他费用', amount: f.otherFeeAmount, formula: '人工补充费用，计入其他应付/扣减费用。' }
      ]
    },
    batchFeeDetailRows () {
      const rows = []
      ;(this.batchSettlementForm.itemList || []).forEach(item => {
        const base = {
          lineNo: item.lineNo,
          productCode: item.productCode,
          productName: item.productName,
          containerNo: item.containerNo
        }
        if (chaoyueBasis(item)) {
          chaoyueRows(item, this.calcAmount).forEach(row => rows.push(Object.assign({}, base, row, { feeName: row.name })))
          return
        }
        if (ruihexiangBasis(item)) {
          rows.push(Object.assign({}, base, { feeName: '系统还本', amount: item.systemPrincipalAmount, formula: ruihexiangPrincipalFormula(item, this.calcAmount) }))
          rows.push(Object.assign({}, base, { feeName: '本行预计应付', amount: item.expectedPaymentAmount, formula: ruihexiangExpectedFormula(item, this.calcAmount) }))
        }
        rows.push(Object.assign({}, base, { feeName: '利息/资金成本', amount: item.interestAmount, formula: this.itemInterestFormula(item) }))
        rows.push(Object.assign({}, base, { feeName: this.storageFeeName, amount: item.storageFeeAmount, formula: this.itemStorageFormula(item) }))
        rows.push(Object.assign({}, base, { feeName: '装卸费（已含结算销售单价）', amount: item.handlingFeeAmount, formula: this.itemHandlingFormula(item) }))
        rows.push(Object.assign({}, base, { feeName: '扫码费', amount: itemHasScanFee(this.batchSettlementForm, item) ? item.codeScanFeeAmount : 0, formula: this.itemCodeScanFormula(item) }))
        rows.push(Object.assign({}, base, { feeName: '印花税', amount: item.stampTaxAmount, formula: this.itemStampTaxFormula(item) }))
        rows.push(Object.assign({}, base, { feeName: '保证金/押金', amount: item.depositAmount, formula: this.itemDepositFormula(item) }))
        rows.push(Object.assign({}, base, { feeName: '毛重费用', amount: item.grossWeightFeeAmount, formula: this.itemGrossWeightFormula(item) }))
      })
      return rows
    },
    batchFeeRuleText () {
      const rule = this.ruleName(this.batchSettlementForm.ruleType)
      return `当前资方规则：${rule}。本说明按应付费用构成展示：利息/资金成本、${this.storageFeeName}、其他应付/扣减费用分别独立计算；人工录入项会标记为人工录入。`
    },
    isIncludeCodeScanFee () {
      return Number(this.batchSettlementForm.includeCodeScanFee || 0) === 1
    },
    effectiveCodeScanFee () {
      return this.isIncludeCodeScanFee ? Number(this.batchSettlementForm.codeScanFeeAmount || 0) : 0
    }
  },
  activated () {
    this.getDataList()
  },
  methods: {
    scanFeeText,
    scanFeeSummary,
    batchScanFeeChanged (row) { setScanFeeGroup(this.batchSettlementForm.itemList, row, row.includeCodeScanFee); this.calculateBatchSettlement() },
    money (value) { return Number(value || 0).toFixed(2) },
    rate (value) { return Number(value || 0).toFixed(10) },
    decimal10 (value) { return Number(value || 0).toFixed(2) },
    calcAmount (value) { return Number(value || 0).toFixed(2) },
    preciseAmount (value) { return Number(value || 0).toFixed(11) },
    number3 (value) { return Number(value || 0).toFixed(11) },
    number6 (value) { return Number(value || 0).toFixed(6) },
    feeAmountText (row) {
      const name = row && row.feeName ? row.feeName : ''
      return name.indexOf('保证金') !== -1 || name.indexOf('押金') !== -1
        ? this.preciseAmount(row.amount)
        : this.calcAmount(row && row.amount)
    },
    sumFormula (name, amount) {
      return `${name}汇总 = ${this.calcAmount(amount)}`
    },
    ton (kg) {
      return Number(kg || 0) / 1000
    },
    inferTonRate (amount, kg) {
      const ton = this.ton(kg)
      return ton > 0 ? Number(amount || 0) / ton : 0
    },
    feeWeight (item) {
      return Number((item && (item.feeWeight == null ? item.shippedWeight : item.feeWeight)) || 0)
    },
    interestRuleFormula () {
      const map = {
        RUIHEXIANG: '瑞和祥：各明细行按 确认还本 × 6% ÷ 365 × 计息天数 计算；跨月时计息天数按结算日所在月天数规则取值。',
        CHAOYUE: '超跃：各明细行按 确认还本 × 6.984% ÷ 360 × 计息天数 计算。',
        WANXIANG: '万翔：各明细行按 确认还本 × 5.5% ÷ 360 × 计息天数 计算。',
        YUEXIU: '越秀：各明细行按 应付货物成本 × 贷款本笔年利率 ÷ 360 × 计息天数 计算，最少按10天计息。',
        DEFAULT: '默认：各明细行按 确认还本 × 资方维护年利率 ÷ 365 × 计息天数 计算。'
      }
      return map[this.batchSettlementForm.ruleType] || map.DEFAULT
    },
    itemInterestFormula (item) {
      const rule = this.batchSettlementForm.ruleType
      const rate = rule === 'RUIHEXIANG' ? '6%' : rule === 'CHAOYUE' ? '6.984%' : rule === 'WANXIANG' ? '5.5%' : rule === 'YUEXIU' ? '贷款本笔年利率' : '资方维护年利率'
      const daysBase = rule === 'CHAOYUE' || rule === 'WANXIANG' || rule === 'YUEXIU' ? 360 : 365
      return `确认还本${this.calcAmount(item.confirmedPrincipalAmount)} × ${rate} ÷ ${daysBase} × ${item.loanDays || 0}天 = ${this.calcAmount(item.interestAmount)}${ruihexiangBasis(item) ? '（计入预计应付）' : ''}`
    },
    itemStorageFormula (item) {
      const weight = this.feeWeight(item)
      const days = Number(item.extraStorageDays || this.batchSettlementForm.extraStorageDays || 0)
      if (this.batchSettlementForm.ruleType === 'WANXIANG') {
        const rate = days > 0 ? this.inferTonRate(item.storageFeeAmount, weight) / days : 0
        return `万翔结算销售单价已含基础仓储费，仅补额外天数：计费重量${this.number3(weight)}KG ÷ 1000 × 仓储费单价${this.calcAmount(rate)}元/吨/天 × ${days}天 = ${this.calcAmount(item.storageFeeAmount)}`
      }
      const rate = this.inferTonRate(item.storageFeeAmount, weight)
      return `计费重量${this.number3(weight)}KG ÷ 1000 × 仓储费单价${this.calcAmount(rate)}元/吨 = ${this.calcAmount(item.storageFeeAmount)}`
    },
    itemHandlingFormula (item) {
      const weight = this.feeWeight(item)
      const rate = this.inferTonRate(item.handlingFeeAmount, weight)
      return `计费重量${this.number3(weight)}KG ÷ 1000 × 装卸费单价${this.calcAmount(rate)}元/吨 = ${this.calcAmount(item.handlingFeeAmount)}`
    },
    itemCodeScanFormula (item) {
      if (!itemHasScanFee(this.batchSettlementForm, item)) {
        return '当前选择不计算扫码费，扫码费按0计入。'
      }
      const boxes = Number(item.shippedBoxes || 0)
      const amount = Number(item.codeScanFeeAmount || 0)
      if (boxes > 0 && Math.abs(amount / boxes - 0.35) < 0.01) {
        return `出库箱数${boxes} × 0.35 = ${this.calcAmount(item.codeScanFeeAmount)}`
      }
      const weight = this.feeWeight(item)
      const rate = this.inferTonRate(item.codeScanFeeAmount, weight)
      return `计费重量${this.number3(weight)}KG ÷ 1000 × ${this.calcAmount(rate)}元/吨 = ${this.calcAmount(item.codeScanFeeAmount)}`
    },
    itemStampTaxFormula (item) {
      const weight = this.feeWeight(item)
      return `计费重量${this.number3(weight)}KG × 确认函含税单价${this.number6(item.unitPriceInclTax)} × 0.0006 = ${this.calcAmount(item.stampTaxAmount)}`
    },
    itemDepositFormula (item) {
      const basePrice = Number(item.baseSettlementUnitPrice || item.unitPriceInclTax || 0)
      const baseAmount = this.feeWeight(item) * basePrice
      return `保证金基数${this.preciseAmount(baseAmount)}（计费重量${this.number3(this.feeWeight(item))}KG × 基础销售单价${this.number6(basePrice)}） × 25% = ${this.preciseAmount(item.depositAmount)}，在应付金额中作为减项。`
    },
    itemSettlementPriceFormula (item) {
      const purchase = this.number6(item.unitPriceInclTax)
      const markup = this.number6(item.settlementPriceMarkup)
      const settlement = this.number6(item.settlementUnitPrice || item.unitPriceInclTax)
      if (this.batchSettlementForm.ruleType !== 'WANXIANG') {
        return `当前资方规则为${this.ruleName(this.batchSettlementForm.ruleType)}：结算销售单价直接取确认函含税单价，${purchase}。`
      }
      const extensionDays = Number(item.extensionPickupDays || 0)
      const overdueDays = Number(item.overduePickupDays || 0)
      const base = this.number6(item.baseSettlementUnitPrice || item.unitPriceInclTax)
      const extensionRate = this.number6(item.extensionPickupFeeRate || 0)
      const overdueRate = this.number6(item.overduePickupFeeRate || 0)
      const latest = item.latestPickupDate ? `，最迟提货日${item.latestPickupDate}` : ''
      return `万翔规则：基础销售单价${base}，超过冷鲜5天/冷冻20天后，延期费率${extensionRate}元/KG/天 × ${extensionDays}天；超过最迟提货日后，超期费率${overdueRate}元/KG/天 × ${overdueDays}天${latest}。结算销售单价 = 确认函含税单价${purchase} + 总单价加价${markup} = ${settlement}。`
    },
    itemGrossWeightFormula (item) {
      if (!Number(item.grossWeightFeeAmount || 0)) {
        return '当前明细未产生毛重费用。'
      }
      const grossWeight = Number(item.grossDiffWeight || 0)
      const rate = Number(item.grossFeeRate || 0)
      const days = Number(item.grossFeeDays || 0)
      return `本次计费毛重${this.number3(grossWeight)}KG ÷ 1000 × 毛重费率${this.calcAmount(rate)}元/吨/天 × ${days}天 = ${this.calcAmount(item.grossWeightFeeAmount)}。本次计费毛重由：产品总净重 ÷ 确认单整单净重 × 报关单确认毛重，再按本次出库箱数折算。`
    },
    ruleName (value) {
      const map = { RUIHEXIANG: '瑞和祥', CHAOYUE: '超跃', WANXIANG: '万翔', YUEXIU: '越秀', SHOUFA: '北京首发二融', HENGMAO: '湖北恒茂二融', DEFAULT: '默认' }
      return map[value] || value || '-'
    },
    searchHandle () { this.pageIndex = 1; this.getDataList() },
    getDataList () {
      this.dataListLoading = true
      this.$http({
        url: this.$http.adornUrl('/erp/funder-finance/loan/list'),
        method: 'get',
        params: this.$http.adornParams({ page: this.pageIndex, limit: this.pageSize, keyword: this.queryForm.keyword, status: this.queryForm.status, dueStatus: this.queryForm.dueStatus })
      }).then(({ data }) => {
        this.dataListLoading = false
        if (data && data.code === 0) {
          this.dataList = data.page.list || []
          this.totalPage = data.page.totalCount || 0
        } else {
          this.$message.error((data && data.msg) || '获取贷款明细失败')
        }
      }).catch(() => { this.dataListLoading = false })
    },
    exportLoans () {
      const loading = this.$loading({
        lock: true,
        text: '正在生成资方贷款明细，请稍候...',
        spinner: 'el-icon-loading',
        background: 'rgba(0, 0, 0, 0.35)'
      })
      this.$http({
        url: this.$http.adornUrl('/erp/funder-finance/loan/export'),
        method: 'get',
        params: this.$http.adornParams(this.queryForm),
        responseType: 'blob'
      }).then(({ data }) => {
        this.downloadExportBlob(data, '资方贷款明细.xlsx')
      }).catch(() => {
        this.$message.error('导出资方贷款明细失败')
      }).finally(() => {
        loading.close()
      })
    },
    downloadExportBlob (data, fileName) {
      const blob = data instanceof Blob ? data : new Blob([data])
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = fileName
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(link.href)
    },
    sizeChangeHandle (value) { this.pageSize = value; this.pageIndex = 1; this.getDataList() },
    currentChangeHandle (value) { this.pageIndex = value; this.getDataList() },
    dueTagType (status) {
      const map = { settled: 'success', overdue: 'danger', warning: 'warning', normal: 'info', none: 'info' }
      return map[status] || 'info'
    },
    repaymentSourceLabel (row) {
      const labels = { BATCH: '出库批次', SALE_ORDER: '销售合同', PARTIAL_REDEMPTION: '部分赎回', PRINCIPAL_ADJUSTMENT: '本金尾差调整' }
      return (labels[row.repaymentSource] || '手工') + (row.repaymentSource === 'PRINCIPAL_ADJUSTMENT' && row.status === 0 ? '（已撤销）' : '')
    },
    principalTailChanged (id) {
      this.getDataList()
      this.openDetail(id)
    },
    openDetail (id) {
      const loading = this.$loading({ lock: true, text: '正在加载贷款及还款明细...' })
      this.$http({
        url: this.$http.adornUrl(`/erp/funder-finance/loan/info/${id}`),
        method: 'get',
        params: this.$http.adornParams()
      }).then(({ data }) => {
        if (data && data.code === 0) {
          this.detailData = data.loan || {}
          this.detailVisible = true
        } else {
          this.$message.error((data && data.msg) || '获取贷款详情失败')
        }
      }).finally(() => loading.close())
    },
    openExtendDueDate (loan) {
      this.dueExtendForm = {
        id: loan.id,
        loanNo: loan.loanNo,
        oldCurrentDueDate: loan.currentDueDate || '',
        currentDueDate: loan.currentDueDate || '',
        dueExtendReason: loan.dueExtendReason || ''
      }
      this.dueExtendVisible = true
      this.$nextTick(() => this.$refs.dueExtendForm && this.$refs.dueExtendForm.clearValidate())
    },
    submitExtendDueDate () {
      this.$refs.dueExtendForm.validate(valid => {
        if (!valid) return
        this.dueExtendLoading = true
        const loading = this.$loading({ lock: true, text: '正在保存资方账期延期...' })
        this.$http({
          url: this.$http.adornUrl('/erp/funder-finance/loan/due-date/extend'),
          method: 'post',
          data: this.$http.adornData({
            id: this.dueExtendForm.id,
            currentDueDate: this.dueExtendForm.currentDueDate,
            dueExtendReason: this.dueExtendForm.dueExtendReason
          })
        }).then(({ data }) => {
          if (data && data.code === 0) {
            this.$message.success('资方账期延期已保存')
            this.dueExtendVisible = false
            this.getDataList()
          } else {
            this.$message.error((data && data.msg) || '保存资方账期延期失败')
          }
        }).catch(() => this.$message.error('保存资方账期延期请求失败')).finally(() => {
          this.dueExtendLoading = false
          loading.close()
        })
      })
    },
    openRepayment (loan) {
      this.activeLoan = Object.assign({}, loan)
      this.repaymentForm = emptyRepayment(loan.id)
      this.repaymentVisible = true
      this.$nextTick(() => this.$refs.repaymentForm && this.$refs.repaymentForm.clearValidate())
    },
    boxText (value) {
      const number = Number(value || 0)
      return Number.isInteger(number) ? String(number) : number.toFixed(3)
    },
    openPartialRedemption (loan, historyOnly = false) {
      this.partialHistoryOnly = this.dataScopeReadonly || historyOnly || Number(loan.status) === 1 || Number(loan.remainingPrincipal || 0) <= 0
      this.partialLoan = Object.assign({}, loan)
      this.partialRedemptionForm = emptyPartialRedemption(loan.id)
      if (this.partialChaoyue) this.partialRedemptionForm.principalAmount = undefined
      if (this.$refs.partialCandidateTable) this.$refs.partialCandidateTable.clearSelection()
      this.partialProductCodeQuery = ''
      this.partialProductCodeFilter = ''
      this.partialCandidateList = []
      this.partialSelectedItems = []
      this.partialHistoryList = []
      this.partialRedemptionVisible = true
      return this.loadPartialRedemptionData()
    },
    loadPartialRedemptionData () {
      this.partialRedemptionLoading = false
      const loanId = this.partialLoan.id
      const sequence = ++this.partialLoadSequence
      const reportError = error => {
        if (sequence === this.partialLoadSequence) this.$message.error(error.message || '加载部分赎回数据失败')
      }
      if (this.partialHistoryOnly) {
        // History must not depend on active-loan inventory or edit permissions.
        this.partialCandidateLoading = false
        this.partialHistoryLoading = true
        return this.refreshPartialHistory().catch(reportError).finally(() => {
          if (sequence === this.partialLoadSequence) this.partialHistoryLoading = false
        })
      }
      this.partialCandidateLoading = true
      this.partialHistoryLoading = true
      const candidates = this.$http({
        url: this.$http.adornUrl(`/erp/funder-finance/loan/partial-redemption/candidates/${loanId}`),
        method: 'get',
        params: this.$http.adornParams()
      }).then(({ data }) => {
        if (sequence !== this.partialLoadSequence) return
        if (!data || data.code !== 0) throw new Error((data && data.msg) || '获取可赎回库存失败')
        this.partialCandidateList = (data.list || []).map(item => prepareShoufaPrice(prepareSettlementBoxes(Object.assign({}, item, {
          redeemBoxes: Number(item.redeemableBoxes || 0),
          redeemWeightKg: Number(item.redeemableWeightKg || 0)
        }), 'redeemBoxes')))
      }).catch(reportError).finally(() => {
        if (sequence === this.partialLoadSequence) this.partialCandidateLoading = false
      })
      const history = this.$http({
        url: this.$http.adornUrl(`/erp/funder-finance/loan/partial-redemption/list/${loanId}`),
        method: 'get',
        params: this.$http.adornParams()
      }).then(({ data }) => {
        if (sequence !== this.partialLoadSequence) return
        if (!data || data.code !== 0) throw new Error((data && data.msg) || '获取赎回记录失败')
        this.partialHistoryList = data.list || []
      }).catch(reportError).finally(() => {
        if (sequence === this.partialLoadSequence) this.partialHistoryLoading = false
      })
      const warehouses = this.partialWarehouseOptions.length ? Promise.resolve(null) : this.$http({
        url: this.$http.adornUrl('/erp/warehouse/select'), method: 'get'
      }).then(({ data }) => {
        if (sequence !== this.partialLoadSequence) return
        if (!data || data.code !== 0) throw new Error((data && data.msg) || '获取仓库失败')
        this.partialWarehouseOptions = data.list || []
      }).catch(reportError)
      const ownerships = this.partialOwnershipOptions.length ? Promise.resolve(null) : this.$http({
        url: this.$http.adornUrl('/erp/internalentity/select'), method: 'get'
      }).then(({ data }) => {
        if (sequence !== this.partialLoadSequence) return
        if (!data || data.code !== 0) throw new Error((data && data.msg) || '获取货权主体失败')
        this.partialOwnershipOptions = data.list || []
      }).catch(reportError)
      return Promise.all([candidates, history, warehouses, ownerships])
    },
    partialSelectionChange (rows) {
      this.partialSelectedItems = Array.from(new Map((rows || []).map(item => [this.partialCandidateKey(item), item])).values())
    },
    partialCandidateKey (item) {
      return [item.stockSourceType || 'AVAILABLE', item.saleOrderItemId, item.sourceAdjustmentItemId, item.sourceInboundItemId, item.sourcePackingItemId, item.sourceBatchId].join(':')
    },
    partialFeeWeightText (item) {
      if (item.billingBasisRequired) return '请选择计费原行后计算'
      const signature = rows => (rows || []).map(row => [this.partialCandidateKey(row), row.billingConfirmItemId || '', Number(row.redeemBoxes || 0), Number(row.redeemWeightKg || 0), row.settlementBoxes == null || row.settlementBoxes === '' ? '' : Number(row.settlementBoxes), row.actualShoufaPriceEdited ? Number(row.actualShoufaPrice || 0) : 'AUTO'].join('|')).sort().join(';')
      const calculated = this.partialRedemptionForm.itemList || []
      if (signature(calculated) !== signature(this.partialSelectedItems)) return '请计算赎回费用'
      const result = calculated.find(row => this.partialCandidateKey(row) === this.partialCandidateKey(item))
      return result && result.feeWeight != null ? String(result.feeWeight) : '请计算赎回费用'
    },
    partialSecondaryValue (item, field) {
      const result = (this.partialRedemptionForm.itemList || []).find(row => this.partialCandidateKey(row) === this.partialCandidateKey(item))
      const snapshot = secondarySnapshot(result)
      return snapshot && snapshot[field] != null ? snapshot[field] : '请计算赎回费用'
    },
    partialChaoyueValue (item, field) {
      const result = (this.partialRedemptionForm.itemList || []).find(row => this.partialCandidateKey(row) === this.partialCandidateKey(item))
      const basis = chaoyueBasis(result)
      return basis && basis[field] != null ? basis[field] : '请计算赎回费用'
    },
    partialPrincipalChanged () { if (this.partialChaoyue) return this.calculatePartialRedemption() },
    partialWarehouseChange (id) {
      const item = this.partialWarehouseOptions.find(row => Number(row.id) === Number(id))
      this.partialRedemptionForm.targetWarehouseName = item ? item.warehouseName : ''
    },
    partialBoxesChanged (item) {
      if (!averageBilling(item)) return
      const value = Number(item.redeemBoxes)
      item.settlementBoxes = value > 0 && Number.isInteger(value) ? String(value) : ''
    },
    partialSettlementBoxesChanged (item) {
      if (String(item.settlementBoxes).trim() !== '' && Number(item.settlementBoxes) === 0) {
        this.$set(item, 'actualShoufaPrice', undefined)
        this.$set(item, 'actualShoufaPriceEdited', false)
      }
    },
    partialShoufaPriceChanged (item) {
      this.$set(item, 'actualShoufaPriceEdited', shoufaPriceHasValue(item.actualShoufaPrice))
    },
    partialOwnershipChange (id) {
      const item = this.partialOwnershipOptions.find(row => Number(row.id) === Number(id))
      this.partialRedemptionForm.targetOwnershipName = item ? item.entityName : ''
    },
    buildPartialRedemptionRequest () {
      return Object.assign({}, this.partialRedemptionForm, {
        loanId: this.partialLoan.id,
        itemList: this.partialSelectedItems.map(prepareShoufaPrice),
        voucherList: (this.partialRedemptionForm.voucherList || []).map(item => Object.assign({}, item, { bankSerialNo: String(item.bankSerialNo || '').trim() }))
      })
    },
    validatePartialRedemption (confirming) {
      if (this.partialHistoryOnly) return false
      if (!this.partialRedemptionForm.settlementDate) {
        this.$message.error('请选择结算日期')
        return false
      }
      if (!this.partialSelectedItems.length) {
        this.$message.error('请至少选择一条赎回库存')
        return false
      }
      const boxError = settlementBoxesError(this.partialSelectedItems)
      if (boxError) { this.$message.error(boxError); return false }
      const invalidItem = this.partialSelectedItems.find(item => Number(item.redeemBoxes || 0) <= 0 && Number(item.redeemWeightKg || 0) <= 0)
      if (invalidItem) {
        this.$message.error('本次赎回箱数和重量不能同时为0')
        return false
      }
      if (!confirming) return true
      const lineError = billingLineError(this.partialSelectedItems)
      if (lineError) { this.$message.error(lineError); return false }
      if (!this.partialRedemptionForm.targetWarehouseId || !this.partialRedemptionForm.targetOwnershipEntityId) {
        this.$message.error('请选择赎回后仓库和货权主体')
        return false
      }
      if (!this.partialSecondaryRule && this.partialRedemptionForm.ruleType !== 'WANXIANG' && this.partialRedemptionForm.ruleType !== 'YUEXIU' && Number(this.partialRedemptionForm.principalAmount || 0) <= 0 && !(this.partialChaoyue && zeroBoxPayment(this.partialSelectedItems, this.partialRedemptionForm.expectedPaymentAmount, 0))) {
        this.$message.error('请输入本次还本金额')
        return false
      }
      if (!(this.partialRedemptionForm.voucherList || []).length && !zeroBoxPayment(this.partialSelectedItems, this.partialRedemptionForm.expectedPaymentAmount, this.partialRedemptionForm.otherFeeAmount)) {
        this.$message.error('请至少上传一张打款凭证')
        return false
      }
      const invalidVoucher = this.partialRedemptionForm.voucherList.find(item => !item.paymentDate || Number(item.confirmedAmount || 0) <= 0)
      if (invalidVoucher) {
        this.$message.error('每张凭证都必须维护确认金额和打款日期')
        return false
      }
      const invalidSerialIndex = this.partialRedemptionForm.voucherList.findIndex(item => !String(item.bankSerialNo || '').trim())
      if (invalidSerialIndex >= 0) {
        this.$message.error(`请填写第${invalidSerialIndex + 1}张打款凭证的银行流水单号`)
        return false
      }
      if (this.partialRedemptionForm.voucherList.some(item => String(item.bankSerialNo || '').trim().length > 200)) {
        this.$message.error('银行流水单号不能超过200位')
        return false
      }
      const invalidBankIndex = this.partialRedemptionForm.voucherList.findIndex(item => !String(item.bankCode || '').trim())
      if (invalidBankIndex >= 0) {
        this.$message.error(`请选择第${invalidBankIndex + 1}张打款凭证的水单银行`)
        return false
      }
      return true
    },
    calculatePartialRedemption () {
      if (!this.validatePartialRedemption(false)) return Promise.resolve(false)
      const request = this.buildPartialRedemptionRequest()
      const sourceSignature = JSON.stringify(request.itemList)
      const calculationSequence = this.partialCalculationSequence = Number(this.partialCalculationSequence || 0) + 1
      const inputSignature = value => JSON.stringify([value.principalAmount, value.settlementDate])
      const headerSignature = inputSignature(request)
      const loadSequence = this.partialLoadSequence
      this.partialRedemptionLoading = true
      return this.$http({
        url: this.$http.adornUrl('/erp/funder-finance/loan/partial-redemption/calculate'),
        method: 'post',
        data: this.$http.adornData(request)
      }).then(({ data }) => {
        if (calculationSequence !== this.partialCalculationSequence || loadSequence !== this.partialLoadSequence || sourceSignature !== JSON.stringify(this.buildPartialRedemptionRequest().itemList)) return false
        if (this.partialChaoyue && headerSignature !== inputSignature(this.buildPartialRedemptionRequest())) return false
        if (!data || data.code !== 0) throw new Error((data && data.msg) || '计算部分赎回失败')
        const calculated = data.redemption || {}
        const vouchers = this.partialRedemptionForm.voucherList || []
        const warehouseOwnerChangeFee = this.partialRedemptionForm.warehouseOwnerChangeFee
        this.partialRedemptionForm = Object.assign(emptyPartialRedemption(this.partialLoan.id), this.partialRedemptionForm, calculated, { voucherList: vouchers, warehouseOwnerChangeFee })
        this.partialSelectedItems.forEach(item => {
          const result = (calculated.itemList || []).find(row => this.partialCandidateKey(row) === this.partialCandidateKey(item))
          if (result) ['billingConfirmItemId', 'billingBasisRequired', 'billingBasisJson', 'billingLineOptions', 'primaryDepositRatioJson'].forEach(key => this.$set(item, key, result[key]))
          const snapshot = secondarySnapshot(result)
          if (!snapshot) return
          this.$set(item, 'actualShoufaPrice', snapshot.actualShoufaPrice == null ? undefined : Number(snapshot.actualShoufaPrice))
          this.$set(item, 'actualShoufaPriceEdited', !!snapshot.manualShoufaPrice)
        })
        return true
      }).catch(error => {
        this.$message.error(error.message || '计算部分赎回失败')
        return false
      }).finally(() => {
        if (calculationSequence === this.partialCalculationSequence) this.partialRedemptionLoading = false
      })
    },
    showPartialCalculation (row) {
      if (!row) {
        return this.calculatePartialRedemption().then(success => {
          if (!success) return
          const original = this.partialRedemptionForm
          if (!original.calculationSnapshot) return this.$message.warning('后端尚未返回计算快照，请确认已部署新版后端')
          this.$refs.partialCalculation.open({ mode: 'SNAPSHOT', original, calculation: JSON.parse(original.calculationSnapshot) })
        })
      }
      return this.$http({ url: this.$http.adornUrl(`/erp/funder-finance/loan/partial-redemption/calculation/${row.id}`), method: 'get' }).then(({ data }) => {
        if (!data || data.code !== 0) throw new Error((data && data.msg) || '读取计算明细失败')
        this.$refs.partialCalculation.open(data.detail)
      }).catch(error => this.$message.error(error.message || '读取计算明细失败'))
    },
    recognizePartialVoucher (request) {
      const formData = new FormData()
      formData.append('file', request.file)
      this.partialVoucherPending += 1
      this.partialVoucherLoading = true
      const loading = this.$loading({ lock: true, text: '正在识别并归档部分赎回打款凭证...' })
      this.$http({
        url: this.$http.adornUrl('/erp/funder-finance/voucher/recognize'),
        method: 'post',
        data: formData,
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 1000 * 60 * 5
      }).then(({ data }) => {
        if (!data || data.code !== 0) throw new Error((data && data.msg) || '凭证识别失败')
        const voucher = data.voucher || {}
        this.partialRedemptionForm.voucherList.push({
          recognizedAmount: Number(voucher.recognizedAmount || 0),
          confirmedAmount: Number(voucher.recognizedAmount || 0),
          paymentDate: voucher.paymentDate || this.partialRedemptionForm.settlementDate,
          payerName: voucher.payerName || '',
          payeeName: voucher.payeeName || '',
          bankSerialNo: voucher.bankSerialNo || voucher.serialNo || voucher.transactionNo || '',
          bankCode: voucher.bankCode || '',
          bankName: voucher.bankName || '',
          filePath: voucher.filePath || '',
          fileName: voucher.fileName || request.file.name,
          rawText: voucher.rawText || ''
        })
        this.$message.success('凭证识别完成，请核对金额和日期')
      }).catch(error => {
        this.$message.error(error.message || '凭证识别请求失败')
      }).finally(() => {
        this.partialVoucherPending = Math.max(0, this.partialVoucherPending - 1)
        this.partialVoucherLoading = this.partialVoucherPending > 0
        loading.close()
      })
    },
    removePartialVoucher (index) {
      this.partialRedemptionForm.voucherList.splice(index, 1)
    },
    partialHistoryOtherFees (row) {
      return Number(row.storageFeeAmount || 0) + Number(row.codeScanFeeAmount || 0) + Number(row.stampTaxAmount || 0) - Number(row.depositAmount || 0) + Number(row.taxAdjustAmount || 0) + Number(row.grossWeightFeeAmount || 0) + Number(row.otherFeeAmount || 0)
    },
    partialVoucherTotal (field) {
      return (this.partialVoucherDetailList || []).reduce((sum, item) => sum + Number(item[field] || 0), 0)
    },
    partialVoucherConfirmedTotal (row) {
      return (row && row.voucherList ? row.voucherList : []).reduce((sum, item) => sum + Number(item.confirmedAmount || 0), 0)
    },
    showPartialVoucherDetail (row) {
      this.partialVoucherDetailRow = row || {}
      this.partialVoucherDetailList = row && row.voucherList ? row.voucherList : []
      this.partialVoucherDetailVisible = true
    },
    showPartialItemDetail (row) {
      this.partialItemDetailRow = row || {}
      this.partialItemDetailList = row && row.itemList ? row.itemList : []
      this.partialItemDetailVisible = true
    },
    previewPartialVoucher (voucher) {
      if (!voucher || !voucher.id) return
      const token = this.$cookie.get('token') || ''
      window.open(this.$http.adornUrl(`/erp/funder-finance/loan/partial-redemption/voucher/download/${voucher.id}?preview=1&token=${encodeURIComponent(token)}`), '_blank')
    },
    downloadPartialVoucher (voucher) {
      if (!voucher || !voucher.id) return
      const loading = this.$loading({ lock: true, text: '正在下载部分赎回凭证...' })
      this.$http({
        url: this.$http.adornUrl(`/erp/funder-finance/loan/partial-redemption/voucher/download/${voucher.id}`),
        method: 'get',
        responseType: 'blob'
      }).then(response => {
        const url = URL.createObjectURL(response.data)
        const link = document.createElement('a')
        link.href = url
        link.download = voucher.fileName || '部分赎回凭证'
        link.click()
        URL.revokeObjectURL(url)
      }).catch(() => this.$message.error('部分赎回凭证下载失败')).finally(() => loading.close())
    },
    async savePartialRedemptionDraft () {
      if (this.partialSubmitLoading || this.partialRedemptionLoading) return
      if (!this.validatePartialRedemption(false)) return
      if (this.$refs && this.$refs.partialWarehouseCounts && !await this.$refs.partialWarehouseCounts.validate()) return
      if (this.partialSubmitLoading || this.partialRedemptionLoading || this.partialRedemptionVisible === false || this._isDestroyed) return
      this.partialSubmitLoading = true
      const loading = this.$loading({ lock: true, text: '正在保存部分赎回草稿...' })
      this.calculatePartialRedemption().then(success => {
        if (!success) return null
        const lineError = billingLineError(this.partialSelectedItems)
        if (lineError) { this.$message.error(lineError); return null }
        return this.$http({
          url: this.$http.adornUrl('/erp/funder-finance/loan/partial-redemption/draft'),
          method: 'post',
          data: this.$http.adornData(this.buildPartialRedemptionRequest())
        })
      }).then(response => {
        if (!response) return
        const data = response.data
        if (!data || data.code !== 0) throw new Error((data && data.msg) || '保存部分赎回草稿失败')
        this.partialRedemptionForm.id = data.redemption && data.redemption.id
        this.$message.success('部分赎回草稿已保存')
        return this.refreshPartialHistory()
      }).catch(error => this.$message.error(error.message || '保存部分赎回草稿失败')).finally(() => {
        this.partialSubmitLoading = false
        loading.close()
      })
    },
    async confirmPartialRedemption () {
      if (this.partialSubmitLoading || this.partialRedemptionLoading) return
      if (!this.validatePartialRedemption(true)) return
      if (this.$refs && this.$refs.partialWarehouseCounts && !await this.$refs.partialWarehouseCounts.validate()) return
      if (this.partialSubmitLoading || this.partialRedemptionLoading || this.partialRedemptionVisible === false || this._isDestroyed) return
      this.partialSubmitLoading = true
      let loading = this.$loading({ lock: true, text: '正在核对部分赎回费用...' })
      try {
        const success = await this.calculatePartialRedemption()
        loading.close(); loading = null
        if (!success || !this.validatePartialRedemption(true)) return
        const version = () => ({
          payload: this.buildPartialRedemptionRequest(),
          calculated: this.partialRedemptionForm.itemList,
          sequence: this.partialLoadSequence,
          historyOnly: this.partialHistoryOnly,
          loanId: this.partialLoan.id
        })
        const original = JSON.stringify(version())
        const { boxWeightRows, confirmBoxWeight } = await import('@/utils/box-weight-warning')
        if (original !== JSON.stringify(version())) { this.$message.warning('赎回资料已变化，请重新计算后提交'); return }
        const notice = '确认后将立即调整库存仓库和货权、同步销售占用货源，并减少贷款剩余本金，且不能修改。请核对后继续。'
        if (!await confirmBoxWeight(this, () => boxWeightRows(this.partialRedemptionForm.itemList || [], 'REDEMPTION'), { title: '确认部分赎回', notice, version })) return
        if (!this.validatePartialRedemption(true)) return
        loading = this.$loading({ lock: true, text: '正在确认部分赎回并更新库存...' })
        const response = await this.$http({
          url: this.$http.adornUrl('/erp/funder-finance/loan/partial-redemption/confirm'),
          method: 'post',
          data: this.$http.adornData(this.buildPartialRedemptionRequest())
        })
        const data = response.data
        if (!data || data.code !== 0) throw new Error((data && data.msg) || '确认部分赎回失败')
        this.$message.success('部分赎回已确认，库存、货权和贷款本金已同步更新')
        this.partialRedemptionVisible = false
        this.getDataList()
      } catch (error) {
        this.$message.error(error.message || '确认部分赎回失败')
      } finally {
        this.partialSubmitLoading = false
        if (loading) loading.close()
      }
    },
    refreshPartialHistory () {
      const sequence = this.partialLoadSequence
      return this.$http({
        url: this.$http.adornUrl(`/erp/funder-finance/loan/partial-redemption/list/${this.partialLoan.id}`),
        method: 'get',
        params: this.$http.adornParams()
      }).then(({ data }) => {
        if (sequence !== this.partialLoadSequence) return
        if (!data || data.code !== 0) throw new Error((data && data.msg) || '加载部分赎回记录失败')
        this.partialHistoryList = data.list || []
      })
    },
    editPartialDraft (row) {
      if (this.partialHistoryOnly) return
      if (this.partialCandidateLoading) {
        this.$message.warning('赎回库存正在加载，请稍后编辑草稿')
        return
      }
      this.partialRedemptionLoading = true
      this.$http({
        url: this.$http.adornUrl(`/erp/funder-finance/loan/partial-redemption/info/${row.id}`),
        method: 'get',
        params: this.$http.adornParams()
      }).then(({ data }) => {
        if (!data || data.code !== 0) throw new Error((data && data.msg) || '加载部分赎回草稿失败')
        const draft = data.redemption || {}
        this.partialRedemptionForm = Object.assign(emptyPartialRedemption(this.partialLoan.id), draft)
        const selectedKeys = new Set((draft.itemList || []).map(item => this.partialCandidateKey(item)))
        const draftMap = {}
        ;(draft.itemList || []).forEach(item => { draftMap[this.partialCandidateKey(item)] = item })
        this.$nextTick(() => {
          this.partialCandidateList.forEach(candidate => {
            const saved = draftMap[this.partialCandidateKey(candidate)]
            if (saved) {
              candidate.redeemBoxes = Number(saved.redeemBoxes || 0)
              candidate.redeemWeightKg = Number(saved.redeemWeightKg || 0)
              candidate.settlementBoxes = saved.settlementBoxes == null ? '' : String(saved.settlementBoxes)
              this.$set(candidate, 'billingBasisJson', saved.billingBasisJson || null)
              this.$set(candidate, 'billingConfirmItemId', saved.billingConfirmItemId || null)
              const snapshot = secondarySnapshot(saved)
              if (snapshot) {
                this.$set(candidate, 'actualShoufaPrice', snapshot.actualShoufaPrice == null ? undefined : Number(snapshot.actualShoufaPrice))
                this.$set(candidate, 'actualShoufaPriceEdited', !!snapshot.manualShoufaPrice)
              }
            }
            this.$refs.partialCandidateTable.toggleRowSelection(candidate, selectedKeys.has(this.partialCandidateKey(candidate)))
          })
        })
      }).catch(error => this.$message.error(error.message || '加载部分赎回草稿失败')).finally(() => {
        this.partialRedemptionLoading = false
      })
    },
    deletePartialRedemption (row) {
      const confirmed = Number(row.status) === 1
      const confirmPromise = confirmed
        ? this.$prompt(
          `撤销后将恢复贷款本金、利息、库存仓库、货权及销售占用，并永久删除赎回记录和凭证。赎回单号：${row.redemptionNo}。请输入删除原因：`,
          '撤销并删除部分赎回',
          {
            type: 'warning',
            confirmButtonText: '确认撤销并删除',
            cancelButtonText: '取消',
            inputPlaceholder: '请输入删除原因',
            inputValidator: value => (value && value.trim()) ? true : '请输入删除原因'
          }
        ).then(({ value }) => value.trim())
        : this.$confirm(`确认删除部分赎回草稿 ${row.redemptionNo} 吗？`, '删除草稿', {
          type: 'warning',
          confirmButtonText: '确认删除',
          cancelButtonText: '取消'
        }).then(() => '删除草稿')
      confirmPromise.then(deleteReason => {
        const loading = this.$loading({
          lock: true,
          text: confirmed ? '正在撤销赎回并恢复贷款及库存...' : '正在删除部分赎回草稿...'
        })
        this.$http({
          url: this.$http.adornUrl('/erp/funder-finance/loan/partial-redemption/delete'),
          method: 'post',
          data: this.$http.adornData({ redemptionId: row.id, deleteReason })
        }).then(({ data }) => {
          if (!data || data.code !== 0) throw new Error((data && data.msg) || '删除部分赎回失败')
          this.$message.success(confirmed ? '部分赎回已撤销删除，贷款及库存已恢复' : '部分赎回草稿已删除')
          this.partialRedemptionVisible = false
          this.getDataList()
        }).catch(error => this.$message.error(error.message || '删除部分赎回失败')).finally(() => {
          loading.close()
        })
      }).catch(() => {})
    },
    openBatchSettlement () {
      this.settlementMode = 'BATCH'
      this.batchSettlementForm = Object.assign(emptyBatchSettlement(), { settlementSource: 'BATCH' })
      this.batchSettlementVisible = true
      this.batchSettlementLoading = true
      this.searchBatchOptions('').finally(() => {
        this.batchSettlementLoading = false
      })
    },
    openSaleOrderSettlement () {
      this.settlementMode = 'SALE_ORDER'
      this.batchSettlementForm = Object.assign(emptyBatchSettlement(), { settlementSource: 'SALE_ORDER', includeCodeScanFee: 0 })
      this.batchSettlementVisible = true
      this.batchSettlementLoading = true
      this.searchSaleOrderOptions('').finally(() => {
        this.batchSettlementLoading = false
      })
    },
    searchBatchOptions (keyword) {
      this.batchOptionLoading = true
      return this.$http({
        url: this.$http.adornUrl('/erp/funder-finance/loan/batch-options'),
        method: 'get',
        params: this.$http.adornParams({ keyword })
      }).then(({ data }) => {
        if (data && data.code === 0) {
          this.batchOptions = data.list || []
        } else {
          this.$message.error((data && data.msg) || '获取出库批次失败')
        }
      }).finally(() => {
        this.batchOptionLoading = false
      })
    },
    batchSettlementBatchChange () {
      this.batchSettlementForm.confirmedPrincipalAmount = undefined
      this.batchSettlementForm.contractPrincipalList = []
      this.batchSettlementForm.itemList = []
      this.batchSettlementForm.includeCodeScanFee = null
      this.batchSettlementForm.outboundBatchCodeScanFee = null
      this.batchSettlementForm.codeScanFeeChoiceAllowed = false
      this.calculateBatchSettlement()
    },
    searchSaleOrderOptions (keyword) {
      this.batchOptionLoading = true
      return this.$http({
        url: this.$http.adornUrl('/erp/funder-finance/loan/sale-order-options'),
        method: 'get',
        params: this.$http.adornParams({ keyword })
      }).then(({ data }) => {
        if (data && data.code === 0) {
          this.saleOrderOptions = data.list || []
        } else {
          this.$message.error((data && data.msg) || '获取销售合同失败')
        }
      }).finally(() => {
        this.batchOptionLoading = false
      })
    },
    batchContractPrincipalInput (rows) {
      this.batchSettlementForm.confirmedPrincipalAmount = contractPrincipalTotal(rows)
    },
    calculateBatchSettlement () {
      const calcToken = ++this.batchSettlementCalcToken
      const boxError = settlementBoxesError(this.batchSettlementForm.itemList)
      if (boxError) { this.batchSettlementLoading = false; return this.$message.warning(boxError) }
      const principalError = contractPrincipalError(this.batchSettlementForm.contractPrincipalList)
      if (principalError) { this.batchSettlementLoading = false; return this.$message.warning(principalError) }
      if (this.settlementMode === 'BATCH' && !this.batchSettlementForm.outboundBatchId) return
      if (this.settlementMode === 'SALE_ORDER' && !this.batchSettlementForm.saleOrderId) return
      if (!this.batchSettlementForm.settlementDate) return
      const selectedScanFee = this.batchSettlementForm.includeCodeScanFee
      const requestIncludeCodeScanFee = this.settlementMode === 'SALE_ORDER'
        ? Number(selectedScanFee || 0) : (selectedScanFee === 0 || selectedScanFee === 1 ? selectedScanFee : null)
      const keepFile = {
        recognizedPaymentAmount: this.batchSettlementForm.recognizedPaymentAmount,
        confirmedPaymentAmount: this.batchSettlementForm.confirmedPaymentAmount,
        filePath: this.batchSettlementForm.filePath,
        fileName: this.batchSettlementForm.fileName,
        rawText: this.batchSettlementForm.rawText,
        remark: this.batchSettlementForm.remark,
        handlingFeeReason: this.batchSettlementForm.handlingFeeReason
      }
      const requestForm = Object.assign({}, this.batchSettlementForm, {
        settlementSource: this.settlementMode,
        includeCodeScanFee: requestIncludeCodeScanFee
      })
      const inputSignature = value => JSON.stringify([value.outboundBatchId, value.saleOrderId, value.settlementDate, value.confirmedPrincipalAmount, contractPrincipalSignature(value)])
      const principalSignature = inputSignature(requestForm)
      this.batchSettlementLoading = true
      return this.$http({
        url: this.$http.adornUrl(this.settlementMode === 'SALE_ORDER' ? '/erp/funder-finance/loan/sale-order-settlement/calculate' : '/erp/funder-finance/loan/batch-settlement/calculate'),
        method: 'post',
        data: this.$http.adornData(requestForm)
      }).then(({ data }) => {
        if (calcToken !== this.batchSettlementCalcToken) {
          return
        }
        if (data && data.settlement && data.settlement.ruleType === 'CHAOYUE' && principalSignature !== inputSignature(this.batchSettlementForm)) return
        if (data && data.code === 0) {
          this.batchSettlementForm = Object.assign(emptyBatchSettlement(), data.settlement || {}, keepFile)
          if (this.settlementMode === 'SALE_ORDER') this.batchSettlementForm.includeCodeScanFee = requestIncludeCodeScanFee
          this.batchSettlementForm.confirmedPaymentAmount = this.batchSettlementForm.expectedPaymentAmount || 0
        } else {
          this.$message.error((data && data.msg) || '计算批次结算失败')
        }
      }).catch(() => {
        this.$message.error('计算批次结算请求失败')
      }).finally(() => {
        if (calcToken === this.batchSettlementCalcToken) {
          this.batchSettlementLoading = false
        }
      })
    },
    recognizeBatchVoucher (request) {
      const formData = new FormData()
      formData.append('file', request.file)
      this.batchRecognizeLoading = true
      const loading = this.$loading({ lock: true, text: '正在识别并归档资方还款凭证...' })
      this.$http({
        url: this.$http.adornUrl('/erp/funder-finance/voucher/recognize'),
        method: 'post',
        data: formData,
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 1000 * 60 * 5
      }).then(({ data }) => {
        if (data && data.code === 0) {
          const voucher = data.voucher || {}
          this.batchSettlementForm.recognizedPaymentAmount = Number(voucher.recognizedAmount || 0)
          this.batchSettlementForm.confirmedPaymentAmount = Number(voucher.recognizedAmount || 0)
          this.batchSettlementForm.settlementDate = voucher.paymentDate || this.batchSettlementForm.settlementDate
          this.batchSettlementForm.filePath = voucher.filePath || ''
          this.batchSettlementForm.fileName = voucher.fileName || request.file.name
          this.batchSettlementForm.rawText = voucher.rawText || ''
          this.calculateBatchSettlement()
          this.$message.success('资方还款凭证识别完成，请核对金额和日期')
        } else {
          this.$message.error((data && data.msg) || '资方还款凭证识别失败')
        }
      }).catch(() => this.$message.error('资方还款凭证识别请求失败')).finally(() => {
        this.batchRecognizeLoading = false
        loading.close()
      })
    },
    confirmBatchSettlement () {
      const principalError = contractPrincipalError(this.batchSettlementForm.contractPrincipalList)
      if (principalError) return this.$message.error(principalError)
      if (this.settlementMode === 'BATCH' && this.batchSettlementForm.scanFeeByItem) {
        const scanError = scanFeeRowsError(this.batchSettlementForm.itemList)
        if (scanError) return this.$message.error(scanError)
      } else if (this.settlementMode === 'BATCH' && this.batchSettlementForm.includeCodeScanFee !== 0 && this.batchSettlementForm.includeCodeScanFee !== 1) return this.$message.error('请明确选择是否有扫码费；批次已有值时直接沿用')
      const boxError = settlementBoxesError(this.batchSettlementForm.itemList)
      if (boxError) return this.$message.error(boxError)
      const noPayment = this.settlementMode === 'BATCH' && zeroBoxPayment(this.batchSettlementForm.itemList, this.batchSettlementForm.expectedPaymentAmount, this.batchSettlementForm.otherFeeAmount)
      if (this.settlementMode === 'BATCH' && !this.batchSettlementForm.outboundBatchId) {
        this.$message.error('请选择出库批次')
        return
      }
      if (this.settlementMode === 'SALE_ORDER' && !this.batchSettlementForm.saleOrderId) {
        this.$message.error('请选择销售合同')
        return
      }
      if (!this.batchSettlementForm.filePath && !noPayment) {
        this.$message.error('请先上传资方还款凭证')
        return
      }
      if (this.settlementMode === 'SALE_ORDER' && Number(this.batchSettlementForm.otherFeeAmount || 0) > 0 && !this.batchSettlementForm.handlingFeeReason) {
        this.$message.error('录入手续费时必须填写手续费原因')
        return
      }
      if (Number(this.batchSettlementForm.confirmedPaymentAmount || 0) < 0 || (Number(this.batchSettlementForm.confirmedPaymentAmount || 0) === 0 && !noPayment)) {
        this.$message.error('确认应付金额必须大于0')
        return
      }
      this.batchSubmitLoading = true
      const loading = this.$loading({ lock: true, text: this.settlementMode === 'SALE_ORDER' ? '正在确认销售合同还款...' : '正在确认批次还款...' })
      this.$http({
        url: this.$http.adornUrl(this.settlementMode === 'SALE_ORDER' ? '/erp/funder-finance/loan/sale-order-settlement/confirm' : '/erp/funder-finance/loan/batch-settlement/confirm'),
        method: 'post',
        data: this.$http.adornData(Object.assign({}, this.batchSettlementForm, { settlementSource: this.settlementMode }))
      }).then(({ data }) => {
        if (data && data.code === 0) {
          this.$message.success(this.settlementMode === 'SALE_ORDER' ? '销售合同还款已确认' : '批次还款已确认')
          this.batchSettlementVisible = false
          this.getDataList()
        } else {
          this.$message.error((data && data.msg) || '确认还款失败')
        }
      }).catch(() => this.$message.error('确认还款请求失败')).finally(() => {
        this.batchSubmitLoading = false
        loading.close()
      })
    },
    calculateRepayment () {
      if (!this.repaymentForm.loanId || Number(this.repaymentForm.repaymentPrincipal || 0) <= 0 || !this.repaymentForm.repaymentDate) return
      this.$http({
        url: this.$http.adornUrl('/erp/funder-finance/loan/repayment/calculate'),
        method: 'post',
        data: this.$http.adornData(this.repaymentForm)
      }).then(({ data }) => {
        if (data && data.code === 0) {
          this.repaymentForm = Object.assign({}, this.repaymentForm, data.repayment || {})
        } else {
          this.$message.error((data && data.msg) || '计算还款金额失败')
        }
      })
    },
    recognizeRepaymentVoucher (request) {
      const formData = new FormData()
      formData.append('file', request.file)
      this.recognizeLoading = true
      const loading = this.$loading({ lock: true, text: '正在识别并归档还款凭证...' })
      this.$http({
        url: this.$http.adornUrl('/erp/funder-finance/voucher/recognize'),
        method: 'post',
        data: formData,
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 1000 * 60 * 5
      }).then(({ data }) => {
        if (data && data.code === 0) {
          const voucher = data.voucher || {}
          this.repaymentForm.recognizedAmount = Number(voucher.recognizedAmount || 0)
          this.repaymentForm.modifiedAmount = Number(voucher.recognizedAmount || 0)
          this.repaymentForm.repaymentDate = voucher.paymentDate || this.repaymentForm.repaymentDate
          this.repaymentForm.filePath = voucher.filePath || ''
          this.repaymentForm.fileName = voucher.fileName || request.file.name
          this.repaymentForm.rawText = voucher.rawText || ''
          this.calculateRepayment()
          this.$message.success('还款凭证识别完成，请核对金额和日期')
        } else {
          this.$message.error((data && data.msg) || '还款凭证识别失败')
        }
      }).catch(() => this.$message.error('还款凭证识别请求失败')).finally(() => {
        this.recognizeLoading = false
        loading.close()
      })
    },
    confirmRepayment () {
      this.$refs.repaymentForm.validate(valid => {
        if (!valid) return
        if (Number(this.repaymentForm.repaymentPrincipal || 0) <= 0) {
          this.$message.error('本次归还本金必须大于0')
          return
        }
        if (Number(this.repaymentForm.handlingFeeAmount || 0) > 0 && !this.repaymentForm.handlingFeeReason) {
          this.$message.error('填写手续费时必须填写手续费原因')
          return
        }
        this.submitLoading = true
        const loading = this.$loading({ lock: true, text: '正在确认还款...' })
        this.$http({
          url: this.$http.adornUrl('/erp/funder-finance/loan/repayment/confirm'),
          method: 'post',
          data: this.$http.adornData(this.repaymentForm)
        }).then(({ data }) => {
          if (data && data.code === 0) {
            this.$message.success(this.amountMismatch ? '还款已确认，金额差异已记录' : '还款已确认')
            this.repaymentVisible = false
            this.getDataList()
          } else {
            this.$message.error((data && data.msg) || '确认还款失败')
          }
        }).catch(() => this.$message.error('确认还款请求失败')).finally(() => {
          this.submitLoading = false
          loading.close()
        })
      })
    },
    downloadRepayment (id, fileName) {
      const loading = this.$loading({ lock: true, text: '正在下载还款凭证...' })
      this.$http({
        url: this.$http.adornUrl(`/erp/funder-finance/repayment/download/${id}`),
        method: 'get',
        responseType: 'blob'
      }).then(response => {
        const url = URL.createObjectURL(response.data)
        const link = document.createElement('a')
        link.href = url
        link.download = fileName || '还款凭证'
        link.click()
        URL.revokeObjectURL(url)
      }).finally(() => loading.close())
    },
    previewRepayment (id) {
      const token = this.$cookie.get('token') || ''
      window.open(this.$http.adornUrl(`/erp/funder-finance/repayment/download/${id}?preview=1&token=${encodeURIComponent(token)}`), '_blank')
    }
  }
}
</script>

<style scoped>
.mod-funder-loan .el-pagination { margin-top: 15px; text-align: right; }
.file-name { margin-left: 12px; color: #606266; }
.bank-voucher-tip { color: #909399; font-size: 12px; line-height: 20px; margin-top: 4px; }
.amount-warning { color: #d93025; font-weight: 700; padding: 0 0 12px 150px; }
.fee-explain-field { display: flex; align-items: center; gap: 8px; }
.fee-explain-field .el-input { flex: 1; }
.fee-summary-card { border: 1px solid #dcdfe6; border-radius: 6px; padding: 12px 14px; margin-bottom: 18px; background: #fbfdff; }
.fee-summary-head { display: flex; align-items: center; justify-content: space-between; font-weight: 700; color: #303133; margin-bottom: 10px; }
.fee-summary-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.fee-summary-item { border: 1px solid #ebeef5; border-radius: 4px; padding: 10px 12px; background: #fff; display: flex; align-items: center; justify-content: space-between; color: #606266; }
.fee-summary-item strong { color: #17b3a3; font-size: 16px; }
.other-fee-total { margin-top: 10px; text-align: right; font-weight: 700; color: #303133; }
.settlement-price-icon { margin-left: 6px; color: #17b3a3; cursor: pointer; font-size: 14px; }
.settlement-price-explain { line-height: 22px; color: #303133; word-break: break-all; }
/deep/ .batch-settlement-dialog .el-dialog__body { max-height: calc(100vh - 190px); overflow-y: auto; padding-bottom: 12px; }
.batch-settlement-item-table { margin-top: 4px; }
.partial-redemption-form { margin-top: 16px; }
.partial-scan-fee-item /deep/ .el-form-item__content { min-width: 150px; }
.partial-scan-fee-item /deep/ .el-switch { white-space: nowrap; }
.partial-section-title { margin: 16px 0 10px; padding-left: 10px; border-left: 3px solid #17b3a3; font-size: 15px; font-weight: 700; color: #303133; }
.partial-action-row { display: flex; align-items: center; justify-content: space-between; margin-top: 10px; color: #606266; }
.partial-summary { margin: 14px 0; }
.partial-summary .el-col > div { min-height: 64px; padding: 10px 12px; border: 1px solid #e5eaf0; border-radius: 5px; background: #f8fbfb; color: #606266; }
.partial-summary strong { display: block; margin-top: 6px; color: #17b3a3; font-size: 16px; }
.history-title { margin-top: 18px; }
.partial-history-vouchers { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 10px; }
.partial-history-voucher { white-space: nowrap; }
.partial-history-voucher .el-button + .el-button { margin-left: 4px; }
.partial-delete-button { color: #f56c6c; }
.partial-voucher-detail-header { margin-bottom: 12px; color: #606266; }
.partial-voucher-detail-total { display: flex; justify-content: flex-end; gap: 28px; padding-top: 12px; color: #606266; }
.partial-voucher-detail-total strong { color: #17b3a3; font-size: 16px; }
/deep/ .partial-redemption-dialog .el-dialog__body { max-height: calc(100vh - 150px); overflow-y: auto; padding-top: 10px; }
/deep/ .partial-redemption-dialog .el-dialog__footer { border-top: 1px solid #ebeef5; padding-top: 12px; }
</style>
