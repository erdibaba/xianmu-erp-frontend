<template>
  <el-dialog
    :title="title"
    :visible.sync="visible"
    custom-class="sales-export-drawer"
    top="0"
    width="520px"
    append-to-body
    :close-on-click-modal="false">
    <div class="sales-export-content">
      <div class="export-intro">
        <strong>后台生成，不影响继续操作</strong>
        <p>{{ description || salesDescription }}</p>
        <span>任务和文件保留7天，刷新页面后仍可查看。</span>
      </div>
      <div class="export-list-heading"><span>我的导出任务</span><el-button type="text" icon="el-icon-refresh" :loading="jobsLoading" @click="loadJobs">刷新</el-button></div>
      <el-alert v-if="error" :title="error" type="error" :closable="false" show-icon></el-alert>
      <div v-if="!jobs.length && !jobsLoading && !error" class="export-empty">{{ emptyText }}</div>
      <article v-for="job in jobs" :key="job.id" class="sales-export-job">
        <div class="job-heading"><strong>{{ fileName || '销售数据.xlsx' }}</strong><el-tag size="small" :type="statusType(job)">{{ statusLabel(job) }}</el-tag></div>
        <div class="job-time">提交时间：{{ formatTime(job.createdAt) }}</div>
        <div v-if="showKeyword" class="job-time">查询条件：{{ (job.params && job.params.keyword) || '全部确认函' }}</div>
        <div v-if="job.completedAt" class="job-time">完成时间：{{ formatTime(job.completedAt) }}</div>
        <p class="job-message" role="status"><i v-if="isActive(job)" class="el-icon-loading"></i>{{ job.message }}</p>
        <div class="job-footer"><span class="job-id" :title="job.id">任务号：{{ job.id }}</span><el-button v-if="job.status === 'DONE'" size="small" type="primary" plain icon="el-icon-download" :loading="!!downloading[job.id]" @click="download(job)">下载</el-button><el-button v-else-if="job.status === 'FAILED'" size="small" :disabled="submitting" @click="submit(job.params)">重新提交</el-button></div>
      </article>
    </div>
  </el-dialog>
</template>

