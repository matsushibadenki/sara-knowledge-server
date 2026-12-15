export const pairArms = ['sara', 'rag'];
export const bulkArms = ['sara', 'rag', 'rag_bulk'];

const bulkOrders = [
  ['sara', 'rag', 'rag_bulk'],
  ['rag', 'rag_bulk', 'sara'],
  ['rag_bulk', 'sara', 'rag'],
  ['rag_bulk', 'rag', 'sara'],
  ['rag', 'sara', 'rag_bulk'],
  ['sara', 'rag_bulk', 'rag'],
];

export function orderCount(arms) {
  return arms.length === 3 ? bulkOrders.length : 2;
}

export function operatorPlan(tasks, arms, order) {
  return tasks.flatMap((task, index) => {
    const position = (order + index) % orderCount(arms);
    const sequence = arms.length === 3 ? bulkOrders[position] : position ? [...arms].reverse() : arms;
    return sequence.map((arm) => ({ task, arm }));
  });
}
