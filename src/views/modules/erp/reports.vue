<template>
  <div class="mod-reports">
    <el-form :inline="true" :model="form" label-width="150px">
      <el-form-item label="出库日期">
        <el-date-picker v-model="form.outbound" type="daterange" value-format="yyyy-MM-dd" range-separator="至" start-placeholder="开始日期" end-placeholder="结束日期" clearable></el-date-picker>
      </el-form-item>
      <el-form-item label="批次系统创建时间">
        <el-date-picker v-model="form.created" type="daterange" value-format="yyyy-MM-dd" range-separator="至" start-placeholder="开始日期" end-placeholder="结束日期" clearable></el-date-picker>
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
      <el-form-item label="是否包含历史导入">
        <el-select v-model="form.includeHistory"><el-option label="是" value="true"></el-option><el-option label="否" value="false"></el-option></el-select>
      </el-form-item>
      <el-form-item>
        <el-button v-if="canExportReports" type="primary" :loading="loading" @click="exportReport">导出每日出库批次盈亏报告</el-button>
        <el-button v-if="canExportReports" type="success" :loading="chartLoading" @click="generateChart">生成二批商盈亏图</el-button>
        <el-button :disabled="loading" @click="reset">重置</el-button>
      </el-form-item>
    </el-form>
    <el-alert :closable="false" type="info" title="日期包含起止日，两组日期同时填写取交集。产品筛选仅导出匹配明细及其分摊金额，汇总不代表完整批次。历史日期重导取最新业务数据。"></el-alert>
    <el-alert v-if="isAuth('erp:data-scope:diao-readonly')" :closable="false" type="info" title="当前仅统计名称含精备或刁总冷库的货物，汇总仅包含这些货物对应的分摊金额。"></el-alert>
    <el-alert v-if="exportJobError" :closable="false" type="error" :title="exportJobError"></el-alert>
    <section class="export-jobs" v-if="exportJobs.length">
      <div class="export-job" v-for="job in exportJobs" :key="job.id">
        <span>{{ job.createdAt | exportTime }}</span><span>{{ job.message }}</span>
        <el-button v-if="job.status === 'DONE'" type="text" @click="downloadExport(job)">下载</el-button>
        <el-button v-if="job.status === 'FAILED'" type="text" @click="submitExportJob(job.params)">重新提交</el-button>
      </div>
    </section>
    <el-dialog title="选择导出的Sheet" :visible.sync="sheetDialog" width="min(560px, 94vw)" :close-on-click-modal="false">
      <el-checkbox-group v-model="selectedSheets">
        <el-checkbox label="detail">出库批次明细</el-checkbox>
        <el-checkbox label="summary">出库批次汇总</el-checkbox>
        <el-checkbox label="sales">销售单明细</el-checkbox>
      </el-checkbox-group>
      <p>销售单明细包含全部销售单，不受出库日期及批次创建时间限制；其他筛选条件仍然生效。</p>
      <span slot="footer"><el-button :disabled="loading" @click="sheetDialog = false">取消</el-button><el-button type="primary" :loading="loading" :disabled="!selectedSheets.length" @click="confirmExport">确认导出</el-button></span>
    </el-dialog>
    <section v-if="chartData" class="profit-chart">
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
  data () { return { form: defaults(), loading: false, sheetDialog: false, selectedSheets: ['detail', 'summary'], chartLoading: false, chartData: null, chartCaption: [], chartTime: '', exportJobs: [], exportJobError: '', exportPollTimer: null } },
  filters: { exportTime (value) { return value ? new Date(value).toLocaleString('zh-CN') : '' } },
  created () { this.loadExportJobs() },
  beforeDestroy () { if (this.exportPollTimer) clearTimeout(this.exportPollTimer) },
  computed: {
    canExportReports () { return this.isAuth('erp:reports:list') && this.isAuth('erp:reports:export') },
    chartPages () {
      const rows = this.chartData ? this.chartData.customers : []
      return rows.length ? [rows] : []
    }
  },
  methods: {
    reset () { this.form = defaults() },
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
      }
    },
    scheduleExportPoll () {
      if (this.exportPollTimer) clearTimeout(this.exportPollTimer)
      if (this.exportJobs.some(job => job.status === 'QUEUED' || job.status === 'RUNNING')) this.exportPollTimer = setTimeout(() => this.loadExportJobs(), 2500)
    },
    async submitExportJob (savedParams) {
      if (this.loading || !this.canExportReports) return
      const params = savedParams || Object.assign({}, this.buildParams(), { sheets: this.selectedSheets.slice() })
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
.mod-reports .el-input { width: 300px; max-width: 100%; }
.mod-reports .el-date-editor { width: 300px; max-width: 100%; }
.profit-chart { margin-top: 24px; }
.chart-page { margin-top: 18px; padding: 16px; border: 1px solid #dce4ec; background: #f6f9fc; }
.chart-scroll { overflow-x: auto; margin-top: 12px; }
.chart-scroll canvas { display: block; width: 100%; min-width: 850px; }
@media (max-width: 600px) {
  .mod-reports >>> .el-form-item { display: block; margin-right: 0; }
  .mod-reports >>> .el-form-item__label { float: none; text-align: left; }
  .mod-reports >>> .el-form-item__content { display: block; }
}
</style>
