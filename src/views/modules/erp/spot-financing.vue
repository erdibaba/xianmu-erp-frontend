<template>
  <div class="mod-spot-financing">
    <el-form :inline="true" :model="queryForm">
      <el-form-item>
        <el-input v-model="queryForm.keyword" clearable placeholder="融资单号/确认函合同号/资方" @keyup.enter.native="searchHandle()"></el-input>
      </el-form-item>
      <el-form-item>
        <el-select v-model="queryForm.status" clearable placeholder="融资状态" @change="searchHandle()">
          <el-option label="融资生效" :value="1"></el-option>
          <el-option label="贷款结清" :value="2"></el-option>
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" @click="searchHandle()">查询</el-button>
        <el-button v-if="isAuth('erp:spotfinance:save')" type="success" @click="openCreate">新增现货融资</el-button>
      </el-form-item>
    </el-form>

    <el-table :data="dataList" border stripe v-loading="dataListLoading">
      <el-table-column prop="financingNo" label="融资单号" min-width="190"></el-table-column>
      <el-table-column prop="confirmContractNo" label="确认函合同号" width="155" show-overflow-tooltip></el-table-column>
      <el-table-column prop="funderName" label="资方" min-width="190" show-overflow-tooltip></el-table-column>
      <el-table-column prop="paymentDate" label="来款日期" width="120" align="center"></el-table-column>
      <el-table-column label="库存货值参考" width="150" align="right"><template slot-scope="scope">{{ money(scope.row.referenceStockValue) }}</template></el-table-column>
      <el-table-column label="融资本金" width="150" align="right"><template slot-scope="scope"><strong>{{ money(scope.row.modifiedAmount) }}</strong></template></el-table-column>
      <el-table-column label="货值核对" width="105" align="center">
        <template slot-scope="scope"><el-tag :type="scope.row.overReferenceFlag === 1 ? 'danger' : 'success'" size="small">{{ scope.row.overReferenceFlag === 1 ? '超过参考' : '未超过' }}</el-tag></template>
      </el-table-column>
      <el-table-column prop="loanNo" label="贷款编号" min-width="185"></el-table-column>
      <el-table-column label="剩余本金" width="145" align="right"><template slot-scope="scope">{{ money(scope.row.remainingPrincipal) }}</template></el-table-column>
      <el-table-column label="保证金登记" width="115" align="center"><template slot-scope="scope">{{ scope.row.depositRequired === 1 ? (scope.row.depositMissingCount > 0 ? `待补${scope.row.depositMissingCount}个合同` : '已登记') : '不需要' }}</template></el-table-column>
      <el-table-column label="已登记保证金" width="140" align="right"><template slot-scope="scope">{{ money(scope.row.depositTotal) }}</template></el-table-column>
      <el-table-column label="状态" width="100" align="center">
        <template slot-scope="scope"><el-tag :type="scope.row.status === 2 ? 'info' : 'warning'" size="small">{{ scope.row.status === 2 ? '贷款结清' : '融资生效' }}</el-tag></template>
      </el-table-column>
      <el-table-column prop="createTime" label="创建时间" width="160" show-overflow-tooltip></el-table-column>
      <el-table-column prop="createUserName" label="创建人" width="120" show-overflow-tooltip></el-table-column>
      <el-table-column fixed="right" label="操作" width="240" align="center">
        <template slot-scope="scope">
          <el-button type="text" size="small" @click="openDetail(scope.row.id)">详情</el-button>
          <el-button type="text" size="small" @click="openDetail(scope.row.id)">查看凭证</el-button>
          <el-button v-if="isAuth('erp:spotfinance:deposit') && scope.row.depositRequired === 1 && scope.row.depositMissingCount > 0" type="text" size="small" @click="openDeposit(scope.row.id)">补保证金</el-button>
          <el-button v-if="isAuth('erp:spotfinance:deposit') && scope.row.depositRatioMissingCount > 0" type="text" size="small" @click="openDeposit(scope.row.id, true)">补保证金比例</el-button>
          <el-button v-if="isAuth('erp:spotfinance:price-supplement') && scope.row.refinancingPriceMissingCount > 0" type="text" size="small" @click="$refs.priceSupplement.open(scope.row.id)">补二融价</el-button>
          <el-button v-if="isAuth('erp:spotfinance:ownership-supplement') && scope.row.confirmAttributionMissingCount > 0" type="text" size="small" @click="$refs.ownershipSupplement.open(scope.row.id)">补归属公司</el-button>
        </template>
      </el-table-column>
    </el-table>
    <el-pagination
      :current-page="pageIndex" :page-size="pageSize" :page-sizes="[10, 20, 50, 100]" :total="totalPage"
      layout="total, sizes, prev, pager, next, jumper" @size-change="sizeChangeHandle" @current-change="currentChangeHandle">
    </el-pagination>

    <el-dialog title="新增现货融资" :visible.sync="createVisible" width="1280px" top="5vh" :close-on-click-modal="false" :close-on-press-escape="!submitLoading" :show-close="!submitLoading" @closed="resetCreateState">
      <el-alert
        title="仅可融资内部主体货权库存。销售单已占用但未实际出库的库存也可融资；若已建立待出库批次，必须将该批次全部计划明细融资给同一资方。已上传出库回单、已开始费用对账或已完成的批次不可融资。"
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
              <el-select v-model="financeForm.funderId" filterable remote clearable :remote-method="searchFunders" :loading="funderLoading" placeholder="输入资方编码或名称搜索" style="width:100%" @change="funderChanged">
                <el-option v-for="item in funderOptions" :key="item.id" :value="item.id" :label="item.partnerName">
                  <span>{{ item.partnerName }}</span><span class="option-extra">{{ item.partnerCode || '' }}</span>
                </el-option>
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="确认函归属公司" prop="confirmAttributionEntityId">
              <el-select v-model="financeForm.confirmAttributionEntityId" filterable clearable :loading="attributionEntityLoading" placeholder="请选择内部主体" style="width:100%" @change="attributionEntityChanged">
                <el-option v-for="item in attributionEntityOptions" :key="item.id" :value="item.id" :label="item.entityName">
                  <span>{{ item.entityName }}</span><span class="option-extra">{{ item.entityCode || '' }}</span>
                </el-option>
              </el-select>
            </el-form-item>
          </el-col>
          <el-col v-if="isShoufaFunder" :span="12"><el-form-item label="首发结算方式" required><el-select v-model="financeForm.shoufaMode" clearable placeholder="请选择，历史不自动推断" style="width:100%"><el-option label="直接首发" value="DIRECT"></el-option><el-option label="首发－永德利" value="YONGDELI"></el-option></el-select></el-form-item></el-col>
          <el-col :span="12">
            <el-form-item label="来款日期" prop="paymentDate"><el-date-picker v-model="financeForm.paymentDate" type="date" value-format="yyyy-MM-dd" style="width:100%"></el-date-picker></el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="确认融资本金" prop="modifiedAmount"><el-input-number v-model="financeForm.modifiedAmount" :min="0" :precision="2" :controls="false" style="width:100%" @change="financingAmountChange"></el-input-number></el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="资方来款水单" prop="filePath">
              <el-upload action="#" multiple :disabled="submitLoading" :show-file-list="false" :http-request="recognizeVoucher" accept=".jpg,.jpeg,.png,.jfif,.bmp,.pdf">
                <el-button type="primary" plain :loading="recognizeLoading">上传并识别水单</el-button>
              </el-upload>
              <div v-for="(file, index) in financeForm.voucherFiles" :key="file.filePath" class="file-name">
                {{ index + 1 }}. {{ file.fileName }}
                <el-button type="text" :disabled="submitLoading || recognizeLoading" @click="removeVoucher(index)">删除</el-button>
              </div>
              <span v-if="!financeForm.voucherFiles.length">尚未上传</span>
              <div class="support-tip">支持多选或分次追加。仅第一份识别结果带入金额，追加附件不累加金额，请核对确认融资本金；融资确认后附件不可变更。</div>
              <div class="support-tip">支持浦发银行、建设银行、工商银行、兴业银行、农业发展银行、中国银行样本。</div>
            </el-form-item>
          </el-col>
        </el-row>

        <div class="section-head allocation-head">
          <strong>合同融资本金分摊</strong>
          <span>分摊合计 {{ money(allocationTotal) }}，差额 {{ money(allocationDiff) }}</span>
        </div>
        <el-table :data="contractAllocations" border size="small" max-height="220" empty-text="请先选择确认函合同">
          <el-table-column prop="confirmContractNo" label="确认函合同号" width="155" show-overflow-tooltip></el-table-column>
          <el-table-column label="所选库存参考货值" width="145" align="right" show-overflow-tooltip><template slot-scope="scope">{{ contractMissingPrice(scope.row.confirmId) ? '采购价未匹配' : money(scope.row.referenceStockValue) }}</template></el-table-column>
          <el-table-column label="分摊融资本金" width="210">
            <template slot-scope="scope"><el-input-number v-model="scope.row.allocatedPrincipal" :min="0" :precision="2" :controls="false" size="small" style="width:175px" @change="allocationChange(scope.$index)"></el-input-number></template>
          </el-table-column>
          <el-table-column label="货值核对" width="120" align="center">
            <template slot-scope="scope"><el-tag v-if="contractMissingPrice(scope.row.confirmId)" type="warning" size="small">待核对采购价</el-tag><el-tag v-else :type="Number(scope.row.allocatedPrincipal || 0) > Number(scope.row.referenceStockValue || 0) ? 'danger' : 'success'" size="small">{{ Number(scope.row.allocatedPrincipal || 0) > Number(scope.row.referenceStockValue || 0) ? '超过参考' : '未超过' }}</el-tag></template>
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
          <span>已选 {{ selectedRows.length }} 条，{{ selectedBoxes }} 箱，{{ quantity(selectedWeight) }} KG，参考货值 {{ selectedMissingPrice ? '待核对采购价' : money(selectedReferenceAmount) }}</span>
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
          <el-table-column prop="temperatureZone" label="温区" width="85"></el-table-column>
          <el-table-column prop="productionDate" label="生产日期" width="110"></el-table-column>
          <el-table-column prop="expiryDate" label="过期日期" width="110"></el-table-column>
          <el-table-column prop="unlockedBoxes" label="未占用箱数" width="105" align="right"></el-table-column>
          <el-table-column prop="saleLockedBoxes" label="销售锁定箱数" width="120" align="right"></el-table-column>
          <el-table-column prop="availableBoxes" label="可融资箱数" width="105" align="right"></el-table-column>
          <el-table-column label="本次融资箱数" width="145">
            <template slot-scope="scope"><el-input-number v-model="scope.row.financingBoxes" :min="0" :max="Number(scope.row.availableBoxes)" :precision="3" :step="0.001" :controls="false" size="small" style="width:115px" @change="financingBoxesChange(scope.row)"></el-input-number></template>
          </el-table-column>
          <el-table-column label="可融资重量KG" width="130" align="right"><template slot-scope="scope">{{ quantity(scope.row.availableWeightKg) }}</template></el-table-column>
          <el-table-column label="本次融资重量KG" width="165"><template slot-scope="scope"><el-input-number v-model="scope.row.financingWeightKg" :min="0" :max="Number(scope.row.availableWeightKg)" :precision="6" :controls="false" size="small" style="width:140px" @change="syncAllocationReferences"></el-input-number></template></el-table-column>
          <el-table-column label="含税采购单价" width="125" align="right"><template slot-scope="scope">{{ missingPurchasePrice(scope.row) ? '未匹配' : price(scope.row.purchaseUnitPrice) }}</template></el-table-column>
          <el-table-column label="二次融资进货价（必填）" width="190"><template slot-scope="scope"><el-input-number v-if="selectedRowMap[candidateRowKey(scope.row)]" v-model="scope.row.refinancingPurchasePrice" :min="0" :max="999999999999" :precision="6" :controls="false" size="small" style="width:160px" placeholder="元/KG" @change="syncRefinancingPrice(scope.row)"></el-input-number><span v-else>请先勾选库存</span></template></el-table-column>
          <el-table-column label="参考货值" width="130" align="right"><template slot-scope="scope">{{ missingPurchasePrice(scope.row) ? '无法计算' : money(rowReference(scope.row)) }}</template></el-table-column>
        </el-table>
        <warehouse-item-counts v-if="createVisible" ref="warehouseCounts" v-model="financeForm.warehouseBillingCounts" :rows="selectedRows" :date="financeForm.paymentDate || ''" :disabled="submitLoading"></warehouse-item-counts>
        <spot-financing-attribution-editor
          v-if="createVisible && selectedRows.length"
          ref="newAttribution"
          :items="selectedRows"
          :entities="attributionEntityOptions"
          :default-entity-id="financeForm.confirmAttributionEntityId"
          :disabled="submitLoading"
        ></spot-financing-attribution-editor>
        <div v-if="selectedMissingPrice" class="amount-warning">所选库存存在未匹配到确认函含税采购单价的产品，请核对确认函与装箱单产品后再确认融资。</div>
        <div v-else-if="isOverReference" class="amount-warning">确认融资本金超过所选库存采购货值 {{ money(selectedReferenceAmount) }}，请核对；系统允许继续确认并保留超额标记。</div>
        <spot-financing-ratio-editor v-if="createVisible && isHengmaoFunder" ref="newRatios" :items="selectedRows" :disabled="submitLoading"></spot-financing-ratio-editor>
        <template v-if="usesBillingBoxes(financeForm.funderName) && newBillingBoxRows.length">
          <div class="section-head" style="margin-top:16px"><strong>资方计费箱数</strong></div>
          <div class="support-tip">同一确认函和产品合计填写。系统箱数为小数时，请按资方凭据填写整数。</div>
          <el-table :data="newBillingBoxRows" border max-height="530" size="small">
            <el-table-column prop="confirmContractNo" label="确认函合同号" min-width="145"></el-table-column>
            <el-table-column prop="productCode" label="产品编码" width="110"></el-table-column>
            <el-table-column prop="productName" label="市场流通名称" min-width="165" show-overflow-tooltip></el-table-column>
            <el-table-column prop="physicalBoxes" label="系统融资箱数" width="125" align="right"></el-table-column>
            <el-table-column label="资方计费箱数" width="155">
              <template slot-scope="scope"><el-input :value="billingBoxValue(scope.row)" :disabled="submitLoading" maxlength="15" placeholder="按资方填写" @input="$set(billingBoxInputs, scope.row.key, $event)"></el-input></template>
            </el-table-column>
          </el-table>
        </template>
        <el-form-item label="备注" style="margin-top:16px"><el-input v-model="financeForm.remark" maxlength="500" show-word-limit></el-input></el-form-item>
      </el-form>
      <span slot="footer"><el-button :disabled="submitLoading" @click="createVisible=false">取消</el-button><el-button type="primary" :disabled="recognizeLoading || depositBusy" :loading="submitLoading" @click="submitFinance">确认融资</el-button></span>
    </el-dialog>

    <el-dialog title="现货融资详情" :visible.sync="detailVisible" custom-class="spot-financing-detail-dialog" width="1200px" top="7vh">
      <el-descriptions v-if="detailData.id" :column="4" border>
        <el-descriptions-item label="融资单号">{{ detailData.financingNo }}</el-descriptions-item>
        <el-descriptions-item label="确认函合同号">{{ detailData.confirmContractNo }}</el-descriptions-item>
        <el-descriptions-item label="融资资方">{{ detailData.funderName }}</el-descriptions-item>
        <el-descriptions-item label="确认函归属公司">{{ detailData.confirmAttributionEntityName || '待补录' }}</el-descriptions-item>
        <el-descriptions-item label="来款日期">{{ detailData.paymentDate }}</el-descriptions-item>
        <el-descriptions-item label="库存货值参考">{{ money(detailData.referenceStockValue) }}</el-descriptions-item>
        <el-descriptions-item label="OCR识别金额">{{ money(detailData.recognizedAmount) }}</el-descriptions-item>
        <el-descriptions-item label="确认融资本金">{{ money(detailData.modifiedAmount) }}</el-descriptions-item>
        <el-descriptions-item label="贷款编号">{{ detailData.loanNo || '-' }}</el-descriptions-item>
      </el-descriptions>
      <el-alert v-if="detailData.overReferenceFlag === 1" title="确认融资本金超过所选库存采购货值，确认时已按业务要求允许通过。" type="error" :closable="false" style="margin:16px 0"></el-alert>
      <el-table key="financing-detail-contracts" :data="detailData.contractList || []" border size="small" height="320" style="margin-top:16px">
        <el-table-column prop="lineNo" label="序号" width="60" align="center"></el-table-column>
        <el-table-column prop="confirmContractNo" label="确认函合同号" width="155" show-overflow-tooltip></el-table-column>
        <el-table-column label="参考货值" width="140" align="right"><template slot-scope="scope">{{ money(scope.row.referenceStockValue) }}</template></el-table-column>
        <el-table-column label="分摊本金" width="140" align="right"><template slot-scope="scope">{{ money(scope.row.allocatedPrincipal) }}</template></el-table-column>
        <el-table-column prop="loanNo" label="贷款编号" min-width="185"></el-table-column>
        <el-table-column label="剩余本金" width="140" align="right"><template slot-scope="scope">{{ money(scope.row.remainingPrincipal) }}</template></el-table-column>
        <el-table-column label="保证金登记金额" width="145" align="right"><template slot-scope="scope">{{ scope.row.depositAmount == null ? (detailData.depositRequired === 1 ? '未登记' : '不需要') : money(scope.row.depositAmount) }}</template></el-table-column>
        <el-table-column label="状态" width="100" align="center"><template slot-scope="scope">{{ scope.row.status === 2 ? '贷款结清' : '融资生效' }}</template></el-table-column>
      </el-table>
      <el-table key="financing-detail-products" :data="detailData.itemList || []" border height="360" style="margin-top:16px">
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
        <el-table-column prop="temperatureZone" label="温区" width="85"></el-table-column>
        <el-table-column label="二次融资进货价" width="150" align="right"><template slot-scope="scope">{{ scope.row.refinancingPurchasePrice == null ? '未维护' : price(scope.row.refinancingPurchasePrice) }}</template></el-table-column>
        <el-table-column label="确认函归属公司" width="170" show-overflow-tooltip><template slot-scope="scope">{{ scope.row.confirmAttributionEntityName || detailData.confirmAttributionEntityName || '待补录' }}</template></el-table-column>
        <el-table-column v-if="(detailData.funderName || '').indexOf('恒茂') >= 0" label="保证金比例" width="130"><template slot-scope="scope">{{ scope.row.depositRatio == null ? '待补录确认' : `${Number(scope.row.depositRatio) * 100}%` }}</template></el-table-column>
        <el-table-column label="参考货值" width="130" align="right"><template slot-scope="scope">{{ money(scope.row.referenceAmount) }}</template></el-table-column>
      </el-table>
      <template v-if="usesBillingBoxes(detailData.funderName) && detailBillingBoxRows.length">
        <div class="section-head" style="margin-top:16px"><strong>资方计费箱数</strong></div>
        <el-table :data="detailBillingBoxRows" border max-height="530" size="small">
          <el-table-column prop="confirmContractNo" label="确认函合同号" min-width="145"></el-table-column>
          <el-table-column prop="productCode" label="产品编码" width="110"></el-table-column>
          <el-table-column prop="productName" label="市场流通名称" min-width="165" show-overflow-tooltip></el-table-column>
          <el-table-column prop="physicalBoxes" label="系统融资箱数" width="125" align="right"></el-table-column>
          <el-table-column label="资方计费箱数" width="160">
            <template slot-scope="scope">
              <span v-if="scope.row.confirmedBoxes != null">{{ scope.row.confirmedBoxes }}</span>
              <el-button v-else-if="canSupplementBillingBoxes" type="text" @click="supplementBillingBoxes(scope.row)">补录</el-button>
              <span v-else>未登记</span>
            </template>
          </el-table-column>
        </el-table>
      </template>
      <div v-for="(file, index) in detailData.voucherFiles || []" :key="index">
        {{ index + 1 }}. {{ file.fileName }}
        <el-button type="text" @click="previewVoucher(detailData.id, index)">预览</el-button>
        <el-button type="text" @click="previewVoucher(detailData.id, index, false)">下载</el-button>
      </div>
      <div class="support-tip">融资已确认，凭证仅供预览、下载，不允许补传或删除。</div>
      <div class="section-head" style="margin-top:20px"><strong>保证金付款登记</strong><span>{{ detailData.depositRequired === 1 ? '需要保证金' : '不需要保证金' }} · 已登记 {{ money(detailData.depositTotal) }} 元</span></div>
      <div class="support-tip">登记时不减少贷款本金；新版首发／恒茂赎回、对账在确认时校验并锁定，按有效付款进度抵扣。旧已确认记录不自动重算。</div>
      <p v-if="(detailData.funderName || '').indexOf('首发') >= 0">首发结算方式：{{ detailData.shoufaMode === 'DIRECT' ? '直接首发' : detailData.shoufaMode === 'YONGDELI' ? '首发－永德利' : '历史未维护，待核对' }}</p>
      <el-table key="financing-detail-deposits" :data="detailData.depositVoucherList || []" border size="small" style="margin-top:10px">
        <el-table-column prop="paymentDate" label="付款日期" width="110"></el-table-column>
        <el-table-column label="确认付款金额" width="140" align="right"><template slot-scope="scope">{{ money(scope.row.confirmedAmount) }}</template></el-table-column>
        <el-table-column prop="payerName" label="付款主体" min-width="160"></el-table-column>
        <el-table-column prop="payeeName" label="收款主体" min-width="160"></el-table-column>
        <el-table-column prop="serialNo" label="流水号" min-width="170"></el-table-column>
        <el-table-column label="合同分摊" min-width="220"><template slot-scope="scope"><div v-for="item in scope.row.allocationList" :key="item.confirmId">{{ item.confirmContractNo }}：{{ money(item.amount) }}</div></template></el-table-column>
        <el-table-column label="保证金附件（只读）" min-width="230"><template slot-scope="scope"><div v-for="(file, index) in scope.row.files" :key="index">{{ file.fileName }} <el-button type="text" @click="depositFile(detailData.id, scope.row.id, index, true)">预览</el-button><el-button type="text" @click="depositFile(detailData.id, scope.row.id, index, false)">下载</el-button></div></template></el-table-column>
      </el-table>
      <span slot="footer"><el-button @click="detailVisible=false">关闭</el-button></span>
    </el-dialog>

    <el-dialog :title="ratioOnly ? '补录恒茂保证金比例' : '补保证金并确认产品比例'" :visible.sync="depositVisible" width="1080px" top="5vh" :close-on-click-modal="false" :close-on-press-escape="!depositSaving" :show-close="!depositSaving" @close="closeDeposit">
      <div v-loading="depositLoading">
        <div class="section-head"><strong>{{ depositData.financingNo }} / {{ depositData.funderName }}</strong></div>
        <div class="support-tip">{{ ratioOnly ? '只补已登记保证金合同的空比例，不重复登记金额或水单；确认后不可修改，历史结算不自动改写。' : '本次可先登记部分合同，并确认这些合同的全部产品比例；已登记金额及已确认比例不能修改。' }}</div>
        <spot-financing-deposit-editor v-if="depositVisible && !depositLoading && depositData.id && !ratioOnly" ref="supplementDeposit" v-model="depositPayments" :contracts="depositContracts" :disabled="depositSaving" @busy="depositBusy = $event"></spot-financing-deposit-editor>
        <spot-financing-ratio-editor v-if="depositVisible && !depositLoading && depositData.id && (depositData.funderName || '').indexOf('恒茂') >= 0" ref="supplementRatios" :items="depositRatioItems" :disabled="depositSaving"></spot-financing-ratio-editor>
      </div>
      <span slot="footer"><el-button :disabled="depositSaving" @click="depositVisible=false">取消</el-button><el-button type="primary" :loading="depositSaving" :disabled="depositLoading || depositBusy || (ratioOnly ? !depositRatioItems.length : !depositContracts.length)" @click="saveDeposit">{{ ratioOnly ? '确认比例并锁定' : '确认登记' }}</el-button></span>
    </el-dialog>
    <spot-financing-price-supplement ref="priceSupplement" @refresh="getDataList"></spot-financing-price-supplement>
    <spot-financing-ownership-supplement ref="ownershipSupplement" @refresh="getDataList"></spot-financing-ownership-supplement>
  </div>
