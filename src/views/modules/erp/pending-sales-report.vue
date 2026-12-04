<template>
  <section class="pending-sales-report">
    <h3>销售单未出库货物明细</h3>
    <el-form :inline="true" :model="form" label-width="150px">
      <el-form-item label="销售单号/合同号">
        <el-input v-model.trim="form.keyword" placeholder="模糊查询" clearable></el-input>
      </el-form-item>
      <el-form-item label="二批商">
        <el-input v-model.trim="form.customerName" placeholder="模糊查询" clearable></el-input>
      </el-form-item>
      <el-form-item label="销售单创建日期">
        <el-date-picker v-model="form.created" type="daterange" value-format="yyyy-MM-dd" range-separator="至" start-placeholder="开始日期" end-placeholder="结束日期" clearable></el-date-picker>
      </el-form-item>
      <el-form-item>
        <el-button v-if="canExport" type="primary" :loading="exporting" :disabled="exporting" @click="exportReport">导出销售单未出库货物明细</el-button>
        <el-button :disabled="exporting" @click="reset">重置</el-button>
      </el-form-item>
    </el-form>
    <el-alert :closable="false" type="info" title="审批状态不限。销售单仍有待出库箱数或重量时，导出整单全部产品，包括已经出库的产品；只有整单全部出清才排除。创建日期包含起止日，默认不限；不使用上方出库日期、批次创建日期等筛选条件。"></el-alert>
  </section>
</template>

<script>
const defaults = () => ({ keyword: '', customerName: '', created: [] })
const readText = blob => blob.text ? blob.text() : new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(reader.result)
  reader.onerror = () => reject(new Error('读取下载结果失败'))
  reader.readAsText(blob)
})
export default {
  data () { return { form: defaults(), exporting: false } },
  computed: {
    canExport () {
      return this.isAuth('erp:reports:list') && this.isAuth('erp:reports:export') && this.isAuth('erp:reports:pending-sales:export')
    }
  },
  methods: {
    reset () { this.form = defaults() },
    buildParams () {
      return {
        keyword: this.form.keyword,
        customerName: this.form.customerName,
        createdDateStart: (this.form.created || [])[0] || '',
        createdDateEnd: (this.form.created || [])[1] || ''
      }
    },
    async exportReport () {
      if (this.exporting || !this.canExport) return
      this.exporting = true
      try {
        const response = await this.$http({
          url: this.$http.adornUrl('/erp/reports/pending-sales/export'),
          method: 'get',
          params: this.$http.adornParams(this.buildParams()),
          responseType: 'blob',
          timeout: 180000
        })
        const file = response.data instanceof Blob ? response.data : new Blob([response.data])
        if (await readText(file.slice(0, 2)) !== 'PK') {
          const text = await readText(file)
          let message = '导出失败，请重新登录或核对查询条件'
          try { message = JSON.parse(text).msg || message } catch (e) { }
          throw new Error(message)
        }
        const url = URL.createObjectURL(file)
        const link = document.createElement('a')
        link.href = url
        link.download = '销售单未出库货物明细.xlsx'
        document.body.appendChild(link)
        link.click()
        link.remove()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      } catch (error) {
        this.$message.error(error.message || '导出失败，请重试')
      } finally { this.exporting = false }
    }
  }
}
</script>

<style scoped>
.pending-sales-report { margin-top: 28px; padding-top: 20px; border-top: 1px solid #dce4ec; }
.pending-sales-report h3 { margin: 0 0 18px; font-size: 16px; font-weight: 600; }
.pending-sales-report .el-input, .pending-sales-report .el-date-editor { width: 300px; max-width: 100%; }
@media (max-width: 600px) {
  .pending-sales-report >>> .el-form-item { display: block; margin-right: 0; }
  .pending-sales-report >>> .el-form-item__label { float: none; text-align: left; }
  .pending-sales-report >>> .el-form-item__content { display: block; }
}
</style>
