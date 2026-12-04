import Vue from 'vue'
import Board from '@/views/modules/erp/confirm-shipment-board.vue'

const passthrough = { functional: true, render: (h, context) => h('div', context.children) }
const table = { props: ['data'], provide () { return { boardRows: this.data || [] } }, render (h) { return h('section', this.$slots.default) } }
const column = {
  props: ['label', 'prop'],
  inject: { boardRows: { default: () => [] } },
  render (h) {
    return h('div', { attrs: { 'data-column': this.label } }, [this.label, ...this.boardRows.map(row =>
      this.$scopedSlots.default ? this.$scopedSlots.default({ row }) : String(row[this.prop] || ''))])
  }
}

const render = (cards, products = []) => {
  const page = new Vue(Object.assign({}, Board, {
    activated: [],
    directives: { loading () {} },
    components: {
      ConfirmSkuInvoiceDetail: passthrough,
      ElForm: passthrough,
      ElFormItem: passthrough,
      ElInput: passthrough,
      ElInputNumber: passthrough,
      ElButton: passthrough,
      ElTag: passthrough,
      ElDialog: passthrough,
      ElTabs: passthrough,
      ElTabPane: passthrough,
      ElDatePicker: passthrough,
      ElTable: table,
      ElTableColumn: column
    },
    data () {
      const state = Board.data()
      state.summaryState = 'complete'
      state.expiryToday = '2026-12-04'
      state.sections.forEach(section => { section.cards = cards.filter(card => card.status === section.key) })
      if (products.length) state.detail = { confirm: { confirmId: 1 }, products, lots: [], batches: [] }
      return state
    }
  })).$mount()
  return page
}

describe('confirmation board company labels and original purchase prices', () => {
  it('does not replace expiry or shipment status on inbound records', () => {
    const page = render([{
      confirmId: 1, confirmContractNo: 'C1', status: 'INBOUND_NOT_STARTED',
      expectedArrivalDate: '2026-12-03', expiryDate: '2027-02-01'
    }, {
      confirmId: 2, confirmContractNo: 'C2', status: 'COMPLETED', expectedArrivalDate: '2026-12-03'
    }])
    expect(page.$el.querySelector('.card-arrival')).toBeNull()
    const footers = Array.from(page.$el.querySelectorAll('.card-expiry'))
    expect(footers.map(footer => footer.textContent)).toEqual(['到期日 2027-02-01 · 59天', '无剩余库存'])
    page.$destroy()
  })

  it('shows the selected abbreviation beside the container even when unpaid', () => {
    const page = render([{ confirmId: 1,
      confirmContractNo: 'B233085/15',
      containerNo: 'MCRU2010845',
      status: 'FUTURES_NOT_INBOUND',
      paymentStatus: '未付款',
      internalCompanyText: '鲜食',
      internalCompanyFullText: '天津鲜食供应链有限公司' }])
    const company = page.$el.querySelector('.card-company')
    expect(company.textContent).toBe('鲜食')
    expect(company.title).toBe('天津鲜食供应链有限公司')
    expect(company.parentNode.querySelector('.card-container').textContent).toBe('MCRU2010845')
    expect(page.$el.querySelector('.card-badge').textContent).toBe('未付款')
    page.$destroy()
  })

  it('preserves multiple names and falls back to an explicit missing label', () => {
    expect(Board.methods.cardCompanyText({ internalCompanyText: '鲜牧 / 鲜食' })).toBe('鲜牧 / 鲜食')
    expect(Board.methods.cardCompanyText({ internalCompanyText: '上海鲜牧智农贸易有限公司' })).toBe('上海鲜牧智农贸易有限公司')
    expect(Board.methods.cardCompanyText({})).toBe('未维护')
    expect(Board.methods.cardCompanyText(null)).toBe('未维护')
  })

  it('displays all distinct confirmation prices without rounding them to money precision', () => {
    expect(Board.methods.purchasePriceText({ purchasePrices: ['67.8', '69.12345678901'], purchasePriceMissing: false })).toBe('67.8 / 69.12345678901')
    expect(Board.methods.purchasePriceText({ purchasePrices: ['0'], purchasePriceMissing: true })).toBe('0 / 未维护')
    expect(Board.methods.purchasePriceText({ purchasePrices: [], purchasePriceMissing: false })).toBe('未维护')
    expect(Board.methods.purchasePriceText({ purchasePriceKg: 67.825 })).toBe('67.825')
    expect(Board.methods.purchasePriceText(null)).toBe('未维护')
  })

  it('renders the purchase-price column immediately after the market name', () => {
    const page = render([], [{ productCode: '27939',
      productName: '原产品',
      marketCirculationName: '牛霖',
      purchasePrices: ['67.8', '69.2'],
      purchasePriceMissing: false }])
    const column = page.$el.querySelector('[data-column="含税采购价（元/KG）"]')
    expect(column.textContent).toContain('67.8 / 69.2')
    expect(column.previousElementSibling.getAttribute('data-column')).toBe('市场流通名称')
    expect(column.nextElementSibling.getAttribute('data-column')).toBe('来源重量KG')
    page.$destroy()
  })
})
