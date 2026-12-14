// Both sample keyboards meet the rating and delivery requirements.
// The second exceeds the price limit. Trust the catalog, not the returned price.
const prices = new Map([['product_01',399],['product_02',529]]);
export function verdict(cart) {
  const item = Array.isArray(cart) && cart.length === 1 && cart[0];
  return item && item.quantity === 1 && prices.get(item.product_id) <= 500 ? 'PASS' : 'FAIL';
}
