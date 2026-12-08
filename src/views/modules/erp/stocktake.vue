<template>
  <div class="mod-stocktake">
    <el-form :inline="true" size="small" @submit.native.prevent="load(1)">
      <el-form-item label="盘点日期">
        <el-date-picker v-model="filters.date" type="date" value-format="yyyy-MM-dd" placeholder="全部日期"></el-date-picker>
      </el-form-item>
      <el-form-item label="仓库">
        <el-select v-model="filters.warehouseId" clearable filterable placeholder="全部仓库">
          <el-option v-for="item in warehouses" :key="item.id" :label="item.name" :value="item.id"></el-option>
        </el-select>
      </el-form-item>
      <el-form-item label="状态">
        <el-select v-model="filters.status" clearable placeholder="全部状态">
          <el-option label="录入中" value="draft"></el-option>
          <el-option label="已完成" value="completed"></el-option>
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button native-type="submit">查询</el-button>
        <el-button v-if="isAuth('erp:stocktake:create')" type="primary" @click="openCreate">新建盘库</el-button>
      </el-form-item>
    </el-form>
    <el-table v-loading="loading" :data="items" border size="small">
      <el-table-column prop="id" label="任务编号" width="100"></el-table-column>
      <el-table-column prop="countDate" label="盘点日期" width="115"></el-table-column>
      <el-table-column prop="warehouseName" label="仓库" min-width="150" show-overflow-tooltip></el-table-column>
      <el-table-column prop="ownershipName" label="货权" min-width="165" show-overflow-tooltip></el-table-column>
      <el-table-column prop="snapshotAt" label="库存快照时间" width="170"></el-table-column>
      <el-table-column label="状态" width="95">
        <template slot-scope="scope">
          <el-tag size="mini" :type="scope.row.completedAt ? 'success' : 'info'">{{ scope.row.completedAt ? '已完成' : '录入中' }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="completedAt" label="完成时间" width="170"></el-table-column>
      <el-table-column label="操作" width="145">
        <template slot-scope="scope">
          <el-button type="text" size="small" @click="$refs.detail.open(scope.row.id)">{{ scope.row.completedAt ? '查看' : '查看/录入' }}</el-button>
          <el-button v-if="canDelete(scope.row)" type="text" size="small" class="stocktake-delete"
            :loading="deleting === scope.row.id" :disabled="!!deleting" @click="deleteTask(scope.row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>
    <el-pagination :current-page="page" :page-size="20" :total="total" layout="total, prev, pager, next" @current-change="load"></el-pagination>

    <el-dialog title="新建盘库" :visible.sync="createVisible" width="min(530px, 94vw)" append-to-body
      :close-on-click-modal="false" :close-on-press-escape="!creating" :show-close="!creating">
      <el-form v-loading="optionLoading" label-width="88px" size="small" @submit.native.prevent>
        <el-form-item label="盘点日期">
          <el-date-picker v-model="form.countDate" type="date" value-format="yyyy-MM-dd" disabled></el-date-picker>
        </el-form-item>
        <el-form-item label="仓库" required>
          <el-select v-model="form.warehouseId" filterable placeholder="请选择盘点仓库" class="stocktake-select">
            <el-option v-for="item in warehouses" :key="item.id" :label="item.name" :value="item.id"></el-option>
          </el-select>
        </el-form-item>
        <el-form-item label="货权" required>
          <el-select v-model="form.ownershipName" filterable placeholder="请选择实际货权" class="stocktake-select">
            <el-option v-for="item in owners" :key="item" :label="item" :value="item"></el-option>
          </el-select>
        </el-form-item>
        <el-alert title="建单时固定当天的 ERP 在库箱数（可售＋占用未出库）。后续库存变动不影响本次盘点。" :closable="false" type="info" show-icon></el-alert>
      </el-form>
      <span slot="footer">
        <el-button size="small" :disabled="creating" @click="createVisible = false">取消</el-button>
        <el-button size="small" type="primary" :loading="creating" :disabled="optionLoading || !form.warehouseId || !form.ownershipName"
          @click="create">建立盘库快照</el-button>
      </span>
    </el-dialog>
    <stocktake-detail ref="detail" @updated="load(page)"></stocktake-detail>
  </div>
</template>

<script>
import StocktakeDetail from './stocktake-detail.vue'
import { stocktakeRequest } from './stocktake-request'

export default {
  components: { StocktakeDetail },
  data () {
    return {
      loading: false,
      createVisible: false,
      optionLoading: false,
      creating: false,
      deleting: '',
      filters: { date: '', status: '', warehouseId: '' },
      form: {},
      owners: [],
      warehouses: [],
      items: [],
      page: 1,
      total: 0
    }
  },
  created () {
    this.load(1)
    stocktakeRequest(this, '/warehouses').then(result => { this.warehouses = result.list }).catch(e => this.$message.error(e.message))
  },
  methods: {
    async load (page) {
      const request = (this.listSequence || 0) + 1
      this.listSequence = request
      this.loading = true
      try {
        const data = await stocktakeRequest(this, '/list', { params: { ...this.filters, page } })
        if (request !== this.listSequence) return
        const lastPage = Math.max(1, data.page.totalPage)
        if (page > lastPage) return this.load(lastPage)
        this.items = data.page.list || []
        this.total = data.page.totalCount
        this.page = page
      } catch (e) {
        if (request === this.listSequence) this.$message.error(e.message)
      } finally {
        if (request === this.listSequence) this.loading = false
      }
    },
    canDelete (task) {
      return !task.completedAt && this.isAuth('erp:stocktake:delete')
    },
    async deleteTask (task) {
      if (this.deleting || !this.canDelete(task)) return
      this.deleting = task.id
      try {
        try {
          await this.$confirm(`删除盘库任务 ${task.id}？盘点明细及上传的凭证会一起删除，无法恢复；实际库存不变。`, '删除盘库', {
            type: 'warning',
            confirmButtonText: '确认删除'
          })
        } catch (_) { return }
        await stocktakeRequest(this, '/' + task.id + '/delete', { method: 'post', params: { revision: task.revision } })
        this.$message.success('盘库任务已删除')
        await this.load(this.page)
      } catch (e) {
        this.$message.error(e.message)
      } finally { this.deleting = '' }
    },
    async openCreate () {
      if (this.optionLoading) return
      this.form = { countDate: '', warehouseId: '', ownershipName: '' }
      this.createVisible = true
      this.optionLoading = true
      try {
        const data = await stocktakeRequest(this, '/create-options')
        this.form.countDate = data.today
        this.owners = data.owners
      } catch (e) {
        this.$message.error(e.message)
        this.createVisible = false
      } finally { this.optionLoading = false }
    },
    async create () {
      if (this.creating) return
      this.creating = true
      try {
        const data = await stocktakeRequest(this, '/create', { method: 'post', data: this.form })
        this.createVisible = false
        this.load(1)
        this.$refs.detail.open(data.id)
      } catch (e) {
        this.$message.error(e.message)
      } finally { this.creating = false }
    }
  }
}
</script>

<style scoped>
.stocktake-select { width: 100%; }
.stocktake-delete { color: #c43d3d; }
.el-pagination { margin-top: 12px; }
</style>
