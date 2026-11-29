import shop from '@shop';
import { formatMoney } from '../core/format';

export const amount = (value: number) => formatMoney(value, shop.locale, shop.currency);

/** The shop's currency sign, such as ₱. */
export const currencySymbol = new Intl.NumberFormat(shop.locale, { style: 'currency', currency: shop.currency, currencyDisplay: 'narrowSymbol' }).formatToParts(0).find((p) => p.type === 'currency')?.value ?? shop.currency;
