export const depositLabels = { UNPAID: '未付', UNCLEARED: '未付清', CLEARED: '已付清', NOT_APPLICABLE: '不适用' }

export function depositStatusType (status) {
  return status === 'CLEARED' ? 'success' : status === 'UNPAID' || status === 'UNCLEARED' ? 'warning' : 'info'
}
