<template>
  <div class="mod-erp-product">
    <el-form :inline="true" :model="queryForm">
      <el-form-item>
        <el-input v-model="queryForm.keyword" placeholder="产品编码/中文名称/英文名称/市场流通名称/品牌" clearable @keyup.enter.native="getDataList()"></el-input>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" @click="getDataList()">查询</el-button>
        <el-button v-if="isAuth('erp:product:list')" type="info" :loading="exportLoading" @click="exportHandle()">导出Excel</el-button>
        <el-button v-if="isAuth('erp:product:save')" type="success" @click="addOrUpdateHandle()">新增</el-button>
        <el-button v-if="isAuth('erp:product:delete')" type="danger" :disabled="dataListSelections.length <= 0" @click="deleteHandle()">批量删除</el-button>
      </el-form-item>
    </el-form>

    <el-table :data="dataList" border stripe v-loading="dataListLoading" @selection-change="selectionChangeHandle">
      <el-table-column type="selection" width="50" align="center" header-align="center"></el-table-column>
      <el-table-column prop="productCode" label="产品编码" width="110" align="center" header-align="center" show-overflow-tooltip></el-table-column>
      <el-table-column prop="productName" label="产品名称" min-width="180" show-overflow-tooltip></el-table-column>
      <el-table-column prop="productNameEn" label="英文名称" min-width="205" show-overflow-tooltip></el-table-column>
      <el-table-column prop="marketCirculationName" label="市场流通名称" min-width="180" show-overflow-tooltip></el-table-column>
      <el-table-column prop="productSpec" label="规格" min-width="120"></el-table-column>
      <el-table-column prop="unit" label="单位" width="80" align="center" header-align="center"></el-table-column>
      <el-table-column prop="brand" label="品牌" width="120" align="center" header-align="center"></el-table-column>
      <el-table-column prop="originCountry" label="原产地" width="100" align="center" header-align="center"></el-table-column>
      <el-table-column label="状态" width="80" align="center" header-align="center">
        <template slot-scope="scope">
          <el-tag size="small" :type="scope.row.status === 1 ? 'success' : 'info'">{{ scope.row.status === 1 ? '启用' : '停用' }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column fixed="right" label="操作" width="150" align="center" header-align="center">
        <template slot-scope="scope">
          <el-button v-if="isAuth('erp:product:update')" type="text" size="small" @click="addOrUpdateHandle(scope.row.id)">修改</el-button>
          <el-button v-if="isAuth('erp:product:delete')" type="text" size="small" @click="deleteHandle(scope.row.id)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-pagination
      @size-change="sizeChangeHandle"
      @current-change="currentChangeHandle"
      :current-page="pageIndex"
      :page-sizes="[10, 20, 50, 100]"
      :page-size="pageSize"
      :total="totalPage"
      layout="total, sizes, prev, pager, next, jumper">
    </el-pagination>

    <add-or-update v-if="addOrUpdateVisible" ref="addOrUpdate" @refreshDataList="getDataList"></add-or-update>
  </div>
</template>

<script>
  import AddOrUpdate from './product-add-or-update'

  export default {
    data () {
      return {
        queryForm: {
          keyword: ''
        },
        dataList: [],
        pageIndex: 1,
        pageSize: 10,
        totalPage: 0,
        dataListLoading: false,
        dataListSelections: [],
        addOrUpdateVisible: false,
        exportLoading: false
      }
    },
    components: {
      AddOrUpdate
    },
    activated () {
      this.getDataList()
    },
    methods: {
      getDataList () {
        this.dataListLoading = true
        this.$http({
          url: this.$http.adornUrl('/erp/product/list'),
          method: 'get',
          params: this.$http.adornParams({
            page: this.pageIndex,
            limit: this.pageSize,
            keyword: this.queryForm.keyword
          })
        }).then(({data}) => {
          if (data && data.code === 0) {
            this.dataList = data.page.list
            this.totalPage = data.page.totalCount
          } else {
            this.dataList = []
            this.totalPage = 0
            this.$message.error(data.msg || '获取数据失败')
          }
          this.dataListLoading = false
        }).catch(() => {
          this.dataListLoading = false
        })
      },
      sizeChangeHandle (val) {
        this.pageSize = val
        this.pageIndex = 1
        this.getDataList()
      },
      currentChangeHandle (val) {
        this.pageIndex = val
        this.getDataList()
      },
      selectionChangeHandle (val) {
        this.dataListSelections = val
      },
      exportHandle () {
        this.exportLoading = true
        this.$http({
          url: this.$http.adornUrl('/erp/product/export'),
          method: 'get',
          params: this.$http.adornParams({
            keyword: this.queryForm.keyword
          }),
          responseType: 'blob'
        }).then(({ data }) => {
          this.downloadBlob(data, '产品档案.xlsx')
        }).catch(() => {
          this.$message.error('导出失败')
        }).finally(() => {
          this.exportLoading = false
        })
      },
      downloadBlob (blob, fileName) {
        const url = window.URL.createObjectURL(new Blob([blob], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        }))
        const link = document.createElement('a')
        link.href = url
        link.download = fileName
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
        window.URL.revokeObjectURL(url)
      },
      addOrUpdateHandle (id) {
        this.addOrUpdateVisible = true
        this.$nextTick(() => {
          this.$refs.addOrUpdate.init(id)
        })
      },
      deleteHandle (id) {
        const ids = id ? [id] : this.dataListSelections.map(item => item.id)
        this.$confirm(`确定对[id=${ids.join(',')}]进行删除操作?`, '提示', {
          confirmButtonText: '确定',
          cancelButtonText: '取消',
          type: 'warning'
        }).then(() => {
          this.$http({
            url: this.$http.adornUrl('/erp/product/delete'),
            method: 'post',
            data: this.$http.adornData(ids, false)
          }).then(({data}) => {
            if (data && data.code === 0) {
              this.$message({
                message: '操作成功',
                type: 'success',
                duration: 1500,
                onClose: () => {
                  this.getDataList()
                }
              })
            } else {
              this.$message.error(data.msg || '删除失败')
            }
          })
        }).catch(() => {})
      }
    }
  }
</script>

<style scoped>
  .mod-erp-product .el-pagination {
    margin-top: 15px;
    text-align: right;
  }
</style>
