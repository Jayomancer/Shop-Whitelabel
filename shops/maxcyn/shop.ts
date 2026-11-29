import type { ShopConfig } from '../../src/core/shop';
// Edit shop.json. Public values only: row-level security in the database protects the data.
import data from './shop.json' with { type: 'json' };

const shop: ShopConfig = data;

export default shop;
