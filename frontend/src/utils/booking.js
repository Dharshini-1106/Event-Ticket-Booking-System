export function getTicketQuantityError(quantity, availableSeats) {
  const numericQuantity = Number(quantity)
  if (!Number.isInteger(numericQuantity) || numericQuantity < 1) {
    return 'Enter a whole number of tickets greater than zero.'
  }
  if (numericQuantity > availableSeats) {
    return `Only ${availableSeats} ticket${availableSeats === 1 ? '' : 's'} currently available.`
  }
  return ''
}

export function calculateTotalAmount(ticketPrice, quantity) {
  return ticketPrice * quantity
}
