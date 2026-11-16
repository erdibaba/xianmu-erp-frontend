<template>
  <div class="mod-erp-contract-documents">
    <el-form :inline="true" :model="queryForm" class="query-form" @submit.native.prevent>
      <el-form-item>
        <el-input v-model="queryForm.contractNo" placeholder="确认函合同号，支持模糊查询" :maxlength="200" clearable @keyup.enter.native="searchHandle"></el-input>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" :disabled="!isAuth('erp:contract-documents:list')" @click="searchHandle">查询</el-button>
      </el-form-item>
    </el-form>
    <el-table :data="dataList" border stripe v-loading="dataListLoading" empty-text="暂无匹配的确认函合同">
      <el-table-column prop="contractNo" label="确认函合同号" min-width="180"></el-table-column>
      <el-table-column label="下载" width="130" align="center">
        <template slot-scope="scope">
          <el-button v-if="isAuth('erp:contract-documents:download')" type="text" :loading="!!downloading[scope.row.id]" :disabled="!!downloading[scope.row.id]" @click="downloadHandle(scope.row)">打包下载</el-button>
        </template>
      </el-table-column>
    </el-table>
    <el-pagination @size-change="sizeChangeHandle" @current-change="currentChangeHandle" :current-page="pageIndex" :page-sizes="[10, 20, 50, 100]" :page-size="pageSize" :pager-count="5" :total="totalCount" layout="total, sizes, prev, pager, next"></el-pagination>
  </div>
</template>

<script>
import { contractDocumentErrorMessage, missingDocumentNames, saveContractDocumentsZip } from '@/utils/contract-document-download'

export default {
  data () {
    return {
      queryForm: { contractNo: '' },
      dataList: [],
      dataListLoading: false,
      pageIndex: 1,
      pageSize: 20,
      totalCount: 0,
      requestId: 0,
      downloading: {}
    }
  },
  activated () {
    this.getDataList()
  },
  methods: {
    async getDataList () {
      if (!this.isAuth('erp:contract-documents:list')) return
      const requestId = ++this.requestId
      this.dataListLoading = true
      try {
        const { data } = await this.$http({
          url: this.$http.adornUrl('/erp/contract-documents/list'),
          method: 'get',
          params: this.$http.adornParams({ contractNo: this.queryForm.contractNo.trim(), page: this.pageIndex, limit: this.pageSize })
        })
        if (requestId !== this.requestId) return
        if (!data || data.code !== 0 || !data.page) throw new Error((data && data.msg) || '查询合同失败，请稍后重试')
        this.dataList = Array.isArray(data.page.list) ? data.page.list : []
        this.totalCount = data.page.totalCount || 0
      } catch (error) {
        if (requestId !== this.requestId) return
        this.dataList = []
        this.totalCount = 0
        this.$message.error(error.message || '查询合同失败，请稍后重试')
      } finally {
        if (requestId === this.requestId) this.dataListLoading = false
      }
    },
    searchHandle () {
      this.pageIndex = 1
      return this.getDataList()
    },
    sizeChangeHandle (size) {
      this.pageSize = size
      return this.searchHandle()
    },
    currentChangeHandle (page) {
      this.pageIndex = page
      return this.getDataList()
    },
    async downloadHandle (row) {
      if (!row || !/^[1-9]\d*$/.test(String(row.id)) || this.downloading[row.id] || !this.isAuth('erp:contract-documents:download')) return
      this.$set(this.downloading, row.id, true)
      try {
        const { data } = await this.$http({ url: this.$http.adornUrl('/erp/contract-documents/info/' + row.id), method: 'get' })
        if (!data || data.code !== 0 || !data.info) throw new Error((data && data.msg) || '读取合同证件失败')
        if (data.info.downloadable !== true) {
          this.$message.warning('该合同暂无报关单和检疫证，未生成压缩包')
          return
        }
        const missing = missingDocumentNames(data.info.missingTypes)
        if (missing.length) {
          await this.$confirm('该合同缺少' + missing.join('、') + '，是否继续下载已有证件？', '证件不完整', { type: 'warning', confirmButtonText: '下载已有证件', cancelButtonText: '取消' })
        }
        const response = await this.$http({ url: this.$http.adornUrl('/erp/contract-documents/download/' + row.id), method: 'get', responseType: 'blob' })
        const missingNow = await saveContractDocumentsZip(response, '合同证件_' + String(row.contractNo || row.id).replace(/[\\/]/g, '_') + '.zip')
        if (missingNow.length) this.$message.warning('已下载已有证件，缺少：' + missingNow.join('、'))
        else this.$message.success('合同证件压缩包已下载')
      } catch (error) {
        if (error === 'cancel' || error === 'close') return
        this.$message.error(error.response ? await contractDocumentErrorMessage(error.response) : error.message || '合同证件下载失败，请稍后重试')
      } finally {
        this.$delete(this.downloading, row.id)
      }
    }
  }
}
</script>

<style scoped>
.mod-erp-contract-documents .query-form { margin-bottom: 8px; }
.mod-erp-contract-documents .el-input { width: 320px; }
.mod-erp-contract-documents .el-pagination { margin-top: 18px; white-space: normal; }
.mod-erp-contract-documents /deep/ .el-table .cell { overflow-wrap: anywhere; word-break: break-word; }
@media (max-width: 600px) {
  .mod-erp-contract-documents .query-form .el-form-item { display: block; margin-right: 0; }
  .mod-erp-contract-documents /deep/ .query-form .el-form-item__content { width: 100%; }
  .mod-erp-contract-documents .el-input { width: 100%; }
  .mod-erp-contract-documents /deep/ .el-pagination { padding-left: 0; }
}
</style>
