import assert from 'node:assert/strict'
import test from 'node:test'
import { calculateTotalAmount, getTicketQuantityError } from './booking.js'

test('ticket quantity accepts whole numbers within the available seats', () => {
  assert.equal(getTicketQuantityError('1', 4), '')
  assert.equal(getTicketQuantityError('4', 4), '')
})

test('ticket quantity rejects zero, negative, decimal, and excessive values', () => {
  for (const quantity of ['0', '-1', '1.5']) {
    assert.equal(getTicketQuantityError(quantity, 4), 'Enter a whole number of tickets greater than zero.')
  }
  assert.equal(getTicketQuantityError('5', 4), 'Only 4 tickets currently available.')
})

test('total amount is ticket price multiplied by the current quantity', () => {
  assert.equal(calculateTotalAmount(49, 1), 49)
  assert.equal(calculateTotalAmount(49, 3), 147)
})
