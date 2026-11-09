import { planLoad, type Vehicle } from './binPack';

const vehicles: Vehicle[] = [
  { type: '軽', maxWeight: 350, maxVolume: 2000, cost: 8000 },
  { type: '2t', maxWeight: 2000, maxVolume: 12000, cost: 22000 },
  { type: '4t', maxWeight: 4000, maxVolume: 25000, cost: 38000 },
];
const items = [
  { id: 'A', weight: 1500, volume: 9000 }, { id: 'B', weight: 1200, volume: 8000 }, { id: 'C', weight: 300, volume: 1500 },
  { id: 'D', weight: 800, volume: 3000, group: '食品', noMixWith: ['洗剤'] }, { id: 'E', weight: 500, volume: 2000, group: '洗剤' },
];
const plan = planLoad(items, vehicles);
console.log(plan.loads.map((l) => `${l.vehicle.type}: ${l.items.map((i) => i.id).join('+')} (${Math.round(l.utilization * 100)}%)`), plan.cost);
