import shop from '@shop';
import { formatMoney } from '../core/format';

export const amount = (value: number) => formatMoney(value, shop.locale, shop.currency);
