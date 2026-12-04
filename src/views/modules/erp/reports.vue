<template>
  <div class="mod-reports">
    <header class="reports-heading">
      <div class="heading-title"><span class="heading-icon"><i class="el-icon-document"></i></span><div><h2>业务报表</h2><p>按需筛选，自由组合工作表，后台生成完整报告。</p></div></div>
      <span class="heading-status"><i :class="activeJobCount ? 'el-icon-loading' : 'el-icon-circle-check'"></i>{{ activeJobCount ? activeJobCount + ' 个任务生成中' : '后台导出已就绪' }}</span>
    </header>
    <section class="report-panel filter-panel">
      <div class="panel-heading"><div><h3>筛选范围</h3><p>未填写的条件表示不限</p></div><el-button type="text" icon="el-icon-refresh" :disabled="loading" @click="reset">重置条件</el-button></div>
      <el-form :model="form" label-position="top" class="report-filters">
      <el-form-item label="出库日期" class="date-filter">
        <el-date-picker v-model="form.outbound" type="daterange" value-format="yyyy-MM-dd" range-separator="至" start-placeholder="开始日期" end-placeholder="结束日期" clearable></el-date-picker>
      </el-form-item>
      <el-form-item label="批次系统创建时间" class="date-filter">
        <el-date-picker v-model="form.created" type="daterange" value-format="yyyy-MM-dd" range-separator="至" start-placeholder="开始日期" end-placeholder="结束日期" clearable></el-date-picker>
      </el-form-item>
      <el-form-item label="是否包含历史导入">
        <el-select v-model="form.includeHistory"><el-option label="包含历史导入" value="true"></el-option><el-option label="不包含历史导入" value="false"></el-option></el-select>
      </el-form-item>
      <el-form-item label="二批商">
        <el-input v-model.trim="form.customerName" placeholder="手动输入，模糊查询" clearable></el-input>
      </el-form-item>
      <el-form-item label="产品编码">
        <el-input v-model.trim="form.productCode" placeholder="手动输入，精确匹配" clearable></el-input>
      </el-form-item>
      <el-form-item label="产品市场流通名称">
        <el-input v-model.trim="form.marketName" placeholder="手动输入，模糊查询" clearable></el-input>
      </el-form-item>
      </el-form>
      <div class="filter-note"><i class="el-icon-info"></i><span>日期包含起止日，两组批次日期取交集。产品筛选仅统计匹配明细及其分摊金额，不代表完整批次。</span></div>
      <div class="report-actions"><div class="action-hint"><strong>每日出库批次盈亏报告</strong><span>支持 {{ availableSheetOptions.length }} 类工作表，可按需勾选后导出</span></div><div class="action-buttons"><el-button v-if="canExportReports" :loading="chartLoading" icon="el-icon-picture-outline" @click="generateChart">生成二批商盈亏图</el-button><el-button v-if="canExportReports" type="primary" :loading="loading" icon="el-icon-download" @click="exportReport">导出每日出库批次盈亏报告</el-button></div></div>
    </section>
    <el-alert v-if="isAuth('erp:data-scope:diao-readonly')" class="scope-notice" :closable="false" type="info" show-icon title="当前仅统计名称含精备或刁总冷库的货物，金额仅包含这些货物对应的分摊。"></el-alert>
    <section class="report-panel export-jobs">
      <div class="panel-heading"><div><h3>导出任务 <span class="count-badge">{{ exportJobs.length }}</span></h3><p>任务和文件保留 7 天，刷新页面后仍可查看</p></div><el-button type="text" icon="el-icon-refresh" :loading="jobsLoading" @click="loadExportJobs">刷新任务</el-button></div>
      <el-alert v-if="exportJobError" :closable="false" type="error" show-icon :title="exportJobError"></el-alert>
      <div v-if="!exportJobs.length" class="jobs-empty"><span class="empty-icon"><i class="el-icon-document"></i></span><div><strong>暂无导出任务</strong><p>选择工作表并提交后，可在这里查看进度和下载报告。</p></div></div>
      <div v-for="job in exportJobs" :key="job.id" class="export-job">
        <div class="job-document"><span class="job-file-icon"><i class="el-icon-document"></i></span><div><strong>{{ jobSheets(job) }}</strong><span class="job-time">{{ job.createdAt | exportTime }}</span></div></div>
        <div class="job-progress" role="status"><el-tag :type="jobStatusType(job)" size="small">{{ jobStatusLabel(job) }}</el-tag><p>{{ job.message }}</p><div v-if="job.status === 'RUNNING'" class="job-activity" aria-label="正在生成报告"></div></div>
        <div class="job-actions"><el-button v-if="job.status === 'DONE'" size="small" plain type="primary" icon="el-icon-download" @click="downloadExport(job)">下载报告</el-button><el-button v-else-if="job.status === 'FAILED'" size="small" :disabled="loading" icon="el-icon-refresh" @click="submitExportJob(job.params)">重新提交</el-button><span v-else class="job-wait"><i class="el-icon-loading"></i>请稍候</span></div>
      </div>
    </section>
    <el-dialog title="选择导出的Sheet" :visible.sync="sheetDialog" width="min(680px, 94vw)" :close-on-click-modal="false" custom-class="report-sheet-dialog">
      <p class="sheet-intro">勾选需要的工作表，将生成在同一个 Excel 文件中。</p>
      <el-checkbox-group v-model="selectedSheets" class="sheet-options">
        <el-checkbox v-for="option in availableSheetOptions" :key="option.key" :label="option.key" border class="sheet-option"><strong>{{ option.name }}</strong><span class="sheet-description">{{ option.description }}</span></el-checkbox>
      </el-checkbox-group>
      <p v-if="selectedSheets.indexOf('sales') !== -1" class="sheet-note">销售单明细包含全部销售单，不受出库日期及批次创建时间限制。</p>
      <section v-if="canExportPending && selectedSheets.indexOf('pending') !== -1" class="pending-filters"><h4>未出库明细专用条件</h4><el-form label-position="top" class="pending-filter-grid"><el-form-item label="销售单号 / 合同号"><el-input v-model.trim="pendingFilters.keyword" placeholder="模糊查询，可不填" clearable></el-input></el-form-item><el-form-item label="销售单创建日期"><el-date-picker v-model="pendingFilters.created" type="daterange" value-format="yyyy-MM-dd" range-separator="至" start-placeholder="开始日期" end-placeholder="结束日期" clearable></el-date-picker></el-form-item></el-form><p>审批不限；整单未出清即纳入，部分出库的销售单仍保留已出库产品。上方二批商、产品及历史导入条件生效，不使用出库日期和批次创建时间。</p></section>
      <span slot="footer" class="sheet-footer"><span>已选择 <strong>{{ selectedSheets.length }}</strong> 个工作表</span><div><el-button :disabled="loading" @click="sheetDialog = false">取消</el-button><el-button type="primary" :loading="loading" :disabled="!selectedSheets.length" @click="confirmExport">确认导出</el-button></div></span>
    </el-dialog>
    <section v-if="chartData" class="report-panel profit-chart">
      <div class="panel-heading"><div><h3>二批商盈亏图</h3><p>按当前查询范围汇总，支持下载完整长图</p></div></div>
      <p>盈亏 = 销售金额 + 延期费用 - 采购总金额 - 本次成本费用。</p>
      <p>已纳入 {{ chartData.settled }} 个批次；另有 {{ chartData.pending }} 个批次待对账，未计入盈亏。全部待对账的二批商只显示状态，不作为零盈亏。</p>
      <p v-if="!chartData.customers.length">当前查询条件下暂无数据。</p>
      <div v-for="(page, index) in chartPages" :key="index" class="chart-page">
        <el-button size="small" @click="downloadChart(index)">下载完整图片</el-button>
        <div class="chart-scroll"><canvas ref="profitCanvas" role="img" aria-label="二批商盈亏汇总完整长图"></canvas></div>
      </div>
    </section>
  </div>
