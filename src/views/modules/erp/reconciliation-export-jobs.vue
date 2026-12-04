<template>
  <div>
    <el-button @click="open">导出任务</el-button>
    <el-dialog title="资方对账导出任务" :visible.sync="visible" append-to-body width="920px"
      custom-class="reconciliation-export-dialog" @close="stopPolling">
      <div class="export-actions">
        <span class="export-label">报告类型</span>
        <el-radio-group v-model="type" @change="submitError = ''">
          <el-radio v-if="profitAllowed" label="BATCH_PROFIT">出库批次盈亏报告</el-radio>
          <el-radio v-if="pendingAllowed" label="PENDING_RECONCILIATION">待对账试算</el-radio>
        </el-radio-group>
      </div>
      <template v-if="type === 'BATCH_PROFIT'">
        <div class="export-actions">
          <span class="export-label">导出范围</span>
          <el-radio-group v-model="range" @change="submitError = ''">
            <el-radio label="CURRENT">按当前筛选</el-radio>
            <el-radio label="ALL">全量导出</el-radio>
          </el-radio-group>
        </div>
        <el-alert :closable="false" type="info" show-icon :title="describeProfit(profitParams)"></el-alert>
      </template>
      <template v-else>
        <div class="export-actions">
          <span class="export-label">结算日期</span>
          <el-date-picker v-model="settlementDate" type="date" value-format="yyyy-MM-dd" placeholder="选择结算日期"
            @change="submitError = ''"></el-date-picker>
        </div>
        <el-alert :closable="false" type="info" show-icon
          title="待对账按所选日期试算；待确认、待财务打款仅导出同日已保存明细。不受列表筛选影响，预计应付不是剩余待付。">
        </el-alert>
      </template>
      <div class="export-actions">
        <el-button type="primary" :disabled="!canSubmit" :loading="submitting" @click="submit">提交导出任务</el-button>
        <span class="export-note">{{ selectedJobActive ? '此报告已有任务进行中' : '提交后可关闭窗口，生成后在下方下载' }}</span>
      </div>
      <el-alert v-if="submitError" :title="submitError" :closable="false" type="error" show-icon></el-alert>
      <div class="export-actions export-job-heading">
        <span>导出记录（文件保留 7 天）</span>
        <el-button size="mini" type="text" :loading="loading" :disabled="submitting" @click="loadJobs">刷新</el-button>
      </div>
      <el-alert v-if="jobsError" :title="jobsError" :closable="false" type="error" show-icon></el-alert>
      <el-table :data="jobs" border size="mini" max-height="480" empty-text="暂无导出任务">
        <el-table-column label="报告类型" width="150">
          <template slot-scope="scope">{{ typeText(scope.row.type) }}</template>
        </el-table-column>
        <el-table-column label="导出条件" min-width="200" show-overflow-tooltip>
          <template slot-scope="scope">{{ describeJob(scope.row) }}</template>
        </el-table-column>
        <el-table-column label="提交时间" width="150">
          <template slot-scope="scope">{{ displayTime(scope.row.createdAt) }}</template>
        </el-table-column>
        <el-table-column label="状态" min-width="160" show-overflow-tooltip>
          <template slot-scope="scope">
            <span>{{ scope.row.message }}</span>
            <div v-if="scope.row.status === 'FAILED'" class="export-note">任务号：{{ scope.row.id }}</div>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="72">
          <template slot-scope="scope">
            <el-button v-if="scope.row.status === 'DONE'" type="text" size="mini" :loading="downloading === scope.row.id"
              @click="download(scope.row)">下载</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-dialog>
  </div>
</template>

<script>
import { outboundBillErrorMessage, saveOutboundBill } from '@/utils/outbound-bill-download'

const jobsPath = '/erp/funder-finance/fee-reconciliation/export/jobs'
const batchProfit = 'BATCH_PROFIT'
const pending = 'PENDING_RECONCILIATION'
const typeNames = { [batchProfit]: '出库批次盈亏报告', [pending]: '待对账试算' }
const statusNames = ['待对账', '待确认', '待财务打款', '已完成']
const active = job => job.status === 'QUEUED' || job.status === 'RUNNING'

