<template>
  <div class="box-photo-picker">
    <el-upload action="" multiple :auto-upload="false" :show-file-list="false" :disabled="disabled"
      accept=".jpg,.jpeg,.png,.webp" :on-change="selectFile">
      <el-button size="small" :disabled="disabled" icon="el-icon-upload2">选择外箱照片</el-button>
      <span slot="tip" class="el-upload__tip">JPG、PNG、WebP，每张最多 20 MB</span>
    </el-upload>
    <el-table v-if="photos.length" :data="photos" size="mini" border max-height="510" row-key="key">
      <el-table-column label="预览" width="80" align="center">
        <template slot-scope="{ row }"><el-button type="text" size="mini" @click="preview(row)"><img :src="row.url" :alt="row.name" class="box-photo-thumbnail"></el-button></template>
      </el-table-column>
      <el-table-column prop="name" label="照片名称" min-width="150" show-overflow-tooltip></el-table-column>
      <el-table-column label="备注" min-width="170">
        <template slot-scope="{ row }"><el-input v-model="row.remark" size="mini" maxlength="500" :disabled="disabled"
          placeholder="可填产品或柜号" @keyup.enter.native.stop></el-input></template>
      </el-table-column>
      <el-table-column label="操作" width="76" align="center">
        <template slot-scope="scope"><el-button size="mini" type="text" :disabled="disabled" @click="remove(scope.$index)">移除</el-button></template>
      </el-table-column>
    </el-table>
    <el-dialog :visible.sync="previewVisible" :title="previewName" width="min(900px, 96vw)" append-to-body>
      <img v-if="previewUrl" :src="previewUrl" :alt="previewName" class="box-photo-full-preview">
    </el-dialog>
  </div>
</template>

<script>
const maxPhotoSize = 20 * 1024 * 1024
const maxTotalSize = 80 * 1024 * 1024

export default {
  props: { disabled: Boolean },
  data () { return { photos: [], previewVisible: false, previewUrl: '', previewName: '' } },
  beforeDestroy () { this.reset() },
  methods: {
    preview (row) {
      this.previewUrl = row.url
      this.previewName = row.name
      this.previewVisible = true
    },
    selectFile (file) {
      const raw = file.raw
      if (this.disabled || !raw) return
      if (!/\.(jpe?g|png|webp)$/i.test(raw.name) || !raw.size || raw.size > maxPhotoSize) {
        this.$message.warning(`${raw.name} 格式不支持、为空或超过 20 MB`)
        return
      }
      if (this.photos.length >= 30 || raw.size + this.photos.reduce((sum, photo) => sum + photo.raw.size, 0) > maxTotalSize) {
        this.$message.warning('每次最多上传 30 张照片，总大小不超过 80 MB')
        return
      }
      if (this.photos.some(photo => photo.key === file.uid)) return
      this.photos.push({ key: file.uid, raw, name: raw.name, remark: '', url: URL.createObjectURL(raw) })
    },
    remove (index) {
      const photo = this.photos.splice(index, 1)[0]
      if (photo) {
        if (this.previewUrl === photo.url) {
          this.previewVisible = false
          this.previewUrl = ''
        }
        URL.revokeObjectURL(photo.url)
      }
    },
    reset () {
      this.photos.forEach(photo => URL.revokeObjectURL(photo.url))
      this.photos = []
      this.previewVisible = false
      this.previewUrl = ''
    },
    appendTo (data) {
      this.photos.forEach(photo => data.append('photos', photo.raw, photo.name))
      data.append('remarks', JSON.stringify(this.photos.map(photo => photo.remark)))
    }
  }
}
</script>

<style scoped>
.box-photo-picker .el-table { margin-top: 8px; }
.box-photo-picker .el-upload__tip { margin-left: 10px; }
.box-photo-thumbnail { display: block; height: 32px; width: 46px; margin: auto; cursor: zoom-in; object-fit: cover; }
.box-photo-full-preview { display: block; max-height: 70vh; max-width: 100%; margin: auto; object-fit: contain; }
</style>