</template>

<script>
export default {
  components: { WarehouseItemCounts: () => import('./warehouse-item-counts'), SpotFinancingDepositEditor: () => import('./spot-financing-deposit-editor'), SpotFinancingPriceSupplement: () => import('./spot-financing-price-supplement'), SpotFinancingOwnershipSupplement: () => import('./spot-financing-ownership-supplement'), SpotFinancingAttributionEditor: () => import('./spot-financing-attribution-editor'), SpotFinancingRatioEditor: () => import('./spot-financing-ratio-editor') },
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
      billingBoxInputs: {},
      depositVisible: false,
      depositLoading: false,
      depositSaving: false,
      depositBusy: false,
      depositData: {},
      depositPayments: [],
      ratioOnly: false,
      depositRequestSeq: 0,
      submitLoading: false,
      submitValidationPending: false,
      contractOptions: [],
      contractLoading: false,
      contractSearchTimer: null,
      contractRequestSeq: 0,
      contractOptionsLoadedAt: 0,
      selectedConfirmIds: [],
      contractAllocations: [],
      funderOptions: [],
      funderLoading: false,
      attributionEntityOptions: [],
      attributionEntityLoading: false,
      candidateList: [],
      candidateLoading: false,
      candidateRequestSeq: 0,
      restoringCandidateSelection: false,
      candidateKeyword: '',
      selectedRows: [],
      selectedRowMap: {},
      recognizeLoading: false,
      voucherSession: 0,
      pendingVouchers: 0,
      voucherQueue: Promise.resolve(),
      financeForm: this.emptyForm(),
      financeRules: {
        funderId: [{ required: true, message: '请选择融资资方', trigger: 'change' }],
        confirmAttributionEntityId: [{ required: true, message: '请选择确认函归属公司', trigger: 'change' }],
        paymentDate: [{ required: true, message: '请选择来款日期', trigger: 'change' }],
        modifiedAmount: [{ required: true, validator: (r, v, cb) => Number(v) > 0 ? cb() : cb(new Error('确认融资本金必须大于0')), trigger: 'blur' }],
        filePath: [{ required: true, message: '请上传并识别资方来款水单', trigger: 'change' }]
      }
    }
  },
  computed: {
    isShoufaFunder () { return String((this.funderOptions.find(row => row.id === this.financeForm.funderId) || {}).partnerName || this.financeForm.funderName || '').indexOf('首发') >= 0 },
    isHengmaoFunder () { return String((this.funderOptions.find(row => row.id === this.financeForm.funderId) || {}).partnerName || this.financeForm.funderName || '').indexOf('恒茂') >= 0 },
    newBillingBoxRows () { return this.groupBillingBoxes(this.selectedRows) },
    detailBillingBoxRows () {
      const saved = new Map((this.detailData.billingBoxList || []).map(item => [`${item.confirmId}:${item.productId}`, item.billingBoxes]))
      return this.groupBillingBoxes(this.detailData.itemList || []).map(item => ({ ...item, confirmedBoxes: saved.get(item.key) }))
    },
    canSupplementBillingBoxes () {
      return !this.dataScopeReadonly && this.isAuth('erp:spotfinance:save') && [1, 2].includes(Number(this.detailData.status))
    },
    depositContracts () { return (this.depositData.contractList || []).filter(row => row.depositAmount == null) },
    depositRatioItems () {
      const ids = (this.depositData.contractList || []).filter(row => this.ratioOnly ? row.depositAmount != null : row.depositAmount == null).map(row => Number(row.confirmId))
      return (this.depositData.itemList || []).filter(row => ids.includes(Number(row.confirmId)))
    },
    selectedMissingPrice () { return this.selectedRows.some(this.missingPurchasePrice) },
    selectedBoxes () { return this.selectedRows.reduce((sum, row) => sum + Number(row.financingBoxes || 0), 0) },
    selectedWeight () { return this.selectedRows.reduce((sum, row) => sum + Number(row.financingWeightKg || 0), 0) },
    selectedReferenceAmount () { return this.selectedRows.reduce((sum, row) => sum + this.rowReference(row), 0) },
    allocationTotal () { return this.contractAllocations.reduce((sum, row) => sum + Number(row.allocatedPrincipal || 0), 0) },
    allocationDiff () { return Number(this.financeForm.modifiedAmount || 0) - this.allocationTotal },
    isOverReference () { return Number(this.financeForm.modifiedAmount || 0) > Number(this.selectedReferenceAmount || 0) && this.selectedRows.length > 0 },
    hasContractOverReference () { return this.contractAllocations.some(row => Number(row.allocatedPrincipal || 0) > Number(row.referenceStockValue || 0)) }
  },
  activated () { this.getDataList(); this.loadContractOptions('', false) },
  beforeDestroy () {
    if (this.contractSearchTimer) clearTimeout(this.contractSearchTimer)
    this.contractRequestSeq++
    this.candidateRequestSeq++
  },
  methods: {
    emptyForm () { return { funderId: null, funderName: '', confirmAttributionEntityId: null, confirmAttributionEntityName: '', shoufaMode: '', paymentDate: '', recognizedAmount: 0, modifiedAmount: 0, filePath: '', fileName: '', voucherFiles: [], rawText: '', payerNameRecognized: '', payerNameModified: '', payeeNameRecognized: '', payeeNameModified: '', serialNoRecognized: '', serialNoModified: '', remark: '', contractList: [], itemList: [], depositRequired: 0, depositVoucherList: [] } },
    funderChanged () {
      this.financeForm.funderName = (this.funderOptions.find(row => row.id === this.financeForm.funderId) || {}).partnerName || ''
      this.billingBoxInputs = {}
      this.financeForm.shoufaMode = ''
      if (/首发|恒茂/.test(this.financeForm.funderName)) this.financeForm.depositRequired = 1
    },
    usesBillingBoxes (funderName) { return /首发|恒茂|超跃/.test(funderName || '') },
    groupBillingBoxes (items) {
      const groups = new Map()
      items.forEach(item => {
        if (item.confirmId == null || item.productId == null || Number(item.financingWeightKg) <= 0) return
        const key = `${item.confirmId}:${item.productId}`
        if (!groups.has(key)) groups.set(key, { key, confirmId: item.confirmId, productId: item.productId, confirmContractNo: item.confirmContractNo, productCode: item.productCode, productName: item.marketCirculationName || item.productName, boxThousandths: 0 })
        groups.get(key).boxThousandths += Math.round(Number(item.financingBoxes || 0) * 1000)
      })
      return Array.from(groups.values(), row => ({ ...row, physicalBoxes: row.boxThousandths / 1000 }))
    },
    billingBoxValue (row) {
      if (Object.prototype.hasOwnProperty.call(this.billingBoxInputs, row.key)) return this.billingBoxInputs[row.key]
      return row.physicalBoxes > 0 && Number.isInteger(row.physicalBoxes) ? String(row.physicalBoxes) : ''
    },
    billingBoxPayload () {
      if (!this.usesBillingBoxes(this.financeForm.funderName)) return []
      return this.newBillingBoxRows.map(row => ({ confirmId: row.confirmId, productId: row.productId, billingBoxes: this.billingBoxValue(row) }))
    },
    attributionEntityChanged () {
      const selected = this.attributionEntityOptions.find(row => Number(row.id) === Number(this.financeForm.confirmAttributionEntityId))
      this.financeForm.confirmAttributionEntityName = selected ? selected.entityName : ''
      this.selectedRows.forEach(row => {
        if (!row.confirmAttributionManual) this.$set(row, 'confirmAttributionEntityId', this.financeForm.confirmAttributionEntityId)
      })
    },
    loadAttributionEntities () {
      this.attributionEntityLoading = true
      this.$http({ url: this.$http.adornUrl('/erp/internalentity/select'), method: 'get', params: this.$http.adornParams() }).then(({ data }) => {
        this.attributionEntityOptions = data && data.code === 0 ? (data.list || []) : []
      }).finally(() => { this.attributionEntityLoading = false })
    },
    searchHandle () { this.pageIndex = 1; this.getDataList() },
    getDataList () {
      this.dataListLoading = true
      this.$http({ url: this.$http.adornUrl('/erp/spot-financing/list'), method: 'get', params: this.$http.adornParams({ page: this.pageIndex, limit: this.pageSize, ...this.queryForm }) }).then(({ data }) => {
        if (data && data.code === 0) { this.dataList = data.page.list || []; this.totalPage = data.page.totalCount || 0 } else { this.dataList = []; this.totalPage = 0; this.$message.error(data.msg || '查询失败') }
      }).finally(() => { this.dataListLoading = false })
    },
    sizeChangeHandle (val) { this.pageSize = val; this.pageIndex = 1; this.getDataList() },
    currentChangeHandle (val) { this.pageIndex = val; this.getDataList() },
    openCreate () {
      this.resetCreateState()
      this.createVisible = true
      if (!this.contractOptionsLoadedAt || Date.now() - this.contractOptionsLoadedAt > 30000) this.loadContractOptions('', true)
      this.searchFunders('')
      this.loadAttributionEntities()
    },
    resetCreateState () {
      if (this.contractSearchTimer) {
        clearTimeout(this.contractSearchTimer)
        this.contractSearchTimer = null
      }
      this.contractRequestSeq++
      this.candidateRequestSeq++
      const candidateTable = this.$refs.candidateTable
      if (candidateTable) candidateTable.clearSelection()
      this.financeForm = this.emptyForm()
      this.billingBoxInputs = {}
      this.voucherSession++
      this.pendingVouchers = 0
      this.voucherQueue = Promise.resolve()
      this.selectedConfirmIds = []
      this.contractAllocations = []
      this.candidateList = []
      this.selectedRows = []
      this.selectedRowMap = {}
      this.candidateKeyword = ''
      this.contractLoading = false
      this.candidateLoading = false
      this.recognizeLoading = false
      this.submitLoading = false
      this.submitValidationPending = false
      this.depositBusy = false
      this.$nextTick(() => {
        if (this.$refs.financeForm) this.$refs.financeForm.clearValidate()
      })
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
      const requestSeq = ++this.candidateRequestSeq
      if (!this.selectedConfirmIds.length) {
        const candidateTable = this.$refs.candidateTable
        if (candidateTable) candidateTable.clearSelection()
        this.candidateList = []
        this.selectedRows = []
        this.selectedRowMap = {}
        this.candidateLoading = false
        return
      }
      this.candidateLoading = true
      const selectedConfirmIds = this.selectedConfirmIds.slice()
      const keyword = this.candidateKeyword
      const requests = selectedConfirmIds.map(confirmId => this.$http({ url: this.$http.adornUrl('/erp/spot-financing/candidates'), method: 'get', params: this.$http.adornParams({ confirmId, keyword }, false) }))
      Promise.all(requests).then(responses => {
        if (requestSeq !== this.candidateRequestSeq || !this.createVisible) return
        const rows = []
        responses.forEach(({ data }) => {
          if (data && data.code === 0) rows.push(...(data.list || []))
        })
        this.restoringCandidateSelection = true
        this.candidateList = rows.map(row => {
          const key = this.candidateRowKey(row)
          const selected = this.selectedRowMap[key]
          const candidate = { ...row,
            refinancingPurchasePrice: selected ? selected.refinancingPurchasePrice : undefined,
            confirmAttributionEntityId: selected ? selected.confirmAttributionEntityId : this.financeForm.confirmAttributionEntityId,
            confirmAttributionManual: selected ? Boolean(selected.confirmAttributionManual) : false,
            financingBoxes: selected ? selected.financingBoxes : row.availableBoxes,
            financingWeightKg: selected ? selected.financingWeightKg : row.availableWeightKg }
          if (selected) this.selectedRowMap[key] = candidate
          return candidate
        })
        this.selectedRows = Object.keys(this.selectedRowMap).map(key => this.selectedRowMap[key])
        this.$nextTick(() => {
          try {
            if (requestSeq !== this.candidateRequestSeq || !this.createVisible) return
            this.candidateList.forEach(row => { if (this.selectedRowMap[this.candidateRowKey(row)]) this.$refs.candidateTable.toggleRowSelection(row, true) })
          } finally {
            this.restoringCandidateSelection = false
          }
        })
      }).finally(() => {
        if (requestSeq === this.candidateRequestSeq) this.candidateLoading = false
      })
    },
    candidateRowKey (row) { return `${row.confirmId || 0}:${row.sourceKey || ''}` },
    refinancingPriceKey (row) { return JSON.stringify([row.confirmId, row.productId, (row.factoryNo || '').trim(), (row.temperatureZone || '').trim()]) },
    syncRefinancingPrice (row) {
      if (!this.selectedRowMap[this.candidateRowKey(row)]) return
      const key = this.refinancingPriceKey(row)
      this.selectedRows.forEach(item => {
        if (this.refinancingPriceKey(item) === key) this.$set(item, 'refinancingPurchasePrice', row.refinancingPurchasePrice)
      })
    },
    candidateAttributionChanged (row) {
      this.$set(row, 'confirmAttributionManual', true)
    },
    selectionChange (rows) {
      if (this.restoringCandidateSelection) return
      const next = { ...this.selectedRowMap }
      this.candidateList.forEach(row => { delete next[this.candidateRowKey(row)] })
      rows.forEach(row => { next[this.candidateRowKey(row)] = row })
      const selected = Object.keys(next).map(key => next[key])
      rows.forEach(row => {
        if (this.selectedRowMap[this.candidateRowKey(row)]) return
        const group = selected.find(item => item !== row && this.refinancingPriceKey(item) === this.refinancingPriceKey(row) && Number(item.refinancingPurchasePrice) > 0)
        this.$set(row, 'refinancingPurchasePrice', group ? group.refinancingPurchasePrice : undefined)
        this.$set(row, 'confirmAttributionEntityId', this.financeForm.confirmAttributionEntityId)
        this.$set(row, 'confirmAttributionManual', false)
      })
      this.candidateList.forEach(row => {
        if (!next[this.candidateRowKey(row)]) this.$set(row, 'refinancingPurchasePrice', undefined)
      })
      this.selectedRowMap = next
      this.selectedRows = selected
      this.syncAllocationReferences()
    },
    rowSelectable (row) { return Number(row.availableWeightKg || 0) > 0 },
    financingBoxesChange (row) {
      const boxes = Number(row.financingBoxes)
      const totalBoxes = Number(row.availableBoxes)
      if (boxes === totalBoxes) row.financingWeightKg = Number(row.availableWeightKg)
      else if (boxes > 0 && totalBoxes > 0) row.financingWeightKg = Number((Number(row.availableWeightKg) * boxes / totalBoxes).toFixed(6))
      this.syncAllocationReferences()
    },
    syncAllocationReferences () {
      this.contractAllocations.forEach(allocation => {
        allocation.referenceStockValue = this.selectedRows.filter(row => Number(row.confirmId) === Number(allocation.confirmId)).reduce((sum, row) => sum + this.rowReference(row), 0)
      })
      if (this.$refs.newAttribution && this.$refs.newAttribution.rebuild) this.$refs.newAttribution.rebuild()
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
      if (this.submitLoading) return
      const session = this.voucherSession
      this.pendingVouchers++
      this.recognizeLoading = true
      this.voucherQueue = this.voucherQueue.catch(() => {}).then(() => {
        if (session !== this.voucherSession || !this.createVisible) return
        return this.uploadVoucher(request, session)
      }).finally(() => {
        if (session !== this.voucherSession) return
        this.pendingVouchers--
        this.recognizeLoading = this.pendingVouchers > 0
      })
    },
    uploadVoucher (request, session) {
      const form = new FormData(); form.append('file', request.file)
      return this.$http({ url: this.$http.adornUrl('/erp/spot-financing/voucher/recognize'), method: 'post', timeout: 1000 * 60 * 5, data: form, headers: { 'Content-Type': 'multipart/form-data' } }).then(({ data }) => {
        if (session !== this.voucherSession || !this.createVisible) return
        if (!data || data.code !== 0) { this.$message.error((data && data.msg) || '水单识别失败'); return }
        const voucher = data.voucher || {}
        if (!voucher.filePath) { this.$message.error('上传未返回有效附件，请重试'); return }
        const first = this.financeForm.voucherFiles.length === 0
        this.financeForm.voucherFiles.push({ filePath: voucher.filePath, fileName: voucher.fileName || request.file.name })
        if (!first) return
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
      }).catch(() => { if (session === this.voucherSession) this.$message.error(`${request.file.name} 上传失败，请重试`) })
    },
    removeVoucher (index) {
      if (this.submitLoading || this.recognizeLoading) return
      this.financeForm.voucherFiles.splice(index, 1)
      const first = this.financeForm.voucherFiles[0] || {}
      this.financeForm.filePath = first.filePath || ''
      this.financeForm.fileName = first.fileName || ''
    },
    submitFinance () {
      if (this.recognizeLoading || this.submitLoading || this.submitValidationPending || this.depositBusy) return
      if (this.isShoufaFunder && !this.financeForm.shoufaMode) return this.$message.warning('请选择首发结算方式')
      const validationSequence = this.candidateRequestSeq
      this.submitValidationPending = true
      this.$refs.financeForm.validate(async valid => {
        if (validationSequence !== this.candidateRequestSeq) return
        this.submitValidationPending = false
        if (!valid || this.createVisible === false) return
        if (!this.selectedConfirmIds.length) { this.$message.warning('请至少选择一个确认函合同'); return }
        if (!this.selectedRows.length) { this.$message.warning('请至少勾选一条需要融资的库存'); return }
        const attributionError = this.validateAttribution()
        if (attributionError) { this.$message.warning(attributionError); return }
        const missingPriceRow = this.selectedRows.find(this.missingPurchasePrice)
        if (missingPriceRow) { this.$message.warning(`合同${missingPriceRow.confirmContractNo}的产品${missingPriceRow.productCode}未匹配到确认函含税采购单价，请核对确认函与装箱单产品后重试`); return }
        if (this.selectedRows.some(row => !Number.isFinite(Number(row.refinancingPurchasePrice)) || Number(row.refinancingPurchasePrice) <= 0)) { this.$message.warning('请填写所有已选库存的二次融资进货价，必须大于0'); return }
        if (this.selectedRows.some(row => !(row.temperatureZone || '').trim())) { this.$message.warning('融资库存温区未匹配，请核对库存来源'); return }
        const groupPrices = new Map()
        for (const row of this.selectedRows) {
          const key = this.refinancingPriceKey(row)
          const value = Number(row.refinancingPurchasePrice)
          if (groupPrices.has(key) && groupPrices.get(key) !== value) { this.$message.warning('同一确认函、产品、厂号、温区的二次融资进货价必须一致'); return }
          groupPrices.set(key, value)
        }
        if (this.contractAllocations.some(row => !this.selectedRows.some(item => Number(item.confirmId) === Number(row.confirmId)))) { this.$message.warning('每个所选合同都必须勾选融资库存'); return }
        if (this.contractAllocations.some(row => Number(row.allocatedPrincipal || 0) <= 0)) { this.$message.warning('每个合同的分摊融资本金必须大于0'); return }
        if (Math.abs(this.allocationDiff) > 0.005) { this.$message.warning('合同分摊融资本金合计必须等于确认融资本金'); return }
        if (!this.validateDeposit()) return
        if (!this.validateRatios()) return
        if (this.selectedRows.some(row => row.financingBoxes === null || row.financingBoxes === undefined || !Number.isFinite(Number(row.financingBoxes)) || Number(row.financingBoxes) < 0 || Number(row.financingBoxes) > Number(row.availableBoxes) || !Number.isFinite(Number(row.financingWeightKg)) || Number(row.financingWeightKg) <= 0 || Number(row.financingWeightKg) > Number(row.availableWeightKg))) { this.$message.warning('请核对本次融资箱数和重量，不能超过可融资数量，重量必须大于0'); return }
        if (this.billingBoxPayload().some(row => !/^[1-9]\d{0,14}$/.test(row.billingBoxes))) { this.$message.warning('请按资方凭据填写各产品的资方计费箱数，必须为正整数'); return }
        this.submitLoading = true
        let loading
        try {
          if (this.$refs.warehouseCounts && !await this.$refs.warehouseCounts.validate()) return
          if (this.createVisible === false || this._isDestroyed) return
          const makePayload = () => ({ ...this.financeForm, billingBoxList: this.billingBoxPayload(), attributionList: this.$refs.newAttribution ? this.$refs.newAttribution.payload() : [], depositRatioList: this.isHengmaoFunder ? this.$refs.newRatios.payload() : [], depositVoucherList: this.financeForm.depositRequired === 1 ? this.$refs.newDeposit.payload() : [], contractList: this.contractAllocations.map(({ _manual, ...row }) => ({ ...row, allocatedPrincipal: Number(row.allocatedPrincipal) })), itemList: this.selectedRows.map(({ confirmAttributionManual, ...row }) => ({ ...row, financingBoxes: Number(row.financingBoxes), financingWeightKg: Number(row.financingWeightKg) })) })
          const version = () => ({ payload: makePayload(), confirms: this.selectedConfirmIds, sequence: this.candidateRequestSeq, visible: this.createVisible })
          const original = JSON.stringify(version())
          const { boxWeightRows, confirmBoxWeight } = await import('@/utils/box-weight-warning')
          if (original !== JSON.stringify(version())) { this.$message.warning('融资资料已变化，请重新核对后提交'); return }
          const notice = this.isOverReference || this.hasContractOverReference ? '融资本金存在超过所选库存参考货值的合同，请确认是否仍要继续融资。' : ''
          if (!await confirmBoxWeight(this, () => boxWeightRows(this.selectedRows, 'FINANCING'), { title: '确认融资', notice, version })) return
          if (this.recognizeLoading || this.depositBusy) { this.$message.warning('请等待凭证上传完成后再确认融资'); return }
          if (!this.validateDeposit()) return
          if (!this.validateRatios()) return
          loading = this.$loading({ lock: true, text: '正在确认融资并更新货权...' })
          const { data } = await this.$http({ url: this.$http.adornUrl('/erp/spot-financing/confirm'), method: 'post', data: this.$http.adornData(makePayload()) })
          if (data && data.code === 0) { this.$message.success('现货融资确认成功'); this.createVisible = false; this.contractOptionsLoadedAt = 0; this.contractOptions = []; this.getDataList() } else { this.$message.error((data && data.msg) || '确认融资失败') }
        } catch (error) {
          this.$message.error(error.message || '确认融资失败，请核对结果后重试')
        } finally {
          this.submitLoading = false
          if (loading) loading.close()
        }
      })
    },
    openDetail (id) { this.detailVisible = true; this.detailData = {}; this.$http({ url: this.$http.adornUrl(`/erp/spot-financing/info/${id}`), method: 'get' }).then(({ data }) => { if (data && data.code === 0) this.detailData = data.financing || {} }) },
    supplementBillingBoxes (row) {
      const id = this.detailData.id
      this.$prompt('请按原融资凭据填写资方确认的总箱数，补录后请重算待确认对账。', `补录 ${row.confirmContractNo} / ${row.productCode} 资方计费箱数`, {
        inputPattern: /^[1-9]\d{0,14}$/, inputErrorMessage: '请输入最多15位的正整数'
      }).then(({ value }) => this.$http({
        url: this.$http.adornUrl(`/erp/spot-financing/billing-boxes/supplement/${id}`),
        method: 'post',
        data: this.$http.adornData({ confirmId: row.confirmId, productId: row.productId, billingBoxes: value })
      })).then(({ data }) => {
        if (!data || data.code !== 0) return this.$message.error((data && data.msg) || '资方计费箱数补录失败')
        this.$message.success('资方计费箱数已补录')
        this.openDetail(id)
      }).catch(error => { if (error !== 'cancel' && error !== 'close') this.$message.error('资方计费箱数补录失败') })
    },
    validateDeposit () {
      if (this.financeForm.depositRequired !== 1) return true
      const error = this.$refs.newDeposit ? this.$refs.newDeposit.validate(true) : '请填写合同保证金资料'
      if (error) this.$message.warning(error)
      return !error
    },
    validateRatios () {
      if (!this.isHengmaoFunder) return true
      const error = this.$refs.newRatios ? this.$refs.newRatios.validate() : '请逐品确认恒茂保证金比例'
      if (error) this.$message.warning(error)
      return !error
    },
    validateAttribution () {
      const editor = this.$refs.newAttribution
      return editor ? editor.validate() : '请维护确认函归属公司'
    },
    openDeposit (id, ratioOnly = false) {
      if (this.depositSaving) return
      this.ratioOnly = ratioOnly
      this.depositVisible = true; this.depositLoading = true; this.depositBusy = false; this.depositData = {}; this.depositPayments = []
      const seq = ++this.depositRequestSeq
      this.$http({ url: this.$http.adornUrl(`/erp/spot-financing/info/${id}`), method: 'get' }).then(({ data }) => {
        if (seq !== this.depositRequestSeq || !this.depositVisible) return
        if (!data || data.code !== 0) { this.$message.error((data && data.msg) || '读取融资资料失败'); this.depositVisible = false; return }
        this.depositData = data.financing || {}
        if (this.ratioOnly) {
          if (!this.depositRatioItems.some(row => row.depositRatio == null)) { this.$message.warning('没有已登记保证金且待补比例的产品；请先通过补保证金一并确认'); this.depositVisible = false }
        } else if (this.depositData.depositRequired !== 1 || !this.depositContracts.length) { this.$message.warning('本笔融资无需补保证金，请刷新列表'); this.depositVisible = false }
      }).catch(() => { if (seq === this.depositRequestSeq) this.$message.error('读取融资资料失败') }).finally(() => { if (seq === this.depositRequestSeq) this.depositLoading = false })
    },
    closeDeposit () { this.depositRequestSeq++; this.depositData = {}; this.depositPayments = []; this.depositBusy = false },
    saveDeposit () {
      if (this.depositSaving || this.depositBusy || this.depositLoading || !this.depositData.id) return
      const editor = this.$refs.supplementDeposit
      const error = this.ratioOnly ? '' : editor ? editor.validate(false) : '请登记保证金资料'
      if (error) { this.$message.warning(error); return }
      const vouchers = this.ratioOnly ? [] : editor.payload()
      const ids = this.ratioOnly ? null : [].concat(...vouchers.map(voucher => (voucher.allocationList || []).map(row => row.confirmId)))
      const hengmao = (this.depositData.funderName || '').indexOf('恒茂') >= 0
      const ratioEditor = this.$refs.supplementRatios
      const ratioError = hengmao ? ratioEditor ? ratioEditor.validate(ids) : '请逐品确认恒茂保证金比例' : ''
      if (ratioError) { this.$message.warning(ratioError); return }
      const ratios = hengmao ? ratioEditor.payload(ids) : []
      if (this.ratioOnly && !ratios.length) return this.$message.warning('没有待补录的空比例')
      const endpoint = this.ratioOnly ? 'deposit/ratio/supplement' : hengmao ? 'deposit/register' : 'deposit/supplement'
      const payload = this.ratioOnly ? ratios : hengmao ? { voucherList: vouchers, ratioList: ratios } : vouchers
      this.depositSaving = true
      return this.$http({ url: this.$http.adornUrl(`/erp/spot-financing/${endpoint}/${this.depositData.id}`), method: 'post', data: this.$http.adornData(payload, false) }).then(({ data }) => {
        if (data && data.code === 0) { this.$message.success(this.ratioOnly ? '空保证金比例已补录并锁定，历史金额未改' : '保证金已登记，登记时不冲本金；新赎回／对账确认时校验抵扣'); this.depositVisible = false; this.getDataList() } else this.$message.error((data && data.msg) || '保证金登记失败')
      }).catch(() => { this.$message.error('保证金登记失败，请刷新核对后重试') }).finally(() => { this.depositSaving = false })
    },
    depositFile (id, voucherId, index, preview) { const token = this.$cookie.get('token'); window.open(this.$http.adornUrl(`/erp/spot-financing/deposit/voucher/download/${id}/${voucherId}?index=${index}&preview=${preview ? 1 : 0}&token=${encodeURIComponent(token)}`), '_blank') },
    previewVoucher (id, index = 0, preview = true) { const token = this.$cookie.get('token'); window.open(this.$http.adornUrl(`/erp/spot-financing/voucher/download/${id}?index=${index}&preview=${preview ? 1 : 0}&token=${encodeURIComponent(token)}`), '_blank') },
    missingPurchasePrice (row) { return row.purchaseUnitPrice === null || row.purchaseUnitPrice === undefined || row.purchaseUnitPrice === '' },
    contractMissingPrice (confirmId) { return this.selectedRows.some(row => Number(row.confirmId) === Number(confirmId) && this.missingPurchasePrice(row)) },
    rowWeight (row) {
      const value = Number(row.financingWeightKg)
      return Number.isFinite(value) ? value : 0
    },
    rowReference (row) { return this.rowWeight(row) * Number(row.purchaseUnitPrice || 0) },
    money (value) { return Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) },
    quantity (value) { return Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 6 }) },
    price (value) { return Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 6 }) }
  }
}
</script>

<style scoped>
.mod-spot-financing >>> .spot-financing-detail-dialog { max-width:calc(100vw - 24px); max-height:86vh; display:flex; flex-direction:column; margin-bottom:7vh; }
.mod-spot-financing >>> .spot-financing-detail-dialog .el-dialog__body { display:block; min-height:0; overflow-y:auto; }
.mod-spot-financing >>> .spot-financing-detail-dialog .el-dialog__header,
.mod-spot-financing >>> .spot-financing-detail-dialog .el-dialog__footer { flex-shrink:0; }
.section-head { display:flex; align-items:center; gap:10px; margin:2px 0 12px; color:#35576f; }
.section-head strong { margin-right:auto; font-size:15px; }
.section-head span { margin-left:8px; font-weight:600; color:#1677a8; }
.option-extra { float:right; margin-left:22px; color:#8b98a3; font-size:12px; }
.file-name { margin-left:12px; color:#566875; }
.support-tip { margin-top:6px; color:#8b98a3; font-size:12px; }
.amount-warning { margin-top:10px; color:#d13c35; font-size:13px; font-weight:600; }
</style>