<script>
export default {
  props: {
    endpoint: { type: String, default: '/erp/saleorder/export/jobs' },
    title: { type: String, default: '销售数据导出任务' },
    fileName: String,
    description: String,
    emptyText: { type: String, default: '暂无任务，点击“导出销售数据”开始生成。' },
    showKeyword: Boolean
  },
  data () {
    return { visible: false, jobs: [], jobsLoading: false, submitting: false, error: '', timer: null, active: true, downloading: {} }
  },
  computed: {
    salesDescription () {
      return this.isAuth('erp:reports:pending-sales:export')
        ? '销售明细、出库明细按提交时的查询条件导出；另包含权限范围内的全量未出库货物明细。'
        : '包含销售明细、出库明细，按提交时的查询条件和账号数据权限导出。'
    }
  },
  created () { this.loadJobs() },
  activated () { this.active = true; this.loadJobs() },
  deactivated () { this.active = false; this.visible = false; this.stopPoll() },
  beforeDestroy () { this.active = false; this.stopPoll() },
  methods: {
    isActive (job) { return job.status === 'QUEUED' || job.status === 'RUNNING' },
    publishCount () { this.$emit('active-count', this.jobs.filter(this.isActive).length) },
    statusLabel (job) { return { QUEUED: '排队中', RUNNING: '生成中', DONE: '可下载', FAILED: '生成失败' }[job.status] || job.status },
    statusType (job) { return { QUEUED: 'info', RUNNING: '', DONE: 'success', FAILED: 'danger' }[job.status] || '' },
    formatTime (value) { return value ? new Date(value).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false }) : '' },
    open () { this.visible = true; this.loadJobs() },
    stopPoll () { if (this.timer) clearTimeout(this.timer); this.timer = null },
    poll () {
      this.stopPoll()
      if (this.active && this.jobs.some(this.isActive)) this.timer = setTimeout(() => this.loadJobs(), 3000)
    },
    async loadJobs () {
      if (this.jobsLoading || !this.active) return
      this.jobsLoading = true
      try {
        const response = await this.$http({ url: this.$http.adornUrl(this.endpoint), method: 'get', params: this.$http.adornParams() })
        if (response.data.code !== 0) throw new Error(response.data.msg || '查询导出任务失败')
        if (!this.active) return
        const rows = response.data.jobs || []
        const ids = new Set(rows.map(job => job.id))
        this.jobs = this.jobs.filter(job => this.isActive(job) && !ids.has(job.id)).concat(rows)
        this.error = ''
        this.publishCount()
      } catch (error) {
        if (this.active) this.error = error.message || '查询导出任务失败，请点击刷新重试'
      } finally { this.jobsLoading = false; this.poll() }
    },
    async submit (params) {
      if (this.submitting) return
      this.visible = true
      this.submitting = true
      this.$emit('submitting', true)
      try {
        const response = await this.$http({ url: this.$http.adornUrl(this.endpoint), method: 'post', data: this.$http.adornData(params || {}) })
        if (response.data.code !== 0 || !response.data.job) throw new Error(response.data.msg || '提交导出失败')
        if (!this.active) return
        const job = response.data.job
        this.jobs = [job].concat(this.jobs.filter(row => row.id !== job.id))
        this.error = ''
        this.publishCount()
        this.poll()
        this.$message[job.status === 'FAILED' ? 'warning' : 'success'](job.status === 'FAILED' ? job.message : job.reused ? '已有导出任务正在生成，请勿重复提交' : '已提交后台任务，完成后可在这里下载')
      } catch (error) {
        if (this.active) { this.error = error.message || '提交导出失败'; this.$message.error(this.error) }
      } finally { this.submitting = false; this.$emit('submitting', false) }
    },
    async download (job) {
      if (this.downloading[job.id]) return
      this.$set(this.downloading, job.id, true)
      try {
        const response = await this.$http({ url: this.$http.adornUrl(`${this.endpoint}/${job.id}/download`), method: 'get', responseType: 'blob' })
        const blob = response.data instanceof Blob ? response.data : new Blob([response.data])
        if ((blob.type || '').indexOf('json') !== -1) throw new Error('下载失败，文件可能已过期或权限已变更，请刷新任务后重试')
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = this.fileName || '销售全量数据.xlsx'
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      } catch (error) { this.$message.error(error.message || '下载失败，请刷新任务后重试') } finally { this.$delete(this.downloading, job.id) }
    }
  }
}
</script>

<style>
.sales-export-drawer.el-dialog { position: absolute; top: 0; right: 0; width: 520px; max-width: 100vw; height: 100%; margin: 0 !important; display: flex; flex-direction: column; border-radius: 0; }
.sales-export-drawer .el-dialog__header { flex: 0 0 auto; padding: 24px; border-bottom: 1px solid #e7ebf2; }
.sales-export-drawer .el-dialog__body { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 20px 24px; background: #f6f8fb; }
.sales-export-drawer .export-intro { padding: 16px; border: 1px solid #dce5f1; border-radius: 6px; color: #263b56; background: #fff; }
.sales-export-drawer .export-intro p { font-size: 12px; line-height: 1.8; margin: 10px 0; }
.sales-export-drawer .export-intro span, .sales-export-drawer .job-time { font-size: 12px; color: #788296; }
.sales-export-drawer .export-list-heading, .sales-export-drawer .job-heading, .sales-export-drawer .job-footer { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
.sales-export-drawer .export-list-heading { margin-top: 14px; font-weight: 600; }
.sales-export-drawer .export-empty { padding: 45px 10px; color: #788296; text-align: center; line-height: 1.8; }
.sales-export-drawer .sales-export-job { padding: 16px; margin-top: 12px; border: 1px solid #e7ebf2; border-radius: 6px; background: #fff; }
.sales-export-drawer .job-heading { margin-bottom: 12px; color: #263b56; }
.sales-export-drawer .job-time { line-height: 1.9; }
.sales-export-drawer .job-message { font-size: 13px; line-height: 1.7; color: #4b5870; }
.sales-export-drawer .job-message i { margin-right: 6px; }
.sales-export-drawer .job-id { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; color: #8c96a6; }
.sales-export-drawer .job-footer .el-button { flex-shrink: 0; }
@media (max-width: 600px) { .sales-export-drawer .el-dialog__header { padding: 20px 16px; } .sales-export-drawer .el-dialog__body { padding: 16px; } }
</style>
