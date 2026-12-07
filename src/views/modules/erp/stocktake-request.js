export async function stocktakeRequest (vm, path, options = {}) {
  const { data } = await vm.$http({
    url: vm.$http.adornUrl('/erp/stocktake' + path),
    method: options.method || 'get',
    params: vm.$http.adornParams(options.params),
    data: options.data instanceof FormData ? options.data : options.data && vm.$http.adornData(options.data)
  })
  if (!data || data.code !== 0) throw new Error((data && data.msg) || '盘库操作失败，请稍后重试')
  return data
}

export function validCount (value) {
  return /^[0-9]{1,13}(\.[0-9]{1,3})?$/.test(String(value).trim())
}
