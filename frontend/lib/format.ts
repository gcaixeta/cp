// Input formatting (for form fields - formats as user types)

export const formatDocument = (value: string) => {
  const numbers = value.replace(/\D/g, "")
  if (numbers.length <= 11) {
    return numbers
      .replace(/(\d{3})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d{1,2})$/, "$1-$2")
  } else {
    return numbers
      .replace(/(\d{2})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d)/, "$1/$2")
      .replace(/(\d{4})(\d{1,2})$/, "$1-$2")
  }
}

export const formatPhone = (value: string) => {
  const numbers = value.replace(/\D/g, "")
  if (numbers.length === 11) {
    return numbers.replace(/(\d{2})(\d{5})(\d{4})/, "($1) $2-$3")
  } else if (numbers.length === 10) {
    return numbers.replace(/(\d{2})(\d{4})(\d{4})/, "($1) $2-$3")
  }
  return numbers
}

export const formatInputCurrency = (value: string) => {
  const numbers = value.replace(/\D/g, "")
  const amount = parseFloat(numbers) / 100
  return amount.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

export const formatInputPercentage = (value: string) => {
  const numbers = value.replace(/\D/g, "")
  if (!numbers) return ""
  const amount = parseFloat(numbers) / 100
  return amount.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

// Display formatting (for read-only display)

export const formatDisplayDocument = (doc: string) => {
  const numbers = doc.replace(/\D/g, "")
  if (numbers.length === 11) {
    return numbers.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4")
  } else if (numbers.length === 14) {
    return numbers.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5")
  }
  return doc
}

export const formatDisplayPhone = (phone: string | null) => {
  if (!phone) return "---"
  const numbers = phone.replace(/\D/g, "")
  if (numbers.length === 11) {
    return numbers.replace(/(\d{2})(\d{5})(\d{4})/, "($1) $2-$3")
  } else if (numbers.length === 10) {
    return numbers.replace(/(\d{2})(\d{4})(\d{4})/, "($1) $2-$3")
  }
  return phone
}

export const formatDisplayCurrency = (value: number) => {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value)
}

export const formatDisplayPercentage = (value: number | null) => {
  if (!value) return "---"
  return `${(value * 100).toFixed(2)}%`
}

/** "1.234,56" -> 1234.56; also reads percentages typed the same way */
export const parseInputCurrency = (value: string) => parseInt(value.replace(/\D/g, "") || "0", 10) / 100

export const toInputCurrency = (value: number) => formatInputCurrency(String(Math.round(value * 100)))

/** 0.02 -> "2,00"; empty when there is no rate */
export const toInputPercentage = (rate: number | null) => (rate ? toInputCurrency(rate * 100) : "")

/** "2,00" -> 0.02; undefined when empty */
export const parseInputPercentage = (value: string) => (value ? Math.round(parseInputCurrency(value) * 100) / 10000 : undefined)

/** 0.02 -> "2%" */
export const formatRate = (rate: number | null) => `${((rate ?? 0) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`
