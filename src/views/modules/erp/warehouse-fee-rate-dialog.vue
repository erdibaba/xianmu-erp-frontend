<template>
  <el-dialog
    :title="`${warehouse.warehouseName || '仓库'} - 费用历史`"
    :close-on-click-modal="false"
    :visible.sync="visible"
    width="1180px">
    <el-alert
      title="仓储/装卸费用按元/吨维护；扫码费和附加费用按各自计费单位维护。系统取业务日期当天已生效的最新价格。"
      type="info"
      show-icon
      :closable="false"
      class="fee-rate-tip">
    </el-alert>

    <el-form :model="dataForm" :rules="dataRule" ref="dataForm" label-width="145px" class="fee-rate-form">
      <section class="fee-section fee-section--basic">
        <div class="fee-section__header">
          <span class="fee-section__index">01</span>
          <div>
            <div class="fee-section__title">基础设置</div>
            <div class="fee-section__description">维护价格生效时间、计重口径与启停状态</div>
          </div>
        </div>
        <el-row :gutter="14">
          <el-col :span="8">
            <el-form-item label="生效日期" prop="effectiveDate">
              <el-date-picker v-model="dataForm.effectiveDate" value-format="yyyy-MM-dd" type="date" placeholder="选择日期" style="width: 100%;"></el-date-picker>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="计重口径" prop="weightBasis">
              <el-select v-model="dataForm.weightBasis" style="width: 100%;">
                <el-option label="净重" value="NET"></el-option>
                <el-option label="毛重" value="GROSS"></el-option>
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="状态">
              <el-select v-model="dataForm.status" style="width: 100%;">
                <el-option label="启用" :value="1"></el-option>
                <el-option label="停用" :value="0"></el-option>
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
      </section>

      <section class="fee-section fee-section--storage">
        <div class="fee-section__header">
          <span class="fee-section__index">02</span>
          <div>
            <div class="fee-section__title">基础仓储费用</div>
            <div class="fee-section__description">仓储、出入库装卸、二批日常库费及一次性入库缠膜、分拣/分色费</div>
          </div>
        </div>
        <el-row :gutter="14">
          <el-col :span="8">
            <el-form-item label="仓储冷冻费(元/吨)" prop="frozenStorageFee">
              <el-input-number v-model="dataForm.frozenStorageFee" :disabled="dataForm.frozenStorageMode === 'ITEM_COUNT'" :precision="2" :min="0" :controls="false" style="width: 100%;"></el-input-number>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="仓储冷藏费(元/吨)" prop="chilledStorageFee">
              <el-input-number v-model="dataForm.chilledStorageFee" :disabled="dataForm.chilledStorageMode === 'ITEM_COUNT'" :precision="2" :min="0" :controls="false" style="width: 100%;"></el-input-number>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="冷链冷冻装卸费(元/吨)" prop="frozenColdFee">
              <el-input-number v-model="dataForm.frozenColdFee" :precision="2" :min="0" :controls="false" style="width: 100%;"></el-input-number>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="冷链冷藏装卸费(元/吨)" prop="chilledColdFee">
              <el-input-number v-model="dataForm.chilledColdFee" :precision="2" :min="0" :controls="false" style="width: 100%;"></el-input-number>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="二批冷冻库费(元/吨/天)" prop="secondaryFrozenStorageFee">
              <el-input-number v-model="dataForm.secondaryFrozenStorageFee" :precision="2" :min="0" :controls="false" style="width: 100%;"></el-input-number>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="二批冷鲜库费(元/吨/天)" prop="secondaryChilledStorageFee">
              <el-input-number v-model="dataForm.secondaryChilledStorageFee" :precision="2" :min="0" :controls="false" style="width: 100%;"></el-input-number>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="入库缠膜费">
              <div class="fee-unit-row">
                <el-input-number v-model="dataForm.wrappingFee" :precision="2" :min="0" :controls="false"></el-input-number>
                <el-select v-model="dataForm.wrappingFeeUnit">
                  <el-option label="元/吨" value="TON"></el-option>
                  <el-option label="元/箱" value="BOX"></el-option>
                  <el-option label="元/托" value="PALLET"></el-option>
                  <el-option label="元/柜" value="CONTAINER"></el-option>
                </el-select>
              </div>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item v-if="dataForm.colorFeeMode !== 'ITEM_COUNT'" label="入库分拣费">
              <div class="fee-unit-row">
                <el-input-number v-model="dataForm.sortingFee" :precision="2" :min="0" :controls="false"></el-input-number>
                <el-select v-model="dataForm.sortingFeeUnit">
                  <el-option label="元/吨" value="TON"></el-option>
                  <el-option label="元/箱" value="BOX"></el-option>
                  <el-option label="元/托" value="PALLET"></el-option>
                  <el-option label="元/柜" value="CONTAINER"></el-option>
                </el-select>
              </div>
            </el-form-item>
          </el-col>
        </el-row>
        <warehouse-item-fee-editor ref="itemFees" :rate="dataForm"></warehouse-item-fee-editor>

        <div v-if="dataForm.colorFeeMode !== 'ITEM_COUNT'" class="color-fee-panel">
          <div class="color-fee-header">
            <div>
              <div class="color-fee-title">入库分色费阶梯</div>
              <div class="color-fee-description">按数量区间设置；命中分色阶梯时不叠加固定分拣费</div>
            </div>
            <el-button type="primary" plain size="mini" @click="addColorFeeTier">新增阶梯</el-button>
          </div>
          <el-table :data="dataForm.colorFeeTierList" border size="mini" class="color-fee-table">
            <el-table-column type="index" label="序号" width="55" align="center"></el-table-column>
            <el-table-column label="数量单位" width="110">
              <template slot-scope="scope">
                <el-select v-model="scope.row.rangeUnit" size="mini">
                  <el-option label="吨" value="TON"></el-option>
                  <el-option label="箱" value="BOX"></el-option>
                  <el-option label="柜" value="CONTAINER"></el-option>
                </el-select>
              </template>
            </el-table-column>
            <el-table-column label="起始数量" width="120">
              <template slot-scope="scope">
                <el-input-number v-model="scope.row.rangeStart" :precision="2" :min="0" :controls="false" size="mini"></el-input-number>
              </template>
            </el-table-column>
            <el-table-column label="结束数量" width="120">
              <template slot-scope="scope">
                <el-input-number v-model="scope.row.rangeEnd" :precision="2" :min="0" :controls="false" size="mini" placeholder="空=以上"></el-input-number>
              </template>
            </el-table-column>
            <el-table-column label="费用金额" width="120">
              <template slot-scope="scope">
                <el-input-number v-model="scope.row.feeAmount" :precision="2" :min="0" :controls="false" size="mini"></el-input-number>
              </template>
            </el-table-column>
            <el-table-column label="费用单位" width="110">
              <template slot-scope="scope">
                <el-select v-model="scope.row.feeUnit" size="mini">
                  <el-option label="元/吨" value="TON"></el-option>
                  <el-option label="元/箱" value="BOX"></el-option>
                  <el-option label="元/柜" value="CONTAINER"></el-option>
                </el-select>
              </template>
            </el-table-column>
            <el-table-column label="备注" min-width="150">
              <template slot-scope="scope">
                <el-input v-model="scope.row.remark" size="mini" maxlength="255"></el-input>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="70" align="center">
              <template slot-scope="scope">
                <el-button type="text" size="mini" @click="removeColorFeeTier(scope.$index)">删除</el-button>
              </template>
            </el-table-column>
          </el-table>
        </div>
      </section>

      <section class="fee-section fee-section--service">
        <div class="fee-section__header">
          <span class="fee-section__index">03</span>
          <div>
            <div class="fee-section__title">附加服务费用</div>
            <div class="fee-section__description">维护库存成本使用的一次性附加费，货转费按存货人变更费维护</div>
          </div>
        </div>
        <el-row :gutter="14">
          <el-col :span="12">
            <el-form-item label="扫码费" prop="scanFeeRate">
              <div class="fee-unit-row">
                <el-input-number v-model="dataForm.scanFeeRate" :precision="2" :min="0" :controls="false"></el-input-number>
                <el-select v-model="dataForm.scanFeeUnit">
                  <el-option label="元/吨" value="TON"></el-option>
                  <el-option label="元/箱" value="BOX"></el-option>
                </el-select>
              </div>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="存货人变更费">
              <div class="fee-unit-row">
                <el-input-number v-model="dataForm.ownerChangeFee" :precision="2" :min="0" :controls="false"></el-input-number>
                <el-select v-model="dataForm.ownerChangeFeeUnit">
                  <el-option label="元/吨" value="TON"></el-option>
                  <el-option label="元/箱" value="BOX"></el-option>
                  <el-option label="元/托" value="PALLET"></el-option>
                  <el-option label="元/柜" value="CONTAINER"></el-option>
                </el-select>
              </div>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="重复上下架费">
              <div class="fee-unit-row">
                <el-input-number v-model="dataForm.repeatedHandlingFee" :precision="2" :min="0" :controls="false"></el-input-number>
                <el-select v-model="dataForm.repeatedHandlingFeeUnit">
                  <el-option label="元/吨" value="TON"></el-option>
                  <el-option label="元/箱" value="BOX"></el-option>
                  <el-option label="元/托" value="PALLET"></el-option>
                  <el-option label="元/柜" value="CONTAINER"></el-option>
                </el-select>
              </div>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="外标费">
              <div class="fee-unit-row fee-unit-row--fixed">
                <el-input-number v-model="dataForm.labelingFee" :precision="2" :min="0" :controls="false"></el-input-number>
                <span class="fee-fixed-unit">元/箱</span>
              </div>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="内标费">
              <div class="fee-unit-row fee-unit-row--fixed">
                <el-input-number v-model="dataForm.innerLabelingFee" :precision="2" :min="0" :controls="false"></el-input-number>
                <span class="fee-fixed-unit">元/箱</span>
              </div>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="对掏费">
              <div class="fee-unit-row">
                <el-input-number v-model="dataForm.directTransferFee" :precision="2" :min="0" :controls="false"></el-input-number>
                <el-select v-model="dataForm.directTransferFeeUnit">
                  <el-option label="元/吨" value="TON"></el-option>
                  <el-option label="元/箱" value="BOX"></el-option>
                  <el-option label="元/托" value="PALLET"></el-option>
                  <el-option label="元/柜" value="CONTAINER"></el-option>
                </el-select>
              </div>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="单箱称重费">
              <div class="fee-unit-row">
                <el-input-number v-model="dataForm.singleBoxWeighingFee" :precision="2" :min="0" :controls="false"></el-input-number>
                <el-select v-model="dataForm.singleBoxWeighingFeeUnit">
                  <el-option label="元/吨" value="TON"></el-option>
                  <el-option label="元/箱" value="BOX"></el-option>
                  <el-option label="元/托" value="PALLET"></el-option>
                  <el-option label="元/柜" value="CONTAINER"></el-option>
                </el-select>
              </div>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="标签制作费">
              <div class="fee-unit-row">
                <el-input-number v-model="dataForm.labelMakingFee" :precision="2" :min="0" :controls="false"></el-input-number>
                <el-select v-model="dataForm.labelMakingFeeUnit">
                  <el-option label="元/吨" value="TON"></el-option>
                  <el-option label="元/箱" value="BOX"></el-option>
                  <el-option label="元/托" value="PALLET"></el-option>
                  <el-option label="元/柜" value="CONTAINER"></el-option>
                </el-select>
              </div>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="胶带封箱费">
              <div class="fee-unit-row">
                <el-input-number v-model="dataForm.tapeSealingFee" :precision="2" :min="0" :controls="false"></el-input-number>
                <el-select v-model="dataForm.tapeSealingFeeUnit">
                  <el-option label="元/吨" value="TON"></el-option>
                  <el-option label="元/箱" value="BOX"></el-option>
                  <el-option label="元/托" value="PALLET"></el-option>
                  <el-option label="元/柜" value="CONTAINER"></el-option>
                </el-select>
              </div>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="拍照费">
              <div class="fee-unit-row">
                <el-input-number v-model="dataForm.photoFee" :precision="2" :min="0" :controls="false"></el-input-number>
                <el-select v-model="dataForm.photoFeeUnit">
                  <el-option label="元/吨" value="TON"></el-option>
                  <el-option label="元/箱" value="BOX"></el-option>
                  <el-option label="元/托" value="PALLET"></el-option>
                  <el-option label="元/柜" value="CONTAINER"></el-option>
                </el-select>
              </div>
            </el-form-item>
          </el-col>
        </el-row>
      </section>

      <el-row>
        <el-col :span="24">
          <el-form-item label="备注">
            <el-input v-model="dataForm.remark" maxlength="500" show-word-limit></el-input>
          </el-form-item>
        </el-col>
      </el-row>
    </el-form>

    <el-table :data="dataList" border stripe v-loading="dataListLoading" max-height="620">
      <el-table-column prop="effectiveDate" label="生效日期" width="120" align="center" header-align="center"></el-table-column>
      <el-table-column label="仓储冷冻费(元/吨/天)" min-width="200"><template slot-scope="scope">{{ itemFeeSummary(scope.row, 'FROZEN_STORAGE', 'frozenStorageMode', scope.row.frozenStorageFee) }}</template></el-table-column>
      <el-table-column label="仓储冷藏费(元/吨/天)" min-width="200"><template slot-scope="scope">{{ itemFeeSummary(scope.row, 'CHILLED_STORAGE', 'chilledStorageMode', scope.row.chilledStorageFee) }}</template></el-table-column>
      <el-table-column prop="frozenColdFee" label="冷链冷冻装卸费(元/吨)" width="180" align="right" header-align="center"></el-table-column>
      <el-table-column prop="chilledColdFee" label="冷链冷藏装卸费(元/吨)" width="180" align="right" header-align="center"></el-table-column>
      <el-table-column prop="secondaryFrozenStorageFee" label="二批冷冻库费(元/吨/天)" width="180" align="right" header-align="center"></el-table-column>
      <el-table-column prop="secondaryChilledStorageFee" label="二批冷鲜库费(元/吨/天)" width="180" align="right" header-align="center"></el-table-column>
      <el-table-column label="扫码费方式" width="110" align="center" header-align="center">
        <template slot-scope="scope">{{ scanFeeUnitLabel(scope.row.scanFeeUnit) }}</template>
      </el-table-column>
      <el-table-column prop="scanFeeRate" label="扫码费单价" width="110" align="right" header-align="center"></el-table-column>
      <el-table-column label="计重口径" width="90" align="center" header-align="center">
        <template slot-scope="scope">{{ weightBasisLabel(scope.row.weightBasis) }}</template>
      </el-table-column>
      <el-table-column label="缠膜费" width="120" align="right" header-align="center">
        <template slot-scope="scope">{{ feeWithUnit(scope.row.wrappingFee, scope.row.wrappingFeeUnit) }}</template>
      </el-table-column>
      <el-table-column label="分拣费" width="120" align="right" header-align="center">
        <template slot-scope="scope">{{ scope.row.colorFeeMode === 'ITEM_COUNT' ? '与分色费同项，不叠加' : feeWithUnit(scope.row.sortingFee, scope.row.sortingFeeUnit) }}</template>
      </el-table-column>
      <el-table-column label="重复上下架" width="130" align="right" header-align="center">
        <template slot-scope="scope">{{ feeWithUnit(scope.row.repeatedHandlingFee, scope.row.repeatedHandlingFeeUnit) }}</template>
      </el-table-column>
      <el-table-column label="存货人变更" width="130" align="right" header-align="center">
        <template slot-scope="scope">{{ feeWithUnit(scope.row.ownerChangeFee, scope.row.ownerChangeFeeUnit) }}</template>
      </el-table-column>
      <el-table-column label="外标费" width="120" align="right" header-align="center">
        <template slot-scope="scope">{{ feeWithUnit(scope.row.labelingFee, scope.row.labelingFeeUnit) }}</template>
      </el-table-column>
      <el-table-column label="内标费" width="120" align="right" header-align="center">
        <template slot-scope="scope">{{ feeWithUnit(scope.row.innerLabelingFee, scope.row.innerLabelingFeeUnit) }}</template>
      </el-table-column>
      <el-table-column label="对掏费" width="120" align="right" header-align="center">
        <template slot-scope="scope">{{ feeWithUnit(scope.row.directTransferFee, scope.row.directTransferFeeUnit) }}</template>
      </el-table-column>
      <el-table-column label="单箱称重费" width="130" align="right" header-align="center">
        <template slot-scope="scope">{{ feeWithUnit(scope.row.singleBoxWeighingFee, scope.row.singleBoxWeighingFeeUnit) }}</template>
      </el-table-column>
      <el-table-column label="标签制作费" width="130" align="right" header-align="center">
        <template slot-scope="scope">{{ feeWithUnit(scope.row.labelMakingFee, scope.row.labelMakingFeeUnit) }}</template>
      </el-table-column>
      <el-table-column label="胶带封箱费" width="130" align="right" header-align="center">
        <template slot-scope="scope">{{ feeWithUnit(scope.row.tapeSealingFee, scope.row.tapeSealingFeeUnit) }}</template>
      </el-table-column>
      <el-table-column label="拍照费" width="120" align="right" header-align="center">
        <template slot-scope="scope">{{ feeWithUnit(scope.row.photoFee, scope.row.photoFeeUnit) }}</template>
      </el-table-column>
      <el-table-column label="分色费阶梯" min-width="220" show-overflow-tooltip>
        <template slot-scope="scope">{{ scope.row.colorFeeMode === 'ITEM_COUNT' ? itemFeeSummary(scope.row, 'COLOR', 'colorFeeMode', '') : colorFeeSummary(scope.row.colorFeeTierList) }}</template>
      </el-table-column>
      <el-table-column label="状态" width="80" align="center" header-align="center">
        <template slot-scope="scope">
          <el-tag size="small" :type="scope.row.status === 1 ? 'success' : 'info'">{{ scope.row.status === 1 ? '启用' : '停用' }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="remark" label="备注" min-width="180" show-overflow-tooltip></el-table-column>
      <el-table-column fixed="right" label="操作" width="110" align="center" header-align="center">
        <template slot-scope="scope">
          <el-button type="text" size="small" @click="editHandle(scope.row)">编辑</el-button>
          <el-button type="text" size="small" @click="deleteHandle(scope.row.id)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>
    <span slot="footer" class="dialog-footer">
      <el-button v-if="dataForm.id" @click="resetForm">取消编辑</el-button>
      <el-button type="primary" :loading="saving" @click="submitHandle">{{ dataForm.id ? '保存修改' : '新增价格' }}</el-button>
      <el-button @click="visible = false">关闭</el-button>
    </span>
  </el-dialog>
</template>

<script>
  import WarehouseItemFeeEditor from './warehouse-item-fee-editor'
  const defaultForm = () => ({
    id: 0,
    warehouseId: 0,
    effectiveDate: '',
    frozenStorageFee: 0,
    chilledStorageFee: 0,
    frozenStorageMode: 'LEGACY',
    chilledStorageMode: 'LEGACY',
    colorFeeMode: 'LEGACY',
    itemFeeTierList: [],
    frozenColdFee: 0,
    chilledColdFee: 0,
    secondaryFrozenStorageFee: 0,
    secondaryChilledStorageFee: 0,
    scanFeeUnit: 'TON',
    scanFeeRate: 0,
    weightBasis: 'NET',
    wrappingFee: 0,
    wrappingFeeUnit: 'PALLET',
    sortingFee: 0,
    sortingFeeUnit: 'BOX',
    repeatedHandlingFee: 0,
    repeatedHandlingFeeUnit: 'PALLET',
    ownerChangeFee: 0,
    ownerChangeFeeUnit: 'CONTAINER',
    labelingFee: 0,
    labelingFeeUnit: 'BOX',
    innerLabelingFee: 0,
    innerLabelingFeeUnit: 'BOX',
    directTransferFee: 0,
    directTransferFeeUnit: 'CONTAINER',
    singleBoxWeighingFee: 0,
    singleBoxWeighingFeeUnit: 'BOX',
    labelMakingFee: 0,
    labelMakingFeeUnit: 'BOX',
    tapeSealingFee: 0,
    tapeSealingFeeUnit: 'BOX',
    photoFee: 0,
    photoFeeUnit: 'CONTAINER',
    colorFeeTierList: [],
    status: 1,
    remark: ''
  })

  export default {
    components: { WarehouseItemFeeEditor },
    data () {
      return {
        visible: false,
        warehouse: {},
        dataList: [],
        dataListLoading: false,
        saving: false,
        dataForm: defaultForm(),
        dataRule: {
          effectiveDate: [
            { required: true, message: '生效日期不能为空', trigger: 'change' }
          ],
          frozenStorageFee: [
            { required: true, message: '仓储冷冻费不能为空', trigger: 'blur' }
          ],
          chilledStorageFee: [
            { required: true, message: '仓储冷藏费不能为空', trigger: 'blur' }
          ],
          frozenColdFee: [
            { required: true, message: '冷链冷冻装卸费不能为空', trigger: 'blur' }
          ],
          chilledColdFee: [
            { required: true, message: '冷链冷藏装卸费不能为空', trigger: 'blur' }
          ],
          secondaryFrozenStorageFee: [
            { required: true, message: '二批冷冻库费不能为空', trigger: 'blur' }
          ],
          secondaryChilledStorageFee: [
            { required: true, message: '二批冷鲜库费不能为空', trigger: 'blur' }
          ],
          scanFeeUnit: [
            { required: true, message: '扫码费方式不能为空', trigger: 'change' }
          ],
          scanFeeRate: [
            { required: true, message: '扫码费单价不能为空', trigger: 'blur' }
          ],
          weightBasis: [
            { required: true, message: '计重口径不能为空', trigger: 'change' }
          ]
        }
      }
    },
    methods: {
      itemFeeSummary (rate, type, field, legacy) {
        if (rate[field] !== 'ITEM_COUNT') return legacy
        return '按品数：' + (rate.itemFeeTierList || []).filter(row => row.feeType === type).map(row => `${row.rangeStart}至${row.rangeEnd === null ? '无上限' : row.rangeEnd}品 ${row.feeAmount}元`).join('；')
      },
      init (warehouse) {
        this.visible = true
        this.warehouse = Object.assign({}, warehouse || {})
        this.resetForm()
        this.getDataList()
      },
      resetForm () {
        this.dataForm = defaultForm()
        this.dataForm.warehouseId = this.warehouse.id || 0
        this.$nextTick(() => {
          this.$refs.dataForm && this.$refs.dataForm.clearValidate()
        })
      },
      getDataList () {
        if (!this.warehouse.id) {
          this.dataList = []
          return
        }
        this.dataListLoading = true
        this.$http({
          url: this.$http.adornUrl(`/erp/warehouse/rate/list/${this.warehouse.id}`),
          method: 'get',
          params: this.$http.adornParams()
        }).then(({data}) => {
          if (data && data.code === 0) {
            this.dataList = data.list || []
          } else {
            this.dataList = []
            this.$message.error(data.msg || '获取费用历史失败')
          }
          this.dataListLoading = false
        }).catch(() => {
          this.dataListLoading = false
          this.$message.error('获取费用历史失败')
        })
      },
      editHandle (row) {
        this.dataForm = Object.assign(defaultForm(), JSON.parse(JSON.stringify(row || {})))
        this.dataForm.colorFeeTierList = this.dataForm.colorFeeTierList || []
      },
      scanFeeUnitLabel (unit) {
        return unit === 'BOX' ? '按箱' : '按吨'
      },
      weightBasisLabel (value) {
        return value === 'GROSS' ? '毛重' : '净重'
      },
      feeUnitLabel (unit) {
        const map = { TON: '吨', BOX: '箱', PALLET: '托', CONTAINER: '柜' }
        return map[unit] || unit || '-'
      },
      feeWithUnit (amount, unit) {
        const value = Number(amount || 0).toFixed(2)
        return `${value}/ ${this.feeUnitLabel(unit)}`
      },
      colorFeeSummary (tiers) {
        if (!tiers || !tiers.length) return '-'
        return tiers.map(item => {
          const start = Number(item.rangeStart || 0).toString()
          const end = item.rangeEnd === null || item.rangeEnd === undefined || item.rangeEnd === '' ? '以上' : Number(item.rangeEnd).toString()
          return `${start}-${end}${this.feeUnitLabel(item.rangeUnit)} ${Number(item.feeAmount || 0).toFixed(2)}元/${this.feeUnitLabel(item.feeUnit)}`
        }).join('；')
      },
      addColorFeeTier () {
        if (!this.dataForm.colorFeeTierList) {
          this.$set(this.dataForm, 'colorFeeTierList', [])
        }
        this.dataForm.colorFeeTierList.push({
          rangeUnit: 'TON',
          rangeStart: 0,
          rangeEnd: null,
          feeAmount: 0,
          feeUnit: 'TON',
          remark: ''
        })
      },
      removeColorFeeTier (index) {
        this.dataForm.colorFeeTierList.splice(index, 1)
      },
      submitHandle () {
        const itemFeeError = this.$refs.itemFees.validate()
        if (itemFeeError) { this.$message.error(itemFeeError); return }
        this.$refs.dataForm.validate((valid) => {
          if (!valid) {
            return
          }
          this.dataForm.labelingFeeUnit = 'BOX'
          this.dataForm.innerLabelingFeeUnit = 'BOX'
          this.saving = true
          this.$http({
            url: this.$http.adornUrl(`/erp/warehouse/rate/${this.dataForm.id ? 'update' : 'save'}`),
            method: 'post',
            data: this.$http.adornData(Object.assign({}, this.dataForm, { itemFeeTierList: this.$refs.itemFees.payload() }))
          }).then(({data}) => {
            if (data && data.code === 0) {
              this.$message.success('保存成功')
              this.resetForm()
              this.getDataList()
              this.$emit('refreshDataList')
            } else {
              this.$message.error(data.msg || '保存失败')
            }
            this.saving = false
          }).catch(() => {
            this.saving = false
            this.$message.error('保存失败')
          })
        })
      },
      deleteHandle (id) {
        this.$confirm('确定删除这条费用历史吗？', '提示', {
          confirmButtonText: '确定',
          cancelButtonText: '取消',
          type: 'warning'
        }).then(() => {
          this.dataListLoading = true
          this.$http({
            url: this.$http.adornUrl(`/erp/warehouse/rate/delete/${id}`),
            method: 'post',
            data: this.$http.adornData({})
          }).then(({data}) => {
            if (data && data.code === 0) {
              this.$message.success('删除成功')
              this.resetForm()
              this.getDataList()
              this.$emit('refreshDataList')
            } else {
              this.$message.error(data.msg || '删除失败')
              this.dataListLoading = false
            }
          }).catch(() => {
            this.dataListLoading = false
            this.$message.error('删除失败')
          })
        }).catch(() => {})
      }
    }
  }
</script>

<style scoped>
  .fee-rate-tip {
    margin-bottom: 14px;
  }

  .fee-rate-form {
    margin-bottom: 8px;
  }

  .fee-section {
    margin-bottom: 14px;
    padding: 16px 16px 0;
    border: 1px solid #e3e9e7;
    border-radius: 8px;
    background: #fbfcfc;
  }

  .fee-section--basic {
    border-left: 4px solid #2f7f91;
  }

  .fee-section--storage {
    border-left: 4px solid #17a495;
  }

  .fee-section--service {
    border-left: 4px solid #e5963b;
  }

  .fee-section__header {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 16px;
  }

  .fee-section__index {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    border-radius: 9px;
    color: #fff;
    background: #244c5a;
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 1px;
  }

  .fee-section__title,
  .color-fee-title {
    color: #263b43;
    font-size: 15px;
    font-weight: 700;
    line-height: 20px;
  }

  .fee-section__description,
  .color-fee-description {
    margin-top: 2px;
    color: #819097;
    font-size: 12px;
    line-height: 18px;
  }

  .fee-unit-row {
    display: flex;
    gap: 8px;
  }

  .fee-unit-row .el-input-number {
    flex: 1;
  }

  .fee-unit-row .el-select {
    width: 92px;
  }

  .fee-fixed-unit {
    width: 92px;
    line-height: 40px;
    color: #606266;
    text-align: center;
    background: #f5f7fa;
    border: 1px solid #dcdfe6;
    border-radius: 4px;
  }

  .color-fee-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 10px;
  }

  .color-fee-panel {
    margin: 2px 0 16px;
    padding: 12px;
    border: 1px dashed #d8dfdc;
    border-radius: 6px;
    background: #fff;
  }

  .color-fee-table {
    margin-bottom: 0;
  }

  .color-fee-table .el-input-number,
  .color-fee-table .el-select {
    width: 100%;
  }
</style>
