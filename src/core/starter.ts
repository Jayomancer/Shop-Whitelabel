/** A first landing page made from what the shop has already filled in. Nothing is invented about the shop. */
import { link, obj, text, type Json } from './page';

export interface ShopFacts {
  name: string;
  tagline: string;
}

export function fillLanding(config: Json, shop: ShopFacts, id: string): Json {
  const landing = obj(config.landing);
  const legal = obj(config.legal);
  const contact = obj(landing.contact);
  const filled: Json = { ...contact };
  // Only empty contact details are filled in.
  for (const key of ['phone', 'email', 'address', 'hours']) if (!text(filled[key]) && text(legal[key])) filled[key] = text(legal[key]);
  for (const key of ['messenger', 'facebook', 'instagram']) if (!text(filled[key]) && link(legal[key])) filled[key] = link(legal[key]);
  const canVisit = !!(text(filled.address) || text(filled.phone));
  const sections: Json[] = [
    { type: 'hero', eyebrow: shop.tagline, headline: `Welcome to ${shop.name}`, sub: 'Browse our latest items and order online.', btn1: 'Go to shop', btn2: canVisit ? 'Visit us' : '', image: '' },
    { type: 'ticker', text: `${shop.name} • New arrivals • Order online` },
    { type: 'featured', title: 'New arrivals', sub: 'Our latest items.', mode: 'newest', category: '', limit: 8 },
    { type: 'categories', title: 'Shop by category', sub: 'Pick a category.', limit: 8 },
    {
      type: 'steps', title: 'How to order', sub: '', items: [
        { title: 'Choose your items', text: 'Browse the shop and add what you like to your cart.' },
        { title: 'Send your order', text: 'Fill in your details and send it.' },
        { title: 'We confirm', text: 'We reply to confirm stock, total and delivery.' },
      ],
    },
    ...(canVisit ? [{ type: 'visit', title: 'Visit our shop', sub: '' }] : []),
    { type: 'cta', title: 'Ready to shop?', text: 'See everything that is available now.', btn: 'View the shop' },
  ].map((s, i) => ({ ...s, id: `${id}${i}`, enabled: true }));
  const brand = obj(landing.brand);
  return { ...config, landing: { ...landing, brand: { ...brand, name: text(brand.name, shop.name) }, contact: filled, sections } };
}
