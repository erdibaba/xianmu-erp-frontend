<template>
  <div>
    <el-button @click="open">导出待对账试算</el-button>
    <el-dialog title="导出待对账试算" :visible.sync="visible" append-to-body width="720px"
      custom-class="pending-reconciliation-export" @close="stopPolling">
      <el-alert :closable="false" type="info" show-icon
        title="待对账按所选结算日期试算；待确认、待财务打款仅导出相同结算日期的已保存明细。导出不受列表筛选影响，预计应付不是剩余待付。">
      </el-alert>
      <div class="pending-export-actions">
        <el-date-picker v-model="settlementDate" type="date" value-format="yyyy-MM-dd" placeholder="选择结算日期"></el-date-picker>
        <el-button type="primary" :disabled="!settlementDate || activeJob || loading" :loading="submitting" @click="submit">生成 Excel</el-button>
      </div>
      <div class="pending-export-actions">
        <span>导出任务（文件保留 7 天）</span>
        <el-button size="mini" type="text" :loading="loading" @click="loadJobs">刷新</el-button>
      </div>
      <el-alert v-if="errorMessage" :title="errorMessage" :closable="false" type="error" show-icon></el-alert>
      <el-table :data="jobs" border size="mini" max-height="480" empty-text="暂无导出任务">
        <el-table-column label="结算日期" width="115">
          <template slot-scope="scope">{{ scope.row.params.settlementDate }}</template>
        </el-table-column>
        <el-table-column label="提交时间" width="155">
          <template slot-scope="scope">{{ displayTime(scope.row.createdAt) }}</template>
        </el-table-column>
        <el-table-column label="状态" prop="message" min-width="185"></el-table-column>
        <el-table-column label="操作" width="82">
          <template slot-scope="scope">
            <el-button v-if="scope.row.status === 'DONE'" type="text" size="mini" :loading="downloading === scope.row.id" @click="download(scope.row)">下载</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-dialog>
  </div>
</template>

<script>
import { outboundBillErrorMessage, saveOutboundBill } from '@/utils/outbound-bill-download'

const jobsPath = '/erp/funder-finance/fee-reconciliation/pending-export/jobs'

export default {
  data () {
    return { visible: false, settlementDate: '', jobs: [], loading: false, submitting: false, downloading: '', pollTimer: null, errorMessage: '' }
  },
  computed: {
    activeJob () { return this.jobs.some(job => job.status === 'QUEUED' || job.status === 'RUNNING') }
  },
  deactivated () {
    this.visible = false
    this.stopPolling()
  },
  beforeDestroy () { this.stopPolling() },
  methods: {
    open () {
      this.settlementDate = ''
      this.visible = true
      this.loadJobs()
    },
    stopPolling () {
      clearTimeout(this.pollTimer)
      this.pollTimer = null
    },
    displayTime (value) {
      return value ? new Date(value).toLocaleString('zh-CN', { hour12: false }) : '-'
    },
    async loadJobs () {
      if (this.loading) return
      this.stopPolling()
      this.loading = true
      try {
        const { data } = await this.$http({ url: this.$http.adornUrl(jobsPath), method: 'get', params: this.$http.adornParams() })
        if (!data || data.code !== 0) throw new Error((data && data.msg) || '查询导出任务失败')
        this.jobs = data.jobs || []
        this.errorMessage = ''
      } catch (error) {
        this.errorMessage = error.message || '查询导出任务失败'
      } finally {
        this.loading = false
        if (this.visible && this.activeJob) this.pollTimer = setTimeout(this.loadJobs, 3000)
      }
    },
    async submit () {
      if (!this.settlementDate || this.submitting || this.loading || this.activeJob) return
      this.submitting = true
      try {
        const { data } = await this.$http({
          url: this.$http.adornUrl(jobsPath),
          method: 'post',
          data: this.$http.adornData({ settlementDate: this.settlementDate })
        })
        if (!data || data.code !== 0 || !data.job) throw new Error((data && data.msg) || '提交导出任务失败')
        this.jobs = [data.job].concat(this.jobs.filter(job => job.id !== data.job.id))
        this.errorMessage = ''
        await this.loadJobs()
      } catch (error) {
        this.errorMessage = error.message || '提交导出任务失败'
      } finally {
        this.submitting = false
      }
    },
    async download (job) {
      if (this.downloading) return
      this.downloading = job.id
      try {
        const result = await this.$http({ url: this.$http.adornUrl(`${jobsPath}/${job.id}/download`), method: 'get', responseType: 'blob' })
        await saveOutboundBill(result, `待对账试算-${job.params.settlementDate}.xlsx`)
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
.pending-export-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin: 14px 0; }
</style>

<style>
.pending-reconciliation-export { max-width: calc(100vw - 24px); }
</style>