export default {
  props: {
    filters: { type: Object, required: true },
    profitAllowed: Boolean,
    pendingAllowed: Boolean
  },
  data () {
    return {
      visible: false,
      type: batchProfit,
      range: 'CURRENT',
      capturedFilters: {},
      settlementDate: '',
      jobs: [],
      loading: false,
      submitting: false,
      downloading: '',
      pollTimer: null,
      submitError: '',
      jobsError: ''
    }
  },
  computed: {
    selectedJobActive () { return this.jobs.some(job => job.type === this.type && active(job)) },
    canSubmit () {
      if (this.selectedJobActive || this.loading) return false
      return this.type === batchProfit ? this.profitAllowed : this.pendingAllowed && !!this.settlementDate
    },
    profitParams () {
      return Object.assign({}, this.range === 'CURRENT' ? this.capturedFilters : {}, { range: this.range })
    }
  },
  deactivated () {
    this.visible = false
    this.stopPolling()
  },
  beforeDestroy () { this.stopPolling() },
  methods: {
    open () {
      if (!this.profitAllowed && !this.pendingAllowed) return
      this.type = this.profitAllowed ? batchProfit : pending
      this.range = 'CURRENT'
      this.capturedFilters = Object.assign({}, this.filters)
      this.settlementDate = ''
      this.submitError = ''
      this.visible = true
      this.loadJobs()
    },
    stopPolling () {
      clearTimeout(this.pollTimer)
      this.pollTimer = null
    },
    typeText (type) { return typeNames[type] || '-' },
    describeProfit (params) {
      const full = '权限内全部批次（含内部货权）'
      if (params.range === 'ALL') return full
      const parts = []
      if (params.keyword && params.keyword.trim()) parts.push(`关键词：${params.keyword.trim()}`)
      if (params.workflowStatus != null && params.workflowStatus !== '' && statusNames[params.workflowStatus]) {
        parts.push(`状态：${statusNames[params.workflowStatus]}`)
      }
      if (params.outboundDateStart || params.outboundDateEnd) {
        parts.push(`出库日期：${params.outboundDateStart || '不限'} 至 ${params.outboundDateEnd || '不限'}`)
      }
      return parts.length ? parts.join('；') : `未设筛选，${full}`
    },
    describeJob (job) {
      const params = job.params || {}
      return job.type === pending ? `结算日期：${params.settlementDate || '-'}` : this.describeProfit(params)
    },
    displayTime (value) {
      return value ? new Date(value).toLocaleString('zh-CN', { hour12: false }) : '-'
    },
    async loadJobs () {
      if (this.loading || this.submitting || !this.visible) return
      this.stopPolling()
      this.loading = true
      try {
        const { data } = await this.$http({ url: this.$http.adornUrl(jobsPath), method: 'get', params: this.$http.adornParams() })
        if (!data || data.code !== 0) throw new Error((data && data.msg) || '查询导出任务失败')
        this.jobs = (data.jobs || []).filter(job => job.type !== pending || this.pendingAllowed)
        this.jobsError = ''
      } catch (error) {
        this.jobsError = error.message || '查询导出任务失败'
      } finally {
        this.loading = false
        if (this.visible && this.jobs.some(active)) this.pollTimer = setTimeout(this.loadJobs, 3000)
      }
    },
    async submit () {
      if (!this.canSubmit || this.submitting) return
      const params = this.type === pending ? { settlementDate: this.settlementDate } : this.profitParams
      this.stopPolling()
      this.submitting = true
      this.submitError = ''
      try {
        const { data } = await this.$http({
          url: this.$http.adornUrl(jobsPath),
          method: 'post',
          data: this.$http.adornData(Object.assign({}, params, { type: this.type }))
        })
        if (!data || data.code !== 0 || !data.job) throw new Error((data && data.msg) || '提交导出任务失败')
        this.jobs = [data.job].concat(this.jobs.filter(job => job.id !== data.job.id))
      } catch (error) {
        this.submitError = error.message || '提交导出任务失败'
      } finally {
        this.submitting = false
        this.loadJobs()
      }
    },
    async download (job) {
      if (this.downloading || (job.type === pending && !this.pendingAllowed)) return
      this.downloading = job.id
      try {
        const result = await this.$http({ url: this.$http.adornUrl(`${jobsPath}/${job.id}/download`), method: 'get', responseType: 'blob' })
        const name = job.type === pending ? `待对账试算-${job.params.settlementDate}.xlsx` : '出库批次盈亏报告.xlsx'
        await saveOutboundBill(result, name)
      } catch (error) {
        this.$message.error(error.response ? await outboundBillErrorMessage(error.response) : error.message || '下载失败')
      } finally {
        this.downloading = ''
      }
    }
  }
}
</script>

<style scoped>
.export-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 14px; margin: 14px 0; }
.export-actions:first-child { margin-top: 0; }
.export-label { font-weight: 600; min-width: 60px; }
.export-note { color: #606266; font-size: 12px; }
.export-job-heading { border-top: 1px solid #ebeef5; padding-top: 8px; }
</style>

<style>
.reconciliation-export-dialog { max-width: calc(100vw - 24px); }
</style>