</template>

<script>
function defaults () {
  const now = new Date()
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
  return { outbound: [], created: [today, today], customerName: '', productCode: '', marketName: '', includeHistory: 'true' }
}
export default {
  data () {
    return {
      form: defaults(),
      loading: false,
      sheetDialog: false,
      selectedSheets: ['detail', 'summary'],
      pendingFilters: { keyword: '', created: [] },
      sheetOptions: [
        { key: 'detail', name: '出库批次明细', description: '按产品及销售单价展开，核对逐项盈亏' },
        { key: 'summary', name: '出库批次汇总', description: '每个出库批次一行，查看批次汇总金额' },
        { key: 'sales', name: '销售单明细', description: '全部销售单，含实际销售及延期情况' },
        { key: 'pending', name: '销售单未出库货物明细', description: '整单未出清的销售单，审批状态不限' }
      ],
      chartLoading: false,
      chartData: null,
      chartCaption: [],
      chartTime: '',
      exportJobs: [],
      exportJobError: '',
      exportPollTimer: null,
      jobsLoading: false
    }
  },
  filters: { exportTime (value) { return value ? new Date(value).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false }) : '' } },
  created () { this.loadExportJobs() },
  beforeDestroy () { if (this.exportPollTimer) clearTimeout(this.exportPollTimer) },
  computed: {
    canExportReports () { return this.isAuth('erp:reports:list') && this.isAuth('erp:reports:export') },
    canExportPending () { return this.isAuth('erp:reports:pending-sales:export') },
    availableSheetOptions () { return this.sheetOptions.filter(option => option.key !== 'pending' || this.canExportPending) },
    activeJobCount () { return this.exportJobs.filter(job => job.status === 'QUEUED' || job.status === 'RUNNING').length },
    chartPages () {
      const rows = this.chartData ? this.chartData.customers : []
      return rows.length ? [rows] : []
    }
  },
  methods: {
    reset () { this.form = defaults(); this.pendingFilters = { keyword: '', created: [] } },
    jobSheets (job) {
      const keys = (job.params && job.params.sheets) || ['detail', 'summary']
      return this.sheetOptions.filter(option => keys.indexOf(option.key) !== -1).map(option => option.name).join(' / ')
    },
    jobStatusLabel (job) { return { QUEUED: '排队中', RUNNING: '生成中', DONE: '可下载', FAILED: '生成失败' }[job.status] || job.status },
    jobStatusType (job) { return { QUEUED: 'info', RUNNING: '', DONE: 'success', FAILED: 'danger' }[job.status] || '' },
    buildParams () {
      const f = this.form
      return {
        outboundDateStart: (f.outbound || [])[0] || '',
        outboundDateEnd: (f.outbound || [])[1] || '',
        createdDateStart: (f.created || [])[0] || '',
        createdDateEnd: (f.created || [])[1] || '',
        customerName: f.customerName,
        productCode: f.productCode,
        marketName: f.marketName,
        includeHistory: f.includeHistory || 'true'
      }
    },
    async generateChart () {
      if (this.chartLoading) return
      this.chartLoading = true
      this.chartData = null
      const params = this.buildParams()
      try {
        const response = await this.$http({ url: this.$http.adornUrl('/erp/funder-finance/reports/daily-profit/customers'), method: 'get', params: this.$http.adornParams(params), timeout: 300000 })
        if (response.data.code !== 0) throw new Error(response.data.msg || '生成失败')
        this.chartCaption = [
          '出库日期：' + (params.outboundDateStart ? params.outboundDateStart + ' 至 ' + params.outboundDateEnd : '不限') + '；批次创建日期：' + (params.createdDateStart ? params.createdDateStart + ' 至 ' + params.createdDateEnd : '不限'),
          '二批商：' + (params.customerName || '全部') + '；产品编码：' + (params.productCode || '全部') + '；市场流通名称：' + (params.marketName || '全部') + '；包含历史导入：' + (params.includeHistory === 'false' ? '否' : '是')
        ]
        this.chartTime = new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' }) + '（北京时间）'
        this.chartData = response.data.data
        await this.$nextTick()
        this.drawCharts()
      } catch (error) { this.$message.error(error.message || '生成失败') } finally { this.chartLoading = false }
    },
    drawCharts () {
      const data = this.chartData
      const max = data.customers.reduce((value, row) => Math.max(value, Math.abs(Number(row.profit))), 1)
      const gain = data.customers.find(row => Number(row.profit) > 0)
      const losses = data.customers.filter(row => Number(row.profit) < 0)
      const loss = losses[losses.length - 1]
      this.chartPages.forEach((rows, index) => {
        const canvas = this.$refs.profitCanvas[index]
        canvas.width = 1400
        canvas.height = 340 + rows.length * 54
        const ctx = canvas.getContext('2d')
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.fillStyle = '#182b40'
        ctx.font = 'bold 30px "Microsoft YaHei", sans-serif'
        ctx.fillText('二批商盈亏汇总（元）', 32, 48)
        ctx.font = '18px "Microsoft YaHei", sans-serif'
        this.chartCaption.forEach((text, i) => ctx.fillText(text, 32, 82 + i * 28, 1330))
        ctx.fillText('生成时间：' + this.chartTime, 32, 140)
        ctx.fillText('合计盈亏：' + Number(data.total).toFixed(2) + '元；已结算 ' + data.settled + ' 批；待对账 ' + data.pending + ' 批（未计入）', 32, 172)
        ctx.fillText('盈利最多：' + (gain ? gain.name + ' +' + Number(gain.profit).toFixed(2) : '无') + '；亏损最多：' + (loss ? loss.name + ' ' + Number(loss.profit).toFixed(2) : '无'), 32, 204, 1330)
        ctx.fillText('红色：盈利  ·  绿色：亏损；产品筛选仅含匹配产品分摊金额。待对账不视为0元。', 32, 236)
        const zero = 880
        ctx.strokeStyle = '#b8c3ce'
        ctx.beginPath(); ctx.moveTo(zero, 268); ctx.lineTo(zero, canvas.height - 45); ctx.stroke()
        ctx.fillText('0', zero - 5, canvas.height - 18)
        rows.forEach((row, i) => {
          const y = 302 + i * 54
          ctx.fillStyle = '#182b40'
          ctx.font = '17px "Microsoft YaHei", sans-serif'
          ctx.fillText(row.name, 32, y, 400)
          ctx.font = '13px "Microsoft YaHei", sans-serif'
          ctx.fillText('已结算 ' + row.settled + ' 批 / 待对账 ' + row.pending + ' 批', 32, y + 19)
          ctx.font = '17px "Microsoft YaHei", sans-serif'
          if (row.profit === null) { ctx.fillText('全部待对账，未纳入', 660, y); return }
          const value = Number(row.profit)
          const width = Math.abs(value) / max * 290
          ctx.fillStyle = value > 0 ? '#e43b40' : value < 0 ? '#12956c' : '#64748b'
          ctx.fillRect(value < 0 ? zero - width : zero, y - 20, width, 26)
          ctx.textAlign = value < 0 ? 'right' : 'left'
          ctx.fillText((value > 0 ? '+' : '') + value.toFixed(2), value < 0 ? zero - width - 9 : zero + width + 9, y, 140)
          ctx.textAlign = 'left'
        })
      })
    },
    downloadChart (index) {
      const canvas = this.$refs.profitCanvas[index]
      const link = document.createElement('a')
      link.download = '二批商盈亏图.png'
      link.href = canvas.toDataURL('image/png')
      link.click()
    },
    async loadExportJobs () {
      if (this.jobsLoading) return
      this.jobsLoading = true
      try {
        const response = await this.$http({ url: this.$http.adornUrl('/erp/funder-finance/reports/daily-profit/jobs'), method: 'get', params: this.$http.adornParams() })
        if (response.data.code !== 0) throw new Error(response.data.msg || '查询导出任务失败')
        this.exportJobError = ''
        const jobs = response.data.jobs || []
        const serverIds = new Set(jobs.map(job => job.id))
        const localActive = this.exportJobs.filter(job => (job.status === 'QUEUED' || job.status === 'RUNNING') && !serverIds.has(job.id))
        this.exportJobs = localActive.concat(jobs)
        this.scheduleExportPoll()
      } catch (error) {
        this.exportJobError = error.message || '查询导出任务失败，请联系管理员检查报表服务'
      } finally { this.jobsLoading = false }
    },
    scheduleExportPoll () {
      if (this.exportPollTimer) clearTimeout(this.exportPollTimer)
      if (this.exportJobs.some(job => job.status === 'QUEUED' || job.status === 'RUNNING')) this.exportPollTimer = setTimeout(() => this.loadExportJobs(), 2500)
    },
    async submitExportJob (savedParams) {
      if (this.loading || !this.canExportReports) return
      const params = Object.assign({}, savedParams || this.buildParams(), {
        sheets: (savedParams ? (savedParams.sheets || ['detail', 'summary']) : this.selectedSheets)
          .filter(key => key !== 'pending' || this.canExportPending)
      })
      if (!savedParams && params.sheets.includes('pending')) {
        Object.assign(params, {
          pendingKeyword: this.pendingFilters.keyword,
          pendingCreatedDateStart: (this.pendingFilters.created || [])[0] || '',
          pendingCreatedDateEnd: (this.pendingFilters.created || [])[1] || ''
        })
      }
      if (!params.sheets.includes('pending')) {
        delete params.pendingKeyword
        delete params.pendingCreatedDateStart
        delete params.pendingCreatedDateEnd
      }
      if (params.sheets && !params.sheets.length) return this.$message.warning('请至少选择一个Sheet')
      this.loading = true
      try {
        const response = await this.$http({ url: this.$http.adornUrl('/erp/funder-finance/reports/daily-profit/jobs'), method: 'post', data: this.$http.adornData(params) })
        if (response.data.code !== 0) throw new Error(response.data.msg || '提交导出失败')
        if (response.data.job) {
          this.exportJobs = [response.data.job].concat(this.exportJobs.filter(job => job.id !== response.data.job.id))
          this.scheduleExportPoll()
        }
        this.$message.success('已提交导出任务，可在下方查看进度')
        this.sheetDialog = false
        await this.loadExportJobs()
      } catch (error) {
        this.$message.error(error.message || '提交导出失败')
      } finally { this.loading = false }
    },
    exportReport () {
      if (!this.canExportReports || this.loading) return
      this.selectedSheets = ['detail', 'summary']
      this.sheetDialog = true
    },
    confirmExport () {
      if (!this.selectedSheets.length) return this.$message.warning('请至少选择一个Sheet')
      return this.submitExportJob()
    },
    async downloadExport (job) {
      try {
        const response = await this.$http({ url: this.$http.adornUrl(`/erp/funder-finance/reports/daily-profit/jobs/${job.id}/download`), method: 'get', responseType: 'blob' })
        const blob = new Blob([response.data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
        const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = '每日出库批次盈亏报告.xlsx'; link.click(); URL.revokeObjectURL(url)
      } catch (error) { this.$message.error(error.message || '下载失败，请重新提交') }
    }
  }
}
</script>

<style scoped>
.mod-reports { --report-ink: #172343; --report-primary: #0b1457; --report-muted: #788296; --report-line: #e7ebf2; color: var(--report-ink); padding: 8px 4px 24px; background: linear-gradient(150deg, #f7f9fc 0%, #fff 55%, #f7f8fb 100%); }
.reports-heading, .heading-title, .panel-heading, .report-actions, .action-buttons, .sheet-footer { display: flex; align-items: center; justify-content: space-between; gap: 18px; }
.reports-heading { margin: 4px 0 24px; padding: 0 6px; }
.heading-title { justify-content: flex-start; }
.heading-icon { width: 48px; height: 48px; display: grid; place-items: center; flex: 0 0 auto; border: 1px solid #dfe5f0; border-radius: 12px; color: var(--report-primary); background: linear-gradient(135deg, #fff, #e9edf7); font-size: 25px; }
.reports-heading h2 { margin: 0 0 7px; font-size: 25px; font-weight: 600; letter-spacing: 1px; }
.reports-heading p, .panel-heading p { margin: 0; color: var(--report-muted); font-size: 13px; line-height: 1.6; }
.heading-status { white-space: nowrap; font-size: 12px; color: #687791; }
.heading-status i { margin-right: 7px; }
.report-panel { margin-bottom: 20px; padding: 24px; background: #fff; border: 1px solid var(--report-line); border-radius: 12px; box-shadow: 0 4px 20px rgba(21, 39, 77, .035); }
.panel-heading { margin-bottom: 22px; }
.panel-heading h3 { display: flex; align-items: center; gap: 8px; margin: 0 0 5px; font-size: 16px; font-weight: 600; }
.panel-heading .el-button { flex-shrink: 0; }
.report-filters { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 20px 24px; }
.report-filters >>> .el-form-item, .pending-filters >>> .el-form-item { margin: 0; min-width: 0; }
.report-filters >>> .el-form-item__label, .pending-filters >>> .el-form-item__label { padding-bottom: 8px; color: #4b5870; line-height: 20px; font-size: 13px; }
.report-filters .el-input, .report-filters .el-select, .report-filters .el-date-editor, .pending-filters .el-input, .pending-filters .el-date-editor { width: 100%; max-width: 100%; }
.report-filters >>> .el-range-input, .pending-filters >>> .el-range-input { width: 39%; }
.filter-note { display: flex; align-items: flex-start; gap: 8px; margin-top: 22px; color: #7c8798; font-size: 12px; line-height: 1.8; }
.filter-note i { margin-top: 4px; color: #8a95a8; }
.report-actions { border-top: 1px solid var(--report-line); margin-top: 20px; padding-top: 20px; }
.action-hint strong, .action-hint span { display: block; }
.action-hint strong { font-size: 14px; font-weight: 500; margin-bottom: 6px; }
.action-hint span { color: var(--report-muted); font-size: 12px; }
.action-buttons { justify-content: flex-end; gap: 10px; }
.action-buttons .el-button + .el-button { margin-left: 0; }
.scope-notice { margin-bottom: 20px; }
.count-badge { display: inline-block; padding: 2px 7px; border-radius: 6px; color: #69758e; background: #f0f3f8; font-size: 12px; font-weight: 500; }
.export-jobs .panel-heading { margin-bottom: 14px; }
.jobs-empty { display: flex; justify-content: center; align-items: center; gap: 17px; min-height: 130px; border-top: 1px solid var(--report-line); }
.empty-icon { font-size: 34px; color: #b9c3d5; }
.jobs-empty strong { font-size: 14px; font-weight: 500; color: #66738a; }
.jobs-empty p { margin: 8px 0 0; color: #929bac; font-size: 12px; line-height: 1.7; }
.export-job { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(180px, 1fr) 110px; gap: 22px; align-items: center; padding: 20px 0; border-top: 1px solid var(--report-line); }
.job-document { display: flex; gap: 12px; align-items: center; min-width: 0; }
.job-document strong { display: block; font-size: 13px; font-weight: 500; line-height: 1.7; overflow-wrap: anywhere; }
.job-file-icon { display: grid; place-items: center; width: 36px; height: 42px; flex-shrink: 0; border-radius: 7px; color: #475482; background: #f0f3fa; font-size: 21px; }
.job-time { display: block; color: #8993a5; font-size: 12px; margin-top: 5px; }
.job-progress p { color: #8993a5; font-size: 12px; line-height: 1.6; margin: 6px 0 0; }
.job-actions { text-align: right; }
.job-wait { color: #929bac; font-size: 12px; }
.job-wait i { margin-right: 6px; }
.job-activity { height: 3px; max-width: 180px; background: linear-gradient(90deg, #e9edf7, #6a78a9, #e9edf7); background-size: 200% 100%; border-radius: 2px; margin-top: 8px; animation: report-running 1.8s linear infinite; }
@keyframes report-running { to { background-position: -200% 0; } }
.sheet-intro { margin: 0 0 18px; color: #788296; line-height: 1.7; }
.sheet-options { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.sheet-option.el-checkbox.is-bordered { display: flex; align-items: flex-start; width: 100%; height: auto; min-height: 88px; margin: 0; padding: 17px 14px; border-color: #e1e6f0; border-radius: 8px; white-space: normal; }
.sheet-option.el-checkbox.is-bordered + .sheet-option.el-checkbox.is-bordered { margin-left: 0; }
.sheet-option.el-checkbox.is-bordered.is-checked { background: #f5f6fb; border-color: #6975a5; }
.sheet-option >>> .el-checkbox__input { margin-top: 2px; }
.sheet-option >>> .el-checkbox__label { display: block; white-space: normal; min-width: 0; padding-left: 10px; }
.sheet-option strong { display: block; font-size: 14px; font-weight: 500; line-height: 1.5; }
.sheet-description { display: block; font-size: 12px; line-height: 1.7; color: #8993a5; margin-top: 5px; }
.sheet-note, .pending-filters p { color: #7d8797; font-size: 12px; line-height: 1.8; margin-bottom: 0; }
.pending-filters { margin-top: 20px; padding: 17px; background: #f8f9fc; border-radius: 8px; }
.pending-filters h4 { margin: 0 0 16px; font-size: 13px; font-weight: 600; }
.pending-filter-grid { display: grid; grid-template-columns: minmax(0, .8fr) minmax(0, 1.2fr); gap: 14px; }
.sheet-footer { width: 100%; text-align: left; }
.sheet-footer > span { color: #788296; font-size: 13px; }
.sheet-footer strong { color: #0b1457; font-size: 16px; margin: 0 3px; }
.profit-chart > p { color: #788296; font-size: 13px; line-height: 1.8; }
.chart-page { margin-top: 18px; padding: 16px; border: 1px solid var(--report-line); border-radius: 8px; background: #fafbfe; }
.chart-scroll { overflow-x: auto; margin-top: 12px; }
.chart-scroll canvas { display: block; width: 100%; min-width: 850px; }
@media (max-width: 1200px) {
  .report-actions { align-items: flex-start; flex-direction: column; }
  .action-buttons { width: 100%; }
  .report-filters { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 650px) {
  .mod-reports { padding: 2px 0 16px; }
  .reports-heading { align-items: flex-start; margin-bottom: 18px; }
  .reports-heading h2 { font-size: 21px; }
  .heading-status { display: none; }
  .report-panel { padding: 18px 14px; border-radius: 9px; }
  .report-filters, .sheet-options, .pending-filter-grid { grid-template-columns: minmax(0, 1fr); }
  .report-filters { gap: 16px; }
  .action-buttons { flex-direction: column-reverse; align-items: stretch; }
  .action-buttons .el-button { width: 100%; }
  .export-job { grid-template-columns: minmax(0, 1fr) auto; gap: 14px; }
  .job-document { grid-column: 1 / -1; }
  .sheet-footer { gap: 10px; }
  .sheet-footer .el-button { padding: 10px 14px; }
  .pending-filters { padding: 14px 10px; }
  .mod-reports >>> .report-sheet-dialog { margin-top: 5vh !important; margin-bottom: 5vh; max-height: 90vh; display: flex; flex-direction: column; }
  .mod-reports >>> .report-sheet-dialog .el-dialog__body { overflow-y: auto; padding: 16px; }
  .mod-reports >>> .report-sheet-dialog .el-dialog__header, .mod-reports >>> .report-sheet-dialog .el-dialog__footer { flex-shrink: 0; }
  .jobs-empty { justify-content: flex-start; gap: 12px; }
}
@media (prefers-reduced-motion: reduce) {
  .job-activity { animation: none; }
}
</style>
